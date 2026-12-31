window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.client-home-focus.js", deps: ["./client.shared-teacher.js","./client.client-drafts.js","./client.client-locale-loader.js","./client.client-topic-title.js","./client.client-ui-icons.js","./client.client-ui-buttons.module.css.js","./client.client-lessons.js","./client.client-ui-controls.module.css.js","./client.client-topic-icons.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_addresses = require('./client.shared-teacher.js');
const require_drafts = require('./client.client-drafts.js');
const require_profile = require('./client.client-locale-loader.js');
const require_title = require('./client.client-topic-title.js');
const require_icons = require('./client.client-ui-icons.js');
const require_buttons = require('./client.client-ui-buttons.module.css.js');
const require_lessons = require('./client.client-lessons.js');
const require_controls = require('./client.client-ui-controls.module.css.js');
const require_icons$1 = require('./client.client-topic-icons.js');
let react = require("react");
let react_jsx_runtime = require("react/jsx-runtime");
let react_dom = require("react-dom");

const first = /* @__PURE__ */ new WeakMap();
function WorkspaceFocus({ profile, t, landing, visible, running }) {
	const { editing } = (0, react.useSyncExternalStore)(profile.state.subscribe, profile.state.getSnapshot);
	const [owner, setOwner] = (0, react.useState)(first.get(profile));
	(0, react.useLayoutEffect)(() => {
		if (!visible) return;
		if (!first.has(profile)) first.set(profile, landing);
		setOwner(first.get(profile));
	}, [
		profile,
		landing,
		visible
	]);
	if (!visible || !editing && owner !== landing) return null;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_profile.FocusCard, {
		profile,
		t,
		running
	});
}

var citeciter_mascot_default = require.asset("plugins/@kirkchinese/dsh-citeciter/assets/citeciter-mascot-584de5be7da1.png");

function tokenTotal(usage) {
	if (typeof usage !== "object" || usage === null) return void 0;
	let total = 0;
	for (const key of [
		"uncachedInputTokens",
		"cacheReadTokens",
		"cacheWriteTokens",
		"outputTokens"
	]) {
		const count = usage[key];
		if (typeof count !== "number" || !Number.isSafeInteger(count) || count < 0) return void 0;
		total += count;
	}
	return Number.isSafeInteger(total) ? total : void 0;
}

function relativeAge(now, then) {
	const minutes = Math.max(0, Math.floor((now - then) / 6e4));
	if (minutes < 1) return {
		key: "time.now",
		count: 0
	};
	if (minutes < 60) return {
		key: "time.minutes",
		count: minutes
	};
	const hours = Math.floor(minutes / 60);
	if (hours < 24) return {
		key: "time.hours",
		count: hours
	};
	return {
		key: "time.days",
		count: Math.floor(hours / 24)
	};
}
function elapsedTime(start, end) {
	const seconds = Math.max(0, Math.floor((end - start) / 1e3));
	const minutes = Math.floor(seconds / 60);
	const hours = Math.floor(minutes / 60);
	const pad = (count) => String(count).padStart(2, "0");
	return `${hours > 0 ? `${hours}:${pad(minutes % 60)}` : minutes}:${pad(seconds % 60)}`;
}
const besideConversation = (rows) => rows.filter((row) => !row.standalone);
function matchingTopics(rows, archived, query) {
	const normalize = (value) => value.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase();
	const needle = normalize(query);
	return rows.filter((row) => row.archived === archived && (needle === "" || normalize(row.title).includes(needle) || normalize(row.quote?.excerpt ?? "").includes(needle)));
}
function totalTokens(usage) {
	return tokenTotal(usage) ?? 0;
}
function catalogTokens(rows) {
	let total = 0;
	let known = false;
	let partial = false;
	for (const row of rows) {
		if (row.deletionPending) continue;
		if (row.tokens === void 0) partial = true;
		else {
			total += row.tokens;
			known = true;
		}
	}
	return known ? {
		total,
		partial
	} : void 0;
}

var topic_module_css_default = {
	"actions": "_7JMD3W_actions",
	"activity": "_7JMD3W_activity",
	"archive": "_7JMD3W_archive",
	"attention": "_7JMD3W_attention",
	"bar": "_7JMD3W_bar",
	"board": "_7JMD3W_board",
	"caption": "_7JMD3W_caption",
	"document": "_7JMD3W_document",
	"drop": "_7JMD3W_drop",
	"duration": "_7JMD3W_duration",
	"field": "_7JMD3W_field",
	"filter": "_7JMD3W_filter",
	"header": "_7JMD3W_header",
	"intro": "_7JMD3W_intro",
	"match": "_7JMD3W_match",
	"more": "_7JMD3W_more",
	"newTopic": "_7JMD3W_newTopic",
	"notices": "_7JMD3W_notices",
	"picker": "_7JMD3W_picker",
	"results": "_7JMD3W_results",
	"root": "_7JMD3W_root",
	"running": "_7JMD3W_running",
	"search": "_7JMD3W_search",
	"source": "_7JMD3W_source",
	"spinner": "_7JMD3W_spinner",
	"spinning": "_7JMD3W_spinning",
	"started": "_7JMD3W_started",
	"starters": "_7JMD3W_starters",
	"status": "_7JMD3W_status",
	"suggestions": "_7JMD3W_suggestions",
	"switcher": "_7JMD3W_switcher",
	"tokens": "_7JMD3W_tokens",
	"topic": "_7JMD3W_topic",
	"turns": "_7JMD3W_turns",
	"usage": "_7JMD3W_usage"
};

function TopicFilter({ t, query, setQuery, archived, setArchived, focus = false }) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: topic_module_css_default.filter,
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: topic_module_css_default.search,
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons$1.SearchIcon, {}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.TextInput, {
				type: "search",
				className: topic_module_css_default.field,
				"aria-label": t("home.search"),
				placeholder: t("home.search"),
				autoFocus: focus,
				value: query,
				onChange: (event) => {
					setQuery(event.target.value);
				}
			})]
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
			size: "sm",
			icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons$1.ArchiveIcon, {}),
			className: topic_module_css_default.archive,
			"aria-pressed": archived,
			"aria-label": t("home.archivedTab"),
			onClick: () => {
				setArchived(!archived);
			},
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("home.archivedTab") })
		})]
	});
}
function Activity({ row, t }) {
	const age = relativeAge(Date.now(), row.updatedAt);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
		className: topic_module_css_default.activity,
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(RunState, {
				row,
				t
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t(age.key, { count: age.count }) }),
			row.turns !== void 0 && row.turns > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: turnsLabel(row.turns, t) }),
			row.tokens !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("topic.usage", { count: row.tokens.toLocaleString() }) }),
			row.modelSelectionRequired && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: topic_module_css_default.attention,
				children: t("home.chooseModel")
			})
		]
	});
}
function RunState({ row, t }) {
	if (row.attention) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
		className: topic_module_css_default.attention,
		children: t("home.attention")
	});
	return row.running ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
		className: topic_module_css_default.running,
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("i", {
			className: topic_module_css_default.spinner,
			"aria-hidden": "true"
		}), t("home.running")]
	}) : null;
}
function turnsLabel(count, t) {
	return count === 1 ? t("topic.oneTurn") : t("topic.turns", { count });
}

function Switcher({ view }) {
	const { t, title, catalog, topicId, visible } = view;
	const id = (0, react.useId)();
	const panel = (0, react.useRef)(null);
	const trigger = (0, react.useRef)(null);
	const [open, setOpen] = (0, react.useState)(false);
	const [query, setQuery] = (0, react.useState)("");
	const [archived, setArchived] = (0, react.useState)(view.row?.archived ?? false);
	const rows = open ? matchingTopics(catalog.topics.topics, archived, query).filter((row) => !row.deletionPending && row.standalone === view.row?.standalone) : [];
	(0, react.useEffect)(() => {
		if (!visible) panel.current?.hidePopover();
	}, [visible]);
	const choose = (action) => {
		panel.current?.hidePopover();
		action();
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
		type: "button",
		className: topic_module_css_default.switcher,
		ref: trigger,
		popoverTarget: id,
		"aria-label": `${t("topic.switch")}: ${title}`,
		"aria-expanded": open,
		"aria-haspopup": "dialog",
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: title }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.ChevronDownIcon, {})]
	}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		ref: panel,
		id,
		role: "dialog",
		"aria-label": t("topic.switch"),
		popover: "auto",
		className: topic_module_css_default.picker,
		onBeforeToggle: (event) => {
			if (event.newState !== "open") return;
			const rect = trigger.current?.getBoundingClientRect();
			if (rect === void 0) return;
			event.currentTarget.style.setProperty("--citer-picker-x", `${rect.left}px`);
			event.currentTarget.style.setProperty("--citer-picker-y", `${rect.bottom + 4}px`);
			setQuery("");
			setArchived(view.row?.archived ?? false);
		},
		onToggle: (event) => {
			setOpen(event.newState === "open");
		},
		onKeyDown: (event) => {
			if (event.nativeEvent.isComposing) return;
			if (event.key === "Enter" && event.target instanceof HTMLInputElement && rows[0] !== void 0) {
				event.preventDefault();
				const first = rows[0];
				choose(() => {
					view.openTopic(first.topicId);
				});
			}
		},
		children: open && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(TopicFilter, {
				t,
				archived,
				setArchived,
				query,
				setQuery,
				focus: true
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: topic_module_css_default.results,
				children: catalog.failure !== void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					role: "alert",
					children: t("home.failed", { message: catalog.failure })
				}) : rows.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t(!catalog.topics.loaded ? "home.loading" : query.trim() ? "home.noMatches" : archived ? "home.emptyArchived" : "home.emptyTitle") }) : rows.map((row) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
					type: "button",
					className: topic_module_css_default.match,
					"aria-current": row.topicId === topicId,
					onClick: () => {
						choose(() => {
							view.openTopic(row.topicId);
						});
					},
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: row.title.trim() || view.drafts.state.getSnapshot().get(row.topicId) || t("topic.untitled") }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Activity, {
							row,
							t
						}),
						row.topicId === topicId && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons$1.CheckIcon, {})
					]
				}, row.topicId))
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
				size: "sm",
				icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.PlusIcon, {}),
				onClick: () => {
					choose(view.newTopic);
				},
				children: t("home.new")
			})
		] })
	})] });
}
function Facts({ view, tokens, blank }) {
	const { row, t, jump } = view;
	if (row === void 0) return null;
	const age = relativeAge(Date.now(), blank ? Date.now() : row.createdAt);
	const origin = t("topic.source", { title: view.source });
	const turns = row.turns ?? 0;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: topic_module_css_default.caption,
		"data-has-turns": turns > 0,
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: topic_module_css_default.started,
				children: t("topic.started", { time: t(age.key, { count: age.count }) })
			}),
			turns > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: topic_module_css_default.turns,
				children: turnsLabel(turns, t)
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: topic_module_css_default.duration,
				children: t("topic.duration", { time: elapsedTime(row.createdAt, row.updatedAt) })
			})] }),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(RunState, {
				row,
				t
			}),
			tokens > 0 && (view.toggleContext && !blank ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
				type: "button",
				className: topic_module_css_default.usage,
				onClick: view.toggleContext,
				title: t(view.context ? "topic.chat" : "topic.context"),
				children: t("topic.usage", { count: tokens.toLocaleString() })
			}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: topic_module_css_default.tokens,
				children: t("topic.usage", { count: tokens.toLocaleString() })
			})),
			jump !== void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
				type: "button",
				className: topic_module_css_default.source,
				onClick: jump,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: origin }), " ↗"]
			}) : !blank && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: topic_module_css_default.source,
				children: origin
			})
		]
	});
}
function TopicBar({ view, tokens, blank }) {
	const bar = (0, react.useRef)(null);
	const { t, portal, row } = view;
	const hasBoard = (row?.lecture?.beats ?? 0) > 0;
	const document = view.openDocument && row?.document;
	const name = document && (document.title.split(/[\\/]/u).at(-1) || document.title);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
		ref: bar,
		className: topic_module_css_default.header,
		"data-citeciter-bar": "",
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: topic_module_css_default.bar,
			children: [
				view.context ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
					size: "sm",
					icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons$1.BackIcon, {}),
					onClick: view.toggleContext,
					children: t("topic.chat")
				}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.IconButton, {
					icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons$1.BackIcon, {}),
					portal,
					label: t("topic.back"),
					onClick: view.back
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Switcher, { view }),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: topic_module_css_default.actions,
					children: [
						name && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Tooltip, {
							portal,
							label: t("topic.document", { title: name }),
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
								size: "sm",
								icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.BookIcon, {}),
								"aria-label": t("topic.document", { title: name }),
								className: topic_module_css_default.document,
								"data-citer-topic-document": "",
								onClick: () => {
									view.openDocument?.(bar.current?.getBoundingClientRect());
								},
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: name })
							})
						}),
						hasBoard && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Tooltip, {
							portal,
							label: t("menu.board"),
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
								size: "sm",
								icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.BoardIcon, {}),
								"aria-label": t("menu.board"),
								className: topic_module_css_default.board,
								onClick: () => {
									view.board(bar.current?.getBoundingClientRect());
								},
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("menu.boardLabel") })
							})
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
							size: "sm",
							className: topic_module_css_default.newTopic,
							icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.PlusIcon, {}),
							"aria-label": t("home.new"),
							onClick: view.newTopic,
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("home.new") })
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: topic_module_css_default.more,
							children: view.menu
						})
					]
				})
			]
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Facts, {
			view,
			tokens,
			blank
		})]
	});
}
const starters = [
	["explain", require_icons.ExplainIcon],
	["board", require_icons.BoardIcon],
	["check", require_icons$1.SearchIcon],
	["quiz", require_icons$1.QuizIcon],
	["document", require_icons.BookIcon]
];
function MarkGlyph() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.Glyph, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "m3.3 9.3 4 3.9 7-7L10.4 2l-7.1 7.3Zm1 1.1-2 2V14H4l2-2M8.8 14h5" }) });
}
function CodeGlyph() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.Glyph, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "m5.6 4.6-3.4 3.4 3.4 3.4M10.4 4.6l3.4 3.4-3.4 3.4" }) });
}
const CHIP_ICONS = {
	this: require_icons.ExplainIcon,
	next: require_icons.ExplainIcon,
	marks: MarkGlyph,
	code: CodeGlyph
};
function Starters({ view }) {
	const { t } = view;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: topic_module_css_default.intro,
		"data-citeciter-starters": "",
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: topic_module_css_default.starters,
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("img", {
					src: citeciter_mascot_default,
					alt: ""
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", { children: t("topic.purpose") }),
				!view.row?.standalone && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("topic.source", { title: view.source }) }),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: topic_module_css_default.suggestions,
					children: view.chips?.items.length ? view.chips.items.map((chip) => {
						const Icon = CHIP_ICONS[chip.key];
						return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => {
								view.starter(chip.prompt);
							},
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Icon, {}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: chip.label }),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons$1.InsertIcon, {})
							]
						}, chip.key);
					}) : view.row?.code ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => view.starter(t("changes.draft")),
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.BoardIcon, {}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("changes.explain") }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons$1.InsertIcon, {})
						]
					}) : view.hasAnswer ? starters.map(([key, Icon]) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => {
							view.starter(t(`topic.prompt.${key}`));
						},
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Icon, {}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t(`topic.starter.${key}`) }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons$1.InsertIcon, {})
						]
					}, key)) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => view.starter(t("starter.projectDraft")),
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.ExplainIcon, {}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("starter.project") }),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons$1.InsertIcon, {})
							]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => view.starter(t("starter.conceptDraft")),
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.BoardIcon, {}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("starter.concept") }),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons$1.InsertIcon, {})
							]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => view.starter(t("topic.prompt.document")),
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons$1.SearchIcon, {}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("topic.starter.document") }),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons$1.InsertIcon, {})
							]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: view.openLibrary,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.BookIcon, {}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("starter.library") })]
						})
					] })
				})
			]
		})
	});
}

function questionsOf(code) {
	if (code.length > 2048) return [];
	const questions = /* @__PURE__ */ new Set();
	for (const line of code.split(/\r?\n/u)) {
		const text = line.trim().replace(/^(?:[-*•]|\d{1,2}[.)、])\s+/u, "");
		if (!text || [...text].length > 80 || /^(?:\/|!|>|#)|[\p{Cc}\p{Cf}]|```|~~~|<\/?[a-z][^>]*>|\]\(|\*\*|https?:\/\//iu.test(text)) continue;
		questions.add(text);
		if (questions.size === 3) break;
	}
	return questions.size >= 2 ? [...questions] : [];
}

function hasUnsettledInput(session) {
	const shape = session;
	return shape.inbox?.hasUnsettled === true || (shape.pendingSubmissions?.length ?? 0) > 0;
}

var follow_ups_module_css_default = {
	"chips": "wqz7Ya_chips",
	"dock": "wqz7Ya_dock",
	"questions": "wqz7Ya_questions"
};

const TopicContext = (0, react.createContext)(null);
const Blank = (0, react.createContext)(false);
function usePrepared(topicId, running) {
	const lesson = (0, react.useSyncExternalStore)(require_lessons.lessons.subscribe, () => require_lessons.lessons.getSnapshot().get(topicId));
	const ran = (0, react.useRef)(false);
	(0, react.useEffect)(() => {
		if (lesson === void 0) ran.current = false;
		else if (running) ran.current = true;
		else if (require_lessons.lessonLost(lesson, ran.current)) require_lessons.lessonOver(topicId);
	}, [
		lesson,
		running,
		topicId
	]);
	return running ? lesson : void 0;
}
function TopicDock({ sessionId, useInput, useSession }) {
	const view = (0, react.useContext)(TopicContext);
	const blank = (0, react.useContext)(Blank);
	const own = view?.topicId === sessionId ? view : void 0;
	const waiting = useInput((input) => own?.filled !== void 0 && input.draft.includes(own.filled));
	const lesson = usePrepared(sessionId, useSession((session) => session.running || session.awaitingFirstTurn || hasUnsettledInput(session)));
	const chips = blank ? void 0 : own?.chips;
	if (own === void 0 || !waiting && !lesson && !chips?.items.length) return null;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: follow_ups_module_css_default.dock,
		"data-text-interaction-exclude": "",
		children: [
			lesson && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				role: "status",
				"data-citeciter-preparing": "",
				children: own.t(lesson.opens ? "topic.preparingOpens" : "topic.preparing")
			}),
			waiting && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				role: "status",
				"data-citeciter-filled": "",
				children: own.t("topic.filled")
			}),
			!!chips?.items.length && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: follow_ups_module_css_default.chips,
				role: "group",
				"aria-label": chips.label,
				"data-citeciter-chips": "",
				children: chips.items.map((chip) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					onClick: () => {
						own.starter(chip.prompt);
					},
					children: chip.label
				}, chip.key))
			})
		]
	});
}
function registerDock(slots) {
	slots.inject("conversation.input.dock", () => slots.register({
		name: "conversation.input.dock",
		id: "citeciter.dock",
		order: 1
	}, TopicDock));
}
function FollowUps(props) {
	const view = (0, react.useContext)(TopicContext);
	if (!view || view.topicId !== props.sessionId) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react_jsx_runtime.Fragment, { children: props.children });
	if (!view.followUps || props.streaming || props.meta?.trim()) return null;
	const questions = questionsOf(props.code);
	if (!questions.length) return null;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: follow_ups_module_css_default.questions,
		"data-citeciter-follow-ups": "",
		"data-text-interaction-exclude": "",
		role: "group",
		"aria-label": view.t("settings.followUps"),
		children: questions.map((question) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
			type: "button",
			onClick: () => {
				view.starter(question);
			},
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: question }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons$1.InsertIcon, {})]
		}, question))
	});
}

const coordinate = (end) => "inside" in end ? 2 * end.inside + 1 : 2 * end.gap;
function clampPlan(anchor, focus, answers) {
	const a = coordinate(anchor), f = coordinate(focus);
	const low = Math.min(a, f), high = Math.max(a, f);
	const touched = [];
	for (let i = 0; i < answers.length; i++) if (low <= 2 * i + 1 && 2 * i + 1 <= high) touched.push(i);
	if (touched.length !== 1) return void 0;
	const source = touched[0];
	if (!answers[source]) return void 0;
	const edge = (end, at) => "inside" in end ? void 0 : at < 2 * source + 1 ? "start" : "end";
	const plan = {
		source,
		anchor: edge(anchor, a),
		focus: edge(focus, f)
	};
	return plan.anchor === void 0 && plan.focus === void 0 ? void 0 : plan;
}
const SKIP = "[data-text-interaction-exclude], button, .katex-mathml, [aria-hidden=\"true\"]:not(.katex-html), [hidden]";
function edgeOf(source, at) {
	const walker = source.ownerDocument.createTreeWalker(source, NodeFilter.SHOW_TEXT);
	let found;
	for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
		const text = node.data;
		if (text.trim() === "" || node.parentElement?.closest(SKIP)) continue;
		if (at === "start") return [node, text.length - text.trimStart().length];
		found = [node, text.trimEnd().length];
	}
	return found;
}
function clampToAnswer(selection, root) {
	const { anchorNode, focusNode } = selection;
	if (selection.rangeCount !== 1 || selection.isCollapsed || anchorNode === null || focusNode === null) return false;
	if (!root.contains(anchorNode) || !root.contains(focusNode)) return false;
	const sources = [...root.querySelectorAll("[data-text-interaction-source]")];
	const probe = root.ownerDocument.createRange();
	const where = (node, offset) => {
		let gap = 0;
		for (const [i, source] of sources.entries()) {
			if (source.contains(node)) return { inside: i };
			probe.selectNode(source);
			if (probe.comparePoint(node, offset) > 0) gap = i + 1;
		}
		return { gap };
	};
	const plan = clampPlan(where(anchorNode, selection.anchorOffset), where(focusNode, selection.focusOffset), sources.map((source) => !source.hasAttribute("data-message-bubble")));
	if (plan === void 0) return false;
	const source = sources[plan.source];
	const anchor = plan.anchor === void 0 ? [anchorNode, selection.anchorOffset] : edgeOf(source, plan.anchor);
	const focus = plan.focus === void 0 ? [focusNode, selection.focusOffset] : edgeOf(source, plan.focus);
	if (anchor === void 0 || focus === void 0) return false;
	selection.setBaseAndExtent(anchor[0], anchor[1], focus[0], focus[1]);
	return true;
}

var TopicSeats = class {
	#seats = /* @__PURE__ */ new Map();
	#holders = /* @__PURE__ */ new Map();
	#listeners = /* @__PURE__ */ new Set();
	#clock = 0;
	subscribe = (listener) => {
		this.#listeners.add(listener);
		return () => {
			this.#listeners.delete(listener);
		};
	};
	report(topicId, seat, visible) {
		let seats = this.#seats.get(topicId);
		if (seats === void 0) this.#seats.set(topicId, seats = /* @__PURE__ */ new Map());
		const before = seats.get(seat);
		if (before !== void 0 && before.visible === visible) return;
		seats.set(seat, {
			visible,
			seen: visible ? ++this.#clock : before?.seen ?? 0
		});
		this.#changed();
	}
	bring(topicId, seat) {
		const entry = this.#seats.get(topicId)?.get(seat);
		if (entry === void 0) return;
		entry.seen = ++this.#clock;
		this.#changed();
	}
	leave(topicId, seat) {
		const seats = this.#seats.get(topicId);
		if (seats?.delete(seat) !== true) return;
		if (seats.size === 0) this.#seats.delete(topicId);
		this.#changed();
	}
	hold(topicId, seat) {
		this.#holders.set(topicId, seat);
		this.#changed();
		return () => {
			if (this.#holders.get(topicId) !== seat) return;
			this.#holders.delete(topicId);
			this.#changed();
		};
	}
	place(topicId, seat) {
		const seats = this.#seats.get(topicId);
		const mine = seats?.get(seat);
		if (seats === void 0 || mine === void 0) return "wait";
		let owner, best;
		for (const [candidate, entry] of seats) if (best === void 0 || entry.visible && !best.visible || entry.visible === best.visible && entry.seen > best.seen) {
			owner = candidate;
			best = entry;
		}
		if (owner !== seat) return mine.visible && best.visible ? "elsewhere" : "wait";
		const holder = this.#holders.get(topicId);
		return holder === void 0 || holder === seat ? "here" : "wait";
	}
	shown(topicId) {
		for (const entry of this.#seats.get(topicId)?.values() ?? []) if (entry.visible) return true;
		return false;
	}
	#changed() {
		for (const listener of [...this.#listeners]) listener();
	}
};

const FROM_OUTSIDE = "Files";
const FROM_TRANSCRIPT = "application/x-dsh-file";
const carries = (event, kind) => event.dataTransfer?.types.includes(kind) === true;
function routeDrops(view, route) {
	const over = (event) => {
		if (carries(event, FROM_OUTSIDE)) route.report(route.side(event));
	};
	const leave = (event) => {
		if (event.relatedTarget === null) route.report(void 0);
	};
	const end = () => {
		route.report(void 0);
	};
	const drop = (event) => {
		route.report(void 0);
		if (!carries(event, FROM_OUTSIDE) && !carries(event, FROM_TRANSCRIPT)) return;
		const refusing = route.side(event) === "in" ? route.sourceId : route.topicId;
		if (route.blocks.storeFor(refusing).getSnapshot() !== void 0) return;
		route.flush(() => {
			route.blocks.set(refusing, { reason: "" });
		});
		const lift = () => {
			if (!lifts.delete(lift)) return;
			view.removeEventListener("drop", lift);
			route.blocks.set(refusing, void 0);
		};
		lifts.add(lift);
		view.addEventListener("drop", lift);
		view.setTimeout(lift);
	};
	const lifts = /* @__PURE__ */ new Set();
	view.addEventListener("dragover", over, true);
	view.addEventListener("dragleave", leave, true);
	view.addEventListener("dragend", end, true);
	view.addEventListener("drop", drop, true);
	return () => {
		view.removeEventListener("dragover", over, true);
		view.removeEventListener("dragleave", leave, true);
		view.removeEventListener("dragend", end, true);
		view.removeEventListener("drop", drop, true);
		for (const lift of [...lifts]) lift();
	};
}

const INSET = 12;
const HEIGHT = 128;
function DropZone({ box, visible, title, Portal, t, topicId, sourceId, blocks }) {
	const [drag, setDrag] = (0, react.useState)();
	const shown = (0, react.useRef)(visible);
	(0, react.useEffect)(() => {
		shown.current = visible;
	}, [visible]);
	(0, react.useEffect)(() => routeDrops(window, {
		topicId,
		sourceId,
		blocks,
		flush: react_dom.flushSync,
		report: setDrag,
		side({ clientX, clientY }) {
			if (!shown.current) return "out";
			if (box === void 0) return "in";
			const area = box.current?.getBoundingClientRect();
			return area !== void 0 && clientX >= area.left && clientX < area.right && clientY >= area.top && clientY < area.bottom ? "in" : "out";
		}
	}), [
		topicId,
		sourceId,
		blocks,
		box
	]);
	const area = drag === void 0 || !visible ? void 0 : box?.current?.getBoundingClientRect();
	if (area === void 0 || area.width === 0) return null;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Portal, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: topic_module_css_default.drop,
		"data-over": drag === "in",
		role: "status",
		style: {
			left: area.left + INSET,
			top: area.bottom - HEIGHT - INSET,
			width: area.width - 24,
			height: HEIGHT
		},
		children: t(drag === "in" ? "topic.dropNow" : "topic.dropHere", { title })
	}) });
}

const CITATION = /^https?:\/\/cite\.invalid(?:\/([^?#]{0,80}))?/iu;
function TopicTab(props) {
	const { tab } = props.useTabInfo();
	const topicId = require_addresses.parseTopicAddress(tab.contentId);
	if (topicId === void 0) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
		role: "alert",
		children: props.t("notice.unavailable")
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(TopicPanel, {
		...props,
		topicId,
		separate: true,
		children: props.renderSlot("citeciter.topic.conversation", {})
	}, topicId);
}
function TopicPanel(props) {
	const { tab } = props.useTabInfo();
	const hasAnswer = props.useChat((snapshot) => snapshot.navigation.items().some((turn) => turn.response.trim() !== ""));
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(TopicSeat, {
		...props,
		surface: props.separate ? "separate" : "workspace",
		visible: tab.visible,
		hasAnswer
	});
}
function TopicSeat(props) {
	const { sessionId, topicId, SessionProvider, TopicNotice, t, children, profile, visible, hasAnswer } = props;
	const resource = props.useResource(require_addresses.topicAddress(topicId));
	const source = props.useSessions((state) => state.byId[sessionId]?.title)?.trim() || t("topic.main");
	const catalog = props.useTopics((snapshot) => snapshot);
	const followUps = props.useFollowUps((enabled) => enabled);
	const available = props.useContextView((enabled) => enabled);
	const { contextTopics } = props;
	const [requested, setRequested] = (0, react.useState)(() => contextTopics.has(topicId));
	const [filled, setFilled] = (0, react.useState)();
	const row = catalog.topics.topics.find((topic) => topic.topicId === topicId);
	const canShow = available && (row?.turns ?? 0) > 0;
	const context = requested && canShow;
	const toggleContext = canShow ? () => {
		if (context) contextTopics.delete(topicId);
		else contextTopics.add(topicId);
		setRequested(!context);
	} : void 0;
	const title = require_title.topicTitle(row, t("topic.untitled"));
	const portal = props.useDocumentPortal();
	const root = (0, react.useRef)(null);
	const value = resource.value;
	const live = resource.status === "live" && value?.kind === "topic" && value.value.sessionId === topicId ? value.value : void 0;
	const failed = resource.status === "failed";
	const seat = useSeat(props.seats, topicId, live !== void 0, visible);
	const status = live === void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: topic_module_css_default.status,
		role: failed ? "alert" : "status",
		children: [props.surface !== "page" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
			size: "sm",
			onClick: props.back,
			children: t("topic.back")
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: failed ? t("topic.failed", { message: resource.failure?.message ?? "" }) : t("topic.loading") })]
	}) : seat.place === "elsewhere" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: topic_module_css_default.status,
		role: "status",
		children: [
			props.surface !== "page" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
				size: "sm",
				onClick: props.back,
				children: t("topic.back")
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("topic.elsewhere") }),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
				size: "sm",
				onClick: seat.bring,
				children: t("topic.here")
			})
		]
	});
	const quote = row?.quote;
	const document = row?.document;
	const citation = (event) => {
		if (event.button > 1) return;
		const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
		const match = link && event.currentTarget.contains(link) ? CITATION.exec(link.getAttribute("href") ?? "") : null;
		if (!match) return;
		event.preventDefault();
		event.stopPropagation();
		const box = event.currentTarget.getBoundingClientRect();
		props.reader.openCitation(sessionId, topicId, match[1] ?? "", {
			left: box.left,
			width: box.width
		});
	};
	const clamp = (event) => {
		const root = event.currentTarget;
		const view = root.ownerDocument.defaultView;
		if (event.button !== 0 || view === null) return;
		const end = (up) => {
			view.removeEventListener("pointerup", end, true);
			view.removeEventListener("pointercancel", end, true);
			const selection = root.ownerDocument.getSelection();
			if (up.type === "pointerup" && selection !== null && root.isConnected) clampToAnswer(selection, root);
		};
		view.addEventListener("pointerup", end, true);
		view.addEventListener("pointercancel", end, true);
	};
	const view = {
		source,
		title,
		topicId,
		row,
		catalog,
		t,
		portal,
		followUps,
		context,
		toggleContext,
		hasAnswer,
		openLibrary: props.openLibrary,
		drafts: props.drafts,
		visible,
		openTopic: props.openTopic,
		back: props.back,
		bar: props.surface !== "page",
		chips: props.chips,
		observeDraft: props.observeDraft,
		newTopic: props.newTopic,
		filled,
		starter: (prompt) => {
			props.starter(topicId, prompt);
			setFilled(prompt);
		},
		board: (anchor) => {
			props.openBoard(topicId, anchor);
		},
		openDocument: document?.revision === void 0 ? void 0 : (anchor) => {
			props.reader.openDocument(sessionId, document.documentId, document.revision, void 0, document.title, {
				beside: anchor ?? null,
				topicId
			});
		},
		jump: quote?.messageId === void 0 && quote?.seq === void 0 ? void 0 : () => {
			props.jump(sessionId, quote);
		},
		menu: props.renderFactorySlot("contextMenu.button", {
			target: {
				kind: "citeciterTopic",
				value: {
					topicId,
					sourceId: sessionId,
					title,
					archived: row?.archived ?? false,
					surface: props.surface === "workspace" ? "workspace" : "separate",
					context,
					toggleContext
				}
			},
			label: t("home.more", { title }),
			size: "row"
		}),
		notices: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: topic_module_css_default.notices,
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(WorkspaceFocus, {
				profile,
				t,
				visible,
				landing: "topic",
				running: row?.running
			}), TopicNotice !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(TopicNotice, {
				sourceId: sessionId,
				topicId
			})]
		})
	};
	if (status && !props.frame) return status;
	const body = status || (seat.place === "here" ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)(SessionProvider, {
		session: live,
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Hold, { hold: seat.hold }), children]
	}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DropZone, {
		box: props.surface === "page" ? void 0 : root,
		visible,
		title,
		Portal: portal,
		t,
		topicId,
		sourceId: sessionId,
		blocks: props.blocks
	})] }) : null);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(TopicContext.Provider, {
		value: view,
		children: props.frame ? props.frame(view, body, {
			onClickCapture: citation,
			onAuxClickCapture: citation,
			onPointerDownCapture: clamp
		}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			ref: root,
			className: topic_module_css_default.root,
			"data-citeciter-topic": topicId,
			onClickCapture: citation,
			onAuxClickCapture: citation,
			onPointerDownCapture: clamp,
			children: body
		})
	});
}
function useSeat(box, topicId, ready, visible) {
	const seats = box.current ??= new TopicSeats();
	const [seat] = (0, react.useState)(() => ({}));
	const place = (0, react.useSyncExternalStore)(seats.subscribe, () => seats.place(topicId, seat));
	(0, react.useLayoutEffect)(() => {
		if (ready) seats.report(topicId, seat, visible);
		else seats.leave(topicId, seat);
	}, [
		seats,
		topicId,
		seat,
		ready,
		visible
	]);
	(0, react.useLayoutEffect)(() => () => {
		seats.leave(topicId, seat);
	}, [
		seats,
		topicId,
		seat
	]);
	const [actions] = (0, react.useState)(() => ({
		hold: () => seats.hold(topicId, seat),
		bring: () => {
			seats.bring(topicId, seat);
		}
	}));
	return {
		place,
		...actions
	};
}
function Hold({ hold }) {
	(0, react.useLayoutEffect)(hold, [hold]);
	return null;
}
function TopicViews(props) {
	const view = (0, react.useContext)(TopicContext);
	const blank = (0, react.useContext)(Blank);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [blank && view !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Starters, { view }), props.renderSlot("conversation.session", { view: !blank && view?.visible && view.context ? "context" : "chat" })] });
}
const noWorkspace = () => Promise.resolve();
function DraftObserver({ view, useInput, blank }) {
	const marker = useInput((input) => blank ? require_drafts.draftMarker(input) : void 0);
	const { row, observeDraft, visible } = view;
	const inactive = visible && view.catalog.topics.activeTopicId !== view.topicId;
	const revision = useInput((input) => inactive && input.draft !== "" ? input.draftRev : 0);
	const last = (0, react.useRef)({
		inactive,
		revision
	});
	(0, react.useLayoutEffect)(() => {
		const edited = inactive && last.current.inactive && revision !== 0 && last.current.revision !== revision;
		last.current = {
			inactive,
			revision
		};
		if (row !== void 0) observeDraft(row.topicId, marker, edited);
	}, [
		observeDraft,
		marker,
		row,
		inactive,
		revision
	]);
	return null;
}
function TopicConversation({ sessionId, useSession, useSessions, useConversation, useInput, useTokenUsage, renderFactorySlot }) {
	const view = (0, react.useContext)(TopicContext);
	const engaged = useConversation((conversation) => conversation.activeTargets.size > 0);
	const started = useSession((session) => !session.blank && !session.awaitingFirstTurn);
	const running = useSession((session) => session.running || session.awaitingFirstTurn || hasUnsettledInput(session));
	const loading = useSession((session) => session.openState === "loading");
	const listedBlank = useSessions((state) => state.byId[sessionId]?.blank === true);
	const total = useTokenUsage(totalTokens);
	const settling = !engaged && !started && !running && loading && !listedBlank;
	const blank = !started && !running && !settling;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
		view !== null && !settling && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DraftObserver, {
			view,
			useInput,
			blank
		}),
		view?.bar === true && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(TopicBar, {
			view,
			tokens: total,
			blank
		}),
		view?.notices,
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Blank.Provider, {
			value: blank,
			children: renderFactorySlot("conversation.content", {
				variant: "embedded",
				phase: settling ? "settling" : "active",
				hero: false,
				onWorkspaceSelected: noWorkspace
			}, { slots: { views: TopicViews } })
		})
	] });
}

Object.defineProperty(exports, 'Activity', {
  enumerable: true,
  get: function () {
    return Activity;
  }
});
Object.defineProperty(exports, 'FollowUps', {
  enumerable: true,
  get: function () {
    return FollowUps;
  }
});
Object.defineProperty(exports, 'Switcher', {
  enumerable: true,
  get: function () {
    return Switcher;
  }
});
Object.defineProperty(exports, 'TopicContext', {
  enumerable: true,
  get: function () {
    return TopicContext;
  }
});
Object.defineProperty(exports, 'TopicConversation', {
  enumerable: true,
  get: function () {
    return TopicConversation;
  }
});
Object.defineProperty(exports, 'TopicFilter', {
  enumerable: true,
  get: function () {
    return TopicFilter;
  }
});
Object.defineProperty(exports, 'TopicPanel', {
  enumerable: true,
  get: function () {
    return TopicPanel;
  }
});
Object.defineProperty(exports, 'TopicSeat', {
  enumerable: true,
  get: function () {
    return TopicSeat;
  }
});
Object.defineProperty(exports, 'TopicTab', {
  enumerable: true,
  get: function () {
    return TopicTab;
  }
});
Object.defineProperty(exports, 'WorkspaceFocus', {
  enumerable: true,
  get: function () {
    return WorkspaceFocus;
  }
});
Object.defineProperty(exports, 'besideConversation', {
  enumerable: true,
  get: function () {
    return besideConversation;
  }
});
Object.defineProperty(exports, 'catalogTokens', {
  enumerable: true,
  get: function () {
    return catalogTokens;
  }
});
Object.defineProperty(exports, 'matchingTopics', {
  enumerable: true,
  get: function () {
    return matchingTopics;
  }
});
Object.defineProperty(exports, 'registerDock', {
  enumerable: true,
  get: function () {
    return registerDock;
  }
});
return module.exports; },
meta: () => ({ stylesheets: {
  "src/client/topic/topic.module.css": { text: (context) => `._7JMD3W_root{width:100%;min-width:0;height:100%;min-height:0;color:var(--dsw-alias-label-primary);flex-direction:column;display:flex;container:_7JMD3W_topic/size}._7JMD3W_status{color:var(--dsw-alias-label-tertiary);font-size:var(--dsh-content-font-size-secondary,13px);margin:0;padding:16px;line-height:20px}._7JMD3W_header{border-bottom:var(--dsh-hairline-width,.5px) solid var(--dsw-alias-border-l2);flex:none;padding:6px 12px}._7JMD3W_drop{z-index:1001;box-sizing:border-box;border:1.5px dashed var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font-size:var(--dsh-content-font-size,14px);text-align:center;pointer-events:none;justify-content:center;align-items:center;padding:0 20px;line-height:22px;display:flex;position:fixed}._7JMD3W_drop[data-over=true]{border:1.5px solid var(--dsw-alias-state-business-primary);color:var(--dsw-alias-label-primary)}._7JMD3W_bar,._7JMD3W_actions,._7JMD3W_more,._7JMD3W_switcher,._7JMD3W_filter,._7JMD3W_search,._7JMD3W_activity,._7JMD3W_caption{align-items:center;gap:4px;min-width:0;display:flex}._7JMD3W_actions{flex:none;margin-left:auto}._7JMD3W_more{justify-content:center;width:28px;height:28px}._7JMD3W_switcher,._7JMD3W_usage,._7JMD3W_match,._7JMD3W_suggestions button,button._7JMD3W_source{color:inherit;font:inherit;text-align:left;cursor:pointer;border-radius:var(--dsw-radius-sm);background:0 0;border:0;padding:0}._7JMD3W_switcher{padding:4px 6px;font-size:14px;font-weight:500;line-height:20px}._7JMD3W_switcher svg,._7JMD3W_suggestions svg{color:var(--dsw-alias-label-secondary);flex:none}._7JMD3W_switcher span,._7JMD3W_source,._7JMD3W_source>span,._7JMD3W_match>span:first-child,._7JMD3W_starters p{text-overflow:ellipsis;white-space:nowrap;min-width:0;overflow:hidden}._7JMD3W_caption,._7JMD3W_activity{color:var(--dsw-alias-label-tertiary);white-space:nowrap;font-variant-numeric:tabular-nums;gap:2px 0;font-size:12px;line-height:18px}._7JMD3W_caption{margin:2px 4px 2px 38px}._7JMD3W_usage{color:var(--dsw-alias-label-secondary);text-underline-offset:2px;text-decoration:underline}._7JMD3W_activity{flex-wrap:wrap}._7JMD3W_caption>*+:before,._7JMD3W_activity>*+:before{content:"·";color:var(--dsw-alias-label-tertiary);margin-inline:6px}._7JMD3W_running{color:var(--dsw-alias-state-business-primary);align-items:center;display:inline-flex}._7JMD3W_spinner{box-sizing:border-box;corner-shape:round;border:1.5px solid;border-right-color:#0000;border-radius:50%;width:12px;height:12px;margin-right:4px}@media (prefers-reduced-motion:no-preference){._7JMD3W_spinner{animation:.8s linear infinite _7JMD3W_spinning}}@keyframes _7JMD3W_spinning{to{transform:rotate(1turn)}}._7JMD3W_attention{color:var(--dsw-alias-state-warn-primary)}button._7JMD3W_source{color:var(--dsw-alias-label-secondary);align-items:center;display:inline-flex}button._7JMD3W_source span{padding-right:4px}._7JMD3W_document{min-width:0;max-width:180px}._7JMD3W_document>span:last-child{text-overflow:ellipsis;white-space:nowrap;min-width:0;overflow:hidden}._7JMD3W_notices{flex:none;max-height:45%;overflow:auto}._7JMD3W_notices:not(:empty){box-sizing:border-box;flex-direction:column;gap:8px;width:min(100%,752px);margin-inline:auto;padding:8px 16px;display:flex}._7JMD3W_notices>*{flex:none}._7JMD3W_picker{--citer-width:min(356px, 100vw - 16px);inset:auto;left:clamp(8px, var(--citer-picker-x), 100vw - var(--citer-width) - 8px);top:min(var(--citer-picker-y), max(8px, 100dvh - 220px));box-sizing:border-box;width:var(--citer-width);max-height:min(404px, 100dvh - min(var(--citer-picker-y), max(8px, 100dvh - 220px)) - 12px);border-radius:var(--dsw-radius-md);color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2);--dsw-elevation-stroke-color:var(--dsw-alias-border-l1);box-shadow:var(--dsw-elevation-prominent);border:0;margin:0;padding:4px;font-size:14px;position:fixed}._7JMD3W_picker:popover-open{flex-direction:column;display:flex}._7JMD3W_picker>._7JMD3W_filter{padding:6px}._7JMD3W_picker>button{flex:none;justify-content:flex-start;height:34px;font-size:13px}._7JMD3W_results{border-block:var(--dsh-hairline-width,.5px) solid var(--dsw-alias-border-l2);margin-bottom:4px;padding-block:4px;overflow:hidden auto}._7JMD3W_results p{color:var(--dsw-alias-label-tertiary);margin:12px;font-size:13px}._7JMD3W_match{grid-template-columns:minmax(0,1fr) 16px;gap:2px 6px;width:100%;padding:6px 10px;font-size:13px;line-height:20px;display:grid}._7JMD3W_match ._7JMD3W_activity{grid-area:2/1}._7JMD3W_match>svg{grid-area:1/2/3;align-self:center}._7JMD3W_match[aria-current=true],._7JMD3W_archive[aria-pressed=true],._7JMD3W_switcher[aria-expanded=true]{background:var(--dsw-alias-interactive-bg-active)}._7JMD3W_filter{flex:none;gap:8px;container-type:inline-size}._7JMD3W_archive{flex:none}._7JMD3W_search{flex:1;position:relative}._7JMD3W_search>svg{pointer-events:none;color:var(--dsw-alias-label-tertiary);position:absolute;left:9px}._7JMD3W_search ._7JMD3W_field{width:100%;padding-left:32px}._7JMD3W_intro{box-sizing:border-box;flex:1 0 auto;justify-content:center;align-items:center;padding:24px;display:flex}._7JMD3W_starters{text-align:center;width:min(100%,480px);min-width:0}._7JMD3W_starters img{corner-shape:round;border-radius:50%;width:40px;height:40px;margin:0 auto 12px;display:block}._7JMD3W_starters h3{margin:0;font-size:18px;font-weight:500;line-height:28px}._7JMD3W_starters p{color:var(--dsw-alias-label-tertiary);margin:4px 0 20px;font-size:13px;line-height:20px}._7JMD3W_suggestions{gap:8px;display:grid}._7JMD3W_suggestions button{border-radius:var(--dsw-radius-md);box-shadow:inset 0 0 0 var(--dsh-hairline-width,.5px) var(--dsw-alias-border-l3);align-items:center;gap:12px;padding:10px 12px;font-size:14px;line-height:22px;display:flex}._7JMD3W_suggestions span{flex:1}._7JMD3W_suggestions svg:last-child{color:var(--dsw-alias-label-tertiary)}@media (hover:hover){._7JMD3W_suggestions button:hover,._7JMD3W_switcher:hover,._7JMD3W_match:hover{background:var(--dsw-alias-interactive-bg-hover)}button._7JMD3W_source:hover{text-decoration:underline}}@container (width<=290px){._7JMD3W_archive>span:last-child{display:none}._7JMD3W_filter ._7JMD3W_archive{width:28px;padding-inline:0}}@container _7JMD3W_topic (width<=600px){._7JMD3W_bar ._7JMD3W_newTopic>span:last-child{display:none}._7JMD3W_bar ._7JMD3W_newTopic{width:28px;padding-inline:0}._7JMD3W_bar ._7JMD3W_document{max-width:120px}._7JMD3W_caption[data-has-turns=true] ._7JMD3W_started{display:none}._7JMD3W_caption ._7JMD3W_turns:before{content:none}}@container _7JMD3W_topic (width<=480px){._7JMD3W_bar ._7JMD3W_board>span:last-child{display:none}._7JMD3W_bar ._7JMD3W_board{width:28px;padding-inline:0}._7JMD3W_bar ._7JMD3W_document>span:last-child{display:none}._7JMD3W_bar ._7JMD3W_document{width:28px;padding-inline:0}._7JMD3W_header{padding-inline:8px}._7JMD3W_caption:has(._7JMD3W_running,._7JMD3W_attention) ._7JMD3W_duration{display:none}._7JMD3W_caption>*+:before{margin-inline:4px}._7JMD3W_intro{padding:16px}}@container _7JMD3W_topic (width<=310px){._7JMD3W_bar ._7JMD3W_newTopic,._7JMD3W_tokens,._7JMD3W_duration{display:none}._7JMD3W_bar,._7JMD3W_actions{gap:0}._7JMD3W_caption{margin-left:34px}._7JMD3W_suggestions button{gap:8px}}@container _7JMD3W_topic (height<=440px){._7JMD3W_notices{max-height:32%}._7JMD3W_intro{padding-block:8px}._7JMD3W_starters img{display:none}._7JMD3W_starters h3{font-size:15px;line-height:20px}._7JMD3W_starters p{margin:2px 0 8px}._7JMD3W_suggestions{grid-template-columns:repeat(auto-fit,minmax(min(130px,100%),1fr));gap:4px}._7JMD3W_suggestions button{gap:6px;padding:6px 8px;font-size:12px;line-height:18px}._7JMD3W_suggestions svg:last-child{display:none}}` },
  "src/client/topic/follow-ups.module.css": { text: (context) => `.wqz7Ya_questions{user-select:none;flex-direction:column;align-items:flex-start;gap:6px;min-width:0;display:flex}.wqz7Ya_questions button{border-radius:var(--dsw-radius-md);max-width:100%;min-height:32px;box-shadow:inset 0 0 0 var(--dsh-hairline-width,.5px) var(--dsw-alias-border-l3);color:var(--dsw-alias-label-primary);font:inherit;font-size:var(--dsh-content-font-size-secondary,13px);line-height:calc(20px + var(--dsh-content-font-delta,0px));text-align:start;overflow-wrap:anywhere;white-space:normal;cursor:pointer;background:0 0;border:none;align-items:center;gap:8px;padding:5px 10px;display:flex}.wqz7Ya_questions svg{color:var(--dsw-alias-label-tertiary);flex:none}@media (hover:hover){.wqz7Ya_questions button:hover{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-interactive-bg-hover)}}.wqz7Ya_questions button:active{background:var(--dsw-alias-interactive-bg-active)}.wqz7Ya_dock{user-select:none;background:linear-gradient(transparent, var(--dsw-alias-bg-base) 12px);padding:12px 14px 8px}.wqz7Ya_dock p{color:var(--dsw-alias-label-tertiary);font-size:var(--dsh-content-font-size-secondary,13px);margin:0;line-height:20px}.wqz7Ya_dock p+.wqz7Ya_chips{margin-top:6px}.wqz7Ya_chips{flex-wrap:wrap;gap:8px;display:flex}.wqz7Ya_chips button{border-radius:var(--dsw-radius-sm);cursor:pointer;white-space:nowrap;height:28px;box-shadow:inset 0 0 0 var(--dsh-hairline-width,.5px) var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font:inherit;font-size:var(--dsh-content-font-size-secondary,13px);border:none;padding:0 12px}.wqz7Ya_chips button:hover{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-interactive-bg-hover)}.wqz7Ya_chips button:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px}` },
} }) });
