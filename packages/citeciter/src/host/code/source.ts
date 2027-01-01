/** A resident resolver loads only frozen keys and explicitly referenced safe workspace files. */
import type { CodeEffect, CodeEffectSpec, CodeHeader, CodeLectureArgs, CodeRef, CodeSlice, CodeSource } from '@citeciter/lecture-engine'
import { basename, extname, join } from 'node:path'
import type { CodeFile, CodeFileBody, CodeOmission } from '../../shared/code.ts'
import { locate, sourceMessageOf } from '../evidence.ts'
import { sensitive } from '../sensitive.ts'
import type { OpenedSource } from '../tools/read-source.ts'
import { privatePath } from '../workspace/git.ts'
import { codePath, FULL_LINES, language, localText, pathKey, splitLines, validCodePath, type Highlight } from './material.ts'
import { inHunk } from './notice.ts'
import { MaterialStore, type Manifest } from './store.ts'

const absolutePath = /^(?:[a-z]:)?\//iu

const reasons: Record<Exclude<CodeOmission, 'unselected'>, string> = {
  binary: 'is binary', oversized: 'is too large', secret: 'holds a secret', private: 'is private', link: 'is a link',
  special: 'is not a regular file', missing: 'no longer exists', protected: 'is protected', generated: 'is generated',
  limit: 'did not fit into the lecture', unavailable: 'could not be read',
}

/** Why a changed file has no code, in words that end retries: the model otherwise tries other spellings of the path. */
export function leftOut(file: Pick<CodeFile, 'path' | 'omitted'>): string {
  const why = file.omitted === 'unselected' ? `The user left ${file.path} out of this lecture` : `${file.path} ${reasons[file.omitted ?? 'unavailable']}`
  return `${why}. Do not show or check it; at most name it in say.`
}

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
  /** Whether a relative path names a file of the working folder, once looked up. */
  readonly #local = new Map<string, 'absent' | 'present'>()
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
    const named = this.#named(path)
    if (!named) return 'Use a listed file or hunk id.'
    const matches = this.material.files.filter(file => file.status !== 'unchanged' && [file.path, basename(file.path),
      file.path.slice(0, file.path.length - extname(file.path).length), basename(file.path, extname(file.path))].some(name => pathKey(name) === pathKey(named)))
    if (!matches.length) matches.push(...this.#below(named))
    if (matches.length !== 1) return matches.length ? `Multiple paths match: ${matches.map(file => file.path).join(', ')}. Give path:start-end.` : 'No matching changed file.'
    const file = matches[0]!
    if (file.omitted) return leftOut(file)
    if (file.hunks.length !== 1) return `Choose a hunk or range in ${file.path}: ${file.hunks.map(h => `${h.id}:${h.new[0]}-${h.new[0] + Math.max(0, h.new[1] - 1)}`).join(', ') || 'no code available'}.`
    return { hunk: file.hunks[0]!.id }
  }

  /** The model may spell a listed path absolutely, with `\`, or relative to the working folder. */
  #named(path: string): string | undefined {
    return validCodePath(path) ? path : codePath(this.#root, path)
  }

  /** A path given below a folder of the change, as `survey/run.py` for `/home/me/project/survey/run.py`. */
  #below(path: string): CodeFile[] {
    if (absolutePath.test(path)) return []
    const tail = pathKey(`/${path}`)
    return this.material.files.filter(file => file.status !== 'unchanged' && pathKey(file.path).endsWith(tail))
  }

  #exact(path: string): CodeFile | undefined {
    const key = pathKey(path)
    return this.material.files.find(file => pathKey(file.path) === key)
  }

  /**
   * A relative path that is not listed may be the tail of a changed file elsewhere, as `README.md` for the other repository's
   * README. It is that file only when the working folder has none; when both exist the model must choose. A string is that question.
   */
  #file(ref: CodeRef): CodeFile | string | undefined {
    if (ref.hunk) return this.material.files.find(file => file.hunks.some(h => h.id === ref.hunk))
    const path = ref.path && this.#named(ref.path)
    if (!path) return
    const exact = this.#exact(path)
    if (exact && exact.status !== 'unchanged') return exact
    const tails = this.#below(path)
    if (!tails.length) return exact
    const local = exact ? 'present' : this.#local.get(pathKey(path))
    const names = tails.map(file => `${file.path}${file.hunks.length ? ` (${file.hunks.map(h => h.id).join(', ')})` : ''}`).join(', ')
    if (local === 'present') return `${path} is a file of the working folder and the changed ${names}. Give the hunk or the full path.`
    if (local === 'absent') return tails.length === 1 ? tails[0] : `Several changed files end with ${path}: ${names}. Give the hunk or the full path.`
    return undefined
  }

  need(ref: CodeRef): Promise<void> | undefined {
    const file = this.#file(ref)
    if (typeof file === 'string' || file && (this.#bodies.has(file.key) || file.body === 'none')) return
    return this.#queued(() => this.#load(ref))
  }

  #queued<T>(work: () => Promise<T>): Promise<T> {
    const result = this.#writes.then(work)
    this.#writes = result.then(() => undefined, (_fileUnavailable: unknown) => { /* A later ref can still load. */ })
    return result
  }

  async #body(file: CodeFile): Promise<void> {
    if (file.body !== 'none' && !this.#bodies.has(file.key)) this.#bodies.set(file.key, await this.#store.body(this.material, file.key))
  }

  async #load(ref: CodeRef): Promise<void> {
    this.#lifetime.signal.throwIfAborted()
    const file = this.#file(ref)
    if (typeof file === 'string') return
    if (file) return this.#body(file)
    const path = ref.path && this.#named(ref.path)
    if (!path || ref.hunk) return
    // A tail of a changed file is never added as a file of the working folder: the model has to choose between the two first.
    const tail = this.#below(path).length > 0
    await this.#open(path, !tail)
    const found = tail && this.#file(ref)
    if (found && typeof found !== 'string') await this.#body(found)
  }

  /** The file at exactly this path: a listed one with its body, or a safe unchanged one, kept when `keep`. */
  async #open(path: string, keep = true): Promise<CodeFile | undefined> {
    const listed = this.#exact(path)
    if (listed) { await this.#body(listed); return listed }
    if (privatePath(path) || this.material.files.length >= 600) return
    const signal = this.#lifetime.signal
    const { text, omitted } = await localText(this.#root, path, signal, 1024 * 1024)
    if (!absolutePath.test(path)) this.#local.set(pathKey(path), text === undefined && !omitted ? 'absent' : 'present')
    if (text === undefined || !keep) return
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
    return extra
  }

  slice(ref: CodeRef): CodeSlice | string {
    const file = this.#file(ref)
    if (typeof file === 'string') return file
    const body = file && this.#bodies.get(file.key)
    if (!file || !body) return file?.omitted ? leftOut(file) : 'This file or hunk is not available. Choose a listed hunk or a safe workspace path.'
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
    // One unverifiable effect costs only itself: the model otherwise resends the whole part until every effect fits.
    const checked: CodeEffect[] = [], left: { index: number; reason: string }[] = []
    for (const [index, effect] of (effects ?? []).entries()) {
      const result = await this.#effect(effect)
      if (typeof result === 'string') left.push({ index, reason: result.replace(/\.$/u, '') })
      else checked.push(result)
    }
    if (left.length && !checked.length) return `No effect verified. ${left.map(({ index, reason }) => `effects[${index}] ${effects![index]!.at}: ${reason}`).join('; ')}. Fix or omit these effects.`
    return { ...(part ? { part } : {}), ...(reason ? { reason } : {}), ...(plan ? { plan } : {}), ...(effects ? { effects: checked } : {}), ...(left.length ? { left } : {}) }
  }

  /**
   * Line and name decide which file an effect means: as written from the working folder, a changed file ending with the
   * path, or the path below the other folders of the lecture. Both repositories may have a `README.md`; when line and name
   * fit in both, the model has to say which, because a link to the wrong one would look verified.
   */
  async #effect(effect: CodeEffectSpec): Promise<CodeEffect | string> {
    const name = effect.name
    if (!name?.trim()) return 'add name, a symbol that stands on that line'
    const match = /^(.+):([1-9]\d*)$/u.exec(effect.at)
    const path = match && this.#named(match[1]!)
    if (!path) return 'use path:line, with a listed path or an absolute one'
    const line = Number(match[2])
    const below = absolutePath.test(path) ? [] : (this.material.folders?.slice(1) ?? []).flatMap(folder => codePath(this.#root, join(folder, path)) ?? [])
    const places = [...new Map([path, ...this.#below(path).map(file => file.path), ...below].map(item => [pathKey(item), item])).values()]
    let omitted: string | undefined, short: string | undefined
    const reads: string[] = []
    const found: CodeFile[] = []
    for (const place of places) {
      const file = await this.#queued(() => this.#open(place))
      if (!file) continue
      if (file.omitted) { omitted ??= leftOut(file); continue }
      const row = this.#bodies.get(file.key)?.rows.find(item => item.new === line)
      if (!row) { short ??= `${file.path} has no line ${line} in this lecture`; continue }
      if (row.text.includes(name)) { found.push(file); continue }
      const text = row.text.trim()
      reads.push(sensitive(row.text, file.path) ? `${file.path}:${line} is a protected line` : `${file.path}:${line} reads "${text.length > 80 ? `${text.slice(0, 79)}…` : text}"`)
    }
    if (found.length > 1) return `fits ${found.map(file => file.status === 'unchanged' && !absolutePath.test(file.path) ? `${file.path} of the working folder` : file.path).join(' and ')}. Give the full path`
    if (found[0]) return { path: found[0].path, file: found[0].key, line, name, text: effect.text, verdict: effect.verdict }
    return omitted ?? (reads.length ? `${reads.join(', ')}, without "${name}"` : short ?? 'no such file')
  }
}
