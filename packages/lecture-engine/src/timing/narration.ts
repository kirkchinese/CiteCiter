/**
 * Timing model v1 for narration: deterministic reading time from the text (no audio). CJK character 250 ms; Latin word
 * 380 ms (+15 ms per letter beyond 6); digit 180 ms; `，、；：,;:` 220 ms; `。！？.!?` 420 ms; line break 500 ms; other
 * symbols 120 ms; `[[cue]]` marks cost nothing. A cue's time is the duration of the text before it.
 */
import type { Narration } from '../engine/model.ts'
import type { BeatThen } from '../protocol/types.ts'
import { LIMITS } from '../protocol/limits.ts'
import { isWide } from '../text/metrics.ts'

export const TIMING_VERSION = 1 as const

const SHORT_PAUSE = new Set([...'，、；：,;:'])
const LONG_PAUSE = new Set([...'。！？.!?…'])

/** Split narration into spoken text and cue offsets. */
export function parseNarration(say: string | undefined): Narration {
  const source = say ?? ''
  const cues: { name: string; offset: number }[] = []
  let text = ''
  const re = /\[\[\s*([A-Za-z0-9_-]{1,32})\s*\]\]/gu
  let last = 0
  for (let m = re.exec(source); m !== null; m = re.exec(source)) {
    text += source.slice(last, m.index)
    cues.push({ name: m[1]!, offset: text.length })
    last = re.lastIndex
  }
  text += source.slice(last)
  const sentences: [number, number][] = []
  let start = 0
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!
    const end = ch === '\n' || (LONG_PAUSE.has(ch) && !(ch === '.' && /\d/u.test(text[i + 1] ?? '')))
    if (end) {
      let j = i + 1
      while (j < text.length && (LONG_PAUSE.has(text[j]!) || '”’」』)）'.includes(text[j]!))) j += 1
      if (text.slice(start, j).trim() !== '') sentences.push([start, j])
      start = j
      i = j - 1
    }
  }
  if (text.slice(start).trim() !== '') sentences.push([start, text.length])
  return { text, cues, sentences }
}

/** Recover a question even in an older lecture where the teacher asked it aloud and only requested a wait. */
export function resolveThen(then: BeatThen | undefined, narration: Narration): BeatThen {
  if (then !== 'wait') return then ?? 'go'
  for (const [start, end] of narration.sentences) {
    const sentence = narration.text.slice(start, end).trim()
    if (/[?？]/u.test(sentence)) return { check: { ask: sentence.slice(-LIMITS.askChars) } }
  }
  return 'wait'
}

/**
 * Per-character timing weights: `weights[i]` is the ms spent before reaching offset i+1 (cumulative form in
 * `cumulative`). Latin words carry their whole cost on the first letter.
 */
export function narrationWeights(text: string): { readonly cumulative: Float64Array; readonly total: number; readonly words: readonly (readonly [number, number])[] } {
  const cumulative = new Float64Array(text.length + 1)
  const words: [number, number][] = []
  let t = 0
  let i = 0
  while (i < text.length) {
    const cp = text.codePointAt(i)!
    const ch = String.fromCodePoint(cp)
    const len = ch.length
    let cost = 0
    if (/[A-Za-z]/u.test(ch)) {
      let j = i
      while (j < text.length && /[A-Za-z'’-]/u.test(text[j]!)) j += 1
      const letters = j - i
      words.push([i, t])
      cost = 380 + Math.max(0, letters - 6) * 15
      for (let k = i; k < j; k += 1) cumulative[k] = t + cost * ((k - i) / letters)
      t += cost
      i = j
      cumulative[i] = t
      continue
    }
    cumulative[i] = t
    if (isWide(cp) && !SHORT_PAUSE.has(ch) && !LONG_PAUSE.has(ch)) { words.push([i, t]); cost = 250 }
    else if (/\d/u.test(ch)) { if (!/\d/u.test(text[i - 1] ?? '')) words.push([i, t]); cost = 180 }
    else if (SHORT_PAUSE.has(ch)) cost = 220
    else if (LONG_PAUSE.has(ch)) cost = 420
    else if (ch === '\n') cost = 500
    else if (ch.trim() === '') cost = 0
    else cost = 120
    t += cost
    for (let k = 1; k <= len; k += 1) cumulative[i + k] = t
    i += len
  }
  cumulative[text.length] = t
  return { cumulative, total: Math.round(t), words }
}

/** Canonical narration timing: total ms, cue times and word starts. */
export function narrationTiming(n: Narration): { readonly sayMs: number; readonly cues: Record<string, number>; readonly words: readonly (readonly [number, number])[] } {
  const { cumulative, total, words } = narrationWeights(n.text)
  const cues: Record<string, number> = {}
  // Acceptance refuses names Object.prototype carries, so no assignment here reaches an inherited setter.
  for (const cue of n.cues) if (!(cue.name in Object.prototype)) cues[cue.name] = Math.round(cumulative[cue.offset] ?? total)
  return { sayMs: total, cues, words: words.map(([o, ms]) => [o, Math.round(ms)] as const) }
}
