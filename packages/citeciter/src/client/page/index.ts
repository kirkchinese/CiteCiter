/**
 * The eager part of the page "Citer": the left entry, the `main` seat, and what the rest of Citer asks the page while it
 * is on screen. Everything else, including the remembered view, loads with the shell. Kept small: this is the entry
 * script, whose size is budgeted.
 */
import type { Context } from '@deepseek-ai/cordis'
import { createElement, lazy, Suspense } from 'react'
import { createSnapshotStore, type ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { PropsRenderFactories, PropsRenderSlots, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { StageAsk } from '../host-seams.ts'
import type { ShellDeps } from './shell.tsx'
import { CiterIcon } from '../ui/icons.tsx'

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface SlotMap {
    /** DSH's centre column, keyed by panel id (`dsh-client-ui-layout`, not in the installed type packages). */
    main: { kind: 'keyed'; scope: 'root' }
    /** DSH's left navigation rows (`dsh-client-ui-sidebar`). */
    'sidebar.panellist': { kind: 'list'; scope: 'root' }
    'citeciter.page.conversation': { kind: 'single'; scope: 'session' }
  }
}

/** DSH's panel selection (`ctx.layout`). */
export interface Layout {
  selectPanel(id: string | null): void
  readonly panelInfo: ObservableSnapshot<{ readonly activePanelId: string | null }>
}

/**
 * Something the rest of Citer wants on the page: a Topic (`topicId` without `stage`), a stage of a Topic, or home
 * (neither); `talk` when a draft goes into the Topic's composer. Each has a new `seq`; the shell applies each once.
 */
export type PageWant = Partial<Pick<StageAsk, 'topicId' | 'stage' | 'document' | 'title' | 'hint'>> & {
  readonly sourceId: string; readonly talk?: boolean | undefined; readonly seq: number
}

/** Panel id of the page and of its left row. */
export const PAGE_ID = 'citeciter'

/** Props of the `main` seat. */
export type PageProps = PropsRuntime<'main'> & PropsRenderSlots<'citeciter.page.conversation'> & PropsRenderFactories

/** What the rest of Citer asks the page. */
export interface PageEntry {
  /** Whether the page is on screen; while it is, DSH has no right sidebar. */
  shown(): boolean
  /** Show a document or board on the stage when the page is on screen; false otherwise. */
  stage(request: StageAsk): boolean
  /** Show a Topic, or home without one, when the page is on screen; false otherwise. */
  topic(sourceId: string, topicId?: string, talk?: boolean): boolean
  /** Leave the page for the conversation when it is on screen, so a sidebar tab can open. */
  leave(): void
}

/**
 * Register the page where DSH has panels.
 * @param ctx - Client context.
 * @param deps - what the shell needs, read when it loads.
 * @param conversation - inject of the native Topic conversation seat, as in the side tab.
 * @returns the page's entry points.
 */
export function registerPage(ctx: Context, deps: () => Omit<ShellDeps, 'layout' | 'wants' | 'origin' | 'conversation'>,
  conversation: ShellDeps['conversation']): PageEntry {
  const wants = createSnapshotStore<PageWant | undefined>(undefined)
  let layout: Layout | undefined
  let origin: string | undefined
  let seq = 0
  const shown = () => layout?.panelInfo.getSnapshot().activePanelId === PAGE_ID
  const want = (value: Omit<PageWant, 'seq'>) => shown() && (wants.set({ ...value, seq: ++seq }), true)
  ctx.effect(() => ctx.sidebarRight.mounted.subscribe(() => { origin = ctx.sidebarRight.mounted.getSnapshot() ?? origin }))
  ctx.inject(['layout'], (scope) => {
    const own = layout = scope.get('layout') as Layout
    const Shell = lazy(() => import('./load.ts').then(bridge => bridge.loadShell()).then(module => ({ default: module.shell({ ...deps(), wants, origin: () => origin, layout: own, conversation }) })))
    // The element is cast to `never` because DSH 0.3's slot types see another `@types/react` copy than this file.
    scope.slots.inject('main', () => scope.slots.register({
      name: 'main', key: PAGE_ID, children: { 'citeciter.page.conversation': { kind: 'single', scope: 'session' } }, inject: () => ({}),
    }, (props: PageProps) => createElement(Suspense, null, createElement(Shell, props)) as never))
    scope.slots.inject('sidebar.panellist', () => scope.slots.register({ name: 'sidebar.panellist', id: PAGE_ID, order: 40, label: 'Citer' }, CiterIcon))
  })
  return {
    shown,
    stage: want,
    topic: (sourceId, topicId, talk) => want({ sourceId, topicId, talk }),
    leave() { if (shown()) layout!.selectPanel(null) },
  }
}
