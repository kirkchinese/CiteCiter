window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.client-ui-controls.module.css.js", deps: ["./client.client-ui-buttons.module.css.js"], factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const require_buttons = require('./client.client-ui-buttons.module.css.js');
let react = require("react");
let react_jsx_runtime = require("react/jsx-runtime");

//#region \0citeciter-css:src/client/ui/controls.module.css.mjs
var controls_module_css_default = {
	"citer-fade-in": "nfzfKW_citer-fade-in",
	"dialog": "nfzfKW_dialog",
	"dialogBody": "nfzfKW_dialogBody",
	"dialogFooter": "nfzfKW_dialogFooter",
	"dialogHeader": "nfzfKW_dialogHeader",
	"dialogRoot": "nfzfKW_dialogRoot",
	"dialogTitle": "nfzfKW_dialogTitle",
	"indicator": "nfzfKW_indicator",
	"input": "nfzfKW_input",
	"mask": "nfzfKW_mask",
	"multiline": "nfzfKW_multiline",
	"segment": "nfzfKW_segment",
	"segments": "nfzfKW_segments",
	"switch": "nfzfKW_switch",
	"thumb": "nfzfKW_thumb"
};

//#endregion
//#region src/client/ui/controls.tsx
function Switch({ checked, onChange, label, disabled = false, describedBy }) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
		type: "button",
		role: "switch",
		"aria-checked": checked,
		"aria-label": label,
		"aria-describedby": describedBy,
		disabled,
		className: controls_module_css_default.switch,
		onClick: () => {
			onChange(!checked);
		},
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { className: controls_module_css_default.thumb })
	});
}
const TextInput = (0, react.forwardRef)(function TextInput({ className, style, ...rest }, ref) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
		className: require_buttons.classes(controls_module_css_default.input, className),
		style,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
			ref,
			...rest
		})
	});
});
function TextArea({ className, ...rest }) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
		className: require_buttons.classes(controls_module_css_default.input, controls_module_css_default.multiline, className),
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", { ...rest })
	});
}
function Segmented({ value, options, onChange, label, disabled = false, className }) {
	const index = Math.max(0, options.findIndex((option) => option.value === value));
	const move = (event) => {
		const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
		if (step === 0 || options.length === 0) return;
		event.preventDefault();
		const next = options[(index + step + options.length) % options.length];
		if (next !== void 0) onChange(next.value);
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		role: "radiogroup",
		"aria-label": label,
		className: require_buttons.classes(controls_module_css_default.segments, className),
		style: {
			"--citer-segment-count": options.length,
			"--citer-segment-index": index
		},
		onKeyDown: move,
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: controls_module_css_default.indicator,
			"aria-hidden": "true"
		}), options.map((option) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
			type: "button",
			role: "radio",
			"aria-checked": option.value === value,
			tabIndex: option.value === value ? 0 : -1,
			disabled,
			className: controls_module_css_default.segment,
			onClick: () => {
				onChange(option.value);
			},
			children: option.label
		}, option.value))]
	});
}
function Dialog({ open, title, closeLabel, onClose, portal: Portal, children, footer }) {
	const dialog = (0, react.useRef)(null);
	(0, react.useLayoutEffect)(() => {
		if (!open) return void 0;
		const previous = dialog.current?.ownerDocument.activeElement;
		(dialog.current?.querySelector("[data-dialog-autofocus]") ?? dialog.current)?.focus();
		return () => {
			if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
		};
	}, [open]);
	if (!open) return null;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Portal, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: controls_module_css_default.dialogRoot,
		role: "presentation",
		onKeyDown: (event) => {
			if (event.key !== "Escape" || event.nativeEvent.isComposing) return;
			event.preventDefault();
			event.stopPropagation();
			onClose();
		},
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: controls_module_css_default.mask,
			"aria-hidden": "true",
			onClick: onClose
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			ref: dialog,
			className: controls_module_css_default.dialog,
			role: "dialog",
			"aria-modal": "true",
			"aria-label": title,
			tabIndex: -1,
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: controls_module_css_default.dialogHeader,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
						className: controls_module_css_default.dialogTitle,
						children: title
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(require_buttons.IconButton, {
						label: closeLabel,
						icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CloseGlyph, {}),
						onClick: onClose
					})]
				}),
				children !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: controls_module_css_default.dialogBody,
					children
				}),
				footer !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: controls_module_css_default.dialogFooter,
					children: footer
				})
			]
		})]
	}) });
}
function CloseGlyph() {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
		viewBox: "0 0 16 16",
		fill: "none",
		"aria-hidden": "true",
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
			d: "M4 4l8 8M12 4l-8 8",
			stroke: "currentColor",
			strokeWidth: "1.3",
			strokeLinecap: "round"
		})
	});
}

//#endregion
Object.defineProperty(exports, 'Dialog', {
  enumerable: true,
  get: function () {
    return Dialog;
  }
});
Object.defineProperty(exports, 'Segmented', {
  enumerable: true,
  get: function () {
    return Segmented;
  }
});
Object.defineProperty(exports, 'Switch', {
  enumerable: true,
  get: function () {
    return Switch;
  }
});
Object.defineProperty(exports, 'TextArea', {
  enumerable: true,
  get: function () {
    return TextArea;
  }
});
Object.defineProperty(exports, 'TextInput', {
  enumerable: true,
  get: function () {
    return TextInput;
  }
});
return module.exports; },
meta: () => ({ stylesheets: {
  "src/client/ui/controls.module.css": { text: (context) => `.nfzfKW_segment:focus-visible{outline-offset:-2px}.nfzfKW_input{box-sizing:border-box;border:.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);align-items:center;min-width:0;height:32px;padding:0 8px;display:inline-flex}.nfzfKW_input:focus-within{border-color:var(--dsw-alias-state-business-primary)}.nfzfKW_input>input,.nfzfKW_input>textarea{min-width:0;color:var(--dsw-alias-label-primary);font:inherit;resize:none;background:0 0;border:none;outline:none;flex:1;padding:0;font-size:14px;line-height:22px}.nfzfKW_multiline{height:auto;padding:5px 8px}.nfzfKW_input>input::placeholder,.nfzfKW_input>textarea::placeholder{color:var(--dsw-alias-label-tertiary)}@media (pointer:coarse){.nfzfKW_input>input,.nfzfKW_input>textarea{font-size:16px}}.nfzfKW_switch{box-sizing:border-box;corner-shape:round;background:var(--dsw-alias-border-l3);cursor:pointer;border:0;border-radius:999px;flex:none;width:36px;height:20px;padding:2px;position:relative}.nfzfKW_switch[aria-checked=true]{background:var(--dsw-alias-brand-primary)}.nfzfKW_switch:disabled{cursor:default;opacity:.5}.nfzfKW_switch:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}.nfzfKW_thumb{corner-shape:round;background:var(--dsw-alias-label-primary-foreground);border-radius:50%;width:16px;height:16px;transition:transform .12s;display:block}.nfzfKW_switch[aria-checked=false] .nfzfKW_thumb{background:var(--dsw-alias-switch-thumb)}.nfzfKW_switch[aria-checked=true] .nfzfKW_thumb{transform:translate(16px)}.nfzfKW_segments{border-radius:var(--dsw-radius-md);background:var(--dsw-alias-interactive-bg-hover);grid-auto-columns:1fr;grid-auto-flow:column;gap:2px;padding:4px;display:inline-grid;position:relative}.nfzfKW_indicator{width:calc((100% - 8px - 2px * (var(--citer-segment-count) - 1)) / var(--citer-segment-count));border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-layer-1);height:calc(100% - 8px);box-shadow:var(--dsw-elevation-soft);transform:translateX(calc(var(--citer-segment-index) * (100% + 2px)));pointer-events:none;transition:transform .16s;position:absolute;top:4px;left:4px}.nfzfKW_segment{box-sizing:border-box;z-index:1;border-radius:var(--dsw-radius-sm);height:28px;color:var(--dsw-alias-label-secondary);font:inherit;white-space:nowrap;cursor:pointer;background:0 0;border:0;padding:0 12px;font-size:13px;font-weight:500;line-height:20px;transition:color .12s;position:relative}.nfzfKW_segment[aria-checked=true]{color:var(--dsw-alias-label-primary)}@media (hover:hover){.nfzfKW_segment:hover:not(:disabled){color:var(--dsw-alias-label-primary)}}.nfzfKW_dialogRoot{pointer-events:auto;z-index:1000;padding:max(24px, var(--dsh-frame-overlay-top,24px)) 24px;justify-content:center;align-items:center;display:flex;position:fixed;inset:0}.nfzfKW_mask{inset:var(--dsh-frame-chrome-top,0px) 0 0;backdrop-filter:var(--dsw-mask-blur);position:absolute}.nfzfKW_mask:after{content:"";background:var(--dsw-alias-bg-mask-1);animation:.2s cubic-bezier(.4,0,.2,1) nfzfKW_citer-fade-in;position:absolute;inset:0}.nfzfKW_dialog{box-sizing:border-box;z-index:1;border-radius:var(--dsw-radius-panel);background:var(--dsw-alias-bg-layer-2);width:min(380px,100%);max-height:100%;box-shadow:var(--dsw-elevation-prominent);color:var(--dsw-alias-label-primary);flex-direction:column;gap:20px;padding:0 0 24px;animation:.2s cubic-bezier(.4,0,.2,1) nfzfKW_citer-fade-in;display:flex;position:relative;overflow:auto}.nfzfKW_dialog:focus{outline:none}.nfzfKW_dialogHeader{justify-content:space-between;align-items:center;gap:8px;padding:22px 24px 0;display:flex}.nfzfKW_dialogTitle{margin:0;font-size:16px;font-weight:500;line-height:24px}.nfzfKW_dialogBody{flex-direction:column;gap:12px;min-width:0;padding:0 24px;font-size:14px;line-height:22px;display:flex}.nfzfKW_dialogBody p{margin:0}.nfzfKW_dialogFooter{justify-content:flex-end;align-items:center;gap:8px;padding:0 24px;display:flex}@keyframes nfzfKW_citer-fade-in{0%{opacity:0}}@media (prefers-reduced-motion:reduce){.nfzfKW_thumb,.nfzfKW_indicator,.nfzfKW_segment{transition:none}.nfzfKW_mask:after,.nfzfKW_dialog{animation:none}}` },
} }) });
