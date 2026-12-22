/**
 * Citer's menu contributions on the host's shared context menu (Ask presets, Topic rows, Topic tabs, files, the
 * conversation header) and the one dialog host for renaming and deleting a Topic. Menu rows are host-rendered data;
 * the dialog renders through the host portal from the `shell.overlay` layer, which exists for dialogs and toasts.
 */
import { useEffect, useState } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import { createSnapshotStore, type ObservableSnapshot, type SnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { MenuAction } from '@deepseek-ai/dsh-client-ui-context-menu/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { InjectFace, PropsLocale, PropsRuntime, TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { parseTopicAddress, TOPIC_TAB_KIND } from '../shared/addresses.ts'
import type { CiterController } from './controller.ts'
import type { AskMenuRequest } from './entry/actions.tsx'
import type { RenameRequest } from './home/home-tab.tsx'
import type { ReaderEntry } from './reader/index.tsx'
import { BOARD_TAB_KIND } from './resources.ts'
import type { TopicFeeds } from './topic-feed.ts'
import { Button, Dialog, TextInput } from './ui/controls.tsx'

/** A Topic as menus and dialogs name it. */
export interface TopicMenuTarget {
  readonly topicId: string
  readonly sourceId: string
  readonly title: string
  readonly archived: boolean
  /** Where the menu opened: home rows rename inline, tabs rename in a dialog. */
  readonly surface: 'home' | 'tab'
}

declare module '@deepseek-ai/dsh-client-ui-context-menu/client' {
  interface ContextMenuTargetMap {
    /** The Ask Citer preset menu of one selection. */
    citeciterAsk: AskMenuRequest
    /** One Citer Topic. */
    citeciterTopic: TopicMenuTarget
  }
}

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface SlotMap {
    /** Root overlay layer for dialogs and toasts, declared by dsh-client-ui-layout 0.3.0-rc.4 (`src/client/index.ts`). */
    'shell.overlay': { kind: 'list'; scope: 'root' }
  }
}

/** The dialog the host shows, if any. */
export type TopicDialog = { readonly kind: 'rename' | 'delete'; readonly topic: TopicMenuTarget } | null

/** Stores shared by the menus, the home page and the dialog host. */
export interface MenuStores {
  readonly dialog: SnapshotStore<TopicDialog>
  readonly renameRequest: SnapshotStore<RenameRequest | null>
}

/** Create the stores. */
export function createMenuStores(): MenuStores {
  return { dialog: createSnapshotStore<TopicDialog>(null), renameRequest: createSnapshotStore<RenameRequest | null>(null) }
}

/**
 * Register every Citer menu contribution.
 * @param ctx - Client context injecting contextMenus, sessions and sidebarRightTabs.
 * @param deps - translator, controller, stores, Topic feeds and the reader entry.
 */
export function registerMenus(ctx: Context, deps: {
  readonly t: TranslateNS<'citeciter'>
  readonly controller: CiterController
  readonly stores: MenuStores
  readonly feeds: TopicFeeds
  readonly reader: ReaderEntry
  /** Open a Topic's board beside the Topic (the board module's entry). */
  readonly openBoard: (sourceId: string, topicId: string) => void
}): void {
  const { t, controller, stores, feeds, reader, openBoard } = deps
  let renameSeq = 0

  const topicActions = (topic: TopicMenuTarget): MenuAction[] => [
    { id: 'citeciter.open', label: t('menu.open'), run: () => { controller.openTopic(topic.sourceId, topic.topicId) } },
    {
      id: 'citeciter.rename', label: t('menu.rename'), run: () => {
        if (topic.surface === 'home') stores.renameRequest.set({ topicId: topic.topicId, seq: (renameSeq += 1) })
        else stores.dialog.set({ kind: 'rename', topic })
      },
    },
    {
      id: 'citeciter.archive', label: t(topic.archived ? 'menu.restore' : 'menu.archive'),
      run: () => controller.setArchived(topic, !topic.archived),
    },
    {
      id: 'citeciter.delete', label: t('menu.delete'), danger: true, separatorBefore: true,
      run: () => { stores.dialog.set({ kind: 'delete', topic }) },
    },
  ]

  ctx.effect(() => ctx.contextMenus.register({
    id: 'citeciter.ask', target: 'citeciterAsk', order: 0,
    resolve: (request) => [
      ...controller.presets().map((preset): MenuAction => ({
        id: `citeciter.preset.${preset.id}`, label: preset.label,
        run: () => {
          void controller.ask({ origin: request.origin, text: request.text, preset })
          request.done()
        },
      })),
      {
        id: 'citeciter.ask.new', label: t('ask.newTopic'), separatorBefore: true,
        run: () => {
          void controller.ask({ origin: request.origin, text: request.text, fresh: true })
          request.done()
        },
      },
    ],
  }), 'citeciter: Ask menu')

  ctx.effect(() => ctx.contextMenus.register({
    id: 'citeciter.topic', target: 'citeciterTopic', order: 0, resolve: topicActions,
  }), 'citeciter: Topic menu')

  ctx.effect(() => ctx.contextMenus.register({
    id: 'citeciter.tab', target: 'tab', order: 50,
    resolve: ({ sessionId, tab }) => {
      if (tab.kind !== TOPIC_TAB_KIND) return []
      const topicId = parseTopicAddress(tab.contentId)
      if (topicId === undefined) return []
      const row = feeds.get(sessionId).getSnapshot().topics.topics.find(topic => topic.topicId === topicId)
      const title = row?.title ?? ctx.sessions.list.getSnapshot().byId[topicId as SessionId]?.title ?? ''
      const target: TopicMenuTarget = { topicId, sourceId: sessionId, title, archived: row?.archived ?? false, surface: 'tab' }
      const board: MenuAction[] = ctx.sidebarRightTabs.get(BOARD_TAB_KIND) === undefined ? [] : [{
        id: 'citeciter.board', label: t('menu.board'),
        run: () => { openBoard(sessionId, topicId) },
      }]
      return [...board, ...topicActions(target).filter(action => action.id !== 'citeciter.open')]
    },
  }), 'citeciter: Topic tab menu')

  ctx.effect(() => ctx.contextMenus.register({
    id: 'citeciter.read', target: 'file', order: 60,
    resolve: ({ sessionId, path }) => reader.canRead(path)
      ? [{ id: 'citeciter.read', label: t('reader.open'), run: () => { reader.openWorkspace(sessionId, path) } }]
      : [],
  }), 'citeciter: file menu')

  ctx.effect(() => ctx.contextMenus.register({
    id: 'citeciter.header', target: 'sessionHeader', order: 60,
    resolve: ({ sessionId }) => [{ id: 'citeciter.open', label: t('shortcut.open'), run: () => { controller.openHome(sessionId) } }],
  }), 'citeciter: header menu')
}

/** Verbs and state of the dialog host. */
export interface DialogHostInjected {
  readonly hooks: { readonly dialog: ObservableSnapshot<TopicDialog> }
  close(): void
  rename(topicId: string, title: string): Promise<boolean>
  remove(topic: TopicMenuTarget): Promise<boolean>
}

/** Full props of the dialog host. */
export type DialogHostProps = PropsRuntime<'shell.overlay'> & InjectFace<DialogHostInjected> & PropsLocale<'citeciter'>

/**
 * Rename and delete dialogs for Topics. Deleting names the exact Topic id, as the Host requires (product rule 12).
 * @param props - the dialog store, verbs and the document portal.
 * @returns the open dialog, if any.
 */
export function DialogHost({ useDialog, useDocumentPortal, close, rename, remove, t }: DialogHostProps) {
  const dialog = useDialog(value => value)
  const portal = useDocumentPortal()
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    setTitle(dialog?.topic.title ?? '')
    setBusy(false)
  }, [dialog])
  if (dialog === null) return null
  const run = (work: () => Promise<boolean>): void => {
    setBusy(true)
    void work().then((done) => {
      if (done) close()
      else setBusy(false)
    })
  }
  if (dialog.kind === 'rename') {
    const submit = (): void => {
      const next = title.trim()
      if (next === '' || next === dialog.topic.title) {
        close()
        return
      }
      run(() => rename(dialog.topic.topicId, next))
    }
    return (
      <Dialog open title={t('dialog.renameTitle')} closeLabel={t('dialog.close')} onClose={close} portal={portal} footer={(
        <>
          <Button size="sm" variant="outline" onClick={close}>{t('dialog.cancel')}</Button>
          <Button size="sm" variant="primary" disabled={busy || title.trim() === ''} onClick={submit}>{t('dialog.renameConfirm')}</Button>
        </>
      )}>
        <TextInput
          data-dialog-autofocus=""
          aria-label={t('home.renameLabel')}
          value={title}
          maxLength={200}
          onChange={(event) => { setTitle(event.target.value) }}
          onKeyDown={(event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) submit() }}
        />
      </Dialog>
    )
  }
  return (
    <Dialog open title={t('dialog.deleteTitle')} closeLabel={t('dialog.close')} onClose={close} portal={portal} footer={(
      <>
        <Button size="sm" variant="outline" data-dialog-autofocus="" onClick={close}>{t('dialog.cancel')}</Button>
        <Button size="sm" variant="danger" disabled={busy} onClick={() => { run(() => remove(dialog.topic)) }}>{t('dialog.deleteConfirm')}</Button>
      </>
    )}>
      <p>{t('dialog.deleteBody')}</p>
      <p>{t('dialog.deleteId', { id: dialog.topic.topicId })}</p>
    </Dialog>
  )
}
