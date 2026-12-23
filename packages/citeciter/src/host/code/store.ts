/** A per-Topic manifest commits last. An editor can only ask for keys published in that manifest. */
import { lstat, mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { z } from 'zod'
import { CODE_SCHEMAS, codeMaterialSchema, type CodeFileBody, type CodeMaterial } from '../../shared/code.ts'
import { writeFileAtomic } from '../catalog.ts'
import { DISK_LIMIT, type Frozen } from './material.ts'

const manifestSchema = z.strictObject({ material: codeMaterialSchema, notice: z.string().max(96 * 1024), bytes: z.int().nonnegative().max(DISK_LIMIT) })
export type Manifest = z.infer<typeof manifestSchema>

function encode(value: unknown): string { return `${JSON.stringify(value)}\n` }

export class MaterialStore {
  readonly dir: string
  readonly #assets: string
  readonly #listeners = new Set<(material: CodeMaterial) => void>()

  constructor(assets: string) {
    this.#assets = assets
    this.dir = join(assets, 'code')
  }

  subscribe(callback: (material: CodeMaterial) => void): () => void {
    this.#listeners.add(callback)
    return () => { this.#listeners.delete(callback) }
  }

  async #safe(): Promise<void> {
    if (!(await lstat(this.#assets)).isDirectory() || !(await lstat(this.dir)).isDirectory()) throw new Error('Unsafe code material folder')
  }

  async #read(name: string): Promise<unknown> {
    await this.#safe()
    const path = join(this.dir, `${name}.json`)
    const info = await lstat(path)
    if (!info.isFile() || info.nlink !== 1 || info.size > DISK_LIMIT) throw new Error('Unsafe code material file')
    return JSON.parse(await readFile(path, 'utf8'))
  }

  async load(): Promise<Manifest> { return manifestSchema.parse(await this.#read('manifest')) }

  async body(material: CodeMaterial, key: string): Promise<CodeFileBody> {
    if (!/^f\d{1,4}$/u.test(key) || !material.files.some(file => file.key === key && file.body !== 'none')) throw new Error('Unknown code file')
    const result = CODE_SCHEMAS.CodeFileBody.parse(await this.#read(key))
    if (result.file !== key) throw new Error('Code file key mismatch')
    return result
  }

  async create(frozen: Frozen, notice: string, signal: AbortSignal): Promise<void> {
    await mkdir(this.#assets, { recursive: true, mode: 0o700 })
    if (!(await lstat(this.#assets)).isDirectory()) throw new Error('Unsafe Topic assets')
    await mkdir(this.dir, { mode: 0o700 })
    await this.#commit({ material: frozen.material, notice, bytes: 0 }, frozen.bodies.values(), signal)
  }

  async extend(manifest: Manifest, material: CodeMaterial, body: CodeFileBody, signal: AbortSignal): Promise<Manifest> {
    const next = await this.#commit({ ...manifest, material }, [body], signal)
    for (const callback of this.#listeners) callback(material)
    return next
  }

  async #commit(manifest: Manifest, files: Iterable<CodeFileBody>, signal: AbortSignal): Promise<Manifest> {
    await this.#safe()
    const writes = new Map<string, string>()
    let bytes = manifest.bytes
    for (const body of files) {
      const value = encode(CODE_SCHEMAS.CodeFileBody.parse(body))
      bytes += Buffer.byteLength(value)
      writes.set(body.file, value)
    }
    const next = manifestSchema.parse({ ...manifest, bytes })
    const text = encode(next)
    if (bytes + Buffer.byteLength(text) > DISK_LIMIT) throw new Error('Code material exceeds 8 MiB')
    writes.set('manifest', text)
    for (const [name, value] of writes) {
      signal.throwIfAborted()
      await writeFileAtomic(join(this.dir, `${name}.json`), value)
    }
    return next
  }
}
