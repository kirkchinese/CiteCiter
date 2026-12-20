import { foldSessionTitle } from '@deepseek-ai/dsh-session-title';
import { foldSourceReads, foldUsage, type TopicLog } from './topic-log.ts';
import type { CiteCiterResponse, TopicSnapshot } from './topic.ts';
type Update = Extract<CiteCiterResponse, {
    kind: 'topic-update';
}>;
interface Facts extends ReturnType<typeof foldSourceReads> {
    title: ReturnType<typeof foldSessionTitle>;
    tokens: ReturnType<typeof foldUsage>;
    submittedAt: number | null;
    length: number;
    last: TopicLog['events'][number] | undefined;
    inherited: number;
    tail: number;
    approvalCalls: ReadonlySet<string>;
    renderKeys: TopicLog['renderKeys'];
    settled: number;
    base: string | undefined;
    revision: string;
}
/** Keep a small cursor per live Session, never an extra copy of the transcript or board. */
export declare class TopicHistory {
    private readonly facts;
    private readonly cursors;
    read(log: TopicLog): Facts;
    /** A missing, skipped or foreign revision always gets an authoritative full snapshot. */
    response(log: TopicLog, state: Update['state'], known?: string): Update | {
        kind: 'topic';
        topic: TopicSnapshot;
    };
    snapshot(log: TopicLog, state: Update['state']): TopicSnapshot;
}
export {};
