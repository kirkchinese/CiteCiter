window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.client-board-board-model.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const ems = (text) => [...text].reduce((sum, c) => sum + (c > "⹿" ? 1 : .55), 0);
function longChoices(choices) {
	return choices.some((choice) => ems(choice) > 28);
}
function readingTime(text) {
	return Math.max(5e3, 1500 + Math.round(ems(text) * 180));
}
const BOARD_SPEEDS = [
	.5,
	.75,
	1,
	1.25,
	1.5,
	1.75,
	2
];
function sceneTitle(raw) {
	const title = raw?.trim();
	return title && title !== "Lecture" ? title : void 0;
}
function sceneNames(scenes, fallback) {
	const titles = scenes.map((scene) => sceneTitle(scene.title));
	const numbered = titles.filter((title) => title === void 0).length > 1;
	let number = 0;
	return titles.map((title) => title ?? (numbered ? `${fallback} ${++number}` : fallback));
}
const record = (value) => value !== null && typeof value === "object" && !Array.isArray(value) ? value : void 0;
function argsSummary(argsRaw) {
	let parsed;
	try {
		parsed = JSON.parse(argsRaw);
	} catch (_partialArguments) {
		return {
			scene: "",
			total: 0
		};
	}
	const args = record(parsed);
	const title = record(args?.["scene"] ?? args?.["part"])?.["title"];
	const beats = args?.["beats"];
	return {
		scene: typeof title === "string" ? title.slice(0, 120) : "",
		total: Array.isArray(beats) ? beats.length : 0
	};
}
function lectureCardModel(result, argsRaw) {
	const args = argsSummary(argsRaw);
	const meta = record(result.meta);
	const title = meta?.["sceneTitle"];
	const scene = typeof title === "string" && title !== "" ? title.slice(0, 120) : args.scene;
	if (result.interrupted) return {
		state: "stopped",
		scene,
		accepted: 0,
		total: args.total,
		message: ""
	};
	if (result.isError) {
		const line = result.text.split("\n").find((part) => part.trim() !== "") ?? "";
		return {
			state: "error",
			scene,
			accepted: 0,
			total: args.total,
			message: line.slice(0, 200)
		};
	}
	const accepted = typeof meta?.["accepted"] === "number" ? meta["accepted"] : args.total;
	const total = Math.max(typeof meta?.["total"] === "number" ? meta["total"] : args.total, accepted);
	return {
		state: accepted < total ? "partial" : "ok",
		scene,
		accepted,
		total,
		message: ""
	};
}
function clock(ms) {
	const s = Math.max(0, Math.floor(ms / 1e3));
	return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

Object.defineProperty(exports, 'BOARD_SPEEDS', {
  enumerable: true,
  get: function () {
    return BOARD_SPEEDS;
  }
});
Object.defineProperty(exports, 'clock', {
  enumerable: true,
  get: function () {
    return clock;
  }
});
Object.defineProperty(exports, 'lectureCardModel', {
  enumerable: true,
  get: function () {
    return lectureCardModel;
  }
});
Object.defineProperty(exports, 'longChoices', {
  enumerable: true,
  get: function () {
    return longChoices;
  }
});
Object.defineProperty(exports, 'readingTime', {
  enumerable: true,
  get: function () {
    return readingTime;
  }
});
Object.defineProperty(exports, 'sceneNames', {
  enumerable: true,
  get: function () {
    return sceneNames;
  }
});
Object.defineProperty(exports, 'sceneTitle', {
  enumerable: true,
  get: function () {
    return sceneTitle;
  }
});
return module.exports; } });
