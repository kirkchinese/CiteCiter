interface PollTarget {
    show(): void;
    hide(): void;
    running(): boolean;
    generation(): number | undefined;
    refreshActive(generation: number): Promise<void>;
    refreshTopics(): Promise<void>;
    fail(error: unknown, generation: number): void;
}
/** All mounted surfaces share one timer or one in-flight read, never both. */
export declare function createCompanionPoll(page: Pick<Document, 'hidden' | 'addEventListener' | 'removeEventListener'> | undefined, target: PollTarget): {
    readonly visible: boolean;
    retainVisible(): () => void;
    dispose(): void;
};
export {};
