/**
 * Deterministic self-check report for `board_inspect`: visible elements with grid cells, overlaps, off-board content,
 * smallest text, occupancy and timing notes. Text only, so it helps models without image input.
 */
import type { Id } from '../protocol/types.ts'
import type { ElementModel, FrameItem } from './model.ts'
import { type TimedScene, resolveAddress, beatAt } from './timeline.ts'
import { frameAt } from './frame.ts'
import { BOARD_H, BOARD_W, CELL, cellRange, panelOf, panelRect } from '../layout/grid.ts'
import { overlapRatio } from '../util/rect.ts'
import { contains } from '../layout/place.ts'
import { CONTAINERS, isThin } from './accept.ts'

export interface InspectMoment {
  readonly address: string
  readonly t: number
  readonly visible: readonly Id[]
  readonly overlaps: number
  readonly offBoard: number
  readonly smallestText: number | null
  readonly occupancy: number
}

export interface InspectReport {
  readonly text: string
  readonly moments: readonly InspectMoment[]
}

const sec = (ms: number): string => `${(ms / 1000).toFixed(1)} s`
const pad = (s: string, n: number): string => s.padEnd(Math.max(s.length + 1, n))

function summary(model: ElementModel): string {
  const clip = (s: string, n = 28) => {
    const one = s.replace(/\s+/gu, ' ').trim()
    return one.length > n ? `${one.slice(0, n - 1)}…` : one
  }
  switch (model.kind) {
    case 'text': case 'list': case 'code': case 'table': return `"${clip(model.text)}"`
    case 'math': return `$${clip(model.text, 32)}$`
    case 'axes': return model.inks.length === 0 ? '(hidden frame)' : clip(model.text, 40)
    default: return clip(model.text, 40)
  }
}

function related(a: ElementModel, b: ElementModel, byId: ReadonlyMap<string, ElementModel>): boolean {
  const ta = a.target === undefined ? undefined : byId.get(a.target)
  const tb = b.target === undefined ? undefined : byId.get(b.target)
  if (ta?.frame !== undefined && (ta.frame === b.id || ta.frame === b.frame)) return true
  if (tb?.frame !== undefined && (tb.frame === a.id || tb.frame === a.frame)) return true
  if (a.frame !== undefined && (a.frame === b.id || a.frame === b.frame)) return true
  if (b.frame !== undefined && b.frame === a.id) return true
  if (a.target !== undefined && (a.target === b.id || a.target === b.frame)) return true
  if (b.target !== undefined && (b.target === a.id || b.target === a.frame)) return true
  if (a.members?.includes(b.id) === true || b.members?.includes(a.id) === true) return true
  if (a.role === 'annotation' && b.role === 'annotation' && a.target !== undefined && a.target === b.target) return true
  return false
}

function occupancy(items: readonly FrameItem[], models: ReadonlyMap<string, ElementModel>, panel: number): number {
  const p = panelRect(panel)
  let covered = 0
  for (let cx = 0; cx < BOARD_W / CELL; cx += 1) {
    for (let cy = 0; cy < BOARD_H / CELL; cy += 1) {
      const x = p[0] + cx * CELL + CELL / 2
      const y = cy * CELL + CELL / 2
      if (items.some(i => { const m = models.get(i.key); return m !== undefined && m.kind !== 'group' && !(m.kind === 'axes' && m.inks.length === 0) && x >= i.box[0] && x <= i.box[0] + i.box[2] && y >= i.box[1] && y <= i.box[1] + i.box[3] })) covered += 1
    }
  }
  return covered / ((BOARD_W / CELL) * (BOARD_H / CELL))
}

/**
 * Sample time of an inspection address: start addresses sample their instant, every other address (a beat's end, a
 * cue, a percentage, the end) samples 1 ms earlier so the following beat cannot leak into the frame.
 * @param address - the address as given.
 * @param t - its resolved scene time.
 * @returns the time to sample.
 */
export function momentTime(address: string, t: number): number {
  const a = address.trim()
  return a === 'start' || a.endsWith(':start') || t <= 1 ? t : t - 1
}

/**
 * What is on the board at one moment, as one line for a draft quote: `Visible: title "Pythagoras"; tri polygon A B C;
 * c "c" (pointed)`. Text is JSON-quoted so it stays data; the element under the teacher's pointer or in focus is
 * marked; the line is cut at `limit` characters.
 * @param timed - the scene.
 * @param t - scene-local time.
 * @param limit - most characters of the line.
 * @returns the line, or an empty string when the board is empty.
 */
export function describeMoment(timed: TimedScene, t: number, limit = 1200): string {
  const frame = frameAt(timed, Math.max(0, Math.min(t, timed.duration)))
  const pointer = frame.pointer !== null && frame.pointer.alpha > 0.2 ? frame.pointer.at : null
  const focus = new Set(frame.focus ?? [])
  const quote = (text: string, n: number): string => {
    const one = text.replace(/\s+/gu, ' ').trim()
    return JSON.stringify(one.length > n ? `${one.slice(0, n - 1)}…` : one)
  }
  const parts: string[] = []
  for (const item of frame.items) {
    if (item.reveal <= 0 || item.opacity <= 0 || item.inks?.length === 0) continue
    const m = timed.model.elements.get(item.key)
    if (m === undefined || m.kind === 'group' || (m.kind === 'axes' && m.inks.length === 0)) continue
    const name = m.id.startsWith('_') ? m.kind : m.id
    const body = m.kind === 'text' || m.kind === 'list' || m.kind === 'code' || m.kind === 'table' || m.kind === 'math'
      ? `${m.id.startsWith('_') ? '' : `${m.kind} `}${quote(m.text, 80)}`
      : quote(item.text ?? m.text, 60).slice(1, -1)
    const pointed = pointer !== null && m.role === 'content' && pointer[0] >= item.box[0] - 8 && pointer[0] <= item.box[0] + item.box[2] + 8 && pointer[1] >= item.box[1] - 8 && pointer[1] <= item.box[1] + item.box[3] + 8
    parts.push(`${name} ${body}${pointed || focus.has(item.key) ? ' (pointed)' : ''}`.trim())
  }
  if (parts.length === 0) return ''
  let line = 'Visible:'
  for (const [i, part] of parts.entries()) {
    const next = `${line}${i === 0 ? ' ' : '; '}${part}`
    if (next.length > limit - 16) return `${line}; … ${parts.length - i} more`
    line = next
  }
  return line
}

/**
 * Inspect a scene at addresses ("b4", "b4:start", "b4:2", "b4:50%", "end").
 * @param panels - panel count of the scene (for the header).
 */
export function inspect(timed: TimedScene, at: readonly string[] = ['end']): InspectReport {
  const model = timed.model
  const lines: string[] = []
  const maxPanel = Math.max(1, ...[...model.elements.values()].map(e => e.panel))
  lines.push(`Scene ${model.id} "${model.title}" · ${model.beats.length} beats · ${sec(timed.duration)} · panels ${maxPanel}`)
  const moments: InspectMoment[] = []
  for (const address of at.slice(0, 4)) {
    const resolved = resolveAddress(timed, address)
    if (resolved === null) { lines.push(`${address}: unknown moment (beats: ${model.beats.map(b => b.id).join(', ')})`); continue }
    // The end of a beat is the start of the next: sample just before it, so the next beat's instant actions do not show.
    const t = momentTime(address, resolved)
    const frame = frameAt(timed, t)
    const items = frame.items.filter(i => i.reveal > 0 && i.opacity > 0 && (i.sheet || (i.inks ?? model.elements.get(i.key)?.inks)?.length !== 0))
    const panel = panelOf(frame.camera)
    const beat = beatAt(timed, t)
    const where = address === 'end' ? 'end' : address
    const occ = occupancy(items.filter(i => panelOf(i.box) === panel), model.elements, panel)
    lines.push(`At ${where} (${sec(t)}${beat >= 0 ? `, in ${model.beats[beat]!.id}` : ''}): ${items.length} visible, occupancy ${Math.round(occ * 100)}%`)
    let overlaps = 0
    let offBoard = 0
    let smallest: number | null = null
    const rows: string[] = []
    const byId = new Map(items.flatMap(i => { const m = model.elements.get(i.key); return m === undefined ? [] : [[m.id, m] as const] }))
    for (const item of items) {
      const original = model.elements.get(item.key)
      if (original === undefined) continue
      const m = item.text === undefined ? original : { ...original, text: item.text }
      const notes: string[] = []
      for (const other of items) {
        if (other.key === item.key) continue
        const o = model.elements.get(other.key)
        if (o === undefined || o.kind === 'group' || m.kind === 'group' || related(m, o, byId)) continue
        if (m.role === 'member' && o.role === 'member') continue
        // Content inside a shape, frame or picture is a label in a box, not a collision.
        if ((CONTAINERS.has(o.kind) && contains(other.box, item.box)) || (CONTAINERS.has(m.kind) && contains(item.box, other.box))) continue
        // A line's box is mostly empty board: a label beside or across it is not a collision.
        if (isThin(m) || isThin(o)) continue
        const r = overlapRatio(item.box, other.box)
        if (r > 0.04 && item.key < other.key) { notes.push(`overlaps ${o.id.startsWith('_') ? `${o.kind} ${summary(o)}` : o.id} ${Math.round(r * 100)}%`); overlaps += 1 }
      }
      const p = panelRect(panelOf(item.box))
      if (item.box[0] < p[0] - 1 || item.box[1] < -1 || item.box[0] + item.box[2] > p[0] + p[2] + 1 || item.box[1] + item.box[3] > BOARD_H + 1) { notes.push('off-board'); offBoard += 1 }
      const scale = item.inks === undefined && m.box[3] > 0 ? item.box[3] / m.box[3] : 1
      if (m.sheet) smallest = Math.min(smallest ?? Infinity, m.sheet.size)
      for (const ink of item.inks ?? m.inks) if (ink.t === 'glyphs') smallest = Math.min(smallest ?? Infinity, ink.run.size * scale)
      if (m.id.startsWith('_') && notes.length === 0 && m.role === 'annotation') continue
      // The board's own ids (`_t4`) are not stable across calls, so elements written without an id are listed as such.
      rows.push(`  ${pad(m.id.startsWith('_') ? '(no id)' : m.id, 8)}${pad(m.kind, 6)}${pad(cellRange(item.box), 8)}${summary(m)}${notes.length > 0 ? `   ${notes.join(', ')}` : ''}`)
    }
    // Every element: a scene holds as many as its beats draw, and the model checks the one it is about to move.
    lines.push(...rows)
    lines.push(`Issues: ${overlaps} overlap${overlaps === 1 ? '' : 's'} · smallest text ${smallest === null ? '-' : Math.round(smallest)} · off-board ${offBoard}`)
    moments.push({ address, t, visible: items.map(i => model.elements.get(i.key)?.id ?? i.key), overlaps, offBoard, smallestText: smallest, occupancy: occ })
  }
  // Each moment may come with a rendered frame, so one call inspects at most four.
  if (at.length > 4) lines.push(`Not inspected: ${at.slice(4).join(', ')}. Ask for them in another board_inspect call.`)
  const timing: string[] = []
  model.beats.forEach((b, i) => {
    const tm = timed.timings[i]!
    const lastEnd = Math.max(0, ...tm.actions.map(a => a[1]))
    if (lastEnd - tm.sayMs > 2000) timing.push(`${b.id} actions end ${sec(lastEnd - tm.sayMs)} after narration (silent writing)`)
    const sayLength = b.narration.text.length
    if (sayLength > 160) timing.push(`${b.id} say ${sayLength} chars (long)`)
    if (tm.sayMs === 0 && tm.actions.length > 0) timing.push(`${b.id} has no narration`)
  })
  const checks = model.beats.filter(b => typeof b.then === 'object').length
  if (model.beats.length >= 8 && checks === 0) timing.push(`no check question in ${model.beats.length} beats`)
  if (timing.length > 0) lines.push(`Timing: ${timing.join(' · ')}`)
  return { text: lines.join('\n'), moments }
}
