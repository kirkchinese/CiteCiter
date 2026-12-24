window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.workspace-lecture-engine-src-code-types.js", deps: ["./client.workspace-lecture-engine-src-version.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
require('./client.workspace-lecture-engine-src-version.js');

//#region ../lecture-engine/src/code/types.ts
const TOKEN_CLASSES = [
	"plain",
	"keyword",
	"control",
	"string",
	"number",
	"comment",
	"function",
	"type",
	"variable",
	"property",
	"constant",
	"operator",
	"tag",
	"attribute",
	"regexp",
	"escape"
];

//#endregion
//#region \0citeciter-css:src/client/code/editor.module.css.mjs
var editor_module_css_default = {
	"body": "HeF9Wa_body",
	"card": "HeF9Wa_card",
	"column": "HeF9Wa_column",
	"columns": "HeF9Wa_columns",
	"compare": "HeF9Wa_compare",
	"connector": "HeF9Wa_connector",
	"crumbs": "HeF9Wa_crumbs",
	"editor": "HeF9Wa_editor",
	"explorer": "HeF9Wa_explorer",
	"file": "HeF9Wa_file",
	"files": "HeF9Wa_files",
	"filler": "HeF9Wa_filler",
	"gap": "HeF9Wa_gap",
	"heading": "HeF9Wa_heading",
	"icon": "HeF9Wa_icon",
	"links": "HeF9Wa_links",
	"main": "HeF9Wa_main",
	"map": "HeF9Wa_map",
	"mask": "HeF9Wa_mask",
	"name": "HeF9Wa_name",
	"narration": "HeF9Wa_narration",
	"outline": "HeF9Wa_outline",
	"overview": "HeF9Wa_overview",
	"page": "HeF9Wa_page",
	"paper": "HeF9Wa_paper",
	"resume": "HeF9Wa_resume",
	"row": "HeF9Wa_row",
	"scroll": "HeF9Wa_scroll",
	"sketch": "HeF9Wa_sketch",
	"source": "HeF9Wa_source",
	"status": "HeF9Wa_status",
	"tab": "HeF9Wa_tab",
	"tabbar": "HeF9Wa_tabbar",
	"tabs": "HeF9Wa_tabs",
	"title": "HeF9Wa_title",
	"toggle": "HeF9Wa_toggle",
	"unavailable": "HeF9Wa_unavailable",
	"viewport": "HeF9Wa_viewport",
	"walkthrough": "HeF9Wa_walkthrough"
};

//#endregion
//#region src/client/code/diff.ts
function diffRows(lines, split) {
	const rows = [];
	const index = {
		old: /* @__PURE__ */ new Map(),
		new: /* @__PURE__ */ new Map()
	};
	const changes = [];
	const removed = [];
	const added = [];
	let previousOld;
	let previousNew;
	let changing = false;
	let columns = 0;
	function push(before, after) {
		if (before?.old !== void 0) index.old.set(before.old, rows.length);
		if (after?.new !== void 0) index.new.set(after.new, rows.length);
		rows.push({
			old: before,
			new: after
		});
	}
	function flush() {
		for (let i = 0; i < Math.max(removed.length, added.length); i++) push(removed[i], added[i]);
		removed.length = added.length = 0;
		changing = false;
	}
	for (const line of lines) {
		if (line.old !== void 0 && previousOld !== void 0 && line.old > previousOld + 1 || line.new !== void 0 && previousNew !== void 0 && line.new > previousNew + 1) {
			flush();
			push();
			previousOld = previousNew = void 0;
		}
		previousOld = line.old ?? previousOld;
		previousNew = line.new ?? previousNew;
		const width = line.text.replace(/\t/g, "    ").replace(/[^\x00-\x7f]/g, "  ").length;
		columns = Math.max(columns, width);
		if (line.kind === "context") {
			flush();
			push(line, line);
		} else {
			if (!changing) changes.push(rows.length);
			changing = true;
			if (!split) push(line.kind === "remove" ? line : void 0, line.kind === "add" ? line : void 0);
			else (line.kind === "remove" ? removed : added).push(line);
		}
	}
	flush();
	return {
		rows,
		index,
		changes,
		columns,
		split
	};
}
function rangeOf(diff, range) {
	const side = diff.index[range.side];
	const first = side.get(range.from);
	const last = side.get(range.to);
	return first === void 0 || last === void 0 ? void 0 : {
		first,
		last
	};
}
function selectionOf(diff, file, look) {
	const range = rangeOf(diff, look);
	if (!range) return;
	const { first, last } = range;
	const { side, from: line } = look;
	const code = diff.rows.slice(first, last + 1).flatMap((row) => row[side]?.text ?? []).join("\n");
	const path = side === "old" ? file.from ?? file.path : file.path;
	const target = diff.rows[first]?.[side]?.new;
	return {
		quote: {
			path,
			line,
			...look.to > line ? { to: look.to } : {},
			side,
			code
		},
		current: file.status !== "deleted" && target !== void 0 ? {
			path: file.path,
			line: target
		} : void 0
	};
}
function shotRows(diff, shot) {
	const slice = rangeOf(diff, shot);
	const look = shot.look && rangeOf(diff, shot.look);
	return {
		lit: !slice ? look : !look ? slice : {
			first: Math.min(slice.first, look.first),
			last: Math.max(slice.last, look.last)
		},
		look,
		target: look ?? slice,
		side: shot.look?.side ?? (shot.state === "old" ? "old" : shot.side)
	};
}
function lineSpans({ text, tokens = [], marks = [] }, cols) {
	const spans = [];
	let end = 0;
	let token = "plain";
	let run = 0;
	let mark = 0;
	for (let start = 0; start < text.length;) {
		while (end <= start && run < tokens.length) {
			end += tokens[run] ?? 0;
			token = TOKEN_CLASSES[tokens[run + 1] ?? 0] ?? "plain";
			run += 2;
		}
		if (end <= start) {
			end = text.length;
			token = "plain";
		}
		while (mark < marks.length && (marks[mark]?.[1] ?? 0) <= start) mark++;
		const pair = marks[mark];
		const changed = !!pair && pair[0] <= start;
		const underlined = !!cols && cols[0] <= start && start < cols[1];
		const stop = Math.min(end, text.length, pair ? pair[changed ? 1 : 0] : Infinity, cols && cols[1] > start ? cols[underlined ? 1 : 0] : Infinity);
		spans.push({
			text: text.slice(start, stop),
			token,
			changed,
			underlined
		});
		start = stop;
	}
	return spans;
}

//#endregion
Object.defineProperty(exports, 'diffRows', {
  enumerable: true,
  get: function () {
    return diffRows;
  }
});
Object.defineProperty(exports, 'editor_module_css_default', {
  enumerable: true,
  get: function () {
    return editor_module_css_default;
  }
});
Object.defineProperty(exports, 'lineSpans', {
  enumerable: true,
  get: function () {
    return lineSpans;
  }
});
Object.defineProperty(exports, 'selectionOf', {
  enumerable: true,
  get: function () {
    return selectionOf;
  }
});
Object.defineProperty(exports, 'shotRows', {
  enumerable: true,
  get: function () {
    return shotRows;
  }
});
return module.exports; },
meta: () => ({ stylesheets: {
  "src/client/code/editor.module.css": { text: (context) => `.HeF9Wa_editor{--paper:#fff;--sidebar:#f8f8f8;--border:#e5e5e5;--ink:#3b3b3b;--subtle:#666;--blue:#005fb8;--selected:#e8e8e8;--added-ink:#247136;--removed-ink:#b42323;--warning:#935800;--highlight:#b47600;--badge:#f7cc64;--link:#005fb8;--added:#9bb95533;--removed:#ff00001a;--added-word:#9ccc2c40;--removed-word:#f003;--keyword:#00f;--control:#af00db;--string:#a31515;--number:#098658;--comment:green;--function:#795e26;--type:#267f99;--variable:#001080;--constant:#0070c1;--operator:#000;--tag:maroon;--attribute:#e50000;--regexp:#811f3f;--escape:#e00;--hover:color-mix(in srgb, var(--ink) 7%, transparent);--border-strong:color-mix(in srgb, var(--ink) 24%, var(--paper));--card:#fff;--sketch:#1d2b27;isolation:isolate;background:var(--paper);width:100%;min-width:0;height:100%;min-height:0;color:var(--ink);font:13px/20px var(--dsw-font-family,system-ui, sans-serif);display:flex;position:relative;overflow:hidden}body[data-ds-dark-theme] .HeF9Wa_editor{--paper:#1f1f1f;--sidebar:#181818;--border:#2b2b2b;--ink:#ccc;--subtle:#aaa;--blue:#388be9;--selected:#04395e;--added-ink:#81c995;--removed-ink:#f78c86;--warning:#ffbf83;--highlight:#f3ce77;--link:#84bcff;--removed:#f003;--added-word:#9ccc2c33;--keyword:#569cd6;--control:#c586c0;--string:#ce9178;--number:#b5cea8;--comment:#6a9955;--function:#dcdcaa;--type:#4ec9b0;--variable:#9cdcfe;--constant:#4fc1ff;--operator:#d4d4d4;--tag:#569cd6;--attribute:#9cdcfe;--regexp:#d16969;--escape:#d7ba7d;--card:#252526;--sketch:transparent}.HeF9Wa_editor,.HeF9Wa_editor *{box-sizing:border-box}.HeF9Wa_editor button:not(:disabled){cursor:pointer}.HeF9Wa_editor:focus-visible,.HeF9Wa_editor :focus-visible{outline:1px solid var(--blue);outline-offset:-1px}.HeF9Wa_tabbar button,.HeF9Wa_file,.HeF9Wa_crumbs button,.HeF9Wa_card button,.HeF9Wa_unavailable button{font:inherit;color:inherit;background:0 0;border:none;padding:0}.HeF9Wa_explorer{background:var(--sidebar);border-right:1px solid var(--border);flex-direction:column;flex:0 0 clamp(244px,18%,300px);min-width:0;padding-block:10px;display:flex}.HeF9Wa_files{flex:none;max-height:38%;overflow:auto}.HeF9Wa_outline{min-height:0;overflow:auto}.HeF9Wa_mask{z-index:2;background:#0002;position:absolute;inset:0}.HeF9Wa_explorer[data-overlay]{z-index:3;width:min(300px,86%);position:absolute;inset:0 auto 0 0;box-shadow:3px 0 12px #0002}.HeF9Wa_heading,.HeF9Wa_file,.HeF9Wa_tabbar,.HeF9Wa_tabs,.HeF9Wa_tab,.HeF9Wa_toggle,.HeF9Wa_crumbs,.HeF9Wa_status,.HeF9Wa_title,.HeF9Wa_links{align-items:center;display:flex}.HeF9Wa_heading{text-transform:uppercase;justify-content:space-between;padding:6px 16px;font-size:11px;font-weight:600}.HeF9Wa_heading>span{font-size:12px;font-weight:400}.HeF9Wa_file,.HeF9Wa_tabbar .HeF9Wa_tab{gap:8px}.HeF9Wa_file{width:100%;height:26px;padding:0 16px}.HeF9Wa_file:hover,.HeF9Wa_tabbar button:hover,.HeF9Wa_crumbs button:hover{background:var(--hover)}.HeF9Wa_file[aria-current]{background:color-mix(in srgb, var(--ink) 14%, transparent);box-shadow:inset 2px 0 var(--blue)}.HeF9Wa_file [data-status]{color:var(--warning);margin-left:auto;font-size:12px}.HeF9Wa_file [data-status=added]{color:var(--added-ink)}.HeF9Wa_file [data-status=deleted]{color:var(--removed-ink)}.HeF9Wa_icon{color:#fff;background:#647589;border-radius:3px;flex:none;place-items:center;min-width:16px;height:16px;padding:0 2px;font:600 9px/1 system-ui,sans-serif;display:grid}.HeF9Wa_icon[data-lang^=ts],.HeF9Wa_icon[data-lang^=typescript]{background:#296fbb}.HeF9Wa_icon[data-lang=css],.HeF9Wa_icon[data-lang=scss]{background:#7155a1}.HeF9Wa_icon[data-lang=javascript],.HeF9Wa_icon[data-lang=json]{color:#272727;background:#e6c746}.HeF9Wa_name,.HeF9Wa_crumbs>span{white-space:nowrap;text-overflow:ellipsis;text-align:left;direction:rtl;overflow:hidden}.HeF9Wa_main{flex-direction:column;flex:1;min-width:0;display:flex}.HeF9Wa_tabbar{background:var(--sidebar);border-bottom:1px solid var(--border);flex:0 0 36px;min-width:0}.HeF9Wa_tabs{scrollbar-width:thin;flex:1;align-self:stretch;min-width:0;overflow:auto hidden}.HeF9Wa_tabbar .HeF9Wa_tab,.HeF9Wa_tabbar .HeF9Wa_toggle{border-right:1px solid var(--border);flex:none;height:100%;padding:0 14px}.HeF9Wa_tabbar .HeF9Wa_toggle{gap:6px;padding:0 10px}.HeF9Wa_tabbar .HeF9Wa_tab{max-width:280px;color:var(--subtle)}.HeF9Wa_tabbar .HeF9Wa_tab[aria-current]{color:var(--ink);background:var(--paper);box-shadow:inset 0 2px var(--blue)}.HeF9Wa_tabbar .HeF9Wa_tab .HeF9Wa_name+span{color:var(--subtle);white-space:nowrap}.HeF9Wa_tabbar .HeF9Wa_resume{corner-shape:round;background:var(--selected);color:var(--link);border-radius:99px;flex:none;margin:0 8px;padding:2px 10px;font-weight:500}.HeF9Wa_crumbs,.HeF9Wa_status{color:var(--subtle);gap:12px;padding:0 12px;font-size:12px}.HeF9Wa_crumbs{flex:none;min-height:28px}.HeF9Wa_crumbs>span{flex:1}.HeF9Wa_crumbs button{color:var(--link);flex:none;min-height:24px}.HeF9Wa_crumbs button[aria-label]{width:26px;color:var(--ink);font-size:16px}.HeF9Wa_status{background:var(--sidebar);border-top:1px solid var(--border);flex-wrap:wrap;flex:none;row-gap:0}.HeF9Wa_status>:last-child{margin-left:auto}.HeF9Wa_viewport,.HeF9Wa_unavailable{flex:1;min-height:0;position:relative;overflow:hidden;container-type:size}.HeF9Wa_body{display:flex}.HeF9Wa_scroll{overflow-anchor:none;overscroll-behavior:contain;min-width:0;font:13px/20px var(--ds-font-family-code,Consolas, monospace);font-variant-ligatures:none;scrollbar-width:thin;tab-size:4;flex:1;overflow:auto;container-type:inline-size}.HeF9Wa_paper{min-height:100%}.HeF9Wa_columns{width:100cqw;display:flex;position:sticky;left:0}.HeF9Wa_column{flex:1;min-width:0;overflow:clip}.HeF9Wa_column+.HeF9Wa_column{border-left:1px solid var(--border)}.HeF9Wa_row,.HeF9Wa_filler,.HeF9Wa_gap{height:20px}.HeF9Wa_filler{background:linear-gradient(135deg, var(--hover) 25%, transparent 25% 50%, var(--hover) 50% 75%, transparent 75%) 0 0/20px 20px;user-select:none}.HeF9Wa_gap{background:var(--hover);user-select:none}.HeF9Wa_gap:before{content:"⋯";color:var(--subtle);padding-left:32px}.HeF9Wa_row{white-space:pre;cursor:text;user-select:text;padding-left:68px;position:relative}.HeF9Wa_row:before,.HeF9Wa_row:after{content:attr(data-line);text-align:right;color:#6e7681;user-select:none;cursor:pointer;width:44px;position:absolute;left:0}.HeF9Wa_row:after{content:"";width:60px;top:0}.HeF9Wa_row[data-kind=add]{background:var(--added)}.HeF9Wa_row[data-kind=remove]{background:var(--removed)}.HeF9Wa_row[data-kind=add]:after{content:"+";color:var(--added-ink)}.HeF9Wa_row[data-kind=remove]:after{content:"−";color:var(--removed-ink)}.HeF9Wa_row[data-kind=add] [data-changed]{background:var(--added-word)}.HeF9Wa_row[data-kind=remove] [data-changed]{background:var(--removed-word)}.HeF9Wa_row[data-dim]{opacity:.45}.HeF9Wa_row[data-ring]{--edges:inset 1.5px 0 var(--highlight), inset -1.5px 0 var(--highlight);box-shadow:var(--edges)}.HeF9Wa_row[data-ring=one]{box-shadow:inset 0 0 0 1.5px var(--highlight)}.HeF9Wa_row[data-ring=start]{box-shadow:var(--edges), inset 0 1.5px var(--highlight)}.HeF9Wa_row[data-ring=end]{box-shadow:var(--edges), inset 0 -1.5px var(--highlight)}.HeF9Wa_row[data-selected]{box-shadow:inset 0 0 0 1px var(--blue)}.HeF9Wa_source{height:100%;overflow:clip}.HeF9Wa_source>:first-child{margin-left:var(--offset,0)}.HeF9Wa_source [data-look]{text-decoration:underline 2px var(--highlight);text-underline-offset:2px}.HeF9Wa_source [data-token=keyword]{color:var(--keyword)}.HeF9Wa_source [data-token=control]{color:var(--control)}.HeF9Wa_source [data-token=string]{color:var(--string)}.HeF9Wa_source [data-token=number]{color:var(--number)}.HeF9Wa_source [data-token=comment]{color:var(--comment)}.HeF9Wa_source [data-token=function]{color:var(--function)}.HeF9Wa_source [data-token=type]{color:var(--type)}.HeF9Wa_source [data-token=variable],.HeF9Wa_source [data-token=property]{color:var(--variable)}.HeF9Wa_source [data-token=constant]{color:var(--constant)}.HeF9Wa_source [data-token=operator]{color:var(--operator)}.HeF9Wa_source [data-token=tag]{color:var(--tag)}.HeF9Wa_source [data-token=attribute]{color:var(--attribute)}.HeF9Wa_source [data-token=regexp]{color:var(--regexp)}.HeF9Wa_source [data-token=escape]{color:var(--escape)}.HeF9Wa_map{border-left:1px solid var(--border);cursor:pointer;touch-action:none;flex:0 0 70px;position:relative;overflow:hidden}.HeF9Wa_map svg{pointer-events:none;width:100%;height:100%}.HeF9Wa_map>div{background:var(--hover);pointer-events:none;width:100%;min-height:4px;position:absolute}.HeF9Wa_map:hover>div{background:color-mix(in srgb, var(--ink) 15%, transparent)}.HeF9Wa_connector{background:var(--highlight);pointer-events:none;width:1.5px;position:absolute}.HeF9Wa_connector:before{content:"";background:inherit;corner-shape:round;border-radius:50%;width:8px;height:8px;position:absolute;top:-4px;left:-3px}.HeF9Wa_connector[data-above]:before{top:auto;bottom:-4px}.HeF9Wa_card{background:var(--card);overscroll-behavior:contain;border:1px solid var(--border-strong);border-radius:var(--dsw-radius-md,12px);width:min(540px,70%);max-height:50%;color:var(--dsw-alias-label-primary,var(--ink));font-size:var(--dsh-content-font-size,14px);line-height:calc(24px + var(--dsh-content-font-delta,0px));overflow-wrap:anywhere;user-select:text;padding:12px 16px;position:absolute;overflow:auto;box-shadow:0 12px 36px #0003}.HeF9Wa_card[data-dock]{box-shadow:none;bottom:0;left:50%;transform:translate(-50%)}.HeF9Wa_title{gap:8px;margin-bottom:6px;font-weight:600}.HeF9Wa_title span{corner-shape:round;background:var(--badge);color:#222;border-radius:50%;flex:none;place-items:center;width:20px;height:20px;font-size:12px;line-height:1;display:grid}.HeF9Wa_narration span{color:var(--subtle)}.HeF9Wa_sketch{width:min(100%, 390px, clamp(120px, 50cqh - 155px, 220px) * var(--aspect));aspect-ratio:var(--aspect);margin:8px auto 0}.HeF9Wa_sketch canvas{border-radius:var(--dsw-radius-sm,8px);background:var(--sketch);width:100%;height:100%;display:block}.HeF9Wa_links{background:var(--card);border-top:1px solid var(--border);flex-wrap:wrap;gap:0 18px;margin:10px -16px -12px;padding:6px 16px;position:sticky;bottom:-12px}.HeF9Wa_links:empty{display:none}.HeF9Wa_links button,.HeF9Wa_unavailable button{color:var(--link);font-size:var(--dsh-content-font-size-secondary,13px);min-height:28px}.HeF9Wa_links button:hover,.HeF9Wa_unavailable button:hover{text-decoration:underline}.HeF9Wa_unavailable [role=status]{text-align:center;color:var(--subtle);padding:24px}.HeF9Wa_unavailable [role=status] button{margin-inline:8px}[data-narrow] .HeF9Wa_card{border-width:1px 0 0;border-radius:0;width:100%}[data-narrow] .HeF9Wa_row{padding-left:56px}[data-narrow] .HeF9Wa_row:before{width:35px}[data-narrow] .HeF9Wa_row:after{width:50px}[data-narrow] .HeF9Wa_crumbs{gap:6px}[data-narrow] .HeF9Wa_links{gap:0 12px}[data-narrow] .HeF9Wa_tab{max-width:180px}@container (height<520px) and (width>=560px){.HeF9Wa_card:has(.HeF9Wa_sketch){grid-template-columns:1fr auto;column-gap:12px;display:grid}.HeF9Wa_sketch{width:min(220px, max(82px, 50cqh - 68px) * var(--aspect));grid-area:1/2/3/3;margin:0}.HeF9Wa_links{grid-column:1/-1}}.HeF9Wa_overview{flex-direction:column;flex:1;min-height:0;display:flex}.HeF9Wa_overview>.HeF9Wa_card{flex:none;align-self:center;margin-bottom:16px;position:static;transform:none}.HeF9Wa_overview .HeF9Wa_title{display:none}.HeF9Wa_page{flex:1;min-height:0;overflow:auto}.HeF9Wa_walkthrough{max-width:820px;font-size:var(--dsh-content-font-size,14px);overflow-wrap:anywhere;margin:0 auto;padding:clamp(28px,7%,88px) 32px;line-height:1.6}.HeF9Wa_walkthrough h1{margin:0 0 28px;font-size:2em;font-weight:400;line-height:1.4}.HeF9Wa_walkthrough h2{color:var(--subtle);margin:0 0 4px;font-size:.95em;font-weight:500}.HeF9Wa_compare{gap:20px 40px;margin-bottom:32px;font-size:1.1em;display:flex}.HeF9Wa_compare>div{flex:1}.HeF9Wa_compare>div+div h2{color:var(--added-ink)}.HeF9Wa_walkthrough nav{border-top:1px solid var(--border);padding-top:12px}.HeF9Wa_walkthrough button{text-align:left;width:100%;color:var(--link);font:inherit;background:0 0;border:none;align-items:baseline;gap:12px;padding:10px 8px;display:flex}.HeF9Wa_walkthrough button:hover:not(:disabled){background:var(--hover)}.HeF9Wa_walkthrough button:disabled,.HeF9Wa_walkthrough small{color:var(--subtle)}.HeF9Wa_walkthrough button>:first-child{font-family:var(--ds-font-family-code,Consolas, monospace);text-align:right;min-width:2ch}.HeF9Wa_walkthrough button>[data-verdict]{font:inherit;color:var(--subtle)}.HeF9Wa_walkthrough button>[data-verdict=check]{color:var(--warning)}.HeF9Wa_walkthrough button>:nth-child(2){flex:1}.HeF9Wa_walkthrough button>span:nth-child(3){color:var(--subtle);font:13px/20px var(--ds-font-family-code,Consolas, monospace);max-width:45%}[data-narrow] .HeF9Wa_overview>.HeF9Wa_card{margin:0}[data-narrow] .HeF9Wa_walkthrough{padding:24px 16px}[data-narrow] .HeF9Wa_walkthrough h1{margin-bottom:20px;font-size:1.55em}[data-narrow] .HeF9Wa_compare{flex-direction:column;margin-bottom:20px}[data-narrow] .HeF9Wa_walkthrough button{flex-wrap:wrap;row-gap:2px}[data-narrow] .HeF9Wa_walkthrough button>span:nth-child(3){order:1;width:100%;max-width:100%;padding-left:calc(2ch + 12px)}` },
} }) });
