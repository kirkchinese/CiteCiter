/** Shared Markdown files. User edits, tool updates and answer receipts share one serial writer. */
import { randomUUID } from 'node:crypto'
import { lstat, mkdir, readFile, readdir, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { markdown, pointsOf, PROFILE_BYTES, profileName, readProfile, SUBJECT_BYTES,
  type PointState, type ProfileAnswer, type ProfileBody, type ProfileEntry, type ProfileSave } from '../../shared/profile.ts'
import { writeFileAtomic } from '../catalog.ts'
import { spanHash } from '../evidence.ts'

export interface Point { subject: string; state: PointState; text: string; id?: string | undefined; version?: string | undefined }

/** Per-Topic optimistic concurrency tokens. An unrelated addition cannot authorize revising an unseen line. */
export class PointReads {
  readonly #lines = new Map<string, string>()

  remember(name: string, text: string): string {
    return text.split('\n').map(row => {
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

  matches(name: string, id: string, row: string): boolean {
    return this.#lines.get(`${name}:${id}`) === spanHash(row)
  }
}

// Match keys, not the word "token" in prose. Handle quoted mapping keys, XML attributes, type annotations and
// common compound names without trying to parse potentially malformed or executable configuration files.
const secretKey = /(?:password|passwd|pwd|passphrase|secret|token|api[_ -]?key|private[_ -]?key|connection[_ -]?string|credentials?|密码|口令|密钥|令牌|凭据|连接字符串)["'`]?\s*(?:\??:\s*(?:string|str|String|bytes)\s*)?(?:=(?!=|>)|:|：)\s*/giu
const codeFile = /\.(?:[cm]?[jt]sx?|py|rs|go|java|kt|swift|cpp|c|h|cs|rb|php|scala)$/iu

/** Reject credential-shaped data on either side of a patch. A nonliteral code reference is not a credential. */
export function sensitive(text: string, path = ''): boolean {
  if (/(?:-----BEGIN [^\n]*PRIVATE KEY|\b(?:sk-|gh[pousr]_|github_pat_|xox[baprs]-|AKIA)[a-z0-9_-]{12,}|\bbearer\s+\S{8,}|:\/\/[^\s/:]+:[^\s/]+@)/iu.test(text)) return true
  if (/<(?:password|passwd|pwd|passphrase|secret|client[_-]?secret|(?:access[_-]?|refresh[_-]?)?token|api[_-]?key|private[_-]?key|connection[_-]?string|credentials?)\b[^>]*>\s*[^\s<]|\b(?:name|key)\s*=\s*["'][^"'\n]*(?:password|passwd|pwd|passphrase|secret|token|api[_-]?key|private[_-]?key|connection[_-]?string|credentials?)["'][^>\n]*\bvalue\s*=/iu.test(text)) return true
  for (const match of text.matchAll(secretKey)) {
    const start = match.index + match[0].length
    const value = text.slice(start, start + 256)
    if (!value || /^[,;)}\]]/u.test(value)) continue
    const prefix = text.slice(Math.max(0, match.index - 48), match.index)
    if (/\btype\s+[\w$]*$/u.test(prefix) && value.startsWith('{')) continue
    if (/^["'`\d]|^\[\s*["'`]|^\{\s*["'`]/u.test(value)) return true
    if (/^(?:string|str|boolean|number|object|any|unknown|undefined|null|void|never|Token|[A-Z][\w]*Token)(?:\s*[|;,)}=\[\]]|\s*$)/u.test(value)) continue
    if ((codeFile.test(path) || /(?:const|let|var|readonly|private|public)\s+[\w$]*$/u.test(prefix))
      && /^(?:await\s+)?[a-z_$][\w$]*(?:\.|\?\.|\(|\s*[,;)}]|\s*$)/iu.test(value)) continue
    return true
  }
  return false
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

  constructor(root: string) { this.dir = join(root, 'profile') }

  /** Wait for writes on shutdown. A failed write never poisons the next request. */
  settle(): Promise<void> { return this.#pending }

  #serial<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.#pending.then(operation)
    this.#pending = result.then(() => undefined, () => undefined)
    return result
  }

  async #directory(): Promise<void> {
    await mkdir(this.dir, { recursive: true, mode: 0o700 })
    if (!(await lstat(this.dir)).isDirectory()) throw new Error('Unsafe profile directory')
  }

  async #files(): Promise<Map<string, ProfileEntry>> {
    if (!this.#entries) {
      await this.#directory()
      const rows: ProfileEntry[] = []
      for (const item of await readdir(this.dir, { withFileTypes: true })) {
        if (!item.isFile() || !item.name.endsWith('.md')) continue
        const name = item.name.slice(0, -3)
        if (/^(?:profile|index)$/iu.test(name) || !profileName.safeParse(name).success || normalize(name) !== name) continue
        const info = await lstat(join(this.dir, item.name))
        if (info.size > SUBJECT_BYTES || info.nlink !== 1) continue
        rows.push(describe(name, (await this.#read(name)).text, info.mtimeMs))
      }
      this.#entries = new Map(rows.sort((a, b) => a.updatedAt - b.updatedAt).map(item => [item.name, item]))
    }
    return this.#entries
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
      return { name, text: '', revision: '' }
    }
    const body = checked(`${text.trimEnd()}\n`, name === 'profile' ? PROFILE_BYTES : SUBJECT_BYTES)
    await writeFileAtomic(file, body)
    names.delete(name)
    if (name !== 'profile') names.set(name, describe(name, body, Date.now()))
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
      const subjects = await this.#index()
      if (!focus && !background && !subjects.length) {
        if (previous === undefined) return
        return { version: main.revision, text: 'Profile cleared. No current background or preferences.' }
      }
      const data = `Focus: ${focus ?? 'balanced'}\n${background ? `${background}\n` : ''}`
      const text = indexed(data, subjects)
      return { version: main.revision, text }
    })
  }

  /** Tool reads accept a display title, index link or stable subject id, never pending answers. */
  subject(title: string): Promise<ProfileBody> {
    return this.#serial(async () => {
      if (title === 'profile') return this.#read(title)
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

  /** Models can only add or revise one typed point. The visible tool result carries both versions. */
  note(input: Point, reads?: PointReads): Promise<string> {
    return this.#serial(async () => {
      const title = input.subject.normalize('NFC').trim()
      const name = subjectStem(title, await this.#files())
      const fact = input.text.trim()
      if (!isSubject(name) || sensitive(name) || !fact || fact.length > 240 || /[\r\n\u0000]|```/u.test(fact)) throw new Error('Use a subject name and one short paraphrase')
      const file = await this.#read(name)
      const rows = (file.text || markdown(title, 'subject', '', undefined, randomUUID())).trimEnd().split('\n')
      const id = input.id ?? randomUUID().slice(0, 8)
      if (!/^[0-9a-f]{8}$/u.test(id)) throw new Error('Use an existing point id or omit it')
      const at = rows.findIndex(row => row.startsWith(`- [${id}] `))
      if (input.id && at < 0) return 'No change: this point was deleted or is missing. Do not recreate it.'
      const next = `- [${id}] ${input.state}: ${fact}`
      const prior = rows[at]
      if (prior && sensitive(prior)) throw new Error('Remove credentials before editing this file')
      if (prior && (input.version !== spanHash(prior) || (reads && !reads.matches(name, id, prior)))) {
        return `No change: the learner's latest edit takes precedence. Read the subject again before revising it.\nCurrent: ${prior} (version: ${spanHash(prior)})`
      }
      if (prior) rows[at] = next
      else rows.push(next)
      await this.#subject(name, rows.join('\n'))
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
