import test from "node:test";
import assert from "node:assert/strict";
import { createMount, installDocumentStub, loadPlugin, walk } from "./harness.mjs";
import { flowLoadPlugin, flowMount } from "./flow-harness.mjs";
const ok = (data) => ({ code: 200, data });
const file = (name, at, sessions = { main: { read: 1, at } }) => ({ key: name, path: "C:/project/" + name, at, sessions });

test("文件分类：代码与配置、MD 与需求文档、图片和数据；大小写与 Windows 路径兼容", () => {
  const { wbFileCategory: category } = loadPlugin().plugin.__test;
  for (const name of ["a.PY", "src\\main.TSX", "package.json", "Dockerfile", "requirements-dev.txt", "Makefile", ".env.local", "需求.py"]) assert.equal(category(name), "code", name);
  for (const name of ["PRD.MD", "notes.markdown", "需求说明.docx", "review.PDF", "README", "验收标准.txt", "需求表.xlsx", "docs/decisions/ADR001"]) assert.equal(category(name), "documents", name);
  for (const name of ["mockup.png", "data.csv", "weights.bin", "unknown", ""]) assert.equal(category(name), "other", name);
});

test("五个文件切换成一个文件盒；小组仍按扇形平铺并保留各文件连线", () => {
  const { wbReferenceNodes } = loadPlugin().plugin.__test;
  const codes = Array.from({ length: 5 }, (_, i) => file("script" + i + ".py", 100 - i));
  const refs = { files: [...codes, file("PRD.md", 2, { main: { read: 1, at: 2 }, child: { ref: 1, at: 1 } }), file("验收.md", 1), file("外部.py", 200, { other: { read: 1 } })] };
  const graph = wbReferenceNodes(refs, ["main", "child"]);
  const headers = graph.nodes.filter((node) => node.kind === "file-group");
  assert.deepEqual(headers.map((node) => [node.category, node.count]), [["code", 5], ["documents", 2]]);
  assert.deepEqual(headers[0].tray.map((node) => node.title), codes.map((node) => node.key));
  assert.equal(graph.nodes.filter((node) => node.kind === "file" && node.category === "code").length, 0);
  assert.deepEqual(graph.nodes.filter((node) => node.category === "documents" && node.kind === "file").map((node) => node.title), ["PRD.md", "验收.md"]);
  assert.equal(graph.nodes.filter((node) => node.id === "file:PRD.md").length, 1);
  assert.equal(graph.edges.filter((edge) => edge.a === "file:PRD.md").length, 2);
  assert.equal(graph.edges.filter((edge) => edge.a === "files:code").length, 1);
  assert.ok(!graph.nodes.some((node) => node.id === "file:外部.py"));
  const fan = wbReferenceNodes({ files: codes.slice(0, 4) }, ["main"]).nodes.filter((node) => node.kind === "file");
  assert.equal(fan.length, 4);
  assert.ok(fan[0].x < fan[3].x && fan[0].tilt < 0 && fan[3].tilt > 0);
});

test("收起文件盒只占标题高度，下面的文档和外部链接随即上移", () => {
  const { wbReferenceNodes } = loadPlugin().plugin.__test;
  const refs = { files: [...Array.from({ length: 6 }, (_, i) => file("code" + i + ".py", 100 - i)), file("需求.md", 1)],
    links: [{ url: "https://example.com/docs", sessions: ["main"] }] };
  const collapsed = wbReferenceNodes(refs, ["main"], { collapsed: { code: true } });
  const expanded = wbReferenceNodes(refs, ["main"]);
  assert.equal(collapsed.nodes.filter((node) => node.kind === "file" && node.category === "code").length, 0);
  assert.equal(collapsed.nodes.find((node) => node.id === "files:code").count, 6);
  for (const id of ["files:documents", "file:需求.md", "files:links"]) {
    assert.equal(expanded.nodes.find((node) => node.id === id).y - collapsed.nodes.find((node) => node.id === id).y, 263);
  }
  assert.equal(collapsed.edges.find((edge) => edge.a === "files:code").reason, "file-read");
});

test("交付区按交付时间排序，曾作为输入的文档保留左侧引用", () => {
  const { wbReferenceNodes } = loadPlugin().plugin.__test;
  const graph = wbReferenceNodes({ files: [
    file("方案.docx", 99, { main: { read: 1, write: 1, delivered: true, deliveredAt: 10, at: 99 } }),
    file("新报告.pdf", 11, { child: { delivered: true, deliveredAt: 11 } }),
    file("生成脚本.py", 12, { main: { write: 1 } })
  ], links: [{ url: "https://example.com/result", sessions: ["main"], inputSessions: [], deliveries: { main: 12 } }] }, ["main", "child"]);
  const group = graph.nodes.find((node) => node.id === "files:deliveries");
  assert.deepEqual(group.tray.map((node) => node.title), ["example.com/result", "新报告.pdf", "方案.docx"]);
  assert.deepEqual(graph.nodes.filter((node) => node.kind === "file").map((node) => node.title), ["生成脚本.py", "方案.docx"]);
  assert.equal(graph.edges.find((edge) => edge.a === "file:方案.docx").reason, "file-read");
  assert.equal(graph.edges.filter((edge) => edge.a === group.id && edge.reason === "file-delivered").length, 2);
});

test("文件盒本地搜索支持路径和主题词，切换筛选和选择文件使用同一份引用", () => {
  const { shim, mount } = createMount({ effects: true });
  const { wbReferenceNodes, wbSearchReferences, WbFileTray } = loadPlugin({ react: shim }).plugin.__test;
  const refs = { files: [
    file("src/approval/idempotency.ts", 5), file("tests/approval/approval-retry.test.ts", 4),
    file("src/pages/approval/ApprovalDetail.tsx", 3), file("config/permissions.yml", 2), file("src/api/routes.ts", 1, { main: { read: 1 }, child: { read: 1, write: 1 } })
  ] };
  const rows = wbReferenceNodes(refs, ["main"]).nodes[0].tray;
  assert.deepEqual(wbSearchReferences(rows, "重试", "all").map((row) => row.title), ["idempotency.ts", "approval-retry.test.ts"]);
  assert.deepEqual(wbSearchReferences(rows, "SRC\\API 路由", "all").map((row) => row.title), ["routes.ts"]);
  const opened = [];
  const view = mount(WbFileTray, { files: rows, agentId: "child", category: "code", onPick: (id) => opened.push(id) });
  const find = (predicate) => { let hit; walk(view.tree, (node) => { if (predicate(node)) hit = node; }); return hit; };
  assert.match(view.tree.props.className, /nowheel/);
  const related = [];
  walk(view.tree, (node) => { if (node.props?.["data-related"] === "true") related.push(node); });
  assert.deepEqual(related.map((node) => node.props.title), ["C:/project/src/api/routes.ts"]);
  assert.equal(related[0].props.children.at(-1).props.children, "读过 · 改过");
  find((node) => node.type === "input").props.onChange({ target: { value: "重试" } });
  view.rerender();
  find((node) => node.type === "button" && node.props.children === "测试").props.onClick();
  view.rerender();
  assert.equal(find((node) => node.props?.role === "status").props.children, "显示 1 / 5 个文件");
  find((node) => node.props?.className === "daw-wb-file-row").props.onClick({ stopPropagation() {} });
  assert.deepEqual(opened, ["file:tests/approval/approval-retry.test.ts"]);
});

test("画布节点合并实时子 agent，不重复登记成员，并保留运行态和父子地址", () => {
  const { wbCanvasNodes } = loadPlugin().plugin.__test;
  const project = { mainSessionId: "main", members: [{ sessionId: "main" }, { sessionId: "child" }], dismissed: ["removed"] };
  const rows = [{ sessionId: "main" }, { sessionId: "child", parentSessionId: "main", running: true }, { sessionId: "grand", parentSessionId: "child", running: true }, { sessionId: "removed", parentSessionId: "main", running: true }];
  const before = JSON.stringify(project);
  const nodes = wbCanvasNodes(project, [], rows, rows);
  assert.equal(nodes.filter((node) => node.id === "child").length, 1);
  assert.ok(!nodes.some((node) => node.id === "removed"));
  const grand = nodes.find((node) => node.id === "grand");
  assert.equal(grand.parentSessionId, "child");
  assert.equal(grand.online, true);
  assert.equal(grand.transient, true);
  assert.equal(JSON.stringify(project), before);
});

test("运行中的子 agent 优先排列，状态改变后重新排序并以实时状态为准", () => {
  const { wbCanvasNodes } = loadPlugin().plugin.__test;
  const project = { mainSessionId: "main", members: ["main", "idle", "active", "peer"].map((sessionId) => ({ sessionId })) };
  const rows = [
    { sessionId: "idle", parentSessionId: "main", running: false },
    { sessionId: "active", parentSessionId: "main", running: true },
    { sessionId: "peer", running: true }
  ];
  const statusMap = new Map();
  const order = () => wbCanvasNodes(project, [], rows, [], { statusMap }).filter((node) => node.kind === "agent").map((node) => node.id);
  assert.deepEqual(order(), ["active", "idle", "peer"]);
  statusMap.set("idle", { running: true });
  statusMap.set("active", { running: false });
  assert.deepEqual(order(), ["idle", "active", "peer"]);
});

test("画布实时更新子 agent 顺序并保留手动位置", async () => {
  installDocumentStub();
  const { shim, mount } = createMount({ effects: true });
  let roster = [{ sessionId: "idle", parentSessionId: "main", running: false }, { sessionId: "active", parentSessionId: "main", running: true }, { sessionId: "fixed", parentSessionId: "main", running: false }];
  const loaded = flowLoadPlugin(shim, { fetch: (url) => {
    const path = url.replace("/agent-whales/api", "");
    if (path === "/projects/p1") return ok({ project: { projectId: "p1", mainSessionId: "main", members: ["main", "idle", "active", "fixed"].map((sessionId) => ({ sessionId })), links: [] } });
    if (path === "/projects/p1/agents") return ok({ sessions: roster });
    if (path === "/canvas?projectId=p1") return ok({ nodes: { fixed: { x: 1200, y: 900 } }, elements: [] });
    return ok({ sessions: [], nodes: {}, elements: [], tasks: [], members: [] });
  } });
  const realInterval = globalThis.setInterval, realClear = globalThis.clearInterval;
  const timers = new Map(); let timerId = 0;
  globalThis.setInterval = (fn, ms) => { const id = ++timerId; timers.set(id, { fn, ms }); return id; };
  globalThis.clearInterval = (id) => timers.delete(id);
  try {
    const view = await flowMount(mount, loaded.plugin.__test, { projectId: "p1" }, loaded);
    const position = (id) => view.flow().nodes.find((node) => node.id === id).position;
    assert.ok(position("active").y < position("idle").y);
    view.flow().onNodesChange([]);
    await view.settle();
    roster = roster.map((row) => ({ ...row, running: row.sessionId === "idle" }));
    for (const timer of timers.values()) if (timer.ms === 5000) timer.fn();
    await view.settle(10);
    assert.ok(position("idle").y < position("active").y);
    assert.deepEqual(position("fixed"), { x: 1200, y: 900 });
  } finally { loaded.plugin.__test.wbCache.reset(); globalThis.setInterval = realInterval; globalThis.clearInterval = realClear; }
});

test("输入文档预览超时后结束加载，用户可以重试并读取原文", async () => {
  installDocumentStub();
  const { shim, mount } = createMount({ effects: true });
  const requests = [];
  const loaded = flowLoadPlugin(shim, { fetch(url, init) {
    const path = url.replace("/agent-whales/api", "");
    if (path === "/activity") return { controlToken: "preview-token", active: {} };
    if (path === "/projects/p1") return ok({ project: { projectId: "p1", mainSessionId: "main", members: [] } });
    if (path === "/projects/p1/references") return ok({ files: [file("说明.md", 1)] });
    if (path.startsWith("/projects/p1/references/preview?")) {
      requests.push(init);
      return requests.length === 1 ? new Promise(() => {}) : ok({ format: "markdown", content: "# 输入文档预览正文" });
    }
    return ok({});
  } });
  const api = loaded.plugin.__test;
  const realTimeout = globalThis.setTimeout;
  const realClear = globalThis.clearTimeout;
  const timer = Symbol("preview deadline");
  let expire;
  globalThis.setTimeout = (fn, ms, ...args) => {
    if (ms === 12000) { expire = fn; return timer; }
    return realTimeout(fn, ms, ...args);
  };
  globalThis.clearTimeout = (handle) => { if (handle !== timer) realClear(handle); };
  try {
    const view = await flowMount(mount, api, { projectId: "p1" }, loaded);
    view.flow().nodes.find((node) => node.id === "file:说明.md").data.el.props.onClick({ stopPropagation() {} });
    await view.settle();
    assert.equal(requests[0].headers["x-whales-token"], "preview-token");
    expire();
    await view.settle();
    assert.equal(requests[0].signal.aborted, true);
    let retry;
    let failed = false;
    walk(view.tree, (node) => {
      if (node.props?.children === "读取超时，请重试。") failed = true;
      if (node.type === "button" && node.props?.children === "重新读取") retry = node.props.onClick;
    });
    assert.ok(failed && retry);
    retry();
    await view.settle();
    let content = false;
    walk(view.tree, (node) => { if (typeof node.props?.children === "string" && node.props.children.includes("输入文档预览正文")) content = true; });
    assert.equal(requests.length, 2);
    assert.ok(content);
  } finally {
    mount(() => null, {});
    api.wbCache.reset();
    globalThis.setTimeout = realTimeout;
    globalThis.clearTimeout = realClear;
  }
});

test("画布实时补齐子 agent，文件折叠覆盖旧坐标和 React Flow 已测量位置", async () => {
  installDocumentStub();
  const { shim, mount } = createMount({ effects: true });
  let roster = [{ sessionId: "main", title: "主线", live: true }];
  let deliveredFiles = [];
  const opened = [], calls = [];
  const loaded = flowLoadPlugin(shim, { fetch: (url, init) => {
    const path = url.replace("/agent-whales/api", ""); calls.push({ path, init });
    if (path === "/projects/p1") return ok({ project: { projectId: "p1", mainSessionId: "main", members: [{ sessionId: "main" }], links: [] } });
    if (path === "/sessions") return ok({ sessions: [{ sessionId: "main", live: true }] });
    if (path === "/sessions/main/messages?limit=8") return ok({ sessionId: "main", rows: [], progress: { todos: [
      { status: "completed", content: "核对需求" }, { status: "in_progress", content: "汇总评审" }, { status: "pending", content: "发布结论" }
    ] } });
    if (path === "/projects/p1/agents") return ok({ sessions: roster });
    if (path === "/activity") return { active: { main: { tool: "pwsh" }, child: { tool: "read" } } };
    if (path === "/projects/p1/references") return ok({ files: [...Array.from({ length: 6 }, (_, i) => file("code" + i + ".py", 100 - i)), file("PRD.md", 1, { child: { read: 1 }, main: { read: 1 } }), ...deliveredFiles], artifacts: [
      { sessionId: "child", id: "prd:draft", action: "read", version: 2 },
      { sessionId: "child", id: "prd:draft", action: "basis", version: 2 },
      { sessionId: "grand", id: "prd:draft", action: "create" }
    ] });
    if (path === "/canvas?projectId=p1") return ok({ nodes: { "files:documents": { x: 24, y: 980 } }, elements: [
      { id: "prd:draft", kind: "note", data: { draftKind: "prd", title: "补交 PRD", markdown: "验收标准" } }
    ] });
    return ok({ nodes: {}, elements: [], tasks: [], members: [] });
  } });
  const api = loaded.plugin.__test;
  const realInterval = globalThis.setInterval, realClear = globalThis.clearInterval;
  const timers = new Map(); let timerId = 0;
  globalThis.setInterval = (fn, ms) => { const id = ++timerId; timers.set(id, { fn, ms }); return id; };
  globalThis.clearInterval = (id) => timers.delete(id);
  try {
    const sessionState = {
      byId: { child: { title: "核对审批代码" } },
      projectionsBySession: { child: { values: { todos: [{ status: "in_progress", content: "检查批量审批" }] } } }
    };
    const view = await flowMount(mount, api, { projectId: "p1", sessionState, onOpenSession: (...args) => opened.push(args) }, loaded);
    assert.ok(!view.flow().nodes.some((node) => node.id === "child"));
    deliveredFiles = [file("团建活动方案.docx", 120, { main: { delivered: true } })];
    for (const timer of timers.values()) if (timer.ms === 5000) timer.fn();
    await view.settle(10);
    const delivered = () => view.flow().nodes.find((node) => node.id === "files:deliveries");
    const composer = () => view.flow().nodes.find((node) => node.id === "main");
    assert.ok(delivered().position.x > composer().position.x + composer().data.w);
    assert.equal(delivered().data.el.props.children[1].props.children.props.files[0].path, "C:/project/团建活动方案.docx");
    assert.ok(!view.flow().nodes.some((node) => node.id === "file:团建活动方案.docx"));
    const deliveryEdge = view.flow().edges.find((edge) => edge.target === delivered().id);
    assert.deepEqual([deliveryEdge.source, deliveryEdge.label], ["main", "已交付"]);
    let jump;
    walk(composer().data.el, (element) => { if (element.props?.className?.includes("daw-wb-deliveries-jump")) jump = element; });
    assert.equal(jump.props.children, "交付物 · 1");
    delivered().data.el.props.children[0].props.onClick({ stopPropagation() {} });
    await view.settle();
    assert.equal(delivered().data.el.props.children[1].props.hidden, true);
    jump.props.onClick({ stopPropagation() {} });
    await view.settle();
    assert.equal(delivered().data.el.props.children[1].props.hidden, false);
    assert.ok(view.flow().nodes.some((node) => node.id === "files:documents"));
    roster = [...roster, { sessionId: "child", title: "子代理", parentSessionId: "main", running: true, live: true,
      progress: { operations: 3, todos: [{ status: "pending", content: "等客户端投影补齐" }] } },
    { sessionId: "grand", title: "孙代理", parentSessionId: "child", running: true, live: true,
      progress: { operations: 9, todos: [{ status: "completed", content: "核对场景" }, { status: "pending", content: "整理结果" }] } }];
    for (const timer of timers.values()) if (timer.ms === 5000) timer.fn();
    await view.settle(10);
    const child = view.flow().nodes.find((node) => node.id === "child");
    assert.ok(child);
    const labels = {};
    walk(child.data.el, (element) => {
      const className = element.props?.className;
      if (className === "daw-wb-node-name" || className === "daw-wb-node-sub") labels[className] = element.props.children;
    });
    assert.deepEqual(labels, { "daw-wb-node-name": "检查批量审批", "daw-wb-node-sub": "核对审批代码" });
    const stepCard = (sid) => view.flow().nodes.find((node) => node.id === "agent-progress:" + sid);
    const childPlan = stepCard("child");
    const grandPlan = stepCard("grand");
    assert.equal(childPlan.parentId, child.id);
    assert.equal(childPlan.position.x, child.data.w + 22);
    assert.equal(childPlan.draggable, false);
    const mainPlan = view.flow().nodes.find((node) => node.id === "main-progress:main");
    assert.equal(stepCard("main"), undefined);
    assert.equal(mainPlan.parentId, composer().id);
    assert.deepEqual(mainPlan.position, { x: 0, y: 350 });
    assert.equal(mainPlan.data.w, composer().data.w);
    assert.deepEqual(mainPlan.data.el.props.progress.steps.map((step) => step.content), ["核对需求", "汇总评审", "发布结论"]);
    const { progress } = childPlan.data.el.props;
    assert.deepEqual(progress.steps.map((step) => step.content), ["检查批量审批"]);
    assert.match(progress.liveLabel, /已返回 3 项工具结果/);
    assert.deepEqual(grandPlan.data.el.props.progress.steps.map((step) => step.content), ["核对场景", "整理结果"]);
    assert.match(grandPlan.data.el.props.progress.liveLabel, /已返回 9 项工具结果/);
    view.flow().onNodeClick({}, childPlan);
    await view.settle();
    assert.ok(view.flow().nodes.find((node) => node.id === "child").selected);
    assert.ok(view.flow().nodes.some((node) => node.id === "grand"));
    child.data.el.props.onDoubleClick();
    assert.deepEqual(opened, [["child", "main"]]);
    assert.equal(child.data.canConnect, false);
    assert.equal(view.flow().edges.filter((edge) => edge.data?.kind === "subagent" && edge.selectable === false).length, 2);
    view.flow().onPaneClick();
    await view.settle();
    assert.ok(!view.flow().edges.some((edge) => edge.data?.kind === "artifact"));
    view.flow().onNodeClick({}, child);
    await view.settle();
    const related = () => view.flow().nodes.filter((node) => node.className?.includes("daw-wb-node-related")).map((node) => node.id).sort();
    assert.deepEqual(related(), ["file:PRD.md", "grand", "main", "prd:draft"]);
    const reads = view.flow().edges.find((edge) => edge.data?.kind === "artifact");
    assert.deepEqual([reads.source, reads.target, reads.label], ["prd:draft", "child", "读过 v2 · 开发依据 v2"]);
    assert.match(reads.className, /daw-wb-edge-related/);
    assert.equal(reads.selectable, false);
    assert.equal(reads.markerEnd.type, "arrowclosed");
    assert.ok(!view.flow().edges.find((edge) => edge.source === "file:PRD.md" && edge.target === "main").className.includes("daw-wb-edge-related"));
    view.flow().onNodeClick({}, view.flow().nodes.find((node) => node.id === "grand"));
    await view.settle();
    assert.deepEqual(related(), ["child", "prd:draft"]);
    const creates = view.flow().edges.find((edge) => edge.data?.kind === "artifact");
    assert.deepEqual([creates.source, creates.target, creates.label], ["grand", "prd:draft", "生成"]);
    view.flow().onNodeClick({}, view.flow().nodes.find((node) => node.id === "prd:draft"));
    await view.settle();
    assert.deepEqual(related(), ["child", "grand"]);
    assert.equal(view.flow().edges.filter((edge) => edge.data?.kind === "artifact").length, 2);
    view.flow().onPaneClick();
    await view.settle();
    assert.deepEqual(related(), []);
    assert.ok(!view.flow().edges.some((edge) => edge.data?.kind === "artifact"));
    const yOf = (id) => view.flow().nodes.find((node) => node.id === id).position.y;
    assert.ok(yOf("files:documents") < 980);
    const beforeCollapse = yOf("file:PRD.md");
    view.flow().onNodesChange([]);
    await view.settle();
    const header = view.flow().nodes.find((node) => node.id === "files:code");
    header.data.el.props.children[0].props.onClick({ stopPropagation() {} });
    await view.settle();
    assert.equal(beforeCollapse - yOf("file:PRD.md"), 263);
    assert.equal(view.flow().nodes.find((node) => node.id === "files:code").data.el.props.children[1].props.hidden, true);
    view.flow().nodes.find((node) => node.id === "files:code").data.el.props.children[0].props.onClick({ stopPropagation() {} });
    await view.settle();
    assert.equal(yOf("file:PRD.md"), beforeCollapse);
    const tray = view.flow().nodes.find((node) => node.id === "files:code").data.el.props.children[1].props.children;
    assert.equal(tray.props.files.at(-1).id, "file:code5.py");
    assert.ok(!calls.some((call) => call.init?.method && call.init.method !== "GET"), "实时名册和分组操作不写项目");
    roster = [roster[0]];
    for (const timer of timers.values()) if (timer.ms === 5000) timer.fn();
    await view.settle(10);
    assert.ok(!view.flow().nodes.some((node) => node.id === "child"));
  } finally { api.wbCache.reset(); globalThis.setInterval = realInterval; globalThis.clearInterval = realClear; }
});
