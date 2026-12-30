/**
 * The board tab body and its class mode, loaded with the board page the first time a board opens, so the initial
 * script carries only the tab type and the transcript card's seat.
 */
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, type ComponentType } from 'react'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { TabId } from '@deepseek-ai/dsh-client-ui-sidebar-right/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import { parseBoardAddress } from '../../shared/board.ts'
import type { CiterClientHost, TopicDraftResult, TopicQuoteSummary } from '../host-seams.ts'
import type { Floats } from '../floats.ts'
import { belowTitles, panelOf } from '../float-place.ts'
import type { BoardClient } from './board-client.ts'
import type { BoardPageProps } from './board-page.tsx'
import { READABLE_BOARD_WIDTH, readableFloatRect, type BoardAnchor, type PanelRect } from './board-placement.ts'
import type { BoardSettings } from './board-settings.ts'
import type { BoardPlace, ClassModes } from './class-mode.ts'
import type { PlayRequest } from './index.tsx'

export { classModes } from './class-mode.ts'

/** What the board tab body receives from the tab type. */
export interface BoardTabInjected {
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
  /** Whether the Topic is a code lecture. */
  isCode(topicId: string): boolean
  /** Actions that leave the board for the Topic, a file or the source; class mode is put back first. */
  readonly host: Pick<CiterClientHost, 'openFile' | 'openReason' | 'sendBack'>
  /** Layout verbs of the on-screen sidebar (DSH's own). */
  readonly layout: {
    float(tabId: TabId, rect: PanelRect): void
    enterFullscreen(): void
    exitFullscreen(): void
  }
  /** Where Citer's floating panels are, so a reader or board floating later keeps this one's title bar reachable. */
  readonly floats: Floats
}

/** What the chunk's loader adds once it resolved. */
export interface BoardTabLoaded {
  readonly Page: ComponentType<Omit<BoardPageProps, 't'>>
  /** Class mode of every board, by `sourceId topicId`; it outlives the tab body, which remounts on docking. */
  readonly classModes: ClassModes
}

/** Props of the board tab body as the tab type renders it. */
export type BoardTabProps = PropsRuntime<'sidebar.right.pane.tab'> & PropsLocale<'citeciterBoard'> & InjectFace<BoardTabInjected>

/**
 * Board tab body: it stays mounted while the tab is hidden, so returning to the tab resumes where the lecture was.
 * @param props - tab hooks, the board client and verbs.
 * @returns the board.
 */
export default function BoardTab(props: BoardTabProps & BoardTabLoaded) {
  const { tab, panel, sidebar } = props.useTabInfo()
  const topicId = parseBoardAddress(tab.contentId)
  const settings = props.useSettings((value: BoardSettings) => value)
  const request = props.usePlayRequests((requests: Readonly<Record<string, PlayRequest>>) => topicId === undefined ? undefined : requests[topicId])
  const portal = props.useDocumentPortal()
  const root = useRef<HTMLDivElement>(null)
  const { takePlacement, isCode, layout, sessionId, classModes, host, ask } = props
  const key = `${sessionId} ${topicId}`
  const { floats } = props
  useLayoutEffect(() => {
    floats.report(sessionId, tab.id, panel.isFloating ? () => { const box = root.current?.getBoundingClientRect(); return box && panelOf(box) } : undefined)
    return () => floats.report(sessionId, tab.id, undefined)
  }, [floats, sessionId, tab.id, panel.id, panel.isFloating])
  const place: BoardPlace = {
    sessionId, tabId: tab.id, paneId: panel.id, floating: panel.isFloating, visible: tab.visible,
    expanded: sidebar.expanded, fullscreen: sidebar.fullscreen,
  }

  // Showing another tab in the board's place or leaving DSH's fullscreen ends class mode the way it began.
  useEffect(() => {
    classModes.observe(key, place)
    // `place` is rebuilt every render from exactly these fields.
  }, [classModes, key, sessionId, tab.id, panel.id, panel.isFloating, tab.visible, sidebar.expanded, sidebar.fullscreen])

  // Leaving the board for the Topic, a file or the source restores the layout first, so the target is where it was.
  const leaving = useMemo(() => {
    const leave = (): void => { classModes.leave(key) }
    return {
      ask: ((...args) => { leave(); return ask(...args) }) satisfies typeof ask,
      openFile: ((...args) => { leave(); host.openFile(...args) }) satisfies typeof host.openFile,
      openReason: ((...args) => { leave(); return host.openReason(...args) }) satisfies typeof host.openReason,
      sendBack: ((...args) => { leave(); return host.sendBack(...args) }) satisfies typeof host.sendBack,
    }
  }, [classModes, key, ask, host])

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
    layout.float(tab.id, belowTitles(readableFloatRect({ width: view.innerWidth, height: view.innerHeight }, Math.max(0, columnLeft), isCode(topicId)),
      floats.taken(sessionId), view.innerHeight))
  }, [topicId, sessionId, tab.id, panel.isFloating, sidebar.fullscreen, takePlacement, isCode, layout])

  if (topicId === undefined) return <p role="alert">{props.t('failed', { message: tab.contentId })}</p>
  const active = sidebar.fullscreen && !panel.isFloating
  const classMode = {
    active,
    entered: classModes.entered(key),
    toggle: () => {
      if (active) {
        // A column the student maximized themselves has no record: the button is then DSH's own exit.
        if (classModes.entered(key)) classModes.leave(key)
        else layout.exitFullscreen()
        return
      }
      const own = panel.isFloating ? root.current?.getBoundingClientRect() : undefined
      classModes.enter(key, place, own && panelOf(own))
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
            layout.float(tab.id, belowTitles(readableFloatRect({ width: win.innerWidth, height: win.innerHeight }, el.getBoundingClientRect().left, topicId !== undefined && isCode(topicId)),
              floats.taken(sessionId), win.innerHeight))
          }}
          ask={leaving.ask}
          openFile={leaving.openFile}
          openReason={leaving.openReason}
          sendBack={leaving.sendBack}
          classMode={classMode}
          portal={portal}
        />
      </Suspense>
    </div>
  )
}
