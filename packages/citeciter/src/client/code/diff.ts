import { TOKEN_CLASSES, type CodeLine, type CodeLook, type CodeShot, type TokenClass } from '@citeciter/lecture-engine'
import type { CodeFile } from '../../shared/code.ts'
import type { CodeQuote } from './contract.ts'

/** Both cells are absent at a gap between hunks. A missing cell on just one side is a hatched filler. */
export interface DiffRow {
  readonly old: CodeLine | undefined
  readonly new: CodeLine | undefined
}

/** Pair replacements within a run, never across context or a gap in a partial file. */
export function diffRows(lines: readonly CodeLine[], split: boolean) {
  const rows: DiffRow[] = []
  const index = { old: new Map<number, number>(), new: new Map<number, number>() }
  const changes: number[] = []
  const removed: CodeLine[] = []
  const added: CodeLine[] = []
  let previousOld: number | undefined
  let previousNew: number | undefined
  let changing = false
  let columns = 0
  function push(before?: CodeLine, after?: CodeLine) {
    if (before?.old !== undefined) index.old.set(before.old, rows.length)
    if (after?.new !== undefined) index.new.set(after.new, rows.length)
    rows.push({ old: before, new: after })
  }
  function flush() {
    for (let i = 0; i < Math.max(removed.length, added.length); i++) push(removed[i], added[i])
    removed.length = added.length = 0
    changing = false
  }
  for (const line of lines) {
    if ((line.old !== undefined && previousOld !== undefined && line.old > previousOld + 1) ||
        (line.new !== undefined && previousNew !== undefined && line.new > previousNew + 1)) {
      flush()
      push()
      previousOld = previousNew = undefined
    }
    previousOld = line.old ?? previousOld
    previousNew = line.new ?? previousNew
    // Reserve horizontal travel even if the widest line isn't mounted. Tabs are four cells; allow for wide glyphs.
    const width = line.text.replace(/\t/g, '    ').replace(/[^\x00-\x7f]/g, '  ').length
    columns = Math.max(columns, width)
    if (line.kind === 'context') {
      flush()
      push(line, line)
    } else {
      if (!changing) changes.push(rows.length)
      changing = true
      if (!split) push(line.kind === 'remove' ? line : undefined, line.kind === 'add' ? line : undefined)
      else (line.kind === 'remove' ? removed : added).push(line)
    }
  }
  flush()
  return { rows, index, changes, columns, split }
}

export type Diff = ReturnType<typeof diffRows>

/** Inclusive screen row indices, not source line numbers. */
export function rangeOf(diff: Diff, range: CodeLook) {
  const side = diff.index[range.side]
  const first = side.get(range.from)
  const last = side.get(range.to)
  return first === undefined || last === undefined ? undefined : { first, last }
}

export interface Selection {
  readonly quote: CodeQuote
  readonly current: { path: string; line: number } | undefined
}

/** A replacement on the same screen row is not the removed line. Only a context line maps across versions. */
export function selectionOf(diff: Diff, file: Pick<CodeFile, 'path' | 'from' | 'status'>, look: CodeLook): Selection | undefined {
  const range = rangeOf(diff, look)
  if (!range) return
  const { first, last } = range
  const { side, from: line } = look
  const code = diff.rows.slice(first, last + 1).flatMap(row => row[side]?.text ?? []).join('\n')
  const path = side === 'old' ? file.from ?? file.path : file.path
  const target = diff.rows[first]?.[side]?.new
  return {
    quote: { path, line, ...(look.to > line ? { to: look.to } : {}), side, code },
    current: file.status !== 'deleted' && target !== undefined ? { path: file.path, line: target } : undefined,
  }
}

/** The look can be on the removed side outside the new slice. Keep it bright as well. Without a look the shot is about
 * the version on show: its range counts lines of the new file even while the board shows the old one. */
export function shotRows(diff: Diff, shot: CodeShot) {
  const slice = rangeOf(diff, shot)
  const look = shot.look && rangeOf(diff, shot.look)
  const lit = !slice ? look : !look ? slice : { first: Math.min(slice.first, look.first), last: Math.max(slice.last, look.last) }
  return { lit, look, target: look ?? slice, side: shot.look?.side ?? (shot.state === 'old' ? 'old' : shot.side) }
}

interface Span {
  text: string
  token: TokenClass
  changed: boolean
  underlined: boolean
}

/** Intersect syntax, intra-line diff and the teacher's underline in UTF-16 offsets. No markup from the source. */
export function lineSpans({ text, tokens = [], marks = [] }: CodeLine, cols?: readonly [number, number]): Span[] {
  const spans: Span[] = []
  let end = 0
  let token: TokenClass = 'plain'
  let run = 0
  let mark = 0
  for (let start = 0; start < text.length;) {
    while (end <= start && run < tokens.length) {
      end += tokens[run] ?? 0
      token = TOKEN_CLASSES[tokens[run + 1] ?? 0] ?? 'plain'
      run += 2
    }
    if (end <= start) { end = text.length; token = 'plain' }
    while (mark < marks.length && (marks[mark]?.[1] ?? 0) <= start) mark++
    const pair = marks[mark]
    const changed = !!pair && pair[0] <= start
    const underlined = !!cols && cols[0] <= start && start < cols[1]
    const stop = Math.min(end, text.length, pair ? pair[changed ? 1 : 0] : Infinity,
      cols && cols[1] > start ? cols[underlined ? 1 : 0] : Infinity)
    spans.push({ text: text.slice(start, stop), token, changed, underlined })
    start = stop
  }
  return spans
}
