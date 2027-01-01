import { createHash, randomUUID } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { lstat, mkdir, open, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type { ZodType } from 'zod'
import { movePath } from '../move-path.ts'

/** All child names come from schemas or random ids, never a document title or a source path. */
export async function directory(path: string): Promise<string> {
  await mkdir(path, { recursive: true, mode: 0o700 })
  const info = await lstat(path)
  if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('Unsafe reader directory')
  return path
}

export function absent(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT'
}

export async function fileSize(path: string, cap: number): Promise<number> {
  const info = await lstat(path)
  if (!info.isFile() || info.isSymbolicLink() || info.nlink !== 1 || info.size > cap) throw new Error('Unsafe reader file')
  return info.size
}

export async function readJson<T>(path: string, schema: ZodType<T>, cap = 2 * 1024 * 1024): Promise<T> {
  await fileSize(path, cap)
  return schema.parse(JSON.parse(await readFile(path, 'utf8')))
}

/** Publish complete files, never partially rewritten manifests, checkpoints or annotations. */
export async function atomic(path: string, value: unknown, cap = 2 * 1024 * 1024): Promise<number> {
  const data = Buffer.from(JSON.stringify(value) + '\n')
  if (data.length > cap) throw new Error('Reader data budget exceeded')
  const pending = join(dirname(path), `${randomUUID()}.part`)
  try {
    await writeFile(pending, data, { flag: 'wx', mode: 0o600 })
    await movePath(pending, path)
    return data.length
  } catch (error) { await rm(pending, { force: true }); throw error }
}

export async function digest(path: string, signal: AbortSignal): Promise<string> {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(path, { signal })) hash.update(chunk)
  return hash.digest('hex')
}

export async function windowBytes(path: string, offset: number, length: number, size: number, signal: AbortSignal): Promise<Uint8Array> {
  signal.throwIfAborted()
  if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(length) || offset < 0 || length < 1 || offset + length > size ||
      await fileSize(path, size) !== size) throw new Error('Invalid or changed byte window')
  const fd = await open(path, 'r')
  try {
    const data = new Uint8Array(length)
    for (let pos = 0; pos < length;) {
      signal.throwIfAborted()
      const { bytesRead } = await fd.read(data, pos, length - pos, offset + pos)
      if (bytesRead === 0) throw new Error('Short reader byte window')
      pos += bytesRead
    }
    return data
  } finally { await fd.close() }
}

/** Serialize metadata publication, including competing transactions and note revisions. */
export class Serial {
  #tail = Promise.resolve()
  run<T>(action: () => Promise<T>): Promise<T> {
    const result = this.#tail.then(action)
    this.#tail = result.then(() => undefined, (_actionFailed: unknown) => undefined)
    return result
  }
  settle() { return this.#tail }
}
