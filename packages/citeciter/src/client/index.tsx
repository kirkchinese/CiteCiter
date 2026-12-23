/**
 * Browser face of Citer: mounts the `citeciter` Remote namespace, then registers every entry point, tab, menu,
 * settings page and session panel activity as effects of the plugin context.
 */
import type { Context } from '@deepseek-ai/cordis'
import { lazy, Suspense } from 'react'
import type {} from '@deepseek-ai/dsh-api-gateway/client'
import type { ShortcutBinding, ShortcutCommand, ShortcutCommandId } from '@deepseek-ai/dsh-client-shortcuts/client'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-resources/client'
import type {} from '@deepseek-ai/dsh-client-ui-context-menu/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type { SessionPanelActivityItem } from '@deepseek-ai/dsh-client-ui-session-panel/client'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar-right/client'
import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { HOME_TAB_KIND, parseTopicAddress, TOPIC_ADDRESS_PATTERN, TOPIC_TAB_KIND } from '../shared/addresses.ts'
import type { TopicsFrame } from '../shared/protocol.ts'
import type { ExplainInput } from '../shared/code.ts'
import { createController, type CiterController, type SyncedFields } from './controller.ts'
import { createDraftIndex } from './drafts.ts'
import { lazyLocale } from './locale-loader.ts'
import { FOLLOW_UPS } from './follow-ups.ts'
import { entryEnabled, readEntries } from './entries.ts'
import { editQueue } from './settings/edit-queue.ts'
import { AskAction, HeaderButton, ReadAction, ReplyAction, SendBackSelection, SourceAnchor, type EntryInjected } from './entry/actions.tsx'
import type { ChangeInjected, ChangeProps } from './entry/change-row.tsx'
import { sourceLinks, type SourceLinks } from './entry/source-links.ts'
import type { HomeTabInjected } from './home/home-tab.tsx'
import type { CiterClientHost } from './host-seams.ts'
import { DICTIONARIES, LOCALE_NAMESPACE } from './i18n.ts'
import { createMenuStores, DialogHost, registerMenus, type DialogHostInjected } from './menus.tsx'
import { registerMigration } from './migration/index.tsx'
import { registerNotes } from './notes/index.tsx'
import { createProfile, type ProfileClient } from './profile/index.tsx'
import { isTopicSession, readPresets, topicStatus } from './model.ts'
import { registerReader } from './reader/index.tsx'
import { registerBoard, type BoardEntry } from './board/index.tsx'
import { TYPERT_REMOTE } from './remote.ts'
import { createCiteciterResources } from './resources.ts'
import { settingsSection, type SettingsInjected } from './settings/settings-section.tsx'
import { carrierLost } from './streams.ts'
import { onTeacherEnabled } from './teacher-loader.ts'
import { createTopicFeeds, type TopicFeed, type TopicFeeds, type TopicListSnapshot } from './topic-feed.ts'
import { topicRoute } from './topic-lease.ts'
import type { TopicTabInjected } from './topic/topic-tab.tsx'
import { FollowUps, HomeTab, HomeTitle, TopicConversation, TopicTab, TopicTitle, workspaceStore, type TopicTitleInjected } from './tabs.tsx'
import { CiterIcon } from './ui/icons.tsx'

/** Surfaces feature modules add to Citer's own tabs. */
interface CiterExtensions {
  HomeCard?: HomeTabInjected['HomeCard']
  MigrationLifetime: HomeTabInjected['MigrationLifetime']
  TopicNotice?: TopicTabInjected['TopicNotice']
  profile: ProfileClient
  board: BoardEntry
  links: SourceLinks
  followUps: ObservableSnapshot<boolean>
}

/** Implementation identities of Citer's tab types: the keys of their bodies and titles. */
const HOME_TAB_ID = '@kirkchinese/dsh-citeciter/home'
const TOPIC_TAB_ID = '@kirkchinese/dsh-citeciter/topic'

/** Host entry id of the Citer row (`cordis.patch.yml`), which names its settings namespace. */
const SETTINGS_ENTRY = 'citeciter'

/** Runtime and platform keys of a command's default bindings. */
type ShortcutDefaults = ShortcutCommand['defaults']

/** Client services Citer needs; settings, shortcuts and the session panel are optional. */
export const inject = ['remote', 'sessions', 'resources', 'sidebarRight', 'sidebarRightTabs', 'slots', 'locale', 'conversation', 'uiConversation', 'contextMenus']

/**
 * Mount the Remote namespace, then register everything that calls it.
 * @param root - Client plugin context.
 * @param config - synced Host Config fields (`.volatile()` fields of the Citer row).
 */
export async function apply(root: Context, config: SyncedFields = {}): Promise<void> {
  await root.remote.$mount(TYPERT_REMOTE)
  // The mounted namespace is the child service `remote.citeciter`; Cordis requires it to be injected before use.
  root.inject(['remote.citeciter'], (ctx) => { register(ctx, config) })
}

function topicsStream(ctx: Context, removed: (sourceId: string, topicId: string) => void): TopicFeeds {
  return createTopicFeeds(sourceId => ctx.remote.$stream<TopicsFrame>({
    name: `citeciter topics ${sourceId}`,
    open: signal => ctx.remote.citeciter.topics({ sourceId, includeArchived: true }, signal),
    ended: () => carrierLost('citeciter topics stream ended'),
  }), removed)
}

function register(ctx: Context, config: SyncedFields): void {
  ctx.effect(() => ctx.locale.register(LOCALE_NAMESPACE, DICTIONARIES), 'citeciter: dictionary')
  const t = ctx.locale.bind(LOCALE_NAMESPACE)

  const drafts = createDraftIndex({
    getItem: key => window.localStorage.getItem(key), setItem: (key, value) => { window.localStorage.setItem(key, value) },
    removeItem: key => { window.localStorage.removeItem(key) },
  })
  const feeds = topicsStream(ctx, (sourceId, topicId) => {
    drafts.note(topicId, undefined)
    controller.workspace.get(sourceId).clear(topicId)
  })
  ctx.effect(() => () => feeds.dispose(), 'citeciter: Topic feeds')

  const controller = createController(ctx, t, config, feeds, drafts)
  const resources = createCiteciterResources()
  const links = sourceLinks(ctx, t)
  // The optional model selector owns this cache. Never call its load() or issue a catalog request from Chat.
  const models = ctx.get('modelDirectories') as { directoryFor(id: SessionId): { store: ChangeInjected['hooks']['models'] } } | undefined
  const absent = { getSnapshot: () => undefined, subscribe: () => () => {} }
  const host: CiterClientHost = {
    routeResources: resources.route, draft: controller.draft, isTopicSession, sendBack: controller.sendBack,
    modelGroups: id => models?.directoryFor(id as SessionId).store ?? absent,
    registerCode: lazyLocale(ctx, 'citeciterCode'),
    openReason: (source, seq) => links.jump(source as SessionId, { seq }, true),
    openFile(source, path, line) {
      void import('./entry/open-file.ts').then(module => module.openFile(ctx, source, path, line))
        .catch(error => controller.notify(t('notice.actionFailed', { message: String(error) })))
    },
  }
  // Routes register before the provider, so a restored tab never opens against an empty route table.
  ctx.effect(() => resources.route('topic', topicRoute(ctx)), 'citeciter: Topic resources')
  const reader = registerReader(ctx, host)
  const board = registerBoard(ctx, host, config, registerNotes(ctx, config))
  const profile = createProfile(ctx, config, controller.draft)
  const migration = registerMigration(ctx, host, reader)
  const followUps: ObservableSnapshot<boolean> = {
    getSnapshot: () => config.followUps?.get() === true,
    subscribe: listener => config.followUps?.subscribe(listener) ?? (() => {}),
  }
  const extensions: CiterExtensions = { profile, board, links, followUps, HomeCard: migration.HomeCard, TopicNotice: migration.TopicNotice, MigrationLifetime: migration.Lifetime }
  ctx.effect(() => ctx.resources.register(resources.provider), 'citeciter: resources')

  const stores = createMenuStores()
  const field = (key: string): ObservableSnapshot<unknown> => ({
    getSnapshot: () => config[key]?.get(),
    subscribe: listener => config[key]?.subscribe(listener) ?? (() => {}),
  })
  const entries = field('entries')
  registerMenus(ctx, { t, controller, stores, feeds, reader, entries, openProfile: profile.open, openBoard: board.open })
  registerTabs(ctx, t, controller, feeds, stores.renameRequest, reader, extensions)
  registerEntries(ctx, controller, reader, links, entries, feeds, field('topicModel'), host.modelGroups)

  const dialogs: DialogHostInjected = {
    hooks: { dialog: stores.dialog },
    close: () => { stores.dialog.set(null) },
    rename: (topicId, title) => controller.rename(topicId, title),
    remove: topic => controller.remove(topic),
  }
  ctx.slots.inject('shell.overlay', () => ctx.slots.register({
    name: 'shell.overlay', id: 'citeciter.dialogs', locale: LOCALE_NAMESPACE, inject: () => dialogs,
  }, DialogHost))

  ctx.inject(['configForms'], (scope) => {
    registerSettings(scope, t, controller, migration.Settings, profile)
    scope.effect(() => onTeacherEnabled(scope.configForms.get<unknown>(SETTINGS_ENTRY), () => config.teacherMarkers?.get() === true,
      () => import('./teacher/index.tsx'), module => { module.registerTeacher(scope, host, config) },
      error => { controller.notify(t('notice.actionFailed', { message: String(error) })) }), 'citeciter: load teacher on opt-in')
  })
  ctx.inject(['shortcuts'], (scope) => { registerShortcuts(scope, t, controller) })
  ctx.inject(['sessionPanelActivities'], (scope) => { registerActivity(scope, t, controller, feeds, entries) })
}

function registerTabs(ctx: Context, t: TranslateNS<'citeciter'>, controller: CiterController, feeds: TopicFeeds,
  renameRequest: HomeTabInjected['hooks']['renameRequest'], reader: { openLibrary(sourceId: string): void },
  extensions: CiterExtensions): void {
  const contextTopics = new Set<string>()
  const contextView: ObservableSnapshot<boolean> = {
    getSnapshot: () => ctx.slots.entries('conversation.view').some(entry => entry.options.id === 'context'),
    subscribe: listener => ctx.slots.subscribe('conversation.view', listener),
  }
  const topic = (sessionId: SessionId): TopicTabInjected => ({
    hooks: { topics: feeds.get(sessionId), followUps: extensions.followUps, contextView },
    contextTopics,
    TopicNotice: extensions.TopicNotice,
    profile: extensions.profile,
    openLibrary: () => { reader.openLibrary(sessionId) },
    drafts: controller.drafts,
    observeDraft: (topicId, marker, edited) => { controller.observeDraft(sessionId, topicId, marker, edited) },
    jump: extensions.links.jump,
    openBoard: (topicId, anchor) => { extensions.board.open(sessionId, topicId, undefined, anchor) },
    openTopic: topicId => { controller.openTopic(sessionId, topicId) },
    starter: controller.starter,
    newTopic: () => { void controller.openActive(sessionId, true) },
    back: () => { controller.openHome(sessionId) },
  })
  ctx.effect(() => ctx.sidebarRightTabs.register({
    id: HOME_TAB_ID,
    kind: HOME_TAB_KIND,
    keepMounted: true,
    title: () => t('home.title'),
    guide: [{ id: 'citeciter.home', order: 500, title: () => t('home.title'), description: () => t('home.guide'), icon: CiterIcon }],
  }), 'citeciter: home tab type')
  ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
    name: 'sidebar.right.pane.tab',
    key: HOME_TAB_ID,
    locale: LOCALE_NAMESPACE,
    store: workspaceStore,
    children: { 'citeciter.workspace.conversation': { kind: 'single', scope: 'session' } },
    inject: (sessionId: SessionId): HomeTabInjected => ({
      ...topic(sessionId),
      hooks: { topics: feeds.get(sessionId), followUps: extensions.followUps, contextView, selection: controller.workspace.get(sessionId), renameRequest },
      restoreTopic: topicId => { controller.workspace.select(sessionId, topicId) },
      retryDeletion: topicId => controller.remove({ sourceId: sessionId, topicId }),
      rename: (topicId, title) => controller.rename(topicId, title),
      HomeCard: extensions.HomeCard,
      MigrationLifetime: extensions.MigrationLifetime,
    }),
  }, HomeTab))
  const conversation = (id: SessionId) => ({ hooks: { tokenUsage: ctx.sessions.binding(id)!.session.projections.faceOf('tokenUsage') } })
  ctx.slots.inject('conversation.chat.markdown.fence', () => ctx.slots.register({
    name: 'conversation.chat.markdown.fence', key: FOLLOW_UPS, id: 'citeciter.follow-ups',
  }, FollowUps))
  ctx.slots.inject('citeciter.workspace.conversation', () => ctx.slots.register({ name: 'citeciter.workspace.conversation', inject: conversation }, TopicConversation))
  ctx.slots.inject('sidebar.right.pane.tab.title', () => ctx.slots.register({
    name: 'sidebar.right.pane.tab.title', key: HOME_TAB_ID,
  }, HomeTitle))

  ctx.effect(() => ctx.sidebarRightTabs.register({
    id: TOPIC_TAB_ID,
    kind: TOPIC_TAB_KIND,
    patterns: [TOPIC_ADDRESS_PATTERN],
    canOpen: address => parseTopicAddress(address) !== undefined,
    title: (address) => {
      const topicId = parseTopicAddress(address)
      const title = topicId === undefined ? undefined : ctx.sessions.list.getSnapshot().byId[topicId as SessionId]?.title
      return title !== undefined && title.trim() !== '' ? title : t('topic.untitled')
    },
  }), 'citeciter: Topic tab type')
  ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
    name: 'sidebar.right.pane.tab',
    key: TOPIC_TAB_ID,
    locale: LOCALE_NAMESPACE,
    inject: topic,
    children: { 'citeciter.topic.conversation': { kind: 'single', scope: 'session' } },
  }, TopicTab))
  ctx.slots.inject('citeciter.topic.conversation', () => ctx.slots.register({ name: 'citeciter.topic.conversation', inject: conversation }, TopicConversation))
  ctx.slots.inject('sidebar.right.pane.tab.title', () => ctx.slots.register({
    name: 'sidebar.right.pane.tab.title',
    key: TOPIC_TAB_ID,
    locale: LOCALE_NAMESPACE,
    inject: (sessionId: SessionId): TopicTitleInjected => ({ hooks: { topics: feeds.get(sessionId) } }),
  }, TopicTitle))
}

// The optional deliverables plugin publishes a sequence, not any file contents or counts.
declare module '@deepseek-ai/dsh-client-ui-conversation/client' {
  interface ConversationTurnDataMap { deliverables: { readonly changes?: { readonly seq: number } } }
}

const ChangeRow = lazy(() => import('./entry/change-row.tsx'))

function ChangeEntry(props: ChangeProps) {
  const change = props.turn.data.get('deliverables')?.changes
  return change ? <ChangeSource {...props} changeSeq={change.seq} /> : null
}

function ChangeSource(props: ChangeProps & { changeSeq: number }) {
  const enabled = props.useEntries(value => entryEnabled(value, 'changes'))
  const main = props.useSessions(snapshot => {
    const row = snapshot.byId[props.sessionId]
    return row && row.origin !== 'side' && row.origin !== 'subagent' && !isTopicSession(row)
  })
  const subagent = props.useSession(session => session.subagent !== null)
  return enabled && main && !subagent ? <Suspense fallback={null}>
    <ChangeRow key={`${props.sessionId}:${props.changeSeq}`} {...props} />
  </Suspense> : null
}

function registerEntries(ctx: Context, controller: CiterController,
  reader: { canRead(path: string): boolean; openWorkspace(sourceId: string, path: string): void }, links: SourceLinks,
  entries: ObservableSnapshot<unknown>, feeds: TopicFeeds, topicModel: ObservableSnapshot<unknown>, modelGroups: CiterClientHost['modelGroups']): void {
  const entry: EntryInjected = {
    hooks: { entries },
    registerAnchor: links.register,
    ask: (request) => { void controller.ask(request) },
    openAskMenu: (request, point, opener) => { ctx.contextMenus.open({ kind: 'citeciterAsk', value: request }, point, { opener }) },
    sendBack: (topicId, text) => { void controller.sendBack(topicId, text) },
    explainPreset: () => controller.presets().find(preset => preset.id === 'explain'),
    notify: (text) => { controller.notify(text) },
  }
  ctx.slots.inject('conversation.chat.selection-actions', () => ctx.slots.register({
    name: 'conversation.chat.selection-actions', id: 'citeciter.ask', order: 10, locale: LOCALE_NAMESPACE, inject: () => entry,
  }, AskAction))
  ctx.slots.inject('conversation.chat.selection-actions', () => ctx.slots.register({
    name: 'conversation.chat.selection-actions', id: 'citeciter.send-back', order: 20, locale: LOCALE_NAMESPACE, inject: () => entry,
  }, SendBackSelection))
  ctx.slots.inject('conversation.chat.assistant-actions', () => ctx.slots.register({
    name: 'conversation.chat.assistant-actions', id: 'citeciter.reply', order: 30, locale: LOCALE_NAMESPACE, inject: () => entry,
  }, ReplyAction))
  const uncertain = new Map<string, ExplainInput>()
  ctx.slots.inject('conversation.chat.turnTail', () => ctx.slots.register({
    name: 'conversation.chat.turnTail', id: 'citeciter.changes', order: 10, locale: LOCALE_NAMESPACE,
    inject: (source: SessionId): ChangeInjected => ({
      hooks: { topics: feeds.get(source), entries, topicModel, models: modelGroups(source) }, uncertain,
      async summary(input) {
        const result = await ctx.remote.citeciter.codeChanges(input)
        if (!result.ok) throw result.error
        return result.value
      },
      async explain(input) {
        const result = await ctx.remote.citeciter.explainChanges(input)
        if (!result.ok) throw result.error
        return result.value
      },
      open: topic => controller.openTopic(source, topic),
    }),
  }, ChangeEntry))
  ctx.slots.inject('conversation.chat.user-actions', () => ctx.slots.register({
    name: 'conversation.chat.user-actions', id: 'citeciter.source', locale: LOCALE_NAMESPACE, inject: () => ({ registerAnchor: links.register }),
  }, SourceAnchor))
  ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
    name: 'conversation.session.header.utilities', id: 'citeciter.open', order: -4, locale: LOCALE_NAMESPACE,
    inject: () => ({ hooks: { entries }, openHome: (sourceId: string) => { controller.openHome(sourceId) } }),
  }, HeaderButton))
  ctx.slots.inject('sidebar.right.tab.document.actions', () => ctx.slots.register({
    name: 'sidebar.right.tab.document.actions', id: 'citeciter.read', order: 50, locale: LOCALE_NAMESPACE,
    inject: () => ({ hooks: { entries }, canRead: (path: string) => reader.canRead(path), openWorkspace: (sourceId: string, path: string) => { reader.openWorkspace(sourceId, path) } }),
  }, ReadAction))
}

function registerSettings(ctx: Context, t: TranslateNS<'citeciter'>, controller: CiterController,
  MigrationSettings: SettingsInjected['MigrationSettings'], profile: ProfileClient): void {
  const form = ctx.configForms.get<unknown>(SETTINGS_ENTRY)
  let catalog = (): Promise<unknown> => Promise.reject(new Error('Model catalog unavailable'))
  ctx.inject(['remote.models'], scope => {
    const models = (scope.remote as unknown as { models: { catalog(): Promise<{ ok: boolean; value?: unknown }> } }).models
    catalog = async () => {
      const result = await models.catalog()
      if (!result.ok) throw new Error('Model catalog unavailable')
      return result.value
    }
  })
  ctx.effect(() => ctx.contextMenus.register({
    id: 'citeciter.options', target: 'citeciterTopic', order: -1,
    observe: () => [form],
    resolve: async target => target.surface === 'workspace' || target.surface === 'separate'
      ? (await import('./topic/options.ts')).optionActions(form, t) : [],
  }), 'citeciter: Topic options')
  ctx.slots.inject('contextMenu.icon', () => ctx.slots.register({ name: 'contextMenu.icon', key: 'citeciter.checked' }, MenuCheck))
  const fields = () => form.getSnapshot().value as { presets?: unknown; entries?: unknown } | undefined
  const updateEntries = editQueue(() => readEntries(fields()?.entries), entries => form.set('entries', entries))
  const editPresets = editQueue(() => readPresets(fields()?.presets) ?? controller.presets(), presets => form.set('presets', presets))
  const injected: SettingsInjected = {
    hooks: { settings: form },
    catalog: () => catalog(),
    MigrationSettings,
    profile,
    write: (field, value) => form.set(field, value),
    writeEntry: (key, value) => updateEntries(current => ({ ...current, [key]: value })),
    editPresets,
    defaultPresets: () => controller.presets(),
  }
  const SettingsSection = settingsSection(ctx)
  ctx.slots.inject('settings.section', () => ctx.slots.register({
    name: 'settings.section', id: SETTINGS_ENTRY, order: 900, label: () => t('settings.title'), locale: LOCALE_NAMESPACE,
    inject: () => injected,
  }, SettingsSection))
  ctx.slots.inject('settings.section.icon', () => ctx.slots.register({
    name: 'settings.section.icon', id: SETTINGS_ENTRY,
  }, CiterIcon))
}

function MenuCheck() {
  return <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true">
    <path d="m2.6 8 3.5 3.5 7.2-7.2" />
  </svg>
}

/** Register a command with its default keys, or without them when another command already claims those keys. */
function registerShortcut(ctx: Context, command: ShortcutCommand): () => void {
  try {
    return ctx.shortcuts.register(command)
  } catch (conflict: unknown) {
    ctx.logger('citeciter').warn('shortcut %s keeps no default keys: %s', command.id, conflict)
    return ctx.shortcuts.register({ ...command, defaults: {} })
  }
}

function defaultsOf(desktop: ShortcutBinding, web: ShortcutBinding, linuxCode: string): ShortcutDefaults {
  // DSH validates every profile on registration. Linux reserves Ctrl+Alt+C/Q, even on Desktop.
  return { 'desktop:macos': desktop, 'desktop:windows': desktop, 'desktop:linux': { ...desktop, code: linuxCode }, 'web:macos': web, 'web:windows': web }
}

function registerShortcuts(ctx: Context, t: TranslateNS<'citeciter'>, controller: CiterController): void {
  const mounted = (): string | undefined => ctx.sidebarRight.mounted.getSnapshot()
  const command = (id: string, label: () => string, defaults: ShortcutDefaults, run: (sourceId: string) => void): ShortcutCommand => ({
    id: id as ShortcutCommandId,
    label,
    aliases: ['citer', 'citeciter'],
    defaults,
    regions: ['page', 'editable'],
    modals: [],
    resolve: () => {
      const sourceId = mounted()
      if (sourceId === undefined) return { status: 'blocked', reason: t('notice.noSource') }
      return { status: 'handled', run: () => { run(sourceId) } }
    },
  })
  ctx.effect(() => registerShortcut(ctx, command('citeciter.open', () => t('shortcut.open'),
    defaultsOf({ code: 'KeyC', modifiers: ['primary', 'alt'] }, { code: 'KeyE', modifiers: ['primary', 'shift'] }, 'KeyE'),
    (sourceId) => { controller.openHome(sourceId) })), 'citeciter: open shortcut')
  ctx.effect(() => registerShortcut(ctx, command('citeciter.ask', () => t('shortcut.ask'),
    defaultsOf({ code: 'KeyQ', modifiers: ['primary', 'alt'] }, { code: 'KeyQ', modifiers: ['primary', 'alt'] }, 'KeyI'),
    (sourceId) => { void controller.openActive(sourceId, false) })), 'citeciter: ask shortcut')
}

function registerActivity(ctx: Context, t: TranslateNS<'citeciter'>, controller: CiterController, feeds: TopicFeeds, entries: ObservableSnapshot<unknown>): void {
  const observed = new Map<string, ObservableSnapshot<readonly SessionPanelActivityItem[]>>()
  const observe = (sourceId: string, feed: TopicFeed): ObservableSnapshot<readonly SessionPanelActivityItem[]> => {
    let last: TopicListSnapshot | undefined
    let items: readonly SessionPanelActivityItem[] = []
    return {
      getSnapshot: () => {
        const snapshot = feed.getSnapshot()
        if (snapshot === last) return items
        last = snapshot
        items = snapshot.topics.topics.filter(topic => !topic.archived && !topic.deletionPending).map(topic => ({
          id: topic.topicId,
          status: topicStatus(topic),
          text: topic.title.trim() === '' ? t('topic.untitled') : topic.title,
          time: topic.updatedAt,
          action: { kind: 'goto', onClick: () => { controller.openTopic(sourceId, topic.topicId) } },
          contextMenu: { kind: 'citeciterTopic', value: { topicId: topic.topicId, sourceId, title: topic.title, archived: false, surface: 'tab' } },
        }))
        return items
      },
      subscribe: listener => feed.subscribe(listener),
    }
  }
  const register = () => ctx.sessionPanelActivities.register({
    id: 'citeciter',
    title: () => t('panel.title'),
    order: 230,
    observe: (sessionId) => {
      let source = observed.get(sessionId)
      if (source === undefined) {
        source = observe(sessionId, feeds.get(sessionId))
        observed.set(sessionId, source)
      }
      return source
    },
  })
  ctx.effect(() => {
    let release: (() => void) | undefined
    const update = () => {
      if (entryEnabled(entries.getSnapshot(), 'panel')) release ??= register()
      else { release?.(); release = undefined }
    }
    update()
    const unsubscribe = entries.subscribe(update)
    return () => { unsubscribe(); release?.() }
  }, 'citeciter: session panel activity')
  ctx.slots.inject('conversation.session.panel.activity.icon', () => ctx.slots.register({
    name: 'conversation.session.panel.activity.icon', key: 'citeciter',
  }, CiterIcon))
}
