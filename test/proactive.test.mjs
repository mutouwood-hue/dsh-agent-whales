import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { analyzeDraftIntents, cleanHistoryFlow, deliveredDraftKinds } from "../lib/proactive.js";
import * as plugin from "../lib/index.js";
import { createMount, loadPlugin } from "./harness.mjs";

const user = (seq, text) => ({ type: "user/message", seq, data: { source: { kind: "user" }, content: [{ type: "text", text }] } });
const assistant = (seq, text) => ({ type: "assistant/message", seq, data: { message: { content: [{ type: "text", text }] } } });
const close = (seq, kind = "completed") => ({ type: "turn/end", seq, data: { reason: { kind } } });
const header = { type: "request/header", seq: 1, data: { header: { config: { provider: "test-route", model: "test-model" } } } };
const claudeRoute = { ...header, data: { header: { config: { provider: "anthropic", model: "claude-sonnet-test" } } } };
const capabilityWork = "我们最近表单配置、审批流配置加了很多模块和能力，也新增了一个完整的业务流配置的功能，这些暂时还不在我们的AI能力库内，你帮我综合整体然后都加到我们的AI能力库内";
const waitForAgents = (seq) => ({ type: "tool/call", seq, data: { name: "wait_agent" } });

async function boot({ fresh = false, routeHeader = header, children = [], extraServices = {}, onAssembly, onClaim } = {}) {
	const directory = mkdtempSync(join(tmpdir(), "whales-proactive-"));
	plugin.setProposalStorePathForTests(join(directory, "proposals.json"));
	plugin.setProjectStorePathForTests(join(directory, "projects.json"));
	plugin.resetDesignServiceForTests();
	const events = [routeHeader];
	if (!fresh) events.push(user(2, "我们先梳理审批过程，为什么现在不能补材料？"),
		assistant(3, "现状是驳回后只能新建申请，这里需要确认能否重提。"), close(4));
	const listeners = new Set();
	const disposers = [];
	const calls = [];
	let route;
	let modelOutput;
	const services = {
		webServer: { register(definition) { route = definition; return () => {}; } },
		sessionQuery: { async readSession(id) { assert.equal(id, "session-a"); return { events }; } },
		agents: { get(id) { return fresh && id === "session-a" ? { status: "running" } : undefined; } },
		subagents: { listDescendants: async (id) => id === "session-a" ? children : [] },
		llm: { async *stream(request) {
			calls.push(request);
			const output = await modelOutput;
			if (output) yield { type: "text-delta", text: JSON.stringify(output) };
			yield { type: "finish", reason: { kind: "stop" } };
		} }
	};
	const presetDir = process.env.DSH_AGENT_WHALES_PRESET_DIR;
	process.env.DSH_AGENT_WHALES_PRESET_DIR = join(directory, "presets");
	try {
		plugin.apply({
			get: (name) => extraServices[name] || services[name],
			on(name, listener) {
				if (name === "session/event") listeners.add(listener);
				if (name === "system-prompt/assemble") onAssembly?.(listener);
				if (name === "agent/inbox/claimed") onClaim?.(listener);
				return () => listeners.delete(listener);
			},
			effect(run) { const dispose = run(); if (typeof dispose === "function") disposers.push(dispose); },
		}, { viewDir: directory });
	} finally {
		if (presetDir === undefined) delete process.env.DSH_AGENT_WHALES_PRESET_DIR;
		else process.env.DSH_AGENT_WHALES_PRESET_DIR = presetDir;
	}
	const server = createServer((req, res) => {
		Promise.resolve(route.handler(req, res)).catch((error) => {
			res.statusCode = 500;
			res.end(JSON.stringify({ error: error.message }));
		});
	});
	await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
	const base = `http://127.0.0.1:${server.address().port}/agent-whales/api`;
	async function request(path, body, token) {
		const headers = { "content-type": "application/json" };
		if (token) headers["x-whales-token"] = token;
		return (await fetch(base + path, { method: body ? "POST" : "GET", headers, body: body ? JSON.stringify(body) : undefined })).json();
	}
	const token = (await request("/activity")).controlToken;
	const status = () => request("/proactive?sessionId=session-a", undefined, token).then((response) => response.data);
	const act = (action, extra) => request("/proactive", { sessionId: "session-a", action, ...extra }, token);
	async function settled() {
		for (let count = 0; count < 100; count += 1) {
			const state = await status();
			if (!state.busy) return state;
			await delay(10);
		}
		assert.fail("background drafting did not settle");
	}
	return {
		act, events, calls, directory, request, settled, token, status,
		finish(event) {
			events.push(event);
			for (const listener of listeners) listener({ id: "session-a", header: {} }, event);
		},
		reply(value) { modelOutput = value; },
		async dispose() {
			disposers.reverse().forEach((dispose) => dispose());
			await new Promise((resolve) => server.close(resolve));
			rmSync(directory, { recursive: true, force: true });
		}
	};
}

test("local intent triage skips acknowledgement and adapts to explicit feedback", () => {
	const real = { role: "user", text: "缓存接口需要幂等和失败重试。" };
	const acknowledgement = { role: "user", text: "好的，收到了，谢谢！" };
	assert.deepEqual(analyzeDraftIntents([real, acknowledgement], [acknowledgement], {}), []);
	assert.deepEqual(analyzeDraftIntents([real], [real], {}), ["technical"]);
	assert.deepEqual(analyzeDraftIntents([real], [real], { technical: 1 }), []);
	assert.equal(cleanHistoryFlow({ nodes: [{ key: "fake", text: "fake", sourceMessageIds: ["m999"] }], edges: [] }, new Set(["m1"])), null);
	const toolEvents = [
		{ seq: 1, type: "tool/call", data: { callId: "req", name: "whales_requirement", arguments: '{"action":"update","prd":{}}' } },
		{ seq: 2, type: "tool/result", data: { message: { toolCallId: "req" } } },
		{ seq: 3, type: "tool/call", data: { callId: "board", name: "whales_design_write", arguments: '{"kind":"artboard"}' } },
		{ seq: 4, type: "tool/result", data: { message: { toolCallId: "board", content: [{ type: "text", text: '没写\n{"written":false}' }] } } }
	];
	assert.deepEqual(deliveredDraftKinds(toolEvents, 0, 4), ["prd"]);
});

test("咨询、评审和文案微调不触发起草，混合请求只保留明确要求的产物", () => {
	const intents = text => {
		const rows = [{ role: "user", text }, { role: "assistant", text: "可以考虑缓存、失败重试和回滚，也可以增加确认弹窗。" }];
		return analyzeDraftIntents(rows, rows, {});
	};
	for (const text of [
		"你再看一下我们内置的PRD技术文档，还有设计图的提示词，关键是看一下他们的品位如何，尽量避免过度的保护性开发或者提案",
		"把登录页面的按钮文案改成继续。",
		"只改接口的超时提示文案，不要加失败重试。",
		"不要写技术文档，只解释一下接口为什么慢。",
		"只评审现有 PRD，别更新，也别生成设计图。",
		"请帮我看看这个设计图做得怎么样", "请评审画板设计图", "这个接口为什么这么慢？",
		"这个 PRD 里有没有写失败重试？", "我想知道页面按钮要怎么改",
		"这里的接口需要讨论一下。", "只讨论如何优化列表页面交互，不用出稿。", "这个技术方案怎么样"
	]) assert.deepEqual(intents(text), [], text);
	assert.deepEqual(intents("只评审 PRD，顺便画个原型"), ["design"]);
	assert.deepEqual(intents("评审 PRD 并更新技术文档"), ["technical"]);
	assert.deepEqual(intents("请更新技术文档，别改 PRD。"), ["technical"]);
	assert.deepEqual(intents("请更新技术文档中的并发限制，暂不更新 PRD"), ["technical"]);
	assert.deepEqual(intents("技术文档不需要，给我一份PRD"), ["prd"]);
	assert.deepEqual(intents("请为登录页的文案修改画一张设计图。"), ["design"]);
});

test("a concrete first release and a short request for a product sketch activate the relevant drafts", () => {
	const request = { role: "user", text: "这个是我们的发起页面。插件有 AI 主动提醒和交互，你看下是否可以在我们系统里实现，以及交互如何做得更好一点。" };
	const vague = { role: "assistant", text: "技术上可以实现，还需要继续了解现状才能确定做法。" };
	const concrete = { role: "assistant", text: "字段旁和右栏显示提醒。用户上传发票后检查，查看依据并确认修改，再重新校验。首期覆盖发票主体一致性、预算状态和提交前定位。" };
	assert.deepEqual(analyzeDraftIntents([request, vague], [request, vague], {}), ["design"]);
	assert.deepEqual(analyzeDraftIntents([request, concrete], [request, concrete], {}), ["prd", "design"]);
	for (const text of ["帮我画一下产品示意图", "画个原型", "画个原型！"]) {
		const followup = { role: "user", text };
		assert.deepEqual(analyzeDraftIntents([request, concrete, followup], [followup], {}), ["design"]);
	}
});

test("a first-turn interaction redesign opens its canvas and drafts before the main reply ends", async () => {
	const app = await boot({ fresh: true });
	try {
		await app.act("open");
		assert.equal((await app.settled()).projectId, "");
		const message = user(2, "现在我们的业务流首页和我的申请按业务样式都很奇怪，你看下怎么优化下这块的交互样式");
		message.data.content.push(...Array.from({ length: 3 }, () => ({ type: "image" })));
		app.finish(message);
		const started = await app.settled();
		assert.ok(started.projectId, "the canvas should exist before an assistant message");
		assert.equal(started.openCanvas, true);
		assert.deepEqual(started.pending, ["prd", "design"]);
		assert.deepEqual(started.artifacts, []);
		assert.equal(app.calls.length, 0, "local intent detection does not call the model");

		app.finish(assistant(3, "我先定位业务流首页和我的申请的现有实现，再直接调整样式并做页面验证。"));
		assert.equal((await app.settled()).busy, false);
		assert.equal(app.calls.length, 0, "an acknowledgement of work is insufficient evidence for drafting");

		app.reply({
			prd: { title: "业务流与申请交互", markdown: "## 建议范围\n首页使用纵向业务路径。列表补列头与空态。", sourceMessageIds: ["m2", "m4"] },
			design: { title: "业务流与申请概念稿", sourceMessageIds: ["m2", "m4"],
				source: "export default function Board(){return <main><h1>业务流首页</h1><button>我的申请</button></main>}" }
		});
		app.finish(assistant(4, "首页场景页签过长、分支链横向硬塞，按业务列表缺少列头，空态也只有一行字。我开始按「紧凑选择器 + 纵向业务路径 + 摘要卡片 + 明确列表结构」调整。"));
		const drafted = await app.settled();
		assert.equal(drafted.projectId, started.projectId);
		assert.deepEqual(drafted.pending, []);
		assert.deepEqual(drafted.artifacts.map(({ kind }) => kind).sort(), ["design", "prd"]);
		assert.equal(app.calls.length, 1);
		const prompt = app.calls[0].messages[0].content[0].text;
		assert.match(prompt, /当前回复仍在进行/);
		assert.match(prompt, /让用户最关心的内容成为视觉主角/);
		assert.doesNotMatch(prompt, /3500 字|transcribe|render.audit/);
		assert.match(prompt, /纵向业务路径/);
		assert.doesNotMatch(prompt, /^## history$/m);
		assert.deepEqual(app.events.filter((event) => event.type === "turn/end"), []);

		app.finish(assistant(5, "列表改为支持键盘展开，同时补齐空态。"));
		assert.equal((await app.settled()).artifacts.length, 2);
		assert.equal(app.calls.length, 1);
		app.finish(close(6));
		const final = await app.settled();
		assert.equal(final.openCanvas, false);
		assert.deepEqual(final.artifacts.map(({ kind }) => kind).sort(), ["design", "history", "prd"]);
		assert.equal(app.calls.length, 2);
		assert.doesNotMatch(app.calls[1].messages[0].content[0].text, /^## (prd|design)$/m);
	} finally { await app.dispose(); }
});

test("a cosmetic tweak and a service-authored message do not open a canvas on send", async () => {
	const app = await boot({ fresh: true });
	try {
		app.finish(user(2, "将首页按钮的颜色改成蓝色。"));
		assert.equal((await app.settled()).projectId, "");
		const relayed = user(3, "请生成审批首页和详情页的交互设计稿。");
		relayed.data.source = { kind: "agent" };
		app.finish(relayed);
		assert.equal((await app.settled()).projectId, "");
		assert.equal(app.calls.length, 0);
	} finally { await app.dispose(); }
});

test("the capability-catalog request activates the canvas before a Claude reply or a draft", async () => {
	const app = await boot({ fresh: true, routeHeader: claudeRoute });
	try {
		app.finish(user(2, capabilityWork));
		const activated = await app.settled();
		assert.ok(activated.projectId);
		assert.equal(activated.openCanvas, true);
		assert.deepEqual(activated.pending, []);
		assert.deepEqual(activated.artifacts, []);
		assert.equal(app.calls.length, 0);

		app.finish(assistant(3, "我先看一下项目结构，找到 AI 能力库的位置。"));
		app.finish(waitForAgents(4));
		const state = await app.settled();
		assert.equal(state.projectId, activated.projectId);
		const [history] = state.artifacts;
		assert.deepEqual(state.artifacts.map(({ kind }) => kind), ["history"]);
		assert.deepEqual(history.refs, ["m2", "m3"]);
		assert.equal(app.calls.length, 0);
		assert.ok(!app.events.some((event) => event.type === "turn/end"));
	} finally { await app.dispose(); }
});

test("reopening the running Claude conversation recovers the project and history from committed messages", async () => {
	const app = await boot({ fresh: true, routeHeader: claudeRoute });
	try {
		app.events.push(user(2, capabilityWork), assistant(3, "我先看一下项目结构，找到 AI 能力库的位置。"), waitForAgents(4));
		assert.equal((await app.status()).projectId, "");
		await app.act("open");
		const state = await app.settled();
		assert.ok(state.projectId);
		assert.equal(state.openCanvas, false, "the user already opened the chat or canvas");
		assert.deepEqual(state.artifacts.map(({ kind }) => kind), ["history"]);
		await app.act("open");
		assert.equal((await app.settled()).projectId, state.projectId);
		assert.equal(app.calls.length, 0);
	} finally { await app.dispose(); }
});

test("an existing canvas records a resumed solo request before any public reply and exposes only structured progress", async () => {
	let running = false;
	const app = await boot({ extraServices: { agents: { get: () => ({ status: running ? "running" : "idle" }) } } });
	try {
		await app.act("open");
		const previous = await app.settled();
		assert.ok(previous.projectId);
		const calls = app.calls.length;
		running = true;
		app.events.push(user(5, "提审后部署，在验收环境复核本次审批修改。"),
			{ seq: 6, type: "turn/start", data: {} },
			{ seq: 7, type: "todo/write", data: { todos: [
				{ status: "completed", content: "准备变更" }, { status: "in_progress", content: "复核审批状态" }
			] } },
			{ seq: 8, type: "tool/call", data: { name: "pwsh", arguments: "private command" } },
			{ seq: 9, type: "tool/result", data: { message: { content: [{ type: "text", text: "private output" }] } } });
		await app.act("open");
		const current = await app.settled();
		assert.equal(current.projectId, previous.projectId);
		assert.deepEqual(current.artifacts.map((artifact) => artifact.kind), ["history"]);
		assert.ok(current.artifacts[0].refs.includes("m5"));
		const graph = await app.request("/canvas?projectId=" + current.projectId);
		assert.match(graph.data.elements.find((row) => row.data.key === "m5").data.text, /复核本次审批修改/);
		assert.equal(app.calls.length, calls);
		const { data } = await app.request("/sessions/session-a/messages?limit=8");
		assert.deepEqual(data.progress, { operations: 1, step: "复核审批状态", todos: [
			{ content: "准备变更", status: "completed" }, { content: "复核审批状态", status: "in_progress" }
		] });
		app.events.push({ seq: 10, type: "turn/end", data: {} });
		const idle = (await app.request("/sessions/session-a/messages?limit=8")).data.progress;
		assert.deepEqual(idle, { operations: 0, todos: data.progress.todos });
		assert.doesNotMatch(JSON.stringify(data), /private command|private output/);
	} finally { await app.dispose(); }
});

test("waiting for an active team activates a canvas even without a matching draft or catalog intent", async () => {
	const children = [
		{ sessionId: "worker-a", parentSessionId: "session-a", status: "running" },
		{ sessionId: "worker-idle", parentSessionId: "session-a", status: "idle" },
		{ sessionId: "unrelated", parentSessionId: "other", status: "running" }
	];
	const app = await boot({ fresh: true, routeHeader: claudeRoute, children });
	try {
		app.finish(user(2, "麻烦把现有规则梳理一遍，再把遗漏补起来。"));
		app.finish(assistant(3, "我会把当前目录拆开并行核对。"));
		app.finish(waitForAgents(4));
		assert.equal((await app.settled()).projectId, "", "one active worker is insufficient");

		children.push({ sessionId: "worker-b", parentSessionId: "session-a", status: "running" });
		app.finish(waitForAgents(5));
		const state = await app.settled();
		assert.ok(state.projectId);
		assert.deepEqual(state.artifacts.map(({ kind }) => kind), ["history"]);
		const { data } = await app.request("/projects/" + state.projectId + "/agents");
		assert.deepEqual(data.sessions.filter(({ running }) => running).map(({ sessionId }) => sessionId).sort(), ["session-a", "worker-a", "worker-b"]);
		assert.equal(app.calls.length, 0);
	} finally { await app.dispose(); }
});

test("a scoped feature discussion and a short sketch follow-up use the background pipeline", async () => {
	const app = await boot();
	try {
		app.events.push(user(5, "这个发起页面想接入主动提醒，你看下是否可以在系统里实现，以及交互如何做得更好一点。"),
			assistant(6, "字段旁提示，右栏显示汇总。" + "背景说明。".repeat(150) + "首期覆盖上传发票后检查、确认修改和重新校验。"));
		app.reply({ prd: { title: "主动提醒建议稿", markdown: "首期覆盖发票核验，范围待确认。", sourceMessageIds: ["m5", "m6"] } });
		app.finish(close(7));
		const first = await app.settled();
		assert.ok(first.artifacts.some((artifact) => artifact.kind === "prd"));
		const firstPrompt = app.calls[0].messages[0].content[0].text;
		assert.match(firstPrompt, /^## prd$/m);
		assert.match(firstPrompt, /^## design$/m);
		assert.match(firstPrompt, /首期覆盖上传发票后检查/);
		app.events.push(user(8, "画个原型"), assistant(9, "先画字段提示和右栏待处理项。"));
		app.reply({ design: { title: "发起页主动提醒", width: "desktop", source: "export default function Board(){return <main>右栏待处理项</main>;}", sourceMessageIds: ["m5", "m8"] } });
		app.finish(close(10));
		const later = await app.settled();
		assert.ok(later.artifacts.some((artifact) => artifact.kind === "design"));
		assert.match(app.calls[1].messages[0].content[0].text, /^## design$/m);
	} finally { await app.dispose(); }
});

test("opening a history uses local evidence, preserves edits, and keeps per-session pause", async () => {
	const app = await boot();
	try {
		assert.equal((await app.request("/proactive?sessionId=session-a")).code, 40301);
		await app.act("open");
		const state = await app.settled();
		assert.deepEqual(state.artifacts.map((artifact) => artifact.kind), ["history"]);
		assert.equal(app.calls.length, 1);
		const historyPrompt = app.calls[0].messages[0].content[0].text;
		assert.doesNotMatch(historyPrompt, /^## (prd|technical|design)$/m);
		assert.equal(app.calls[0].provider, "test-route");
		assert.deepEqual(app.calls[0].toolHistory, []);
		assert.equal(app.calls[0].tools, undefined);
		const graph = await app.request("/canvas?projectId=" + state.projectId);
		const node = graph.data.elements.find((row) => row.kind === "flow" && row.data.key === "m2");
		assert.deepEqual(node.provenance.sourceMessageIds, ["m2"]);
		const quote = await app.request("/proactive?sessionId=session-a&source=m2", undefined, app.token);
		assert.equal(quote.data.role, "user");
		assert.match(quote.data.text, /审批过程/);
		await app.act("open");
		await app.settled();
		assert.equal(app.calls.length, 1);
		const edit = await app.request("/canvas/elements", { projectId: state.projectId, expectedRevision: graph.data.rev,
			upsert: [{ ...node, data: { ...node.data, text: "保留人工修改" } }] }, app.token);
		assert.equal(edit.code, 200, JSON.stringify(edit));
		app.events.push(user(5, "确认采用补交后由主管审批的流程。"), assistant(6, "待确认的是重提次数。"));
		app.finish(close(7));
		await app.settled();
		const newer = await app.request("/canvas?projectId=" + state.projectId);
		assert.equal(newer.data.elements.find((row) => row.id === node.id).data.text, "保留人工修改");
		await app.act("pause");
		app.events.push(user(8, "请再增加一个审批分支。"), assistant(9, "这个分支走人工复核。"));
		app.finish(close(10));
		assert.equal((await app.settled()).paused, true);
		assert.equal(app.calls.length, 2);
	} finally {
		await app.dispose();
	}
});

test("completed turns write cited Markdown and compiled artboards, deduplicate and apply feedback", async () => {
	const app = await boot();
	try {
		await app.act("open");
		const original = await app.settled();
		app.events.push(user(5, "产品需求：用户可以在详情页点击补交按钮，驳回后转人工。接口需要幂等和失败重试。"), assistant(6, "确认验收标准：重复提交只产生一单。界面提供补交成功和失败两种状态。"));
		const prdText = ["## 规则", "重复提交只产生一单。".repeat(700), "## 审批路径", "```mermaid", "flowchart TD", "A --> B", "```"].join("\n");
		app.reply({
			prd: { title: "审批补交", markdown: prdText, sourceMessageIds: ["m5", "m999"] },
			technical: { title: "补交接口", markdown: "## 接口\n使用幂等键。", sourceMessageIds: ["m5", "m6"] },
			design: { title: "补交详情", sourceMessageIds: ["m5"], source: "export default function Board(){return <main><h1>补交详情</h1><button>补交</button></main>}" }
		});
		app.finish(close(7));
		const next = await app.settled();
		assert.equal(next.projectId, original.projectId);
		assert.deepEqual(next.artifacts.map((artifact) => artifact.kind).sort(), ["design", "history", "prd", "technical"]);
		const prd = next.artifacts.find((artifact) => artifact.kind === "prd");
		const tech = next.artifacts.find((artifact) => artifact.kind === "technical");
		const technicalSnapshot = (delivery) => app.request("/design/delivery?sessionId=session-a&callId=" + encodeURIComponent(delivery.callId), undefined, app.token);
		assert.equal(next.technicalDeliveries[7].id, tech.id);
		assert.deepEqual((await technicalSnapshot(next.technicalDeliveries[7])).data, {
			type: "technical", projectId: next.projectId, id: tech.id, title: tech.title, markdown: tech.markdown
		});
		const writePrompt = app.calls[1].messages[0].content[0].text;
		assert.match(writePrompt, /给定条件 \/ 当用户操作 \/ 则系统表现/);
		assert.match(writePrompt, /沿着一个关键执行路径/);
		assert.match(writePrompt, /未经确认不进入开发和验收/);
		assert.match(writePrompt, /改提示文案无需引入重试或开关/);
		assert.match(writePrompt, /优先就地反馈/);
		assert.doesNotMatch(writePrompt, /3500 字/);
		assert.doesNotMatch(writePrompt, /以第一次读文档|以第一次接手的工程师|expectedRevision/);
		assert.deepEqual(prd.refs, ["m5"]);
		assert.equal(prd.markdown, prdText, "保存完整正文，包括超过旧草稿长度和普通便签容量的 Mermaid 图");
		assert.match(writePrompt, /PRD 正文对应章节/);
		const board = next.artifacts.find((artifact) => artifact.kind === "design");
		const source = await app.request("/design/source?projectId=" + next.projectId + "&kind=artboard&id=" + board.id.slice(6), undefined, app.token);
		assert.match(source.data.source, /补交详情/);
		app.finish(close(7));
		await app.settled();
		assert.equal(app.calls.length, 2);
		assert.equal((await app.act("useful", { artifactId: next.artifacts.find((artifact) => artifact.kind === "technical").id, signature: next.artifacts.find((artifact) => artifact.kind === "technical").signature })).code, 200);
		assert.equal((await app.act("withdraw", { artifactId: prd.id, signature: prd.signature })).code, 200);
		assert.equal((await app.act("withdraw", { artifactId: board.id, signature: board.signature })).code, 200);
		await app.act("open");
		const remaining = await app.settled();
		assert.deepEqual(remaining.artifacts.map((artifact) => artifact.kind).sort(), ["history", "technical"]);
		assert.deepEqual(JSON.parse(readFileSync(join(app.directory, "proactive.json"), "utf8")).weights, { technical: -1, prd: 1, design: 1 });
		app.events.push(user(8, "好的，继续。"), assistant(9, "好的。"));
		app.finish(close(10));
		await app.settled();
		assert.equal(app.calls.length, 2);
		const previousTechnical = remaining.artifacts.find((artifact) => artifact.kind === "technical");
		app.events.push(user(11, "补交接口的技术方案更新：幂等键保留 24 小时。"), assistant(12, "数据库按幂等键保留 24 小时。"));
		app.reply({ technical: { existingId: previousTechnical.id, title: "补交接口更新", markdown: "幂等键保留 24 小时。", sourceMessageIds: ["m11"] } });
		app.finish(close(13));
		const revised = await app.settled();
		const updated = revised.artifacts.filter((artifact) => artifact.kind === "technical");
		assert.deepEqual(updated.map((artifact) => artifact.id), [previousTechnical.id]);
		assert.match(updated[0].markdown, /24 小时/);
		assert.equal((await technicalSnapshot(revised.technicalDeliveries[13])).data.markdown, updated[0].markdown);
		assert.equal((await technicalSnapshot(revised.technicalDeliveries[7])).data.markdown, tech.markdown);
		const technicalPrompt = app.calls[2].messages[0].content[0].text;
		assert.match(technicalPrompt, /^## technical$/m);
		assert.doesNotMatch(technicalPrompt, /^## (prd|design)$/m);
		app.events.push(user(14, "另一个项目的技术方案，导出接口走消息队列。"), assistant(15, "队列失败后最多重试三次。"));
		app.reply({ technical: { title: "导出接口", markdown: "导出走消息队列。", sourceMessageIds: ["m14"] } });
		app.finish(close(16));
		assert.equal((await app.settled()).artifacts.filter((artifact) => artifact.kind === "technical").length, 2);
	} finally {
		await app.dispose();
	}
});

test("reader review uses only the chosen draft, coalesces duplicate requests and preserves its version", async () => {
	const app = await boot();
	try {
		await app.act("open");
		await app.settled();
		app.events.push(
			user(5, "产品需求：用户可以在详情页补交材料。补充技术方案，接口要支持幂等和失败重试。"),
			assistant(6, "会话中的私有背景哨兵。提交失败可重试，验收标准是最终只创建一条记录。")
		);
		const prdMarkdown = "## 验收\n用户提交有效材料后看到成功状态。";
		app.reply({
			prd: { title: "补交材料", markdown: prdMarkdown, sourceMessageIds: ["m5"] },
			technical: { title: "补交接口", markdown: "副本文档中的独立配置哨兵。", sourceMessageIds: ["m5"] }
		});
		app.finish(close(7));
		const before = await app.settled();
		const prd = before.artifacts.find((artifact) => artifact.kind === "prd");
		const input = { artifactId: prd.id, signature: prd.signature };
		assert.equal((await app.act("review", { ...input, signature: "a".repeat(64) })).code, 40401);
		assert.equal(app.calls.length, 2);
		let finishReview;
		app.reply(new Promise((resolve) => { finishReview = resolve; }));
		const review = app.act("review", input);
		const duplicate = app.act("review", input);
		await delay(25);
		finishReview({ markdown: "可以验证成功路径。补材料失败时的可重试条件仍待明确。" });
		const responses = await Promise.all([review, duplicate]);
		assert.deepEqual(responses[0], responses[1]);
		assert.equal(responses[0].code, 200);
		assert.equal(responses[0].data.review.signature, prd.signature);
		assert.equal(app.calls.length, 3);
		const request = app.calls[2];
		const prompt = request.messages[0].content[0].text;
		assert.match(prompt, /以第一次读文档/);
		assert.doesNotMatch(prompt, /私有背景哨兵|独立配置哨兵|沿着一个关键执行路径/);
		assert.deepEqual(JSON.parse(prompt.split("\n").at(-1)), { kind: "prd", title: prd.title, markdown: prdMarkdown });
		assert.deepEqual(request.toolHistory, []);
		assert.deepEqual((await app.settled()).artifacts, before.artifacts);

		const technical = before.artifacts.find((artifact) => artifact.kind === "technical");
		app.reply({ markdown: "接口的重试边界待明确。" });
		assert.equal((await app.act("review", { artifactId: technical.id, signature: technical.signature })).code, 200);
		assert.match(app.calls[3].messages[0].content[0].text, /以第一次接手的工程师/);
		assert.doesNotMatch(app.calls[3].messages[0].content[0].text, /以第一次读文档的产品/);

		app.reply(new Promise((resolve) => { finishReview = resolve; }));
		const oldReview = app.act("review", input);
		try {
			for (let attempts = 0; app.calls.length < 5 && attempts < 50; attempts += 1) await delay(5);
			assert.equal(app.calls.length, 5);
			assert.equal((await app.act("withdraw", input)).code, 200);
		} finally {
			finishReview({ markdown: "这份意见只适用于已撤回的草稿。" });
		}
		assert.equal((await oldReview).code, 40902);
	} finally {
		await app.dispose();
	}
});

test("the DSH conversation dock starts analysis when a historical session opens without a command", async () => {
	const timers = { setInterval: globalThis.setInterval, clearInterval: globalThis.clearInterval };
	const { mount, shim } = createMount({ effects: true });
	const requests = [];
	const opened = [];
	const artifact = { kind: "history", id: "history-s", title: "历史沟通流程图", refs: ["m1"], signature: "revision", canWithdraw: true };
	const prd = { kind: "prd", id: "draft:prd:s", title: "补交材料", markdown: "用户补交有效材料。", refs: ["m1"], signature: "b".repeat(64) };
	const browser = loadPlugin({ react: shim, fetch(url, options) {
		requests.push([url, options]);
		if (url.endsWith("/activity")) return { controlToken: "proof" };
		if (url.includes("/proactive?sessionId=session-running")) return { code: 200, data: {
			enabled: true, artifacts: [], projectId: "p2", pending: ["prd", "design"], openCanvas: true
		} };
		if (url.includes("/proactive")) return { code: 200, data: { enabled: true, artifacts: [artifact, prd], projectId: "p1" } };
		return { code: 200, data: {} };
	} });
	const seats = [];
	browser.plugin.apply({
		effect: (run) => run(),
		get: (name) => name === "sidebarRight" ? { openTab: (kind) => opened.push(kind) } : undefined,
		slots: { inject: (_slot, add) => add(), register: (options, component) => { seats.push({ options, component }); return () => {}; } },
		locale: { register: () => () => {} }
	});
	const dock = seats.find(({ options }) => options.name === "conversation.input.dock").component;
	try {
		const current = mount(dock, { sessionId: "session-history" });
		await current.settle();
		assert.doesNotMatch(JSON.stringify(current.tree), /data-whales-proactive|会话草稿/);
		const opens = requests.filter(([url, options]) => url.endsWith("/proactive") && options.method === "POST");
		assert.deepEqual(opens.map(([, options]) => JSON.parse(options.body)), [{ sessionId: "session-history", action: "open" }]);
		assert.equal(opens[0][1].headers["x-whales-token"], "proof");
		assert.deepEqual(opened, [], "historical analysis should not switch the right tab");

		const running = mount(dock, { sessionId: "session-running" });
		await running.settle();
		assert.equal(running.tree, null, "后台联动不渲染聊天框外的目标条");
		assert.equal(opened.length, 1);
		mount(dock, { sessionId: "session-history" });
		const reopened = mount(dock, { sessionId: "session-running" });
		await reopened.settle();
		assert.equal(opened.length, 1, "revisiting the same chat must not reopen the tab");
	} finally {
		mount(() => null, {});
		browser.plugin.__test.wbCache.reset();
		Object.assign(globalThis, timers);
	}
});

test("a fresh user message confirms the applicable requirement and supplies the frozen materials before implementation", async () => {
	const tools = new Map();
	let assemble, claim, events;
	const app = await boot({ extraServices: {
		systemPrompt: { context() {}, variable() {}, section() {} },
		tools: { register(tool) { tools.set(tool.name, tool); } },
		sessions: { get: (id) => id === "session-a" ? { id } : undefined },
		sessionQuery: { async readSession() { return { events }; } }
	}, onAssembly: (hook) => { assemble = hook; }, onClaim: (hook) => { claim = hook; } });
	events = app.events;
	const agent = { id: "session-a", session: { events } };
	async function context() {
		const result = await assemble({}, { agent }, async () => ({ variables: { whales_development_basis: "" } }));
		return result.variables.whales_development_basis;
	}
	try {
		const request = async (path, body) => {
			const result = await app.request(path, body, app.token);
			assert.equal(result.code, 200, JSON.stringify(result));
			return result.data;
		};
		const { project } = await request("/projects", { name: "交互修改", mainSessionId: agent.id });
		const projectPath = "/projects/" + project.projectId;
		const requirements = projectPath + "/requirements";
		const { requirement } = await request(requirements, {
			title: "批注合并提交", composerSessionId: agent.id, prd: { markdown: "输入区显示草莓字段" }, acceptance: ["提交只产生一单"]
		});
		const reqPath = requirements + "/" + requirement.reqId;
		const leaveNote = async (markdown) => {
			const { rev } = await request("/canvas?projectId=" + project.projectId);
			await request("/canvas/elements", { projectId: project.projectId, expectedRevision: rev, upsert: [{
				id: "note:contract", kind: "note", data: { requirementId: requirement.reqId, draftKind: "technical", title: "接口设计", markdown }
			}] });
		};
		await leaveNote("重复提交返回 R-713");
		const board = await tools.get("whales_design_write").execute({
			kind: "artboard", artboardId: "annotation-panel", requirementId: requirement.reqId, title: "批注面板",
			sourceMessageIds: ["m2"], source: 'export default function Board(){ return <button>原位重试 M-419</button>; }'
		}, { agent, callId: "annotation-board" });
		assert.ok(board.chatPreview);

		events.push(user(5, "可以了"));
		assert.equal(await context(), "");
		const forwarded = user(6, "可以了，开始实现！");
		forwarded.data.source = { kind: "agent-message" };
		events.push(forwarded);
		assert.equal(await context(), "");
		events.push(user(7, "可以了，先不要开始实现。"));
		assert.equal(await context(), "");
		events.push(close(8), user(9, "可以了，开始实现！"), close(10));
		assert.equal(await context(), "");
		assert.equal((await request(reqPath)).requirement.designVersion, 0);

		const approval = { ...user(12, "可以了，开始实现！").data, id: "human-approval" };
		events.push({ type: "turn/start", seq: 11, data: { turn: 6 } });
		claim({ agent, turn: 6, message: approval });
		for (const material of await Promise.all([context(), context()])) {
			for (const expected of ["本轮开始实现", "草莓字段", "R-713", "M-419", "提交只产生一单"]) assert.ok(material.includes(expected), material);
		}
		const confirmed = (await request(reqPath)).requirement;
		assert.equal(confirmed.designVersion, 1);
		assert.equal(confirmed.stage, "develop");
		assert.equal(confirmed.designConfirmable, false);
		assert.notEqual(confirmed.attention, "confirm-design");
		assert.notEqual(confirmed.evidence.reviewPending, true);
		const reader = tools.get("whales_requirement");
		const basis = await reader.execute({ action: "basis_get" }, { agent });
		assert.equal(basis.reqId, requirement.reqId);
		assert.deepEqual(basis.sources.artboards, ["artboards/annotation-panel.tsx"]);
		assert.equal(basis.documents[0].markdown, "重复提交返回 R-713");

		events.push({ type: "user/message", seq: 12, data: approval });
		await leaveNote("新版技术约定 R-914");
		assert.match(await context(), /R-713/);
		assert.equal((await request(reqPath)).requirement.designVersion, 1);
		assert.equal((await request(reqPath)).requirement.evidence.reviewPending, true);

		const alternate = (await request(requirements, {
			title: "附件上传", composerSessionId: agent.id, prd: { markdown: "超过 25 MB 拒绝上传" }
		})).requirement;
		const alternatePath = requirements + "/" + alternate.reqId;
		events.push(close(13), user(14, "开始实现"));
		const ambiguous = await context();
		assert.match(ambiguous, /批注合并提交、附件上传|附件上传、批注合并提交/);
		assert.equal((await request(alternatePath)).requirement.designVersion, 0);
		events.push(close(15), user(16, "开始实现「附件上传」"));
		assert.match(await context(), /超过 25 MB 拒绝上传/);
		assert.equal((await request(alternatePath)).requirement.designVersion, 1);

		events.push(close(17), user(18, "给我看看最新批注设计"),
			{ type: "tool/call", seq: 19, data: { name: "whales_design_write", callId: "annotation-board" } },
			assistant(20, "这是批注面板。"), close(21), user(22, "好的，开始实现"));
		assert.match(await context(), /R-914/);
		assert.equal((await request(reqPath)).requirement.designVersion, 2);
		assert.equal((await request(alternatePath)).requirement.designVersion, 1);

		const legacy = (await request(requirements, { title: "已确认的旧设计", composerSessionId: agent.id })).requirement;
		const legacyPath = requirements + "/" + legacy.reqId;
		await tools.get("whales_design_write").execute({
			kind: "artboard", artboardId: "legacy-confirmed", requirementId: legacy.reqId, title: "旧设计",
			sourceMessageIds: ["m2"], source: 'export default function Board(){ return <div>已确认的旧画板</div>; }'
		}, { agent, callId: "old-click-design" });
		await request(legacyPath + "/confirm-design", { expectedRevision: legacy.revision });
		events.push(close(23), user(24, "确认「已确认的旧设计」，开始实现"));
		assert.match(await context(), /已确认的旧画板/);
		assert.equal((await request(legacyPath)).requirement.designVersion, 1);

		const simple = (await request(requirements, { title: "重命名", goal: "修改菜单文案" })).requirement;
		events.push(close(25), user(26, "开始实现「重命名」"));
		const direct = await context();
		assert.match(direct, /本轮直接开发.*\n.*修改菜单文案/s);
		assert.doesNotMatch(direct, /已确认的旧画板/);
		assert.equal((await request(requirements + "/" + simple.reqId)).requirement.designVersion, 0);
		events.push(close(27), user(28, "再看一下菜单"));
		assert.doesNotMatch(await context(), /已确认的旧画板/);
		const proposal = await tools.get("whales_propose_tasks").execute({ items: [{ key: "menu", title: "检查菜单" }] }, { agent });
		assert.equal(proposal.requirementId, simple.reqId);
	} finally { await app.dispose(); }
});

test("confirmed PRD, technical note and board reach a resumed conversation and a new task owner at the pinned version", async () => {
	const variables = new Map(), contexts = new Map(), tools = new Map(), delivered = [];
	const agents = new Map();
	const prompt = {
		section() {},
		variable(name, provider) { variables.set(name, provider); },
		context(entry) { contexts.set(entry.name, entry); }
	};
	let assemble, mainEvents;
	const app = await boot({ extraServices: { systemPrompt: prompt,
		tools: { register(tool) { tools.set(tool.name, tool); } },
		agents: { get: (id) => agents.get(id), list: () => [...agents.values()] },
		sessions: { list: () => [], get: (id) => agents.get(id)?.session },
		sessionQuery: { async readSession(id) { return { events: id === "session-a" ? mainEvents || [] : agents.get(id)?.session.events || [] }; } }
	}, onAssembly: (hook) => { assemble = hook; } });
	mainEvents = app.events;
	const markers = ["保留草莓字段", "重复请求返回 K-713", "原位重试 R-419"];
	async function modelContext(id, events) {
		const agent = { id, session: { events } };
		const context = { agent, scope: agent };
		const state = { variables: Object.fromEntries([...variables].map(([key, fn]) => [key, fn(context)])) };
		const result = await assemble(state, context, async () => state);
		assert.equal(contexts.get("agent-whales:development").text, "{{whales_development_basis}}");
		return result.variables.whales_development_basis;
	}
	try {
		await app.act("open");
		const { projectId } = await app.settled();
		const post = async (url, input) => {
			const res = await app.request(url, input, app.token);
			assert.equal(res.code, 200, JSON.stringify(res));
			return res.data;
		};
		app.events.push(user(5, "产品需求：用户可以在详情页点击补交按钮，驳回后转人工。接口需要幂等和失败重试。"), assistant(6, "确认验收标准：重复提交只产生一单。界面提供补交成功和失败两种状态。"));
		app.reply({ prd: { title: "补交", markdown: markers[0], sourceMessageIds: ["m5"] },
			technical: { title: "接口", markdown: markers[1], sourceMessageIds: ["m5"] },
			design: { title: "面板", source: 'export default function Board(){return <button style={{color:"red"}}>原位重试 R-419</button>}', sourceMessageIds: ["m5"] } });
		app.finish(close(7));
		await app.settled();
		const project = "/projects/" + projectId, url = project + "/development-basis";
		const catalog = await post(url);
		assert.equal(catalog.choices.length, 3);
		const sources = catalog.choices.map(({ id, signature }) => ({ id, signature }));
		const input = { action: "preview", sessionId: "session-a", sources };
		const preview = await post(url, input);
		assert.equal(await modelContext("session-a", [user(11, "有用")]), "");
		const original = await modelContext("session-a", [user(12, preview.confirmPhrase)]);
		const resumed = await modelContext("session-a", [user(14, "开始开发")]);
		for (const text of [original, resumed]) for (const marker of markers) assert.ok(text.includes(marker), text);
		assert.equal(await modelContext("session-new", []), "");
		const repeated = await post(url, { ...input, action: "confirm", digest: preview.digest, expectedRevision: preview.revision });
		assert.equal(repeated.version, 1);
		const reqId = repeated.reqId;
		const reopened = await post(url);
		assert.deepEqual(reopened.bindings["session-a"], { reqId, version: 1 });
		assert.equal(reopened.bindings["session-new"], undefined);
		const actor = { id: "session-new", status: "running", session: { id: "session-new", events: [] }, followup: (message) => delivered.push(message.content[0].text) };
		agents.set(actor.id, actor);
		await post(project + "/members", { sessionId: actor.id });
		const proposal = await tools.get("whales_propose_tasks").execute({ projectId, reqId, items: [{ key: "dev", title: "实现补交", description: "实现并验证该任务" }] }, { agent: { id: "session-a" } });
		const confirmed = await post("/proposals/" + proposal.proposalId + "/confirm", { leadSessionId: "session-a", version: proposal.version, requestId: "accept" });
		const taskId = confirmed.created[0].taskId;
		await post("/tasks/" + taskId + "/commands", { projectId, action: "assign", owner: actor.id, expectedRevision: 1, requestId: "owner" });
		const reader = tools.get("whales_requirement");
		const read = { action: "basis_get", taskId };
		const tech = catalog.choices.find((row) => row.kind === "technical");
		const canvas = await post("/canvas?projectId=" + projectId);
		const el = canvas.elements.find((row) => row.id === tech.id);
		await post("/canvas/elements", { projectId, expectedRevision: canvas.rev, upsert: [{ ...el, data: { ...el.data, markdown: "新版规则 V2" } }] });
		assert.equal((await app.request(url, { ...input, reqId }, app.token)).code, 40902);
		const latest = await post(url);
		const next = { ...input, reqId, sources: latest.choices.map(({ id, signature }) => ({ id, signature })) };
		const v2 = await post(url, next);
		assert.equal((await post(url, { ...next, action: "confirm", digest: v2.digest, expectedRevision: v2.revision })).version, 2);
		await post("/tasks/" + taskId + "/commands", { projectId, action: "dispatch", requestId: "start" });
		assert.equal(delivered.length, 1);
		for (const marker of [...markers, "实现并验证该任务"]) assert.ok(delivered[0].includes(marker), delivered[0]);
		assert.doesNotMatch(delivered[0], /新版规则/);
		assert.match(await modelContext("session-a", []), /新版规则 V2/);
		const list = filters => tools.get("whales_task_read").execute({ action: "search", projectId, reqId, query: "补交", ...filters }, { agent: actor });
		assert.deepEqual((await list({ owner: actor.id, unowned: false })).tasks.map(row => row.taskId), [taskId]);
		assert.deepEqual((await list({ owner: "", unowned: true })).tasks, []);
		await assert.rejects(list({ projectId: "other" }), /40703/);
		const byReq = { action: "basis_get", requirementId: reqId, taskId: "", source: "" };
		assert.equal((await reader.execute(byReq, { agent: actor })).version, 1);
		assert.equal((await reader.execute(byReq, { agent: { id: "session-a" } })).version, 2);
		await assert.rejects(reader.execute({ ...read, reqId: "req-other" }, { agent: actor }), /40000/);
		await assert.rejects(reader.execute(read, { agent: { id: "session-a" } }), /40301/);
		const frozen = await reader.execute(read, { agent: actor });
		assert.equal(frozen.version, 1);
		assert.ok(frozen.documents.some((doc) => doc.markdown === markers[1]));
		const source = await reader.execute({ ...read, source: frozen.sources.artboards[0] }, { agent: actor });
		assert.match(source.text, /原位重试 R-419/);
		const board = catalog.choices.find((row) => row.kind === "design");
		const prd = catalog.choices.find((row) => row.kind === "prd");
		function recordRead(callId, args, value) {
			actor.session.events.push(
				{ type: "tool/call", data: { callId, name: reader.name, arguments: args } },
				{ type: "tool/result", data: { message: { source: { callId }, content: reader.output.render(args, value) } } }
			);
		}
		recordRead("frozen-bundle", read, frozen);
		recordRead("frozen-board", { ...read, source: source.source }, source);
		const refs = (await app.request(project + "/references")).data.artifacts;
		const holds = (sessionId, id, action, version) => refs.some((row) =>
			row.sessionId === sessionId && row.id === id && row.action === action && row.version === version);
		for (const id of [board.id, prd.id, tech.id]) {
			assert.ok(holds(actor.id, id, "basis", 1), id + " should remain assigned at the pinned version");
			assert.ok(holds(actor.id, id, "read", 1), id + " read should link to the frozen version");
		}
		assert.ok(!holds(actor.id, tech.id, "read", 2));
		assert.ok(holds("session-a", tech.id, "create"), "the technical document should keep its author");

		await assert.rejects(reader.execute(read, { agent: { id: "unrelated" } }), /40301/);
		await assert.rejects(reader.execute({ ...read, source: "../projects.json" }, { agent: actor }), /40401/);
		const backend = { action: "preview", reqId, sessionId: "session-a", sources: next.sources.filter((ref) => ref.id === tech.id) };
		const docsOnly = await post(url, backend);
		assert.deepEqual(docsOnly.boards, []);
		assert.equal(docsOnly.documents[0].markdown, "新版规则 V2");
		await post(url, { ...backend, action: "confirm", digest: docsOnly.digest, expectedRevision: docsOnly.revision });
		const backendContext = await modelContext("session-a", []);
		assert.match(backendContext, /新版规则 V2/);
		assert.doesNotMatch(backendContext, /原位重试 R-419/);
	} finally { await app.dispose(); }
});
