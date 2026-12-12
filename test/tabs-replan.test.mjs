// 项目以画布和办公室为主，任务明细保留进度入口和旧链接。
import { test } from "node:test";
import assert from "node:assert/strict";
import { createMount, createReactShim, installDocumentStub, loadPlugin } from "./harness.mjs";

const KEY = (key, vars) => "[" + key + "]" + (vars ? JSON.stringify(vars) : "");
const ok = (data) => ({ code: 200, msg: "success", data });

function collect(node, out, match) {
  if (node === null || node === undefined || typeof node === "boolean") return;
  if (Array.isArray(node)) { node.forEach((item) => collect(item, out, match)); return; }
  if (typeof node !== "object") return;
  if (node.props && match(node)) out.push(node);
  collect(node.props ? node.props.children : undefined, out, match);
}
function texts(node) {
  const out = [];
  const walk = (n) => {
    if (n === null || n === undefined || typeof n === "boolean") return;
    if (typeof n === "string" || typeof n === "number") { out.push(String(n)); return; }
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if (typeof n !== "object") return;
    walk(n.props ? n.props.children : undefined);
  };
  walk(node);
  return out.join("");
}
const hasClass = (n, cls) => String(n.props.className || "").split(/\s+/).indexOf(cls) >= 0;
const byClass = (tree, cls) => { const out = []; collect(tree, out, (n) => hasClass(n, cls)); return out; };

const project = { projectId: "p1", name: "项目", mainSessionId: "m", members: [{ sessionId: "m", role: "main" }], links: [], brief: { goal: "把需求做完", version: 1 } };
function body(target) {
  if (target === "/projects/p1") return ok({ project });
  if (target.startsWith("/tasks?projectId=")) return ok({ source: "project", projectId: "p1", tasks: [{ taskId: "t1", subject: "实现导入", status: "pending", ownerSessionId: "m", revision: 1, createdAt: 1, requirementId: "r1" }] });
  if (target === "/sessions") return ok({ source: "host", sessions: [] });
  if (target === "/projects/p1/brief" || target.startsWith("/projects/p1/brief")) return ok({ brief: { version: 1, goal: "把需求做完", constraints: [], decisions: [], conclusions: [], artifacts: [] } });
  if (target === "/projects/p1/requirements") return ok({ requirements: [] });
  if (target.startsWith("/projects/p1/e2e-config")) return ok({ config: {} });
  return ok({});
}
async function mountPage(name, props) {
  const { shim, mount } = createMount({ effects: true });
  installDocumentStub();
  const loaded = loadPlugin({ react: shim });
  const t = loaded.plugin.__test;
  const original = globalThis.fetch;
  globalThis.fetch = (url) => { const b = body(String(url).replace("/agent-whales/api", "")); return Promise.resolve({ ok: b.code === 200, status: 200, json: () => Promise.resolve(b) }); };
  for (const url of ["/projects/p1", "/tasks?projectId=p1", "/sessions", "/projects/p1/requirements", "/projects/p1/brief"]) await t.wbCache.read(url).catch(() => {});
  const view = mount(t[name], Object.assign({ t: KEY, projectId: "p1" }, props || {}));
  await view.settle(10); view.rerender();
  return { t, view, restore: () => { if (original === undefined) delete globalThis.fetch; else globalThis.fetch = original; } };
}

test("项目一级页签只保留画布和办公室", async () => {
  const c = await mountPage("WbTabs", { route: { kind: "workbench", projectId: "p1", tab: "canvas" } });
  try {
    assert.deepEqual(byClass(c.view.tree, "daw-wb-tab").map(texts), [KEY("tab.canvas"), KEY("tab.office")]);
  } finally { c.restore(); }
});

test("项目进度可打开全部明细或定位单个异常任务，明细能返回画布", async () => {
  let target;
  const onNavigate = route => { target = route; };
  const tasks = [
    { taskId: "a", subject: "已完工", status: "completed" },
    { taskId: "b", subject: "待处理", status: "pending", blockedReason: "等待前置" }
  ];
  const c = await mountPage("WbProgressSummary", { project, sessions: [], requirements: [], tasks, onNavigate });
  try {
    const rows = byClass(c.view.tree, "daw-progress-item");
    assert.equal(rows.length, 2);
    rows[0].props.onClick();
    assert.equal(target.inboxTask.taskId, "b");
    const buttons = [];
    collect(c.view.tree, buttons, n => typeof n.props.onClick === "function" && texts(n) === KEY("project.details"));
    buttons[0].props.onClick();
    assert.deepEqual(target, { kind: "workbench", projectId: "p1", tab: "table" });
  } finally { c.restore(); }
  const tabs = await mountPage("WbTabs", { route: target, onNavigate });
  try {
    const back = byClass(tabs.view.tree, "daw-wb-tab")[0];
    assert.equal(texts(back), KEY("canvas.proto.back"));
    back.props.onClick();
    assert.equal(target.tab, "canvas");
  } finally { tabs.restore(); }
});

test("任务明细收起手动补任务，未收到进度时不重复显示空执行区或自动派发设置", async () => {
  const c = await mountPage("WbTablePage", {});
  try {
    assert.equal(byClass(c.view.tree, "daw-wb-h1").length, 0, "嵌入的两块不能各自再带一个整页标题（h1 只应由外层页面给）");
    const titles = byClass(c.view.tree, "daw-wb-panel-title").map((n) => texts(n));
    assert.ok(titles.includes(KEY("tab.tasks")), "有「任务」分区：" + titles.join("|"));
    assert.ok(!titles.includes(KEY("tab.exec")));
    assert.doesNotMatch(texts(c.view.tree), /tasks.new|auto.title/);
    const menus = [];
    collect(c.view.tree, menus, n => n.props["aria-label"] === KEY("canvas.boardRail.more"));
    menus[0].props.onChange({ target: { value: "add" } });
    c.view.rerender();
    assert.match(texts(c.view.tree), /tasks.new/);
    assert.match(texts(c.view.tree), /实现导入/, "任务表里有任务");
    assert.equal(byClass(c.view.tree, "daw-wb-page").length, 0, "没有嵌套的整页外壳");
  } finally { c.restore(); }
});

test("独立使用时三个页面仍是整页外壳（embedded 只在被并入时才生效）", async () => {
  for (const name of ["WbTasksPage", "WbExecPage", "WbBriefPage"]) {
    const c = await mountPage(name, {});
    try { assert.equal(byClass(c.view.tree, "daw-wb-page").length, 1, name + " 独立挂载时是整页"); } finally { c.restore(); }
  }
});

test("需求列表页底部有「项目简报」（原简报页并入）", async () => {
  const c = await mountPage("WbReqsPage", {});
  try {
    const titles = byClass(c.view.tree, "daw-wb-panel-title").map((n) => texts(n));
    assert.ok(titles.includes(KEY("tab.brief")), "需求列表页里有项目简报：" + titles.join("|"));
    assert.equal(byClass(c.view.tree, "daw-wb-page").length, 1, "仍然只有一个整页外壳（需求页自己的）");
  } finally { c.restore(); }
});

test("项目进度与明细中英文案齐全，兼容原有路由", () => {
  const t = loadPlugin().plugin.__test;
  for (const lang of ["zh", "en"]) for (const key of ["project.summary", "project.details", "tab.tasks", "tab.brief", "tab.exec"]) assert.ok(t.WB_TEXT[lang][key], lang + " 缺 " + key);
  assert.equal(typeof t.wbTabOf, "function");
  assert.equal(t.wbTabOf("tasks"), "table");
  assert.equal(t.wbTabOf("exec"), "table");
  assert.equal(t.wbTabOf("brief"), "canvas");
  assert.equal(t.wbTabOf("reqs"), "canvas");
  assert.equal(t.wbTabOf(undefined), "canvas");
  assert.equal(t.wbTabOf("toString"), "canvas", "Object.prototype 上的名字不是页签");
});

test("全局待办保留需求及验收原因、提案 ID、回报任务 ID", async () => {
  const { shim, mount } = createMount({ effects: true });
  installDocumentStub();
  const { wbCache, WbInboxPage } = loadPlugin({ react: shim }).plugin.__test;
  const items = [
    ["requirements", { kind: "requirement", reqId: "r2", attention: "e2e-mismatch" }, "inbox.action.requirement"],
    ["proposals", { kind: "proposal", proposalId: "proposal-2" }, "inbox.action.proposal"],
    ["worker", { kind: "task", taskId: "task-2" }, "inbox.action.report"]
  ];
  const original = globalThis.fetch;
  const destinations = [];
  globalThis.fetch = async url => ({ ok: true, json: async () => String(url).includes("/inbox")
    ? ok({ groups: items.map(([key, item]) => ({ key, label: key, items: [{ ...item, projectId: "p2" }] })) }) : ok({}) });
  try {
    await wbCache.read("/inbox");
    const view = mount(WbInboxPage, { t: KEY, onNavigate: target => destinations.push(target) });
    await view.settle(10);
    for (const [, , action] of items) {
      const buttons = [];
      collect(view.tree, buttons, node => node.type === "button" && texts(node) === KEY(action));
      assert.equal(buttons.length, 1);
      buttons[0].props.onClick();
    }
    assert.deepEqual(destinations, [
      { kind: "workbench", projectId: "p2", tab: "canvas", inboxItem: { reqId: "r2", attention: "e2e-mismatch" } },
      { kind: "workbench", projectId: "p2", tab: "canvas", inboxItem: { proposalId: "proposal-2" } },
      { kind: "workbench", projectId: "p2", tab: "table", inboxTask: { projectId: "p2", taskId: "task-2" } }
    ]);
  } finally {
    mount(() => null, {});
    wbCache.reset();
    globalThis.fetch = original;
  }
});

test("「需要我处理」里点任务类待办 → 去「表格」页签（不是已删除的 tasks）", async () => {
  const { shim, mount } = createMount({ effects: true });
  installDocumentStub();
  const loaded = loadPlugin({ react: shim });
  const t = loaded.plugin.__test;
  const original = globalThis.fetch;
  globalThis.fetch = (url) => {
    const target = String(url).replace("/agent-whales/api", "");
    const b = target.startsWith("/inbox") ? ok({ groups: [{ key: "system", label: "系统", items: [{ kind: "task", projectId: "p1", subject: "等你", reason: "r", at: 1 }] }] }) : ok({ entries: [], events: [] });
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(b) });
  };
  try {
    await t.wbCache.read("/inbox").catch(() => {});
    const view = mount(t.WbInboxPage, { t: KEY });
    await view.settle(10); view.rerender();
    const buttons = []; collect(view.tree, buttons, (n) => typeof n.props.onClick === "function" && /inbox\.action/.test(texts(n)));
    assert.ok(buttons.length >= 1, "有「去处理」按钮");
    buttons[0].props.onClick();
    assert.deepEqual(t.wbRoute.get(), { kind: "workbench", projectId: "p1", tab: "table" });
  } finally { if (original === undefined) delete globalThis.fetch; else globalThis.fetch = original; }
});

test("外壳按页签选页面：table → 表格页、office → 办公室页、canvas → 画布页；旧 reqs/brief 回画布", async () => {
  installDocumentStub();
  const loaded = loadPlugin({ react: createReactShim() });
  const api = loaded.plugin.__test;
  const original = globalThis.fetch;
  globalThis.fetch = (url) => { const b = body(String(url).replace("/agent-whales/api", "")); return Promise.resolve({ ok: b.code === 200, status: 200, json: () => Promise.resolve(b) }); };
  try {
    for (const url of ["/projects/p1", "/tasks?projectId=p1", "/sessions", "/projects/p1/requirements", "/inbox", "/projects"]) await api.wbCache.read(url).catch(() => {});
    const find = (tree, type) => { const out = []; collect(tree, out, (n) => n.type === type); return out; };
    const expected = { table: "WbTablePage", office: "WbOfficePage", canvas: "WbCanvasPage" };
    const wanted = (tab) => ({ WbTablePage: api.WbTablePage, WbOfficePage: api.WbOfficePage, WbCanvasPage: api.WbCanvasPage }[expected[tab]]);
    for (const tab of ["table", "canvas"]) {
      api.wbRoute.set({ kind: "workbench", projectId: "p1", tab });
      const tree = api.WhaleWorkbench({});
      assert.equal(find(tree, wanted(tab)).length, 1, tab + " 页签要渲染 " + expected[tab]);
      for (const other of ["table", "canvas"].filter((x) => x !== tab)) assert.equal(find(tree, wanted(other)).length, 0, tab + " 页签不该同时渲染 " + expected[other]);
    }
    assert.equal(find(api.WhaleWorkbench({}), api.WbReqsPage).length, 0, "不再渲染独立需求页");
    // 旧页签经路由归一后各落到新页面
    for (const [oldTab, name] of [["tasks", "WbTablePage"], ["exec", "WbTablePage"], ["brief", "WbCanvasPage"], ["reqs", "WbCanvasPage"]]) {
      api.wbRoute.set({ kind: "workbench", projectId: "p1", tab: api.wbTabOf(oldTab) });
      assert.equal(find(api.WhaleWorkbench({}), api[name]).length, 1, "旧页签 " + oldTab + " → " + name);
    }
    // 外壳只显示一个导航栏
    api.wbRoute.set({ kind: "workbench", projectId: "p1", tab: "canvas" });
    const tabsEl = find(api.WhaleWorkbench({}), api.WbTabs);
    assert.equal(tabsEl.length, 1);
  } finally { if (original === undefined) delete globalThis.fetch; else globalThis.fetch = original; api.wbCache.reset(); }
});
