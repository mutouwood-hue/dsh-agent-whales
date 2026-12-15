import { test } from "node:test";
import assert from "node:assert/strict";

import {
	DEFAULT_EXECUTOR_CONFIG,
	ExecutorError,
	createWorkerExecutor,
	isRetryableError,
	normalizeExecutorConfig,
	requireRequestId,
	retryDelayMs,
	stableFingerprint
} from "../lib/executor.js";

const EVENT_TICK_MS = 5;

function deferred() {
	let resolve;
	const promise = new Promise((done) => { resolve = done; });
	return { promise, resolve };
}

async function flush() {
	await new Promise((resolve) => setImmediate(resolve));
}

function fakeHost(overrides = {}) {
	const sessions = new Map();
	const jobs = new Map();
	const calls = { create: [], resume: [], stop: [], interrupt: [], getStatus: [], cleanupJobs: [] };
	let created = 0;
	const host = {
		calls,
		sessions,
		jobs,
		async create(input) {
			calls.create.push(input);
			created += 1;
			const sessionId = "session-" + created;
			sessions.set(sessionId, { sessionId, state: "idle" });
			return { sessionId };
		},
		async resume(sessionId) {
			calls.resume.push(sessionId);
			if (!sessions.has(sessionId)) sessions.set(sessionId, { sessionId, state: "idle" });
			return { sessionId };
		},
		async stop(sessionId) {
			calls.stop.push(sessionId);
			const session = sessions.get(sessionId);
			if (session) session.state = "stopped";
		},
		async interrupt(sessionId) {
			calls.interrupt.push(sessionId);
		},
		async getStatus(sessionId) {
			calls.getStatus.push(sessionId);
			const session = sessions.get(sessionId);
			const job = jobs.get(sessionId);
			return { state: session ? session.state : "idle", job: job || { jobId: "job-" + sessionId, state: "succeeded" } };
		},
		async listJobs() { return Array.from(jobs.values()); },
		async cleanupJobs(input) {
			calls.cleanupJobs.push(input);
			return { removed: 0 };
		},
		...overrides
	};
	return host;
}

function executor(host, config = {}, extra = {}) {
	return createWorkerExecutor({ host, config: { heartbeatIntervalMs: EVENT_TICK_MS, operationTimeoutMs: 1000, ...config }, ...extra });
}

function task(taskId, requestId = "request-" + taskId, extra = {}) {
	return { taskId, requestId, ...extra };
}

test("配置与工具函数：非法值回落，退避指数增长且有上限", () => {
	assert.deepEqual(normalizeExecutorConfig(), DEFAULT_EXECUTOR_CONFIG);
	assert.equal(normalizeExecutorConfig({ maxConcurrent: 0 }).maxConcurrent, 1);
	assert.equal(normalizeExecutorConfig({ maxAttempts: 999 }).maxAttempts, 10);
	assert.deepEqual(retryDelayMs(1), DEFAULT_EXECUTOR_CONFIG.retryBaseMs);
	assert.deepEqual(retryDelayMs(2), DEFAULT_EXECUTOR_CONFIG.retryBaseMs * 2);
	assert.deepEqual(retryDelayMs(99), DEFAULT_EXECUTOR_CONFIG.retryMaxMs);
	assert.throws(() => requireRequestId(" "), (error) => error instanceof ExecutorError && error.code === "INVALID_REQUEST_ID");
	assert.equal(stableFingerprint({ b: 1, a: 2 }), stableFingerprint({ a: 2, b: 1 }));
	assert.equal(stableFingerprint({ a: 1, ignored: undefined }), stableFingerprint({ a: 1 }));
});

test("瞬时故障可重试，参数/权限/确定性业务错误不可重试", () => {
	assert.equal(isRetryableError(Object.assign(new Error("busy"), { statusCode: 503 })), true);
	assert.equal(isRetryableError(Object.assign(new Error("later"), { code: "ECONNRESET" })), true);
	assert.equal(isRetryableError(new ExecutorError("INVALID_TASK", "bad")), false);
	assert.equal(isRetryableError(Object.assign(new Error("no"), { statusCode: 403 })), false);
	assert.equal(isRetryableError(Object.assign(new Error("business"), { retryable: false })), false);
});

test("每个任务创建独立会话；同任务恢复原会话，不重复 create", async () => {
	const host = fakeHost();
	const exec = executor(host);
	const [a, b] = await Promise.all([exec.runTask(task("a")), exec.runTask(task("b"))]);
	assert.equal(a.ok, true);
	assert.equal(b.ok, true);
	assert.notEqual(a.sessionId, b.sessionId);
	assert.equal(host.calls.create.length, 2);
	assert.equal(exec.activeSlots(), 0);

	const started = await exec.startWorker({ taskId: "a" });
	assert.deepEqual(started, { taskId: "a", sessionId: a.sessionId, created: false, resumed: false });
	const again = await exec.runTask(task("a", "request-a-again", { sessionId: a.sessionId }));
	assert.equal(again.ok, true);
	assert.equal(again.sessionId, a.sessionId);
	assert.equal(host.calls.resume.length, 0);
	assert.equal(host.calls.create.length, 2);
	await exec.dispose();
});

test("显式 sessionId 走 resume，host.create 返回空 ID 明确失败", async () => {
	const host = fakeHost();
	const exec = executor(host);
	const resumed = await exec.runTask(task("a", "r-a", { sessionId: "persisted-a" }));
	assert.equal(resumed.ok, true);
	assert.deepEqual(host.calls.resume, ["persisted-a"]);
	assert.equal(host.calls.create.length, 0);
	await exec.dispose();

	const bad = executor(fakeHost({ create: async () => ({}) }));
	const failed = await bad.runTask(task("b"));
	assert.equal(failed.ok, false);
	assert.equal(failed.code, "INVALID_HOST_RESULT");
	await bad.dispose();
});

test("硬并发槽同步占位：maxConcurrent=1 时第二个任务不能越过队列", async () => {
	const releaseFirst = deferred();
	const firstEntered = deferred();
	const blockingHost = fakeHost({
		async getStatus(sessionId) {
			if (!blockingHost.jobs.has(sessionId)) {
				blockingHost.jobs.set(sessionId, { jobId: "job-" + sessionId, state: "running" });
				firstEntered.resolve();
				await releaseFirst.promise;
				blockingHost.jobs.set(sessionId, { jobId: "job-" + sessionId, state: "succeeded", result: { n: 1 } });
			}
			return { state: "running", job: blockingHost.jobs.get(sessionId) };
		}
	});
	const blocked = executor(blockingHost, { maxConcurrent: 1 });
	const first = blocked.runTask(task("a"));
	const second = blocked.runTask(task("b"));
	await firstEntered.promise;
	assert.equal(blocked.activeSlots(), 1);
	assert.equal(blocked.queuedTasks(), 1);
	assert.equal(blockingHost.calls.create.length, 1);
	releaseFirst.resolve();
	const [ra, rb] = await Promise.all([first, second]);
	assert.equal(ra.ok, true);
	assert.equal(rb.ok, true);
	assert.equal(blocked.activeSlots(), 0);
	await blocked.dispose();
});

test("同 requestId 并发共享执行，完成后回放且不重复创建会话", async () => {
	const host = fakeHost();
	const exec = executor(host);
	const input = task("a");
	const first = exec.runTask(input);
	const second = exec.runTask({ ...input });
	const [a, b] = await Promise.all([first, second]);
	assert.equal(a.ok, true);
	assert.equal(b.ok, true);
	assert.equal(host.calls.create.length, 1);
	const replay = await exec.runTask(input);
	assert.equal(replay.ok, true);
	assert.equal(replay.replayed, true);
	assert.equal(host.calls.create.length, 1);
	await exec.dispose();
});

test("同 requestId 不同 payload、同任务不同 requestId 都明确拒绝", async () => {
	const exec = executor(fakeHost());
	const input = task("a", "same", { agentPreset: "one" });
	const running = exec.runTask(input);
	await assert.rejects(exec.runTask(task("a", "same", { agentPreset: "two" })), (error) => error.code === "REQUEST_ID_REUSED");
	await assert.rejects(exec.runTask(task("a", "different")), (error) => error.code === "TASK_ALREADY_RUNNING");
	assert.equal((await running).ok, true);
	await exec.dispose();
});

test("瞬时故障指数退避重试，成功后槽位与 gate 都释放", async () => {
	let creates = 0;
	const host = fakeHost({
		async create(input) {
			creates += 1;
			if (creates < 3) throw Object.assign(new Error("busy"), { statusCode: 503 });
			return { sessionId: "session-ok" };
		}
	});
	const events = [];
	const exec = executor(host, { maxAttempts: 3, retryBaseMs: 1 }, { onEvent: (event) => events.push(event) });
	const result = await exec.runTask(task("a"));
	assert.equal(result.ok, true);
	assert.equal(result.attempts, 3);
	assert.deepEqual(events.filter((event) => event.type === "task.retry").map((event) => event.delayMs), [1, 2]);
	assert.equal(exec.activeSlots(), 0);
	await exec.dispose();
});

test("gate 拒绝不重试、不释放未取得的 gate 名额", async () => {
	const host = fakeHost();
	const gateCalls = [];
	const gate = {
		acquire(projectId, sessionId) { gateCalls.push(["acquire", projectId, sessionId]); return { ok: false, reason: "rate" }; },
		release(projectId) { gateCalls.push(["release", projectId]); },
		cancel(projectId) { gateCalls.push(["cancel", projectId]); }
	};
	const exec = executor(host, {}, { gate });
	const result = await exec.runTask(task("a", "r-a", { projectId: "p" }));
	assert.equal(result.ok, false);
	assert.equal(result.code, "GATE_REJECTED");
	assert.equal(result.attempts, 1);
	assert.deepEqual(gateCalls.filter((row) => row[0] === "acquire").length, 1);
	assert.equal(gateCalls.some((row) => row[0] === "release" || row[0] === "cancel"), false);
	assert.equal(exec.activeSlots(), 0);
	await exec.dispose();
});

test("gate 成功时按同一 projectId 释放名额", async () => {
	const released = [];
	const gate = { acquire: () => ({ ok: true }), release: (projectId) => released.push(projectId) };
	const exec = executor(fakeHost(), {}, { gate });
	const result = await exec.runTask(task("a", "r-a", { projectId: "project-1" }));
	assert.equal(result.ok, true);
	assert.deepEqual(released, ["project-1"]);
	await exec.dispose();
});

test("任务失败终态原样返回，不重试确定性错误", async () => {
	const host = fakeHost({
		async getStatus(sessionId) {
			return { state: "running", job: { jobId: "j-" + sessionId, state: "failed", error: { message: "boom" } } };
		}
	});
	const exec = executor(host, { maxAttempts: 3 });
	const result = await exec.runTask(task("a"));
	assert.equal(result.ok, false);
	assert.equal(result.outcome, "failed");
	assert.equal(result.attempts, 1);
	assert.equal(result.error, "boom");
	assert.equal(exec.activeSlots(), 0);
	await exec.dispose();
});

test("心跳超时只尝试一次，不盲目重放未知任务", async () => {
	let statusCalls = 0;
	const host = fakeHost({
		async getStatus() {
			statusCalls += 1;
			if (statusCalls === 1) return { state: "running", job: { jobId: "j-a", state: "running" } };
			throw new Error("host offline");
		}
	});
	const exec = executor(host, { maxAttempts: 3, heartbeatIntervalMs: 5, heartbeatTimeoutMs: 10 });
	const result = await exec.runTask(task("a"));
	assert.equal(result.ok, false);
	assert.equal(result.outcome, "timeout");
	assert.equal(result.attempts, 1);
	assert.equal(exec.activeSlots(), 0);
	await exec.dispose();
});

test("显式停止幂等，stop 失败也不泄漏槽位；interrupt 转调宿主", async () => {
	const host = fakeHost({
		async stop(sessionId) {
			host.calls.stop.push(sessionId);
			throw new Error("stop failed");
		}
	});
	const exec = executor(host);
	await exec.startWorker({ taskId: "a" });
	const interrupted = await exec.interruptWorker("a", "user");
	assert.equal(interrupted.interrupted, true);
	assert.deepEqual(host.calls.interrupt, ["session-1"]);
	const stopped = await exec.stopWorker("a");
	assert.equal(stopped.stopped, true);
	const again = await exec.stopWorker("a");
	assert.equal(again.stopped, false);
	assert.equal(host.calls.stop.length, 1);
	assert.equal(exec.activeSlots(), 0);
	await exec.dispose();
});

test("后台 cleanup 停掉过期 idle 会话并调用宿主历史 job 清理", async () => {
	let time = 0;
	const host = fakeHost();
	const exec = executor(host, { idleTtlMs: 100 }, { now: () => time });
	await exec.startWorker({ taskId: "a" });
	time = 1000;
	const cleaned = await exec.cleanup();
	assert.equal(cleaned.stopped.length, 1);
	assert.equal(host.calls.stop.length, 1);
	assert.equal(host.calls.cleanupJobs.length, 1);
	assert.equal(exec.getSession("a"), undefined);
	await exec.dispose();
});

test("dispose 拒绝新任务并释放排队/运行任务", async () => {
	const host = fakeHost({
		async getStatus(sessionId) {
			return { state: "running", job: { jobId: "j-" + sessionId, state: "running" } };
		}
	});
	const exec = executor(host, { maxConcurrent: 1, heartbeatIntervalMs: 1000, heartbeatTimeoutMs: 1000 });
	const running = exec.runTask(task("a"));
	await flush();
	const queued = exec.runTask(task("b"));
	await exec.dispose();
	const [a, b] = await Promise.all([running, queued]);
	assert.equal(a.outcome, "interrupted");
	assert.equal(b.outcome, "interrupted");
	assert.equal(exec.activeSlots(), 0);
	await assert.rejects(exec.runTask(task("c")), (error) => error.code === "EXECUTOR_DISPOSED");
});

test("runTask 把正文投递给已就绪 worker，并等待对应 job", async () => {
	const sent = [];
	const host = fakeHost({
		create: async () => ({ sessionId: "session-1" }),
		sendTask: async (sessionId, input) => {
			sent.push({ sessionId, input });
			return { jobId: "job-sent", messageId: "message-1" };
		}
	});
	const exec = executor(host);
	const result = await exec.runTask(task("a", "r-a", { text: "do the work" }));
	assert.equal(result.ok, true);
	assert.deepEqual(sent, [{ sessionId: "session-1", input: { taskId: "a", text: "do the work", requestId: "r-a" } }]);
	await exec.dispose();
});

test("适配器缺方法 fail-fast", () => {
	assert.throws(() => createWorkerExecutor({ host: {} }), (error) => error.code === "INVALID_HOST");
});
