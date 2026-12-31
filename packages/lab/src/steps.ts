/**
 * The steps of the walk: each is something a person does and sees. A step throws {@link Seen} with what the page
 * showed instead; facts it leaves behind (a Topic, a conversation) are what later steps build on.
 */
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Locator, Page } from 'playwright-core'
import { diffSnapshots, snapshotFiles } from './files.ts'
import type { WalkHome } from './home.ts'
import type { PageProxy } from './proxy.ts'
import type { TrafficRecorder } from './traffic.ts'
import { Seen, until, User } from './ui.ts'

/** What a step can use. */
export interface Walk {
  readonly page: Page
  readonly user: User
  readonly home: WalkHome
  readonly proxy: PageProxy
  readonly traffic: TrafficRecorder
  /** The PDF a person drops. */
  readonly pdf: string
  /** Facts earlier steps left: Topic ids and conversation titles. */
  readonly facts: Map<string, string>
  /** Stop and start the host on the same home, then load the page again. */
  restart(): Promise<void>
  /** Lines for the report's idle section. */
  readonly idle: string[]
}

/** One step. */
export interface Step {
  readonly id: string
  /** What the person does, in plain Chinese. */
  readonly does: string
  /** What should happen. */
  readonly expect: string
  /** Facts this step builds on, made by the steps that provide them. */
  readonly needs: readonly string[]
  /** Facts this step leaves. */
  readonly gives: readonly string[]
  /** Runs the step; returns what was seen. */
  run(w: Walk): Promise<string>
}

const CODE_CONVERSATION = '把每天的短信改成 6 次'
/** Board states that count as playing (Citer's `client/board/playing.ts`). */
const PLAYING: ReadonlySet<string> = new Set(['playing', 'buffering', 'waiting-teacher'])
const LONG = Array.from({ length: 40 }, (_, i) => `第 ${String(i + 1)} 行：一条很长的消息，看它会不会收起来。`).join('\n')

/** Ids of the Topics in Citer's catalog on disk (bookkeeping of the walk, not something a person checks). */
function catalog(w: Walk): Set<string> {
  const dir = join(w.home.home, 'citeciter', 'v1', 'catalog')
  return new Set(existsSync(dir) ? readdirSync(dir).filter(name => name.endsWith('.json')).map(name => name.slice(0, -5)) : [])
}

/** Conversations DSH has made so far (its files in the home; Citer's Topics live elsewhere). */
function madeSessions(w: Walk): number {
  const dir = join(w.home.home, 'sessions')
  return existsSync(dir) ? readdirSync(dir, { recursive: true }).filter(name => /\.jsonl(\.zstd)?$/u.test(String(name))).length : 0
}

/** The id of the Topic that appeared since `before`. */
async function newTopic(w: Walk, before: Set<string>): Promise<string> {
  return until('新 Topic 的记录', async () => [...catalog(w)].find(id => !before.has(id)))
}

/** Open a Topic from Citer's home by its row. */
async function openTopic(w: Walk, id: string): Promise<void> {
  await w.user.openCiter()
  const row = w.page.locator(`[data-citeciter-topic-row="${id}"], [data-citeciter-home-topic="${id}"]`).locator('visible=true').first()
  await until(`首页上的这个 Topic（${id.slice(0, 16)}）`, () => row.count())
  await row.click()
  await until('打开的 Topic', () => w.user.pageChat.count())
}

/** Page number shown in the reader's page field (its placeholder). */
async function shownPage(w: Walk): Promise<string> {
  return await w.page.getByRole('textbox', { name: /页码|Page/u }).locator('visible=true').first().getAttribute('placeholder') ?? ''
}

async function hash(page: Page, selector: string): Promise<string> {
  return createHash('sha1').update(await page.locator(selector).locator('visible=true').first().screenshot()).digest('hex')
}

export const STEPS: Step[] = [
  {
    id: 'first', does: 'DSH 刚打开、还没建好第一个会话就点 Citer，问一句，选一种讲解方式', expect: '问的那句发出去了；先问想怎么讲，选完说已记下', needs: [], gives: ['alone'],
    async run(w) {
      await w.user.openCiter()
      const before = catalog(w)
      const box = w.page.locator('[data-citeciter-home-ask] textarea').first()
      await box.fill('为什么天空是蓝的？')
      const early = madeSessions(w) === 0
      await box.press('Enter')
      // The question went out as his message, once, or the step fails with what the page said instead.
      const sent = w.user.pageChat.locator('[data-chat-flow-kind=user]').filter({ hasText: '为什么天空是蓝的？' })
      await until('发出去的那句话', () => sent.count()).catch(async (error: unknown) => {
        const said = await w.page.locator('[data-citeciter-unsent], [role=status], [role=alert]').locator('visible=true').allInnerTexts()
        throw new Seen(`问的那句没有发出去，页面说：${said.join('；').trim() || '什么都没说'}`, error instanceof Error ? error.message : undefined)
      }).finally(() => { w.proxy.slow(0) })
      if (!early) throw new Seen('DSH 已经建好第一个会话了，这一步没试到要试的情形')
      const card = w.page.getByText(/你希望 Citer 怎么讲？|How should Citer explain/u).first()
      await until('讲解方式的卡片', () => card.isVisible())
      w.facts.set('alone', await newTopic(w, before))
      await w.page.getByRole('button', { name: /^均衡|^Balanced/u }).first().click()
      const word = w.page.getByText(/讲解方式：均衡|Explanation style: Balanced/u).first()
      await until('“讲解方式：均衡”的说明', () => word.isVisible(), 5000)
      if (await card.isVisible()) throw new Seen('选完以后卡片还在')
      if (await sent.count() !== 1) throw new Seen(`那句话发了 ${String(await sent.count())} 次`)
      return 'DSH 还没有会话，问的那句也发出去了；问了怎么讲，选了“均衡”，页面说已记下'
    },
  },
  {
    id: 'ask', does: '在 Citer 首页问一句，旁边没有打开的对话', expect: '有回答，不提哪个对话', needs: ['alone'], gives: [],
    async run(w) {
      const chat = w.user.pageChat
      await w.user.answered(chat, '来源：')
      const text = await chat.innerText()
      if (!text.includes('来源：没有对话')) throw new Seen(`Citer 对模型说了来自某个对话：${/来源：\S+/u.exec(text)?.[0] ?? '没说'}`)
      const crumbs = await w.user.citer.locator('header').innerText()
      if (/来自对话/u.test(crumbs)) throw new Seen(`标题栏写着${crumbs.replace(/\s+/gu, ' ')}`)
      return '有回答，没提哪个对话'
    },
  },
  {
    id: 'paper', does: '把 PDF 拖进来，翻到第 2 页，点“讲讲第 2 页”再发送，点回答里的页码', expect: '文档和对话并排；提示还没发送；回答带页码；点页码就翻过去', needs: [], gives: ['doc'],
    async run(w) {
      await w.user.openCiter()
      const target = w.page.locator('[data-citeciter-home-ask]').first()
      // Beside no conversation, so the comparison step can show that this Topic offers no code.
      const alone = target.getByRole('button', { name: /单独提问|Ask on its own/u })
      if (await alone.count() > 0 && await alone.first().isVisible()) await alone.first().click()
      const before = catalog(w)
      await w.user.drop(target, w.pdf, 'application/pdf')
      const field = w.page.getByRole('textbox', { name: /页码|Page/u }).locator('visible=true').first()
      await until('打开的文档（页码框）', () => field.count(), 20_000)
      await until('对话栏', () => w.user.pageChat.count())
      w.facts.set('doc', await newTopic(w, before))
      await field.fill('2')
      await field.press('Enter')
      const chip = w.user.pageChat.getByRole('button', { name: /讲讲第 2 页|Explain page 2/u }).first()
      await until('“讲讲第 2 页”', () => chip.count(), 5000)
      await chip.click()
      const filled = w.user.pageChat.locator('[data-citeciter-filled]')
      await until('“还没发送”的提示', async () => /还没发送|not sent/u.test(await filled.innerText()), 4000)
      await w.user.send(w.user.pageChat, '')
      await w.user.answered(w.user.pageChat, /第 2 页讲的是/u)
      const links = w.user.pageChat.locator('a[href^="https://cite.invalid/"]')
      const count = await links.count()
      if (count === 0) throw new Seen('回答里没有页码链接')
      await field.fill('5')
      await field.press('Enter')
      await until('翻到第 5 页', async () => await shownPage(w) === '5', 4000)
      // The link a person clicks says which page it opens; the reader must show that page.
      const link = links.filter({ hasText: /第 \d+ 页/u }).first()
      if (await link.count() === 0) throw new Seen('回答里没有写着“第几页”的链接')
      const named = /第 (\d+) 页/u.exec(await link.innerText())?.[1] ?? ''
      await link.click()
      await until(`点“第 ${named} 页”后翻到第 ${named} 页`, async () => await shownPage(w) === named, 5000).catch(async (error: unknown) => {
        throw new Seen(`点“第 ${named} 页”，翻到了第 ${await shownPage(w)} 页`, error instanceof Error ? error.message : String(error))
      })
      return `回答里有 ${String(count)} 个页码，在第 5 页点“第 ${named} 页”，翻到了第 ${named} 页`
    },
  },
  {
    id: 'marks', does: '点“重点”，选第 2–3 页，开始', expect: '进行中能看到“停止”；完了页上有卡片和数目', needs: ['doc'], gives: [],
    async run(w) {
      const modes = w.page.locator('[data-citer-modes]').locator('visible=true').first()
      await modes.getByRole('button', { name: /^(重点|Marks)/u }).click()
      const reader = w.page.locator('[data-citer-reader]').locator('visible=true').first()
      const range = reader.getByRole('radio', { name: /指定页|Pages/u })
      if (await range.count() > 0) await range.check()
      await reader.getByRole('textbox', { name: /起始页|First page/u }).fill('2')
      await reader.getByRole('textbox', { name: /结束页|Last page/u }).fill('3')
      await reader.getByRole('button', { name: /^(开始|Start)$/u }).click()
      const stop = reader.getByRole('button', { name: /^(停止|Stop)$/u })
      await until('进行中的“停止”', () => stop.count(), 8000)
      await until('标完（“停止”消失）', async () => await stop.count() === 0, 40_000)
      const cards = await w.page.locator('[data-card]').locator('visible=true').count()
      const counter = /重点\s*(\d+)|Marks\s*(\d+)/u.exec(await modes.innerText())
      if (!counter) throw new Seen('“重点”旁没有计数')
      if (cards === 0) throw new Seen('页上没有卡片')
      return `进行中看到“停止”；完了页上有 ${String(cards)} 张卡片，“重点”旁写着 ${counter[1] ?? counter[2] ?? ''}`
    },
  },
  {
    id: 'compare', does: '在这个对话旁打开文档，点“代码对照”开始；再看没有代码的文件夹', expect: '论文和代码一条条对上；没有代码时不出这个按钮', needs: ['doc', 'code'], gives: ['codeDoc'],
    async run(w) {
      await openTopic(w, w.facts.get('doc') ?? '')
      const segment = () => w.page.locator('[data-citer-modes]').locator('visible=true').first().getByRole('button', { name: /代码对照|对照代码|Code/u })
      await until('文档的显示方式', () => w.page.locator('[data-citer-modes]').locator('visible=true').count())
      const absent = await segment().count() === 0
      await w.user.openConversation(w.facts.get('code') ?? '')
      await w.user.openCiter()
      const target = w.page.locator('[data-citeciter-home-ask]').first()
      if (!/在「.+」里提问|Ask in/u.test(await target.innerText())) throw new Seen(`首页没有提供在这个对话里提问：${(await target.innerText()).replace(/\s+/gu, ' ')}`)
      const before = catalog(w)
      await w.user.drop(target, w.pdf, 'application/pdf')
      await until('“代码对照”', () => segment().count(), 20_000)
      w.facts.set('codeDoc', await newTopic(w, before))
      await segment().click()
      const reader = w.page.locator('[data-citer-reader]').locator('visible=true').first()
      await reader.getByRole('textbox', { name: /起始页|First page/u }).fill('2')
      await reader.getByRole('textbox', { name: /结束页|Last page/u }).fill('2')
      await reader.getByRole('button', { name: /开始对照|Start comparing/u }).click()
      const counted = await until('对照的计数', async () => /(?:代码对照|Code)\s*(\d+)/u.exec(await w.page.locator('[data-citer-modes]').locator('visible=true').first().innerText())?.[1], 30_000)
      if (!absent) throw new Seen(`对照出现了（${counted} 处），但没有代码的文件夹里也有“代码对照”`)
      return `对上了 ${counted} 处；没有代码时没有这个按钮`
    },
  },
  {
    id: 'board', does: '让它讲一课，播放、暂停，在提纲里跳到第 3 步，点“就此刻提问”再问', expect: '黑板写起来；输入框写明是第几步', needs: ['doc'], gives: [],
    async run(w) {
      await openTopic(w, w.facts.get('doc') ?? '')
      await w.user.send(w.user.pageChat, '讲第一课')
      const board = w.page.locator('[data-citeciter-board]').locator('visible=true').first()
      await until('黑板', () => board.count(), 20_000)
      await w.user.answered(w.user.pageChat, '第一课讲完了')
      const canvas = '[data-citeciter-board] canvas'
      const before = await hash(w.page, canvas)
      // A new lecture plays by itself; a walk that pressed 播放 here would hide a board that opens and stays paused.
      const started = await until('新课自己播放', async () => PLAYING.has(await board.getAttribute('data-state') ?? ''), 4000).catch(() => false)
      if (!started) throw new Seen(`新课没有自己播放，黑板停在“${await board.getAttribute('data-state') ?? '?'}”，要按“播放”`)
      await until('黑板在播放', async () => await board.getAttribute('data-state') === 'playing', 4000)
      await until('黑板上画出东西', async () => await hash(w.page, canvas) !== before, 6000)
      await board.getByRole('button', { name: /^(暂停|Pause)$/u }).click()
      await until('暂停', async () => await board.getAttribute('data-state') === 'paused', 3000)
      await board.getByRole('button', { name: /^0:08/u }).click()
      await until('跳到 0:08', async () => (await board.locator('input[type=range]').getAttribute('aria-valuetext') ?? '').startsWith('0:08'), 3000)
      await board.getByRole('button', { name: /就此刻提问|Ask about this moment/u }).click()
      const draft = await until('输入框里的这一步', async () => { const d = await w.user.draft(w.user.pageChat); return /第 3 步|step 3/u.test(d) && d })
      await w.user.send(w.user.pageChat, '这一步为什么这样写？')
      await w.user.answered(w.user.pageChat, /收到：[^]*这一步为什么这样写/u)
      return `黑板写起来了，跳到第 3 步，输入框写着“${/第 3 步|step 3/u.exec(draft)?.[0] ?? ''}”，问了也有回答`
    },
  },
  {
    id: 'code', does: '在有代码的文件夹里开新对话，让它改一个文件', expect: '回答下面有“讲讲这次改动”', needs: [], gives: ['code'],
    async run(w) {
      const folder = join(w.home.dir, 'code-project')
      mkdirSync(join(folder, 'sim'), { recursive: true })
      writeFileSync(join(folder, 'sim', 'wellbeing.py'), ['"""Experience sampling schedule of the study."""', 'TEXTS_PER_DAY = 5', 'DAYS = 14', '', 'def schedule():', '    return [(day, n) for day in range(DAYS) for n in range(TEXTS_PER_DAY)]', ''].join('\n'))
      // 添加工作区 opens a system folder dialog on the desktop; the page's own Remote call adds the folder instead.
      await w.user.rpc('workspace/create', { request: { path: folder } })
      await w.page.getByRole('button', { name: /^(新建会话|New conversation)$/u }).first().click()
      await w.page.getByRole('button', { name: /选择工作区|Choose workspace|Select workspace/u }).first().click()
      await w.page.getByRole('menuitem', { name: /code-project/u }).first().click()
      await w.user.send(w.page.locator('body'), CODE_CONVERSATION)
      await w.user.answered(w.user.main, '第二句')
      await until('“讲讲这次改动”', () => w.user.main.getByText(/讲讲这次改动|Explain these changes/u).count())
      w.facts.set('code', CODE_CONVERSATION.slice(0, 14))
      return '改好了，下面有“讲讲这次改动”'
    },
  },
  {
    id: 'quote', does: '在对话里选一句，点“问 Citer”，马上再选一句，再点', expect: '两句都进了 Citer 的输入框，第二次选的没丢', needs: ['code'], gives: ['side'],
    async run(w) {
      await w.user.openConversation(w.facts.get('code') ?? '')
      await w.user.select(w.user.main, '每天发送的短信从五次改成了六次')
      await w.user.askCiter()
      // The first 问 Citer opens Citer beside the conversation and the text moves; a person reaches for the next
      // sentence where it now is, without waiting for the quote.
      await until('对话旁的 Citer', () => w.user.sideTopic.count(), 10_000)
      await w.user.settled(w.user.main)
      await w.user.select(w.user.main, '两周的天数没有改')
      // Right after the drag and a moment later: a wrong first sample means the text moved under the pointer, an
      // empty later one that something took the selection away.
      const selected = () => w.page.evaluate(() => document.getSelection()?.toString() ?? '')
      const atOnce = await selected()
      await w.page.waitForTimeout(1500)
      const later = await selected()
      if (!later.includes('两周的天数没有改')) throw new Seen(`第二次选中丢了：松开鼠标时选中「${atOnce.slice(0, 20)}」，1.5 秒后「${later.slice(0, 20)}」，选择条 ${String(await w.user.selectionBar.count())} 个`)
      await w.user.askCiter()
      const quotes = await until('输入框里的两段引文', async () => { const q = await w.user.quotes(w.user.sideTopic); return q.length >= 2 && q })
      w.facts.set('side', await w.page.locator('[data-citeciter-topic]').locator('visible=true').first().getAttribute('data-citeciter-topic') ?? '')
      if (!quotes.some(q => q.includes('五次改成了六次')) || !quotes.some(q => q.includes('两周的天数'))) throw new Seen(`引文不对：${quotes.join(' / ')}`)
      await w.user.send(w.user.sideTopic, '讲两句')
      await w.user.answered(w.user.sideTopic, '乙段')
      return '两句都进了输入框，发出去也有回答'
    },
  },
  {
    id: 'own-quote', does: '在 Citer 的回答里选一段，点“问 Citer”，马上再选一段，再点', expect: '两段都进了输入框，第二次选的没丢', needs: ['side'], gives: [],
    async run(w) {
      const topic = w.user.sideTopic
      await w.user.select(topic, '同一个人一天里被问得更勤')
      await w.user.askCiter()
      await w.user.select(topic, '总的问卷数从七十份变成八十四份')
      const kept = await w.page.evaluate(() => document.getSelection()?.toString() ?? '')
      if (!kept.includes('八十四份')) throw new Seen(`第二次选中丢了，现在选中的是「${kept.slice(0, 20)}」`)
      await w.user.askCiter()
      const quotes = await until('输入框里的两段引文', async () => { const q = await w.user.quotes(topic); return q.length >= 2 && q })
      return `两段都进了输入框（${String(quotes.length)} 段）`
    },
  },
  {
    id: 'sendback', does: '在 Citer 的回答下点“回传主对话”', expect: '对话的输入框里出现这段，写着来自哪个 Topic', needs: ['side'], gives: [],
    async run(w) {
      const topic = w.user.sideTopic
      const answer = topic.getByText('乙段').last()
      await answer.hover()
      await topic.getByRole('button', { name: /回传主对话|Send back/u }).last().click()
      const mainQuotes = () => w.page.evaluate(() => [...document.querySelectorAll('[data-composer-input]')]
        .filter(input => input.getClientRects().length > 0 && !input.closest('[data-citeciter-topic], [data-citeciter-page]'))
        .flatMap(input => [...input.querySelectorAll('[data-composer-quote]')].map(quote => quote.textContent ?? '')))
      const quotes = await until('主对话输入框里的引文', async () => { const q = await mainQuotes(); return q.length > 0 && q })
      const text = quotes.join(' ')
      if (!/Topic|讲两句|Citer/u.test(text)) throw new Seen(`引文没有写来自哪个 Topic：${text.slice(0, 60)}`)
      return `对话输入框里出现了：${text.replace(/\s+/gu, ' ').slice(0, 30)}…`
    },
  },
  {
    id: 'click', does: '在对话里选一句，点“上黑板讲”；再到文档里选一句，也点一下', expect: '不用打字也不用按发送，两次都马上开讲，黑板自己打开', needs: ['code', 'doc'], gives: [],
    async run(w) {
      const board = w.page.locator('[data-citeciter-board]').locator('visible=true').first()
      /** The one message a click sends, then a lecture that plays by itself. */
      const taught = async (scope: Locator, before: number, words: string): Promise<string> => {
        const asked = scope.locator('[data-chat-flow-kind=user]').filter({ hasText: '用黑板把这段讲明白，讲完考我一题。' })
        await until('发出去的那条消息', async () => await asked.count() > before, 15_000)
        if (!(await asked.last().innerText()).includes(words)) throw new Seen(`发出去的消息里没有选中的那句：${(await asked.last().innerText()).slice(0, 80)}`)
        await until('自己打开的黑板', () => board.count(), 20_000)
        await until('自己播放的课', async () => PLAYING.has(await board.getAttribute('data-state') ?? ''), 6000)
        await until('讲完后的那道题', async () => /这一段讲完了[^]*考你一题/u.test(await scope.locator('[data-chat-flow-kind]').last().innerText()) || (await scope.innerText()).split('这一段讲完了').length > before + 1, 20_000)
        if (await asked.count() !== before + 1) throw new Seen(`点一次发了 ${String(await asked.count() - before)} 条消息`)
        return scope.innerText()
      }
      await w.user.openConversation(w.facts.get('code') ?? '')
      await w.user.select(w.user.main, '两周的天数没有改')
      await w.user.teachMe(w.user.selectionBar)
      await until('对话旁的 Citer', () => w.user.sideTopic.count(), 10_000)
      await taught(w.user.sideTopic, 0, '两周的天数没有改')
      await w.user.closeFloating()
      await openTopic(w, w.facts.get('doc') ?? '')
      const field = w.page.getByRole('textbox', { name: /页码|Page/u }).locator('visible=true').first()
      await until('打开的文档（页码框）', () => field.count(), 20_000)
      await field.fill('2')
      await field.press('Enter')
      const reader = w.page.locator('[data-citer-reader]').locator('visible=true').first()
      const words = 'Participants were text-messaged 5 times per day'
      await until('第 2 页的文字', () => reader.getByText(words).count(), 10_000)
      await reader.getByText(words).first().scrollIntoViewIfNeeded()
      await w.user.settled(reader.getByText(words).first())
      await w.user.select(reader, words)
      await w.user.teachMe(w.page.locator('[data-citer-selection]'))
      const text = await taught(w.user.pageChat, 0, words)
      if (!/这一段讲完了（doc D[0-9a-f]{8}）/u.test(text)) throw new Seen('模型不知道这句话来自哪份文档')
      return '对话里和文档里各点一次，都只发了一条消息，黑板自己打开开讲，讲完有一道题'
    },
  },
  {
    id: 'change', does: '在改了文件的回答下点“讲讲这次改动”', expect: '讲改动的黑板课，也能换成编辑器看', needs: ['code'], gives: [],
    async run(w) {
      await w.user.openConversation(w.facts.get('code') ?? '')
      await w.user.main.getByText(/^(讲讲这次改动|Explain these changes)$/u).first().click()
      const board = w.page.locator('[data-citeciter-board]').locator('visible=true').first()
      await until('代码课的黑板', () => board.count(), 30_000)
      await until('代码课讲完', async () => /这次改动讲完了/u.test(await w.page.locator('[data-citeciter-topic], [data-citeciter-page-chat]').locator('visible=true').first().innerText()), 30_000)
      // A new lecture plays by itself, as on the board step; a lecture that already played to the end counts too.
      const started = await until('代码课自己播放', async () => [...PLAYING, 'ended', 'waiting-student'].includes(await board.getAttribute('data-state') ?? ''), 4000).catch(() => false)
      if (!started) throw new Seen(`代码课没有自己播放，黑板停在“${await board.getAttribute('data-state') ?? '?'}”，要按“播放”`)
      const views = w.page.getByRole('button', { name: /^(编辑器|Editor)$/u }).locator('visible=true')
      await until('“编辑器”看法', () => views.count(), 5000)
      await views.first().click()
      // The overview comes first; the changed line shows when the lecture reaches the change. Switching the view
      // may pause it, and a person then presses 播放; the report says so.
      const play = w.page.locator('section[data-dockkit-float], [data-citeciter-board]').getByRole('button', { name: /^(播放|Play)$/u }).locator('visible=true')
      if (await play.count() > 0) {
        w.user.notes.push('换成编辑器后课停了，按了“播放”')
        await play.first().click()
      }
      await until('编辑器里改动的那一行', () => w.page.getByText(/TEXTS_PER_DAY = 6/u).locator('visible=true').count(), 20_000)
      const blackboard = w.page.getByRole('button', { name: /^(黑板|Board)$/u }).locator('visible=true')
      await blackboard.first().click()
      await until('切回黑板看法', async () => await w.page.getByText(/TEXTS_PER_DAY = 6/u).locator('visible=true').count() === 0 || await board.locator('canvas').count(), 5000)
      return '课讲起来了，编辑器里看得到改的那一行，也能换回黑板'
    },
  },
  {
    id: 'files', does: '对话旁开着 Citer，把一张图拖到 Citer 那一侧，再拖一张到对话那一侧', expect: '每张只进松开那一侧的输入框', needs: ['side'], gives: [],
    async run(w) {
      // A one-pixel picture: only where it lands matters.
      const file = join(w.home.dir, 'dot.png')
      writeFileSync(file, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'))
      const pictures = () => w.page.evaluate(() => {
        const cards = [...document.querySelectorAll('[data-composer-card]')]
        const of = (citer: boolean) => cards.filter(card => (card.closest('[data-citeciter-topic]') !== null) === citer).reduce((sum, card) => sum + card.querySelectorAll('img').length, 0)
        return `Citer ${String(of(true))}，对话 ${String(of(false))}`
      })
      const seen: string[] = []
      for (const [side, target, wanted] of [['Citer', w.user.sideTopic, 'Citer 1，对话 0'], ['对话', w.user.main, 'Citer 1，对话 1']] as const) {
        await w.user.drop(target, file, 'image/png')
        await until('输入框里的图', async () => await pictures() === wanted, 4000).catch(() => undefined)
        const found = await pictures()
        if (found !== wanted) throw new Seen(`拖到${side}那一侧后，图片数是「${found}」，应该是「${wanted}」`)
        seen.push(`拖到${side}那一侧：${found}`)
      }
      const remove = w.page.locator('[data-composer-card]').getByRole('button', { name: /^(移除图片|Remove image)/u }).locator('visible=true')
      for (let left = await remove.count(); left > 0; left = await remove.count()) { await remove.first().click({ force: true }); await w.page.waitForTimeout(100) }
      return seen.join('；')
    },
  },
  {
    id: 'branch', does: '在 Citer 的回答下点“在新对话中分支”', expect: '打开一个普通对话，带着之前的内容', needs: ['side'], gives: [],
    async run(w) {
      const topic = w.user.sideTopic
      await topic.getByText('乙段').last().hover()
      await topic.getByRole('button', { name: /在新对话中分支|Branch/u }).last().click()
      await until('新对话里的继承历史', () => w.user.main.getByText(/以上为继承的历史消息|inherited/u).count(), 15_000)
      const text = await w.user.main.innerText()
      if (!text.includes('乙段')) throw new Seen('新对话里没有 Topic 的回答')
      return '新对话打开了，之前的内容都在'
    },
  },
  {
    id: 'long', does: '在 Citer 里发一条 40 行的长消息', expect: '消息先收起来，点一下全部展开', needs: ['doc'], gives: [],
    async run(w) {
      await openTopic(w, w.facts.get('doc') ?? '')
      await w.user.send(w.user.pageChat, LONG)
      await w.user.answered(w.user.pageChat, '收到：第 1 行')
      const fold = w.user.pageChat.locator('[data-citeciter-fold]').last()
      await until('“展开”', () => fold.count(), 5000)
      const bubble = w.user.pageChat.locator('[data-chat-flow-kind=user]').last().locator('[data-message-bubble]')
      const folded = (await bubble.boundingBox())?.height ?? 0
      await w.user.pageChat.locator('[data-chat-flow-kind=user]').last().hover()
      await fold.click()
      const opened = await until('展开后的高度', async () => { const h = (await bubble.boundingBox())?.height ?? 0; return h > folded * 2 && h })
      return `收起时 ${String(Math.round(folded))} 像素高，点开后 ${String(Math.round(opened))} 像素`
    },
  },
  {
    id: 'model', does: '在对话里点“在 Citer 中讲解”，在旁边打字；再到 Citer 首页打开它，换个模型再打字；回到对话再来一遍', expect: '每次打的字都进了输入框，发送都能按', needs: ['code'], gives: [],
    async run(w) {
      // One Topic in two places at once (beside the conversation, kept while hidden, and on Citer's page) has two
      // composers; each one the person types into must work.
      const seen: string[] = []
      const typeHere = async (where: string, scope: Locator): Promise<void> => {
        const editor = scope.locator('[data-composer-input]').locator('visible=true').last()
        await editor.click()
        await w.page.keyboard.press('Control+A')
        await w.page.keyboard.press('Delete')
        await w.page.keyboard.type('换了地方以后打的字')
        // A composer that lost DSH's editor still shows the letters, but keeps its placeholder and a dead 发送.
        const alive = await until(`${where}能用的输入框`, () => editor.evaluate((input) => {
          let up: Element | null = input
          let send: HTMLButtonElement | null = null
          while (up && !(send = up.querySelector<HTMLButtonElement>('button[aria-label^="发送"], button[aria-label^="Send"]'))) up = up.parentElement
          const placeholder = up?.querySelector('[data-composer-placeholder]')
          return (input.textContent ?? '').includes('换了地方以后打的字') && !placeholder && send !== null && !send.disabled
        }), 3000).catch(() => false)
        if (!alive) throw new Seen(`${where}打的字没进输入框，或者发送按不了（前面：${seen.join('，') || '无'}）`)
        seen.push(`${where}能打字`)
        await w.page.keyboard.press('Control+A')
        await w.page.keyboard.press('Delete')
      }
      const explain = async (): Promise<string> => {
        await w.user.openConversation(w.facts.get('code') ?? '')
        await w.user.main.getByText('第二句').last().hover()
        await w.page.getByRole('button', { name: /^(在 Citer 中讲解|Explain in Citer)$/u }).locator('visible=true').last().click()
        return until('对话旁的 Topic', async () => w.page.locator('[data-citeciter-topic]').locator('visible=true').last().getAttribute('data-citeciter-topic'), 10_000)
      }
      const id = await explain()
      await typeHere('对话旁', w.user.sideTopic)
      await openTopic(w, id)
      const chat = w.user.pageChat
      const picker = chat.getByRole('button', { name: /选择模型|Choose model|Select model/u }).last()
      await picker.click()
      // DSH's menu holds the models one level down, under 模型.
      const models = w.page.getByRole('menuitem', { name: /^(模型|Model)/u }).locator('visible=true')
      if (await models.count() > 0) await models.first().click()
      const other = w.page.getByText(/^Script B$/u).locator('visible=true')
      await until('模型列表里的 Script B', () => other.count(), 5000)
      await other.last().click()
      await until('模型换成 Script B', async () => /Script B/u.test(`${await picker.getAttribute('aria-label') ?? ''} ${await picker.innerText()}`), 5000)
      await typeHere('换了模型后在 Citer 首页', chat)
      await w.user.backToConversation()
      await explain()
      await typeHere('回到对话旁', w.user.sideTopic)
      await openTopic(w, id)
      await typeHere('再到 Citer 首页', chat)
      await w.user.send(chat, '换了模型以后打的字')
      await w.user.answered(chat, /收到：换了模型以后打的字/u)
      return `${seen.join('，')}，最后发出去也有回答`
    },
  },
  {
    id: 'drop', does: '回答到一半时断网 4 秒', expect: '网回来后回答自己接着出完，不卡住', needs: ['doc'], gives: [],
    async run(w) {
      await openTopic(w, w.facts.get('doc') ?? '')
      const body = Array.from({ length: 30 }, (_, i) => `断网测试第 ${String(i + 1)} 行。`).join('\n\n') + '\n\n断网测试结束'
      const escaped = [...body].map(c => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`).join('')
      await w.user.send(w.user.pageChat, `SCRIPT [[{"ms":40,"text":"${escaped}"}]]`)
      await until('回答开始', () => w.user.pageChat.getByText('断网测试第 1 行').count(), 15_000)
      w.proxy.cut(4000)
      await w.page.waitForTimeout(4000)
      await w.user.answered(w.user.pageChat, '断网测试结束', 40_000)
      return '网回来后回答自己出完了'
    },
  },
  {
    id: 'restart', does: '重启 DSH', expect: '所有 Topic 都在，消息、文档和重点也在', needs: ['doc'], gives: [],
    async run(w) {
      const ids = [...new Set([...w.facts.entries()].filter(([key]) => ['alone', 'doc', 'codeDoc', 'side'].includes(key)).map(([, id]) => id))]
      await w.restart()
      await w.user.openCiter()
      // All rows arrive together, later than the page after a restart.
      await until('首页的 Topic', () => w.page.locator('[data-citeciter-topic-row], [data-citeciter-home-topic]').count(), 15_000)
      const missing = []
      for (const id of ids) if (await w.page.locator(`[data-citeciter-topic-row="${id}"], [data-citeciter-home-topic="${id}"]`).count() === 0) missing.push(id)
      if (missing.length) throw new Seen(`首页少了 ${String(missing.length)} 个 Topic`)
      await openTopic(w, w.facts.get('doc') ?? '')
      await until('文档', () => w.page.locator('[data-citer-reader]').locator('visible=true').count(), 20_000)
      await until('Topic 里的消息', async () => /第 2 页讲的是/u.test(await w.user.pageChat.innerText()), 15_000)
      const counter = await until('重点的计数', async () => /重点\s*(\d+)/u.exec(await w.page.locator('[data-citer-modes]').locator('visible=true').first().innerText())?.[1], 10_000)
      return `${String(ids.length)} 个 Topic 都在，消息、文档和 ${counter} 个重点也在`
    },
  },
  {
    id: 'tidy', does: '给一个 Topic 改名、归档、从“已归档”恢复，再删掉', expect: '每步都照做；删掉后它的文件也没了', needs: ['side'], gives: [],
    async run(w) {
      const id = w.facts.get('side') ?? ''
      const row = () => w.page.locator(`[data-citeciter-topic-row="${id}"], [data-citeciter-home-topic="${id}"]`).locator('visible=true').first()
      const menu = async (item: RegExp) => {
        await until('这个 Topic 的一行', () => row().count(), 5000)
        await row().click({ button: 'right' })
        await w.page.getByRole('menuitem', { name: item }).first().click()
      }
      await w.user.openCiter()
      await menu(/^(重命名|Rename)/u)
      const rename = w.page.getByRole('dialog')
      await rename.getByRole('textbox').fill('改过名的 Topic')
      await rename.getByRole('button', { name: /^(重命名|Rename)$/u }).click()
      await until('新名字', () => row().getByText('改过名的 Topic').count(), 5000)
      await menu(/^(归档|Archive)$/u)
      await until('归档后从列表消失', async () => await row().count() === 0, 5000)
      const archived = w.page.locator('[data-citeciter-home-archived]').locator('visible=true')
      await until('首页的“已归档”', () => archived.count(), 5000)
      await archived.first().click()
      const listed = await until('“已归档”里的这个 Topic', () => row().count(), 5000).catch(async (error: unknown) => {
        const record = join(w.home.home, 'citeciter', 'v1', 'catalog', `${id}.json`)
        const stored = existsSync(record) ? (JSON.parse(readFileSync(record, 'utf8')) as { archivedAt?: number }).archivedAt : undefined
        throw new Seen(`归档后，“已归档”里没有它；${stored ? '记录里是已归档' : '记录里没有归档'}`, error instanceof Error ? error.message : String(error))
      })
      void listed
      await menu(/^(恢复|Restore)$/u)
      await until('恢复后从“已归档”里消失', async () => await row().count() === 0, 5000)
      if (await archived.first().getAttribute('aria-pressed') === 'true') await archived.first().click()
      await until('恢复后回到 Citer 首页的列表', () => row().count(), 5000)
      // A deletion receipt stays on purpose, so a later data conversion cannot bring the Topic back.
      const files = () => findFiles(join(w.home.home, 'citeciter', 'v1'), id).filter(path => !/[\\/]receipts[\\/]deleted[\\/]/u.test(path))
      if (files().length === 0) throw new Seen('删之前就找不到这个 Topic 的文件')
      await menu(/^(删除…|删除|Delete…|Delete)$/u)
      await w.page.getByRole('dialog').getByRole('button', { name: /^(删除|Delete)$/u }).click()
      await until('删除后从列表消失', async () => await row().count() === 0, 5000)
      const left = await until('文件被删掉', async () => files().length === 0 || undefined, 10_000).catch(() => undefined)
      if (left === undefined) throw new Seen(`删除后还有文件：${files().slice(0, 3).join(', ')}`)
      return '改名、归档、恢复、删除都照做，文件也删了'
    },
  },
  {
    id: 'whole', does: '让 Topic 把很长的主对话从头读到尾', expect: '长回答一句不少：中间和最后一条消息都读得到', needs: [], gives: [],
    async run(w) {
      await w.page.getByRole('button', { name: /^(新建会话|New conversation)$/u }).first().click()
      await w.user.send(w.page.locator('body'), '写一个很长的回答')
      await until('六万字的回答写完', async () => (await w.user.main.innerText()).includes('第3599句'), 60_000)
      await until('回答结束', async () => !await w.user.busy(w.user.main), 30_000)
      await w.user.send(w.page.locator('body'), '再看两个文件')
      await w.user.answered(w.user.main, '结尾这句话要能读到')
      await w.user.main.getByText('结尾这句话要能读到').last().hover()
      await w.page.getByRole('button', { name: /^(在 Citer 中讲解|Explain in Citer)$/u }).locator('visible=true').last().click()
      const id = await until('对话旁的 Topic', async () => w.page.locator('[data-citeciter-topic]').locator('visible=true').last().getAttribute('data-citeciter-topic'), 10_000)
      // The answer's words are escaped in the message, so the message itself does not count as the answer.
      await w.user.send(w.user.sideTopic, 'SCRIPT [{"tool":"read_source_session","args":{}},{"text":"\\u8bfb\\u5b8c\\u4e86\\u3002"}]')
      await w.user.answered(w.user.sideTopic, '读完了。', 60_000)
      // What the model got: the tool result in the Topic's log, and the file DSH names for the whole result.
      const log = findFiles(join(w.home.home, 'citeciter', 'v1', 'topics'), id).flatMap(path => statSync(path).isDirectory() ? findFiles(path, '.jsonl') : [path]).find(path => /session.*\.jsonl$/u.test(path))
      if (!log) throw new Seen('找不到这个 Topic 的记录')
      const results = readFileSync(log, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line) as { type: string; data?: { message?: { content?: Array<{ text?: string }> } } })
        .filter(event => event.type === 'tool/result').map(event => (event.data?.message?.content ?? []).map(block => block.text ?? '').join(''))
      const result = results.find(text => /第\d+句/u.test(text)) ?? results[0] ?? ''
      const file = /(?:stored at|saved to|at)[:：]? ?([A-Za-z]:\\[^\n"]+?\.(?:txt|md|json))/u.exec(result)?.[1]
      const whole = file && existsSync(file) ? readFileSync(file, 'utf8') : result
      const missing = ['第0句', '第1800句', '第3599句', '结尾这句话要能读到'].filter(words => !whole.includes(words))
      if (missing.length) throw new Seen(`模型读到的内容里少了：${missing.join('、')}`, file ? `完整结果文件 ${file}` : `工具结果 ${String(result.length)} 字，没有指明完整结果的文件`)
      return `从第一句到最后一条消息都读到了（${file ? 'DSH 把完整结果存进文件' : '一次读完'}，共 ${String(whole.length)} 字）`
    },
  },
  {
    id: 'idle', does: '开着一个 Topic，30 秒不动', expect: '这段时间页面不联网，Citer 和 DSH 都不写文件', needs: ['doc'], gives: [],
    async run(w) {
      await openTopic(w, w.facts.get('doc') ?? '')
      await w.page.waitForTimeout(3000)
      const roots = [join(w.home.home, 'citeciter'), join(w.home.home, 'sessions')]
      const before = await snapshotFiles(roots)
      w.traffic.phase('idle')
      await w.page.waitForTimeout(30_000)
      w.traffic.phase('after-idle')
      const changed = diffSnapshots(before, await snapshotFiles(roots))
      const events = w.traffic.of('idle')
      for (const [key, n] of Object.entries(w.traffic.summary('idle'))) w.idle.push(`${String(n)} × ${key}`)
      const written = [...changed.added, ...changed.changed, ...changed.removed].map(p => p.slice(w.home.home.length + 1))
      for (const path of written) w.idle.push(`文件：${path}`)
      // A frame of an open stream names its stream by id, not by plugin, so no frame can be told apart as DSH's own;
      // the page as a whole must be silent (it is, on every DSH version the walk ran on).
      if (events.length || written.length) throw new Seen(`30 秒里页面联网 ${String(events.length)} 次，写了 ${String(written.length)} 个文件（见“不动的 30 秒里的网络往来”）`)
      return '30 秒里页面没联网，没写文件'
    },
  },
]

/** Files below a root whose path names an id. */
function findFiles(root: string, id: string): string[] {
  const out: string[] = []
  const visit = (dir: string): void => {
    if (!existsSync(dir)) return
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name)
      if (entry.name.includes(id)) out.push(path)
      else if (entry.isDirectory()) visit(path)
    }
  }
  visit(root)
  return out
}
