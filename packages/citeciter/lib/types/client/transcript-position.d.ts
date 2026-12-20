import { type UIEvent } from 'react';
interface ReadingPosition {
    top: number;
    follow: boolean;
    anchor?: string;
    offset?: number;
}
interface TranscriptBinding {
    readonly node: HTMLDivElement;
    readonly reconcile: () => void;
    readonly scroll: () => void;
    readonly dispose: () => void;
}
/** Observe the transcript and its messages: a loaded image can change scrollHeight without resizing the scroll container. */
export declare function bindTranscript(node: HTMLDivElement, read: () => ReadingPosition | undefined, write: (value: ReadingPosition) => void): TranscriptBinding;
/** Keep each Topic's reading position across portal moves, image loading, view changes and close/reopen. Follow new output only while the reader is near the end. */
export declare function useTranscriptPosition(topicId: string, revision: unknown): {
    ref: (node: HTMLDivElement | null) => void;
    onScroll: (event: UIEvent<HTMLDivElement>) => void;
    followLatest: () => void;
    beforePrepend: (trigger: HTMLElement) => void;
};
export {};
