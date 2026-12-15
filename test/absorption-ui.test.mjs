// P1–P3 吸收层 UI：任务 Git 集成、执行快照、Source 与项目经验库。
// 只通过现有 harness 加载真实 lib/client.js，不引入新依赖。
import { test } from "node:test";
import assert from "node:assert/strict";

import { createMount, createReactShim, findByClass, installDocumentStub, loadPlugin, walk } from "./harness.mjs";

const h = createReactShim().createElement;
const TOKEN = "absorption-ui-token";
const TIP = "a".repeat(40);
const MERGE = "b".repeat(40);

function ok(data) {
	return { code: 200, msg: "success", data: data === undefined ? null : data };
}

function response(payload, status = 200) {
	return { ok: status >= 200 && status < 300, status: status, json: () => Promise.resolve(payload) };
}

function tick() {
	return new Promise((resolve) => setImmediate(resolve));
}

function texts(node) {
	const out = [];
	function visit(current) {
		if (current === null || current === undefined || typeof current === "boolean") return;
		if (Array.isArray(current)) { current.forEach(visit); return; }
		if (typeof current === "string" || typeof current === "number") { out.push(String(current)); return; }
		if (typeof current !== "object") return;
		visit(current.props ? current.props.children : undefined);
	}
	visit(node);
	return out.join(" ");
}

function byData(tree, name, value) {
	const found = [];
	walk(tree, (node) => {
		if (!node || !node.props || node.props[name] === undefined) return;
		if (value === undefined || String(node.props[name]) === String(value)) found.push(node);
	});
	return found;
}

function translator(api) {
	return (key, vars) => {
		const raw = api.WB_TEXT.zh[key] === undefined ? key : api.WB_TEXT.zh[key];
		if (!vars) return raw;
		return raw.replace(/\{(\w+)\}/g, (all, name) => Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : all);
	};
}

function setup(t, handler) {
	const originalFetch = globalThis.fetch;
	const calls = [];
	globalThis.fetch = (url, init) => {
		const target = String(url).replace("/agent-whales/api", "");
		const method = init && init.method ? init.method : "GET";
		const body = init && init.body ? JSON.parse(init.body) : undefined;
		const call = { target: target, method: method, body: body, headers: (init && init.headers) || {} };
		calls.push(call);
		return Promise.resolve().then(() => handler(target, method, call)).then((payload) => {
			return payload && typeof payload.json === "function" ? payload : response(payload);
		});
	};
	const { mount, shim } = createMount();
	const loaded = loadPlugin({ react: shim });
	installDocumentStub();
	const api = loaded.plugin.__test;
	api.wbCache.reset();
	api.toolActivity.apply({ active: {}, controlToken: TOKEN });
	if (t && typeof t.after === "function") {
		t.after(() => {
			api.wbCache.reset();
			if (originalFetch === undefined) delete globalThis.fetch;
			else globalThis.fetch = originalFetch;
		});
	}
	return { api: api, mount: mount, calls: calls, shim: shim };
}

function taskFixture(overrides = {}) {
	return Object.assign({
		taskId: "t1",
		projectId: "p1",
		subject: "接入 Git 集成",
		kind: "artifact",
		status: "in_progress",
		revision: 4,
		ownerSessionId: "worker-1",
		blockedBy: [],
		integration: {
			status: "review",
			branch: "agent/t1",
			worktreePath: "C:/repo work/t1",
			mergeCommit: MERGE,
			headTip: TIP,
			lastError: ""
		},
		progress: { phase: "running", percent: 42, currentStep: 3, totalSteps: 7, message: "正在跑验收" },
		execution: { state: "running", attempts: 2, sessionId: "session-worker-123456" },
		report: null
	}, overrides || {});
}

function projectFixture() {
	return {
		projectId: "p1",
		name: "鲸鱼项目",
		mainSessionId: "main-1",
		members: [{ sessionId: "worker-1", role: "member" }],
		links: [],
		brief: { goal: "P1–P3" },
		sources: { github: { enabled: true, owner: "deepseek", repo: "whales" } }
	};
}

async function preload(api, urls) {
	for (const url of urls) await api.wbCache.read(url).catch(() => {});
}

test("任务行视图保留 kind / integration / progress / execution，并对坏数据降级", (t) => {
	const { api } = setup(t, () => ok({}));
	const tr = translator(api);
	void tr;
	const view = api.wbTaskRowView(taskFixture(), {});
	assert.equal(view.kind, "artifact");
	assert.equal(view.integration.status, "review");
	assert.equal(view.integration.branch, "agent/t1");
	assert.equal(view.integration.worktreePath, "C:/repo work/t1");
	assert.equal(view.integration.mergeCommit, MERGE);
	assert.equal(view.progress.phase, "running");
	assert.equal(view.progress.percent, 42);
	assert.equal(view.execution.state, "running");
	assert.equal(view.execution.attempts, 2);
	assert.equal(view.execution.sessionId, "session-worker-123456");
	const empty = api.wbTaskRowView({ taskId: "old" }, {});
	assert.equal(empty.kind, "build", "旧任务缺 kind 按宿主口径回 build");
	assert.equal(empty.integration.present, false);
	assert.equal(empty.progress.present, false);
	assert.equal(empty.execution.present, false);
});

test("任务表展示集成与执行字段；prepare 走 HTTP 且带 token，失败显示宿主真原因", async (t) => {
	let integrationResult = ok({ ok: true, task: taskFixture() });
	const { api, mount, calls } = setup(t, (target, method) => {
		if (target === "/tasks?projectId=p1") return ok({ tasks: [taskFixture()] });
		if (target === "/projects/p1") return ok({ project: projectFixture() });
		if (target === "/sessions") return ok({ sessions: [{ sessionId: "worker-1", title: "执行员", running: true }] });
		if (target === "/projects/p1/tasks/t1/integration" && method === "POST") return integrationResult;
		return ok({});
	});
	await preload(api, ["/tasks?projectId=p1", "/projects/p1", "/sessions"]);
	const view = mount(api.WbTasksPage, { t: translator(api), projectId: "p1" });
	await tick();
	const joined = texts(view.tree);
	assert.match(joined, /产物/);
	assert.match(joined, /待评审/);
	assert.match(joined, /agent\/t1/);
	assert.match(joined, /C:\/repo work\/t1/);
	assert.match(joined, new RegExp(MERGE.slice(0, 12)));
	assert.match(joined, /进行中 42%/);
	assert.match(joined, /running · attempts 2/);
	assert.match(joined, /session-worker-1/);

	const prepare = byData(view.tree, "data-task-integration", "prepare")[0];
	assert.ok(prepare, "任务操作要有 prepare");
	prepare.props.onClick();
	await tick(); await tick();
	const post = calls.find((call) => call.method === "POST" && call.target === "/projects/p1/tasks/t1/integration");
	assert.ok(post, "prepare 必须走 HTTP integration 路由");
	assert.equal(post.headers["x-whales-token"], TOKEN);
	assert.deepEqual(post.body, { action: "prepare", expectedRevision: 4, callerSessionId: "main-1", options: {} });

	integrationResult = ok({ ok: false, reason: "worker-busy", message: "task execution has not finished; wait for the agent to stop" });
	const merge = byData(view.rerender(), "data-task-integration", "merge")[0];
	merge.props.onClick();
	await tick(); await tick();
	assert.match(texts(view.rerender()), /task execution has not finished; wait for the agent to stop/, "result.ok=false 也要把宿主 message 显示出来");
});

test("artifact 评审弹层由人提交 HTTP integration，提交 reviewer、commit 与关键产物", async (t) => {
	const { api, mount, calls } = setup(t, (target, method) => {
		if (target === "/tasks?projectId=p1") return ok({ tasks: [taskFixture()] });
		if (target === "/projects/p1") return ok({ project: projectFixture() });
		if (target === "/sessions") return ok({ sessions: [] });
		if (target === "/projects/p1/tasks/t1/integration" && method === "POST") return ok({ ok: true });
		return ok({});
	});
	await preload(api, ["/tasks?projectId=p1", "/projects/p1", "/sessions"]);
	const view = mount(api.WbTasksPage, { t: translator(api), projectId: "p1" });
	await tick();
	byData(view.tree, "data-task-integration", "review")[0].props.onClick();
	view.rerender();
	assert.match(texts(view.tree), /人工评审/);
	const commit = findByClass(view.tree, "daw-wb-input")[0];
	assert.equal(commit.props.value, TIP, "默认评审当前 worktree HEAD");
	const areas = findByClass(view.tree, "daw-wb-textarea");
	assert.ok(areas.length >= 2, "artifact 验收要有关键产物输入");
	areas[areas.length - 1].props.onChange({ target: { value: "screenshot.png\nreport.md" } });
	view.rerender();
	byData(view.tree, "data-task-integration-review-submit", "")[0].props.onClick();
	await tick(); await tick();
	const post = calls.find((call) => call.method === "POST" && call.target === "/projects/p1/tasks/t1/integration");
	assert.ok(post);
	assert.equal(post.headers["x-whales-token"], TOKEN);
	assert.equal(post.body.action, "review");
	assert.equal(post.body.callerSessionId, "main-1");
	assert.equal(post.body.options.review.reviewerSessionId, "main-1");
	assert.equal(post.body.options.review.reviewedCommit, TIP);
	assert.deepEqual(post.body.options.keyArtifacts, ["screenshot.png", "report.md"]);
});

test("wbTaskIntegrate 对 HTTP 业务失败与 result.ok=false 都抛出宿主真实原因", async (t) => {
	let mode = "http";
	const { api } = setup(t, () => mode === "http"
		? response({ code: 403, msg: "same-origin token required" }, 403)
		: ok({ ok: false, reason: "review-hold", message: "latest review says hold" }));
	await assert.rejects(() => api.wbTaskIntegrate("p1", taskFixture(), "merge", "main-1", {}), /same-origin token required/);
	mode = "result";
	await assert.rejects(() => api.wbTaskIntegrate("p1", taskFixture(), "merge", "main-1", {}), /latest review says hold/);
});

test("设置 › 高级读取 Source 健康/候选与经验库；写操作带 token 并刷新", async (t) => {
	const experience = {
		experienceId: "exp-1", projectId: "p1", trigger: "导入失败", action: "先检查表头映射", condition: "xlsx 文件",
		trust_level: "medium", scope: "project", status: "active", updatedAt: Date.now()
	};
	const candidate = {
		eventId: "event-1", sourceEventId: "src-event-1", source: "p1:github", kind: "source.candidate", at: Date.now(),
		text: "外部变化", evidence: "https://example.test/pr/1",
		meta: { title: "PR #1 需要评估", summary: "只作为候选", recommendation: { title: "人工评估", description: "不要自动建任务" } },
		policy: { autoCreate: false, requiresConfirmation: true }
	};
	const { api, mount, calls } = setup(t, (target, method) => {
		if (target === "/projects") return ok({ projects: [{ projectId: "p1", name: "鲸鱼项目", mainSessionId: "main-1" }] });
		if (target === "/projects/p1") return ok({ project: projectFixture() });
		if (target === "/projects/p1/mcp-links") return ok({ projectId: "p1", available: [], links: [], members: [], mainSessionId: "main-1" });
		if (target === "/projects/p1/sources") return ok({ projectId: "p1", health: { "p1:github": { kind: "github", state: { status: "healthy", polls: 3, lastError: null } } } });
		if (target === "/projects/p1/source-events") return ok({ projectId: "p1", events: [candidate] });
		if (target === "/projects/p1/experiences?limit=100") return ok({ projectId: "p1", 0: experience });
		if (target === "/projects/p1/sources" && method === "PUT") return ok({ projectId: "p1", kind: "github", config: {} });
		if (target === "/projects/p1/experiences" && method === "POST") return ok({ projectId: "p1", experience: experience });
		return ok({});
	});
	await preload(api, [
		"/projects", "/projects/p1", "/projects/p1/mcp-links", "/projects/p1/sources",
		"/projects/p1/source-events", "/projects/p1/experiences?limit=100"
	]);
	const view = mount(api.WbSettingsPage, { t: translator(api) });
	byData(view.tree, "data-menu", "advanced")[0].props.onClick();
	await tick(); await tick();
	const joined = texts(view.rerender());
	assert.match(joined, /Source 配置与健康度/);
	assert.match(joined, /healthy/);
	assert.match(joined, /PR #1 需要评估/);
	assert.match(joined, /不要自动建任务/);
	assert.match(joined, /项目经验库/);
	assert.match(joined, /导入失败/);
	assert.match(joined, /先检查表头映射/);
	for (const target of ["/projects/p1/sources", "/projects/p1/source-events", "/projects/p1/experiences?limit=100"]) {
		assert.ok(calls.some((call) => call.method === "GET" && call.target === target), "必须读取 " + target);
	}

	byData(view.rerender(), "data-source-save", "github")[0].props.onClick();
	await tick(); await tick();
	const sourcePut = calls.find((call) => call.method === "PUT" && call.target === "/projects/p1/sources");
	assert.ok(sourcePut);
	assert.equal(sourcePut.headers["x-whales-token"], TOKEN);
	assert.deepEqual(sourcePut.body, { kind: "github", config: { enabled: true, owner: "deepseek", repo: "whales" } });

	const panel = byData(view.rerender(), "data-experience-panel", "p1")[0];
	const inputs = [];
	walk(panel, (node) => { if (node && node.type === "input") inputs.push(node); });
	assert.equal(inputs.length, 3);
	inputs[0].props.onChange({ target: { value: "验收失败" } });
	inputs[1].props.onChange({ target: { value: "先看截图" } });
	inputs[2].props.onChange({ target: { value: "网页需求" } });
	view.rerender();
	byData(view.rerender(), "data-experience-create", "")[0].props.onClick();
	await tick(); await tick();
	const experiencePost = calls.find((call) => call.method === "POST" && call.target === "/projects/p1/experiences");
	assert.ok(experiencePost);
	assert.equal(experiencePost.headers["x-whales-token"], TOKEN);
	assert.deepEqual(experiencePost.body, { trigger: "验收失败", action: "先看截图", condition: "网页需求", trust_level: "low", scope: "project" });
});

test("Source 保存失败时显示宿主真实原因，不伪装成功", async (t) => {
	const { api, mount } = setup(t, (target, method) => {
		if (target === "/projects") return ok({ projects: [{ projectId: "p1", name: "鲸鱼项目" }] });
		if (target === "/projects/p1") return ok({ project: projectFixture() });
		if (target === "/projects/p1/sources" && method === "PUT") return response({ code: 40710, msg: "source config rejected by host" }, 400);
		return ok({});
	});
	await preload(api, ["/projects", "/projects/p1", "/projects/p1/sources", "/projects/p1/source-events", "/projects/p1/experiences?limit=100"]);
	const view = mount(api.WbSettingsPage, { t: translator(api) });
	byData(view.tree, "data-menu", "advanced")[0].props.onClick();
	await tick(); await tick();
	byData(view.rerender(), "data-source-save", "github")[0].props.onClick();
	await tick(); await tick();
	assert.match(texts(view.rerender()), /source config rejected by host/);
	assert.doesNotMatch(texts(view.rerender()), /Source 配置已保存/);
});

test("活动区展示 source.candidate 标题、推荐原因与 sourceEventId，并提供复制到主对话动作", async (t) => {
	const candidate = {
		eventId: "event-1", sourceEventId: "src-event-1", source: "p1:github", kind: "source.candidate", at: Date.now(),
		text: "外部变化", evidence: "https://example.test/pr/1",
		meta: { title: "PR #1 需要评估", recommendation: { description: "不要自动建任务，先让人确认" } },
		policy: { autoCreate: false, requiresConfirmation: true }
	};
	const { api, mount, calls } = setup(t, (target) => target === "/events?projectId=p1" ? ok({ events: [candidate] }) : ok({}));
	await preload(api, ["/events?projectId=p1"]);
	const view = mount(api.WbEventsTimeline, { t: translator(api), projectId: "p1" });
	await tick();
	const joined = texts(view.tree);
	assert.match(joined, /PR #1 需要评估/);
	assert.match(joined, /不要自动建任务，先让人确认/);
	assert.match(joined, /src-event-1/);
	assert.match(joined, /转为提案（复制到主对话）/);
	const copy = byData(view.tree, "data-source-copy", "src-event-1")[0];
	assert.ok(copy);
	copy.props.onClick();
	await tick(); await tick();
	assert.match(texts(view.rerender()), /已复制 Source 候选|复制失败/);
	assert.equal(calls.filter((call) => call.method === "POST").length, 0, "候选复制不写任务、不写事件动作");
});

test("Source / 经验库纯函数容忍宿主实际返回形状，文案与样式沿用工作台 token", (t) => {
	const { api } = setup(t, () => ok({}));
	const health = api.wbSourceHealthRows({
		"p1:github": { kind: "github", state: { status: "error", polls: 2, lastError: { message: "safe error" } } },
		bad: null
	});
	assert.equal(health.length, 2);
	assert.equal(health.find((row) => row.id === "p1:github").error, "safe error");
	assert.deepEqual(api.wbExperienceRows({ projectId: "p1", 0: { experienceId: "exp-1" } }), [{ experienceId: "exp-1" }]);
	assert.deepEqual(api.wbExperienceRows([{ experienceId: "exp-2" }, null]), [{ experienceId: "exp-2" }]);
	const candidate = api.wbSourceCandidateView({ sourceEventId: "src-1", text: "标题", meta: { recommendation: { description: "理由" } } });
	assert.match(candidate.reference, /src-1/);
	assert.match(candidate.reference, /标题/);
	assert.match(candidate.reference, /理由/);
	for (const key of ["tasks.action.prepare", "tasks.action.review", "tasks.action.merge", "tasks.action.rebase", "tasks.action.teardown", "set.source.title", "set.experience.title", "activity.source.toProposal"]) {
		assert.ok(api.WB_TEXT.zh[key] && api.WB_TEXT.en[key], key);
	}
	assert.match(api.WB_CSS, /daw-wb-table\[data-task-table\]/);
	assert.match(api.WB_CSS, /daw-wb-source-health-row/);
	assert.match(api.WB_CSS, /var\(--daw-accent-bg\)/);
});
