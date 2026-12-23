/**
 * BeatStreamScanner: an O(delta) validating scanner over streamed `board_lecture` arguments. It checks the JSON grammar
 * as the text arrives (matching delimiters, separators, string escapes, literals and numbers), decodes top-level keys,
 * emits `scene` and `replaceFrom` when their values close and each element of `beats` as soon as it closes, parsing
 * exactly that slice. Duplicate top-level keys, more beats than one call may carry, arguments over the size limit, deep
 * nesting and text after the object are errors. After an error it keeps nothing and ignores further input. Memory is
 * bounded by the one key, value or beat being read. Any split of the same text yields the same events.
 */
import { LIMITS } from '../protocol/limits.ts'

export type ScanEvent =
  | { readonly type: 'scene'; readonly value: unknown }
  | { readonly type: 'replaceFrom'; readonly value: unknown }
  | { readonly type: 'part' | 'plan' | 'effects'; readonly value: unknown }
  | { readonly type: 'beat'; readonly index: number; readonly value: unknown }
  | { readonly type: 'end' }
  | { readonly type: 'error'; readonly message: string }

/** Bounds of the live scan. The complete call is validated again and stays the only durable source. */
export const SCAN_LIMITS = Object.freeze({
  /** Nesting depth of the arguments. */
  depth: 32,
  /** UTF-8 bytes of the argument text: the size a complete call may have. */
  bytes: LIMITS.argsBytes,
  /** Distinct top-level keys (the tool has three). */
  keys: 8,
  /** Beats of one call. */
  beats: LIMITS.beatsPerCall,
  /** Characters of one number. */
  number: 64,
})

/** What an open object or array accepts next. */
type Expect = 'key-or-close' | 'key' | 'colon' | 'value' | 'value-or-close' | 'comma-or-close'

interface Container {
  readonly close: '}' | ']'
  expect: Expect
}

/** The one text region being kept: a top-level key, a `scene`/`replaceFrom` value or a beat. */
interface Capture {
  readonly kind: 'key' | 'value' | 'beat'
  /** Absolute offset of its first character. */
  readonly start: number
  /** Its text from earlier chunks. */
  readonly parts: string[]
}

const NUMBER = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/u
const ESCAPES = '"\\/bfnrt'
const HEX = /^[0-9A-Fa-f]$/u

const isNumberChar = (c: string): boolean => (c >= '0' && c <= '9') || c === '-' || c === '+' || c === '.' || c === 'e' || c === 'E'

export class BeatStreamScanner {
  readonly #code: boolean

  constructor(code = false) { this.#code = code }

  readonly #stack: Container[] = []
  #ended = false
  #failed = false
  #bytes = 0
  /** Absolute offset of the current chunk's first character, and the chunk. */
  #chunkStart = 0
  #chunk = ''
  // The token being read.
  #string = false
  #stringIsKey = false
  #escape = false
  #hex = 0
  #word = ''
  #literal: 'true' | 'false' | 'null' | null = null
  #number = false
  // Retained text and what the scanner knows about the arguments.
  #capture: Capture | null = null
  #key: string | null = null
  readonly #keys = new Set<string>()
  /** The array at depth 2 is the value of `beats`. */
  #inBeats = false
  #beats = 0

  /** True once the arguments object closed or the input was malformed. */
  get done(): boolean { return this.#ended || this.#failed }

  /** Feed the next chunk of argument text. */
  push(delta: string): ScanEvent[] {
    const events: ScanEvent[] = []
    if (this.#failed || delta === '') return events
    const start = this.#chunkStart + this.#chunk.length
    this.#chunkStart = start
    this.#chunk = delta
    for (let k = 0; k < delta.length; k += 1) {
      const code = delta.charCodeAt(k)
      // UTF-8 size; a surrogate pair is four bytes, two for each half.
      this.#bytes += code < 0x80 ? 1 : code < 0x800 || (code >= 0xd800 && code <= 0xdfff) ? 2 : 3
      if (this.#bytes > SCAN_LIMITS.bytes) return this.#fail(events, `arguments exceed ${SCAN_LIMITS.bytes / 1024} KB; send fewer beats per call`)
      this.#step(delta[k]!, start + k, events)
      if (this.#failed) return events
    }
    // A region still open keeps the rest of this chunk.
    const capture = this.#capture
    if (capture !== null) capture.parts.push(delta.slice(Math.max(0, capture.start - start)))
    return events
  }

  /** End of stream: reports an error when the object did not close. */
  finish(): ScanEvent[] {
    if (this.#ended || this.#failed) return []
    return this.#fail([], 'arguments ended before the object closed')
  }

  #fail(events: ScanEvent[], message: string): ScanEvent[] {
    this.#failed = true
    this.#capture = null
    this.#stack.length = 0
    this.#keys.clear()
    this.#chunk = ''
    this.#word = ''
    events.push({ type: 'error', message })
    return events
  }

  /** Close the open region at absolute offset `end` (exclusive) and return its text. */
  #take(end: number): string {
    const capture = this.#capture!
    this.#capture = null
    const from = Math.max(capture.start, this.#chunkStart) - this.#chunkStart
    return capture.parts.join('') + this.#chunk.slice(from, end - this.#chunkStart)
  }

  #parse(text: string, events: ScanEvent[]): unknown {
    try {
      return JSON.parse(text) as unknown
    } catch (error: unknown) {
      this.#fail(events, error instanceof Error ? error.message : String(error))
      return undefined
    }
  }

  #step(c: string, at: number, events: ScanEvent[]): void {
    if (this.#string) { this.#stringChar(c, at, events); return }
    if (this.#literal !== null) {
      if (c !== this.#literal[this.#word.length]) { this.#fail(events, `unexpected "${c}" in ${this.#literal}`); return }
      this.#word += c
      if (this.#word.length === this.#literal.length) {
        this.#literal = null
        this.#word = ''
        this.#valueEnded(at + 1, events)
      }
      return
    }
    if (this.#number) {
      if (isNumberChar(c)) {
        this.#word += c
        if (this.#word.length > SCAN_LIMITS.number) this.#fail(events, 'a number is too long')
        return
      }
      // The number ends before this character, which is read next as structure.
      if (!NUMBER.test(this.#word)) { this.#fail(events, `"${this.#word}" is not a number`); return }
      this.#number = false
      this.#word = ''
      this.#valueEnded(at, events)
      if (this.#failed) return
    }
    if (c === ' ' || c === '\n' || c === '\r' || c === '\t') return
    if (this.#ended) { this.#fail(events, 'text after the arguments object'); return }
    const top = this.#stack[this.#stack.length - 1]
    if (top === undefined) {
      if (c !== '{') { this.#fail(events, 'arguments must be an object'); return }
      this.#stack.push({ close: '}', expect: 'key-or-close' })
      return
    }
    switch (top.expect) {
      case 'key-or-close':
      case 'key':
        if (c === '}' && top.expect === 'key-or-close') { this.#close(at, events); return }
        if (c !== '"') { this.#fail(events, `expected a key but found "${c}"`); return }
        this.#string = true
        this.#stringIsKey = true
        if (this.#stack.length === 1) this.#capture = { kind: 'key', start: at, parts: [] }
        return
      case 'colon':
        if (c !== ':') { this.#fail(events, `expected ":" but found "${c}"`); return }
        top.expect = 'value'
        return
      case 'comma-or-close':
        if (c === ',') { top.expect = top.close === '}' ? 'key' : 'value'; return }
        if (c === top.close) { this.#close(at, events); return }
        this.#fail(events, `expected "," or "${top.close}" but found "${c}"`)
        return
      case 'value-or-close':
      case 'value':
        if (c === ']' && top.expect === 'value-or-close') { this.#close(at, events); return }
        this.#valueStarts(c, at, events)
        return
    }
  }

  #stringChar(c: string, at: number, events: ScanEvent[]): void {
    if (this.#hex > 0) {
      if (!HEX.test(c)) { this.#fail(events, 'invalid \\u escape'); return }
      this.#hex -= 1
      return
    }
    if (this.#escape) {
      this.#escape = false
      if (c === 'u') this.#hex = 4
      else if (!ESCAPES.includes(c)) this.#fail(events, `invalid escape "\\${c}"`)
      return
    }
    if (c === '\\') { this.#escape = true; return }
    if (c === '"') {
      this.#string = false
      if (this.#stringIsKey) this.#keyEnded(at, events)
      else this.#valueEnded(at + 1, events)
      return
    }
    if (c.charCodeAt(0) < 0x20) this.#fail(events, 'a control character inside a string')
  }

  #keyEnded(at: number, events: ScanEvent[]): void {
    this.#stack[this.#stack.length - 1]!.expect = 'colon'
    if (this.#stack.length !== 1) return
    // Keys of the arguments object are decoded, so an escaped spelling names the same key.
    const key = this.#parse(this.#take(at + 1), events)
    if (this.#failed || typeof key !== 'string') return
    if (this.#keys.has(key)) { this.#fail(events, `duplicate key "${key.slice(0, 40)}"`); return }
    this.#keys.add(key)
    if (this.#keys.size > SCAN_LIMITS.keys) { this.#fail(events, 'too many keys in the arguments'); return }
    this.#key = key
  }

  #valueStarts(c: string, at: number, events: ScanEvent[]): void {
    const depth = this.#stack.length
    if (depth === 1 && this.#key === 'beats' && c !== '[') { this.#fail(events, 'beats must be an array'); return }
    if (depth === 1 && (this.#key === 'scene' || this.#key === 'replaceFrom' || (this.#code && ['part', 'plan', 'effects'].includes(this.#key!)))) this.#capture = { kind: 'value', start: at, parts: [] }
    else if (depth === 2 && this.#inBeats) {
      if (this.#beats >= SCAN_LIMITS.beats) { this.#fail(events, `at most ${SCAN_LIMITS.beats} beats per call`); return }
      this.#capture = { kind: 'beat', start: at, parts: [] }
    }
    if (c === '{' || c === '[') {
      if (depth >= SCAN_LIMITS.depth) { this.#fail(events, 'the arguments nest too deeply'); return }
      if (depth === 1 && this.#key === 'beats') this.#inBeats = true
      this.#stack.push(c === '{' ? { close: '}', expect: 'key-or-close' } : { close: ']', expect: 'value-or-close' })
      return
    }
    if (c === '"') { this.#string = true; this.#stringIsKey = false; return }
    if (c === '-' || (c >= '0' && c <= '9')) { this.#number = true; this.#word = c; return }
    if (c === 't' || c === 'f' || c === 'n') { this.#literal = c === 't' ? 'true' : c === 'f' ? 'false' : 'null'; this.#word = c; return }
    this.#fail(events, `unexpected "${c}"`)
  }

  #close(at: number, events: ScanEvent[]): void {
    this.#stack.pop()
    if (this.#stack.length === 0) {
      this.#ended = true
      this.#keys.clear()
      events.push({ type: 'end' })
      return
    }
    if (this.#stack.length === 1) this.#inBeats = false
    this.#valueEnded(at + 1, events)
  }

  /** A value ended at absolute offset `end` (exclusive) inside the container now on top. */
  #valueEnded(end: number, events: ScanEvent[]): void {
    this.#stack[this.#stack.length - 1]!.expect = 'comma-or-close'
    const capture = this.#capture
    if (capture === null) return
    const depth = this.#stack.length
    if (capture.kind === 'value' && depth === 1) {
      const key = this.#key as 'scene' | 'replaceFrom' | 'part' | 'plan' | 'effects'
      const value = this.#parse(this.#take(end), events)
      if (!this.#failed) events.push({ type: key, value })
    } else if (capture.kind === 'beat' && depth === 2 && this.#inBeats) {
      const value = this.#parse(this.#take(end), events)
      if (!this.#failed) events.push({ type: 'beat', index: this.#beats, value })
      this.#beats += 1
    }
  }
}
