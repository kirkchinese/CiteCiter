/** Host entry: native Topics, their settings and the browser Remote API. */
import type { Context } from '@deepseek-ai/cordis';
import { type SettingsReader } from './host-settings-adapter.ts';
import { TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol';
import z from '@deepseek-ai/schemastery';
import { type UpdateCheckResponse } from './update.ts';
import { type CiteCiterRequest, type CiteCiterResponse } from './topic.ts';
/** Cordis/Typert package identity. */
export declare const name = "@kirkchinese/dsh-citeciter";
/** Host services used to compose native Topic sessions. */
export declare const inject: readonly ["llm", "sessionQuery", "agents", "agentPresets", "sessionController", "systemPrompt", "tools", "sandboxPolicy", "sessions", "sessionData", "sessionPersistence", "sessionTitle", "attachments"];
/** Host settings identity shared with the browser settings scope. */
export declare const CITECITER_SETTINGS_NS: "citeciter";
/** Native settings schema for new Topics and the companion panel. */
export declare const CITECITER_SETTINGS_SCHEMA: z<object>;
/**
 * Root-scoped Remote service owning Topic metadata and native Topic contributions. It has no init step: DSH waits
 * for every plugin's init before it shows its window, and the Topic runtime reads the Session store as it starts.
 * Each request waits for the runtime instead, so an early browser call only waits longer.
 */
export declare class CiteCiterHost extends TypertRemoteService {
    static inject: readonly ["llm", "sessionQuery", "agents", "agentPresets", "sessionController", "systemPrompt", "tools", "sandboxPolicy", "sessions", "sessionData", "sessionPersistence", "sessionTitle", "attachments"];
    static Config: z<object, object, "volatile">;
    private readonly topics;
    private readonly updates;
    private readonly service;
    private releaseService;
    constructor(ctx: Context, config: SettingsReader);
    /** Resolve one create/ask command into a committed Topic snapshot. */
    private topicSnapshot;
    /** Validate and execute one strict Topic command. */
    request(rawRequest: CiteCiterRequest, signal: AbortSignal): Promise<CiteCiterResponse>;
    /** Check npm for an installable stable version without changing this installation. */
    checkUpdate(signal: AbortSignal): Promise<UpdateCheckResponse>;
}
/** Register optional settings and mount the Host Remote service. */
export declare function apply(ctx: Context): Promise<void>;
export type { CiteCiterService } from './service.ts';
export { updateCheckErrorCodeSchema, updateCheckResponseSchema } from './update.ts';
export type { UpdateCheckErrorCode, UpdateCheckResponse } from './update.ts';
export type { CiteCiterRequest, CiteCiterResponse, CiteCiterSettings, CitationSelectionClaim, CitationEntry, CitationEvidence, CitationRecord, DocumentContent, DocumentEvidenceClaim, DocumentFormat, DocumentSummary, ToolEvidenceClaim, TopicSnapshot, TopicSummary, } from './topic.ts';
export default CiteCiterHost;
