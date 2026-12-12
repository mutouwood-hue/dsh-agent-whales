// 需求主线 P5b：E2E 配置、任务全部完工后自动建运行、交给执行器、返工后自动重跑（真 HTTP）。
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const plugin = await import("../lib/index.js");
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("fake-png-body-1234567890")]);

async function boot() {
  const routes = [];
  const followups = [];
  const tools = {};
  const offline = new Set();
  const catalogs = new Map();
  const logs = new Map();
  const reviews = [];
  const ctx = {
    get(name) {
      if (name === "webServer") return { register: (route) => { routes.push(route); return () => {}; } };
      if (name === "sessions") return { list: () => [], get: (id) => (["session-a", "session-b", "session-exec"].includes(id) ? { id, title: id, running: true, session: { id } } : undefined) };
      if (name === "agents") return {
        get: (id) => (offline.has(id) ? undefined : { id, status: "running", session: { id, requestHeader: () => ({ config: {provider:"mock",model:"review"} }), events: logs.get(id) || [] }, followup: (message) => { followups.push({ to: id, messageId: message.id, text: message && message.content && message.content[0] ? message.content[0].text : "" }); } }),
        list: () => []
      };
      if (name === "attachments") return { saveImages: async images => images.map(() => ({ attachmentId:"mock" })) };
      if (name === "llm") return { async *stream() {
        yield { type:"text-delta", text: JSON.stringify(reviews.shift() || {verdict:"passed",summary:"已核对原型",findings:[]}) };
        yield { type:"finish", reason: {kind:"stop"} };
      } };
      if (name === "sessionPersistence") return { stat: () => undefined };
      if (name === "tools") return { register: (tool) => { tools[tool.name] = tool; return () => {}; }, schemas: agent => (catalogs.get(agent?.id) || []).map(name => ({ name })) };
      return undefined;
    },
    effect(run) { return run(); },
    on() { return () => {}; }
  };
  plugin.apply(ctx);
  const route = routes.find((item) => item && typeof item.handler === "function");
  const server = createServer((req, res) => {
    Promise.resolve().then(() => route.handler(req, res)).catch((error) => { if (!res.headersSent) { res.statusCode = 500; res.end(JSON.stringify({ code: 500, msg: String(error && error.message) })); } });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}/agent-whales/api`;
  async function call(method, path, body, token) {
    const headers = {};
    if (token) headers["x-whales-token"] = token;
    if (body !== undefined) headers["content-type"] = "application/json";
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    if (timer && typeof timer.unref === "function") timer.unref();
    const res = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: controller.signal });
    const text = await res.text();
    let parsed; try { parsed = JSON.parse(text); } catch (error) { parsed = undefined; }
    return { status: res.status, body: parsed };
  }
  const close = () => new Promise((resolve) => { if (typeof server.closeAllConnections === "function") server.closeAllConnections(); server.close(() => resolve()); });
  return { call, close, followups, tools, offline, catalogs, logs, reviews };
}

function freshStore() {
  const dir = mkdtempSync(join(tmpdir(), "aw-autorun-"));
  plugin.setProjectStorePathForTests(join(dir, "projects.json"));
  plugin.setProposalStorePathForTests(join(dir, "proposals.json"));
  plugin.setHandoffsStorePathForTests(join(dir, "handoffs.json"));
  plugin.setEventsStorePathForTests(join(dir, "events.json"));
  return dir;
}

async function base() {
  const dir = freshStore();
  const app = await boot();
  const token = (await app.call("GET", "/activity")).body.controlToken;
  const projectId = (await app.call("POST", "/projects", { name: "自动验收项目", mainSessionId: "session-a" }, token)).body.data.project.projectId;
  await app.call("POST", `/projects/${projectId}/members`, { sessionId: "session-b" }, token);
  await app.call("POST", `/projects/${projectId}/members`, { sessionId: "session-exec" }, token);
  return { dir, app, token, projectId, b: `/projects/${projectId}` };
}

/** 需求 + 已确认设计 v1 + 两个任务（负责人 session-b），都还没报完工。 */
async function withRequirement(c, tasks, owners = []) {
  const req = (await c.app.call("POST", `${c.b}/requirements`, { title: "表单导入", acceptance: ["上传并识别表头", "未匹配字段给建议"] }, c.token)).body.data.requirement;
  const canvas = await c.app.call("GET", `/canvas?projectId=${c.projectId}`);
  await c.app.call("POST", "/canvas/elements", { projectId: c.projectId, expectedRevision: canvas.body.data.rev, upsert: [{ id: "proto:main", kind: "prototype", data: { requirementId: req.reqId, title: "导入页", puck: { content: [{ type: "Heading", props: { text: "x" } }] } } }] }, c.token);
  assert.equal((await c.app.call("POST", `${c.b}/requirements/${req.reqId}/confirm-design`, { expectedRevision: req.revision }, c.token)).body.code, 200);
  const ids = [];
  for (let i = 0; i < (tasks || 2); i += 1) {
    const task = (await c.app.call("POST", "/tasks", { projectId: c.projectId, subject: "T" + (i + 1), requirementId: req.reqId }, c.token)).body.data.task;
    assert.equal((await c.app.call("POST", `/tasks/${task.taskId}/commands`, { projectId: c.projectId, action: "assign", owner: owners[i] || "session-b", expectedRevision: 1, requestId: "as-" + i }, c.token)).body.code, 200);
    ids.push(task.taskId);
  }
  return { req, ids, runs: `${c.b}/requirements/${req.reqId}/e2e` };
}
async function done(c, taskId, artifacts = []) {
  const task = (await c.app.call("GET", `/tasks?projectId=${c.projectId}`)).body.data.tasks.find((row) => row.taskId === taskId);
  const res = await c.app.call("PUT", `/tasks/${taskId}/report`, { projectId: c.projectId, expectedRevision: task.revision, report: { status: "done", summary: "ok", artifacts } }, c.token);
  assert.equal(res.body.code, 200, JSON.stringify(res.body));
  return res.body.data;
}
const runsOf = async (c, w) => (await c.app.call("GET", w.runs)).body.data.runs;
const reqView = async (c, w) => (await c.app.call("GET", `${c.b}/requirements/${w.req.reqId}`)).body.data.requirement;

test("E2E 配置：默认自动触发并匹配驱动；改配置需 token；指定执行器必须是成员、被测地址必须是 http(s)", async () => {
  const c = await base();
  try {
    const def = await c.app.call("GET", `${c.b}/e2e-config`);
    assert.deepEqual(def.body.data.config, { trigger: "auto", driver: "auto", executorSessionId: "", baseUrl: "" });
    assert.deepEqual((await c.app.call("GET", c.b)).body.data.project.e2eConfig, def.body.data.config, "项目视图也带配置");
    assert.equal((await c.app.call("PUT", `${c.b}/e2e-config`, { trigger: "manual" })).body.code, 40301);
    assert.equal((await c.app.call("PUT", `${c.b}/e2e-config`, "bad", c.token)).status, 400);
    assert.equal((await c.app.call("PUT", `${c.b}/e2e-config`, { trigger: "sometimes" }, c.token)).body.code, 40000);
    assert.match((await c.app.call("PUT", `${c.b}/e2e-config`, { executorSessionId: "stranger" }, c.token)).body.msg, /project member/);
    assert.match((await c.app.call("PUT", `${c.b}/e2e-config`, { baseUrl: "javascript:alert(1)" }, c.token)).body.msg, /baseUrl/);
    assert.equal((await c.app.call("PUT", `${c.b}/e2e-config`, { driver: "tabbit-cli" }, c.token)).body.data.config.executorSessionId, "");
    const ok = await c.app.call("PUT", `${c.b}/e2e-config`, { driver: "tabbit-cli", executorSessionId: "session-exec", baseUrl: "http://127.0.0.1:3250" }, c.token);
    assert.equal(ok.body.code, 200, JSON.stringify(ok.body));
    assert.deepEqual(ok.body.data.config, { trigger: "auto", driver: "tabbit-cli", executorSessionId: "session-exec", baseUrl: "http://127.0.0.1:3250" });
    assert.equal((await c.app.call("PUT", `${c.b}/e2e-config`, { trigger: "manual" }, c.token)).body.data.config.driver, "tabbit-cli", "只改触发方式不动别的");
    assert.equal((await c.app.call("GET", "/projects/proj-nope/e2e-config")).body.code, 40401);
    assert.equal((await c.app.call("DELETE", `${c.b}/e2e-config`, undefined, c.token)).status, 405);
  } finally { await c.app.close(); rmSync(c.dir, { recursive: true, force: true }); }
});

test("自动触发：最后一个任务报完工才建运行；先报的不建；已确认设计的版本记在运行上；手动驱动不通知任何人", async () => {
  const c = await base();
  try {
    const w = await withRequirement(c);
    const first = await done(c, w.ids[0]);
    assert.equal(first.e2eRun, undefined, "还有任务没完工，不建");
    assert.deepEqual(await runsOf(c, w), []);
    const last = await done(c, w.ids[1]);
    assert.ok(last.e2eRun, "最后一个任务完工 → 自动建运行");
    assert.equal(last.e2eRun.driver, "manual");
    assert.equal(last.e2eRun.delivered, undefined, "手动驱动没有执行器，不通知");
    const runs = await runsOf(c, w);
    assert.equal(runs.length, 1);
    assert.equal(runs[0].executorUnavailable, true, "自动匹配失败的原因随运行保存");
    assert.deepEqual([runs[0].status, runs[0].total, runs[0].designVersion], ["queued", 3, 1]);
    assert.equal(c.app.followups.length, 0);
    assert.equal((await reqView(c, w)).stage, "accept", "任务全完工、运行没结论 → 验收");
    // 再有 report（改写 summary）不会重复建：已有没结束的运行
    await done(c, w.ids[1]);
    assert.equal((await runsOf(c, w)).length, 1);
    // 完工后又写一条 draft（不是完工）：任务不再算完工，不会触发，也不会因此多建
    const t1 = (await c.app.call("GET", `/tasks?projectId=${c.projectId}`)).body.data.tasks.find((row) => row.taskId === w.ids[0]);
    const redraft = await c.app.call("PUT", `/tasks/${w.ids[0]}/report`, { projectId: c.projectId, expectedRevision: t1.revision, report: { status: "draft", summary: "又改了" } }, c.token);
    assert.equal(redraft.body.data.e2eRun, undefined);
    assert.equal((await runsOf(c, w)).length, 1);
    // 运行记录来源标 auto
    const detail = (await c.app.call("GET", `${c.b}/e2e/${runs[0].runId}`)).body.data.run;
    assert.equal(detail.createdBy, "auto");
  } finally { await c.app.close(); rmSync(c.dir, { recursive: true, force: true }); }
});

test("自动触发的不该触发情形：手动触发 / 设计有待确认的改动 / 非完工的 report / 没归需求的任务 / 已跑过且没回流", async () => {
  const c = await base();
  try {
    // 手动触发
    await c.app.call("PUT", `${c.b}/e2e-config`, { trigger: "manual" }, c.token);
    const w = await withRequirement(c, 1);
    assert.equal((await done(c, w.ids[0])).e2eRun, undefined);
    assert.deepEqual(await runsOf(c, w), []);
    await c.app.call("PUT", `${c.b}/e2e-config`, { trigger: "auto" }, c.token);

    // 非完工状态的 report 不触发（draft）
    const t2 = (await c.app.call("POST", "/tasks", { projectId: c.projectId, subject: "T2", requirementId: w.req.reqId }, c.token)).body.data.task;
    const draft = await c.app.call("PUT", `/tasks/${t2.taskId}/report`, { projectId: c.projectId, expectedRevision: 1, report: { status: "draft", summary: "写了一半" } }, c.token);
    assert.equal(draft.body.data.e2eRun, undefined);
    // 设计有待确认的改动：任务全完工也不跑
    const canvas = await c.app.call("GET", `/canvas?projectId=${c.projectId}`);
    await new Promise((resolve) => setTimeout(resolve, 15));
    await c.app.call("POST", "/canvas/elements", { projectId: c.projectId, expectedRevision: canvas.body.data.rev, upsert: [{ id: "proto:main", kind: "prototype", data: { requirementId: w.req.reqId, title: "导入页（改）", puck: { content: [{ type: "Heading", props: { text: "改了" } }] } } }] }, c.token);
    await c.app.call("POST", `/tasks/${t2.taskId}/commands`, { projectId: c.projectId, action: "assign", owner: "session-b", expectedRevision: 2, requestId: "as-t2" }, c.token);
    const t2Now = (await c.app.call("GET", `/tasks?projectId=${c.projectId}`)).body.data.tasks.find((row) => row.taskId === t2.taskId);
    const blocked = await c.app.call("PUT", `/tasks/${t2.taskId}/report`, { projectId: c.projectId, expectedRevision: t2Now.revision, report: { status: "done", summary: "ok" } }, c.token);
    assert.equal(blocked.body.data.e2eRun, undefined, "设计没确认，不自动跑");
    assert.equal((await reqView(c, w)).stage, "design");

    // 没归需求的任务完工：不触发
    const orphan = (await c.app.call("POST", "/tasks", { projectId: c.projectId, subject: "老任务" }, c.token)).body.data.task;
    const o = await c.app.call("PUT", `/tasks/${orphan.taskId}/report`, { projectId: c.projectId, expectedRevision: 1, report: { status: "done", summary: "ok" } }, c.token);
    assert.equal(o.body.data.e2eRun, undefined);
    assert.deepEqual(await runsOf(c, w), []);

    // 重新确认设计后，手动触发的方式下依然不会自己跑；切回自动，再报一次完工才跑；跑过且没回流不重复
    const confirmed = await c.app.call("POST", `${c.b}/requirements/${w.req.reqId}/confirm-design`, { expectedRevision: (await reqView(c, w)).revision }, c.token);
    assert.equal(confirmed.body.code, 200, JSON.stringify(confirmed.body));
    const again = await done(c, t2.taskId);
    assert.equal(again.e2eRun, undefined, "v1 任务完工不触发 v2 验收");
    const current = (await c.app.call("POST", "/tasks", { projectId: c.projectId, requirementId: w.req.reqId, subject: "按 v2 开发" }, c.token)).body.data.task;
    assert.ok((await done(c, current.taskId)).e2eRun, "v2 任务完工触发本版验收");
    const runId = (await runsOf(c, w))[0].runId;
    for (const caseId of ["c1", "c2", "c3"]) await c.app.call("PUT", `${c.b}/e2e/${runId}/results/${caseId}`, { status: "passed" }, c.token);
    await c.app.call("POST", `${c.b}/e2e/${runId}/finish`, {}, c.token);
    assert.equal((await done(c, current.taskId)).e2eRun, undefined, "已经跑过且通过，再报完工不重复跑");
    assert.equal((await runsOf(c, w)).length, 1);
  } finally { await c.app.close(); rmSync(c.dir, { recursive: true, force: true }); }
});

test("从验收按钮启动使用项目配置的执行器，双击只派发一次", async () => {
  const c = await base();
  try {
    await c.app.call("PUT", c.b + "/e2e-config", { trigger: "manual", driver: "tabbit-cli", executorSessionId: "session-exec" }, c.token);
    const req = (await c.app.call("POST", c.b + "/requirements", { title: "截图交付", acceptance: ["打开截图"] }, c.token)).body.data.requirement;
    const start = () => c.app.call("POST", c.b + "/requirements/" + req.reqId + "/e2e", { expectedVersion: 0 }, c.token);
    const responses = (await Promise.all([start(), start()])).map((x) => x.body);
    const { run, delivered } = responses.find((x) => x.code === 200).data;
    assert.equal(responses.filter((x) => x.code === 200).length, 1);
    assert.equal(run.driver, "tabbit-cli");
    assert.equal(run.cases[0].title, "打开截图");
    assert.equal(delivered.status, "sent");
    assert.deepEqual(run.summary.delivery, delivered);
    assert.equal(c.app.followups.length, 1);
    assert.equal(c.app.followups[0].to, "session-exec");
    assert.ok(c.app.followups[0].text.includes(run.runId));
  } finally { await c.app.close(); rmSync(c.dir, { recursive: true, force: true }); }
});

test("交给执行器：非手动驱动 + 配了执行器 → 运行建出后消息真发给执行器（带运行 / 用例 / 被测地址 / 上报方式）；不在线如实说", async () => {
  const c = await base();
  try {
    assert.equal((await c.app.call("PUT", `${c.b}/e2e-config`, { driver: "tabbit-cli", executorSessionId: "session-exec", baseUrl: "http://127.0.0.1:3250" }, c.token)).body.code, 200);
    const w = await withRequirement(c, 1);
    const res = await done(c, w.ids[0]);
    assert.equal(res.e2eRun.driver, "tabbit-cli");
    assert.deepEqual([res.e2eRun.delivered.sessionId, res.e2eRun.delivered.status], ["session-exec", "sent"]);
    assert.equal(c.app.followups.length, 1);
    const text = c.app.followups[0].text;
    assert.equal(c.app.followups[0].to, "session-exec");
    assert.match(text, new RegExp("运行 " + res.e2eRun.runId));
    assert.match(text, /需求「表单导入」 · 设计版本 v1 · 驱动 tabbit-cli/);
    assert.match(text, /被测地址：http:\/\/127\.0\.0\.1:3250/);
    assert.match(text, /c1\s+上传并识别表头/);
    assert.match(text, /开始每条用例时.*whales_e2e_report.*running/);
    assert.deepEqual((await runsOf(c, w))[0].delivery, res.e2eRun.delivered, "重新打开验收页时仍能看到通知状态");
    const handoffs = (await c.app.call("GET", `/handoffs?projectId=${c.projectId}`)).body.data.entries;
    assert.ok(handoffs.some((h) => h.kind === "e2e-run" && h.to === "session-exec" && h.runId === res.e2eRun.runId), "进发送记录");
  } finally { await c.app.close(); rmSync(c.dir, { recursive: true, force: true }); }

  const c2 = await base();
  try {
    await c2.app.call("PUT", `${c2.b}/e2e-config`, { driver: "computer-use", executorSessionId: "session-exec" }, c2.token);
    const w = await withRequirement(c2, 1);
    c2.app.offline.add("session-exec");
    const res = await done(c2, w.ids[0]);
    assert.deepEqual([res.e2eRun.delivered.status, res.e2eRun.delivered.reason], ["failed", "not-running"], "执行器不在线如实说没送到");
    const runs = await runsOf(c2, w);
    assert.equal(runs.length, 1, "运行已建出，可以手动唤醒执行器");
    assert.deepEqual(runs[0].delivery, res.e2eRun.delivered);
    assert.equal(c2.app.followups.length, 0);
  } finally { await c2.app.close(); rmSync(c2.dir, { recursive: true, force: true }); }
});

test("闭环：自动建运行 → 执行器上报失败 → 人回流 → 返工任务再完工 → 自动重跑 → 通过；每一步需求阶段都对", async () => {
  const c = await base();
  const scratch = mkdtempSync(join(tmpdir(), "aw-shots-"));
  try {
    assert.equal((await c.app.call("PUT", `${c.b}/e2e-config`, { driver: "tabbit-cli", executorSessionId: "session-exec" }, c.token)).body.code, 200);
    const w = await withRequirement(c, 1);
    const tool = c.app.tools.whales_e2e_report;
    const asExec = { agent: { id: "session-exec" } };
    const shot = join(scratch, "step3.png");
    writeFileSync(shot, PNG);

    // 1) 任务完工 → 自动建运行 → 通知执行器
    const first = await done(c, w.ids[0]);
    const run1 = first.e2eRun.runId;
    assert.equal((await reqView(c, w)).stage, "accept");
    // 2) 执行器上报：c1 通过，c2 失败（初判 code）并结束
    await tool.execute({ runId: run1, caseId: "c1", status: "passed", note: "预览表头与上传文件一致" }, asExec);
    await tool.execute({ runId: run1, caseId: "c3", status: "passed", shots: [shot] }, asExec);
    const reported = await tool.execute({ runId: run1, caseId: "c2", status: "failed", note: "找不到映射建议", diagnosis: { kind: "code", reason: "实现缺失" }, shots: [shot], finish: true }, asExec);
    assert.equal(reported.runStatus, "failed");
    let view = await reqView(c, w);
    assert.equal(view.stage, "mismatch");
    assert.equal(view.attention, "e2e-mismatch");
    // 3) 人批注 + 回流：任务重开、需求回到开发、等重跑
    await c.app.call("POST", `${c.b}/e2e/${run1}/annotations`, { caseId: "c2", shot: "step3.png", rect: { x: 0.1, y: 0.2, w: 0.3, h: 0.2 }, expected: "显示建议下拉" }, c.token);
    const reflow = await c.app.call("POST", `${c.b}/e2e/${run1}/reflow`, {}, c.token);
    assert.equal(reflow.body.code, 200, JSON.stringify(reflow.body));
    view = await reqView(c, w);
    assert.equal(view.stage, "develop");
    assert.equal(view.rerunPending, true);
    assert.equal(view.reworkCount, 1);
    // 回流只重开了任务，不会立刻建运行（任务还没重新完工）
    assert.equal((await runsOf(c, w)).length, 1);
    // 4) 返工任务再完工 → 自动重跑（因为 rerunPending，即使对当前版本已有失败的运行）
    const again = await done(c, w.ids[0]);
    assert.ok(again.e2eRun, "返工完成 → 自动重跑");
    assert.notEqual(again.e2eRun.runId, run1);
    assert.equal(again.e2eRun.delivered.status, "sent", "重跑也通知执行器");
    view = await reqView(c, w);
    assert.equal(view.rerunPending, false, "新建运行清掉待重跑标记");
    assert.equal(view.stage, "accept");
    // 5) 这一轮全部通过 → 需求通过、待办消失；之后再报完工不会重复跑
    const run2 = again.e2eRun.runId;
    await tool.execute({ runId: run2, caseId: "c1", status: "passed", note: "预览表头与上传文件一致" }, asExec);
    await tool.execute({ runId: run2, caseId: "c3", status: "passed", shots: [shot] }, asExec);
    await tool.execute({ runId: run2, caseId: "c2", status: "passed", note: "未匹配字段出现建议下拉", finish: true }, asExec);
    view = await reqView(c, w);
    assert.equal(view.stage, "passed");
    assert.deepEqual((await c.app.call("GET", `/inbox?projectId=${c.projectId}`)).body.data.groups.find((g) => g.key === "requirements").items, []);
    assert.equal((await done(c, w.ids[0])).e2eRun, undefined);
    assert.equal((await runsOf(c, w)).length, 2);
  } finally {
    await c.app.close();
    rmSync(c.dir, { recursive: true, force: true });
    rmSync(scratch, { recursive: true, force: true });
  }
});

test("手动建运行也会清掉「待重跑」标记：回流后人手动开一轮，之后任务完工不再多开一轮", async () => {
  const c = await base();
  try {
    await c.app.call("PUT", `${c.b}/e2e-config`, { trigger: "manual" }, c.token);
    const w = await withRequirement(c, 1);
    await done(c, w.ids[0]);
    const run = (await c.app.call("POST", w.runs, {}, c.token)).body.data.run;
    await c.app.call("PUT", `${c.b}/e2e/${run.runId}/results/c1`, { status: "failed", note: "x", diagnosis: { kind: "code", reason: "x" } }, c.token);
    await c.app.call("PUT", `${c.b}/e2e/${run.runId}/results/c2`, { status: "passed" }, c.token);
    await c.app.call("PUT", `${c.b}/e2e/${run.runId}/results/c3`, { status: "passed" }, c.token);
    await c.app.call("POST", `${c.b}/e2e/${run.runId}/finish`, {}, c.token);
    assert.equal((await c.app.call("POST", `${c.b}/e2e/${run.runId}/reflow`, {}, c.token)).body.code, 200);
    assert.equal((await reqView(c, w)).rerunPending, true);
    await done(c, w.ids[0]);
    const manual = await c.app.call("POST", w.runs, {}, c.token);
    assert.equal(manual.body.code, 200, JSON.stringify(manual.body));
    assert.equal((await reqView(c, w)).rerunPending, false);
  } finally { await c.app.close(); rmSync(c.dir, { recursive: true, force: true }); }
});

test("确认条目只汇总本版测试、截图和任务回报，v1 正在运行时可独立验收 v2", async () => {
  const c = await base();
  async function call(method, path, body) {
    const { body: response } = await c.app.call(method, path, body, c.token);
    assert.equal(response?.code, 200, JSON.stringify(response));
    return response.data;
  }
  try {
    const reqs = c.b + "/requirements";
    const { requirement } = await call("POST", reqs, { title: "退款", prd: { markdown: "保留退款原因。\n## 待确认\n短信通知。" } });
    const req = reqs + "/" + requirement.reqId;
    const url = c.b + "/development-basis";
    const runs = req + "/e2e";
    const items = async (version) => (await call("GET", runs + (version ? "?version=" + version : "?verification=1"))).verification;
    const state = async () => (await call("GET", req)).requirement.stage;
    const runPath = (id) => c.b + "/e2e/" + id;
    const tech = { id: "note:contract", kind: "note", data: { draftKind: "technical", title: "退款接口", markdown: "重复提交返回 207。" } };
    const board = { id: "proto:retry", kind: "prototype", data: { requirementId: requirement.reqId, title: "失败时原位重试", puck: { content: [] } } };
    async function save(...upsert) {
      const { rev } = await call("GET", "/canvas?projectId=" + c.projectId);
      await call("POST", "/canvas/elements", { projectId: c.projectId, expectedRevision: rev, upsert });
    }
    async function confirm() {
      const { choices } = await call("GET", url);
      const input = { reqId: requirement.reqId, sources: choices.map(({ id, signature }) => ({ id, signature })) };
      const preview = await call("POST", url, { ...input, action: "preview" });
      return (await call("POST", url, { ...input, action: "confirm", expectedRevision: preview.revision, digest: preview.digest })).version;
    }
    await save(tech, board);
    assert.equal(await confirm(), 1);
    const first = await items();
    assert.deepEqual(first.map((r) => r.title).sort(), ["保留退款原因。", "重复提交返回 207。", "失败时原位重试"].sort());
    assert.ok(first.every((r) => r.status === "pending" && !r.tests.length));
    const [prd, contract, design] = ["prd", tech.id, board.id].map((id) => first.find((r) => r.sourceId === id).id);

    const { task } = await call("POST", "/tasks", { projectId: c.projectId, requirementId: requirement.reqId, subject: "退款接口" });
    await call("POST", "/tasks/" + task.taskId + "/commands", { projectId: c.projectId, action: "assign", owner: "session-b", expectedRevision: 1, requestId: "contract" });
    const read = { action: "basis_get", taskId: task.taskId };
    const worker = c.app.tools.whales_requirement;
    const actor = { agent: { id: "session-b" } };
    const basis = await worker.execute(read, actor);
    assert.deepEqual(basis.verificationItems.map((r) => r.id), first.map((r) => r.id));
    const artifact = { kind: "file", ref: "tests/refund.contract.test.js", checkIds: [contract] };
    const report = { action: "handoff_report", taskId: task.taskId, expectedRevision: basis.revision, report: { status: "draft", artifacts: [artifact] } };
    await assert.rejects(worker.execute(report, { agent: { id: "session-exec" } }), /40301/);
    await assert.rejects(worker.execute({ ...report, report: { status: "done", artifacts: [{ ...artifact, checkIds: ["other"] }] } }, actor), /40000/);
    const draft = await worker.execute(report, actor);
    const reported = (await items()).find((r) => r.id === contract);
    assert.deepEqual(reported.artifacts.map((a) => a.ref), [artifact.ref]);
    assert.equal(reported.status, "pending");

    // Even with a changed working document, the v1 run still describes the frozen 207 rule.
    await save({ ...tech, data: { ...tech.data, markdown: "重复提交返回 409。" } });
    assert.equal((await c.app.call("GET", runs + "?version=1")).body.code, 40301);
    const { run: initial } = await call("POST", runs, { expectedVersion: 1 });
    assert.deepEqual(initial.cases.map((row) => row.title), first.map((r) => r.title));
    for (const entry of initial.cases) await call("PUT", runPath(initial.runId) + "/results/" + entry.caseId, { status: "passed", note: "v1 回归通过" });
    await call("POST", runPath(initial.runId) + "/finish", {});
    assert.ok((await items()).every((r) => r.status === "passed"));
    const { run: late } = await call("POST", runs, { expectedVersion: 1, cases: [{ title: "重复请求并发测试", checkIds: [contract] }] });
    assert.equal(await confirm(), 2);
    let current = await items();
    assert.deepEqual(current.map((r) => r.id), first.map((r) => r.id));
    assert.ok(current.every((r) => r.status === "pending" && !r.tests.length && !r.artifacts.length));
    assert.equal(current.find((r) => r.id === contract).title, "重复提交返回 409。");
    const stale = await c.app.call("POST", runs, { expectedVersion: 1 }, c.token);
    assert.match(stale.body.msg, /版本已变化/);
    const { run: partial } = await call("POST", runs, { expectedVersion: 2, cases: [{ title: "保留字段并显示重试", checkIds: [prd, design] }] });
    assert.deepEqual(partial.taskIds, []);

    const shot = "retry-v2.png";
    await call("POST", runPath(partial.runId) + "/shots/c1", { name: shot, data: PNG.toString("base64") });
    await call("PUT", runPath(partial.runId) + "/results/c1", { status: "passed", note: "refund-ui.spec.js" });
    await call("POST", runPath(partial.runId) + "/finish", {});
    assert.equal(await state(), "accept", "视觉测试通过，接口契约仍缺验证");
    await call("POST", runPath(late.runId) + "/shots/c1", { name: "v1.png", data: PNG.toString("base64") });
    await call("PUT", runPath(late.runId) + "/results/c1", { status: "failed", note: "v1 仍返回 500" });
    await call("POST", runPath(late.runId) + "/finish", {});
    assert.match((await c.app.call("POST", runPath(late.runId) + "/reflow", {}, c.token)).body.msg, /历史版本/);
    assert.equal((await items(1)).find((r) => r.id === contract).status, "failed");
    await call("POST", runPath(late.runId) + "/results/c1/accept", {});
    await worker.execute({ ...report, expectedRevision: draft.revision, report: { ...report.report, status: "done" } }, actor);
    current = await items();
    const pending = current.find((r) => r.id === contract);
    assert.deepEqual([pending.status, pending.tests.length, pending.artifacts.length], ["pending", 0, 0]);
    assert.equal(await state(), "accept");
    for (const id of [prd, design]) {
      const [evidence] = current.find((r) => r.id === id).tests;
      assert.deepEqual([evidence.runId, evidence.title, evidence.note, evidence.shots], [partial.runId, "保留字段并显示重试", "refund-ui.spec.js", [shot]]);
    }
    const historical = (await items(1)).find((r) => r.id === contract);
    assert.equal(historical.status, "accepted");
    assert.deepEqual(historical.tests.find((r) => r.runId === late.runId).shots, ["v1.png"]);
    assert.equal((await call("GET", runs)).runs.length, 3, "v1 的迟到完工没有为 v2 新建运行");
    const { run: unlinked } = await call("POST", runs, { expectedVersion: 2, cases: ["重复请求返回 409。"] });
    await call("PUT", runPath(unlinked.runId) + "/results/c1", { status: "passed" });
    await call("POST", runPath(unlinked.runId) + "/finish", {});
    assert.equal((await items()).find((r) => r.id === contract).status, "pending", "旧格式用例即使同名也不能猜测覆盖");
    const { run: final } = await call("POST", runs, { expectedVersion: 2, cases: [{ title: "重复请求并发测试", checkIds: [contract] }] });
    await call("PUT", runPath(final.runId) + "/results/c1", { status: "passed", note: "两个并发请求，第二个返回 409" });
    await call("POST", runPath(final.runId) + "/finish", {});
    assert.equal(await state(), "passed");
    assert.equal((await items()).find((r) => r.id === contract).tests[0].runId, final.runId);
  } finally { await c.app.close(); rmSync(c.dir, { recursive: true, force: true }); }
});

test("自动指派普通任务，手动覆盖；验收只交给具有该驱动和回报工具的在线成员", async () => {
  const c = await base();
  try {
    const call = async (method, path, body) => (await c.app.call(method, path, body, c.token)).body;
    await call("PUT", "/briefs/session-b", { duty: "负责后端接口" });
    const task = (await call("POST", "/tasks", { projectId: c.projectId, subject: "后端接口" })).data.task;
    const cmd = extra => call("POST", "/tasks/" + task.taskId + "/commands", { projectId: c.projectId, action: "assign-and-dispatch", ...extra });
    const preview = await call("GET", c.b + "/assignment?task=" + task.taskId);
    assert.equal(preview.data.choice.sessionId, "session-b");
    assert.equal((await cmd({ expectedRevision: 1 })).data.task.ownerSessionId, "session-b");
    assert.equal((await cmd({ expectedRevision: 2, owner: "session-a" })).data.task.ownerSessionId, "session-a");
    assert.deepEqual(c.app.followups.map(x => x.to), ["session-b", "session-a"]);
    c.app.catalogs.set("session-b", ["read", "whales_requirement"]);
    c.app.catalogs.set("session-exec", ["edit", "whales_requirement"]);
    await call("PUT", "/briefs/session-b", { duty: "负责前端页面" });
    await call("PUT", "/briefs/session-exec", { duty: "负责前端页面" });
    assert.equal((await call("GET", c.b + "/assignment?scope=frontend")).data.choice.sessionId, "session-exec");
    const w = await withRequirement(c, 1);
    c.app.catalogs.set("session-b", ["kimi_cu_observe", "whales_e2e_report"]);
    c.app.catalogs.set("session-exec", ["kimi_cu_observe", "kimi_cu_act", "whales_e2e_report"]);
    const { e2eRun } = await done(c, w.ids[0]);
    assert.equal(e2eRun.driver, "computer-use");
    assert.equal(e2eRun.delivered.sessionId, "session-exec");
    assert.equal(c.app.followups.at(-1).to, "session-exec");
  } finally { await c.app.close(); rmSync(c.dir, { recursive: true, force: true }); }
});

test("运行详情只返回本次通知对应轮次的活动，工具结果不能算作用例通过", async () => {
  const c = await base();
  try {
    const request = async (method, path, body, token = c.token) => (await c.app.call(method, path, body, token)).body.data;
    await request("PUT", c.b + "/e2e-config", { driver: "computer-use", executorSessionId: "session-exec" });
    const { requirement } = await request("POST", c.b + "/requirements", { title: "检查导入" });
    const { run } = await request("POST", c.b + "/requirements/" + requirement.reqId + "/e2e", {});
    const url = c.b + "/e2e/" + run.runId;
    const read = async () => (await request("GET", url)).run;
    const messageId = c.app.followups.at(-1).messageId;
    assert.equal(run.delivery.messageId, messageId);
    const events = [];
    c.app.logs.set("session-exec", events);
    function event(type, data) { events.push({ type, data, time: Date.now(), seq: events.length }); }
    event("turn/start", { turn: 1 });
    event("tool/call", { turn: 1, callId: "unrelated", name: "edit" });
    assert.equal((await read()).executorActivity, undefined);
    event("turn/end", { turn: 1 });
    event("turn/start", { turn: 2 });
    event("user/message", { source: { kind: "user" }, id: messageId });
    assert.equal((await read()).executorActivity.stage, "received");
    event("user/message", { source: { kind: "runtime-context" } });
    event("step/start", { turn: 2, step: 2 });
    event("tool/call", { turn: 2, step: 2, callId: "observe", name: "kimi_cu_observe", arguments: { private: "example" } });
    let detail = await read();
    assert.equal(detail.executorActivity.tool, "kimi_cu_observe");
    assert.equal(detail.executorActivity.stage, "tool");
    assert.equal(JSON.stringify(detail.executorActivity).includes("private"), false);
    assert.equal(detail.summary.passed, 0);
    assert.equal((await c.app.call("GET", url)).body.data.run.executorActivity, undefined);
    event("tool/result", { turn: 2, step: 2, message: { toolCallId: "observe", isError: true } });
    assert.equal((await read()).executorActivity.stage, "toolError");
    event("turn/end", { turn: 2 });
    event("turn/start", { turn: 3 });
    event("tool/call", { turn: 3, callId: "other", name: "edit" });
    assert.equal((await read()).executorActivity.stage, "ended");
  } finally { await c.app.close(); rmSync(c.dir, { recursive: true, force: true }); }
});

test("独立视觉复核 → 同一任务自动返工 → 自动重验，连续无改善停止回流，修复后能识别改善和回归", async () => {
  const c = await base();
  try {
    const cfg = { driver: "tabbit-cli", executorSessionId: "session-exec", visualAutoReflow: true };
    assert.equal((await c.app.call("PUT", c.b + "/e2e-config", cfg, c.token)).body.code, 200);
    const w = await withRequirement(c, 1);
    const shot = join(c.dir, "actual.png");
    writeFileSync(shot, PNG);
    const failure = { verdict: "failed", summary: "遮挡", findings: [
      { actual: "按钮被遮挡", expected: "完整展示", severity: "error", rect: {x:.1,y:.1,w:.2,h:.1} }
    ] };
    const submit = async (runId, review) => {
      const report = args => c.app.tools.whales_e2e_report.execute({runId,status:"passed",...args},{ agent:{id:"session-exec"} });
      await report({caseId:"c1", note:"正确识别三列表头", observations:[
        {caseId:"c2",status:"passed",note:"未匹配列已显示建议"}
      ]});
      c.app.reviews.push(review);
      await report({caseId:"c3",shots:[shot],frames:[{viewport:"390x844",state:"初始"}],finish:true});
      return (await c.app.call("GET", c.b + "/e2e/" + runId)).body.data.run;
    };
    const first = await submit((await done(c, w.ids[0])).e2eRun.runId, failure);
    assert.equal(first.reflows[0].automatic, true);
    assert.equal(first.reflows[0].delivery[0].status, "sent");
    assert.equal((await reqView(c, w)).rerunPending, true);
    const next = await submit((await done(c, w.ids[0])).e2eRun.runId, failure);
    assert.equal(next.results[2].visual.stalled, true);
    assert.equal(next.reflows.length, 0);
    assert.equal((await reqView(c, w)).reworkCount, 1);
    const reflow = c.b + "/e2e/" + next.runId + "/reflow";
    assert.notEqual((await c.app.call("POST", reflow, {caseIds:["c1"]}, c.token)).body.code, 200);
    assert.equal((await c.app.call("POST", reflow, {caseIds:["c3"]}, c.token)).body.code, 200);
    const fixed = await submit((await done(c, w.ids[0])).e2eRun.runId, {verdict:"passed", summary:"已修正",findings:[]});
    assert.equal(fixed.status, "passed");
    assert.equal(fixed.results[2].visual.trend, "improved");
    const more = (await c.app.call("POST", w.runs, {}, c.token)).body.data.run;
    const broken = await submit(more.runId, failure);
    assert.equal(broken.results[2].visual.trend, "regressed");
    assert.equal(broken.results[2].visual.frames[0].trend, "regressed");
  } finally { await c.app.close(); rmSync(c.dir, {recursive:true,force:true}); }
});

test("自动返工只复验影响范围，独立任务沿用同版证据，手动再次发起仍可全验", async () => {
  const c = await base();
  try {
    const config = { driver:"tabbit-cli", executorSessionId:"session-exec", implementationAutoReflow:true };
    await c.app.call("PUT", c.b + "/e2e-config", config, c.token);
    const w = await withRequirement(c, 2, ["session-a","session-b"]);
    const evidence = i => [{kind:"file",ref:"work-"+i,checkIds:["acceptance:"+i]}];
    const shot = join(c.dir,"result.png");
    writeFileSync(shot, PNG);
    await done(c,w.ids[0],evidence(1));
    const first = (await done(c,w.ids[1],evidence(2))).e2eRun;
    const report = args => c.app.tools.whales_e2e_report.execute(args,{agent:{id:"session-exec"}});
    await report({runId:first.runId, caseId:"c3", status:"passed", shots:[shot], finish:true, observations:[
      {caseId:"c1",status:"failed",note:"只识别首列",diagnosis:{kind:"code",reason:"丢失第二列表头"}},
      {caseId:"c2",status:"passed",note:"未匹配字段显示建议"}
    ]});
    const next = (await done(c,w.ids[0],evidence(1))).e2eRun;
    const read = await c.app.call("GET", c.b+"/e2e/"+next.runId);
    assert.deepEqual(read.body.data.run.cases.map(row => row.checkIds), [["acceptance:1"],["proto:main"]]);
    assert.match(c.app.followups.at(-1).text,/返工复验/);
    await report({runId:next.runId,caseId:"c2",status:"passed",shots:[shot],finish:true,
      observations:[{caseId:"c1",status:"passed",note:"识别两列表头"}]});
    assert.equal((await reqView(c,w)).stage,"passed");
    const manual = await c.app.call("POST",w.runs,{driver:"manual"},c.token);
    assert.equal(manual.body.data.run.cases.length,3);
  } finally {await c.app.close(); rmSync(c.dir,{recursive:true,force:true});}
});

test("混合验收按条目分发给两位负责人，环境异常保留，最后一人完工才复验", async () => {
  const c = await base();
  try {
    const config = { driver: "tabbit-cli", executorSessionId: "session-exec", implementationAutoReflow: true };
    assert.equal((await c.app.call("PUT", c.b + "/e2e-config", config, c.token)).body.code, 200);
    const w = await withRequirement(c, 2, ["session-a", "session-b"]);
    const evidence = i => [{ kind: "file", ref: "work-" + i, checkIds: ["acceptance:" + i] }];
    await done(c, w.ids[0], evidence(1));
    const { runId } = (await done(c, w.ids[1], evidence(2))).e2eRun;
    const report = args => c.app.tools.whales_e2e_report.execute({ runId, ...args }, { agent: { id: "session-exec" } });
    c.app.followups.length = 0;
    for (const i of [1, 2]) await report({ caseId: "c" + i, status: "failed", diagnosis: { kind: "code", reason: "独立缺陷" + i } });
    await report({ caseId: "c3", status: "error", diagnosis: { kind: "env", reason: "网络断开" }, finish: true });
    const run = (await c.app.call("GET", c.b + "/e2e/" + runId)).body.data.run;
    assert.deepEqual(run.triage.groups.map(g => g.kind), ["sent", "sent", "env"]);
    assert.deepEqual(run.results.slice(0, 2).map(r => r.reflowedTaskId), w.ids);
    assert.equal(run.reflows.length, 1);
    assert.equal(c.app.followups.length, 2);
    for (const [i, id] of ["session-a", "session-b"].entries()) {
      const text = c.app.followups.find(m => m.to === id).text;
      assert.ok(text.includes("独立缺陷" + (i + 1)));
      assert.ok(!text.includes("独立缺陷" + (2 - i)) && !text.includes("网络断开"));
    }
    await done(c, w.ids[0], evidence(1));
    assert.equal((await runsOf(c, w)).length, 1);
    assert.ok((await done(c, w.ids[1], evidence(2))).e2eRun);
    assert.equal((await runsOf(c, w)).length, 2);
  } finally { await c.app.close(); rmSync(c.dir, { recursive: true, force: true }); }
});

test("归属不明的重复失败只展示一组，手动选择任务时核对版本，禁止广播", async () => {
  const c = await base();
  try {
    const w = await withRequirement(c, 2);
    await done(c, w.ids[0]);
    const { runId } = (await done(c, w.ids[1])).e2eRun;
    const path = c.b + "/e2e/" + runId;
    const post = (suffix, body) => c.app.call("POST", path + suffix, body, c.token).then(r => r.body);
    for (const caseId of ["c1","c2"]) {
      const result = (await c.app.call("PUT", path + "/results/" + caseId, { status: "failed", note: "表格截断", diagnosis: { kind: "code", reason: "缺少滚动条" } }, c.token)).body;
      assert.equal(result.code, 200, result.msg);
    }
    await c.app.call("PUT", path + "/results/c3", { status: "passed" }, c.token);
    const finished = await post("/finish", {});
    assert.equal(finished.code, 200, finished.msg);
    const { groups, tasks } = finished.data.run.triage;
    assert.equal(groups[0].reason, "ambiguous");
    assert.deepEqual(groups[0].caseIds, ["c1","c2"]);
    const caseIds = groups[0].caseIds;
    assert.notEqual((await post("/reflow", { caseIds })).code, 200);
    const assignments = caseIds.map(caseId => ({ caseId, taskId: tasks[0].taskId, revision: tasks[0].revision }));
    assert.notEqual((await post("/reflow", { caseIds, assignments: [{...assignments[0], revision: 0}] })).code, 200);
    const result = await post("/reflow", { caseIds, assignments });
    assert.equal(result.code, 200, result.msg);
    assert.deepEqual(result.data.reopenedTaskIds, [tasks[0].taskId]);
  } finally { await c.app.close(); rmSync(c.dir, { recursive: true, force: true }); }
});

test("同一负责人收到一条含两个任务的反馈，不自动发送存疑的实现诊断", async () => {
  const c = await base();
  try {
    const config = { driver: "tabbit-cli", executorSessionId: "session-exec", implementationAutoReflow: true };
    await c.app.call("PUT", c.b + "/e2e-config", config, c.token);
    const w = await withRequirement(c, 2);
    const evidence = i => [{ kind: "file", ref: "test-" + i, checkIds: ["acceptance:" + i] }];
    await done(c, w.ids[0], evidence(1));
    const { runId } = (await done(c, w.ids[1], evidence(2))).e2eRun;
    c.app.followups.length = 0;
    for (const i of [1,2,3]) await c.app.tools.whales_e2e_report.execute({
      runId, caseId: "c" + i, status: "failed", finish: i === 3,
      diagnosis: { kind: "code", reason: i === 3 ? "疑似异常" : "字段错误" + i }
    }, { agent: { id: "session-exec" } });
    const detail = (await c.app.call("GET", c.b + "/e2e/" + runId)).body.data.run;
    assert.equal(detail.triage.groups.at(-1).kind, "review");
    assert.equal(c.app.followups.length, 1);
    assert.match(c.app.followups[0].text, /字段错误1[\s\S]*字段错误2/);
    assert.doesNotMatch(c.app.followups[0].text, /疑似异常/);
  } finally { await c.app.close(); rmSync(c.dir, { recursive: true, force: true }); }
});
