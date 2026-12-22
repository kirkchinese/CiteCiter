/**
 * Performance scenario: the cost of Topics where the old Citer froze. It opens the largest migrated Topic of the lab
 * (time to first render and to a settled transcript), its board, and a new empty Topic, and measures each idle
 * window: network events, CPU time and memory of the lab host process, and main-thread time, script time, layouts and
 * JS heap of the page from the DevTools Performance domain. One streaming turn in the empty Topic is measured the
 * same way. The migrated Topics are copies of the owner's data: the scenario records only ids, sizes and numbers,
 * takes no screenshots, and sends nothing to a model from them.
 */
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { CDPSession, Page } from 'playwright-core'
import { dockFloatingPanels, openLab, type LabPage } from '../browser.ts'
import { deleteLabTopics } from '../cleanup.ts'
import { artifactsDir, citerRoot } from '../env.ts'
import { diffSnapshots, snapshotFiles } from '../files.ts'
import { labProcesses } from '../host.ts'
import { powershell } from '../run.ts'
import { idleWindow } from '../traffic.ts'

/** One measured window. */
export interface PerfWindow {
  readonly label: string
  readonly ms: number
  readonly networkEvents: number
  /** Up to three events of the window, for diagnosis. */
  readonly networkSample: string[]
  readonly hostCpuMs: number
  readonly hostCpuPercentOfOneCore: number
  readonly hostWorkingSetMiB: number
  readonly hostPrivateMiB: number
  readonly pageTaskMs: number
  readonly pageScriptMs: number
  readonly pageLayouts: number
  readonly pageStyleRecalcs: number
  readonly jsHeapUsedMiB: number
  readonly domNodes: number
  readonly listeners: number
}

/** Outcome of one run. */
export interface PerfReport {
  readonly passed: boolean
  readonly failures: string[]
  readonly target: { readonly topicId: string; readonly logBytes: number; readonly events: number } | undefined
  readonly timings: Record<string, number>
  readonly windows: PerfWindow[]
  readonly report: string
}

interface HostSample { readonly cpuMs: number; readonly workingSet: number; readonly privateBytes: number }

/** CPU time and memory of the lab host processes. */
function hostSample(): HostSample {
  const pids = labProcesses().map(process => process.pid)
  if (pids.length === 0) throw new Error('the lab host is not running')
  const output = powershell(`Get-Process -Id ${pids.join(',')} | ForEach-Object { "$($_.TotalProcessorTime.TotalMilliseconds)\`t$($_.WorkingSet64)\`t$($_.PrivateMemorySize64)" }`)
  return output.split(/\r?\n/u).filter(line => line !== '').map(line => line.split('\t').map(Number)).reduce<HostSample>(
    (sum, [cpu = 0, working = 0, priv = 0]) => ({ cpuMs: sum.cpuMs + cpu, workingSet: sum.workingSet + working, privateBytes: sum.privateBytes + priv }),
    { cpuMs: 0, workingSet: 0, privateBytes: 0 },
  )
}

/** Page metrics from the DevTools Performance domain. */
async function pageMetrics(cdp: CDPSession): Promise<Map<string, number>> {
  const { metrics } = await cdp.send('Performance.getMetrics')
  return new Map(metrics.map(metric => [metric.name, metric.value]))
}

const MIB = 1024 * 1024

/** The lab's own conversation and its JSONL folder. */
const LAB_SOURCE = 'session-4c7e3e18-641c-460e-bc0c-5c157af963dd'
const LAB_CWD = join(homedir(), 'Documents', 'deepseek-harness', 'default-workspace')
/** The folder name DSH's JSONL backend derives from that working directory. */
const LAB_CWD_DIR = `--${LAB_CWD.replace(/[:\\/]+/gu, '-')}--`

/**
 * Copy the largest migrated Topic into a new lab-owned Topic of the lab conversation, so it opens from the lab's home
 * tab. The import stays untouched and no owner folder is read. Run it only while the lab host is stopped, because
 * the host reads the catalog once per start. Reports ids and sizes only.
 * @returns the copy's id, its log size and event count, and the id it was copied from.
 */
export async function copyLargestMigrated(): Promise<{ topicId: string; logBytes: number; events: number; from: string }> {
  const largest = (await migratedTopics())[0]
  if (largest === undefined) throw new Error('the lab has no migrated Topic')
  const lines = (await readFile(largest.logFile, 'utf8')).split('\n').filter(line => line.trim() !== '')
  const header = JSON.parse(lines[0] ?? '{}') as Record<string, unknown>
  const topicId = `session-${randomUUID()}`
  const body = lines.slice(1).map(line => line.split(largest.topicId).join(topicId))
  const dir = join(citerRoot, 'topics', LAB_CWD_DIR, topicId)
  await mkdir(dir, { recursive: true })
  const logFile = join(dir, largest.logFile.split(/[\\/]/u).at(-1) ?? 'session.v4.jsonl')
  await writeFile(logFile, `${[JSON.stringify({ ...header, id: topicId, cwd: LAB_CWD, parentSession: LAB_SOURCE, origin: 'side' }), ...body].join('\n')}\n`)
  const now = Date.now()
  const record = {
    version: 1, topicId, sourceId: LAB_SOURCE, sourceCwd: LAB_CWD, createdAt: now, updatedAt: now, archivedAt: null,
    title: { text: 'perf copy of the largest migrated Topic', source: 'user' },
  }
  await writeFile(join(citerRoot, 'catalog', `${topicId}.json`), `${JSON.stringify(record, null, 2)}\n`)
  return { topicId, logBytes: (await stat(logFile)).size, events: body.length, from: largest.topicId }
}

/** Measure one window: either an idle wait or the duration of `during`. */
async function measure(lab: LabPage, cdp: CDPSession, label: string, ms: number, during?: () => Promise<void>): Promise<PerfWindow> {
  const host0 = hostSample()
  const page0 = await pageMetrics(cdp)
  const started = Date.now()
  let seen: { kind: string; head: string }[] = []
  if (during === undefined) seen = await idleWindow(lab.page, lab.traffic, ms)
  else await during()
  const elapsed = during === undefined ? ms : Date.now() - started
  const host1 = hostSample()
  const page1 = await pageMetrics(cdp)
  const delta = (name: string): number => (page1.get(name) ?? 0) - (page0.get(name) ?? 0)
  const round = (value: number): number => Math.round(value * 10) / 10
  return {
    label,
    ms: elapsed,
    networkEvents: seen.length,
    networkSample: seen.slice(0, 3).map(event => `${event.kind} ${event.head.slice(0, 120)}`),
    hostCpuMs: Math.round(host1.cpuMs - host0.cpuMs),
    hostCpuPercentOfOneCore: round((host1.cpuMs - host0.cpuMs) / elapsed * 100),
    hostWorkingSetMiB: round(host1.workingSet / MIB),
    hostPrivateMiB: round(host1.privateBytes / MIB),
    pageTaskMs: Math.round(delta('TaskDuration') * 1000),
    pageScriptMs: Math.round(delta('ScriptDuration') * 1000),
    pageLayouts: delta('LayoutCount'),
    pageStyleRecalcs: delta('RecalcStyleCount'),
    jsHeapUsedMiB: round((page1.get('JSHeapUsedSize') ?? 0) / MIB),
    domNodes: page1.get('Nodes') ?? 0,
    listeners: page1.get('JSEventListeners') ?? 0,
  }
}

/** Migrated Topics with their log size, largest first. Reads ids and sizes only. */
async function migratedTopics(): Promise<{ topicId: string; sourceId: string; logBytes: number; logFile: string }[]> {
  const sizes = new Map<string, { bytes: number; file: string }>()
  const visit = async (dir: string): Promise<void> => {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name)
      if (entry.isDirectory()) await visit(path)
      else if (/^session\.v\d+\.jsonl$/u.test(entry.name)) sizes.set(dir.split(/[\\/]/u).at(-1) ?? '', { bytes: (await stat(path)).size, file: path })
    }
  }
  if (existsSync(join(citerRoot, 'topics'))) await visit(join(citerRoot, 'topics'))
  const out: { topicId: string; sourceId: string; logBytes: number; logFile: string }[] = []
  for (const name of await readdir(join(citerRoot, 'catalog'))) {
    if (!name.endsWith('.json') || name.endsWith('.deleting.json')) continue
    const record = JSON.parse(await readFile(join(citerRoot, 'catalog', name), 'utf8')) as { topicId?: string; sourceId?: string; migratedFrom?: unknown; archivedAt?: number | null }
    const size = record.topicId === undefined ? undefined : sizes.get(record.topicId)
    if (record.migratedFrom !== undefined && record.archivedAt === null && size !== undefined && record.sourceId !== undefined) {
      out.push({ topicId: record.topicId as string, sourceId: record.sourceId, logBytes: size.bytes, logFile: size.file })
    }
  }
  return out.sort((a, b) => b.logBytes - a.logBytes)
}

/** Messages rendered in the visible Topic tab. */
function visibleTopicMessages(page: Page): Promise<number> {
  return page.evaluate(() => {
    const visible = [...document.querySelectorAll<HTMLElement>('[data-citeciter-topic]')].find(element => element.offsetParent !== null)
    return visible?.querySelectorAll('[data-text-interaction-source]').length ?? -1
  })
}

/** Wait until the visible Topic shows at least `count` messages and the count holds for `quietMs`. */
async function settled(page: Page, count: number, timeoutMs: number, quietMs = 1500): Promise<number> {
  const deadline = Date.now() + timeoutMs
  let last = -1
  let since = Date.now()
  for (;;) {
    const now = await visibleTopicMessages(page)
    if (now !== last) {
      last = now
      since = Date.now()
    }
    if (now >= count && Date.now() - since >= quietMs) return now
    if (Date.now() > deadline) throw new Error(`the Topic showed ${String(now)} messages, expected ${String(count)}`)
    await page.waitForTimeout(100)
  }
}

/** Open the home tab of the conversation in the main pane. */
async function openHome(page: Page): Promise<void> {
  const home = page.locator('[data-citeciter-home]').filter({ visible: true }).first()
  // The header button toggles the home tab, so it is pressed only while the tab is not shown.
  if (await home.count() === 0) await page.getByRole('button', { name: 'Citer', exact: true }).first().click()
  await home.waitFor({ timeout: 15_000 })
}

/**
 * Run the scenario.
 * @param options - idle window length in milliseconds.
 * @returns the report, also written to `.artifacts/reports`.
 */
export async function perfScenario(options: { idleMs: number; topicId?: string | undefined }): Promise<PerfReport> {
  const failures: string[] = []
  const timings: Record<string, number> = {}
  const windows: PerfWindow[] = []
  let target: PerfReport['target']
  let emptyTopicId: string | undefined
  const lab = await openLab()
  const { page } = lab
  try {
    const cdp = await lab.context.newCDPSession(page)
    await cdp.send('Performance.enable')
    await page.waitForTimeout(8_000)
    timings['dockedPanels'] = await dockFloatingPanels(page)
    windows.push(await measure(lab, cdp, 'baseline (page as restored)', options.idleMs))

    // A new empty Topic of the lab's own conversation.
    const own = (await page.evaluate(() => [...document.querySelectorAll('[data-row-key]')].map(element => element.getAttribute('data-row-key') ?? '')))
      .find(key => key.includes('session-4c7e3e18-641c-460e-bc0c-5c157af963dd'))
    if (own !== undefined) await page.locator(`[data-row-key="${own}"]`).first().click({ timeout: 5_000 }).catch((_notClickable: unknown) => undefined)
    await page.waitForTimeout(3_000)
    await openHome(page)
    const catalogBefore = await snapshotFiles([join(citerRoot, 'catalog')])
    const emptyOpened = Date.now()
    await page.getByRole('button', { name: /^(新 Topic|New Topic)$/u }).first().click()
    await page.locator('[data-citeciter-topic] [contenteditable="true"]').filter({ visible: true }).first().waitFor({ timeout: 60_000 })
    timings['emptyTopicComposerMs'] = Date.now() - emptyOpened
    const added = diffSnapshots(catalogBefore, await snapshotFiles([join(citerRoot, 'catalog')])).added.find(path => path.endsWith('.json'))
    emptyTopicId = added === undefined ? undefined : (JSON.parse(await readFile(added, 'utf8')) as { topicId: string }).topicId
    await page.waitForTimeout(3_000)
    windows.push(await measure(lab, cdp, 'empty Topic open, idle', options.idleMs))

    // One streaming turn in the empty Topic, before any other Topic is open: the composer must be the only visible
    // one, because a prompt typed into a migrated Topic would send the owner's data to the model.
    const editors = page.locator('[data-citeciter-topic] [contenteditable="true"]').filter({ visible: true })
    if (await editors.count() !== 1) throw new Error(`expected one visible Topic composer, found ${String(await editors.count())}`)
    if (emptyTopicId === undefined) throw new Error('the empty Topic has no catalog record')
    const editor = page.locator(`[data-citeciter-topic="${emptyTopicId}"] [contenteditable="true"]`).filter({ visible: true }).first()
    await editor.click()
    await page.keyboard.type('请用大约 300 字解释哈希表为什么平均查找是 O(1)，不要调用任何工具。')
    // The turn ends when its turn/end reaches the Topic log; the title request that follows a first turn gets 10 s.
    const turnEnds = async (): Promise<number> => {
      if (emptyTopicId === undefined) return 0
      const dir = join(citerRoot, 'topics', LAB_CWD_DIR, emptyTopicId)
      if (!existsSync(dir)) return 0
      const name = (await readdir(dir)).find(file => /^session\.v\d+\.jsonl$/u.test(file))
      return name === undefined ? 0 : (await readFile(join(dir, name), 'utf8')).split('"type":"turn/end"').length - 1
    }
    const endsBefore = await turnEnds()
    windows.push(await measure(lab, cdp, 'empty Topic, one streaming turn', 0, async () => {
      await page.keyboard.press('Enter')
      const deadline = Date.now() + 240_000
      while (await turnEnds() <= endsBefore) {
        if (Date.now() > deadline) throw new Error('the streaming turn did not end')
        await page.waitForTimeout(250)
      }
    }))
    await page.waitForTimeout(10_000)
    windows.push(await measure(lab, cdp, 'after the turn, idle', options.idleMs))

    const rowKeys = await page.evaluate(() => [...document.querySelectorAll('[data-row-key]')].map(element => element.getAttribute('data-row-key') ?? ''))
    // The given Topic (a lab-owned copy of the largest migrated one), else the largest migrated Topic whose source
    // is in the sidebar.
    let candidate: { topicId: string; sourceId: string; logBytes: number; logFile: string } | undefined
    if (options.topicId !== undefined) {
      const dir = join(citerRoot, 'topics', LAB_CWD_DIR, options.topicId)
      const file = join(dir, (await readdir(dir)).find(name => /^session\.v\d+\.jsonl$/u.test(name)) ?? 'session.v4.jsonl')
      candidate = { topicId: options.topicId, sourceId: LAB_SOURCE, logBytes: (await stat(file)).size, logFile: file }
    } else {
      candidate = (await migratedTopics()).find(topic => rowKeys.some(key => key.includes(topic.sourceId)))
    }
    if (candidate === undefined) throw new Error('no migrated Topic has its source in the sidebar; use `pnpm lab perf --copy-largest`')
    const events = (await readFile(candidate.logFile, 'utf8')).split('\n').filter(line => line.trim() !== '').length
    target = { topicId: candidate.topicId, logBytes: candidate.logBytes, events }
    await page.locator(`[data-row-key*="${candidate.sourceId}"]`).first().click({ timeout: 10_000 }).catch((_notClickable: unknown) => undefined)
    await page.waitForTimeout(3_000)
    await openHome(page)
    const row = page.locator(`[data-citeciter-topic-row="${candidate.topicId}"]`).filter({ visible: true }).first()
    await row.waitFor({ timeout: 15_000 })
    const opened = Date.now()
    await row.locator('button').first().click()
    await page.waitForFunction(() => [...document.querySelectorAll<HTMLElement>('[data-citeciter-topic]')].some(element => element.offsetParent !== null && element.querySelector('[data-text-interaction-source]') !== null), null, { timeout: 120_000 })
    timings['largeTopicFirstRenderMs'] = Date.now() - opened
    timings['largeTopicMessages'] = await settled(page, 1, 120_000)
    timings['largeTopicSettledMs'] = Date.now() - opened
    windows.push(await measure(lab, cdp, 'large Topic open, idle', options.idleMs))

    // Citer shows the selected Topic inside its workspace tab. Only separate tabs have a Topic context menu.
    const bar = page.locator(`[data-citeciter-topic="${candidate.topicId}"] [data-citeciter-bar]`).filter({ visible: true })
    const boardItem = bar.getByRole('button', { name: /^(打开黑板|Open board)$/u })
    const boardOpened = Date.now()
    await boardItem.click({ timeout: 10_000 })
    await page.locator(`[data-citeciter-board="${candidate.topicId}"]`).filter({ visible: true }).waitFor({ timeout: 60_000 })
    timings['boardVisibleMs'] = Date.now() - boardOpened
    await page.waitForTimeout(3_000)
    windows.push(await measure(lab, cdp, 'large Topic board open, idle', options.idleMs))


    for (const window of windows) {
      if (window.label.includes('idle') && window.networkEvents > 0) failures.push(`${window.label}: ${String(window.networkEvents)} network events`)
      if (window.label.includes('idle') && window.pageTaskMs > window.ms * 0.02) failures.push(`${window.label}: page main thread busy ${String(window.pageTaskMs)} ms`)
    }
  } catch (error: unknown) {
    failures.push(`aborted: ${error instanceof Error ? error.message.split('\n')[0] ?? '' : String(error)}`)
  } finally {
    await lab.close()
  }
  // This run's own Topics (the empty one, a perf copy) go in a fresh page.
  const cleanup = await deleteLabTopics([emptyTopicId, options.topicId].filter((id): id is string => id !== undefined))
  for (const [id, outcome] of Object.entries(cleanup)) if (outcome !== 'deleted') failures.push(`test Topic ${id}: ${outcome}`)
  const directory = join(artifactsDir, 'reports')
  await mkdir(directory, { recursive: true })
  const report = join(directory, `perf-${new Date().toISOString().replace(/[:.]/gu, '-')}.json`)
  const result: PerfReport = { passed: failures.length === 0, failures, target, timings, windows, report }
  await writeFile(report, `${JSON.stringify(result, null, 2)}\n`)
  return result
}
