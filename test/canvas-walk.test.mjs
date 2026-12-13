import test from "node:test";
import assert from "node:assert/strict";
import { loadPlugin } from "./harness.mjs";
import { completeReview } from "../lib/visual-review.js";

const { wbWalkCanvas, wbWalkScreens, wbWalkFilter, wbWalkViewport } = loadPlugin().plugin.__test;
const t = key => key;

test("按需求聚合，不改变原布局；步骤、文档、待处理标注都能搜，验收异常不误标到单张设计", () => {
	const items = [
		{ id: "req:r1", kind: "requirement" },
		{ id: "board:a", kind: "artboard", x: 300, data: { title: "输入", requirementId: "r1" } },
		{ id: "note:b", kind: "note", data: { draftKind: "technical", markdown: "支持 OAuth", requirementId: "r2" } },
		{ id: "flow:f", kind: "flowgroup" },
		{ id: "step:1", kind: "flowstep" },
		{ id: "board:c", kind: "artboard", data: { title: "保存", requirementId: "r1" } }
	];
	const before = structuredClone(items);
	const entries = wbWalkCanvas(items, items, [
		{ reqId: "r1", title: "登录", stage: "mismatch" },
		{ reqId: "r2", title: "注册", stage: "passed" }
	], [{ groupId: "flow:f", group: { requirementId: "r1" }, nodes: [{ data: { text: "验证身份" } }] }], [
		{ target: "board:a", body: "增加留白" }, { target: "board:c", body: "左移" },
		{ target: "board:a", status: "resolved", body: "旧批注" }
	], t);
	const ids = (query, filter) => wbWalkFilter(entries, query, filter).map(row => row.id);
	assert.deepEqual(ids("登录", "marked"), ["board:a", "board:c"]);
	assert.deepEqual(ids("留白"), ["board:a"]);
	assert.deepEqual(ids("旧批注"), []);
	assert.deepEqual(ids("oauth", "done"), ["note:b"]);
	assert.deepEqual(ids("验证身份"), ["flow:f"]);
	assert.deepEqual(ids("", "failed"), ["req:r1"]);
	assert.deepEqual(items, before);
});

test("逐屏结果按帧分开，参考图和视频不重复列入，保留无截图用例和人工批注", () => {
	const entries = wbWalkScreens({ results: [
		{ caseId: "c1", status: "failed", functionalStatus: "passed", title: "提交",
			shots: ["a.png", "b.png", "base.png", "c.png", "flow.webm"],
			visual: { referenceShot: "base.png", status: "failed", frames: [
				{ shot: "a.png", state: "填写", status: "passed" },
				{ shot: "b.png", state: "弹窗", status: "failed", findings: [{ actual: "遮挡", expected: "完整" }] }
			] } },
		{ caseId: "c2", status: "pending", title: "等待回报" }
	], annotations: [{ caseId: "c1", shot: "c.png", expected: "文案" }] }, t);
	assert.equal(entries.length, 4);
	assert.deepEqual(wbWalkFilter(entries, "提交", "done").map(e => e.shot), ["a.png"]);
	assert.deepEqual(wbWalkFilter(entries, "遮挡", "failed").map(e => e.shot), ["b.png"]);
	assert.deepEqual(wbWalkFilter(entries, "文案", "marked").map(e => e.shot), ["c.png"]);
	assert.equal(wbWalkFilter(entries, "", "pending")[0].row.caseId, "c2");
});

test("根据实际尺寸居中，避开目录和底栏，窄屏长页不裁顶", () => {
	const node = { position: { x: -220, y: 1100 }, measured: { width: 940, height: 3600 } };
	for (const [width, left] of [[1280, 280], [390, 0]]) {
		const view = wbWalkViewport(node, width, 760, left, 16, 96);
		assert.equal(view.x + (node.position.x + 470) * view.zoom, (width + left) / 2);
		assert.ok(view.y + node.position.y * view.zoom >= 16);
		assert.ok(view.y + (node.position.y + 3600) * view.zoom <= 664);
	}
	assert.equal(wbWalkViewport({ position: node.position }, 390, 740, 0, 16, 70), null);
});

test("历史对照只引用同需求、同版本、同用例、同状态与视口的唯一截图", () => {
	const base = { projectId: "p", requirementId: "r", designVersion: 2, cases: [{ caseId: "old", title: "确认", checkIds: ["one"] }] };
	const frame = { viewport: "390", state: "提交", status: "passed", shot: "old.png" };
	function compare(overrides, frames = [frame]) {
		const history = [{ ...base, runId: "prior", startedAt: 1, finishedAt: 2, ...overrides,
			results: [{ caseId: "old", visual: { status: "passed", findings: [], frames } }] }];
		const run = { ...base, cases: [{ ...base.cases[0], caseId: "new" }], startedAt: 3, annotations: [],
			results: [{ caseId: "new", functionalStatus: "passed", visual: { status: "running", attempt: "a" } }] };
		const result = { attempt: "a", status: "passed", findings: [], frames: frames.map(() => ({ ...frame, shot: "new.png" })) };
		completeReview(run, "new", result, history, 5);
		return result.frames[0].previous;
	}
	assert.deepEqual(compare({}), { runId: "prior", shot: "old.png" });
	for (const mismatch of [{ projectId: "q" }, { requirementId: "other" }, { designVersion: 1 }, { startedAt: 4 },
		{ cases: [{ ...base.cases[0], checkIds: ["another"] }] }, { cases: [...base.cases, ...base.cases] }]) {
		assert.equal(compare(mismatch), undefined);
	}
	assert.equal(compare({}, [{ ...frame, viewport: "1440" }]), undefined);
	assert.equal(compare({}, [{ ...frame, state: "其他" }]), undefined);
	assert.equal(compare({}, [frame, frame]), undefined);
});
