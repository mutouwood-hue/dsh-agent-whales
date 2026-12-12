// 需求主线 P0：纯逻辑层（lib/requirements.js）——输入清洗、阶段推导、未归类迁移、坏数据不炸。
import test from "node:test";
import assert from "node:assert/strict";
import {
  REQ_STAGES, UNASSIGNED_REQ_ID, REQ_LIMITS,
  cleanRequirementInput, newRequirementRecord, normalizeRequirement,
  isTaskDone, elementRequirementId, runOutcome, latestRunForVersion,
  deriveStage, requirementView, buildRequirementViews
} from "../lib/requirements.js";

const T0 = Date.parse("2026-11-19T10:00:00Z");
const T1 = Date.parse("2026-11-19T11:00:00Z");
const T2 = Date.parse("2026-11-19T12:00:00Z");

function req(overrides) {
  return Object.assign(
    newRequirementRecord({ reqId: "req-1", projectId: "p1", input: { title: "表单导入" }, now: T0 }),
    overrides || {}
  );
}
const task = (id, extra) => Object.assign({ taskId: id, projectId: "p1", status: "pending" }, extra || {});
const doneTask = (id) => task(id, { report: { status: "done" } });
const proto = (id, updatedAt) => ({ id, updatedAt });
const run = (extra) => Object.assign({ runId: "run-1", requirementId: "req-1", designVersion: 1, status: "passed", startedAt: T2, results: [] }, extra || {});

// ── 输入清洗 ───────────────────────────────────────────────────────────────────

test("cleanRequirementInput：标题必填、去空白；过长直接拒绝而不是悄悄截断", () => {
  assert.deepEqual(cleanRequirementInput({ title: "  表单导入  " }), { value: { title: "表单导入" } });
  assert.match(cleanRequirementInput({ title: "   " }).error, /title is required/);
  assert.match(cleanRequirementInput({}).error, /title is required/);
  assert.match(cleanRequirementInput({ title: "x".repeat(REQ_LIMITS.title + 1) }).error, /exceeds/);
  assert.match(cleanRequirementInput(null).error, /must be an object/);
  assert.match(cleanRequirementInput([]).error, /must be an object/);
});

test("cleanRequirementInput：partial 模式缺省字段不报错、也不出现在结果里", () => {
  assert.deepEqual(cleanRequirementInput({ goal: "目标" }, { partial: true }), { value: { goal: "目标" } });
  assert.deepEqual(cleanRequirementInput({}, { partial: true }), { value: {} });
  // partial 下显式给了空标题仍然拒绝
  assert.match(cleanRequirementInput({ title: "" }, { partial: true }).error, /title is required/);
});

test("cleanRequirementInput：验收点——去空、截断单条、超条数拒绝、类型错误拒绝", () => {
  const ok = cleanRequirementInput({ title: "t", acceptance: ["  a  ", "", "b"] });
  assert.deepEqual(ok.value.acceptance, ["a", "b"]);
  const long = cleanRequirementInput({ title: "t", acceptance: ["y".repeat(REQ_LIMITS.acceptanceLength + 50)] });
  assert.equal(long.value.acceptance[0].length, REQ_LIMITS.acceptanceLength);
  assert.match(cleanRequirementInput({ title: "t", acceptance: Array(REQ_LIMITS.acceptanceItems + 1).fill("x") }).error, /more than/);
  assert.match(cleanRequirementInput({ title: "t", acceptance: "a" }).error, /array of strings/);
  assert.match(cleanRequirementInput({ title: "t", acceptance: [1] }).error, /array of strings/);
});

test("cleanRequirementInput：reworkCap 必须是范围内整数", () => {
  assert.equal(cleanRequirementInput({ title: "t", reworkCap: 5 }).value.reworkCap, 5);
  for (const bad of [0, 11, 2.5, "3", null]) {
    assert.match(cleanRequirementInput({ title: "t", reworkCap: bad }).error, /reworkCap/, String(bad));
  }
});

// ── 记录 ───────────────────────────────────────────────────────────────────────

test("newRequirementRecord：默认值——未确认设计、返工上限 3、revision 1", () => {
  const record = req();
  assert.equal(record.designVersion, 0);
  assert.equal(record.designConfirmedAt, null);
  assert.deepEqual(record.designVersions, []);
  assert.equal(record.reworkCount, 0);
  assert.equal(record.reworkCap, REQ_LIMITS.reworkCapDefault);
  assert.equal(record.revision, 1);
  assert.equal(record.createdAt, T0);
});

test("normalizeRequirement：缺 reqId 丢弃；类型不对的字段回默认；不炸", () => {
  assert.equal(normalizeRequirement(null), undefined);
  assert.equal(normalizeRequirement({ title: "x" }), undefined);
  assert.equal(normalizeRequirement({ reqId: "" }), undefined);
  const dirty = normalizeRequirement({ reqId: "r", title: 5, acceptance: [1, "ok"], reworkCap: 99, designVersion: -1, revision: 0, designVersions: "x" });
  assert.equal(dirty.title, "");
  assert.deepEqual(dirty.acceptance, ["ok"]);
  assert.equal(dirty.reworkCap, REQ_LIMITS.reworkCapDefault);
  assert.equal(dirty.designVersion, 0);
  assert.equal(dirty.revision, 1);
  assert.deepEqual(dirty.designVersions, []);
});

// ── 事实读取 ───────────────────────────────────────────────────────────────────

test("isTaskDone：已报完工或 completed 才算；已删除不算；坏数据不炸", () => {
  assert.equal(isTaskDone(doneTask("a")), true);
  assert.equal(isTaskDone(task("a", { status: "completed" })), true);
  assert.equal(isTaskDone(task("a", { report: { status: "draft" } })), false);
  assert.equal(isTaskDone(task("a", { status: "deleted", report: { status: "done" } })), false);
  assert.equal(isTaskDone(null), false);
  assert.equal(isTaskDone("x"), false);
});

test("elementRequirementId：顶层优先，其次 data；都没有返回空串", () => {
  assert.equal(elementRequirementId({ requirementId: "r1", data: { requirementId: "r2" } }), "r1");
  assert.equal(elementRequirementId({ data: { requirementId: "r2" } }), "r2");
  assert.equal(elementRequirementId({ data: {} }), "");
  assert.equal(elementRequirementId(null), "");
});

test("runOutcome：运行中 / 通过 / 失败 / 出错；「可接受」算通过；有失败项压过其它", () => {
  assert.equal(runOutcome(undefined), "none");
  assert.equal(runOutcome({ status: "queued" }), "pending");
  assert.equal(runOutcome({ status: "running" }), "pending");
  assert.equal(runOutcome({ status: "error" }), "error");
  assert.equal(runOutcome({ status: "passed", results: [{ status: "passed" }, { status: "accepted" }] }), "passed");
  assert.equal(runOutcome({ status: "failed", results: [{ status: "passed" }, { status: "failed" }] }), "failed");
  // 已结束但还有没出结论的用例 → 仍算进行中，不能提前判通过
  assert.equal(runOutcome({ status: "passed", results: [{ status: "passed" }, { status: "running" }] }), "pending");
  // 没有逐条结果时回退到运行自身的状态
  assert.equal(runOutcome({ status: "passed", results: [] }), "passed");
  assert.equal(runOutcome({ status: "failed", results: [] }), "failed");
});

test("latestRunForVersion：只认指定设计版本，取最近一次", () => {
  const runs = [run({ runId: "a", designVersion: 1, startedAt: T0 }), run({ runId: "b", designVersion: 1, startedAt: T2 }), run({ runId: "c", designVersion: 2, startedAt: T2 })];
  assert.equal(latestRunForVersion(runs, 1).runId, "b");
  assert.equal(latestRunForVersion(runs, 2).runId, "c");
  assert.equal(latestRunForVersion(runs, 3), undefined);
  assert.equal(latestRunForVersion(undefined, 1), undefined);
});

// ── 阶段推导：六个阶段 ──────────────────────────────────────────────────────────

test("阶段：澄清——什么都没有", () => {
  const d = deriveStage({ requirement: req(), prototypes: [], tasks: [], runs: [] });
  assert.equal(d.stage, "clarify");
  assert.equal(d.attention, null);
});

test("阶段：设计——有原型帧但从没确认过", () => {
  const d = deriveStage({ requirement: req(), prototypes: [proto("p", T1)], tasks: [], runs: [] });
  assert.equal(d.stage, "design");
  assert.equal(d.attention, "confirm-design");
  assert.equal(d.evidence.dirtyPrototypeCount, 1);
});

test("阶段：设计——确认之后原型又被改过，回到设计并要求确认新版本", () => {
  const record = req({ designVersion: 1, designConfirmedAt: T1 });
  const untouched = deriveStage({ requirement: record, prototypes: [proto("p", T0)], tasks: [], runs: [] });
  assert.notEqual(untouched.stage, "design", "确认后没动过，不应回到设计");
  const edited = deriveStage({ requirement: record, prototypes: [proto("p", T2)], tasks: [doneTask("t")], runs: [] });
  assert.equal(edited.stage, "design");
  assert.match(edited.next, /v1/);
  assert.equal(edited.evidence.dirtyPrototypeCount, 1);
});

test("阶段：设计优先于开发——设计没定，任务全完工也不进验收", () => {
  const d = deriveStage({ requirement: req(), prototypes: [proto("p", T1)], tasks: [doneTask("t")], runs: [] });
  assert.equal(d.stage, "design");
});

test("阶段：开发——已确认设计，任务没全部完工", () => {
  const record = req({ designVersion: 1, designConfirmedAt: T1 });
  const d = deriveStage({ requirement: record, prototypes: [proto("p", T0)], tasks: [doneTask("t1"), task("t2")], runs: [] });
  assert.equal(d.stage, "develop");
  assert.equal(d.evidence.taskDone, 1);
  assert.equal(d.evidence.taskTotal, 2);
});

test("阶段：开发——不需要设计的需求（没有原型帧）直接有任务也是开发", () => {
  const d = deriveStage({ requirement: req(), prototypes: [], tasks: [task("t")], runs: [] });
  assert.equal(d.stage, "develop");
});

test("阶段：开发——已确认设计但还没建任务，提示可以直接开始开发", () => {
  const record = req({ designVersion: 1, designConfirmedAt: T1 });
  const d = deriveStage({ requirement: record, prototypes: [proto("p", T0)], tasks: [], runs: [] });
  assert.equal(d.stage, "develop");
  assert.match(d.next, /可以开始开发/);
});

test("阶段：验收——任务全部完工、还没有对当前版本的 E2E", () => {
  const record = req({ designVersion: 1, designConfirmedAt: T1 });
  const d = deriveStage({ requirement: record, prototypes: [proto("p", T0)], tasks: [doneTask("a"), doneTask("b")], runs: [] });
  assert.equal(d.stage, "accept");
  assert.equal(d.evidence.staleRun, false);
});

test("阶段：验收——只有旧设计版本的运行，要求对新版本重跑（不能拿旧结果充数）", () => {
  const record = req({ designVersion: 2, designConfirmedAt: T1 });
  const d = deriveStage({ requirement: record, prototypes: [proto("p", T0)], tasks: [doneTask("a")], runs: [run({ designVersion: 1, status: "passed" })] });
  assert.equal(d.stage, "accept");
  assert.equal(d.evidence.staleRun, true);
  assert.match(d.next, /重新运行/);
});

test("阶段：验收——E2E 运行中 / 运行出错", () => {
  const record = req({ designVersion: 1, designConfirmedAt: T1 });
  const base = { requirement: record, prototypes: [proto("p", T0)], tasks: [doneTask("a")] };
  assert.equal(deriveStage(Object.assign({}, base, { runs: [run({ status: "running", results: [] })] })).stage, "accept");
  const errored = deriveStage(Object.assign({}, base, { runs: [run({ status: "error" })] }));
  assert.equal(errored.stage, "accept");
  assert.match(errored.next, /出错/);
});

test("阶段：不符——最近一次 E2E 有失败，进「需要我处理」", () => {
  const record = req({ designVersion: 1, designConfirmedAt: T1 });
  const failedRun = run({ status: "failed", results: [{ status: "passed" }, { status: "failed" }] });
  const d = deriveStage({ requirement: record, prototypes: [proto("p", T0)], tasks: [doneTask("a")], runs: [failedRun] });
  assert.equal(d.stage, "mismatch");
  assert.equal(d.attention, "e2e-mismatch");
  assert.equal(d.evidence.needsHuman, false);
  assert.match(d.next, /1 项不符/);
});

test("阶段：不符——返工次数到达上限转人工，建议回到需求重评", () => {
  const record = req({ designVersion: 1, designConfirmedAt: T1, reworkCount: 3, reworkCap: 3 });
  const d = deriveStage({ requirement: record, prototypes: [proto("p", T0)], tasks: [doneTask("a")], runs: [run({ status: "failed", results: [{ status: "failed" }] })] });
  assert.equal(d.stage, "mismatch");
  assert.equal(d.attention, "rework-limit");
  assert.equal(d.evidence.needsHuman, true);
  assert.match(d.next, /重新评审/);
});

test("阶段：通过——最近一次 E2E 对当前设计版本全部通过", () => {
  const record = req({ designVersion: 1, designConfirmedAt: T1 });
  const d = deriveStage({ requirement: record, prototypes: [proto("p", T0)], tasks: [doneTask("a")], runs: [run({ results: [{ status: "passed" }, { status: "accepted" }] })] });
  assert.equal(d.stage, "passed");
  assert.equal(d.attention, null);
});

test("阶段：失败的运行被新一轮通过的运行取代", () => {
  const record = req({ designVersion: 1, designConfirmedAt: T1 });
  const runs = [run({ runId: "old", startedAt: T1, status: "failed", results: [{ status: "failed" }] }), run({ runId: "new", startedAt: T2, results: [{ status: "passed" }] })];
  assert.equal(deriveStage({ requirement: record, prototypes: [proto("p", T0)], tasks: [doneTask("a")], runs }).stage, "passed");
});

test("阶段：已删除的任务不计入完工统计", () => {
  const record = req({ designVersion: 1, designConfirmedAt: T1 });
  const d = deriveStage({ requirement: record, prototypes: [proto("p", T0)], tasks: [doneTask("a"), task("gone", { status: "deleted" })], runs: [] });
  assert.equal(d.evidence.taskTotal, 1);
  assert.equal(d.stage, "accept");
});

test("阶段：所有阶段值都在 REQ_STAGES 里，输入缺省 / 坏数据不炸", () => {
  assert.deepEqual(REQ_STAGES, ["clarify", "design", "develop", "accept", "mismatch", "passed"]);
  assert.equal(deriveStage({}).stage, "clarify");
  assert.equal(deriveStage({ requirement: req(), prototypes: [null, "x"], tasks: [null, 3], runs: [null] }).stage, "design");
});

// ── 视图与「未归类」迁移 ────────────────────────────────────────────────────────

test("requirementView：带推导阶段、中文标签、计数与证据", () => {
  const record = req({ designVersion: 1, designConfirmedAt: T1 });
  const view = requirementView(record, { prototypes: [proto("p", T0)], flows: [proto("f", T0)], tasks: [{ ...doneTask("a"), designVersion: 1 }, task("b", { designVersion: 1 })], runs: [] });
  assert.equal(view.stage, "develop");
  assert.equal(view.stageLabel, "开发");
  assert.equal(view.tone, "info");
  assert.deepEqual(view.counts, { prototypes: 1, flows: 1, tasks: 2, tasksDone: 1, runs: 0 });
  assert.deepEqual(view.taskIds, ["a", "b"]);
  assert.equal(view.virtual, false);
});

test("buildRequirementViews：任务与原型帧按 requirementId 归组", () => {
  const views = buildRequirementViews({
    projectId: "p1",
    requirements: [req({ reqId: "r1", title: "A" }), req({ reqId: "r2", title: "B" })],
    tasks: [task("t1", { requirementId: "r1" }), task("t2", { requirementId: "r2" }), task("t3", { requirementId: "r2" })],
    elements: [{ id: "e1", kind: "prototype", requirementId: "r1", updatedAt: T1 }, { id: "e2", kind: "group", data: { kind: "flow", requirementId: "r2" }, updatedAt: T1 }, { id: "e2:node", kind: "flow", data: { flowId: "main" }, updatedAt: T1 }],
    runs: []
  });
  assert.equal(views.length, 2, "没有孤儿数据就不出现「未归类」");
  const a = views.find((v) => v.reqId === "r1");
  const b = views.find((v) => v.reqId === "r2");
  assert.deepEqual(a.taskIds, ["t1"]);
  assert.deepEqual(a.prototypeIds, ["e1"]);
  assert.deepEqual(b.taskIds, ["t2", "t3"]);
  assert.deepEqual(b.flowIds, ["e2"]);
});

test("buildRequirementViews：老数据（没有 requirementId）并入虚拟「未归类」，且排在最后", () => {
  const views = buildRequirementViews({
    projectId: "p1",
    requirements: [req({ reqId: "r1", title: "A" })],
    tasks: [task("old1"), task("old2", { requirementId: "r-已被删的需求" }), task("t1", { requirementId: "r1" })],
    elements: [{ id: "oldproto", kind: "prototype", updatedAt: T0 }, { id: "note1", kind: "note" }, { id: "flow:old", kind: "group", data: { kind: "flow" }, updatedAt: T0 }, { id: "flow:old:s", kind: "flow", data: { flowId: "old" }, updatedAt: T0 }],
    runs: []
  });
  assert.equal(views.length, 2);
  const last = views[views.length - 1];
  assert.equal(last.reqId, UNASSIGNED_REQ_ID);
  assert.equal(last.virtual, true);
  assert.equal(last.title, "未归类");
  assert.deepEqual(last.taskIds.sort(), ["old1", "old2"]);
  assert.deepEqual(last.prototypeIds, ["oldproto"], "便签等非原型 / 流程图元素不进需求");
  assert.deepEqual(last.flowIds, ["flow:old"], "一张流程图按分组框算一张，不按节点数");
  assert.equal(last.stage, "develop", "未归类只按任务判断，不要求设计版本");
});

test("buildRequirementViews：未归类的任务全部完工不会冒出「验收 / 不符」，也不要求确认设计", () => {
  const views = buildRequirementViews({ projectId: "p1", requirements: [], tasks: [doneTask("a"), doneTask("b")], elements: [{ id: "p", kind: "prototype", updatedAt: T2 }], runs: [] });
  assert.equal(views.length, 1);
  assert.equal(views[0].virtual, true);
  assert.equal(views[0].stage, "passed");
  assert.equal(views[0].attention, null);
});

test("buildRequirementViews：只取本项目的需求；别的项目的记录与已删除任务不混入", () => {
  const views = buildRequirementViews({
    projectId: "p1",
    requirements: [req({ reqId: "mine" }), req({ reqId: "other", projectId: "p2" }), { notARecord: true }],
    tasks: [task("gone", { status: "deleted", requirementId: "mine" })],
    elements: [],
    runs: []
  });
  assert.deepEqual(views.map((v) => v.reqId), ["mine"]);
  assert.equal(views[0].counts.tasks, 0);
});

test("buildRequirementViews：运行只归属自己的需求；非数组输入不炸", () => {
  const record = req({ reqId: "r1", designVersion: 1, designConfirmedAt: T1 });
  const views = buildRequirementViews({
    projectId: "p1",
    requirements: [record],
    tasks: [task("t", { requirementId: "r1", designVersion: 1, report: { status: "done" } })],
    elements: [{ id: "p", kind: "prototype", requirementId: "r1", updatedAt: T0 }],
    runs: [run({ requirementId: "r1" }), run({ runId: "x", requirementId: "别人的", status: "failed", results: [{ status: "failed" }] })]
  });
  assert.equal(views[0].stage, "passed", "别的需求的失败运行不能把本需求拖成「不符」");
  assert.equal(views[0].counts.runs, 1);
  assert.deepEqual(buildRequirementViews({ projectId: "p1" }), []);
  assert.deepEqual(buildRequirementViews({ projectId: "p1", requirements: "x", tasks: 1, elements: {}, runs: null }), []);
});

test("requirementView：updatedAt 取记录、任务、原型帧里最新的一个", () => {
  const record = req({ updatedAt: T0 });
  const view = requirementView(record, { prototypes: [proto("p", T2)], flows: [], tasks: [task("t", { updatedAt: T1 })], runs: [] });
  assert.equal(view.updatedAt, T2);
});

// ── P2：确认设计版本 ───────────────────────────────────────────────────────────

import {
  designSnapshotHash, prototypesOfRequirement, buildDesignSnapshot, dirtyPrototypeIds,
  checkDesignConfirmable, applyDesignConfirmation, designVersionSummary, DESIGN_KEEP_SNAPSHOTS
} from "../lib/requirements.js";

const protoEl = (id, reqId, extra) => Object.assign({ id, kind: "prototype", x: 10, y: 20, updatedAt: new Date(T0).toISOString(), data: { requirementId: reqId, title: "导入页", width: "desktop", puck: { content: [{ type: "Heading", props: { text: id } }] } } }, extra || {});
const flowGroup = (flowId, reqId) => ({ id: "flow:" + flowId, kind: "group", data: { kind: "flow", flowId, title: "导入流程", requirementId: reqId } });
const flowNode = (flowId, key, text, shape) => ({ id: "flow:" + flowId + ":" + key, kind: "flow", parentId: "flow:" + flowId, x: 1, y: 2, data: { flowId, key, shape: shape || "step", text } });
const flowEdge = (flowId, from, to, label) => ({ id: "flow:" + flowId + ":e:" + from + ">" + to, kind: "edge", data: { flowId, fromKey: from, toKey: to, label: label || "" } });

test("buildDesignSnapshot：只取本需求的原型帧与流程图内容，不带坐标 / 时间；节点连线排序稳定", () => {
  const elements = [
    protoEl("proto:a", "r1"), protoEl("proto:other", "r2"), protoEl("proto:orphan", ""),
    flowGroup("main", "r1"), flowNode("main", "b", "第二步"), flowNode("main", "a", "第一步", "start"), flowEdge("main", "a", "b", "是"),
    flowGroup("x", "r2"), flowNode("x", "z", "别人的"),
    { id: "note1", kind: "note", data: {} }
  ];
  const snap = buildDesignSnapshot(elements, "r1");
  assert.deepEqual(Object.keys(snap.prototypes), ["proto:a"]);
  assert.deepEqual(Object.keys(snap.prototypes["proto:a"]).sort(), ["puck", "title", "width"], "不带 x / y / updatedAt / 来源");
  assert.deepEqual(Object.keys(snap.flows), ["flow:main"]);
  assert.deepEqual(snap.flows["flow:main"].nodes.map((n) => n.key), ["a", "b"], "节点按 key 排序，和画布上的创建顺序无关");
  assert.deepEqual(snap.flows["flow:main"].edges, [{ from: "a", to: "b", label: "是" }]);
  assert.deepEqual(buildDesignSnapshot(null, "r1"), { prototypes: {}, flows: {}, artboards: {}, components: {} });
});

test("designSnapshotHash：内容相同哈希相同（键序、位置无关），内容变了哈希就变", () => {
  const a = buildDesignSnapshot([protoEl("proto:a", "r1")], "r1");
  const moved = buildDesignSnapshot([protoEl("proto:a", "r1", { x: 999, y: 888, updatedAt: new Date(T2).toISOString() })], "r1");
  assert.equal(designSnapshotHash(a), designSnapshotHash(moved), "挪个位置不算新设计");
  assert.equal(designSnapshotHash({ b: 1, a: { d: 2, c: 3 } }), designSnapshotHash({ a: { c: 3, d: 2 }, b: 1 }), "键序无关");
  const edited = protoEl("proto:a", "r1");
  edited.data.puck = { content: [{ type: "Heading", props: { text: "改了" } }] };
  assert.notEqual(designSnapshotHash(a), designSnapshotHash(buildDesignSnapshot([edited], "r1")));
  assert.match(designSnapshotHash(a), /^[0-9a-f]{16}$/);
});

test("checkDesignConfirmable：没有原型不能确认；首次可确认；确认后没改动不必重确认；改动后可再确认", () => {
  const protos = [{ id: "p", updatedAt: T0 }];
  assert.match(checkDesignConfirmable(req(), []), /没有原型帧/);
  assert.equal(checkDesignConfirmable(req(), protos), undefined);
  const confirmed = req({ designVersion: 1, designConfirmedAt: T1 });
  assert.match(checkDesignConfirmable(confirmed, protos), /v1 以来设计没有改动/);
  assert.equal(checkDesignConfirmable(confirmed, [{ id: "p", updatedAt: T2 }]), undefined);
  assert.deepEqual(dirtyPrototypeIds(confirmed, [{ id: "old", updatedAt: T0 }, { id: "new", updatedAt: T2 }]), ["new"]);
  assert.deepEqual(dirtyPrototypeIds(req(), [{ id: "p", updatedAt: T0 }]), ["p"], "从没确认过：全部算待确认");
  assert.deepEqual(dirtyPrototypeIds(req(), [null]), [undefined], "坏数据不炸");
});

test("applyDesignConfirmation：版本 +1、revision +1、写快照与元数据；不改入参；备注截断", () => {
  const before = req();
  const snap = buildDesignSnapshot([protoEl("proto:a", "r1")], "r1");
  const frozen = JSON.stringify(before);
  const after = applyDesignConfirmation(before, snap, { now: T1, note: "  " + "备".repeat(300) });
  assert.equal(JSON.stringify(before), frozen, "纯函数：入参不变");
  assert.equal(after.designVersion, 1);
  assert.equal(after.designConfirmedAt, T1);
  assert.equal(after.revision, before.revision + 1);
  assert.equal(after.designVersions.length, 1);
  assert.equal(after.designVersions[0].by, "user");
  assert.equal(after.designVersions[0].prototypeCount, 1);
  assert.equal(after.designVersions[0].note.length, 200);
  assert.deepEqual(after.designVersions[0].snapshot, snap);
  const second = applyDesignConfirmation(after, snap, { now: T2, by: "alice" });
  assert.equal(second.designVersion, 2);
  assert.equal(second.designVersions[1].by, "alice");
});

test("applyDesignConfirmation：只保留最近几个版本的快照内容，更早的只留元数据", () => {
  let record = req();
  const snap = buildDesignSnapshot([protoEl("proto:a", "r1")], "r1");
  for (let i = 1; i <= DESIGN_KEEP_SNAPSHOTS + 2; i += 1) record = applyDesignConfirmation(record, snap, { now: T0 + i });
  const summary = designVersionSummary(record);
  assert.equal(summary.length, DESIGN_KEEP_SNAPSHOTS + 2);
  assert.deepEqual(summary.filter((row) => !row.hasSnapshot).map((row) => row.v), [1, 2], "最早两个版本的快照被丢，元数据留着");
  assert.equal(summary[summary.length - 1].hasSnapshot, true);
  assert.equal("snapshot" in summary[0], false, "摘要不带快照内容");
  assert.equal(record.designVersions[0].snapshot, null);
  assert.ok(record.designVersions[0].hash, "哈希还在，能判断版本之间有没有区别");
});

test("确认设计与阶段联动：确认后设计阶段结束；确认后原型再被改动，阶段回到设计并提示确认新版本", () => {
  const snap = buildDesignSnapshot([protoEl("proto:a", "r1")], "r1");
  const confirmed = applyDesignConfirmation(req(), snap, { now: T1 });
  const quiet = deriveStage({ requirement: confirmed, prototypes: [proto("proto:a", T0)], tasks: [task("t")], runs: [] });
  assert.equal(quiet.stage, "develop");
  const edited = deriveStage({ requirement: confirmed, prototypes: [proto("proto:a", T2)], tasks: [doneTask("t")], runs: [] });
  assert.equal(edited.stage, "design");
  assert.match(edited.next, /v1/);
  const reconfirmed = applyDesignConfirmation(confirmed, snap, { now: T2 + 1000 });
  assert.equal(deriveStage({ requirement: reconfirmed, prototypes: [proto("proto:a", T2)], tasks: [doneTask("t")], runs: [] }).stage, "accept", "重新确认后回到验收");
});
// ── 需求负责人（ownerSessionId）：纯函数 ───────────────────────────────────────
import { cleanRequirementInput as cleanOwnerInput, newRequirementRecord as newOwnerRecord, normalizeRequirement as normalizeOwnerReq, requirementView as ownerView, pickRequirementRecipient } from "../lib/requirements.js";

test("ownerSessionId：建 / 改时清洗（去空白、允许空串表示清除、类型与长度校验）；不给就不出现在结果里", () => {
  assert.equal(cleanOwnerInput({ title: "A" }).value.ownerSessionId, undefined, "没给就不出现，PATCH 时不会误清");
  assert.equal(cleanOwnerInput({ title: "A", ownerSessionId: "  s1  " }).value.ownerSessionId, "s1");
  assert.equal(cleanOwnerInput({ ownerSessionId: "" }, { partial: true }).value.ownerSessionId, "", "空串 = 清除负责人");
  assert.equal(cleanOwnerInput({ ownerSessionId: "   " }, { partial: true }).value.ownerSessionId, "", "全空白也是清除");
  assert.match(cleanOwnerInput({ title: "A", ownerSessionId: 5 }).error, /ownerSessionId must be a string/);
  assert.match(cleanOwnerInput({ title: "A", ownerSessionId: "x".repeat(129) }).error, /ownerSessionId exceeds 128/);
  assert.equal(cleanOwnerInput({ title: "A", ownerSessionId: "x".repeat(128) }).value.ownerSessionId.length, 128, "128 恰好允许");
  assert.equal(cleanOwnerInput({ ownerSessionId: null }, { partial: true }).error, "ownerSessionId must be a string", "null 不是清除，要显式给空串");
});

test("ownerSessionId：新建记录带上；旧记录（没有这个字段）读出来是空串；坏类型回空串；视图暴露", () => {
  const made = newOwnerRecord({ reqId: "r1", projectId: "p1", input: { title: "T", ownerSessionId: "s9" }, now: 1 });
  assert.equal(made.ownerSessionId, "s9");
  assert.equal(newOwnerRecord({ reqId: "r1", projectId: "p1", input: { title: "T" }, now: 1 }).ownerSessionId, "", "默认没有负责人");
  assert.equal(normalizeOwnerReq({ reqId: "r1", projectId: "p1", title: "T" }).ownerSessionId, "", "旧数据兼容");
  assert.equal(normalizeOwnerReq({ reqId: "r1", projectId: "p1", title: "T", ownerSessionId: 7 }).ownerSessionId, "");
  assert.equal(normalizeOwnerReq(made).ownerSessionId, "s9");
  const view = ownerView(normalizeOwnerReq(made), { tasks: [], prototypes: [], flows: [], runs: [] });
  assert.equal(view.ownerSessionId, "s9");
  assert.equal(ownerView(normalizeOwnerReq({ reqId: "unassigned", projectId: "p1", title: "未归类" }), {}, { virtual: true }).ownerSessionId, "", "虚拟需求没有负责人");
});

test("pickRequirementRecipient：负责人（仍是成员）> Composer > 主对话；负责人不是成员就跳过；返回来源便于展示", () => {
  const project = { mainSessionId: "main", members: [{ sessionId: "main" }, { sessionId: "owner" }, { sessionId: "composer" }] };
  const req = (over) => Object.assign({ ownerSessionId: "", composerSessionId: "" }, over || {});
  assert.deepEqual(pickRequirementRecipient(req({ ownerSessionId: "owner", composerSessionId: "composer" }), project), { sessionId: "owner", role: "owner" });
  assert.deepEqual(pickRequirementRecipient(req({ composerSessionId: "composer" }), project), { sessionId: "composer", role: "composer" });
  assert.deepEqual(pickRequirementRecipient(req(), project), { sessionId: "main", role: "main" });
  assert.deepEqual(pickRequirementRecipient(req({ ownerSessionId: "gone", composerSessionId: "composer" }), project), { sessionId: "composer", role: "composer" }, "负责人已不在项目里：不发给悬空的人");
  assert.deepEqual(pickRequirementRecipient(req({ ownerSessionId: "owner" }), { mainSessionId: "main", members: [] }), { sessionId: "main", role: "main" }, "成员表为空也不炸");
  assert.deepEqual(pickRequirementRecipient(null, project), { sessionId: "main", role: "main" });
  assert.deepEqual(pickRequirementRecipient(req({ ownerSessionId: "owner" }), null), { sessionId: "", role: "none" }, "没有项目就没有收件人");
});

// ── 组件工坊（设计方案 §11）：画板纳入快照 / 脏判定 / 确认设计 ──────────────

test("P3 §11：快照收画板（标题/宽度/源码哈希/跳转关系/用到的组件），**不收源码全文**", async () => {
	const { buildDesignSnapshot, artboardsOfRequirement } = await import("../lib/requirements.js");
	const elements = [
		{ id: "board:a", kind: "artboard", updatedAt: "2026-11-24T01:00:00Z", data: { artboardId: "a", title: "导入页", width: "mobile", sourceHash: "h1", links: ["b", "c"], uses: ["StatCard"], requirementId: "r1" } },
		{ id: "board:b", kind: "artboard", updatedAt: "2026-11-24T01:00:00Z", data: { artboardId: "b", title: "别的需求的", width: "desktop", sourceHash: "h2", requirementId: "r2" } },
		{ id: "proto:p", kind: "prototype", updatedAt: "2026-11-24T01:00:00Z", data: { title: "原型", width: "desktop", puck: { content: [{ type: "project:ApprovalTimeline", props: {} }] }, requirementId: "r1" } }
	];
	assert.deepEqual(artboardsOfRequirement(elements, "r1").map((el) => el.id), ["board:a"], "只收本需求的画板");
	const snapshot = buildDesignSnapshot(elements, "r1");
	assert.deepEqual(snapshot.artboards["board:a"], { title: "导入页", width: "mobile", sourceHash: "h1", links: ["b", "c"], uses: ["StatCard"] });
	assert.equal(snapshot.artboards["board:b"], undefined, "别的需求的画板不进快照");
	assert.equal("source" in snapshot.artboards["board:a"], false, "快照不存源码全文（只存哈希）");
	// 原型帧通过 Puck 的 project:* 用到的组件也要收（§10）
	assert.ok("ApprovalTimeline" in snapshot.components, "原型里用到的项目组件要进 components");
	assert.ok("StatCard" in snapshot.components, "画板用到的组件要进 components");
});

test("P3 §11：组件改了 → 用到它的画板变脏，并且能说清「因组件 X 改动」", async () => {
	const { dirtyDesignItems, dirtyDesignReasonText } = await import("../lib/requirements.js");
	const requirement = { designVersion: 1, designConfirmedAt: "2026-11-24T02:00:00Z" };
	const items = [
		// 画板自己没动，但它用的 StatCard 在确认之后被改了
		{ id: "board:a", kind: "artboard", updatedAt: "2026-11-24T01:00:00Z", byComponent: { StatCard: "2026-11-24T03:00:00Z" } },
		// 画板自己动过
		{ id: "board:b", kind: "artboard", updatedAt: "2026-11-24T03:30:00Z" },
		// 什么都没动
		{ id: "board:c", kind: "artboard", updatedAt: "2026-11-24T01:00:00Z", byComponent: { StatCard: "2026-11-24T01:30:00Z" } }
	];
	const dirty = dirtyDesignItems(requirement, items);
	assert.deepEqual(dirty.map((row) => [row.id, row.reason, row.cause || ""]), [
		["board:a", "component", "StatCard"],
		["board:b", "self", ""]
	]);
	assert.match(dirtyDesignReasonText(dirty), /因组件 StatCard 改动/);
	assert.equal(dirtyDesignItems(requirement, []).length, 0);

	// 从没确认过：全部算脏（designVersion=0）
	const fresh = dirtyDesignItems({ designVersion: 0 }, [{ id: "board:a", kind: "artboard", updatedAt: "2026-11-24T01:00:00Z" }]);
	assert.deepEqual(fresh.map((row) => row.id), ["board:a"]);
});

test("P3 §11：没有原型帧但有画板也能确认；确认后只有组件改动也要重新确认", async () => {
	const { checkDesignConfirmable } = await import("../lib/requirements.js");
	// 只有画板、没有原型帧 → 可以确认（原来会报「没有原型帧」）
	assert.equal(checkDesignConfirmable({}, [], [{ id: "board:a", kind: "artboard", updatedAt: "2026-11-24T01:00:00Z" }]), undefined);
	// 什么都没有 → 不能确认
	assert.match(checkDesignConfirmable({}, []), /还没有原型帧或画板/);
	// 确认过、画板没动、但组件动了 → 要重新确认
	const confirmed = { designVersion: 1, designConfirmedAt: "2026-11-24T02:00:00Z" };
	const dirty = [{ id: "board:a", kind: "artboard", updatedAt: "2026-11-24T01:00:00Z", byComponent: { StatCard: "2026-11-24T03:00:00Z" } }];
	assert.equal(checkDesignConfirmable(confirmed, [], dirty), undefined, "组件改了要能再确认");
	const clean = [{ id: "board:a", kind: "artboard", updatedAt: "2026-11-24T01:00:00Z", byComponent: { StatCard: "2026-11-24T01:30:00Z" } }];
	assert.match(checkDesignConfirmable(confirmed, [], clean), /不需要重新确认/);
});

// ── P3 审计回归：只有画板的需求也要进「设计」；内容没变不算脏 ────────────────

test("P3 审计 B3：只有画板、没有任何原型帧的需求，也要能进「设计」并提示确认", async () => {
	const { deriveStage } = await import("../lib/requirements.js");
	// 从没确认过、只有画板 → design（原来会落到 clarify，提示人「再画原型」，但它已经有画板了）
	const fresh = deriveStage({ requirement: { designVersion: 0 }, prototypes: [], tasks: [], runs: [], designItems: [{ id: "board:a", kind: "artboard", updatedAt: "2026-11-24T01:00:00Z" }] });
	assert.equal(fresh.stage, "design");
	assert.equal(fresh.attention, "confirm-design");
	// 确认过、只有画板、组件改了 → 也回 design（P3 验收第一条就在这个形态上）
	const confirmed = { designVersion: 1, designConfirmedAt: "2026-11-24T02:00:00Z", designComponentHashes: { StatCard: "h1" } };
	const dirty = deriveStage({
		requirement: confirmed,
		prototypes: [],
		tasks: [{ status: "done" }],
		runs: [],
		designItems: [{ id: "board:a", kind: "artboard", updatedAt: "2026-11-24T01:00:00Z", byComponent: { StatCard: { updatedAt: "2026-11-24T03:00:00Z", sourceHash: "h2" } } }]
	});
	assert.equal(dirty.stage, "design", "只有画板的需求也要回设计");
	assert.equal(dirty.attention, "confirm-design");
	assert.match(dirty.next, /因组件 StatCard 改动/);
});

test("P3 审计 B2：组件内容没变（只是被重写过）不算脏；内容变了才算", async () => {
	const { dirtyDesignItems, deriveStage } = await import("../lib/requirements.js");
	const confirmed = { designVersion: 1, designConfirmedAt: "2026-11-24T02:00:00Z", designComponentHashes: { StatCard: "h1" } };
	// updatedAt 很新（人点了保存），但 sourceHash 没变 → 不该脏
	const rewritten = [{ id: "board:a", kind: "artboard", updatedAt: "2026-11-24T01:00:00Z", byComponent: { StatCard: { updatedAt: "2026-11-24T09:00:00Z", sourceHash: "h1" } } }];
	assert.deepEqual(dirtyDesignItems(confirmed, rewritten), [], "内容没变不该判脏");
	// 内容变了 → 脏
	const changed = [{ id: "board:a", kind: "artboard", updatedAt: "2026-11-24T01:00:00Z", byComponent: { StatCard: { updatedAt: "2026-11-24T09:00:00Z", sourceHash: "h9" } } }];
	assert.equal(dirtyDesignItems(confirmed, changed).length, 1);
	// 没有快照哈希（老数据）→ 退回按时间比，行为不变
	const legacy = [{ id: "board:a", kind: "artboard", updatedAt: "2026-11-24T01:00:00Z", byComponent: { StatCard: "2026-11-24T09:00:00Z" } }];
	assert.equal(dirtyDesignItems({ designVersion: 1, designConfirmedAt: "2026-11-24T02:00:00Z" }, legacy).length, 1, "老数据仍按时间判");
});

test("P3 真机抓到：normalizeRequirement 必须保留 designComponentHashes（否则脏判定只能按时间比）", async () => {
	const { normalizeRequirement, buildRequirementViews } = await import("../lib/requirements.js");
	const raw = { reqId: "r1", projectId: "p1", designVersion: 1, designConfirmedAt: 1000, designComponentHashes: { CardA: "h-old" } };
	const norm = normalizeRequirement(raw);
	assert.deepEqual(norm.designComponentHashes, { CardA: "h-old" }, "确认时记下的哈希不能被规范化丢掉");
	// 端到端：内容变了 → 需求回「设计」（这正是 P3 验收第一条）
	const views = buildRequirementViews({
		projectId: "p1",
		requirements: [raw],
		tasks: [{ taskId: "t1", projectId: "p1", requirementId: "r1", status: "completed" }],
		elements: [{ id: "board:b", kind: "artboard", updatedAt: 500, data: { artboardId: "b", title: "画板", uses: ["CardA"], requirementId: "r1" } }],
		runs: [],
		componentHashes: { CardA: "h-new" }
	});
	const view = views.find((row) => row.reqId === "r1");
	assert.equal(view.stage, "design", "组件内容变了，需求要回设计");
	assert.match(String(view.evidence.dirtyReason || ""), /因组件 CardA 改动/);
});
