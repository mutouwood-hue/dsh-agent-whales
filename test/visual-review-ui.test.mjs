import { test } from "node:test";
import assert from "node:assert/strict";
import { createMount, installDocumentStub, loadPlugin } from "./harness.mjs";

function find(tree, condition) {
	const matches = [];
	function walk(node) {
		if (Array.isArray(node)) return node.forEach(walk);
		if (!node?.props) return;
		if (condition(node)) matches.push(node);
		walk(node.props.children);
	}
	walk(tree);
	return matches;
}
function copy(node) {
	if (Array.isArray(node)) return node.map(copy).join("");
	if (["number", "string"].includes(typeof node)) return String(node);
	return node?.props ? copy(node.props.children) : "";
}
const tag = (tree, type) => find(tree, node => node.type === type);
const button = (tree, label) => tag(tree, "button").find(node => copy(node).includes(label));
const visual = {
	status: "failed", trend: "regressed", summary: "确认按钮被遮挡", reviewerSessionId: "review-1",
	frames: [
		{ state: "打开弹窗", viewport: "390×844", shot: "a 1.png", referenceShot: "base.png", status: "failed", findings: [
			{ actual: "按钮在底栏下方", expected: "完整显示", severity: "error", rect: { x: .1, y: .35, w: .3, h: .25 } },
			{ actual: "行间距偏紧", expected: "适当增大", severity: "suggestion" }
		] },
		{ state: "确认后", viewport: "1280×720", shot: "desktop.png", status: "passed", summary: "已完成提交", findings: [] }
	]
};
let harness;
function fixture(overrides = {}, props = {}) {
	const { mount, shim } = (harness ??= createMount());
	installDocumentStub();
	const calls = [], messages = [];
	const { plugin } = loadPlugin({ react: shim, fetch(url, init) {
		if (["POST", "PUT"].includes(init?.method)) calls.push([url, JSON.parse(init.body)]);
		return { code: 200, data: {} };
	} });
	const api = plugin.__test;
	const t = (key, values) => (api.WB_TEXT.zh[key] || key).replace(/\{(\w+)\}/g, (_, name) => values?.[name] ?? "");
	const run = {
		runId: "run-a", status: "failed", driver: "tabbit-cli", designVersion: 1,
		results: [{ caseId: "c1", title: "确认", status: "failed", functionalStatus: "passed", shots: ["a 1.png", "base.png", "desktop.png"], visual }],
		annotations: [{ annId: "a1", by: "ai", shot: "a 1.png", caseId: "c1", rect: visual.frames[0].findings[0].rect, expected: "完整显示" }],
		...overrides
	};
	const view = mount(api.WbReqRunCard, { run, t, projectId: "p1", reqId: "r1", canReflow: true, onNote: m => messages.push(m), ...props });
	return { view, calls, messages, api };
}

test("视觉验收与功能分列，按状态和视口切换对照图，点击问题聚焦，不重复叠加 AI 框", () => {
	const { view } = fixture();
	assert.match(copy(view.tree), /功能 · 通过.*视觉验收 · 不符.*出现回归.*review-1/);
	assert.match(copy(view.tree), /AI · 建议/);
	assert.deepEqual(tag(view.tree, "img").map(n => n.props.src), ["base.png", "a%201.png"].map(name => "/agent-whales/api/projects/p1/e2e/run-a/files/" + name));
	const boxes = () => find(view.tree, node => node.props.className === "daw-wb-shot-box");
	assert.equal(boxes().length, 1);
	assert.equal(boxes()[0].props["data-by"], "ai");
	assert.equal(boxes()[0].props.style.top, "35%");
	button(view.tree, "按钮在底栏下方").props.onClick();
	view.rerender();
	assert.equal(boxes()[0].props["data-focused"], "true");
	button(view.tree, "确认后 · 1280×720").props.onClick();
	view.rerender();
	assert.match(copy(view.tree), /已完成提交.*未提供参考图/);
	assert.deepEqual(tag(view.tree, "img").map(n => n.props.alt), ["desktop.png"]);
	assert.equal(boxes().length, 0);
});
test("复核只发当前用例，历史、已接受、已回流不能再触发", async () => {
	const { view, calls } = fixture();
	await button(view.tree, "重新复核").props.onClick();
	assert.deepEqual(calls, [["/agent-whales/api/projects/p1/e2e/run-a/visual/c1", {}]]);
	assert.equal(button(fixture({}, { historical: true }).view.tree, "重新复核"), undefined);
	for (const change of [{ status: "accepted" }, { reflowed: true }]) {
		const card = fixture({ results: [{ caseId: "a", status: "failed", visual, ...change }] });
		assert.equal(button(card.view.tree, "重新复核"), undefined);
	}
});
test("只回流勾选的失败用例，排除环境问题和已回流用例", async () => {
	const { view, calls } = fixture({ results: [{}, {}, { diagnosis: { kind: "env" } }, { reflowed: true }, {}]
		.map((fields, index) => ({ caseId: "c" + index, status: "failed", ...fields })) });
	const boxes = () => tag(view.tree, "input").filter(node => node.props.type === "checkbox");
	assert.equal(boxes().length, 3);
	for (const index of [0, 2]) { boxes()[index].props.onChange({ target: { checked: true } }); view.rerender(); }
	await button(view.tree, "回流选中用例（2）").props.onClick();
	view.rerender();
	assert.deepEqual(calls, [["/agent-whales/api/projects/p1/e2e/run-a/reflow", { caseIds: ["c0", "c4"] }]]);
	assert.equal(button(view.tree, "回流选中用例"), undefined);
});
test("无截图、无改善、待人工判断均有提示，未上传截图不提供空重试", () => {
	const { view } = fixture({ results: [{ caseId: "c1", status: "error", visual: { status: "uncertain", stalled: true, trend: "unchanged" } }] });
	assert.match(copy(view.tree), /待人工判断.*与上轮一致.*连续复核未见改善.*缺少实际截图/);
	assert.equal(button(view.tree, "重新复核"), undefined);
});
test("视觉自动回流默认关闭，配置补丁仅包含改动，不需要额外模型设置", () => {
	const { api } = fixture();
	const draft = api.wbE2eConfigDraft({ driver: "manual" });
	assert.equal(Boolean(draft.visualAutoReflow), false);
	const enabled = { ...draft, visualAutoReflow: true };
	assert.deepEqual(api.wbE2eConfigPatch(draft, enabled).patch, { visualAutoReflow: true });
	assert.equal(api.wbE2eConfigDraft(enabled).visualAutoReflow, true);
	assert.deepEqual(api.wbE2eConfigPatch(enabled, { ...draft, visualAutoReflow: false }).patch, { visualAutoReflow: false });
});

function manualCase(shots) {
	return fixture({ driver: "manual", status: "running", annotations: [],
		cases: [{ caseId: "c1", visual: { assertions: ["不能遮挡按钮"], viewport: "mobile+desktop", state: "弹窗打开" } }],
		results: [{ caseId: "c1", title: "弹窗", status: "pending", shots }] });
}
test("手动验收在提交功能结果前明示截图用途，可选择仅人工；无图不提交空复核", async () => {
	const { view, calls } = manualCase([]);
	assert.match(copy(view.tree), /不能遮挡按钮.*脱敏截图.*缺少实际截图/);
	assert.equal(button(view.tree, "标通过").props.disabled, true);
	const toggle = tag(view.tree, "input").find(n => n.props.type === "checkbox");
	assert.equal(toggle.props.checked, true);
	toggle.props.onChange({ target: { checked: false } });
	view.rerender();
	assert.equal(button(view.tree, "标通过").props.disabled, false);
	await button(view.tree, "标通过").props.onClick();
	assert.deepEqual(calls[0], ["/agent-whales/api/projects/p1/e2e/run-a/results/c1", { status: "passed", note: "" }]);
});
test("手动复核逐图填写状态和视口，按证据顺序提交，排除录屏", async () => {
	const { view, calls } = manualCase(["mobile.png", "movie.webm", "desktop.png"]);
	for (const [name, viewport] of [["mobile.png", "mobile"], ["desktop.png", "desktop"]]) {
		const field = tag(view.tree, "input").find(n => n.props["aria-label"]?.startsWith(name + " · 视口"));
		field.props.onChange({ target: { value: viewport } });
		view.rerender();
	}
	await button(view.tree, "标通过").props.onClick();
	assert.deepEqual(calls[0][1], { status: "passed", note: "", review: true, frames: [
		{ state: "弹窗打开", viewport: "mobile" }, { state: "弹窗打开", viewport: "desktop" }
	] });
});
test("后台复核中不允许改判；超时提供恢复入口，旧版不重复复核", () => {
	const review = (elapsed, historical) => fixture({ results: [{ caseId: "c1", status: "error", visual: {
		status: "running", frames: [{ shot: "a.png" }], startedAt: Date.now() - elapsed
	} }] }, { historical }).view.tree;
	const current = review(1000, false);
	assert.equal(button(current, "标为可接受"), undefined);
	assert.equal(button(current, "重新复核"), undefined);
	assert.ok(button(review(310000, false), "重新复核"));
	assert.equal(button(review(310000, true), "重新复核"), undefined);
});
test("E2E 配置面板打开自动回流，只向现有项目配置提交布尔开关", async () => {
	const { mount, shim } = (harness ??= createMount());
	const writes = [];
	const { plugin } = loadPlugin({ react: shim, fetch(url, init) {
		if (init?.method === "PUT") writes.push([url, JSON.parse(init.body)]);
		return { code: 200, data: { project: { members: [], e2eConfig: { driver: "manual" } } } };
	} });
	const api = plugin.__test;
	await api.wbCache.read("/projects/p1");
	const view = mount(api.WbE2eConfigPanel, { t: k => "[" + k + "]", projectId: "p1" });
	button(view.tree, "req.cfg.edit").props.onClick();
	view.rerender();
	const toggle = tag(view.tree, "input").find(n => n.props.type === "checkbox");
	assert.equal(toggle.props.checked, false);
	toggle.props.onChange({ target: { checked: true } });
	view.rerender();
	button(view.tree, "req.cfg.save").props.onClick();
	await view.settle();
	assert.deepEqual(writes, [["/agent-whales/api/projects/p1/e2e-config", { visualAutoReflow: true }]]);
});

test("分组先展示待判断项，按任务批量回流排除环境和存疑项，展开后能只选一条", async () => {
	const triage = {
		tasks: [{ taskId: "t1", subject: "弹窗", owner: "前端", revision: 3 }, { taskId: "t2", subject: "表单", owner: "后端", revision: 4 }],
		groups: [
			{ kind: "code", caseIds: ["c1","c2"], label: "底栏重叠", taskId: "t1" },
			{ kind: "code", caseIds: ["c3"], label: "提交失败", taskId: "t2" },
			{ kind: "env", caseIds: ["c4"], label: "服务超时" },
			{ kind: "review", reason: "ambiguous", caseIds: ["c5"], label: "数据有误" }
		]
	};
	const results = [1,2,3,4,5].map(i => ({ caseId: "c"+i, title: "检查"+i, status: "failed", ...(i === 1 ? { visual } : {}) }));
	const { view, calls } = fixture({ triage, results });
	assert.match(copy(view.tree), /5 条异常，归为 4 组.*需要你判断.*明确的实现问题.*环境异常/);
	assert.equal(tag(view.tree, "img").length, 0);
	await button(view.tree, "按任务回流全部 3 条").props.onClick();
	assert.deepEqual(calls[0][1].caseIds, ["c1","c2","c3"]);
	assert.deepEqual(calls[0][1].assignments.map(a => a.taskId), ["t1","t1","t2"]);
	button(view.tree, "底栏重叠").props.onClick();
	view.rerender();
	assert.equal(tag(view.tree, "img").length, 2);
	tag(view.tree, "input").find(n => n.props.type === "checkbox").props.onChange({ target: { checked: false } });
	view.rerender();
	assert.equal(button(view.tree, "按任务回流全部"), undefined);
	await button(view.tree, "回流选中用例（1）").props.onClick();
	assert.deepEqual(calls[1][1].assignments, [{caseId:"c2", taskId:"t1", revision:3}]);
	assert.equal(button(fixture({ triage, results }, { historical: true }).view.tree, "按任务回流"), undefined);
});

test("逐屏验收只翻匹配结果，输入框不抢按键，退出后恢复原用例视图", () => {
	const { view } = fixture();
	button(view.tree, "逐屏验收").props.onClick();
	view.rerender();
	const dialog = () => find(view.tree, n => n.props.className?.includes("daw-walk-modal"))[0];
	const press = (key, input = false) => {
		dialog().props.onKeyDown({ key, target: { closest: () => input }, preventDefault() {}, stopPropagation() {} });
		view.rerender();
	};
	const shots = () => tag(view.tree, "img").map(n => n.props.alt);
	assert.ok(shots().includes("a 1.png"));
	press("ArrowRight", true);
	assert.ok(shots().includes("a 1.png"));
	press("ArrowRight");
	assert.deepEqual(shots(), ["desktop.png"]);
	button(view.tree, "验收异常").props.onClick();
	view.rerender();
	press("ArrowRight");
	assert.ok(shots().includes("a 1.png"));
	press("Escape");
	assert.equal(dialog(), undefined);
	assert.ok(button(view.tree, "逐屏验收"));
});
