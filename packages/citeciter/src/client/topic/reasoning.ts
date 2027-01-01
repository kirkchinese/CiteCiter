/**
 * DSH's optional reasoning translation inside a Topic. The bundle's body asks its own Host method, which finds no
 * stored log for a Topic. Citer shadows the bundle's entry (`shadow.ts`); only inside a Topic the component's
 * `translate` goes to Citer's Host method instead.
 */
import { createElement, useContext, useMemo, type ComponentType, type Context as ReactContext } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import { shadowEntry } from './shadow.ts'

const SLOT = 'conversation.chat.reasoning.body'
/** Client package of the bundle that fills the slot with its translating body. */
export const TRANSLATION_MODULE = '@deepseek-ai/dsh-experimental-client-ui-cot-translation'

/** One fragment as the bundle's body asks for it. */
export interface ReasoningRequest { readonly text: string; readonly provider?: string; readonly targetLanguage: string; readonly sourceLanguage?: string }

/** Translate a fragment of an open Topic's reasoning through Citer's Host method. */
export type TranslateReasoning = (topicId: string, request: ReasoningRequest, signal: AbortSignal) => Promise<string>

type BodyProps = { readonly sessionId?: string; readonly translate?: unknown } & Record<string, unknown>

/** The Topic around a conversation, as the Topic tab provides it; null outside a Topic. */
export type TopicOf<T extends { readonly topicId: string }> = ReactContext<T | null>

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

/**
 * Shadow the bundle's reasoning body while it is registered. Registered when the Topic chunk loads, for the caller's lifetime.
 * @param slots - the Client plugin's slots service.
 * @param translate - Citer's Host method.
 * @param topic - the Topic tab's context.
 */
export function registerReasoning<T extends { readonly topicId: string }>(slots: Context['slots'], translate: TranslateReasoning, topic: TopicOf<T>): void {
  shadowEntry(slots, SLOT, entry => entry.module === TRANSLATION_MODULE,
    source => topicBody(source.component as ComponentType<BodyProps>, translate, topic))
}
