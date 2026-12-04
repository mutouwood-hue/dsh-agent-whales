import { controls } from "../ui/bindings.js";
export { setWhalesControls } from "../ui/bindings.js";
/**
 * lib/client.proto.js 的入口：原型帧（Puck，MIT）+ 组件库节点 + 编辑浮层 + 内置 shadcn 风格组件包。
 *
 * 结构（PRD v2.2 九（续）/ 九（续二））：React Flow 是底座，Puck 只活在「原型帧」节点里——
 *   · 预览：iframe + createPortal 渲染 Puck <Render>，组件包 CSS 只注进 iframe，不污染 DSH 页面；
 *   · 编辑：点「编辑」开全屏浮层跑 <Puck>（它自己的画布也是 iframe，组件包 CSS 经 overrides.iframe 注入）；
 *   · 换组件：原型 JSON 只写通用词表（lib/prototype-vocab.js），组件库节点换包 = 所有原型换一套实现。
 * React / ReactDOM / jsx-runtime 由宿主共享模块表提供（与主包同一份 React）。
 */
import * as React from "react";
import * as ReactDOM from "react-dom";
import * as JSXRuntime from "react/jsx-runtime";
import { jsx, jsxs } from "react/jsx-runtime";
import { PROTOTYPE_VOCAB, PROTOTYPE_VOCAB_NAMES } from "../../../lib/prototype-vocab.js";
import { shadcnComponents, shadcnRootClass, shadcnRaw } from "./shadcn-pack.jsx";
import SHADCN_CSS from "./shadcn.generated.css";
import EDITOR_CSS from "./editor.css";
import { FreeCanvas, FreePalette, LayerParameters } from "./free-editor.jsx";
import { PROTOTYPE_PAGE_WIDTH as PAGE_WIDTH, FREE_LAYOUT, AUTO_LAYOUT, layerFrame, framesForLayers, freePageSize, defaultLayerFrame, childSlotWidth } from "../../../lib/prototype-layout.js";

export const VOCAB_NAMES = PROTOTYPE_VOCAB_NAMES;
const API = "/agent-whales/api";
const { useEffect, useMemo, useRef, useState } = React;

// ── 组件包 ────────────────────────────────────────────────────────────────

// 组件工坊（设计方案 §7）：内置包也带 `raw`，保证没有本地组件包的机器上 `import { X } from "@cds"` 依然可用。
const BUILTIN = { id: "shadcn", name: "shadcn/ui（内置）", builtin: true, components: shadcnComponents, raw: shadcnRaw, css: SHADCN_CSS, rootClass: shadcnRootClass };
const packCache = new Map([["shadcn", Promise.resolve(BUILTIN)]]);
const SHARED = { react: React, "react-dom": ReactDOM, "react/jsx-runtime": JSXRuntime };

/** 本地包：bundle.js 是 CommonJS，只能 require 共享的 React；导出组件表，或 (React) => 组件表。 */
function evalPack(meta, code, css) {
	const module = { exports: {} };
	const req = (spec) => {
		if (SHARED[spec]) return SHARED[spec];
		throw new Error("组件包 " + meta.id + " 只能 require react / react-dom / react/jsx-runtime，出现了 " + spec);
	};
	// 用户自己放进 ~/.dsh/agent-whales/component-packs 的代码，与插件同权限运行（README 有说明）
	new Function("module", "exports", "require", code)(module, module.exports, req);
	let out = module.exports && module.exports.default ? module.exports.default : module.exports;
	if (typeof out === "function") out = out(React);
	const components = out && out.components ? out.components : out;
	if (!components || typeof components !== "object") throw new Error("组件包 " + meta.id + " 没有导出组件表");
	return { id: meta.id, name: meta.name || meta.id, builtin: false, components, raw: (out && out.raw) || null, css: css || "", rootClass: (out && out.rootClass) || meta.rootClass || "" };
}

export function loadPack(meta) {
	const id = meta && typeof meta.id === "string" ? meta.id : "shadcn";
	if (packCache.has(id)) return packCache.get(id);
	const base = API + "/component-packs/" + encodeURIComponent(id);
	const pending = Promise.all([
		fetch(base + "/bundle.js").then((r) => { if (!r.ok) throw new Error("bundle.js " + r.status); return r.text(); }),
		fetch(base + "/styles.css").then((r) => (r.ok ? r.text() : ""), () => "")
	]).then(([code, css]) => evalPack(meta, code, css));
	pending.catch(() => packCache.delete(id));
	packCache.set(id, pending);
	return pending;
}

function usePack(meta) {
	const id = meta && meta.id ? meta.id : "shadcn";
	const [state, setState] = useState(() => (id === "shadcn" ? { pack: BUILTIN, error: "" } : { pack: null, error: "" }));
	useEffect(() => {
		let live = true;
		loadPack(meta || { id }).then((pack) => { if (live) setState({ pack, error: "" }); }, (error) => { if (live) setState({ pack: null, error: String(error && error.message || error) }); });
		return () => { live = false; };
	}, [id]);
	return state;
}

/** 包里没有的词表组件：画一个虚线占位，写明「这个包缺 X」——不偷偷换成别家组件。 */
function missing(name) {
	return function Missing() {
		return jsx("div", { style: { border: "1px dashed #c4c4c4", borderRadius: 6, padding: "8px 10px", fontSize: 12, color: "#888", background: "#fafafa" }, children: "（当前组件包没有「" + name + "」）" });
	};
}

/** 覆盖率：包实现了词表里的哪些组件。 */
export function packCoverage(pack) {
	const has = PROTOTYPE_VOCAB_NAMES.filter((name) => pack && pack.components && typeof pack.components[name] === "function");
	return { covered: has.length, total: PROTOTYPE_VOCAB_NAMES.length, missing: PROTOTYPE_VOCAB_NAMES.filter((name) => has.indexOf(name) < 0) };
}

/**
 * 沙箱岛（设计方案 §10）：项目组件在 Puck 里**不直接执行**。
 *
 * 为什么：Puck 画布本身就是同源 iframe，在里面执行 AI 写的代码等于把代码带进可信上下文——
 * 一次提示注入就能拿到同源的 x-whales-token。所以项目组件在这里渲染成一个**自动撑高的小沙箱 iframe**，
 * props 经 postMessage 传进去，与画布上的组件节点走同一套协议（P0 结论：origin=null + 一次性 nonce）。
 *
 * 单帧实例上限 30（方案 §6.5 的实测阈值）；超出的给占位提示，不静默丢。
 */
export const PROJECT_ISLAND_MAX = 30;

function projectIslandPlaceholder(name, reason) {
	return function ProjectIslandPlaceholder() {
		return jsx("div", {
			style: { border: "1px dashed #c4c4c4", borderRadius: 6, padding: "8px 10px", fontSize: 12, color: "#888", background: "#fafafa" },
			children: "（项目组件「" + name + "」" + (reason || "当前环境不支持沙箱渲染") + "）"
		});
	};
}

// 沙箱 iframe 的 srcdoc：由 build-proto.mjs 在构建时从 lib/design/sandbox.js 注入（虚拟模块 @whales/sandbox-srcdoc），
// 保证 Puck 里的沙箱岛与画布节点用**同一份**协议实现。
// 构建时由 esbuild 的 define 注入（__WHALES_SANDBOX_SRCDOC__）；单测环境没有这个值，退回最小壳。
let sandboxSrcdocFn = function () {
	const injected = typeof __WHALES_SANDBOX_SRCDOC__ === "string" ? __WHALES_SANDBOX_SRCDOC__ : "";
	return injected !== "" ? injected : "<!doctype html><html><head><meta charset=\"utf-8\"></head><body><div id=\"root\"></div></body></html>";
};
export function __setSandboxSrcdoc(fn) { if (typeof fn === "function") sandboxSrcdocFn = fn; }

/**
 * 一个项目组件的沙箱岛：iframe + 运行时 + 编译产物。
 * @param {{ name: string, title?: string, code?: string, dependencies?: Array<{name:string,code:string}>, props?: object }} props
 */
export function ProjectIsland({ name, code, dependencies, props, title }) {
	const frameRef = useRef(null);
	const [state, setState] = useState({ status: "loading", error: "", height: 160 });
	useEffect(() => {
		const frame = frameRef.current;
		if (!frame) return undefined;
		let live = true;
		const nonce = "island-" + Math.random().toString(16).slice(2) + "-" + Date.now();
		const onMessage = (event) => {
			// 沙箱是不透明源：只认 origin === "null" + nonce（P0 结论：不用 event.source）
			if (event.origin !== "null") return;
			const data = event.data || {};
			if (data.type === "ready") {
				if (data.nonce !== nonce) return;
				frame.contentWindow.postMessage({ type: "render", nonce: nonce, runId: "island", name: name, code: code || "", props: props || {}, dependencies: dependencies || [] }, "*");
				return;
			}
			if (data.nonce !== nonce) return;
			if (data.type === "rendered") {
				if (!live) return;
				setState({ status: data.ok ? "ok" : "error", error: data.error || "", height: Math.max(80, Math.min(1200, (data.height || 0) + 8)) });
				return;
			}
			if (data.type === "error" && live) setState({ status: "error", error: String(data.message || "") });
		};
		window.addEventListener("message", onMessage);
		let cancelled = false;
		(async () => {
			try {
				const response = await fetch("/agent-whales/api/design/runtime.js");
				const runtime = response.ok ? await response.text() : "";
				if (cancelled || !live) return;
				frame.contentWindow.postMessage({ type: "init", nonce: nonce, runtime: runtime, packCode: "", styles: "" }, "*");
			} catch (error) {
				if (live) setState({ status: "error", error: String(error && error.message || error) });
			}
		})();
		return () => { cancelled = true; live = false; window.removeEventListener("message", onMessage); };
	}, [name, code, props]);
	return jsxs("div", { style: { position: "relative", width: "100%", minHeight: 120 }, children: [
		jsx("iframe", {
			ref: frameRef,
			title: title || name,
			sandbox: "allow-scripts",
			srcDoc: sandboxSrcdocFn({ title: title || name }),
			style: { width: "100%", height: state.height, border: "0", display: "block" }
		}),
		state.status === "error" ? jsx("div", { style: { position: "absolute", inset: "auto 0 0 0", background: "#fef2f2", color: "#991b1b", border: "1px solid #dc2626", borderRadius: 6, padding: "4px 6px", fontSize: 11 } }, "项目组件渲染出错：" + String(state.error).slice(0, 200)) : null
	] });
}

/** 词表 + 组件包 → Puck config。字段口径 = Puck 字段。 */
export function buildPuckConfig(pack, projectComponents, fieldLabels = {}) {
	const components = {};
	for (const name of PROTOTYPE_VOCAB_NAMES) {
		const spec = PROTOTYPE_VOCAB[name];
		const fields = {};
		for (const key of Object.keys(spec.fields)) {
			const f = spec.fields[key];
			const label = fieldLabels[key] || key;
			fields[key] = f.type === "select" || f.type === "radio"
				? { type: f.type, label, options: f.options.map((value) => ({ label: value, value })) }
				: { type: f.type, label };
		}
		const impl = pack && pack.components && typeof pack.components[name] === "function" ? pack.components[name] : missing(name);
		components[name] = { label: spec.label + " · " + name, fields, defaultProps: spec.defaults, render: (props) => jsx(impl, props) };
	}
	// 组件工坊（设计方案 §10）：本项目的组件并进积木栏，label 前缀「项目 · 」，**渲染成沙箱岛**（不直接执行）。
	if (projectComponents && typeof projectComponents === "object") {
		let islandCount = 0;
		for (const name of Object.keys(projectComponents)) {
			const entry = projectComponents[name] || {};
			const schema = entry.propsSchema && typeof entry.propsSchema === "object" ? entry.propsSchema : {};
			const fields = {};
			for (const key of Object.keys(schema)) {
				const field = schema[key] || {};
				if (field.type === "select" || field.type === "radio") {
					const options = Array.isArray(field.options) ? field.options : [];
					fields[key] = { type: field.type, label: field.label || key, options: options.map((value) => ({ label: value, value })) };
				} else {
					fields[key] = { type: field.type === "slot" ? "slot" : field.type || "text", label: field.label || key };
				}
			}
			const defaults = Array.isArray(entry.examples) && entry.examples.length > 0 && entry.examples[0] && typeof entry.examples[0] === "object" ? entry.examples[0] : {};
			const withinLimit = islandCount < PROJECT_ISLAND_MAX;
			if (withinLimit) islandCount += 1;
			components["project:" + name] = {
				label: "项目 · " + (entry.title || name),
				fields,
				defaultProps: defaults,
				render: withinLimit
					? (props) => jsx(ProjectIsland, { name: name, title: entry.title, code: entry.compiled, dependencies: entry.dependencies, props: props })
					: projectIslandPlaceholder(name, "超出单帧 " + PROJECT_ISLAND_MAX + " 个沙箱岛的上限")
			};
		}
	}
	return {
		components,
		root: { render: ({ children }) => jsx("div", { className: (pack && pack.rootClass) || "", style: pack && pack.rootClass ? undefined : { padding: 20, display: "flex", flexDirection: "column", gap: 16 }, children }) }
	};
}

function injectCss(doc, id, css) {
	if (!doc || !css) return;
	if (doc.getElementById(id)) return;
	const style = doc.createElement("style");
	style.id = id;
	style.textContent = css;
	(doc.head || doc.documentElement).appendChild(style);
}

// ── 渲染 Puck 数据（预览不需要 Puck 本体：数据就是 {type, props} 树，slot 是子数组）──────────────
//
// 为什么自己渲染：@puckeditor/core 的 Render（含 /rsc 入口）会把 tiptap / prosemirror 整套带进来，
// 预览 chunk 会从 ~40KB 涨到 ~1MB；完整 Puck 只在点「编辑」时才按需加载（client.puck.js）。

const rootZone = "root:default-zone";
const slotContents = React.createContext({});
const slotComponents = new WeakMap();
function slotComponent(spec, name) {
	let slots = slotComponents.get(spec);
	if (!slots) { slots = new Map(); slotComponents.set(spec, slots); }
	if (!slots.has(name)) slots.set(name, () => React.useContext(slotContents)[name]);
	return slots.get(name);
}

function dropTarget(interaction, zone, layout) {
	return interaction ? { onDragOver: interaction.dragOver, onDrop: (event) => interaction.drop(event, zone, layout) } : {};
}

function renderItems(config, items, path, placement) {
	const list = Array.isArray(items) ? items : [];
	const { layout, width, interaction, inset } = placement || {};
	const frames = layout === FREE_LAYOUT ? framesForLayers(list, width, inset) : null;
	return list.map((item, index) => {
		if (!item || typeof item.type !== "string") return null;
		const spec = config.components[item.type];
		const id = item.props?.id;
		const key = id || path + "-" + index;
		let rect = frames?.[index];
		if (rect && interaction?.draft && interaction.draft.id === id) rect = interaction.draft.rect;
		const props = { ...spec?.defaultProps, ...item.props };
		const slots = {};
		for (const [name, field] of Object.entries(spec?.fields || {})) {
			if (field.type !== "slot") continue;
			const children = Array.isArray(props[name]) ? props[name] : [];
			props[name] = slotComponent(spec, name);
			if (!placement) {
				slots[name] = jsx(React.Fragment, { children: renderItems(config, children, key + "-" + name) });
				continue;
			}
			const childLayout = props.dshLayout === FREE_LAYOUT ? FREE_LAYOUT : AUTO_LAYOUT;
			const slotWidth = childSlotWidth(item.type, rect?.w || width);
			const slotHeight = childLayout === FREE_LAYOUT
				? framesForLayers(children, slotWidth).reduce((max, frame) => Math.max(max, frame.y + frame.h), 44) : undefined;
			slots[name] = jsx("div", {
				className: "dsh-proto-slot", "data-dsh-slot": id + ":" + name, style: { height: slotHeight },
				...dropTarget(interaction, id + ":" + name, childLayout),
				children: renderItems(config, children, key + "-" + name, { layout: childLayout, width: slotWidth, interaction })
			});
		}
		delete props.dshFrame;
		delete props.dshLayout;
		const content = jsx(slotContents.Provider, { value: slots, children: spec ? spec.render(props) : jsx(missing(item.type), {}) });
		if (!placement) return jsx(React.Fragment, { children: content }, key);
		const selected = Boolean(id && interaction?.selectedId === id);
		const pointerDown = (event) => interaction?.pointerDown(event, id, rect, event.target.dataset.corner);
		return jsxs("div", {
			className: "dsh-proto-layer",
			"data-dsh-layer": id,
			"data-selected": selected || undefined,
			style: rect ? { position: "absolute", left: rect.x, top: rect.y, width: rect.w, height: rect.h } : undefined,
			onPointerDown: interaction ? pointerDown : undefined,
			onPointerMove: interaction?.pointerMove,
			onPointerUp: interaction ? (event) => interaction.pointerEnd(event, true) : undefined,
			onPointerCancel: interaction ? (event) => interaction.pointerEnd(event, false) : undefined,
			onLostPointerCapture: interaction ? (event) => interaction.pointerEnd(event, false) : undefined,
			children: [
				jsx("div", { className: "dsh-proto-layer-content", "data-sized": Boolean(rect), "data-type": item.type, children: content }),
				selected && rect ? ["nw", "ne", "sw", "se"].map((corner) => jsx("span", { "aria-hidden": true, "data-corner": corner }, corner)) : null
			]
		}, key);
	});
}

/** Puck 数据 → React 元素，原型卡、候选稿和编辑器共享坐标。 */
export function PuckData({ config, data, pageWidth = PAGE_WIDTH.desktop, interaction }) {
	const root = config.root?.render || (({ children }) => jsx("div", { children }));
	if (data?.root?.props?.dshLayout !== FREE_LAYOUT) return root({ children: renderItems(config, data?.content, "c") });
	const size = freePageSize(data, pageWidth);
	return root({ children: jsx("div", {
		className: "dsh-proto-artboard",
		"data-editing": Boolean(interaction),
		style: { width: size.width, height: size.height },
		...dropTarget(interaction, rootZone, FREE_LAYOUT),
		onPointerDown: (event) => { if (event.currentTarget === event.target) interaction?.clear(); },
		children: renderItems(config, data.content, "c", { layout: FREE_LAYOUT, width: pageWidth, inset: 24, interaction })
	}) });
}

const artboardCss = `
body:has(.dsh-proto-artboard)>div{padding:0!important;min-height:0!important;gap:0!important}
.dsh-proto-artboard,.dsh-proto-slot,.dsh-proto-layer{position:relative;box-sizing:border-box;min-width:0}
.dsh-proto-slot{display:flex;flex-direction:column;gap:12px}
.dsh-proto-layer-content[data-sized=true]{height:100%;overflow:clip}
.dsh-proto-layer-content[data-sized=true]>:is(button, [role=alert]){width:100%;height:100%;box-sizing:border-box}
.dsh-proto-layer-content[data-sized=true]:is([data-type=Input],[data-type=Textarea])>div{height:100%;grid-template-rows:auto minmax(0,1fr)}
.dsh-proto-layer-content[data-sized=true]:is([data-type=Input],[data-type=Textarea]) :is(input,textarea){height:100%;min-height:0;resize:none}
.dsh-proto-layer-content[data-sized=true][data-type=Image]>div{height:100%!important}
.dsh-proto-artboard[data-editing=true]{user-select:none;touch-action:none;--artboard-selection:#435af2}
.dsh-proto-artboard[data-editing=true] .dsh-proto-layer{cursor:move}
.dsh-proto-artboard[data-editing=true] :is(button,input,textarea,select,a,iframe){pointer-events:none}
.dsh-proto-layer[data-selected=true]{outline:2px solid var(--artboard-selection);outline-offset:-1px}
.dsh-proto-layer>[data-corner]{position:absolute;z-index:2;width:10px;height:10px;background:#fff;border:1.5px solid var(--artboard-selection)}
[data-corner=nw]{left:0;top:0;transform:translate(-50%,-50%);cursor:nwse-resize}
[data-corner=ne]{right:0;top:0;transform:translate(50%,-50%);cursor:nesw-resize}
[data-corner=sw]{left:0;bottom:0;transform:translate(-50%,50%);cursor:nesw-resize}
[data-corner=se]{right:0;bottom:0;transform:translate(50%,50%);cursor:nwse-resize}
`;

/** iframe 里用 createPortal 渲染 Puck <Render>；内容高度回报给外面（按缩放后的高度）。 */
export function PrototypeFrame({ pack, data, width, scale, maxHeight, projectComponents, interaction }) {
	const frameRef = useRef(null);
	const [body, setBody] = useState(null);
	const [height, setHeight] = useState(240);
	const config = useMemo(() => buildPuckConfig(pack, projectComponents), [pack, projectComponents]);
	const pageWidth = PAGE_WIDTH[width] || PAGE_WIDTH.desktop;
	const freeSize = data?.root?.props?.dshLayout === FREE_LAYOUT ? freePageSize(data, pageWidth) : null;
	const frameWidth = freeSize?.width || pageWidth;
	const frameHeight = freeSize?.height || height;
	useEffect(() => {
		const frame = frameRef.current;
		if (!frame) return undefined;
		const doc = frame.contentDocument;
		if (!doc) return undefined;
		doc.open();
		doc.write("<!doctype html><html><head><meta charset=\"utf-8\"></head><body style=\"margin:0\"></body></html>");
		doc.close();
		injectCss(doc, "whales-pack-css", pack && pack.css);
		injectCss(doc, "whales-prototype-artboard", artboardCss);
		setBody(doc.body);
		const ro = typeof ResizeObserver === "function" ? new ResizeObserver(() => setHeight(Math.max(120, doc.body.scrollHeight))) : null;
		if (ro) ro.observe(doc.body);
		return () => { if (ro) ro.disconnect(); };
	}, [pack && pack.id]);
	const shown = Math.min(maxHeight || 640, Math.ceil(frameHeight * scale));
	return jsxs("div", { className: "nodrag nowheel", style: { position: "relative", width: Math.ceil(frameWidth * scale), height: shown, overflow: "hidden", background: "#fff" }, children: [
		jsx("iframe", { ref: frameRef, title: "prototype", style: { border: 0, width: frameWidth, height: frameHeight, transform: "scale(" + scale + ")", transformOrigin: "0 0", pointerEvents: interaction ? "auto" : "none", display: "block" } }),
		body ? ReactDOM.createPortal(jsx(PuckData, { config, data, pageWidth, interaction }), body) : null
	] });
}

// ── 画布节点 ──────────────────────────────────────────────────────────────

const chrome = {
	card: { background: "var(--daw-glass-card, var(--daw-surface, #fff))", border: "1px solid var(--daw-border, #dce2ee)", borderRadius: 12, boxShadow: "0 6px 18px rgba(0,0,0,.06)", overflow: "hidden" },
	head: { display: "flex", alignItems: "center", gap: 8, padding: "8px 10px", borderBottom: "1px solid var(--daw-border, #dce2ee)", fontSize: 12, cursor: "grab", whiteSpace: "nowrap" },
	tag: { fontSize: 10, padding: "2px 6px", borderRadius: 999, background: "var(--daw-accent-bg, #f9effa)", color: "var(--daw-accent, #c05bd0)", fontWeight: 600 },
	btn: { fontSize: 11, padding: "3px 8px", borderRadius: 6, border: "1px solid var(--daw-border, #dce2ee)", background: "var(--daw-surface, #fff)", cursor: "pointer" },
	muted: { color: "var(--daw-text-muted, #8a93a6)" }
};

/** React Flow 节点：原型帧。data: { title, width, puck, packMeta, ai, labels, onEdit } */
export function PrototypeNode(props) {
	const d = (props && props.data) || {};
	const labels = d.labels || {};
	const { pack, error } = usePack(d.packMeta);
	const viewport = useRef(null);
	const [availableWidth, setAvailableWidth] = useState(420);
	useEffect(() => {
		const box = viewport.current;
		if (!box) return undefined;
		function resize() { if (box.clientWidth > 0) setAvailableWidth(box.clientWidth); }
		resize();
		if (typeof ResizeObserver === "undefined") return undefined;
		const observer = new ResizeObserver(resize);
		observer.observe(box);
		return () => observer.disconnect();
	}, [props?.fit, pack]);
	const scale = props?.fit ? Math.min(1, availableWidth / (d.puck?.root?.props?.dshLayout === FREE_LAYOUT ? freePageSize(d.puck, PAGE_WIDTH[d.width] || PAGE_WIDTH.desktop).width : (PAGE_WIDTH[d.width] || PAGE_WIDTH.desktop))) : d.width === "mobile" ? 0.62 : 0.42;
	return jsxs("div", { className: "daw-proto-node" + (props?.readOnly ? "" : " daw-artifact-frame"), style: props?.readOnly ? chrome.card : { ...chrome.card, borderColor: "var(--daw-frame-line)", borderRadius: 6, background: "var(--daw-frame-fill)", boxShadow: "none" }, children: [
		jsxs("div", { className: "daw-proto-head", style: props?.readOnly ? chrome.head : { ...chrome.head, padding: "3px 8px", borderBottom: 0 }, children: [
			jsx("span", { children: "▣" }),
			jsx("b", { style: { overflow: "hidden", textOverflow: "ellipsis", maxWidth: 220 }, children: d.title || "原型" }),
			d.ai ? jsx("span", { style: chrome.tag, children: "AI" }) : null,
			jsx("span", { style: Object.assign({ flex: 1 }, chrome.muted), children: (d.packMeta && d.packMeta.name) || "" }),
			props?.readOnly ? null : jsx(controls.Button, { type: "button", className: "daw-artifact-actions nodrag", style: chrome.btn, onClick: () => d.onEdit && d.onEdit(), children: labels.edit || "编辑" })
		] }),
		pack
			? jsx("div", { ref: props?.fit ? viewport : undefined, style: props?.fit ? { display: "grid", justifyItems: "center", minWidth: 0, overflow: "hidden" } : undefined,
				children: jsx(PrototypeFrame, { pack, data: d.puck, width: d.width, scale, projectComponents: d.projectComponents }) })
			: jsx("div", { style: Object.assign({ padding: 16, fontSize: 12 }, chrome.muted), children: error ? (labels.packFailed || "组件包加载失败：") + error : (labels.loading || "组件包加载中…") })
	] });
}

/** React Flow 节点：组件库。data: { packMeta, packs, labels, onSwitch, dir, usedBy } */
export function LibraryNode(props) {
	const d = (props && props.data) || {};
	const labels = d.labels || {};
	const { pack, error } = usePack(d.packMeta);
	const cov = pack ? packCoverage(pack) : null;
	const packs = Array.isArray(d.packs) ? d.packs : [];
	return jsxs("div", { className: "daw-proto-node", style: Object.assign({ width: 260 }, chrome.card), children: [
		jsxs("div", { className: "daw-proto-head", style: chrome.head, children: [jsx("span", { children: "◫" }), jsx("b", { children: labels.title || "组件库" }), jsx("span", { style: Object.assign({ flex: 1, textAlign: "right" }, chrome.muted), children: d.usedBy ? (labels.usedBy || "") + d.usedBy : "" })] }),
		jsxs("div", { style: { padding: 10, display: "flex", flexDirection: "column", gap: 8, fontSize: 12 }, children: [
			jsx(controls.Select, {
				className: "nodrag",
				value: (d.packMeta && d.packMeta.id) || "shadcn",
				onChange: (event) => d.onSwitch && d.onSwitch(event.target.value),
				style: { padding: "4px 6px", borderRadius: 6, border: "1px solid var(--daw-border, #dce2ee)" },
				children: packs.map((meta) => jsx("option", { value: meta.id, children: meta.name + (meta.builtin ? "" : " · " + (labels.local || "本地")) }, meta.id))
			}),
			cov ? jsx("div", { children: (labels.coverage || "覆盖词表") + " " + cov.covered + " / " + cov.total + (cov.missing.length > 0 ? "（" + (labels.missing || "缺") + "：" + cov.missing.join("、") + "）" : "") }) : null,
			error ? jsx("div", { style: { color: "var(--daw-danger, #d64545)" }, children: error }) : null,
			d.packMeta && d.packMeta.license ? jsx("div", { style: chrome.muted, children: "License: " + d.packMeta.license }) : null,
			jsx("div", { style: Object.assign({ wordBreak: "break-all" }, chrome.muted), children: (labels.importHint || "导入自己的组件包：") + (d.dir || "") })
		] })
	] });
}

const editorWorkspace = React.createContext(null);
const emptyPanel = () => null;
const workspaceIframe = { enabled: true, syncHostStyles: false, waitForStyles: false };

function samePrototypeData(a, b) {
	// Puck 会补齐空 zones，并重排含插槽的对象键。
	function serialize(data) {
		return JSON.stringify({ root: data?.root, content: data?.content || [], zones: data?.zones || {} }, (_, value) =>
			value && typeof value === "object" && !Array.isArray(value)
				? Object.fromEntries(Object.keys(value).sort().map((key) => [key, value[key]]))
				: value);
	}
	return serialize(a) === serialize(b);
}
const chineseFieldLabels = {
	text: "文字", title: "标题", level: "标题级别", tone: "文字颜色", label: "标签", placeholder: "占位提示",
	variant: "样式", options: "选项", checked: "默认状态", description: "说明", hint: "上传提示",
	columns: "列名", rows: "行数", tabs: "页签", active: "默认选中项", value: "数值", brand: "品牌名",
	links: "导航链接", items: "导航项", alt: "替代文本", height: "高度", content: "内容", left: "左栏",
	right: "右栏", confirmLabel: "确认按钮", cancelLabel: "取消按钮"
};
// 保留 Puck 的可编辑画布、缩放和拖拽上下文，侧栏内容交给工作区布局。
const workspacePlugins = ["blocks", "outline", "fields"].map((name) => ({ name, mobileOnly: false, render: emptyPanel }));

function CandidatePreview({ candidate, pack, projectComponents, labels, onApply, onBack }) {
	const width = candidate.data.width === "mobile" ? "mobile" : "desktop";
	const available = useRef(null);
	const [scale, setScale] = useState(.45);
	useEffect(() => {
		const element = available.current;
		function measure() { if (element.clientWidth > 0) setScale(Math.min(1, element.clientWidth / (candidate.data.puck?.root?.props?.dshLayout === FREE_LAYOUT ? freePageSize(candidate.data.puck, PAGE_WIDTH[width]).width : PAGE_WIDTH[width]))); }
		measure();
		if (typeof ResizeObserver !== "function") return undefined;
		const observer = new ResizeObserver(measure);
		observer.observe(element);
		return () => observer.disconnect();
	}, [width, candidate]);
	return jsxs("section", { className: "daw-proto-candidate", "aria-label": labels.candidate, onKeyDown: (event) => {
		if (event.key !== "Escape") return;
		event.stopPropagation();
		onBack();
	}, children: [
		jsxs("header", { className: "daw-proto-candidate-bar", children: [
			jsx("strong", { children: labels.candidate }),
			jsx(controls.Button, { type: "button", onClick: onBack, autoFocus: true, children: labels.original }),
			jsx(controls.Button, { type: "button", className: "daw-proto-accent", onClick: onApply, children: labels.apply })
		] }),
		jsx("div", { className: "daw-proto-candidate-page", ref: available, children:
			jsx(PrototypeFrame, { pack, projectComponents, data: candidate.data.puck, width, scale, maxHeight: Infinity }) })
	] });
}

function PrototypeWorkspaceLayout({ children }) {
	const { Puck, usePuck, pack, projectComponents, width, text, chatId, renderChat, saved, dirty,
		chatOpen, chatMounted, toggleChat, closeChat } = React.useContext(editorWorkspace);
	const { appState, selectedItem, config, dispatch, history, getSelectorForId, getItemById } = usePuck();
	const [tab, setTab] = useState("components");
	const [drawer, setDrawer] = useState("");
	const [candidate, setCandidate] = useState(null);
	const componentsTab = useRef(null);
	const layersTab = useRef(null);
	const tabsId = React.useId();
	const nativeCanvas = useRef(null);
	const data = appState.data;
	const pageWidth = PAGE_WIDTH[width] || PAGE_WIDTH.desktop;
	const isFree = data.root.props?.dshLayout === FREE_LAYOUT;
	const selectedId = selectedItem?.props.id;
	const selector = appState.ui.itemSelector;

	function zoneInfo(zone = rootZone) {
		if (zone === rootZone) return { items: data.content, width: pageWidth, layout: FREE_LAYOUT };
		const separator = zone.lastIndexOf(":");
		const parentId = zone.slice(0, separator);
		const slot = zone.slice(separator + 1);
		const parent = getItemById(parentId);
		const outer = getSelectorForId(parentId);
		const outerZone = zoneInfo(outer.zone);
		const rect = outerZone.layout === FREE_LAYOUT
			? framesForLayers(outerZone.items, outerZone.width, (outer.zone || rootZone) === rootZone ? 24 : 0)[outer.index] : null;
		return { items: parent.props[slot] || [], width: childSlotWidth(parent.type, rect?.w || outerZone.width),
			layout: parent.props.dshLayout === FREE_LAYOUT ? FREE_LAYOUT : AUTO_LAYOUT, parent, slot };
	}

	function updateLayer(id, patch) {
		const location = getSelectorForId(id);
		if (!location) return;
		const item = getItemById(id);
		dispatch({ type: "replace", destinationIndex: location.index, destinationZone: location.zone || rootZone,
			data: { ...item, props: { ...item.props, ...patch } } });
	}

	function insertLayer(type, zone = rootZone, point) {
		const spec = config.components[type];
		if (!spec) return;
		const group = zoneInfo(zone);
		const id = type.replace(/[^a-zA-Z0-9-]/g, "-").slice(0, 23) + "-" + crypto.randomUUID();
		const props = { ...spec.defaultProps, id };
		if (group.layout === FREE_LAYOUT) {
			const atRoot = zone === rootZone;
			const inset = atRoot ? 24 : 0;
			const bottom = framesForLayers(group.items, group.width, inset).reduce((max, frame) => Math.max(max, frame.y + frame.h + 14), inset);
			props.dshFrame = defaultLayerFrame(type, point?.width || group.width, Math.max(0, point?.x ?? inset), Math.max(0, point?.y ?? bottom));
		}
		if (Object.values(spec.fields || {}).some((field) => field.type === "slot")) props.dshLayout = FREE_LAYOUT;
		const next = [...group.items, { type, props }];
		if (group.parent) updateLayer(group.parent.props.id, { [group.slot]: next });
		else dispatch({ type: "setData", data: { content: next }, recordHistory: true });
		dispatch({ type: "setUi", ui: { itemSelector: { zone, index: next.length - 1 } }, recordHistory: false });
	}

	function convertToFree() {
		const doc = nativeCanvas.current?.querySelector("iframe")?.contentDocument;
		const paper = doc?.querySelector("[data-puck-entry]") || doc?.body;
		const origin = paper?.getBoundingClientRect();
		const nodes = new Map(Array.from(doc?.querySelectorAll("[data-puck-component]") || [], (element) =>
			[element.getAttribute("data-puck-component"), element.getBoundingClientRect()]));
		const fallbacks = framesForLayers(data.content, pageWidth, 24);
		const content = data.content.map((item, index) => {
			const bounds = nodes.get(item.props.id);
			const dshFrame = bounds?.width && bounds?.height && origin
				? layerFrame({ x: bounds.left - origin.left, y: bounds.top - origin.top, w: bounds.width, h: bounds.height })
				: fallbacks[index];
			return { ...item, props: { ...item.props, dshFrame } };
		});
		dispatch({ type: "setData", data: { content, root: { ...data.root, props: { ...data.root.props, dshLayout: FREE_LAYOUT } } }, recordHistory: true });
	}

	const selection = isFree && selectedItem && selector ? {
		...zoneInfo(selector.zone), item: selectedItem, index: selector.index,
		hasSlots: Object.values(config.components[selectedItem.type]?.fields || {}).some((field) => field.type === "slot")
	} : null;
	const scope = selectedItem && selectedItem.props?.id !== "root" ? {
		id: selectedItem.props?.id,
		type: selectedItem.type,
		title: config.components[selectedItem.type]?.label || selectedItem.type,
		name: [selectedItem.props?.label, selectedItem.props?.title, selectedItem.props?.text]
			.find((value) => typeof value === "string" && value.trim())?.trim()
	} : null;
	function chooseTab(next) {
		setTab(next);
		(next === "components" ? componentsTab : layersTab).current?.focus();
	}
	function applyCandidate() {
		if ((dirty || !samePrototypeData(candidate.base, saved.current)) && !window.confirm(text.replaceDraft)) return;
		dispatch({ type: "setData", data: { zones: {}, ...candidate.data.puck }, recordHistory: true });
		dispatch({ type: "setUi", ui: { itemSelector: null }, recordHistory: false });
		setCandidate(null);
	}
	function dockClick() {
		setDrawer("");
		toggleChat();
	}
	return jsxs("div", { className: "daw-proto-layout", "data-drawer": drawer || undefined, children: [
		jsxs("aside", { className: "daw-proto-library", "aria-label": text.library, inert: candidate ? "" : undefined, children: [
			jsxs("div", { className: "daw-proto-panel-head", children: [
				jsxs("div", { className: "daw-proto-tabs", role: "tablist", "aria-label": text.library, onKeyDown: (event) => {
					if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
					event.preventDefault();
					chooseTab(event.key === "Home" ? "components" : event.key === "End" ? "layers" : tab === "components" ? "layers" : "components");
				}, children: [["components", text.blocks, componentsTab], ["layers", text.layers, layersTab]].map(([id, title, ref]) =>
					jsx(controls.Button, { type: "button", id: tabsId + id, ref, role: "tab", "aria-selected": tab === id, tabIndex: tab === id ? 0 : -1,
						"aria-controls": tabsId + "-panel", onClick: () => setTab(id), children: title }, id)) }),
				jsx(controls.Button, { type: "button", className: "daw-proto-narrow-close", "aria-label": text.close, onClick: () => setDrawer(""), children: "×" })
			] }),
			jsx("div", { className: "daw-proto-library-body", id: tabsId + "-panel", role: "tabpanel", "aria-labelledby": tabsId + tab,
				children: tab === "components" ? (isFree
					? jsx(FreePalette, { components: config.components, onInsert: (type) => { insertLayer(type); setDrawer(""); } })
					: jsx(Puck.Components, {})) : jsx(Puck.Outline, {}) })
		] }),
		jsxs("section", { className: "daw-proto-stage", "aria-label": text.stage, children: [
			jsxs("div", { className: "daw-proto-stage-tools", inert: candidate ? "" : undefined, children: [
				jsx(controls.Button, { type: "button", className: "daw-proto-drawer-toggle", "aria-expanded": drawer === "library", onClick: () => setDrawer(drawer === "library" ? "" : "library"), children: text.library }),
				jsx(controls.Button, { type: "button", className: "daw-proto-drawer-toggle", "aria-expanded": drawer === "inspector", onClick: () => setDrawer(drawer === "inspector" ? "" : "inspector"), children: text.fields }),
				!isFree ? jsx(controls.Button, { type: "button", onClick: convertToFree, children: text.convert }) : null,
				jsx(controls.Button, { type: "button", className: "daw-proto-history", "aria-label": text.undo, title: text.undo, disabled: !history.hasPast, onClick: history.back, children: "↶" }),
				jsx(controls.Button, { type: "button", className: "daw-proto-history", "aria-label": text.redo, title: text.redo, disabled: !history.hasFuture, onClick: history.forward, children: "↷" })
			] }),
			isFree ? jsx("div", { className: "daw-proto-free-stage", inert: candidate ? "" : undefined, children:
				jsx(FreeCanvas, { Frame: PrototypeFrame, pack, data, width, pageWidth, projectComponents, labels: text, selectedId,
					onSelect: (id) => dispatch({ type: "setUi", ui: { itemSelector: id ? getSelectorForId(id) : null }, recordHistory: false }),
					onUpdate: updateLayer, onInsert: insertLayer }) })
				: jsx("div", { className: "daw-proto-native-canvas", ref: nativeCanvas, inert: candidate ? "" : undefined, children }),
			candidate ? jsx(CandidatePreview, { candidate, pack, projectComponents, labels: text, onApply: applyCandidate, onBack: () => {
				dispatch({ type: "setUi", ui: { itemSelector: candidate.selector }, recordHistory: false });
				setCandidate(null);
			} }) : null,
			renderChat ? jsxs("div", { className: "daw-proto-dock", "data-open": chatOpen, hidden: Boolean(candidate), children: [
				jsx(controls.Button, { className: "daw-proto-dock-trigger", type: "button", "aria-expanded": chatOpen, "aria-controls": chatId, onClick: dockClick, children:
					jsxs(React.Fragment, { children: [jsx("span", { "aria-hidden": true, children: "✦" }), text.chat, scope ? jsx("small", { children: scope.name || scope.title }) : null] }) }),
				chatMounted ? jsx("div", { className: "daw-proto-dock-chat", id: chatId, hidden: !chatOpen, children: renderChat({
					scope, onClose: closeChat, onPreview: (draft, base) => {
						setDrawer("");
						dispatch({ type: "setUi", ui: { itemSelector: null }, recordHistory: false });
						setCandidate({ data: draft.data, base, selector: appState.ui.itemSelector });
					}
				}) }) : null
			] }) : null
		] }),
		jsxs("aside", { className: "daw-proto-inspector", "aria-label": text.fields, inert: candidate ? "" : undefined, children: [
			jsxs("header", { className: "daw-proto-panel-head", children: [
				jsxs("div", { children: [jsx("strong", { children: text.fields }), jsx("small", { children: scope?.title || text.page })] }),
				jsx(controls.Button, { type: "button", className: "daw-proto-narrow-close", "aria-label": text.close, onClick: () => setDrawer(""), children: "×" })
			] }),
			jsxs("div", { className: "daw-proto-inspector-body", children: [
				selection ? jsx(LayerParameters, { selection, zone: selector.zone || rootZone, width: selection.width, labels: text, onUpdate: updateLayer }) : null,
				jsx(Puck.Fields, {})
			] })
		] })
	] });
}

/**
 * 全屏原型编辑器。Puck 的 iframe、轨迹和保存由编辑器维护，界面分区由工作区定义。
 */
export function PrototypeEditor({ Puck, usePuck, title, width, packMeta, projectComponents, data, labels, onSave, onClose, renderChat }) {
	const text = labels || {};
	const { pack, error } = usePack(packMeta);
	const [chatOpen, setChatOpen] = useState(false);
	const [chatMounted, setChatMounted] = useState(false);
	const [dirty, setDirty] = useState(false);
	const [feedback, setFeedback] = useState(null);
	const saved = useRef(data);
	const latest = useRef(data);
	const saving = useRef(false);
	const chatId = React.useId();
	// 组件工坊（设计方案 §10）：本项目的组件并进积木栏（label 前缀「项目 · 」，渲染成沙箱岛）。
	// projectComponents 由调用方从 /design/components + /design/source 取好传进来；为空就是只有词表。
	const locale = text.locale;
	const config = useMemo(() => (pack ? buildPuckConfig(pack, projectComponents, locale === "zh" ? chineseFieldLabels : undefined) : null), [pack, projectComponents, locale]);
	const overrides = useMemo(() => ({
		iframe: ({ children, document }) => { injectCss(document, "whales-pack-css", pack?.css); return children; },
		headerActions: emptyPanel,
		...(usePuck ? { puck: PrototypeWorkspaceLayout } : {})
	}), [pack, usePuck]);
	const saveLabel = text.save || "保存";

	function leave(next = onClose) {
		if (saving.current || (dirty && !window.confirm(text.discard || "放弃尚未保存的修改？"))) return;
		next?.();
	}

	function toggleChat() {
		setChatMounted(true);
		setChatOpen((open) => !open);
	}

	function closeChat() {
		setChatOpen(false);
		requestAnimationFrame(() => document.getElementById(chatId)?.previousElementSibling?.focus());
	}

	async function save(next) {
		if (saving.current) return;
		saving.current = true;
		latest.current = next;
		setFeedback({ busy: true, message: text.saving || "保存中…" });
		try {
			await onSave(next, saved.current);
			saved.current = next;
			setDirty(!samePrototypeData(latest.current, next));
			setFeedback({ message: text.saved || "已保存" });
		} catch (error) {
			setFeedback({ error: true, message: error.message });
		} finally {
			saving.current = false;
		}
	}

	return jsxs("section", { className: "daw-proto-editor", "aria-label": title || text.prototype, onKeyDown: (event) => {
		if (event.key === "Escape" && chatOpen && !event.defaultPrevented && !event.nativeEvent?.isComposing) {
			event.stopPropagation();
			closeChat();
		}
	}, children: [
		jsx("style", { children: EDITOR_CSS }),
		jsxs("header", { className: "daw-proto-workspace-bar", children: [
			jsx(controls.Button, { type: "button", className: "daw-proto-workspace-back", onClick: () => leave(), children: text.back || "← 返回画布" }),
			jsxs("div", { className: "daw-proto-workspace-title", children: [
				jsx("h2", { children: title || text.prototype || "原型帧" }),
				jsx("span", { children: packMeta?.name || pack?.name })
			] }),
			jsx("span", { className: "daw-proto-workspace-status", role: feedback?.error ? "alert" : "status", "data-error": feedback?.error || undefined,
				children: feedback?.busy || feedback?.error ? feedback.message : dirty ? (text.dirty || "未保存") : feedback?.message }),
			jsx(controls.Button, { type: "button", className: "daw-proto-workspace-save", disabled: !config || feedback?.busy, onClick: () => save(latest.current), children: saveLabel })
		] }),
		jsx("div", { className: "daw-proto-workspace-body", children:
			jsx("div", { className: "daw-proto-workspace-puck", children:
				config && typeof Puck === "function"
					? jsx(editorWorkspace.Provider, { value: { Puck, usePuck, pack, projectComponents, width, text, chatId, renderChat, saved, dirty,
						chatOpen, chatMounted, toggleChat, closeChat },
						children: jsx(Puck, { config, data: data || { content: [], root: { props: {} } },
						headerTitle: text.tools || "页面编辑", dictionary: { ...text.dictionary, "header-publish": saveLabel },
						plugins: usePuck ? workspacePlugins : undefined,
						onPublish: save, onChange: (next) => {
							latest.current = next;
							setDirty(!samePrototypeData(next, saved.current));
						},
						overrides, iframe: workspaceIframe, height: "100%" }) })
					: jsx("div", { className: "daw-proto-workspace-state", role: error ? "alert" : "status", children: error ? (text.packFailed || "组件包加载失败：") + error : (text.loading || "组件包加载中…") })
			})
		})
	] });
}
