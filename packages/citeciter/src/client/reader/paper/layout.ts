/**
 * Pure geometry of the paper view: which marks a page has, where their cards go, how a wire runs, which outline row
 * owns a mark, and the keyboard order. Boxes are `[left, top, right, bottom]` fractions; card positions are page pixels.
 */
import { rotateBox, type Box, type OutlineNode } from '@citeciter/reader'
import type { NoteKind, PaperFrame, PaperNote, PaperPair, PaperSet } from '../../../shared/paper.ts'

export type Tone = 'blue' | 'orange' | 'green' | 'magenta' | 'grey'
const TONES: Record<NoteKind, Tone> = {
  method: 'blue', definition: 'blue', reason: 'orange', pitfall: 'orange', question: 'orange',
  detail: 'green', example: 'green', result: 'magenta', theorem: 'magenta', limit: 'grey', term: 'grey',
}
export const toneOf = (kind: NoteKind): Tone => TONES[kind]
/** Parts of a formula or sentence take these in order, on the page and in the code alike. */
export const PART_TONES: readonly Tone[] = ['blue', 'orange', 'green', 'magenta']
export const partTone = (part: number | undefined): Tone => part === undefined ? 'grey' : PART_TONES[part % PART_TONES.length]!

/** Boxes of a pair on its page: each part in its own tone, or the whole passage when no part is placed. */
export function pairMarks(pair: PaperPair): { boxes: Box[]; tone: Tone }[] {
  const parts = pair.parts.flatMap((part, i) => part.boxes.length ? [{ boxes: [...part.boxes], tone: partTone(i) }] : [])
  if (parts.length) return parts
  const boxes = pair.place?.anchor.parts.flatMap(part => part.kind === 'page' && part.page === pair.page ? part.boxes : []) ?? []
  return boxes.length ? [{ boxes, tone: 'grey' }] : []
}

function pairTop(pair: PaperPair): [number, number] {
  const box = pair.place?.anchor.parts.flatMap(part => part.kind === 'page' ? part.boxes : [])[0] ?? pair.parts.flatMap(part => part.boxes)[0]
  return box ? [box[1], box[0]] : [1, 1]
}

/** Pairs in reading order, by page and top; a pair without any place sorts to the end of its page. */
export function pairOrder(pairs: readonly PaperPair[]): PaperPair[] {
  return [...pairs].sort((a, b) => a.page - b.page || pairTop(a)[0] - pairTop(b)[0] || pairTop(a)[1] - pairTop(b)[1])
}

export function pairsByPage(pairs: readonly PaperPair[]): Map<number, PaperPair[]> {
  const pages = new Map<number, PaperPair[]>()
  for (const pair of pairOrder(pairs)) pages.set(pair.page, [...pages.get(pair.page) ?? [], pair])
  return pages
}

/** Lines a code block shows, as `from-to` of the new side. */
export function lineSpan(rows: readonly { new?: number | undefined; old?: number | undefined }[]): string {
  const lines = rows.flatMap(row => row.new ?? row.old ?? [])
  if (!lines.length) return ''
  const from = Math.min(...lines), to = Math.max(...lines)
  return from === to ? `${from}` : `${from}-${to}`
}

/** One mark as one page shows it: its boxes on this page only, unrotated; `number` counts through the whole set. */
export interface PageMark { note: PaperNote; number: number; boxes: Box[]; first: boolean }

/** First page part of a note; a mark that runs onto the next page keeps its card on this one. */
export function notePage(note: PaperNote): number {
  const part = note.place.anchor.parts[0]!
  return part.kind === 'page' ? part.page : 0
}

function top(note: PaperNote): [number, number] {
  const box = note.place.anchor.parts.flatMap(part => part.kind === 'page' ? part.boxes : [])[0]
  return box ? [box[1], box[0]] : [1, 1]
}

/** Notes by first page, in reading order. Built once per set change, so a page lookup is O(1). */
export function byPage(notes: readonly PaperNote[]): Map<number, PaperNote[]> {
  const pages = new Map<number, PaperNote[]>()
  for (const note of notes) {
    for (const page of new Set(note.place.anchor.parts.flatMap(part => part.kind === 'page' ? [part.page] : []))) {
      const list = pages.get(page) ?? []
      list.push(note)
      pages.set(page, list)
    }
  }
  for (const list of pages.values()) list.sort((a, b) => notePage(a) - notePage(b) || top(a)[0] - top(b)[0] || top(a)[1] - top(b)[1])
  return pages
}

/** Numbers through a set in reading order, so two pages in view never show the same number. */
export function numbering(notes: readonly PaperNote[]): Map<string, number> {
  return new Map(readingOrder(notes).map((note, i) => [note.id, i + 1]))
}

function readingOrder(notes: readonly PaperNote[]) {
  return [...notes].sort((a, b) => notePage(a) - notePage(b) || top(a)[0] - top(b)[0] || top(a)[1] - top(b)[1])
}

/** Marks of one page in reading order. */
export function pageMarks(notes: readonly PaperNote[] | undefined, page: number, numbers: ReadonlyMap<string, number>): PageMark[] {
  return (notes ?? []).map(note => ({ note, number: numbers.get(note.id) ?? 0, first: notePage(note) === page,
    boxes: note.place.anchor.parts.flatMap(part => part.kind === 'page' && part.page === page ? part.boxes : []) }))
}

/** Display boxes of a mark at a page angle, in page pixels. */
export function displayBoxes(boxes: readonly Box[], angle: number, width: number, height: number): Box[] {
  return boxes.map(box => {
    const [l, t, r, b] = rotateBox(box, angle)
    return [l * width, t * height, r * width, b * height]
  })
}

/** The height a mark's wire starts at: the middle of its last line. The dot itself sits in the margin, never on print. */
export function markPort(boxes: readonly Box[]): [number, number] {
  const last = boxes[boxes.length - 1]!
  return [last[2], (last[1] + last[3]) / 2]
}

/** Margin dots of marks on one line stand a few pixels apart, in reading order. */
export function dotOffsets(ports: readonly [number, number][], spacing: number, tolerance: number): number[] {
  return ports.map((port, i) => ports.slice(0, i).filter(other => Math.abs(other[1] - port[1]) <= tolerance).length * spacing)
}

/**
 * Where a mark's margin dot goes, in display pixels: right of its own column. `wire` is false when another column
 * stands to the right at that height, because a line would cross it; the number beside the mark connects it instead.
 * `room` is the free width right of the column, up to the next column or the page edge.
 */
export function columnEdge(port: [number, number], columns: readonly Box[], fallback: number, pageWidth: number) {
  const [x, y] = port
  // Full-width blocks (titles, footers) overlap the columns; the narrowest block holding the point is its column.
  const own = columns.filter(c => x >= c[0] - 2 && x <= c[2] + 2 && y >= c[1] - 2 && y <= c[3] + 2).sort((a, b) => (a[2] - a[0]) - (b[2] - b[0]))[0]
    ?? columns.filter(c => y >= c[1] - 2 && y <= c[3] + 2 && c[0] <= x).sort((a, b) => b[0] - a[0])[0]
  if (!own) return { edge: fallback, wire: true, room: pageWidth - fallback }
  const next = columns.filter(c => c !== own && c[0] >= own[2] - 2 && c[1] <= y + 2 && c[3] >= y - 2).sort((a, b) => a[0] - b[0])[0]
  return { edge: own[2], wire: !next, room: (next ? next[0] : pageWidth) - own[2] }
}

/** Parts of `box` outside `cut`, dropping slivers under a pixel. */
export function subtractBox(box: Box, cut: Box): Box[] {
  const [l, t, r, b] = box, [cl, ct, cr, cb] = cut
  if (cl >= r || cr <= l || ct >= b || cb <= t) return [box]
  const top = Math.max(t, ct), bottom = Math.min(b, cb)
  const out: Box[] = [[l, t, r, top], [l, bottom, r, b], [l, top, Math.min(r, cl), bottom], [Math.max(l, cr), top, r, bottom]]
  return out.filter(([x0, y0, x1, y1]) => x1 - x0 >= 1 && y1 - y0 >= 1)
}

/**
 * What each mark paints, in display pixels, when marks of different notes overlap: the shared part belongs to one of
 * them only, so it shows one tint, never a third color from blending two. The open and the pointed mark own their
 * whole place, then the smaller mark, being the more specific passage, then reading order. Boxes of one note still
 * overlap each other, and the blend keeps those from deepening. Returns pieces per item id and per mark.
 */
export function ownPaint(items: readonly { id: string; marks: readonly { boxes: readonly Box[] }[] }[], first: readonly (string | undefined)[]): Map<string, Box[][]> {
  const area = (item: (typeof items)[number]) => item.marks.reduce((sum, mark) => sum + mark.boxes.reduce((s, [l, t, r, b]) => s + (r - l) * (b - t), 0), 0)
  const rank = (item: (typeof items)[number]) => { const at = first.indexOf(item.id); return at < 0 ? first.length : at }
  const order = items.map((item, i) => ({ item, i, rank: rank(item), area: area(item) }))
    .sort((a, b) => a.rank - b.rank || a.area - b.area || a.i - b.i)
  const painted: Box[] = []
  const paint = new Map<string, Box[][]>()
  for (const { item } of order) {
    const own = item.marks.map(mark => mark.boxes.flatMap(box => painted.reduce<Box[]>((pieces, cut) => pieces.flatMap(piece => subtractBox(piece, cut)), [box])))
    paint.set(item.id, own)
    for (const mark of item.marks) painted.push(...mark.boxes)
  }
  return paint
}

/** A mark's number in display pixels: `edge` and `room` from {@link columnEdge}, `y` the middle of its last line. */
export interface BadgeWant { edge: number; room: number; y: number }

/**
 * Where numbers go so none covers another. Marks that end on one line put theirs side by side right of the column
 * when the room there holds them all; otherwise they stand in a column centred on that line, because a number over
 * the print would hide words. For the same reason a number shrinks and loses its white ring (`tight`) in the narrow
 * gap between two columns. Numbers of neighbouring lines then move down just enough to clear each other.
 * Returns the top-left corner and the size of each square, in input order.
 */
export function badgeSpots(wants: readonly BadgeWant[], pageWidth: number, full = 18, gap = 2): { x: number; y: number; size: number; tight: boolean }[] {
  const groups: number[][] = []
  wants.forEach((want, i) => {
    const group = groups.find(list => Math.abs(wants[list[0]!]!.edge - want.edge) <= 2 && Math.abs(wants[list[0]!]!.y - want.y) <= 4)
    if (group) group.push(i); else groups.push([i])
  })
  const spots = wants.map(() => ({ x: 0, y: 0, size: full, tight: false }))
  for (const group of groups) {
    const { edge, room, y } = wants[group[0]!]!
    // The ring takes two pixels on each side.
    const n = group.length, tight = room < full + 6
    const size = tight ? Math.max(12, Math.min(full, Math.floor(room) - 4)) : full
    const step = size + gap, row = step * n - gap, fits = !tight && room - row >= 2
    const span = fits ? row : size
    const left = Math.min(pageWidth - 1 - span, edge + (tight ? Math.max(0, (room - size) / 2) : Math.max(2, Math.min(room - span - 2, 6))))
    group.forEach((index, k) => {
      spots[index] = { x: fits ? left + k * step : left, y: y - size / 2 + (fits ? 0 : (k - (n - 1) / 2) * step), size, tight }
    })
  }
  const order = spots.map((_, i) => i).sort((a, b) => spots[a]!.y - spots[b]!.y || spots[a]!.x - spots[b]!.x)
  order.forEach((index, k) => {
    for (const other of order.slice(0, k)) {
      const spot = spots[index]!, above = spots[other]!
      if (spot.x < above.x + above.size && above.x < spot.x + spot.size && spot.y < above.y + above.size + gap && spot.y > above.y - spot.size - gap) {
        spots[index] = { ...spot, y: above.y + above.size + gap }
      }
    }
  })
  return spots
}

/** Straight along the line to `edge`, then a soft S to the card; flat at both ends. */
export function wire([x1, y1]: [number, number], [x2, y2]: [number, number], edge = x1): string {
  const start = Math.max(x1, Math.min(edge, x2))
  const c = Math.max(8, (x2 - start) / 2)
  const r = (n: number) => Math.round(n * 10) / 10
  return `M${r(x1)} ${r(y1)}${start > x1 ? `H${r(start)}` : ''}C${r(start + c)} ${r(y1)} ${r(x2 - c)} ${r(y2)} ${r(x2)} ${r(y2)}`
}

/** A card that wants to sit at `want` (top edge, page pixels). Lower `rank` stays longer; -1 never hides. */
export interface Slot { id: string; want: number; height: number; rank: number }

/**
 * Place cards in want order without overlap inside `[top, bottom]`. When they do not fit, the highest rank goes first
 * (the latest of equals) and room for a counter of `counter` pixels is kept at the bottom. Equal input, equal output.
 */
export function stack(slots: readonly Slot[], top: number, bottom: number, gap: number, counter: number) {
  const order = [...slots].sort((a, b) => a.want - b.want || slots.indexOf(a) - slots.indexOf(b))
  const kept = [...order]
  const need = (list: readonly Slot[]) => list.reduce((sum, slot) => sum + slot.height, 0) + gap * Math.max(0, list.length - 1)
  let limit = bottom
  while (kept.length && need(kept) > limit - top) {
    if (limit === bottom) { limit = bottom - counter - gap; continue }
    let worst = -1
    for (let i = 0; i < kept.length; i++) if (kept[i]!.rank >= 0 && (worst < 0 || kept[i]!.rank >= kept[worst]!.rank)) worst = i
    if (worst < 0) break
    kept.splice(worst, 1)
  }
  const y: number[] = []
  kept.forEach((slot, i) => { y.push(Math.max(slot.want, top, i ? y[i - 1]! + kept[i - 1]!.height + gap : top)) })
  for (let i = kept.length - 1; i >= 0; i--) {
    const end = i === kept.length - 1 ? limit : y[i + 1]! - gap
    y[i] = Math.max(top, Math.min(y[i]!, end - kept[i]!.height))
  }
  return {
    placed: kept.map((slot, i) => ({ id: slot.id, y: y[i]! })),
    hidden: order.filter(slot => !kept.includes(slot)).map(slot => slot.id),
    counter: limit,
  }
}

/** Contents row with its depth; only page targets take part. */
export interface Row { id: string; title: string; depth: number; first: number }

export function outlineRows(outline: readonly OutlineNode[]): Row[] {
  const depth = new Map<string, number>()
  const rows: Row[] = []
  for (const node of outline) {
    const level = node.parent === undefined ? 0 : (depth.get(node.parent) ?? 0) + 1
    depth.set(node.id, level)
    if (typeof node.first === 'number') rows.push({ id: node.id, title: node.title, depth: level, first: node.first })
  }
  return rows
}

/**
 * The row a place belongs to. A heading's height on its page is unknown, so it counts from the next page: what sits on
 * the page where a heading starts is filed under the section before it, which is where the top of that page belongs.
 */
export function rowAt(rows: readonly Row[], page: number, maxDepth = Infinity): number {
  let found = -1
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!
    if (row.depth > maxDepth) continue
    if (row.first < page || (row.first === page && found < 0)) found = i
    else if (row.first > page) break
  }
  return found
}

/** Tones of the marks under each row, in reading order. */
export function outlineDots(rows: readonly Row[], notes: readonly PaperNote[]): Map<string, Tone[]> {
  const dots = new Map<string, Tone[]>()
  for (const note of [...notes].sort((a, b) => notePage(a) - notePage(b) || top(a)[0] - top(b)[0])) {
    const row = rows[rowAt(rows, notePage(note))]
    if (!row) continue
    const list = dots.get(row.id) ?? []
    list.push(toneOf(note.kind))
    dots.set(row.id, list)
  }
  return dots
}

/** Pages of a section: from its heading to the page where the next heading of its level or above starts. */
export function sectionPages(rows: readonly Row[], index: number, pageCount: number): [number, number] {
  const row = rows[index]!
  const next = rows.slice(index + 1).find(other => other.depth <= row.depth)
  return [row.first, Math.min(pageCount, Math.max(row.first, next ? next.first : pageCount))]
}

/** The range a run offers first: the section in view (two outline levels), or the page without an outline. */
export function defaultRange(rows: readonly Row[], page: number, pageCount: number): { kind: 'section' | 'page'; pages: [number, number]; row?: Row } {
  const index = rowAt(rows, page, 1)
  if (index < 0) return { kind: 'page', pages: [page, page] }
  return { kind: 'section', pages: sectionPages(rows, index, pageCount), row: rows[index]! }
}

/** J/K order: by page, then top, then left. Without a current mark, start from the page in view. */
export function stepMark(notes: readonly PaperNote[], current: string | undefined, page: number, step: 1 | -1): PaperNote | undefined {
  const order = readingOrder(notes)
  const at = current === undefined ? -1 : order.findIndex(note => note.id === current)
  if (at >= 0) return order[at + step]
  return step > 0 ? order.find(note => notePage(note) >= page) : order.findLast(note => notePage(note) <= page)
}

/** Fold one frame of `paperFollow` into the sets; notes and pairs replace by id. */
export function applyFrame(sets: readonly PaperSet[], frame: PaperFrame): PaperSet[] {
  if (frame.type === 'baseline') return frame.sets
  if (frame.type === 'remove') return sets.filter(set => set.topicId !== frame.topicId)
  if (frame.type === 'set') {
    const old = sets.find(set => set.topicId === frame.set.topicId)
    const next = { ...frame.set, notes: old?.notes ?? [], pairs: old?.pairs ?? [] }
    return old ? sets.map(set => set === old ? next : set) : [...sets, next]
  }
  return sets.map(set => {
    if (set.topicId !== frame.topicId) return set
    if (frame.type === 'notes') return { ...set, notes: merge(set.notes, frame.notes) }
    return { ...set, pairs: merge(set.pairs, frame.pairs) }
  })
}

function merge<T extends { id: string }>(old: readonly T[], added: readonly T[]): T[] {
  const ids = new Set(added.map(item => item.id))
  return [...old.filter(item => !ids.has(item.id)), ...added]
}

/** The newest visible set of a kind. */
export function newest(sets: readonly PaperSet[], kind: PaperSet['kind'], hidden: ReadonlySet<string>): PaperSet | undefined {
  let best: PaperSet | undefined
  for (const set of sets) if (set.kind === kind && !hidden.has(set.topicId) && (!best || set.createdAt > best.createdAt)) best = set
  return best
}
