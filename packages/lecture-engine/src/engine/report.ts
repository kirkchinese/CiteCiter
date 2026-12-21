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
const pad = (s: string, n: number): string => s.length >= n ? s : s + ' '.repeat(n - s.length)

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
    const t = resolveAddress(timed, address)
    if (t === null) { lines.push(`${address}: unknown moment (beats: ${model.beats.map(b => b.id).join(', ')})`); continue }
    const frame = frameAt(timed, t)
    const items = frame.items.filter(i => i.reveal > 0 || i.opacity > 0)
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
      const m = model.elements.get(item.key)
      if (m === undefined) continue
      const notes: string[] = []
      for (const other of items) {
        if (other.key === item.key) continue
        const o = model.elements.get(other.key)
        if (o === undefined || o.kind === 'group' || m.kind === 'group' || related(m, o, byId)) continue
        if (m.role === 'member' && o.role === 'member') continue
        const r = overlapRatio(item.box, other.box)
        if (r > 0.04 && item.key < other.key) { notes.push(`overlaps ${o.id} ${Math.round(r * 100)}%`); overlaps += 1 }
      }
      const p = panelRect(panelOf(item.box))
      if (item.box[0] < p[0] - 1 || item.box[1] < -1 || item.box[0] + item.box[2] > p[0] + p[2] + 1 || item.box[1] + item.box[3] > BOARD_H + 1) { notes.push('off-board'); offBoard += 1 }
      if (m.minSize !== undefined && (m.kind === 'text' || m.kind === 'list' || m.kind === 'code' || m.kind === 'table' || m.kind === 'math')) smallest = smallest === null ? m.minSize : Math.min(smallest, m.minSize)
      if (m.id.startsWith('_') && notes.length === 0 && m.role === 'annotation') continue
      rows.push(`  ${pad(m.id, 7)}${pad(m.kind, 6)}${pad(cellRange(item.box), 8)}${summary(m)}${notes.length > 0 ? `   ${notes.join(', ')}` : ''}`)
    }
    lines.push(...rows.slice(0, 40))
    if (rows.length > 40) lines.push(`  … ${rows.length - 40} more`)
    lines.push(`Issues: ${overlaps} overlap${overlaps === 1 ? '' : 's'} · smallest text ${smallest === null ? '-' : Math.round(smallest)} · off-board ${offBoard}`)
    moments.push({ address, t, visible: items.map(i => model.elements.get(i.key)?.id ?? i.key), overlaps, offBoard, smallestText: smallest, occupancy: occ })
  }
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
  if (timing.length > 0) lines.push(`Timing: ${timing.slice(0, 8).join(' · ')}`)
  return { text: lines.join('\n'), moments }
}
