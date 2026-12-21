import { z } from "zod";

//#region .build/host/shared/protocol.js
/**
* Wire contract between the Citer Host and its browser face: identities, Remote inputs, results and stream frames.
* Every Remote call is validated with these schemas at the wire boundary by the Typert strict codecs (see `typert.ts`).
*/
/** npm package that owns the Remote methods, the client bundle and the Typert type symbols. */
const PACKAGE = "@kirkchinese/dsh-citeciter";
/** Cordis service key and Remote namespace of the Citer Host. */
const SERVICE = "citeciter";
/** A DSH Session id (Topic or source) at the wire boundary: no path separators or control characters. */
const sessionIdSchema = z.string().min(1).max(200).regex(/^[^/\\\u0000-\u001f]+$/u);
/** Display text the Host stores for a Topic, such as its title. */
const titleSchema = z.string().max(500);
/** Who chose a Topic title: the quoted excerpt, the host title service, or the user. */
const titleSourceSchema = z.enum([
	"excerpt",
	"provider",
	"user"
]);
/** One Topic as catalog rows and the Topic list show it. Times are epoch milliseconds. */
const topicSummarySchema = z.object({
	topicId: sessionIdSchema,
	sourceId: sessionIdSchema,
	title: titleSchema,
	titleSource: titleSourceSchema,
	archived: z.boolean(),
	createdAt: z.number().int().nonnegative(),
	updatedAt: z.number().int().nonnegative(),
	running: z.boolean(),
	attention: z.boolean(),
	document: z.object({
		documentId: z.string().min(1).max(200),
		title: titleSchema
	}).optional(),
	lecture: z.object({
		scenes: z.number().int().nonnegative(),
		beats: z.number().int().nonnegative()
	}).optional()
});
/** `topics` input: the catalog of one source Session. */
const topicsInputSchema = z.object({
	sourceId: sessionIdSchema,
	includeArchived: z.boolean()
});
/** `topics` frames: one baseline per stream generation, then O(1) changes. */
const topicsFrameSchema = z.discriminatedUnion("type", [
	z.object({
		type: z.literal("baseline"),
		topics: z.array(topicSummarySchema),
		activeTopicId: sessionIdSchema.nullable()
	}),
	z.object({
		type: z.literal("upsert"),
		topic: topicSummarySchema
	}),
	z.object({
		type: z.literal("remove"),
		topicId: sessionIdSchema
	}),
	z.object({
		type: z.literal("active"),
		topicId: sessionIdSchema.nullable()
	})
]);
/** Evidence quoted from the source conversation. Document evidence arrives with the reader integration. */
const evidenceInputSchema = z.object({
	kind: z.literal("chat"),
	text: z.string().min(1).max(2e4),
	messageId: z.string().min(1).max(200).optional()
});
/** `prepare` input: find or create the Topic a draft goes to. Never sends. */
const prepareInputSchema = z.object({
	sourceId: sessionIdSchema,
	target: z.union([
		z.literal("active"),
		z.literal("new"),
		z.object({ topicId: sessionIdSchema })
	]),
	evidence: evidenceInputSchema.optional(),
	title: titleSchema.optional()
});
/** `prepare` result. */
const prepareResultSchema = z.object({
	topicId: sessionIdSchema,
	created: z.boolean(),
	evidenceId: z.string().min(1).max(200).optional()
});
/** Input naming one Topic. */
const topicInputSchema = z.object({ topicId: sessionIdSchema });
/** `attach` frames: `ready` once the Topic agent is resident for this lease, then residency changes. */
const attachFrameSchema = z.discriminatedUnion("type", [z.object({
	type: z.literal("ready"),
	topicId: sessionIdSchema,
	restored: z.boolean()
}), z.object({
	type: z.literal("state"),
	residency: z.enum(["resident", "running"])
})]);
/** Preset action identity, such as `explain`. */
const presetIdSchema = z.string().min(1).max(64).regex(/^[a-z][a-z0-9-]*$/u);
/** `deliver` input: an explicit preset action with direct-send delivery. */
const deliverInputSchema = z.object({
	topicId: sessionIdSchema,
	preset: presetIdSchema,
	evidenceId: z.string().min(1).max(200).optional(),
	text: z.string().min(1).max(2e4).optional()
});
/** `deliver` result: accepted with the host request id, or a typed refusal. Never retried by the Host. */
const deliverResultSchema = z.discriminatedUnion("accepted", [z.object({
	accepted: z.literal(true),
	requestId: z.string().min(1).max(200)
}), z.object({
	accepted: z.literal(false),
	reason: z.enum([
		"running",
		"unavailable",
		"unknown-preset"
	])
})]);
/** `rename` input. */
const renameInputSchema = z.object({
	topicId: sessionIdSchema,
	title: titleSchema.regex(/\S/u)
});
/** `archive` input. */
const archiveInputSchema = z.object({
	topicId: sessionIdSchema,
	archived: z.boolean()
});
/** Result of `rename` and `archive`: the updated catalog row. */
const topicResultSchema = z.object({ topic: topicSummarySchema });
/** `delete` input: `confirm` must repeat the exact Topic id. */
const deleteInputSchema = z.object({
	topicId: sessionIdSchema,
	confirm: sessionIdSchema
});
/** `delete` result. */
const deleteResultSchema = z.object({ deleted: z.literal(true) });

//#endregion
export { deleteInputSchema as a, deliverResultSchema as c, renameInputSchema as d, topicInputSchema as f, topicsInputSchema as h, attachFrameSchema as i, prepareInputSchema as l, topicsFrameSchema as m, SERVICE as n, deleteResultSchema as o, topicResultSchema as p, archiveInputSchema as r, deliverInputSchema as s, PACKAGE as t, prepareResultSchema as u };
