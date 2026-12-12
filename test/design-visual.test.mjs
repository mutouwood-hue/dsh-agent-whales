import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createDesignService } from "../lib/design/service.js";
import { auditReport, capturedImage, reviewCapture } from "../lib/design/audit.js";
import { triageRun } from "../lib/e2e-triage.js";
import { attachVisualCases } from "../lib/visual-review.js";
import { verificationItems, verificationCoverage, reworkChecks } from "../lib/verification.js";

const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

test("冻结条目从确认图、验收文字和批注提取依据，保留原有编号并区分视口", () => {
	const bundle = {
		acceptance: ["密码必须加盐", "移动端订单页按钮不能被遮挡", "订单页按钮不遮挡", "加载态按钮可见，视口宽度 430px", "移动端和桌面端布局", "建议颜色用蓝色"],
		prd: { markdown: "## 交互\n空状态显示插图。\n## 待确认\n按钮字号 14px" },
		snapshot: { artboards: {
			"board:orders": { title: "订单页", width: "desktop", links: ["pay"] },
			"board:mobile": { title: "订单页", width: "mobile" }
		}, prototypes: { checkout: { title: "付款", width: "mobile" } } },
		preview: { boards: [{ id: "mobile", jsxTable: [{ tag: "h1" }, { tag: "button" }, { tag: "button" }] }] },
		comments: [{ target: "board:mobile", body: "左侧保留返回入口" }, { target: "board:mobile", body: "建议改成红色" }]
	};
	const items = verificationItems(bundle);
	const check = id => items.find(row => row.id === id)?.visual;
	assert.equal(items.length, 11);
	assert.ok(!items.some(row => ["acceptance:6", "comment:2"].includes(row.id)));
	assert.equal(check("acceptance:1"), undefined);
	assert.equal(check("acceptance:2").boardId, "board:mobile");
	assert.equal(check("acceptance:3").boardId, undefined);
	assert.equal(check("acceptance:4").viewport, "430px");
	assert.equal(check("acceptance:4").state, "加载态");
	assert.equal(check("acceptance:5").viewport, "mobile+desktop");
	assert.equal(check("acceptance:6"), undefined);
	assert.equal(check("prd/item/1").state, "空状态");
	assert.equal(check("board:orders/link/pay"), undefined);
	assert.equal(check("checkout").viewport, "mobile");
	assert.equal(check("comment:1").boardId, "board:mobile");
	assert.match(check("board:mobile").assertions.join("|"), /主标题、按钮.*返回入口/);
	assert.doesNotMatch(check("board:mobile").assertions.join("|"), /红色/);
});

test("按断言选择证据，文字和请求走功能验证，布局与明确要求保留视觉复核", () => {
	const checks = verificationItems({ snapshot: {}, acceptance: [
		"登录按钮文案改为继续", "点击保存按钮后只发送一次请求", "弹窗关闭后保留已填内容", "重复提交返回 409",
		"移动端弹窗不能遮挡提交按钮", "订单弹窗位置", "提交按钮文字不能截断", "空状态显示插图"
	] });
	const cases = checks.map(row => ({ title: row.title, checkIds: [row.id] }));
	attachVisualCases(cases, checks);
	assert.deepEqual(cases.map(row => !!row.visual), [false, false, false, false, true, true, true, true]);
});

test("返工包含下游依赖和未通过项，缺少定位依据时全量复验", () => {
	const tasks = ["a","b","c","d"].map((taskId, i) => ({taskId,blockedBy: i === 1 ? ["a"] : i === 2 ? ["b"] : []}));
	const checks = tasks.map(task => ({status:"passed",tasks:[task],artifacts:[]}));
	checks.push({status:"error",tasks:[tasks[3]],artifacts:[]});
	assert.deepEqual(reworkChecks(checks,tasks,{results:[{reflowedTaskId:"a"}]}),[...checks.slice(0,3),checks[4]]);
	assert.deepEqual(reworkChecks(checks,tasks,{results:[]}),checks);
});

test("合并来源后技术文档仍能定位返工，两位负责人都匹配时不猜归属", () => {
	const title = "重复提交返回 409。";
	const checks = verificationItems({snapshot:{},acceptance:[title],documents:[{id:"tech",kind:"technical",title:"提交",markdown:title}]});
	const run = { cases:[{caseId:"c1",checkIds:[checks[0].id]}], results:[{caseId:"c1",status:"failed",title,
		diagnosis:{kind:"code",reason:"写入重复记录并返回 200"}}] };
	const tasks = ["tech","other"].map((id,i) => ({taskId:id,ready:true,basisRefs:[id],ownerSessionId:"u"+i}));
	const group = () => triageRun(run,tasks,checks,new Map([["u0","A"],["u1","B"]])).groups[0];
	assert.equal(group().taskId, "tech");
	tasks[1].basisRefs = ["acceptance:1"];
	assert.equal(group().reason, "ambiguous");
	tasks[1].report = {artifacts:[{checkIds:["acceptance:1"]}]};
	assert.equal(group().taskId, "other");
});

test("只验收已定行为，排除嵌套建议、表头和示例，合并重复规则并保留来源", () => {
	const title = "登录按钮文案改为“继续”。";
	const items = verificationItems({
		snapshot: {}, acceptance: [title],
		prd: { markdown: [
			"## 本次变化", title, "## 背景", "旧文案容易让用户误解。", "## 可选增强", "可考虑增加二次确认。",
			"### 交互", "增加一次弹窗。", "## 验收场景", "| 条件 | 结果 |", "| --- | --- |", "| 登录页面打开 | 按钮为“继续” |",
			"## 建议", "展示说明弹窗。", "## 背景色", "按钮必须保持蓝色。", "```mermaid", "flowchart TD", "A --> B", "```"
		].join("\n") },
		documents: [{ id: "t", title: "登录", kind: "technical", markdown: [
			"## 备选方案", "引入可配置文案。", "## 待核实", "是否需要灰度开关？", "## 接口约束",
			"- **登录按钮文案改为“继续”**", "失败返回 401。", "可考虑重试。", "缓存一天（待核实）。"
		].join("\n") }]
	});
	assert.deepEqual(items.map(item => item.title), [title, "| 登录页面打开 | 按钮为“继续” |", "按钮必须保持蓝色。", "失败返回 401。"]);
	assert.equal(items[0].id, "acceptance:1");
	assert.deepEqual(items[0].sourceIds, ["acceptance:1", "prd", "t"]);
	const task = { projectId: "p", requirementId: "r", designVersion: 1, taskId: "task", basisRefs: ["t"] };
	const rows = verificationCoverage(items, [], [task], "p", "r", 1);
	assert.deepEqual(rows.filter(row => row.tasks.length).map(row => row.title), [title, "失败返回 401。"]);
});

test("不同画板的同名批注各自验收，待核实意见不成为视觉断言", () => {
	const items = verificationItems({
		snapshot: { artboards: { a: { title: "首页" }, b: { title: "详情" } } },
		comments: [{ target: "a", body: "保留返回按钮" }, { target: "b", body: "保留返回按钮" },
			{ target: "a", body: "返回按钮加粗（待核实）" }]
	});
	assert.deepEqual(items.slice(2).map(row => row.visual.boardId), ["a", "b"]);
	assert.doesNotMatch(JSON.stringify(items), /加粗/);
});

test("确认稿截图只使用指定项目冻结的依赖和画板，缺少参考图时不访问当前版本", async () => {
	const calls = [];
	const service = createDesignService({ live: { request: async (id, request) => { calls.push(request); return { ok: true, png }; } } });
	const preview = { projectId: "p1", boards: [{ id: "orders", width: "mobile", code: "frozen", dependencies: ["Header"] }], modules: { Header: "frozen header", Other: "not needed" } };
	const image = await service.captureConfirmed("p1", preview, "board:orders");
	assert.equal(image.mime, "image/png");
	assert.equal(image.data.toString("base64"), png.slice(22));
	assert.equal(calls[0].kind, "capture-confirmed");
	assert.deepEqual(calls[0].target.snapshot, { code: "frozen", meta: { width: "mobile" }, packId: "shadcn", deps: [{ name: "Header", code: "frozen header" }] });
	assert.equal(await service.captureConfirmed("p2", preview, "orders"), undefined);
	assert.equal(await service.captureConfirmed("p1", preview, "absent"), undefined);
	assert.equal(await service.captureConfirmed("p1", { ...preview, modules: {} }, "orders"), undefined);
	assert.equal(calls.length, 1);
	assert.equal(capturedImage({ ok: true, png: "data:image/png;base64,QQ==" }), undefined);
	assert.equal(capturedImage({ ok: false, png }), undefined);
});

test("画板按同需求同宽度核对样式，内容不写入诊断缓存，独立复查不覆盖设计", async t => {
	const root = mkdtempSync(join(tmpdir(), "aw-visual-design-"));
	t.after(() => rmSync(root, { recursive: true, force: true }));
	const page = { rev: 0, elements: {} };
	const service = createDesignService({
		designRoot: () => root,
		canvas: { readPage: () => page, apply: async (_, change) => {
			for (const el of change.upsert) page.elements[el.id] = el;
			return { rev: ++page.rev, locked: [], rejected: [] };
		} },
		live: { request: async (_, { target }) => ({
			ok: true, png: target.capture ? png : undefined, audit: {
				issues: [{ kind: "clipped", anchor: "e2", detail: "按钮被裁切" }, { kind: "unexpected", detail: "drop" }],
				styles: { button: { fontSize: target.artboardId === "home" ? "14px" : "18px" } }
			}
		}) }
	});
	const source = "export default function Board(){return <main><button>提交</button></main>}";
	const render = async (id, width, req = "r1") => {
		await service.writeDesign("p1", { kind: "artboard", artboardId: id, requirementId: req, width, source, by: "agent" });
		return service.renderReport("p1", "artboard", id, { review: async (image) => {
			assert.equal(image.mime, "image/png");
			return { verdict: "failed", summary: "控件遮挡", findings: [{ severity: "error", expected: "完整展示", actual: "缺字" }] };
		} });
	};
	const first = await render("home", "desktop");
	assert.equal(first.review.verdict, "failed");
	assert.deepEqual(first.audit.issues.map(row => row.kind), ["clipped", "review", "review"]);
	const second = await render("results", "desktop");
	assert.equal(second.audit.issues[1].kind, "consistency");
	assert.equal(second.audit.issues[1].severity, "suggestion");
	for (const other of [await render("mobile", "mobile"), await render("third", "desktop", "r2")])
		assert.ok(!other.audit.issues.some(row => row.kind === "consistency"));
	assert.equal(service.getDesign("p1", "artboard", "results").source, source);
});

test("截图缺失、超时和视觉服务异常都保留已有渲染结果，不冒充通过", async () => {
	let called = false;
	const audit = auditReport();
	const noImage = await reviewCapture(() => { called = true; }, { ok: true }, audit);
	assert.equal(noImage.verdict, "uncertain");
	assert.equal(called, false);
	const failed = await reviewCapture(() => { throw new Error("private"); }, { ok: true, png }, audit);
	assert.equal(failed.verdict, "uncertain");
	assert.doesNotMatch(failed.summary, /private/);
	let cancelled = false;
	const timeout = await reviewCapture((_, signal) => new Promise(() => {
		signal.addEventListener("abort", () => { cancelled = true; });
	}), { ok: true, png }, audit, 10);
	assert.equal(timeout.verdict, "uncertain");
	assert.equal(cancelled, true);
});
