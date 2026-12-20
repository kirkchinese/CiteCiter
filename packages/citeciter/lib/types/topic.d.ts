import { z } from 'zod';
/** Durable Citation version used by Observer Topics. v4 adds the EvidenceRef entry discriminator. */
export declare const CITATION_SCHEMA_VERSION: 4;
/** Navigation metadata version. v2 permits source-bound Topics without a selected Citation. */
export declare const TOPIC_METADATA_SCHEMA_VERSION: 2;
/** Scenario applied when neither the creator nor the stored metadata selects one. */
export declare const DEFAULT_TOPIC_SCENARIO: "qa";
/** Host settings namespace mirrored by the browser settings scope. */
export declare const CITECITER_SETTINGS_NAMESPACE: "citeciter";
/** Topic-scoped system prompt section. */
export declare const TUTOR_SECTION_NAME: "@kirkchinese/dsh-citeciter:tutor";
/** User preferences applied to new Topics, source reads and the browser panel. */
export declare const citeCiterSettingsSchema: z.ZodObject<{
    includeSourceReasoning: z.ZodBoolean;
    panelWidthPercent: z.ZodNumber;
    standalonePanel: z.ZodOptional<z.ZodBoolean>;
    showPet: z.ZodOptional<z.ZodBoolean>;
    reopenLastTopic: z.ZodBoolean;
    tutorPrompt: z.ZodOptional<z.ZodString>;
    followupQuestions: z.ZodOptional<z.ZodBoolean>;
    shortcutOpenPanel: z.ZodOptional<z.ZodString>;
    boardAnimations: z.ZodOptional<z.ZodBoolean>;
    activeRecall: z.ZodOptional<z.ZodBoolean>;
    updateNotifications: z.ZodOptional<z.ZodBoolean>;
    selectionToolbar: z.ZodOptional<z.ZodBoolean>;
    actionDelivery: z.ZodOptional<z.ZodEnum<{
        send: "send";
        draft: "draft";
    }>>;
    wheelEnabled: z.ZodOptional<z.ZodBoolean>;
    wheelSlots: z.ZodOptional<z.ZodArray<z.ZodNullable<z.ZodObject<{
        label: z.ZodString;
        prompt: z.ZodString;
        ask: z.ZodBoolean;
        presentation: z.ZodEnum<{
            side: "side";
            floating: "floating";
        }>;
        target: z.ZodOptional<z.ZodEnum<{
            current: "current";
            new: "new";
        }>>;
    }, z.core.$strip>>>>;
    wheelTrigger: z.ZodOptional<z.ZodEnum<{
        "right-button": "right-button";
        Alt: "Alt";
        Control: "Control";
        Shift: "Shift";
        Meta: "Meta";
    }>>;
    defaultCiterModel: z.ZodOptional<z.ZodNullable<z.ZodObject<{
        provider: z.ZodString;
        model: z.ZodString;
    }, z.core.$strict>>>;
    defaultPermission: z.ZodOptional<z.ZodEnum<{
        "read-only": "read-only";
        "workspace-write": "workspace-write";
        "danger-full-access": "danger-full-access";
    }>>;
    learningRoute: z.ZodOptional<z.ZodBoolean>;
    autoReadSource: z.ZodOptional<z.ZodBoolean>;
    workspaceChanges: z.ZodOptional<z.ZodEnum<{
        off: "off";
        summary: "summary";
        diff: "diff";
    }>>;
    teacherMode: z.ZodOptional<z.ZodBoolean>;
    teacherModel: z.ZodOptional<z.ZodNullable<z.ZodObject<{
        provider: z.ZodString;
        model: z.ZodString;
    }, z.core.$strict>>>;
}, z.core.$strict>;
export type CiteCiterSettings = z.infer<typeof citeCiterSettingsSchema>;
/** Settings used before an optional DSH settings provider becomes available. */
export declare const DEFAULT_CITECITER_SETTINGS: CiteCiterSettings;
/**
 * Read persisted settings field by field. Keys written by other versions are
 * ignored, and an invalid value falls back to its default without discarding the rest.
 * @param raw - settings value from the Host configuration.
 * @returns complete settings for this version.
 */
export declare function readCiteCiterSettings(raw: unknown): CiteCiterSettings;
/** Browser-visible selection resolved by the Host against one committed model call. */
export declare const citationSelectionClaimSchema: z.ZodObject<{
    sourceSessionId: z.ZodString;
    anchorSeq: z.ZodNumber;
    displayText: z.ZodString;
    sourceHintText: z.ZodOptional<z.ZodString>;
    prefixText: z.ZodString;
    suffixText: z.ZodString;
}, z.core.$strict>;
export type CitationSelectionClaim = z.infer<typeof citationSelectionClaimSchema>;
/** Host-verifiable Markdown evidence plus the browser-visible quote used by the UI. */
export declare const citationDraftSchema: z.ZodObject<{
    sourceSessionId: z.ZodString;
    anchorSeq: z.ZodNumber;
    startOffset: z.ZodNumber;
    endOffset: z.ZodNumber;
    sourceText: z.ZodString;
    displayText: z.ZodString;
    prefixText: z.ZodString;
    suffixText: z.ZodString;
    selectionFingerprint: z.ZodString;
}, z.core.$strict>;
/** Host-resolved assistant-message Citation before it becomes a durable record. */
export type CitationDraft = z.infer<typeof citationDraftSchema>;
/**
 * Evidence anchor discriminator for one durable Citation. `anchorSeq` mirrors
 * the record-level coordinate; the canonical schema enforces equality.
 */
export declare const citationEntrySchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    kind: z.ZodLiteral<"assistant-message">;
    anchorSeq: z.ZodNumber;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"tool-result">;
    anchorSeq: z.ZodNumber;
    callId: z.ZodString;
    toolName: z.ZodString;
    projection: z.ZodEnum<{
        diff: "diff";
        "result-text": "result-text";
        terminal: "terminal";
    }>;
    fileIndex: z.ZodOptional<z.ZodNumber>;
    side: z.ZodOptional<z.ZodEnum<{
        new: "new";
        old: "old";
    }>>;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"document-range">;
    documentId: z.ZodString;
    startOffset: z.ZodNumber;
    endOffset: z.ZodNumber;
}, z.core.$strict>], "kind">;
/** One anchor kind plus the tool-result coordinates that identify the evidence. */
export type CitationEntry = z.infer<typeof citationEntrySchema>;
/** Canonical v4 Citation: the shared text projection plus one EvidenceRef entry. */
export declare const citationRecordSchema: z.ZodObject<{
    entry: z.ZodDiscriminatedUnion<[z.ZodObject<{
        kind: z.ZodLiteral<"assistant-message">;
        anchorSeq: z.ZodNumber;
    }, z.core.$strict>, z.ZodObject<{
        kind: z.ZodLiteral<"tool-result">;
        anchorSeq: z.ZodNumber;
        callId: z.ZodString;
        toolName: z.ZodString;
        projection: z.ZodEnum<{
            diff: "diff";
            "result-text": "result-text";
            terminal: "terminal";
        }>;
        fileIndex: z.ZodOptional<z.ZodNumber>;
        side: z.ZodOptional<z.ZodEnum<{
            new: "new";
            old: "old";
        }>>;
    }, z.core.$strict>, z.ZodObject<{
        kind: z.ZodLiteral<"document-range">;
        documentId: z.ZodString;
        startOffset: z.ZodNumber;
        endOffset: z.ZodNumber;
    }, z.core.$strict>], "kind">;
    selectionFingerprint: z.ZodString;
    createdAt: z.ZodNumber;
    sourceSessionId: z.ZodString;
    anchorSeq: z.ZodNumber;
    startOffset: z.ZodNumber;
    endOffset: z.ZodNumber;
    sourceText: z.ZodString;
    displayText: z.ZodString;
    prefixText: z.ZodString;
    suffixText: z.ZodString;
    schemaVersion: z.ZodLiteral<4>;
}, z.core.$strict>;
/** Immutable EvidenceRef identity owned by one Topic. */
export type CitationRecord = z.infer<typeof citationRecordSchema>;
/** Verified evidence fields before the durable record adds version, time, and fingerprint. */
export type CitationEvidence = Omit<CitationRecord, 'schemaVersion' | 'createdAt' | 'selectionFingerprint'>;
/** On-disk Citation written by v3 (no entry) or v4. */
declare const citationRecordFileSchema: z.ZodObject<{
    entry: z.ZodOptional<z.ZodDiscriminatedUnion<[z.ZodObject<{
        kind: z.ZodLiteral<"assistant-message">;
        anchorSeq: z.ZodNumber;
    }, z.core.$strict>, z.ZodObject<{
        kind: z.ZodLiteral<"tool-result">;
        anchorSeq: z.ZodNumber;
        callId: z.ZodString;
        toolName: z.ZodString;
        projection: z.ZodEnum<{
            diff: "diff";
            "result-text": "result-text";
            terminal: "terminal";
        }>;
        fileIndex: z.ZodOptional<z.ZodNumber>;
        side: z.ZodOptional<z.ZodEnum<{
            new: "new";
            old: "old";
        }>>;
    }, z.core.$strict>, z.ZodObject<{
        kind: z.ZodLiteral<"document-range">;
        documentId: z.ZodString;
        startOffset: z.ZodNumber;
        endOffset: z.ZodNumber;
    }, z.core.$strict>], "kind">>;
    selectionFingerprint: z.ZodString;
    createdAt: z.ZodNumber;
    sourceSessionId: z.ZodString;
    anchorSeq: z.ZodNumber;
    startOffset: z.ZodNumber;
    endOffset: z.ZodNumber;
    sourceText: z.ZodString;
    displayText: z.ZodString;
    prefixText: z.ZodString;
    suffixText: z.ZodString;
    schemaVersion: z.ZodUnion<readonly [z.ZodLiteral<3>, z.ZodLiteral<4>]>;
}, z.core.$strict>;
type CitationRecordFile = z.infer<typeof citationRecordFileSchema>;
/**
 * Normalize one durable Citation file record to canonical v4.
 * @param raw - parsed v3 or v4 file record.
 * @returns canonical v4 record; v3 synthesizes its assistant-message entry.
 */
export declare function normalizeCitationRecord(raw: CitationRecordFile): CitationRecord;
/**
 * Parse a durable Citation written by v3 or v4.
 * @param raw - stored Citation value.
 * @returns canonical v4 CitationRecord.
 */
export declare function parseCitationRecord(raw: unknown): CitationRecord;
export declare const modelConfigSchema: z.ZodObject<{
    provider: z.ZodString;
    model: z.ZodString;
    reasoningEffort: z.ZodOptional<z.ZodString>;
    temperature: z.ZodOptional<z.ZodNumber>;
    maxTokens: z.ZodOptional<z.ZodNumber>;
    stop: z.ZodOptional<z.ZodArray<z.ZodString>>;
}, z.core.$strict>;
export type TopicModelConfig = z.infer<typeof modelConfigSchema>;
/** Canonical Topic metadata committed by the current runtime. */
export declare const topicMetadataSchema: z.ZodObject<{
    citation: z.ZodNullable<z.ZodObject<{
        entry: z.ZodDiscriminatedUnion<[z.ZodObject<{
            kind: z.ZodLiteral<"assistant-message">;
            anchorSeq: z.ZodNumber;
        }, z.core.$strict>, z.ZodObject<{
            kind: z.ZodLiteral<"tool-result">;
            anchorSeq: z.ZodNumber;
            callId: z.ZodString;
            toolName: z.ZodString;
            projection: z.ZodEnum<{
                diff: "diff";
                "result-text": "result-text";
                terminal: "terminal";
            }>;
            fileIndex: z.ZodOptional<z.ZodNumber>;
            side: z.ZodOptional<z.ZodEnum<{
                new: "new";
                old: "old";
            }>>;
        }, z.core.$strict>, z.ZodObject<{
            kind: z.ZodLiteral<"document-range">;
            documentId: z.ZodString;
            startOffset: z.ZodNumber;
            endOffset: z.ZodNumber;
        }, z.core.$strict>], "kind">;
        selectionFingerprint: z.ZodString;
        createdAt: z.ZodNumber;
        sourceSessionId: z.ZodString;
        anchorSeq: z.ZodNumber;
        startOffset: z.ZodNumber;
        endOffset: z.ZodNumber;
        sourceText: z.ZodString;
        displayText: z.ZodString;
        prefixText: z.ZodString;
        suffixText: z.ZodString;
        schemaVersion: z.ZodLiteral<4>;
    }, z.core.$strict>>;
    scenario: z.ZodEnum<{
        read: "read";
        qa: "qa";
        present: "present";
        investigate: "investigate";
    }>;
    documentId: z.ZodNullable<z.ZodString>;
    modelSelectionRequired: z.ZodOptional<z.ZodBoolean>;
    hosted: z.ZodOptional<z.ZodBoolean>;
    storage: z.ZodOptional<z.ZodLiteral<"source">>;
    topicId: z.ZodNumber;
    createRequestId: z.ZodOptional<z.ZodString>;
    sessionId: z.ZodString;
    sourceSessionId: z.ZodString;
    sourceCwd: z.ZodString;
    mode: z.ZodEnum<{
        observer: "observer";
        "exact-fork": "exact-fork";
    }>;
    modelConfig: z.ZodObject<{
        provider: z.ZodString;
        model: z.ZodString;
        reasoningEffort: z.ZodOptional<z.ZodString>;
        temperature: z.ZodOptional<z.ZodNumber>;
        maxTokens: z.ZodOptional<z.ZodNumber>;
        stop: z.ZodOptional<z.ZodArray<z.ZodString>>;
    }, z.core.$strict>;
    forkThroughSeq: z.ZodNullable<z.ZodNumber>;
    temporaryTitle: z.ZodString;
    cachedTitle: z.ZodNullable<z.ZodString>;
    cachedTitleSource: z.ZodNullable<z.ZodEnum<{
        provider: "provider";
        fallback: "fallback";
        user: "user";
    }>>;
    cachedTitleEventSeq: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
    createdAt: z.ZodNumber;
    updatedAt: z.ZodNumber;
    archivedAt: z.ZodNullable<z.ZodNumber>;
    sourceAvailable: z.ZodBoolean;
    observedThroughSeq: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
    schemaVersion: z.ZodLiteral<2>;
}, z.core.$strict>;
/** Small navigation record stored outside the standard Topic Session log. */
export type TopicMetadata = z.infer<typeof topicMetadataSchema>;
/**
 * Parse one on-disk Topic metadata record, normalizing legacy v3 Citations and
 * missing scenario/document fields to their current defaults.
 * @param raw - stored metadata value.
 * @returns canonical TopicMetadata.
 */
export declare function parseTopicMetadataFile(raw: unknown): TopicMetadata;
/**
 * The title a Topic shows. DSH's fallback title repeats the first prompt, which for a Topic
 * is Citer's action instructions, so the excerpt or question it started from stays until a
 * provider or the user names the Topic.
 * @param metadata - the Topic's cached and temporary titles.
 * @returns the display title and whether a real title is still pending.
 */
export declare function topicDisplayTitle(metadata: Pick<TopicMetadata, 'temporaryTitle' | 'cachedTitle' | 'cachedTitleSource'>): {
    readonly title: string;
    readonly pending: boolean;
};
export declare const permissionSchema: z.ZodEnum<{
    "read-only": "read-only";
    "workspace-write": "workspace-write";
    "danger-full-access": "danger-full-access";
}>;
export declare const topicSummarySchema: z.ZodObject<{
    modelSelectionRequired: z.ZodOptional<z.ZodBoolean>;
    permission: z.ZodOptional<z.ZodEnum<{
        "read-only": "read-only";
        "workspace-write": "workspace-write";
        "danger-full-access": "danger-full-access";
    }>>;
    topicId: z.ZodNumber;
    sessionId: z.ZodString;
    sourceSessionId: z.ZodString;
    documentId: z.ZodNullable<z.ZodString>;
    citation: z.ZodNullable<z.ZodObject<{
        entry: z.ZodDiscriminatedUnion<[z.ZodObject<{
            kind: z.ZodLiteral<"assistant-message">;
            anchorSeq: z.ZodNumber;
        }, z.core.$strict>, z.ZodObject<{
            kind: z.ZodLiteral<"tool-result">;
            anchorSeq: z.ZodNumber;
            callId: z.ZodString;
            toolName: z.ZodString;
            projection: z.ZodEnum<{
                diff: "diff";
                "result-text": "result-text";
                terminal: "terminal";
            }>;
            fileIndex: z.ZodOptional<z.ZodNumber>;
            side: z.ZodOptional<z.ZodEnum<{
                new: "new";
                old: "old";
            }>>;
        }, z.core.$strict>, z.ZodObject<{
            kind: z.ZodLiteral<"document-range">;
            documentId: z.ZodString;
            startOffset: z.ZodNumber;
            endOffset: z.ZodNumber;
        }, z.core.$strict>], "kind">;
        selectionFingerprint: z.ZodString;
        createdAt: z.ZodNumber;
        sourceSessionId: z.ZodString;
        anchorSeq: z.ZodNumber;
        startOffset: z.ZodNumber;
        endOffset: z.ZodNumber;
        sourceText: z.ZodString;
        displayText: z.ZodString;
        prefixText: z.ZodString;
        suffixText: z.ZodString;
        schemaVersion: z.ZodLiteral<4>;
    }, z.core.$strict>>;
    title: z.ZodString;
    titlePending: z.ZodBoolean;
    createdAt: z.ZodNumber;
    updatedAt: z.ZodNumber;
    archived: z.ZodBoolean;
    running: z.ZodBoolean;
    sourceAvailable: z.ZodBoolean;
    observedThroughSeq: z.ZodNullable<z.ZodNumber>;
    modelConfig: z.ZodObject<{
        provider: z.ZodString;
        model: z.ZodString;
        reasoningEffort: z.ZodOptional<z.ZodString>;
        temperature: z.ZodOptional<z.ZodNumber>;
        maxTokens: z.ZodOptional<z.ZodNumber>;
        stop: z.ZodOptional<z.ZodArray<z.ZodString>>;
    }, z.core.$strict>;
}, z.core.$strict>;
export type TopicSummary = z.infer<typeof topicSummarySchema>;
export declare const topicMessageSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    role: z.ZodLiteral<"user">;
    questionReply: z.ZodOptional<z.ZodObject<{
        callId: z.ZodString;
        items: z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            question: z.ZodString;
            header: z.ZodOptional<z.ZodString>;
            values: z.ZodArray<z.ZodString>;
        }, z.core.$strict>>;
    }, z.core.$strict>>;
    attachments: z.ZodOptional<z.ZodArray<z.ZodObject<{
        kind: z.ZodEnum<{
            file: "file";
            image: "image";
        }>;
        id: z.ZodString;
        name: z.ZodString;
    }, z.core.$strict>>>;
    text: z.ZodString;
    id: z.ZodString;
    seq: z.ZodNumber;
}, z.core.$strict>, z.ZodObject<{
    role: z.ZodLiteral<"assistant">;
    renderKey: z.ZodOptional<z.ZodString>;
    attachments: z.ZodOptional<z.ZodArray<z.ZodObject<{
        kind: z.ZodEnum<{
            file: "file";
            image: "image";
        }>;
        id: z.ZodString;
        name: z.ZodString;
    }, z.core.$strict>>>;
    text: z.ZodString;
    reasoning: z.ZodNullable<z.ZodString>;
    streaming: z.ZodBoolean;
    id: z.ZodString;
    seq: z.ZodNumber;
}, z.core.$strict>, z.ZodObject<{
    role: z.ZodLiteral<"context">;
    label: z.ZodString;
    contextRole: z.ZodOptional<z.ZodEnum<{
        inject: "inject";
        recall: "recall";
    }>>;
    producer: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    summary: z.ZodOptional<z.ZodString>;
    text: z.ZodString;
    id: z.ZodString;
    seq: z.ZodNumber;
}, z.core.$strict>, z.ZodObject<{
    role: z.ZodLiteral<"tool">;
    questionReply: z.ZodOptional<z.ZodObject<{
        callId: z.ZodString;
        items: z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            question: z.ZodString;
            header: z.ZodOptional<z.ZodString>;
            values: z.ZodArray<z.ZodString>;
        }, z.core.$strict>>;
    }, z.core.$strict>>;
    attachments: z.ZodOptional<z.ZodArray<z.ZodObject<{
        kind: z.ZodEnum<{
            file: "file";
            image: "image";
        }>;
        id: z.ZodString;
        name: z.ZodString;
    }, z.core.$strict>>>;
    name: z.ZodString;
    arguments: z.ZodString;
    result: z.ZodNullable<z.ZodString>;
    meta: z.ZodOptional<z.ZodUnknown>;
    parentCallId: z.ZodOptional<z.ZodString>;
    isError: z.ZodBoolean;
    errorCode: z.ZodOptional<z.ZodEnum<{
        ASK_CANCELLED: "ASK_CANCELLED";
        ASK_ABORTED: "ASK_ABORTED";
    }>>;
    approvalOutcome: z.ZodOptional<z.ZodLiteral<"rejected">>;
    interruptionOutcome: z.ZodOptional<z.ZodLiteral<"interrupted">>;
    running: z.ZodBoolean;
    id: z.ZodString;
    seq: z.ZodNumber;
}, z.core.$strict>, z.ZodObject<{
    role: z.ZodLiteral<"error">;
    turn: z.ZodOptional<z.ZodNumber>;
    text: z.ZodString;
    code: z.ZodOptional<z.ZodString>;
    bodyRetained: z.ZodBoolean;
    attempt: z.ZodNumber;
    status: z.ZodEnum<{
        failed: "failed";
        stopped: "stopped";
    }>;
    id: z.ZodString;
    seq: z.ZodNumber;
}, z.core.$strict>, z.ZodObject<{
    role: z.ZodLiteral<"retry">;
    turn: z.ZodNumber;
    step: z.ZodNumber;
    retry: z.ZodNumber;
    maxRetries: z.ZodOptional<z.ZodNumber>;
    delayMs: z.ZodNumber;
    state: z.ZodEnum<{
        scheduled: "scheduled";
        started: "started";
        cancelled: "cancelled";
    }>;
    failure: z.ZodString;
    code: z.ZodOptional<z.ZodString>;
    id: z.ZodString;
    seq: z.ZodNumber;
}, z.core.$strict>], "role">;
export type TopicMessage = z.infer<typeof topicMessageSchema>;
export declare const questionOptionSchema: z.ZodObject<{
    label: z.ZodString;
    description: z.ZodOptional<z.ZodString>;
}, z.core.$strict>;
export declare const questionItemSchema: z.ZodObject<{
    id: z.ZodString;
    question: z.ZodString;
    header: z.ZodOptional<z.ZodString>;
    detail: z.ZodOptional<z.ZodString>;
    options: z.ZodOptional<z.ZodArray<z.ZodObject<{
        label: z.ZodString;
        description: z.ZodOptional<z.ZodString>;
    }, z.core.$strict>>>;
    multiSelect: z.ZodOptional<z.ZodBoolean>;
}, z.core.$strict>;
export declare const questionAnswerSchema: z.ZodObject<{
    answers: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        selected: z.ZodArray<z.ZodString>;
        custom: z.ZodOptional<z.ZodString>;
    }, z.core.$strict>>;
}, z.core.$strict>;
export type QuestionAnswer = z.infer<typeof questionAnswerSchema>;
export declare const pendingQuestionSchema: z.ZodObject<{
    key: z.ZodString;
    questions: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        question: z.ZodString;
        header: z.ZodOptional<z.ZodString>;
        detail: z.ZodOptional<z.ZodString>;
        options: z.ZodOptional<z.ZodArray<z.ZodObject<{
            label: z.ZodString;
            description: z.ZodOptional<z.ZodString>;
        }, z.core.$strict>>>;
        multiSelect: z.ZodOptional<z.ZodBoolean>;
    }, z.core.$strict>>;
    state: z.ZodOptional<z.ZodEnum<{
        open: "open";
        continued: "continued";
    }>>;
    callId: z.ZodOptional<z.ZodString>;
    timed: z.ZodOptional<z.ZodBoolean>;
    blocking: z.ZodOptional<z.ZodBoolean>;
}, z.core.$strict>;
export type PendingQuestion = z.infer<typeof pendingQuestionSchema>;
/** Topic-owned usage totals; context occupancy refers to the latest reported request. */
export declare const topicUsageSchema: z.ZodObject<{
    inputTokens: z.ZodNumber;
    outputTokens: z.ZodNumber;
    cachedInputTokens: z.ZodNumber;
    lastContextTokens: z.ZodOptional<z.ZodNumber>;
    contextWindow: z.ZodOptional<z.ZodNumber>;
}, z.core.$strict>;
export type TopicUsage = z.infer<typeof topicUsageSchema>;
export declare const topicSnapshotSchema: z.ZodObject<{
    captureId: z.ZodOptional<z.ZodString>;
    documentTitle: z.ZodOptional<z.ZodString>;
    documentLine: z.ZodOptional<z.ZodNumber>;
    topic: z.ZodObject<{
        modelSelectionRequired: z.ZodOptional<z.ZodBoolean>;
        permission: z.ZodOptional<z.ZodEnum<{
            "read-only": "read-only";
            "workspace-write": "workspace-write";
            "danger-full-access": "danger-full-access";
        }>>;
        topicId: z.ZodNumber;
        sessionId: z.ZodString;
        sourceSessionId: z.ZodString;
        documentId: z.ZodNullable<z.ZodString>;
        citation: z.ZodNullable<z.ZodObject<{
            entry: z.ZodDiscriminatedUnion<[z.ZodObject<{
                kind: z.ZodLiteral<"assistant-message">;
                anchorSeq: z.ZodNumber;
            }, z.core.$strict>, z.ZodObject<{
                kind: z.ZodLiteral<"tool-result">;
                anchorSeq: z.ZodNumber;
                callId: z.ZodString;
                toolName: z.ZodString;
                projection: z.ZodEnum<{
                    diff: "diff";
                    "result-text": "result-text";
                    terminal: "terminal";
                }>;
                fileIndex: z.ZodOptional<z.ZodNumber>;
                side: z.ZodOptional<z.ZodEnum<{
                    new: "new";
                    old: "old";
                }>>;
            }, z.core.$strict>, z.ZodObject<{
                kind: z.ZodLiteral<"document-range">;
                documentId: z.ZodString;
                startOffset: z.ZodNumber;
                endOffset: z.ZodNumber;
            }, z.core.$strict>], "kind">;
            selectionFingerprint: z.ZodString;
            createdAt: z.ZodNumber;
            sourceSessionId: z.ZodString;
            anchorSeq: z.ZodNumber;
            startOffset: z.ZodNumber;
            endOffset: z.ZodNumber;
            sourceText: z.ZodString;
            displayText: z.ZodString;
            prefixText: z.ZodString;
            suffixText: z.ZodString;
            schemaVersion: z.ZodLiteral<4>;
        }, z.core.$strict>>;
        title: z.ZodString;
        titlePending: z.ZodBoolean;
        createdAt: z.ZodNumber;
        updatedAt: z.ZodNumber;
        archived: z.ZodBoolean;
        running: z.ZodBoolean;
        sourceAvailable: z.ZodBoolean;
        observedThroughSeq: z.ZodNullable<z.ZodNumber>;
        modelConfig: z.ZodObject<{
            provider: z.ZodString;
            model: z.ZodString;
            reasoningEffort: z.ZodOptional<z.ZodString>;
            temperature: z.ZodOptional<z.ZodNumber>;
            maxTokens: z.ZodOptional<z.ZodNumber>;
            stop: z.ZodOptional<z.ZodArray<z.ZodString>>;
        }, z.core.$strict>;
    }, z.core.$strict>;
    pendingQuestion: z.ZodNullable<z.ZodObject<{
        key: z.ZodString;
        questions: z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            question: z.ZodString;
            header: z.ZodOptional<z.ZodString>;
            detail: z.ZodOptional<z.ZodString>;
            options: z.ZodOptional<z.ZodArray<z.ZodObject<{
                label: z.ZodString;
                description: z.ZodOptional<z.ZodString>;
            }, z.core.$strict>>>;
            multiSelect: z.ZodOptional<z.ZodBoolean>;
        }, z.core.$strict>>;
        state: z.ZodOptional<z.ZodEnum<{
            open: "open";
            continued: "continued";
        }>>;
        callId: z.ZodOptional<z.ZodString>;
        timed: z.ZodOptional<z.ZodBoolean>;
        blocking: z.ZodOptional<z.ZodBoolean>;
    }, z.core.$strict>>;
    pendingQuestions: z.ZodOptional<z.ZodArray<z.ZodObject<{
        key: z.ZodString;
        questions: z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            question: z.ZodString;
            header: z.ZodOptional<z.ZodString>;
            detail: z.ZodOptional<z.ZodString>;
            options: z.ZodOptional<z.ZodArray<z.ZodObject<{
                label: z.ZodString;
                description: z.ZodOptional<z.ZodString>;
            }, z.core.$strict>>>;
            multiSelect: z.ZodOptional<z.ZodBoolean>;
        }, z.core.$strict>>;
        state: z.ZodOptional<z.ZodEnum<{
            open: "open";
            continued: "continued";
        }>>;
        callId: z.ZodOptional<z.ZodString>;
        timed: z.ZodOptional<z.ZodBoolean>;
        blocking: z.ZodOptional<z.ZodBoolean>;
    }, z.core.$strict>>>;
    historyRevision: z.ZodOptional<z.ZodUUID>;
    usage: z.ZodOptional<z.ZodObject<{
        inputTokens: z.ZodNumber;
        outputTokens: z.ZodNumber;
        cachedInputTokens: z.ZodNumber;
        lastContextTokens: z.ZodOptional<z.ZodNumber>;
        contextWindow: z.ZodOptional<z.ZodNumber>;
    }, z.core.$strict>>;
    messages: z.ZodArray<z.ZodDiscriminatedUnion<[z.ZodObject<{
        role: z.ZodLiteral<"user">;
        questionReply: z.ZodOptional<z.ZodObject<{
            callId: z.ZodString;
            items: z.ZodArray<z.ZodObject<{
                id: z.ZodString;
                question: z.ZodString;
                header: z.ZodOptional<z.ZodString>;
                values: z.ZodArray<z.ZodString>;
            }, z.core.$strict>>;
        }, z.core.$strict>>;
        attachments: z.ZodOptional<z.ZodArray<z.ZodObject<{
            kind: z.ZodEnum<{
                file: "file";
                image: "image";
            }>;
            id: z.ZodString;
            name: z.ZodString;
        }, z.core.$strict>>>;
        text: z.ZodString;
        id: z.ZodString;
        seq: z.ZodNumber;
    }, z.core.$strict>, z.ZodObject<{
        role: z.ZodLiteral<"assistant">;
        renderKey: z.ZodOptional<z.ZodString>;
        attachments: z.ZodOptional<z.ZodArray<z.ZodObject<{
            kind: z.ZodEnum<{
                file: "file";
                image: "image";
            }>;
            id: z.ZodString;
            name: z.ZodString;
        }, z.core.$strict>>>;
        text: z.ZodString;
        reasoning: z.ZodNullable<z.ZodString>;
        streaming: z.ZodBoolean;
        id: z.ZodString;
        seq: z.ZodNumber;
    }, z.core.$strict>, z.ZodObject<{
        role: z.ZodLiteral<"context">;
        label: z.ZodString;
        contextRole: z.ZodOptional<z.ZodEnum<{
            inject: "inject";
            recall: "recall";
        }>>;
        producer: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        summary: z.ZodOptional<z.ZodString>;
        text: z.ZodString;
        id: z.ZodString;
        seq: z.ZodNumber;
    }, z.core.$strict>, z.ZodObject<{
        role: z.ZodLiteral<"tool">;
        questionReply: z.ZodOptional<z.ZodObject<{
            callId: z.ZodString;
            items: z.ZodArray<z.ZodObject<{
                id: z.ZodString;
                question: z.ZodString;
                header: z.ZodOptional<z.ZodString>;
                values: z.ZodArray<z.ZodString>;
            }, z.core.$strict>>;
        }, z.core.$strict>>;
        attachments: z.ZodOptional<z.ZodArray<z.ZodObject<{
            kind: z.ZodEnum<{
                file: "file";
                image: "image";
            }>;
            id: z.ZodString;
            name: z.ZodString;
        }, z.core.$strict>>>;
        name: z.ZodString;
        arguments: z.ZodString;
        result: z.ZodNullable<z.ZodString>;
        meta: z.ZodOptional<z.ZodUnknown>;
        parentCallId: z.ZodOptional<z.ZodString>;
        isError: z.ZodBoolean;
        errorCode: z.ZodOptional<z.ZodEnum<{
            ASK_CANCELLED: "ASK_CANCELLED";
            ASK_ABORTED: "ASK_ABORTED";
        }>>;
        approvalOutcome: z.ZodOptional<z.ZodLiteral<"rejected">>;
        interruptionOutcome: z.ZodOptional<z.ZodLiteral<"interrupted">>;
        running: z.ZodBoolean;
        id: z.ZodString;
        seq: z.ZodNumber;
    }, z.core.$strict>, z.ZodObject<{
        role: z.ZodLiteral<"error">;
        turn: z.ZodOptional<z.ZodNumber>;
        text: z.ZodString;
        code: z.ZodOptional<z.ZodString>;
        bodyRetained: z.ZodBoolean;
        attempt: z.ZodNumber;
        status: z.ZodEnum<{
            failed: "failed";
            stopped: "stopped";
        }>;
        id: z.ZodString;
        seq: z.ZodNumber;
    }, z.core.$strict>, z.ZodObject<{
        role: z.ZodLiteral<"retry">;
        turn: z.ZodNumber;
        step: z.ZodNumber;
        retry: z.ZodNumber;
        maxRetries: z.ZodOptional<z.ZodNumber>;
        delayMs: z.ZodNumber;
        state: z.ZodEnum<{
            scheduled: "scheduled";
            started: "started";
            cancelled: "cancelled";
        }>;
        failure: z.ZodString;
        code: z.ZodOptional<z.ZodString>;
        id: z.ZodString;
        seq: z.ZodNumber;
    }, z.core.$strict>], "role">>;
    error: z.ZodNullable<z.ZodString>;
    board: z.ZodOptional<z.ZodObject<{
        version: z.ZodLiteral<4>;
        revision: z.ZodNumber;
        elements: z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            kind: z.ZodEnum<{
                text: "text";
                image: "image";
                markdown: "markdown";
                math: "math";
                svg: "svg";
                html: "html";
                table: "table";
            }>;
            content: z.ZodString;
            x: z.ZodNumber;
            y: z.ZodNumber;
            w: z.ZodNumber;
            h: z.ZodNumber;
            style: z.ZodObject<{
                color: z.ZodOptional<z.ZodString>;
                fontSize: z.ZodOptional<z.ZodString>;
            }, z.core.$strict>;
            focused: z.ZodBoolean;
            animation: z.ZodOptional<z.ZodObject<{
                name: z.ZodEnum<{
                    highlight: "highlight";
                    "fade-in": "fade-in";
                    "slide-in": "slide-in";
                    pulse: "pulse";
                }>;
                durationMs: z.ZodNumber;
                iterations: z.ZodNumber;
                run: z.ZodNumber;
            }, z.core.$strict>>;
        }, z.core.$strict>>;
        invalid: z.ZodNumber;
        timeline: z.ZodOptional<z.ZodNullable<z.ZodObject<{
            id: z.ZodString;
            spec: z.ZodObject<{
                durationMs: z.ZodNumber;
                loop: z.ZodOptional<z.ZodBoolean>;
                beats: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    atMs: z.ZodNumber;
                    caption: z.ZodString;
                }, z.core.$strict>>>;
                tracks: z.ZodArray<z.ZodObject<{
                    target: z.ZodString;
                    verb: z.ZodEnum<{
                        appear: "appear";
                        disappear: "disappear";
                        move: "move";
                        scale: "scale";
                        rotate: "rotate";
                        highlight: "highlight";
                        reveal: "reveal";
                        follow: "follow";
                        keyframes: "keyframes";
                        parametric: "parametric";
                    }>;
                    startMs: z.ZodOptional<z.ZodNumber>;
                    endMs: z.ZodOptional<z.ZodNumber>;
                    easing: z.ZodOptional<z.ZodEnum<{
                        linear: "linear";
                        "ease-in": "ease-in";
                        "ease-out": "ease-out";
                        "ease-in-out": "ease-in-out";
                    }>>;
                    to: z.ZodOptional<z.ZodObject<{
                        x: z.ZodNumber;
                        y: z.ZodNumber;
                    }, z.core.$strict>>;
                    scale: z.ZodOptional<z.ZodNumber>;
                    degrees: z.ZodOptional<z.ZodNumber>;
                    direction: z.ZodOptional<z.ZodEnum<{
                        left: "left";
                        right: "right";
                        up: "up";
                        down: "down";
                    }>>;
                    path: z.ZodOptional<z.ZodString>;
                    orient: z.ZodOptional<z.ZodBoolean>;
                    frames: z.ZodOptional<z.ZodArray<z.ZodObject<{
                        atMs: z.ZodNumber;
                        x: z.ZodOptional<z.ZodNumber>;
                        y: z.ZodOptional<z.ZodNumber>;
                        opacity: z.ZodOptional<z.ZodNumber>;
                        scale: z.ZodOptional<z.ZodNumber>;
                        rotate: z.ZodOptional<z.ZodNumber>;
                    }, z.core.$strict>>>;
                    x: z.ZodOptional<z.ZodString>;
                    y: z.ZodOptional<z.ZodString>;
                    t: z.ZodOptional<z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>>;
                }, z.core.$strict>>;
            }, z.core.$strict>;
        }, z.core.$strict>>>;
    }, z.core.$strict>>;
}, z.core.$strict>;
export type TopicSnapshot = z.infer<typeof topicSnapshotSchema>;
export declare const modelOptionSchema: z.ZodObject<{
    id: z.ZodString;
    name: z.ZodString;
    description: z.ZodOptional<z.ZodString>;
    reasoningEfforts: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        name: z.ZodString;
    }, z.core.$strict>>;
}, z.core.$strict>;
export declare const providerOptionSchema: z.ZodObject<{
    id: z.ZodString;
    name: z.ZodString;
    models: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        name: z.ZodString;
        description: z.ZodOptional<z.ZodString>;
        reasoningEfforts: z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            name: z.ZodString;
        }, z.core.$strict>>;
    }, z.core.$strict>>;
}, z.core.$strict>;
export type ProviderOption = z.infer<typeof providerOptionSchema>;
/** Tool-result claim of the whole card or a selected part of it; the Host verifies it against the committed `tool/result`. */
export declare const toolEvidenceClaimSchema: z.ZodObject<{
    sourceSessionId: z.ZodString;
    callId: z.ZodString;
    displayText: z.ZodString;
    projection: z.ZodOptional<z.ZodEnum<{
        diff: "diff";
        "result-text": "result-text";
        terminal: "terminal";
    }>>;
}, z.core.$strict>;
/** Browser-submitted claim that anchors one Topic on a committed tool result. */
export type ToolEvidenceClaim = z.infer<typeof toolEvidenceClaimSchema>;
/** Browser-submitted claim that anchors one Topic on a CiteCiter document range. */
export declare const documentEvidenceClaimSchema: z.ZodObject<{
    sourceSessionId: z.ZodString;
    documentId: z.ZodString;
    displayText: z.ZodString;
    prefixText: z.ZodString;
    suffixText: z.ZodString;
    sourceRange: z.ZodOptional<z.ZodObject<{
        start: z.ZodNumber;
        end: z.ZodNumber;
    }, z.core.$strict>>;
}, z.core.$strict>;
/** Browser claim whose offsets the Host re-resolves against the stored document text. */
export type DocumentEvidenceClaim = z.infer<typeof documentEvidenceClaimSchema>;
/** Document format accepted by the CiteCiter private document library. */
export declare const documentFormatSchema: z.ZodEnum<{
    text: "text";
    markdown: "markdown";
}>;
export type DocumentFormat = z.infer<typeof documentFormatSchema>;
/** Document-library metadata exposed to the Reader and document Topics. */
export declare const documentSummarySchema: z.ZodObject<{
    documentId: z.ZodString;
    title: z.ZodString;
    format: z.ZodEnum<{
        text: "text";
        markdown: "markdown";
    }>;
    size: z.ZodNumber;
    importedAt: z.ZodNumber;
}, z.core.$strict>;
export type DocumentSummary = z.infer<typeof documentSummarySchema>;
/** Bounded document content page returned to the Reader. */
export declare const documentContentSchema: z.ZodObject<{
    documentId: z.ZodString;
    title: z.ZodString;
    format: z.ZodEnum<{
        text: "text";
        markdown: "markdown";
    }>;
    content: z.ZodString;
    truncated: z.ZodBoolean;
    page: z.ZodDefault<z.ZodNumber>;
    pageCount: z.ZodDefault<z.ZodNumber>;
}, z.core.$strict>;
export type DocumentContent = z.infer<typeof documentContentSchema>;
/** One strict direct-RPC command for the private CiteCiter runtime. */
export declare const citeCiterRequestSchema: z.ZodUnion<readonly [z.ZodUnion<readonly [z.ZodObject<{
    sourceSessionId: z.ZodString;
    action: z.ZodLiteral<"create">;
    modelRoute: z.ZodOptional<z.ZodObject<{
        provider: z.ZodString;
        model: z.ZodString;
    }, z.core.$strict>>;
    requestId: z.ZodString;
    question: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    selectionClaim: z.ZodObject<{
        sourceSessionId: z.ZodString;
        anchorSeq: z.ZodNumber;
        displayText: z.ZodString;
        sourceHintText: z.ZodOptional<z.ZodString>;
        prefixText: z.ZodString;
        suffixText: z.ZodString;
    }, z.core.$strict>;
    action: z.ZodLiteral<"create">;
    modelRoute: z.ZodOptional<z.ZodObject<{
        provider: z.ZodString;
        model: z.ZodString;
    }, z.core.$strict>>;
    requestId: z.ZodString;
    question: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    toolClaim: z.ZodObject<{
        sourceSessionId: z.ZodString;
        callId: z.ZodString;
        displayText: z.ZodString;
        projection: z.ZodOptional<z.ZodEnum<{
            diff: "diff";
            "result-text": "result-text";
            terminal: "terminal";
        }>>;
    }, z.core.$strict>;
    action: z.ZodLiteral<"create">;
    modelRoute: z.ZodOptional<z.ZodObject<{
        provider: z.ZodString;
        model: z.ZodString;
    }, z.core.$strict>>;
    requestId: z.ZodString;
    question: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    documentClaim: z.ZodObject<{
        sourceSessionId: z.ZodString;
        documentId: z.ZodString;
        displayText: z.ZodString;
        prefixText: z.ZodString;
        suffixText: z.ZodString;
        sourceRange: z.ZodOptional<z.ZodObject<{
            start: z.ZodNumber;
            end: z.ZodNumber;
        }, z.core.$strict>>;
    }, z.core.$strict>;
    action: z.ZodLiteral<"create">;
    modelRoute: z.ZodOptional<z.ZodObject<{
        provider: z.ZodString;
        model: z.ZodString;
    }, z.core.$strict>>;
    requestId: z.ZodString;
    question: z.ZodString;
}, z.core.$strict>]>, z.ZodDiscriminatedUnion<[z.ZodObject<{
    action: z.ZodLiteral<"question-draft-get">;
    topicSessionId: z.ZodString;
    key: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"question-draft-save">;
    topicSessionId: z.ZodString;
    key: z.ZodString;
    state: z.ZodObject<{
        version: z.ZodLiteral<1>;
        revision: z.ZodNumber;
        content: z.ZodObject<{
            answers: z.ZodRecord<z.ZodString, z.ZodObject<{
                selected: z.ZodArray<z.ZodString>;
                custom: z.ZodString;
            }, z.core.$strict>>;
            page: z.ZodNumber;
            edited: z.ZodBoolean;
            held: z.ZodBoolean;
        }, z.core.$strict>;
    }, z.core.$strict>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"draft-get">;
    topicSessionId: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"draft-save">;
    topicSessionId: z.ZodString;
    state: z.ZodObject<{
        version: z.ZodLiteral<1>;
        revision: z.ZodNumber;
        content: z.ZodObject<{
            text: z.ZodString;
            references: z.ZodArray<z.ZodObject<{
                id: z.ZodString;
                kind: z.ZodEnum<{
                    source: "source";
                    excerpt: "excerpt";
                    board: "board";
                }>;
                label: z.ZodString;
                content: z.ZodString;
                address: z.ZodOptional<z.ZodString>;
            }, z.core.$strict>>;
            files: z.ZodArray<z.ZodObject<{
                id: z.ZodUUID;
                name: z.ZodString;
                type: z.ZodString;
                size: z.ZodNumber;
                lastModified: z.ZodNumber;
            }, z.core.$strict>>;
        }, z.core.$strict>;
        pending: z.ZodNullable<z.ZodObject<{
            requestId: z.ZodUUID;
            content: z.ZodObject<{
                text: z.ZodString;
                references: z.ZodArray<z.ZodObject<{
                    id: z.ZodString;
                    kind: z.ZodEnum<{
                        source: "source";
                        excerpt: "excerpt";
                        board: "board";
                    }>;
                    label: z.ZodString;
                    content: z.ZodString;
                    address: z.ZodOptional<z.ZodString>;
                }, z.core.$strict>>;
                files: z.ZodArray<z.ZodObject<{
                    id: z.ZodUUID;
                    name: z.ZodString;
                    type: z.ZodString;
                    size: z.ZodNumber;
                    lastModified: z.ZodNumber;
                }, z.core.$strict>>;
            }, z.core.$strict>;
        }, z.core.$strict>>;
    }, z.core.$strict>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"draft-file-put">;
    topicSessionId: z.ZodString;
    file: z.ZodObject<{
        id: z.ZodUUID;
        name: z.ZodString;
        type: z.ZodString;
        size: z.ZodNumber;
        lastModified: z.ZodNumber;
    }, z.core.$strict>;
    offset: z.ZodNumber;
    data: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"draft-file-get">;
    topicSessionId: z.ZodString;
    fileId: z.ZodUUID;
    offset: z.ZodNumber;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"list">;
    sourceSessionId: z.ZodString;
    includeArchived: z.ZodOptional<z.ZodBoolean>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"board-capture">;
    topicSessionId: z.ZodString;
    id: z.ZodString;
    png: z.ZodOptional<z.ZodString>;
    error: z.ZodOptional<z.ZodString>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"board-capture-pending">;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"get">;
    topicSessionId: z.ZodString;
    historyRevision: z.ZodOptional<z.ZodUUID>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"native-state">;
    topicSessionId: z.ZodString;
    requestIds: z.ZodArray<z.ZodString>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"native-attachment">;
    topicSessionId: z.ZodString;
    attachmentId: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"ask">;
    requestId: z.ZodOptional<z.ZodString>;
    topicSessionId: z.ZodString;
    question: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"stop">;
    topicSessionId: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"answer-question">;
    topicSessionId: z.ZodString;
    key: z.ZodString;
    answer: z.ZodObject<{
        answers: z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            selected: z.ZodArray<z.ZodString>;
            custom: z.ZodOptional<z.ZodString>;
        }, z.core.$strict>>;
    }, z.core.$strict>;
    draftRevision: z.ZodOptional<z.ZodNumber>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"cancel-question">;
    topicSessionId: z.ZodString;
    key: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"timeout-question">;
    topicSessionId: z.ZodString;
    key: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"rename">;
    topicSessionId: z.ZodString;
    title: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"archive">;
    topicSessionId: z.ZodString;
    archived: z.ZodBoolean;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"delete">;
    topicSessionId: z.ZodString;
    confirmSessionId: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"models">;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"set-permission">;
    topicSessionId: z.ZodString;
    mode: z.ZodEnum<{
        "read-only": "read-only";
        "workspace-write": "workspace-write";
        "danger-full-access": "danger-full-access";
    }>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"set-model-route">;
    topicSessionId: z.ZodString;
    provider: z.ZodString;
    model: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"set-reasoning-effort">;
    topicSessionId: z.ZodString;
    reasoningEffort: z.ZodNullable<z.ZodString>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"document-import">;
    requestId: z.ZodOptional<z.ZodString>;
    title: z.ZodString;
    format: z.ZodEnum<{
        text: "text";
        markdown: "markdown";
    }>;
    content: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"documents">;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"document-get">;
    documentId: z.ZodString;
    page: z.ZodOptional<z.ZodNumber>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"document-delete">;
    documentId: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"teacher-check">;
    sourceSessionId: z.ZodString;
}, z.core.$strict>], "action">]>;
export type CiteCiterRequest = z.infer<typeof citeCiterRequestSchema>;
/** One point worth learning that teacher mode found in a completed main-conversation turn. */
export declare const teacherSuggestionSchema: z.ZodObject<{
    sourceSessionId: z.ZodString;
    turn: z.ZodNumber;
    title: z.ZodString;
    point: z.ZodString;
}, z.core.$strict>;
export type TeacherSuggestion = z.infer<typeof teacherSuggestionSchema>;
/** Strict response union returned by the single Remote command endpoint. */
export declare const citeCiterResponseSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    kind: z.ZodLiteral<"question-draft">;
    state: z.ZodObject<{
        version: z.ZodLiteral<1>;
        revision: z.ZodNumber;
        content: z.ZodObject<{
            answers: z.ZodRecord<z.ZodString, z.ZodObject<{
                selected: z.ZodArray<z.ZodString>;
                custom: z.ZodString;
            }, z.core.$strict>>;
            page: z.ZodNumber;
            edited: z.ZodBoolean;
            held: z.ZodBoolean;
        }, z.core.$strict>;
    }, z.core.$strict>;
    conflict: z.ZodBoolean;
    closed: z.ZodBoolean;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"draft">;
    state: z.ZodObject<{
        version: z.ZodLiteral<1>;
        revision: z.ZodNumber;
        content: z.ZodObject<{
            text: z.ZodString;
            references: z.ZodArray<z.ZodObject<{
                id: z.ZodString;
                kind: z.ZodEnum<{
                    source: "source";
                    excerpt: "excerpt";
                    board: "board";
                }>;
                label: z.ZodString;
                content: z.ZodString;
                address: z.ZodOptional<z.ZodString>;
            }, z.core.$strict>>;
            files: z.ZodArray<z.ZodObject<{
                id: z.ZodUUID;
                name: z.ZodString;
                type: z.ZodString;
                size: z.ZodNumber;
                lastModified: z.ZodNumber;
            }, z.core.$strict>>;
        }, z.core.$strict>;
        pending: z.ZodNullable<z.ZodObject<{
            requestId: z.ZodUUID;
            content: z.ZodObject<{
                text: z.ZodString;
                references: z.ZodArray<z.ZodObject<{
                    id: z.ZodString;
                    kind: z.ZodEnum<{
                        source: "source";
                        excerpt: "excerpt";
                        board: "board";
                    }>;
                    label: z.ZodString;
                    content: z.ZodString;
                    address: z.ZodOptional<z.ZodString>;
                }, z.core.$strict>>;
                files: z.ZodArray<z.ZodObject<{
                    id: z.ZodUUID;
                    name: z.ZodString;
                    type: z.ZodString;
                    size: z.ZodNumber;
                    lastModified: z.ZodNumber;
                }, z.core.$strict>>;
            }, z.core.$strict>;
        }, z.core.$strict>>;
    }, z.core.$strict>;
    conflict: z.ZodBoolean;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"draft-file-saved">;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"draft-file">;
    data: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"board-captures">;
    jobs: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        sessionId: z.ZodString;
        board: z.ZodObject<{
            version: z.ZodLiteral<4>;
            revision: z.ZodNumber;
            elements: z.ZodArray<z.ZodObject<{
                id: z.ZodString;
                kind: z.ZodEnum<{
                    text: "text";
                    image: "image";
                    markdown: "markdown";
                    math: "math";
                    svg: "svg";
                    html: "html";
                    table: "table";
                }>;
                content: z.ZodString;
                x: z.ZodNumber;
                y: z.ZodNumber;
                w: z.ZodNumber;
                h: z.ZodNumber;
                style: z.ZodObject<{
                    color: z.ZodOptional<z.ZodString>;
                    fontSize: z.ZodOptional<z.ZodString>;
                }, z.core.$strict>;
                focused: z.ZodBoolean;
                animation: z.ZodOptional<z.ZodObject<{
                    name: z.ZodEnum<{
                        highlight: "highlight";
                        "fade-in": "fade-in";
                        "slide-in": "slide-in";
                        pulse: "pulse";
                    }>;
                    durationMs: z.ZodNumber;
                    iterations: z.ZodNumber;
                    run: z.ZodNumber;
                }, z.core.$strict>>;
            }, z.core.$strict>>;
            invalid: z.ZodNumber;
            timeline: z.ZodOptional<z.ZodNullable<z.ZodObject<{
                id: z.ZodString;
                spec: z.ZodObject<{
                    durationMs: z.ZodNumber;
                    loop: z.ZodOptional<z.ZodBoolean>;
                    beats: z.ZodOptional<z.ZodArray<z.ZodObject<{
                        atMs: z.ZodNumber;
                        caption: z.ZodString;
                    }, z.core.$strict>>>;
                    tracks: z.ZodArray<z.ZodObject<{
                        target: z.ZodString;
                        verb: z.ZodEnum<{
                            appear: "appear";
                            disappear: "disappear";
                            move: "move";
                            scale: "scale";
                            rotate: "rotate";
                            highlight: "highlight";
                            reveal: "reveal";
                            follow: "follow";
                            keyframes: "keyframes";
                            parametric: "parametric";
                        }>;
                        startMs: z.ZodOptional<z.ZodNumber>;
                        endMs: z.ZodOptional<z.ZodNumber>;
                        easing: z.ZodOptional<z.ZodEnum<{
                            linear: "linear";
                            "ease-in": "ease-in";
                            "ease-out": "ease-out";
                            "ease-in-out": "ease-in-out";
                        }>>;
                        to: z.ZodOptional<z.ZodObject<{
                            x: z.ZodNumber;
                            y: z.ZodNumber;
                        }, z.core.$strict>>;
                        scale: z.ZodOptional<z.ZodNumber>;
                        degrees: z.ZodOptional<z.ZodNumber>;
                        direction: z.ZodOptional<z.ZodEnum<{
                            left: "left";
                            right: "right";
                            up: "up";
                            down: "down";
                        }>>;
                        path: z.ZodOptional<z.ZodString>;
                        orient: z.ZodOptional<z.ZodBoolean>;
                        frames: z.ZodOptional<z.ZodArray<z.ZodObject<{
                            atMs: z.ZodNumber;
                            x: z.ZodOptional<z.ZodNumber>;
                            y: z.ZodOptional<z.ZodNumber>;
                            opacity: z.ZodOptional<z.ZodNumber>;
                            scale: z.ZodOptional<z.ZodNumber>;
                            rotate: z.ZodOptional<z.ZodNumber>;
                        }, z.core.$strict>>>;
                        x: z.ZodOptional<z.ZodString>;
                        y: z.ZodOptional<z.ZodString>;
                        t: z.ZodOptional<z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>>;
                    }, z.core.$strict>>;
                }, z.core.$strict>;
            }, z.core.$strict>>>;
        }, z.core.$strict>;
        atMs: z.ZodOptional<z.ZodNumber>;
    }, z.core.$strict>>;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"board-capture-accepted">;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"native-state">;
    state: z.ZodObject<{
        modelSelectionRequired: z.ZodOptional<z.ZodBoolean>;
        running: z.ZodBoolean;
        blank: z.ZodBoolean;
        error: z.ZodNullable<z.ZodString>;
        queue: z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            placement: z.ZodEnum<{
                queued: "queued";
                steering: "steering";
                context: "context";
            }>;
            rpcId: z.ZodOptional<z.ZodString>;
            text: z.ZodString;
            attachments: z.ZodArray<z.ZodDiscriminatedUnion<[z.ZodObject<{
                type: z.ZodLiteral<"image">;
                attachment: z.ZodPipe<z.ZodObject<{
                    attachmentId: z.ZodPipe<z.ZodString, z.ZodTransform<import("@deepseek-ai/dsh-attachment").AttachmentId, string>>;
                    mediaType: z.ZodEnum<{
                        "image/png": "image/png";
                        "image/jpeg": "image/jpeg";
                        "image/webp": "image/webp";
                        "image/gif": "image/gif";
                    }>;
                    bytes: z.ZodNumber;
                    width: z.ZodNumber;
                    height: z.ZodNumber;
                    name: z.ZodOptional<z.ZodString>;
                    originalDimensions: z.ZodOptional<z.ZodObject<{
                        width: z.ZodNumber;
                        height: z.ZodNumber;
                    }, z.core.$strict>>;
                }, z.core.$strict>, z.ZodTransform<import("@deepseek-ai/dsh-attachment").ImageAttachmentRef, {
                    attachmentId: import("@deepseek-ai/dsh-attachment").AttachmentId;
                    mediaType: "image/png" | "image/jpeg" | "image/webp" | "image/gif";
                    bytes: number;
                    width: number;
                    height: number;
                    name?: string | undefined;
                    originalDimensions?: {
                        width: number;
                        height: number;
                    } | undefined;
                }>>;
            }, z.core.$strict>, z.ZodObject<{
                type: z.ZodLiteral<"file">;
                attachment: z.ZodObject<{
                    attachmentId: z.ZodPipe<z.ZodString, z.ZodTransform<import("@deepseek-ai/dsh-attachment").AttachmentId, string>>;
                    name: z.ZodString;
                    bytes: z.ZodNumber;
                }, z.core.$strict>;
            }, z.core.$strict>], "type">>;
        }, z.core.$strict>>;
        receipts: z.ZodArray<z.ZodObject<{
            requestId: z.ZodString;
            attachments: z.ZodArray<z.ZodDiscriminatedUnion<[z.ZodObject<{
                type: z.ZodLiteral<"image">;
                attachment: z.ZodPipe<z.ZodObject<{
                    attachmentId: z.ZodPipe<z.ZodString, z.ZodTransform<import("@deepseek-ai/dsh-attachment").AttachmentId, string>>;
                    mediaType: z.ZodEnum<{
                        "image/png": "image/png";
                        "image/jpeg": "image/jpeg";
                        "image/webp": "image/webp";
                        "image/gif": "image/gif";
                    }>;
                    bytes: z.ZodNumber;
                    width: z.ZodNumber;
                    height: z.ZodNumber;
                    name: z.ZodOptional<z.ZodString>;
                    originalDimensions: z.ZodOptional<z.ZodObject<{
                        width: z.ZodNumber;
                        height: z.ZodNumber;
                    }, z.core.$strict>>;
                }, z.core.$strict>, z.ZodTransform<import("@deepseek-ai/dsh-attachment").ImageAttachmentRef, {
                    attachmentId: import("@deepseek-ai/dsh-attachment").AttachmentId;
                    mediaType: "image/png" | "image/jpeg" | "image/webp" | "image/gif";
                    bytes: number;
                    width: number;
                    height: number;
                    name?: string | undefined;
                    originalDimensions?: {
                        width: number;
                        height: number;
                    } | undefined;
                }>>;
            }, z.core.$strict>, z.ZodObject<{
                type: z.ZodLiteral<"file">;
                attachment: z.ZodObject<{
                    attachmentId: z.ZodPipe<z.ZodString, z.ZodTransform<import("@deepseek-ai/dsh-attachment").AttachmentId, string>>;
                    name: z.ZodString;
                    bytes: z.ZodNumber;
                }, z.core.$strict>;
            }, z.core.$strict>], "type">>;
        }, z.core.$strict>>;
    }, z.core.$strict>;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"native-attachment">;
    attachment: z.ZodUnion<readonly [z.ZodPipe<z.ZodObject<{
        attachmentId: z.ZodPipe<z.ZodString, z.ZodTransform<import("@deepseek-ai/dsh-attachment").AttachmentId, string>>;
        mediaType: z.ZodEnum<{
            "image/png": "image/png";
            "image/jpeg": "image/jpeg";
            "image/webp": "image/webp";
            "image/gif": "image/gif";
        }>;
        bytes: z.ZodNumber;
        width: z.ZodNumber;
        height: z.ZodNumber;
        name: z.ZodOptional<z.ZodString>;
        originalDimensions: z.ZodOptional<z.ZodObject<{
            width: z.ZodNumber;
            height: z.ZodNumber;
        }, z.core.$strict>>;
    }, z.core.$strict>, z.ZodTransform<import("@deepseek-ai/dsh-attachment").ImageAttachmentRef, {
        attachmentId: import("@deepseek-ai/dsh-attachment").AttachmentId;
        mediaType: "image/png" | "image/jpeg" | "image/webp" | "image/gif";
        bytes: number;
        width: number;
        height: number;
        name?: string | undefined;
        originalDimensions?: {
            width: number;
            height: number;
        } | undefined;
    }>>, z.ZodObject<{
        attachmentId: z.ZodPipe<z.ZodString, z.ZodTransform<import("@deepseek-ai/dsh-attachment").AttachmentId, string>>;
        name: z.ZodString;
        bytes: z.ZodNumber;
    }, z.core.$strict>]>;
    data: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"topic">;
    topic: z.ZodObject<{
        captureId: z.ZodOptional<z.ZodString>;
        documentTitle: z.ZodOptional<z.ZodString>;
        documentLine: z.ZodOptional<z.ZodNumber>;
        topic: z.ZodObject<{
            modelSelectionRequired: z.ZodOptional<z.ZodBoolean>;
            permission: z.ZodOptional<z.ZodEnum<{
                "read-only": "read-only";
                "workspace-write": "workspace-write";
                "danger-full-access": "danger-full-access";
            }>>;
            topicId: z.ZodNumber;
            sessionId: z.ZodString;
            sourceSessionId: z.ZodString;
            documentId: z.ZodNullable<z.ZodString>;
            citation: z.ZodNullable<z.ZodObject<{
                entry: z.ZodDiscriminatedUnion<[z.ZodObject<{
                    kind: z.ZodLiteral<"assistant-message">;
                    anchorSeq: z.ZodNumber;
                }, z.core.$strict>, z.ZodObject<{
                    kind: z.ZodLiteral<"tool-result">;
                    anchorSeq: z.ZodNumber;
                    callId: z.ZodString;
                    toolName: z.ZodString;
                    projection: z.ZodEnum<{
                        diff: "diff";
                        "result-text": "result-text";
                        terminal: "terminal";
                    }>;
                    fileIndex: z.ZodOptional<z.ZodNumber>;
                    side: z.ZodOptional<z.ZodEnum<{
                        new: "new";
                        old: "old";
                    }>>;
                }, z.core.$strict>, z.ZodObject<{
                    kind: z.ZodLiteral<"document-range">;
                    documentId: z.ZodString;
                    startOffset: z.ZodNumber;
                    endOffset: z.ZodNumber;
                }, z.core.$strict>], "kind">;
                selectionFingerprint: z.ZodString;
                createdAt: z.ZodNumber;
                sourceSessionId: z.ZodString;
                anchorSeq: z.ZodNumber;
                startOffset: z.ZodNumber;
                endOffset: z.ZodNumber;
                sourceText: z.ZodString;
                displayText: z.ZodString;
                prefixText: z.ZodString;
                suffixText: z.ZodString;
                schemaVersion: z.ZodLiteral<4>;
            }, z.core.$strict>>;
            title: z.ZodString;
            titlePending: z.ZodBoolean;
            createdAt: z.ZodNumber;
            updatedAt: z.ZodNumber;
            archived: z.ZodBoolean;
            running: z.ZodBoolean;
            sourceAvailable: z.ZodBoolean;
            observedThroughSeq: z.ZodNullable<z.ZodNumber>;
            modelConfig: z.ZodObject<{
                provider: z.ZodString;
                model: z.ZodString;
                reasoningEffort: z.ZodOptional<z.ZodString>;
                temperature: z.ZodOptional<z.ZodNumber>;
                maxTokens: z.ZodOptional<z.ZodNumber>;
                stop: z.ZodOptional<z.ZodArray<z.ZodString>>;
            }, z.core.$strict>;
        }, z.core.$strict>;
        pendingQuestion: z.ZodNullable<z.ZodObject<{
            key: z.ZodString;
            questions: z.ZodArray<z.ZodObject<{
                id: z.ZodString;
                question: z.ZodString;
                header: z.ZodOptional<z.ZodString>;
                detail: z.ZodOptional<z.ZodString>;
                options: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    label: z.ZodString;
                    description: z.ZodOptional<z.ZodString>;
                }, z.core.$strict>>>;
                multiSelect: z.ZodOptional<z.ZodBoolean>;
            }, z.core.$strict>>;
            state: z.ZodOptional<z.ZodEnum<{
                open: "open";
                continued: "continued";
            }>>;
            callId: z.ZodOptional<z.ZodString>;
            timed: z.ZodOptional<z.ZodBoolean>;
            blocking: z.ZodOptional<z.ZodBoolean>;
        }, z.core.$strict>>;
        pendingQuestions: z.ZodOptional<z.ZodArray<z.ZodObject<{
            key: z.ZodString;
            questions: z.ZodArray<z.ZodObject<{
                id: z.ZodString;
                question: z.ZodString;
                header: z.ZodOptional<z.ZodString>;
                detail: z.ZodOptional<z.ZodString>;
                options: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    label: z.ZodString;
                    description: z.ZodOptional<z.ZodString>;
                }, z.core.$strict>>>;
                multiSelect: z.ZodOptional<z.ZodBoolean>;
            }, z.core.$strict>>;
            state: z.ZodOptional<z.ZodEnum<{
                open: "open";
                continued: "continued";
            }>>;
            callId: z.ZodOptional<z.ZodString>;
            timed: z.ZodOptional<z.ZodBoolean>;
            blocking: z.ZodOptional<z.ZodBoolean>;
        }, z.core.$strict>>>;
        historyRevision: z.ZodOptional<z.ZodUUID>;
        usage: z.ZodOptional<z.ZodObject<{
            inputTokens: z.ZodNumber;
            outputTokens: z.ZodNumber;
            cachedInputTokens: z.ZodNumber;
            lastContextTokens: z.ZodOptional<z.ZodNumber>;
            contextWindow: z.ZodOptional<z.ZodNumber>;
        }, z.core.$strict>>;
        messages: z.ZodArray<z.ZodDiscriminatedUnion<[z.ZodObject<{
            role: z.ZodLiteral<"user">;
            questionReply: z.ZodOptional<z.ZodObject<{
                callId: z.ZodString;
                items: z.ZodArray<z.ZodObject<{
                    id: z.ZodString;
                    question: z.ZodString;
                    header: z.ZodOptional<z.ZodString>;
                    values: z.ZodArray<z.ZodString>;
                }, z.core.$strict>>;
            }, z.core.$strict>>;
            attachments: z.ZodOptional<z.ZodArray<z.ZodObject<{
                kind: z.ZodEnum<{
                    file: "file";
                    image: "image";
                }>;
                id: z.ZodString;
                name: z.ZodString;
            }, z.core.$strict>>>;
            text: z.ZodString;
            id: z.ZodString;
            seq: z.ZodNumber;
        }, z.core.$strict>, z.ZodObject<{
            role: z.ZodLiteral<"assistant">;
            renderKey: z.ZodOptional<z.ZodString>;
            attachments: z.ZodOptional<z.ZodArray<z.ZodObject<{
                kind: z.ZodEnum<{
                    file: "file";
                    image: "image";
                }>;
                id: z.ZodString;
                name: z.ZodString;
            }, z.core.$strict>>>;
            text: z.ZodString;
            reasoning: z.ZodNullable<z.ZodString>;
            streaming: z.ZodBoolean;
            id: z.ZodString;
            seq: z.ZodNumber;
        }, z.core.$strict>, z.ZodObject<{
            role: z.ZodLiteral<"context">;
            label: z.ZodString;
            contextRole: z.ZodOptional<z.ZodEnum<{
                inject: "inject";
                recall: "recall";
            }>>;
            producer: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            summary: z.ZodOptional<z.ZodString>;
            text: z.ZodString;
            id: z.ZodString;
            seq: z.ZodNumber;
        }, z.core.$strict>, z.ZodObject<{
            role: z.ZodLiteral<"tool">;
            questionReply: z.ZodOptional<z.ZodObject<{
                callId: z.ZodString;
                items: z.ZodArray<z.ZodObject<{
                    id: z.ZodString;
                    question: z.ZodString;
                    header: z.ZodOptional<z.ZodString>;
                    values: z.ZodArray<z.ZodString>;
                }, z.core.$strict>>;
            }, z.core.$strict>>;
            attachments: z.ZodOptional<z.ZodArray<z.ZodObject<{
                kind: z.ZodEnum<{
                    file: "file";
                    image: "image";
                }>;
                id: z.ZodString;
                name: z.ZodString;
            }, z.core.$strict>>>;
            name: z.ZodString;
            arguments: z.ZodString;
            result: z.ZodNullable<z.ZodString>;
            meta: z.ZodOptional<z.ZodUnknown>;
            parentCallId: z.ZodOptional<z.ZodString>;
            isError: z.ZodBoolean;
            errorCode: z.ZodOptional<z.ZodEnum<{
                ASK_CANCELLED: "ASK_CANCELLED";
                ASK_ABORTED: "ASK_ABORTED";
            }>>;
            approvalOutcome: z.ZodOptional<z.ZodLiteral<"rejected">>;
            interruptionOutcome: z.ZodOptional<z.ZodLiteral<"interrupted">>;
            running: z.ZodBoolean;
            id: z.ZodString;
            seq: z.ZodNumber;
        }, z.core.$strict>, z.ZodObject<{
            role: z.ZodLiteral<"error">;
            turn: z.ZodOptional<z.ZodNumber>;
            text: z.ZodString;
            code: z.ZodOptional<z.ZodString>;
            bodyRetained: z.ZodBoolean;
            attempt: z.ZodNumber;
            status: z.ZodEnum<{
                failed: "failed";
                stopped: "stopped";
            }>;
            id: z.ZodString;
            seq: z.ZodNumber;
        }, z.core.$strict>, z.ZodObject<{
            role: z.ZodLiteral<"retry">;
            turn: z.ZodNumber;
            step: z.ZodNumber;
            retry: z.ZodNumber;
            maxRetries: z.ZodOptional<z.ZodNumber>;
            delayMs: z.ZodNumber;
            state: z.ZodEnum<{
                scheduled: "scheduled";
                started: "started";
                cancelled: "cancelled";
            }>;
            failure: z.ZodString;
            code: z.ZodOptional<z.ZodString>;
            id: z.ZodString;
            seq: z.ZodNumber;
        }, z.core.$strict>], "role">>;
        error: z.ZodNullable<z.ZodString>;
        board: z.ZodOptional<z.ZodObject<{
            version: z.ZodLiteral<4>;
            revision: z.ZodNumber;
            elements: z.ZodArray<z.ZodObject<{
                id: z.ZodString;
                kind: z.ZodEnum<{
                    text: "text";
                    image: "image";
                    markdown: "markdown";
                    math: "math";
                    svg: "svg";
                    html: "html";
                    table: "table";
                }>;
                content: z.ZodString;
                x: z.ZodNumber;
                y: z.ZodNumber;
                w: z.ZodNumber;
                h: z.ZodNumber;
                style: z.ZodObject<{
                    color: z.ZodOptional<z.ZodString>;
                    fontSize: z.ZodOptional<z.ZodString>;
                }, z.core.$strict>;
                focused: z.ZodBoolean;
                animation: z.ZodOptional<z.ZodObject<{
                    name: z.ZodEnum<{
                        highlight: "highlight";
                        "fade-in": "fade-in";
                        "slide-in": "slide-in";
                        pulse: "pulse";
                    }>;
                    durationMs: z.ZodNumber;
                    iterations: z.ZodNumber;
                    run: z.ZodNumber;
                }, z.core.$strict>>;
            }, z.core.$strict>>;
            invalid: z.ZodNumber;
            timeline: z.ZodOptional<z.ZodNullable<z.ZodObject<{
                id: z.ZodString;
                spec: z.ZodObject<{
                    durationMs: z.ZodNumber;
                    loop: z.ZodOptional<z.ZodBoolean>;
                    beats: z.ZodOptional<z.ZodArray<z.ZodObject<{
                        atMs: z.ZodNumber;
                        caption: z.ZodString;
                    }, z.core.$strict>>>;
                    tracks: z.ZodArray<z.ZodObject<{
                        target: z.ZodString;
                        verb: z.ZodEnum<{
                            appear: "appear";
                            disappear: "disappear";
                            move: "move";
                            scale: "scale";
                            rotate: "rotate";
                            highlight: "highlight";
                            reveal: "reveal";
                            follow: "follow";
                            keyframes: "keyframes";
                            parametric: "parametric";
                        }>;
                        startMs: z.ZodOptional<z.ZodNumber>;
                        endMs: z.ZodOptional<z.ZodNumber>;
                        easing: z.ZodOptional<z.ZodEnum<{
                            linear: "linear";
                            "ease-in": "ease-in";
                            "ease-out": "ease-out";
                            "ease-in-out": "ease-in-out";
                        }>>;
                        to: z.ZodOptional<z.ZodObject<{
                            x: z.ZodNumber;
                            y: z.ZodNumber;
                        }, z.core.$strict>>;
                        scale: z.ZodOptional<z.ZodNumber>;
                        degrees: z.ZodOptional<z.ZodNumber>;
                        direction: z.ZodOptional<z.ZodEnum<{
                            left: "left";
                            right: "right";
                            up: "up";
                            down: "down";
                        }>>;
                        path: z.ZodOptional<z.ZodString>;
                        orient: z.ZodOptional<z.ZodBoolean>;
                        frames: z.ZodOptional<z.ZodArray<z.ZodObject<{
                            atMs: z.ZodNumber;
                            x: z.ZodOptional<z.ZodNumber>;
                            y: z.ZodOptional<z.ZodNumber>;
                            opacity: z.ZodOptional<z.ZodNumber>;
                            scale: z.ZodOptional<z.ZodNumber>;
                            rotate: z.ZodOptional<z.ZodNumber>;
                        }, z.core.$strict>>>;
                        x: z.ZodOptional<z.ZodString>;
                        y: z.ZodOptional<z.ZodString>;
                        t: z.ZodOptional<z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>>;
                    }, z.core.$strict>>;
                }, z.core.$strict>;
            }, z.core.$strict>>>;
        }, z.core.$strict>>;
    }, z.core.$strict>;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"topic-update">;
    historyRevision: z.ZodUUID;
    state: z.ZodObject<{
        captureId: z.ZodOptional<z.ZodString>;
        documentTitle: z.ZodOptional<z.ZodString>;
        documentLine: z.ZodOptional<z.ZodNumber>;
        topic: z.ZodObject<{
            modelSelectionRequired: z.ZodOptional<z.ZodBoolean>;
            permission: z.ZodOptional<z.ZodEnum<{
                "read-only": "read-only";
                "workspace-write": "workspace-write";
                "danger-full-access": "danger-full-access";
            }>>;
            topicId: z.ZodNumber;
            sessionId: z.ZodString;
            sourceSessionId: z.ZodString;
            documentId: z.ZodNullable<z.ZodString>;
            citation: z.ZodNullable<z.ZodObject<{
                entry: z.ZodDiscriminatedUnion<[z.ZodObject<{
                    kind: z.ZodLiteral<"assistant-message">;
                    anchorSeq: z.ZodNumber;
                }, z.core.$strict>, z.ZodObject<{
                    kind: z.ZodLiteral<"tool-result">;
                    anchorSeq: z.ZodNumber;
                    callId: z.ZodString;
                    toolName: z.ZodString;
                    projection: z.ZodEnum<{
                        diff: "diff";
                        "result-text": "result-text";
                        terminal: "terminal";
                    }>;
                    fileIndex: z.ZodOptional<z.ZodNumber>;
                    side: z.ZodOptional<z.ZodEnum<{
                        new: "new";
                        old: "old";
                    }>>;
                }, z.core.$strict>, z.ZodObject<{
                    kind: z.ZodLiteral<"document-range">;
                    documentId: z.ZodString;
                    startOffset: z.ZodNumber;
                    endOffset: z.ZodNumber;
                }, z.core.$strict>], "kind">;
                selectionFingerprint: z.ZodString;
                createdAt: z.ZodNumber;
                sourceSessionId: z.ZodString;
                anchorSeq: z.ZodNumber;
                startOffset: z.ZodNumber;
                endOffset: z.ZodNumber;
                sourceText: z.ZodString;
                displayText: z.ZodString;
                prefixText: z.ZodString;
                suffixText: z.ZodString;
                schemaVersion: z.ZodLiteral<4>;
            }, z.core.$strict>>;
            title: z.ZodString;
            titlePending: z.ZodBoolean;
            createdAt: z.ZodNumber;
            updatedAt: z.ZodNumber;
            archived: z.ZodBoolean;
            running: z.ZodBoolean;
            sourceAvailable: z.ZodBoolean;
            observedThroughSeq: z.ZodNullable<z.ZodNumber>;
            modelConfig: z.ZodObject<{
                provider: z.ZodString;
                model: z.ZodString;
                reasoningEffort: z.ZodOptional<z.ZodString>;
                temperature: z.ZodOptional<z.ZodNumber>;
                maxTokens: z.ZodOptional<z.ZodNumber>;
                stop: z.ZodOptional<z.ZodArray<z.ZodString>>;
            }, z.core.$strict>;
        }, z.core.$strict>;
        pendingQuestion: z.ZodNullable<z.ZodObject<{
            key: z.ZodString;
            questions: z.ZodArray<z.ZodObject<{
                id: z.ZodString;
                question: z.ZodString;
                header: z.ZodOptional<z.ZodString>;
                detail: z.ZodOptional<z.ZodString>;
                options: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    label: z.ZodString;
                    description: z.ZodOptional<z.ZodString>;
                }, z.core.$strict>>>;
                multiSelect: z.ZodOptional<z.ZodBoolean>;
            }, z.core.$strict>>;
            state: z.ZodOptional<z.ZodEnum<{
                open: "open";
                continued: "continued";
            }>>;
            callId: z.ZodOptional<z.ZodString>;
            timed: z.ZodOptional<z.ZodBoolean>;
            blocking: z.ZodOptional<z.ZodBoolean>;
        }, z.core.$strict>>;
        pendingQuestions: z.ZodOptional<z.ZodArray<z.ZodObject<{
            key: z.ZodString;
            questions: z.ZodArray<z.ZodObject<{
                id: z.ZodString;
                question: z.ZodString;
                header: z.ZodOptional<z.ZodString>;
                detail: z.ZodOptional<z.ZodString>;
                options: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    label: z.ZodString;
                    description: z.ZodOptional<z.ZodString>;
                }, z.core.$strict>>>;
                multiSelect: z.ZodOptional<z.ZodBoolean>;
            }, z.core.$strict>>;
            state: z.ZodOptional<z.ZodEnum<{
                open: "open";
                continued: "continued";
            }>>;
            callId: z.ZodOptional<z.ZodString>;
            timed: z.ZodOptional<z.ZodBoolean>;
            blocking: z.ZodOptional<z.ZodBoolean>;
        }, z.core.$strict>>>;
    }, z.core.$strict>;
    liveMessage: z.ZodOptional<z.ZodDiscriminatedUnion<[z.ZodObject<{
        role: z.ZodLiteral<"user">;
        questionReply: z.ZodOptional<z.ZodObject<{
            callId: z.ZodString;
            items: z.ZodArray<z.ZodObject<{
                id: z.ZodString;
                question: z.ZodString;
                header: z.ZodOptional<z.ZodString>;
                values: z.ZodArray<z.ZodString>;
            }, z.core.$strict>>;
        }, z.core.$strict>>;
        attachments: z.ZodOptional<z.ZodArray<z.ZodObject<{
            kind: z.ZodEnum<{
                file: "file";
                image: "image";
            }>;
            id: z.ZodString;
            name: z.ZodString;
        }, z.core.$strict>>>;
        text: z.ZodString;
        id: z.ZodString;
        seq: z.ZodNumber;
    }, z.core.$strict>, z.ZodObject<{
        role: z.ZodLiteral<"assistant">;
        renderKey: z.ZodOptional<z.ZodString>;
        attachments: z.ZodOptional<z.ZodArray<z.ZodObject<{
            kind: z.ZodEnum<{
                file: "file";
                image: "image";
            }>;
            id: z.ZodString;
            name: z.ZodString;
        }, z.core.$strict>>>;
        text: z.ZodString;
        reasoning: z.ZodNullable<z.ZodString>;
        streaming: z.ZodBoolean;
        id: z.ZodString;
        seq: z.ZodNumber;
    }, z.core.$strict>, z.ZodObject<{
        role: z.ZodLiteral<"context">;
        label: z.ZodString;
        contextRole: z.ZodOptional<z.ZodEnum<{
            inject: "inject";
            recall: "recall";
        }>>;
        producer: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        summary: z.ZodOptional<z.ZodString>;
        text: z.ZodString;
        id: z.ZodString;
        seq: z.ZodNumber;
    }, z.core.$strict>, z.ZodObject<{
        role: z.ZodLiteral<"tool">;
        questionReply: z.ZodOptional<z.ZodObject<{
            callId: z.ZodString;
            items: z.ZodArray<z.ZodObject<{
                id: z.ZodString;
                question: z.ZodString;
                header: z.ZodOptional<z.ZodString>;
                values: z.ZodArray<z.ZodString>;
            }, z.core.$strict>>;
        }, z.core.$strict>>;
        attachments: z.ZodOptional<z.ZodArray<z.ZodObject<{
            kind: z.ZodEnum<{
                file: "file";
                image: "image";
            }>;
            id: z.ZodString;
            name: z.ZodString;
        }, z.core.$strict>>>;
        name: z.ZodString;
        arguments: z.ZodString;
        result: z.ZodNullable<z.ZodString>;
        meta: z.ZodOptional<z.ZodUnknown>;
        parentCallId: z.ZodOptional<z.ZodString>;
        isError: z.ZodBoolean;
        errorCode: z.ZodOptional<z.ZodEnum<{
            ASK_CANCELLED: "ASK_CANCELLED";
            ASK_ABORTED: "ASK_ABORTED";
        }>>;
        approvalOutcome: z.ZodOptional<z.ZodLiteral<"rejected">>;
        interruptionOutcome: z.ZodOptional<z.ZodLiteral<"interrupted">>;
        running: z.ZodBoolean;
        id: z.ZodString;
        seq: z.ZodNumber;
    }, z.core.$strict>, z.ZodObject<{
        role: z.ZodLiteral<"error">;
        turn: z.ZodOptional<z.ZodNumber>;
        text: z.ZodString;
        code: z.ZodOptional<z.ZodString>;
        bodyRetained: z.ZodBoolean;
        attempt: z.ZodNumber;
        status: z.ZodEnum<{
            failed: "failed";
            stopped: "stopped";
        }>;
        id: z.ZodString;
        seq: z.ZodNumber;
    }, z.core.$strict>, z.ZodObject<{
        role: z.ZodLiteral<"retry">;
        turn: z.ZodNumber;
        step: z.ZodNumber;
        retry: z.ZodNumber;
        maxRetries: z.ZodOptional<z.ZodNumber>;
        delayMs: z.ZodNumber;
        state: z.ZodEnum<{
            scheduled: "scheduled";
            started: "started";
            cancelled: "cancelled";
        }>;
        failure: z.ZodString;
        code: z.ZodOptional<z.ZodString>;
        id: z.ZodString;
        seq: z.ZodNumber;
    }, z.core.$strict>], "role">>;
    splice: z.ZodOptional<z.ZodObject<{
        base: z.ZodUUID;
        count: z.ZodNumber;
        keep: z.ZodNumber;
        messages: z.ZodArray<z.ZodDiscriminatedUnion<[z.ZodObject<{
            role: z.ZodLiteral<"user">;
            questionReply: z.ZodOptional<z.ZodObject<{
                callId: z.ZodString;
                items: z.ZodArray<z.ZodObject<{
                    id: z.ZodString;
                    question: z.ZodString;
                    header: z.ZodOptional<z.ZodString>;
                    values: z.ZodArray<z.ZodString>;
                }, z.core.$strict>>;
            }, z.core.$strict>>;
            attachments: z.ZodOptional<z.ZodArray<z.ZodObject<{
                kind: z.ZodEnum<{
                    file: "file";
                    image: "image";
                }>;
                id: z.ZodString;
                name: z.ZodString;
            }, z.core.$strict>>>;
            text: z.ZodString;
            id: z.ZodString;
            seq: z.ZodNumber;
        }, z.core.$strict>, z.ZodObject<{
            role: z.ZodLiteral<"assistant">;
            renderKey: z.ZodOptional<z.ZodString>;
            attachments: z.ZodOptional<z.ZodArray<z.ZodObject<{
                kind: z.ZodEnum<{
                    file: "file";
                    image: "image";
                }>;
                id: z.ZodString;
                name: z.ZodString;
            }, z.core.$strict>>>;
            text: z.ZodString;
            reasoning: z.ZodNullable<z.ZodString>;
            streaming: z.ZodBoolean;
            id: z.ZodString;
            seq: z.ZodNumber;
        }, z.core.$strict>, z.ZodObject<{
            role: z.ZodLiteral<"context">;
            label: z.ZodString;
            contextRole: z.ZodOptional<z.ZodEnum<{
                inject: "inject";
                recall: "recall";
            }>>;
            producer: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            summary: z.ZodOptional<z.ZodString>;
            text: z.ZodString;
            id: z.ZodString;
            seq: z.ZodNumber;
        }, z.core.$strict>, z.ZodObject<{
            role: z.ZodLiteral<"tool">;
            questionReply: z.ZodOptional<z.ZodObject<{
                callId: z.ZodString;
                items: z.ZodArray<z.ZodObject<{
                    id: z.ZodString;
                    question: z.ZodString;
                    header: z.ZodOptional<z.ZodString>;
                    values: z.ZodArray<z.ZodString>;
                }, z.core.$strict>>;
            }, z.core.$strict>>;
            attachments: z.ZodOptional<z.ZodArray<z.ZodObject<{
                kind: z.ZodEnum<{
                    file: "file";
                    image: "image";
                }>;
                id: z.ZodString;
                name: z.ZodString;
            }, z.core.$strict>>>;
            name: z.ZodString;
            arguments: z.ZodString;
            result: z.ZodNullable<z.ZodString>;
            meta: z.ZodOptional<z.ZodUnknown>;
            parentCallId: z.ZodOptional<z.ZodString>;
            isError: z.ZodBoolean;
            errorCode: z.ZodOptional<z.ZodEnum<{
                ASK_CANCELLED: "ASK_CANCELLED";
                ASK_ABORTED: "ASK_ABORTED";
            }>>;
            approvalOutcome: z.ZodOptional<z.ZodLiteral<"rejected">>;
            interruptionOutcome: z.ZodOptional<z.ZodLiteral<"interrupted">>;
            running: z.ZodBoolean;
            id: z.ZodString;
            seq: z.ZodNumber;
        }, z.core.$strict>, z.ZodObject<{
            role: z.ZodLiteral<"error">;
            turn: z.ZodOptional<z.ZodNumber>;
            text: z.ZodString;
            code: z.ZodOptional<z.ZodString>;
            bodyRetained: z.ZodBoolean;
            attempt: z.ZodNumber;
            status: z.ZodEnum<{
                failed: "failed";
                stopped: "stopped";
            }>;
            id: z.ZodString;
            seq: z.ZodNumber;
        }, z.core.$strict>, z.ZodObject<{
            role: z.ZodLiteral<"retry">;
            turn: z.ZodNumber;
            step: z.ZodNumber;
            retry: z.ZodNumber;
            maxRetries: z.ZodOptional<z.ZodNumber>;
            delayMs: z.ZodNumber;
            state: z.ZodEnum<{
                scheduled: "scheduled";
                started: "started";
                cancelled: "cancelled";
            }>;
            failure: z.ZodString;
            code: z.ZodOptional<z.ZodString>;
            id: z.ZodString;
            seq: z.ZodNumber;
        }, z.core.$strict>], "role">>;
        usage: z.ZodOptional<z.ZodObject<{
            inputTokens: z.ZodNumber;
            outputTokens: z.ZodNumber;
            cachedInputTokens: z.ZodNumber;
            lastContextTokens: z.ZodOptional<z.ZodNumber>;
            contextWindow: z.ZodOptional<z.ZodNumber>;
        }, z.core.$strict>>;
        error: z.ZodNullable<z.ZodString>;
        board: z.ZodOptional<z.ZodObject<{
            version: z.ZodLiteral<4>;
            revision: z.ZodNumber;
            elements: z.ZodArray<z.ZodObject<{
                id: z.ZodString;
                kind: z.ZodEnum<{
                    text: "text";
                    image: "image";
                    markdown: "markdown";
                    math: "math";
                    svg: "svg";
                    html: "html";
                    table: "table";
                }>;
                content: z.ZodString;
                x: z.ZodNumber;
                y: z.ZodNumber;
                w: z.ZodNumber;
                h: z.ZodNumber;
                style: z.ZodObject<{
                    color: z.ZodOptional<z.ZodString>;
                    fontSize: z.ZodOptional<z.ZodString>;
                }, z.core.$strict>;
                focused: z.ZodBoolean;
                animation: z.ZodOptional<z.ZodObject<{
                    name: z.ZodEnum<{
                        highlight: "highlight";
                        "fade-in": "fade-in";
                        "slide-in": "slide-in";
                        pulse: "pulse";
                    }>;
                    durationMs: z.ZodNumber;
                    iterations: z.ZodNumber;
                    run: z.ZodNumber;
                }, z.core.$strict>>;
            }, z.core.$strict>>;
            invalid: z.ZodNumber;
            timeline: z.ZodOptional<z.ZodNullable<z.ZodObject<{
                id: z.ZodString;
                spec: z.ZodObject<{
                    durationMs: z.ZodNumber;
                    loop: z.ZodOptional<z.ZodBoolean>;
                    beats: z.ZodOptional<z.ZodArray<z.ZodObject<{
                        atMs: z.ZodNumber;
                        caption: z.ZodString;
                    }, z.core.$strict>>>;
                    tracks: z.ZodArray<z.ZodObject<{
                        target: z.ZodString;
                        verb: z.ZodEnum<{
                            appear: "appear";
                            disappear: "disappear";
                            move: "move";
                            scale: "scale";
                            rotate: "rotate";
                            highlight: "highlight";
                            reveal: "reveal";
                            follow: "follow";
                            keyframes: "keyframes";
                            parametric: "parametric";
                        }>;
                        startMs: z.ZodOptional<z.ZodNumber>;
                        endMs: z.ZodOptional<z.ZodNumber>;
                        easing: z.ZodOptional<z.ZodEnum<{
                            linear: "linear";
                            "ease-in": "ease-in";
                            "ease-out": "ease-out";
                            "ease-in-out": "ease-in-out";
                        }>>;
                        to: z.ZodOptional<z.ZodObject<{
                            x: z.ZodNumber;
                            y: z.ZodNumber;
                        }, z.core.$strict>>;
                        scale: z.ZodOptional<z.ZodNumber>;
                        degrees: z.ZodOptional<z.ZodNumber>;
                        direction: z.ZodOptional<z.ZodEnum<{
                            left: "left";
                            right: "right";
                            up: "up";
                            down: "down";
                        }>>;
                        path: z.ZodOptional<z.ZodString>;
                        orient: z.ZodOptional<z.ZodBoolean>;
                        frames: z.ZodOptional<z.ZodArray<z.ZodObject<{
                            atMs: z.ZodNumber;
                            x: z.ZodOptional<z.ZodNumber>;
                            y: z.ZodOptional<z.ZodNumber>;
                            opacity: z.ZodOptional<z.ZodNumber>;
                            scale: z.ZodOptional<z.ZodNumber>;
                            rotate: z.ZodOptional<z.ZodNumber>;
                        }, z.core.$strict>>>;
                        x: z.ZodOptional<z.ZodString>;
                        y: z.ZodOptional<z.ZodString>;
                        t: z.ZodOptional<z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>>;
                    }, z.core.$strict>>;
                }, z.core.$strict>;
            }, z.core.$strict>>>;
        }, z.core.$strict>>;
    }, z.core.$strict>>;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"topics">;
    topics: z.ZodArray<z.ZodObject<{
        modelSelectionRequired: z.ZodOptional<z.ZodBoolean>;
        permission: z.ZodOptional<z.ZodEnum<{
            "read-only": "read-only";
            "workspace-write": "workspace-write";
            "danger-full-access": "danger-full-access";
        }>>;
        topicId: z.ZodNumber;
        sessionId: z.ZodString;
        sourceSessionId: z.ZodString;
        documentId: z.ZodNullable<z.ZodString>;
        citation: z.ZodNullable<z.ZodObject<{
            entry: z.ZodDiscriminatedUnion<[z.ZodObject<{
                kind: z.ZodLiteral<"assistant-message">;
                anchorSeq: z.ZodNumber;
            }, z.core.$strict>, z.ZodObject<{
                kind: z.ZodLiteral<"tool-result">;
                anchorSeq: z.ZodNumber;
                callId: z.ZodString;
                toolName: z.ZodString;
                projection: z.ZodEnum<{
                    diff: "diff";
                    "result-text": "result-text";
                    terminal: "terminal";
                }>;
                fileIndex: z.ZodOptional<z.ZodNumber>;
                side: z.ZodOptional<z.ZodEnum<{
                    new: "new";
                    old: "old";
                }>>;
            }, z.core.$strict>, z.ZodObject<{
                kind: z.ZodLiteral<"document-range">;
                documentId: z.ZodString;
                startOffset: z.ZodNumber;
                endOffset: z.ZodNumber;
            }, z.core.$strict>], "kind">;
            selectionFingerprint: z.ZodString;
            createdAt: z.ZodNumber;
            sourceSessionId: z.ZodString;
            anchorSeq: z.ZodNumber;
            startOffset: z.ZodNumber;
            endOffset: z.ZodNumber;
            sourceText: z.ZodString;
            displayText: z.ZodString;
            prefixText: z.ZodString;
            suffixText: z.ZodString;
            schemaVersion: z.ZodLiteral<4>;
        }, z.core.$strict>>;
        title: z.ZodString;
        titlePending: z.ZodBoolean;
        createdAt: z.ZodNumber;
        updatedAt: z.ZodNumber;
        archived: z.ZodBoolean;
        running: z.ZodBoolean;
        sourceAvailable: z.ZodBoolean;
        observedThroughSeq: z.ZodNullable<z.ZodNumber>;
        modelConfig: z.ZodObject<{
            provider: z.ZodString;
            model: z.ZodString;
            reasoningEffort: z.ZodOptional<z.ZodString>;
            temperature: z.ZodOptional<z.ZodNumber>;
            maxTokens: z.ZodOptional<z.ZodNumber>;
            stop: z.ZodOptional<z.ZodArray<z.ZodString>>;
        }, z.core.$strict>;
    }, z.core.$strict>>;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"models">;
    providers: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        name: z.ZodString;
        models: z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            name: z.ZodString;
            description: z.ZodOptional<z.ZodString>;
            reasoningEfforts: z.ZodArray<z.ZodObject<{
                id: z.ZodString;
                name: z.ZodString;
            }, z.core.$strict>>;
        }, z.core.$strict>>;
    }, z.core.$strict>>;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"deleted">;
    sessionId: z.ZodString;
    sourceSessionId: z.ZodString;
    topicId: z.ZodNumber;
    cleanup: z.ZodEnum<{
        pending: "pending";
        complete: "complete";
    }>;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"document">;
    document: z.ZodObject<{
        documentId: z.ZodString;
        title: z.ZodString;
        format: z.ZodEnum<{
            text: "text";
            markdown: "markdown";
        }>;
        size: z.ZodNumber;
        importedAt: z.ZodNumber;
    }, z.core.$strict>;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"documents">;
    documents: z.ZodArray<z.ZodObject<{
        documentId: z.ZodString;
        title: z.ZodString;
        format: z.ZodEnum<{
            text: "text";
            markdown: "markdown";
        }>;
        size: z.ZodNumber;
        importedAt: z.ZodNumber;
    }, z.core.$strict>>;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"document-content">;
    document: z.ZodObject<{
        documentId: z.ZodString;
        title: z.ZodString;
        format: z.ZodEnum<{
            text: "text";
            markdown: "markdown";
        }>;
        content: z.ZodString;
        truncated: z.ZodBoolean;
        page: z.ZodDefault<z.ZodNumber>;
        pageCount: z.ZodDefault<z.ZodNumber>;
    }, z.core.$strict>;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"teacher">;
    suggestion: z.ZodNullable<z.ZodObject<{
        sourceSessionId: z.ZodString;
        turn: z.ZodNumber;
        title: z.ZodString;
        point: z.ZodString;
    }, z.core.$strict>>;
}, z.core.$strict>], "kind">;
export type CiteCiterResponse = z.infer<typeof citeCiterResponseSchema>;
/** Fields whose canonical serialization defines evidence identity. */
export type CitationIdentity = Omit<CitationDraft, 'selectionFingerprint'> & {
    readonly entry?: CitationEntry;
};
/** Serialize the identity-bearing fields. Legacy drafts without an entry keep their v3 identity. */
export declare function canonicalCitationIdentity(citation: CitationIdentity): string;
export {};
