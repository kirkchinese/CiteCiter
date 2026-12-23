/**
 * Topic runtime scenario (task-8): a real Topic round trip on the lab host with the current build installed.
 * Ask Citer from a selection in the open conversation, send a question to the real model, then check the Topic log
 * (hidden header, quote evidence, own tool root, read-only sandbox, prompt size, no log upload), that the host
 * sessions folder and the source log did not change, zero idle traffic with the Topic open, restore after a host
 * restart, and deletion down to the receipt. Requires a running lab host and an open conversation with a reply.
 */
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Page } from 'playwright-core'
import { openLab, screenshot, type LabPage } from '../browser.ts'
import { artifactsDir, citerRoot, hostSessions } from '../env.ts'
import { diffSnapshots, snapshotFiles, type FileState } from '../files.ts'
import { labProcesses, startLab, stopLab } from '../host.ts'
import { idleWindow } from '../traffic.ts'

/** Tools a Topic may offer: Citer's, the reader's and the read-only host tools of `composition.ts`. */
const ALLOWED_TOOLS = /^(read_source_session|workspace_changes|citer_[a-z_]+|board_[a-z_]+|read|read_image|glob|grep|web_search|web_fetch|ask_user_question)$/u

/** Outcome of one run. */
export interface TopicsReport {
  readonly passed: boolean
  readonly failures: string[]
  readonly steps: Record<string, unknown>
  readonly report: string
}

interface LogEvent {
  readonly type: string
  readonly seq: number
  readonly data: Record<string, unknown>
}

/** Triple-click the first paragraph of the last settled reply in the main conversation or in the Topic. */
async function selectReply(page: Page, where: 'main' | 'topic'): Promise<void> {
  const box = await page.evaluate((inTopic) => {
    const sources = [...document.querySelectorAll('[data-text-interaction-source]')]
      .filter(element => (element.closest('[data-citeciter-topic]') !== null) === inTopic)
      .filter(element => element.querySelector('p') !== null)
    const paragraph = sources.at(-1)?.querySelector('p')
    if (paragraph === null || paragraph === undefined) return null
    paragraph.scrollIntoView({ block: 'center' })
    const rect = paragraph.getBoundingClientRect()
    return { x: rect.left + Math.min(rect.width / 2, 120), y: rect.top + 8 }
  }, where === 'topic')
  if (box === null) throw new Error(`no settled reply in the ${where} conversation`)
  await page.mouse.click(box.x, box.y, { clickCount: 3 })
  await page.locator('[data-selection-action-bar]').waitFor({ state: 'visible', timeout: 10_000 })
}

/** Number of settled messages in the visible Topic tab (other Topic tabs may stay mounted). */
function topicMessages(page: Page): Promise<number> {
  return page.evaluate(() => {
    const visible = [...document.querySelectorAll<HTMLElement>('[data-citeciter-topic]')].find(element => element.offsetParent !== null)
    return visible?.querySelectorAll('[data-text-interaction-source]').length ?? 0
  })
}

/** Type into the Topic composer and wait for one more settled message. */
async function sendInTopic(page: Page, text: string): Promise<number> {
  const before = await topicMessages(page)
  const editor = page.locator('[data-citeciter-topic] [contenteditable="true"]').filter({ visible: true }).first()
  await editor.click()
  await page.keyboard.press('End')
  await page.keyboard.type(text)
  await page.keyboard.press('Enter')
  await page.waitForFunction((count) => {
    const visible = [...document.querySelectorAll<HTMLElement>('[data-citeciter-topic]')].find(element => element.offsetParent !== null)
    return (visible?.querySelectorAll('[data-text-interaction-source]').length ?? 0) >= count + 2
  }, before, { timeout: 240_000 })
  await page.waitForTimeout(3_000)
  return topicMessages(page)
}

/** Files below Citer's topics root that belong to one Topic. */
function topicFiles(states: ReadonlyMap<string, FileState>, topicId: string): string[] {
  return [...states.keys()].filter(path => path.startsWith(join(citerRoot, 'topics')) && path.includes(topicId))
}

/** Parse a JSONL Session log. */
async function readLog(file: string): Promise<{ header: Record<string, unknown>; events: LogEvent[] }> {
  const lines = (await readFile(file, 'utf8')).split('\n').filter(line => line.trim() !== '')
  const records = lines.map(line => JSON.parse(line) as Record<string, unknown>)
  const header = records.find(record => record['type'] === undefined || record['type'] === 'header' || 'version' in record && 'id' in record) ?? {}
  return { header, events: records.filter((record): record is LogEvent & Record<string, unknown> => typeof record['type'] === 'string' && typeof record['seq'] === 'number') as unknown as LogEvent[] }
}

/** Text of a message's text blocks. */
function textOf(message: unknown): string {
  const content = (message as { content?: { type?: string; text?: string }[] } | undefined)?.content ?? []
  return content.filter(block => block.type === 'text').map(block => block.text ?? '').join('\n')
}

/**
 * Run the scenario.
 * @param options - idle window length in milliseconds.
 * @returns the report, also written to `.artifacts/reports`.
 */
export async function topicsScenario(options: { idleMs: number }): Promise<TopicsReport> {
  if (labProcesses().length === 0) throw new Error('the lab host is not running; run `pnpm lab start`')
  const failures: string[] = []
  const steps: Record<string, unknown> = {}
  const check = (condition: boolean, failure: string): void => { if (!condition) failures.push(failure) }
  const token = `quokka-${randomUUID().slice(0, 8)}`
  let lab: LabPage | undefined = await openLab()
  try {
    let page = lab.page
    await page.waitForTimeout(6_000)
    const sessionsBefore = await snapshotFiles([hostSessions])
    const citerBefore = await snapshotFiles([citerRoot])

    // 1. Ask in a new Topic from a selection: prepare creates the record, the tab's lease creates the log and agent.
    await selectReply(page, 'main')
    await page.getByRole('button', { name: /^(更多提问方式|More ways to ask Citer)$/u }).click()
    await page.getByRole('menuitem', { name: /^(在新 Topic 中提问|Ask in new Topic)$/u }).click()
    await page.locator('[data-citeciter-topic]').first().waitFor({ timeout: 30_000 })
    await page.waitForTimeout(5_000)
    const created = diffSnapshots(citerBefore, await snapshotFiles([citerRoot]))
    const recordFile = created.added.find(path => path.startsWith(join(citerRoot, 'catalog')) && path.endsWith('.json'))
    if (recordFile === undefined) throw new Error(`no catalog record appeared (${JSON.stringify(created)})`)
    const record = JSON.parse(await readFile(recordFile, 'utf8')) as { topicId: string; sourceId: string; title: { text: string }; model?: unknown }
    steps['created'] = { topicId: record.topicId, sourceId: record.sourceId, title: record.title.text, model: record.model }
    await screenshot(page, 'topics-01-seeded')

    // 2. A real turn that should read the source.
    const sent = await sendInTopic(page, `请先调用 read_source_session 读取被引用段落前后的对话，再用一句话说明这段话在讲什么。（标记 ${token}）`)
    steps['answered'] = { messages: sent }
    await screenshot(page, 'topics-02-answered')
    const afterTurn = await snapshotFiles([citerRoot])
    const logFile = topicFiles(afterTurn, record.topicId).find(path => /session\.v\d+\.jsonl$/u.test(path))
    if (logFile === undefined) throw new Error('the Topic log is not under Citer\'s topics root')
    const { header, events } = await readLog(logFile)
    // This scenario never changes the workspace. A non-repository may report a single diagnostic, not a file delta.
    const workspaceNotices = (rows: LogEvent[]) => rows.filter(event => event.type === 'user/message'
      && (event.data['source'] as { kind?: string } | undefined)?.kind === 'citeciter-workspace')
    const baseline = workspaceNotices(events)
    check(baseline.length <= 1 && baseline.every(event => typeof (event.data['source'] as { warning?: unknown }).warning === 'string'),
      'the first Topic message received changes before it had a baseline')
    const hostAfterTurn = await snapshotFiles([hostSessions])
    const hostDiff = diffSnapshots(sessionsBefore, hostAfterTurn)
    steps['hostSessionsAfterTurn'] = hostDiff
    check(hostDiff.added.length + hostDiff.removed.length + hostDiff.changed.length === 0, 'the host sessions folder changed while the Topic ran')
    check([...hostAfterTurn.keys()].every(path => !path.includes(record.topicId)), 'a Topic file appeared in the host sessions folder')

    const headerText = JSON.stringify(header)
    check(headerText.includes('"origin":"side"') && headerText.includes(record.sourceId), 'the Topic header is not origin side with the source as parent')
    const notices = events.filter(event => event.type === 'user/message' && (event.data['source'] as { kind?: string } | undefined)?.kind === 'citeciter-evidence')
    const records = notices.flatMap(event => ((event.data['source'] as { records?: unknown[] }).records ?? []))
    steps['evidence'] = { notices: notices.length, records, text: notices.map(event => textOf(event.data)) }
    check(notices.length >= 1, 'no evidence notice followed the quoted user message')
    check(records.length >= 1, 'the quote was not located in the source conversation')
    const calls = events.filter(event => event.type === 'tool/call').map(event => String(event.data['name']))
    steps['toolCalls'] = calls
    check(calls.includes('read_source_session'), 'the model did not call read_source_session')
    check(!events.some(event => event.type === 'session-log-deepseek/delivery-accepted'), 'the Topic log was uploaded (delivery-accepted event)')
    const sandbox = events.find(event => event.type === 'sandbox/mode')
    check((sandbox?.data['mode'] ?? '') === 'read-only', 'the new Topic did not start read-only')
    const system = events.filter(event => event.type === 'system/message')
    const systemBytes = system.map(event => Buffer.byteLength(textOf(event.data['message'] ?? event.data)))
    const requestHeader = events.find(event => event.type === 'request/header')
    const tools = ((requestHeader?.data['header'] as { tools?: { name?: string }[] } | undefined)?.tools ?? []).map(tool => String(tool.name))
    steps['prompt'] = { systemMessages: system.length, systemBytes, tools, toolSchemaBytes: Buffer.byteLength(JSON.stringify((requestHeader?.data['header'] as { tools?: unknown } | undefined)?.tools ?? [])) }
    check(systemBytes.length > 0 && Math.min(...systemBytes) > 0 && Math.max(...systemBytes) <= 6 * 1024, `the Topic system prompt is empty or exceeds 6 KiB (${systemBytes.join(', ')} bytes)`)
    check(tools.length > 0 && tools.every(name => ALLOWED_TOOLS.test(name)), `the Topic offers tools outside its allow-list: ${tools.join(', ')}`)

    // 3. Hidden from the session list: the unique token is not in any sidebar text outside the Topic tab.
    const leaked = await page.evaluate((needle) => {
      const panel = document.querySelector('[data-sidebar-right-panel]')
      const total = document.body.innerText.split(needle).length - 1
      const inPanel = panel === null ? 0 : (panel as HTMLElement).innerText.split(needle).length - 1
      return total - inPanel
    }, token)
    steps['sidebarLeaks'] = leaked
    check(leaked === 0, 'the Topic text appears outside its tab')

    // 4. No traffic while idle with the Topic open.
    const idle = await idleWindow(page, lab.traffic, options.idleMs)
    steps['idle'] = { ms: options.idleMs, events: idle.length, sample: idle.slice(0, 5).map(event => `${event.kind} ${event.head.slice(0, 100)}`) }
    check(idle.length === 0, `${String(idle.length)} network events while idle`)

    // 5. Restore after a host restart: the open tab's lease restores the Topic, and a new turn works.
    await lab.close()
    lab = undefined
    await stopLab()
    await startLab()
    lab = await openLab()
    page = lab.page
    await page.locator('[data-citeciter-topic]').first().waitFor({ timeout: 60_000 })
    await page.waitForFunction(() => {
      const visible = [...document.querySelectorAll<HTMLElement>('[data-citeciter-topic]')].find(element => element.offsetParent !== null)
      return (visible?.querySelectorAll('[data-text-interaction-source]').length ?? 0) >= 2
    }, null, { timeout: 60_000 })
    steps['restored'] = { messages: await topicMessages(page) }
    steps['afterRestart'] = { messages: await sendInTopic(page, '谢谢，请再用一句话总结。') }
    const repeated = workspaceNotices((await readLog(logFile)).events)
    steps['workspace'] = { baseline: baseline.length, afterRestart: repeated.length }
    check(repeated.length === baseline.length, 'an unchanged workspace produced another notice after restart')
    await screenshot(page, 'topics-03-restored')

    // 6. Delete from the home tab: only the Topic's files go, an identity-only receipt stays.
    await page.getByRole('button', { name: 'Citer', exact: true }).first().click()
    // Only this run's row: the lab also holds migrated copies of the owner's Topics, which must stay untouched.
    const row = page.locator(`[data-citeciter-topic-row="${record.topicId}"]`).filter({ visible: true }).first()
    await row.waitFor({ timeout: 10_000 })
    await row.locator('button').last().click()
    await page.getByRole('menuitem', { name: /^(删除…|Delete…)$/u }).click()
    const dialog = page.getByRole('dialog')
    await dialog.waitFor({ timeout: 5_000 })
    const confirmInput = dialog.locator('input')
    if (await confirmInput.count() > 0) await confirmInput.first().fill(record.topicId)
    await dialog.getByRole('button', { name: /^(删除|Delete|永久删除|Delete permanently)$/u }).click()
    await page.waitForTimeout(3_000)
    const afterDelete = await snapshotFiles([citerRoot])
    const remaining = [...afterDelete.keys()].filter(path => path.includes(record.topicId))
    const receipt = join(citerRoot, 'receipts', 'deleted', `${record.topicId}.json`)
    steps['deleted'] = { remaining, receipt: existsSync(receipt) ? JSON.parse(await readFile(receipt, 'utf8')) : null }
    check(remaining.length === 1 && remaining[0] === receipt, 'deletion left Topic files other than its receipt')

    const sessionsAfter = await snapshotFiles([hostSessions])
    const finalDiff = diffSnapshots(sessionsBefore, sessionsAfter)
    const source = [...sessionsBefore.keys()].filter(path => path.includes(record.sourceId))
    steps['source'] = { files: source, unchanged: source.every(path => sessionsAfter.get(path)?.sha256 === sessionsBefore.get(path)?.sha256), hostDiff: finalDiff }
    check(source.length > 0, 'the source log was not found in the host sessions folder')
    check(source.every(path => sessionsAfter.get(path)?.sha256 === sessionsBefore.get(path)?.sha256), 'the source log changed')
    steps['console'] = lab.console.filter(line => /citeciter|citer|error/iu.test(line)).slice(0, 20)
  } catch (error: unknown) {
    failures.push(`aborted: ${error instanceof Error ? error.message.split('\n')[0] ?? '' : String(error)}`)
    if (lab !== undefined) steps['abortShot'] = await screenshot(lab.page, 'topics-failed').catch(() => null)
  } finally {
    await lab?.close()
  }
  const directory = join(artifactsDir, 'reports')
  await mkdir(directory, { recursive: true })
  const report = join(directory, `topics-${new Date().toISOString().replace(/[:.]/gu, '-')}.json`)
  const result: TopicsReport = { passed: failures.length === 0, failures, steps, report }
  await writeFile(report, `${JSON.stringify(result, null, 2)}\n`)
  return result
}

/** Names of the files under Citer's root, for a quick look after a run. */
export async function citerTree(): Promise<string[]> {
  const out: string[] = []
  const visit = async (dir: string, prefix: string): Promise<void> => {
    if (!existsSync(dir)) return
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) await visit(join(dir, entry.name), `${prefix}${entry.name}/`)
      else out.push(`${prefix}${entry.name}`)
    }
  }
  await visit(citerRoot, '')
  return out
}
