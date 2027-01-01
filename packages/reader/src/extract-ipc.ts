import { z } from 'zod'
import { MAX_PAGES, MAX_PDF_BYTES, PageShardSchema, PdfInfoSchema } from './model.ts'

export const extractLimits = { maxOldGenerationSizeMb: 128, maxYoungGenerationSizeMb: 16 }
export const ExtractCodeSchema = z.enum([
  'INVALID_INPUT', 'INCOMPATIBLE_RUNTIME', 'OPEN_FAILED', 'PAGE_FAILED', 'PAGE_LIMIT', 'PASSWORD_REQUIRED', 'COPY_RESTRICTED',
  'ABORTED', 'TIMED_OUT', 'MEMORY_LIMIT', 'BUSY', 'CLOSED', 'WORKER_EXIT', 'BAD_REPLY',
])
export type ExtractCode = z.infer<typeof ExtractCodeSchema>
const page = z.int().positive().max(MAX_PAGES)
const path = z.string().min(1).max(32_768)
export const OpenRequestSchema = z.strictObject({
  source: z.union([path, z.instanceof(Uint8Array).refine(bytes => bytes.length > 0 && bytes.length <= MAX_PDF_BYTES)]),
  assets: path, pdfUrl: path, pdfWorkerUrl: path, rssLimitMb: z.int().min(64).max(2048),
})
export type OpenRequest = z.infer<typeof OpenRequestSchema>
export const PageRequestSchema = z.strictObject({ page, measure: z.literal(true).optional() })
export const ReplySchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('ready'), info: PdfInfoSchema, projectionId: z.string().max(160) }),
  z.strictObject({ type: z.literal('page'), shard: PageShardSchema }),
  z.strictObject({ type: z.literal('error'), code: ExtractCodeSchema, message: z.string().max(256) }),
])
export type Reply = z.infer<typeof ReplySchema>
