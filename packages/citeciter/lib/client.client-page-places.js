window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.client-page-places.js", deps: ["./client.client-follow-ups.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_model = require('./client.client-follow-ups.js');

function conversationsOf(list, archived, origin) {
	const used = [], unused = [];
	for (const id of list.ids) {
		const row = list.byId[id];
		if (!row || row.origin === "side" || row.origin === "subagent" || require_model.isTopicSession(row) || archived.includes(id)) continue;
		(row.blank ? unused : used).push({
			id,
			title: row.displayTitle,
			updatedAt: row.updatedAt
		});
	}
	const newest = (a, b) => b.updatedAt - a.updatedAt;
	return {
		used: used.sort(newest),
		unused: (unused.find((row) => row.id === origin) ?? unused.sort(newest)[0])?.id
	};
}
function stagesOf(row, document) {
	const out = [];
	if (documentOf(row, document) !== void 0) out.push("document");
	if ((row?.lecture?.beats ?? 0) > 0) out.push(row?.code ? "code" : "board");
	return out;
}
function documentOf(row, document) {
	if (document !== void 0) return document;
	const own = row?.document;
	return own?.revision === void 0 ? void 0 : {
		documentId: own.documentId,
		revision: own.revision
	};
}
function stageOf(stages, wanted) {
	return wanted !== void 0 && stages.includes(wanted) ? wanted : stages[0];
}
function chipsOf(facts, t, told) {
	const out = [];
	const next = facts.page + 1;
	if (!told) out.push({
		key: "this",
		label: t("page.chip.this", { n: facts.page }),
		prompt: t("page.chip.thisPrompt", { n: facts.page })
	});
	else if (next <= facts.pageCount) out.push({
		key: "next",
		label: t("page.chip.next", { n: next }),
		prompt: t("page.chip.nextPrompt", { n: next })
	});
	if (facts.unmarked !== void 0) {
		const [a, b] = facts.unmarked, one = a === b;
		out.push({
			key: "marks",
			label: t(one ? "page.chip.marksOne" : "page.chip.marks", {
				a,
				b
			}),
			prompt: t(one ? "page.chip.marksOnePrompt" : "page.chip.marksPrompt", {
				a,
				b
			})
		});
	}
	if (facts.code) out.push({
		key: "code",
		label: t("page.chip.code", {}),
		prompt: t("page.chip.codePrompt", { n: facts.page })
	});
	return out;
}
function unmarkedFrom(page, pageCount, read) {
	let first = page;
	while (first <= pageCount && read.has(first)) first++;
	if (first > pageCount) return void 0;
	let last = first;
	while (last < Math.min(pageCount, first + 3) && !read.has(last + 1)) last++;
	return [first, last];
}
function samePlace(a, b) {
	if (a.documentId !== b.documentId || a.revision !== b.revision) return false;
	const overlap = (p, q) => !!p && !!q && p.start < q.end && q.start < p.end;
	return a.parts.some((p) => b.parts.some((q) => {
		if (p.kind === "page" && q.kind === "page") return p.page === q.page && (overlap(p.quote, q.quote) || p.boxes.some((x) => q.boxes.some((y) => x[0] < y[2] && y[0] < x[2] && x[1] < y[3] && y[1] < x[3])));
		return p.kind === "flow" && q.kind === "flow" && p.unit === q.unit && overlap(p.quote, q.quote);
	}));
}
const CITATION_LINK = /^https?:\/\/cite\.invalid\/([A-Za-z0-9_-]{1,80})$/u;
function citationIdOf(href) {
	return href === null ? void 0 : CITATION_LINK.exec(href)?.[1];
}
function linkRule(scope, ids, declarations) {
	return ids.length ? `${ids.map((id) => `${scope} a[href$="cite.invalid/${id}" i]`).join(", ")} { ${declarations} }` : "";
}

Object.defineProperty(exports, 'chipsOf', {
  enumerable: true,
  get: function () {
    return chipsOf;
  }
});
Object.defineProperty(exports, 'citationIdOf', {
  enumerable: true,
  get: function () {
    return citationIdOf;
  }
});
Object.defineProperty(exports, 'conversationsOf', {
  enumerable: true,
  get: function () {
    return conversationsOf;
  }
});
Object.defineProperty(exports, 'documentOf', {
  enumerable: true,
  get: function () {
    return documentOf;
  }
});
Object.defineProperty(exports, 'linkRule', {
  enumerable: true,
  get: function () {
    return linkRule;
  }
});
Object.defineProperty(exports, 'samePlace', {
  enumerable: true,
  get: function () {
    return samePlace;
  }
});
Object.defineProperty(exports, 'stageOf', {
  enumerable: true,
  get: function () {
    return stageOf;
  }
});
Object.defineProperty(exports, 'stagesOf', {
  enumerable: true,
  get: function () {
    return stagesOf;
  }
});
Object.defineProperty(exports, 'unmarkedFrom', {
  enumerable: true,
  get: function () {
    return unmarkedFrom;
  }
});
return module.exports; } });
