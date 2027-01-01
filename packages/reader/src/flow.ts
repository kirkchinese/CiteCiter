import type { Nodes, RootContent } from 'mdast'
import { fromMarkdown } from 'mdast-util-from-markdown'
import { gfmFromMarkdown } from 'mdast-util-gfm'
import { mathFromMarkdown } from 'mdast-util-math'
import { gfm } from 'micromark-extension-gfm'
import { math } from 'micromark-extension-math'
import { MAX_FLOW_BYTES, type FlowShard, type OutlineNode } from './model.ts'
import { boundary, textHash } from './text.ts'

/** Local display metadata; only FlowShard, not parser nodes, is a wire contract. */
export interface FlowBlock extends FlowShard { node?: RootContent }
export interface FlowBook {
  length: number
  format: 'text' | 'markdown'
  outline: OutlineNode[]
  fallback: boolean
  block(index: number): FlowBlock
  unit(index: number): string
  /** Raw evidence without the private rendering tree. */
  shard(index: number): FlowShard
  index(unit: string): number
}

/** Reject malformed bytes and NULs. UTF-16 offsets start after the optional UTF-8 BOM. */
export function decodeFlow(bytes: Uint8Array): string {
  if (!bytes.length || bytes.length > MAX_FLOW_BYTES) throw new RangeError('Invalid text size')
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  if (text.includes('\0')) throw new Error('NUL in text')
  return text
}

/** Sparse coordinates for Host byte windows. The optional BOM occupies three original bytes but no decoded positions. */
export function flowCoordinates(bytes: Uint8Array) {
  const text = decodeFlow(bytes)
  const bom = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? 3 : 0
  const checkpoints = [{ offset: 0, byte: bom, line: 1 }]
  function advance(state: { offset: number; byte: number; line: number }) {
    const cp = text.codePointAt(state.offset)!
    if (cp === 13 || (cp === 10 && text.charCodeAt(state.offset - 1) !== 13)) state.line++
    state.offset += cp > 0xffff ? 2 : 1
    state.byte += cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4
  }
  const cursor = { ...checkpoints[0]! }
  while (cursor.offset < text.length) {
    advance(cursor)
    if (cursor.offset - checkpoints.at(-1)!.offset >= 1024) checkpoints.push({ ...cursor })
  }
  return { text, locate(key: 'byte' | 'offset', value: number) {
    if (!Number.isSafeInteger(value) || value < checkpoints[0]![key] || value > cursor[key]) throw new RangeError('Invalid source position')
    let lo = 0, hi = checkpoints.length
    while (lo + 1 < hi) {
      const mid = (lo + hi) >>> 1
      if (checkpoints[mid]![key] <= value) lo = mid
      else hi = mid
    }
    const position = { ...checkpoints[lo]! }
    while (position[key] < value) advance(position)
    if (position[key] !== value) throw new RangeError('Position splits a code point')
    return position
  } }
}

const SLICE = 16_384
const key = (offset: number) => `u${offset}`

function headingText(node: Nodes, level = 0): string {
  if (level > 48) return ''
  if ('children' in node) return node.children.map(child => headingText(child, level + 1)).join('')
  if ('alt' in node) return node.alt ?? ''
  return 'value' in node && node.type !== 'html' ? node.value : ''
}

/** Build once off the render path. Large or pathological Markdown degrades to bounded source lines. */
export function buildFlow(source: string, format: FlowBook['format']): FlowBook {
  if (!source.length || source.length > MAX_FLOW_BYTES || !source.isWellFormed() || source.includes('\0') ||
      new TextEncoder().encode(source).length > MAX_FLOW_BYTES) throw new RangeError('Invalid text')
  const starts: number[] = [], ends: number[] = [], lines: number[] = []
  const nodes = new Map<number, RootContent>(), outline: OutlineNode[] = []
  const parents: { id: string; depth: number }[] = []
  let fallback = false
  function add(start: number, end: number, line: number, node?: RootContent) {
    if (starts.length >= 250_000) throw new RangeError('Too many display rows')
    if (node) nodes.set(starts.length, node)
    starts.push(start); ends.push(end); lines.push(line)
  }
  function literal() {
    let start = 0, line = 1
    function emit(end: number) {
      while (end - start > SLICE) {
        let cut = start + SLICE
        if (!boundary(source, cut) || (source[cut - 1] === '\r' && source[cut] === '\n')) cut--
        add(start, cut, line); start = cut
      }
      add(start, end, line++); start = end
    }
    for (const match of source.matchAll(/\r\n?|\n/gu)) emit(match.index + match[0].length)
    if (start < source.length) emit(source.length)
  }
  if (format === 'markdown' && source.length <= 1024 * 1024 && !/^[^\r\n]{16385}/mu.test(source)) {
    const tree = fromMarkdown(source, { extensions: [gfm(), math()], mdastExtensions: [gfmFromMarkdown(), mathFromMarkdown()] })
    for (const node of tree.children) {
      const { start, end } = node.position!
      if (end.offset! - start.offset! > SLICE) { fallback = true; break }
      if (node.type === 'heading') {
        const id = key(start.offset!)
        while (parents.length && parents.at(-1)!.depth >= node.depth) parents.pop()
        const text = headingText(node).trim()
        const length = Math.min(text.length, 512)
        const title = text.slice(0, boundary(text, length) ? length : length - 1)
        outline.push({ id, parent: parents.at(-1)?.id, first: id, title: title || '#', inferred: false })
        parents.push({ id, depth: node.depth })
      }
      add(start.offset!, end.offset!, start.line, node)
    }
  }
  if (!starts.length || fallback) {
    starts.length = ends.length = lines.length = outline.length = 0
    nodes.clear()
    fallback = format === 'markdown'
    literal()
  }
  function unit(index: number) {
    const offset = starts[index]
    if (offset === undefined) throw new RangeError('Unknown flow unit')
    return key(offset)
  }
  const hashes: string[] = []
  function shard(index: number) {
    const absoluteStart = starts[index]
    if (absoluteStart === undefined) throw new RangeError('Unknown flow unit')
    const text = source.slice(absoluteStart, ends[index])
    return { unit: key(absoluteStart), absoluteStart, text, line: lines[index]!, textHash: hashes[index] ??= textHash(text) }
  }
  return { length: starts.length, format, outline, fallback, shard, unit,
    block(index) {
      const node = nodes.get(index)
      return { ...shard(index), ...(node && { node }) }
    },
    index(unit) {
      const offset = Number(unit.slice(1))
      let lo = 0, hi = starts.length
      while (lo < hi) {
        const mid = (lo + hi) >>> 1
        if (starts[mid]! < offset) lo = mid + 1
        else hi = mid
      }
      return lo < starts.length && key(starts[lo]!) === unit ? lo : -1
    },
  }
}
