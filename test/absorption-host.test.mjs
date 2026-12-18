import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";

import * as host from "../lib/index.js";

const exec = promisify(execFile);
const API = "/agent-whales/api";
const MAIN_SESSION = "session-a";
const MEMBER_SESSION = "session-b";

const asSession = (sessionId) => ({ agent: { id: sessionId } });

async function git(cwd, args) {
	const result = await exec("git", args, {
		cwd,
		windowsHide: true,
		env: { ...process.env, GIT_TERMINAL_PROMPT: "0" }
	});
	return result.stdout.replace(/[\r\n]+$/, "");
}

async function commitFile(repo, file, content, message) {
	const path = join(repo, file);
	mkdirSync(dirname(path), { recursive: true });
	writeFileSync(path, content, "utf8");
	await git(repo, ["add", "--", file]);
	await git(repo, ["commit", "-m", message]);
	return git(repo, ["rev-parse", "HEAD"]);
}

async function createRepository(t) {
	const root = mkdtempSync(join(tmpdir(), "aw absorption git "));
	t.after(() => rmSync(root, { recursive: true, force: true }));
	const repo = join(root, "repo with spaces 仓库");
	mkdirSync(repo, { recursive: true });
	await git(repo, ["init", "-b", "main"]);
	await git(repo, ["config", "user.name", "Whale Test"]);
	await git(repo, ["config", "user.email", "whale@example.invalid"]);
	await commitFile(repo, "README.md", "base\n", "chore: 初始化测试仓库");
	await commitFile(repo, "src/base.js", "export const base = 1;\n", "feat: 基础代码");
	return { root, repo };
}

/**
 * 与 test/index.test.mjs 同款的假宿主：真实挂载 host.apply 注册的唯一 public 路由，
 * 但 sessions / agents / sessionController 由测试控制，所有 store 都落在临时目录。
 */
function createHarness(t, extraServices = {}) {
	const dir = mkdtempSync(join(tmpdir(), "aw-absorption-host-"));
	t.after(() => rmSync(dir, { recursive: true, force: true }));

	host.setProjectStorePathForTests(join(dir, "projects.json"));
	host.setProposalStorePathForTests(join(dir, "proposals.json"));
	host.setHandoffsStorePathForTests(join(dir, "handoffs.json"));
	host.setEventsStorePathForTests(join(dir, "events.json"));
	host.setUltraModePathForTests(join(dir, "ultra.json"));
	process.env.DSH_AGENT_WHALES_PRESET_DIR = join(dir, "presets");

	const routes = [];
	const tools = {};
	const listeners = new Map();
	const sessions = new Map([
		[MAIN_SESSION, { id: MAIN_SESSION, title: "主对话", running: true }],
		[MEMBER_SESSION, { id: MEMBER_SESSION, title: "成员对话", running: true }]
	]);
	const agents = new Map();
	const services = {
		webServer: {
			register(route) {
				routes.push(route);
				return () => {};
			}
		},
		tools: {
			register(definition) {
				tools[definition.name] = definition;
				return () => {};
			}
		},
		sessions: {
			list: () => Array.from(sessions.values(), (row) => ({ ...row })),
			get: (id) => sessions.get(id)
		},
		agents: {
			get: (id) => agents.get(id),
			list: () => Array.from(agents.values())
		},
		...extraServices
	};

	host.apply({
		get(name) {
			return services[name];
		},
		effect(run) {
			return run();
		},
		on(name, listener) {
			const rows = listeners.get(name) || [];
			rows.push(listener);
			listeners.set(name, rows);
			return () => {};
		}
	});

	const route = routes.find((item) => item && typeof item.handler === "function");
	assert.ok(route, "host.apply 必须注册 public 前缀路由");
	let token;

	async function request(method, url, options = {}) {
		const req = new EventEmitter();
		req.method = method;
		req.url = url;
		req.headers = options.headers || {};
		const responseHeaders = {};
		let timer;
		const settled = await new Promise((resolve, reject) => {
			let done = false;
			const finish = (error, value) => {
				if (done) return;
				done = true;
				clearTimeout(timer);
				if (error) reject(error);
				else resolve(value);
			};
			const res = {
				statusCode: 0,
				headersSent: false,
				setHeader(key, value) {
					responseHeaders[String(key).toLowerCase()] = value;
				},
				end(text) {
					finish(null, { status: this.statusCode, headers: responseHeaders, text: text === undefined ? "" : String(text) });
				}
			};
			timer = setTimeout(() => finish(new Error(`${method} ${url} timed out`)), 5_000);
			try {
				const pending = route.handler(req, res);
				if (pending && typeof pending.catch === "function") pending.catch((error) => finish(error));
			} catch (error) {
				finish(error);
				return;
			}
			setImmediate(() => {
				if (done) return;
				try {
					if (options.body !== undefined) req.emit("data", Buffer.from(JSON.stringify(options.body)));
					req.emit("end");
				} catch (error) {
					finish(error);
				}
			});
		});
		let body;
		try {
			body = JSON.parse(settled.text);
		} catch {
			body = undefined;
		}
		return { status: settled.status, headers: settled.headers, body, text: settled.text };
	}

	async function getToken() {
		if (token === undefined) {
			const activity = await request("GET", `${API}/activity`);
			assert.equal(activity.status, 200, JSON.stringify(activity.body));
			token = activity.body.controlToken;
		}
		return token;
	}

	return {
		dir,
		tools,
		sessions,
		agents,
		request,
		async call(method, url, body) {
			return request(method, url, { headers: { "x-whales-token": await getToken() }, body });
		},
		raw(method, url, headers, body) {
			return request(method, url, { headers, body });
		}
	};
}

async function createProject(h, name = "吸收宿主集成测试") {
	const created = await h.call("POST", `${API}/projects`, { name, mainSessionId: MAIN_SESSION });
	assert.equal(created.body.code, 200, JSON.stringify(created.body));
	return created.body.data.project.projectId;
}

async function addMember(h, projectId, sessionId = MEMBER_SESSION) {
	const added = await h.call("POST", `${API}/projects/${projectId}/members`, { sessionId });
	assert.equal(added.body.code, 200, JSON.stringify(added.body));
}

async function createTask(h, projectId, payload) {
	const created = await h.call("POST", `${API}/tasks`, { projectId, ...payload });
	assert.equal(created.body.code, 200, JSON.stringify(created.body));
	return created.body.data.task;
}

function experienceRows(data) {
	return Object.values(data || {}).filter((row) => row && typeof row === "object" && typeof row.experienceId === "string");
}

async function waitFor(check, label, timeoutMs = 3_000) {
	const deadline = Date.now() + timeoutMs;
	let lastError;
	while (Date.now() < deadline) {
		try {
			const value = await check();
			if (value) return value;
		} catch (error) {
			lastError = error;
		}
		await new Promise((resolve) => setTimeout(resolve, 10));
	}
	throw new Error(`timed out waiting for ${label}${lastError ? `: ${lastError.message}` : ""}`);
}

describe("P1–P3 host public-path integration", () => {
	test("旧任务从 not-completed 到认领完工、独立评审和合并，全程不需要画布操作", async t => {
		const h = createHarness(t);
		const projectId = await createProject(h);
		await addMember(h, projectId);
		const { root, repo } = await createRepository(t);
		const { taskId, revision, ownerSessionId } = await createTask(h, projectId, {
			subject: "老任务未分配", kind: "build", writeScopes: ["src/**"]
		});
		assert.equal(ownerSessionId, null);
		const run = (action, options, caller = MAIN_SESSION) => h.tools.whales_task_integrate.execute({
			taskId, action, expectedRevision: revision, options
		}, asSession(caller));
		const worktreePath = join(root, "legacy");
		assert.equal((await run("prepare", { repoRoot: repo, baseBranch: "main", worktreePath })).ok, true);
		const tip = await commitFile(worktreePath, "src/legacy.js", "export const legacy = true;\n", "fix: legacy");
		const blocked = await run("merge");
		assert.equal(blocked.reason, "not-completed");
		assert.match(blocked.nextStep, /whales_task_report/);
		const reported = await h.tools.whales_task_report.execute({
			taskId, expectedRevision: revision, status: "done", summary: "已完成并验证", commitTip: tip
		}, asSession(MAIN_SESSION));
		assert.equal(reported.claimed, true);
		assert.equal(reported.task.ownerSessionId, MAIN_SESSION);
		assert.equal(reported.task.revision, revision + 1);
		assert.equal((await run("merge")).reason, "no-review");
		const options = { review: { reviewerSessionId: MEMBER_SESSION, status: "clean", merge: "merge", reviewedCommit: tip, findings: ["核对通过"] } };
		await assert.rejects(run("review", options), /cannot submit the independent review/);
		assert.equal((await run("review", options, MEMBER_SESSION)).ok, true);
		const merged = await run("merge");
		assert.equal(merged.ok, true, merged.message);
		assert.match(readFileSync(join(repo, "src/legacy.js"), "utf8"), /legacy = true/);
	});

	test("whales_task_integrate 在真实 git 仓库完成 prepare/status/review/merge，并拒绝 agent 自验", async (t) => {
		const h = createHarness(t);
		const projectId = await createProject(h);
		await addMember(h, projectId);
		const { root, repo } = await createRepository(t);
		const worktreePath = join(root, "task work 任务");

		const task = await createTask(h, projectId, {
			subject: "实现任务分支并合回主线",
			kind: "build",
			writeScopes: ["src/**"]
		});
		const assigned = await h.call("POST", `${API}/tasks/${task.taskId}/commands`, {
			projectId,
			action: "assign",
			owner: MEMBER_SESSION,
			expectedRevision: 1,
			requestId: `assign-${task.taskId}`
		});
		assert.equal(assigned.body.code, 200, JSON.stringify(assigned.body));
		assert.equal(assigned.body.data.task.revision, 2);

		const prepared = await h.tools.whales_task_integrate.execute({
			taskId: task.taskId,
			action: "prepare",
			expectedRevision: 2,
			options: { repoRoot: repo, baseBranch: "main", worktreePath }
		}, asSession(MEMBER_SESSION));
		assert.equal(prepared.ok, true, prepared.message);
		assert.equal(prepared.integration.baseBranch, "main");
		assert.equal(prepared.integration.worktreePath, worktreePath);

		const tip = await commitFile(
			prepared.integration.worktreePath,
			"src/task.js",
			"export const task = true;\n",
			"feat: 任务分支改动"
		);
		const reported = await h.tools.whales_task_report.execute({
			taskId: task.taskId,
			expectedRevision: 2,
			status: "done",
			summary: "任务代码已完成",
			commitTip: tip
		}, asSession(MEMBER_SESSION));
		assert.equal(reported.task.revision, 3);

		const status = await h.tools.whales_task_integrate.execute({
			taskId: task.taskId,
			action: "status"
		}, asSession(MAIN_SESSION));
		assert.equal(status.ok, true, status.message);
		assert.equal(status.headTip, tip);
		assert.equal(status.dirty, false);

		await assert.rejects(
			() => h.tools.whales_task_integrate.execute({
				taskId: task.taskId,
				action: "review",
				expectedRevision: 3,
				options: {
					review: {
						reviewerSessionId: MEMBER_SESSION,
						status: "clean",
						merge: "merge",
						reviewedCommit: tip,
						findings: ["owner 自验"]
					}
				}
			}, asSession(MEMBER_SESSION)),
			/cannot submit the independent review/,
			"任务 owner 不能提交自己的独立 review"
		);

		const reviewed = await h.tools.whales_task_integrate.execute({
			taskId: task.taskId,
			action: "review",
			expectedRevision: 3,
			options: {
				review: {
					reviewerSessionId: MAIN_SESSION,
					status: "clean",
					merge: "merge",
					reviewedCommit: tip,
					findings: ["独立审查通过"]
				}
			}
		}, asSession(MAIN_SESSION));
		assert.equal(reviewed.ok, true, reviewed.message);
		assert.equal(reviewed.review.reviewedCommit, tip);

		const merged = await h.tools.whales_task_integrate.execute({
			taskId: task.taskId,
			action: "merge",
			expectedRevision: 3
		}, asSession(MAIN_SESSION));
		assert.equal(merged.ok, true, merged.message);
		assert.equal(merged.task.integration.status, "merged");
		assert.match(merged.mergeCommit, /^[0-9a-f]{40,64}$/);
		assert.equal(readFileSync(join(repo, "src/task.js"), "utf8").replace(/\r\n/g, "\n"), "export const task = true;\n");
		const parents = await git(repo, ["rev-list", "--parents", "-n", "1", "HEAD"]);
		assert.equal(parents.trim().split(/\s+/).length, 3, "merge 必须是 --no-ff 双亲提交");

		const storedTasks = await h.call("GET", `${API}/tasks?projectId=${projectId}`);
		const stored = storedTasks.body.data.tasks.find((row) => row.taskId === task.taskId);
		assert.equal(stored.integration.status, "merged");
		assert.equal(stored.integration.mergeCommit, merged.mergeCommit);

		const artifact = await createTask(h, projectId, {
			subject: "生成验收报告",
			kind: "artifact",
			writeScopes: ["src/**"]
		});
		const artifactAssigned = await h.call("POST", `${API}/tasks/${artifact.taskId}/commands`, {
			projectId,
			action: "assign",
			owner: MEMBER_SESSION,
			expectedRevision: 1,
			requestId: `assign-${artifact.taskId}`
		});
		assert.equal(artifactAssigned.body.code, 200, JSON.stringify(artifactAssigned.body));
		const artifactPrepared = await h.tools.whales_task_integrate.execute({
			taskId: artifact.taskId,
			action: "prepare",
			expectedRevision: 2,
			options: { repoRoot: repo, baseBranch: "main", worktreePath: join(root, "artifact work") }
		}, asSession(MEMBER_SESSION));
		assert.equal(artifactPrepared.ok, true, artifactPrepared.message);

		for (const callerId of [MEMBER_SESSION, MAIN_SESSION]) {
			await assert.rejects(
				() => h.tools.whales_task_integrate.execute({
					taskId: artifact.taskId,
					action: "review",
					expectedRevision: 2,
					options: {
						review: {
							reviewerSessionId: callerId,
							status: "clean",
							merge: "merge",
							reviewedCommit: artifactPrepared.integration.headTip,
							findings: ["agent 自验"]
						},
						keyArtifacts: ["src/report.html"]
					}
				}, asSession(callerId)),
				/artifact acceptance must be recorded by a human/,
				`artifact review 必须拒绝 agent（${callerId}）自验`
			);
		}
	});

	test("Source public 路由：PUT 配置落库、GET health 可见、sourceHost candidate 映射后可由 source-events 读取", async (t) => {
		const intervals = [];
		const intervalTimers = [];
		const originalSetInterval = globalThis.setInterval;
		t.mock.method(globalThis, "setInterval", (callback, delay, ...args) => {
			intervals.push({ callback, delay });
			const timer = originalSetInterval(callback, delay, ...args);
			intervalTimers.push(timer);
			return timer;
		});
		t.after(() => {
			for (const timer of intervalTimers) clearInterval(timer);
		});
		const fetchCalls = [];
		t.mock.method(globalThis, "fetch", async (url) => {
			fetchCalls.push(String(url));
			return new Response(JSON.stringify([{
				number: 1,
				title: "Issue #1",
				body: "请评估这个外部候选",
				html_url: "https://github.com/octocat/hello-world/issues/1",
				updated_at: "2026-11-25T10:00:00Z",
				created_at: "2026-11-25T09:00:00Z",
				state: "open",
				user: { login: "octocat" },
				labels: []
			}]), { status: 200, headers: { "content-type": "application/json" } });
		});

		const h = createHarness(t);
		const projectId = await createProject(h);
		const sourceId = `${projectId}:github`;
		const config = {
			enabled: true,
			owner: "octocat",
			repo: "hello-world",
			include: { issues: true, pulls: false, comments: false, ci: false, workflowRuns: false }
		};

		const put = await h.call("PUT", `${API}/projects/${projectId}/sources`, { kind: "github", config });
		assert.equal(put.body.code, 200, JSON.stringify(put.body));
		assert.deepEqual(put.body.data.config, config);

		const diskProject = JSON.parse(readFileSync(join(h.dir, "projects.json"), "utf8"));
		assert.deepEqual(diskProject.projects[projectId].sources.github, config, "PUT 必须持久化到项目 store");

		const health = await h.call("GET", `${API}/projects/${projectId}/sources`);
		assert.equal(health.body.code, 200, JSON.stringify(health.body));
		assert.ok(health.body.data.health[sourceId], JSON.stringify(health.body));
		assert.equal(health.body.data.health[sourceId].kind, "github");
		assert.equal(health.body.data.health[sourceId].state.health.status, "healthy");

		const sourceTimer = await waitFor(
			() => intervals.find((row) => row.delay === 30_000),
			"sourceHost interval registration"
		);
		sourceTimer.callback();
		const candidate = await waitFor(async () => {
			const current = await h.call("GET", `${API}/projects/${projectId}/source-events`);
			return current.body.data.events.find((event) => event.sourceEventId.includes("issue")) || undefined;
		}, "sourceHost candidate ingestion");
		assert.equal(candidate.source, "github", "projectId:github 必须映射为事件台允许的 source=github");
		assert.equal(candidate.sourceId, sourceId, "完整 sourceId 必须保留为 projectId:github");
		assert.equal(candidate.kind, "source.candidate");
		assert.equal(candidate.policy.autoCreate, false);
		assert.equal(fetchCalls.some((url) => url.includes("/repos/octocat/hello-world/issues")), true);
		const polledHealth = await h.call("GET", `${API}/projects/${projectId}/sources`);
		assert.equal(polledHealth.body.data.health[sourceId].state.health.polls, 1);
		assert.equal(polledHealth.body.data.health[sourceId].state.health.eventsEmitted, 1);

		await host.ingestEvent({ logger: console }, {
			source: "plugin",
			kind: "task.command",
			text: "同项目但不是 source candidate",
			projectId
		});
		await host.ingestEvent({ logger: console }, {
			source: "github",
			kind: "source.candidate",
			text: "其它项目的候选",
			projectId: "other-project",
			sourceId: "other-project:github",
			sourceEventId: "issue-other",
			dedupeKey: "github:octocat/hello-world:issue:other"
		});

		const events = await h.call("GET", `${API}/projects/${projectId}/source-events`);
		assert.equal(events.body.code, 200, JSON.stringify(events.body));
		assert.equal(events.body.data.events.length, 1, "只返回当前项目的 source.candidate");
		assert.equal(events.body.data.events[0].source, "github");
		assert.equal(events.body.data.events[0].sourceId, sourceId);
		assert.equal(events.body.data.events[0].kind, "source.candidate");

		const toolRead = await h.tools.whales_source_read.execute({ action: "list", limit: 10 }, asSession(MAIN_SESSION));
		assert.equal(toolRead.events.length, 1);
		assert.equal(toolRead.events[0].source, "github");
		assert.equal(toolRead.events[0].sourceId, sourceId);
		assert.equal(toolRead.events[0].kind, "source.candidate");
		const toolHealth = await h.tools.whales_source_read.execute({ action: "health" }, asSession(MAIN_SESSION));
		assert.equal(toolHealth.health[sourceId].state.health.status, "healthy");

		const disabled = await h.call("PUT", `${API}/projects/${projectId}/sources`, {
			kind: "github",
			config: { ...config, enabled: false }
		});
		assert.equal(disabled.body.code, 200, JSON.stringify(disabled.body));
	});

	test("experiences HTTP CRUD 走 public 路由并持久化", async (t) => {
		const h = createHarness(t);
		const projectId = await createProject(h);
		const base = `${API}/projects/${projectId}/experiences`;

		const created = await h.call("POST", base, {
			trigger: "导入失败",
			action: "先检查表头映射",
			condition: "xlsx 文件",
			trust_level: "medium",
			scope: { kind: "project" }
		});
		assert.equal(created.body.code, 200, JSON.stringify(created.body));
		const experience = created.body.data.experience;
		assert.equal(experience.status, "active");
		assert.equal(experience.revision, 1);

		const listed = await h.call("GET", base);
		assert.equal(listed.body.code, 200, JSON.stringify(listed.body));
		assert.deepEqual(experienceRows(listed.body.data).map((row) => row.experienceId), [experience.experienceId]);

		const read = await h.call("GET", `${base}/${experience.experienceId}`);
		assert.equal(read.body.code, 200, JSON.stringify(read.body));
		assert.equal(read.body.data.experience.action, "先检查表头映射");

		const updated = await h.call("PATCH", `${base}/${experience.experienceId}`, {
			patch: { action: "先检查表头映射，再检查字段类型", trust_level: "high" }
		});
		assert.equal(updated.body.code, 200, JSON.stringify(updated.body));
		assert.equal(updated.body.data.experience.revision, 2);
		assert.equal(updated.body.data.experience.trust_level, "high");

		const disabled = await h.call("DELETE", `${base}/${experience.experienceId}`, { reason: "规则已过时" });
		assert.equal(disabled.body.code, 200, JSON.stringify(disabled.body));
		assert.equal(disabled.body.data.experience.status, "disabled");
		assert.equal(disabled.body.data.experience.disabledReason, "规则已过时");
		assert.equal(disabled.body.data.experience.revision, 3);

		const active = await h.call("GET", base);
		assert.deepEqual(experienceRows(active.body.data), [], "禁用后默认列表不再返回");
		const disabledRead = await h.call("GET", `${base}/${experience.experienceId}`);
		assert.equal(disabledRead.body.data.experience.status, "disabled");

		const disk = JSON.parse(readFileSync(join(h.dir, "experiences", projectId, "experiences.json"), "utf8"));
		assert.equal(disk.experiences.length, 1);
		assert.equal(disk.experiences[0].status, "disabled");
	});

	test("whales_experience 工具权限：成员只能读写自己的经验，主会话可读全项目", async (t) => {
		const h = createHarness(t);
		const projectId = await createProject(h);
		await addMember(h, projectId);

		const mainExperience = await h.tools.whales_experience.execute({
			action: "create",
			trigger: "主线经验",
			actionText: "主会话动作",
			scope: { kind: "project" }
		}, asSession(MAIN_SESSION));
		const memberExperience = await h.tools.whales_experience.execute({
			action: "create",
			trigger: "成员经验",
			actionText: "成员动作",
			scope: { kind: "project" }
		}, asSession(MEMBER_SESSION));

		const memberList = await h.tools.whales_experience.execute({ action: "list" }, asSession(MEMBER_SESSION));
		assert.deepEqual(experienceRows(memberList).map((row) => row.experienceId), [memberExperience.experience.experienceId]);
		const forbiddenRead = await h.tools.whales_experience.execute({
			action: "read",
			experienceId: mainExperience.experience.experienceId
		}, asSession(MEMBER_SESSION));
		assert.equal(forbiddenRead.experience, undefined);

		await assert.rejects(
			() => h.tools.whales_experience.execute({
				action: "update",
				experienceId: mainExperience.experience.experienceId,
				patch: { action: "越权修改" }
			}, asSession(MEMBER_SESSION)),
			/EXPERIENCE_FORBIDDEN/
		);
		await assert.rejects(
			() => h.tools.whales_experience.execute({
				action: "disable",
				experienceId: mainExperience.experience.experienceId,
				reason: "越权禁用"
			}, asSession(MEMBER_SESSION)),
			/EXPERIENCE_FORBIDDEN/
		);

		const ownUpdated = await h.tools.whales_experience.execute({
			action: "update",
			experienceId: memberExperience.experience.experienceId,
			patch: { action: "成员更新后的动作" }
		}, asSession(MEMBER_SESSION));
		assert.equal(ownUpdated.experience.revision, 2);
		assert.equal(ownUpdated.experience.updatedBy, MEMBER_SESSION);

		const ownDisabled = await h.tools.whales_experience.execute({
			action: "disable",
			experienceId: memberExperience.experience.experienceId,
			reason: "成员自行禁用"
		}, asSession(MEMBER_SESSION));
		assert.equal(ownDisabled.experience.status, "disabled");

		const mainList = await h.tools.whales_experience.execute({ action: "list" }, asSession(MAIN_SESSION));
		assert.deepEqual(experienceRows(mainList).map((row) => row.experienceId), [mainExperience.experience.experienceId]);
		await assert.rejects(
			() => h.tools.whales_experience.execute({ action: "list" }, asSession("session-outsider")),
			/40703/
		);
	});

	test("isolated executor dispatch 走 sessionController.create + sendTask，并落库 execution/ownerSessionId", async (t) => {
		const createRequests = [];
		const sent = [];
		const workers = new Map();
		const sessionController = {
			async create(request) {
				createRequests.push(request);
				const sessionId = `worker-session-${createRequests.length}`;
				let hasTask = false;
				let statusReads = 0;
				const agent = {
					id: sessionId,
					session: { id: sessionId },
					followup(message) {
						hasTask = true;
						sent.push({ sessionId, message });
					},
					cancel() {},
					async whenIdle() {}
				};
				// 模拟真实 agent：followup 后首次状态读取为 running，随后 idle，
				// 让 executor 的 sendTask/getStatus 公共链路快速到达终态。
				Object.defineProperty(agent, "status", {
					get() {
						if (!hasTask) return "idle";
						statusReads += 1;
						return statusReads === 1 ? "running" : "idle";
					}
				});
				workers.set(sessionId, agent);
				return { sessionId };
			}
		};
		const h = createHarness(t, {
			sessionController,
			agents: {
				get: (id) => workers.get(id),
				list: () => Array.from(workers.values())
			}
		});
		const projectId = await createProject(h);
		const task = await createTask(h, projectId, {
			subject: "隔离执行器任务",
			description: "验证独立 worker 会话派发",
			executionMode: "isolated"
		});

		const dispatched = await h.call("POST", `${API}/projects/${projectId}/tasks/${task.taskId}/execution`, {
			action: "retry"
		});
		assert.equal(dispatched.body.code, 200, JSON.stringify(dispatched.body));
		assert.equal(dispatched.body.data.dispatch.status, "sent");
		assert.equal(dispatched.body.data.dispatch.executor, true);

		const execution = await waitFor(async () => {
			const current = await h.call("GET", `${API}/projects/${projectId}/tasks/${task.taskId}/execution`);
			return current.body.data.execution && current.body.data.execution.sessionId ? current.body.data.execution : undefined;
		}, "task.execution.sessionId persistence");

		assert.equal(createRequests.length, 1, "isolated dispatch 必须调用 sessionController.create");
		assert.equal(createRequests[0].agentPreset, "dsh-agent-whales-worker-v2");
		assert.equal(execution.sessionId, "worker-session-1");
		assert.equal(sent.length, 1, "isolated dispatch 必须通过 host.sendTask 投递");
		assert.equal(sent[0].sessionId, execution.sessionId);
		assert.equal(sent[0].message.source.kind, "user");
		assert.equal(sent[0].message.source.form, undefined);
		assert.match(sent[0].message.content[0].text, new RegExp(task.taskId));

		const tasks = await h.call("GET", `${API}/tasks?projectId=${projectId}`);
		const stored = tasks.body.data.tasks.find((row) => row.taskId === task.taskId);
		assert.equal(stored.ownerSessionId, execution.sessionId, "ownerSessionId 必须回写到任务");
		assert.equal(stored.execution.sessionId, execution.sessionId);

		const finished = await waitFor(async () => {
			const current = await h.call("GET", `${API}/projects/${projectId}/tasks/${task.taskId}/execution`);
			return current.body.data.execution && current.body.data.execution.finishedAt ? current.body.data.execution : undefined;
		}, "executor terminal state persistence");
		assert.equal(finished.sessionId, execution.sessionId);

		const disk = JSON.parse(readFileSync(join(h.dir, "projects.json"), "utf8"));
		assert.equal(disk.tasks[task.taskId].execution.sessionId, execution.sessionId);
		assert.equal(disk.tasks[task.taskId].ownerSessionId, execution.sessionId);
	});
});
