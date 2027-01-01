/**
 * What one transcript row of a Citer tool says, read from the call's arguments, its result text and its meta. Pure and
 * total: data of an older or newer shape yields `undefined`, and the row then falls back to the generic look.
 */
import type { Anchor } from '@citeciter/reader/wire'
import type { ReaderOpenMeta } from '../../shared/reader.ts'
import type { ToolKey } from './locale.ts'

/** Wire names of the tools that get a readable row; `client/index.tsx` registers the same list. Lectures keep their own card. */
export const TOOL_ROWS = [
  'citer_outline', 'citer_find', 'citer_read', 'citer_image', 'citer_open', 'paper_page', 'paper_note', 'paper_code',
  'read_source_session', 'citer_profile', 'board_inspect', 'workspace_changes',
] as const

export type RowState = 'preparing' | 'running' | 'ok' | 'error' | 'stopped'
export type RowIcon = 'read' | 'search' | 'outline' | 'image' | 'mark' | 'code' | 'source' | 'profile' | 'board' | 'changes' | 'open'

/** A page or a list of pages; the row words it as "page 3", "pages 3–5" or "pages 3, 7". */
export interface Where { readonly pages: readonly number[] }
export type Param = string | number | Where
export interface RowText { readonly key: ToolKey; readonly params?: Readonly<Record<string, Param>> }

/** Where a click on the row goes. */
export type Place =
  | { readonly kind: 'document'; readonly documentId: string; readonly revision: string; readonly anchor?: Anchor; readonly title?: string; readonly code?: true; readonly page?: number }
  | { readonly kind: 'source'; readonly seq: number }
  /** A document `citer_open` opened or turned, as its result meta names it. */
  | { readonly kind: 'open'; readonly meta: ReaderOpenMeta }

export interface RowModel {
  readonly icon: RowIcon
  readonly state: RowState
  /** The sentence. */
  readonly title: RowText
  /** What went wrong, in plain words, for a failed call. */
  readonly failure?: RowText
  readonly place?: Place
  /** Label of the link to the place. */
  readonly action?: ToolKey
}

/** What the row knows about one call at its current stage. */
export interface CallFacts {
  readonly name: string
  readonly phase: 'preparing' | 'start' | 'result'
  /** Raw argument JSON; absent while preparing or when the call left the loaded window. */
  readonly argsRaw?: string
  /** Text blocks of the result, joined. */
  readonly text?: string
  /** Number of image blocks in the result. */
  readonly images?: number
  readonly isError?: boolean
  readonly errorCode?: string
  readonly meta?: unknown
}

type Json = Record<string, unknown>

function record(value: unknown): Json | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Json : undefined
}

function parse(text: string | undefined): unknown {
  if (text === undefined) return undefined
  try { return JSON.parse(text) } catch (_notJson) { return undefined }
}

function page(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : undefined
}

function count(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined
}

function words(value: unknown, max = 40): string | undefined {
  if (typeof value !== 'string') return undefined
  const text = value.replace(/\s+/gu, ' ').trim()
  return text === '' ? undefined : text.length > max ? `${text.slice(0, max - 1)}…` : text
}

function where(...pages: (number | undefined)[]): Where | undefined {
  const list = [...new Set(pages.filter((value): value is number => value !== undefined))].sort((a, b) => a - b)
  return list.length ? { pages: list } : undefined
}

function range(first: number | undefined, last: number | undefined): Where | undefined {
  if (first === undefined) return undefined
  const end = last ?? first
  if (end < first || end - first > 100) return undefined
  return where(...Array.from({ length: end - first + 1 }, (_, i) => first + i))
}

/**
 * "3", "3–5" or "3, 7" for a list of pages.
 * @param pages - sorted distinct pages.
 * @param join - the language's list separator.
 * @returns the words for the pages.
 */
export function pageList(pages: readonly number[], join: string): string {
  const runs: string[] = []
  for (let i = 0; i < pages.length; i++) {
    let j = i
    while (j + 1 < pages.length && pages[j + 1] === pages[j]! + 1) j++
    runs.push(j > i ? `${pages[i]}–${pages[j]}` : String(pages[i]))
    i = j
  }
  return runs.join(join)
}

/** The shape of an anchor the Host wrote; the reader validates it again when it turns to it. Checked by hand, so the row's chunk stays small. */
function anchorOf(value: unknown): Anchor | undefined {
  const anchor = record(value)
  const ids = anchor && ['documentId', 'revision', 'rendition', 'projectionId'].every(key => typeof anchor[key] === 'string' && anchor[key] !== '')
  const parts = Array.isArray(anchor?.parts) ? anchor.parts.map(record) : []
  const placed = parts.length > 0 && parts.every(part => part?.kind === 'page' ? page(part.page) !== undefined && Array.isArray(part.boxes)
    : part?.kind === 'flow' && typeof part.unit === 'string' && record(part.quote) !== undefined)
  return ids && placed ? anchor as unknown as Anchor : undefined
}

function documentAt(anchor: Anchor | undefined, title?: string): Place | undefined {
  return anchor && { kind: 'document', documentId: anchor.documentId, revision: anchor.revision, anchor, ...(title && { title }) }
}

/** Reader and paper refusals, in the order a code is matched against the start of the reported error. */
const FAILURES: readonly (readonly [string, ToolKey])[] = [
  ['BUDGET_EXHAUSTED', 'failBudget'], ['DENIED', 'failDenied'], ['NO_PAGE', 'failNoPage'], ['NO_TEXT', 'failNoText'],
  ['STALE_PAGE', 'failStalePage'], ['STALE', 'failStale'], ['INVALID', 'failTarget'], ['NO_VISION', 'failVision'],
  ['RENDER_UNAVAILABLE', 'failRender'], ['NO_IMAGE', 'failNoImage'], ['PAGE_BUSY', 'failBusy'],
  ['PAGE_UNAVAILABLE', 'failUnavailable'],
  ['PAGE_DONE', 'failDone'], ['PAGE_CLOSED', 'failClosed'],
  ['NOT_FOUND', 'failNotFound'], ['Unavailable while marking', 'failMarking'],
  ['The user disabled profile updates', 'failProfileOff'],
]

/** "1–6, 9" as the Host words the pages a turn has read. */
function readPages(value: unknown): Where | undefined {
  if (typeof value !== 'string') return undefined
  const pages: number[] = []
  for (const part of value.split(',')) {
    const [first, last] = part.trim().split(/[–-]/u).map(Number)
    const run = range(page(first), last === undefined ? undefined : page(last))
    if (run === undefined) return undefined
    pages.push(...run.pages)
  }
  return where(...pages)
}

/** The failure a result reports, from `{error}` JSON, a known sentence, or an error result. */
function failureOf(facts: CallFacts, body: Json | undefined): RowText | undefined {
  const reported = typeof body?.error === 'string' ? body.error
    : facts.isError ? (facts.text ?? '').replace(/^Error: /u, '')
      : FAILURES.some(([code]) => facts.text?.startsWith(code)) ? facts.text! : undefined
  if (reported === undefined) return undefined
  const match = FAILURES.find(([code]) => reported.startsWith(code))
  const read = match?.[1] === 'failBudget' ? readPages(body?.read) : undefined
  return read ? { key: 'failBudgetRead', params: { where: read } } : { key: match?.[1] ?? 'failed' }
}

/** `running`: no result yet. `asked`: stopped or failed, worded by what was asked. `done`: a result to read. */
type Mode = 'running' | 'asked' | 'done'

interface Stage {
  readonly facts: CallFacts
  readonly args: Json
  readonly body: Json | undefined
  readonly meta: Json | undefined
  readonly mode: Mode
}

type Describe = (stage: Stage) => Omit<RowModel, 'state' | 'failure'> | undefined

const said = (key: ToolKey, params?: RowText['params']): RowText => params ? { key, params } : { key }
const pick = (mode: Mode, running: ToolKey, asked: ToolKey, done: ToolKey): ToolKey => mode === 'running' ? running : mode === 'asked' ? asked : done

function readerPlace(stage: Stage): Place | undefined {
  const place = record(stage.meta?.place)
  return place && documentAt(anchorOf(place.anchor), words(place.title, 200))
}

const describe: Record<typeof TOOL_ROWS[number], Describe> = {
  citer_read(stage) {
    const { args, body, mode } = stage
    const target = record(args.target)
    const items = Array.isArray(body?.items) ? body.items.map(record) : []
    const asked = range(page(target?.first), page(target?.last))
    const pages = (mode === 'done' ? where(...items.map(item => page(item?.at))) : undefined) ?? asked
    const key = pages ? mode === 'running' ? 'reading' : 'read'
      : mode === 'running' ? 'readingPart' : args.cursor !== undefined ? 'readOn' : args.around !== undefined ? 'readCited' : 'readPart'
    const place = readerPlace(stage)
    return { icon: 'read', title: said(key, pages && { where: pages }), ...(place && { place, action: 'actionShow' }) }
  },
  citer_find(stage) {
    const query = words(stage.args.query, 24)
    if (query === undefined) return stage.mode === 'running' ? { icon: 'search', title: said('findingAny') } : undefined
    if (stage.mode !== 'done') return { icon: 'search', title: said(pick(stage.mode, 'finding', 'findAsked', 'findAsked'), { query }) }
    const found = Array.isArray(stage.body?.items) ? stage.body.items.length : 0
    const key = found === 0 ? 'findNone' : typeof stage.body?.next === 'string' ? 'findMore' : 'find'
    const place = found ? readerPlace(stage) : undefined
    return { icon: 'search', title: said(key, { query, count: found }), ...(place && { place, action: 'actionShow' }) }
  },
  citer_outline(stage) {
    if (stage.mode !== 'done') return { icon: 'outline', title: said(pick(stage.mode, 'outlining', 'outlineAsked', 'outlineAsked')) }
    const found = Array.isArray(stage.body?.items) ? stage.body.items.length : 0
    return { icon: 'outline', title: said(found ? 'outline' : 'outlineNone', { count: found }) }
  },
  citer_image(stage) {
    const shown = where(page(stage.body?.page) ?? page(stage.args.page))
    const key = shown ? pick(stage.mode, 'imaging', 'imageAsked', 'image') : pick(stage.mode, 'imagingSelection', 'imageSelectionAsked', 'imageSelection')
    const place = readerPlace(stage)
    return { icon: 'image', title: said(key, shown && { where: shown }), ...(place && { place, action: 'actionShow' }) }
  },
  citer_open({ args, body, meta, mode }) {
    if (mode !== 'done') return { icon: 'open', title: said(pick(mode, 'opening', 'openAsked', 'openAsked')) }
    const found = count(meta?.count)
    if (meta?.kind === 'reader-found' && found) return { icon: 'open', title: said('openFound', { count: found }) }
    if (meta?.kind !== 'reader-open') return { icon: 'open', title: said('openNot') }
    if (typeof meta.documentId !== 'string' || typeof meta.revision !== 'string' || typeof meta.title !== 'string') return undefined
    if (meta.anchor !== undefined && anchorOf(meta.anchor) === undefined) return undefined
    const title = words(meta.title, 60)
    const place: Place = { kind: 'open', meta: meta as unknown as ReaderOpenMeta }
    const turned = args.file === undefined ? where(page(meta.page) ?? page(args.page)) : undefined
    const pages = count(body?.pages)
    const sentence = turned ? said('openTurn', { where: turned })
      : title === undefined ? said('openUntitled') : pages ? said('open', { title, pages }) : said('openTitle', { title })
    return { icon: 'open', title: sentence, place, action: 'actionOpen' }
  },
  paper_page({ args, body, meta, mode }) {
    const at = page(body?.page) ?? page(args.page)
    const shown = where(at)
    if (shown === undefined) return mode === 'running' ? { icon: 'read', title: said('readingPart') } : undefined
    const title = said(mode === 'running' ? 'reading' : 'read', { where: shown })
    // In an ordinary Topic the read names its edition; a legacy run Topic logged nothing.
    if (meta?.kind !== 'paper-read' || typeof meta.documentId !== 'string' || typeof meta.revision !== 'string') return { icon: 'read', title }
    return { icon: 'read', title, place: { kind: 'document', documentId: meta.documentId, revision: meta.revision, page: page(meta.page) ?? at! }, action: 'actionShow' }
  },
  paper_note: paperMarks('mark'),
  paper_code: paperMarks('code'),
  read_source_session({ args, facts, mode }) {
    if (mode === 'running') return { icon: 'source', title: said('sourceReading') }
    const around = count(args.aroundSeq), from = count(args.fromSeq), through = count(args.throughSeq)
    const text = words(args.aroundText, 24)
    const title = around !== undefined ? said('sourceAround', { seq: around })
      : from !== undefined && through !== undefined ? said('sourceRange', { from, through })
        : from !== undefined ? said('sourceFrom', { seq: from })
          : text !== undefined ? said('sourceText', { text }) : said('sourceLatest')
    const shown = mode === 'done' ? [...(facts.text ?? '').matchAll(/^### #(\d+) /gmu)].map(match => Number(match[1])) : []
    const goal = around ?? from
    const seq = goal === undefined
      ? text === undefined ? shown.at(-1) : shown[0]
      : shown.reduce<number | undefined>((best, value) => best === undefined || Math.abs(value - goal) < Math.abs(best - goal) ? value : best, undefined)
    return { icon: 'source', title, ...(seq !== undefined && { place: { kind: 'source', seq }, action: 'actionSource' }) }
  },
  citer_profile({ args, mode }) {
    const subject = words(args.subject, 24)
    const named = subject !== undefined && subject !== 'me'
    switch (args.action) {
      case 'list': return { icon: 'profile', title: said(pick(mode, 'profileWorking', 'profileList', 'profileList')) }
      case 'read': return { icon: 'profile', title: mode === 'running' ? said('profileWorking') : named ? said('profileRead', { subject }) : said('profileList') }
      case 'note': return { icon: 'profile', title: mode === 'done'
        ? named ? said('profileNoteSubject', { subject }) : said('profileNote') : said(pick(mode, 'profileNoting', 'profileNoteAsked', 'profileNote')) }
      case 'remove': return { icon: 'profile', title: said(pick(mode, 'profileRemoving', 'profileRemoveAsked', 'profileRemove')) }
      default: return mode === 'running' ? { icon: 'profile', title: said('profileWorking') } : undefined
    }
  },
  board_inspect({ facts, mode }) {
    const pictures = mode === 'done' ? facts.images ?? 0 : 0
    return { icon: 'board', title: pictures ? said('boardImages', { count: pictures }) : said(pick(mode, 'boardWorking', 'boardAsked', 'board')) }
  },
  workspace_changes({ args, mode }) {
    const files = Array.isArray(args.paths) ? args.paths.length : 0
    if (mode === 'running') return { icon: 'changes', title: said('changesWorking') }
    return { icon: 'changes', title: files ? said(mode === 'done' ? 'changesFiles' : 'changesFilesAsked', { count: files }) : said(mode === 'done' ? 'changes' : 'changesAsked') }
  },
}

/** `paper_note` and `paper_code`: the page and what was accepted on it, from the update the Host logged. */
function paperMarks(icon: 'mark' | 'code'): Describe {
  return ({ args, body, meta, mode }) => {
    const shown = where(page(body?.page) ?? page(meta?.page) ?? page(args.page))
    const code = icon === 'code'
    if (shown === undefined) return mode === 'running' ? { icon, title: said(code ? 'pairingAny' : 'markingAny') } : undefined
    if (mode !== 'done') return { icon, title: said(code ? pick(mode, 'pairing', 'pairAsked', 'pairAsked') : pick(mode, 'marking', 'markAsked', 'markAsked'), { where: shown }) }
    if (meta?.kind === 'paper-files' || (meta?.kind === 'paper-refused' && meta.files === true)) return { icon, title: said('pairFiles', { where: shown }) }
    if (meta?.kind !== 'paper-update') {
      const refused = Array.isArray(body?.refused) && body.refused.length > 0
      return refused ? { icon, title: said(code ? 'pairRefused' : 'markRefused', { where: shown }) } : undefined
    }
    const items = code ? meta.pairs : meta.notes
    const accepted = Array.isArray(items) ? items.map(record) : []
    if (!accepted.length) return { icon, title: said(code ? 'pairedNone' : 'markedNone', { where: shown }) }
    const at = documentAt(accepted.map(item => anchorOf(record(item?.place)?.anchor)).find(Boolean))
    const place = at && code ? { ...at, code: true as const } : at
    const files = new Set(accepted.flatMap(item => Array.isArray(item?.code) ? item.code.map(block => record(block)?.path) : [])
      .filter((path): path is string => typeof path === 'string')).size
    const title = code
      ? files ? said('pairedFiles', { where: shown, count: accepted.length, files }) : said('paired', { where: shown, count: accepted.length })
      : said('marked', { where: shown, count: accepted.length })
    return { icon, title, ...(place && { place, action: code ? 'actionPairs' : 'actionMarks' }) }
  }
}

/**
 * The row of one call.
 * @param facts - what the transcript knows about the call.
 * @returns the row, or `undefined` when the data is not of a known shape.
 */
export function rowModel(facts: CallFacts): RowModel | undefined {
  if (!(TOOL_ROWS as readonly string[]).includes(facts.name)) return undefined
  const done = facts.phase === 'result'
  const parsed = parse(facts.argsRaw)
  if (facts.argsRaw !== undefined && record(parsed) === undefined) return undefined
  const args = record(parsed) ?? {}
  const body = record(parse(facts.text))
  const stopped = done && (facts.errorCode === 'interrupted' || facts.errorCode === 'ABORTED')
  const failure = done && !stopped ? failureOf(facts, body) : undefined
  const mode: Mode = !done ? 'running' : stopped || failure ? 'asked' : 'done'
  const row = describe[facts.name as typeof TOOL_ROWS[number]]({ facts, args, mode,
    body: mode === 'done' ? body : undefined, meta: mode === 'done' ? record(facts.meta) : undefined })
  if (row === undefined) return undefined
  const state: RowState = facts.phase === 'preparing' ? 'preparing' : !done ? 'running' : stopped ? 'stopped' : failure ? 'error' : 'ok'
  return { ...row, state, ...(failure && { failure }) }
}
