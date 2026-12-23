/** A resident resolver loads only frozen keys and explicitly referenced safe workspace files. */
import type { CodeHeader, CodeLectureArgs, CodeRef, CodeSlice, CodeSource } from '@citeciter/lecture-engine'
import { basename, extname } from 'node:path'
import type { CodeFile, CodeFileBody } from '../../shared/code.ts'
import { locate, sourceMessageOf } from '../evidence.ts'
import { sensitive } from '../sensitive.ts'
import type { OpenedSource } from '../tools/read-source.ts'
import { privatePath, validPath } from '../workspace/git.ts'
import { FULL_LINES, language, localText, pathKey, splitLines, type Highlight } from './material.ts'
import { inHunk } from './notice.ts'
import { MaterialStore, type Manifest } from './store.ts'

/** Expand a matching fragment to the speaker's sentence: the omitted prefix may negate the quote. */
export function reasonSentence(raw: string, quote: string): string | undefined {
  const span = locate(raw, quote)
  if (!span) return
  const bounds = (punctuation: RegExp) => {
    let start = 0, end = raw.length
    for (const mark of raw.matchAll(punctuation)) {
      const offset = mark.index + mark[0].length
      if (offset <= span.start) start = offset
      if (offset >= span.end) { end = offset; break }
    }
    return { start, end }
  }
  const sentence = bounds(/[。！？\n]|[.!?](?=\s|$)/gu)
  const text = (start: number, end: number) => raw.slice(start, end).trim().replace(/\s+/gu, ' ')
  const whole = text(sentence.start, sentence.end)
  if (whole.length <= 240) return whole
  const clause = bounds(/[，,；;。！？\n]|[.!?](?=\s|$)/gu)
  const excerpt = (clause.start > sentence.start ? '…' : '') + text(clause.start, clause.end) + (clause.end < sentence.end ? '…' : '')
  return excerpt.length <= 240 ? excerpt : undefined
}

export class FrozenCode implements CodeSource {
  readonly #store: MaterialStore
  readonly #root: string
  readonly #source: (signal: AbortSignal) => Promise<OpenedSource>
  readonly #highlight: Highlight | undefined
  readonly #bodies = new Map<string, CodeFileBody>()
  readonly #lifetime = new AbortController()
  #manifest: Manifest
  #writes: Promise<void> = Promise.resolve()

  constructor(store: MaterialStore, manifest: Manifest, root: string, source: (signal: AbortSignal) => Promise<OpenedSource>, highlight?: Highlight) {
    this.#store = store; this.#manifest = manifest; this.#root = root; this.#source = source; this.#highlight = highlight
  }

  get material() { return this.#manifest.material }
  get notice() { return this.#manifest.notice }

  /** A paused board may stay resident long after the last teaching turn. Release its grammar heap. */
  releaseHighlight(): Promise<void> {
    this.#writes = this.#writes.then(() => this.#highlight?.close?.())
    return this.#writes
  }

  async close(): Promise<void> { this.#lifetime.abort(); await this.releaseHighlight() }

  /** A bare name may resolve only when it selects exactly one changed file and one hunk. */
  match(path: string): CodeRef | string {
    if (!validPath(path)) return 'Use a listed file or hunk id.'
    const matches = this.material.files.filter(file => file.status !== 'unchanged' && [file.path, basename(file.path),
      file.path.slice(0, file.path.length - extname(file.path).length), basename(file.path, extname(file.path))].some(name => pathKey(name) === pathKey(path)))
    if (matches.length !== 1) return matches.length ? `Multiple paths match: ${matches.slice(0, 4).map(file => file.path).join(', ')}. Give path:start-end.` : 'No matching changed file.'
    const file = matches[0]!
    if (file.hunks.length !== 1) return `Choose a hunk or range in ${file.path}: ${file.hunks.slice(0, 8).map(h => `${h.id}:${h.new[0]}-${h.new[0] + Math.max(0, h.new[1] - 1)}`).join(', ') || 'no code available'}.`
    return { hunk: file.hunks[0]!.id }
  }

  #file(ref: CodeRef): CodeFile | undefined {
    if (ref.hunk) return this.material.files.find(file => file.hunks.some(h => h.id === ref.hunk))
    if (!ref.path) return
    const key = pathKey(ref.path)
    return this.material.files.find(file => pathKey(file.path) === key)
  }

  need(ref: CodeRef): Promise<void> | undefined {
    const file = this.#file(ref)
    if (file && (this.#bodies.has(file.key) || file.body === 'none')) return
    const work = this.#writes.then(() => this.#load(ref))
    this.#writes = work.catch((_fileUnavailable: unknown) => { /* A later ref can still load. */ })
    return work
  }

  async #load(ref: CodeRef): Promise<void> {
    const signal = this.#lifetime.signal
    signal.throwIfAborted()
    const file = this.#file(ref)
    if (file) {
      if (file.body !== 'none' && !this.#bodies.has(file.key)) this.#bodies.set(file.key, await this.#store.body(this.material, file.key))
      return
    }
    const path = ref.path
    if (!path || ref.hunk || !validPath(path) || privatePath(path) || this.material.files.length >= 600) return
    const { text } = await localText(this.#root, path, signal, 1024 * 1024)
    if (text === undefined) return
    const lines = splitLines(text)
    if (lines.length > FULL_LINES || lines.some(line => line.length > 20_000)) return
    const key = `f${this.material.files.length + 1}`
    const body: CodeFileBody = { file: key, rows: lines.map((text, i) => ({ kind: 'context', text, old: i + 1, new: i + 1 })) }
    const lang = language(path)
    await this.#highlight?.(lang, body.rows, signal)
    const extra: CodeFile = { key, lang, path, body: 'full', status: 'unchanged', hunks: [], added: 0, deleted: 0 }
    const material = { ...this.material, files: [...this.material.files, extra] }
    this.#manifest = await this.#store.extend(this.#manifest, material, body, signal)
    this.#bodies.set(key, body)
  }

  slice(ref: CodeRef): CodeSlice | string {
    const file = this.#file(ref)
    const body = file && this.#bodies.get(file.key)
    if (!file || !body) return 'This file or hunk is not available. Choose a listed hunk or a safe workspace path.'
    const hunk = file.hunks.find(h => h.id === ref.hunk)
    const side = file.status === 'deleted' || hunk?.new[1] === 0 ? 'old' : 'new'
    const matching = hunk ? body.rows.filter(row => inHunk(row, hunk)) : body.rows
    const from = ref.from, to = ref.to ?? from
    if (from !== undefined && to !== undefined && (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || from < 1 || to < from)) return 'Use a positive inclusive line range.'
    let rows = matching
    if (from !== undefined && to !== undefined) {
      const start = rows.findIndex(row => row[side] === from), end = rows.findIndex(row => row[side] === to)
      if (start < 0 || end < start || rows.slice(start, end + 1).filter(row => row[side] !== undefined).length !== to - from + 1) return 'Line range is outside the frozen code.'
      let first = start
      while (first > 0 && rows[first - 1]?.kind === 'remove' && rows[start]?.kind === 'add') first--
      rows = rows.slice(first, end + 1)
    }
    if (!rows.length) return 'Choose a nonempty range of frozen code.'
    return { file: file.key, path: file.path, lang: file.lang, ...(hunk ? { hunk: hunk.id } : {}), rows }
  }

  async prepare(header: Pick<CodeLectureArgs, 'part' | 'plan' | 'effects'>): Promise<CodeHeader | string> {
    const { part, plan, effects } = header
    const why = part?.why
    let reason: CodeHeader['reason']
    if (why) {
      if (sensitive(why.quote)) return 'Omit sensitive information from why.'
      let sentence: string | undefined
      try {
        const opened = await this.#source(this.#lifetime.signal)
        try {
          if (why.seq >= 0 && why.seq < opened.log.length) {
            const event = (await opened.log.read(why.seq, why.seq + 1))[0]
            const msg = event && sourceMessageOf(event)
            if (msg && !sensitive(msg.text)) sentence = reasonSentence(msg.text, why.quote)
          }
        } finally { opened.release() }
      } catch (_sourceUnavailable) { this.#lifetime.signal.throwIfAborted() }
      reason = sentence ? { text: sentence, quoted: true, seq: why.seq } : { text: why.quote.slice(0, 240), quoted: false }
    }
    const checked: NonNullable<CodeHeader['effects']>[number][] = []
    for (const effect of effects ?? []) {
      if (!effect.name?.trim()) return 'For each effect add name: a symbol that stands on that line.'
      const match = /^(.+):([1-9]\d*)$/u.exec(effect.at)
      if (!match) return 'Use a workspace-relative path:line in effects.'
      const path = match[1]!, line = Number(match[2])
      await this.need({ path })
      const file = this.#file({ path })
      const row = file && this.#bodies.get(file.key)?.rows.find(item => item.new === line)
      if (!file || !row || !row.text.includes(effect.name)) return `Cannot verify ${effect.at}. Check the line and symbol or omit this effect.`
      checked.push({ path: file.path, file: file.key, line, name: effect.name, text: effect.text, verdict: effect.verdict })
    }
    return { ...(part ? { part } : {}), ...(reason ? { reason } : {}), ...(plan ? { plan } : {}), ...(effects ? { effects: checked } : {}) }
  }
}
