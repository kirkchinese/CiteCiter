window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.editor.js", deps: ["./client.shared-code.js","./client.workspace-lecture-engine-src-code-types.js","./client.board-page.js","./client.parts.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_code = require('./client.shared-code.js');
const require_diff = require('./client.workspace-lecture-engine-src-code-types.js');
const require_board_page = require('./client.board-page.js');
const require_parts = require('./client.parts.js');
let react = require("react");
let react_jsx_runtime = require("react/jsx-runtime");
let react_dom = require("react-dom");

function useSize() {
	const ref = (0, react.useRef)(null);
	const [size, setSize] = (0, react.useState)({
		width: 0,
		height: 0
	});
	(0, react.useLayoutEffect)(() => {
		const node = ref.current;
		if (!node) return;
		const observer = new ResizeObserver(([entry]) => {
			if (!entry) return;
			const box = entry.borderBoxSize[0];
			const width = Math.round(box?.inlineSize ?? entry.contentRect.width);
			const height = Math.round(box?.blockSize ?? entry.contentRect.height);
			setSize((old) => old.width === width && old.height === height ? old : {
				width,
				height
			});
		});
		observer.observe(node);
		return () => {
			observer.disconnect();
		};
	}, []);
	return {
		ref,
		...size
	};
}

function Narration({ text, spoken }) {
	const share = (0, react.useSyncExternalStore)(spoken.subscribe, spoken.getSnapshot);
	const chars = (0, react.useMemo)(() => Array.from(text), [text]);
	const cut = Math.round(chars.length * share);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: require_diff.editor_module_css_default.narration,
		children: [chars.slice(0, cut).join(""), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: chars.slice(cut).join("") })]
	});
}
function Sketch({ attach }) {
	const { ref, width, height } = useSize();
	const [aspect, setAspect] = (0, react.useState)(1.5);
	(0, react.useLayoutEffect)(() => {
		const node = ref.current;
		if (!node || !width || !height) return;
		const canvas = node.ownerDocument.createElement("canvas");
		node.append(canvas);
		const dpr = Math.min(2, devicePixelRatio || 1);
		const detach = attach(canvas, Math.round(width * dpr), Math.round(height * dpr), {
			transparent: true,
			resize: setAspect
		});
		return () => {
			detach();
			canvas.remove();
		};
	}, [
		attach,
		width,
		height,
		ref
	]);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		ref,
		className: require_diff.editor_module_css_default.sketch,
		"aria-hidden": "true",
		style: { "--aspect": aspect }
	});
}
function LineActions({ player, selection }) {
	const { actions, pause, t } = player;
	const { quote, current } = selection;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [actions.ask && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
		type: "button",
		onClick: () => {
			pause();
			actions.ask?.(quote);
		},
		children: t("ask")
	}), actions.openFile && (current ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
		type: "button",
		onClick: () => {
			pause();
			actions.openFile?.(current.path, current.line);
		},
		children: [t("open"), " ↗"]
	}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("small", { children: t("lineRemoved") }))] });
}
function Explanation({ player, selection }) {
	const { moment, outline, actions, t } = player;
	if (!moment) return null;
	const part = outline.parts[moment.part];
	const reason = part?.reason;
	const seq = reason?.quoted && actions.openReason ? reason.seq : void 0;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
		/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: require_diff.editor_module_css_default.title,
			children: [part?.n !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: part.n }), moment.shot?.note ?? part?.title]
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Narration, {
			text: moment.text,
			spoken: player.spoken
		}),
		moment.shot?.sketch && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Sketch, { attach: player.attachSketch }),
		/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: require_diff.editor_module_css_default.links,
			children: [seq !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
				type: "button",
				title: reason?.text,
				onClick: () => {
					player.pause();
					actions.openReason?.(seq);
				},
				children: [t("reason"), " ↗"]
			}), selection && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(LineActions, {
				player,
				selection
			})]
		})
	] });
}

function placeCard(height, card, top, bottom, narrow) {
	const gap = 28;
	if (!narrow && top >= 0 && bottom <= height) {
		if (height - bottom >= card + gap + 8) return {
			dock: false,
			y: bottom + gap,
			line: bottom,
			above: false
		};
		if (top >= card + gap + 8) return {
			dock: false,
			y: top - gap - card,
			line: top,
			above: true
		};
	}
	return {
		dock: true,
		y: height - card,
		line: bottom,
		above: false
	};
}
function mapBands(rows, height) {
	const scale = Math.min(4, height / Math.max(1, rows.length));
	const bands = [];
	rows.forEach((row, i) => {
		const y = Math.floor(i * scale);
		let band = bands.at(-1);
		if (!band || band.y !== y) {
			band = {
				y,
				width: 0,
				add: false,
				remove: false
			};
			bands.push(band);
		}
		band.width = Math.max(band.width, Math.min(72, Math.max(row.old?.text.length ?? 0, row.new?.text.length ?? 0)));
		band.add ||= row.new?.kind === "add";
		band.remove ||= row.old?.kind === "remove";
	});
	return {
		scale,
		bands,
		thickness: Math.max(1, Math.floor(scale * .65))
	};
}

const OVERSCAN = 6;
const Cell = (0, react.memo)(function Cell({ line, side, dim, ring, cols, selected, gap }) {
	if (!line) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		"aria-hidden": "true",
		className: gap ? require_diff.editor_module_css_default.gap : require_diff.editor_module_css_default.filler
	});
	const number = line[side] ?? line.new ?? line.old;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: require_diff.editor_module_css_default.row,
		"data-line": number,
		"data-side": side,
		"data-kind": line.kind,
		"data-dim": dim || void 0,
		"data-ring": ring,
		"data-selected": selected || void 0,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: require_diff.editor_module_css_default.source,
			children: require_diff.lineSpans(line, cols).map((span, i) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				"data-token": span.token,
				"data-changed": span.changed || void 0,
				"data-look": span.underlined || void 0,
				children: span.text
			}, i))
		})
	});
});
function Minimap({ diff, height, top, label, go }) {
	const { scale, drawing } = (0, react.useMemo)(() => {
		const { scale, bands, thickness } = mapBands(diff.rows, height);
		const paths = {
			plain: "",
			add: "",
			remove: ""
		};
		for (const { y, width, add, remove } of bands) {
			const line = `M4 ${y + 1}h${width}`;
			if (add) paths.add += `${line}M78 ${y + 1}h3`;
			if (remove) paths.remove += `${add ? "" : line}M0 ${y + 1}h3`;
			if (!add && !remove) paths.plain += line;
		}
		return {
			scale,
			drawing: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
				"aria-hidden": "true",
				viewBox: `0 0 81 ${height}`,
				preserveAspectRatio: "none",
				strokeWidth: thickness,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
						d: paths.plain,
						stroke: "currentColor",
						opacity: ".35"
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
						d: paths.add,
						stroke: "var(--added-ink)"
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
						d: paths.remove,
						stroke: "var(--removed-ink)"
					})
				]
			})
		};
	}, [diff, height]);
	const thumb = Math.min(height, height * scale / 20);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: require_diff.editor_module_css_default.map,
		title: label,
		onPointerDown: (event) => {
			event.currentTarget.setPointerCapture(event.pointerId);
			go((event.clientY - event.currentTarget.getBoundingClientRect().top) * 20 / scale - height / 2);
		},
		onPointerMove: (event) => {
			if (event.currentTarget.hasPointerCapture(event.pointerId)) go(event.nativeEvent.offsetY * 20 / scale - height / 2);
		},
		children: [drawing, /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { style: {
			top: top * scale / 20,
			height: thumb
		} })]
	});
}
function Viewport({ player, file, lines, narrow, visit, browse, next }) {
	const pane = useSize();
	const card = useSize();
	const scroll = (0, react.useRef)(null);
	const content = (0, react.useRef)(null);
	const [manualTop, setTop] = (0, react.useState)(0);
	const expected = (0, react.useRef)({
		left: 0,
		top: 0
	});
	const split = !narrow && file.status !== "unchanged";
	const diff = (0, react.useMemo)(() => require_diff.diffRows(lines, split), [lines, split]);
	const { moment, t } = player;
	const shot = !visit && moment?.shot?.file === file.key ? moment.shot : void 0;
	const focus = shot && require_diff.shotRows(diff, shot);
	const selection = shot?.look && require_diff.selectionOf(diff, file, shot.look);
	const at = visit?.line !== void 0 ? diff.index[visit.side ?? "new"].get(visit.line) : void 0;
	const anchor = at ?? focus?.target?.first ?? diff.changes[0] ?? 0;
	const center = (height) => Math.max(0, anchor - Math.floor(height / (3 * 20))) * 20;
	const full = pane.height;
	const firstY = anchor * 20 - center(full);
	const lastY = ((focus?.target?.last ?? anchor) + 1) * 20 - center(full);
	const placement = placeCard(full, card.height, firstY, lastY, narrow || !focus?.target);
	const show = !visit && moment !== null;
	const height = Math.max(1, full - (show && placement.dock ? card.height : 0));
	const goal = center(height);
	const side = focus?.side ?? "new";
	const width = pane.width - (narrow ? 0 : 70);
	const beat = moment?.beat;
	const follow = !visit || !!visit.jump;
	const top = follow ? goal : manualTop;
	const jump = visit?.jump ? visit : void 0;
	(0, react.useLayoutEffect)(() => {
		const node = scroll.current;
		if (!node || !follow || width <= 0 || !full) return;
		const delta = node.scrollTop - goal;
		const word = content.current?.querySelector("[data-look]");
		const horizontal = word ? word.offsetLeft + node.scrollLeft - width / (split ? 4 : 2) : 0;
		node.scrollTop = goal;
		node.scrollLeft = Math.max(0, horizontal);
		expected.current = {
			left: node.scrollLeft,
			top: node.scrollTop
		};
		node.style.setProperty("--offset", `${-node.scrollLeft}px`);
		setTop(node.scrollTop);
		if (player.motion === "reduced" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
		const offset = Math.max(-20, Math.min(20, -delta));
		const animation = content.current?.animate([{
			opacity: .55,
			transform: `translateY(${offset}px)`
		}, {
			opacity: 1,
			transform: "none"
		}], {
			duration: 240,
			easing: "ease-out"
		});
		return () => {
			animation?.cancel();
		};
	}, [
		follow,
		jump,
		goal,
		beat,
		width,
		full,
		split,
		player.motion
	]);
	const select = (line, side, jump) => {
		const number = line[side];
		if (number === void 0) return;
		const selection = require_diff.selectionOf(diff, file, {
			side,
			from: number,
			to: number
		});
		if (selection) browse({
			key: file.key,
			line: number,
			side,
			jump,
			selection
		});
	};
	(0, react.useLayoutEffect)(() => {
		next.current = () => {
			const from = at ?? (visit ? Math.floor(top / 20) : focus?.target?.first ?? -1);
			const index = diff.changes.find((i) => i > from) ?? diff.changes[0];
			const row = index === void 0 ? void 0 : diff.rows[index];
			if (row?.new) select(row.new, "new", true);
			else if (row?.old) select(row.old, "old", true);
		};
		return () => {
			next.current = null;
		};
	});
	const start = Math.max(0, Math.floor(top / 20) - OVERSCAN);
	const end = Math.ceil((top + height) / 20) + OVERSCAN;
	const visible = diff.rows.slice(start, end);
	function column(columnSide) {
		return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: require_diff.editor_module_css_default.column,
			children: visible.map((row, i) => {
				const index = start + i;
				const line = split ? row[columnSide] : row.new ?? row.old;
				const cellSide = split ? columnSide : line?.kind === "remove" ? "old" : line?.kind === "context" ? side : "new";
				const lit = focus?.lit;
				const look = focus?.look;
				const ring = !look || cellSide !== side || index < look.first || index > look.last ? void 0 : look.first === look.last ? "one" : index === look.first ? "start" : index === look.last ? "end" : "middle";
				const dim = !!lit && (index < lit.first || index > lit.last || !!shot && shot.state !== "diff" && cellSide !== shot.state && !ring);
				return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Cell, {
					side: cellSide,
					line,
					gap: !row.new && !row.old,
					dim,
					ring,
					selected: at === index && (!split || cellSide === visit?.side),
					cols: ring ? shot?.look?.cols : void 0
				}, index);
			})
		}, columnSide);
	}
	const atLeft = side === "old" && split;
	const pin = atLeft ? width * .27 : split ? width * .73 : width / 2;
	const cardLeft = Math.max(8, Math.min(width - card.width - 8, pin - card.width * (atLeft ? .23 : .77)));
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		ref: pane.ref,
		className: require_diff.editor_module_css_default.viewport,
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: require_diff.editor_module_css_default.body,
				style: { height },
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					ref: scroll,
					className: require_diff.editor_module_css_default.scroll,
					tabIndex: 0,
					role: "region",
					"aria-label": file.path,
					"data-code-scroll": "",
					onScroll: (event) => {
						const node = event.currentTarget;
						const { scrollTop: y, scrollLeft: x } = node;
						if (x === expected.current.left && y === expected.current.top) return;
						if (x !== expected.current.left) node.style.setProperty("--offset", `${-x}px`);
						expected.current = {
							left: x,
							top: y
						};
						const move = () => {
							setTop(y);
							if (follow) browse({ key: file.key });
						};
						if (Math.abs(y - top) >= OVERSCAN * 20) (0, react_dom.flushSync)(move);
						else move();
					},
					onClick: (event) => {
						if (event.currentTarget.ownerDocument.getSelection()?.isCollapsed === false) {
							if (!visit) browse({ key: file.key });
							return;
						}
						const row = event.target.closest("[data-line]");
						if (!row) return;
						const side = row.dataset.side === "old" ? "old" : "new";
						const index = diff.index[side].get(Number(row.dataset.line));
						const line = index !== void 0 && diff.rows[index]?.[side];
						if (line) select(line, side, false);
					},
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: require_diff.editor_module_css_default.paper,
						style: {
							height: diff.rows.length * 20 + Math.ceil(height * .75),
							width: `max(100%, calc(${diff.columns}ch + 90px${split ? " + 50%" : ""}))`,
							paddingTop: start * 20
						},
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: require_diff.editor_module_css_default.columns,
							ref: content,
							children: [split && column("old"), column("new")]
						})
					})
				}), !narrow && height > 1 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Minimap, {
					diff,
					height,
					top,
					label: t("minimap"),
					go: (y) => {
						if (scroll.current) scroll.current.scrollTop = Math.max(0, y);
					}
				})]
			}),
			show && !placement.dock && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: require_diff.editor_module_css_default.connector,
				style: {
					left: pin,
					top: placement.above ? placement.y + card.height : placement.line,
					height: 28
				},
				"data-above": placement.above || void 0
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: require_diff.editor_module_css_default.card,
				ref: card.ref,
				hidden: !show,
				"data-code-card": "",
				"data-dock": placement.dock || void 0,
				style: placement.dock ? void 0 : {
					left: cardLeft,
					top: placement.y
				},
				children: show && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Explanation, {
					player,
					selection
				})
			})
		]
	});
}

function Overview({ player, title, follow, seek, browse, explore }) {
	const { material, outline, t } = player;
	const { before, after } = outline.overview ?? {};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
		className: require_diff.editor_module_css_default.overview,
		"data-code-overview": "",
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: require_diff.editor_module_css_default.page,
			onScroll: () => {
				if (follow) browse();
			},
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: require_diff.editor_module_css_default.walkthrough,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h1", { children: title }),
					!explore && (before || after) && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: require_diff.editor_module_css_default.compare,
						children: [before && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", { children: t("before") }), before] }), after && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", { children: t("after") }), after] })]
					}),
					explore ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("nav", {
						"aria-label": t("effects"),
						children: outline.effects.map((effect, i) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => {
								explore(effect);
							},
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									"data-verdict": effect.verdict,
									children: t(effect.verdict)
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: effect.text }),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
									title: effect.path,
									children: [
										require_parts.basename(effect.path),
										":",
										effect.line
									]
								})
							]
						}, i))
					}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("nav", {
						"aria-label": t("parts"),
						children: outline.parts.map((part, i) => {
							if (part.kind === "overview") return null;
							const file = part.place && material.files.find((f) => f.key === part.place?.file);
							return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
								type: "button",
								disabled: part.state === "planned",
								onClick: () => {
									seek(i);
								},
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: part.n ?? "→" }),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: part.title }),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_parts.PartLocation, {
										t,
										place: part.place,
										file
									}),
									part.state !== "ready" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("small", { children: t(part.state) })
								]
							}, i);
						})
					})
				]
			})
		}), follow && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: require_diff.editor_module_css_default.card,
			"data-dock": "true",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Explanation, {
				player,
				selection: void 0
			})
		})]
	});
}

const LETTER = {
	added: "A",
	modified: "M",
	deleted: "D",
	renamed: "R",
	unchanged: ""
};
const LANGUAGES = {
	typescript: "TypeScript",
	tsx: "TSX",
	javascript: "JavaScript",
	jsx: "JSX",
	json: "JSON",
	python: "Python",
	java: "Java",
	c: "C",
	cpp: "C++",
	csharp: "C#",
	go: "Go",
	rust: "Rust",
	kotlin: "Kotlin",
	swift: "Swift",
	php: "PHP",
	ruby: "Ruby",
	shellscript: "Shell Script",
	powershell: "PowerShell",
	sql: "SQL",
	html: "HTML",
	css: "CSS",
	scss: "SCSS",
	vue: "Vue",
	svelte: "Svelte",
	yaml: "YAML",
	toml: "TOML",
	xml: "XML",
	markdown: "Markdown",
	lua: "Lua",
	dart: "Dart",
	r: "R",
	matlab: "MATLAB",
	latex: "LaTeX",
	dockerfile: "Dockerfile"
};
function language({ lang }) {
	return Object.hasOwn(LANGUAGES, lang) ? LANGUAGES[lang] : "Plain Text";
}
function FileName({ file }) {
	const extension = require_parts.basename(file.path)?.split(".").at(-1) ?? file.lang;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
		className: require_diff.editor_module_css_default.icon,
		"data-lang": file.lang,
		"aria-hidden": "true",
		children: extension.slice(0, 3).toUpperCase()
	}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
		className: require_diff.editor_module_css_default.name,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("bdi", { children: require_parts.basename(file.path) })
	})] });
}
function FileView(props) {
	const { player, file, visit } = props;
	const { t, file: load } = player;
	const [body, setBody] = (0, react.useState)();
	const [attempt, setAttempt] = (0, react.useState)(0);
	(0, react.useEffect)(() => {
		if (file.body === "none") return;
		let active = true;
		load(file.key).then((value) => {
			if (active) setBody(value);
		}, () => {
			if (active) setBody("failed");
		});
		return () => {
			active = false;
		};
	}, [
		load,
		file.key,
		file.body,
		attempt
	]);
	if (body && body !== "failed" && body.rows.length) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Viewport, {
		...props,
		lines: body.rows
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: require_diff.editor_module_css_default.unavailable,
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			role: "status",
			children: [file.body === "none" ? t(file.omitted ?? "unavailable") : body === "failed" ? t("failed") : body ? t("empty") : t("loading"), body === "failed" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
				type: "button",
				onClick: () => {
					setBody(void 0);
					setAttempt((n) => n + 1);
				},
				children: t("retry")
			})]
		}), !visit && player.moment && (body || file.body === "none") && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: require_diff.editor_module_css_default.card,
			"data-dock": "true",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Explanation, {
				player,
				selection: void 0
			})
		})]
	});
}
function Editor(player) {
	const { t, outline, material, moment, actions, playing } = player;
	const { ref, width } = useSize();
	const [visit, setVisit] = (0, react.useState)(null);
	const [stepped, setStepped] = (0, react.useState)(false);
	const [open, setOpen] = (0, react.useState)(false);
	const trigger = (0, react.useRef)(null);
	const explorer = (0, react.useRef)(null);
	const activeTab = (0, react.useRef)(null);
	const next = (0, react.useRef)(null);
	const narrow = width < 720;
	const compact = width < 1100;
	const part = moment && outline.parts[moment.part];
	const intro = outline.parts.find((p) => p.kind === "overview");
	const effects = part?.kind === "effect" && !moment?.shot && (!visit || visit.key === "effects");
	const overview = effects || !!intro && (visit ? visit.key === "overview" : part?.kind === "overview" || !part);
	const key = visit?.key ?? moment?.shot?.file ?? part?.place?.file;
	const file = material.files.find((f) => f.key === key) ?? material.files.find((f) => f.body !== "none") ?? material.files[0];
	const target = moment?.shot?.look ?? (moment?.shot?.state === "old" ? void 0 : moment?.shot);
	const line = visit ? visit.line : target?.from;
	const old = (visit ? visit.side : target?.side) === "old" || file?.status === "deleted";
	const label = line !== void 0 && require_board_page.lineLabel(t, old, line, visit ? void 0 : target?.to);
	const changed = material.files.filter((f) => f.status !== "unchanged");
	const view = require_code.pathView(changed.map((f) => f.path), material.home);
	const shared = view.base?.split("/").at(-1);
	const place = (path) => shared && view.short(path) !== path ? `${shared}/${view.short(path)}` : require_code.pathView([], material.home).short(path);
	const related = material.files.filter((f) => f.status === "unchanged" && !outline.effects.some((effect) => effect.file === f.key));
	const tabs = changed.slice(0, 8);
	if (file && !overview && !tabs.includes(file)) tabs.splice(7, 1, file);
	(0, react.useLayoutEffect)(() => {
		setVisit(null);
	}, [moment?.beat, material.id]);
	(0, react.useLayoutEffect)(() => {
		if (playing) {
			setVisit(null);
			setStepped(false);
		}
	}, [playing]);
	(0, react.useLayoutEffect)(() => {
		activeTab.current?.scrollIntoView({
			block: "nearest",
			inline: "nearest"
		});
	}, [
		file?.key,
		overview,
		effects
	]);
	(0, react.useLayoutEffect)(() => {
		explorer.current?.querySelector("[data-files] [aria-current]")?.scrollIntoView({ block: "nearest" });
	}, [
		file?.key,
		overview,
		open,
		compact
	]);
	(0, react.useLayoutEffect)(() => {
		if (open) explorer.current?.querySelector("button[aria-current=\"step\"], button[aria-current=\"true\"]")?.focus({ preventScroll: true });
	}, [open]);
	(0, react.useEffect)(() => {
		if (!compact) setOpen(false);
	}, [compact]);
	const close = () => {
		if (open) trigger.current?.focus({ preventScroll: true });
		setOpen(false);
	};
	const browse = (target) => {
		if (!visit) player.pause();
		setVisit(target);
		close();
	};
	const seekPart = (index) => {
		player.pause();
		actions.seekPart(index);
		setVisit(null);
		setStepped(true);
		close();
	};
	const resume = () => {
		setVisit(null);
		setStepped(false);
		player.resume();
	};
	const explore = (effect) => {
		browse({
			key: effect.file,
			line: effect.line,
			side: "new",
			jump: true
		});
	};
	const fileButton = (f) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
		type: "button",
		className: require_diff.editor_module_css_default.file,
		title: `${f.path} · ${language(f)}`,
		"aria-current": !overview && file?.key === f.key || void 0,
		onClick: () => {
			browse({
				key: f.key,
				jump: true
			});
		},
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(FileName, { file: f }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			"data-status": f.status,
			children: LETTER[f.status]
		})]
	}, f.key);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: require_diff.editor_module_css_default.editor,
		ref,
		"data-code-editor": "",
		"data-narrow": narrow || void 0,
		tabIndex: 0,
		"aria-label": t("editor"),
		onKeyDown: (event) => {
			if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.nativeEvent.isComposing) return;
			if (event.key === "Escape" && open) {
				event.stopPropagation();
				close();
				return;
			}
			if (event.key === "F8") {
				event.preventDefault();
				next.current?.();
				return;
			}
			const direction = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
			if (!direction) return;
			const index = (moment?.part ?? -1) + direction;
			const target = outline.parts[index];
			if (target && target.state !== "planned") {
				event.preventDefault();
				seekPart(index);
			}
		},
		children: [
			compact && open && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: require_diff.editor_module_css_default.mask,
				onClick: close
			}),
			(!compact || open) && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("aside", {
				className: require_diff.editor_module_css_default.explorer,
				ref: explorer,
				"data-overlay": compact || void 0,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: require_diff.editor_module_css_default.heading,
						children: [t("changes"), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_parts.Counts, { ...material })]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: require_diff.editor_module_css_default.files,
						"data-files": "",
						children: changed.map(fileButton)
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: require_diff.editor_module_css_default.outline,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_parts.Outline, {
								...player,
								actions: {
									...actions,
									seekPart
								},
								explore
							}),
							!!related.length && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: require_diff.editor_module_css_default.heading,
								children: t("related")
							}),
							related.map(fileButton)
						]
					})
				]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: require_diff.editor_module_css_default.main,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: require_diff.editor_module_css_default.tabbar,
					children: [
						compact && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
							type: "button",
							ref: trigger,
							className: require_diff.editor_module_css_default.toggle,
							"aria-expanded": open,
							"aria-label": t("explorer"),
							title: t("explorer"),
							onClick: () => {
								setOpen(!open);
							},
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
								width: "16",
								height: "16",
								viewBox: "0 0 16 16",
								fill: "none",
								stroke: "currentColor",
								strokeWidth: "1.2",
								"aria-hidden": "true",
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M2 4h12M2 8h12M2 12h12" })
							}), narrow && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [t("parts"), " ▾"] })]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: require_diff.editor_module_css_default.tabs,
							children: [
								intro && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: require_diff.editor_module_css_default.tab,
									title: intro.title,
									ref: overview && !effects ? activeTab : void 0,
									"aria-current": overview && !effects || void 0,
									onClick: () => {
										browse({ key: "overview" });
									},
									children: t("overview")
								}),
								effects && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: require_diff.editor_module_css_default.tab,
									ref: activeTab,
									"aria-current": "true",
									onClick: () => {
										browse({ key: "effects" });
									},
									children: t("effects")
								}),
								tabs.map((f) => {
									const current = !overview && f.key === file?.key;
									return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
										type: "button",
										className: require_diff.editor_module_css_default.tab,
										title: `${f.path} · ${language(f)}`,
										ref: current ? activeTab : void 0,
										"aria-current": current || void 0,
										onClick: () => {
											browse({
												key: f.key,
												jump: true
											});
										},
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(FileName, { file: f }), current && !narrow && f.status !== "unchanged" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("diff") })]
									}, f.key);
								})
							]
						}),
						(visit || stepped) && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
							type: "button",
							className: require_diff.editor_module_css_default.resume,
							onClick: resume,
							children: ["↩ ", t("resume")]
						})
					]
				}), overview ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Overview, {
					player,
					title: effects ? part.title : intro?.title ?? t("overview"),
					follow: !visit && !!moment,
					seek: seekPart,
					explore: effects ? explore : void 0,
					browse: () => {
						browse({ key: effects ? "effects" : "overview" });
					}
				}) : file ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: require_diff.editor_module_css_default.crumbs,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								title: file.from ? `${file.from} → ${file.path}` : file.path,
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("bdi", { children: place(file.path).replace(/[\\/]/gu, " › ") })
							}),
							visit?.selection && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(LineActions, {
								player,
								selection: visit.selection
							}),
							file.body !== "none" && file.added + file.deleted > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								title: t("next"),
								"aria-label": t("next"),
								onClick: () => {
									next.current?.();
								},
								children: "↓"
							})
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(FileView, {
						file,
						player,
						narrow,
						visit,
						browse,
						next
					}, `${material.id}:${file.key}`),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: require_diff.editor_module_css_default.status,
						children: [
							part?.n && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("part", {
								n: part.n,
								count: outline.parts.filter((p) => p.kind === "change").length
							}) }),
							file.body === "hunks" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("hunks") }),
							label && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: old ? label : t("line", { line: label }) }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: language(file) })
						]
					})
				] }) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					role: "status",
					children: t("unavailable")
				})]
			})
		]
	});
}

exports.default = Editor;
return module.exports; } });
