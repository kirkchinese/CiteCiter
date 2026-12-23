/**
 * The board in the browser: the `board` resource route, the board tab type and body, and the lecture card in Topic
 * transcripts. The engine, the player and the worker source load in the board page's own chunk the first time a board
 * opens, so the initial script stays small.
 */
import type { Context } from '@deepseek-ai/cordis'
import { lazy, Suspense, useEffect, useRef, type ComponentProps, type ComponentType } from 'react'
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
import type { CiterClientHost, TopicDraftResult, TopicQuoteSummary } from '../host-seams.ts'
import { resourceFailure } from '../resources.ts'
import type { LectureCardInjected } from './card.tsx'
import { boardClient, type BoardClient } from './board-client.ts'
import { openingPlacement, READABLE_BOARD_WIDTH, readableFloatRect, type BoardAnchor, type PanelRect } from './board-placement.ts'
import { BOARD_LOCALE, dictionaries } from './locale.ts'
import { boardSettings, type BoardSettings } from './board-settings.ts'

declare module '../resources.ts' {
  interface CiteciterResourceMap { board: { readonly topicId: string } }
}

/** Implementation identity of the board tab type. */
const BOARD_TAB_ID = '@kirkchinese/dsh-citeciter/board'

/** Height of a floating panel's header above the tab body, CSS pixels (DSH's float chrome). */
const FLOAT_HEADER = 36

/** A lecture opens the board by itself at most once per Topic in this window (ms). */
const AUTO_OPEN_QUIET_MS = 10 * 60_000

/** A request to play one call from its first step, made by a lecture card. `seq` repeats a request. */
export interface PlayRequest {
  readonly callId: string
  readonly seq: number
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
}

/** What the board tab body receives. */
export interface BoardTabInjected {
  readonly Page: ComponentType<Omit<BoardPageProps, 't'>>
  readonly hooks: {
    readonly settings: ObservableSnapshot<BoardSettings>
    readonly playRequests: ObservableSnapshot<Readonly<Record<string, PlayRequest>>>
  }
  readonly client: BoardClient
  scene(topicId: string, title: string | undefined): void
  /** Put a quote of the current moment in the Topic composer; never sends. */
  ask(sourceId: string, topicId: string, quote: string, summary: TopicQuoteSummary): Promise<TopicDraftResult>
  /** Title of a Topic, for the board's accessible name. */
  topicTitle(topicId: string): string | undefined
  /**
   * Whether this board tab was just opened by Citer and may still move to a readable place; answers once.
   * @returns false, or where the Topic showed (`null` when unknown).
   */
  takePlacement(sourceId: string, topicId: string): BoardAnchor | null | false
  /** Where boards floated before class mode docked them, by `sourceId topicId`; the tab body remounts on docking. */
  readonly floatedBefore: Map<string, PanelRect>
  /** Layout verbs of the on-screen sidebar (DSH's own). */
  readonly layout: {
    float(tabId: TabId, rect: PanelRect): void
    dock(paneId: PaneId): void
    enterFullscreen(): void
    exitFullscreen(): void
  }
}

/** Props of the board tab body. */
export type BoardTabProps = PropsRuntime<'sidebar.right.pane.tab'> & PropsLocale<'citeciterBoard'> & InjectFace<BoardTabInjected>

const LectureCard = lazy(() => import('./card.tsx'))

interface BoardTitleInjected { readonly hooks: { readonly sceneTitles: ObservableSnapshot<Readonly<Record<string, string>>> } }

function BoardTitle({ useTabInfo, useSceneTitles, useSessions, t }: PropsRuntime<'sidebar.right.pane.tab.title'> & PropsLocale<'citeciterBoard'> & InjectFace<BoardTitleInjected>) {
  const id = parseBoardAddress(useTabInfo().tab.contentId)
  const scene = useSceneTitles(titles => id === undefined ? undefined : titles[id])
  const topic = useSessions(state => id === undefined ? undefined : state.byId[id as SessionId]?.title)
  const title = scene?.trim() || topic?.trim()
  return <>{title ? t('titleOf', { title }) : t('title')}</>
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
 * Board tab body: the page loads in its own chunk and stays mounted while the tab is hidden, so returning to the
 * tab resumes where the lecture was.
 * @param props - tab hooks, the board client and verbs.
 * @returns the board.
 */
function BoardTab(props: BoardTabProps) {
  const { tab, panel, sidebar } = props.useTabInfo()
  const topicId = parseBoardAddress(tab.contentId)
  const settings = props.useSettings((value: BoardSettings) => value)
  const request = props.usePlayRequests((requests: Readonly<Record<string, PlayRequest>>) => topicId === undefined ? undefined : requests[topicId])
  const portal = props.useDocumentPortal()
  const root = useRef<HTMLDivElement>(null)
  const { takePlacement, layout, sessionId, floatedBefore } = props

  // A board Citer just opened in a pane too narrow to read floats at a readable 16:9 size beside the column. A board
  // the student placed themselves stays where it is.
  useEffect(() => {
    const element = root.current
    if (topicId === undefined || element === null) return
    const anchor = takePlacement(sessionId, topicId)
    if (anchor === false || panel.isFloating || sidebar.fullscreen) return
    const own = element.getBoundingClientRect()
    if (own.width >= READABLE_BOARD_WIDTH) return
    const view = element.ownerDocument.defaultView
    if (view === null) return
    // Float beside the Topic, not over it: left of the Topic, or of this pane's neighbor when the Topic is unknown.
    const columnLeft = Math.min(own.left, anchor === null ? own.left - own.width : anchor.left)
    layout.float(tab.id, readableFloatRect({ width: view.innerWidth, height: view.innerHeight }, Math.max(0, columnLeft)))
  }, [topicId, sessionId, tab.id, panel.isFloating, sidebar.fullscreen, takePlacement, layout])

  if (topicId === undefined) return <p role="alert">{props.t('failed', { message: tab.contentId })}</p>
  const classMode = {
    active: sidebar.fullscreen && !panel.isFloating,
    toggle: () => {
      if (sidebar.fullscreen && !panel.isFloating) {
        layout.exitFullscreen()
        // A board that floated before class mode floats again where it was.
        const key = `${sessionId} ${topicId}`
        const restore = floatedBefore.get(key)
        floatedBefore.delete(key)
        if (restore !== undefined) layout.float(tab.id, restore)
        return
      }
      // DSH's own fullscreen shows the docked column, so a floating board docks first.
      if (panel.isFloating) {
        const own = root.current?.getBoundingClientRect()
        if (own !== undefined) floatedBefore.set(`${sessionId} ${topicId}`, { x: own.left, y: own.top - FLOAT_HEADER, width: own.width, height: own.height + FLOAT_HEADER })
        layout.dock(panel.id)
      }
      layout.enterFullscreen()
    },
  }
  return (
    <div ref={root} style={{ minWidth: 0, minHeight: 0, height: '100%' }}>
      <Suspense fallback={<p>{props.t('loading')}</p>}>
        <props.Page
          key={topicId}
          topicId={topicId}
          sourceId={props.sessionId}
          topicTitle={props.topicTitle(topicId)}
          visible={tab.visible}
          settings={settings}
          playRequest={request}
          client={props.client}
          scene={props.scene}
          expand={panel.isFloating ? undefined : () => {
            const el = root.current
            const win = el?.ownerDocument.defaultView
            if (!el || !win) return
            if (sidebar.fullscreen) layout.exitFullscreen()
            layout.float(tab.id, readableFloatRect({ width: win.innerWidth, height: win.innerHeight }, el.getBoundingClientRect().left))
          }}
          ask={props.ask}
          classMode={classMode}
          portal={portal}
        />
      </Suspense>
    </div>
  )
}

/**
 * Register the board.
 * @param ctx - Client context with `remote.citeciter` mounted.
 * @param host - the composition root's seams.
 * @param config - synced Host Config fields of the Citer row.
 * @returns the board's entry points.
 */
export function registerBoard(ctx: Context, host: CiterClientHost, config: SyncedFields, SaveNote?: ComponentType<{ topicId: string }>): BoardEntry {
  ctx.effect(() => ctx.locale.register(BOARD_LOCALE, dictionaries), 'citeciter: board dictionary')
  const t = ctx.locale.bind(BOARD_LOCALE)
  const settings = boardSettings(config)
  const client = boardClient(ctx)
  const register = lazyLocale(ctx, 'citeciterBoardPage', BOARD_LOCALE)
  const Page = lazy(async () => {
    const page = await import('./board-page.tsx')
    const t = register(page.dictionaries)
    host.registerCode(page.codeDictionaries)
    const tCode = ctx.locale.bind('citeciterCode')
    return { default: (props: Omit<BoardPageProps, 't'>) => <page.default {...props} t={t} SaveNote={SaveNote} tCode={tCode}
      openReason={host.openReason} openFile={host.openFile} sendBack={host.sendBack} /> }
  })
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
  const entry: BoardEntry = {
    open(sourceId, topicId, callId, anchor) {
      if (callId !== undefined) {
        seq += 1
        requests = { ...requests, [topicId]: { callId, seq } }
        for (const listener of [...requestListeners]) listener()
      }
      const address = boardAddress(topicId)
      // A board already open stays where the student put it; a new one may still float when its pane is too narrow.
      const open = ctx.sidebarRight.openTabs.getSnapshot().some(tab => tab.sessionId === sourceId && tab.contentId === address)
      const { adjust, ...placement } = openingPlacement(config.boardPlacement?.get(), open)
      if (adjust) unplaced.set(`${sourceId} ${topicId}`, anchor ?? null)
      // Beside the Topic when the column has room, otherwise as a tab of the same pane (DSH splits only sideways).
      ctx.sidebarRight.openResourceIn(sourceId as SessionId, address, { kind: BOARD_TAB_KIND, ...placement })
    },
  }

  ctx.effect(() => host.routeResources('board', async function* (address) {
    const topicId = parseBoardAddress(address)
    if (topicId === undefined) yield resourceFailure(`citeciter: invalid board address "${address}"`)
    else yield { ok: true, value: { topicId } }
  }), 'citeciter: board resources')

  const topicTitle = (topicId: string): string | undefined => {
    const title = ctx.sessions.list.getSnapshot().byId[topicId as SessionId]?.title
    return title !== undefined && title.trim() !== '' ? title : undefined
  }
  ctx.effect(() => ctx.sidebarRightTabs.register({
    id: BOARD_TAB_ID,
    kind: BOARD_TAB_KIND,
    // Hidden tabs must retain the player for narrated playback and automatic silent resume.
    keepMounted: true,
    patterns: [BOARD_ADDRESS_PATTERN],
    canOpen: address => parseBoardAddress(address) !== undefined,
    title: (address) => {
      const topicId = parseBoardAddress(address)
      const title = topicId === undefined ? undefined : topicTitle(topicId)
      return title === undefined ? t('title') : t('titleOf', { title })
    },
  }), 'citeciter: board tab type')

  const tabInjected: BoardTabInjected = {
    Page,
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
    topicTitle,
    takePlacement: (sourceId, topicId) => {
      const key = `${sourceId} ${topicId}`
      if (!unplaced.has(key)) return false
      const anchor = unplaced.get(key)!
      unplaced.delete(key)
      return anchor
    },
    floatedBefore: new Map(),
    layout: {
      float: (tabId, rect) => { ctx.sidebarRight.float(tabId, rect) },
      dock: (paneId) => { ctx.sidebarRight.dock(paneId) },
      enterFullscreen: () => { ctx.sidebarRight.enterFullscreen() },
      exitFullscreen: () => { ctx.sidebarRight.exitFullscreen() },
    },
  }
  ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
    name: 'sidebar.right.pane.tab', key: BOARD_TAB_ID, locale: BOARD_LOCALE, inject: () => tabInjected,
  }, BoardTab))
  ctx.slots.inject('sidebar.right.pane.tab.title', () => ctx.slots.register({
    name: 'sidebar.right.pane.tab.title', key: BOARD_TAB_ID, locale: BOARD_LOCALE,
    inject: (): BoardTitleInjected => ({ hooks: { sceneTitles } }),
  }, BoardTitle))

  const autoOpened = new Map<string, number>()
  const cardInjected: LectureCardInjected = {
    hooks: { settings },
    open: entry.open,
    claimAutoOpen(topicId) {
      const now = Date.now()
      const last = autoOpened.get(topicId)
      if (last !== undefined && now - last < AUTO_OPEN_QUIET_MS) return false
      autoOpened.set(topicId, now)
      return true
    },
    isTopic: host.isTopicSession,
  }
  for (const key of [BOARD_TOOLS.lecture, CODE_TOOL]) ctx.slots.inject('tool.call.toolview', () => ctx.slots.register({
    name: 'tool.call.toolview', key, locale: BOARD_LOCALE, inject: () => ({ ...cardInjected, tool: key }),
  }, LectureCardRow))

  return entry
}
