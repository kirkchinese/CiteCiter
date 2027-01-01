import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex } from '@noble/hashes/utils.js'
import type { Quote, Shard, Span } from './model.ts'

export function textHash(text: string): string {
  return bytesToHex(sha256(new TextEncoder().encode(text)))
}

export function boundary(text: string, at: number): boolean {
  return Number.isSafeInteger(at) && at >= 0 && at <= text.length &&
    !(at && at < text.length && /[\uD800-\uDBFF]/u.test(text[at - 1]!) && /[\uDC00-\uDFFF]/u.test(text[at]!))
}

/** UTF-16 half-open offsets in the immutable projection, never the normalized string. */
export function quote(shard: Pick<Shard, 'text' | 'textHash'>, start: number, end: number): Quote {
  const { text, textHash } = shard
  if (start >= end || !boundary(text, start) || !boundary(text, end)) throw new RangeError('Invalid UTF-16 span')
  const left = Math.max(0, start - 64), right = Math.min(text.length, end + 64)
  return {
    start, end, textHash, exact: text.slice(start, end),
    prefix: text.slice(boundary(text, left) ? left : left + 1, start),
    suffix: text.slice(end, boundary(text, right) ? right : right - 1),
  }
}

export const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u
const ligatures: Record<string, string> = { 'ﬀ': 'ff', 'ﬁ': 'fi', 'ﬂ': 'fl', 'ﬃ': 'ffi', 'ﬄ': 'ffl', 'ﬅ': 'st', 'ﬆ': 'st', 'ß': 'ss', 'ς': 'σ' }

interface Segment extends Span { from: number; to: number }
export interface Projection {
  text: string
  /** Return the smallest original span covering a normalized match, including any elided separators inside it. */
  raw(start: number, end: number): Span
}

/** Fold case and ligatures, join CJK wraps and Latin hyphenation; keep mathematical superscripts distinct. */
export function normalize(raw: string): Projection {
  let text = '', cursor = 0
  const segments: Segment[] = []
  function append(value: string, from: number, to: number) {
    if (!value) return
    const prev = segments.at(-1)
    if (prev?.to === from && value.length === to - from && prev.end - prev.start === prev.to - prev.from) {
      prev.end += value.length
      prev.to = to
    } else segments.push({ start: text.length, end: text.length + value.length, from, to })
    text += value
  }
  for (const match of raw.matchAll(/(?<=[\p{Script=Latin}])[-‐]\s*?\r?\n[ \t]*(?=\p{Script=Latin})|\s+|\u00ad|[\p{Lu}\p{Lt}ﬀ-ﬆßς]/gu)) {
    const i = match.index, token = match[0]
    append(raw.slice(cursor, i), cursor, i)
    cursor = i + token.length
    if (/^\s/u.test(token)) {
      const next = raw.codePointAt(cursor)
      if (/[\n\r]/u.test(token) && CJK.test(raw.slice(Math.max(0, i - 2), i).match(/.$/u)?.[0] ?? '') &&
          next !== undefined && CJK.test(String.fromCodePoint(next))) continue
      append(' ', i, cursor)
    } else if (!/^[-‐\u00ad]/u.test(token)) {
      const lower = token.toLowerCase()
      append(ligatures[lower] ?? lower, i, cursor)
    }
  }
  append(raw.slice(cursor), cursor, raw.length)
  function locate(at: number, last: boolean): number {
    let lo = 0, hi = segments.length
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      if (segments[mid]!.end <= at) lo = mid + 1
      else hi = mid
    }
    const s = segments[lo]!
    return s.end - s.start === s.to - s.from ? s.from + at - s.start + Number(last) : last ? s.to : s.from
  }
  return { text, raw(start, end) {
    if (start >= end || !boundary(text, start) || !boundary(text, end)) throw new RangeError('Invalid normalized span')
    return { start: locate(start, false), end: locate(end - 1, true) }
  } }
}
