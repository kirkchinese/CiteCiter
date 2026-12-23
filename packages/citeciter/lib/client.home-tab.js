window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.home-tab.js", deps: ["./client.shared-teacher.js","./client.client-drafts.js","./client.client-locale-loader.js","./client.client-ui-icons.js","./client.client-ui-buttons.module.css.js","./client.client-ui-controls.module.css.js","./client.client-topic-icons.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_addresses = require('./client.shared-teacher.js');
const require_drafts = require('./client.client-drafts.js');
const require_profile = require('./client.client-locale-loader.js');
const require_icons = require('./client.client-ui-icons.js');
const require_buttons = require('./client.client-ui-buttons.module.css.js');
const require_controls = require('./client.client-ui-controls.module.css.js');
const require_icons$1 = require('./client.client-topic-icons.js');
let react = require("react");
let react_jsx_runtime = require("react/jsx-runtime");

//#region src/client/home/focus.tsx
const first = /* @__PURE__ */ new WeakMap();
function WorkspaceFocus({ profile, t, landing, visible }) {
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
		t
	});
}

//#endregion
//#region \0citeciter-asset:assets/citeciter-mascot.png
var citeciter_mascot_default = require.asset("plugins/@kirkchinese/dsh-citeciter/assets/citeciter-mascot-584de5be7da1.png");

//#endregion
//#region src/shared/usage.ts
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

//#endregion
//#region src/client/topic/presentation.ts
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

//#endregion
//#region \0citeciter-css:src/client/topic/topic.module.css.mjs
var topic_module_css_default = {
	"actions": "_7JMD3W_actions",
	"activity": "_7JMD3W_activity",
	"archive": "_7JMD3W_archive",
	"attention": "_7JMD3W_attention",
	"bar": "_7JMD3W_bar",
	"board": "_7JMD3W_board",
	"caption": "_7JMD3W_caption",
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

//#endregion
//#region src/client/topic/filter.tsx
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

//#endregion
//#region src/client/topic/topic-bar.tsx
function Switcher({ view }) {
	const { t, title, catalog, topicId, visible } = view;
	const id = (0, react.useId)();
	const panel = (0, react.useRef)(null);
	const trigger = (0, react.useRef)(null);
	const [open, setOpen] = (0, react.useState)(false);
	const [query, setQuery] = (0, react.useState)("");
	const [archived, setArchived] = (0, react.useState)(view.row?.archived ?? false);
	const rows = open ? matchingTopics(catalog.topics.topics, archived, query).filter((row) => !row.deletionPending) : [];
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
	const age = relativeAge(Date.now(), row.createdAt);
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
	["quiz", require_icons$1.QuizIcon]
];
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
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("topic.source", { title: view.source }) }),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: topic_module_css_default.suggestions,
					children: view.row?.code ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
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
							onClick: view.openLibrary,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.BookIcon, {}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("starter.library") })]
						})
					] })
				})
			]
		})
	});
}

//#endregion
//#region src/client/topic/questions.ts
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

//#endregion
//#region \0citeciter-css:src/client/topic/follow-ups.module.css.mjs
var follow_ups_module_css_default = { "questions": "wqz7Ya_questions" };

//#endregion
//#region src/client/topic/follow-ups.tsx
const TopicContext = (0, react.createContext)(null);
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

//#endregion
//#region src/client/topic/topic-tab.tsx
const Blank = (0, react.createContext)(false);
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
	const { sessionId, topicId, SessionProvider, TopicNotice, t, children, profile } = props;
	const resource = props.useResource(require_addresses.topicAddress(topicId));
	const source = props.useSessions((state) => state.byId[sessionId]?.title)?.trim() || t("topic.main");
	const hasAnswer = props.useChat((snapshot) => snapshot.navigation.items().some((turn) => turn.response.trim() !== ""));
	const catalog = props.useTopics((snapshot) => snapshot);
	const followUps = props.useFollowUps((enabled) => enabled);
	const available = props.useContextView((enabled) => enabled);
	const { contextTopics } = props;
	const [requested, setRequested] = (0, react.useState)(() => contextTopics.has(topicId));
	const row = catalog.topics.topics.find((topic) => topic.topicId === topicId);
	const canShow = available && (row?.turns ?? 0) > 0;
	const context = requested && canShow;
	const toggleContext = canShow ? () => {
		if (context) contextTopics.delete(topicId);
		else contextTopics.add(topicId);
		setRequested(!context);
	} : void 0;
	const sessionTitle = props.useSessions((state) => state.byId[topicId]?.title);
	const title = row?.title.trim() || sessionTitle?.trim() || t("topic.untitled");
	const { tab } = props.useTabInfo();
	const portal = props.useDocumentPortal();
	const value = resource.value;
	if (resource.status !== "live" || value?.kind !== "topic" || value.value.sessionId !== topicId) {
		const failed = resource.status === "failed";
		return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: topic_module_css_default.status,
			role: failed ? "alert" : "status",
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
				size: "sm",
				onClick: props.back,
				children: t("topic.back")
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: failed ? t("topic.failed", { message: resource.failure?.message ?? "" }) : t("topic.loading") })]
		});
	}
	const quote = row?.quote;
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
		visible: tab.visible,
		openTopic: props.openTopic,
		back: props.back,
		observeDraft: props.observeDraft,
		newTopic: props.newTopic,
		starter: (prompt) => {
			props.starter(topicId, prompt);
		},
		board: (anchor) => {
			props.openBoard(topicId, anchor);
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
					surface: props.separate ? "separate" : "workspace",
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
				visible: tab.visible,
				landing: "topic"
			}), TopicNotice !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(TopicNotice, {
				sourceId: sessionId,
				topicId
			})]
		})
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: topic_module_css_default.root,
		"data-citeciter-topic": topicId,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(TopicContext.Provider, {
			value: view,
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SessionProvider, {
				session: value.value,
				children
			})
		})
	});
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
	const running = useSession((session) => session.running || session.awaitingFirstTurn || session.pendingSubmissions.length > 0);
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
		view !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(TopicBar, {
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

//#endregion
//#region \0citeciter-css:src/client/home/home-page.module.css.mjs
var home_page_module_css_default = {
	"draft": "_3TrgJG_draft",
	"empty": "_3TrgJG_empty",
	"excerpt": "_3TrgJG_excerpt",
	"frame": "_3TrgJG_frame",
	"header": "_3TrgJG_header",
	"list": "_3TrgJG_list",
	"page": "_3TrgJG_page",
	"pending": "_3TrgJG_pending",
	"renaming": "_3TrgJG_renaming",
	"row": "_3TrgJG_row",
	"rowMain": "_3TrgJG_rowMain",
	"rowTitle": "_3TrgJG_rowTitle",
	"status": "_3TrgJG_status",
	"usage": "_3TrgJG_usage"
};

//#endregion
//#region src/client/home/home-page.tsx
function RenameField({ topic, rename, setRenaming, t }) {
	const [value, setValue] = (0, react.useState)(topic.title);
	const commit = () => {
		setRenaming(void 0);
		const title = value.trim();
		if (title !== "" && title !== topic.title) rename(topic.topicId, title);
	};
	const keys = (event) => {
		if (event.nativeEvent.isComposing) return;
		if (event.key === "Enter") commit();
		else if (event.key === "Escape") {
			event.stopPropagation();
			setRenaming(void 0);
		}
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.TextInput, {
		className: home_page_module_css_default.renaming,
		"aria-label": t("home.renameLabel"),
		value,
		maxLength: 200,
		autoFocus: true,
		onChange: (event) => {
			setValue(event.target.value);
		},
		onKeyDown: keys,
		onBlur: commit
	});
}
function DeletionRow({ topic, retryDeletion, t }) {
	const [busy, setBusy] = (0, react.useState)(false);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", {
		className: home_page_module_css_default.row,
		"data-citeciter-topic-row": topic.topicId,
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: home_page_module_css_default.pending,
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: home_page_module_css_default.rowTitle,
				children: topic.title.trim() || t("topic.untitled")
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("home.deletionPending") })]
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
			size: "sm",
			variant: "outline",
			disabled: busy,
			onClick: () => {
				setBusy(true);
				retryDeletion(topic.topicId).finally(() => {
					setBusy(false);
				});
			},
			children: t("home.retry")
		})]
	});
}
function TopicRow(props) {
	const { topic, sessionId, portal, useContextMenu, renderFactorySlot, openTopic, t } = props;
	const { getTriggerProps } = useContextMenu();
	const title = topic.title.trim() || t("topic.untitled");
	const target = {
		kind: "citeciterTopic",
		value: {
			topicId: topic.topicId,
			sourceId: sessionId,
			title: topic.title,
			archived: topic.archived,
			surface: "home"
		}
	};
	const excerpt = props.draft || topic.quote?.excerpt || topic.document?.title;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", {
		className: home_page_module_css_default.row,
		"data-citeciter-topic-row": topic.topicId,
		children: [
			props.renaming === topic.topicId ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(RenameField, { ...props }) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
				type: "button",
				className: home_page_module_css_default.rowMain,
				...getTriggerProps(target),
				onClick: () => {
					openTopic(topic.topicId);
				},
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
						className: home_page_module_css_default.rowTitle,
						children: [props.draft !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: home_page_module_css_default.draft,
							children: t("home.draft")
						}), title]
					}),
					excerpt !== void 0 && excerpt !== title && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: home_page_module_css_default.excerpt,
						children: excerpt
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Activity, {
						row: topic,
						t
					})
				]
			}),
			topic.lecture !== void 0 && topic.lecture.beats > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.IconButton, {
				portal,
				label: t("menu.board"),
				icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.BoardIcon, {}),
				onClick: () => {
					props.openBoard(topic.topicId);
				}
			}),
			renderFactorySlot("contextMenu.button", {
				target,
				label: t("home.more", { title }),
				size: "row"
			})
		]
	});
}
function HomePage(props) {
	const { t, archived, query, HomeCard, profile } = props;
	const [renaming, setRenaming] = (0, react.useState)();
	const request = props.useRenameRequest((value) => value);
	const previous = (0, react.useRef)(request);
	(0, react.useEffect)(() => {
		if (request !== null && request !== previous.current) setRenaming(request.topicId);
		previous.current = request;
	}, [request]);
	const snapshot = props.useTopics((value) => value);
	const markers = (0, react.useSyncExternalStore)(props.drafts.state.subscribe, props.drafts.state.getSnapshot);
	const { tab } = props.useTabInfo();
	const topics = matchingTopics(snapshot.topics.topics, archived, query);
	const usage = catalogTokens(snapshot.topics.topics);
	const portal = props.useDocumentPortal();
	const content = () => {
		if (snapshot.failure !== void 0) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: home_page_module_css_default.status,
			role: "alert",
			children: t("home.failed", { message: snapshot.failure })
		});
		if (!snapshot.topics.loaded) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: home_page_module_css_default.status,
			children: t("home.loading")
		});
		if (topics.length !== 0) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
			className: home_page_module_css_default.list,
			"aria-label": t(archived ? "home.archivedTab" : "home.active"),
			children: topics.map((topic) => topic.deletionPending ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DeletionRow, {
				topic,
				retryDeletion: props.retryDeletion,
				t
			}, topic.topicId) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(TopicRow, {
				...props,
				topic,
				portal,
				draft: topic.turns === 0 && !topic.archived ? markers.get(topic.topicId) ?? void 0 : void 0,
				renaming,
				setRenaming
			}, topic.topicId))
		});
		if (query.trim() !== "") return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: home_page_module_css_default.status,
			children: [
				t("home.noMatches"),
				" ",
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
					size: "sm",
					onClick: () => {
						props.setQuery("");
					},
					children: t("home.clear")
				})
			]
		});
		if (archived) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: home_page_module_css_default.status,
			children: t("home.emptyArchived")
		});
		return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: home_page_module_css_default.empty,
			"data-citeciter-empty": "",
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.CiterIcon, { size: 28 }),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", { children: t("home.emptyTitle") }),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("home.empty") })
			]
		});
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: home_page_module_css_default.frame,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: home_page_module_css_default.page,
			"data-citeciter-home": "",
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
					className: home_page_module_css_default.header,
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", { children: t("home.active") }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
							size: "sm",
							icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.BookIcon, {}),
							onClick: props.openLibrary,
							children: t("home.library")
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
							size: "sm",
							variant: "primary",
							icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_icons.PlusIcon, {}),
							onClick: props.newTopic,
							children: t("home.new")
						})
					]
				}),
				usage && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: home_page_module_css_default.usage,
					children: t(usage.partial ? "home.knownTokens" : "home.totalTokens", { count: usage.total.toLocaleString() })
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(WorkspaceFocus, {
					profile,
					t,
					visible: tab.visible,
					landing: "list"
				}),
				HomeCard !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(HomeCard, { sourceId: props.sessionId }),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(TopicFilter, { ...props }),
				content()
			]
		})
	});
}

//#endregion
//#region src/client/home/topic-dialog.tsx
function TopicDialogBody({ dialog, useDocumentPortal, close, rename, remove, t }) {
	const portal = useDocumentPortal();
	const [title, setTitle] = (0, react.useState)(dialog.topic.title);
	const [busy, setBusy] = (0, react.useState)(false);
	const run = (work) => {
		setBusy(true);
		work().then((done) => {
			if (done) close();
			else setBusy(false);
		});
	};
	if (dialog.kind === "rename") {
		const submit = () => {
			const next = title.trim();
			if (next === "" || next === dialog.topic.title) {
				close();
				return;
			}
			run(() => rename(dialog.topic.topicId, next));
		};
		return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.Dialog, {
			open: true,
			title: t("dialog.renameTitle"),
			closeLabel: t("dialog.close"),
			onClose: close,
			portal,
			footer: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
				size: "sm",
				variant: "outline",
				onClick: close,
				children: t("dialog.cancel")
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
				size: "sm",
				variant: "primary",
				disabled: busy || title.trim() === "",
				onClick: submit,
				children: t("dialog.renameConfirm")
			})] }),
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_controls.TextInput, {
				"data-dialog-autofocus": "",
				"aria-label": t("home.renameLabel"),
				value: title,
				maxLength: 200,
				onChange: (event) => {
					setTitle(event.target.value);
				},
				onKeyDown: (event) => {
					if (event.key === "Enter" && !event.nativeEvent.isComposing) submit();
				}
			})
		});
	}
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(require_controls.Dialog, {
		open: true,
		title: t("dialog.deleteTitle"),
		closeLabel: t("dialog.close"),
		onClose: close,
		portal,
		footer: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
			size: "sm",
			variant: "outline",
			"data-dialog-autofocus": "",
			onClick: close,
			children: t("dialog.cancel")
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
			size: "sm",
			variant: "danger",
			disabled: busy,
			onClick: () => {
				run(() => remove(dialog.topic));
			},
			children: t("dialog.deleteConfirm")
		})] }),
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("dialog.deleteBody") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("dialog.deleteId", { id: dialog.topic.topicId }) })]
	});
}

//#endregion
//#region src/client/home/home-tab.tsx
function HomeTab(props) {
	const topicId = props.useSelection((value) => value);
	const { tab } = props.useTabInfo();
	const saved = props.useStore((state) => state.tab === tab.id && typeof state.topic === "string" ? state.topic : null);
	const { topics: catalog, failure } = props.useTopics((snapshot) => snapshot);
	const [resuming, setResuming] = (0, react.useState)(topicId === void 0 && saved !== null);
	const { actions, restoreTopic } = props;
	(0, react.useEffect)(() => {
		if (resuming) {
			if (!catalog.loaded && failure === void 0 && topicId === void 0) return;
			setResuming(false);
			if (topicId === void 0 && saved !== null && catalog.topics.some((row) => row.topicId === saved && !row.deletionPending)) {
				restoreTopic(saved);
				return;
			}
		}
		if ((topicId ?? null) !== saved) actions.remember(tab.id, topicId ?? null);
	}, [
		actions,
		catalog,
		failure,
		resuming,
		saved,
		restoreTopic,
		tab.id,
		topicId
	]);
	const [query, setQuery] = (0, react.useState)("");
	const [archived, setArchived] = (0, react.useState)(false);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(props.MigrationLifetime, {
		sourceId: props.sessionId,
		signal: tab.signal
	}), topicId !== void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(TopicPanel, {
		...props,
		topicId,
		separate: false,
		children: props.renderSlot("citeciter.workspace.conversation", {})
	}, topicId) : resuming ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		"aria-busy": "true",
		style: { height: 40 }
	}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(HomePage, {
		...props,
		query,
		setQuery,
		archived,
		setArchived
	})] });
}

//#endregion
exports.FollowUps = FollowUps;
exports.HomeTab = HomeTab;
exports.TopicConversation = TopicConversation;
exports.TopicDialogBody = TopicDialogBody;
exports.TopicTab = TopicTab;
return module.exports; },
meta: () => ({ stylesheets: {
  "src/client/topic/topic.module.css": { text: (context) => `._7JMD3W_root{width:100%;min-width:0;height:100%;min-height:0;color:var(--dsw-alias-label-primary);flex-direction:column;display:flex;container:_7JMD3W_topic/size}._7JMD3W_status{color:var(--dsw-alias-label-tertiary);font-size:var(--dsh-content-font-size-secondary,13px);margin:0;padding:16px;line-height:20px}._7JMD3W_header{border-bottom:var(--dsh-hairline-width,.5px) solid var(--dsw-alias-border-l2);flex:none;padding:6px 12px}._7JMD3W_bar,._7JMD3W_actions,._7JMD3W_more,._7JMD3W_switcher,._7JMD3W_filter,._7JMD3W_search,._7JMD3W_activity,._7JMD3W_caption{align-items:center;gap:4px;min-width:0;display:flex}._7JMD3W_actions{flex:none;margin-left:auto}._7JMD3W_more{justify-content:center;width:28px;height:28px}._7JMD3W_switcher,._7JMD3W_usage,._7JMD3W_match,._7JMD3W_suggestions button,button._7JMD3W_source{color:inherit;font:inherit;text-align:left;cursor:pointer;border-radius:var(--dsw-radius-sm);background:0 0;border:0;padding:0}._7JMD3W_switcher{padding:4px 6px;font-size:14px;font-weight:500;line-height:20px}._7JMD3W_switcher svg,._7JMD3W_suggestions svg{color:var(--dsw-alias-label-secondary);flex:none}._7JMD3W_switcher span,._7JMD3W_source,._7JMD3W_source>span,._7JMD3W_match>span:first-child,._7JMD3W_starters p{text-overflow:ellipsis;white-space:nowrap;min-width:0;overflow:hidden}._7JMD3W_caption,._7JMD3W_activity{color:var(--dsw-alias-label-tertiary);white-space:nowrap;font-variant-numeric:tabular-nums;gap:2px 0;font-size:12px;line-height:18px}._7JMD3W_caption{margin:2px 4px 2px 38px}._7JMD3W_usage{color:var(--dsw-alias-label-secondary);text-underline-offset:2px;text-decoration:underline}._7JMD3W_activity{flex-wrap:wrap}._7JMD3W_caption>*+:before,._7JMD3W_activity>*+:before{content:"·";color:var(--dsw-alias-label-tertiary);margin-inline:6px}._7JMD3W_running{color:var(--dsw-alias-state-business-primary);align-items:center;display:inline-flex}._7JMD3W_spinner{box-sizing:border-box;corner-shape:round;border:1.5px solid;border-right-color:#0000;border-radius:50%;width:12px;height:12px;margin-right:4px}@media (prefers-reduced-motion:no-preference){._7JMD3W_spinner{animation:.8s linear infinite _7JMD3W_spinning}}@keyframes _7JMD3W_spinning{to{transform:rotate(1turn)}}._7JMD3W_attention{color:var(--dsw-alias-state-warn-primary)}button._7JMD3W_source{color:var(--dsw-alias-label-secondary);align-items:center;display:inline-flex}button._7JMD3W_source span{padding-right:4px}._7JMD3W_notices{flex:none;max-height:45%;overflow:auto}._7JMD3W_notices:not(:empty){box-sizing:border-box;flex-direction:column;gap:8px;width:min(100%,752px);margin-inline:auto;padding:8px 16px;display:flex}._7JMD3W_notices>*{flex:none}._7JMD3W_picker{--citer-width:min(356px, 100vw - 16px);inset:auto;left:clamp(8px, var(--citer-picker-x), 100vw - var(--citer-width) - 8px);top:min(var(--citer-picker-y), max(8px, 100dvh - 220px));box-sizing:border-box;width:var(--citer-width);max-height:min(404px, 100dvh - min(var(--citer-picker-y), max(8px, 100dvh - 220px)) - 12px);border-radius:var(--dsw-radius-md);color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2);--dsw-elevation-stroke-color:var(--dsw-alias-border-l1);box-shadow:var(--dsw-elevation-prominent);border:0;margin:0;padding:4px;font-size:14px;position:fixed}._7JMD3W_picker:popover-open{flex-direction:column;display:flex}._7JMD3W_picker>._7JMD3W_filter{padding:6px}._7JMD3W_picker>button{flex:none;justify-content:flex-start;height:34px;font-size:13px}._7JMD3W_results{border-block:var(--dsh-hairline-width,.5px) solid var(--dsw-alias-border-l2);margin-bottom:4px;padding-block:4px;overflow:hidden auto}._7JMD3W_results p{color:var(--dsw-alias-label-tertiary);margin:12px;font-size:13px}._7JMD3W_match{grid-template-columns:minmax(0,1fr) 16px;gap:2px 6px;width:100%;padding:6px 10px;font-size:13px;line-height:20px;display:grid}._7JMD3W_match ._7JMD3W_activity{grid-area:2/1}._7JMD3W_match>svg{grid-area:1/2/3;align-self:center}._7JMD3W_match[aria-current=true],._7JMD3W_archive[aria-pressed=true],._7JMD3W_switcher[aria-expanded=true]{background:var(--dsw-alias-interactive-bg-active)}._7JMD3W_filter{flex:none;gap:8px;container-type:inline-size}._7JMD3W_archive{flex:none}._7JMD3W_search{flex:1;position:relative}._7JMD3W_search>svg{pointer-events:none;color:var(--dsw-alias-label-tertiary);position:absolute;left:9px}._7JMD3W_search ._7JMD3W_field{width:100%;padding-left:32px}._7JMD3W_intro{box-sizing:border-box;flex:1 0 auto;justify-content:center;align-items:center;padding:24px;display:flex}._7JMD3W_starters{text-align:center;width:min(100%,480px);min-width:0}._7JMD3W_starters img{corner-shape:round;border-radius:50%;width:40px;height:40px;margin:0 auto 12px;display:block}._7JMD3W_starters h3{margin:0;font-size:18px;font-weight:500;line-height:28px}._7JMD3W_starters p{color:var(--dsw-alias-label-tertiary);margin:4px 0 20px;font-size:13px;line-height:20px}._7JMD3W_suggestions{gap:8px;display:grid}._7JMD3W_suggestions button{border-radius:var(--dsw-radius-md);box-shadow:inset 0 0 0 var(--dsh-hairline-width,.5px) var(--dsw-alias-border-l3);align-items:center;gap:12px;padding:10px 12px;font-size:14px;line-height:22px;display:flex}._7JMD3W_suggestions span{flex:1}._7JMD3W_suggestions svg:last-child{color:var(--dsw-alias-label-tertiary)}@media (hover:hover){._7JMD3W_suggestions button:hover,._7JMD3W_switcher:hover,._7JMD3W_match:hover{background:var(--dsw-alias-interactive-bg-hover)}button._7JMD3W_source:hover{text-decoration:underline}}@container (width<=290px){._7JMD3W_archive>span:last-child{display:none}._7JMD3W_filter ._7JMD3W_archive{width:28px;padding-inline:0}}@container _7JMD3W_topic (width<=600px){._7JMD3W_bar ._7JMD3W_newTopic>span:last-child{display:none}._7JMD3W_bar ._7JMD3W_newTopic{width:28px;padding-inline:0}._7JMD3W_caption[data-has-turns=true] ._7JMD3W_started{display:none}._7JMD3W_caption ._7JMD3W_turns:before{content:none}}@container _7JMD3W_topic (width<=480px){._7JMD3W_bar ._7JMD3W_board>span:last-child{display:none}._7JMD3W_bar ._7JMD3W_board{width:28px;padding-inline:0}._7JMD3W_header{padding-inline:8px}._7JMD3W_caption:has(._7JMD3W_running,._7JMD3W_attention) ._7JMD3W_duration{display:none}._7JMD3W_caption>*+:before{margin-inline:4px}._7JMD3W_intro{padding:16px}}@container _7JMD3W_topic (width<=310px){._7JMD3W_bar ._7JMD3W_newTopic,._7JMD3W_tokens,._7JMD3W_duration{display:none}._7JMD3W_bar,._7JMD3W_actions{gap:0}._7JMD3W_caption{margin-left:34px}._7JMD3W_suggestions button{gap:8px}}@container _7JMD3W_topic (height<=440px){._7JMD3W_notices{max-height:32%}._7JMD3W_intro{padding-block:8px}._7JMD3W_starters img{display:none}._7JMD3W_starters h3{font-size:15px;line-height:20px}._7JMD3W_starters p{margin:2px 0 8px}._7JMD3W_suggestions{grid-template-columns:repeat(auto-fit,minmax(min(130px,100%),1fr));gap:4px}._7JMD3W_suggestions button{gap:6px;padding:6px 8px;font-size:12px;line-height:18px}._7JMD3W_suggestions svg:last-child{display:none}}` },
  "src/client/topic/follow-ups.module.css": { text: (context) => `.wqz7Ya_questions{user-select:none;flex-direction:column;align-items:flex-start;gap:6px;min-width:0;display:flex}.wqz7Ya_questions button{border-radius:var(--dsw-radius-md);max-width:100%;min-height:32px;box-shadow:inset 0 0 0 var(--dsh-hairline-width,.5px) var(--dsw-alias-border-l3);color:var(--dsw-alias-label-primary);font:inherit;font-size:var(--dsh-content-font-size-secondary,13px);line-height:calc(20px + var(--dsh-content-font-delta,0px));text-align:start;overflow-wrap:anywhere;white-space:normal;cursor:pointer;background:0 0;border:none;align-items:center;gap:8px;padding:5px 10px;display:flex}.wqz7Ya_questions svg{color:var(--dsw-alias-label-tertiary);flex:none}@media (hover:hover){.wqz7Ya_questions button:hover{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-interactive-bg-hover)}}.wqz7Ya_questions button:active{background:var(--dsw-alias-interactive-bg-active)}` },
  "src/client/home/home-page.module.css": { text: (context) => `._3TrgJG_frame{--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2);--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2);width:100%;height:100%;min-height:0;overflow:auto;container-type:inline-size}._3TrgJG_page{box-sizing:border-box;max-width:760px;min-height:100%;color:var(--dsw-alias-label-primary);flex-direction:column;gap:16px;margin:0 auto;padding:20px;font-size:14px;display:flex}._3TrgJG_header{align-items:center;gap:4px;display:flex}._3TrgJG_header h2{flex:1;margin:0;font-size:18px;font-weight:500;line-height:28px}._3TrgJG_usage{color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums;margin-top:-8px;font-size:12px;line-height:18px}._3TrgJG_status{color:var(--dsw-alias-label-tertiary);margin:0;font-size:13px;line-height:20px}._3TrgJG_list{flex-direction:column;gap:2px;margin:-8px -8px 0;padding:0;list-style:none;display:flex}._3TrgJG_row{border-radius:var(--dsw-radius-sm);align-items:center;gap:12px;min-width:0;padding-right:12px;display:flex}._3TrgJG_row:focus-within{background:var(--dsw-alias-interactive-bg-hover)}@media (hover:hover){._3TrgJG_row:hover{background:var(--dsw-alias-interactive-bg-hover)}}._3TrgJG_rowMain{border-radius:var(--dsw-radius-md);min-width:0;color:inherit;font:inherit;text-align:start;cursor:pointer;background:0 0;border:0;flex-direction:column;flex:1;gap:3px;padding:10px 0 10px 8px;display:flex}._3TrgJG_rowMain:focus-visible{outline-offset:-2px}._3TrgJG_pending{flex-direction:column;flex:1;gap:3px;min-width:0;padding:10px 0 10px 8px;display:flex}._3TrgJG_pending>span:last-child{color:var(--dsw-alias-state-warn-primary);font-size:12px;line-height:18px}._3TrgJG_rowTitle,._3TrgJG_excerpt{text-overflow:ellipsis;white-space:nowrap;min-width:0;line-height:20px;overflow:hidden}._3TrgJG_rowTitle{font-size:14px;font-weight:500}._3TrgJG_draft{color:var(--dsw-alias-state-business-primary);margin-right:8px;font-size:12px}._3TrgJG_excerpt{border-left:2px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary);font-size:var(--dsh-content-font-size-secondary,13px);line-height:calc(20px + var(--dsh-content-font-delta,0px));padding-left:8px}._3TrgJG_renaming{flex:1;margin:8px}._3TrgJG_empty{text-align:center;flex-direction:column;flex:1;justify-content:center;align-items:center;gap:8px;padding:24px 0 15%;display:flex}._3TrgJG_empty h3{margin:4px 0 0;font-size:15px;font-weight:500;line-height:22px}._3TrgJG_empty p{max-width:280px;color:var(--dsw-alias-label-secondary);text-wrap:balance;margin:0;font-size:13px;line-height:20px}@container (width<=400px){._3TrgJG_page{gap:12px;padding:16px 12px}}@container (width<=270px){._3TrgJG_header{flex-wrap:wrap}._3TrgJG_header h2{flex-basis:100%;font-size:16px}._3TrgJG_header button{padding-inline:6px}}` },
} }) });
