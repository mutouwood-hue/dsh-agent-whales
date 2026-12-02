/** DSH 右侧栏画布入口保留；只去掉画布内容内部的侧栏。 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createMount, installDocumentStub, loadPlugin } from "./harness.mjs";

function setup({ deferredTabs = false } = {}) {
  const { plugin } = loadPlugin();
  installDocumentStub();
  const registrations = [];
  const tabTypes = [];
  const opened = [];
  const selected = [];
  const registry = { register(type) { tabTypes.push(type); return () => {}; } };
  let registerTabs;
  plugin.apply({
    effect(run) { return run(); },
    slots: {
      inject(key, register) { registrations.push(register()); return () => {}; },
      register(options, component) { return { options, component }; }
    },
    locale: { register() { return () => {}; } },
    sessions: { binding: () => undefined },
    ...(deferredTabs && { inject(deps, register) {
      if (deps.includes("sidebarRightTabs")) registerTabs = register;
    } }),
    get(name) {
      if (name === "sidebarRightTabs" && !deferredTabs) return registry;
      if (name === "sidebarRight") return { openTab(kind) { opened.push(kind); } };
      if (name === "layout") return { selectPanel(panel) { selected.push(panel); return true; } };
      return undefined;
    }
  });
  return { api: plugin.__test, registrations, tabTypes, opened, selected, provideTabs: () => registerTabs({ sidebarRightTabs: registry }) };
}

test("保留 DSH 右侧栏画布 body 与 guide 注册", () => {
  const { registrations, tabTypes } = setup();
  const seat = registrations.find((row) => row.options.name === "sidebar.right.pane.tab");
  assert.ok(seat, "右侧栏画布 body 要注册");
  assert.equal(seat.options.key, "agent-whales-canvas");
  assert.deepEqual(seat.options.children, { "whales.sidebar.session": { kind: "single", scope: "session" } });
  assert.ok(registrations.some((row) => row.options.name === "whales.sidebar.session"));
  const main = registrations.find((row) => row.options.name === "main");
  assert.deepEqual(main.options.children, { "whales.canvas.session": { kind: "single", scope: "session" } });
  assert.equal(tabTypes.length, 1);
  assert.equal(tabTypes[0].kind, "whales-canvas");
  assert.ok(tabTypes[0].guide.some((entry) => entry.id === "whales-canvas"));
});

test("宿主晚于插件提供右侧栏注册表时仍注册画布", () => {
  const { tabTypes, provideTabs } = setup({ deferredTabs: true });
  assert.equal(tabTypes.length, 0);
  provideTabs();
  assert.equal(tabTypes[0]?.kind, "whales-canvas");
});

test("打开画布优先走 DSH 右侧栏，不切主面板", () => {
  const { api, opened, selected } = setup();
  assert.equal(api.wbOpenCanvasInRightSidebar("proj-side"), true);
  assert.deepEqual(opened, ["whales-canvas"]);
  assert.deepEqual(selected, []);
  assert.deepEqual(api.wbRoute.get(), { kind: "workbench", projectId: "proj-side", tab: "canvas" });
});


test("手动打开尚未绑定的右侧栏会恢复项目画布，无需重新打开页签", async () => {
  const { mount, shim } = createMount({ effects: true });
  const project = { projectId: "p-recovered", name: "审批配置协作", mainSessionId: "session-running", members: [] };
  const requested = [];
  let recovered = false;
  const { plugin } = loadPlugin({ react: shim, fetch(url, options) {
    const path = url.split("/agent-whales/api")[1];
    if (path === "/activity") return { controlToken: "proof" };
    if (path === "/projects") return { code: 200, data: { projects: recovered ? [project] : [] } };
    if (path === "/projects/" + project.projectId) return { code: 200, data: { project } };
    if (path === "/proactive" && options?.method === "POST") {
      requested.push(JSON.parse(options.body));
      recovered = true;
    }
    if (path.startsWith("/proactive")) return { code: 200, data: {
      enabled: true, projectId: recovered ? project.projectId : "", artifacts: []
    } };
    return { code: 200, data: {} };
  } });
  const seats = [];
  const retained = [];
  const rendered = [];
  plugin.apply({
    effect: (run) => run(),
    slots: { inject: (_slot, add) => add(), register: (options, component) => { seats.push({ options, component }); return () => {}; } },
    locale: { register: () => () => {} },
    sessions: { retain(id) { retained.push(id); return { id, release() {} }; } }
  });
  const sidebar = seats.find(({ options }) => options.name === "sidebar.right.pane.tab").component;
  try {
    const current = mount(sidebar, { sessionId: project.mainSessionId, SessionProvider: () => null,
      renderSlot(name, owner) { rendered.push([name, owner.wbExpectedSessionId]); return null; } });
    await current.settle();
    assert.deepEqual(requested, [{ sessionId: project.mainSessionId, action: "open" }]);
    const text = JSON.stringify(current.tree);
    assert.match(text, /审批配置协作/);
    assert.doesNotMatch(text, /当前对话还没有项目画布/);
    assert.deepEqual(retained, [project.mainSessionId]);
    assert.ok(rendered.some(([name, id]) => name === "whales.sidebar.session" && id === project.mainSessionId));
  } finally {
    mount(() => null, {});
    plugin.__test.wbCache.reset();
  }
});
