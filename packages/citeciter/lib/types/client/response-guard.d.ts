/**
 * Polls return fresh JSON objects even when nothing changed. Compare outside the store's
 * draft proxies, without serializing a second copy of the transcript. A streaming tail,
 * question or board can change without advancing the Topic's metadata timestamp.
 */
export declare function sameWireValue(left: unknown, right: unknown, depth?: number): boolean;
/** Return whether an asynchronous Topic response still belongs to the visible source and request. */
export declare function isCurrentTopicResponse(operationEpoch: number, currentEpoch: number, currentSourceSessionId: string | null, responseSourceSessionId: string, responseSessionId: string, expectedSessionId?: string): boolean;
/** Return whether an idle source may restore its remembered Topic. */
export declare function shouldReopenLastTopic(hasActiveTopic: boolean, phaseIsIdle: boolean, reopenLastTopic: boolean, showingArchived?: boolean, attempted?: boolean, suppressed?: boolean): boolean;
