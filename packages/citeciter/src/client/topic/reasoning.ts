/**
 * DSH's optional reasoning translation inside a Topic. The bundle's body asks its own Host method, which finds no
 * stored log for a Topic. Citer shadows the bundle's entry with the same component, `inject` and `locale` one
 * priority lower; only inside a Topic the component's `translate` goes to Citer's Host method instead.
 */
import { createElement, useContext, useMemo, type ComponentType, type Context as ReactContext } from 'react'
import type { Context } from '@deepseek-ai/cordis'

const SLOT = 'conversation.chat.reasoning.body'
/** Client package of the bundle that fills the slot with its translating body. */
export const TRANSLATION_MODULE = '@deepseek-ai/dsh-experimental-client-ui-cot-translation'

/** One fragment as the bundle's body asks for it. */
export interface ReasoningRequest { readonly text: string; readonly provider?: string; readonly targetLanguage: string; readonly sourceLanguage?: string }

/** Translate a fragment of an open Topic's reasoning through Citer's Host method. */
export type TranslateReasoning = (topicId: string, request: ReasoningRequest, signal: AbortSignal) => Promise<string>

type Slots = Context['slots']
type SlotEntry = ReturnType<Slots['entries']>[number]
type BodyProps = { readonly sessionId?: string; readonly translate?: unknown } & Record<string, unknown>

/** The Topic around a conversation, as the Topic tab provides it; null outside a Topic. */
export type TopicOf<T extends { readonly topicId: string }> = ReactContext<T | null>

/** Registration without the per-slot prop contract, because the component and its face come from another plugin. */
interface LooseSlots { register(options: object, component: unknown): () => void }

/**
 * The bundle's component with every prop it receives; in a Topic `translate` is replaced, nowhere else.
 * @param Original - the bundle's component.
 * @param translate - Citer's Host method.
 * @param topic - the Topic tab's context.
 * @returns the shadow's component.
 */
export function topicBody<T extends { readonly topicId: string }>(Original: ComponentType<BodyProps>, translate: TranslateReasoning, topic: TopicOf<T>): ComponentType<BodyProps> {
  return function TopicReasoningBody(props: BodyProps) {
    const view = useContext(topic)
    const topicId = view !== null && view.topicId === props.sessionId && typeof props.translate === 'function' ? view.topicId : undefined
    const own = useMemo(() => topicId === undefined ? undefined
      : (request: ReasoningRequest, signal: AbortSignal) => translate(topicId, request, signal), [topicId])
    return createElement(Original, own === undefined ? props : { ...props, translate: own })
  }
}

/** The bundle's entry, recognized by its package; one without a component or `inject` is left alone. */
function translationEntry(entries: readonly SlotEntry[]): SlotEntry | undefined {
  return entries.find(entry => entry.module === TRANSLATION_MODULE && typeof entry.inject === 'function'
    && (typeof entry.component === 'function' || (typeof entry.component === 'object' && entry.component !== null)))
}

/**
 * Shadow the bundle's reasoning body while it is registered. The bundle can come later, restart or go; the shadow
 * follows the slot's ledger and leaves with it. Registered when the Topic chunk loads, for the caller's lifetime.
 * @param slots - the Client plugin's slots service.
 * @param translate - Citer's Host method.
 * @param topic - the Topic tab's context.
 */
export function registerReasoning<T extends { readonly topicId: string }>(slots: Slots, translate: TranslateReasoning, topic: TopicOf<T>): void {
  slots.inject(SLOT, () => {
    let mine: { source: SlotEntry; component: unknown; dispose: () => void } | undefined
    let syncing = false, again = false
    const drop = (): void => { const dispose = mine?.dispose; mine = undefined; dispose?.() }
    const sync = (): void => {
      // Registering notifies the ledger's listeners again; that pass runs after this one.
      if (syncing) { again = true; return }
      syncing = true
      // Bounded, so an entry the ledger stores differently than registered cannot make this loop.
      let passes = 0
      try {
        do {
          again = false
          const entries = slots.entries(SLOT)
          const source = translationEntry(entries)
          if (mine !== undefined && (mine.source !== source || !entries.some(entry => entry.component === mine?.component))) drop()
          if (mine !== undefined || source === undefined) continue
          const component = topicBody(source.component as ComponentType<BodyProps>, translate, topic)
          try {
            const dispose = (slots as unknown as LooseSlots).register({ name: SLOT, priority: (source.options.priority ?? 0) - 1,
              inject: source.inject, ...source.locale === undefined ? {} : { locale: source.locale } }, component)
            mine = { source, component, dispose }
          } catch (_occupied: unknown) {
            // Another plugin holds the cell below the bundle; the Topic keeps the bundle's own body.
          }
        } while (again && ++passes < 4)
      } finally { syncing = false }
    }
    const unsubscribe = slots.subscribe(SLOT, sync)
    sync()
    return () => { unsubscribe(); drop() }
  })
}
