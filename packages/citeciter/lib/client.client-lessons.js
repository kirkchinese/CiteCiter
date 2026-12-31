window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.client-lessons.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const UNSEEN_MS = 1e4;
let current = /* @__PURE__ */ new Map();
const listeners = /* @__PURE__ */ new Set();
const set = (next) => {
	current = next;
	for (const listener of [...listeners]) listener();
};
const lessons = {
	getSnapshot: () => current,
	subscribe(listener) {
		listeners.add(listener);
		return () => {
			listeners.delete(listener);
		};
	}
};
function lessonAsked(topicId, opens, at = Date.now()) {
	set(new Map(current).set(topicId, {
		at,
		opens
	}));
}
function lessonOver(topicId) {
	const next = new Map(current);
	if (!next.delete(topicId)) return false;
	set(next);
	return true;
}
function lessonLost(lesson, ran, now = Date.now()) {
	return ran || now - lesson.at > UNSEEN_MS;
}

Object.defineProperty(exports, 'lessonAsked', {
  enumerable: true,
  get: function () {
    return lessonAsked;
  }
});
Object.defineProperty(exports, 'lessonLost', {
  enumerable: true,
  get: function () {
    return lessonLost;
  }
});
Object.defineProperty(exports, 'lessonOver', {
  enumerable: true,
  get: function () {
    return lessonOver;
  }
});
Object.defineProperty(exports, 'lessons', {
  enumerable: true,
  get: function () {
    return lessons;
  }
});
return module.exports; } });
