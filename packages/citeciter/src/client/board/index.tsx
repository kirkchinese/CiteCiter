/**
 * The board in the browser: the `board` resource route, the board tab type and body, and the lecture card in Topic
 * transcripts. The engine, the player and the worker source load in the board page's own chunk the first time a board
 * opens, so the initial script stays small.
 */
import type { Context } from '@deepseek-ai/cordis'
import { lazy, Suspense, type ComponentProps, type ComponentType } from 'react'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { PaneId, TabId } from '@deepseek-ai/dsh-client-ui-sidebar-right/client'
import type {} from '@deepseek-ai/dsh-client-ui-tool/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { BOARD_ADDRESS_PATTERN, BOARD_TAB_KIND, BOARD_TOOLS, boardAddress, parseBoardAddress } from '../../shared/board.ts'
import { CODE_TOOL } from '../../shared/code.ts'
import { lazyLocale } from '../locale-loader.ts'
import type { BoardPageProps } from './board-page.tsx'
import type { SyncedFields } from '../controller.ts'
import type { CiterClientHost } from '../host-seams.ts'
import type { Floats } from '../floats.ts'
import { resourceFailure } from '../resources.ts'
import type { TopicFeed, TopicFeeds } from '../topic-feed.ts'
import { topicTitle } from '../topic/title.ts'
import type { TopicSummary } from '../../shared/protocol.ts'
import type { LectureCardInjected } from './card.tsx'
import { boardClient } from './board-client.ts'
import { openingPlacement, type BoardAnchor } from './board-placement.ts'
import type { BoardTabInjected, BoardTabProps } from './board-tab.tsx'
import type { ClassModes } from './class-mode.ts'
import { BOARD_LOCALE, dictionaries } from './locale.ts'
import { boardSettings, type BoardSettings } from './board-settings.ts'

declare module '../resources.ts' {
  interface CiteciterResourceMap { board: { readonly topicId: string } }
}

/** Implementation identity of the board tab type. */
const BOARD_TAB_ID = '@kirkchinese/dsh-citeciter/board'

/**
 * A request to play one call from its first step. `seq` repeats a request. `fresh`: the call is new for this window and
 * was not asked for by a click, so a board that already plays keeps playing instead of starting over.
 */
export interface PlayRequest {
  readonly callId: string
  readonly seq: number
  readonly fresh?: true | undefined
}

/** Entry points of the board. */
export interface BoardEntry {
  /**
   * Open or reveal a Topic's board beside the Topic in its source's sidebar.
   * @param sourceId - the source conversation.
   * @param topicId - the Topic.
   * @param callId - play this `board_lecture` call from its first step.
   * @param anchor - where the Topic shows, so a board too narrow to read can float beside it.
   */
  open(sourceId: string, topicId: string, callId?: string, anchor?: BoardAnchor): void
  /**
   * A lecture call new for this window (see `new-calls.ts`): open the board and play it, once per call, following
   * `boardAutoOpen`, only while the Topic is on screen and no other board plays.
   * @param anchor - the Topic's box when known.
   */
  autoOpen(sourceId: string, topicId: string, callId: string, anchor?: BoardAnchor): void
  /** What the page needs to draw a board on its stage; the page loads the board page itself. */
  readonly parts: BoardParts
}

/** The board's own pieces, shared by the side tab and the page's stage. */
export interface BoardParts {
  readonly register: ReturnType<typeof lazyLocale<'citeciterBoardPage', typeof BOARD_LOCALE>>
  readonly settings: ObservableSnapshot<BoardSettings>
  readonly playRequests: ObservableSnapshot<Readonly<Record<string, PlayRequest>>>
  readonly tab: BoardTabInjected
  readonly SaveNote?: ComponentType<{ topicId: string }> | undefined
  title(topicId: string): string | undefined
}

const LectureCard = lazy(() => import('./card.tsx'))

interface BoardTitleInjected {
  readonly hooks: { readonly sceneTitles: ObservableSnapshot<Readonly<Record<string, string>>>; readonly topics: TopicFeed }
  /** The Topic list's word for a Topic without a title. */
  untitled(): string
}

function BoardTitle({ useTabInfo, useSceneTitles, useTopics, untitled, t }: PropsRuntime<'sidebar.right.pane.tab.title'> & PropsLocale<'citeciterBoard'> & InjectFace<BoardTitleInjected>) {
  const id = parseBoardAddress(useTabInfo().tab.contentId)
  const scene = useSceneTitles(titles => id === undefined ? undefined : titles[id])
  // The Topic row, never the host Session title: that is DSH's cut first prompt until a title is written.
  const row = useTopics(snapshot => snapshot.topics.topics.find(topic => topic.topicId === id))
  return <>{t('titleOf', { title: scene?.trim() || topicTitle(row, untitled()) })}</>
}

/**
 * The `board_lecture` transcript row; its body loads in its own chunk on the first lecture a transcript shows.
 * @param props - the keyed toolview props.
 * @returns the row.
 */
function LectureCardRow(props: ComponentProps<typeof LectureCard>) {
  return <Suspense fallback={null}><LectureCard {...props} /></Suspense>
}

/**
 * Register the board.
 * @param ctx - Client context with `remote.citeciter` mounted.
 * @param host - the composition root's seams.
 * @param config - synced Host Config fields of the Citer row.
 * @param topics - Topic rows by source, which carry the title the Topic list shows, and that list's untitled word.
 * `shown` says whether a Topic is on screen in this window.
 * @returns the board's entry points.
 */
export function registerBoard(ctx: Context, host: CiterClientHost, config: SyncedFields,
  topics: { readonly feeds: TopicFeeds; untitled(): string; readonly floats: Floats; shown(topicId: string): boolean },
  SaveNote?: ComponentType<{ topicId: string }>): BoardEntry {
  ctx.effect(() => ctx.locale.register(BOARD_LOCALE, dictionaries), 'citeciter: board dictionary')
  const t = ctx.locale.bind(BOARD_LOCALE)
  const settings = boardSettings(config)
  const client = boardClient(ctx)
  /** Class mode of every board; it comes with the tab chunk, before any board can enter it. */
  let modes: ClassModes | undefined
  const register = lazyLocale(ctx, 'citeciterBoardPage', BOARD_LOCALE)
  // The tab body, its class mode and the page load together the first time a board opens.
  const Tab = lazy(async () => {
    const [tab, page] = await Promise.all([import('./board-tab.tsx'), import('./board-page.tsx')])
    const t = register(page.dictionaries)
    host.registerCode(page.codeDictionaries)
    const tCode = ctx.locale.bind('citeciterCode')
    const Page = (props: Omit<BoardPageProps, 't'>) => <page.default {...props} t={t} SaveNote={SaveNote} tCode={tCode} />
    const classModes = modes ??= tab.classModes({
      mounted: () => ctx.sidebarRight.mounted.getSnapshot(),
      float: (tabId, rect) => { ctx.sidebarRight.float(tabId as TabId, rect) },
      dock: (paneId) => { ctx.sidebarRight.dock(paneId as PaneId) },
      enterFullscreen: () => { ctx.sidebarRight.enterFullscreen() },
      exitFullscreen: () => { ctx.sidebarRight.exitFullscreen() },
      collapse: () => { if (ctx.sidebarRight.isExpanded()) ctx.sidebarRight.toggleExpanded() },
    })
    return { default: (props: BoardTabProps) => <tab.default {...props} Page={Page} classModes={classModes} /> }
  })
  const BoardTab = (props: BoardTabProps) => <Suspense fallback={<p>{props.t('loading')}</p>}><Tab {...props} /></Suspense>
  let titles: Readonly<Record<string, string>> = {}
  const titleListeners = new Set<() => void>()
  const sceneTitles: ObservableSnapshot<Readonly<Record<string, string>>> = {
    getSnapshot: () => titles,
    subscribe(listener) { titleListeners.add(listener); return () => { titleListeners.delete(listener) } },
  }

  let requests: Readonly<Record<string, PlayRequest>> = {}
  let seq = 0
  const requestListeners = new Set<() => void>()
  const playRequests: ObservableSnapshot<Readonly<Record<string, PlayRequest>>> = {
    getSnapshot: () => requests,
    subscribe(listener) {
      requestListeners.add(listener)
      return () => { requestListeners.delete(listener) }
    },
  }

  /** Boards Citer opened that have not been placed yet, by `sourceId topicId`, with where their Topic showed. */
  const unplaced = new Map<string, BoardAnchor | null>()
  const request = (topicId: string, callId: string, fresh: boolean): void => {
    seq += 1
    requests = { ...requests, [topicId]: { callId, seq, fresh: fresh || undefined } }
    for (const listener of [...requestListeners]) listener()
  }
  const seat = { claimed: new Set<string>(), opened: new Map<string, number>(), settings, client, topics, request, place }
  const entry: Omit<BoardEntry, 'parts'> = {
    open(sourceId, topicId, callId, anchor) {
      if (callId !== undefined) request(topicId, callId, false)
      place(sourceId, topicId, anchor)
    },
    // The rule loads with the first new lecture, so the entry script carries only this.
    autoOpen: (...args) => { void import('./auto-open.ts').then(module => module.autoOpenBoard(seat, ...args)).catch((_unloaded: unknown) => undefined) },
  }
  function place(sourceId: string, topicId: string, anchor: BoardAnchor | undefined): void {
    if (host.stage?.({ sourceId, topicId, stage: 'board' })) return
    const address = boardAddress(topicId)
    // A board already open stays where the student put it; a new one may still float when its pane is too narrow.
    const open = ctx.sidebarRight.openTabs.getSnapshot().some(tab => tab.sessionId === sourceId && tab.contentId === address)
    const { adjust, ...placement } = openingPlacement(config.boardPlacement?.get(), open)
    if (adjust) unplaced.set(`${sourceId} ${topicId}`, anchor ?? null)
    // Beside the Topic when the column has room, otherwise as a tab of the same pane (DSH splits only sideways).
    ctx.sidebarRight.openResourceIn(sourceId as SessionId, address, { kind: BOARD_TAB_KIND, ...placement })
  }

  ctx.effect(() => host.routeResources('board', async function* (address) {
    const topicId = parseBoardAddress(address)
    if (topicId === undefined) yield resourceFailure(`citeciter: invalid board address "${address}"`)
    else yield { ok: true, value: { topicId } }
  }), 'citeciter: board resources')

  const rowOf = (topicId: string): TopicSummary | undefined => {
    const sourceId = ctx.sessions.list.getSnapshot().byId[topicId as SessionId]?.parentId
    return sourceId === undefined ? undefined : topics.feeds.get(sourceId).getSnapshot().topics.topics.find(row => row.topicId === topicId)
  }
  /** The Topic row's title; `undefined` while it has none, so the board falls back to its own scene names. */
  const titleOfTopic = (topicId: string): string | undefined => rowOf(topicId)?.title.trim() || undefined
  // A board closed in class mode takes the large column with it.
  ctx.effect(() => ctx.sidebarRight.openTabs.subscribe(() => {
    if (modes === undefined) return
    const open = ctx.sidebarRight.openTabs.getSnapshot()
    for (const [key, board] of [...modes.tabs()]) {
      if (!open.some(tab => tab.sessionId === board.sessionId && tab.tabId === board.tabId)) modes.closed(key)
    }
  }), 'citeciter: class mode of closed boards')
  ctx.effect(() => ctx.sidebarRightTabs.register({
    id: BOARD_TAB_ID,
    kind: BOARD_TAB_KIND,
    // Hidden tabs must retain the player for narrated playback and automatic silent resume.
    keepMounted: true,
    patterns: [BOARD_ADDRESS_PATTERN],
    canOpen: address => parseBoardAddress(address) !== undefined,
    title: (address) => {
      const topicId = parseBoardAddress(address)
      return topicId === undefined ? t('title') : t('titleOf', { title: topicTitle(rowOf(topicId), topics.untitled()) })
    },
  }), 'citeciter: board tab type')

  const tabInjected: BoardTabInjected = {
    hooks: { settings, playRequests },
    client,
    scene(topicId, title) {
      if (title === titles[topicId]) return
      const next = { ...titles }
      if (title) next[topicId] = title
      else delete next[topicId]
      titles = next
      for (const listener of titleListeners) listener()
    },
    ask: (sourceId, topicId, quote, summary) => host.draft({ sourceId, topicId, quote, summary }),
    topicTitle: titleOfTopic,
    isCode: topicId => rowOf(topicId)?.code !== undefined,
    takePlacement: (sourceId, topicId) => {
      const key = `${sourceId} ${topicId}`
      if (!unplaced.has(key)) return false
      const anchor = unplaced.get(key)!
      unplaced.delete(key)
      return anchor
    },
    host: { openFile: host.openFile, openReason: host.openReason, sendBack: host.sendBack },
    layout: {
      float: (tabId, rect) => { ctx.sidebarRight.float(tabId, rect) },
      enterFullscreen: () => { ctx.sidebarRight.enterFullscreen() },
      exitFullscreen: () => { ctx.sidebarRight.exitFullscreen() },
    },
    floats: topics.floats,
  }
  ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
    name: 'sidebar.right.pane.tab', key: BOARD_TAB_ID, locale: BOARD_LOCALE, inject: () => tabInjected,
  }, BoardTab))
  ctx.slots.inject('sidebar.right.pane.tab.title', () => ctx.slots.register({
    name: 'sidebar.right.pane.tab.title', key: BOARD_TAB_ID, locale: BOARD_LOCALE,
    inject: (sessionId: SessionId): BoardTitleInjected => ({ hooks: { sceneTitles, topics: topics.feeds.get(sessionId) }, untitled: topics.untitled }),
  }, BoardTitle))

  const cardInjected: LectureCardInjected = {
    open: entry.open,
    autoOpen: entry.autoOpen,
    isTopic: host.isTopicSession,
  }
  for (const key of [BOARD_TOOLS.lecture, CODE_TOOL]) ctx.slots.inject('tool.call.toolview', () => ctx.slots.register({
    name: 'tool.call.toolview', key, locale: BOARD_LOCALE, inject: () => ({ ...cardInjected, tool: key }),
  }, LectureCardRow))

  return { ...entry, parts: { register, settings, playRequests, tab: tabInjected, SaveNote, title: titleOfTopic } }
}
