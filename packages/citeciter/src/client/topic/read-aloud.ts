/**
 * DSH's optional read-aloud inside a Topic. The bundle's control and notice ask its own Host controller, which cannot
 * see a Topic's log, so every reading under a Topic's answer ended with 朗读中断. Citer shadows both entries
 * (`shadow.ts`) with the bundle's own components; inside a Topic they get Citer's reader (`topic-reader.ts`), which asks
 * Citer's instance of the same controller. Outside a Topic they get exactly the bundle's props. An entry whose face
 * differs from the one this was written for shows nothing in a Topic, because a control that always fails is worse
 * than none.
 */
import { createElement, useContext, type ComponentType } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import type { ReadAloudFrame, ReadAloudPlan, ReadAloudSegment, ReadAloudTarget } from '../../shared/read-aloud.ts'
import { claimVoice, releaseVoice, setOutsideVoice } from '../voice.ts'
import type { TopicOf } from './reasoning.ts'
import { shadowable, shadowEntry, type SlotEntry } from './shadow.ts'
import { createPcmPlayer, TopicReader } from './topic-reader.ts'

/** Client package of the bundle's control, notice and settings. */
export const READ_ALOUD_MODULE = '@deepseek-ai/dsh-client-ui-read-aloud'
const BUNDLE = '@deepseek-ai/dsh-read-aloud-bundle'
const ACTIONS = 'conversation.chat.assistant-actions'
const OVERLAY = 'conversation.input.overlay'
const SETTINGS = 'plugins.bundle.config'

type Props = { readonly sessionId?: string } & Record<string, unknown>
/** The state store of the bundle's reader, as its entries inject it. */
interface ReaderStore { getSnapshot(): { readonly reading?: unknown; readonly sample?: unknown }; subscribe(listener: () => void): () => void }

/** Citer's Host calls for a Topic. */
export interface TopicReadAloudPorts {
  plan(target: ReadAloudTarget, signal: AbortSignal): Promise<ReadAloudPlan>
  synthesize(request: ReadAloudSegment, signal: AbortSignal): AsyncIterable<ReadAloudFrame>
}

const isFunction = (value: unknown): boolean => typeof value === 'function'

/**
 * The bundle's component; inside its Topic with Citer's `useReader` and verbs, elsewhere with the props it received.
 * @param Original - the bundle's component.
 * @param topic - the Topic tab's context.
 * @param face - the bundle's prop names this replaces; a component without all of them shows nothing in a Topic.
 * @param own - Citer's values for those props in one Topic.
 * @returns the shadow's component.
 */
export function topicShadow<T extends { readonly topicId: string }>(Original: ComponentType<Props>, topic: TopicOf<T>,
  face: readonly string[], own: (topicId: string) => Record<string, unknown>): ComponentType<Props> {
  return function TopicReadAloud(props: Props) {
    const view = useContext(topic)
    if (view === null || view.topicId !== props.sessionId) return createElement(Original, props)
    if (!face.every(name => isFunction(props[name]))) return null
    const values = own(view.topicId), replaced: Record<string, unknown> = {}
    for (const name of face) if (name in values) replaced[name] = values[name]
    // Keyed apart from the bundle's own rendering, because the replaced hook calls other hooks.
    return createElement(Original, { ...props, ...replaced, key: 'citer-topic' })
  }
}

/**
 * Shadow the bundle's control and notice while they are registered, for the caller's lifetime.
 * @param slots - the Client plugin's slots service.
 * @param ports - Citer's Host calls.
 * @param topic - the Topic tab's context.
 */
export function registerReadAloud<T extends { readonly topicId: string }>(slots: Context['slots'], ports: TopicReadAloudPorts, topic: TopicOf<T>): void {
  const reader: TopicReader = new TopicReader({
    ...ports,
    createPlayer: () => createPcmPlayer(),
    speaking: (on) => { if (on) claimVoice(reader, () => { reader.stop() }); else releaseVoice(reader) },
  })
  const verbs = new Map<string, Record<string, unknown>>()
  const of = (topicId: string): Record<string, unknown> => {
    let found = verbs.get(topicId)
    if (found === undefined) {
      found = { useReader: reader.use, toggle: (messageId: string) => { reader.toggle({ sessionId: topicId, messageId }) },
        leave: () => { reader.leave(topicId) }, dismissNotice: (seq: number) => { reader.dismissNotice(seq) } }
      verbs.set(topicId, found)
    }
    return found
  }
  let action: SlotEntry | undefined, notice: SlotEntry | undefined, clear: (() => void) | undefined
  const outside = (): void => {
    clear?.()
    clear = undefined
    if (action === undefined || notice === undefined) { reader.dispose(); return }
    const verbsOf = (entry: SlotEntry, ...args: unknown[]) => (entry.inject as (...args: unknown[]) => Record<string, unknown>)(...args)
    // The bundle's reader is one store for every conversation; the session argument only binds its verbs.
    const store = (verbsOf(action, '').hooks as { reader?: ReaderStore } | undefined)?.reader
    if (typeof store?.getSnapshot !== 'function' || typeof store.subscribe !== 'function') return
    const noticeOf = notice
    clear = setOutsideVoice({
      silence() {
        const { reading, sample } = store.getSnapshot()
        const sessionId = (reading as { sessionId?: unknown } | null | undefined)?.sessionId
        if (typeof sessionId === 'string') (verbsOf(noticeOf, sessionId).leave as (() => void) | undefined)?.()
        const settings = (slots as unknown as { entries(slot: string): readonly SlotEntry[] }).entries(SETTINGS).find(entry => entry.options.key === BUNDLE && entry.module === READ_ALOUD_MODULE && shadowable(entry))
        if (sample != null && settings !== undefined) (verbsOf(settings).stopSample as (() => void) | undefined)?.()
      },
      follow: (started) => store.subscribe(() => {
        const { reading, sample } = store.getSnapshot()
        if (reading != null || sample != null) started()
      }),
    })
  }
  shadowEntry(slots, ACTIONS, entry => entry.module === READ_ALOUD_MODULE && entry.options.id === 'read-aloud',
    source => topicShadow(source.component as ComponentType<Props>, topic, ['useReader', 'useReadAloudStatus', 'toggle'], of),
    (source) => { action = source; outside() })
  shadowEntry(slots, OVERLAY, entry => entry.module === READ_ALOUD_MODULE && entry.options.id === 'read-aloud-notice',
    source => topicShadow(source.component as ComponentType<Props>, topic, ['useReader', 'leave', 'dismissNotice'], of),
    (source) => { notice = source; outside() })
}
