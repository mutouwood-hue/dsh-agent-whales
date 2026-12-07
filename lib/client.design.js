/* dsh-agent-whales · client.design.js —— 由 tools/flow-chunk/build-design.mjs 生成，勿手改。
 * 组件工坊：组件 / 画板节点的沙箱预览与在线画布登记。只在画布上出现这两种节点时按需加载。 */
/* modern-screenshot
The MIT License (MIT)

Copyright (c) 2021-present wxm

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
*/
window.__ModuleLoader__.load({ id: "dsh-agent-whales", chunk: "client.design.js", factory: function (require) {
var module = { exports: {} }; var exports = module.exports;
var yt=Object.create;var ve=Object.defineProperty;var vt=Object.getOwnPropertyDescriptor;var xt=Object.getOwnPropertyNames;var kt=Object.getPrototypeOf,Et=Object.prototype.hasOwnProperty;var Rt=(e,t)=>{for(var n in t)ve(e,n,{get:t[n],enumerable:!0})},Ve=(e,t,n,o)=>{if(t&&typeof t=="object"||typeof t=="function")for(let a of xt(t))!Et.call(e,a)&&a!==n&&ve(e,a,{get:()=>t[a],enumerable:!(o=vt(t,a))||o.enumerable});return e};var St=(e,t,n)=>(n=e!=null?yt(kt(e)):{},Ve(t||!e||!e.__esModule?ve(n,"default",{value:e,enumerable:!0}):n,e)),Ct=e=>Ve(ve({},"__esModule",{value:!0}),e);var Vt={};Rt(Vt,{DESIGN_CSS:()=>Ut,DesignArtboardNode:()=>dt,DesignChatPreview:()=>Ht,DesignComponentNode:()=>lt,SANDBOX_CSP:()=>xe,createSandboxHost:()=>Ce,designNodeTypes:()=>Ft,invalidateEntity:()=>Ie,loadCompiled:()=>ye,loadEntity:()=>pe,loadPackText:()=>we,loadRuntimeText:()=>be,openSourceEditor:()=>qt,sandboxSrcdoc:()=>ge,setWhalesControls:()=>Xe,useDesignLive:()=>zt});module.exports=Ct(Vt);var M={Button:"button",Select:"select",ActionMenu:null};function Xe(e){M=e}var r=St(require("react"),1),Be=require("react-dom"),rt=require("react-dom/client");function It(e){let t=e||{},n=String(t.csp||"default-src 'none'"),o=Je(String(t.title||"whales-design-sandbox"));return`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${n}">
<meta name="whales-boot-id" content="${Je(String(t.bootId||""))}">
<title>${o}</title>
<style>
html,body{margin:0;padding:0;background:#fff}
body{font:14px/1.5 var(--whales-host-font,system-ui),sans-serif;color:#18181b}
button,input,textarea,select{font-family:inherit}
#root{padding:0}
.wds-error{border:1px solid #dc2626;background:#fef2f2;color:#991b1b;border-radius:8px;padding:10px 12px;margin:8px;font:12px/1.5 ui-monospace,Consolas,monospace;white-space:pre-wrap;word-break:break-word}
.wds-pick *{cursor:crosshair !important}
.wds-pick-hover{outline:2px solid #2563eb !important;outline-offset:1px !important}
.wds-empty{display:flex;align-items:center;justify-content:center;height:100%;color:#9ca3af;font-size:12px}
</style>
</head><body><div id="root"></div>
<script>${At}<\/script>
</body></html>`}var At=String.raw`
(function () {
  "use strict";
  var parentWin = window.parent;
  var nonce = "";
  var rootEl = document.getElementById("root");
  var state = {
    pack: null,
    packTable: null,
    components: {},   // name -> 编译产物导出的组件
    compiled: {},     // name -> 编译产物源码（需要时懒加载）
    mounts: {},       // mountId -> { root, options }
    consoleErrors: [],
    pickMode: false,
    pickTarget: null
  };

  function report(msg) {
    msg.nonce = nonce;
    try { parentWin.postMessage(msg, "*"); } catch (error) { /* 父页面不可达时只能静默 */ }
  }

  window.onerror = function (message, source, line, column) {
    report({ type: "error", phase: "onerror", message: String(message), line: line, column: column });
    return false;
  };
  window.addEventListener("unhandledrejection", function (event) {
    report({ type: "error", phase: "unhandledrejection", message: String(event.reason && event.reason.message || event.reason) });
  });
  var origError = console.error;
  console.error = function () {
    var parts = Array.prototype.slice.call(arguments).map(function (value) { return String(value); });
    state.consoleErrors.push(parts.join(" "));
    if (state.consoleErrors.length > 30) state.consoleErrors.shift();
    try { origError.apply(console, arguments); } catch (error) { /* 忽略 */ }
  };

  // ── 模块映射（P0 三条坑都在这里）────────────────────────────────────────
  function makeRequire(spec) {
    if (spec === "@cds") {
      if (!state.packTable) throw new Error("当前组件包没有 raw 导出：不能 import @cds");
      return state.packTable;
    }
    if (spec.indexOf("@project/") === 0) {
      var name = spec.slice("@project/".length);
      if (!state.components[name]) throw new Error("沙箱：@project/" + name + " 还没加载");
      // components[name] 现在是 { component, code }（见 ensureComponent 的缓存改造）
      return { __esModule: true, default: state.components[name].component };
    }
    if (window.__whalesRequire) return window.__whalesRequire(spec);
    throw new Error("沙箱：没有运行时，无法加载模块 " + spec);
  }

  function defineCommonJs(code, name) {
    var module = { exports: {} };
    var fn = new Function("module", "exports", "require", code + "\n//# sourceURL=whales-design/" + String(name || "module") + ".js");
    fn(module, module.exports, makeRequire);
    return module.exports;
  }

  function exportOf(moduleExports, name) {
    // 必须是函数（组件）——拿到 React 元素对象会在 createElement 时报 React #31
    const candidates = [
      moduleExports && moduleExports.default,
      moduleExports && moduleExports[name],
      moduleExports
    ];
    for (const candidate of candidates) {
      if (typeof candidate === "function") return candidate;
      // forwardRef / memo 结果是对象但带 $$typeof，也是合法组件类型
      if (candidate && typeof candidate === "object" && candidate.$$typeof) return candidate;
    }
    return null;
  }

  // ── 组件包：CommonJS，导出 { components, raw, rootClass(-ish) } ──────────
  function installPack(code) {
    var exported = defineCommonJs(code, "pack");
    state.pack = exported;
    // 包的形状两种都见得到：module.exports = { components, raw }（内置/本地 esbuild 产物），
    // 或 esbuild 加了 __esModule 后的 { default: {…}, … }。**先认自己身上的 raw**，再退回 default。
    var ns = exported;
    if (!(ns && ns.raw) && exported && exported.default && typeof exported.default === "object") {
      ns = Object.assign({}, exported.default, exported);
    }
    var rawNs = ns && ns.raw ? ns.raw : null;
    if (rawNs) {
      // 摊平成普通对象：sucrase 的 import { X } from "@cds" 会走 _interopRequireDefault，
      // 没有 __esModule 就被包成 {default: obj}，_cds.X 取不到。
      var table = {};
      Object.keys(rawNs).forEach(function (key) { table[key] = rawNs[key]; });
      table.__esModule = true;
      table.default = table;
      state.packTable = table;
    }
    return { rawCount: rawNs ? Object.keys(rawNs).length : 0 };
  }

  // ── 渲染 ────────────────────────────────────────────────────────────────
  function ensureComponent(entry) {
    // entry: { name, code }  —— 编译产物已经是 CommonJS 形态
    // 缓存要按「名字 + 代码」判（P2 审计 I3）：只按名字判会让编辑器里改完源码后仍然渲染旧组件。
    // 代码变了就重新求值（同一个名字的新旧两份不会互相污染，旧的自然被替换）。
    var cached = state.components[entry.name];
    if (cached && cached.code === entry.code) return cached.component;
    var exported = defineCommonJs(entry.code, entry.name);
    var component = exportOf(exported, entry.name);
    if (component === null) throw new Error("组件 " + entry.name + " 没有 export default 一个 React 组件");
    state.components[entry.name] = {
      component: component,
      code: entry.code,
      projectCss: typeof exported.__whalesProjectCss === "string" ? exported.__whalesProjectCss : "",
      css: typeof exported.css === "string" ? exported.css : ""
    };
    if (exported && exported.jsxTable) state.jsxTable = state.jsxTable || {};
    return component;
  }

  // 错误边界：渲染出错显示红框，不白屏
  function ErrorBox(props) {
    var React = window.__whalesRuntime.React;
    var bound = React.createElement("div", { className: "wds-error" }, props.message);
    return bound;
  }

  function renderInto(container, Component, props, label) {
    var runtime = window.__whalesRuntime;
    var React = runtime.React;
    var previous = state.mounts[label];
    if (previous) { previous.root.unmount(); delete state.mounts[label]; }
    var host = document.createElement("div");
    container.innerHTML = "";
    container.appendChild(host);
    var failed = null;
    // 错误边界：必须是**组件类型**（函数），不能把已创建的元素当类型传——
    // 那样会直接抛 React error #31（objects are not valid as a React child）。
    // 用类组件写边界，children 走 props（element 只作为 children 参与渲染，永远不当类型）。
    var Class = React.Component;
    function Boundary(p) { Class.call(this, p); this.state = { err: null }; }
    Boundary.prototype = Object.create(Class.prototype);
    Boundary.prototype.constructor = Boundary;
    Boundary.getDerivedStateFromError = function (error) { failed = error; return { err: error }; };
    Boundary.prototype.render = function () {
      if (this.state.err) return React.createElement("div", { className: "wds-error" }, "渲染出错：" + String(this.state.err && this.state.err.message || this.state.err));
      return this.props.children;
    };
    var element = null;
    try {
      element = React.createElement(Component, props || {});
    } catch (error) {
      failed = error;
    }
    try {
      var root = runtime.createRoot(host);
      var renderElement = failed
        ? React.createElement("div", { className: "wds-error" }, "渲染出错：" + String(failed && failed.message || failed))
        : React.createElement(Boundary, null, element);
      if (runtime.ReactDOM && typeof runtime.ReactDOM.flushSync === "function") {
        runtime.ReactDOM.flushSync(function () { root.render(renderElement); });
      } else root.render(renderElement);
      state.mounts[label] = { root: root, host: host };
    } catch (error) {
      failed = error;
      container.innerHTML = "";
      var box = document.createElement("div");
      box.className = "wds-error";
      box.textContent = "渲染出错：" + String(error && error.message || error);
      container.appendChild(box);
    }
    return { failed: failed };
  }

  function collectDomSummary(container) {
    var text = (container.textContent || "").replace(/\s+/g, " ").trim();
    var el = container.querySelector("*");
    var box = el ? el.getBoundingClientRect() : { width: 0, height: 0 };
    var tags = {};
    var all = container.querySelectorAll("*");
    for (var i = 0; i < all.length; i += 1) {
      var key = all[i].tagName.toLowerCase();
      tags[key] = (tags[key] || 0) + 1;
    }
    var sources = container.querySelectorAll("[data-wsrc]");
    var wsrcSeen = [];
    for (var j = 0; j < sources.length && wsrcSeen.length < 60; j += 1) wsrcSeen.push(sources[j].getAttribute("data-wsrc"));
    return {
      textLength: text.length,
      textSample: text.slice(0, 240),
      nodeCount: all.length,
      tags: tags,
      width: Math.round(box.width || 0),
      height: Math.round(box.height || 0),
      scrollHeight: Math.round(container.scrollHeight || 0),
      empty: text.length === 0,
      wsrcCount: sources.length,
      wsrc: wsrcSeen,
      buttons: container.querySelectorAll("button").length,
      inputs: container.querySelectorAll("input,textarea,select").length,
      tables: container.querySelectorAll("table").length
    };
  }

  // Check custom properties on the target element so scoped themes and
  // inherited definitions count. Pack utilities are not authored declarations.
  function requiredVariables(css) {
    var names = new Set();
    var tokens = /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|var\(\s*(--[\w-]{1,120})\s*([,)])/g;
    var match;
    while ((match = tokens.exec(css))) {
      var name = match[1];
      if (!name) continue;
      if (match[2] === ")") {
        if (!name.startsWith("--tw-")) names.add(name);
        continue;
      }
      // An optional token has a fallback. Skip the whole argument, including
      // nested functions, instead of reporting names from an inactive branch.
      var fallback = /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[()]/g;
      fallback.lastIndex = tokens.lastIndex;
      var depth = 1;
      var part;
      while (depth > 0 && (part = fallback.exec(css))) {
        if (part[0] === "(") depth++;
        if (part[0] === ")") depth--;
      }
      tokens.lastIndex = depth === 0 ? fallback.lastIndex : css.length;
    }
    return names;
  }

  function missingCssVariables(container) {
    var missing = new Set();
    var limit = 8;
    var budget = 400;
    function inspect(element, names) {
      if (!names.size || budget-- <= 0 || missing.size >= limit) return;
      var computed = window.getComputedStyle(element);
      for (var name of names) {
        if (!computed.getPropertyValue(name).trim()) missing.add(name);
        if (missing.size >= limit) break;
      }
    }
    var inline = container.querySelectorAll("[style]");
    for (var i = 0; i < Math.min(inline.length, 400) && budget > 0 && missing.size < limit; i++) {
      inspect(inline[i], requiredVariables(inline[i].style.cssText));
    }
    function visit(rules) {
      for (var rule of rules) {
        if (budget <= 0 || missing.size >= limit) return;
        if (rule.selectorText && rule.style) {
          var names = requiredVariables(rule.style.cssText);
          if (names.size) {
            var targets = [];
            try { targets = container.querySelectorAll(rule.selectorText); } catch (error) { /* CSS nesting and pseudo-elements */ }
            for (var i = 0; i < Math.min(targets.length, 12) && budget > 0 && missing.size < limit; i++) inspect(targets[i], names);
          }
        }
        if (rule.cssRules?.length) {
          if (rule.media && !window.matchMedia(rule.conditionText).matches) continue;
          if (rule.conditionText && !rule.media && (rule.type !== 12 || !CSS.supports(rule.conditionText))) continue;
          visit(rule.cssRules);
        }
      }
    }
    var sheets = document.querySelectorAll("style");
    for (var sheet of sheets) {
      if (sheet.id === "whales-design-styles" || !sheet.sheet) continue;
      visit(sheet.sheet.cssRules);
    }
    return Array.from(missing);
  }

  var sizeObserver = null;
  function observeSize(container, runId) {
    if (sizeObserver) sizeObserver.disconnect();
    if (typeof ResizeObserver === "undefined") return;
    var lastHeight = 0;
    sizeObserver = new ResizeObserver(function () {
      var host = container.firstElementChild;
      if (!host) return;
      var height = Math.ceil(Math.max(host.scrollHeight, host.getBoundingClientRect().height));
      if (height > 0 && height !== lastHeight) {
        lastHeight = height;
        report({ type: "resize", runId: runId, height: height });
      }
    });
    sizeObserver.observe(container.firstElementChild || container);
  }

  function doRender(msg) {
    var started = performance.now();
    try {
      if (!window.__whalesRuntime) throw new Error("运行时还没就绪（缺 init）");
      if (msg.packChanged && msg.packCode) installPack(msg.packCode);
      if (Array.isArray(msg.dependencies)) msg.dependencies.forEach(function (dep) { ensureComponent(dep); });
      var Component = ensureComponent({ name: msg.name, code: msg.code });
      var styles = document.getElementById("whales-design-module-styles");
      if (!styles) {
        styles = document.createElement("style");
        styles.id = "whales-design-module-styles";
        document.head.appendChild(styles);
      }
      var entries = (msg.dependencies || []).map(function (dep) { return state.components[dep.name]; });
      entries.push(state.components[msg.name]);
      var projectStyles = entries.map(function (entry) { return entry.projectCss; }).filter(Boolean);
      var ownStyles = entries.map(function (entry) { return entry.css; }).filter(Boolean);
      styles.textContent = Array.from(new Set(projectStyles)).concat(ownStyles).join("\n");
      var slot = msg.mountId && msg.mountId !== "main" ? null : rootEl;
      if (msg.mountId && msg.mountId !== "main") {
        var mountHost = document.getElementById(msg.mountId) || (function () {
          var el = document.createElement("div");
          el.id = msg.mountId;
          document.body.appendChild(el);
          return el;
        })();
        slot = mountHost;
      }
      // 画板约定 Board({ navigate })（设计方案 §6.2）：注入 navigate 后，沙箱里点「下一步」就发 navigate 消息让父页面切预览。
      var props = msg.props || {};
      if (msg.isBoard) {
        props = Object.assign({}, props, {
          navigate: function (target) {
            report({ type: "navigate", runId: msg.runId, to: String(target || "").slice(0, 40) });
          }
        });
      }
      var result = renderInto(slot, Component, props, msg.mountId || "main");
      observeSize(slot, msg.runId);
      // React 已 flushSync 提交。离屏 iframe 的 rAF 可能被暂停，计时器兜底，且只回报一次。
      var reported = false;
      var reportTimer = setTimeout(finishRender, 100);
      var reportNonce = nonce;
      var frameId = 0;
      function finishRender() {
          if (reported || nonce !== reportNonce) return;
          reported = true;
          clearTimeout(reportTimer);
          cancelAnimationFrame(frameId);
          var summary = collectDomSummary(slot);
          // Diagnostics must never prevent the render acknowledgement.
          var missing = [];
          try { missing = missingCssVariables(slot); } catch (error) {}
          report(Object.assign({
            type: "rendered",
            runId: msg.runId,
            mountId: msg.mountId || "main",
            ok: !result.failed && !summary.empty,
            ms: Math.round(performance.now() - started),
            error: result.failed ? String(result.failed && result.failed.message || result.failed) : "",
            consoleErrors: state.consoleErrors.slice(-8),
            missingCssVariables: missing
          }, summary));
      }
      frameId = requestAnimationFrame(function () { frameId = requestAnimationFrame(finishRender); });
    } catch (error) {
      report({
        type: "rendered",
        runId: msg.runId,
        mountId: msg.mountId || "main",
        ok: false,
        ms: Math.round(performance.now() - started),
        error: String(error && error.message || error),
        stack: String(error && error.stack || "").slice(0, 600),
        consoleErrors: state.consoleErrors.slice(-8)
      });
    }
  }

  // ── 点选（评论钉 / P3 直接改）─────────────────────────────────────────
  //
  // 两级定位（P0 审计结论）：data-wsrc 只注入到**原生 DOM 元素**上；大写组件的 DOM
  // 由组件自己产出（CDS 里 274/282 个组件不 ...props 透传），所以点到一个没有 data-wsrc 的
  // 节点时，要**向上找最近的带 data-wsrc 的祖先**，再用「祖先内的 DOM 路径 + 祖先的 tag 序列」
  // 让父页面用静态表反推。父页面拿不到 DOM，所以这里把路径本身算好传出去。
  function domPathOf(el, root) {
    var path = [];
    var node = el;
    while (node && node !== root) {
      var parent = node.parentElement;
      if (!parent) break;
      var index = 0;
      for (var i = 0; i < parent.children.length; i += 1) {
        if (parent.children[i] === node) { index = i; break; }
        index = i + 1;
      }
      path.unshift({ tag: node.tagName.toLowerCase(), index: index });
      node = parent;
    }
    return path;
  }

  function pickOf(target) {
    var el = target;
    var anchor = null;
    while (el && el !== document.body) {
      if (el.getAttribute && el.getAttribute("data-wsrc")) { anchor = el; break; }
      el = el.parentElement;
    }
    if (!anchor) {
      // 完全没有 data-wsrc（整个树都是组件产出的）：只能给「点击位置在页面里的层级路径」，
      // 父页面无法据此定位源码，如实回报「这颗子树没有源码锚点」。
      return {
        wsrc: "",
        anchored: false,
        tag: target && target.tagName ? target.tagName.toLowerCase() : "",
        text: target ? String(target.textContent || "").replace(/\s+/g, " ").trim().slice(0, 120) : "",
        hint: "这个位置所在的组件没有给 DOM 打源码锚点（组件内部结构），只能按「整块」提评论"
      };
    }
    var same = document.querySelectorAll('[data-wsrc="' + anchor.getAttribute("data-wsrc") + '"]');
    var nth = 0;
    for (var i = 0; i < same.length; i += 1) { if (same[i] === anchor) { nth = i; break; } }
    var box = anchor.getBoundingClientRect();
    // 从锚点往下到点击处的路径：父页面用它 + 静态表判断点的是锚点本身还是它内部某层
    var inner = target && target !== anchor ? domPathOf(target, anchor) : [];
    return {
      wsrc: anchor.getAttribute("data-wsrc"),
      anchored: true,
      tag: anchor.tagName.toLowerCase(),
      // 点的是锚点内部更深的一层时，把内层路径也带上（tag 序列可用于「组件级」定位）
      innerPath: inner,
      clickedTag: target && target.tagName ? target.tagName.toLowerCase() : "",
      nth: nth,
      count: same.length,
      text: (anchor.textContent || "").replace(/\s+/g, " ").trim().slice(0, 120),
      rect: { x: Math.round(box.left), y: Math.round(box.top), width: Math.round(box.width), height: Math.round(box.height) }
    };
  }

  function setPickMode(on) {
    state.pickMode = Boolean(on);
    document.body.classList.toggle("wds-pick", state.pickMode);
    if (!state.pickMode && state.pickTarget) {
      state.pickTarget.classList.remove("wds-pick-hover");
      state.pickTarget = null;
    }
  }

  document.addEventListener("mousemove", function (event) {
    if (!state.pickMode) return;
    var found = null;
    var node = event.target;
    while (node && node !== document.body) {
      if (node.getAttribute && node.getAttribute("data-wsrc")) { found = node; break; }
      node = node.parentElement;
    }
    if (found !== state.pickTarget) {
      if (state.pickTarget) state.pickTarget.classList.remove("wds-pick-hover");
      state.pickTarget = found;
      if (found) found.classList.add("wds-pick-hover");
    }
  }, true);

  document.addEventListener("click", function (event) {
    if (!state.pickMode) return;
    var hit = pickOf(event.target);
    if (!hit) return;
    event.preventDefault();
    event.stopPropagation();
    report({ type: "pick", runId: state.currentRunId, pick: hit });
  }, true);

  async function captureDesign(data) {
    var requestNonce = nonce;
    var hover = state.pickTarget;
    if (hover) hover.classList.remove("wds-pick-hover");
    try {
      if (!globalThis.__whalesCapture) new Function(data.code)();
      await document.fonts.ready;
      var width = document.documentElement.clientWidth;
      var height = Math.ceil(Math.max(rootEl.getBoundingClientRect().height, rootEl.scrollHeight, document.body.scrollHeight));
      if (width < 1 || height < 1 || width * height > 32000000 || height > 20000) throw new Error("画板尺寸超出图片导出范围");
      var scale = Math.min(2, 16384 / width, 16384 / height, Math.sqrt(32000000 / (width * height)));
      var url = await globalThis.__whalesCapture(document.body, { width: width, height: height, scale: scale, backgroundColor: "#fff", timeout: 3500, features: { restoreScrollPosition: true } });
      if (nonce === requestNonce) report({ type: "captured", requestId: data.requestId, url: url, width: width, height: height });
    } catch (error) {
      if (nonce === requestNonce) report({ type: "captured", requestId: data.requestId, error: String(error && error.message || error) });
    } finally {
      if (state.pickMode && hover && hover === state.pickTarget) hover.classList.add("wds-pick-hover");
    }
  }

  // ── 消息分发 ────────────────────────────────────────────────────────────
  window.addEventListener("message", function (event) {
    var data = event.data || {};
    if (data.type === "init") nonce = String(data.nonce || "");
    if (data.type === "render" || data.type === "renderBatch") nonce = String(data.nonce || "");
    if (data.type === "pick-mode" || data.type === "measure") nonce = String(data.nonce || "");
    try {
      if (data.type === "init") {
        var t0 = performance.now();
        if (typeof data.fontFamily === "string" && data.fontFamily) document.documentElement.style.setProperty("--whales-host-font",data.fontFamily);
        if (data.runtime) new Function(data.runtime + "\n//# sourceURL=whales-design/runtime.js")();
        var runtimeMs = Math.round(performance.now() - t0);
        if (data.styles) {
          var style = document.createElement("style");
          style.id = "whales-design-styles";
          style.textContent = String(data.styles);
          document.head.appendChild(style);
        }
        if (data.extraCss) {
          var extra = document.createElement("style");
          extra.id = "whales-design-extra";
          extra.textContent = String(data.extraCss);
          document.head.appendChild(extra);
        }
        var packInfo = data.packCode ? installPack(data.packCode) : { rawCount: 0 };
        report({
          type: "ready",
          info: {
            runtimeMs: runtimeMs,
            packMs: 0,
            rawCount: packInfo.rawCount,
            hasRuntime: Boolean(window.__whalesRuntime),
            jsxRuntimeOk: Boolean(window.__whalesRequire && typeof window.__whalesRequire("react/jsx-runtime").jsx === "function"),
            stylesApplied: Boolean(document.getElementById("whales-design-styles")),
            security: securityProbe()
          }
        });
        return;
      }
      if (data.type === "render") { state.currentRunId = data.runId; doRender(data); return; }
      if (data.type === "capture" && event.source === parentWin && data.nonce === nonce) { captureDesign(data); return; }
      if (data.type === "pick-mode") { setPickMode(data.enabled); report({ type: "pick-mode-ack", enabled: Boolean(data.enabled) }); return; }
      if (data.type === "measure") {
        var mount = state.mounts[data.mountId || "main"];
        var container = mount ? mount.host : rootEl;
        report({ type: "measured", runId: data.runId, mountId: data.mountId || "main", summary: collectDomSummary(container) });
        return;
      }
      if (data.type === "mounted") { return; }
    } catch (error) {
      report({ type: "error", phase: data.type, message: String(error && error.message || error), stack: String(error && error.stack || "").slice(0, 400) });
    }
  });

  function securityProbe() {
    var probe = {};
    try { probe.parentIsSelf = window.parent === window; } catch (error) { probe.parentIsSelf = "blocked"; }
    try { probe.parentTokenReadable = typeof parentWin.__whalesToken !== "undefined"; } catch (error) { probe.parentTokenReadable = "blocked"; }
    try { probe.parentDocReadable = Boolean(parentWin.document); } catch (error) { probe.parentDocReadable = "blocked"; }
    try { probe.parentStorageReadable = Boolean(parentWin.localStorage); } catch (error) { probe.parentStorageReadable = "blocked"; }
    return probe;
  }

  parentWin.postMessage({ type: "booted", bootId: document.querySelector('meta[name="whales-boot-id"]').content }, "*");
})();
`,xe="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'";function ge(e){return It(Object.assign({csp:xe},e||{}))}function Je(e){let t={"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"};return String(e).replace(/[&<>"]/g,n=>t[n])}var Nt="whales-design";function Ye(e){return e.controlled===!0||!/^(MIT|Apache-2.0|BSD-2-Clause|BSD-3-Clause|ISC|0BSD)$/i.test(e.license||"")}function Ke(e){return/\brequire\(\s*["']@cds["']\s*\)/.test(e||"")}function Ze(e){let t=e||{},n=Array.isArray(t.components)?t.components:[],o=Array.isArray(t.artboards)?t.artboards:[],a=t.pack||{},m=t.compiled&&typeof t.compiled=="object"?t.compiled:{},l=a.controlled===!0,h=l?a.includeCode===!0:!0,d={format:Nt,formatVersion:1,exportedAt:typeof t.exportedAt=="string"?t.exportedAt:new Date().toISOString(),from:{plugin:"dsh-agent-whales",version:typeof t.pluginVersion=="string"?t.pluginVersion:""},pack:{id:typeof a.id=="string"?a.id:"shadcn",version:typeof a.version=="string"?a.version:"",license:typeof a.license=="string"?a.license:"",controlled:l,embedded:h&&typeof a.bundle=="string"&&a.bundle!==""},entry:t.entry&&typeof t.entry.id=="string"?{kind:t.entry.kind==="artboard"?"artboard":"component",id:t.entry.id,title:String(t.entry.title||t.entry.id)}:null,components:n.map(i=>Ge({name:i.name,title:i.title,description:i.description,source:i.source,projectCss:i.projectCss,propsSchema:i.propsSchema,examples:i.examples,tweaks:i.tweaks,imports:i.imports})),artboards:o.map(i=>Ge({artboardId:i.artboardId,title:i.title,width:i.width==="mobile"?"mobile":"desktop",source:i.source,projectCss:i.projectCss,links:i.links}))},p={runtime:typeof t.runtime=="string"?t.runtime:"",srcdoc:typeof t.srcdoc=="string"?t.srcdoc:"",compiled:m,props:t.props||{},dependencies:t.dependencies||{},pack:h?{bundle:String(a.bundle||""),styles:String(a.styles||"")}:{bundle:"",styles:""}},w=t.previewOnly?'<script type="application/json" id="whales-design-preview">':'<script type="application/vnd.whales.design+json" id="whales-design">',x=d.entry!==null?d.entry.title+" \xB7 whales design":"whales design";return['<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">','<meta name="viewport" content="width=device-width,initial-scale=1">','<meta name="generator" content="dsh-agent-whales \u7EC4\u4EF6\u5DE5\u574A">',"<title>"+ue(x)+"</title>","<style>html,body{margin:0;padding:0;background:#f6f8fb}iframe{display:block;border:0;background:#fff;margin:0 auto}#whales-design-root{overflow-x:auto}.wds-missing{border:1px dashed #c4c4c4;border-radius:6px;padding:8px 10px;margin:8px;font:12px system-ui;color:#888;background:#fafafa}</style>","</head><body>",'<div id="whales-design-static" style="font:13px/1.7 system-ui,-apple-system,Segoe UI,sans-serif;color:#1e2430;padding:16px;background:#fff;border-bottom:1px solid #dce2ee"><div style="font-size:16px;font-weight:600">'+ue(x)+'</div><div style="color:#78839a;font-size:12px;margin-top:2px">whales design \xB7 \u5BFC\u51FA\u4E8E '+ue(String(d.exportedAt).slice(0,19).replace("T"," "))+'</div><div style="margin-top:8px">\u7EC4\u4EF6 '+n.length+" \u4E2A"+(o.length>0?" \xB7 \u753B\u677F "+o.length+" \u4E2A":"")+"</div>"+(n.length>0?'<div style="color:#5b6577;margin-top:4px">'+ue(n.map(i=>i.name).join("\u3001"))+"</div>":"")+'<div style="margin-top:8px;color:'+(!d.pack.embedded&&l?"#b45309":"#5b6577")+'">\u7EC4\u4EF6\u5305\uFF1A'+ue(String(a.id||"shadcn"))+(a.license?"\uFF08"+ue(String(a.license))+"\uFF09":"")+(l&&a.includeCode!==!0?" \xB7 \u672A\u5185\u5D4C\u4EE3\u7801":"")+'</div><noscript><div class="wds-missing">\u4EA4\u4E92\u9884\u89C8\u9700\u8981\u542F\u7528\u811A\u672C\u3002'+(t.previewOnly?"":"\u6E90\u7801\u53EF\u5728 #whales-design \u6BB5\u4E2D\u67E5\u770B\u3002")+"</div></noscript></div>",'<div id="whales-design-root"></div>',w+$e(d)+"<\/script>",'<script type="application/json" id="whales-design-boot">'+$e(p)+"<\/script>","<script>"+Mt+"<\/script>","</body></html>"].join("")}var Mt=String.raw`
(function () {
	"use strict";
	var dataEl = document.getElementById("whales-design") || document.getElementById("whales-design-preview");
	var bootEl = document.getElementById("whales-design-boot");
	if (!dataEl || !bootEl) return;
	var payload, boot;
	try { payload = JSON.parse(dataEl.textContent || "{}"); boot = JSON.parse(bootEl.textContent || "{}"); } catch (error) { return; }
	if (!payload || payload.format !== "whales-design") return;
	var title = payload.entry && payload.entry.title ? payload.entry.title : "whales design";
	document.title = title + " · whales design";
	var entry = payload.entry;
	if (!entry) return;
	var frame = document.createElement("iframe");
	frame.setAttribute("sandbox", "allow-scripts");
	frame.style.height = "640px";
	var root = document.getElementById("whales-design-root");
	var header = document.getElementById("whales-design-static");
	var back = document.createElement("button");
	back.type = "button";
	back.textContent = "返回上一屏";
	back.hidden = true;
	header.appendChild(back);
	var hint = document.createElement("p");
	hint.className = "wds-missing";
	hint.hidden = true;
	root.appendChild(hint);
	var nonce = Math.random().toString(16).slice(2) + Date.now().toString(16);
	var trail = [entry.id];
	var run = 0;
	var initialized = false;
	var boardById = new Map(payload.artboards.map(function (board) { return [board.artboardId, board]; }));
	var componentByName = new Map(payload.components.map(function (component) { return [component.name, component]; }));
	function render() {
		var id = trail[trail.length - 1];
		var board = boardById.get(id);
		var code = boot.compiled && boot.compiled[id];
		back.hidden = trail.length < 2;
		hint.hidden = true;
		if (!code) { showMissing("缺少编译产物，无法预览。"); return; }
		frame.title = board && board.title || entry.title;
		frame.style.width = board && board.width === "mobile" ? "390px" : "1024px";
		frame.style.height = "640px";
		var deps = new Set();
		var seen = new Set();
		function visit(name) {
			if (seen.has(name)) return;
			seen.add(name);
			var component = componentByName.get(name);
			(component && component.imports || []).forEach(visit);
			if (name !== id) deps.add(name);
		}
		var stored = boot.dependencies && boot.dependencies[id];
		if (Array.isArray(stored)) stored.forEach(function (name) { deps.add(name); });
		else if (board) payload.components.forEach(function (component) { visit(component.name); });
		else visit(id);
		var dependencies = Array.from(deps, function (name) { return { name: name, code: boot.compiled[name] }; });
		run += 1;
		frame.contentWindow.postMessage({ type: "render", nonce: nonce, runId: "export-" + run, name: id, code: code, dependencies: dependencies, props: id === entry.id ? boot.props || {} : {}, isBoard: Boolean(board) }, "*");
	}
	back.addEventListener("click", function () { trail.pop(); render(); });
	window.addEventListener("message", function (event) {
		if (event.origin !== "null" || event.source !== frame.contentWindow) return;
		var data = event.data || {};
		if (data.type === "booted" && !initialized) {
			initialized = true;
			frame.contentWindow.postMessage({ type: "init", nonce: nonce, runtime: boot.runtime || "", packCode: boot.pack.bundle, styles: boot.pack.styles }, "*");
			return;
		}
		if (data.nonce !== nonce) return;
		if (data.type === "ready") render();
		if (data.type === "error") showMissing(String(data.message || "").slice(0, 240));
		if (data.runId !== "export-" + run) return;
		if (data.type === "rendered" && data.ok === false) showMissing("渲染出错：" + String(data.error || "画板为空").slice(0, 240));
		if ((data.type === "rendered" && data.ok !== false || data.type === "resize") && data.height > 0) {
			frame.style.height = Math.max(120, Math.min(20000, Math.ceil(data.height))) + "px";
		}
		if (data.type === "navigate") {
			var current = boardById.get(trail[trail.length - 1]);
			if (!current || current.artboardId === data.to || !(current.links || []).includes(data.to)) return;
			if (!boardById.has(data.to)) { showMissing("这份文件未包含目标画板：" + data.to); return; }
			trail.push(data.to);
			render();
		}
	});
	function showMissing(text) {
		hint.textContent = text;
		hint.hidden = false;
	}
	frame.srcdoc = boot.srcdoc;
	root.appendChild(frame);
})();
`;function $e(e){return JSON.stringify(e).replace(/</g,"\\u003c").replace(/\u2028/g,"\\u2028").replace(/\u2029/g,"\\u2029")}function ue(e){return String(e).replace(/[&<>"']/g,t=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[t])}function Ge(e){let t={};for(let n of Object.keys(e))e[n]!==void 0&&(t[n]=e[n]);return t}var ae=require("react");function Tt(e,t){return(Array.from(String(e||"").replace(/[<>:"/\\|?*\p{Cc}\p{Cf}]/gu,"-").replace(/^[.\s]+|[.\s]+$/g,"")).slice(0,100).join("")||"DSH")+"."+t}function Me(e){return String(e).replace(/[&<>"']/g,t=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[t])}function Te(e,t,n,o){let a=typeof n=="string"&&t==="png"?n:URL.createObjectURL(new Blob([n],{type:o})),m=document.createElement("a");m.href=a,m.download=Tt(e,t),document.body.append(m);try{m.click()}finally{m.remove(),a.startsWith("blob:")&&setTimeout(()=>URL.revokeObjectURL(a),1e3)}}function Bt(){let e=window.open("","_blank");return e&&(e.opener=null),e}async function Qe(e,t){var n;e.closed||(e.document.open(),e.document.write(t),e.document.close(),await Promise.all(Array.from(e.document.images,o=>o.decode())),await((n=e.document.fonts)==null?void 0:n.ready),e.closed||(e.focus(),e.print()))}function et({target:e,options:t,labels:n,runExport:o}){let[a,m]=(0,ae.useState)(!1),[l,h]=(0,ae.useState)("");(0,ae.useEffect)(()=>{h("")},[e]);async function d(p){if(!p)return;let w=null;h(""),m(!0);try{if(p==="pdf"&&(w=Bt()),p==="pdf"&&!w)throw new Error(n.popup);await o(p,w)}catch(x){w==null||w.close(),h((x==null?void 0:x.message)||n.failed)}finally{m(!1)}}return(0,ae.createElement)("span",{className:"nodrag nopan",onClick:p=>p.stopPropagation()},M.ActionMenu?(0,ae.createElement)(M.ActionMenu,{label:a?n.working:n.action,options:t,disabled:a,onAction:d}):(0,ae.createElement)("select",{className:"daw-wb-select",value:"",disabled:a,"aria-label":n.action,onChange:p=>d(p.currentTarget.value)},(0,ae.createElement)("option",{value:"",disabled:!0},a?n.working:n.action),t.map(([p,w])=>(0,ae.createElement)("option",{key:p,value:p},w))),l?(0,ae.createElement)("span",{role:"alert",style:{display:"block",whiteSpace:"normal"}},l):null)}var L=require("react/jsx-runtime"),{useCallback:Pe,useEffect:de,useMemo:ot,useRef:U,useState:B}=r,ne="/agent-whales/api",Pt=`var t=require("react/jsx-runtime"),d=(...e)=>e.filter(Boolean).join(" ");var i={default:"border-transparent bg-primary text-primary-foreground shadow",secondary:"border-transparent bg-secondary text-secondary-foreground",outline:"text-foreground",destructive:"border-transparent bg-destructive text-destructive-foreground shadow"},c={info:"bg-background text-foreground",success:"border-emerald-500/50 text-emerald-700 bg-emerald-50",warning:"border-amber-500/50 text-amber-800 bg-amber-50",error:"border-destructive/50 text-destructive bg-red-50"},o="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",x="text-sm font-medium leading-none";var m={default:"bg-primary text-primary-foreground shadow hover:bg-primary/90",primary:"bg-primary text-primary-foreground shadow hover:bg-primary/90",secondary:"bg-secondary text-secondary-foreground shadow-sm hover:bg-secondary/80",outline:"border border-input bg-background shadow-sm hover:bg-accent hover:text-accent-foreground",ghost:"hover:bg-accent hover:text-accent-foreground",destructive:"bg-destructive text-destructive-foreground shadow-sm hover:bg-destructive/90"},g="rounded-lg border bg-background text-foreground shadow-sm",h=({className:e,children:r,header:a,footer:l,...n})=>(0,t.jsxs)("div",{className:d(g,e),...n,children:[a?(0,t.jsx)("div",{className:"flex flex-col gap-1 p-5 pb-2",children:a}):null,(0,t.jsx)("div",{className:"p-5",children:r}),l?(0,t.jsx)("div",{className:"flex items-center p-5 pt-0",children:l}):null]}),u={Button:({variant:e="default",className:r,children:a,...l})=>(0,t.jsx)("button",{type:"button",className:d("inline-flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-md px-4 py-2 text-sm font-medium transition-colors",m[e]||m.default,r),...l,children:a}),Input:({className:e,...r})=>(0,t.jsx)("input",{className:d(o,e),...r}),Textarea:({className:e,rows:r=3,...a})=>(0,t.jsx)("textarea",{rows:r,className:d(o,"min-h-[72px] h-auto py-2",e),...a}),Select:({options:e,className:r,...a})=>{let l=(Array.isArray(e)?e:[]).map(n=>{let s=n&&n.value!==void 0?n.value:n,f=n&&n.label!==void 0?n.label:String(s);return{value:String(s),text:String(f)}});return(0,t.jsx)("select",{className:d(o,r),...a,children:l.map(n=>(0,t.jsx)("option",{value:n.value,children:n.text},n.value))})},Label:({className:e,children:r,...a})=>(0,t.jsx)("label",{className:d(x,e),...a,children:r}),Badge:({variant:e="default",className:r,children:a,...l})=>(0,t.jsx)("span",{className:d("inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold",i[e]||i.default,r),...l,children:a}),Card:h,CardHeader:({className:e,children:r})=>(0,t.jsx)("div",{className:d("flex flex-col gap-1 p-5 pb-2",e),children:r}),CardTitle:({className:e,children:r})=>(0,t.jsx)("div",{className:d("text-lg font-semibold leading-none tracking-tight",e),children:r}),CardDescription:({className:e,children:r})=>(0,t.jsx)("div",{className:d("text-sm text-muted-foreground",e),children:r}),CardContent:({className:e,children:r})=>(0,t.jsx)("div",{className:d("p-5",e),children:r}),Separator:({className:e})=>(0,t.jsx)("hr",{className:d("my-2 border-border",e)}),Alert:({tone:e="info",title:r,children:a,className:l})=>(0,t.jsxs)("div",{role:"alert",className:d("relative w-full rounded-lg border p-4 text-sm",c[e]||c.info,l),children:[r?(0,t.jsx)("div",{className:"mb-1 font-medium",children:r}):null,a?(0,t.jsx)("div",{children:a}):null]}),Table:({columns:e,rows:r,rowKey:a})=>(0,t.jsx)("div",{className:"w-full overflow-auto rounded-lg border",children:(0,t.jsxs)("table",{className:"w-full caption-bottom text-sm",children:[(0,t.jsx)("thead",{children:(0,t.jsx)("tr",{className:"border-b bg-muted/50",children:(e||[]).map(l=>(0,t.jsx)("th",{className:"h-10 px-3 text-left align-middle font-medium text-muted-foreground",children:l.header},l.key))})}),(0,t.jsx)("tbody",{children:(r||[]).map((l,n)=>(0,t.jsx)("tr",{className:"border-b transition-colors hover:bg-muted/50",children:(e||[]).map(s=>(0,t.jsx)("td",{className:"p-3 align-middle",children:typeof s.render=="function"?s.render(l):String(l[s.key]===void 0?"":l[s.key])},s.key))},typeof a=="function"?a(l,n):n))})]})}),Tabs:({items:e,value:r,onChange:a})=>(0,t.jsxs)("div",{className:"flex flex-col gap-3",children:[(0,t.jsx)("div",{className:"flex gap-1 border-b",children:(e||[]).map(l=>(0,t.jsx)("button",{type:"button",onClick:()=>{typeof a=="function"&&a(l.key)},className:d("px-3 py-2 text-sm font-medium",l.key===r?"border-b-2 border-primary text-foreground":"text-muted-foreground hover:text-foreground"),children:l.label},l.key))}),(0,t.jsx)("div",{children:(e||[]).filter(l=>l.key===r).map(l=>(0,t.jsx)("div",{children:l.content},l.key))})]}),Switch:({checked:e,onChange:r,className:a})=>(0,t.jsx)("button",{type:"button",role:"switch","aria-checked":!!e,onClick:()=>{typeof r=="function"&&r(!e)},className:d("relative inline-flex h-5 w-9 items-center rounded-full transition-colors",e?"bg-primary":"bg-input",a),children:(0,t.jsx)("span",{className:d("block size-4 rounded-full bg-background shadow transition-transform",e?"translate-x-4":"translate-x-0.5")})}),Checkbox:({checked:e,onChange:r,className:a,...l})=>(0,t.jsx)("input",{type:"checkbox",checked:!!e,onChange:n=>{typeof r=="function"&&r(n.target.checked)},className:d("size-4 rounded border-input accent-primary",a),...l}),EmptyState:({title:e="\\u8FD8\\u6CA1\\u6709\\u6570\\u636E",hint:r,className:a})=>(0,t.jsxs)("div",{className:d("flex flex-col items-center justify-center gap-1 rounded-lg border border-dashed p-8 text-center",a),children:[(0,t.jsx)("div",{className:"text-sm font-medium text-foreground",children:e}),r?(0,t.jsx)("div",{className:"text-xs text-muted-foreground",children:r}):null]}),Progress:({value:e=0,className:r})=>(0,t.jsx)("div",{className:d("h-2 w-full overflow-hidden rounded-full bg-muted",r),children:(0,t.jsx)("div",{className:"h-full bg-primary transition-all",style:{width:Math.max(0,Math.min(100,Number(e)||0))+"%"}})}),Avatar:({name:e="",className:r})=>(0,t.jsx)("span",{className:d("inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground",r),children:String(e).trim().slice(0,1)||"?"}),Title:({level:e=2,className:r,children:a})=>(0,t.jsx)("h"+(Number(e)>=1&&Number(e)<=6?e:2),{className:d("font-semibold tracking-tight",r),children:a}),Text:({tone:e="default",className:r,children:a})=>(0,t.jsx)("p",{className:d("text-sm leading-7",e==="muted"?"text-muted-foreground":"text-foreground",r),children:a}),Stack:({gap:e=3,className:r,children:a})=>(0,t.jsx)("div",{className:d("flex flex-col",e===1?"gap-1":e===2?"gap-2":e===4?"gap-4":"gap-3",r),children:a}),Row:({gap:e=2,className:r,children:a})=>(0,t.jsx)("div",{className:d("flex flex-row items-center",e===1?"gap-1":e===3?"gap-3":e===4?"gap-4":"gap-2",r),children:a})};module.exports={raw:u};
`,_t=`*, ::before, ::after {
  --tw-border-spacing-x: 0;
  --tw-border-spacing-y: 0;
  --tw-translate-x: 0;
  --tw-translate-y: 0;
  --tw-rotate: 0;
  --tw-skew-x: 0;
  --tw-skew-y: 0;
  --tw-scale-x: 1;
  --tw-scale-y: 1;
  --tw-pan-x:  ;
  --tw-pan-y:  ;
  --tw-pinch-zoom:  ;
  --tw-scroll-snap-strictness: proximity;
  --tw-gradient-from-position:  ;
  --tw-gradient-via-position:  ;
  --tw-gradient-to-position:  ;
  --tw-ordinal:  ;
  --tw-slashed-zero:  ;
  --tw-numeric-figure:  ;
  --tw-numeric-spacing:  ;
  --tw-numeric-fraction:  ;
  --tw-ring-inset:  ;
  --tw-ring-offset-width: 0px;
  --tw-ring-offset-color: #fff;
  --tw-ring-color: rgb(59 130 246 / 0.5);
  --tw-ring-offset-shadow: 0 0 #0000;
  --tw-ring-shadow: 0 0 #0000;
  --tw-shadow: 0 0 #0000;
  --tw-shadow-colored: 0 0 #0000;
  --tw-blur:  ;
  --tw-brightness:  ;
  --tw-contrast:  ;
  --tw-grayscale:  ;
  --tw-hue-rotate:  ;
  --tw-invert:  ;
  --tw-saturate:  ;
  --tw-sepia:  ;
  --tw-drop-shadow:  ;
  --tw-backdrop-blur:  ;
  --tw-backdrop-brightness:  ;
  --tw-backdrop-contrast:  ;
  --tw-backdrop-grayscale:  ;
  --tw-backdrop-hue-rotate:  ;
  --tw-backdrop-invert:  ;
  --tw-backdrop-opacity:  ;
  --tw-backdrop-saturate:  ;
  --tw-backdrop-sepia:  ;
  --tw-contain-size:  ;
  --tw-contain-layout:  ;
  --tw-contain-paint:  ;
  --tw-contain-style:  ;
}

::backdrop {
  --tw-border-spacing-x: 0;
  --tw-border-spacing-y: 0;
  --tw-translate-x: 0;
  --tw-translate-y: 0;
  --tw-rotate: 0;
  --tw-skew-x: 0;
  --tw-skew-y: 0;
  --tw-scale-x: 1;
  --tw-scale-y: 1;
  --tw-pan-x:  ;
  --tw-pan-y:  ;
  --tw-pinch-zoom:  ;
  --tw-scroll-snap-strictness: proximity;
  --tw-gradient-from-position:  ;
  --tw-gradient-via-position:  ;
  --tw-gradient-to-position:  ;
  --tw-ordinal:  ;
  --tw-slashed-zero:  ;
  --tw-numeric-figure:  ;
  --tw-numeric-spacing:  ;
  --tw-numeric-fraction:  ;
  --tw-ring-inset:  ;
  --tw-ring-offset-width: 0px;
  --tw-ring-offset-color: #fff;
  --tw-ring-color: rgb(59 130 246 / 0.5);
  --tw-ring-offset-shadow: 0 0 #0000;
  --tw-ring-shadow: 0 0 #0000;
  --tw-shadow: 0 0 #0000;
  --tw-shadow-colored: 0 0 #0000;
  --tw-blur:  ;
  --tw-brightness:  ;
  --tw-contrast:  ;
  --tw-grayscale:  ;
  --tw-hue-rotate:  ;
  --tw-invert:  ;
  --tw-saturate:  ;
  --tw-sepia:  ;
  --tw-drop-shadow:  ;
  --tw-backdrop-blur:  ;
  --tw-backdrop-brightness:  ;
  --tw-backdrop-contrast:  ;
  --tw-backdrop-grayscale:  ;
  --tw-backdrop-hue-rotate:  ;
  --tw-backdrop-invert:  ;
  --tw-backdrop-opacity:  ;
  --tw-backdrop-saturate:  ;
  --tw-backdrop-sepia:  ;
  --tw-contain-size:  ;
  --tw-contain-layout:  ;
  --tw-contain-paint:  ;
  --tw-contain-style:  ;
}/*
! tailwindcss v3.4.19 | MIT License | https://tailwindcss.com
*//*
1. Prevent padding and border from affecting element width. (https://github.com/mozdevs/cssremedy/issues/4)
2. Allow adding a border to an element by just adding a border-width. (https://github.com/tailwindcss/tailwindcss/pull/116)
*/

*,
::before,
::after {
  box-sizing: border-box; /* 1 */
  border-width: 0; /* 2 */
  border-style: solid; /* 2 */
  border-color: #e5e7eb; /* 2 */
}

::before,
::after {
  --tw-content: '';
}

/*
1. Use a consistent sensible line-height in all browsers.
2. Prevent adjustments of font size after orientation changes in iOS.
3. Use a more readable tab size.
4. Use the user's configured \`sans\` font-family by default.
5. Use the user's configured \`sans\` font-feature-settings by default.
6. Use the user's configured \`sans\` font-variation-settings by default.
7. Disable tap highlights on iOS
*/

html,
:host {
  line-height: 1.5; /* 1 */
  -webkit-text-size-adjust: 100%; /* 2 */
  -moz-tab-size: 4; /* 3 */
  tab-size: 4; /* 3 */
  font-family: ui-sans-serif, system-ui, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji"; /* 4 */
  font-feature-settings: normal; /* 5 */
  font-variation-settings: normal; /* 6 */
  -webkit-tap-highlight-color: transparent; /* 7 */
}

/*
1. Remove the margin in all browsers.
2. Inherit line-height from \`html\` so users can set them as a class directly on the \`html\` element.
*/

body {
  margin: 0; /* 1 */
  line-height: inherit; /* 2 */
}

/*
1. Add the correct height in Firefox.
2. Correct the inheritance of border color in Firefox. (https://bugzilla.mozilla.org/show_bug.cgi?id=190655)
3. Ensure horizontal rules are visible by default.
*/

hr {
  height: 0; /* 1 */
  color: inherit; /* 2 */
  border-top-width: 1px; /* 3 */
}

/*
Add the correct text decoration in Chrome, Edge, and Safari.
*/

abbr:where([title]) {
  text-decoration: underline dotted;
}

/*
Remove the default font size and weight for headings.
*/

h1,
h2,
h3,
h4,
h5,
h6 {
  font-size: inherit;
  font-weight: inherit;
}

/*
Reset links to optimize for opt-in styling instead of opt-out.
*/

a {
  color: inherit;
  text-decoration: inherit;
}

/*
Add the correct font weight in Edge and Safari.
*/

b,
strong {
  font-weight: bolder;
}

/*
1. Use the user's configured \`mono\` font-family by default.
2. Use the user's configured \`mono\` font-feature-settings by default.
3. Use the user's configured \`mono\` font-variation-settings by default.
4. Correct the odd \`em\` font sizing in all browsers.
*/

code,
kbd,
samp,
pre {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace; /* 1 */
  font-feature-settings: normal; /* 2 */
  font-variation-settings: normal; /* 3 */
  font-size: 1em; /* 4 */
}

/*
Add the correct font size in all browsers.
*/

small {
  font-size: 80%;
}

/*
Prevent \`sub\` and \`sup\` elements from affecting the line height in all browsers.
*/

sub,
sup {
  font-size: 75%;
  line-height: 0;
  position: relative;
  vertical-align: baseline;
}

sub {
  bottom: -0.25em;
}

sup {
  top: -0.5em;
}

/*
1. Remove text indentation from table contents in Chrome and Safari. (https://bugs.chromium.org/p/chromium/issues/detail?id=999088, https://bugs.webkit.org/show_bug.cgi?id=201297)
2. Correct table border color inheritance in all Chrome and Safari. (https://bugs.chromium.org/p/chromium/issues/detail?id=935729, https://bugs.webkit.org/show_bug.cgi?id=195016)
3. Remove gaps between table borders by default.
*/

table {
  text-indent: 0; /* 1 */
  border-color: inherit; /* 2 */
  border-collapse: collapse; /* 3 */
}

/*
1. Change the font styles in all browsers.
2. Remove the margin in Firefox and Safari.
3. Remove default padding in all browsers.
*/

button,
input,
optgroup,
select,
textarea {
  font-family: inherit; /* 1 */
  font-feature-settings: inherit; /* 1 */
  font-variation-settings: inherit; /* 1 */
  font-size: 100%; /* 1 */
  font-weight: inherit; /* 1 */
  line-height: inherit; /* 1 */
  letter-spacing: inherit; /* 1 */
  color: inherit; /* 1 */
  margin: 0; /* 2 */
  padding: 0; /* 3 */
}

/*
Remove the inheritance of text transform in Edge and Firefox.
*/

button,
select {
  text-transform: none;
}

/*
1. Correct the inability to style clickable types in iOS and Safari.
2. Remove default button styles.
*/

button,
input:where([type='button']),
input:where([type='reset']),
input:where([type='submit']) {
  -webkit-appearance: button; /* 1 */
  background-color: transparent; /* 2 */
  background-image: none; /* 2 */
}

/*
Use the modern Firefox focus style for all focusable elements.
*/

:-moz-focusring {
  outline: auto;
}

/*
Remove the additional \`:invalid\` styles in Firefox. (https://github.com/mozilla/gecko-dev/blob/2f9eacd9d3d995c937b4251a5557d95d494c9be1/layout/style/res/forms.css#L728-L737)
*/

:-moz-ui-invalid {
  box-shadow: none;
}

/*
Add the correct vertical alignment in Chrome and Firefox.
*/

progress {
  vertical-align: baseline;
}

/*
Correct the cursor style of increment and decrement buttons in Safari.
*/

::-webkit-inner-spin-button,
::-webkit-outer-spin-button {
  height: auto;
}

/*
1. Correct the odd appearance in Chrome and Safari.
2. Correct the outline style in Safari.
*/

[type='search'] {
  -webkit-appearance: textfield; /* 1 */
  outline-offset: -2px; /* 2 */
}

/*
Remove the inner padding in Chrome and Safari on macOS.
*/

::-webkit-search-decoration {
  -webkit-appearance: none;
}

/*
1. Correct the inability to style clickable types in iOS and Safari.
2. Change font properties to \`inherit\` in Safari.
*/

::-webkit-file-upload-button {
  -webkit-appearance: button; /* 1 */
  font: inherit; /* 2 */
}

/*
Add the correct display in Chrome and Safari.
*/

summary {
  display: list-item;
}

/*
Removes the default spacing and border for appropriate elements.
*/

blockquote,
dl,
dd,
h1,
h2,
h3,
h4,
h5,
h6,
hr,
figure,
p,
pre {
  margin: 0;
}

fieldset {
  margin: 0;
  padding: 0;
}

legend {
  padding: 0;
}

ol,
ul,
menu {
  list-style: none;
  margin: 0;
  padding: 0;
}

/*
Reset default styling for dialogs.
*/
dialog {
  padding: 0;
}

/*
Prevent resizing textareas horizontally by default.
*/

textarea {
  resize: vertical;
}

/*
1. Reset the default placeholder opacity in Firefox. (https://github.com/tailwindlabs/tailwindcss/issues/3300)
2. Set the default placeholder color to the user's configured gray 400 color.
*/

input::placeholder,
textarea::placeholder {
  opacity: 1; /* 1 */
  color: #9ca3af; /* 2 */
}

/*
Set the default cursor for buttons.
*/

button,
[role="button"] {
  cursor: pointer;
}

/*
Make sure disabled buttons don't get the pointer cursor.
*/
:disabled {
  cursor: default;
}

/*
1. Make replaced elements \`display: block\` by default. (https://github.com/mozdevs/cssremedy/issues/14)
2. Add \`vertical-align: middle\` to align replaced elements more sensibly by default. (https://github.com/jensimmons/cssremedy/issues/14#issuecomment-634934210)
   This can trigger a poorly considered lint error in some tools but is included by design.
*/

img,
svg,
video,
canvas,
audio,
iframe,
embed,
object {
  display: block; /* 1 */
  vertical-align: middle; /* 2 */
}

/*
Constrain images and videos to the parent width and preserve their intrinsic aspect ratio. (https://github.com/mozdevs/cssremedy/issues/14)
*/

img,
video {
  max-width: 100%;
  height: auto;
}

/* Make elements with the HTML hidden attribute stay hidden by default */
[hidden]:where(:not([hidden="until-found"])) {
  display: none;
}
	:root {
		--background: 0 0% 100%;
		--foreground: 240 10% 3.9%;
		--card: 0 0% 100%;
		--card-foreground: 240 10% 3.9%;
		--primary: 240 5.9% 10%;
		--primary-foreground: 0 0% 98%;
		--secondary: 240 4.8% 95.9%;
		--secondary-foreground: 240 5.9% 10%;
		--muted: 240 4.8% 95.9%;
		--muted-foreground: 240 3.8% 46.1%;
		--accent: 240 4.8% 95.9%;
		--accent-foreground: 240 5.9% 10%;
		--destructive: 0 84.2% 60.2%;
		--destructive-foreground: 0 0% 98%;
		--border: 240 5.9% 90%;
		--input: 240 5.9% 90%;
		--ring: 240 10% 3.9%;
		--radius: 0.5rem;
	}
	* {
  border-color: hsl(var(--border));
}
	body {
  background-color: hsl(var(--background));
  color: hsl(var(--foreground)); font-family: "Inter", "Noto Sans SC", system-ui, -apple-system, sans-serif;
}
.relative {
  position: relative;
}
.mx-auto {
  margin-left: auto;
  margin-right: auto;
}
.my-2 {
  margin-top: 0.5rem;
  margin-bottom: 0.5rem;
}
.mb-1 {
  margin-bottom: 0.25rem;
}
.mt-1 {
  margin-top: 0.25rem;
}
.block {
  display: block;
}
.inline-block {
  display: inline-block;
}
.flex {
  display: flex;
}
.inline-flex {
  display: inline-flex;
}
.table {
  display: table;
}
.grid {
  display: grid;
}
.size-4 {
  width: 1rem;
  height: 1rem;
}
.size-8 {
  width: 2rem;
  height: 2rem;
}
.h-10 {
  height: 2.5rem;
}
.h-12 {
  height: 3rem;
}
.h-2 {
  height: 0.5rem;
}
.h-2\\.5 {
  height: 0.625rem;
}
.h-4 {
  height: 1rem;
}
.h-5 {
  height: 1.25rem;
}
.h-9 {
  height: 2.25rem;
}
.h-auto {
  height: auto;
}
.h-full {
  height: 100%;
}
.h-px {
  height: 1px;
}
.min-h-\\[72px\\] {
  min-height: 72px;
}
.min-h-full {
  min-height: 100%;
}
.w-16 {
  width: 4rem;
}
.w-4 {
  width: 1rem;
}
.w-48 {
  width: 12rem;
}
.w-9 {
  width: 2.25rem;
}
.w-full {
  width: 100%;
}
.max-w-lg {
  max-width: 32rem;
}
.shrink-0 {
  flex-shrink: 0;
}
.caption-bottom {
  caption-side: bottom;
}
.translate-x-0 {
  --tw-translate-x: 0px;
  transform: translate(var(--tw-translate-x), var(--tw-translate-y)) rotate(var(--tw-rotate)) skewX(var(--tw-skew-x)) skewY(var(--tw-skew-y)) scaleX(var(--tw-scale-x)) scaleY(var(--tw-scale-y));
}
.translate-x-0\\.5 {
  --tw-translate-x: 0.125rem;
  transform: translate(var(--tw-translate-x), var(--tw-translate-y)) rotate(var(--tw-rotate)) skewX(var(--tw-skew-x)) skewY(var(--tw-skew-y)) scaleX(var(--tw-scale-x)) scaleY(var(--tw-scale-y));
}
.translate-x-4 {
  --tw-translate-x: 1rem;
  transform: translate(var(--tw-translate-x), var(--tw-translate-y)) rotate(var(--tw-rotate)) skewX(var(--tw-skew-x)) skewY(var(--tw-skew-y)) scaleX(var(--tw-scale-x)) scaleY(var(--tw-scale-y));
}
.grid-cols-2 {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.flex-row {
  flex-direction: row;
}
.flex-col {
  flex-direction: column;
}
.items-center {
  align-items: center;
}
.justify-end {
  justify-content: flex-end;
}
.justify-center {
  justify-content: center;
}
.justify-between {
  justify-content: space-between;
}
.gap-1 {
  gap: 0.25rem;
}
.gap-1\\.5 {
  gap: 0.375rem;
}
.gap-2 {
  gap: 0.5rem;
}
.gap-3 {
  gap: 0.75rem;
}
.gap-4 {
  gap: 1rem;
}
.gap-6 {
  gap: 1.5rem;
}
.space-y-1\\.5 > :not([hidden]) ~ :not([hidden]) {
  --tw-space-y-reverse: 0;
  margin-top: calc(0.375rem * calc(1 - var(--tw-space-y-reverse)));
  margin-bottom: calc(0.375rem * var(--tw-space-y-reverse));
}
.overflow-auto {
  overflow: auto;
}
.overflow-hidden {
  overflow: hidden;
}
.whitespace-nowrap {
  white-space: nowrap;
}
.rounded {
  border-radius: 0.25rem;
}
.rounded-full {
  border-radius: 9999px;
}
.rounded-lg {
  border-radius: var(--radius);
}
.rounded-md {
  border-radius: calc(var(--radius) - 2px);
}
.rounded-sm {
  border-radius: calc(var(--radius) - 4px);
}
.rounded-xl {
  border-radius: 0.75rem;
}
.border {
  border-width: 1px;
}
.border-2 {
  border-width: 2px;
}
.border-b {
  border-bottom-width: 1px;
}
.border-b-2 {
  border-bottom-width: 2px;
}
.border-r {
  border-right-width: 1px;
}
.border-dashed {
  border-style: dashed;
}
.border-amber-500\\/50 {
  border-color: rgb(245 158 11 / 0.5);
}
.border-border {
  border-color: hsl(var(--border));
}
.border-destructive\\/50 {
  border-color: hsl(var(--destructive) / 0.5);
}
.border-emerald-500\\/50 {
  border-color: rgb(16 185 129 / 0.5);
}
.border-input {
  border-color: hsl(var(--input));
}
.border-primary {
  border-color: hsl(var(--primary));
}
.border-transparent {
  border-color: transparent;
}
.bg-accent {
  background-color: hsl(var(--accent));
}
.bg-amber-50 {
  --tw-bg-opacity: 1;
  background-color: rgb(255 251 235 / var(--tw-bg-opacity, 1));
}
.bg-background {
  background-color: hsl(var(--background));
}
.bg-border {
  background-color: hsl(var(--border));
}
.bg-card {
  background-color: hsl(var(--card));
}
.bg-destructive {
  background-color: hsl(var(--destructive));
}
.bg-emerald-50 {
  --tw-bg-opacity: 1;
  background-color: rgb(236 253 245 / var(--tw-bg-opacity, 1));
}
.bg-input {
  background-color: hsl(var(--input));
}
.bg-muted {
  background-color: hsl(var(--muted));
}
.bg-muted\\/40 {
  background-color: hsl(var(--muted) / 0.4);
}
.bg-muted\\/50 {
  background-color: hsl(var(--muted) / 0.5);
}
.bg-primary {
  background-color: hsl(var(--primary));
}
.bg-red-50 {
  --tw-bg-opacity: 1;
  background-color: rgb(254 242 242 / var(--tw-bg-opacity, 1));
}
.bg-secondary {
  background-color: hsl(var(--secondary));
}
.bg-transparent {
  background-color: transparent;
}
.p-1 {
  padding: 0.25rem;
}
.p-2 {
  padding: 0.5rem;
}
.p-3 {
  padding: 0.75rem;
}
.p-4 {
  padding: 1rem;
}
.p-5 {
  padding: 1.25rem;
}
.p-6 {
  padding: 1.5rem;
}
.p-8 {
  padding: 2rem;
}
.px-2\\.5 {
  padding-left: 0.625rem;
  padding-right: 0.625rem;
}
.px-3 {
  padding-left: 0.75rem;
  padding-right: 0.75rem;
}
.px-4 {
  padding-left: 1rem;
  padding-right: 1rem;
}
.py-0\\.5 {
  padding-top: 0.125rem;
  padding-bottom: 0.125rem;
}
.py-1 {
  padding-top: 0.25rem;
  padding-bottom: 0.25rem;
}
.py-2 {
  padding-top: 0.5rem;
  padding-bottom: 0.5rem;
}
.py-3 {
  padding-top: 0.75rem;
  padding-bottom: 0.75rem;
}
.py-6 {
  padding-top: 1.5rem;
  padding-bottom: 1.5rem;
}
.pb-2 {
  padding-bottom: 0.5rem;
}
.pt-0 {
  padding-top: 0px;
}
.text-left {
  text-align: left;
}
.text-center {
  text-align: center;
}
.align-middle {
  vertical-align: middle;
}
.text-2xl {
  font-size: 1.5rem;
  line-height: 2rem;
}
.text-3xl {
  font-size: 1.875rem;
  line-height: 2.25rem;
}
.text-\\[10px\\] {
  font-size: 10px;
}
.text-base {
  font-size: 1rem;
  line-height: 1.5rem;
}
.text-lg {
  font-size: 1.125rem;
  line-height: 1.75rem;
}
.text-sm {
  font-size: 0.875rem;
  line-height: 1.25rem;
}
.text-xs {
  font-size: 0.75rem;
  line-height: 1rem;
}
.font-bold {
  font-weight: 700;
}
.font-medium {
  font-weight: 500;
}
.font-semibold {
  font-weight: 600;
}
.leading-7 {
  line-height: 1.75rem;
}
.leading-none {
  line-height: 1;
}
.tracking-tight {
  letter-spacing: -0.025em;
}
.text-accent-foreground {
  color: hsl(var(--accent-foreground));
}
.text-amber-800 {
  --tw-text-opacity: 1;
  color: rgb(146 64 14 / var(--tw-text-opacity, 1));
}
.text-card-foreground {
  color: hsl(var(--card-foreground));
}
.text-destructive {
  color: hsl(var(--destructive));
}
.text-destructive-foreground {
  color: hsl(var(--destructive-foreground));
}
.text-emerald-700 {
  --tw-text-opacity: 1;
  color: rgb(4 120 87 / var(--tw-text-opacity, 1));
}
.text-foreground {
  color: hsl(var(--foreground));
}
.text-muted-foreground {
  color: hsl(var(--muted-foreground));
}
.text-primary-foreground {
  color: hsl(var(--primary-foreground));
}
.text-secondary-foreground {
  color: hsl(var(--secondary-foreground));
}
.antialiased {
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}
.accent-primary {
  accent-color: hsl(var(--primary));
}
.opacity-90 {
  opacity: 0.9;
}
.shadow {
  --tw-shadow: 0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1);
  --tw-shadow-colored: 0 1px 3px 0 var(--tw-shadow-color), 0 1px 2px -1px var(--tw-shadow-color);
  box-shadow: var(--tw-ring-offset-shadow, 0 0 #0000), var(--tw-ring-shadow, 0 0 #0000), var(--tw-shadow);
}
.shadow-lg {
  --tw-shadow: 0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1);
  --tw-shadow-colored: 0 10px 15px -3px var(--tw-shadow-color), 0 4px 6px -4px var(--tw-shadow-color);
  box-shadow: var(--tw-ring-offset-shadow, 0 0 #0000), var(--tw-ring-shadow, 0 0 #0000), var(--tw-shadow);
}
.shadow-sm {
  --tw-shadow: 0 1px 2px 0 rgb(0 0 0 / 0.05);
  --tw-shadow-colored: 0 1px 2px 0 var(--tw-shadow-color);
  box-shadow: var(--tw-ring-offset-shadow, 0 0 #0000), var(--tw-ring-shadow, 0 0 #0000), var(--tw-shadow);
}
.outline {
  outline-style: solid;
}
.filter {
  filter: var(--tw-blur) var(--tw-brightness) var(--tw-contrast) var(--tw-grayscale) var(--tw-hue-rotate) var(--tw-invert) var(--tw-saturate) var(--tw-sepia) var(--tw-drop-shadow);
}
.transition-all {
  transition-property: all;
  transition-timing-function: cubic-bezier(0.4, 0, 0.2, 1);
  transition-duration: 150ms;
}
.transition-colors {
  transition-property: color, background-color, border-color, text-decoration-color, fill, stroke;
  transition-timing-function: cubic-bezier(0.4, 0, 0.2, 1);
  transition-duration: 150ms;
}
.transition-transform {
  transition-property: transform;
  transition-timing-function: cubic-bezier(0.4, 0, 0.2, 1);
  transition-duration: 150ms;
}

/* shadcn/ui \xB7 new-york \xB7 zinc\uFF08\u6D45\u8272\uFF09\u3002\u53EA\u5728\u539F\u578B iframe \u91CC\u751F\u6548\uFF0C\u4E0D\u4F1A\u6C61\u67D3 DSH \u9875\u9762\u3002 */

.placeholder\\:text-muted-foreground::placeholder {
  color: hsl(var(--muted-foreground));
}

.last\\:border-0:last-child {
  border-width: 0px;
}

.hover\\:bg-accent:hover {
  background-color: hsl(var(--accent));
}

.hover\\:bg-destructive\\/90:hover {
  background-color: hsl(var(--destructive) / 0.9);
}

.hover\\:bg-muted\\/50:hover {
  background-color: hsl(var(--muted) / 0.5);
}

.hover\\:bg-primary\\/90:hover {
  background-color: hsl(var(--primary) / 0.9);
}

.hover\\:bg-secondary\\/80:hover {
  background-color: hsl(var(--secondary) / 0.8);
}

.hover\\:text-accent-foreground:hover {
  color: hsl(var(--accent-foreground));
}

.hover\\:text-foreground:hover {
  color: hsl(var(--foreground));
}

.focus-visible\\:outline-none:focus-visible {
  outline: 2px solid transparent;
  outline-offset: 2px;
}

.focus-visible\\:ring-1:focus-visible {
  --tw-ring-offset-shadow: var(--tw-ring-inset) 0 0 0 var(--tw-ring-offset-width) var(--tw-ring-offset-color);
  --tw-ring-shadow: var(--tw-ring-inset) 0 0 0 calc(1px + var(--tw-ring-offset-width)) var(--tw-ring-color);
  box-shadow: var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow, 0 0 #0000);
}

.focus-visible\\:ring-ring:focus-visible {
  --tw-ring-color: hsl(var(--ring));
}
`,jt='(()=>{function be(e,t){return e[13]=1,e[14]=t>>8,e[15]=t&255,e[16]=t>>8,e[17]=t&255,e}var ee=112,te=72,re=89,ne=115,M;function Se(){let e=new Int32Array(256);for(let t=0;t<256;t++){let r=t;for(let n=0;n<8;n++)r=r&1?3988292384^r>>>1:r>>>1;e[t]=r}return e}function Ee(e){let t=-1;M||(M=Se());for(let r=0;r<e.length;r++)t=M[(t^e[r])&255]^t>>>8;return t^-1}function Ce(e){let t=e.length-1;for(let r=t;r>=4;r--)if(e[r-4]===9&&e[r-3]===ee&&e[r-2]===te&&e[r-1]===re&&e[r]===ne)return r-3;return 0}function ve(e,t,r=!1){let n=new Uint8Array(13);t*=39.3701,n[0]=ee,n[1]=te,n[2]=re,n[3]=ne,n[4]=t>>>24,n[5]=t>>>16,n[6]=t>>>8,n[7]=t&255,n[8]=n[4],n[9]=n[5],n[10]=n[6],n[11]=n[7],n[12]=1;let s=Ee(n),a=new Uint8Array(4);if(a[0]=s>>>24,a[1]=s>>>16,a[2]=s>>>8,a[3]=s&255,r){let i=Ce(e);return e.set(n,i),e.set(a,i+13),e}else{let i=new Uint8Array(4);i[0]=0,i[1]=0,i[2]=0,i[3]=9;let o=new Uint8Array(54);return o.set(e,0),o.set(i,33),o.set(n,37),o.set(a,50),o}}var Te="AAlwSFlz",Ae="AAAJcEhZ",Ne="AAAACXBI";function Ie(e){let t=e.indexOf(Te);return t===-1&&(t=e.indexOf(Ae)),t===-1&&(t=e.indexOf(Ne)),t}var oe="[modern-screenshot]",T=typeof window!="undefined",ke=T&&"Worker"in window,Re=T&&"atob"in window,xe=T&&"btoa"in window,Z,O=T?(Z=window.navigator)==null?void 0:Z.userAgent:"",ae=O.includes("Chrome"),_=O.includes("AppleWebKit")&&!ae,q=O.includes("Firefox"),De=e=>e&&"__CONTEXT__"in e,Pe=e=>e.constructor.name==="CSSFontFaceRule",_e=e=>e.constructor.name==="CSSImportRule",v=e=>e.nodeType===1,P=e=>typeof e.className=="object",se=e=>e.tagName==="image",Ue=e=>e.tagName==="use",R=e=>v(e)&&typeof e.style!="undefined"&&!P(e),Fe=e=>e.nodeType===8,$e=e=>e.nodeType===3,k=e=>e.tagName==="IMG",U=e=>e.tagName==="VIDEO",Be=e=>e.tagName==="CANVAS",Me=e=>e.tagName==="TEXTAREA",Le=e=>e.tagName==="INPUT",Oe=e=>e.tagName==="STYLE",qe=e=>e.tagName==="SCRIPT",je=e=>e.tagName==="SELECT",We=e=>e.tagName==="SLOT",Ve=e=>e.tagName==="IFRAME",He=(...e)=>console.warn(oe,...e);function ze(e){var r;let t=(r=e==null?void 0:e.createElement)==null?void 0:r.call(e,"canvas");return t&&(t.height=t.width=1),!!t&&"toDataURL"in t&&!!t.toDataURL("image/webp").includes("image/webp")}var L=e=>e.startsWith("data:");function ie(e,t){if(e.match(/^[a-z]+:\\/\\//i))return e;if(T&&e.match(/^\\/\\//))return window.location.protocol+e;if(e.match(/^[a-z]+:/i)||!T)return e;let r=F().implementation.createHTMLDocument(),n=r.createElement("base"),s=r.createElement("a");return r.head.appendChild(n),r.body.appendChild(s),t&&(n.href=t),s.href=e,s.href}function F(e){var t;return(t=e&&v(e)?e==null?void 0:e.ownerDocument:e)!=null?t:window.document}var $="http://www.w3.org/2000/svg";function Xe(e,t,r){let n=F(r).createElementNS($,"svg");return n.setAttributeNS(null,"width",e.toString()),n.setAttributeNS(null,"height",t.toString()),n.setAttributeNS(null,"viewBox",`0 0 ${e} ${t}`),n}function Ge(e,t){let r=new XMLSerializer().serializeToString(e);return t&&(r=r.replace(/[\\u0000-\\u0008\\v\\f\\u000E-\\u001F\\uD800-\\uDFFF\\uFFFE\\uFFFF]/gu,"")),`data:image/svg+xml;charset=utf-8,${encodeURIComponent(r)}`}function Ye(e,t){return new Promise((r,n)=>{let s=new FileReader;s.onload=()=>r(s.result),s.onerror=()=>n(s.error),s.onabort=()=>n(new Error(`Failed read blob to ${t}`)),t==="dataUrl"?s.readAsDataURL(e):t==="arrayBuffer"&&s.readAsArrayBuffer(e)})}var Je=e=>Ye(e,"dataUrl");function I(e,t){let r=F(t).createElement("img");return r.decoding="sync",r.loading="eager",r.src=e,r}function x(e,t){return new Promise(r=>{let{timeout:n,ownerDocument:s,onError:a,onWarn:i}=t!=null?t:{},o=typeof e=="string"?I(e,F(s)):e,c=null,u=null;function l(){r(o),c&&clearTimeout(c),u==null||u()}if(n&&(c=setTimeout(l,n)),U(o)){let g=o.currentSrc||o.src;if(!g)return o.poster?x(o.poster,t).then(r):l();if(o.readyState>=2)return l();let f=l,d=p=>{i==null||i("Failed video load",g,p),a==null||a(p),l()};u=()=>{o.removeEventListener("loadeddata",f),o.removeEventListener("error",d)},o.addEventListener("loadeddata",f,{once:!0}),o.addEventListener("error",d,{once:!0})}else{let g=se(o)?o.href.baseVal:o.currentSrc||o.src;if(!g)return l();let f=async()=>{if(k(o)&&"decode"in o)try{await o.decode()}catch(p){i==null||i("Failed to decode image, trying to render anyway",o.dataset.originalSrc||g,p)}l()},d=p=>{i==null||i("Failed image load",o.dataset.originalSrc||g,p),l()};if(k(o)&&o.complete)return f();u=()=>{o.removeEventListener("load",f),o.removeEventListener("error",d)},o.addEventListener("load",f,{once:!0}),o.addEventListener("error",d,{once:!0})}})}async function Ke(e,t){R(e)&&(k(e)||U(e)?await x(e,t):await Promise.all(["img","video"].flatMap(r=>Array.from(e.querySelectorAll(r)).map(n=>x(n,t)))))}var le=(function(){let t=0,r=()=>`0000${(Math.random()*36**4<<0).toString(36)}`.slice(-4);return()=>(t+=1,`u${r()}${t}`)})();function ce(e){return e==null?void 0:e.split(",").map(t=>t.trim().replace(/"|\'/g,"").toLowerCase()).filter(Boolean)}var X=0;function Qe(e){let t=`${oe}[#${X}]`;return X++,{time:r=>e&&console.time(`${t} ${r}`),timeEnd:r=>e&&console.timeEnd(`${t} ${r}`),warn:(...r)=>e&&He(...r)}}function Ze(e){return{cache:e?"no-cache":"force-cache"}}async function B(e,t){return De(e)?e:j(e,{...t,autoDestruct:!0})}async function j(e,t){var d,p,m,w,y;let{scale:r=1,workerUrl:n,workerNumber:s=1}=t||{},a=!!(t!=null&&t.debug),i=(d=t==null?void 0:t.features)!=null?d:!0,o=(p=e.ownerDocument)!=null?p:T?window.document:void 0,c=(w=(m=e.ownerDocument)==null?void 0:m.defaultView)!=null?w:T?window:void 0,u=new Map,l={width:0,height:0,quality:1,type:"image/png",scale:r,backgroundColor:null,style:null,filter:null,maximumCanvasSize:0,timeout:3e4,progress:null,debug:a,fetch:{requestInit:Ze((y=t==null?void 0:t.fetch)==null?void 0:y.bypassingCache),placeholderImage:"data:image/png;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",bypassingCache:!1,...t==null?void 0:t.fetch},fetchFn:null,font:{},drawImageInterval:100,workerUrl:null,workerNumber:s,onCloneNode:null,onEmbedNode:null,onCreateForeignObjectSvg:null,includeStyleProperties:null,autoDestruct:!1,...t,__CONTEXT__:!0,log:Qe(a),node:e,ownerDocument:o,ownerWindow:c,dpi:r===1?null:96*r,svgStyleElement:ue(o),svgDefsElement:o==null?void 0:o.createElementNS($,"defs"),svgStyles:new Map,defaultComputedStyles:new Map,workers:[...Array.from({length:ke&&n&&s?s:0})].map(()=>{try{let h=new Worker(n);return h.onmessage=async b=>{var C,A,N,z;let{url:S,result:E}=b.data;E?(A=(C=u.get(S))==null?void 0:C.resolve)==null||A.call(C,E):(z=(N=u.get(S))==null?void 0:N.reject)==null||z.call(N,new Error(`Error receiving message from worker: ${S}`))},h.onmessageerror=b=>{var E,C;let{url:S}=b.data;(C=(E=u.get(S))==null?void 0:E.reject)==null||C.call(E,new Error(`Error receiving message from worker: ${S}`))},h}catch(h){return l.log.warn("Failed to new Worker",h),null}}).filter(Boolean),fontFamilies:new Map,fontCssTexts:new Map,acceptOfImage:`${[ze(o)&&"image/webp","image/svg+xml","image/*","*/*"].filter(Boolean).join(",")};q=0.8`,requests:u,drawImageCount:0,tasks:[],features:i,isEnable:h=>{var b,S;return h==="restoreScrollPosition"?typeof i=="boolean"?!1:(b=i[h])!=null?b:!1:typeof i=="boolean"?i:(S=i[h])!=null?S:!0}};l.log.time("wait until load"),await Ke(e,{timeout:l.timeout,onWarn:l.log.warn}),l.log.timeEnd("wait until load");let{width:g,height:f}=et(e,l);return l.width=g,l.height=f,l}function ue(e){if(!e)return;let t=e.createElement("style"),r=t.ownerDocument.createTextNode(`\n.______background-clip--text {\n  background-clip: text;\n  -webkit-background-clip: text;\n}\n`);return t.appendChild(r),t}function et(e,t){let{width:r,height:n}=t;if(v(e)&&(!r||!n)){let s=e.getBoundingClientRect();r=r||s.width||Number(e.getAttribute("width"))||0,n=n||s.height||Number(e.getAttribute("height"))||0}return{width:r,height:n}}async function tt(e,t){let{log:r,timeout:n,drawImageCount:s,drawImageInterval:a}=t;r.time("image to canvas");let i=await x(e,{timeout:n,onWarn:t.log.warn}),{canvas:o,context2d:c}=rt(e.ownerDocument,t),u=()=>{try{c==null||c.drawImage(i,0,0,o.width,o.height)}catch(l){t.log.warn("Failed to drawImage",l)}};if(u(),t.isEnable("fixSvgXmlDecode"))for(let l=0;l<s;l++)await new Promise(g=>{setTimeout(()=>{u(),g()},l+a)});return t.drawImageCount=0,r.timeEnd("image to canvas"),o}function rt(e,t){let{width:r,height:n,scale:s,backgroundColor:a,maximumCanvasSize:i}=t,o=e.createElement("canvas");o.width=Math.floor(r*s),o.height=Math.floor(n*s),o.style.width=`${r}px`,o.style.height=`${n}px`,i&&(o.width>i||o.height>i)&&(o.width>i&&o.height>i?o.width>o.height?(o.height*=i/o.width,o.width=i):(o.width*=i/o.height,o.height=i):o.width>i?(o.height*=i/o.width,o.width=i):(o.width*=i/o.height,o.height=i));let c=o.getContext("2d");return c&&a&&(c.fillStyle=a,c.fillRect(0,0,o.width,o.height)),{canvas:o,context2d:c}}function fe(e,t){if(e.ownerDocument)try{let a=e.toDataURL();if(a!=="data:,")return I(a,e.ownerDocument)}catch(a){t.log.warn("Failed to clone canvas",a)}let r=e.cloneNode(!1),n=e.getContext("2d"),s=r.getContext("2d");try{return n&&s&&s.putImageData(n.getImageData(0,0,e.width,e.height),0,0),r}catch(a){t.log.warn("Failed to clone canvas",a)}return r}function nt(e,t){var r;try{if((r=e==null?void 0:e.contentDocument)!=null&&r.body)return W(e.contentDocument.body,t)}catch(n){t.log.warn("Failed to clone iframe",n)}return e.cloneNode(!1)}function ot(e){let t=e.cloneNode(!1);return e.currentSrc&&e.currentSrc!==e.src&&(t.src=e.currentSrc,t.srcset=""),t.loading==="lazy"&&(t.loading="eager"),t}async function at(e,t){if(e.ownerDocument&&!e.currentSrc&&e.poster)return I(e.poster,e.ownerDocument);let r=e.cloneNode(!1);r.crossOrigin="anonymous",e.currentSrc&&e.currentSrc!==e.src&&(r.src=e.currentSrc);let n=r.ownerDocument;if(n){let s=!0;if(await x(r,{onError:()=>s=!1,onWarn:t.log.warn}),!s)return e.poster?I(e.poster,e.ownerDocument):r;r.currentTime=e.currentTime,await new Promise(i=>{r.addEventListener("seeked",i,{once:!0})});let a=n.createElement("canvas");a.width=e.offsetWidth,a.height=e.offsetHeight;try{let i=a.getContext("2d");i&&i.drawImage(r,0,0,a.width,a.height)}catch(i){return t.log.warn("Failed to clone video",i),e.poster?I(e.poster,e.ownerDocument):r}return fe(a,t)}return r}function st(e,t){return Be(e)?fe(e,t):Ve(e)?nt(e,t):k(e)?ot(e):U(e)?at(e,t):e.cloneNode(!1)}function it(e){var r;let t=e.sandbox;if(!t){let{ownerDocument:n}=e;try{n&&(t=n.createElement("iframe"),t.id=`__SANDBOX__-${le()}`,t.width="0",t.height="0",t.style.visibility="hidden",t.style.position="fixed",n.body.appendChild(t),(r=t.contentWindow)==null||r.document.write(\'<!DOCTYPE html><meta charset="UTF-8"><title></title><body>\'),e.sandbox=t)}catch(s){e.log.warn("Failed to getSandBox",s)}}return t}var lt=["width","height","-webkit-text-fill-color"],ct=["stroke","fill"];function ge(e,t,r){let{defaultComputedStyles:n}=r,s=e.nodeName.toLowerCase(),a=P(e)&&s!=="svg",i=a?ct.map(m=>[m,e.getAttribute(m)]).filter(([,m])=>m!==null):[],o=[a&&"svg",s,i.map((m,w)=>`${m}=${w}`).join(","),t].filter(Boolean).join(":");if(n.has(o))return n.get(o);let c=it(r),u=c==null?void 0:c.contentWindow;if(!u)return new Map;let l=u==null?void 0:u.document,g,f;a?(g=l.createElementNS($,"svg"),f=g.ownerDocument.createElementNS(g.namespaceURI,s),i.forEach(([m,w])=>{f.setAttributeNS(null,m,w)}),g.appendChild(f)):g=f=l.createElement(s),f.textContent=" ",l.body.appendChild(g);let d=u.getComputedStyle(f,t),p=new Map;for(let m=d.length,w=0;w<m;w++){let y=d.item(w);lt.includes(y)||p.set(y,d.getPropertyValue(y))}return l.body.removeChild(g),n.set(o,p),p}function de(e,t,r){var o;let n=new Map,s=[],a=new Map;if(r)for(let c of r)i(c);else for(let c=e.length,u=0;u<c;u++){let l=e.item(u);i(l)}for(let c=s.length,u=0;u<c;u++)(o=a.get(s[u]))==null||o.forEach((l,g)=>n.set(g,l));function i(c){let u=e.getPropertyValue(c),l=e.getPropertyPriority(c),g=c.lastIndexOf("-"),f=g>-1?c.substring(0,g):void 0;if(f){let d=a.get(f);d||(d=new Map,a.set(f,d)),d.set(c,[u,l])}t.get(c)===u&&!l||(f?s.push(f):n.set(c,[u,l]))}return n}function ut(e,t,r,n){var g,f,d,p;let{ownerWindow:s,includeStyleProperties:a,currentParentNodeStyle:i}=n,o=t.style,c=s.getComputedStyle(e),u=ge(e,null,n);i==null||i.forEach((m,w)=>{u.delete(w)});let l=de(c,u,a);l.delete("transition-property"),l.delete("all"),l.delete("d"),l.delete("content"),r&&(l.delete("margin-top"),l.delete("margin-right"),l.delete("margin-bottom"),l.delete("margin-left"),l.delete("margin-block-start"),l.delete("margin-block-end"),l.delete("margin-inline-start"),l.delete("margin-inline-end"),l.set("box-sizing",["border-box",""])),((g=l.get("background-clip"))==null?void 0:g[0])==="text"&&t.classList.add("______background-clip--text"),ae&&(l.has("font-kerning")||l.set("font-kerning",["normal",""]),(((f=l.get("overflow-x"))==null?void 0:f[0])==="hidden"||((d=l.get("overflow-y"))==null?void 0:d[0])==="hidden")&&((p=l.get("text-overflow"))==null?void 0:p[0])==="ellipsis"&&e.scrollWidth===e.clientWidth&&l.set("text-overflow",["clip",""]));for(let m=o.length,w=0;w<m;w++)o.removeProperty(o.item(w));return l.forEach(([m,w],y)=>{o.setProperty(y,m,w)}),l}function ft(e,t){(Me(e)||Le(e)||je(e))&&t.setAttribute("value",e.value)}var gt=[":before",":after"],dt=[":-webkit-scrollbar",":-webkit-scrollbar-button",":-webkit-scrollbar-thumb",":-webkit-scrollbar-track",":-webkit-scrollbar-track-piece",":-webkit-scrollbar-corner",":-webkit-resizer"];function mt(e,t,r,n,s){let{ownerWindow:a,svgStyleElement:i,svgStyles:o,currentNodeStyle:c}=n;if(!i||!a)return;function u(l){var b;let g=a.getComputedStyle(e,l),f=g.getPropertyValue("content");if(!f||f==="none")return;s==null||s(f),f=f.replace(/(\')|(")|(counter\\(.+\\))/g,"");let d=[le()],p=ge(e,l,n);c==null||c.forEach((S,E)=>{p.delete(E)});let m=de(g,p,n.includeStyleProperties);m.delete("content"),m.delete("-webkit-locale"),((b=m.get("background-clip"))==null?void 0:b[0])==="text"&&t.classList.add("______background-clip--text");let w=[`content: \'${f}\';`];if(m.forEach(([S,E],C)=>{w.push(`${C}: ${S}${E?" !important":""};`)}),w.length===1)return;try{t.className=[t.className,...d].join(" ")}catch(S){n.log.warn("Failed to copyPseudoClass",S);return}let y=w.join(`\n  `),h=o.get(y);h||(h=[],o.set(y,h)),h.push(`.${d[0]}:${l}`)}gt.forEach(u),r&&dt.forEach(u)}var G=new Set(["symbol"]);async function Y(e,t,r,n,s){if(v(r)&&(Oe(r)||qe(r))||n.filter&&!n.filter(r))return;G.has(t.nodeName)||G.has(r.nodeName)?n.currentParentNodeStyle=void 0:n.currentParentNodeStyle=n.currentNodeStyle;let a=await W(r,n,!1,s);n.isEnable("restoreScrollPosition")&&ht(e,a),t.appendChild(a)}async function J(e,t,r,n){var a,i;let s=(i=v(e)?(a=e.shadowRoot)==null?void 0:a.firstChild:void 0)!=null?i:e.firstChild;for(let o=s;o;o=o.nextSibling)if(!Fe(o))if(v(o)&&We(o)&&typeof o.assignedNodes=="function"){let c=o.assignedNodes();for(let u=0;u<c.length;u++)await Y(e,t,c[u],r,n)}else await Y(e,t,o,r,n)}function ht(e,t){if(!R(e)||!R(t))return;let{scrollTop:r,scrollLeft:n}=e;if(!r&&!n)return;let{transform:s}=t.style,a=new DOMMatrix(s),{a:i,b:o,c,d:u}=a;a.a=1,a.b=0,a.c=0,a.d=1,a.translateSelf(-n,-r),a.a=i,a.b=o,a.c=c,a.d=u,t.style.transform=a.toString()}function wt(e,t){let{backgroundColor:r,width:n,height:s,style:a}=t,i=e.style;if(r&&i.setProperty("background-color",r,"important"),n&&i.setProperty("width",`${n}px`,"important"),s&&i.setProperty("height",`${s}px`,"important"),a)for(let o in a)i[o]=a[o]}var pt=/^[\\w-:]+$/;async function W(e,t,r=!1,n){var c,u,l,g;let{ownerDocument:s,ownerWindow:a,fontFamilies:i}=t;if(s&&$e(e))return n&&/\\S/.test(e.data)&&n(e.data),s.createTextNode(e.data);if(s&&a&&v(e)&&(R(e)||P(e))){let f=await st(e,t);if(t.isEnable("removeAbnormalAttributes")){let h=f.getAttributeNames();for(let b=h.length,S=0;S<b;S++){let E=h[S];pt.test(E)||f.removeAttribute(E)}}let d=t.currentNodeStyle=ut(e,f,r,t);r&&wt(f,t);let p=!1;if(t.isEnable("copyScrollbar")){let h=[(c=d.get("overflow-x"))==null?void 0:c[0],(u=d.get("overflow-y"))==null?void 0:u[0]];p=h.includes("scroll")||(h.includes("auto")||h.includes("overlay"))&&(e.scrollHeight>e.clientHeight||e.scrollWidth>e.clientWidth)}let m=(l=d.get("text-transform"))==null?void 0:l[0],w=ce((g=d.get("font-family"))==null?void 0:g[0]),y=w?h=>{m==="uppercase"?h=h.toUpperCase():m==="lowercase"?h=h.toLowerCase():m==="capitalize"&&(h=h[0].toUpperCase()+h.substring(1)),w.forEach(b=>{let S=i.get(b);S||i.set(b,S=new Set),h.split("").forEach(E=>S.add(E))})}:void 0;return mt(e,f,p,t,y),ft(e,f),U(e)||await J(e,f,t,y),f}let o=e.cloneNode(!1);return await J(e,o,t),o}function V(e){if(e.ownerDocument=void 0,e.ownerWindow=void 0,e.svgStyleElement=void 0,e.svgDefsElement=void 0,e.svgStyles.clear(),e.defaultComputedStyles.clear(),e.sandbox){try{e.sandbox.remove()}catch(t){e.log.warn("Failed to destroyContext",t)}e.sandbox=void 0}e.workers=[],e.fontFamilies.clear(),e.fontCssTexts.clear(),e.requests.clear(),e.tasks=[]}function yt(e){let{url:t,timeout:r,responseType:n,...s}=e,a=new AbortController,i=r?setTimeout(()=>a.abort(),r):void 0;return fetch(t,{signal:a.signal,...s}).then(o=>{if(!o.ok)throw new Error("Failed fetch, not 2xx response",{cause:o});switch(n){case"arrayBuffer":return o.arrayBuffer();case"dataUrl":return o.blob().then(Je);default:return o.text()}}).finally(()=>clearTimeout(i))}function D(e,t){let{url:r,requestType:n="text",responseType:s="text",imageDom:a}=t,i=r,{timeout:o,acceptOfImage:c,requests:u,fetchFn:l,fetch:{requestInit:g,bypassingCache:f,placeholderImage:d},font:p,workers:m,fontFamilies:w}=e;n==="image"&&(_||q)&&e.drawImageCount++;let y=u.get(r);if(!y){f&&f instanceof RegExp&&f.test(i)&&(i+=(/\\?/.test(i)?"&":"?")+new Date().getTime());let h=n.startsWith("font")&&p&&p.minify,b=new Set;h&&n.split(";")[1].split(",").forEach(A=>{w.has(A)&&w.get(A).forEach(N=>b.add(N))});let S=h&&b.size,E={url:i,timeout:o,responseType:S?"arrayBuffer":s,headers:n==="image"?{accept:c}:void 0,...g};y={type:n,resolve:void 0,reject:void 0,response:null},y.response=(async()=>{if(l&&n==="image"){let C=await l(r);if(C)return C}return!_&&r.startsWith("http")&&m.length?new Promise((C,A)=>{m[u.size&m.length-1].postMessage({rawUrl:r,...E}),y.resolve=C,y.reject=A}):yt(E)})().catch(C=>{if(u.delete(r),n==="image"&&d)return e.log.warn("Failed to fetch image base64, trying to use placeholder image",i),typeof d=="string"?d:d(a);throw C}),u.set(r,y)}return y.response}async function me(e,t,r,n){if(!he(e))return e;for(let[s,a]of bt(e,t))try{let i=await D(r,{url:a,requestType:n?"image":"text",responseType:"dataUrl"});e=e.replace(St(s),`$1${i}$3`)}catch(i){r.log.warn("Failed to fetch css data url",s,i)}return e}function he(e){return/url\\(([\'"]?)([^\'"]+?)\\1\\)/.test(e)}var we=/url\\(([\'"]?)([^\'"]+?)\\1\\)/g;function bt(e,t){let r=[];return e.replace(we,(n,s,a)=>(r.push([a,ie(a,t)]),n)),r.filter(([n])=>!L(n))}function St(e){let t=e.replace(/([.*+?^${}()|\\[\\]\\/\\\\])/g,"\\\\$1");return new RegExp(`(url\\\\([\'"]?)(${t})([\'"]?\\\\))`,"g")}var Et=["background-image","border-image-source","-webkit-border-image","-webkit-mask-image","list-style-image"];function Ct(e,t){return Et.map(r=>{let n=e.getPropertyValue(r);return!n||n==="none"?null:((_||q)&&t.drawImageCount++,me(n,null,t,!0).then(s=>{!s||n===s||e.setProperty(r,s,e.getPropertyPriority(r))}))}).filter(Boolean)}function vt(e,t){if(k(e)){let r=e.currentSrc||e.src;if(!L(r))return[D(t,{url:r,imageDom:e,requestType:"image",responseType:"dataUrl"}).then(n=>{n&&(e.srcset="",e.dataset.originalSrc=r,e.src=n||"")})];(_||q)&&t.drawImageCount++}else if(P(e)&&!L(e.href.baseVal)){let r=e.href.baseVal;return[D(t,{url:r,imageDom:e,requestType:"image",responseType:"dataUrl"}).then(n=>{n&&(e.dataset.originalSrc=r,e.href.baseVal=n||"")})]}return[]}function Tt(e,t){var o;let{ownerDocument:r,svgDefsElement:n}=t,s=(o=e.getAttribute("href"))!=null?o:e.getAttribute("xlink:href");if(!s)return[];let[a,i]=s.split("#");if(i){let c=`#${i}`,u=r==null?void 0:r.querySelector(`svg ${c}`);if(a&&e.setAttribute("href",c),n!=null&&n.querySelector(c))return[];if(u)return n==null||n.appendChild(u.cloneNode(!0)),[];if(a)return[D(t,{url:a,responseType:"text"}).then(l=>{n==null||n.insertAdjacentHTML("beforeend",l)})]}return[]}function pe(e,t){let{tasks:r}=t;v(e)&&((k(e)||se(e))&&r.push(...vt(e,t)),Ue(e)&&r.push(...Tt(e,t))),R(e)&&r.push(...Ct(e.style,t)),e.childNodes.forEach(n=>{pe(n,t)})}async function At(e,t){let{ownerDocument:r,svgStyleElement:n,fontFamilies:s,fontCssTexts:a,tasks:i,font:o}=t;if(!(!r||!n||!s.size))if(o&&o.cssText){let c=Q(o.cssText,t);n.appendChild(r.createTextNode(`${c}\n`))}else{let c=Array.from(r.styleSheets).filter(l=>{try{return"cssRules"in l&&!!l.cssRules.length}catch(g){return t.log.warn(`Error while reading CSS rules from ${l.href}`,g),!1}});await Promise.all(c.flatMap(l=>Array.from(l.cssRules).map(async(g,f)=>{if(_e(g)){let d=f+1,p=g.href,m="";try{m=await D(t,{url:p,requestType:"text",responseType:"text"})}catch(y){t.log.warn(`Error fetch remote css import from ${p}`,y)}let w=m.replace(we,(y,h,b)=>y.replace(b,ie(b,p)));for(let y of It(w))try{l.insertRule(y,y.startsWith("@import")?d+=1:l.cssRules.length)}catch(h){t.log.warn("Error inserting rule from remote css import",{rule:y,error:h})}}}))),c.flatMap(l=>Array.from(l.cssRules)).filter(l=>{var g;return Pe(l)&&he(l.style.getPropertyValue("src"))&&((g=ce(l.style.getPropertyValue("font-family")))==null?void 0:g.some(f=>s.has(f)))}).forEach(l=>{let g=l,f=a.get(g.cssText);f?n.appendChild(r.createTextNode(`${f}\n`)):i.push(me(g.cssText,g.parentStyleSheet?g.parentStyleSheet.href:null,t).then(d=>{d=Q(d,t),a.set(g.cssText,d),n.appendChild(r.createTextNode(`${d}\n`))}))})}}var Nt=/(\\/\\*[\\s\\S]*?\\*\\/)/g,K=/((@.*?keyframes [\\s\\S]*?){([\\s\\S]*?}\\s*?)})/gi;function It(e){if(e==null)return[];let t=[],r=e.replace(Nt,"");for(;;){let a=K.exec(r);if(!a)break;t.push(a[0])}r=r.replace(K,"");let n=/@import[\\s\\S]*?url\\([^)]*\\)[\\s\\S]*?;/gi,s=new RegExp("((\\\\s*?(?:\\\\/\\\\*[\\\\s\\\\S]*?\\\\*\\\\/)?\\\\s*?@media[\\\\s\\\\S]*?){([\\\\s\\\\S]*?)}\\\\s*?})|(([\\\\s\\\\S]*?){([\\\\s\\\\S]*?)})","gi");for(;;){let a=n.exec(r);if(a)s.lastIndex=n.lastIndex;else if(a=s.exec(r),a)n.lastIndex=s.lastIndex;else break;t.push(a[0])}return t}var kt=/url\\([^)]+\\)\\s*format\\((["\']?)([^"\']+)\\1\\)/g,Rt=/src:\\s*(?:url\\([^)]+\\)\\s*format\\([^)]+\\)[,;]\\s*)+/g;function Q(e,t){let{font:r}=t,n=r?r==null?void 0:r.preferredFormat:void 0;return n?e.replace(Rt,s=>{for(;;){let[a,,i]=kt.exec(s)||[];if(!i)return"";if(i===n)return`src: ${a};`}}):e}async function xt(e,t){let r=await B(e,t);if(v(r.node)&&P(r.node))return r.node;let{ownerDocument:n,log:s,tasks:a,svgStyleElement:i,svgDefsElement:o,svgStyles:c,font:u,progress:l,autoDestruct:g,onCloneNode:f,onEmbedNode:d,onCreateForeignObjectSvg:p}=r;s.time("clone node");let m=await W(r.node,r,!0);if(i&&n){let S="";c.forEach((E,C)=>{S+=`${E.join(`,\n`)} {\n  ${C}\n}\n`}),i.appendChild(n.createTextNode(S))}s.timeEnd("clone node"),await(f==null?void 0:f(m)),u!==!1&&v(m)&&(s.time("embed web font"),await At(m,r),s.timeEnd("embed web font")),s.time("embed node"),pe(m,r);let w=a.length,y=0,h=async()=>{for(;;){let S=a.pop();if(!S)break;try{await S}catch(E){r.log.warn("Failed to run task",E)}l==null||l(++y,w)}};l==null||l(y,w),await Promise.all([...Array.from({length:4})].map(h)),s.timeEnd("embed node"),await(d==null?void 0:d(m));let b=Dt(m,r);return o&&b.insertBefore(o,b.children[0]),i&&b.insertBefore(i,b.children[0]),g&&V(r),await(p==null?void 0:p(b)),b}function Dt(e,t){let{width:r,height:n}=t,s=Xe(r,n,e.ownerDocument),a=s.ownerDocument.createElementNS(s.namespaceURI,"foreignObject");return a.setAttributeNS(null,"x","0%"),a.setAttributeNS(null,"y","0%"),a.setAttributeNS(null,"width","100%"),a.setAttributeNS(null,"height","100%"),a.append(e),s.appendChild(a),s}async function Pt(e,t){var i;let r=await B(e,t),n=await xt(r),s=Ge(n,r.isEnable("removeControlCharacter"));r.autoDestruct||(r.svgStyleElement=ue(r.ownerDocument),r.svgDefsElement=(i=r.ownerDocument)==null?void 0:i.createElementNS($,"defs"),r.svgStyles.clear());let a=I(s,n.ownerDocument);return await tt(a,r)}async function _t(e,t){let r=await B(e,t),{log:n,quality:s,type:a,dpi:i}=r,o=await Pt(r);n.time("canvas to data url");let c=o.toDataURL(a,s);if(["image/png","image/jpeg"].includes(a)&&i&&Re&&xe){let[u,l]=c.split(","),g=0,f=!1;if(a==="image/png"){let b=Ie(l);b>=0?(g=Math.ceil((b+28)/3)*4,f=!0):g=33/3*4}else a==="image/jpeg"&&(g=18/3*4);let d=l.substring(0,g),p=l.substring(g),m=window.atob(d),w=new Uint8Array(m.length);for(let b=0;b<w.length;b++)w[b]=m.charCodeAt(b);let y=a==="image/png"?ve(w,i,f):be(w,i),h=window.btoa(String.fromCharCode(...y));c=[u,",",h,p].join("")}return n.timeEnd("canvas to data url"),c}async function ye(e,t){return _t(await B(e,{...t,type:"image/png"}))}var H=class extends Map{has(){return!0}get(){return new Map}};globalThis.__whalesCapture=async(e,t)=>{let r=await j(e,{...t,type:"image/png"});r.defaultComputedStyles=new H;try{return await ye(r)}finally{V(r)}};})();\n',ke=new Map,Ee=new Map;function Se(e,t,n=!1){let o=new AbortController,a=setTimeout(()=>o.abort(),12e3);return fetch(e,{...t,signal:o.signal}).then(async m=>{if(n&&m.status===404)return"";if(!m.ok)throw new Error("\u8BBE\u8BA1\u8D44\u6E90\u52A0\u8F7D\u5931\u8D25\uFF08"+m.status+"\uFF09");return e.includes("/design/source?")?m.json():m.text()}).catch(m=>{throw o.signal.aborted?new Error("\u8BBE\u8BA1\u8D44\u6E90\u52A0\u8F7D\u8D85\u65F6\uFF0C\u8BF7\u91CD\u65B0\u6E32\u67D3"):m}).finally(()=>clearTimeout(a))}function be(){let e="runtime";if(ke.has(e))return ke.get(e);let t=Se(ne+"/design/runtime.js");return ke.set(e,t),t.catch(()=>ke.delete(e)),t}function we(e){let t=typeof e=="string"&&e!==""?e:"shadcn";if(Ee.has(t))return Ee.get(t);let n=ne+"/component-packs/"+encodeURIComponent(t),o=(async()=>{if(t==="shadcn")return{bundle:Pt,styles:_t,api:null,builtin:!0};let[a,m]=await Promise.all([Se(n+"/bundle.js").catch(l=>{throw new Error("\u7EC4\u4EF6\u5305\u300C"+t+"\u300D\u52A0\u8F7D\u5931\u8D25\uFF1A"+l.message)}),Se(n+"/styles.css",void 0,!0).catch(l=>{throw new Error("\u7EC4\u4EF6\u5305\u300C"+t+"\u300D\u7684\u6837\u5F0F\u8868\u52A0\u8F7D\u5931\u8D25\uFF1A"+l.message)})]);return{bundle:a,styles:m,api:null,builtin:!1}})();return Ee.set(t,o),o.catch(()=>Ee.delete(t)),o}var tt=0;function me(){tt+=1;let e=new Uint8Array(16);if(typeof crypto!="undefined"&&typeof crypto.getRandomValues=="function")crypto.getRandomValues(e);else for(let t=0;t<e.length;t+=1)e[t]=Math.floor(Math.random()*256);return Array.from(e,t=>t.toString(16).padStart(2,"0")).join("")+"-"+tt}function Ce(e,t){let n=t||{},o="",a=!1,m=!1,l=!1,h=null,d=null,p=null,w=null,x=new Set,i=me(),b=n.timeoutMs||8e3;function f(c,u){return new Promise(v=>{let y=setTimeout(()=>g({ok:!1,timeout:!0,error:u}),b);x.add(y);function g(H){clearTimeout(y),x.delete(y),v(H)}c(g)})}let S=c=>{var v,y,g,H;if(m||c.origin!=="null")return;let u=c.data||{};if(u.type==="booted"){u.bootId===i&&(l=!0,h&&h({ok:!0}));return}if(u.nonce===o){if(u.type==="captured"&&c.source===e.contentWindow&&(w==null?void 0:w.id)===u.requestId){w.done(u);return}if(u.type==="ready"){a=!0,d&&d(u.info||{});return}if(u.type==="rendered"){if(p){let j=p;p=null,j(u)}return}if(u.type==="resize"){(v=n.onResize)==null||v.call(n,u.height);return}if(u.type==="pick"){(y=n.onPick)==null||y.call(n,u.pick);return}if(u.type==="navigate"){(g=n.onNavigate)==null||g.call(n,u.to);return}if(u.type==="error"){let j={ok:!1,error:u.message||"\u6C99\u7BB1\u6267\u884C\u5931\u8D25"};!a&&d&&d(j),p&&(p(j),p=null),(H=n.onError)==null||H.call(n,u)}}};window.addEventListener("message",S),e.setAttribute("sandbox","allow-scripts"),e.setAttribute("srcdoc",ge({csp:xe,title:n.title||"whales-design",bootId:i}));async function T(c){if(m)return{ok:!1,cancelled:!0};if(!l){let u=await f(v=>{h=v},"\u6C99\u7BB1\u542F\u52A8\u8D85\u65F6");if(h=null,!u.ok||m)return u}return o=me(),f(u=>{var v,y;d=u,e.contentWindow.postMessage({type:"init",nonce:o,fontFamily:(y=(v=e.ownerDocument)==null?void 0:v.defaultView)==null?void 0:y.getComputedStyle(e).fontFamily,runtime:c.runtime,styles:c.styles,packCode:c.bundle},"*")},"\u6C99\u7BB1\u521D\u59CB\u5316\u8D85\u65F6")}function _(c){return m||!a?Promise.resolve({ok:!1,error:"\u6C99\u7BB1\u8FD8\u6CA1\u5C31\u7EEA"}):(p&&p({ok:!1,cancelled:!0}),w==null||w.done({error:"\u753B\u677F\u6B63\u5728\u91CD\u65B0\u6E32\u67D3"}),o=me(),f(u=>{p=u,e.contentWindow.postMessage({type:"render",nonce:o,runId:c.runId||"run-"+Date.now(),mountId:c.mountId||"main",name:c.name,code:c.code,props:c.props||{},dependencies:c.dependencies||[],isBoard:c.isBoard===!0},"*")},"\u6E32\u67D3\u8D85\u65F6\uFF0C\u8BF7\u91CD\u65B0\u6E32\u67D3"))}return{init:T,render:_,capture:async function(){if(!a||m||w)throw new Error("\u9884\u89C8\u5C1A\u672A\u5C31\u7EEA");let c=me(),u=await f(v=>{w={id:c,done:v},e.contentWindow.postMessage({type:"capture",nonce:o,requestId:c,code:jt},"*")},"\u5BFC\u51FA\u56FE\u7247\u8D85\u65F6");if(w=null,u.error||!/^data:image\/png;base64,[A-Za-z0-9+/]/.test(u.url||""))throw new Error(u.error||"\u6CA1\u6709\u751F\u6210 PNG \u56FE\u7247");return u},setPickMode:function(c){a&&!m&&e.contentWindow.postMessage({type:"pick-mode",nonce:o,enabled:!!c},"*")},destroy:function(){m=!0,window.removeEventListener("message",S);for(let c of[h,d,p])c&&c({ok:!1,cancelled:!0});w==null||w.done({error:"\u9884\u89C8\u5DF2\u5173\u95ED"});for(let c of x)clearTimeout(c);x.clear()},isReady:function(){return a&&!m}}}var se=new Map,Ot=20*1e3;function pe(e,t,n,o,a){let m=e+"|"+t+"|"+n+"|"+(typeof o=="string"?o:"")+"|"+(a||""),l=se.get(m);if(l!==void 0&&Date.now()-l.at<Ot)return l.pending;let h="?projectId="+encodeURIComponent(e)+"&kind="+t+"&id="+encodeURIComponent(n),d=typeof o=="string"&&o!==""?{"x-whales-token":o}:{},p=Se(ne+"/design/source"+h,{headers:d}).then(w=>!w||w.code!==200?null:w.data);return se.set(m,{at:Date.now(),pending:p}),p.catch(()=>{let w=se.get(m);w!==void 0&&w.pending===p&&se.delete(m)}),p}function Ie(e,t,n){for(let o of Array.from(se.keys()))o.indexOf(e+"|"+t+"|"+n+"|")===0&&se.delete(o)}async function ye(e,t,n,o,a,m=[],l){let h=t+":"+n;if(m.includes(h))throw new Error("\u7EC4\u4EF6\u5B58\u5728\u5FAA\u73AF\u4F9D\u8D56\uFF1A"+m.concat(h).join(" \u2192 "));let d=await pe(e,t,n,a,l);if(d===null)return null;let p=d.meta&&Array.isArray(d.meta.imports)?d.meta.imports:[],w=await Promise.all(p.map(i=>ye(e,"component",i,o+1,a,m.concat(h),l))),x=new Map;for(let i of w){if(!i)throw new Error("\u62FF\u4E0D\u5230\u4F9D\u8D56\u7EC4\u4EF6\u7684\u7F16\u8BD1\u4EA7\u7269");for(let b of i.deps)x.set(b.name,b);x.set(i.name,{name:i.name,code:i.code,meta:i.meta,source:i.source,projectCss:i.projectCss})}return{name:n,code:d.compiledCode||"",deps:Array.from(x.values()),meta:d.meta,source:d.source,projectCss:d.projectCss,packId:d.packId}}function nt(e){let{name:t,meta:n,source:o,projectCss:a}=e;return{name:t,title:(n==null?void 0:n.title)||t,description:n==null?void 0:n.description,imports:n==null?void 0:n.imports,propsSchema:n==null?void 0:n.propsSchema,examples:n==null?void 0:n.examples,tweaks:n==null?void 0:n.tweaks,source:o,projectCss:a}}async function Dt({projectId:e,kind:t,id:n,title:o,packId:a,token:m,delivery:l,rendered:h,props:d,labels:p}){let[w,x,i]=await Promise.all([be(),we(a),!a||a==="shadcn"?{id:"shadcn",license:"MIT"}:fetch(ne+"/component-packs").then(c=>c.json()).then(c=>{var u,v;return((v=(u=c.data)==null?void 0:u.packs)==null?void 0:v.find(y=>y.id===a))||{id:a}},()=>({id:a}))]),b=Ye(i),f={},S={},T=new Map,_=[];if(l){let v=function(y){if(u.has(y))return;u.add(y);let g=c.get(y);if(g!=null&&g.code){_.push({artboardId:g.id,title:g.title,width:g.width,links:g.links}),f[g.id]=g.code,S[g.id]=g.dependencies;for(let H of g.dependencies)f[H]=l.modules[H];for(let H of g.links)v(H)}},c=new Map(l.boards.map(y=>[y.id,y])),u=new Set;v(n)}else{let c=new Set;async function u(v,y){if(!(v!=null&&v.code))throw new Error(p.unavailable);let g=v.name;f[g]=v.code;let H=v.deps||[];S[g]=H.map(D=>D.name);for(let D of H)f[D.name]=D.code,T.set(D.name,nt(D));if(y==="component"){T.set(g,nt(v));return}let{meta:j,source:E,projectCss:R}=v,I=Array.isArray(j==null?void 0:j.links)?j.links:[];_.push({artboardId:g,title:(j==null?void 0:j.title)||g,width:j==null?void 0:j.width,links:I,source:E,projectCss:R});for(let D of I){if(c.has(D))continue;c.add(D);let W=await ye(e,"artboard",D,0,m,[],a);W&&await u(W,"artboard")}}c.add(n),await u(h,t)}if(b&&Object.values(f).some(Ke))throw new Error(p.controlled);return Ze({components:[...T.values()],artboards:_,entry:{kind:t,id:n,title:o},props:d,compiled:f,dependencies:S,runtime:w,pack:{...x,...i,controlled:b},srcdoc:ge(),previewOnly:!!l})}var it={action:"\u5BFC\u51FA",working:"\u6B63\u5728\u5BFC\u51FA\u2026",interactive:"\u4EA4\u4E92 HTML",pdf:"PDF\uFF08\u6253\u5370\uFF09",popup:"\u6253\u5370\u7A97\u53E3\u88AB\u62E6\u622A\uFF0C\u8BF7\u5141\u8BB8\u5F39\u51FA\u7A97\u53E3\u540E\u91CD\u8BD5\u3002",unavailable:"\u9884\u89C8\u5C1A\u672A\u5C31\u7EEA\uFF0C\u8BF7\u91CD\u65B0\u6E32\u67D3\u540E\u518D\u8BD5\u3002",failed:"\u5BFC\u51FA\u5931\u8D25",controlled:"\u8BE5\u8BBE\u8BA1\u4F7F\u7528\u53D7\u63A7\u7EC4\u4EF6\u5305\uFF0C\u8BF7\u5BFC\u51FA PNG \u6216 PDF\u3002"};function fe({target:e,exportRef:t,labels:n=it}){return r.createElement(et,{target:e,labels:n,options:[["html",n.interactive],["png","PNG"],["pdf",n.pdf]],runExport:(o,a)=>{if(!t.current)throw new Error(n.unavailable);return t.current(o,a)}})}var oe={card:{background:"var(--daw-frame-fill, var(--daw-surface, #fff))",border:"1px solid var(--daw-frame-line, var(--daw-border))",borderRadius:6,overflow:"hidden"},head:{display:"flex",alignItems:"center",gap:8,padding:"8px 10px",borderBottom:"1px solid var(--daw-border, #dce2ee)",fontSize:12,cursor:"grab",whiteSpace:"nowrap"},tag:{fontSize:10,padding:"2px 6px",borderRadius:999,background:"var(--daw-accent-bg, #f9effa)",color:"var(--daw-accent, #c05bd0)",fontWeight:600},muted:{color:"var(--daw-text-muted, #8a93a6)"}},he={mobile:390,desktop:1024};function st(e,t){let[n,o]=B(560);return de(()=>{let a=e.current;if(!a)return;function m(){a.clientWidth>0&&o(a.clientWidth)}if(m(),typeof ResizeObserver=="undefined")return;let l=new ResizeObserver(m);return l.observe(a),()=>l.disconnect()},[e,t]),n}function ct(e,t){var x;let n=(x=e.data)==null?void 0:x.frameSize,[o,a]=B(()=>({w:(n==null?void 0:n.w)>0?n.w:t,h:(n==null?void 0:n.h)>0?n.h:0})),m=U(null),l=U(null),h=U(o);h.current=o;let d=!e.review;function p(i){var b,f;a(i),h.current=i,(f=(b=e.data)==null?void 0:b.onFrameResize)==null||f.call(b,i.w,i.h)}let w=d?r.createElement(M.Button,{type:"button",className:"daw-artifact-resize nodrag nopan","aria-label":"\u8C03\u6574\u8BBE\u8BA1\u56FE\u5916\u6846\u5927\u5C0F",title:"\u62D6\u62FD\u8C03\u6574\u5927\u5C0F\uFF1B\u65B9\u5411\u952E\u5FAE\u8C03",style:{position:"absolute",right:0,bottom:0,width:22,height:22,padding:0,border:0,borderRadius:"6px 0 10px 0",background:"var(--daw-surface, #fff)",color:"#64748b",cursor:"nwse-resize",touchAction:"none",zIndex:4},onPointerDown:i=>{if(i.button!==0)return;i.preventDefault(),i.stopPropagation();let b=m.current,f=b.getBoundingClientRect();l.current={x:i.clientX,y:i.clientY,w:b.offsetWidth,h:b.offsetHeight,zoom:f.width/b.offsetWidth||1},i.currentTarget.setPointerCapture(i.pointerId)},onPointerMove:i=>{let b=l.current;if(!b)return;i.stopPropagation();let f={w:Math.round(Math.max(280,Math.min(2400,b.w+(i.clientX-b.x)/b.zoom))),h:Math.round(Math.max(180,Math.min(2400,b.h+(i.clientY-b.y)/b.zoom)))};h.current=f,a(f)},onPointerUp:i=>{l.current&&(i.stopPropagation(),l.current=null,p(h.current),i.currentTarget.releasePointerCapture(i.pointerId))},onLostPointerCapture:()=>{l.current&&(l.current=null,p(h.current))},onPointerCancel:()=>{l.current&&(l.current=null,p(h.current))},onKeyDown:i=>{if(!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(i.key))return;i.preventDefault(),i.stopPropagation();let b=m.current,f=i.shiftKey?40:10;p({w:Math.max(280,Math.min(2400,b.offsetWidth+(i.key==="ArrowRight"?f:i.key==="ArrowLeft"?-f:0))),h:Math.max(180,Math.min(2400,b.offsetHeight+(i.key==="ArrowDown"?f:i.key==="ArrowUp"?-f:0)))})}},"\u25E2"):null;return{frame:m,handle:w,width:o.w,style:d?{...oe.card,position:"relative",display:"flex",flexDirection:"column",boxSizing:"border-box",width:o.w,height:o.h||void 0}:{background:"var(--daw-surface, #fff)"}}}function _e(e,t){for(let n of Array.from(se.keys()))n.startsWith(e+"|")&&se.delete(n);t(n=>n+1)}function je(e){var We,Fe;let{projectId:t,kind:n,id:o,title:a,packId:m,entry:l,width:h,scale:d,maxHeight:p,exampleIndex:w,onReport:x,onNavigate:i,sourceHash:b,token:f,mode:S,onChanged:T,onAnnotationPick:_,snapshot:c,interactive:u,renderRevision:v}=e,{exportRef:y,exportLabels:g=it,delivery:H}=e,j=U(null),E=U(null),[R,I]=B({status:"loading",error:"",info:null}),[D,W]=B(0),V=S==="edit"||S==="annotate"?S:"view",Y=U(V);Y.current=V;let K=U(i);K.current=i;let J=U(_);J.current=_;let[O,A]=B(null),[s,k]=B(""),[z,C]=B(""),[ee,P]=B(!1),[q,Z]=B(null),[ce,Oe]=B(""),[ut,ie]=B(""),[mt,De]=B(0),Le=he[h==="mobile"?"mobile":"desktop"];de(()=>{let N=E.current;N!==null&&typeof N.setPickMode=="function"&&N.setPickMode(V!=="view"),A(null),Z(null),C(""),ie("")},[V,o]);let ft=Pe(async()=>{if(O===null||ee)return;let N=String(s||"").trim();if(N!==""){P(!0),C("\u63D0\u4EA4\u4E2D\u2026");try{let $=await(await fetch(ne+"/design/comments?projectId="+encodeURIComponent(t),{method:"POST",headers:{"content-type":"application/json","x-whales-token":f||""},body:JSON.stringify({target:(n==="artboard"?"board:":"comp:")+o,wsrc:O.wsrc,line:O.line,column:O.column,tag:O.tag,nth:O.nth,count:O.count,body:N,sourceSnippet:O.sourceSnippet})})).json();$&&$.code===200?(C($.data&&$.data.delivered==="sent"?"\u6807\u6CE8\u5DF2\u4FDD\u5B58\u5E76\u53D1\u9001":"\u6807\u6CE8\u5DF2\u4FDD\u5B58\uFF0C\u9001\u8FBE\u5F85\u786E\u8BA4"),A(null),k("")):C("\u5931\u8D25\uFF1A"+String($&&$.msg||"\u672A\u77E5\u9519\u8BEF"))}catch(G){C("\u5931\u8D25\uFF1A"+String(G&&G.message||G))}finally{P(!1)}}},[O,s,ee,t,n,o,f]),He=Pe(async N=>{if(O===null||!O.wsrc){ie("\u8FD9\u4E2A\u5143\u7D20\u6CA1\u6709\u6E90\u7801\u951A\u70B9\uFF0C\u8BF7\u7528\u6807\u6CE8\u8BA9 AI \u6539");return}ie("\u4FDD\u5B58\u4E2D\u2026");try{let $=await(await fetch(ne+"/design/edit?projectId="+encodeURIComponent(t),{method:"POST",headers:{"content-type":"application/json","x-whales-token":f||""},body:JSON.stringify(Object.assign({kind:n,name:n==="component"?o:void 0,artboardId:n==="artboard"?o:void 0,wsrc:O.wsrc},N))})).json();$&&$.code===200?(ie("\u5DF2\u4FDD\u5B58\u5E76\u91CD\u65B0\u6E32\u67D3"),Ie(t,n,o),De(F=>F+1),typeof T=="function"&&T()):ie("\u4FDD\u5B58\u5931\u8D25\uFF1A"+String($&&$.msg||"\u672A\u77E5\u9519\u8BEF"))}catch(G){ie("\u4FDD\u5B58\u5931\u8D25\uFF1A"+String(G&&G.message||G))}},[O,t,n,o,f,T]);de(()=>{let N=!0,G=j.current;if(!G)return;I({status:"loading",error:"",info:null}),W(0);let $=Ce(G,{title:a,onResize:F=>{N&&Number.isFinite(F)&&F>0&&W(Math.min(2e4,F))},onError:()=>{},onNavigate:F=>{var Q;return(Q=K.current)==null?void 0:Q.call(K,F)},onPick:F=>{if(!(!N||!F||Y.current==="view")){if(Y.current==="annotate"&&J.current){J.current(F);return}pe(t,n,o,f).then(Q=>{if(!N||Y.current==="view")return;let te=(Q&&Array.isArray(Q.jsxTable)?Q.jsxTable:[]).filter(X=>X&&X.wsrc===F.wsrc)[0],re={wsrc:F.wsrc||"",line:te?te.line:0,column:te?te.column:0,tag:F.tag||te&&te.tag||"",nth:F.nth||0,count:F.count||1,text:F.text||"",sourceSnippet:te&&te.snippet||""};if(A(re),C(""),ie(""),Y.current==="edit"){if(Oe(re.text||""),Z(null),!re.wsrc){ie("\u8FD9\u4E2A\u5143\u7D20\u6CA1\u6709\u6E90\u7801\u951A\u70B9\uFF0C\u8BF7\u7528\u6807\u6CE8\u8BA9 AI \u6539");return}fetch(ne+"/design/classes?projectId="+encodeURIComponent(t)+"&kind="+n+"&id="+encodeURIComponent(o)+"&wsrc="+encodeURIComponent(re.wsrc),{headers:{"x-whales-token":f||""}}).then(X=>X.json()).then(X=>{N&&Z(X&&X.code===200?X.data:{error:X&&X.msg||"\u8BFB\u53D6\u5143\u7D20\u5931\u8D25"})}).catch(X=>{N&&ie(String(X&&X.message||X))})}},()=>{})}}});return E.current=$,(async()=>{try{let[F,Q]=await Promise.all([be(),c||ye(t,n,o,0,f,[],m)]);if(!N)return;if(Q===null||Q.code===""){I({status:"error",error:"\u62FF\u4E0D\u5230\u7F16\u8BD1\u4EA7\u7269\uFF08\u6E90\u7801\u53EF\u80FD\u8FD8\u6CA1\u4FDD\u5B58\uFF09",info:null});return}let Ne=await we(Q.packId||m);if(!N)return;let te=await $.init({runtime:F,styles:Ne.styles,bundle:Ne.bundle});if(!N)return;if(te&&(te.timeout||te.ok===!1)){I({status:"error",error:te.error||"\u6C99\u7BB1\u521D\u59CB\u5316\u5931\u8D25",info:null});return}let re=await $.render({name:o,code:Q.code,props:l&&l.props||{},dependencies:(Q.deps||[]).map(X=>({name:X.name,code:X.code})),isBoard:n==="artboard"});if(!N)return;re.ok&&$.setPickMode(Y.current!=="view"),re.ok&&y&&(y.current=async(X,bt)=>{if(X==="html"){let wt=await Dt({projectId:t,kind:n,id:o,title:a,packId:Q.packId||m,token:f,delivery:H,rendered:Q,props:l==null?void 0:l.props,labels:g});Te(a||o,"html",wt,"text/html;charset=utf-8");return}let le=await $.capture();if(X==="png"){Te(a||o,"png",le.url);return}if(!Number.isFinite(le.width)||!Number.isFinite(le.height)||le.width<=0||le.height<=0)throw new Error(g.failed);let Ue=Me(a||o);await Qe(bt,'<!doctype html><meta charset="utf-8"><title>'+Ue+"</title><style>@page{size:"+le.width+"px "+le.height+'px;margin:0}body{margin:0}img{display:block;width:100%;height:auto}</style><img alt="'+Ue+'" src="'+Me(le.url)+'">')}),I({status:re.ok?"ok":"error",error:re.error||"",info:re}),typeof x=="function"&&x(re)}catch(F){N&&I({status:"error",error:String(F&&F.message||F),info:null})}})(),()=>{N=!1,$.destroy(),E.current===$&&(E.current=null,y&&(y.current=null))}},[t,n,o,m,b,l&&l.key,w,mt,c,f,v]);function pt(){if(!c)for(let N of Array.from(se.keys()))N.startsWith(t+"|")&&se.delete(N);De(N=>N+1)}let Ae=d||1,gt=Math.max(120,D||R.info&&Math.max(R.info.height||0,R.info.scrollHeight||0)||480),ze=Math.max(120,Math.ceil(gt*Ae)),qe=p?Math.min(p,ze):ze,ht=Math.ceil(qe/Ae),Xt=typeof ne=="string"?ne:"/agent-whales/api";return r.createElement("div",{style:{position:"relative",width:Math.ceil(Le*(d||1)),height:qe,overflow:"hidden",background:"#fff"}},r.createElement("iframe",{ref:j,title:a||o,style:{border:0,width:Le,height:ht,transform:"scale("+Ae+")",transformOrigin:"0 0",pointerEvents:u||V!=="view"?"auto":"none",display:"block"}}),R.status==="loading"?r.createElement("div",{style:{position:"absolute",inset:0,display:"flex",alignItems:"center",justifyContent:"center",fontSize:12,color:"#8a93a6",background:"rgba(255,255,255,.6)"}},"\u6C99\u7BB1\u6E32\u67D3\u4E2D\u2026"):null,R.status==="error"?r.createElement("div",{style:{position:"absolute",left:8,right:8,bottom:8,border:"1px solid #dc2626",background:"#fef2f2",color:"#991b1b",borderRadius:8,padding:"6px 8px",fontSize:11,fontFamily:"ui-monospace, Consolas, monospace",maxHeight:120,overflow:"auto",whiteSpace:"pre-wrap"}},r.createElement("span",{role:"alert"},"\u6E32\u67D3\u51FA\u9519\uFF1A"+String(R.error||"\u9884\u89C8\u5185\u5BB9\u4E3A\u7A7A").slice(0,400)),r.createElement(M.Button,{type:"button",className:"daw-wb-btn nodrag nopan",style:{marginLeft:8},onClick:pt},"\u91CD\u65B0\u6E32\u67D3")):null,R.status==="ok"&&((Fe=(We=R.info)==null?void 0:We.missingCssVariables)!=null&&Fe.length)?r.createElement("div",{role:"status",style:{position:"absolute",left:8,right:8,bottom:8,padding:"5px 8px",borderRadius:6,background:"#fff5df",color:"#784a09",fontSize:11,overflowWrap:"anywhere",pointerEvents:"none"}},"\u6837\u5F0F\u7F3A\u5C11 CSS \u53D8\u91CF "+R.info.missingCssVariables.join("\u3001")):null,V!=="view"?r.createElement("div",{style:{position:"absolute",left:8,top:6,zIndex:2,font:"11px system-ui",padding:"3px 8px",borderRadius:999,background:"#2563eb",color:"#fff"}},V==="edit"?"\u76F4\u63A5\u6539\uFF1A\u70B9\u9009\u5143\u7D20":"\u6807\u6CE8\uFF1A\u70B9\u9009\u5143\u7D20"):null,O!==null&&V==="annotate"?r.createElement("div",{style:{position:"absolute",left:8,right:8,bottom:8,zIndex:3,background:"#fff",border:"1px solid #2563eb",borderRadius:8,padding:"8px 10px",boxShadow:"0 8px 24px rgba(15,23,42,.18)",font:"12px system-ui"}},r.createElement("div",{style:{color:"#5b6577",marginBottom:4}},String(O.tag||"\u5143\u7D20")+(O.line?" \xB7 \u7B2C "+O.line+" \u884C":"")+(Number(O.count)>1?" \xB7 \u540C\u6B3E\u7B2C "+(Number(O.nth)+1)+" \u4E2A":"")),r.createElement("textarea",{autoFocus:!0,"aria-label":"\u4FEE\u6539\u610F\u89C1",onKeyDown:N=>{N.key==="Escape"&&(N.stopPropagation(),ee||(A(null),k(""),C("")))},value:s,placeholder:"\u8FD9\u91CC\u8981\u600E\u4E48\u6539\uFF1F\uFF08\u4F8B\u5982\uFF1A\u6807\u9898\u592A\u5927 / \u6362\u4E2A\u989C\u8272\uFF09",onChange:N=>k(N.target.value),style:{width:"100%",boxSizing:"border-box",height:56,resize:"vertical",font:"12px system-ui",padding:6,borderRadius:6,border:"1px solid #dce2ee"}}),r.createElement("div",{style:{display:"flex",gap:6,marginTop:6,alignItems:"center"}},r.createElement(M.Button,{type:"button",className:"daw-wb-btn",onClick:ft,disabled:ee||String(s||"").trim()===""},"\u63D0\u4EA4"),r.createElement(M.Button,{type:"button",className:"daw-wb-btn","data-variant":"ghost",disabled:ee,onClick:()=>{A(null),k(""),C("")}},"\u53D6\u6D88"),r.createElement("span",{role:"status",style:{color:"#5b6577",marginLeft:"auto"}},z))):null,O===null&&V==="annotate"&&z!==""?r.createElement("div",{role:"status",style:{position:"absolute",left:8,bottom:8,maxWidth:"calc(100% - 16px)",padding:"5px 8px",borderRadius:6,background:"var(--daw-surface, #fff)",color:"var(--daw-text, #172033)",fontSize:12}},z):null,O!==null&&V==="edit"?r.createElement("div",{style:{position:"absolute",left:8,right:8,bottom:8,zIndex:3,background:"#fff",border:"1px solid #2563eb",borderRadius:8,padding:"8px 10px",boxShadow:"0 8px 24px rgba(15,23,42,.18)",font:"12px system-ui",maxHeight:"80%",overflow:"auto"}},r.createElement("div",{style:{color:"#5b6577",marginBottom:4}},"\u76F4\u63A5\u6539 \xB7 "+(O.tag||"\u5143\u7D20")+(O.line?" \xB7 L"+O.line:"")),r.createElement("textarea",{value:ce,onChange:N=>Oe(N.target.value),placeholder:"\u4FEE\u6539\u8FD9\u4E2A\u5143\u7D20\u7684\u6587\u5B57",style:{width:"100%",boxSizing:"border-box",height:42,resize:"vertical",font:"12px system-ui",padding:6,borderRadius:6,border:"1px solid #dce2ee"}}),r.createElement("div",{style:{display:"flex",gap:6,marginTop:6}},r.createElement(M.Button,{type:"button",className:"daw-wb-btn",onClick:()=>He({text:ce})},"\u4FDD\u5B58\u6587\u5B57"),r.createElement(M.Button,{type:"button",className:"daw-wb-btn","data-variant":"ghost",onClick:()=>{A(null),Z(null),ie("")}},"\u53D6\u6D88")),q&&q.error?r.createElement("div",{style:{color:"#b45309",marginTop:6}},q.error):null,q&&Array.isArray(q.classes)?q.classes.map(N=>r.createElement("label",{key:N.name,style:{display:"flex",alignItems:"center",gap:6,marginTop:6}},r.createElement("span",{style:{color:"#5b6577",minWidth:70}},N.family),r.createElement(M.Select,{value:N.name,onChange:G=>He({fromClass:N.name,toClass:G.target.value}),style:{font:"12px system-ui",padding:4,borderRadius:6,border:"1px solid #dce2ee",maxWidth:"100%"}},[N.name].concat(q.options&&q.options[N.name]||[]).map(G=>r.createElement("option",{key:G,value:G},G))))):null,r.createElement("div",{style:{color:"#5b6577",marginTop:6}},ut)):null)}function lt(e){var j,E;let t=e.data&&e.data.original||{},n=U(null),o=(j=e.data)==null?void 0:j.exportLabels,a=typeof t.name=="string"?t.name:"",m=typeof t.title=="string"?t.title:a,l=e.data&&e.data.projectId||e.projectId||"",h=Number.isFinite(t.examplesCount)?t.examplesCount:0,d=ct(e,440),[p,w]=B(0),[x,i]=B(0),[b,f]=B("view"),[S,T]=B(null);de(()=>{let R=!0;return pe(l,"component",a,e.data&&e.data.token||e.token).then(I=>{R&&T(I)},()=>{}),()=>{R=!1}},[l,a]);let _=S&&S.meta&&Array.isArray(S.meta.examples)?S.meta.examples:[],c=S&&S.meta&&S.meta.tweaksSpec&&typeof S.meta.tweaksSpec=="object"?S.meta.tweaksSpec:{},u=Object.keys(c),[v,y]=B({}),g={};for(let R of u){let I=c[R]||{};if(v[R]!==void 0){g[R]=v[R];continue}if(I.default!==void 0){g[R]=I.default;continue}g[R]=I.type==="number"?Number.isFinite(I.min)?I.min:0:""}let H={key:a+"-"+x+"-"+JSON.stringify(g),props:Object.assign({},_[x]||{},u.length>0?{__tweaks:g}:{})};return r.createElement("div",{ref:d.frame,style:d.style,className:e.review?void 0:"daw-artifact-frame","data-editing":b!=="view"||void 0},r.createElement("div",{style:{...oe.head,padding:"3px 8px",borderBottom:0,flexWrap:"var(--daw-frame-wrap, wrap)",whiteSpace:"normal",flexShrink:0},"data-design-head":"1"},r.createElement("span",{style:{fontWeight:600}},m||a),r.createElement("span",{style:oe.tag},"AI \xB7 \u7EC4\u4EF6"),r.createElement("span",{style:oe.muted},a),r.createElement("div",{className:"daw-artifact-actions"},r.createElement(M.Button,{type:"button",className:"daw-wb-btn nodrag",onClick:R=>{R.stopPropagation(),_e(l,w)}},"\u91CD\u65B0\u6E32\u67D3"),r.createElement(fe,{target:H.key,exportRef:n,labels:o}),typeof t.onEdit=="function"?r.createElement(M.Button,{type:"button",onClick:R=>{R.stopPropagation(),t.onEdit()},className:"daw-wb-btn","data-variant":"ghost"},t.labels&&t.labels.edit||"\u7F16\u8F91"):null,r.createElement(M.Button,{type:"button",onClick:R=>{R.stopPropagation(),f(b==="annotate"?"view":"annotate")},className:"daw-wb-btn","data-variant":"ghost","data-on":String(b==="annotate")},b==="annotate"?"\u9000\u51FA\u6807\u6CE8":t.labels&&t.labels.annotate||"\u6807\u6CE8"),r.createElement(M.Button,{type:"button",onClick:R=>{R.stopPropagation(),f(b==="edit"?"view":"edit")},className:"daw-wb-btn","data-variant":"ghost","data-on":String(b==="edit")},b==="edit"?"\u9000\u51FA\u76F4\u63A5\u6539":t.labels&&t.labels.editDirect||"\u76F4\u63A5\u6539"),h>1?r.createElement("span",{style:{display:"flex",gap:4,marginLeft:"auto"}},Array.from({length:Math.min(h,6)},(R,I)=>r.createElement(M.Button,{key:I,onClick:D=>{D.stopPropagation(),i(I)},className:"daw-wb-btn","data-variant":"ghost","data-on":String(I===x)},"\u4F8B\u5B50 "+(I+1)))):null)),u.length>0?r.createElement("div",{className:"daw-artifact-actions",style:{display:"flex",flexWrap:"wrap",gap:8,padding:"6px 10px",borderBottom:"1px solid var(--daw-border, #dce2ee)",fontSize:11}},u.slice(0,8).map(R=>{let I=c[R]||{},D=g[R];if(I.type==="select"){let K=Array.isArray(I.options)?I.options:[];return r.createElement("label",{key:R,style:{display:"flex",alignItems:"center",gap:4}},r.createElement("span",{style:oe.muted},R),r.createElement(M.Select,{value:String(D),onChange:J=>y(O=>Object.assign({},O,{[R]:J.target.value})),className:"daw-wb-btn","data-variant":"ghost"},K.map(J=>r.createElement("option",{key:String(J),value:String(J)},String(J)))))}let W=Number.isFinite(I.min)?I.min:0,V=Number.isFinite(I.max)?I.max:64,Y=Number.isFinite(I.step)?I.step:1;return r.createElement("label",{key:R,style:{display:"flex",alignItems:"center",gap:4}},r.createElement("span",{style:oe.muted},R),r.createElement("input",{type:"range",min:W,max:V,step:Y,value:Number(D)||W,onChange:K=>y(J=>Object.assign({},J,{[R]:Number(K.target.value)})),style:{width:80}}),r.createElement("span",null,String(D)))})):null,r.createElement("div",{className:"nodrag nowheel",style:{minHeight:0,flex:1,overflow:"auto"}},r.createElement(je,{renderRevision:p,projectId:l,kind:"component",id:a,title:m,packId:((E=e.data)==null?void 0:E.packId)||t.packId,token:e.data&&e.data.token||e.token,entry:H,exampleIndex:x,sourceHash:t.sourceHash,width:"desktop",scale:(d.width-2)/he.desktop,maxHeight:e.maxHeight||(d.style.height?void 0:360),mode:b,onChanged:t.onDesignChanged,exportRef:n,exportLabels:o})),d.handle)}function Lt({title:e,width:t,requirement:n,requirementTitle:o,labels:a,ai:m,mode:l,changeMode:h,onEdit:d,refresh:p,back:w,exportMenu:x}){let i=t==="mobile"?a.mobile||"\u624B\u673A":a.desktop||"\u684C\u9762",b={label:l==="annotate"?a.stopAnnotate||"\u9000\u51FA\u6807\u6CE8":a.annotate||"\u6807\u6CE8",run:()=>h("annotate"),pressed:l==="annotate"},f={label:l==="edit"?a.stopEdit||"\u9000\u51FA\u76F4\u63A5\u6539":a.editDirect||"\u76F4\u63A5\u6539",run:()=>h("edit"),pressed:l==="edit"};return(0,L.jsx)(M.ArtifactRail,{title:e,kind:t,dragHandle:!0,moreLabel:a.more||"\u66F4\u591A\u64CD\u4F5C",description:(m?"AI \xB7 ":"")+(a.artboard||"\u753B\u677F")+" \xB7 "+i,details:n&&(0,L.jsxs)(L.Fragment,{children:[(0,L.jsxs)("span",{children:[a.requirement||"\u5173\u8054\u9700\u6C42",o&&" \xB7 "+o]}),(0,L.jsx)("code",{children:n})]}),back:w&&{label:a.back||"\u8FD4\u56DE\u4E0A\u4E00\u753B\u677F",run:w},quick:b,actions:[b,f,d&&{label:a.sourceEdit||"\u7F16\u8F91\u6E90\u7801",run:d},{label:a.rerender||"\u91CD\u65B0\u6E32\u67D3",run:p}],extra:x})}function dt(e){var J,O,A,s,k,z,C,ee;let t=e.data&&e.data.original||{},n=U(null),o=(J=e.data)==null?void 0:J.exportLabels,a=typeof t.artboardId=="string"?t.artboardId:"",m=typeof t.title=="string"?t.title:a,l=e.data&&e.data.projectId||e.projectId||"",h=e.data&&e.data.token||e.token,d=((O=e.data)==null?void 0:O.labels)||t.labels||{},p=ct(e,460),[w,x]=B(0),[i,b]=B([]),[f,S]=B("view"),[T,_]=B(""),c=i[i.length-1],u=c?c.id:a,v=c?c.meta:t,y=v.title||(c?u:m),g=v.width==="mobile"?"mobile":"desktop",H=U(null),j=st(H),E=e.review?Math.min(1,j/he[g]):(p.width-2)/he[g],R=Pe(P=>{if(!(typeof P!="string"||P===""||P===u)){if(!Array.isArray(v.links)||!v.links.includes(P)){_("\u8FD9\u4E2A\u753B\u677F\u6CA1\u6709\u8FDE\u5230\u300C"+P+"\u300D");return}pe(l,"artboard",P,h).then(q=>{if(q===null){_("\u753B\u677F\u300C"+P+"\u300D\u4E0D\u5B58\u5728");return}_(""),b(Z=>{var ce;return((ce=Z[Z.length-1])==null?void 0:ce.id)===P?Z:[...Z,{id:P,meta:q.meta||{}}]})},()=>{_("\u753B\u677F\u52A0\u8F7D\u5931\u8D25")})}},[u,v.links,l,h]);function I(P){S(q=>q===P?"view":P)}let D=(P,q)=>r.createElement(M.Button,{type:"button",className:"daw-wb-btn","data-variant":"tool","aria-pressed":f===q,onClick:Z=>{Z.stopPropagation(),I(q)}},P),W=!e.review&&M.ArtifactRail,V=!c&&(((A=e.data)==null?void 0:A.onEdit)||t.onEdit),Y=i.length?()=>{_(""),b(P=>P.slice(0,-1))}:null,K=r.createElement(fe,{target:u,exportRef:n,labels:o});return r.createElement("div",{ref:p.frame,style:W?{...p.style,background:"transparent",border:0,overflow:"visible"}:p.style,className:e.review?void 0:W?"daw-board-frame":"daw-artifact-frame","data-editing":f!=="view"||void 0},W?(0,L.jsx)(Lt,{title:y,width:g,ai:((s=e.data)==null?void 0:s.ai)||v.updatedBy==="agent",requirement:v.requirementId,requirementTitle:(z=(k=e.data)==null?void 0:k.requirementTitles)==null?void 0:z.get(v.requirementId),labels:d,mode:f,changeMode:I,onEdit:V,refresh:()=>_e(l,x),back:Y,exportMenu:K}):r.createElement("div",{style:{...oe.head,...e.review?{}:{padding:"3px 8px",borderBottom:0},cursor:e.review?"default":"grab",flexWrap:"var(--daw-frame-wrap, wrap)",whiteSpace:"normal",flexShrink:0},"data-design-head":"1"},r.createElement("span",{style:{fontWeight:650,flex:e.review?"1 1 95px":void 0,minWidth:0,overflowWrap:"anywhere"}},y),e.review?null:r.createElement("span",{style:oe.tag},"AI \xB7 \u753B\u677F"),r.createElement("span",{style:oe.muted},g==="mobile"?"\u624B\u673A":"\u684C\u9762"),!e.review&&t.requirementId?r.createElement("span",{style:oe.muted},"\xB7 \u9700\u6C42 "+String(t.requirementId).slice(0,12)):null,r.createElement("div",{className:"daw-artifact-actions"},typeof V=="function"?r.createElement(M.Button,{type:"button",onClick:P=>{P.stopPropagation(),V()},className:"daw-wb-btn","data-variant":"ghost"},d.edit||"\u7F16\u8F91"):null,r.createElement(M.Button,{type:"button",className:"daw-wb-btn nodrag",onClick:P=>{P.stopPropagation(),_e(l,x)}},"\u91CD\u65B0\u6E32\u67D3"),K,r.createElement("div",{className:"daw-wb-board-tools",role:"group","aria-label":d.toolGroup||"\u753B\u677F\u5DE5\u5177"},D(f==="annotate"?"\u9000\u51FA\u6807\u6CE8":d.annotate||"\u6807\u6CE8","annotate"),D(f==="edit"?"\u9000\u51FA\u76F4\u63A5\u6539":d.editDirect||"\u76F4\u63A5\u6539","edit")),Y?r.createElement(M.Button,{type:"button",onClick:P=>{P.stopPropagation(),Y()},className:"daw-wb-btn","data-variant":"ghost",title:"\u56DE\u5230\u4E0A\u4E00\u4E2A\u753B\u677F"},"\u2190 \u8FD4\u56DE ("+i.length+")"):null)),T?r.createElement("div",{role:"status",style:{padding:"6px 10px",color:"var(--daw-warn, #b45309)",fontSize:12}},T):null,r.createElement("div",{ref:e.review?H:void 0,className:W?"daw-board-preview nodrag nowheel":"nodrag nowheel",style:e.review?{display:"grid",justifyItems:"center",minWidth:0,overflow:"hidden",background:"var(--daw-surface-muted, #f5f6f8)"}:{flex:1,minHeight:0,overflow:"auto"}},r.createElement(je,{renderRevision:w,projectId:l,kind:"artboard",id:u,title:y,packId:((C=e.data)==null?void 0:C.packId)||v.packId||t.packId,token:h,entry:{key:u+"-0",props:{}},sourceHash:v.sourceHash,width:g,scale:E,onNavigate:R,interactive:!0,mode:f,onChanged:((ee=e.data)==null?void 0:ee.onDesignChanged)||t.onDesignChanged,exportRef:n,exportLabels:o})),p.handle)}var Re=20;function at(e,t){return[e.boardTitle,e.tag,e.elementText,e.line?t("canvas.annotation.line",{number:e.line}):""].filter(Boolean).join(" \xB7 ")}function Ht(e){let{delivery:t,t:n}=e,o=U(null),a=U(null),m=U(null),l=U(null),h=U(null),[d]=B(()=>document.createElement("div")),p=st(a,e.fullscreen),[w,x]=B(0),[i,b]=B([t.entryId]),[f,S]=B(!1),[T,_]=B(null),[c,u]=B([]),[v,y]=B(""),[g,H]=B(!1),j=U(null),E=t.boards.find(s=>s.id===i[i.length-1]),R=ot(()=>E&&{code:E.code,deps:E.dependencies.map(s=>({name:s,code:t.modules[s]}))},[E,t]);if(de(()=>{E&&typeof e.onBoardChange=="function"&&e.onBoardChange(E.id)},[E,e.onBoardChange]),de(()=>{let s=m.current,k=e.fullscreen?h.current:l.current;if(k&&d.parentNode!==k)if(d.isConnected&&typeof k.moveBefore=="function")k.moveBefore(d,null);else{let z=d.isConnected;k.appendChild(d),z&&x(C=>C+1)}e.fullscreen&&s&&!s.open?s.showModal():s!=null&&s.open&&s.close()},[e.fullscreen,d]),!E)return null;let I=e.fullscreen&&e.token&&f&&c.length<Re,D=(T==null?void 0:T.body.trim())||"",W=c.length+(D?1:0);function V(s){var z;if(g||D)return;let k=(z=E.jsxTable)==null?void 0:z.find(C=>C.wsrc===s.wsrc&&C.tag===s.tag);_({key:me(),target:"board:"+E.id,boardTitle:E.title||E.id,wsrc:k==null?void 0:k.wsrc,line:k==null?void 0:k.line,column:k==null?void 0:k.column,tag:s.clickedTag||s.tag,nth:s.nth,count:s.count,elementText:s.text,body:""}),y("")}function Y(){!D||g||c.length>=Re||(u(s=>[...s,{...T,body:D}]),_(null))}async function K(){var C,ee;if(!e.token||g||W===0||W>Re)return;let s=D?[...c,{...T,body:D}]:c,k=s.map(({key:P,boardTitle:q,...Z})=>Z),z=JSON.stringify(k);((C=j.current)==null?void 0:C.content)!==z&&(j.current={content:z,id:me()}),H(!0),y(n("canvas.annotation.sending"));try{let P=await fetch(ne+"/design/comments?projectId="+encodeURIComponent(t.projectId),{method:"POST",headers:{"content-type":"application/json","x-whales-token":e.token},body:JSON.stringify({batchId:j.current.id,comments:k})}),q=await P.json();if(!P.ok||(q==null?void 0:q.code)!==200)throw new Error((q==null?void 0:q.msg)||String(P.status));let Z=n("canvas.annotation.saved",{count:s.length}),ce=(ee=q.data)==null?void 0:ee.delivered;y(Z+n("canvas.annotation.delivery."+(["sent","partial","failed"].includes(ce)?ce:"unknown"))),u([]),_(null),j.current=null}catch(P){y(n("canvas.annotation.failed",{reason:String((P==null?void 0:P.message)||P)}))}finally{H(!1)}}let J=Math.min(1,p/he[E.width==="mobile"?"mobile":"desktop"]),O=r.createElement("div",{ref:a,style:{display:"grid",justifyItems:"center",minWidth:0,overflow:"hidden"}},!e.fullscreen&&!e.inlineRail&&!e.exportSlot?r.createElement("div",{className:"daw-artifact-actions",style:{justifySelf:"end"}},r.createElement(fe,{target:E.id,exportRef:o,labels:e.exportLabels})):null,i.length>1&&(!e.inlineRail||e.fullscreen)?r.createElement(M.Button,{type:"button",className:"daw-wb-btn","data-variant":"ghost",onClick:()=>b(s=>s.slice(0,-1))},e.backLabel||"\u8FD4\u56DE\u4E0A\u4E00\u5C4F"):null,r.createElement(je,{projectId:t.projectId,kind:"artboard",id:E.id,title:E.title,packId:t.packId,width:E.width,scale:J,interactive:!0,snapshot:R,delivery:t,exportRef:o,exportLabels:e.exportLabels,renderRevision:String(e.renderRevision||0)+":"+w,mode:I?"annotate":"view",onAnnotationPick:V,onNavigate:s=>{s!==E.id&&E.links.includes(s)&&t.boards.some(k=>k.id===s)&&b(k=>[...k,s])}})),A=e.inlineRail&&e.token&&{label:n("canvas.design.annotate"),run:()=>{S(!0),e.onOpenFullscreen()}};return r.createElement(r.Fragment,null,e.inlineRail&&(0,L.jsx)(M.ArtifactRail,{title:E.title||E.id,kind:E.width==="mobile"?"mobile":"desktop",description:[n("canvas.design.artboard"),n(E.width==="mobile"?"canvas.boardRail.mobile":"canvas.boardRail.desktop"),e.badge].filter(Boolean).join(" \xB7 "),details:E.requirementId&&(0,L.jsxs)("span",{children:[n("canvas.boardRail.requirement")," \xB7 ",E.requirementId]}),moreLabel:n("canvas.boardRail.more"),quick:A,back:i.length>1&&{label:e.backLabel,run:()=>b(s=>s.slice(0,-1))},actions:[A,{label:n("canvas.design.fullscreen"),run:e.onOpenFullscreen},{label:n("canvas.design.rerender"),run:()=>x(s=>s+1)},{label:e.canvasLabel,run:()=>e.onOpenCanvas(E.id)},e.onHideHistory&&{label:n("canvas.design.chatHideHistory"),run:e.onHideHistory}],extra:(0,L.jsx)(fe,{target:E.id,exportRef:o,labels:e.exportLabels})}),r.createElement("div",{ref:l,className:e.inlineRail?"daw-board-preview":void 0}),(0,Be.createPortal)(O,d),!e.fullscreen&&e.exportSlot?(0,Be.createPortal)(r.createElement(fe,{target:E.id,exportRef:o,labels:e.exportLabels}),e.exportSlot):null,r.createElement("dialog",{ref:m,"aria-label":E.title||E.id,onCancel:s=>{var k;s.preventDefault(),(k=e.onCloseFullscreen)==null||k.call(e)},onClose:()=>{var s,k;e.fullscreen&&!((s=m.current)!=null&&s.open)&&((k=e.onCloseFullscreen)==null||k.call(e))},onClick:s=>{var k;s.target===s.currentTarget&&((k=e.onCloseFullscreen)==null||k.call(e))},style:{width:"calc(100vw - 32px)",maxWidth:"none",height:"calc(100dvh - 32px)",maxHeight:"none",padding:0,border:"1px solid var(--daw-border, #dce2ee)",borderRadius:12,background:"var(--daw-surface, #fff)",color:"var(--daw-text, #172033)"}},r.createElement("div",{style:{height:"100%",display:"flex",flexDirection:"column"}},r.createElement("header",{style:{...oe.head,cursor:"default",flexShrink:0,flexWrap:"wrap"}},r.createElement(M.Button,{type:"button",className:"daw-wb-btn","data-variant":"ghost",onClick:()=>{var s;return(s=e.onCloseFullscreen)==null?void 0:s.call(e)}},e.closeLabel||"\u5173\u95ED"),r.createElement("strong",{style:{flex:"1 1 120px",minWidth:0,whiteSpace:"normal",overflowWrap:"anywhere"}},E.title||E.id),r.createElement(M.Button,{type:"button",className:"daw-wb-btn","data-variant":"ghost",onClick:()=>x(s=>s+1)},"\u91CD\u65B0\u6E32\u67D3"),r.createElement(fe,{target:E.id,exportRef:o,labels:e.exportLabels}),e.token?r.createElement(M.Button,{type:"button",className:"daw-wb-btn","data-variant":"tool","aria-pressed":f,onClick:()=>S(!f)},n(f?"canvas.annotation.stop":"canvas.annotation.start")):null),r.createElement("div",{ref:h,className:"nowheel",style:{flex:1,minHeight:0,overflow:"auto",background:"#f5f6f8"}}),f||T||c.length>0||v?r.createElement("section",{className:"daw-chat-annotations","aria-label":n("canvas.annotation.title")},r.createElement("div",{className:"daw-chat-annotation-scroll"},c.length>0?r.createElement("ol",null,c.map((s,k)=>r.createElement("li",{key:s.key},r.createElement("div",null,r.createElement("strong",null,at(s,n)),r.createElement("p",null,s.body)),r.createElement(M.Button,{type:"button",className:"daw-wb-btn","data-variant":"quiet","aria-label":n("canvas.annotation.removeNumber",{number:k+1}),disabled:g,onClick:()=>u(z=>z.filter(C=>C.key!==s.key))},n("canvas.annotation.remove"))))):null,T?r.createElement("div",null,r.createElement("strong",null,at(T,n)),r.createElement("textarea",{key:T.key,autoFocus:!0,"aria-label":n("canvas.annotation.body"),placeholder:n("canvas.annotation.placeholder"),value:T.body,maxLength:1e3,disabled:g,onChange:s=>_({...T,body:s.target.value})}),r.createElement("div",{className:"daw-chat-annotation-actions"},r.createElement(M.Button,{type:"button",className:"daw-wb-btn","data-variant":"ghost",disabled:!D||g,onClick:Y},n("canvas.annotation.add")),r.createElement(M.Button,{type:"button",className:"daw-wb-btn","data-variant":"quiet",disabled:g,onClick:()=>_(null)},n("canvas.annotation.cancel")))):f&&!v?r.createElement("p",null,I?n("canvas.annotation.pick"):n("canvas.annotation.limit",{count:Re})):null),r.createElement("div",{className:"daw-chat-annotation-footer"},r.createElement("span",{role:"status"},v||(W>0?n("canvas.annotation.pending"):"")),W>0?r.createElement(M.Button,{type:"button",className:"daw-wb-btn","data-variant":"primary",disabled:g||!e.token,onClick:K},n("canvas.annotation.submit",{count:W})):null)):null)))}function zt(e,t,n){let o=n||{};de(()=>{if(typeof e!="string"||e===""||typeof t!="string"||t==="")return;let a=!0,m=null,l=document.createElement("div");l.style.cssText="position:fixed;left:-10000px;top:0;width:1024px;height:800px;overflow:hidden",document.body.appendChild(l);let h=document.createElement("iframe");h.style.cssText="width:1024px;height:800px;border:0",l.appendChild(h);let d=null,p="";async function w(f){if(d&&p===f)return;d==null||d.destroy(),d=null;let[S,T]=await Promise.all([be(),we(f)]);if(!a)throw new Error("\u753B\u5E03\u5DF2\u5173\u95ED");let _=Ce(h,{title:"whales-design-live"});d=_;let c=await _.init({runtime:S,styles:T.styles,bundle:T.bundle});if((c==null?void 0:c.ok)===!1||c!=null&&c.timeout||c!=null&&c.cancelled)throw _.destroy(),d=null,new Error(c.error||"\u6C99\u7BB1\u521D\u59CB\u5316\u5931\u8D25");p=f}async function x(f){var c;let S=f.target||{},T=S.type==="artboard"?"artboard":"component",_=T==="artboard"?S.artboardId:S.name;try{Ie(e,T,_);let u=await ye(e,T,_,0,t,[],o.packId);if(u===null||u.code===""){await i({requestId:f.requestId,ok:!1,error:"\u62FF\u4E0D\u5230\u7F16\u8BD1\u4EA7\u7269"});return}await w(u.packId||o.packId||"shadcn");let v=Array.isArray((c=u.meta)==null?void 0:c.examples)?u.meta.examples:[],y=await d.render({name:_,code:u.code,props:v[Number(f.exampleIndex)||0]||{},dependencies:(u.deps||[]).map(g=>({name:g.name,code:g.code}))});await i({requestId:f.requestId,ok:y.ok!==!1,error:y.error||"",consoleErrors:y.consoleErrors||[],missingCssVariables:y.missingCssVariables||[],ms:y.ms,width:y.width,height:y.height,nodeCount:y.nodeCount,textLength:y.textLength,textSample:y.textSample,empty:y.empty,buttons:y.buttons,inputs:y.inputs,tables:y.tables})}catch(u){await i({requestId:f.requestId,ok:!1,error:String(u&&u.message||u)})}}async function i(f){try{await fetch(ne+"/design/live/result",{method:"POST",headers:{"content-type":"application/json","x-whales-token":t},body:JSON.stringify(f)})}catch{}}async function b(){if(a){try{let f=await fetch(ne+"/design/live?projectId="+encodeURIComponent(e),{headers:{"x-whales-token":t}});if(f.ok){let S=await f.json(),T=S&&S.data&&Array.isArray(S.data.requests)?S.data.requests:[];for(let _ of T)await x(_)}}catch{}a&&(m=setTimeout(b,4e3))}}return b(),()=>{a=!1,m&&clearTimeout(m),d&&d.destroy(),l.remove()}},[e,t,o.packId])}async function qt(e){let{projectId:t="",packId:n,token:o="",data:a={}}=e,m=e.kind==="artboard"?"artboard":"component",l=m==="artboard"?a.artboardId:a.name,[h,d]=await Promise.all([pe(t,m,l,o,n),be().catch(()=>"")]),p=document.body.appendChild(document.createElement("div")),w=(0,rt.createRoot)(p),x=document.activeElement;function i(){p.isConnected&&(w.unmount(),p.remove(),x!=null&&x.isConnected&&x.focus({preventScroll:!0}))}return w.render((0,L.jsx)(Wt,{projectId:t,kind:m,id:l,token:o,entity:h,runtime:d,close:i,packId:(h==null?void 0:h.packId)||n||a.packId})),{close:i}}function Wt({projectId:e,kind:t,id:n,token:o,entity:a,runtime:m,packId:l,close:h}){var O;let[d,p]=B((a==null?void 0:a.source)||""),[w,x]=B(""),[i,b]=B(""),[f,S]=B(!1),[T,_]=B((a==null?void 0:a.userEdited)===!0),[c,u]=B(null),[v,y]=B(!1),g=U(null),H=U(null),j=U(0),E=U((a==null?void 0:a.compiledCode)||""),R=((O=a==null?void 0:a.meta)==null?void 0:O.title)||n,I=ot(()=>ge({title:"\u6E90\u7801\u9884\u89C8"}),[]),D=A=>{var s,k;return A.render({name:n,code:E.current,props:((k=(s=a==null?void 0:a.meta)==null?void 0:s.examples)==null?void 0:k[0])||{},isBoard:t==="artboard"})};de(()=>{if(!c)return;let A=!0,s;async function k(){try{let z=await we(l);if(!A)return;s=Ce(c,{title:"\u6E90\u7801\u9884\u89C8"});let C=await s.init({runtime:m,styles:z.styles,bundle:z.bundle});if(!A)return;if((C==null?void 0:C.ok)===!1||C!=null&&C.timeout)throw new Error(C.error||"\u6C99\u7BB1\u521D\u59CB\u5316\u5931\u8D25");g.current=s,E.current&&await D(s)}catch(z){A&&b("\u6C99\u7BB1\u9884\u89C8\u5931\u8D25\uFF1A"+z.message)}}return k(),()=>{A=!1,++j.current,clearTimeout(H.current),s==null||s.destroy(),g.current=null}},[c]);async function W(A,s){let k=t==="component"?"name":"artboardId",z=await fetch(ne+"/design/"+A,{method:"POST",headers:{"content-type":"application/json","x-whales-token":o},body:JSON.stringify({projectId:e,kind:t,[k]:n,...s})}),C=await z.json();if(!z.ok||C.code!==200||!C.data)throw new Error(C.msg||"\u8BF7\u6C42\u5931\u8D25");return C.data}function V(A){p(A);let s=++j.current;clearTimeout(H.current),S(!0),x("\u7F16\u8BD1\u4E2D\u2026"),H.current=setTimeout(async()=>{var k,z;try{let C=await W("compile",{source:A});if(s!==j.current)return;if(((k=C.compile)==null?void 0:k.ok)===!1)throw new Error(((z=C.compile.errors)==null?void 0:z.map(ee=>ee.message).join(`
`))||"\u7F16\u8BD1\u5931\u8D25");E.current=C.compiled||E.current,b(""),x("\u7F16\u8BD1\u901A\u8FC7"),g.current&&await D(g.current)}catch(C){s===j.current&&(x("\u7F16\u8BD1\u5931\u8D25"),b(C.message))}finally{s===j.current&&S(!1)}},500)}async function Y(A){y(!0),x(A?"\u89E3\u9501\u4E2D\u2026":"\u4FDD\u5B58\u4E2D\u2026");try{let s=await W(A?"unlock":"source",A?{}:{source:d});if(!(A?s.unlocked:s.written))throw new Error("\u670D\u52A1\u5668\u672A\u786E\u8BA4\u66F4\u6539");Ie(e,t,n),_(!A),x(A?"\u5DF2\u89E3\u9501\uFF0CAI \u53EF\u4EE5\u7EE7\u7EED\u6539":"\u5DF2\u4FDD\u5B58\uFF08agent \u4E4B\u540E\u4E0D\u80FD\u6539\u8FD9\u4E2A\u4E86\uFF09")}catch(s){x((A?"\u89E3\u9501\u5931\u8D25\uFF1A":"\u4FDD\u5B58\u5931\u8D25\uFF1A")+s.message)}finally{y(!1)}}let K=(0,L.jsxs)(L.Fragment,{children:[(0,L.jsxs)("header",{className:"daw-source-head",children:[(0,L.jsx)("b",{children:R}),(0,L.jsxs)("span",{children:[n,".tsx"]}),(0,L.jsx)("span",{role:"status",children:w}),T&&(0,L.jsx)(M.Button,{className:"daw-wb-btn",disabled:f||v,onClick:()=>Y(!0),children:"\u89E3\u9501\u8BA9 AI \u7EE7\u7EED\u6539"}),(0,L.jsx)(M.Button,{className:"daw-wb-btn","data-variant":"primary",disabled:f||v,onClick:()=>Y(!1),children:"\u4FDD\u5B58"}),(0,L.jsx)(M.Button,{className:"daw-wb-btn",onClick:h,children:"\u5173\u95ED"})]}),(0,L.jsxs)("div",{className:"daw-source-body",children:[(0,L.jsx)("textarea",{"aria-label":"\u6E90\u7801",spellCheck:!1,readOnly:v,value:d,onChange:A=>V(A.target.value)}),(0,L.jsx)("iframe",{ref:u,title:"\u6E90\u7801\u9884\u89C8",sandbox:"allow-scripts",srcDoc:I})]}),i&&(0,L.jsx)("pre",{role:"alert",children:i})]}),J={className:"daw-source-panel","aria-label":R};return M.DialogSurface?(0,L.jsx)(M.DialogSurface,{maskClass:"daw-wb-mask",panelProps:J,onClose:h,children:K}):(0,L.jsx)("div",{className:"daw-wb-mask",onClick:A=>{A.target===A.currentTarget&&h()},onKeyDown:A=>{A.key==="Escape"&&h()},children:(0,L.jsx)("section",{role:"dialog",...J,children:K})})}var Ft={component:lt,artboard:dt},Ut="";

return module.exports;
} });
