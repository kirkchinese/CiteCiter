/** Shared Markdown files. User edits, tool updates and answer receipts share one serial writer. */
import { randomUUID } from 'node:crypto'
import { watch, type FSWatcher } from 'node:fs'
import { lstat, mkdir, readFile, readdir, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { markdown, pointLine, pointsOf, type PointBasis, type PointState } from '../../shared/profile-points.ts'
import { PROFILE_BYTES, profileName, readProfile, SUBJECT_BYTES,
  type ProfileAnswer, type ProfileBody, type ProfileEntry, type ProfileSave } from '../../shared/profile.ts'
import { writeFileAtomic } from '../catalog.ts'
import { spanHash } from '../evidence.ts'
import { sensitive } from '../sensitive.ts'
import { tokenize } from './bm25.ts'
import { RecallIndex, type Receipt } from './recall.ts'

export { sensitive } from '../sensitive.ts'

export interface Point {
  subject: string; state: PointState; text: string; basis?: PointBasis | undefined
  id?: string | undefined; version?: string | undefined
}
interface Removal { subject: string; id: string; version: string; remove: true }

/** Per-Topic optimistic concurrency tokens. An unrelated addition cannot authorize revising an unseen line. */
export class PointReads {
  readonly #lines = new Map<string, string>()
  readonly #visible = new Map<string, { seq: number; version: string }>()
  readonly #suggested = new Set<string>()

  /** A shared word (including a translation in a title) suggests reuse, never a silent merge. */
  similar(title: string, files: Iterable<ProfileEntry>): string | undefined {
    if (this.#suggested.has(title)) return
    const terms = new Set(tokenize(title))
    for (const file of files) {
      if (file.kind !== 'subject' || sensitive(file.title)) continue
      if (tokenize(file.title).some(term => terms.has(term))) {
        this.#suggested.add(title)
        return file.title
      }
    }
    return undefined
  }

  admit({ name, id, version }: Receipt, seq: number): void {
    this.#visible.set(`${name}:${id}`, { seq, version })
  }

  compact(start: number, end: number): void {
    for (const [key, { seq }] of this.#visible) if (seq >= start && seq <= end) this.#visible.delete(key)
  }

  visible({ name, id, version }: Receipt): boolean {
    return this.#visible.get(`${name}:${id}`)?.version === version
  }

  remember(name: string, text: string): string {
    return text.split(/\r?\n/u).map(row => {
      const id = /^- \[([0-9a-f]{8})\] /u.exec(row)?.[1]
      if (!id) return row
      const key = `${name}:${id}`
      const version = spanHash(row)
      this.#lines.delete(key)
      this.#lines.set(key, version)
      if (this.#lines.size > 512) this.#lines.delete(this.#lines.keys().next().value!)
      return `${row} (version: ${version})`
    }).join('\n')
  }

  /** Only returned rows authorize a revision. Keep small files verbatim; prioritize struggles on overflow. */
  read(name: string, text: string, filter?: string): string {
    const rows = text.split(/\r?\n/u)
    const points = pointsOf(text).filter(point => point.state !== 'answers')
    const term = filter?.trim().toLowerCase()
    // A version suffix costs 28 bytes, plus a newline. Leave room for the truncated-result hint.
    if (!term && Buffer.byteLength(text) + 29 * points.length <= 5900) return this.remember(name, text)
    const selected: string[] = []
    let bytes = 0
    const candidates = points.filter(point => !term || rows[point.line]!.toLowerCase().includes(term))
    candidates.sort((a, b) => Number(b.state === 'unsure') - Number(a.state === 'unsure')
      || (b.date ?? '').localeCompare(a.date ?? '') || b.line - a.line)
    for (const point of candidates) {
      const row = rows[point.line]!
      const size = Buffer.byteLength(row) + 29
      if (bytes + size > 5900) continue
      selected.push(row)
      bytes += size
    }
    const hidden = points.length - selected.length
    const result = this.remember(name, selected.join('\n'))
    return hidden ? `${result}\n${hidden} more points not shown. Read again with text to filter by keyword or id.` : result
  }

  matches(name: string, id: string, row: string): boolean {
    const version = spanHash(row)
    return this.#lines.get(`${name}:${id}`) === version || this.visible({ name, id, version })
  }
}

function checked(text: string, limit: number): string {
  if (sensitive(text)) throw new Error('Do not save credentials in a learner profile')
  if (Buffer.byteLength(text) > limit) throw new Error(`File exceeds ${limit} UTF-8 bytes; merge existing points instead of adding`)
  return text
}

function normalize(name: string): string {
  return profileName.parse(name.normalize('NFC'))
}

function isSubject(name: string): boolean { return !/^(?:profile$|index$|answers-)/iu.test(name) }
function answerName(topicId: string): string { return `answers-${spanHash(topicId)}` }
function missing(error: unknown): boolean { return (error as NodeJS.ErrnoException).code === 'ENOENT' }

/** The display title and immutable id stay in frontmatter even when an unsafe filename needs adjustment. */
function describe(name: string, text: string, updatedAt: number): ProfileEntry {
  const points = pointsOf(text)
  const kind = isSubject(name) ? 'subject' : 'answers'
  const id = /^  id: ([a-f0-9-]{36})$/mu.exec(text)?.[1] ?? name
  const quoted = /^name: (".*")$/mu.exec(text)?.[1]
  let title = name
  if (quoted) {
    try { title = (JSON.parse(quoted) as string).slice(0, 160) } catch (_invalidTitle) { /* Keep the file stem. */ }
  }
  if (kind === 'answers') title = points[0]?.text.split(' → ')[0]?.slice(0, 100) ?? ''
  return { name, id, title, kind, count: points.length, updatedAt }
}

function subjectStem(title: string, files: Map<string, ProfileEntry>): string {
  const key = title.toLowerCase()
  const existing = [...files.values()].find(item => item.kind === 'subject' && (item.title.toLowerCase() === key || item.id === title))
  if (existing) return existing.name
  if (!isSubject(title) || !title || title.length > 160 || /[\r\n]|(?:^|[\\/])\.\.(?:[\\/]|$)/u.test(title) || sensitive(title)) throw new Error('Supply a readable subject title, not a path')
  const safe = title.replace(/[<>:"/\\|?*\u0000-\u001f#\[\]^]+/gu, ' ').replace(/\s+/gu, ' ').trim()
    .slice(0, 56).replace(/^[. ]+|[. \uD800-\uDBFF]+$/gu, '')
  const base = normalize(safe)
  if (!isSubject(base)) throw new Error('Choose a different subject title')
  const taken = new Set([...files.keys()].map(name => name.toLowerCase()))
  let candidate = base
  for (let i = 2; taken.has(candidate.toLowerCase()); i++) candidate = `${base} (${i})`
  return normalize(candidate)
}

/** The index is generated, never edited by the model. Keep the most recently changed subjects that fit. */
export function indexed(text: string, newestFirst: Iterable<string>): string {
  let result = checked(text, PROFILE_BYTES)
  for (const name of newestFirst) {
    const line = `- [[${name}]]\n`
    if (Buffer.byteLength(result) + Buffer.byteLength(line) > PROFILE_BYTES) break
    result += line
  }
  return result
}

export class ProfileStore {
  readonly dir: string
  #pending: Promise<void> = Promise.resolve()
  #entries: Map<string, ProfileEntry> | undefined
  #recall = new RecallIndex()
  #watcher: FSWatcher | undefined
  readonly #dirty = new Set<string>()

  constructor(root: string) { this.dir = join(root, 'profile') }

  /** Wait for writes on shutdown. A failed write never poisons the next request. */
  async settle(): Promise<void> { await this.#pending; this.#watcher?.close() }

  #serial<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.#pending.then(operation)
    this.#pending = result.then(() => undefined, () => undefined)
    return result
  }

  async #directory(): Promise<void> {
    await mkdir(this.dir, { recursive: true, mode: 0o700 })
    if (!(await lstat(this.dir)).isDirectory()) throw new Error('Unsafe profile directory')
  }

  #observe() {
    if (this.#watcher) return
    this.#entries = undefined
    // Changes made in the editor/tool update the index synchronously. External changes are read only on demand.
    const watcher = watch(this.dir, { persistent: false }, (_event, filename) => {
      if (!filename) { this.#entries = undefined; return }
      const name = filename.slice(0, -3)
      if (filename.endsWith('.md') && isSubject(name) && profileName.safeParse(name).success && normalize(name) === name) this.#dirty.add(name)
    })
    watcher.on('error', () => { watcher.close(); this.#watcher = undefined; this.#entries = undefined })
    this.#watcher = watcher
  }

  #replace(entry: ProfileEntry, body: string) {
    if (!this.#watcher || entry.kind !== 'subject') return
    const safe = !sensitive(entry.name) && !sensitive(entry.title) && !sensitive(body)
    this.#recall.replace(entry.name, entry.title, safe ? body : '')
  }

  async #files(): Promise<Map<string, ProfileEntry>> {
    if (!this.#entries) {
      await this.#directory()
      this.#dirty.clear()
      this.#recall = new RecallIndex()
      const rows: ProfileEntry[] = []
      for (const item of await readdir(this.dir, { withFileTypes: true })) {
        if (!item.isFile() || !item.name.endsWith('.md')) continue
        const name = item.name.slice(0, -3)
        if (/^(?:profile|index)$/iu.test(name) || !profileName.safeParse(name).success || normalize(name) !== name) continue
        const info = await lstat(join(this.dir, item.name))
        if (info.size > SUBJECT_BYTES || info.nlink !== 1) continue
        const { text } = await this.#read(name)
        const entry = describe(name, text, info.mtimeMs)
        this.#replace(entry, text)
        rows.push(entry)
      }
      this.#entries = new Map(rows.sort((a, b) => a.updatedAt - b.updatedAt).map(item => [item.name, item]))
    }
    const files = this.#entries
    for (const name of [...this.#dirty]) {
      this.#dirty.delete(name)
      try {
        const { text, revision } = await this.#read(name)
        if (revision) {
          const entry = describe(name, text, (await lstat(join(this.dir, `${name}.md`))).mtimeMs)
          this.#replace(entry, text)
          files.set(name, entry)
          continue
        }
      } catch (_unsafeOrRemoved) { /* A stale point is never a fallback for an unreadable file. */ }
      files.delete(name)
      this.#recall.replace(name, '', '')
    }
    return files
  }

  recall(query: string, reads: PointReads) {
    return this.#serial(async () => {
      if (!query.trim()) return
      if (!this.#watcher) { await this.#directory(); this.#observe() }
      await this.#files()
      const result = this.#recall.select(query, item => reads.visible(item))
      if (!result) return
      // Editor changes are immediate, but a manual file edit can beat the filesystem notification.
      for (const name of new Set(result.points.map(item => item.name))) {
        const file = await this.#read(name)
        const versions = new Set(file.text.split(/\r?\n/u).map(spanHash))
        if (sensitive(file.text) || result.points.some(p => p.name === name && !versions.has(p.version))) {
          this.#dirty.add(name)
          return
        }
      }
      return result
    })
  }

  async #read(name: string): Promise<ProfileBody> {
    await this.#directory()
    const path = join(this.dir, `${normalize(name)}.md`)
    try {
      const info = await lstat(path)
      if (!info.isFile() || info.nlink !== 1 || info.size > SUBJECT_BYTES) throw new Error('Unsafe or oversized profile file')
      const text = await readFile(path, 'utf8')
      return { name, text, revision: spanHash(text) }
    } catch (error) {
      if (missing(error)) return { name, text: '', revision: '' }
      throw error
    }
  }

  async #write(name: string, text: string | null): Promise<ProfileBody> {
    const names = await this.#files()
    const file = join(this.dir, `${normalize(name)}.md`)
    if (text === null) {
      await unlink(file).catch((error: unknown) => { if (!missing(error)) throw error })
      names.delete(name)
      this.#recall.replace(name, '', '')
      return { name, text: '', revision: '' }
    }
    const body = checked(text.endsWith('\n') ? text : `${text}\n`, name === 'profile' ? PROFILE_BYTES : SUBJECT_BYTES)
    await writeFileAtomic(file, body)
    names.delete(name)
    if (name !== 'profile') {
      const entry = describe(name, body, Date.now())
      this.#replace(entry, body)
      names.set(name, entry)
    }
    return { name, text: body, revision: spanHash(body) }
  }

  /** The Markdown index is a recoverable projection, never the authority for model-visible subjects. */
  async #index(): Promise<string[]> {
    const subjects = [...(await this.#files()).keys()].reverse().filter(isSubject)
    const expected = indexed('', subjects)
    try {
      const current = await this.#read('index')
      if (expected !== current.text) await writeFileAtomic(join(this.dir, 'index.md'), expected)
    } catch (_indexUnavailable) { /* Keep using the derived index; retry on the next list or admission. */ }
    return subjects
  }

  async #subject(name: string, text: string | null): Promise<ProfileBody> {
    const result = await this.#write(name, text)
    await this.#index()
    return result
  }

  list(): Promise<ProfileEntry[]> {
    return this.#serial(async () => {
      await this.#index()
      return [...(await this.#files()).values()].reverse()
    })
  }
  read(name: string): Promise<ProfileBody> {
    return this.#serial(async () => {
      if (name === 'index') await this.#index()
      return this.#read(normalize(name))
    })
  }

  /** Version the editable file, not the generated index. Subject edits do not resend an existing profile. */
  snapshot(previous?: string): Promise<{ version: string; text: string } | undefined> {
    return this.#serial(async () => {
      const main = await this.#read('profile')
      if (previous === main.revision) return
      const { focus, background } = readProfile(checked(main.text, PROFILE_BYTES))
      if (!focus && !background) {
        if (previous === undefined) return
        return { version: main.revision, text: 'Profile cleared. No current background or preferences.' }
      }
      const data = `Focus: ${focus ?? 'balanced'}\n${background ? `${background}\n` : ''}`
      const subjects = await this.#index()
      const header = `${data}Subjects on file:\n`
      const text = subjects.length && Buffer.byteLength(header) <= PROFILE_BYTES ? indexed(header, subjects) : data
      return { version: main.revision, text }
    })
  }

  /** Tool reads accept a display title, index link or stable subject id, never pending answers. */
  subject(title: string): Promise<ProfileBody> {
    return this.#serial(async () => {
      if (title === 'profile' || title === 'me') return this.#read('profile')
      const files = await this.#files()
      const name = files.get(title)?.kind === 'subject' ? title : subjectStem(title.normalize('NFC').trim(), files)
      return this.#read(name)
    })
  }

  save(input: ProfileSave): Promise<ProfileBody> {
    return this.#serial(async () => {
      const name = normalize(input.name)
      const old = await this.#read(name)
      if (old.revision !== input.revision) throw new Error('Profile changed. Reopen the file before saving.')
      if (name !== 'profile' && !(await this.#files()).has(name)) throw new Error('Unknown profile file')
      return isSubject(name) ? this.#subject(name, input.text) : this.#write(name, input.text)
    })
  }

  /** Models can only add, revise or remove one typed point. The visible tool result carries both versions. */
  note(input: Point | Removal, reads?: PointReads): Promise<string> {
    return this.#serial(async () => {
      const title = input.subject.normalize('NFC').trim()
      const name = title === 'me' ? 'profile' : subjectStem(title, await this.#files())
      if (sensitive(name)) throw new Error('Use a subject name without credentials')
      const file = await this.#read(name)
      if (sensitive(file.text)) throw new Error('Remove credentials before editing this file')
      if (!input.id && !file.revision && name !== 'profile' && reads) {
        const similar = reads.similar(title, (await this.#files()).values())
        if (similar) return `No change: consider the existing subject ${JSON.stringify(similar)}. Use that title if it fits. Repeat this new title only for a distinct subject.`
      }
      const body = file.text || (name === 'profile' ? markdown('profile', 'profile', '') : markdown(title, 'subject', '', undefined, randomUUID()))
      const rows = body.split('\n')
      const id = input.id ?? randomUUID().slice(0, 8)
      if (!/^[0-9a-f]{8}$/u.test(id)) throw new Error('Use an existing point id or omit it')
      const points = pointsOf(body).filter(point => point.state !== 'answers')
      const point = points.find(p => p.id === id)
      if (input.id && !point) return 'No change: this point was deleted or is missing. Do not recreate it.'
      const prior = point && rows[point.line]!.replace(/\r$/u, '')
      if (prior && (input.version !== spanHash(prior) || (reads && !reads.matches(name, id, prior)))) {
        return `No change: the learner's latest edit takes precedence. Read the subject again before revising it.\nCurrent: ${prior} (version: ${spanHash(prior)})`
      }
      if ('remove' in input) {
        if (!point || !prior) throw new Error('Choose an existing point')
        rows.splice(point.line, 1)
        if (name === 'profile') await this.#write(name, rows.join('\n'))
        else await this.#subject(name, rows.join('\n'))
        return `${name}.md\nBefore: ${prior}`
      }
      const fact = input.text.trim()
      if (sensitive(fact) || !fact || fact.length > 240 || /[\r\n\u0000]|```/u.test(fact)) throw new Error('Use one short paraphrase without credentials')
      const next = pointLine(id, input.state, fact, input.basis ?? 'stated', point)
      const newline = body.includes('\r\n') ? '\r\n' : '\n'
      if (point) rows[point.line] = next + (rows[point.line]!.endsWith('\r') ? '\r' : '')
      const updated = point ? rows.join('\n') : `${body}${body.endsWith('\n') ? '' : newline}${next}${newline}`
      if (name === 'profile') {
        if (Buffer.byteLength(updated) > PROFILE_BYTES) {
          const candidates = points.filter(p => p.state === input.state).slice(0, 4).map(p => `[${p.id}] ${p.text.slice(0, 48)}`)
          throw new Error(`me is full (4096 bytes). Read me and merge related points instead of adding. ${candidates.join('; ')}`)
        }
        await this.#write(name, updated)
      } else await this.#subject(name, updated)
      reads?.remember(name, next)
      return `${name}.md\n${prior ? `Before: ${prior}\n` : ''}After: ${next}\nVersion: ${spanHash(next)}`
    })
  }

  record(answer: ProfileAnswer): Promise<void> {
    return this.#serial(async () => {
      if (sensitive(answer.question) || sensitive(answer.answer)) throw new Error('Do not record credentials')
      const name = answerName(answer.topicId)
      const prior = await this.#read(name)
      const brief = (value: string) => {
        const line = value.trim().replace(/\s+/gu, ' ')
        return line.length > 240 ? `${line.slice(0, 239).replace(/[\uD800-\uDBFF]$/u, '')}…` : line
      }
      const key = spanHash(JSON.stringify([answer.sceneId, answer.beatId, answer.question, answer.answer]))
      if (prior.text.includes(`[${key}]`)) return
      const result = answer.correct === undefined ? '' : answer.correct ? ' (correct)' : ' (incorrect)'
      const line = `- [${key}] ${brief(answer.question)} → ${brief(answer.answer)}${result}`
      await this.#write(name, `${prior.text || markdown(name, 'answers', '', undefined, randomUUID())}${line}\n`)
    })
  }

  pending(topicId: string): Promise<ProfileBody> { return this.read(answerName(topicId)) }

  /** Delete only committed rows. A second answer arriving while a submission is in flight survives. */
  acknowledge(topicId: string, receipt: { revision: string; characters: number }): Promise<void> {
    return this.#serial(async () => {
      const name = answerName(topicId)
      const file = await this.#read(name)
      if (!file.revision || !Number.isSafeInteger(receipt.characters) || receipt.characters <= 0 || receipt.characters > file.text.length) return
      if (spanHash(file.text.slice(0, receipt.characters)) !== receipt.revision) return
      const rest = file.text.slice(receipt.characters).trim()
      await this.#write(name, rest ? markdown(name, 'answers', rest, undefined, randomUUID()) : null)
    })
  }

  clearAnswers(topicId: string): Promise<void> {
    return this.#serial(async () => { await this.#write(answerName(topicId), null) })
  }
}
