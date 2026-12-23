window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.pictures.js", deps: ["./client.shared-notes.js","./client.workspace-lecture-engine-src-version.js","./client.workspace-lecture-engine-src-player-feed.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_notes = require('./client.shared-notes.js');
const require_src = require('./client.workspace-lecture-engine-src-version.js');
const require_session = require('./client.workspace-lecture-engine-src-player-feed.js');

//#region src/client/notes/pictures.ts
async function endFrame(player, end, signal) {
	const stop = new AbortController();
	const timeout = setTimeout(() => stop.abort(), 15e3);
	const lifetime = AbortSignal.any([signal, stop.signal]);
	try {
		return await Promise.race([player.capture([Math.max(0, end - .01)], 1600, 900), new Promise((_, reject) => lifetime.addEventListener("abort", () => reject(lifetime.reason), { once: true }))]);
	} finally {
		clearTimeout(timeout);
		stop.abort();
	}
}
async function* pictures(remote, topicId, scenes, signal) {
	const player = new require_session.LecturePlayer();
	const stream = new AbortController();
	try {
		for await (const frame of remote.lecture({ topicId }, AbortSignal.any([signal, stream.signal]))) {
			if (frame.type !== "baseline") return;
			player.load(frame.calls.flatMap((call) => require_session.feedCall(call) ?? []), frame.legacy);
			break;
		}
	} finally {
		stream.abort();
	}
	const channel = await require_session.createRenderer({
		canvas: document.createElement("canvas"),
		width: 1600,
		height: 900,
		workerSource: require_session.lecture_worker_js_default,
		theme: "chalk",
		loadMath: async () => require_src.textMathProvider
	});
	try {
		player.attach(channel);
		const timeline = player.timeline();
		for (const [index, { key, title }] of scenes.entries()) {
			signal.throwIfAborted();
			const scene = timeline.scenes[index];
			if (scene?.id !== key || scene.title !== title) continue;
			const blob = (await endFrame(player, timeline.sceneStart[index + 1] ?? timeline.duration, signal))[0];
			if (!blob || blob.size > 2097152) continue;
			const bytes = new Uint8Array(await blob.arrayBuffer());
			let data = "";
			for (let i = 0; i < bytes.length; i += 32768) data += String.fromCharCode(...bytes.subarray(i, i + 32768));
			yield {
				scene: key,
				png: btoa(data),
				index
			};
		}
	} finally {
		player.dispose();
		channel.dispose();
	}
}

//#endregion
exports.pictures = pictures;
return module.exports; } });
