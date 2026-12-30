window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.shared-board.js", deps: ["./client.shared-ids.js","./client.shared-code.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_ids = require('./client.shared-ids.js');
const require_code = require('./client.shared-code.js');
let zod = require("zod");

const callId = zod.z.string().min(1).max(200);
const record = zod.z.record(zod.z.string(), zod.z.unknown());
const turn = zod.z.int().nonnegative().optional();
const feedCall = zod.z.strictObject({
	callId,
	turn,
	args: record,
	meta: record
});
const legacyCall = zod.z.strictObject({
	callId,
	args: zod.z.unknown()
});
const liveBeat = zod.z.strictObject({
	callId,
	turn,
	scene: record.optional(),
	replaceFrom: zod.z.string().min(1).max(40).optional(),
	spec: record,
	resolved: record
});
const captureJob = zod.z.strictObject({
	jobId: zod.z.uuid(),
	at: zod.z.array(zod.z.number().nonnegative().max(864e5)).min(1).max(4),
	width: zod.z.int().min(320).max(1920),
	height: zod.z.int().min(180).max(1080)
});
const speaker = zod.z.enum([
	"here",
	"elsewhere",
	"available",
	"browser"
]);
const screenState = zod.z.enum([
	"closed",
	"opening",
	"connected",
	"disconnected",
	"expired"
]);
const screenOptions = zod.z.strictObject({
	codeView: zod.z.enum(["board", "editor"]).optional(),
	dark: zod.z.boolean().optional(),
	title: zod.z.string().max(200).optional(),
	language: zod.z.enum(["zh", "en"]),
	captions: zod.z.boolean(),
	speed: zod.z.number().min(.5).max(2),
	motion: zod.z.enum(["full", "reduced"]),
	countdown: zod.z.union([
		zod.z.literal(0),
		zod.z.literal(15),
		zod.z.literal(30),
		zod.z.literal(60)
	]),
	position: zod.z.strictObject({
		scene: zod.z.string().max(40),
		beat: zod.z.string().max(40),
		fraction: zod.z.number().min(0).max(1),
		round: turn,
		resume: zod.z.enum([
			"play",
			"follow",
			"question"
		]).optional()
	}).optional()
});
const overviewPreview = zod.z.strictObject({
	callId,
	title: zod.z.string().min(1).max(120),
	before: zod.z.string().min(1).max(300),
	after: zod.z.string().min(1).max(300),
	plan: zod.z.array(zod.z.string().min(1).max(120)).min(1).max(50)
});
const lectureFrame = zod.z.discriminatedUnion("type", [
	zod.z.strictObject({
		type: zod.z.literal("baseline"),
		material: require_code.codeMaterialSchema.optional(),
		preview: overviewPreview.optional(),
		calls: zod.z.array(feedCall).max(2e3),
		legacy: zod.z.array(legacyCall).max(2e3),
		live: zod.z.array(liveBeat).max(24),
		writing: zod.z.boolean(),
		speaker,
		screen: screenState.optional()
	}),
	zod.z.strictObject({
		type: zod.z.literal("screen"),
		screen: screenState
	}),
	zod.z.strictObject({
		type: zod.z.literal("material"),
		material: require_code.codeMaterialSchema
	}),
	zod.z.strictObject({
		type: zod.z.literal("preview"),
		preview: overviewPreview
	}),
	zod.z.strictObject({
		type: zod.z.literal("speaker"),
		speaker
	}),
	zod.z.strictObject({
		type: zod.z.literal("commit"),
		call: feedCall
	}),
	zod.z.strictObject({
		type: zod.z.literal("live"),
		beat: liveBeat
	}),
	zod.z.strictObject({
		type: zod.z.literal("abort"),
		callId
	}),
	zod.z.strictObject({
		type: zod.z.literal("held"),
		callId,
		reason: zod.z.string().max(1e3)
	}),
	zod.z.strictObject({
		type: zod.z.literal("writing"),
		active: zod.z.boolean()
	}),
	zod.z.strictObject({
		type: zod.z.literal("capture"),
		job: captureJob
	})
]);
const png = zod.z.string().min(1).max(4 * Math.ceil(2097152 / 3)).base64();
const speakInput = zod.z.strictObject({
	topicId: require_ids.sessionIdSchema,
	text: zod.z.string().min(1).max(400),
	voice: zod.z.string().min(1).max(100).optional()
});
const speakFrame = zod.z.discriminatedUnion("type", [
	zod.z.strictObject({
		type: zod.z.literal("format"),
		encoding: zod.z.literal("pcm-s16le"),
		sampleRate: zod.z.int().min(8e3).max(96e3)
	}),
	zod.z.strictObject({
		type: zod.z.literal("audio"),
		data: zod.z.string().max(262144).base64()
	}),
	zod.z.strictObject({
		type: zod.z.literal("failed"),
		code: zod.z.string().max(60),
		message: zod.z.string().max(500)
	})
]);
const speechInfo = zod.z.discriminatedUnion("available", [zod.z.strictObject({
	available: zod.z.literal(true),
	provider: zod.z.string().max(200),
	location: zod.z.enum(["host-local", "cloud"]),
	voices: zod.z.array(zod.z.string().max(100)).max(200)
}), zod.z.strictObject({
	available: zod.z.literal(false),
	reason: zod.z.enum([
		"no-service",
		"no-provider",
		"sign-in-required",
		"failed"
	])
})]);
const BOARD_SCHEMAS = {
	BoardTopicInput: zod.z.strictObject({ topicId: require_ids.sessionIdSchema }),
	BoardScreenInput: zod.z.strictObject({
		topicId: require_ids.sessionIdSchema,
		options: screenOptions.nullable()
	}),
	BoardScreenResult: zod.z.strictObject({ url: zod.z.string().regex(/^http:\/\/127\.0\.0\.1:\d{1,5}\/#[-\w]{43}$/u).nullable() }),
	BoardLectureFrame: lectureFrame,
	BoardCaptureReply: zod.z.strictObject({
		topicId: require_ids.sessionIdSchema,
		jobId: zod.z.uuid(),
		frames: zod.z.array(zod.z.strictObject({
			at: zod.z.number().nonnegative(),
			png
		})).max(4),
		failure: zod.z.string().max(500).optional()
	}),
	BoardCaptureResult: zod.z.strictObject({ ok: zod.z.boolean() }),
	BoardSpeakInput: speakInput,
	BoardSpeakFrame: speakFrame,
	BoardEmpty: zod.z.strictObject({}),
	BoardSpeechInfo: speechInfo
};
const BOARD_METHODS = {
	lecture: {
		mode: "stream",
		input: "BoardTopicInput",
		result: "BoardLectureFrame"
	},
	boardScreen: {
		mode: "unary",
		input: "BoardScreenInput",
		result: "BoardScreenResult"
	},
	claimVoice: {
		mode: "unary",
		input: "BoardTopicInput",
		result: "BoardCaptureResult"
	},
	captureReply: {
		mode: "unary",
		input: "BoardCaptureReply",
		result: "BoardCaptureResult"
	},
	speak: {
		mode: "stream",
		input: "BoardSpeakInput",
		result: "BoardSpeakFrame"
	},
	speechInfo: {
		mode: "unary",
		input: "BoardEmpty",
		result: "BoardSpeechInfo"
	}
};
const BOARD_TAB_KIND = "citeciter-board";
const BOARD_PREFIX = "dsh-resource://citeciter/board/";
const BOARD_ADDRESS_PATTERN = `${BOARD_PREFIX}**`;
function boardAddress(topicId) {
	return `${BOARD_PREFIX}${encodeURIComponent(topicId)}`;
}
function parseBoardAddress(address) {
	if (!address.startsWith(BOARD_PREFIX)) return void 0;
	const encoded = address.slice(31);
	if (encoded === "" || /[/?#]/u.test(encoded)) return void 0;
	let decoded;
	try {
		decoded = decodeURIComponent(encoded);
	} catch (_malformedEscape) {
		return;
	}
	return require_ids.sessionIdSchema.safeParse(decoded).success ? decoded : void 0;
}
const BOARD_TOOLS = {
	lecture: "board_lecture",
	inspect: "board_inspect"
};

Object.defineProperty(exports, 'BOARD_ADDRESS_PATTERN', {
  enumerable: true,
  get: function () {
    return BOARD_ADDRESS_PATTERN;
  }
});
Object.defineProperty(exports, 'BOARD_METHODS', {
  enumerable: true,
  get: function () {
    return BOARD_METHODS;
  }
});
Object.defineProperty(exports, 'BOARD_SCHEMAS', {
  enumerable: true,
  get: function () {
    return BOARD_SCHEMAS;
  }
});
Object.defineProperty(exports, 'BOARD_TAB_KIND', {
  enumerable: true,
  get: function () {
    return BOARD_TAB_KIND;
  }
});
Object.defineProperty(exports, 'BOARD_TOOLS', {
  enumerable: true,
  get: function () {
    return BOARD_TOOLS;
  }
});
Object.defineProperty(exports, 'boardAddress', {
  enumerable: true,
  get: function () {
    return boardAddress;
  }
});
Object.defineProperty(exports, 'parseBoardAddress', {
  enumerable: true,
  get: function () {
    return parseBoardAddress;
  }
});
return module.exports; } });
