import type { CiteCiterResponse, TopicSnapshot } from '../topic.ts';
/**
 * Polls return fresh JSON objects even when nothing changed. Compare outside the store's
 * draft proxies, without serializing a second copy of the transcript. A streaming tail,
 * question or board can change without advancing the Topic's metadata timestamp.
 */
export declare function sameWireValue(left: unknown, right: unknown, depth?: number): boolean;
/** A full read can replace old tool results anywhere, not just append to the transcript. */
export declare function shareHistory(previous: TopicSnapshot | null, next: TopicSnapshot): TopicSnapshot;
/** Apply a durable suffix against the exact displayed base before replacing the ephemeral tail. */
export declare function applyTopicUpdate(previous: TopicSnapshot, update: Extract<CiteCiterResponse, {
    kind: 'topic-update';
}>): TopicSnapshot;
/** Return whether an asynchronous Topic response still belongs to the visible source and request. */
export declare function isCurrentTopicResponse(operationEpoch: number, currentEpoch: number, currentSourceSessionId: string | null, responseSourceSessionId: string, responseSessionId: string, expectedSessionId?: string): boolean;
/** Return whether an idle source may restore its remembered Topic. */
export declare function shouldReopenLastTopic(hasActiveTopic: boolean, phaseIsIdle: boolean, reopenLastTopic: boolean, showingArchived?: boolean, attempted?: boolean, suppressed?: boolean): boolean;
