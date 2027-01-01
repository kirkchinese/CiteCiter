/**
 * The contract between the page shell (`page/shell.tsx`) and the views it shows (home, profile). The shell owns the
 * frame, the header, the remembered place and every navigation; a view owns its content and its own data. A view
 * never looks up a Cordis service: everything it may call arrives in {@link PageViewProps}.
 *
 * Loading: each view is one module, `page/home/index.tsx` and `page/profile/index.tsx`, imported by the shell with
 * `import()` the first time it is shown (never from the eager entry script). Its `default` export is the component; its
 * optional `dictionaries` and `namespace` are registered by the shell before the first render, and the `t` the view
 * receives translates its own keys first, then Citer's common ones.
 */
import type { ComponentType } from 'react'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { LocaleNamespaceMap, TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { RemoteStreamHandle } from '@deepseek-ai/dsh-typert-protocol'
import type { TopicMenuTarget } from '../menus.tsx'
import type { ProfileClient } from '../profile/index.tsx'
import type { CiteciterRemoteNamespace } from '../remote.ts'

/** What the stage of a Topic shows. */
export type StageKind = 'document' | 'board' | 'code'

/** A document of Citer's library, by its stable id and the edition read. */
export interface DocumentPointer {
  readonly documentId: string
  readonly revision: string
}

/**
 * Where the page is. The shell persists this pointer (ids only, never a title or text) and opens there again; a view
 * that no longer resolves (a deleted Topic) falls back to home.
 */
export type PageView =
  | { readonly kind: 'home' }
  | { readonly kind: 'profile' }
  | {
    readonly kind: 'topic'
    /** The Topic's source conversation. */
    readonly sourceId: string
    readonly topicId: string
    /** Omitted: the stage this Topic showed last, or the first it has. */
    readonly stage?: StageKind | undefined
    /** The document on the stage, when the stage shows one. */
    readonly document?: DocumentPointer | undefined
  }

/** Stands for "beside no conversation" where a view names the conversation of a new Topic. */
export const ALONE = ''

/** A conversation a view may name or target, newest first; Topics and archived conversations are not listed. */
export interface PageConversation {
  readonly id: string
  readonly title: string
  /** Epoch milliseconds of the last activity. */
  readonly updatedAt: number
}

/** One delivered frame of a reconnecting Citer stream (the shape of `RemoteStreamItem`). */
export interface PageStreamItem<T> {
  readonly value: T
  /** Mark the generation's baseline as accepted. */
  accept(): void
}

/** A reconnecting Citer stream: read it with `for await`, end it with `dispose()` when the last reader leaves. */
export interface PageStream<T> extends AsyncIterable<PageStreamItem<T>> {
  dispose(): Promise<void>
}

/** A prepared question: put into a Topic's composer, never sent (product rule 1). */
export interface PageDraft {
  /** The conversation of the new Topic or {@link ALONE}; omitted: the one he came from, else none. */
  readonly sourceId?: string | undefined
  /** Title of the new Topic. */
  readonly title?: string | undefined
  /** Editable text placed in the composer. */
  readonly prompt: string
  /** Exact quoted text placed before the prompt. */
  readonly quote?: string | undefined
}

/** Services of the page; one object for the page's lifetime, the same for every view. */
export interface PageServices {
  /** Citer's typed Host calls. Unary calls resolve to a `RemoteResult`; check `ok`. */
  readonly remote: CiteciterRemoteNamespace
  /**
   * Open a reconnecting Citer stream (DSH's `remote.$stream`). A view opens it while it has subscribers and disposes it
   * with the last one; nothing may keep a stream open while the page is hidden.
   */
  stream<T>(name: string, open: (signal: AbortSignal) => RemoteStreamHandle<T, never>): PageStream<T>
  /** The learner profile, the same client the settings use. */
  readonly profile: ProfileClient
  /** Conversations a Topic can belong to. */
  readonly conversations: ObservableSnapshot<readonly PageConversation[]>
  /** Open the Topic menu of today (rename, archive, delete, options) at a point; DSH's shared menu needs no opener element. */
  topicMenu(target: TopicMenuTarget, point: { readonly x: number; readonly y: number }, opener?: HTMLElement): void
  /** Show a short notice in DSH's toast; `success` marks a confirmation. */
  notify(text: string, success?: boolean): void
}

/** What every view receives. Callbacks are stable for the page's lifetime. */
export interface PageViewProps<N extends keyof LocaleNamespaceMap & string = 'citeciter'> {
  /** The view's own words first, then Citer's common ones. */
  readonly t: TranslateNS<N | 'citeciter'>
  /**
   * Whether the page is on screen. The page unmounts when DSH shows another panel, so this only turns false while the
   * document is hidden (another browser tab, a minimized window): stop drawing and streaming then.
   */
  readonly visible: boolean
  /** The conversation he came from, when there is one: the default target of an ask or a draft. */
  readonly origin: string | undefined
  readonly services: PageServices
  /** Show another view of the page; remembered. */
  navigate(view: PageView): void
  /** Open a Topic in the Topic view; `stage` picks what the stage shows first. */
  openTopic(sourceId: string, topicId: string, stage?: StageKind): void
  /**
   * Open a document on a Topic's stage: the given Topic, else the Topic that read it last, else a new prepared Topic of
   * `sourceId` (or of none, {@link ALONE}) named after `title` (no model call). `page` is one-based.
   */
  openDocument(sourceId: string, document: DocumentPointer, options: { readonly title: string; readonly topicId?: string | undefined; readonly page?: number | undefined }): void
  /**
   * Import a dropped or chosen PDF into the library of `sourceId` and open it like {@link openDocument}; resolves false
   * when the file was refused (the shell has already said why).
   */
  importDocument(sourceId: string, file: File): Promise<boolean>
  /** Open a new Topic with a prepared question in its composer. Never sends. Resolves whether the composer took it; a failure has been said. */
  prepareDraft(draft: PageDraft): Promise<boolean>
  /**
   * The home ask field: create a Topic of `sourceId` (or of none, {@link ALONE}), open it, and send `text` as his first message. This is an explicit
   * user action (product rule 1); call it only from his send. Resolves why the text did not leave the field, or undefined
   * once a Topic has it; the caller keeps the text and shows the reason.
   */
  ask(sourceId: string, text: string): Promise<string | undefined>
  /** Open a conversation in the main chat, leaving the page. */
  openConversation(sourceId: string): void
  /** 返回对话: the panel he came from, everything as he left it. */
  back(): void
}

/** The module of one view, as `import()` returns it. */
export interface PageViewModule<N extends keyof LocaleNamespaceMap & string = 'citeciter'> {
  default: ComponentType<PageViewProps<N>>
  /** Locale namespace of the view's words; must be declared in `LocaleNamespaceMap` by the view module. */
  namespace?: N
  dictionaries?: Record<'en' | 'zh', Record<string, string>>
}
