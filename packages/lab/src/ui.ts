/**
 * What a person does on the page, in DSH's and Citer's own words and roles (zh-CN), with `data-citeciter-*` marks
 * only where there is no word. Every wait is a condition with a deadline, never a fixed sleep.
 */
import { readFileSync } from 'node:fs'
import type { Locator, Page } from 'playwright-core'

/** A step's failure: what should have happened and what the page showed instead. */
export class Seen extends Error {
  /** Technical detail for a developer, shown apart from the plain sentence. */
  readonly detail: string | undefined
  constructor(message: string, detail?: string) {
    super(message)
    this.detail = detail
  }
}

/**
 * Wait until a check returns a truthy value.
 * @param what - what is awaited, for the failure.
 * @param check - the check; exceptions count as "not yet".
 * @param ms - deadline.
 * @returns the check's value.
 */
export async function until<T>(what: string, check: () => Promise<T | false | 0 | '' | null | undefined>, ms = 15_000): Promise<T> {
  const deadline = Date.now() + ms
  let last: unknown
  for (;;) {
    try {
      const value = await check()
      if (value) return value
    } catch (error: unknown) {
      last = error
    }
    if (Date.now() > deadline) throw new Seen(`等了 ${String(Math.round(ms / 1000))} 秒，还没看到${what}`, last instanceof Error ? last.message.split('\n')[0] : undefined)
    await new Promise(resolve => setTimeout(resolve, 200))
  }
}

/** The page and the gestures of one person. */
export class User {
  readonly page: Page
  /** Things that went wrong but a person got past, for the step's line in the report. */
  readonly notes: string[] = []
  constructor(page: Page) {
    this.page = page
  }

  /** Citer's large page. */
  get citer(): Locator { return this.page.locator('[data-citeciter-page]').locator('visible=true').first() }
  /** The conversation beside a document or board on Citer's page. */
  get pageChat(): Locator { return this.page.locator('[data-citeciter-page-chat]').locator('visible=true').first() }
  /** The Topic in DSH's right sidebar. */
  get sideTopic(): Locator { return this.page.locator('[data-citeciter-topic]').locator('visible=true').first() }
  /** The main conversation. */
  get main(): Locator { return this.page.locator('[data-conversation-scroll]').locator('visible=true').first() }

  /** Close DSH's first-visit notices. */
  async closeNotices(): Promise<void> {
    for (let i = 0; i < 4; i++) {
      const button = this.page.getByRole('dialog').getByRole('button', { name: /^(继续|关闭|知道了|开始使用|Continue|Close)$/u }).first()
      if (await button.count() === 0) return
      await button.click()
      await this.page.waitForTimeout(300)
    }
  }

  /** Close panels floating over the page, such as a board taken out of the sidebar. */
  async closeFloating(): Promise<void> {
    for (let i = 0; i < 3; i++) {
      const float = this.page.locator('section[data-dockkit-float]').locator('visible=true')
      if (await float.count() === 0) return
      await float.first().getByRole('button', { name: /^(关闭|Close)$/u }).last().click({ timeout: 3000 })
    }
  }

  /** Wait until DSH shows its sidebar with Citer, then close first-visit notices. */
  async ready(): Promise<void> {
    await until('DSH 左栏里的 Citer', () => this.page.locator('nav, aside').getByText('Citer', { exact: true }).count(), 60_000)
    await this.closeNotices()
  }

  /** Click Citer in the left sidebar and land on Citer's home. */
  async openCiter(): Promise<void> {
    await this.page.locator('nav, aside').getByText('Citer', { exact: true }).locator('visible=true').first().click()
    await until('Citer 的页面', () => this.citer.count())
    const ask = this.page.locator('[data-citeciter-home-ask]').locator('visible=true')
    const home = this.citer.locator('header').getByRole('button', { name: 'Citer', exact: true })
    for (let tries = 1; ; tries++) {
      if (await home.count() > 0) await home.first().click()
      const shown = await until('Citer 首页的输入框', () => ask.count(), 5000).catch((error: unknown) => { if (tries >= 3) throw error })
      if (shown) {
        // A click that did nothing is something a person notices; the report says so.
        if (tries > 1) this.notes.push(`点了 ${String(tries)} 次“Citer”才回到首页`)
        break
      }
    }
    // The home opens on the Topics in use, not on the archived ones a person looked at last.
    const archived = this.page.locator('[data-citeciter-home-archived][aria-pressed="true"]').locator('visible=true')
    if (await archived.count() > 0) await archived.first().click()
  }

  /** Leave Citer's page for the conversation it came from. */
  async backToConversation(): Promise<void> {
    await this.citer.locator('header').getByRole('button', { name: /返回对话|Back to conversation/u }).first().click()
    await until('主对话', () => this.main.count())
  }

  /** Open a conversation by its title in the left sidebar. */
  async openConversation(title: string): Promise<void> {
    // The title shows in the left sidebar and, once open, in the conversation's header; the sidebar's is clicked.
    const matches = this.page.getByText(title, { exact: true }).locator('visible=true')
    const row = await until(`左栏里的对话「${title}」`, async () => {
      for (const match of await matches.all()) if (((await match.boundingBox())?.x ?? 999) < 300) return match
      return undefined
    }, 5000)
    await row.click()
    await until(`对话「${title}」`, () => this.main.count())
  }

  /**
   * Type into a composer and press Enter once the text shows, as a person does: DSH's editor follows a moved caret an
   * event later, and keys sent in the same millisecond are lost.
   * @param scope - the area that holds the composer.
   * @param text - what to send.
   */
  async send(scope: Locator, text: string): Promise<void> {
    const editor = scope.locator('[contenteditable=true]').locator('visible=true').last()
    const flat = (value: string): string => value.replace(/\s+/gu, '')
    await editor.click()
    await this.page.keyboard.press('Control+End')
    await this.page.waitForTimeout(100)
    await this.page.keyboard.insertText(text)
    await until('输入框里打出来的字', async () => flat(await editor.innerText()).includes(flat(text)), 3000)
    await this.page.keyboard.press('Enter')
  }

  /** Wait until an area stops moving (two equal boxes 100 ms apart). */
  async settled(scope: Locator): Promise<void> {
    let last = ''
    await until('不再移动的画面', async () => {
      const box = JSON.stringify(await scope.boundingBox())
      const same = box === last
      last = box
      await this.page.waitForTimeout(100)
      return same
    }, 5000)
  }

  /** Whether an answer is running in the area. */
  async busy(scope: Locator): Promise<boolean> {
    return await scope.getByRole('button', { name: /^(停止生成|停止|Stop)/u }).count() > 0
  }

  /**
   * Wait for text in an area, then for the answer to end.
   * @param scope - the area.
   * @param text - expected text.
   * @param ms - deadline.
   */
  async answered(scope: Locator, text: string | RegExp, ms = 30_000): Promise<void> {
    await until(`回答里的「${String(text)}」`, async () => {
      const shown = await scope.innerText()
      return typeof text === 'string' ? shown.includes(text) : text.test(shown)
    }, ms)
    await until('回答结束（停止按钮消失）', async () => !await this.busy(scope), ms)
  }

  /** The text of the composer in an area. */
  async draft(scope: Locator): Promise<string> {
    return scope.locator('[contenteditable=true]').locator('visible=true').last().innerText()
  }

  /**
   * Drag over one literal passage with the mouse, as a person selects.
   * @param scope - the area that shows the passage.
   * @param text - the passage, inside one text node.
   */
  async select(scope: Locator, text: string): Promise<void> {
    const box = await scope.evaluate((root, wanted) => {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const at = (node as Text).data.indexOf(wanted)
        if (at < 0) continue
        const range = document.createRange()
        range.setStart(node, at)
        range.setEnd(node, at + wanted.length)
        const rects = [...range.getClientRects()].filter(rect => rect.width > 0)
        const first = rects[0], last = rects.at(-1)
        if (!first || !last) continue
        return { x1: first.left + 1, y1: first.top + first.height / 2, x2: last.right - 1, y2: last.top + last.height / 2 }
      }
      return null
    }, text)
    if (!box) throw new Seen(`页面上找不到「${text}」`)
    await this.page.mouse.move(box.x1, box.y1)
    await this.page.mouse.down()
    await this.page.mouse.move(box.x2, box.y2, { steps: 8 })
    await this.page.mouse.up()
  }

  /** The selection bar DSH shows over selected text. */
  get selectionBar(): Locator { return this.page.locator('[data-selection-action-bar]').locator('visible=true') }

  /** Press 问 Citer on the selection bar. */
  async askCiter(): Promise<void> {
    const button = this.selectionBar.getByRole('button', { name: /^(问 Citer|Ask Citer)$/u }).first()
    await until('选中文字后的「问 Citer」', () => button.count(), 4000)
    await button.click()
  }

  /** Press 上黑板讲 on a bar over or under selected text. */
  async teachMe(bar: Locator): Promise<void> {
    const button = bar.getByRole('button', { name: /^(上黑板讲|Teach me)$/u }).first()
    await until('选中文字后的「上黑板讲」', async () => await button.count() > 0 && await button.isEnabled(), 4000)
    await button.click()
  }

  /**
   * The quotes in the composers of an area.
   * @param scope - the area.
   * @returns their texts.
   */
  async quotes(scope: Locator): Promise<string[]> {
    return scope.locator('[data-composer-quote]').allInnerTexts()
  }

  /**
   * Drop a file on a place, as from the file manager.
   * @param target - where it is dropped.
   * @param file - the file.
   * @param type - its MIME type.
   */
  async drop(target: Locator, file: string, type: string): Promise<void> {
    const data = readFileSync(file).toString('base64')
    const name = file.split(/[\\/]/u).at(-1) ?? 'file'
    await target.evaluate((at, { data, name, type }) => {
      const transfer = new DataTransfer()
      transfer.items.add(new File([Uint8Array.from(atob(data), c => c.charCodeAt(0))], name, { type }))
      const rect = at.getBoundingClientRect()
      for (const kind of ['dragenter', 'dragover', 'drop']) at.dispatchEvent(new DragEvent(kind, { bubbles: true, cancelable: true, clientX: rect.x + 20, clientY: rect.y + 20, dataTransfer: transfer }))
    }, { data, name, type })
  }

  /**
   * Call one of the host's Remote methods the way the page does, for the setup a person does in a system dialog
   * (adding a workspace).
   * @param method - `namespace/method`.
   * @param args - its arguments.
   * @returns the result value.
   */
  async rpc(method: string, args: unknown): Promise<unknown> {
    return this.page.evaluate(async ({ method, args }) => {
      const response = await fetch(`/api/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'client-request', rpcId: crypto.randomUUID(), method, payload: { args } }) })
      const body = await response.json() as { result?: { ok: boolean; value?: unknown; error?: unknown } }
      if (!body.result?.ok) throw new Error(`${method}: ${JSON.stringify(body).slice(0, 300)}`)
      return body.result.value
    }, { method, args })
  }
}
