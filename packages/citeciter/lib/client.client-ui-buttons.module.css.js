window.__ModuleLoader__.load({ id: "@kirkchinese/dsh-citeciter", chunk: "client.client-ui-buttons.module.css.js", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
let react = require("react");
let react_jsx_runtime = require("react/jsx-runtime");

//#region \0citeciter-css:src/client/ui/buttons.module.css.mjs
var buttons_module_css_default = {
	"button": "_3dN5iW_button",
	"citer-fade-in": "_3dN5iW_citer-fade-in",
	"danger": "_3dN5iW_danger",
	"ghost": "_3dN5iW_ghost",
	"glyph": "_3dN5iW_glyph",
	"iconButton": "_3dN5iW_iconButton",
	"messageAction": "_3dN5iW_messageAction",
	"outline": "_3dN5iW_outline",
	"primary": "_3dN5iW_primary",
	"rowAction": "_3dN5iW_rowAction",
	"small": "_3dN5iW_small",
	"tooltip": "_3dN5iW_tooltip"
};

//#endregion
//#region src/client/ui/buttons.tsx
function classes(...names) {
	return names.filter((name) => typeof name === "string" && name !== "").join(" ");
}
const Button = (0, react.forwardRef)(function Button({ variant = "ghost", size = "md", icon, className, children, ...rest }, ref) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
		ref,
		type: "button",
		className: classes(buttons_module_css_default.button, buttons_module_css_default[variant], size === "sm" && buttons_module_css_default.small, className),
		...rest,
		children: [icon !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: buttons_module_css_default.glyph,
			"aria-hidden": "true",
			children: icon
		}), children]
	});
});
const HOVER_DELAY_MS = 500;
function Tooltip({ label, portal: Portal, side = "bottom", children }) {
	const id = (0, react.useId)();
	const anchor = (0, react.useRef)(null);
	const timer = (0, react.useRef)(void 0);
	const [place, setPlace] = (0, react.useState)(void 0);
	const cancel = () => {
		if (timer.current !== void 0) clearTimeout(timer.current);
		timer.current = void 0;
	};
	const show = () => {
		cancel();
		const rect = anchor.current?.getBoundingClientRect();
		if (rect === void 0) return;
		setPlace({
			x: rect.left + rect.width / 2,
			y: side === "top" ? rect.top - 6 : rect.bottom + 6
		});
	};
	const hide = () => {
		cancel();
		setPlace(void 0);
	};
	(0, react.useEffect)(() => cancel, []);
	const keepInside = (bubble) => {
		if (bubble === null) return;
		bubble.style.marginLeft = "";
		const rect = bubble.getBoundingClientRect();
		const shift = Math.min(0, window.innerWidth - 8 - rect.right) || Math.max(0, 8 - rect.left);
		if (shift !== 0) bubble.style.marginLeft = `${shift}px`;
	};
	const own = children.props;
	const anchorRef = (element) => {
		anchor.current = element;
		const forwarded = own.ref;
		if (typeof forwarded === "function") forwarded(element);
		else if (forwarded !== void 0 && forwarded !== null) forwarded.current = element;
	};
	const anchorElement = (0, react.cloneElement)(children, {
		ref: anchorRef,
		"aria-describedby": place === void 0 ? own["aria-describedby"] : id,
		onPointerEnter: (event) => {
			own.onPointerEnter?.(event);
			if (event.pointerType !== "touch") {
				cancel();
				timer.current = setTimeout(show, HOVER_DELAY_MS);
			}
		},
		onPointerLeave: (event) => {
			own.onPointerLeave?.(event);
			hide();
		},
		onPointerDown: (event) => {
			own.onPointerDown?.(event);
			hide();
		},
		onFocus: (event) => {
			own.onFocus?.(event);
			if (event.currentTarget.matches(":focus-visible")) show();
		},
		onBlur: (event) => {
			own.onBlur?.(event);
			hide();
		}
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [anchorElement, place !== void 0 && label !== "" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Portal, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
		ref: keepInside,
		id,
		role: "tooltip",
		className: buttons_module_css_default.tooltip,
		"data-side": side,
		style: {
			left: place.x,
			top: place.y
		},
		children: label
	}) })] });
}
function IconButton({ label, icon, portal, look = "toolbar", tooltipSide = "bottom", className, ...rest }) {
	const button = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
		type: "button",
		"aria-label": label,
		className: classes(buttons_module_css_default.iconButton, look === "message" && buttons_module_css_default.messageAction, look === "row" && buttons_module_css_default.rowAction, className),
		...rest,
		children: icon
	});
	return portal === void 0 ? button : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Tooltip, {
		label,
		portal,
		side: tooltipSide,
		children: button
	});
}

//#endregion
Object.defineProperty(exports, 'Button', {
  enumerable: true,
  get: function () {
    return Button;
  }
});
Object.defineProperty(exports, 'IconButton', {
  enumerable: true,
  get: function () {
    return IconButton;
  }
});
Object.defineProperty(exports, 'Tooltip', {
  enumerable: true,
  get: function () {
    return Tooltip;
  }
});
Object.defineProperty(exports, 'classes', {
  enumerable: true,
  get: function () {
    return classes;
  }
});
return module.exports; },
meta: () => ({ stylesheets: {
  "src/client/ui/buttons.module.css": { text: (context) => `._3dN5iW_button{box-sizing:border-box;border-radius:var(--dsw-radius-md);height:36px;color:var(--dsw-alias-label-primary);font:inherit;white-space:nowrap;cursor:pointer;background:0 0;border:none;justify-content:center;align-items:center;gap:4px;padding:0 14px;font-size:14px;line-height:22px;display:inline-flex}._3dN5iW_button:disabled{cursor:not-allowed;opacity:.4}._3dN5iW_small{border-radius:var(--dsw-radius-sm);height:28px;padding:0 10px;font-size:12px;line-height:18px}._3dN5iW_primary{background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground)}._3dN5iW_danger{background:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-label-primary-foreground)}._3dN5iW_outline{box-shadow:inset 0 0 0 var(--dsh-hairline-width,.5px) var(--dsw-alias-border-l3)}._3dN5iW_ghost:active:not(:disabled),._3dN5iW_outline:active:not(:disabled){background:var(--dsw-alias-interactive-bg-active)}@media (hover:hover){._3dN5iW_primary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover)}._3dN5iW_ghost:hover:not(:disabled),._3dN5iW_outline:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}}._3dN5iW_glyph{flex:none;justify-content:center;align-items:center;width:16px;height:16px;display:inline-flex}._3dN5iW_glyph>svg{width:16px;height:16px}._3dN5iW_iconButton{border-radius:var(--dsw-radius-sm);width:28px;height:28px;color:var(--dsw-alias-label-secondary);cursor:pointer;background:0 0;border:none;flex:none;justify-content:center;align-items:center;padding:0;display:inline-flex}._3dN5iW_iconButton>svg{width:15px;height:15px}._3dN5iW_iconButton:disabled{cursor:not-allowed;opacity:.4}._3dN5iW_messageAction{width:calc(28px + var(--dsh-content-font-delta,0px));height:calc(28px + var(--dsh-content-font-delta,0px));color:var(--dsw-alias-label-tertiary);padding:6px}._3dN5iW_messageAction>svg{width:calc(15px + var(--dsh-content-font-delta,0px));height:calc(15px + var(--dsh-content-font-delta,0px))}._3dN5iW_rowAction{border-radius:var(--dsw-radius-xs);width:24px;height:24px;color:var(--dsw-alias-label-tertiary);margin:-4px}._3dN5iW_rowAction>svg{width:14px;height:14px}@media (hover:hover){._3dN5iW_iconButton:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}._3dN5iW_rowAction:hover:not(:disabled){background:0 0}}._3dN5iW_iconButton:focus-visible{outline-offset:-2px}._3dN5iW_tooltip{z-index:1100;box-sizing:border-box;border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-tooltip-bg);width:max-content;max-width:min(320px,100vw - 24px);color:var(--dsw-alias-tooltip-label);overflow-wrap:break-word;pointer-events:none;padding:3px 7px;font-size:13px;line-height:20px;animation:.15s cubic-bezier(.4,0,.2,1) _3dN5iW_citer-fade-in;position:fixed;transform:translate(-50%)}._3dN5iW_tooltip[data-side=top]{transform:translate(-50%,-100%)}@keyframes _3dN5iW_citer-fade-in{0%{opacity:0}}@media (prefers-reduced-motion:reduce){._3dN5iW_tooltip{animation:none}}` },
} }) });
