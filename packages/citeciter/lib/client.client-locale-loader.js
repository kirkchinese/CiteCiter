window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.client-locale-loader.js", deps: ["./client.client-ui-buttons.module.css.js","./client.shared-profile.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_buttons = require('./client.client-ui-buttons.module.css.js');
const require_profile = require('./client.shared-profile.js');
let react = require("react");
let _deepseek_ai_dsh_client_store = require("@deepseek-ai/dsh-client-store");
let react_jsx_runtime = require("react/jsx-runtime");

//#region src/client/locale-loader.ts
function lazyLocale(ctx, name, parent) {
	let disposed = false;
	let translate;
	ctx.effect(() => () => {
		disposed = true;
	}, `${name}: locale lifetime`);
	return (dictionaries) => {
		if (disposed) throw new Error(`${name} was unloaded`);
		if (translate) return translate;
		ctx.effect(() => ctx.locale.register(name, dictionaries), `${name}: dictionary`);
		const common = ctx.locale.bind(parent ?? "citeciter");
		const local = ctx.locale.bind(name);
		const own = (key) => Object.hasOwn(dictionaries.en, key);
		translate = (key, params) => own(key) ? local(key, params) : common(key, params);
		return translate;
	};
}

//#endregion
//#region src/client/profile/index.tsx
function createProfile(ctx, config, draft) {
	const register = lazyLocale(ctx, "citeciterProfile");
	const Editor = (0, react.lazy)(async () => {
		const editor = await require.async("./client.profile-editor.js", { deps: ["./client.client-ui-buttons.module.css.js","./client.shared-ids.js","./client.shared-profile.js","./client.client-ui-controls.module.css.js"] });
		const t = register(editor.dictionaries);
		return { default: (props) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(editor.default, {
			...props,
			t
		}) };
	});
	const state = (0, _deepseek_ai_dsh_client_store.createSnapshotStore)({
		editing: false,
		error: false
	});
	let latest = 0;
	let folder = () => "";
	let connect = (_path) => Promise.resolve(false);
	let setUpdates = (_enabled) => Promise.resolve(false);
	let setMemory = (_enabled) => Promise.resolve(false);
	ctx.inject(["configForms"], (scope) => {
		const form = scope.configForms.get("citeciter");
		folder = () => {
			const value = form.getSnapshot().value?.obsidianVault;
			return typeof value === "string" ? value : "";
		};
		connect = (path) => form.set("obsidianVault", path);
		setUpdates = (enabled) => scope.configForms.get("citeciter").set("profileUpdates", enabled);
		setMemory = (enabled) => scope.configForms.get("citeciter").set("profileMemory", enabled);
	});
	const read = async (name) => {
		const result = await ctx.remote.citeciter.profileRead({ name });
		if (!result.ok) throw new Error(result.error.message);
		return result.value;
	};
	const load = async () => {
		const request = ++latest;
		try {
			const main = await read("profile");
			if (request === latest) state.set({
				...state.getSnapshot(),
				main,
				error: false
			});
		} catch (_loadFailed) {
			if (request === latest) state.set({
				...state.getSnapshot(),
				error: true
			});
		}
	};
	return {
		state,
		read,
		load,
		Editor,
		updates: {
			getSnapshot: () => config.profileUpdates?.get() !== false,
			subscribe: (listener) => config.profileUpdates?.subscribe(listener) ?? (() => {})
		},
		setUpdates: (enabled) => setUpdates(enabled),
		memory: {
			getSnapshot: () => config.profileMemory?.get() === true,
			subscribe: (listener) => config.profileMemory?.subscribe(listener) ?? (() => {})
		},
		setMemory: (enabled) => setMemory(enabled),
		async memoryAvailable() {
			const sourceId = ctx.sidebarRight.mounted.getSnapshot();
			if (!sourceId) return false;
			const result = await ctx.remote.citeciter.profileMemory({ sourceId });
			if (!result.ok) throw new Error(result.error.message);
			return result.value.available;
		},
		async tidy(title, prompt) {
			const sourceId = ctx.sidebarRight.mounted.getSnapshot();
			if (!sourceId || !draft) return false;
			const result = await ctx.remote.citeciter.prepare({
				sourceId,
				target: "new",
				title
			});
			if (!result.ok || ctx.sidebarRight.mounted.getSnapshot() !== sourceId) return false;
			return (await draft({
				sourceId,
				topicId: result.value.topicId,
				quote: "",
				prompt
			})).ok;
		},
		open() {
			state.set({
				...state.getSnapshot(),
				editing: true
			});
			load();
		},
		close() {
			state.set({
				...state.getSnapshot(),
				editing: false
			});
		},
		async list() {
			const result = await ctx.remote.citeciter.profileList({});
			if (!result.ok) throw new Error(result.error.message);
			return result.value.files;
		},
		async save(file) {
			const result = await ctx.remote.citeciter.profileSave(file);
			if (!result.ok) throw new Error(result.error.message);
			if (file.name === "profile") {
				++latest;
				state.set({
					...state.getSnapshot(),
					main: result.value,
					error: false
				});
			} else await load();
			return result.value;
		},
		async vaults() {
			const result = await ctx.remote.citeciter.profileVaults({});
			return {
				choices: result.ok ? result.value.vaults : [],
				folder: folder()
			};
		},
		async connect(path) {
			if (path && !(await ctx.remote.citeciter.profileValidateVault({ folder: path })).ok) return false;
			return connect(path);
		}
	};
}
function Profile({ profile, t, settings, teaching, notes }) {
	const [keepFirst, keep] = (0, react.useState)(false);
	const state = (0, react.useSyncExternalStore)(profile.state.subscribe, profile.state.getSnapshot);
	(0, react.useEffect)(() => {
		profile.load();
	}, [profile]);
	if (state.error) return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
		role: "alert",
		children: [
			t("profile.loadError"),
			" ",
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.Button, {
				size: "sm",
				onClick: () => {
					profile.load();
				},
				children: t("profile.retry")
			})
		]
	});
	if (!state.main) return null;
	const first = !settings && !state.editing;
	if (first && !keepFirst && require_profile.readProfile(state.main.text).focus) return null;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react.Suspense, {
		fallback: null,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(profile.Editor, {
			profile,
			main: state.main,
			first,
			settings,
			teaching,
			notes,
			keep
		})
	});
}
function FocusCard(props) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Profile, {
		...props,
		settings: false
	});
}
function ProfileSettings(props) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Profile, {
		...props,
		settings: true
	});
}

//#endregion
Object.defineProperty(exports, 'FocusCard', {
  enumerable: true,
  get: function () {
    return FocusCard;
  }
});
Object.defineProperty(exports, 'ProfileSettings', {
  enumerable: true,
  get: function () {
    return ProfileSettings;
  }
});
Object.defineProperty(exports, 'createProfile', {
  enumerable: true,
  get: function () {
    return createProfile;
  }
});
Object.defineProperty(exports, 'lazyLocale', {
  enumerable: true,
  get: function () {
    return lazyLocale;
  }
});
return module.exports; } });
