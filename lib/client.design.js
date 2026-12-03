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
var ft=Object.create;var he=Object.defineProperty;var gt=Object.getOwnPropertyDescriptor;var ht=Object.getOwnPropertyNames;var bt=Object.getPrototypeOf,yt=Object.prototype.hasOwnProperty;var wt=(e,t)=>{for(var n in t)he(e,n,{get:t[n],enumerable:!0})},We=(e,t,n,o)=>{if(t&&typeof t=="object"||typeof t=="function")for(let a of ht(t))!yt.call(e,a)&&a!==n&&he(e,a,{get:()=>t[a],enumerable:!(o=gt(t,a))||o.enumerable});return e};var xt=(e,t,n)=>(n=e!=null?ft(bt(e)):{},We(t||!e||!e.__esModule?he(n,"default",{value:e,enumerable:!0}):n,e)),vt=e=>We(he({},"__esModule",{value:!0}),e);var zt={};wt(zt,{DESIGN_CSS:()=>Lt,DesignArtboardNode:()=>ot,DesignChatPreview:()=>_t,DesignComponentNode:()=>at,SANDBOX_CSP:()=>be,createSandboxHost:()=>Ee,designNodeTypes:()=>Dt,invalidateEntity:()=>Se,loadCompiled:()=>ge,loadEntity:()=>de,loadPackText:()=>fe,loadRuntimeText:()=>pe,openSourceEditor:()=>Bt,sandboxSrcdoc:()=>ue,useDesignLive:()=>Ot});module.exports=vt(zt);var r=xt(require("react"),1),Qe=require("react-dom");function kt(e){let t=e||{},n=String(t.csp||"default-src 'none'"),o=qe(String(t.title||"whales-design-sandbox"));return`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${n}">
<meta name="whales-boot-id" content="${qe(String(t.bootId||""))}">
<title>${o}</title>
<style>
html,body{margin:0;padding:0;background:#fff}
body{font:14px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;color:#18181b}
#root{padding:0}
.wds-error{border:1px solid #dc2626;background:#fef2f2;color:#991b1b;border-radius:8px;padding:10px 12px;margin:8px;font:12px/1.5 ui-monospace,Consolas,monospace;white-space:pre-wrap;word-break:break-word}
.wds-pick *{cursor:crosshair !important}
.wds-pick-hover{outline:2px solid #2563eb !important;outline-offset:1px !important}
.wds-empty{display:flex;align-items:center;justify-content:center;height:100%;color:#9ca3af;font-size:12px}
</style>
</head><body><div id="root"></div>
<script>${Et}<\/script>
</body></html>`}var Et=String.raw`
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
`,be="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'";function ue(e){return kt(Object.assign({csp:be},e||{}))}function qe(e){let t={"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"};return String(e).replace(/[&<>"]/g,n=>t[n])}var St="whales-design";function Ve(e){return e.controlled===!0||!/^(MIT|Apache-2.0|BSD-2-Clause|BSD-3-Clause|ISC|0BSD)$/i.test(e.license||"")}function Je(e){return/\brequire\(\s*["']@cds["']\s*\)/.test(e||"")}function Xe(e){let t=e||{},n=Array.isArray(t.components)?t.components:[],o=Array.isArray(t.artboards)?t.artboards:[],a=t.pack||{},m=t.compiled&&typeof t.compiled=="object"?t.compiled:{},i=a.controlled===!0,k=i?a.includeCode===!0:!0,d={format:St,formatVersion:1,exportedAt:typeof t.exportedAt=="string"?t.exportedAt:new Date().toISOString(),from:{plugin:"dsh-agent-whales",version:typeof t.pluginVersion=="string"?t.pluginVersion:""},pack:{id:typeof a.id=="string"?a.id:"shadcn",version:typeof a.version=="string"?a.version:"",license:typeof a.license=="string"?a.license:"",controlled:i,embedded:k&&typeof a.bundle=="string"&&a.bundle!==""},entry:t.entry&&typeof t.entry.id=="string"?{kind:t.entry.kind==="artboard"?"artboard":"component",id:t.entry.id,title:String(t.entry.title||t.entry.id)}:null,components:n.map(s=>Ue({name:s.name,title:s.title,description:s.description,source:s.source,projectCss:s.projectCss,propsSchema:s.propsSchema,examples:s.examples,tweaks:s.tweaks,imports:s.imports})),artboards:o.map(s=>Ue({artboardId:s.artboardId,title:s.title,width:s.width==="mobile"?"mobile":"desktop",source:s.source,projectCss:s.projectCss,links:s.links}))},b={runtime:typeof t.runtime=="string"?t.runtime:"",srcdoc:typeof t.srcdoc=="string"?t.srcdoc:"",compiled:m,props:t.props||{},dependencies:t.dependencies||{},pack:k?{bundle:String(a.bundle||""),styles:String(a.styles||"")}:{bundle:"",styles:""}},y=t.previewOnly?'<script type="application/json" id="whales-design-preview">':'<script type="application/vnd.whales.design+json" id="whales-design">',S=d.entry!==null?d.entry.title+" \xB7 whales design":"whales design";return['<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">','<meta name="viewport" content="width=device-width,initial-scale=1">','<meta name="generator" content="dsh-agent-whales \u7EC4\u4EF6\u5DE5\u574A">',"<title>"+ce(S)+"</title>","<style>html,body{margin:0;padding:0;background:#f6f8fb}iframe{display:block;border:0;background:#fff;margin:0 auto}#whales-design-root{overflow-x:auto}.wds-missing{border:1px dashed #c4c4c4;border-radius:6px;padding:8px 10px;margin:8px;font:12px system-ui;color:#888;background:#fafafa}</style>","</head><body>",'<div id="whales-design-static" style="font:13px/1.7 system-ui,-apple-system,Segoe UI,sans-serif;color:#1e2430;padding:16px;background:#fff;border-bottom:1px solid #dce2ee"><div style="font-size:16px;font-weight:600">'+ce(S)+'</div><div style="color:#78839a;font-size:12px;margin-top:2px">whales design \xB7 \u5BFC\u51FA\u4E8E '+ce(String(d.exportedAt).slice(0,19).replace("T"," "))+'</div><div style="margin-top:8px">\u7EC4\u4EF6 '+n.length+" \u4E2A"+(o.length>0?" \xB7 \u753B\u677F "+o.length+" \u4E2A":"")+"</div>"+(n.length>0?'<div style="color:#5b6577;margin-top:4px">'+ce(n.map(s=>s.name).join("\u3001"))+"</div>":"")+'<div style="margin-top:8px;color:'+(!d.pack.embedded&&i?"#b45309":"#5b6577")+'">\u7EC4\u4EF6\u5305\uFF1A'+ce(String(a.id||"shadcn"))+(a.license?"\uFF08"+ce(String(a.license))+"\uFF09":"")+(i&&a.includeCode!==!0?" \xB7 \u672A\u5185\u5D4C\u4EE3\u7801":"")+'</div><noscript><div class="wds-missing">\u4EA4\u4E92\u9884\u89C8\u9700\u8981\u542F\u7528\u811A\u672C\u3002'+(t.previewOnly?"":"\u6E90\u7801\u53EF\u5728 #whales-design \u6BB5\u4E2D\u67E5\u770B\u3002")+"</div></noscript></div>",'<div id="whales-design-root"></div>',y+Fe(d)+"<\/script>",'<script type="application/json" id="whales-design-boot">'+Fe(b)+"<\/script>","<script>"+Rt+"<\/script>","</body></html>"].join("")}var Rt=String.raw`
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
`;function Fe(e){return JSON.stringify(e).replace(/</g,"\\u003c").replace(/\u2028/g,"\\u2028").replace(/\u2029/g,"\\u2029")}function ce(e){return String(e).replace(/[&<>"']/g,t=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[t])}function Ue(e){let t={};for(let n of Object.keys(e))e[n]!==void 0&&(t[n]=e[n]);return t}var te=require("react");function Ct(e,t){return(Array.from(String(e||"").replace(/[<>:"/\\|?*\p{Cc}\p{Cf}]/gu,"-").replace(/^[.\s]+|[.\s]+$/g,"")).slice(0,100).join("")||"DSH")+"."+t}function Ie(e){return String(e).replace(/[&<>"']/g,t=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[t])}function Ae(e,t,n,o){let a=typeof n=="string"&&t==="png"?n:URL.createObjectURL(new Blob([n],{type:o})),m=document.createElement("a");m.href=a,m.download=Ct(e,t),document.body.append(m);try{m.click()}finally{m.remove(),a.startsWith("blob:")&&setTimeout(()=>URL.revokeObjectURL(a),1e3)}}function It(){let e=window.open("","_blank");return e&&(e.opener=null),e}async function $e(e,t){var n;e.closed||(e.document.open(),e.document.write(t),e.document.close(),await Promise.all(Array.from(e.document.images,o=>o.decode())),await((n=e.document.fonts)==null?void 0:n.ready),e.closed||(e.focus(),e.print()))}function Ge({target:e,options:t,labels:n,runExport:o}){let[a,m]=(0,te.useState)(!1),[i,k]=(0,te.useState)("");(0,te.useEffect)(()=>{k("")},[e]);async function d(b){let y=b.currentTarget.value;if(!y)return;let S=null;k(""),m(!0);try{if(y==="pdf"&&(S=It()),y==="pdf"&&!S)throw new Error(n.popup);await o(y,S)}catch(s){S==null||S.close(),k((s==null?void 0:s.message)||n.failed)}finally{m(!1)}}return(0,te.createElement)("span",{className:"nodrag nopan",onClick:b=>b.stopPropagation()},(0,te.createElement)("select",{className:"daw-wb-select",value:"",disabled:a,"aria-label":n.action,onChange:d},(0,te.createElement)("option",{value:"",disabled:!0},a?n.working:n.action),t.map(([b,y])=>(0,te.createElement)("option",{key:b,value:b},y))),i?(0,te.createElement)("span",{role:"alert",style:{display:"block",whiteSpace:"normal"}},i):null)}var{useCallback:Te,useEffect:ie,useMemo:At,useRef:F,useState:B}=r,J="/agent-whales/api",Tt=`var t=require("react/jsx-runtime"),d=(...e)=>e.filter(Boolean).join(" ");var i={default:"border-transparent bg-primary text-primary-foreground shadow",secondary:"border-transparent bg-secondary text-secondary-foreground",outline:"text-foreground",destructive:"border-transparent bg-destructive text-destructive-foreground shadow"},c={info:"bg-background text-foreground",success:"border-emerald-500/50 text-emerald-700 bg-emerald-50",warning:"border-amber-500/50 text-amber-800 bg-amber-50",error:"border-destructive/50 text-destructive bg-red-50"},o="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",x="text-sm font-medium leading-none";var m={default:"bg-primary text-primary-foreground shadow hover:bg-primary/90",primary:"bg-primary text-primary-foreground shadow hover:bg-primary/90",secondary:"bg-secondary text-secondary-foreground shadow-sm hover:bg-secondary/80",outline:"border border-input bg-background shadow-sm hover:bg-accent hover:text-accent-foreground",ghost:"hover:bg-accent hover:text-accent-foreground",destructive:"bg-destructive text-destructive-foreground shadow-sm hover:bg-destructive/90"},g="rounded-lg border bg-background text-foreground shadow-sm",h=({className:e,children:r,header:a,footer:l,...n})=>(0,t.jsxs)("div",{className:d(g,e),...n,children:[a?(0,t.jsx)("div",{className:"flex flex-col gap-1 p-5 pb-2",children:a}):null,(0,t.jsx)("div",{className:"p-5",children:r}),l?(0,t.jsx)("div",{className:"flex items-center p-5 pt-0",children:l}):null]}),u={Button:({variant:e="default",className:r,children:a,...l})=>(0,t.jsx)("button",{type:"button",className:d("inline-flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-md px-4 py-2 text-sm font-medium transition-colors",m[e]||m.default,r),...l,children:a}),Input:({className:e,...r})=>(0,t.jsx)("input",{className:d(o,e),...r}),Textarea:({className:e,rows:r=3,...a})=>(0,t.jsx)("textarea",{rows:r,className:d(o,"min-h-[72px] h-auto py-2",e),...a}),Select:({options:e,className:r,...a})=>{let l=(Array.isArray(e)?e:[]).map(n=>{let s=n&&n.value!==void 0?n.value:n,f=n&&n.label!==void 0?n.label:String(s);return{value:String(s),text:String(f)}});return(0,t.jsx)("select",{className:d(o,r),...a,children:l.map(n=>(0,t.jsx)("option",{value:n.value,children:n.text},n.value))})},Label:({className:e,children:r,...a})=>(0,t.jsx)("label",{className:d(x,e),...a,children:r}),Badge:({variant:e="default",className:r,children:a,...l})=>(0,t.jsx)("span",{className:d("inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold",i[e]||i.default,r),...l,children:a}),Card:h,CardHeader:({className:e,children:r})=>(0,t.jsx)("div",{className:d("flex flex-col gap-1 p-5 pb-2",e),children:r}),CardTitle:({className:e,children:r})=>(0,t.jsx)("div",{className:d("text-lg font-semibold leading-none tracking-tight",e),children:r}),CardDescription:({className:e,children:r})=>(0,t.jsx)("div",{className:d("text-sm text-muted-foreground",e),children:r}),CardContent:({className:e,children:r})=>(0,t.jsx)("div",{className:d("p-5",e),children:r}),Separator:({className:e})=>(0,t.jsx)("hr",{className:d("my-2 border-border",e)}),Alert:({tone:e="info",title:r,children:a,className:l})=>(0,t.jsxs)("div",{role:"alert",className:d("relative w-full rounded-lg border p-4 text-sm",c[e]||c.info,l),children:[r?(0,t.jsx)("div",{className:"mb-1 font-medium",children:r}):null,a?(0,t.jsx)("div",{children:a}):null]}),Table:({columns:e,rows:r,rowKey:a})=>(0,t.jsx)("div",{className:"w-full overflow-auto rounded-lg border",children:(0,t.jsxs)("table",{className:"w-full caption-bottom text-sm",children:[(0,t.jsx)("thead",{children:(0,t.jsx)("tr",{className:"border-b bg-muted/50",children:(e||[]).map(l=>(0,t.jsx)("th",{className:"h-10 px-3 text-left align-middle font-medium text-muted-foreground",children:l.header},l.key))})}),(0,t.jsx)("tbody",{children:(r||[]).map((l,n)=>(0,t.jsx)("tr",{className:"border-b transition-colors hover:bg-muted/50",children:(e||[]).map(s=>(0,t.jsx)("td",{className:"p-3 align-middle",children:typeof s.render=="function"?s.render(l):String(l[s.key]===void 0?"":l[s.key])},s.key))},typeof a=="function"?a(l,n):n))})]})}),Tabs:({items:e,value:r,onChange:a})=>(0,t.jsxs)("div",{className:"flex flex-col gap-3",children:[(0,t.jsx)("div",{className:"flex gap-1 border-b",children:(e||[]).map(l=>(0,t.jsx)("button",{type:"button",onClick:()=>{typeof a=="function"&&a(l.key)},className:d("px-3 py-2 text-sm font-medium",l.key===r?"border-b-2 border-primary text-foreground":"text-muted-foreground hover:text-foreground"),children:l.label},l.key))}),(0,t.jsx)("div",{children:(e||[]).filter(l=>l.key===r).map(l=>(0,t.jsx)("div",{children:l.content},l.key))})]}),Switch:({checked:e,onChange:r,className:a})=>(0,t.jsx)("button",{type:"button",role:"switch","aria-checked":!!e,onClick:()=>{typeof r=="function"&&r(!e)},className:d("relative inline-flex h-5 w-9 items-center rounded-full transition-colors",e?"bg-primary":"bg-input",a),children:(0,t.jsx)("span",{className:d("block size-4 rounded-full bg-background shadow transition-transform",e?"translate-x-4":"translate-x-0.5")})}),Checkbox:({checked:e,onChange:r,className:a,...l})=>(0,t.jsx)("input",{type:"checkbox",checked:!!e,onChange:n=>{typeof r=="function"&&r(n.target.checked)},className:d("size-4 rounded border-input accent-primary",a),...l}),EmptyState:({title:e="\\u8FD8\\u6CA1\\u6709\\u6570\\u636E",hint:r,className:a})=>(0,t.jsxs)("div",{className:d("flex flex-col items-center justify-center gap-1 rounded-lg border border-dashed p-8 text-center",a),children:[(0,t.jsx)("div",{className:"text-sm font-medium text-foreground",children:e}),r?(0,t.jsx)("div",{className:"text-xs text-muted-foreground",children:r}):null]}),Progress:({value:e=0,className:r})=>(0,t.jsx)("div",{className:d("h-2 w-full overflow-hidden rounded-full bg-muted",r),children:(0,t.jsx)("div",{className:"h-full bg-primary transition-all",style:{width:Math.max(0,Math.min(100,Number(e)||0))+"%"}})}),Avatar:({name:e="",className:r})=>(0,t.jsx)("span",{className:d("inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground",r),children:String(e).trim().slice(0,1)||"?"}),Title:({level:e=2,className:r,children:a})=>(0,t.jsx)("h"+(Number(e)>=1&&Number(e)<=6?e:2),{className:d("font-semibold tracking-tight",r),children:a}),Text:({tone:e="default",className:r,children:a})=>(0,t.jsx)("p",{className:d("text-sm leading-7",e==="muted"?"text-muted-foreground":"text-foreground",r),children:a}),Stack:({gap:e=3,className:r,children:a})=>(0,t.jsx)("div",{className:d("flex flex-col",e===1?"gap-1":e===2?"gap-2":e===4?"gap-4":"gap-3",r),children:a}),Row:({gap:e=2,className:r,children:a})=>(0,t.jsx)("div",{className:d("flex flex-row items-center",e===1?"gap-1":e===3?"gap-3":e===4?"gap-4":"gap-2",r),children:a})};module.exports={raw:u};
`,Nt=`*, ::before, ::after {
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
`,Mt='(()=>{function be(e,t){return e[13]=1,e[14]=t>>8,e[15]=t&255,e[16]=t>>8,e[17]=t&255,e}var ee=112,te=72,re=89,ne=115,M;function Se(){let e=new Int32Array(256);for(let t=0;t<256;t++){let r=t;for(let n=0;n<8;n++)r=r&1?3988292384^r>>>1:r>>>1;e[t]=r}return e}function Ee(e){let t=-1;M||(M=Se());for(let r=0;r<e.length;r++)t=M[(t^e[r])&255]^t>>>8;return t^-1}function Ce(e){let t=e.length-1;for(let r=t;r>=4;r--)if(e[r-4]===9&&e[r-3]===ee&&e[r-2]===te&&e[r-1]===re&&e[r]===ne)return r-3;return 0}function ve(e,t,r=!1){let n=new Uint8Array(13);t*=39.3701,n[0]=ee,n[1]=te,n[2]=re,n[3]=ne,n[4]=t>>>24,n[5]=t>>>16,n[6]=t>>>8,n[7]=t&255,n[8]=n[4],n[9]=n[5],n[10]=n[6],n[11]=n[7],n[12]=1;let s=Ee(n),a=new Uint8Array(4);if(a[0]=s>>>24,a[1]=s>>>16,a[2]=s>>>8,a[3]=s&255,r){let i=Ce(e);return e.set(n,i),e.set(a,i+13),e}else{let i=new Uint8Array(4);i[0]=0,i[1]=0,i[2]=0,i[3]=9;let o=new Uint8Array(54);return o.set(e,0),o.set(i,33),o.set(n,37),o.set(a,50),o}}var Te="AAlwSFlz",Ae="AAAJcEhZ",Ne="AAAACXBI";function Ie(e){let t=e.indexOf(Te);return t===-1&&(t=e.indexOf(Ae)),t===-1&&(t=e.indexOf(Ne)),t}var oe="[modern-screenshot]",T=typeof window!="undefined",ke=T&&"Worker"in window,Re=T&&"atob"in window,xe=T&&"btoa"in window,Z,O=T?(Z=window.navigator)==null?void 0:Z.userAgent:"",ae=O.includes("Chrome"),_=O.includes("AppleWebKit")&&!ae,q=O.includes("Firefox"),De=e=>e&&"__CONTEXT__"in e,Pe=e=>e.constructor.name==="CSSFontFaceRule",_e=e=>e.constructor.name==="CSSImportRule",v=e=>e.nodeType===1,P=e=>typeof e.className=="object",se=e=>e.tagName==="image",Ue=e=>e.tagName==="use",R=e=>v(e)&&typeof e.style!="undefined"&&!P(e),Fe=e=>e.nodeType===8,$e=e=>e.nodeType===3,k=e=>e.tagName==="IMG",U=e=>e.tagName==="VIDEO",Be=e=>e.tagName==="CANVAS",Me=e=>e.tagName==="TEXTAREA",Le=e=>e.tagName==="INPUT",Oe=e=>e.tagName==="STYLE",qe=e=>e.tagName==="SCRIPT",je=e=>e.tagName==="SELECT",We=e=>e.tagName==="SLOT",Ve=e=>e.tagName==="IFRAME",He=(...e)=>console.warn(oe,...e);function ze(e){var r;let t=(r=e==null?void 0:e.createElement)==null?void 0:r.call(e,"canvas");return t&&(t.height=t.width=1),!!t&&"toDataURL"in t&&!!t.toDataURL("image/webp").includes("image/webp")}var L=e=>e.startsWith("data:");function ie(e,t){if(e.match(/^[a-z]+:\\/\\//i))return e;if(T&&e.match(/^\\/\\//))return window.location.protocol+e;if(e.match(/^[a-z]+:/i)||!T)return e;let r=F().implementation.createHTMLDocument(),n=r.createElement("base"),s=r.createElement("a");return r.head.appendChild(n),r.body.appendChild(s),t&&(n.href=t),s.href=e,s.href}function F(e){var t;return(t=e&&v(e)?e==null?void 0:e.ownerDocument:e)!=null?t:window.document}var $="http://www.w3.org/2000/svg";function Xe(e,t,r){let n=F(r).createElementNS($,"svg");return n.setAttributeNS(null,"width",e.toString()),n.setAttributeNS(null,"height",t.toString()),n.setAttributeNS(null,"viewBox",`0 0 ${e} ${t}`),n}function Ge(e,t){let r=new XMLSerializer().serializeToString(e);return t&&(r=r.replace(/[\\u0000-\\u0008\\v\\f\\u000E-\\u001F\\uD800-\\uDFFF\\uFFFE\\uFFFF]/gu,"")),`data:image/svg+xml;charset=utf-8,${encodeURIComponent(r)}`}function Ye(e,t){return new Promise((r,n)=>{let s=new FileReader;s.onload=()=>r(s.result),s.onerror=()=>n(s.error),s.onabort=()=>n(new Error(`Failed read blob to ${t}`)),t==="dataUrl"?s.readAsDataURL(e):t==="arrayBuffer"&&s.readAsArrayBuffer(e)})}var Je=e=>Ye(e,"dataUrl");function I(e,t){let r=F(t).createElement("img");return r.decoding="sync",r.loading="eager",r.src=e,r}function x(e,t){return new Promise(r=>{let{timeout:n,ownerDocument:s,onError:a,onWarn:i}=t!=null?t:{},o=typeof e=="string"?I(e,F(s)):e,c=null,u=null;function l(){r(o),c&&clearTimeout(c),u==null||u()}if(n&&(c=setTimeout(l,n)),U(o)){let g=o.currentSrc||o.src;if(!g)return o.poster?x(o.poster,t).then(r):l();if(o.readyState>=2)return l();let f=l,d=p=>{i==null||i("Failed video load",g,p),a==null||a(p),l()};u=()=>{o.removeEventListener("loadeddata",f),o.removeEventListener("error",d)},o.addEventListener("loadeddata",f,{once:!0}),o.addEventListener("error",d,{once:!0})}else{let g=se(o)?o.href.baseVal:o.currentSrc||o.src;if(!g)return l();let f=async()=>{if(k(o)&&"decode"in o)try{await o.decode()}catch(p){i==null||i("Failed to decode image, trying to render anyway",o.dataset.originalSrc||g,p)}l()},d=p=>{i==null||i("Failed image load",o.dataset.originalSrc||g,p),l()};if(k(o)&&o.complete)return f();u=()=>{o.removeEventListener("load",f),o.removeEventListener("error",d)},o.addEventListener("load",f,{once:!0}),o.addEventListener("error",d,{once:!0})}})}async function Ke(e,t){R(e)&&(k(e)||U(e)?await x(e,t):await Promise.all(["img","video"].flatMap(r=>Array.from(e.querySelectorAll(r)).map(n=>x(n,t)))))}var le=(function(){let t=0,r=()=>`0000${(Math.random()*36**4<<0).toString(36)}`.slice(-4);return()=>(t+=1,`u${r()}${t}`)})();function ce(e){return e==null?void 0:e.split(",").map(t=>t.trim().replace(/"|\'/g,"").toLowerCase()).filter(Boolean)}var X=0;function Qe(e){let t=`${oe}[#${X}]`;return X++,{time:r=>e&&console.time(`${t} ${r}`),timeEnd:r=>e&&console.timeEnd(`${t} ${r}`),warn:(...r)=>e&&He(...r)}}function Ze(e){return{cache:e?"no-cache":"force-cache"}}async function B(e,t){return De(e)?e:j(e,{...t,autoDestruct:!0})}async function j(e,t){var d,p,m,w,y;let{scale:r=1,workerUrl:n,workerNumber:s=1}=t||{},a=!!(t!=null&&t.debug),i=(d=t==null?void 0:t.features)!=null?d:!0,o=(p=e.ownerDocument)!=null?p:T?window.document:void 0,c=(w=(m=e.ownerDocument)==null?void 0:m.defaultView)!=null?w:T?window:void 0,u=new Map,l={width:0,height:0,quality:1,type:"image/png",scale:r,backgroundColor:null,style:null,filter:null,maximumCanvasSize:0,timeout:3e4,progress:null,debug:a,fetch:{requestInit:Ze((y=t==null?void 0:t.fetch)==null?void 0:y.bypassingCache),placeholderImage:"data:image/png;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",bypassingCache:!1,...t==null?void 0:t.fetch},fetchFn:null,font:{},drawImageInterval:100,workerUrl:null,workerNumber:s,onCloneNode:null,onEmbedNode:null,onCreateForeignObjectSvg:null,includeStyleProperties:null,autoDestruct:!1,...t,__CONTEXT__:!0,log:Qe(a),node:e,ownerDocument:o,ownerWindow:c,dpi:r===1?null:96*r,svgStyleElement:ue(o),svgDefsElement:o==null?void 0:o.createElementNS($,"defs"),svgStyles:new Map,defaultComputedStyles:new Map,workers:[...Array.from({length:ke&&n&&s?s:0})].map(()=>{try{let h=new Worker(n);return h.onmessage=async b=>{var C,A,N,z;let{url:S,result:E}=b.data;E?(A=(C=u.get(S))==null?void 0:C.resolve)==null||A.call(C,E):(z=(N=u.get(S))==null?void 0:N.reject)==null||z.call(N,new Error(`Error receiving message from worker: ${S}`))},h.onmessageerror=b=>{var E,C;let{url:S}=b.data;(C=(E=u.get(S))==null?void 0:E.reject)==null||C.call(E,new Error(`Error receiving message from worker: ${S}`))},h}catch(h){return l.log.warn("Failed to new Worker",h),null}}).filter(Boolean),fontFamilies:new Map,fontCssTexts:new Map,acceptOfImage:`${[ze(o)&&"image/webp","image/svg+xml","image/*","*/*"].filter(Boolean).join(",")};q=0.8`,requests:u,drawImageCount:0,tasks:[],features:i,isEnable:h=>{var b,S;return h==="restoreScrollPosition"?typeof i=="boolean"?!1:(b=i[h])!=null?b:!1:typeof i=="boolean"?i:(S=i[h])!=null?S:!0}};l.log.time("wait until load"),await Ke(e,{timeout:l.timeout,onWarn:l.log.warn}),l.log.timeEnd("wait until load");let{width:g,height:f}=et(e,l);return l.width=g,l.height=f,l}function ue(e){if(!e)return;let t=e.createElement("style"),r=t.ownerDocument.createTextNode(`\n.______background-clip--text {\n  background-clip: text;\n  -webkit-background-clip: text;\n}\n`);return t.appendChild(r),t}function et(e,t){let{width:r,height:n}=t;if(v(e)&&(!r||!n)){let s=e.getBoundingClientRect();r=r||s.width||Number(e.getAttribute("width"))||0,n=n||s.height||Number(e.getAttribute("height"))||0}return{width:r,height:n}}async function tt(e,t){let{log:r,timeout:n,drawImageCount:s,drawImageInterval:a}=t;r.time("image to canvas");let i=await x(e,{timeout:n,onWarn:t.log.warn}),{canvas:o,context2d:c}=rt(e.ownerDocument,t),u=()=>{try{c==null||c.drawImage(i,0,0,o.width,o.height)}catch(l){t.log.warn("Failed to drawImage",l)}};if(u(),t.isEnable("fixSvgXmlDecode"))for(let l=0;l<s;l++)await new Promise(g=>{setTimeout(()=>{u(),g()},l+a)});return t.drawImageCount=0,r.timeEnd("image to canvas"),o}function rt(e,t){let{width:r,height:n,scale:s,backgroundColor:a,maximumCanvasSize:i}=t,o=e.createElement("canvas");o.width=Math.floor(r*s),o.height=Math.floor(n*s),o.style.width=`${r}px`,o.style.height=`${n}px`,i&&(o.width>i||o.height>i)&&(o.width>i&&o.height>i?o.width>o.height?(o.height*=i/o.width,o.width=i):(o.width*=i/o.height,o.height=i):o.width>i?(o.height*=i/o.width,o.width=i):(o.width*=i/o.height,o.height=i));let c=o.getContext("2d");return c&&a&&(c.fillStyle=a,c.fillRect(0,0,o.width,o.height)),{canvas:o,context2d:c}}function fe(e,t){if(e.ownerDocument)try{let a=e.toDataURL();if(a!=="data:,")return I(a,e.ownerDocument)}catch(a){t.log.warn("Failed to clone canvas",a)}let r=e.cloneNode(!1),n=e.getContext("2d"),s=r.getContext("2d");try{return n&&s&&s.putImageData(n.getImageData(0,0,e.width,e.height),0,0),r}catch(a){t.log.warn("Failed to clone canvas",a)}return r}function nt(e,t){var r;try{if((r=e==null?void 0:e.contentDocument)!=null&&r.body)return W(e.contentDocument.body,t)}catch(n){t.log.warn("Failed to clone iframe",n)}return e.cloneNode(!1)}function ot(e){let t=e.cloneNode(!1);return e.currentSrc&&e.currentSrc!==e.src&&(t.src=e.currentSrc,t.srcset=""),t.loading==="lazy"&&(t.loading="eager"),t}async function at(e,t){if(e.ownerDocument&&!e.currentSrc&&e.poster)return I(e.poster,e.ownerDocument);let r=e.cloneNode(!1);r.crossOrigin="anonymous",e.currentSrc&&e.currentSrc!==e.src&&(r.src=e.currentSrc);let n=r.ownerDocument;if(n){let s=!0;if(await x(r,{onError:()=>s=!1,onWarn:t.log.warn}),!s)return e.poster?I(e.poster,e.ownerDocument):r;r.currentTime=e.currentTime,await new Promise(i=>{r.addEventListener("seeked",i,{once:!0})});let a=n.createElement("canvas");a.width=e.offsetWidth,a.height=e.offsetHeight;try{let i=a.getContext("2d");i&&i.drawImage(r,0,0,a.width,a.height)}catch(i){return t.log.warn("Failed to clone video",i),e.poster?I(e.poster,e.ownerDocument):r}return fe(a,t)}return r}function st(e,t){return Be(e)?fe(e,t):Ve(e)?nt(e,t):k(e)?ot(e):U(e)?at(e,t):e.cloneNode(!1)}function it(e){var r;let t=e.sandbox;if(!t){let{ownerDocument:n}=e;try{n&&(t=n.createElement("iframe"),t.id=`__SANDBOX__-${le()}`,t.width="0",t.height="0",t.style.visibility="hidden",t.style.position="fixed",n.body.appendChild(t),(r=t.contentWindow)==null||r.document.write(\'<!DOCTYPE html><meta charset="UTF-8"><title></title><body>\'),e.sandbox=t)}catch(s){e.log.warn("Failed to getSandBox",s)}}return t}var lt=["width","height","-webkit-text-fill-color"],ct=["stroke","fill"];function ge(e,t,r){let{defaultComputedStyles:n}=r,s=e.nodeName.toLowerCase(),a=P(e)&&s!=="svg",i=a?ct.map(m=>[m,e.getAttribute(m)]).filter(([,m])=>m!==null):[],o=[a&&"svg",s,i.map((m,w)=>`${m}=${w}`).join(","),t].filter(Boolean).join(":");if(n.has(o))return n.get(o);let c=it(r),u=c==null?void 0:c.contentWindow;if(!u)return new Map;let l=u==null?void 0:u.document,g,f;a?(g=l.createElementNS($,"svg"),f=g.ownerDocument.createElementNS(g.namespaceURI,s),i.forEach(([m,w])=>{f.setAttributeNS(null,m,w)}),g.appendChild(f)):g=f=l.createElement(s),f.textContent=" ",l.body.appendChild(g);let d=u.getComputedStyle(f,t),p=new Map;for(let m=d.length,w=0;w<m;w++){let y=d.item(w);lt.includes(y)||p.set(y,d.getPropertyValue(y))}return l.body.removeChild(g),n.set(o,p),p}function de(e,t,r){var o;let n=new Map,s=[],a=new Map;if(r)for(let c of r)i(c);else for(let c=e.length,u=0;u<c;u++){let l=e.item(u);i(l)}for(let c=s.length,u=0;u<c;u++)(o=a.get(s[u]))==null||o.forEach((l,g)=>n.set(g,l));function i(c){let u=e.getPropertyValue(c),l=e.getPropertyPriority(c),g=c.lastIndexOf("-"),f=g>-1?c.substring(0,g):void 0;if(f){let d=a.get(f);d||(d=new Map,a.set(f,d)),d.set(c,[u,l])}t.get(c)===u&&!l||(f?s.push(f):n.set(c,[u,l]))}return n}function ut(e,t,r,n){var g,f,d,p;let{ownerWindow:s,includeStyleProperties:a,currentParentNodeStyle:i}=n,o=t.style,c=s.getComputedStyle(e),u=ge(e,null,n);i==null||i.forEach((m,w)=>{u.delete(w)});let l=de(c,u,a);l.delete("transition-property"),l.delete("all"),l.delete("d"),l.delete("content"),r&&(l.delete("margin-top"),l.delete("margin-right"),l.delete("margin-bottom"),l.delete("margin-left"),l.delete("margin-block-start"),l.delete("margin-block-end"),l.delete("margin-inline-start"),l.delete("margin-inline-end"),l.set("box-sizing",["border-box",""])),((g=l.get("background-clip"))==null?void 0:g[0])==="text"&&t.classList.add("______background-clip--text"),ae&&(l.has("font-kerning")||l.set("font-kerning",["normal",""]),(((f=l.get("overflow-x"))==null?void 0:f[0])==="hidden"||((d=l.get("overflow-y"))==null?void 0:d[0])==="hidden")&&((p=l.get("text-overflow"))==null?void 0:p[0])==="ellipsis"&&e.scrollWidth===e.clientWidth&&l.set("text-overflow",["clip",""]));for(let m=o.length,w=0;w<m;w++)o.removeProperty(o.item(w));return l.forEach(([m,w],y)=>{o.setProperty(y,m,w)}),l}function ft(e,t){(Me(e)||Le(e)||je(e))&&t.setAttribute("value",e.value)}var gt=[":before",":after"],dt=[":-webkit-scrollbar",":-webkit-scrollbar-button",":-webkit-scrollbar-thumb",":-webkit-scrollbar-track",":-webkit-scrollbar-track-piece",":-webkit-scrollbar-corner",":-webkit-resizer"];function mt(e,t,r,n,s){let{ownerWindow:a,svgStyleElement:i,svgStyles:o,currentNodeStyle:c}=n;if(!i||!a)return;function u(l){var b;let g=a.getComputedStyle(e,l),f=g.getPropertyValue("content");if(!f||f==="none")return;s==null||s(f),f=f.replace(/(\')|(")|(counter\\(.+\\))/g,"");let d=[le()],p=ge(e,l,n);c==null||c.forEach((S,E)=>{p.delete(E)});let m=de(g,p,n.includeStyleProperties);m.delete("content"),m.delete("-webkit-locale"),((b=m.get("background-clip"))==null?void 0:b[0])==="text"&&t.classList.add("______background-clip--text");let w=[`content: \'${f}\';`];if(m.forEach(([S,E],C)=>{w.push(`${C}: ${S}${E?" !important":""};`)}),w.length===1)return;try{t.className=[t.className,...d].join(" ")}catch(S){n.log.warn("Failed to copyPseudoClass",S);return}let y=w.join(`\n  `),h=o.get(y);h||(h=[],o.set(y,h)),h.push(`.${d[0]}:${l}`)}gt.forEach(u),r&&dt.forEach(u)}var G=new Set(["symbol"]);async function Y(e,t,r,n,s){if(v(r)&&(Oe(r)||qe(r))||n.filter&&!n.filter(r))return;G.has(t.nodeName)||G.has(r.nodeName)?n.currentParentNodeStyle=void 0:n.currentParentNodeStyle=n.currentNodeStyle;let a=await W(r,n,!1,s);n.isEnable("restoreScrollPosition")&&ht(e,a),t.appendChild(a)}async function J(e,t,r,n){var a,i;let s=(i=v(e)?(a=e.shadowRoot)==null?void 0:a.firstChild:void 0)!=null?i:e.firstChild;for(let o=s;o;o=o.nextSibling)if(!Fe(o))if(v(o)&&We(o)&&typeof o.assignedNodes=="function"){let c=o.assignedNodes();for(let u=0;u<c.length;u++)await Y(e,t,c[u],r,n)}else await Y(e,t,o,r,n)}function ht(e,t){if(!R(e)||!R(t))return;let{scrollTop:r,scrollLeft:n}=e;if(!r&&!n)return;let{transform:s}=t.style,a=new DOMMatrix(s),{a:i,b:o,c,d:u}=a;a.a=1,a.b=0,a.c=0,a.d=1,a.translateSelf(-n,-r),a.a=i,a.b=o,a.c=c,a.d=u,t.style.transform=a.toString()}function wt(e,t){let{backgroundColor:r,width:n,height:s,style:a}=t,i=e.style;if(r&&i.setProperty("background-color",r,"important"),n&&i.setProperty("width",`${n}px`,"important"),s&&i.setProperty("height",`${s}px`,"important"),a)for(let o in a)i[o]=a[o]}var pt=/^[\\w-:]+$/;async function W(e,t,r=!1,n){var c,u,l,g;let{ownerDocument:s,ownerWindow:a,fontFamilies:i}=t;if(s&&$e(e))return n&&/\\S/.test(e.data)&&n(e.data),s.createTextNode(e.data);if(s&&a&&v(e)&&(R(e)||P(e))){let f=await st(e,t);if(t.isEnable("removeAbnormalAttributes")){let h=f.getAttributeNames();for(let b=h.length,S=0;S<b;S++){let E=h[S];pt.test(E)||f.removeAttribute(E)}}let d=t.currentNodeStyle=ut(e,f,r,t);r&&wt(f,t);let p=!1;if(t.isEnable("copyScrollbar")){let h=[(c=d.get("overflow-x"))==null?void 0:c[0],(u=d.get("overflow-y"))==null?void 0:u[0]];p=h.includes("scroll")||(h.includes("auto")||h.includes("overlay"))&&(e.scrollHeight>e.clientHeight||e.scrollWidth>e.clientWidth)}let m=(l=d.get("text-transform"))==null?void 0:l[0],w=ce((g=d.get("font-family"))==null?void 0:g[0]),y=w?h=>{m==="uppercase"?h=h.toUpperCase():m==="lowercase"?h=h.toLowerCase():m==="capitalize"&&(h=h[0].toUpperCase()+h.substring(1)),w.forEach(b=>{let S=i.get(b);S||i.set(b,S=new Set),h.split("").forEach(E=>S.add(E))})}:void 0;return mt(e,f,p,t,y),ft(e,f),U(e)||await J(e,f,t,y),f}let o=e.cloneNode(!1);return await J(e,o,t),o}function V(e){if(e.ownerDocument=void 0,e.ownerWindow=void 0,e.svgStyleElement=void 0,e.svgDefsElement=void 0,e.svgStyles.clear(),e.defaultComputedStyles.clear(),e.sandbox){try{e.sandbox.remove()}catch(t){e.log.warn("Failed to destroyContext",t)}e.sandbox=void 0}e.workers=[],e.fontFamilies.clear(),e.fontCssTexts.clear(),e.requests.clear(),e.tasks=[]}function yt(e){let{url:t,timeout:r,responseType:n,...s}=e,a=new AbortController,i=r?setTimeout(()=>a.abort(),r):void 0;return fetch(t,{signal:a.signal,...s}).then(o=>{if(!o.ok)throw new Error("Failed fetch, not 2xx response",{cause:o});switch(n){case"arrayBuffer":return o.arrayBuffer();case"dataUrl":return o.blob().then(Je);default:return o.text()}}).finally(()=>clearTimeout(i))}function D(e,t){let{url:r,requestType:n="text",responseType:s="text",imageDom:a}=t,i=r,{timeout:o,acceptOfImage:c,requests:u,fetchFn:l,fetch:{requestInit:g,bypassingCache:f,placeholderImage:d},font:p,workers:m,fontFamilies:w}=e;n==="image"&&(_||q)&&e.drawImageCount++;let y=u.get(r);if(!y){f&&f instanceof RegExp&&f.test(i)&&(i+=(/\\?/.test(i)?"&":"?")+new Date().getTime());let h=n.startsWith("font")&&p&&p.minify,b=new Set;h&&n.split(";")[1].split(",").forEach(A=>{w.has(A)&&w.get(A).forEach(N=>b.add(N))});let S=h&&b.size,E={url:i,timeout:o,responseType:S?"arrayBuffer":s,headers:n==="image"?{accept:c}:void 0,...g};y={type:n,resolve:void 0,reject:void 0,response:null},y.response=(async()=>{if(l&&n==="image"){let C=await l(r);if(C)return C}return!_&&r.startsWith("http")&&m.length?new Promise((C,A)=>{m[u.size&m.length-1].postMessage({rawUrl:r,...E}),y.resolve=C,y.reject=A}):yt(E)})().catch(C=>{if(u.delete(r),n==="image"&&d)return e.log.warn("Failed to fetch image base64, trying to use placeholder image",i),typeof d=="string"?d:d(a);throw C}),u.set(r,y)}return y.response}async function me(e,t,r,n){if(!he(e))return e;for(let[s,a]of bt(e,t))try{let i=await D(r,{url:a,requestType:n?"image":"text",responseType:"dataUrl"});e=e.replace(St(s),`$1${i}$3`)}catch(i){r.log.warn("Failed to fetch css data url",s,i)}return e}function he(e){return/url\\(([\'"]?)([^\'"]+?)\\1\\)/.test(e)}var we=/url\\(([\'"]?)([^\'"]+?)\\1\\)/g;function bt(e,t){let r=[];return e.replace(we,(n,s,a)=>(r.push([a,ie(a,t)]),n)),r.filter(([n])=>!L(n))}function St(e){let t=e.replace(/([.*+?^${}()|\\[\\]\\/\\\\])/g,"\\\\$1");return new RegExp(`(url\\\\([\'"]?)(${t})([\'"]?\\\\))`,"g")}var Et=["background-image","border-image-source","-webkit-border-image","-webkit-mask-image","list-style-image"];function Ct(e,t){return Et.map(r=>{let n=e.getPropertyValue(r);return!n||n==="none"?null:((_||q)&&t.drawImageCount++,me(n,null,t,!0).then(s=>{!s||n===s||e.setProperty(r,s,e.getPropertyPriority(r))}))}).filter(Boolean)}function vt(e,t){if(k(e)){let r=e.currentSrc||e.src;if(!L(r))return[D(t,{url:r,imageDom:e,requestType:"image",responseType:"dataUrl"}).then(n=>{n&&(e.srcset="",e.dataset.originalSrc=r,e.src=n||"")})];(_||q)&&t.drawImageCount++}else if(P(e)&&!L(e.href.baseVal)){let r=e.href.baseVal;return[D(t,{url:r,imageDom:e,requestType:"image",responseType:"dataUrl"}).then(n=>{n&&(e.dataset.originalSrc=r,e.href.baseVal=n||"")})]}return[]}function Tt(e,t){var o;let{ownerDocument:r,svgDefsElement:n}=t,s=(o=e.getAttribute("href"))!=null?o:e.getAttribute("xlink:href");if(!s)return[];let[a,i]=s.split("#");if(i){let c=`#${i}`,u=r==null?void 0:r.querySelector(`svg ${c}`);if(a&&e.setAttribute("href",c),n!=null&&n.querySelector(c))return[];if(u)return n==null||n.appendChild(u.cloneNode(!0)),[];if(a)return[D(t,{url:a,responseType:"text"}).then(l=>{n==null||n.insertAdjacentHTML("beforeend",l)})]}return[]}function pe(e,t){let{tasks:r}=t;v(e)&&((k(e)||se(e))&&r.push(...vt(e,t)),Ue(e)&&r.push(...Tt(e,t))),R(e)&&r.push(...Ct(e.style,t)),e.childNodes.forEach(n=>{pe(n,t)})}async function At(e,t){let{ownerDocument:r,svgStyleElement:n,fontFamilies:s,fontCssTexts:a,tasks:i,font:o}=t;if(!(!r||!n||!s.size))if(o&&o.cssText){let c=Q(o.cssText,t);n.appendChild(r.createTextNode(`${c}\n`))}else{let c=Array.from(r.styleSheets).filter(l=>{try{return"cssRules"in l&&!!l.cssRules.length}catch(g){return t.log.warn(`Error while reading CSS rules from ${l.href}`,g),!1}});await Promise.all(c.flatMap(l=>Array.from(l.cssRules).map(async(g,f)=>{if(_e(g)){let d=f+1,p=g.href,m="";try{m=await D(t,{url:p,requestType:"text",responseType:"text"})}catch(y){t.log.warn(`Error fetch remote css import from ${p}`,y)}let w=m.replace(we,(y,h,b)=>y.replace(b,ie(b,p)));for(let y of It(w))try{l.insertRule(y,y.startsWith("@import")?d+=1:l.cssRules.length)}catch(h){t.log.warn("Error inserting rule from remote css import",{rule:y,error:h})}}}))),c.flatMap(l=>Array.from(l.cssRules)).filter(l=>{var g;return Pe(l)&&he(l.style.getPropertyValue("src"))&&((g=ce(l.style.getPropertyValue("font-family")))==null?void 0:g.some(f=>s.has(f)))}).forEach(l=>{let g=l,f=a.get(g.cssText);f?n.appendChild(r.createTextNode(`${f}\n`)):i.push(me(g.cssText,g.parentStyleSheet?g.parentStyleSheet.href:null,t).then(d=>{d=Q(d,t),a.set(g.cssText,d),n.appendChild(r.createTextNode(`${d}\n`))}))})}}var Nt=/(\\/\\*[\\s\\S]*?\\*\\/)/g,K=/((@.*?keyframes [\\s\\S]*?){([\\s\\S]*?}\\s*?)})/gi;function It(e){if(e==null)return[];let t=[],r=e.replace(Nt,"");for(;;){let a=K.exec(r);if(!a)break;t.push(a[0])}r=r.replace(K,"");let n=/@import[\\s\\S]*?url\\([^)]*\\)[\\s\\S]*?;/gi,s=new RegExp("((\\\\s*?(?:\\\\/\\\\*[\\\\s\\\\S]*?\\\\*\\\\/)?\\\\s*?@media[\\\\s\\\\S]*?){([\\\\s\\\\S]*?)}\\\\s*?})|(([\\\\s\\\\S]*?){([\\\\s\\\\S]*?)})","gi");for(;;){let a=n.exec(r);if(a)s.lastIndex=n.lastIndex;else if(a=s.exec(r),a)n.lastIndex=s.lastIndex;else break;t.push(a[0])}return t}var kt=/url\\([^)]+\\)\\s*format\\((["\']?)([^"\']+)\\1\\)/g,Rt=/src:\\s*(?:url\\([^)]+\\)\\s*format\\([^)]+\\)[,;]\\s*)+/g;function Q(e,t){let{font:r}=t,n=r?r==null?void 0:r.preferredFormat:void 0;return n?e.replace(Rt,s=>{for(;;){let[a,,i]=kt.exec(s)||[];if(!i)return"";if(i===n)return`src: ${a};`}}):e}async function xt(e,t){let r=await B(e,t);if(v(r.node)&&P(r.node))return r.node;let{ownerDocument:n,log:s,tasks:a,svgStyleElement:i,svgDefsElement:o,svgStyles:c,font:u,progress:l,autoDestruct:g,onCloneNode:f,onEmbedNode:d,onCreateForeignObjectSvg:p}=r;s.time("clone node");let m=await W(r.node,r,!0);if(i&&n){let S="";c.forEach((E,C)=>{S+=`${E.join(`,\n`)} {\n  ${C}\n}\n`}),i.appendChild(n.createTextNode(S))}s.timeEnd("clone node"),await(f==null?void 0:f(m)),u!==!1&&v(m)&&(s.time("embed web font"),await At(m,r),s.timeEnd("embed web font")),s.time("embed node"),pe(m,r);let w=a.length,y=0,h=async()=>{for(;;){let S=a.pop();if(!S)break;try{await S}catch(E){r.log.warn("Failed to run task",E)}l==null||l(++y,w)}};l==null||l(y,w),await Promise.all([...Array.from({length:4})].map(h)),s.timeEnd("embed node"),await(d==null?void 0:d(m));let b=Dt(m,r);return o&&b.insertBefore(o,b.children[0]),i&&b.insertBefore(i,b.children[0]),g&&V(r),await(p==null?void 0:p(b)),b}function Dt(e,t){let{width:r,height:n}=t,s=Xe(r,n,e.ownerDocument),a=s.ownerDocument.createElementNS(s.namespaceURI,"foreignObject");return a.setAttributeNS(null,"x","0%"),a.setAttributeNS(null,"y","0%"),a.setAttributeNS(null,"width","100%"),a.setAttributeNS(null,"height","100%"),a.append(e),s.appendChild(a),s}async function Pt(e,t){var i;let r=await B(e,t),n=await xt(r),s=Ge(n,r.isEnable("removeControlCharacter"));r.autoDestruct||(r.svgStyleElement=ue(r.ownerDocument),r.svgDefsElement=(i=r.ownerDocument)==null?void 0:i.createElementNS($,"defs"),r.svgStyles.clear());let a=I(s,n.ownerDocument);return await tt(a,r)}async function _t(e,t){let r=await B(e,t),{log:n,quality:s,type:a,dpi:i}=r,o=await Pt(r);n.time("canvas to data url");let c=o.toDataURL(a,s);if(["image/png","image/jpeg"].includes(a)&&i&&Re&&xe){let[u,l]=c.split(","),g=0,f=!1;if(a==="image/png"){let b=Ie(l);b>=0?(g=Math.ceil((b+28)/3)*4,f=!0):g=33/3*4}else a==="image/jpeg"&&(g=18/3*4);let d=l.substring(0,g),p=l.substring(g),m=window.atob(d),w=new Uint8Array(m.length);for(let b=0;b<w.length;b++)w[b]=m.charCodeAt(b);let y=a==="image/png"?ve(w,i,f):be(w,i),h=window.btoa(String.fromCharCode(...y));c=[u,",",h,p].join("")}return n.timeEnd("canvas to data url"),c}async function ye(e,t){return _t(await B(e,{...t,type:"image/png"}))}var H=class extends Map{has(){return!0}get(){return new Map}};globalThis.__whalesCapture=async(e,t)=>{let r=await j(e,{...t,type:"image/png"});r.defaultComputedStyles=new H;try{return await ye(r)}finally{V(r)}};})();\n',ye=new Map,we=new Map;function ve(e,t,n=!1){let o=new AbortController,a=setTimeout(()=>o.abort(),12e3);return fetch(e,{...t,signal:o.signal}).then(async m=>{if(n&&m.status===404)return"";if(!m.ok)throw new Error("\u8BBE\u8BA1\u8D44\u6E90\u52A0\u8F7D\u5931\u8D25\uFF08"+m.status+"\uFF09");return e.includes("/design/source?")?m.json():m.text()}).catch(m=>{throw o.signal.aborted?new Error("\u8BBE\u8BA1\u8D44\u6E90\u52A0\u8F7D\u8D85\u65F6\uFF0C\u8BF7\u91CD\u65B0\u6E32\u67D3"):m}).finally(()=>clearTimeout(a))}function pe(){let e="runtime";if(ye.has(e))return ye.get(e);let t=ve(J+"/design/runtime.js");return ye.set(e,t),t.catch(()=>ye.delete(e)),t}function fe(e){let t=typeof e=="string"&&e!==""?e:"shadcn";if(we.has(t))return we.get(t);let n=J+"/component-packs/"+encodeURIComponent(t),o=(async()=>{if(t==="shadcn")return{bundle:Tt,styles:Nt,api:null,builtin:!0};let[a,m]=await Promise.all([ve(n+"/bundle.js").catch(i=>{throw new Error("\u7EC4\u4EF6\u5305\u300C"+t+"\u300D\u52A0\u8F7D\u5931\u8D25\uFF1A"+i.message)}),ve(n+"/styles.css",void 0,!0).catch(i=>{throw new Error("\u7EC4\u4EF6\u5305\u300C"+t+"\u300D\u7684\u6837\u5F0F\u8868\u52A0\u8F7D\u5931\u8D25\uFF1A"+i.message)})]);return{bundle:a,styles:m,api:null,builtin:!1}})();return we.set(t,o),o.catch(()=>we.delete(t)),o}var Ye=0;function le(){Ye+=1;let e=new Uint8Array(16);if(typeof crypto!="undefined"&&typeof crypto.getRandomValues=="function")crypto.getRandomValues(e);else for(let t=0;t<e.length;t+=1)e[t]=Math.floor(Math.random()*256);return Array.from(e,t=>t.toString(16).padStart(2,"0")).join("")+"-"+Ye}function Ee(e,t){let n=t||{},o="",a=!1,m=!1,i=!1,k=null,d=null,b=null,y=null,S=new Set,s=le(),f=n.timeoutMs||8e3;function u(l,c){return new Promise(v=>{let h=setTimeout(()=>g({ok:!1,timeout:!0,error:c}),f);S.add(h);function g(_){clearTimeout(h),S.delete(h),v(_)}l(g)})}let E=l=>{var v,h,g,_;if(m||l.origin!=="null")return;let c=l.data||{};if(c.type==="booted"){c.bootId===s&&(i=!0,k&&k({ok:!0}));return}if(c.nonce===o){if(c.type==="captured"&&l.source===e.contentWindow&&(y==null?void 0:y.id)===c.requestId){y.done(c);return}if(c.type==="ready"){a=!0,d&&d(c.info||{});return}if(c.type==="rendered"){if(b){let O=b;b=null,O(c)}return}if(c.type==="resize"){(v=n.onResize)==null||v.call(n,c.height);return}if(c.type==="pick"){(h=n.onPick)==null||h.call(n,c.pick);return}if(c.type==="navigate"){(g=n.onNavigate)==null||g.call(n,c.to);return}if(c.type==="error"){let O={ok:!1,error:c.message||"\u6C99\u7BB1\u6267\u884C\u5931\u8D25"};!a&&d&&d(O),b&&(b(O),b=null),(_=n.onError)==null||_.call(n,c)}}};window.addEventListener("message",E),e.setAttribute("sandbox","allow-scripts"),e.setAttribute("srcdoc",ue({csp:be,title:n.title||"whales-design",bootId:s}));async function I(l){if(m)return{ok:!1,cancelled:!0};if(!i){let c=await u(v=>{k=v},"\u6C99\u7BB1\u542F\u52A8\u8D85\u65F6");if(k=null,!c.ok||m)return c}return o=le(),u(c=>{d=c,e.contentWindow.postMessage({type:"init",nonce:o,runtime:l.runtime,styles:l.styles,packCode:l.bundle},"*")},"\u6C99\u7BB1\u521D\u59CB\u5316\u8D85\u65F6")}function j(l){return m||!a?Promise.resolve({ok:!1,error:"\u6C99\u7BB1\u8FD8\u6CA1\u5C31\u7EEA"}):(b&&b({ok:!1,cancelled:!0}),y==null||y.done({error:"\u753B\u677F\u6B63\u5728\u91CD\u65B0\u6E32\u67D3"}),o=le(),u(c=>{b=c,e.contentWindow.postMessage({type:"render",nonce:o,runId:l.runId||"run-"+Date.now(),mountId:l.mountId||"main",name:l.name,code:l.code,props:l.props||{},dependencies:l.dependencies||[],isBoard:l.isBoard===!0},"*")},"\u6E32\u67D3\u8D85\u65F6\uFF0C\u8BF7\u91CD\u65B0\u6E32\u67D3"))}return{init:I,render:j,capture:async function(){if(!a||m||y)throw new Error("\u9884\u89C8\u5C1A\u672A\u5C31\u7EEA");let l=le(),c=await u(v=>{y={id:l,done:v},e.contentWindow.postMessage({type:"capture",nonce:o,requestId:l,code:Mt},"*")},"\u5BFC\u51FA\u56FE\u7247\u8D85\u65F6");if(y=null,c.error||!/^data:image\/png;base64,[A-Za-z0-9+/]/.test(c.url||""))throw new Error(c.error||"\u6CA1\u6709\u751F\u6210 PNG \u56FE\u7247");return c},setPickMode:function(l){a&&!m&&e.contentWindow.postMessage({type:"pick-mode",nonce:o,enabled:!!l},"*")},destroy:function(){m=!0,window.removeEventListener("message",E);for(let l of[k,d,b])l&&l({ok:!1,cancelled:!0});y==null||y.done({error:"\u9884\u89C8\u5DF2\u5173\u95ED"});for(let l of S)clearTimeout(l);S.clear()},isReady:function(){return a&&!m}}}var ae=new Map,jt=20*1e3;function de(e,t,n,o,a){let m=e+"|"+t+"|"+n+"|"+(typeof o=="string"?o:"")+"|"+(a||""),i=ae.get(m);if(i!==void 0&&Date.now()-i.at<jt)return i.pending;let k="?projectId="+encodeURIComponent(e)+"&kind="+t+"&id="+encodeURIComponent(n),d=typeof o=="string"&&o!==""?{"x-whales-token":o}:{},b=ve(J+"/design/source"+k,{headers:d}).then(y=>!y||y.code!==200?null:y.data);return ae.set(m,{at:Date.now(),pending:b}),b.catch(()=>{let y=ae.get(m);y!==void 0&&y.pending===b&&ae.delete(m)}),b}function Se(e,t,n){for(let o of Array.from(ae.keys()))o.indexOf(e+"|"+t+"|"+n+"|")===0&&ae.delete(o)}async function ge(e,t,n,o,a,m=[],i){let k=t+":"+n;if(m.includes(k))throw new Error("\u7EC4\u4EF6\u5B58\u5728\u5FAA\u73AF\u4F9D\u8D56\uFF1A"+m.concat(k).join(" \u2192 "));let d=await de(e,t,n,a,i);if(d===null)return null;let b=d.meta&&Array.isArray(d.meta.imports)?d.meta.imports:[],y=await Promise.all(b.map(s=>ge(e,"component",s,o+1,a,m.concat(k),i))),S=new Map;for(let s of y){if(!s)throw new Error("\u62FF\u4E0D\u5230\u4F9D\u8D56\u7EC4\u4EF6\u7684\u7F16\u8BD1\u4EA7\u7269");for(let f of s.deps)S.set(f.name,f);S.set(s.name,{name:s.name,code:s.code,meta:s.meta,source:s.source,projectCss:s.projectCss})}return{name:n,code:d.compiledCode||"",deps:Array.from(S.values()),meta:d.meta,source:d.source,projectCss:d.projectCss,packId:d.packId}}function Ke(e){let{name:t,meta:n,source:o,projectCss:a}=e;return{name:t,title:(n==null?void 0:n.title)||t,description:n==null?void 0:n.description,imports:n==null?void 0:n.imports,propsSchema:n==null?void 0:n.propsSchema,examples:n==null?void 0:n.examples,tweaks:n==null?void 0:n.tweaks,source:o,projectCss:a}}async function Pt({projectId:e,kind:t,id:n,title:o,packId:a,token:m,delivery:i,rendered:k,props:d,labels:b}){let[y,S,s]=await Promise.all([pe(),fe(a),!a||a==="shadcn"?{id:"shadcn",license:"MIT"}:fetch(J+"/component-packs").then(l=>l.json()).then(l=>{var c,v;return((v=(c=l.data)==null?void 0:c.packs)==null?void 0:v.find(h=>h.id===a))||{id:a}},()=>({id:a}))]),f=Ve(s),u={},E={},I=new Map,j=[];if(i){let v=function(h){if(c.has(h))return;c.add(h);let g=l.get(h);if(g!=null&&g.code){j.push({artboardId:g.id,title:g.title,width:g.width,links:g.links}),u[g.id]=g.code,E[g.id]=g.dependencies;for(let _ of g.dependencies)u[_]=i.modules[_];for(let _ of g.links)v(_)}},l=new Map(i.boards.map(h=>[h.id,h])),c=new Set;v(n)}else{let l=new Set;async function c(v,h){if(!(v!=null&&v.code))throw new Error(b.unavailable);let g=v.name;u[g]=v.code;let _=v.deps||[];E[g]=_.map(w=>w.name);for(let w of _)u[w.name]=w.code,I.set(w.name,Ke(w));if(h==="component"){I.set(g,Ke(v));return}let{meta:O,source:A,projectCss:x}=v,M=Array.isArray(O==null?void 0:O.links)?O.links:[];j.push({artboardId:g,title:(O==null?void 0:O.title)||g,width:O==null?void 0:O.width,links:M,source:A,projectCss:x});for(let w of M){if(l.has(w))continue;l.add(w);let R=await ge(e,"artboard",w,0,m,[],a);R&&await c(R,"artboard")}}l.add(n),await c(k,t)}if(f&&Object.values(u).some(Je))throw new Error(b.controlled);return Xe({components:[...I.values()],artboards:j,entry:{kind:t,id:n,title:o},props:d,compiled:u,dependencies:E,runtime:y,pack:{...S,...s,controlled:f},srcdoc:ue(),previewOnly:!!i})}var et={action:"\u5BFC\u51FA",working:"\u6B63\u5728\u5BFC\u51FA\u2026",interactive:"\u4EA4\u4E92 HTML",pdf:"PDF\uFF08\u6253\u5370\uFF09",popup:"\u6253\u5370\u7A97\u53E3\u88AB\u62E6\u622A\uFF0C\u8BF7\u5141\u8BB8\u5F39\u51FA\u7A97\u53E3\u540E\u91CD\u8BD5\u3002",unavailable:"\u9884\u89C8\u5C1A\u672A\u5C31\u7EEA\uFF0C\u8BF7\u91CD\u65B0\u6E32\u67D3\u540E\u518D\u8BD5\u3002",failed:"\u5BFC\u51FA\u5931\u8D25",controlled:"\u8BE5\u8BBE\u8BA1\u4F7F\u7528\u53D7\u63A7\u7EC4\u4EF6\u5305\uFF0C\u8BF7\u5BFC\u51FA PNG \u6216 PDF\u3002"};function ke({target:e,exportRef:t,labels:n=et}){return r.createElement(Ge,{target:e,labels:n,options:[["html",n.interactive],["png","PNG"],["pdf",n.pdf]],runExport:(o,a)=>{if(!t.current)throw new Error(n.unavailable);return t.current(o,a)}})}var ne={card:{background:"var(--daw-glass-card, var(--daw-surface, #fff))",border:"1px solid var(--daw-border, #dce2ee)",borderRadius:12,boxShadow:"0 6px 18px rgba(0,0,0,.06)",overflow:"hidden"},head:{display:"flex",alignItems:"center",gap:8,padding:"8px 10px",borderBottom:"1px solid var(--daw-border, #dce2ee)",fontSize:12,cursor:"grab",whiteSpace:"nowrap"},tag:{fontSize:10,padding:"2px 6px",borderRadius:999,background:"var(--daw-accent-bg, #f9effa)",color:"var(--daw-accent, #c05bd0)",fontWeight:600},muted:{color:"var(--daw-text-muted, #8a93a6)"}},me={mobile:390,desktop:1024};function tt(e,t){let[n,o]=B(560);return ie(()=>{let a=e.current;if(!a)return;function m(){a.clientWidth>0&&o(a.clientWidth)}if(m(),typeof ResizeObserver=="undefined")return;let i=new ResizeObserver(m);return i.observe(a),()=>i.disconnect()},[e,t]),n}function nt(e,t){var S;let n=(S=e.data)==null?void 0:S.frameSize,[o,a]=B(()=>({w:(n==null?void 0:n.w)>0?n.w:t,h:(n==null?void 0:n.h)>0?n.h:0})),m=F(null),i=F(null),k=F(o);k.current=o;let d=!e.review;function b(s){var f,u;a(s),k.current=s,(u=(f=e.data)==null?void 0:f.onFrameResize)==null||u.call(f,s.w,s.h)}let y=d?r.createElement("button",{type:"button",className:"nodrag nopan","aria-label":"\u8C03\u6574\u8BBE\u8BA1\u56FE\u5916\u6846\u5927\u5C0F",title:"\u62D6\u62FD\u8C03\u6574\u5927\u5C0F\uFF1B\u65B9\u5411\u952E\u5FAE\u8C03",style:{position:"absolute",right:0,bottom:0,width:22,height:22,padding:0,border:0,borderRadius:"6px 0 10px 0",background:"var(--daw-surface, #fff)",color:"#64748b",cursor:"nwse-resize",touchAction:"none",zIndex:4},onPointerDown:s=>{if(s.button!==0)return;s.preventDefault(),s.stopPropagation();let f=m.current,u=f.getBoundingClientRect();i.current={x:s.clientX,y:s.clientY,w:f.offsetWidth,h:f.offsetHeight,zoom:u.width/f.offsetWidth||1},s.currentTarget.setPointerCapture(s.pointerId)},onPointerMove:s=>{let f=i.current;if(!f)return;s.stopPropagation();let u={w:Math.round(Math.max(280,Math.min(2400,f.w+(s.clientX-f.x)/f.zoom))),h:Math.round(Math.max(180,Math.min(2400,f.h+(s.clientY-f.y)/f.zoom)))};k.current=u,a(u)},onPointerUp:s=>{i.current&&(s.stopPropagation(),i.current=null,b(k.current),s.currentTarget.releasePointerCapture(s.pointerId))},onLostPointerCapture:()=>{i.current&&(i.current=null,b(k.current))},onPointerCancel:()=>{i.current&&(i.current=null,b(k.current))},onKeyDown:s=>{if(!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(s.key))return;s.preventDefault(),s.stopPropagation();let f=m.current,u=s.shiftKey?40:10;b({w:Math.max(280,Math.min(2400,f.offsetWidth+(s.key==="ArrowRight"?u:s.key==="ArrowLeft"?-u:0))),h:Math.max(180,Math.min(2400,f.offsetHeight+(s.key==="ArrowDown"?u:s.key==="ArrowUp"?-u:0)))})}},"\u25E2"):null;return{frame:m,handle:y,width:o.w,style:d?{...ne.card,position:"relative",display:"flex",flexDirection:"column",boxSizing:"border-box",width:o.w,height:o.h||void 0}:{background:"var(--daw-surface, #fff)"}}}function rt(e,t){for(let n of Array.from(ae.keys()))n.startsWith(e+"|")&&ae.delete(n);t(n=>n+1)}function Ne(e){var Le,ze;let{projectId:t,kind:n,id:o,title:a,packId:m,entry:i,width:k,scale:d,maxHeight:b,exampleIndex:y,onReport:S,onNavigate:s,sourceHash:f,token:u,mode:E,onChanged:I,onAnnotationPick:j,snapshot:l,interactive:c,renderRevision:v}=e,{exportRef:h,exportLabels:g=et,delivery:_}=e,O=F(null),A=F(null),[x,M]=B({status:"loading",error:"",info:null}),[w,R]=B(0),L=E==="edit"||E==="annotate"?E:"view",D=F(L);D.current=L;let U=F(s);U.current=s;let P=F(j);P.current=j;let[T,p]=B(null),[C,X]=B(""),[G,Z]=B(""),[V,Q]=B(!1),[K,se]=B(null),[Me,je]=B(""),[st,re]=B(""),[it,Pe]=B(0),_e=me[k==="mobile"?"mobile":"desktop"];ie(()=>{let N=A.current;N!==null&&typeof N.setPickMode=="function"&&N.setPickMode(L!=="view"),p(null),se(null),Z(""),re("")},[L,o]);let ct=Te(async()=>{if(T===null||V)return;let N=String(C||"").trim();if(N!==""){Q(!0),Z("\u63D0\u4EA4\u4E2D\u2026");try{let W=await(await fetch(J+"/design/comments?projectId="+encodeURIComponent(t),{method:"POST",headers:{"content-type":"application/json","x-whales-token":u||""},body:JSON.stringify({target:(n==="artboard"?"board:":"comp:")+o,wsrc:T.wsrc,line:T.line,column:T.column,tag:T.tag,nth:T.nth,count:T.count,body:N,sourceSnippet:T.sourceSnippet})})).json();W&&W.code===200?(Z(W.data&&W.data.delivered==="sent"?"\u6807\u6CE8\u5DF2\u4FDD\u5B58\u5E76\u53D1\u9001":"\u6807\u6CE8\u5DF2\u4FDD\u5B58\uFF0C\u9001\u8FBE\u5F85\u786E\u8BA4"),p(null),X("")):Z("\u5931\u8D25\uFF1A"+String(W&&W.msg||"\u672A\u77E5\u9519\u8BEF"))}catch(q){Z("\u5931\u8D25\uFF1A"+String(q&&q.message||q))}finally{Q(!1)}}},[T,C,V,t,n,o,u]),Oe=Te(async N=>{if(T===null||!T.wsrc){re("\u8FD9\u4E2A\u5143\u7D20\u6CA1\u6709\u6E90\u7801\u951A\u70B9\uFF0C\u8BF7\u7528\u6807\u6CE8\u8BA9 AI \u6539");return}re("\u4FDD\u5B58\u4E2D\u2026");try{let W=await(await fetch(J+"/design/edit?projectId="+encodeURIComponent(t),{method:"POST",headers:{"content-type":"application/json","x-whales-token":u||""},body:JSON.stringify(Object.assign({kind:n,name:n==="component"?o:void 0,artboardId:n==="artboard"?o:void 0,wsrc:T.wsrc},N))})).json();W&&W.code===200?(re("\u5DF2\u4FDD\u5B58\u5E76\u91CD\u65B0\u6E32\u67D3"),Se(t,n,o),Pe(z=>z+1),typeof I=="function"&&I()):re("\u4FDD\u5B58\u5931\u8D25\uFF1A"+String(W&&W.msg||"\u672A\u77E5\u9519\u8BEF"))}catch(q){re("\u4FDD\u5B58\u5931\u8D25\uFF1A"+String(q&&q.message||q))}},[T,t,n,o,u,I]);ie(()=>{let N=!0,q=O.current;if(!q)return;M({status:"loading",error:"",info:null}),R(0);let W=Ee(q,{title:a,onResize:z=>{N&&Number.isFinite(z)&&z>0&&R(Math.min(2e4,z))},onError:()=>{},onNavigate:z=>{var $;return($=U.current)==null?void 0:$.call(U,z)},onPick:z=>{if(!(!N||!z||D.current==="view")){if(D.current==="annotate"&&P.current){P.current(z);return}de(t,n,o,u).then($=>{if(!N||D.current==="view")return;let Y=($&&Array.isArray($.jsxTable)?$.jsxTable:[]).filter(H=>H&&H.wsrc===z.wsrc)[0],ee={wsrc:z.wsrc||"",line:Y?Y.line:0,column:Y?Y.column:0,tag:z.tag||Y&&Y.tag||"",nth:z.nth||0,count:z.count||1,text:z.text||"",sourceSnippet:Y&&Y.snippet||""};if(p(ee),Z(""),re(""),D.current==="edit"){if(je(ee.text||""),se(null),!ee.wsrc){re("\u8FD9\u4E2A\u5143\u7D20\u6CA1\u6709\u6E90\u7801\u951A\u70B9\uFF0C\u8BF7\u7528\u6807\u6CE8\u8BA9 AI \u6539");return}fetch(J+"/design/classes?projectId="+encodeURIComponent(t)+"&kind="+n+"&id="+encodeURIComponent(o)+"&wsrc="+encodeURIComponent(ee.wsrc),{headers:{"x-whales-token":u||""}}).then(H=>H.json()).then(H=>{N&&se(H&&H.code===200?H.data:{error:H&&H.msg||"\u8BFB\u53D6\u5143\u7D20\u5931\u8D25"})}).catch(H=>{N&&re(String(H&&H.message||H))})}},()=>{})}}});return A.current=W,(async()=>{try{let[z,$]=await Promise.all([pe(),l||ge(t,n,o,0,u,[],m)]);if(!N)return;if($===null||$.code===""){M({status:"error",error:"\u62FF\u4E0D\u5230\u7F16\u8BD1\u4EA7\u7269\uFF08\u6E90\u7801\u53EF\u80FD\u8FD8\u6CA1\u4FDD\u5B58\uFF09",info:null});return}let Ce=await fe($.packId||m);if(!N)return;let Y=await W.init({runtime:z,styles:Ce.styles,bundle:Ce.bundle});if(!N)return;if(Y&&(Y.timeout||Y.ok===!1)){M({status:"error",error:Y.error||"\u6C99\u7BB1\u521D\u59CB\u5316\u5931\u8D25",info:null});return}let ee=await W.render({name:o,code:$.code,props:i&&i.props||{},dependencies:($.deps||[]).map(H=>({name:H.name,code:H.code})),isBoard:n==="artboard"});if(!N)return;ee.ok&&W.setPickMode(D.current!=="view"),ee.ok&&h&&(h.current=async(H,mt)=>{if(H==="html"){let pt=await Pt({projectId:t,kind:n,id:o,title:a,packId:$.packId||m,token:u,delivery:_,rendered:$,props:i==null?void 0:i.props,labels:g});Ae(a||o,"html",pt,"text/html;charset=utf-8");return}let oe=await W.capture();if(H==="png"){Ae(a||o,"png",oe.url);return}if(!Number.isFinite(oe.width)||!Number.isFinite(oe.height)||oe.width<=0||oe.height<=0)throw new Error(g.failed);let He=Ie(a||o);await $e(mt,'<!doctype html><meta charset="utf-8"><title>'+He+"</title><style>@page{size:"+oe.width+"px "+oe.height+'px;margin:0}body{margin:0}img{display:block;width:100%;height:auto}</style><img alt="'+He+'" src="'+Ie(oe.url)+'">')}),M({status:ee.ok?"ok":"error",error:ee.error||"",info:ee}),typeof S=="function"&&S(ee)}catch(z){N&&M({status:"error",error:String(z&&z.message||z),info:null})}})(),()=>{N=!1,W.destroy(),A.current===W&&(A.current=null,h&&(h.current=null))}},[t,n,o,m,f,i&&i.key,y,it,l,u,v]);function lt(){if(!l)for(let N of Array.from(ae.keys()))N.startsWith(t+"|")&&ae.delete(N);Pe(N=>N+1)}let Re=d||1,dt=Math.max(120,w||x.info&&Math.max(x.info.height||0,x.info.scrollHeight||0)||480),Be=Math.max(120,Math.ceil(dt*Re)),De=b?Math.min(b,Be):Be,ut=Math.ceil(De/Re),Ht=typeof J=="string"?J:"/agent-whales/api";return r.createElement("div",{style:{position:"relative",width:Math.ceil(_e*(d||1)),height:De,overflow:"hidden",background:"#fff"}},r.createElement("iframe",{ref:O,title:a||o,style:{border:0,width:_e,height:ut,transform:"scale("+Re+")",transformOrigin:"0 0",pointerEvents:c||L!=="view"?"auto":"none",display:"block"}}),x.status==="loading"?r.createElement("div",{style:{position:"absolute",inset:0,display:"flex",alignItems:"center",justifyContent:"center",fontSize:12,color:"#8a93a6",background:"rgba(255,255,255,.6)"}},"\u6C99\u7BB1\u6E32\u67D3\u4E2D\u2026"):null,x.status==="error"?r.createElement("div",{style:{position:"absolute",left:8,right:8,bottom:8,border:"1px solid #dc2626",background:"#fef2f2",color:"#991b1b",borderRadius:8,padding:"6px 8px",fontSize:11,fontFamily:"ui-monospace, Consolas, monospace",maxHeight:120,overflow:"auto",whiteSpace:"pre-wrap"}},r.createElement("span",{role:"alert"},"\u6E32\u67D3\u51FA\u9519\uFF1A"+String(x.error||"\u9884\u89C8\u5185\u5BB9\u4E3A\u7A7A").slice(0,400)),r.createElement("button",{type:"button",className:"daw-wb-btn nodrag nopan",style:{marginLeft:8},onClick:lt},"\u91CD\u65B0\u6E32\u67D3")):null,x.status==="ok"&&((ze=(Le=x.info)==null?void 0:Le.missingCssVariables)!=null&&ze.length)?r.createElement("div",{role:"status",style:{position:"absolute",left:8,right:8,bottom:8,padding:"5px 8px",borderRadius:6,background:"#fff5df",color:"#784a09",fontSize:11,overflowWrap:"anywhere",pointerEvents:"none"}},"\u6837\u5F0F\u7F3A\u5C11 CSS \u53D8\u91CF "+x.info.missingCssVariables.join("\u3001")):null,L!=="view"?r.createElement("div",{style:{position:"absolute",left:8,top:6,zIndex:2,font:"11px system-ui",padding:"3px 8px",borderRadius:999,background:"#2563eb",color:"#fff"}},L==="edit"?"\u76F4\u63A5\u6539\uFF1A\u70B9\u9009\u5143\u7D20":"\u6807\u6CE8\uFF1A\u70B9\u9009\u5143\u7D20"):null,T!==null&&L==="annotate"?r.createElement("div",{style:{position:"absolute",left:8,right:8,bottom:8,zIndex:3,background:"#fff",border:"1px solid #2563eb",borderRadius:8,padding:"8px 10px",boxShadow:"0 8px 24px rgba(15,23,42,.18)",font:"12px system-ui"}},r.createElement("div",{style:{color:"#5b6577",marginBottom:4}},String(T.tag||"\u5143\u7D20")+(T.line?" \xB7 \u7B2C "+T.line+" \u884C":"")+(Number(T.count)>1?" \xB7 \u540C\u6B3E\u7B2C "+(Number(T.nth)+1)+" \u4E2A":"")),r.createElement("textarea",{autoFocus:!0,"aria-label":"\u4FEE\u6539\u610F\u89C1",onKeyDown:N=>{N.key==="Escape"&&(N.stopPropagation(),V||(p(null),X(""),Z("")))},value:C,placeholder:"\u8FD9\u91CC\u8981\u600E\u4E48\u6539\uFF1F\uFF08\u4F8B\u5982\uFF1A\u6807\u9898\u592A\u5927 / \u6362\u4E2A\u989C\u8272\uFF09",onChange:N=>X(N.target.value),style:{width:"100%",boxSizing:"border-box",height:56,resize:"vertical",font:"12px system-ui",padding:6,borderRadius:6,border:"1px solid #dce2ee"}}),r.createElement("div",{style:{display:"flex",gap:6,marginTop:6,alignItems:"center"}},r.createElement("button",{type:"button",className:"daw-wb-btn",onClick:ct,disabled:V||String(C||"").trim()===""},"\u63D0\u4EA4"),r.createElement("button",{type:"button",className:"daw-wb-btn","data-variant":"ghost",disabled:V,onClick:()=>{p(null),X(""),Z("")}},"\u53D6\u6D88"),r.createElement("span",{role:"status",style:{color:"#5b6577",marginLeft:"auto"}},G))):null,T===null&&L==="annotate"&&G!==""?r.createElement("div",{role:"status",style:{position:"absolute",left:8,bottom:8,maxWidth:"calc(100% - 16px)",padding:"5px 8px",borderRadius:6,background:"var(--daw-surface, #fff)",color:"var(--daw-text, #172033)",fontSize:12}},G):null,T!==null&&L==="edit"?r.createElement("div",{style:{position:"absolute",left:8,right:8,bottom:8,zIndex:3,background:"#fff",border:"1px solid #2563eb",borderRadius:8,padding:"8px 10px",boxShadow:"0 8px 24px rgba(15,23,42,.18)",font:"12px system-ui",maxHeight:"80%",overflow:"auto"}},r.createElement("div",{style:{color:"#5b6577",marginBottom:4}},"\u76F4\u63A5\u6539 \xB7 "+(T.tag||"\u5143\u7D20")+(T.line?" \xB7 L"+T.line:"")),r.createElement("textarea",{value:Me,onChange:N=>je(N.target.value),placeholder:"\u4FEE\u6539\u8FD9\u4E2A\u5143\u7D20\u7684\u6587\u5B57",style:{width:"100%",boxSizing:"border-box",height:42,resize:"vertical",font:"12px system-ui",padding:6,borderRadius:6,border:"1px solid #dce2ee"}}),r.createElement("div",{style:{display:"flex",gap:6,marginTop:6}},r.createElement("button",{type:"button",className:"daw-wb-btn",onClick:()=>Oe({text:Me})},"\u4FDD\u5B58\u6587\u5B57"),r.createElement("button",{type:"button",className:"daw-wb-btn","data-variant":"ghost",onClick:()=>{p(null),se(null),re("")}},"\u53D6\u6D88")),K&&K.error?r.createElement("div",{style:{color:"#b45309",marginTop:6}},K.error):null,K&&Array.isArray(K.classes)?K.classes.map(N=>r.createElement("label",{key:N.name,style:{display:"flex",alignItems:"center",gap:6,marginTop:6}},r.createElement("span",{style:{color:"#5b6577",minWidth:70}},N.family),r.createElement("select",{value:N.name,onChange:q=>Oe({fromClass:N.name,toClass:q.target.value}),style:{font:"12px system-ui",padding:4,borderRadius:6,border:"1px solid #dce2ee",maxWidth:"100%"}},[N.name].concat(K.options&&K.options[N.name]||[]).map(q=>r.createElement("option",{key:q,value:q},q))))):null,r.createElement("div",{style:{color:"#5b6577",marginTop:6}},st)):null)}function at(e){var O,A;let t=e.data&&e.data.original||{},n=F(null),o=(O=e.data)==null?void 0:O.exportLabels,a=typeof t.name=="string"?t.name:"",m=typeof t.title=="string"?t.title:a,i=e.data&&e.data.projectId||e.projectId||"",k=Number.isFinite(t.examplesCount)?t.examplesCount:0,d=nt(e,440),[b,y]=B(0),[S,s]=B(0),[f,u]=B("view"),[E,I]=B(null);ie(()=>{let x=!0;return de(i,"component",a,e.data&&e.data.token||e.token).then(M=>{x&&I(M)},()=>{}),()=>{x=!1}},[i,a]);let j=E&&E.meta&&Array.isArray(E.meta.examples)?E.meta.examples:[],l=E&&E.meta&&E.meta.tweaksSpec&&typeof E.meta.tweaksSpec=="object"?E.meta.tweaksSpec:{},c=Object.keys(l),[v,h]=B({}),g={};for(let x of c){let M=l[x]||{};if(v[x]!==void 0){g[x]=v[x];continue}if(M.default!==void 0){g[x]=M.default;continue}g[x]=M.type==="number"?Number.isFinite(M.min)?M.min:0:""}let _={key:a+"-"+S+"-"+JSON.stringify(g),props:Object.assign({},j[S]||{},c.length>0?{__tweaks:g}:{})};return r.createElement("div",{ref:d.frame,style:d.style},r.createElement("div",{style:{...ne.head,flexWrap:"wrap",whiteSpace:"normal",flexShrink:0},"data-design-head":"1"},r.createElement("span",{style:{fontWeight:600}},m||a),r.createElement("span",{style:ne.tag},"AI \xB7 \u7EC4\u4EF6"),r.createElement("span",{style:ne.muted},a),r.createElement("button",{type:"button",className:"daw-wb-btn nodrag",onClick:x=>{x.stopPropagation(),rt(i,y)}},"\u91CD\u65B0\u6E32\u67D3"),r.createElement(ke,{target:_.key,exportRef:n,labels:o}),typeof t.onEdit=="function"?r.createElement("button",{type:"button",onClick:x=>{x.stopPropagation(),t.onEdit()},className:"daw-wb-btn","data-variant":"ghost"},t.labels&&t.labels.edit||"\u7F16\u8F91"):null,r.createElement("button",{type:"button",onClick:x=>{x.stopPropagation(),u(f==="annotate"?"view":"annotate")},className:"daw-wb-btn","data-variant":"ghost","data-on":String(f==="annotate")},f==="annotate"?"\u9000\u51FA\u6807\u6CE8":t.labels&&t.labels.annotate||"\u6807\u6CE8"),r.createElement("button",{type:"button",onClick:x=>{x.stopPropagation(),u(f==="edit"?"view":"edit")},className:"daw-wb-btn","data-variant":"ghost","data-on":String(f==="edit")},f==="edit"?"\u9000\u51FA\u76F4\u63A5\u6539":t.labels&&t.labels.editDirect||"\u76F4\u63A5\u6539"),k>1?r.createElement("span",{style:{display:"flex",gap:4,marginLeft:"auto"}},Array.from({length:Math.min(k,6)},(x,M)=>r.createElement("button",{key:M,onClick:w=>{w.stopPropagation(),s(M)},className:"daw-wb-btn","data-variant":"ghost","data-on":String(M===S)},"\u4F8B\u5B50 "+(M+1)))):null),c.length>0?r.createElement("div",{style:{display:"flex",flexWrap:"wrap",gap:8,padding:"6px 10px",borderBottom:"1px solid var(--daw-border, #dce2ee)",fontSize:11}},c.slice(0,8).map(x=>{let M=l[x]||{},w=g[x];if(M.type==="select"){let U=Array.isArray(M.options)?M.options:[];return r.createElement("label",{key:x,style:{display:"flex",alignItems:"center",gap:4}},r.createElement("span",{style:ne.muted},x),r.createElement("select",{value:String(w),onChange:P=>h(T=>Object.assign({},T,{[x]:P.target.value})),className:"daw-wb-btn","data-variant":"ghost"},U.map(P=>r.createElement("option",{key:String(P),value:String(P)},String(P)))))}let R=Number.isFinite(M.min)?M.min:0,L=Number.isFinite(M.max)?M.max:64,D=Number.isFinite(M.step)?M.step:1;return r.createElement("label",{key:x,style:{display:"flex",alignItems:"center",gap:4}},r.createElement("span",{style:ne.muted},x),r.createElement("input",{type:"range",min:R,max:L,step:D,value:Number(w)||R,onChange:U=>h(P=>Object.assign({},P,{[x]:Number(U.target.value)})),style:{width:80}}),r.createElement("span",null,String(w)))})):null,r.createElement("div",{className:"nodrag nowheel",style:{minHeight:0,flex:1,overflow:"auto"}},r.createElement(Ne,{renderRevision:b,projectId:i,kind:"component",id:a,title:m,packId:((A=e.data)==null?void 0:A.packId)||t.packId,token:e.data&&e.data.token||e.token,entry:_,exampleIndex:S,sourceHash:t.sourceHash,width:"desktop",scale:(d.width-2)/me.desktop,maxHeight:e.maxHeight||(d.style.height?void 0:360),mode:f,onChanged:t.onDesignChanged,exportRef:n,exportLabels:o})),d.handle)}function ot(e){var R,L,D,U;let t=e.data&&e.data.original||{},n=F(null),o=(R=e.data)==null?void 0:R.exportLabels,a=typeof t.artboardId=="string"?t.artboardId:"",m=typeof t.title=="string"?t.title:a,i=e.data&&e.data.projectId||e.projectId||"",k=e.data&&e.data.token||e.token,d=((L=e.data)==null?void 0:L.labels)||t.labels||{},b=nt(e,460),[y,S]=B(0),[s,f]=B([]),[u,E]=B("view"),[I,j]=B(""),l=s[s.length-1],c=l?l.id:a,v=l?l.meta:t,h=v.title||(l?c:m),g=v.width==="mobile"?"mobile":"desktop",_=F(null),O=tt(_),A=e.review?Math.min(1,O/me[g]):(b.width-2)/me[g],x=Te(P=>{if(!(typeof P!="string"||P===""||P===c)){if(!Array.isArray(v.links)||!v.links.includes(P)){j("\u8FD9\u4E2A\u753B\u677F\u6CA1\u6709\u8FDE\u5230\u300C"+P+"\u300D");return}de(i,"artboard",P,k).then(T=>{if(T===null){j("\u753B\u677F\u300C"+P+"\u300D\u4E0D\u5B58\u5728");return}j(""),f(p=>{var C;return((C=p[p.length-1])==null?void 0:C.id)===P?p:[...p,{id:P,meta:T.meta||{}}]})},()=>{j("\u753B\u677F\u52A0\u8F7D\u5931\u8D25")})}},[c,v.links,i,k]);function M(P,T){P.stopPropagation(),E(p=>p===T?"view":T)}let w=(P,T)=>r.createElement("button",{type:"button",className:"daw-wb-btn","data-variant":"tool","aria-pressed":u===T,onClick:p=>M(p,T)},P);return r.createElement("div",{ref:b.frame,style:b.style},r.createElement("div",{style:{...ne.head,cursor:e.review?"default":"grab",flexWrap:"wrap",whiteSpace:"normal",flexShrink:0},"data-design-head":"1"},r.createElement("span",{style:{fontWeight:650,flex:e.review?"1 1 95px":void 0,minWidth:0,overflowWrap:"anywhere"}},h),e.review?null:r.createElement("span",{style:ne.tag},"AI \xB7 \u753B\u677F"),r.createElement("span",{style:ne.muted},g==="mobile"?"\u624B\u673A":"\u684C\u9762"),!e.review&&t.requirementId?r.createElement("span",{style:ne.muted},"\xB7 \u9700\u6C42 "+String(t.requirementId).slice(0,12)):null,!l&&typeof t.onEdit=="function"?r.createElement("button",{type:"button",onClick:P=>{P.stopPropagation(),t.onEdit()},className:"daw-wb-btn","data-variant":"ghost"},d.edit||"\u7F16\u8F91"):null,r.createElement("button",{type:"button",className:"daw-wb-btn nodrag",onClick:P=>{P.stopPropagation(),rt(i,S)}},"\u91CD\u65B0\u6E32\u67D3"),r.createElement(ke,{target:c,exportRef:n,labels:o}),r.createElement("div",{className:"daw-wb-board-tools",role:"group","aria-label":d.toolGroup||"\u753B\u677F\u5DE5\u5177"},w(u==="annotate"?"\u9000\u51FA\u6807\u6CE8":d.annotate||"\u6807\u6CE8","annotate"),w(u==="edit"?"\u9000\u51FA\u76F4\u63A5\u6539":d.editDirect||"\u76F4\u63A5\u6539","edit")),s.length>0?r.createElement("button",{type:"button",onClick:P=>{P.stopPropagation(),j(""),f(T=>T.slice(0,-1))},className:"daw-wb-btn","data-variant":"ghost",title:"\u56DE\u5230\u4E0A\u4E00\u4E2A\u753B\u677F"},"\u2190 \u8FD4\u56DE ("+s.length+")"):null),I?r.createElement("div",{role:"status",style:{padding:"6px 10px",color:"var(--daw-warn, #b45309)",fontSize:12}},I):null,r.createElement("div",{ref:e.review?_:void 0,className:"nodrag nowheel",style:e.review?{display:"grid",justifyItems:"center",minWidth:0,overflow:"hidden",background:"var(--daw-surface-muted, #f5f6f8)"}:{flex:1,minHeight:0,overflow:"auto"}},r.createElement(Ne,{renderRevision:y,projectId:i,kind:"artboard",id:c,title:h,packId:((D=e.data)==null?void 0:D.packId)||v.packId||t.packId,token:k,entry:{key:c+"-0",props:{}},sourceHash:v.sourceHash,width:g,scale:A,onNavigate:x,interactive:!0,mode:u,onChanged:((U=e.data)==null?void 0:U.onDesignChanged)||t.onDesignChanged,exportRef:n,exportLabels:o})),b.handle)}var xe=20;function Ze(e,t){return[e.boardTitle,e.tag,e.elementText,e.line?t("canvas.annotation.line",{number:e.line}):""].filter(Boolean).join(" \xB7 ")}function _t(e){let{delivery:t,t:n}=e,o=F(null),a=F(null),m=F(null),i=F(null),k=F(null),[d]=B(()=>document.createElement("div")),b=tt(a,e.fullscreen),[y,S]=B(0),[s,f]=B([t.entryId]),[u,E]=B(!1),[I,j]=B(null),[l,c]=B([]),[v,h]=B(""),[g,_]=B(!1),O=F(null),A=t.boards.find(p=>p.id===s[s.length-1]),x=At(()=>A&&{code:A.code,deps:A.dependencies.map(p=>({name:p,code:t.modules[p]}))},[A,t]);if(ie(()=>{A&&typeof e.onBoardChange=="function"&&e.onBoardChange(A.id)},[A,e.onBoardChange]),ie(()=>{let p=m.current,C=e.fullscreen?k.current:i.current;if(C&&d.parentNode!==C)if(d.isConnected&&typeof C.moveBefore=="function")C.moveBefore(d,null);else{let X=d.isConnected;C.appendChild(d),X&&S(G=>G+1)}e.fullscreen&&p&&!p.open?p.showModal():p!=null&&p.open&&p.close()},[e.fullscreen,d]),!A)return null;let M=e.fullscreen&&e.token&&u&&l.length<xe,w=(I==null?void 0:I.body.trim())||"",R=l.length+(w?1:0);function L(p){var X;if(g||w)return;let C=(X=A.jsxTable)==null?void 0:X.find(G=>G.wsrc===p.wsrc&&G.tag===p.tag);j({key:le(),target:"board:"+A.id,boardTitle:A.title||A.id,wsrc:C==null?void 0:C.wsrc,line:C==null?void 0:C.line,column:C==null?void 0:C.column,tag:p.clickedTag||p.tag,nth:p.nth,count:p.count,elementText:p.text,body:""}),h("")}function D(){!w||g||l.length>=xe||(c(p=>[...p,{...I,body:w}]),j(null))}async function U(){var G,Z;if(!e.token||g||R===0||R>xe)return;let p=w?[...l,{...I,body:w}]:l,C=p.map(({key:V,boardTitle:Q,...K})=>K),X=JSON.stringify(C);((G=O.current)==null?void 0:G.content)!==X&&(O.current={content:X,id:le()}),_(!0),h(n("canvas.annotation.sending"));try{let V=await fetch(J+"/design/comments?projectId="+encodeURIComponent(t.projectId),{method:"POST",headers:{"content-type":"application/json","x-whales-token":e.token},body:JSON.stringify({batchId:O.current.id,comments:C})}),Q=await V.json();if(!V.ok||(Q==null?void 0:Q.code)!==200)throw new Error((Q==null?void 0:Q.msg)||String(V.status));let K=n("canvas.annotation.saved",{count:p.length}),se=(Z=Q.data)==null?void 0:Z.delivered;h(K+n("canvas.annotation.delivery."+(["sent","partial","failed"].includes(se)?se:"unknown"))),c([]),j(null),O.current=null}catch(V){h(n("canvas.annotation.failed",{reason:String((V==null?void 0:V.message)||V)}))}finally{_(!1)}}let P=Math.min(1,b/me[A.width==="mobile"?"mobile":"desktop"]),T=r.createElement("div",{ref:a,style:{display:"grid",justifyItems:"center",minWidth:0,overflow:"hidden"}},e.fullscreen?null:r.createElement("div",{style:{justifySelf:"end",padding:"6px 10px"}},r.createElement(ke,{target:A.id,exportRef:o,labels:e.exportLabels})),s.length>1?r.createElement("button",{type:"button",className:"daw-wb-btn","data-variant":"ghost",onClick:()=>f(p=>p.slice(0,-1))},e.backLabel||"\u8FD4\u56DE\u4E0A\u4E00\u5C4F"):null,r.createElement(Ne,{projectId:t.projectId,kind:"artboard",id:A.id,title:A.title,packId:t.packId,width:A.width,scale:P,interactive:!0,snapshot:x,delivery:t,exportRef:o,exportLabels:e.exportLabels,renderRevision:String(e.renderRevision||0)+":"+y,mode:M?"annotate":"view",onAnnotationPick:L,onNavigate:p=>{p!==A.id&&A.links.includes(p)&&t.boards.some(C=>C.id===p)&&f(C=>[...C,p])}}));return r.createElement(r.Fragment,null,r.createElement("div",{ref:i}),(0,Qe.createPortal)(T,d),r.createElement("dialog",{ref:m,"aria-label":A.title||A.id,onCancel:p=>{var C;p.preventDefault(),(C=e.onCloseFullscreen)==null||C.call(e)},onClose:()=>{var p,C;e.fullscreen&&!((p=m.current)!=null&&p.open)&&((C=e.onCloseFullscreen)==null||C.call(e))},onClick:p=>{var C;p.target===p.currentTarget&&((C=e.onCloseFullscreen)==null||C.call(e))},style:{width:"calc(100vw - 32px)",maxWidth:"none",height:"calc(100dvh - 32px)",maxHeight:"none",padding:0,border:"1px solid var(--daw-border, #dce2ee)",borderRadius:12,background:"var(--daw-surface, #fff)",color:"var(--daw-text, #172033)"}},r.createElement("div",{style:{height:"100%",display:"flex",flexDirection:"column"}},r.createElement("header",{style:{...ne.head,cursor:"default",flexShrink:0,flexWrap:"wrap"}},r.createElement("button",{type:"button",className:"daw-wb-btn","data-variant":"ghost",onClick:()=>{var p;return(p=e.onCloseFullscreen)==null?void 0:p.call(e)}},e.closeLabel||"\u5173\u95ED"),r.createElement("strong",{style:{flex:"1 1 120px",minWidth:0,whiteSpace:"normal",overflowWrap:"anywhere"}},A.title||A.id),r.createElement("button",{type:"button",className:"daw-wb-btn","data-variant":"ghost",onClick:()=>S(p=>p+1)},"\u91CD\u65B0\u6E32\u67D3"),r.createElement(ke,{target:A.id,exportRef:o,labels:e.exportLabels}),e.token?r.createElement("button",{type:"button",className:"daw-wb-btn","data-variant":"tool","aria-pressed":u,onClick:()=>E(!u)},n(u?"canvas.annotation.stop":"canvas.annotation.start")):null),r.createElement("div",{ref:k,className:"nowheel",style:{flex:1,minHeight:0,overflow:"auto",background:"#f5f6f8"}}),u||I||l.length>0||v?r.createElement("section",{className:"daw-chat-annotations","aria-label":n("canvas.annotation.title")},l.length>0?r.createElement("ol",null,l.map((p,C)=>r.createElement("li",{key:p.key},r.createElement("div",null,r.createElement("strong",null,Ze(p,n)),r.createElement("p",null,p.body)),r.createElement("button",{type:"button",className:"daw-wb-btn","data-variant":"quiet","aria-label":n("canvas.annotation.removeNumber",{number:C+1}),disabled:g,onClick:()=>c(X=>X.filter(G=>G.key!==p.key))},n("canvas.annotation.remove"))))):null,I?r.createElement("div",null,r.createElement("strong",null,Ze(I,n)),r.createElement("textarea",{key:I.key,autoFocus:!0,"aria-label":n("canvas.annotation.body"),placeholder:n("canvas.annotation.placeholder"),value:I.body,maxLength:1e3,disabled:g,onChange:p=>j({...I,body:p.target.value})}),r.createElement("div",{className:"daw-chat-annotation-actions"},r.createElement("button",{type:"button",className:"daw-wb-btn","data-variant":"ghost",disabled:!w||g,onClick:D},n("canvas.annotation.add")),r.createElement("button",{type:"button",className:"daw-wb-btn","data-variant":"quiet",disabled:g,onClick:()=>j(null)},n("canvas.annotation.cancel")))):u&&!v?r.createElement("p",null,M?n("canvas.annotation.pick"):n("canvas.annotation.limit",{count:xe})):null,r.createElement("div",{className:"daw-chat-annotation-actions"},R>0?r.createElement("button",{type:"button",className:"daw-wb-btn",disabled:g||!e.token,onClick:U},n("canvas.annotation.submit",{count:R})):null,r.createElement("span",{role:"status"},v))):null)))}function Ot(e,t,n){let o=n||{};ie(()=>{if(typeof e!="string"||e===""||typeof t!="string"||t==="")return;let a=!0,m=null,i=document.createElement("div");i.style.cssText="position:fixed;left:-10000px;top:0;width:1024px;height:800px;overflow:hidden",document.body.appendChild(i);let k=document.createElement("iframe");k.style.cssText="width:1024px;height:800px;border:0",i.appendChild(k);let d=null,b="";async function y(u){if(d&&b===u)return;d==null||d.destroy(),d=null;let[E,I]=await Promise.all([pe(),fe(u)]);if(!a)throw new Error("\u753B\u5E03\u5DF2\u5173\u95ED");let j=Ee(k,{title:"whales-design-live"});d=j;let l=await j.init({runtime:E,styles:I.styles,bundle:I.bundle});if((l==null?void 0:l.ok)===!1||l!=null&&l.timeout||l!=null&&l.cancelled)throw j.destroy(),d=null,new Error(l.error||"\u6C99\u7BB1\u521D\u59CB\u5316\u5931\u8D25");b=u}async function S(u){var l;let E=u.target||{},I=E.type==="artboard"?"artboard":"component",j=I==="artboard"?E.artboardId:E.name;try{Se(e,I,j);let c=await ge(e,I,j,0,t,[],o.packId);if(c===null||c.code===""){await s({requestId:u.requestId,ok:!1,error:"\u62FF\u4E0D\u5230\u7F16\u8BD1\u4EA7\u7269"});return}await y(c.packId||o.packId||"shadcn");let v=Array.isArray((l=c.meta)==null?void 0:l.examples)?c.meta.examples:[],h=await d.render({name:j,code:c.code,props:v[Number(u.exampleIndex)||0]||{},dependencies:(c.deps||[]).map(g=>({name:g.name,code:g.code}))});await s({requestId:u.requestId,ok:h.ok!==!1,error:h.error||"",consoleErrors:h.consoleErrors||[],missingCssVariables:h.missingCssVariables||[],ms:h.ms,width:h.width,height:h.height,nodeCount:h.nodeCount,textLength:h.textLength,textSample:h.textSample,empty:h.empty,buttons:h.buttons,inputs:h.inputs,tables:h.tables})}catch(c){await s({requestId:u.requestId,ok:!1,error:String(c&&c.message||c)})}}async function s(u){try{await fetch(J+"/design/live/result",{method:"POST",headers:{"content-type":"application/json","x-whales-token":t},body:JSON.stringify(u)})}catch{}}async function f(){if(a){try{let u=await fetch(J+"/design/live?projectId="+encodeURIComponent(e),{headers:{"x-whales-token":t}});if(u.ok){let E=await u.json(),I=E&&E.data&&Array.isArray(E.data.requests)?E.data.requests:[];for(let j of I)await S(j)}}catch{}a&&(m=setTimeout(f,4e3))}}return f(),()=>{a=!1,m&&clearTimeout(m),d&&d.destroy(),i.remove()}},[e,t,o.packId])}async function Bt(e){let t=e&&e.data||{},n=e&&e.projectId?e.projectId:"",o=e.kind==="artboard"?"artboard":"component",a=o==="artboard"?t.artboardId:t.name,m=typeof e.token=="string"?e.token:"",[i,k]=await Promise.all([de(n,o,a,m,e.packId),pe().catch(()=>"")]),d=document.createElement("div");d.style.cssText="position:fixed;inset:0;z-index:2147483000;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;padding:20px";let b=document.createElement("div");b.style.cssText="width:min(1280px,97vw);height:min(860px,94vh);background:#fff;border-radius:12px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 64px rgba(0,0,0,.35)";let y=document.createElement("div");y.style.cssText="display:flex;align-items:center;gap:10px;padding:10px 14px;border-bottom:1px solid #dce2ee;font:13px system-ui";let S=document.createElement("b");S.textContent=i&&i.meta&&i.meta.title||a;let s=document.createElement("span");s.style.color="#8a93a6",s.textContent=a+".tsx",y.append(S,s);let f=document.createElement("span");f.style.cssText="margin-left:12px;font:11px system-ui;color:#8a93a6",y.appendChild(f);let u=document.createElement("button");u.textContent="\u89E3\u9501\u8BA9 AI \u7EE7\u7EED\u6539",u.style.cssText="margin-left:auto;font:12px system-ui;padding:4px 10px;border-radius:6px;border:1px solid #dce2ee;background:#fff;cursor:pointer;display:none",y.appendChild(u);let E=document.createElement("button");E.textContent="\u4FDD\u5B58",E.style.cssText="font:12px system-ui;padding:4px 12px;border-radius:6px;border:1px solid #2563eb;background:#2563eb;color:#fff;cursor:pointer",y.appendChild(E);let I=document.createElement("button");I.textContent="\u5173\u95ED",I.style.cssText="font:12px system-ui;padding:4px 10px;border-radius:6px;border:1px solid #dce2ee;background:#fff;cursor:pointer",I.onclick=()=>d.remove(),y.appendChild(I);let j=document.createElement("div");j.style.cssText="flex:1;display:flex;min-height:0";let l=document.createElement("div");l.style.cssText="flex:1;display:flex;flex-direction:column;min-width:0;border-right:1px solid #dce2ee";let c=document.createElement("textarea");c.spellcheck=!1,c.value=i?i.source:"",c.style.cssText="flex:1;width:100%;border:0;outline:none;resize:none;padding:14px;font:12px/1.6 ui-monospace,Consolas,monospace;background:#fbfcfe;color:#1e2430;tab-size:2",l.appendChild(c);let v=document.createElement("div");v.style.cssText="width:min(560px,46%);display:flex;flex-direction:column;min-width:0;background:#f6f8fb";let h=document.createElement("iframe");h.setAttribute("sandbox","allow-scripts"),h.setAttribute("srcdoc",ue({title:"\u6E90\u7801\u9884\u89C8"})),h.style.cssText="flex:1;width:100%;border:0;background:#fff",v.appendChild(h),j.append(l,v);let g=document.createElement("div");g.style.cssText="display:none;padding:8px 12px;border-top:1px solid #fecaca;background:#fef2f2;color:#991b1b;font:11px/1.6 ui-monospace,Consolas,monospace;max-height:120px;overflow:auto;white-space:pre-wrap",b.append(y,j,g),d.appendChild(b),document.body.appendChild(d),d.addEventListener("click",w=>{w.target===d&&d.remove()});let _=null,O=i&&i.compiledCode||"";try{let w=await fe((i==null?void 0:i.packId)||e.packId||t.packId);_=Ee(h,{title:"\u6E90\u7801\u9884\u89C8"});let R=await _.init({runtime:k,styles:w.styles,bundle:w.bundle});if((R==null?void 0:R.ok)===!1||R!=null&&R.timeout)throw new Error(R.error||"\u6C99\u7BB1\u521D\u59CB\u5316\u5931\u8D25")}catch(w){_==null||_.destroy(),_=null,f.textContent="\u6C99\u7BB1\u521D\u59CB\u5316\u5931\u8D25\uFF1A"+String(w&&w.message||w)}let A=null,x=0;async function M(w){let R=++x;E.disabled=!0,f.textContent="\u7F16\u8BD1\u4E2D\u2026";try{let D=await(await fetch(J+"/design/compile",{method:"POST",headers:{"content-type":"application/json","x-whales-token":m},body:JSON.stringify({projectId:n,kind:o,name:o==="component"?a:void 0,artboardId:o==="artboard"?a:void 0,source:w})})).json();if(R!==x)return;if(!D||D.code!==200||!D.data||D.data.compile&&D.data.compile.ok===!1){let U=D&&D.data&&D.data.compile&&D.data.compile.errors?D.data.compile.errors:[];g.style.display="block",g.textContent=U.length>0?U.map(P=>P.message).join(`
`):String(D&&D.msg||"\u7F16\u8BD1\u5931\u8D25"),f.textContent="\u7F16\u8BD1\u5931\u8D25",E.disabled=!1;return}g.style.display="none",O=D.data.compiled||O,f.textContent="\u7F16\u8BD1\u901A\u8FC7",E.disabled=!1,_!==null&&await _.render({name:a,code:O,props:i&&i.meta&&i.meta.examples&&i.meta.examples[0]||{},isBoard:o==="artboard"})}catch(L){if(R!==x)return;g.style.display="block",g.textContent="\u7F16\u8BD1\u8BF7\u6C42\u5931\u8D25\uFF1A"+String(L&&L.message||L),E.disabled=!1}}if(c.addEventListener("input",()=>{A&&clearTimeout(A),A=setTimeout(()=>M(c.value),500)}),E.onclick=async()=>{f.textContent="\u4FDD\u5B58\u4E2D\u2026";try{let R=await(await fetch(J+"/design/source",{method:"POST",headers:{"content-type":"application/json","x-whales-token":m},body:JSON.stringify({projectId:n,kind:o,name:o==="component"?a:void 0,artboardId:o==="artboard"?a:void 0,source:c.value})})).json();R&&R.code===200&&R.data&&R.data.written===!0?(f.textContent="\u5DF2\u4FDD\u5B58\uFF08agent \u4E4B\u540E\u4E0D\u80FD\u6539\u8FD9\u4E2A\u4E86\uFF09",Se(n,o,a),u.style.display=""):f.textContent="\u4FDD\u5B58\u5931\u8D25\uFF1A"+String(R&&R.msg||"\u672A\u77E5\u9519\u8BEF")}catch(w){f.textContent="\u4FDD\u5B58\u5931\u8D25\uFF1A"+String(w&&w.message||w)}},u.onclick=async()=>{f.textContent="\u89E3\u9501\u4E2D\u2026";try{let R=await(await fetch(J+"/design/unlock",{method:"POST",headers:{"content-type":"application/json","x-whales-token":m},body:JSON.stringify({projectId:n,kind:o,name:o==="component"?a:void 0,artboardId:o==="artboard"?a:void 0})})).json();f.textContent=R&&R.code===200&&R.data&&R.data.unlocked?"\u5DF2\u89E3\u9501\uFF0CAI \u53EF\u4EE5\u7EE7\u7EED\u6539":"\u89E3\u9501\u5931\u8D25\uFF1A"+String(R&&R.msg||""),u.style.display="none"}catch(w){f.textContent="\u89E3\u9501\u5931\u8D25\uFF1A"+String(w&&w.message||w)}},i&&i.userEdited===!0&&(u.style.display=""),O!==""&&_!==null)try{await _.render({name:a,code:O,props:i&&i.meta&&i.meta.examples&&i.meta.examples[0]||{},isBoard:o==="artboard"})}catch{}return{close:()=>d.remove()}}var Dt={component:at,artboard:ot},Lt="";

return module.exports;
} });
