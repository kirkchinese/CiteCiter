import type { TopicMessage } from '../../topic.ts';
type Tool = Extract<TopicMessage, {
    role: 'tool';
}>;
/** Reuse keyed React elements for immutable messages. A tool also depends on its ordered children,
 * which may arrive or change independently. Recreate this projector when render inputs change. */
export declare function transcriptRows<Row>(render: (message: TopicMessage, children: readonly Tool[]) => Row): {
    (messages: readonly TopicMessage[], allContext: boolean): Row[];
    page: (messages: readonly TopicMessage[], allContext: boolean, first?: string | null) => {
        rows: Row[];
        hidden: number;
        first: string | null;
        earlier: string | null;
    };
};
export {};
