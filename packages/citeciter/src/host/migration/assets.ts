import { createHash } from 'node:crypto'
import { constants } from 'node:fs'
import { copyFile, readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { anchor, buildFlow, decodeFlow, flowPart, type Anchor, type Edition } from '@citeciter/reader'
import { z } from 'zod'
import { migrationDetailsSchema, type MigrationDetails, type MigrationWarning } from '../../shared/migration.ts'
import { writeFileAtomic } from '../catalog.ts'
import { absent, directory, fileSize, readJson } from '../reader/files.ts'
import type { ReaderLibrary } from '../reader/library.ts'
import { folder, type TopicItem } from './discover.ts'

const documentCitation = z.object({ entry: z.object({ kind: z.literal('document-range'), documentId: z.uuid(),
  startOffset: z.int().nonnegative(), endOffset: z.int().positive() }), sourceText: z.string().optional() })
const draftState = z.object({ version: z.literal(1), content: z.object({ text: z.string().max(11_000),
  files: z.array(z.unknown()).max(32).optional(), references: z.array(z.unknown()).max(64).optional(),
}), pending: z.json().nullish() })

/** Translate absolute v1 UTF-16 offsets into revision-pinned flow blocks; this is a navigation link, not a tool grant. */
export function legacyAnchor(edition: Edition, bytes: Buffer, citation: z.infer<typeof documentCitation>): Anchor {
  const { startOffset, endOffset, documentId } = citation.entry
  if (documentId !== edition.documentId || (edition.format !== 'text' && edition.format !== 'markdown') ||
    createHash('sha256').update(bytes).digest('hex') !== edition.revision) throw new Error('Legacy document changed')
  const source = decodeFlow(bytes)
  const bom = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? 1 : 0
  const start = startOffset - bom, end = endOffset - bom
  if (start < 0 || end > source.length || start >= end || (citation.sourceText !== undefined &&
    citation.sourceText !== source.slice(start, end))) throw new Error('Legacy selection mismatch')
  const flow = buildFlow(source, edition.format)
  const parts: Anchor['parts'] = []
  let remaining = 32_000
  for (let i = 0; i < flow.length && parts.length < 32 && remaining; i++) {
    const offset = Number(flow.unit(i).slice(1))
    if (offset >= end) break
    if (i + 1 < flow.length && Number(flow.unit(i + 1).slice(1)) <= start) continue
    const shard = flow.shard(i)
    const from = Math.max(0, start - offset)
    const to = Math.min(shard.text.length, end - offset, from + remaining)
    if (!shard.text.slice(from, to).trim()) continue
    parts.push(flowPart(shard, { start: from, end: to }))
    remaining -= to - from
  }
  return anchor(edition, parts)
}

async function archive(source: string, target: string, limit: number) {
  const size = await fileSize(source, limit)
  try { await copyFile(source, target, constants.COPYFILE_EXCL) } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'EEXIST' && await fileSize(target, limit) === size)) throw error
  }
}

/** Keep complete draft data for recovery. Never auto-insert text, resend pending content or restore partial uploads. */
async function drafts(item: TopicItem, assets: string) {
  let text: string | undefined
  let partial = false
  for (const name of ['draft', 'question-drafts']) {
    const src = join(item.path, name)
    if (!await folder(src)) continue
    const dst = await directory(join(assets, name))
    for (const file of await readdir(src)) {
      if (name === 'draft' ? !/^(?:state\.json|[a-f\d-]{36}\.(?:bin|json))$/iu.test(file) : !/^[a-f\d]{64}\.json$/u.test(file)) continue
      await archive(join(src, file), join(dst, file), 100 * 1024 * 1024)
      if (file === 'state.json') {
        const state = await readJson(join(dst, file), draftState, 100 * 1024 * 1024)
        if (state.pending == null && state.content.text.trim()) text = state.content.text
        // Native draft restoration is text-only, even when the raw attachment archive was copied successfully.
        partial = !!(state.content.files?.length || state.content.references?.length)
      }
    }
  }
  return { text, partial }
}

/** The raw citation and draft archives are private assets. Only the bounded navigation/draft summary leaves the Host. */
export async function migrateAssets(item: TopicItem, assets: string, library: ReaderLibrary, revision: (id: string) => Promise<string | undefined>, signal: AbortSignal) {
  await directory(assets)
  const details: MigrationDetails = {}
  const warnings: MigrationWarning[] = []
  if (item.meta.citation != null) await writeFileAtomic(join(assets, 'legacy-citation.json'), JSON.stringify(item.meta.citation) + '\n')
  const citation = documentCitation.safeParse(item.meta.citation).data
  if (!citation && z.object({ entry: z.object({ kind: z.literal('document-range') }) }).safeParse(item.meta.citation).success) {
    warnings.push('citation')
  }
  const documentId = item.meta.documentId ?? citation?.entry.documentId
  if (documentId) {
    try {
      const digest = await revision(documentId)
      if (!digest) throw new Error('Missing document')
      const book = await library.open(documentId, digest)
      details.document = { documentId, revision: digest, title: book.edition.title }
      if (citation) {
        const bytes = await readFile(book.index.path, { signal })
        details.document.anchor = legacyAnchor(book.edition, bytes, citation)
      }
    } catch (unavailableDocument) { signal.throwIfAborted(); warnings.push(details.document ? 'citation' : 'document') }
  }
  for (const child of item.children) {
    const root = await directory(join(assets, 'legacy-children'))
    const project = await directory(join(root, child.project))
    const path = await directory(join(project, child.id))
    await archive(child.path, join(path, child.file), Number.MAX_SAFE_INTEGER)
  }
  try {
    const draft = await drafts(item, assets)
    if (draft.text) details.draft = draft.text
    if (draft.partial) warnings.push('draft')
  } catch (unreadableDraft) { warnings.push('draft') }
  await writeFileAtomic(join(assets, 'migration.json'), JSON.stringify(migrationDetailsSchema.parse(details)) + '\n')
  return { details, warnings, documentId }
}

/** Fetch only the summary, never the pending send, original citation or uploaded bytes. */
export async function detailsFor(assets: string) {
  if (!await folder(assets)) return {}
  try { return await readJson(join(assets, 'migration.json'), migrationDetailsSchema) } catch (error) {
    if (!absent(error)) throw error
    return {}
  }
}
