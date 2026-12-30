import { z } from 'zod'
import { OutlineNodeSchema, type Edition, type PageShard, type Query, type SearchResult, type Shard, type Unit } from '@citeciter/reader'
import type { ReaderFormat } from '../../shared/reader.ts'

export const infoSchema = z.strictObject({
  total: z.int().positive().max(250_000), labels: z.array(z.string().max(128)).nullable(),
  outline: z.array(OutlineNodeSchema).max(4096),
})
export type Info = z.infer<typeof infoSchema>

/** Paths refer to an admitted immutable edition, not a model or browser supplied file. */
export interface IndexBook { path: string; derived: string; edition: Edition; total: number }
export interface IndexRequest {
  inspect: { path: string; format: ReaderFormat }
  page: { book: IndexBook; unit: Unit }
  measure: { book: IndexBook; page: number }
  find: { book: IndexBook; units?: Unit[]; query: Query; cursor?: string; completed: string }
  /** Keys of up to `count` text blocks from `from` on, in reading order; flow layouts only. */
  units: { book: IndexBook; from: string; count: number }
  pause: Record<string, never>
  release: Record<string, never>
}
export interface IndexReply {
  inspect: Info
  page: Shard
  measure: PageShard
  find: SearchResult
  units: string[]
  pause: null
  release: null
}
export type Request = { [K in keyof IndexRequest]: { op: K; input: IndexRequest[K] } }[keyof IndexRequest]
