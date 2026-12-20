import type { TopicMessage } from '../../topic.ts';
/** Progress of the optional learning route. It is switched in the Topic menu; the model owns the plan. */
export declare const LearningRoute: import("react").MemoExoticComponent<({ enabled, messages }: {
    readonly enabled: boolean;
    readonly messages: readonly TopicMessage[];
}) => import("react").JSX.Element | null>;
