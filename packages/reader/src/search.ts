import { z } from 'zod'
import { MAX_TEXT, QualitySchema, UnitSchema, type Shard, type Span, type Unit } from './model.ts'
import { boundary, CJK, normalize, textHash, type Projection } from './text.ts'

const scope = z.union([
  z.strictObject({ first: z.int().positive(), last: z.int().positive().optional() }).refine(s => s.first <= (s.last ?? s.first)),
  z.strictObject({ section: z.string().min(1).max(160) }), z.strictObject({ unit: z.string().min(1).max(160) }),
])
export const QuerySchema = z.strictObject({
  query: z.string().min(1).max(160).refine(s => s.isWellFormed() && !!s.trim()), within: scope.optional(),
  mode: z.enum(['literal', 'terms']).optional(), limit: z.int().min(1).max(10).optional(),
})
export type Query = z.infer<typeof QuerySchema>
const offset = z.int().nonnegative()
export const LexiconSchema = z.strictObject({
  version: z.literal(1), unit: UnitSchema, textHash: z.string().regex(/^[0-9a-f]{64}$/u), quality: QualitySchema,
  folded: z.string().max(MAX_TEXT * 3),
  groups: z.array(z.strictObject({
    start: offset, end: offset, length: offset,
    terms: z.array(z.tuple([z.string().min(1).max(320), z.int().positive(), offset])).max(4096),
  })).max(2048),
})
/** Persist separately from original shards, keyed by immutable edition and projection. Offsets here are normalized. */
export type Lexicon = z.infer<typeof LexiconSchema>
type Group = Lexicon['groups'][number]
interface Token { value: string; at: number }

function* tokens(text: string): Generator<Token> {
  for (const match of text.matchAll(/[\p{L}\p{N}\p{M}_]+/gu)) {
    let at = match.index, word = '', last = ''
    for (const glyph of match[0]) {
      if (CJK.test(glyph)) {
        if (word) yield { value: word, at: at - word.length }
        word = ''
        if (last) yield { value: last + glyph, at: at - last.length }
        yield { value: glyph, at }
        last = glyph
      } else {
        last = ''
        word += glyph
        if (word.length >= 160) { yield { value: word, at: at + glyph.length - word.length }; word = '' }
      }
      at += glyph.length
    }
    if (word) yield { value: word, at: at - word.length }
  }
}

/** Build one posting list at a time; prefer sentence boundaries and never cross a unit. */
export function indexShard(shard: Shard): Lexicon {
  // A scan can carry a selectable copyright line; never index that line as the body.
  const { text: folded } = normalize('page' in shard && shard.quality === 'no-text' ? '' : shard.text)
  const groups: Group[] = []
  let start = 0, terms = new Map<string, [string, number, number]>(), length = 0
  function finish(end: number) {
    groups.push({ start, end, length, terms: [...terms.values()] })
    start = end; terms = new Map(); length = 0
  }
  for (const { value, at } of tokens(folded)) {
    if (length >= 600 || (length >= 300 && /[.!?。！？]\s?$/u.test(folded.slice(Math.max(0, at - 2), at)))) finish(at)
    const term = terms.get(value)
    if (term) term[1]++
    else terms.set(value, [value, 1, at])
    length++
  }
  if (length) finish(folded.length)
  return { version: 1, unit: 'page' in shard ? shard.page : shard.unit, quality: 'page' in shard ? shard.quality : 'text',
    textHash: shard.textHash, folded, groups }
}

export interface Posting { unit: Unit; group: number; at: number; length: number; frequency: number }
/** Indexed includes completed no-text units. The disjoint counts indexed + failed + pending equal total. */
export interface Coverage { indexed: number; noText: number; failed: number; pending: number; total: number }
export interface IndexStats extends Coverage { groups: number; tokens: number }
export interface Candidate { unit: Unit; start: number; end: number }
/** All calls see only the supplied authorized units. Use one immutable index snapshot for a query. */
export interface IndexStore {
  /** Must change when content, projection, or coverage changes. */
  readonly snapshot: string
  coverage(units: ReadonlySet<Unit>): Promise<IndexStats>
  postings(term: string, units: ReadonlySet<Unit>): Promise<readonly Posting[]>
  /** Yield non-overlapping matches in supplied order and ascending folded offsets. Resume inclusively. */
  literal(needle: string, units: ReadonlySet<Unit>, from?: Pick<Candidate, 'unit' | 'start'>): Iterable<Candidate> | AsyncIterable<Candidate>
  shard(unit: Unit): Promise<Shard>
}

/** Small in-memory implementation for tests and local documents. A host can back the same API with disk shards. */
export class MemoryIndex implements IndexStore {
  #entries = new Map<Unit, { lex: Lexicon; shard?: Shard }>()
  #terms = new Map<string, Map<Unit, Posting[]>>()
  #lookup?: IndexStore['shard']
  #snapshot = 'empty'
  get snapshot() { return this.#snapshot }

  put(shard: Shard, lex = indexShard(shard)): void {
    const { unit } = lex
    if (unit !== ('page' in shard ? shard.page : shard.unit) || lex.textHash !== shard.textHash) throw new Error('Stale lexicon')
    this.#put(lex, shard)
  }

  /** Build one query's postings while walking disk shards. Never retain a book's runs or irrelevant terms.
   * Keep original group sizes for ranking. The caller supplies an edition-pinned shard lookup to find(). */
  static forQuery(query: Query, lookup: IndexStore['shard']) {
    const index = new MemoryIndex()
    const { text } = normalize(query.query.trim())
    const wanted = query.mode === 'terms' ? new Set([...tokens(text)].map(t => t.value)) : new Set<string>()
    index.#lookup = lookup
    return { index, add(lex: Lexicon) {
      index.#put({ ...lex, folded: lex.folded.includes(text) ? lex.folded : '',
        groups: lex.groups.map(group => ({ ...group, terms: wanted.size ? group.terms.filter(([key]) => wanted.has(key)) : [] })) })
    } }
  }

  #put(lex: Lexicon, shard?: Shard) {
    const { unit } = lex
    const old = this.#entries.get(unit)
    if (old) for (const group of old.lex.groups) for (const [term] of group.terms) {
      const map = this.#terms.get(term)
      map?.delete(unit)
      if (!map?.size) this.#terms.delete(term)
    }
    this.#entries.set(unit, { lex, ...(shard && { shard }) })
    this.#snapshot = textHash(JSON.stringify([this.#snapshot, unit, lex.textHash, lex.quality]))
    if (lex.quality === 'failed' || lex.quality === 'no-text') return
    lex.groups.forEach(({ terms, length }, group) => {
      for (const [term, frequency, at] of terms) {
        const map = this.#terms.get(term) ?? new Map<Unit, Posting[]>()
        const list = map.get(unit) ?? []
        list.push({ unit, group, at, frequency, length })
        map.set(unit, list)
        this.#terms.set(term, map)
      }
    })
  }
  async coverage(units: ReadonlySet<Unit>): Promise<IndexStats> {
    let indexed = 0, noText = 0, failed = 0, pending = 0, groups = 0, tokens = 0
    for (const unit of units) {
      const lex = this.#entries.get(unit)?.lex
      if (!lex) { pending++; continue }
      if (lex.quality === 'failed') { failed++; continue }
      indexed++
      if (lex.quality === 'no-text') { noText++; continue }
      groups += lex.groups.length
      for (const g of lex.groups) tokens += g.length
    }
    return { indexed, noText, failed, pending, total: units.size, groups, tokens }
  }
  async postings(term: string, units: ReadonlySet<Unit>): Promise<Posting[]> {
    const list: Posting[] = []
    const map = this.#terms.get(term)
    if (map) for (const [unit, postings] of map) if (units.has(unit)) list.push(...postings)
    return list
  }
  *literal(needle: string, units: ReadonlySet<Unit>, from?: Pick<Candidate, 'unit' | 'start'>): Generator<Candidate> {
    if (!needle) throw new Error('Empty query')
    for (const unit of units) {
      if (from && unit !== from.unit) continue
      const offset = from?.start ?? 0
      from = undefined
      const lex = this.#entries.get(unit)?.lex
      if (!lex || lex.quality === 'failed' || lex.quality === 'no-text') continue
      for (let i = lex.folded.indexOf(needle, offset); i >= 0; i = lex.folded.indexOf(needle, i + needle.length)) {
        yield { unit, start: i, end: i + needle.length }
      }
    }
  }
  async shard(unit: Unit): Promise<Shard> {
    const value = this.#entries.get(unit)
    if (value?.shard) return value.shard
    if (!value || !this.#lookup) throw new Error('Missing shard')
    const shard = await this.#lookup(unit)
    if (shard.textHash !== value.lex.textHash) throw new Error('Stale lexicon')
    return shard
  }
}

async function rank(store: IndexStore, needle: string, units: ReadonlySet<Unit>, coverage: IndexStats, order: Map<Unit, number>): Promise<Candidate[]> {
  const scores = new Map<string, Candidate & { score: number; best: number }>()
  const terms = new Set([...tokens(needle)].map(t => t.value))
  // For multi-glyph CJK words, overlapping bigrams carry more evidence than isolated glyphs.
  for (const term of terms) if (CJK.test(term) && [...term].length > 1) for (const glyph of term) terms.delete(glyph)
  const avg = coverage.tokens / coverage.groups || 1
  for (const term of terms) {
    const postings = await store.postings(term, units)
    const idf = Math.log(1 + (coverage.groups - postings.length + 0.5) / (postings.length + 0.5))
    for (const { unit, group, at, length, frequency } of postings) {
      const key = JSON.stringify([unit, group])
      const hit = scores.get(key) ?? { unit, start: at, end: at + term.length, score: 0, best: 0 }
      const weight = idf * (frequency * 2.2) / (frequency + 1.2 * (0.25 + 0.75 * length / avg))
      hit.score += weight
      if (weight > hit.best || (weight === hit.best && at < hit.start)) {
        hit.best = weight; hit.start = at; hit.end = at + term.length
      }
      scores.set(key, hit)
    }
  }
  return [...scores.values()].sort((a, b) => b.score - a.score || order.get(a.unit)! - order.get(b.unit)! || a.start - b.start)
}

export interface SearchHit {
  unit: Unit
  quality: Lexicon['quality']
  /** Canonical match and snippet offsets. Never send hidden relocation context as a snippet. */
  match: Span
  snippet: Span
  text: string
}
export interface SearchResult { items: SearchHit[]; partial: boolean; coverage: Coverage; next?: string }
export interface SearchScope {
  /** Already authorized, in reading order, including pending units. */
  units: readonly Unit[]
  section?(id: string): ReadonlySet<Unit> | undefined
}

/** Opaque snapshot-local continuation. This detects stale positions; it is not a grant or an authentication token. */
function continuation(scope: string, index: number, start: number) {
  const position = `${index.toString(36)}.${start.toString(36)}`
  return `${position}.${textHash(`${scope}:${position}`)}`
}

/** Return the first distinct unconsumed candidate, not the number of emitted snippets, as `next`. */
export async function find(store: IndexStore, scope: SearchScope, input: Query, cursor?: string): Promise<SearchResult> {
  const { within, query, limit = 6, mode = 'literal' } = QuerySchema.parse(input)
  const snapshot = store.snapshot
  const section = within && 'section' in within ? scope.section?.(within.section) : undefined
  const units = new Set(scope.units.filter(unit => {
    if (!within) return true
    if ('unit' in within) return unit === within.unit
    if ('section' in within) return section?.has(unit) ?? false
    return typeof unit === 'number' && unit >= within.first && unit <= (within.last ?? within.first)
  }))
  const { text: needle } = normalize(query.trim())
  if (!needle) throw new Error('Empty query')
  const ordered = [...units], order = new Map(ordered.map((u, i) => [u, i]))
  const binding = textHash(JSON.stringify([snapshot, ordered, needle, mode]))
  let index = 0, offset = 0
  if (cursor !== undefined) {
    if (!/^[0-9a-z]{1,8}\.[0-9a-z]{1,8}\.[0-9a-f]{64}$/u.test(cursor)) throw new RangeError('Invalid continuation')
    const fields = cursor.split('.')
    index = parseInt(fields[0]!, 36); offset = parseInt(fields[1]!, 36)
    if (cursor !== continuation(binding, index, offset)) throw new RangeError('Stale continuation')
  }
  const status = await store.coverage(units)
  const { indexed, noText, failed, pending, total } = status
  const coverage = { indexed, noText, failed, pending, total }
  const ranked = mode === 'terms' && !/[^\p{L}\p{N}\p{M}\s_]/u.test(needle) ? await rank(store, needle, units, status, order) : []
  if (cursor && (ranked.length ? index >= ranked.length || offset : index >= ordered.length || offset >= MAX_TEXT * 3))
    throw new RangeError('Invalid continuation')
  const candidates = ranked.length ? ranked.slice(index) : store.literal(needle, units, cursor ? { unit: ordered[index]!, start: offset } : undefined)
  const items: SearchHit[] = []
  const seen = new Set<string>()
  const encoder = new TextEncoder()
  let bytes = 0, next: string | undefined
  let current: { unit: Unit; shard: Shard; projection: Projection } | undefined
  for await (const hit of candidates) {
    if (!units.has(hit.unit)) throw new Error('Out-of-scope index result')
    if (current?.unit !== hit.unit) {
      const shard = await store.shard(hit.unit)
      if (('page' in shard ? shard.page : shard.unit) !== hit.unit) throw new Error('Wrong index shard')
      current = { unit: hit.unit, shard, projection: normalize(shard.text) }
    }
    const s = current.shard
    const match = current.projection.raw(hit.start, hit.end)
    const key = JSON.stringify([hit.unit, match.start, match.end])
    const position = index++
    if (seen.has(key)) continue // multiple folded characters can refer to a single original glyph
    seen.add(key)
    const start = Math.max(0, match.start - 52), end = Math.min(s.text.length, match.end + 72, start + 320)
    const snippet = { start: boundary(s.text, start) ? start : start + 1, end: boundary(s.text, end) ? end : end - 1 }
    const item: SearchHit = { unit: hit.unit, quality: 'page' in s ? s.quality : 'text',
      match, snippet, text: s.text.slice(snippet.start, snippet.end) }
    bytes += encoder.encode(JSON.stringify(item)).length + 1
    if (items.length >= limit || bytes > 3840) {
      next = ranked.length ? continuation(binding, position, 0) : continuation(binding, order.get(hit.unit)!, hit.start)
      break
    }
    items.push(item)
  }
  if (snapshot !== store.snapshot) throw new Error('Search index changed')
  return { items, partial: pending + failed > 0, coverage, ...(next && { next }) }
}
