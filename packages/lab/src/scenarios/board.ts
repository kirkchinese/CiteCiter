/**
 * Board scenario (task-10): a real model teaches on the board in a lab Topic. For each prompt it asks in a new Topic
 * from a selection, sends the prompt, and records when the board opened, when each provisional beat reached the board
 * (the live tap's cadence, spike S3), when the call committed and how the Topic log pinned it. It then replays the
 * lecture from the start with screenshots, quotes "ask about this moment" into the composer without sending, and
 * checks that an idle board sends and receives nothing. Requires a running lab host and an open conversation with a
 * settled reply.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Page } from 'playwright-core'
import { openLab, screenshot, type LabPage } from '../browser.ts'
import { artifactsDir, citerRoot } from '../env.ts'
import { diffSnapshots, snapshotFiles } from '../files.ts'
import { labProcesses } from '../host.ts'
import { idleWindow } from '../traffic.ts'

/** Outcome of one run. */
export interface BoardReport {
  readonly passed: boolean
  readonly failures: string[]
  readonly lectures: Record<string, unknown>[]
  readonly report: string
}

/** Prompts of the three lectures: mathematics, computing, humanities. */
const PROMPTS: readonly { readonly name: string; readonly text: string }[] = [
  { name: 'pythagoras', text: '请用黑板讲解勾股定理：画一个直角三角形并标出 a、b、c，写出 a²+b²=c²，用一个 3-4-5 的例子验证，中间加一个小问题。' },
  { name: 'binary-search', text: '请用黑板讲解二分查找：写出关键代码，用一个有序数组演示 lo、hi、mid 如何移动，最后说明为什么是 O(log n)。' },
  { name: 'analects', text: '请用黑板讲解《论语》“学而时习之，不亦说乎”：先写原文，再逐字解释“时”“习”“说”，最后给出译文。' },
]

/** Triple-click the first paragraph of the last settled reply in the main conversation. */
async function selectMainReply(page: Page): Promise<void> {
  const box = await page.evaluate(() => {
    const sources = [...document.querySelectorAll('[data-text-interaction-source]')]
      .filter(element => element.closest('[data-citeciter-topic]') === null)
      .filter(element => element.querySelector('p') !== null)
    const paragraph = sources.at(-1)?.querySelector('p')
    if (paragraph === null || paragraph === undefined) return null
    paragraph.scrollIntoView({ block: 'center' })
    const rect = paragraph.getBoundingClientRect()
    return { x: rect.left + Math.min(rect.width / 2, 120), y: rect.top + 8 }
  })
  if (box === null) throw new Error('no settled reply in the main conversation')
  await page.mouse.click(box.x, box.y, { clickCount: 3 })
  await page.locator('[data-selection-action-bar]').waitFor({ state: 'visible', timeout: 10_000 })
}

/** Install a recorder of board attribute changes, timed on the page clock. */
async function watchBoard(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { __boardLog?: { t: number; state: string; beats: number; live: string; connection: string }[]; __boardObserver?: MutationObserver }
    w.__boardObserver?.disconnect()
    w.__boardLog = []
    const record = (): void => {
      const board = [...document.querySelectorAll<HTMLElement>('[data-citeciter-board]')].find(element => element.offsetParent !== null)
      if (board === undefined) return
      const entry = { t: performance.now(), state: board.dataset['state'] ?? '', beats: Number(board.dataset['beats'] ?? 0), live: board.dataset['live'] ?? '', connection: board.dataset['connection'] ?? '' }
      const last = w.__boardLog!.at(-1)
      if (last === undefined || last.state !== entry.state || last.beats !== entry.beats || last.live !== entry.live || last.connection !== entry.connection) w.__boardLog!.push(entry)
    }
    w.__boardObserver = new MutationObserver(record)
    w.__boardObserver.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-state', 'data-beats', 'data-live', 'data-connection'] })
    record()
  })
}

interface LogEvent {
  readonly type: string
  readonly seq: number
  readonly data: Record<string, unknown>
}

async function topicLog(topicId: string): Promise<LogEvent[]> {
  const states = await snapshotFiles([citerRoot])
  const file = [...states.keys()].find(path => path.includes(topicId) && /session\.v\d+\.jsonl$/u.test(path))
  if (file === undefined) return []
  return (await readFile(file, 'utf8')).split('\n').filter(line => line.trim() !== '')
    .map(line => JSON.parse(line) as Record<string, unknown>)
    .filter((record): record is LogEvent & Record<string, unknown> => typeof record['type'] === 'string' && typeof record['seq'] === 'number') as unknown as LogEvent[]
}

/** Close every floating board panel, so none covers the main conversation. */
async function closeFloatingBoards(page: Page): Promise<void> {
  const floats = page.locator('[data-dockkit-float]').filter({ has: page.locator('[data-citeciter-board]') })
  for (let n = await floats.count(); n > 0; n -= 1) {
    // Stacked panels cover each other's buttons, so the click goes to the element itself.
    await floats.first().getByRole('button', { name: /关闭|Close/u }).first().dispatchEvent('click')
    await page.waitForTimeout(300)
  }
}

/** Where the visible board of a Topic is on screen, and whether it floats. */
function boardPlacement(page: Page, topicId: string): Promise<{ floating: boolean; x: number; y: number; width: number; height: number }> {
  return page.evaluate((id) => {
    const board = [...document.querySelectorAll<HTMLElement>('[data-citeciter-board]')].find(element => element.dataset['citeciterBoard'] === id && element.offsetParent !== null)
    if (board === undefined) return { floating: false, x: 0, y: 0, width: 0, height: 0 }
    const rect = board.getBoundingClientRect()
    return { floating: board.closest('[data-dockkit-float]') !== null, x: Math.round(rect.left), y: Math.round(rect.top), width: Math.round(rect.width), height: Math.round(rect.height) }
  }, topicId)
}

/** Drag the actual DSH resize handle. The canvas and controls must fit even in a shorter-than-wide floating panel. */
export async function checkBoardFit(page: Page, topicId: string, shots: string): Promise<void> {
  const board = page.locator(`[data-citeciter-board="${topicId}"]`)
  const pane = page.locator('[data-dockkit-float]').filter({ has: board })
  const viewport = page.viewportSize()!
  await page.setViewportSize({ width: Math.max(viewport.width, 1800), height: 1560 })
  try {
    for (const [width, height] of [[1008, 702], [640, 1400], [1000, 420]] as const) {
      const box = await pane.boundingBox()
      if (box === null) throw new Error('board is not floating')
      await page.mouse.move(box.x + box.width - 7, box.y + box.height - 7)
      await page.mouse.down()
      try { await page.mouse.move(box.x + width - 7, box.y + height - 7, { steps: 10 }) }
      finally { await page.mouse.up() }
      await page.waitForFunction(({ id, width, height }) => {
        const panel = document.querySelector(`[data-citeciter-board="${id}"]`)?.closest('[data-dockkit-float]')?.getBoundingClientRect()
        return panel !== undefined && Math.abs(panel.width - width) < 2 && Math.abs(panel.height - height) < 2
      }, { id: topicId, width, height }, { timeout: 4_000 })
      await pane.screenshot({ path: join(shots, `${width}x${height}.png`) })
      const ok = await board.evaluate((element, tall) => {
        const rect = element.closest('[data-dockkit-float]')!.getBoundingClientRect()
        const canvas = element.querySelector('canvas')!.getBoundingClientRect()
        const controls = element.querySelectorAll('[data-board-transport] :is(button, input, select)')
        const outline = element.querySelector('[data-board-outline]')
        return controls.length >= 7 && canvas.height > 100 && Math.abs(canvas.height * 16 / 9 - canvas.width) < 1
          && (!tall || (outline !== null && outline.clientHeight > 100))
          && [canvas, ...Array.from(controls, control => control.getBoundingClientRect())].every(r =>
            r.left >= rect.left && r.right <= rect.right && r.top >= rect.top && r.bottom <= rect.bottom)
      }, height > 1000)
      if (!ok) throw new Error(`canvas, outline or controls do not fit ${width}×${height}`)
    }
  } finally { await page.setViewportSize(viewport) }
}

/**
 * When the model's tool-call arguments arrived, from one logged `assistant/message` stream (spike S3): single chunks
 * carry `time`, compressed runs carry `time0` and gaps `dt`.
 * @returns one summary per message that streamed tool arguments.
 */
function toolArgumentTimes(stream: unknown): { deltas: number; spanMs: number; maxGapMs: number }[] {
  if (!Array.isArray(stream)) return []
  const times: number[] = []
  for (const entry of stream as Record<string, unknown>[]) {
    const chunk = entry['chunk'] as { type?: string } | undefined
    if (entry['type'] === 'chunk' && chunk?.type === 'tool-call-delta' && typeof entry['time'] === 'number') times.push(entry['time'])
    else if (typeof entry['type'] === 'string' && entry['type'].startsWith('tool') && typeof entry['time0'] === 'number' && Array.isArray(entry['dt'])) {
      let t = entry['time0']
      for (const gap of entry['dt'] as number[]) { t += gap; times.push(t) }
    }
  }
  if (times.length === 0) return []
  times.sort((a, b) => a - b)
  let maxGap = 0
  for (let i = 1; i < times.length; i += 1) maxGap = Math.max(maxGap, times[i]! - times[i - 1]!)
  return [{ deltas: times.length, spanMs: times.at(-1)! - times[0]!, maxGapMs: maxGap }]
}

/** One `speak` stream as the page saw it on the wire. */
interface SpeechStream {
  readonly text: string
  readonly openAt: number
  firstAudioAt?: number
  sampleRate: number
  readonly chunks: string[]
  failed?: unknown
}

/** The first nested object that satisfies `test`, searched depth first. */
function findNested(value: unknown, test: (record: Record<string, unknown>) => boolean, depth = 0): Record<string, unknown> | undefined {
  if (depth > 6 || value === null || typeof value !== 'object') return undefined
  if (!Array.isArray(value) && test(value as Record<string, unknown>)) return value as Record<string, unknown>
  for (const child of Object.values(value as Record<string, unknown>)) {
    const found = findNested(child, test, depth + 1)
    if (found !== undefined) return found
  }
  return undefined
}

/**
 * Record the `speak` streams of the page from their WebSocket frames (`open` with the text, then `item` frames).
 * @returns stop, which detaches and returns the streams by stream id.
 */
function captureSpeech(lab: LabPage): { stop(): Map<string, SpeechStream> } {
  const streams = new Map<string, SpeechStream>()
  const parse = (payload: string): Record<string, unknown> | undefined => {
    try { return JSON.parse(payload) as Record<string, unknown> } catch (_notJson: unknown) { return undefined }
  }
  const sent = (event: { response: { payloadData: string } }): void => {
    const frame = parse(event.response.payloadData)
    if (frame?.['type'] !== 'open' || typeof frame['streamId'] !== 'string' || !JSON.stringify(frame['endpoint'] ?? '').includes('speak')) return
    const input = findNested(frame['payload'], record => typeof record['text'] === 'string' && typeof record['topicId'] === 'string')
    if (input !== undefined) streams.set(frame['streamId'], { text: input['text'] as string, openAt: Date.now(), sampleRate: 0, chunks: [] })
  }
  const received = (event: { response: { payloadData: string } }): void => {
    const frame = parse(event.response.payloadData)
    const stream = typeof frame?.['streamId'] === 'string' ? streams.get(frame['streamId']) : undefined
    if (stream === undefined || frame?.['type'] !== 'item') return
    const value = findNested(frame['value'], record => record['type'] === 'format' || record['type'] === 'audio' || record['type'] === 'failed')
    if (value?.['type'] === 'format') stream.sampleRate = Number(value['sampleRate'])
    else if (value?.['type'] === 'audio' && typeof value['data'] === 'string') {
      stream.firstAudioAt ??= Date.now()
      stream.chunks.push(value['data'])
    } else if (value?.['type'] === 'failed') stream.failed = { code: value['code'], message: value['message'] }
  }
  lab.traffic.session.on('Network.webSocketFrameSent', sent)
  lab.traffic.session.on('Network.webSocketFrameReceived', received)
  return {
    stop() {
      lab.traffic.session.off('Network.webSocketFrameSent', sent)
      lab.traffic.session.off('Network.webSocketFrameReceived', received)
      return streams
    },
  }
}

/** Centers (ms) of pauses of at least 140 ms inside 16-bit PCM, leading and trailing silence excluded. */
function pausesOf(pcm: Buffer, sampleRate: number): number[] {
  const window = Math.round(sampleRate * 0.02)
  const levels: number[] = []
  for (let start = 0; start + window * 2 <= pcm.length; start += window * 2) {
    let sum = 0
    for (let i = 0; i < window; i += 1) { const s = pcm.readInt16LE(start + i * 2) / 32768; sum += s * s }
    levels.push(Math.sqrt(sum / window))
  }
  const loud = [...levels].sort((a, b) => a - b)[Math.floor(levels.length * 0.95)] ?? 0
  const silent = levels.map(level => level < loud * 0.06)
  const first = silent.indexOf(false)
  const last = silent.lastIndexOf(false)
  const pauses: number[] = []
  let run = -1
  for (let i = first; i <= last; i += 1) {
    if (silent[i] === true && run < 0) run = i
    if (silent[i] !== true && run >= 0) {
      if (i - run >= 7) pauses.push(((run + i) / 2) * 20)
      run = -1
    }
  }
  return pauses
}

/**
 * Narration measurements: first audio after Play, per-beat billing units (a Chinese character counts two), audio
 * length, and how far clause pauses fall from where a uniform speaking rate (the player's cue mapping) puts them.
 */
function analyzeSpeech(streams: Map<string, SpeechStream>, playAt: number) {
  const rows = [...streams.values()].map((stream) => {
    const pcm = Buffer.concat(stream.chunks.map(chunk => Buffer.from(chunk, 'base64')))
    const durationMs = stream.sampleRate > 0 ? pcm.length / 2 / stream.sampleRate * 1000 : 0
    const chars = [...stream.text]
    const units = chars.reduce((sum, char) => sum + (/[\u3400-\u9fff\uf900-\ufaff]/u.test(char) ? 2 : 1), 0)
    const marks = chars.flatMap((char, i) => /[，、；：,;:]/u.test(char) && i < chars.length - 1 ? [i] : [])
    const pauses = stream.sampleRate > 0 ? pausesOf(pcm, stream.sampleRate) : []
    const cueErrorsMs = pauses.length === marks.length ? marks.map((at, i) => Math.round(Math.abs(pauses[i]! - (at + 1) / chars.length * durationMs))) : []
    return {
      chars: chars.length,
      units,
      openToFirstAudioMs: stream.firstAudioAt === undefined ? null : stream.firstAudioAt - stream.openAt,
      durationMs: Math.round(durationMs),
      clauses: marks.length,
      pauses: pauses.length,
      cueErrorsMs,
      ...(stream.failed === undefined ? {} : { failed: stream.failed }),
    }
  })
  const firsts = [...streams.values()].flatMap(stream => stream.firstAudioAt === undefined ? [] : [stream.firstAudioAt])
  return { streams: rows.length, firstAudioAfterPlayMs: firsts.length === 0 ? null : Math.min(...firsts) - playAt, rows }
}

/**
 * Teach one prompt in a new Topic and replay it.
 * @returns what was measured.
 */
async function lecture(lab: LabPage, prompt: { name: string; text: string }, check: (condition: boolean, failure: string) => void, voice = false): Promise<Record<string, unknown>> {
  const page = lab.page
  const before = await snapshotFiles([citerRoot])
  // Earlier Topics may still show in other panes: mark them, so the prompt goes to the new one.
  await page.evaluate(() => { for (const element of document.querySelectorAll('[data-citeciter-topic]')) element.setAttribute('data-lab-seen', '') })
  await selectMainReply(page)
  await page.getByRole('button', { name: /^(更多提问方式|More ways to ask Citer)$/u }).click()
  await page.getByRole('menuitem', { name: /^(在新 Topic 中提问|Ask in new Topic)$/u }).click()
  await page.locator('[data-citeciter-topic]:not([data-lab-seen])').first().waitFor({ timeout: 30_000 })
  await page.waitForTimeout(4_000)
  const created = diffSnapshots(before, await snapshotFiles([citerRoot]))
  const recordFile = created.added.find(path => path.startsWith(join(citerRoot, 'catalog')) && path.endsWith('.json'))
  if (recordFile === undefined) throw new Error('no Topic record appeared')
  const { topicId } = JSON.parse(await readFile(recordFile, 'utf8')) as { topicId: string }

  // Send the prompt and follow the board.
  lab.traffic.phase(`lecture-${prompt.name}`)
  const turnsBefore = (await topicLog(topicId)).filter(event => event.type === 'turn/end').length
  const sentAt = await page.evaluate(() => performance.now())
  const editor = page.locator('[data-citeciter-topic] [contenteditable="true"]').filter({ visible: true })
  if (await editor.count() !== 1 || !await editor.evaluate((el, id) => el.closest('[data-citeciter-topic]')?.getAttribute('data-citeciter-topic') === id, topicId)) throw new Error('the only visible Topic editor must be the newly created lab Topic')
  await editor.click()
  await page.keyboard.press('End')
  await page.keyboard.type(prompt.text)
  await page.keyboard.press('Enter')
  await page.locator(`[data-citeciter-board="${topicId}"]`).waitFor({ timeout: 180_000 })
  const openedAt = await page.evaluate(() => performance.now())
  await watchBoard(page)
  await page.waitForTimeout(1_500)
  const placement = await boardPlacement(page, topicId)
  check(placement.width >= 600, `${prompt.name}: the board opened ${String(Math.round(placement.width))} px wide`)
  await page.waitForTimeout(6_000)
  await screenshot(page, `board-${prompt.name}-01-writing`)
  // The turn ends when the Topic log records it, wherever the Topic and the board are on screen.
  const deadline = Date.now() + 480_000
  while ((await topicLog(topicId)).filter(event => event.type === 'turn/end').length <= turnsBefore) {
    if (Date.now() > deadline) throw new Error('the Topic turn did not end within 8 minutes')
    await page.waitForTimeout(3_000)
  }
  await page.waitForTimeout(3_000)
  const settledAt = await page.evaluate(() => performance.now())
  const boardLog = await page.evaluate(() => (window as unknown as { __boardLog?: unknown[] }).__boardLog ?? [])
  await screenshot(page, `board-${prompt.name}-02-settled`)

  // What the log pinned.
  const events = await topicLog(topicId)
  const turn = events.slice(events.findLastIndex(event => event.type === 'turn/start'))
  const usage = turn.filter(event => event.type === 'assistant/message').reduce((sum, event) => {
    const u = event.data['usage'] as { inputTokens?: number; outputTokens?: number; cacheReadTokens?: number } | undefined
    return { steps: sum.steps + 1, prompt: sum.prompt + (u?.inputTokens ?? 0) + (u?.cacheReadTokens ?? 0), cached: sum.cached + (u?.cacheReadTokens ?? 0), output: sum.output + (u?.outputTokens ?? 0) }
  }, { steps: 0, prompt: 0, cached: 0, output: 0 })
  const cadence = turn.filter(event => event.type === 'assistant/message').flatMap(event => toolArgumentTimes(event.data['stream']))
  const calls = events.filter(event => event.type === 'tool/call' && event.data['name'] === 'board_lecture')
  const results = events.filter(event => event.type === 'tool/result' && calls.some(call => call.data['callId'] === (event.data['message'] as { toolCallId?: string }).toolCallId))
  const pinned = results.map((event) => {
    const meta = event.data['meta'] as { accepted?: number; beats?: unknown[]; sceneTitle?: string } | undefined
    const message = event.data['message'] as { isError?: boolean; content?: { type: string; text?: string }[] }
    return { accepted: meta?.accepted ?? 0, title: meta?.sceneTitle ?? '', isError: message.isError === true, text: (message.content ?? []).map(block => block.text ?? '').join('\n').slice(0, 400) }
  })
  const requestHeader = events.find(event => event.type === 'request/header')
  const tools = ((requestHeader?.data['header'] as { tools?: { name?: string }[] } | undefined)?.tools ?? [])
  const toolBytes = Object.fromEntries(tools.map(tool => [String(tool.name), Buffer.byteLength(JSON.stringify(tool))]))
  check(calls.length > 0, `${prompt.name}: the model did not call board_lecture`)
  check(pinned.some(result => !result.isError && result.accepted > 0), `${prompt.name}: no board_lecture call was accepted`)

  // Replay from the start, then ask about a moment.
  const board = page.locator(`[data-citeciter-board="${topicId}"]`)
  const beats = Number(await board.getAttribute('data-beats') ?? 0)
  check(beats > 0, `${prompt.name}: the board shows no beats`)
  await board.locator('input[type="range"]').fill('0')
  const speech = voice ? captureSpeech(lab) : null
  const playAt = Date.now()
  await board.getByRole('button', { name: /^(播放|Play|重播|Replay)$/u }).click()
  const shots: string[] = []
  const positions: number[] = []
  for (let i = 0; i < (voice ? 8 : 4); i += 1) {
    await page.waitForTimeout(voice ? 5_000 : 4_000)
    positions.push(Number(await board.locator('input[type="range"]').inputValue()))
    shots.push(await screenshot(page, `board-${prompt.name}-03-replay-${i}`))
  }
  const voiceReport = speech === null ? null : {
    ...analyzeSpeech(speech.stop(), playAt),
    // The lecture keeps playing whether or not narration works.
    positionsMs: positions,
    notice: await board.locator('[data-tone="warn"]').first().textContent({ timeout: 1_000 }).catch(() => null),
  }
  await board.getByRole('button', { name: /^(就此刻提问|Ask about this moment)$/u }).click()
  await page.waitForTimeout(1_500)
  const composer = await page.evaluate(() => {
    const visible = [...document.querySelectorAll<HTMLElement>('[data-citeciter-topic]')].find(element => element.offsetParent !== null)
    return visible?.querySelector('[contenteditable="true"]')?.closest('form, [data-composer], div')?.textContent?.slice(0, 400) ?? ''
  })
  await screenshot(page, `board-${prompt.name}-04-asked`)

  // An idle board costs nothing.
  const idle = await idleWindow(page, lab.traffic, 20_000)
  check(idle.length === 0, `${prompt.name}: ${String(idle.length)} network events while the board was idle`)

  const firstLive = (boardLog as { t: number; beats: number }[]).find(entry => entry.beats > 0)

  // Class mode: DSH's own fullscreen, then back to where the board was.
  await board.getByRole('button', { name: /^(上课模式|Class mode)$/u }).click()
  await page.waitForTimeout(1_500)
  const classMode = await boardPlacement(page, topicId)
  await screenshot(page, `board-${prompt.name}-05-class-mode`)
  check(classMode.width >= 800, `${prompt.name}: class mode shows the board ${String(Math.round(classMode.width))} px wide`)
  await board.getByRole('button', { name: /^(退出上课模式|Leave class mode)$/u }).click()
  await page.waitForTimeout(1_500)
  const afterClass = await boardPlacement(page, topicId)
  await screenshot(page, `board-${prompt.name}-06-after-class-mode`)
  check(!placement.floating || afterClass.floating, `${prompt.name}: the board did not float again after class mode`)
  if (afterClass.floating) await checkBoardFit(page, topicId, join(artifactsDir, 'shots'))
  // Close this board so it does not cover the next lecture's selection.
  await closeFloatingBoards(page)

  return {
    name: prompt.name,
    topicId,
    ...(voiceReport === null ? {} : { voice: voiceReport }),
    timing: {
      openedAfterSendMs: Math.round(openedAt - sentAt),
      firstBeatAfterSendMs: firstLive === undefined ? null : Math.round(firstLive.t - sentAt),
      settledAfterSendMs: Math.round(settledAt - sentAt),
    },
    usage: { ...usage, total: usage.prompt + usage.output },
    toolArguments: cadence,
    placement: { opened: placement, classMode, afterClass },
    boardLog: (boardLog as { t: number }[]).map(entry => ({ ...entry, t: Math.round(entry.t - sentAt) })),
    calls: calls.length,
    pinned,
    toolBytes,
    beats,
    composer,
    shots,
    idleEvents: idle.length,
  }
}

/**
 * Play an existing Topic's lecture from its first transcript card with narration on, and measure the speech (S4).
 * @param options - the Topic and how long to listen.
 * @returns the measurements, also written to `.artifacts/reports`.
 */
export async function voiceScenario(options: { topicId: string; seconds: number }): Promise<Record<string, unknown>> {
  if (labProcesses().length === 0) throw new Error('the lab host is not running; run `pnpm lab start`')
  const lab = await openLab({ width: 1680, height: 1050 })
  const result: Record<string, unknown> = { topicId: options.topicId }
  try {
    const page = lab.page
    await page.waitForTimeout(6_000)
    await closeFloatingBoards(page)
    await page.getByRole('button', { name: 'Citer', exact: true }).first().click()
    await page.locator(`[data-citeciter-topic-row="${options.topicId}"]`).first().click({ timeout: 20_000 })
    await page.waitForTimeout(3_000)
    // The transcript is virtualized: scroll the Topic up until its first lecture row is rendered.
    const play = page.getByRole('button', { name: /^(在黑板上播放|Play on the board)$/u }).first()
    const topic = page.locator('[data-citeciter-topic]').filter({ visible: true }).last()
    const box = await topic.boundingBox()
    if (box !== null) await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    for (let i = 0; i < 30 && !await play.isVisible(); i += 1) {
      await page.mouse.wheel(0, -1500)
      await page.waitForTimeout(300)
    }
    await play.waitFor({ timeout: 10_000 })
    const speech = captureSpeech(lab)
    const playAt = Date.now()
    await play.click()
    const board = page.locator(`[data-citeciter-board="${options.topicId}"]`)
    await board.waitFor({ timeout: 30_000 })
    const positions: number[] = []
    for (let elapsed = 0; elapsed < options.seconds * 1000; elapsed += 5_000) {
      await page.waitForTimeout(5_000)
      positions.push(Number(await board.locator('input[type="range"]').inputValue()))
    }
    await screenshot(page, 'voice-playing')
    Object.assign(result, analyzeSpeech(speech.stop(), playAt), {
      positionsMs: positions,
      notice: await board.locator('[data-tone="warn"]').first().textContent({ timeout: 1_000 }).catch(() => null),
      console: lab.console.slice(0, 10),
    })
  } catch (error: unknown) {
    result['failure'] = error instanceof Error ? error.message.split('\n').slice(0, 8).join(' | ') : String(error)
    await screenshot(lab.page, 'voice-failed').catch(() => null)
  } finally {
    await lab.close()
  }
  const directory = join(artifactsDir, 'reports')
  await mkdir(directory, { recursive: true })
  const file = join(directory, `voice-${new Date().toISOString().replace(/[:.]/gu, '-')}.json`)
  await writeFile(file, `${JSON.stringify(result, null, 2)}\n`)
  return { ...result, report: file }
}

/**
 * Run the scenario.
 * @param options - how many of the three prompts to teach, or only one by name; `voice` measures narration on replay.
 * @returns the report, also written to `.artifacts/reports`.
 */
export async function boardScenario(options: { count: number; only?: string; voice?: boolean }): Promise<BoardReport> {
  if (labProcesses().length === 0) throw new Error('the lab host is not running; run `pnpm lab start`')
  const failures: string[] = []
  const lectures: Record<string, unknown>[] = []
  const check = (condition: boolean, failure: string): void => { if (!condition) failures.push(failure) }
  let lab: LabPage | undefined
  try {
    lab = await openLab({ width: 1680, height: 1050 })
    await lab.page.waitForTimeout(6_000)
    await closeFloatingBoards(lab.page).catch((error: unknown) => { failures.push(`closing earlier boards: ${String(error).split('\n')[0] ?? ''}`) })
    const chosen = options.only === undefined ? PROMPTS.slice(0, Math.max(1, Math.min(PROMPTS.length, options.count))) : PROMPTS.filter(prompt => prompt.name === options.only)
    if (chosen.length === 0) throw new Error(`no lecture named ${options.only ?? ''}`)
    for (const prompt of chosen) {
      try {
        lectures.push(await lecture(lab, prompt, check, options.voice === true))
      } catch (error: unknown) {
        failures.push(`${prompt.name} aborted: ${error instanceof Error ? error.message.split('\n').slice(0, 12).join(' | ') : String(error)}`)
        await screenshot(lab.page, `board-${prompt.name}-failed`).catch(() => null)
      }
    }
    lectures.push({ console: lab.console.slice(0, 30) })
  } finally {
    await lab?.close()
  }
  const directory = join(artifactsDir, 'reports')
  await mkdir(directory, { recursive: true })
  const report = join(directory, `board-${new Date().toISOString().replace(/[:.]/gu, '-')}.json`)
  const result: BoardReport = { passed: failures.length === 0, failures, lectures, report }
  await writeFile(report, `${JSON.stringify(result, null, 2)}\n`)
  return result
}
