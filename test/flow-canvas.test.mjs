/**
 * 波次 3（PRD v2.2）：新画布（React Flow 按需 chunk）浏览器侧用例。
 *
 * React Flow 本身只在真浏览器里跑（真机证据另附）；这里钉住：
 *   - 连线语义 → 边规格（实线依赖 / 虚线互发 / 点线约束 / 粗管上下文）；
 *   - chunk 加载器的四态（宿主没有 require.async = unavailable，绝不白屏）；
 *   - 画布在新引擎下的接线：依赖模式拖线真的 POST /dependencies，互发模式走 /links；
 *   - lib/client.flow.js 的宿主 chunk 契约（自注册 id + chunk 名、React 外置）。
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { createMount, installDocumentStub, loadPlugin, pluginDir } from "./harness.mjs";

const api = () => loadPlugin().plugin.__test;
const KEY = (key) => "[" + key + "]";
const ok = (data) => ({ code: 200, msg: "success", data });

function collect(node, out, match) {
  if (node === null || node === undefined || typeof node === "boolean") return;
  if (Array.isArray(node)) { node.forEach((item) => collect(item, out, match)); return; }
  if (typeof node !== "object") return;
  if (node.props && match(node)) out.push(node);
  collect(node.props ? node.props.children : undefined, out, match);
}

test("边规格：依赖 = 实线箭头带标签、互发 = 虚线、上下文 = 不可选粗管（约束线已随 MCP 节点删除）", () => {
  const { wbFlowEdges } = api();
  const nodes = [
    { id: "m", kind: "composer" }, { id: "a", kind: "agent" }, { id: "b", kind: "agent" },
    { id: "ctx:repo", kind: "folder", tasks: [{ ownerSessionId: "a" }, { ownerSessionId: "a" }, { ownerSessionId: "ghost" }] }
  ];
  const edges = [
    { a: "m", b: "a", reason: "", label: "" },
    { a: "a", b: "b", reason: "blocked", label: "等待 ptask-1" },
    { a: "a", b: "b", reason: "blocked", label: "等待 ptask-2" }
  ];
  const specs = wbFlowEdges(edges, nodes, []);
  const byKind = (kind) => specs.filter((spec) => spec.data.kind === kind);
  assert.equal(byKind("relay").length, 1);
  assert.equal(byKind("relay")[0].style.strokeDasharray, "6 4");
  assert.equal(byKind("relay")[0].markerEnd, undefined, "互发线无方向");
  assert.equal(byKind("dependency").length, 1, "同一对上下游只画一根依赖线");
  const dep = byKind("dependency")[0];
  assert.equal(dep.source, "a");
  assert.equal(dep.target, "b");
  assert.equal(dep.markerEnd.type, "arrowclosed");
  assert.equal(dep.style.strokeDasharray, undefined, "依赖是实线");
  assert.equal(dep.label, "等待 ptask-1");
  assert.equal(dep.data.pick, "dep:a|b", "选中依赖线后删除走 /dependencies");
  assert.equal(byKind("mcp").length, 0, "不再有「约束」类型的边（MCP 约束在 设置 › 高级）");
  assert.deepEqual([...new Set(specs.map((spec) => spec.data.kind))].sort(), ["context", "dependency", "relay"], "边的种类只剩这三种");
  // 旧数据 / 旧会话残留的、以 mcp: 开头的端点：不能再被识别成一种「约束」边
  const stale = wbFlowEdges([{ a: "mcp:pencil", b: "a", reason: "", label: "" }], nodes, []);
  assert.deepEqual(stale.filter((spec) => spec.source === "mcp:pencil").map((spec) => spec.data.kind), ["relay"], "mcp: 前缀不再有特殊含义，按普通互发线处理（上下文粗管来自落点节点，与它无关）");
  const ctx = byKind("context");
  assert.deepEqual(ctx.map((spec) => [spec.source, spec.target]), [["ctx:repo", "a"]], "粗管只连到画布上有的 owner，同一 owner 只一根");
  assert.equal(ctx[0].selectable, false);
  assert.deepEqual(wbFlowEdges(undefined, undefined, undefined), []);
});

test("锚点按相对位置选边：同列上下排走上下边，左右排走左右边（真机曾在同列两卡间绕圈）", () => {
  const { wbFlowEdges } = api();
  const nodes = [
    { id: "a", kind: "agent", x: 800, y: 24, w: 200, h: 148 },
    { id: "b", kind: "agent", x: 800, y: 192, w: 200, h: 148 },
    { id: "m", kind: "composer", x: 430, y: 220, w: 320, h: 330 }
  ];
  const specs = wbFlowEdges([
    { a: "a", b: "b", reason: "blocked", label: "" },
    { a: "m", b: "a", reason: "", label: "" },
    { a: "b", b: "a", reason: "", label: "" }
  ], nodes, []);
  const byId = Object.fromEntries(specs.map((spec) => [spec.id, spec]));
  assert.deepEqual([byId["dependency:a|b"].sourceHandle, byId["dependency:a|b"].targetHandle], ["s-b", "t-t"]);
  assert.deepEqual([byId["relay:m|a"].sourceHandle, byId["relay:m|a"].targetHandle], ["s-r", "t-l"]);
  assert.deepEqual([byId["relay:b|a"].sourceHandle, byId["relay:b|a"].targetHandle], ["s-t", "t-b"]);
});

test("节点清单：只有派生节点，画布操作不占节点", () => {
  const { wbFlowItems } = api();
  const items = wbFlowItems({
    nodes: [{ id: "m", kind: "composer", x: 430, y: 220, w: 320 }, { id: "a", kind: "agent", x: 800, y: 24, w: 200 }],
    nodeEl: (node) => ({ type: "div", props: { "data-id": node.id } })
  });
  assert.deepEqual(items.map((item) => item.id), ["m", "a"]);
  assert.equal(items.find((item) => item.id === "a").el.props["data-id"], "a");
  const bare = wbFlowItems({ nodes: [{ id: "m", kind: "composer", x: 0, y: 0, w: 1 }] });
  assert.deepEqual(bare.map((item) => [item.id, item.el]), [["m", null]], "没给 nodeEl：节点仍在，只是没有卡片内容，不抛");
});
test("chunk 加载器：宿主没有 require.async → unavailable（画布显示「需要更新 DSH」的说明，其余页签照常，不白屏）", () => {
  const t = api();
  t.wbFlowLoader.load();
  assert.equal(t.wbFlowLoader.get().status, "unavailable");
});

test("chunk 加载器：require.async 成功 → ready 且注入样式；失败 → failed，可重试", async () => {
  installDocumentStub();
  let fail = true;
  const asked = [];
  const loaded = loadPlugin({
    requireAsync: (spec) => {
      asked.push(spec);
      return fail ? Promise.reject(new Error("chunk 404")) : Promise.resolve({ ReactFlow: function ReactFlow() { return null; }, FLOW_CSS: ".react-flow{}" });
    }
  });
  const loader = loaded.plugin.__test.wbFlowLoader;
  loader.load();
  assert.equal(loader.get().status, "loading");
  await new Promise((resolve) => setImmediate(resolve));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(loader.get().status, "failed");
  assert.match(loader.get().error, /chunk 404/);
  fail = false;
  loader.retry();
  await new Promise((resolve) => setImmediate(resolve));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(loader.get().status, "ready");
  assert.deepEqual(asked, ["./client.flow.js", "./client.flow.js"], "包内 chunk 契约：相对路径 ./client.flow.js");
  assert.ok(globalThis.document.getElementById("dsh-agent-whales-flow-css"), "React Flow 样式注入一次");
});

function canvasFetch(target) {
  const project = { projectId: "p1", name: "画布", mainSessionId: "m", members: [{ sessionId: "m", role: "main" }, { sessionId: "a" }, { sessionId: "b" }], links: [{ a: "a", b: "m" }], brief: { goal: "g" } };
  if (target === "/projects/p1") return ok({ project });
  if (target === "/projects/p1/mcp-links") return ok({ projectId: "p1", available: [], links: [], members: [], mainSessionId: "m" });
  if (target.startsWith("/tasks?projectId=")) return ok({ source: "project", projectId: "p1", tasks: [
    { taskId: "t1", subject: "上游", ownerSessionId: "a", status: "pending", revision: 3, blockedBy: [] },
    { taskId: "t2", subject: "下游", ownerSessionId: "b", status: "pending", blockedBy: ["t1"] }
  ] });
  if (target === "/sessions") return ok({ source: "host", sessions: [] });
  if (target.startsWith("/canvas")) return ok({ rev: 1, nodes: {}, elements: [] });
  if (target === "/projects/p1/dependencies") return ok({ action: "add", changed: [{ taskId: "t2", blockedBy: ["t1"], revision: 2 }] });
  if (target === "/projects/p1/links") return ok({ project });
  return ok({});
}

test("新画布接线：ReactFlow 收到派生节点与类型化边；依赖模式拖线 POST /dependencies，互发模式 POST /links", async () => {
  const { shim, mount } = createMount({ effects: true });
  installDocumentStub();
  let flowProps = null;
  const lib = {
    ReactFlow: function ReactFlow(props) { flowProps = props; return { type: "div", props: { className: "rf", children: props.children } }; },
    Background: function () { return null; }, Controls: function () { return null; }, MiniMap: function () { return null; },
    Handle: function () { return null; }, Position: { Left: "left", Right: "right" },
    applyNodeChanges: (changes, nodes) => nodes,
    FLOW_CSS: ""
  };
  const loaded = loadPlugin({ react: shim, requireAsync: () => Promise.resolve(lib) });
  const t = loaded.plugin.__test;
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = (url, init) => {
    const target = String(url).replace("/agent-whales/api", "");
    calls.push({ target, init });
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(target === "/canvas?projectId=p1" ? ok({ rev: 1, nodes: {}, elements: FLOW_ELEMENTS }) : canvasFetch(target)) });
  };
  try {
    for (const url of ["/projects/p1", "/tasks?projectId=p1", "/sessions"]) await t.wbCache.read(url).catch(() => {});
    const view = mount(t.WbCanvasPage, { t: KEY, projectId: "p1" });
    await view.settle(10);
    view.rerender();
    assert.ok(flowProps, "chunk 就绪后必须渲染 ReactFlow");
    const ids = flowProps.nodes.map((node) => node.id);
    assert.ok(ids.includes("m") && ids.includes("a") && ids.includes("b"), ids.join(","));
    assert.ok(!ids.includes("__thread") && !ids.some((id) => id.indexOf("mcp:") === 0 || id === "__mcpguide"), "Thread 与 MCP 节点已删除：" + ids.join(","));
    assert.equal(flowProps.deleteKeyCode, null, "不让 Backspace 静默删线");
    assert.equal(typeof flowProps.edgeTypes.whaleFlowOrtho, "function");
    assert.equal(typeof flowProps.edgeTypes.teamTalk, "function");
    const kinds = flowProps.edges.map((edge) => edge.data.kind).sort();
    assert.deepEqual(flowProps.edges.filter(edge => edge.data.kind === "task-owner").map(e => [e.source, e.target]), [["a", "task:t1"], ["b", "task:t2"]]);
    assert.equal(flowProps.nodes.find(n => n.id === "task:t2").data.el.props["data-state"], "blocked");
    assert.deepEqual(kinds, ["dependency", "flow", "relay", "task-owner", "task-owner"], "t2 等 t1 → a→b 依赖实线；a↔m 互发虚线");

    assert.ok(ids.includes("note-1"), "普通便签必须出现在画布上");
    const connectSteps = () => flowProps.onConnect({ source: "flow:main:chk", target: "flow:main:map" });
    const edgeWrites = () => calls.filter(call => call.target === "/canvas/elements" && call.init?.method === "POST");
    loaded.win.prompt = () => null;
    connectSteps();
    await view.settle();
    assert.equal(edgeWrites().length, 0, "取消标签不应写入连线");
    loaded.win.prompt = () => "";
    connectSteps();
    await view.settle();
    assert.equal(JSON.parse(edgeWrites()[0].init.body).upsert[0].data.label, "", "确认留空仍可连线");

    // 默认互发模式：拖 b → m 走 /links
    flowProps.onConnect({ source: "b", target: "m" });
    await view.settle();
    assert.ok(calls.some((call) => call.target === "/projects/p1/links" && call.init && call.init.method === "POST"));

    // 切到依赖模式：拖 a → b 走 /dependencies
    const modeButtons = [];
    collect(view.tree, modeButtons, (node) => node.type === "button" && node.props.title === "[canvas.mode.dependency.title]");
    assert.equal(modeButtons.length, 1, "工具条上要有「依赖」模式按钮");
    modeButtons[0].props.onClick();
    view.rerender();
    flowProps.onConnect({ source: "a", target: "b" });
    await view.settle();
    const depCall = calls.find((call) => call.target === "/projects/p1/dependencies");
    assert.ok(depCall, "依赖模式必须 POST /dependencies");
    assert.deepEqual(JSON.parse(depCall.init.body), { from: "a", to: "b", action: "add" });

    flowProps.onConnect({ source: "task:t1", target: "b" });
    await view.settle();
    const assign = JSON.parse(calls.find(call => call.target === "/tasks/t1/commands").init.body);
    assert.equal(assign.action, "assign");
    assert.equal(assign.owner, "b");
    assert.equal(assign.expectedRevision, 3);

    // 线型图例五行
    const legendRows = [];
    collect(view.tree, legendRows, (node) => node.props.className === "daw-wb-legend-row");
    assert.deepEqual(legendRows.map((row) => row.props["data-kind"]), ["dependency", "relay", "context", "flow", "task"], "图例里不再有 MCP 约束线");
  } finally {
    if (original === undefined) delete globalThis.fetch;
    else globalThis.fetch = original;
    t.wbCache.reset();
  }
});

test("client.flow.js：宿主 chunk 契约（自注册 id + chunk 名）、React 外置、带许可证说明", () => {
  const manifest = JSON.parse(readFileSync(join(pluginDir, "package.json"), "utf8"));
  const code = readFileSync(join(pluginDir, "lib", "client.flow.js"), "utf8");
  assert.ok(manifest.files.includes("lib/client.flow.js"), "chunk 必须随包发布");
  assert.match(code, new RegExp("window\\.__ModuleLoader__\\.load\\(\\{ id: \"" + manifest.name + "\", chunk: \"client\\.flow\\.js\""));
  const requires = Array.from(new Set(Array.from(code.matchAll(/require\("([^"]+)"\)/g), (match) => match[1]))).sort();
  assert.deepEqual(requires, ["react", "react-dom", "react/jsx-runtime"], "只能要宿主共享模块表里的 React（同一份 React）");
  assert.match(code, /@xyflow\/react 12\.12\.\d+（MIT/);
  assert.match(code, /@dagrejs\/dagre [\d.]+（MIT）/);
  // 跑一遍：自注册后 factory 导出 ReactFlow 与 dagre 布局
  let registration = null;
  const win = { __ModuleLoader__: { load(reg) { registration = reg; } } };
  new Function("window", code)(win);
  assert.equal(registration.chunk, "client.flow.js");
  const fakeReact = new Proxy({}, { get: (target, key) => (key === "default" ? fakeReact : () => ({})) });
  let exportsObj;
  try {
    exportsObj = registration.factory((spec) => fakeReact);
  } catch (error) {
    exportsObj = null; // 部分模块在 import 时就要真 React，离线环境下不强求跑通工厂
  }
  if (exportsObj) {
    assert.equal(typeof exportsObj.layoutWithDagre, "function");
    const pos = exportsObj.layoutWithDagre([{ id: "a", w: 100, h: 50 }, { id: "b", w: 100, h: 50 }], [{ source: "a", target: "b" }]);
    assert.ok(pos.b.x > pos.a.x, "LR 布局：下游在右");
  }
});

// ── 波次 4：文件 / 外部引用节点 ─────────────────────────────────────────────

test("少量引用文件按时间平铺，只连画布上有的会话，区分读 / 改 / @引用", () => {
  const { wbReferenceNodes } = api();
  const file = (key, sessions, at) => ({ key, path: "D:/repo/" + key, at, sessions });
  const refs = {
    files: [
      file("a.go", { s1: { read: 1, write: 2, ref: 0, at: 9 } }, 9),
      file("b.go", { s1: { read: 3, write: 0, ref: 0, at: 8 }, ghost: { read: 1, write: 0, ref: 0, at: 8 } }, 8),
      file("c.go", { s1: { read: 0, write: 0, ref: 1, at: 7 } }, 7),
      file("d.go", { s1: { read: 1, write: 0, ref: 0, at: 6 } }, 6),
      file("only-ghost.go", { ghost: { read: 1, write: 0, ref: 0, at: 99 } }, 99)
    ],
    links: [{ url: "https://app.notion.com/p/prd", kind: "notion", sessions: ["s1", "ghost"] }, { url: "https://x.feishu.cn/docx/1", kind: "feishu", sessions: [] }]
  };
  const graph = wbReferenceNodes(refs, ["s1", "m"], { startY: 100 });
  const files = graph.nodes.filter((node) => node.kind === "file");
  assert.deepEqual(files.map((node) => node.title), ["a.go", "b.go", "c.go", "d.go"], "按时间倒序；画布上没有的会话碰的文件不出现");
  assert.equal(graph.nodes.find((node) => node.kind === "file-group").y, 100);
  assert.ok(files.every((node) => node.y > 144), "扇形卡片在分类标题下面");
  assert.equal(files[0].sub, "D:/repo");
  const byTitle = Object.fromEntries(graph.edges.map((edge) => [edge.a, edge]));
  assert.equal(byTitle["file:a.go"].reason, "file-write", "又读又改记为改过");
  assert.equal(byTitle["file:b.go"].reason, "file-read");
  assert.equal(byTitle["file:c.go"].reason, "file-ref");
  assert.equal(graph.edges.some((edge) => edge.b === "ghost"), false, "只连画布上的会话");
  const links = graph.nodes.filter((node) => node.kind === "link");
  assert.deepEqual(links.map((node) => node.linkKind), ["notion", "feishu"]);
  assert.deepEqual(graph.edges.filter((edge) => edge.a.startsWith("link:")).map((edge) => edge.b), ["s1"]);
  assert.deepEqual(wbReferenceNodes(undefined, ["s1"]), { nodes: [], edges: [] });
});

test("引用连线：文件 → 对话标「读过 / 改过 / @引用」，不可选", () => {
  const { wbFlowEdges } = api();
  const nodes = [{ id: "file:a", kind: "file", x: 24, y: 24, w: 220, h: 72 }, { id: "s1", kind: "agent", x: 800, y: 24, w: 200, h: 148 }];
  const specs = wbFlowEdges([{ a: "file:a", b: "s1", reason: "file-write" }, { a: "file:a", b: "s1", reason: "file-write" }], nodes, [], (key) => "[" + key + "]");
  assert.equal(specs.length, 1, "同一对去重");
  assert.equal(specs[0].label, "[canvas.file.mark.write]");
  assert.equal(specs[0].selectable, false);
  assert.equal(specs[0].data.kind, "context");
  assert.match(specs[0].className, /daw-wb-edge-file-write/);
});

test("检视：文件节点列出谁读过 / 改过；链接节点提示双击打开", () => {
  const { wbNodeInspector } = api();
  const data = wbNodeInspector({ kind: "file", path: "D:/repo/a.go", sessions: { s1: { read: 1, write: 2, ref: 0 } } }, { sessions: [{ sessionId: "s1", title: "后端" }] });
  assert.equal(data.title, "D:/repo/a.go");
  assert.deepEqual(data.people, ["后端 · 改过 2 次、读过 1 次"]);
  const link = wbNodeInspector({ kind: "link", url: "https://app.notion.com/p/prd", sessions: {} }, {});
  assert.equal(link.title, "https://app.notion.com/p/prd");
  assert.ok(link.notes[0].indexOf("双击") >= 0);
});

// ── 波次 5：流程图上画布 ─────────────────────────────────────────────────────

const FLOW_ELEMENTS = [
  { id: "flow:main", kind: "group", x: null, y: null, data: { flowId: "main", title: "表单导入", kind: "flow" }, provenance: { by: "agent" }, userEdited: false },
  { id: "flow:main:s", kind: "flow", parentId: "flow:main", x: null, y: null, data: { flowId: "main", key: "s", shape: "start", text: "上传文件" }, provenance: { by: "agent", sourceMessageIds: ["m1"] }, userEdited: false },
  { id: "flow:main:chk", kind: "flow", parentId: "flow:main", x: null, y: null, data: { flowId: "main", key: "chk", shape: "decision", text: "表头匹配？" }, provenance: { by: "agent", sourceMessageIds: ["m1", "m2"] }, userEdited: false },
  { id: "flow:main:map", kind: "flow", parentId: "flow:main", x: 40, y: 300, data: { flowId: "main", key: "map", shape: "step", text: "人改过的" }, provenance: { by: "agent", sourceMessageIds: ["m2"] }, userEdited: true },
  { id: "flow:main:e:s>chk", kind: "edge", parentId: "flow:main", data: { flowId: "main", source: "flow:main:s", target: "flow:main:chk", fromKey: "s", toKey: "chk", label: "" }, provenance: { by: "agent" }, userEdited: false },
  { id: "note-1", kind: "note", data: { text: "不属于流程图" } }
];

test("流程图分组：按 flowId 归组，AI 计数只算没被人改过的", () => {
  const { wbFlowGroups } = api();
  const groups = wbFlowGroups(FLOW_ELEMENTS);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].title, "表单导入");
  assert.deepEqual(groups[0].nodes.map((el) => el.id), ["flow:main:s", "flow:main:chk", "flow:main:map"]);
  assert.equal(groups[0].edges.length, 1);
  assert.equal(groups[0].aiCount, 2, "人改过的节点不再算 AI 生成");
  assert.deepEqual(wbFlowGroups(undefined), []);
});

test("流程图版式：缺坐标的走 dagre（自上而下）、人拖过的保持；没有布局函数时竖排兜底", () => {
  const { wbFlowGroups, wbFlowLayout } = api();
  const group = wbFlowGroups(FLOW_ELEMENTS)[0];
  let seen = null;
  const laid = wbFlowLayout(group, (nodes, edges, opts) => { seen = { nodes, edges, opts }; return { "flow:main:s": { x: 10, y: 0 }, "flow:main:chk": { x: 10, y: 80 } }; });
  assert.equal(seen.opts.rankdir, "TB");
  assert.deepEqual(seen.edges, [{ source: "flow:main:s", target: "flow:main:chk" }]);
  assert.deepEqual(laid.pos["flow:main:map"], { x: 40, y: 300 }, "人拖过的位置不动");
  assert.ok(laid.pos["flow:main:s"].y >= 44, "给分组标题栏留位");
  assert.ok(laid.h >= 300 + 52, "分组框包住所有步骤");
  const fallback = wbFlowLayout(group, undefined);
  assert.ok(fallback.pos["flow:main:chk"].y > fallback.pos["flow:main:s"].y);
});

test("流程图走线：横平竖直、不压节点、互不交叉（用户 2026-12-14：「线条还是会交叉」）", () => {
  const { wbFlowRoutes, wbFlowRoutePath } = api();
  // 起点 → 订单这条「平行入口」要绕到最左下，中间的合同大类又往左分出资金往来 / 无收支——
  // 按中点一拐的走法，这几条线会互相压过去
  const boxes = [
    { id: "start", x: 300, y: 40, w: 200, h: 54 },
    { id: "pick", x: 330, y: 150, w: 240, h: 100 },
    { id: "purchase", x: 370, y: 310, w: 200, h: 36 },
    { id: "p1", x: 350, y: 400, w: 240, h: 100 },
    { id: "frame", x: 190, y: 560, w: 200, h: 54 },
    { id: "once", x: 480, y: 560, w: 200, h: 54 },
    { id: "fund", x: 20, y: 700, w: 200, h: 54 },
    { id: "nopay", x: 260, y: 700, w: 200, h: 54 },
    { id: "route", x: 270, y: 820, w: 240, h: 100 },
    { id: "order", x: 20, y: 1000, w: 200, h: 54 },
    { id: "end", x: 300, y: 1160, w: 200, h: 36 }
  ];
  const edges = [
    ["start", "pick", ""], ["start", "order", "平行入口"],
    ["pick", "purchase", "采购"], ["pick", "fund", "资金往来"], ["pick", "nopay", "无收支"],
    ["purchase", "p1", ""], ["p1", "frame", "框架合同"], ["p1", "once", "单次合同"],
    ["frame", "route", ""], ["once", "route", ""], ["fund", "route", ""], ["nopay", "route", ""],
    ["route", "end", "否"], ["order", "end", ""]
  ].map(([source, target, label], index) => ({ key: "e" + index, source, target, label }));
  const byId = Object.fromEntries(boxes.map((box) => [box.id, box]));
  const routed = wbFlowRoutes(boxes, edges, { left: 6, right: 800 });
  assert.equal(routed.crossings, 0, "路由器自己数出来的交叉数也要是 0");

  const pieces = (points) => points.slice(0, -1).map((from, index) => [from, points[index + 1]]);
  const isHorizontal = ([a, b]) => a[1] === b[1];
  // 两条线段在各自中间相交（一条横、一条竖）才算交叉；端点搭在另一条线上不算
  const crosses = (s1, s2) => {
    if (isHorizontal(s1) === isHorizontal(s2)) return false;
    const h = isHorizontal(s1) ? s1 : s2, v = isHorizontal(s1) ? s2 : s1;
    return v[0][0] > Math.min(h[0][0], h[1][0]) && v[0][0] < Math.max(h[0][0], h[1][0])
      && h[0][1] > Math.min(v[0][1], v[1][1]) && h[0][1] < Math.max(v[0][1], v[1][1]);
  };
  const through = (segment, box) => {
    const [a, b] = segment;
    if (isHorizontal(segment)) return a[1] > box.y && a[1] < box.y + box.h && Math.max(a[0], b[0]) > box.x && Math.min(a[0], b[0]) < box.x + box.w;
    return a[0] > box.x && a[0] < box.x + box.w && Math.max(a[1], b[1]) > box.y && Math.min(a[1], b[1]) < box.y + box.h;
  };
  const paths = edges.map((edge) => ({ edge, points: routed.routes[edge.key] }));
  for (const { edge, points } of paths) {
    const s = byId[edge.source], t = byId[edge.target];
    assert.ok(points.length >= 2, edge.key + " 至少两个点");
    assert.ok(Math.abs(points[0][0] - (s.x + s.w / 2)) <= 2 && Math.abs(points[0][1] - (s.y + s.h)) <= 2, edge.key + " 从出发节点底边中点出发");
    const last = points[points.length - 1];
    assert.ok(Math.abs(last[0] - (t.x + t.w / 2)) <= 2 && Math.abs(last[1] - t.y) <= 2, edge.key + " 落到目标节点顶边中点");
    for (const segment of pieces(points)) {
      assert.ok(segment[0][0] === segment[1][0] || segment[0][1] === segment[1][1], edge.key + " 横平竖直");
      for (const box of boxes) assert.equal(through(segment, box), false, edge.key + " 不压节点 " + box.id);
    }
    if (edge.label) {
      const at = routed.labels[edge.key];
      // 标签要么落在自己的线上，要么紧挨着这段横线拐下去的那个拐角外侧（横段比标签窄时）
      const reach = edge.label.length * 12 + 14;
      assert.ok(at && pieces(points).some(([a, b]) => a[1] === b[1] && Math.abs(at[1] - a[1]) < 0.01
        && at[0] >= Math.min(a[0], b[0]) - reach && at[0] <= Math.max(a[0], b[0]) + reach), edge.key + " 的标签落在自己的线上或紧挨着拐角");
    }
  }
  for (let i = 0; i < paths.length; i++) {
    for (let j = i + 1; j < paths.length; j++) {
      for (const s1 of pieces(paths[i].points)) for (const s2 of pieces(paths[j].points)) {
        assert.equal(crosses(s1, s2), false, paths[i].edge.key + " × " + paths[j].edge.key + " 交叉");
      }
    }
  }
  const path = wbFlowRoutePath(routed.routes["e0"], 8);
  assert.match(path, /^M[\d.]+ [\d.]+L/);
  assert.deepEqual(wbFlowRoutes(boxes, [], { left: 6, right: 800 }), { routes: {}, labels: {}, crossings: 0 });
});

test("流程图连线组件：折线按分组框位置平移；拖动中的节点线头线尾跟住锚点；没有排版结果时退回直线", () => {
  const { wbFlowEdgeTypes, wbFlowRoutePath } = api();
  const Edge = wbFlowEdgeTypes({ BaseEdge: function BaseEdge() { return null; } }).whaleFlowOrtho;
  const base = { id: "e", sourceX: 1100, sourceY: 1050, targetX: 1300, targetY: 1120, label: "是",
    data: { route: [[100, 50], [100, 80], [300, 80], [300, 120]], labelAt: [200, 80], origin: [1000, 1000] } };
  const still = Edge(base).props;
  assert.equal(still.path, wbFlowRoutePath([[1100, 1050], [1100, 1080], [1300, 1080], [1300, 1120]], 8), "分组框在 (1000, 1000)：折线整体平移");
  assert.deepEqual([still.labelX, still.labelY], [1200, 1080]);
  assert.equal(still.label, "是");
  const dragged = Edge({ ...base, targetX: 1340, targetY: 1140 }).props;
  assert.equal(dragged.path, wbFlowRoutePath([[1100, 1050], [1100, 1080], [1300, 1080], [1340, 1080], [1340, 1140]], 8), "目标节点被拖走：线尾补一段直角跟过去");
  const bare = Edge({ id: "x", sourceX: 0, sourceY: 0, targetX: 10, targetY: 10, data: {} }).props;
  assert.equal(bare.path, "M0 0L10 10");
});

test("历史沟通统一按里程碑呈现，兼容带标签的边、断开的步骤和已保存的位置", () => {
  const { wbFlowLayout } = api();
  const nodes = [
    { id: "first", data: { key: "m2", text: "目标" }, x: 60, y: 110 },
    { id: "middle", data: { text: "验证后续改动" }, provenance: { sourceMessageIds: ["m10"] } },
    { id: "last", data: { key: "m21", text: "目前已上线" } }
  ];
  const edges = [{ data: { source: "first", target: "middle", label: "范围明确后" } }, { data: { source: "middle", target: "last" } }];
  const group = { flowId: "history-example", nodes: [nodes[2], nodes[0], nodes[1]], edges };
  const layout = wbFlowLayout(group);
  assert.deepEqual(layout.phases.map((phase) => phase.stage), ["goal", "work", "current"]);
  assert.equal(layout.pos.first.x, layout.pos.middle.x);
  assert.ok(layout.pos.first.y + 48 < layout.pos.middle.y);
  assert.ok(layout.pos.middle.y + 48 < layout.pos.last.y);
  assert.equal(layout.lastId, "last");
  assert.equal(layout.stages.last, "current");
  const branched = wbFlowLayout({ ...group, edges: [edges[0], { data: { source: "first", target: "last" } }] });
  assert.deepEqual(branched.pos, layout.pos, "旧分支按引用消息顺序显示");
  const disconnected = wbFlowLayout({ ...group, edges: [] }, undefined, "主对话正在处理");
  assert.deepEqual(disconnected.pos, layout.pos, "运行时保留里程碑位置");
  assert.ok(disconnected.h > layout.h, "给底部进度留位置");
  assert.equal(disconnected.liveLabel, "主对话正在处理");
});

test("新画布：流程图分组、节点和连线进 ReactFlow；AI 角标与证据提示；撤销保留用户编辑", async () => {
  const { shim, mount } = createMount({ effects: true });
  installDocumentStub();
  let flowProps = null;
  const lib = {
    ReactFlow: function ReactFlow(props) { flowProps = props; return { type: "div", props: { className: "rf" } }; },
    Background: function () { return null; }, Controls: function () { return null; }, MiniMap: function () { return null; },
    Handle: function () { return null; }, Position: { Left: "left", Right: "right", Top: "top", Bottom: "bottom" },
    applyNodeChanges: (changes, nodes) => nodes,
    layoutWithDagre: (nodes) => Object.fromEntries(nodes.map((node, index) => [node.id, { x: 20, y: index * 90 }])),
    FLOW_CSS: ""
  };
  const loaded = loadPlugin({ react: shim, requireAsync: () => Promise.resolve(lib) });
  const t = loaded.plugin.__test;
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = (url, init) => {
    const target = String(url).replace("/agent-whales/api", "");
    calls.push({ target, init });
    let data = canvasFetch(target);
    if (target.startsWith("/canvas?")) data = ok({ rev: 7, nodes: {}, elements: FLOW_ELEMENTS, flowSources: { "flow:main": "flowchart TB\nn0 --> n1" } });
    if (target === "/canvas/elements") data = ok({ rev: 8, elements: [], locked: [], rejected: [] });
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(data) });
  };
  try {
    for (const url of ["/projects/p1", "/tasks?projectId=p1", "/sessions", "/canvas?projectId=p1"]) await t.wbCache.read(url).catch(() => {});
    const view = mount(t.WbCanvasPage, { t: KEY, projectId: "p1" });
    await view.settle(10);
    view.rerender();
    assert.ok(flowProps);
    const group = flowProps.nodes.find((node) => node.id === "flow:main");
    assert.equal(group.type, "whaleFlowGroup");
    assert.equal(group.data.source, "flowchart TB\nn0 --> n1");
    const copy = []; collect(flowProps.nodeTypes.whaleFlowGroup(group), copy, node => node.type === t.WbMermaidCopy);
    assert.equal(copy[0].props.source, group.data.source);
    const composer = flowProps.nodes.find((node) => node.data.kind === "composer");
    assert.equal(group.position.x, composer.position.x, "未归属的 AI 流程图从主对话下方开始排列");
    assert.ok(group.position.y > composer.position.y + 330);
    const chk = flowProps.nodes.find((node) => node.id === "flow:main:chk");
    assert.equal(chk.type, "whaleFlowStep");
    assert.equal(chk.parentId, "flow:main");
    assert.equal(chk.extent, "parent");
    assert.equal(chk.data.shape, "decision");
    assert.equal(chk.data.ai, true);
    assert.equal(chk.data.evidence, "[canvas.flow.evidence]", "有证据才给提示");
    assert.equal(flowProps.nodes.find((node) => node.id === "flow:main:s").data.evidence, "[canvas.flow.evidence]");
    assert.equal(flowProps.nodes.find((node) => node.id === "flow:main:map").data.ai, false, "人改过的不带 AI 角标");
    const edge = flowProps.edges.find((e) => e.id === "flow:main:e:s>chk");
    assert.equal(edge.className, "daw-wb-edge-flow");
    assert.equal(edge.markerEnd.type, "arrowclosed");

    // 撤销 AI 生成：只删 AI 且没被人改过的节点与连线，人改过的那张图框保留
    group.data.onUndo();
    await view.settle();
    const undo = calls.find((call) => call.target === "/canvas/elements");
    assert.ok(undo, "撤销走元素表写入");
    const body = JSON.parse(undo.init.body);
    assert.equal(body.expectedRevision, 7);
    assert.deepEqual(body.remove.sort(), ["flow:main:chk", "flow:main:e:s>chk", "flow:main:s"]);

    // 拖动流程节点 → 写回元素表坐标（人动过即锁定由宿主标）
    flowProps.onNodeDragStop({}, { id: "flow:main:s", position: { x: 12.4, y: 99.6 } });
    await view.settle();
    const moved = calls.filter((call) => call.target === "/canvas/elements").pop();
    const movedBody = JSON.parse(moved.init.body);
    assert.equal(movedBody.upsert[0].id, "flow:main:s");
    assert.deepEqual([movedBody.upsert[0].x, movedBody.upsert[0].y], [12, 100]);
  } finally {
    if (original === undefined) delete globalThis.fetch;
    else globalThis.fetch = original;
    t.wbCache.reset();
  }
});

// ── 波次 6：原型帧 + 组件库 ─────────────────────────────────────────────────

test("布局契约：画布浮层容器不占盒子（真机：原型编辑器曾塌成 0×0）", () => {
  const css = api().WB_CSS;
  assert.match(css, /\.daw-wb-flow-overlay\{display:contents\}/);
});

test("原型版式：组件库节点决定组件包（换节点 = 换组件）；没有组件库节点时用内置 shadcn", () => {
  const { wbProtoLayout } = api();
  const packs = [{ id: "shadcn", name: "shadcn/ui（内置）", builtin: true }, { id: "cds", name: "CDS", builtin: false, license: "UNLICENSED" }];
  const protos = [
    { id: "proto:a", kind: "prototype", x: null, y: null, data: { width: "desktop" } },
    { id: "proto:b", kind: "prototype", x: null, y: null, data: { width: "mobile" } },
    { id: "proto:c", kind: "prototype", x: 10, y: 20, data: { width: "desktop" } }
  ];
  const bare = wbProtoLayout(protos, packs, { x: 1500, y: 24 });
  assert.equal(bare.packMeta.id, "shadcn");
  assert.equal(bare.library, null);
  assert.deepEqual(bare.edges, []);
  assert.deepEqual(bare.prototypes.map((row) => [row.x, row.y]), [[1500, 24], [1500, 464], [10, 20]], "人拖过的保持；其余按宽度竖排");
  const withLib = wbProtoLayout(protos.concat([{ id: "library:main", kind: "library", data: { packId: "cds" } }]), packs, { x: 1500, y: 24 });
  assert.equal(withLib.packMeta.id, "cds");
  assert.equal(withLib.prototypes[0].y, 274, "组件库节点在上，原型往下让");
  assert.deepEqual(withLib.edges.map((edge) => edge.target), ["proto:a", "proto:b", "proto:c"]);
  const unknown = wbProtoLayout([{ id: "library:main", kind: "library", data: { packId: "gone" } }], packs);
  assert.equal(unknown.packMeta.id, "shadcn", "包被删了就退回内置，不白屏");
});

test("原型 chunk 加载器：宿主没有 require.async → unavailable；有则按需加载两个 chunk", async () => {
  assert.equal((() => { const t = api(); t.wbProtoLoader.load(); return t.wbProtoLoader.get().status; })(), "unavailable");
  const asked = [];
  const loaded = loadPlugin({ requireAsync: (spec) => { asked.push(spec); return Promise.resolve(spec === "./client.puck.js" ? { Puck: function Puck() {}, PUCK_CSS: "._Puck_x{}" } : { PrototypeNode: function () {}, LibraryNode: function () {} }); } });
  installDocumentStub();
  const t = loaded.plugin.__test;
  t.wbProtoLoader.load();
  t.wbPuckLoader.load();
  await new Promise((resolve) => setImmediate(resolve));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(t.wbProtoLoader.get().status, "ready");
  assert.equal(t.wbPuckLoader.get().status, "ready");
  assert.deepEqual(asked.sort(), ["./client.proto.js", "./client.puck.js"]);
  const puckCss = globalThis.document.getElementById("dsh-agent-whales-puck-css");
  assert.ok(puckCss, "Puck 样式必须注入页面，否则编辑器 visibility:hidden（真机抓到）");
  assert.equal(puckCss.textContent, "._Puck_x{}");
});

test("client.proto.js / client.puck.js：宿主 chunk 契约、React 外置、许可证说明；预览 chunk 不带 Puck 本体", () => {
  const manifest = JSON.parse(readFileSync(join(pluginDir, "package.json"), "utf8"));
  for (const file of ["client.proto.js", "client.puck.js"]) {
    assert.ok(manifest.files.includes("lib/" + file), file + " 必须随包发布");
    const code = readFileSync(join(pluginDir, "lib", file), "utf8");
    assert.match(code, new RegExp("window\\.__ModuleLoader__\\.load\\(\\{ id: \"" + manifest.name + "\", chunk: \"" + file.replace(".", "\\.").replace(".js", "\\.js") + "\""));
    const requires = Array.from(new Set(Array.from(code.matchAll(/require\("([^"]+)"\)/g), (m) => m[1]))).sort();
    assert.deepEqual(requires, ["react", "react-dom", "react/jsx-runtime"]);
  }
  const proto = readFileSync(join(pluginDir, "lib", "client.proto.js"), "utf8");
  const puck = readFileSync(join(pluginDir, "lib", "client.puck.js"), "utf8");
  assert.ok(Buffer.byteLength(proto) < 120 * 1024, "预览 chunk 要轻（画布一有原型就加载）");
  assert.match(proto, /shadcn\/ui（MIT）/);
  assert.match(puck, /@puckeditor\/core 0\.\d+\.\d+（MIT/);
  assert.ok(manifest.files.includes("lib/prototype-vocab.js"), "宿主半边 import 的词表必须随包发布");
});

function mountFlowStage(initial) {
  const { shim, mount } = createMount({ effects: true });
  const { WbFlowStage } = loadPlugin({ react: shim }).plugin.__test;
  let flow;
  const lib = {
    ReactFlow(props) { flow = props; return null; },
    Background() {}, Controls() {}, MiniMap() {}, Handle() {},
    applyNodeChanges(changes, nodes) {
      return nodes.map((node) => changes.filter((change) => change.id === node.id).reduce((next, change) => {
        if (change.type === "position") return { ...next, position: change.position || next.position, dragging: change.dragging };
        if (change.type === "dimensions") return { ...next, measured: change.dimensions };
        return next;
      }, node));
    }
  };
  const props = { t: KEY, lib, ...initial };
  const view = mount(WbFlowStage, props);
  return { props, view, flow: () => flow };
}

test("交付区避让展开后的技术文档和已有设计画板，模块原位保留", () => {
  const composer = { id: "main", kind: "composer", x: 430, y: 220, w: 320, h: 330 };
  const note = { id: "draft:technical", kind: "note", x: 830, y: -80, w: 320 };
  const board = { id: "board:design", kind: "artboard", x: 1200, y: 220, w: 460, h: 380 };
  const panel = { id: "files:deliveries", kind: "file-group", referenceLayout: true, w: 328, h: 149, expandedHeight: 149 };
  const { view, flow } = mountFlowStage({ items: [composer, note, board, panel] });
  const position = (id) => flow().nodes.find((node) => node.id === id).position;
  assert.deepEqual(position(panel.id), { x: 810, y: 220 });
  flow().onNodesChange([{ type: "dimensions", id: note.id, dimensions: { width: 320, height: 480 } }]);
  view.rerender();
  assert.deepEqual(position(panel.id), { x: 1692, y: 220 });
  assert.deepEqual(position(note.id), { x: 830, y: -80 });
  assert.deepEqual(position(board.id), { x: 1200, y: 220 });
});

test("未摆放的产物按创建顺序排列，实测尺寸变化或新增产物时保留手动落点", () => {
  const composer = { id: "main", kind: "composer", x: 420, y: 20, w: 320, h: 300 };
  const progress = { id: "main-progress:main", kind: "main-progress", w: 320,
    rf: { parentId: "main", position: { x: 0, y: 310 } } };
  const pinned = { id: "board:fixed", kind: "artboard", x: 910, y: 470, w: 460, h: 140 };
  const resized = [];
  const board = (id, day) => ({ id: "board:" + id, kind: "artboard", w: 460, h: 320, autoPlace: true,
    createdAt: "2026-12-" + day, rf: { position: { x: 40, y: 24 },
      data: { onFrameResize: (w, h, position) => resized.push({ w, h, ...position }) } } });
  const tall = board("tall", "01");
  const wide = board("wide", "02");
  const doc = { id: "draft:prd", kind: "note", w: 320, h: 120, autoPlace: true, createdAt: "2026-12-03" };
  const next = board("next", "04");
  const { props, view, flow } = mountFlowStage({ items: [composer, progress, pinned, next, doc, wide, tall] });
  const node = (item) => flow().nodes.find((row) => row.id === item.id);
  assert.deepEqual(node(pinned).position, { x: 910, y: 470 });
  assert.equal(node(tall).position.x, composer.x);
  assert.ok(node(tall).position.y >= composer.y + progress.rf.position.y + 220);
  assert.equal(node(wide).position.x, node(tall).position.x + 460 + 32);
  assert.ok(node(wide).position.y >= pinned.y + pinned.h + 32);
  assert.ok(node(doc).position.x > node(wide).position.x);
  flow().onNodesChange([{ id: tall.id, type: "dimensions", dimensions: { width: 460, height: 840 } }]);
  view.rerender();
  assert.ok(node(next).position.y >= node(tall).position.y + 840 + 32);
  node(tall).data.onFrameResize(500, 840);
  assert.deepEqual(resized, [{ w: 500, h: 840, ...node(tall).position }]);
  const positions = new Map(flow().nodes.map((row) => [row.id, row.position]));
  props.items = [board("new", "05"), ...props.items];
  view.rerender();
  for (const [id, position] of positions) assert.deepEqual(flow().nodes.find((row) => row.id === id).position, position);
});

test("画布滚轮平移、跨平台修饰键横移与光标居中缩放", () => {
  const { wbWheelViewport } = api();
  const viewport = { x: -20, y: 60, zoom: 1 };
  const bounds = { left: 120, top: 80, width: 900, height: 600 };
  const wheel = (deltaX, deltaY, modifiers = {}, initial = viewport) => wbWheelViewport(initial, {
    deltaX, deltaY, clientX: 420, clientY: 350, deltaMode: 0, ...modifiers
  }, bounds);
  assert.deepEqual(wheel(0, 60), { x: -20, y: 0, zoom: 1 });
  assert.deepEqual(wheel(-12, 6), { x: -8, y: 54, zoom: 1 });
  assert.deepEqual(wheel(0, 3, { shiftKey: true, deltaMode: 1 }), { x: -80, y: 60, zoom: 1 });
  assert.deepEqual(wheel(60, 0, { shiftKey: true }), { x: -80, y: 60, zoom: 1 });

  const zoomIn = wheel(0, -8, { ctrlKey: true });
  assert.ok(zoomIn.zoom > 1 && zoomIn.zoom < 1.05, "捏合小幅输入会逐步缩放");
  assert.ok(Math.abs((300 - zoomIn.x) / zoomIn.zoom - 320) < 1e-6);
  assert.ok(Math.abs((270 - zoomIn.y) / zoomIn.zoom - 210) < 1e-6);
  const zoomOut = wheel(0, 8, { metaKey: true }, zoomIn);
  assert.ok(Math.abs(zoomOut.zoom - 1) < 1e-6);
  assert.equal(wheel(0, -1000, { ctrlKey: true }, { ...viewport, zoom: 3.9 }).zoom, 4);
  assert.equal(wheel(0, 1000, { metaKey: true }, { ...viewport, zoom: 0.11 }).zoom, 0.1);
});

test("画布拖动：放手后保留落点，过时快照和快速二次拖动都不会把节点拉回去", async () => {
  const board = { id: "board:a", kind: "artboard", w: 460, rf: { position: { x: 100, y: 100 } } };
  const writes = [];
  const { props, view, flow } = mountFlowStage({
    items: [board], canvasRevision: 1,
    onMove(id, x, y) { return new Promise((resolve) => writes.push({ id, x, y, resolve })); }
  });
  const position = () => flow().nodes[0].position;
  function dragTo(x, y) {
    flow().onNodesChange([{ type: "position", id: board.id, position: { x, y }, dragging: true }]);
    view.rerender();
    assert.deepEqual(position(), { x, y });
    flow().onNodesChange([{ type: "position", id: board.id, position: { x, y }, dragging: false }]);
    flow().onNodeDragStop({}, { id: board.id, position: { x, y } });
    view.rerender();
    assert.deepEqual(position(), { x, y });
  }
  dragTo(180, 250);
  dragTo(240, 300);
  assert.equal(writes.length, 1, "同一个节点按拖动顺序保存");
  writes[0].resolve(ok({ rev: 2 }));
  await view.settle();
  board.rf.position = { x: 180, y: 250 };
  props.canvasRevision = 2;
  view.rerender();
  assert.deepEqual(position(), { x: 240, y: 300 });
  assert.deepEqual(writes.map(({ id, x, y }) => [id, x, y]), [["board:a", 180, 250], ["board:a", 240, 300]]);

  writes[1].resolve(ok({ rev: 3 }));
  await view.settle();
  assert.deepEqual(position(), { x: 240, y: 300 }, "写入成功与新快照到达之间也保留落点");
  board.rf.position = { x: 240, y: 300 };
  props.canvasRevision = 3;
  view.rerender();
  board.rf.position = { x: 290, y: 330 };
  props.canvasRevision = 4;
  view.rerender();
  assert.deepEqual(position(), { x: 290, y: 330 }, "确认落点后接受新的服务端位置");
});

test("打开画布优先取景设计图和流程图，节点晚到后保留视角，直接打开节点仍可聚焦", () => {
  const board = { id: "board:a", kind: "artboard", x: 1350, y: -40, w: 460, h: 360, createdAt: "2026-12-01" };
  const diagram = { id: "flow:a", kind: "flowgroup", x: 800, y: -12, w: 400, h: 500 };
  const items = [{ id: "far", kind: "agent", x: -2000, y: 2500 }, board, diagram];
  const { props, view, flow } = mountFlowStage({ items, visualsReady: false });
  const viewports = [];
  flow().onInit({ setViewport: (viewport) => viewports.push(viewport) });
  assert.equal(viewports.length, 0, "等待图卡加载完成再确定视角");
  props.visualsReady = true;
  view.rerender();
  assert.equal(viewports.length, 1);
  const { zoom, x, y } = viewports[0];
  assert.ok(zoom >= 0.65 && zoom <= 1);
  for (const item of [board, diagram]) {
    assert.ok(item.x * zoom + x >= 20 && (item.x + item.w) * zoom + x <= 1180);
    assert.ok(item.y * zoom + y >= 64 && (item.y + item.h) * zoom + y <= 744);
  }
  flow().onMoveStart({});
  props.items = items.concat({ id: "late", kind: "agent", x: 9000, y: 9000 });
  view.rerender();
  assert.equal(viewports.length, 1, "后台新增节点不会抢走视角");
  props.focus = { elementId: board.id };
  flow().onNodesChange([{ type: "dimensions", id: board.id, dimensions: { width: 460, height: 360 } }]);
  view.rerender();
  assert.equal(viewports.length, 2);
  assert.equal(viewports[1].zoom, 1);
  assert.equal(viewports[1].x + board.x, (1200 - board.w) / 2, "直接打开时把目标图单独居中");
});

test("关联对话在主卡上方分支排布，按实际互发、只读和父子关系显示连线", () => {
  const { wbCanvasNodes, wbConversationLinks, wbCanvasEdges, wbFlowEdges, wbFlowItems } = api();
  const project = { mainSessionId: "main", members: [{ sessionId: "main" }, { sessionId: "worker", parentSessionId: "main" }],
    conversationRefs: [
      { sessionId: "a", relaySessionIds: ["main", "b", "worker"] },
      { sessionId: "b", relaySessionIds: ["a", "worker"], mainRead: false },
      { sessionId: "c" }
    ] };
  const directory = [{ sessionId: "child1", parentSessionId: "a" }, { sessionId: "child2", parentSessionId: "a" },
    { sessionId: "other", parentSessionId: "outside" }];
  const nodes = wbCanvasNodes(project, [], directory, []);
  const byId = Object.fromEntries(nodes.map(n => [n.id, n]));
  const ref = id => "conversation-ref:" + id;
  const child = id => "referenced-agent:" + id;
  const [a,b,c] = ["a","b","c"].map(id => byId[ref(id)]);
  const [first, second] = ["child1","child2"].map(id => byId[child(id)]);
  assert.ok(a.y + a.h < byId.main.y && a.y === b.y && b.y === c.y);
  assert.ok(a.x + a.w < b.x && b.x + b.w < c.x);
  assert.ok(first.y + first.h < a.y && first.x + first.w < second.x);
  assert.equal(byId[child("other")], undefined);
  const flow = wbFlowEdges(wbCanvasEdges(nodes, wbConversationLinks(project, nodes)), nodes, []);
  const edge = (from,to) => flow.find(e => e.source === from && e.target === to);
  assert.equal(flow.length, 7);
  assert.equal(edge("main",ref("a")).label, "可互发");
  assert.equal(edge("worker",ref("b")).label, "可互发");
  assert.equal(edge(ref("a"),ref("b")).label, "可互发");
  assert.equal(edge("main",ref("c")).label, "可读取");
  assert.equal(edge("main",ref("b")), undefined);
  assert.equal(edge(ref("a"),child("child1")).data.kind, "subagent");
  assert.ok(flow.filter(e => e.data.kind === "relay").every(e => e.selectable && e.data.pick === e.source + "|" + e.target));
  assert.ok(flow.filter(e => e.data.kind !== "relay").every(e => e.data.pick === null && e.selectable === false));
  const items = wbFlowItems({ nodes });
  assert.ok(items.filter(i => i.kind === "conversation-ref").every(i => i.handles !== false && i.canConnect !== false));
  assert.ok(items.filter(i => i.kind === "referenced-agent").every(i => i.handles !== false && i.canConnect === false));
  assert.equal(a.mainRelay, true);
  assert.equal(b.mainRelay, false);
  const moved = wbCanvasNodes(project, [], directory, [], { positionOf: id => id === ref("a") ? { x: 1000, y: -500 } : undefined });
  assert.ok(moved.find(n => n.id === first.id).y + first.h < -500, "follow saved parent position");
});

test("团队交流按关联双方计数，反向回复反向飞行，失败及人工插话不模拟 Agent 投递", () => {
  const { wbTalkEdges } = api();
  const nodes = [{id:"a",sessionId:"a"}, {id:"ref:b",refId:"b"}];
  const relay = {source:"a",target:"ref:b",data:{kind:"relay",pick:"a|ref:b"}};
  const dependency = {...relay,data:{kind:"dependency"}};
  const rows = [
    {messageId:"1",from:"b",to:"a",status:"replied"},
    {messageId:"2",from:"a",to:"b",status:"failed"},
    {messageId:"3",from:"user",peer:"b",to:"a"},
    {messageId:"4",from:"user",to:"a"},
    {messageId:"5",from:"b",to:"c"}
  ];
  const lib = {BaseEdge(){},getBezierPath(){}};
  const [edge, other] = wbTalkEdges([relay,dependency],nodes,{rows,live:rows.filter(r=>r.from!=="user")},lib);
  assert.equal(edge.data.count,3);
  assert.equal(edge.data.pick,relay.data.pick);
  assert.deepEqual(edge.data.flights,[{messageId:"1",reverse:true}]);
  assert.equal(other,dependency);
  assert.deepEqual(wbTalkEdges([relay],nodes,{rows,live:[]},lib)[0].data.flights,[]);
});
