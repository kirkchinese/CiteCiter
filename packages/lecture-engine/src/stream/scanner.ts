/**
 * BeatStreamScanner: an O(delta) JSON state machine over streamed `board_lecture` arguments. It records top-level
 * keys, emits `scene` and `replaceFrom` when their values close and emits each element of `beats` as soon as it closes,
 * parsing exactly that slice. Memory is bounded by the element being read. Any split of the same text yields the same
 * events.
 */

export type ScanEvent =
  | { readonly type: 'scene'; readonly value: unknown }
  | { readonly type: 'replaceFrom'; readonly value: unknown }
  | { readonly type: 'beat'; readonly index: number; readonly value: unknown }
  | { readonly type: 'end' }
  | { readonly type: 'error'; readonly message: string }

export class BeatStreamScanner {
  #buf = ''
  #base = 0
  #stack: string[] = []
  #inString = false
  #escape = false
  #expectKey = false
  #key: string | null = null
  #keyStart = -1
  #valueStart = -1
  #valueActive = false
  #valueIsString = false
  #inBeats = false
  #beatStart = -1
  #beatIsString = false
  #beatIndex = 0
  #done = false
  #failed = false

  /** True once the top-level object closed or the input was malformed. */
  get done(): boolean { return this.#done || this.#failed }

  /** Feed the next chunk of argument text. */
  push(delta: string): ScanEvent[] {
    const events: ScanEvent[] = []
    if (this.#done || this.#failed || delta === '') return events
    const start = this.#base + this.#buf.length
    this.#buf += delta
    for (let k = 0; k < delta.length; k += 1) {
      this.#step(delta[k]!, start + k, events)
      if (this.#done || this.#failed) break
    }
    this.#trim()
    return events
  }

  /** End of stream: reports an error when the object did not close. */
  finish(): ScanEvent[] {
    if (this.#done || this.#failed) return []
    this.#failed = true
    return [{ type: 'error', message: 'arguments ended before the object closed' }]
  }

  #slice(from: number, to: number): string {
    return this.#buf.slice(from - this.#base, to - this.#base)
  }

  #trim(): void {
    const keep = Math.min(...[this.#valueStart, this.#beatStart, this.#keyStart].filter(v => v >= 0), this.#base + this.#buf.length)
    if (keep > this.#base) {
      this.#buf = this.#buf.slice(keep - this.#base)
      this.#base = keep
    }
  }

  #parse(text: string, events: ScanEvent[]): unknown {
    try {
      return JSON.parse(text) as unknown
    } catch (error) {
      this.#failed = true
      events.push({ type: 'error', message: error instanceof Error ? error.message : String(error) })
      return undefined
    }
  }

  #emitValue(end: number, events: ScanEvent[]): void {
    const key = this.#key
    this.#valueActive = false
    if (this.#valueStart < 0 || (key !== 'scene' && key !== 'replaceFrom')) { this.#valueStart = -1; return }
    const text = this.#slice(this.#valueStart, end)
    this.#valueStart = -1
    const value = this.#parse(text, events)
    if (!this.#failed) events.push({ type: key, value })
  }

  #emitBeat(end: number, events: ScanEvent[]): void {
    const text = this.#slice(this.#beatStart, end)
    this.#beatStart = -1
    const value = this.#parse(text, events)
    if (!this.#failed) events.push({ type: 'beat', index: this.#beatIndex, value })
    this.#beatIndex += 1
  }

  #valueBegins(at: number, isString: boolean): void {
    const depth = this.#stack.length
    if (depth === 1 && !this.#expectKey && !this.#valueActive) { this.#valueActive = true; this.#valueIsString = isString; this.#valueStart = this.#key === 'scene' || this.#key === 'replaceFrom' ? at : -1 }
    else if (depth === 2 && this.#inBeats && this.#beatStart < 0) { this.#beatStart = at; this.#beatIsString = isString }
  }

  #step(c: string, at: number, events: ScanEvent[]): void {
    if (this.#inString) {
      if (this.#escape) { this.#escape = false; return }
      if (c === '\\') { this.#escape = true; return }
      if (c !== '"') return
      this.#inString = false
      const depth = this.#stack.length
      if (depth === 1 && this.#expectKey && this.#keyStart >= 0) {
        this.#key = this.#slice(this.#keyStart, at)
        this.#keyStart = -1
      } else if (depth === 1 && this.#valueActive && this.#valueIsString) {
        this.#emitValue(at + 1, events)
      } else if (depth === 2 && this.#inBeats && this.#beatStart >= 0 && this.#beatIsString) {
        this.#emitBeat(at + 1, events)
      }
      return
    }
    switch (c) {
      case ' ': case '\n': case '\r': case '\t': return
      case '"': {
        this.#inString = true
        if (this.#stack.length === 1 && this.#expectKey) this.#keyStart = at + 1
        else this.#valueBegins(at, true)
        return
      }
      case '{': case '[': {
        if (this.#stack.length === 0) {
          if (c !== '{') { this.#failed = true; events.push({ type: 'error', message: 'arguments must be an object' }); return }
          this.#stack.push(c)
          this.#expectKey = true
          return
        }
        this.#valueBegins(at, false)
        if (this.#stack.length === 1 && this.#key === 'beats' && c === '[') this.#inBeats = true
        this.#stack.push(c)
        return
      }
      case '}': case ']': {
        const depth = this.#stack.length
        if (depth === 2 && this.#inBeats && this.#beatStart >= 0 && !this.#beatIsString) this.#emitBeat(at, events)
        if (depth === 1 && this.#valueActive && !this.#valueIsString) this.#emitValue(at, events)
        this.#stack.pop()
        const now = this.#stack.length
        if (now === 2 && this.#inBeats && this.#beatStart >= 0) this.#emitBeat(at + 1, events)
        else if (now === 1) {
          if (this.#valueActive) this.#emitValue(at + 1, events)
          if (this.#inBeats && this.#key === 'beats') this.#inBeats = false
        } else if (now === 0) {
          this.#done = true
          events.push({ type: 'end' })
        }
        return
      }
      case ',': {
        const depth = this.#stack.length
        if (depth === 1) {
          if (this.#valueActive && !this.#valueIsString) this.#emitValue(at, events)
          this.#expectKey = true
          this.#key = null
        } else if (depth === 2 && this.#inBeats && this.#beatStart >= 0 && !this.#beatIsString) this.#emitBeat(at, events)
        return
      }
      case ':': {
        if (this.#stack.length === 1) this.#expectKey = false
        return
      }
      default:
        this.#valueBegins(at, false)
    }
  }
}
