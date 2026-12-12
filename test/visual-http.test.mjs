// Real plugin, HTTP boundary and disk-backed evidence; the host sessions and LLM are deterministic doubles.
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as plugin from "../lib/index.js";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");
const rect = { x: .25, y: .3, w: .5, h: .1 };
const error = { severity: "error", actual: "按钮被工具栏遮挡", expected: "按钮完整可见", rect };
const failed = { verdict: "failed", summary: "发现遮挡", findings: [error] };
const passed = { verdict: "passed", summary: "主按钮完整可见", findings: [] };

async function setup(t, answers, entry = { title: "按钮被遮挡", visual: true }, automatic = false) {
	const dir = mkdtempSync(join(tmpdir(), "aw-visual-http-"));
	const workspace = join(dir, "work");
	mkdirSync(workspace);
	const shot = join(workspace, "actual.png");
	writeFileSync(shot, PNG);
	plugin.setProjectStorePathForTests(join(dir, "projects.json"));
	plugin.setProposalStorePathForTests(join(dir, "proposals.json"));
	plugin.setHandoffsStorePathForTests(join(dir, "handoffs.json"));
	plugin.setEventsStorePathForTests(join(dir, "events.json"));
	const routes = [], tools = {}, requests = [], images = [], followups = [];
	const agents = new Map(["session-qa", "session-dev", "session-out"].map(id => [id, {
		id, status: "running", running: true, title: id, followup: message => followups.push({ id, message }),
		session: {
			id, title: id, header: { cwd: workspace },
			requestHeader: () => ({ config: { provider: "existing", model: id === "session-qa" ? "qa-mini" : "dev" } })
		}
	}]));
	const services = {
		webServer: { register(route) { routes.push(route); return () => {}; } },
		sessions: { list: () => [], get: id => agents.get(id) },
		agents: { list: () => [], get: id => agents.get(id) },
		sessionPersistence: { stat: () => undefined },
		sessionQuery: { readSession: async () => ({ events: [{ type: "user/message", seq: 1, data: { content: [{type:"text", text:"制作订单画板"}] } }] }) },
		tools: { register(tool) { tools[tool.name] = tool; return () => {}; }, schemas: () => [] },
		attachments: {
			async saveImages(inputs) {
				return inputs.map(input => ({ attachmentId: "image-" + images.push(input), mediaType: input.mediaType }));
			}
		},
		llm: {
			async resolveModelInfo() { return { inputModalities: ["text", "image"] }; },
			async *stream(request) {
				requests.push(request);
				const answer = answers.shift();
				if (answer instanceof Error) throw answer;
				yield { type: "text-delta", text: JSON.stringify(answer) };
				yield { type: "finish", reason: { kind: "stop" } };
			}
		}
	};
	plugin.apply({ get: key => services[key], effect: run => run(), on: () => () => {} });
	const route = routes.find(row => typeof row.handler === "function");
	const server = createServer((req, res) => {
		Promise.resolve().then(() => route.handler(req, res)).catch(err => {
			res.statusCode = 500;
			res.end(JSON.stringify({ code: 500, msg: err.message }));
		});
	});
	t.after(async () => {
		server.closeAllConnections();
		await new Promise(resolve => server.close(resolve));
		rmSync(dir, { recursive: true, force: true });
	});
	await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
	const base = "http://127.0.0.1:" + server.address().port + "/agent-whales/api";
	let token;
	async function call(method, path, body, authorized = true) {
		const headers = { "content-type": "application/json" };
		if (token && authorized) headers["x-whales-token"] = token;
		const response = await fetch(base + path, { method, headers, body: JSON.stringify(body), signal: AbortSignal.timeout(8000) });
		return response.json();
	}
	async function post(path, body) {
		const result = await call("POST", path, body);
		assert.equal(result.code, 200, JSON.stringify(result));
		return result.data;
	}
	token = (await call("GET", "/activity")).controlToken;
	const { project } = await post("/projects", { name: "视觉验收", mainSessionId: "session-qa" });
	const projectPath = "/projects/" + project.projectId;
	await post(projectPath + "/members", { sessionId: "session-dev" });
	const { requirement } = await post(projectPath + "/requirements", { title: "确认按钮" });
	if (automatic) {
		const projectId = project.projectId;
		assert.equal((await call("PUT", projectPath + "/e2e-config", { trigger: "manual", visualAutoReflow: true })).code, 200);
		const { task } = await post("/tasks", { projectId, requirementId: requirement.reqId, subject: "修复确认按钮" });
		await post("/tasks/" + task.taskId + "/commands", { projectId, action: "assign", owner: "session-dev", expectedRevision: task.revision, requestId: "assign-v" });
		const [assigned] = (await call("GET", "/tasks?projectId=" + projectId)).data.tasks;
		assert.equal((await call("PUT", "/tasks/" + task.taskId + "/report", { projectId, expectedRevision: assigned.revision, report: { status: "done", summary: "完成" } })).code, 200);
	}
	const { run } = await post(projectPath + "/requirements/" + requirement.reqId + "/e2e", { driver: "tabbit-cli", cases: [entry] });
	const path = projectPath + "/e2e/" + run.runId;
	const detail = async () => (await call("GET", path)).data.run;
	const report = (overrides = {}, id = "session-dev") => tools.whales_e2e_report.execute({
		runId: run.runId, caseId: "c1", status: "passed", shots: [shot], finish: true, ...overrides
	}, { agent: agents.get(id) });
	return { call, post, path, run, detail, report, requests, images, workspace, dir, shot, tools, agents, followups, project };
}

test("视觉验收使用独立会话与真实落盘截图，非成员不能发起，人工复核后替换 AI 结论", async t => {
	const h = await setup(t, [failed, passed]);
	assert.ok(h.run.cases[0].visual);
	await assert.rejects(h.report({}, "session-out"), /40703|not in any project/);
	assert.equal(h.images.length, 0);
	const response = await h.report();
	assert.equal(response.status, "failed");
	assert.equal(response.runStatus, "failed");
	assert.deepEqual(h.images[0].data, PNG);
	assert.equal(h.requests[0].sessionId, "session-qa");
	assert.equal(h.requests[0].model, "qa-mini");
	assert.equal(h.requests[0].messages.length, 1);
	const original = await h.detail();
	const [row] = original.results;
	assert.equal(row.functionalStatus, "passed");
	assert.equal(row.visual.status, "failed");
	assert.equal(row.status, "failed");
	assert.equal(original.annotations.length, 1);
	assert.equal(original.annotations[0].by, "ai");
	assert.deepEqual(original.annotations[0].rect, rect);
	assert.equal(original.annotations[0].shot, row.shots[0]);
	const retry = h.path + "/visual/c1";
	assert.equal((await h.call("POST", retry, {}, false)).code, 40301);
	assert.equal(h.requests.length, 1);
	await h.post(retry, {});
	const next = await h.detail();
	assert.equal(next.status, "passed");
	assert.equal(next.results[0].visual.status, "passed");
	assert.equal(next.annotations.length, 0);
	assert.notEqual(next.results[0].visual.attempt, row.visual.attempt);
	assert.equal(h.requests.length, 2);
});

test("人工接受保留 AI 判定和截图，后续重试不覆盖人工选择", async t => {
	const h = await setup(t, [failed]);
	await h.report();
	const accepted = await h.post(h.path + "/results/c1/accept", {});
	assert.equal(accepted.run.status, "passed");
	assert.equal(accepted.run.results[0].status, "accepted");
	assert.equal(accepted.run.results[0].acceptedBy, "user");
	await h.call("POST", h.path + "/visual/c1", {});
	const [row] = (await h.detail()).results;
	assert.equal(row.status, "accepted");
	assert.equal(row.visual.status, "failed");
	assert.deepEqual(row.shots, ["actual.png"]);
	assert.equal(h.requests.length, 1);
});

test("模型异常和证据不足不能通过；复核直到有可靠结论且不暴露上游错误", async t => {
	const h = await setup(t, [new Error("private backend message"), { verdict: "uncertain", summary: "需更清晰截图", findings: [] }, passed]);
	assert.equal((await h.report()).status, "error");
	const first = await h.detail();
	assert.equal(first.status, "error");
	assert.equal(first.results[0].visual.status, "error");
	assert.doesNotMatch(JSON.stringify(first), /private backend message/);
	await h.post(h.path + "/visual/c1", {});
	const second = await h.detail();
	assert.equal(second.results[0].visual.status, "uncertain");
	assert.equal(second.status, "error");
	await h.post(h.path + "/visual/c1", {});
	assert.equal((await h.detail()).status, "passed");
});

test("视觉通过不覆盖功能失败及其诊断", async t => {
	const h = await setup(t, [passed], { title: "订单弹窗位置" });
	const response = await h.report({ status: "failed", note: "提交失败", diagnosis: { kind: "code", reason: "接口没有保存" } });
	assert.equal(response.status, "failed");
	const [row] = (await h.detail()).results;
	assert.equal(row.visual.status, "passed");
	assert.equal(row.functionalStatus, "failed");
	assert.equal(row.diagnosis.reason, "接口没有保存");
});

test("明确的视觉用例没有截图时不能通过，纯功能不额外调用视觉模型", async t => {
	const h = await setup(t, [], { title: "主操作区", visual: true });
	assert.equal((await h.report({ shots: [] })).status, "error");
	assert.equal((await h.detail()).results[0].visual.status, "error");
	assert.equal(h.requests.length, 0);
	const other = await setup(t, [], { title: "提交保存成功" });
	await assert.rejects(other.report({ shots: [], note: "  " }), /实际依据/);
	assert.equal((await other.report({ shots: [], note: "保存接口返回 201" })).status, "passed");
	assert.equal((await other.detail()).results[0].visual, undefined);
	assert.equal(other.requests.length, 0);
});

test("执行器可主动复核视觉，重报时旧截图不能充当本次证据", async t => {
	const h = await setup(t, [passed], { title: "登录按钮文案改为继续" });
	assert.equal(h.run.cases[0].visual, undefined);
	assert.equal((await h.report({ visual: true, finish: false })).visual.status, "passed");
	assert.equal(h.requests.length, 1);
	const result = await h.report({ visual: false, shots: [], note: "文字未变化" });
	assert.equal(result.status, "error");
	assert.equal(result.visual.status, "error");
	assert.equal(h.requests.length, 1);
});

test("whales_visual 从会话工作区读图，拒绝越界文件、符号链接和伪图片", async t => {
	const answer = { summary: "可见", match: true };
	const h = await setup(t, [answer]);
	assert.ok(h.tools.whales_visual);
	const invoke = (path, id = "session-dev") => h.tools.whales_visual.execute({ action: "align", images: [path], query: "按钮可见", bbox: rect }, { agent: h.agents.get(id) });
	await assert.rejects(invoke("actual.png", "session-out"), /40703/);
	const outside = join(h.dir, "other.png");
	writeFileSync(outside, PNG);
	// Windows 未开启 Developer Mode 时普通进程不能创建符号链接；其余越界与伪图校验照常跑。
	let linked = false;
	try {
		symlinkSync(outside, join(h.workspace, "linked.png"));
		linked = true;
	} catch (error) {
		if (error.code !== "EPERM" && error.code !== "EACCES") throw error;
	}
	writeFileSync(join(h.workspace, "fake.png"), "text");
	const rejected = [outside, "../other.png", "fake.png", "https://example.invalid/a.png"];
	if (linked) rejected.push("linked.png");
	for (const file of rejected) {
		await assert.rejects(invoke(file), undefined, file);
	}
	assert.equal(h.images.length, 0);
	const result = await invoke("actual.png");
	assert.equal(result.match, true);
	assert.equal(h.images.length, 1);
	assert.equal(h.requests[0].sessionId, "session-dev");
});

test("多视口、多状态分别核对，问题框只绑定出错的截图", async t => {
	const h = await setup(t, [passed, failed]);
	const mobile = join(h.workspace, "mobile.png");
	writeFileSync(mobile, PNG);
	const frames = [{ state: "默认", viewport: "1440x900" }, { state: "弹窗", viewport: "390x844" }];
	await assert.rejects(h.report({ shots: [h.shot, mobile], frames: frames.slice(0, 1) }), /状态和视口/);
	assert.equal(h.requests.length, 0);
	const result = await h.report({ shots: [h.shot, mobile], frames });
	assert.equal(result.status, "failed");
	const detail = await h.detail();
	assert.deepEqual(detail.results[0].visual.frames.map(frame => frame.status), ["passed", "failed"]);
	assert.equal(detail.annotations[0].shot, "mobile.png");
	assert.match(h.requests[0].messages[0].content[0].text, /1440x900/);
	assert.match(h.requests[1].messages[0].content[0].text, /390x844/);
});

test("仅在项目启用自动回流时把可定位的视觉偏差退回已完成任务，不重复派发", async t => {
	const h = await setup(t, [failed], undefined, true);
	await h.report();
	const detail = await h.detail();
	assert.equal(detail.results[0].reflowed, true);
	assert.equal(detail.annotations[0].handled, true);
	assert.equal(detail.reflows[0].automatic, true);
	assert.equal(h.followups.length, 1);
	assert.equal(h.followups[0].id, "session-dev");
	const [task] = (await h.call("GET", "/tasks?projectId=" + h.project.projectId)).data.tasks;
	assert.equal(task.status, "in_progress");
	assert.match(task.feedback.text, /按钮完整可见/);
	assert.match(task.feedback.text, /actual\.png/);
	assert.notEqual((await h.call("POST", h.path + "/visual/c1", {})).code, 200);
	assert.equal(h.followups.length, 1);
});

test("真实写入画板并冻结，离线无法冒充通过，重试对照旧稿并保存可读取的参考图", async t => {
	const h = await setup(t, [failed, passed]);
	const projectId = h.project.projectId;
	const base = "/projects/" + projectId + "/requirements";
	const { requirement } = await h.post(base, {title:"订单"});
	const path = base + "/" + requirement.reqId;
	const agent = h.agents.get("session-dev");
	const write = text => h.tools.whales_design_write.execute({
		kind:"artboard", artboardId:"orders", title:"订单", width:"mobile", requirementId:requirement.reqId,
		sourceMessageIds:["m1"], source:'export default function Board(){return <main><button>' + text + '</button></main>}'
	}, {agent});
	assert.equal((await write("frozen-content")).written, true);
	await h.post(path + "/confirm-design", {expectedRevision:requirement.revision});
	assert.equal((await write("new-draft")).written, true);
	const {run} = await h.post(path + "/e2e", {driver:"tabbit-cli", expectedVersion:1});
	const entry = run.cases.find(c => c.visual?.boardId);
	assert.ok(entry, JSON.stringify(run.cases));
	const runPath = "/projects/" + projectId + "/e2e/" + run.runId;
	const row = await h.report({ runId:run.runId, caseId:entry.caseId });
	assert.equal(row.visual.status,"uncertain");
	assert.equal(h.requests.length,0);
	const live = async () => (await h.call("GET", "/design/live?projectId=" + projectId)).data.requests;
	await live();
	const retry = () => h.post(runPath + "/visual/" + entry.caseId, {});
	const pending = retry();
	let request;
	for (let i=0;i<100 && !request;i++) {
		await new Promise(resolve => setTimeout(resolve, 15));
		[request] = await live();
	}
	assert.equal(request?.kind,"capture-confirmed");
	assert.match(request.target.snapshot.code,/frozen-content/);
	assert.doesNotMatch(request.target.snapshot.code,/new-draft/);
	assert.notEqual((await h.call("POST", runPath + "/visual/" + entry.caseId, {})).code, 200);
	await h.post("/design/live/result", { requestId:request.requestId, ok:true, png:"data:image/png;base64," + PNG.toString("base64") });
	const result = (await pending).run.results[0];
	assert.equal(result.visual.status,"failed");
	assert.equal(h.images.length,2);
	assert.match(result.visual.referenceShot,/^confirmed-.*png$/);
	assert.equal(result.visual.frames[0].shot,"actual.png");
	const repeated = await retry();
	assert.equal(repeated.run.status,"passed");
	assert.equal(repeated.run.results[0].visual.referenceShot, result.visual.referenceShot);
	assert.equal(h.images.length,4);
	assert.equal((await live()).length,0);
});

test("双视口缺一端时不产生视觉通过结论，亦不调用模型", async t => {
	const h = await setup(t, [], { title:"手机端和桌面端布局一致" });
	assert.equal(h.run.cases[0].visual.viewport,"mobile+desktop");
	const result = await h.report({ frames:[{viewport:"390x844"}] });
	assert.equal(result.visual.status,"uncertain");
	assert.equal(result.runStatus,"error");
	assert.equal(h.requests.length,0);
});

test("复核避开文本路由，单个会话时仅借用路由，不带开发历史", async t => {
	const { reviewerFor } = await import("../lib/visual-review.js");
	const routes = { dev:"large", qa:"text-only", other:"mini" };
	const services = {
		agents: { get:id => ({session:{requestHeader:()=>({config:{provider:"fake",model:routes[id]}})}}) },
		llm: {prepareCall:async ({model})=>({inputModalities: model === "text-only" ? ["text"] : ["text","image"]})}
	};
	const choose = ids => reviewerFor(key => services[key], {tasks:{t:{ownerSessionId:"dev"}}},
		{members:ids.map(sessionId=>({sessionId,title:sessionId}))},["t"],"dev");
	assert.equal(await choose(["dev","qa","other"]),"other");
	assert.equal(await choose(["dev","qa"]),"dev");
	assert.equal(await choose(["qa"]),undefined);
});
