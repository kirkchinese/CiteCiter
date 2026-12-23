import { lstat, mkdir, open, realpath, unlink } from 'node:fs/promises'
import { basename, dirname, join, relative } from 'node:path'
import { NOTE_BYTES, PICTURE_BYTES, PICTURE_COUNT, TOTAL_BYTES, validNotesFolder, type NotesRefused, type NotesSaved } from '../../shared/notes.ts'
import { validateVault } from '../profile/vault.ts'
import { fileTitle, markdown, type Note } from './markdown.ts'

export interface Destination {
  readonly vault: string
  readonly folder: string
  readonly profileDir: string
  readonly home?: string
}

export function refusal(error: unknown): NotesRefused {
  const code = (error as NodeJS.ErrnoException)?.code
  if (code === 'ENOSPC' || code === 'EDQUOT') return { refused: 'full' }
  if (code === 'ENOENT') return { refused: 'vault' }
  if (code === 'EACCES' || code === 'EPERM' || code === 'EROFS' || code === 'ENAMETOOLONG' || code === 'ENOTDIR' || code === 'EEXIST') return { refused: 'folder' }
  return { refused: 'failed' }
}

/** Resolve the root once. A settings change or a retargeted vault link must not redirect a pending save. */
export async function destination({ vault, folder, profileDir, home }: Destination): Promise<string | NotesRefused> {
  if (!validNotesFolder(folder)) return { refused: 'folder' }
  try {
    await validateVault(vault, profileDir, home)
    return await realpath(vault)
  } catch (_missingOrUnsafeVault) { return { refused: 'vault' } }
}

/** A browser can skip an oversized picture. Its caption in the note must not point at a missing file. */
export function validPicture(bytes: Buffer): boolean {
  if (bytes.length < 45 || bytes.length > PICTURE_BYTES || bytes.toString('hex', 0, 16) !== '89504e470d0a1a0a0000000d49484452') return false
  const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20)
  return width > 0 && width <= 1920 && height > 0 && height <= 1080 && bytes.toString('hex', bytes.length - 12) === '0000000049454e44ae426082'
}

async function checkDirectory(path: string) {
  const entry = await lstat(path)
  if (!entry.isDirectory() || entry.isSymbolicLink() || relative(path, await realpath(path)) !== '') {
    throw Object.assign(new Error('Unsafe notes folder'), { code: 'ENOTDIR' })
  }
}

/** Never use recursive mkdir through an unchecked vault entry. */
async function child(parent: string, name: string): Promise<string> {
  await checkDirectory(parent)
  const path = join(parent, name)
  try { await mkdir(path, { mode: 0o700 }) }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error }
  await checkDirectory(path)
  return path
}

interface Created { path: string; dev: bigint; ino: bigint }

async function create(dir: string, stem: string, extension: string, data: Buffer | string, created: Created[], signal: AbortSignal) {
  for (let index = 1; index <= 10000; index++) {
    signal.throwIfAborted()
    const path = join(dir, `${stem}${index === 1 ? '' : ` ${index}`}.${extension}`)
    await checkDirectory(dir)
    let file
    try { file = await open(path, 'wx', 0o600) }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'EEXIST') continue
      throw error
    }
    try {
      const { dev, ino } = await file.stat({ bigint: true })
      created.push({ path, dev, ino })
      await checkDirectory(dir)
      await file.writeFile(data, { signal })
    } finally { await file.close() }
    return path
  }
  throw Object.assign(new Error('No available note name'), { code: 'EEXIST' })
}

async function undo({ path, dev, ino }: Created) {
  await checkDirectory(dirname(path))
  const current = await lstat(path, { bigint: true })
  if (current.isFile() && current.dev === dev && current.ino === ino) await unlink(path)
}

/** Publish the note last. Failed saves roll back only the files opened exclusively by this attempt. */
export async function writeNote(target: Destination, root: string, note: Note, time: string, pictures: ReadonlyMap<string, Buffer>, signal: AbortSignal): Promise<NotesSaved | NotesRefused> {
  const created: Created[] = []
  try {
    if (await destination(target) !== root) return { refused: 'vault' }
    signal.throwIfAborted()
    const names = new Map<string, string>()
    const prefix = `${note.date.replaceAll('-', '')}-${time}`
    for (const [i, scene] of note.scenes.slice(0, PICTURE_COUNT).entries()) {
      if (pictures.has(scene.id)) names.set(scene.id, `${prefix}-${i + 1}`)
    }
    // Reserve the longest possible collision suffix before choosing which scenes fit the text budget.
    const preview = markdown(note, new Map([...names].map(([key, name]) => [key, `attachments/${name}%2010000.png`])))
    if (preview.empty) return { refused: 'empty' }
    let dir = root
    for (const part of target.folder.split(/[\\/]/u)) dir = await child(dir, part)
    let attachments: string | undefined
    const reserve = Buffer.byteLength(preview.text) + 128
    let remaining = TOTAL_BYTES
    const links = new Map<string, string>()
    for (const scene of note.scenes.slice(0, preview.count)) {
      const name = names.get(scene.id), bytes = pictures.get(scene.id)
      if (!name || !bytes || !validPicture(bytes) || bytes.length + reserve > remaining) continue
      attachments ??= await child(dir, 'attachments')
      const path = await create(attachments, name, 'png', bytes, created, signal)
      links.set(scene.id, `attachments/${encodeURIComponent(basename(path))}`)
      remaining -= bytes.length
    }
    const result = markdown(note, links)
    const size = Buffer.byteLength(result.text)
    if (size > NOTE_BYTES || size > remaining) throw new Error('Note too large')
    const path = await create(dir, `${note.date} ${fileTitle(note.title)}`, 'md', result.text, created, signal)
    return { path, omitted: result.omitted }
  } catch (error) {
    await Promise.allSettled(created.reverse().map(undo))
    return signal.aborted ? { refused: 'expired' } : refusal(error)
  }
}
