/**
 * per-task worker 执行器：会话生命周期、硬并发槽、幂等、退避、心跳和后台清理。
 *
 * 宿主能力全部通过 host 适配器注入，核心模块不 import index.js，也不复制
 * auto-dispatch 的档位/撤销/审批策略；策略闸门由调用方注入并在 acquire 返回后释放。
 */

import { normalizeTaskProgress } from "./progress.js";

export const WORKER_STATES = Object.freeze(["idle", "starting", "running", "waiting", "stopping", "stopped", "failed"]);

export const TASK_OUTCOMES = Object.freeze(["succeeded", "failed", "cancelled", "timeout", "interrupted", "retrying"]);

export const DEFAULT_EXECUTOR_CONFIG = Object.freeze({
	maxConcurrent: 2,
	maxAttempts: 3,
	retryBaseMs: 100,
	retryMaxMs: 5000,
	heartbeatIntervalMs: 5000,
	heartbeatTimeoutMs: 20000,
	operationTimeoutMs: 60000,
	idleTtlMs: 300000,
	memoTtlMs: 3600000,
	memoMaxEntries: 500
});

const LIMITS = Object.freeze({
	maxConcurrent: [1, 256],
	maxAttempts: [1, 10],
	retryBaseMs: [0, 60000],
	retryMaxMs: [0, 300000],
	heartbeatIntervalMs: [10, 3600000],
	heartbeatTimeoutMs: [10, 86400000],
	operationTimeoutMs: [10, 86400000],
	idleTtlMs: [0, 86400000],
	memoTtlMs: [0, 86400000],
	memoMaxEntries: [1, 10000]
});

const HOST_METHODS = Object.freeze(["create", "resume", "stop", "interrupt", "getStatus", "listJobs", "cleanupJobs"]);

export class ExecutorError extends Error {
	constructor(code, message, details = {}) {
		super(message);
		this.name = "ExecutorError";
		this.code = code;
		this.details = details;
	}
}

function clampInteger(value, [min, max], fallback) {
	const numeric = typeof value === "number" ? value : Number.NaN;
	if (!Number.isFinite(numeric)) return fallback;
	return Math.min(max, Math.max(min, Math.trunc(numeric)));
}

/** 旧配置缺字段时回落默认；非法数值也收敛到安全范围。 */
export function normalizeExecutorConfig(raw) {
	const source = raw !== null && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
	const config = {};
	for (const [key, fallback] of Object.entries(DEFAULT_EXECUTOR_CONFIG)) {
		config[key] = clampInteger(source[key], LIMITS[key], fallback);
	}
	config.retryMaxMs = Math.max(config.retryBaseMs, config.retryMaxMs);
	return config;
}

/** requestId 只认非空字符串；调用方负责生成 UUID，执行器不把缺失 ID 当成幂等请求。 */
export function requireRequestId(value) {
	if (typeof value !== "string" || value.trim() === "") {
		throw new ExecutorError("INVALID_REQUEST_ID", "requestId must be a non-empty string");
	}
	return value.trim();
}

/** 稳定指纹：拒绝同 requestId 传不同任务，避免幂等表把另一件事当重放。 */
export function stableFingerprint(value) {
	const seen = new WeakSet();
	const normalize = (input) => {
		if (input === null || typeof input !== "object") {
			if (typeof input === "number" && !Number.isFinite(input)) return String(input);
			return input;
		}
		if (seen.has(input)) throw new ExecutorError("INVALID_REQUEST", "request payload must not contain cycles");
		seen.add(input);
		let result;
		if (Array.isArray(input)) {
			result = input.map(normalize);
		} else {
			result = {};
			for (const key of Object.keys(input).sort()) {
				const item = input[key];
				if (typeof item === "function" || typeof item === "symbol" || item === undefined) continue;
				result[key] = normalize(item);
			}
		}
		seen.delete(input);
		return result;
	};
	return JSON.stringify(normalize(value));
}

export function retryDelayMs(attempt, config = DEFAULT_EXECUTOR_CONFIG) {
	const cfg = normalizeExecutorConfig(config);
	const exponent = Math.max(0, Math.trunc(attempt) - 1);
	if (cfg.retryBaseMs === 0) return 0;
	return Math.min(cfg.retryMaxMs, cfg.retryBaseMs * (2 ** exponent));
}

/** 只有瞬时故障值得重试；参数/权限/会话不存在等确定性错误立即失败。 */
export function isRetryableError(error) {
	if (error instanceof ExecutorError) {
		if (typeof error.retryable === "boolean") return error.retryable;
		return error.code === "HOST_UNAVAILABLE" || error.code === "HEARTBEAT_TIMEOUT" || error.code === "HOST_TIMEOUT";
	}
	const candidate = error && typeof error === "object" ? error : {};
	if (candidate.retryable === true) return true;
	if (candidate.retryable === false) return false;
	const status = candidate.statusCode ?? candidate.status;
	if (status === 429 || (Number.isInteger(status) && status >= 500 && status <= 599)) return true;
	const code = typeof candidate.code === "string" ? candidate.code.toUpperCase() : "";
	if (["ECONNRESET", "ECONNREFUSED", "ETIMEDOUT", "EAI_AGAIN", "UNAVAILABLE", "TEMPORARILY_UNAVAILABLE"].includes(code)) return true;
	const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
	return /timeout|timed out|temporar|rate limit|too many requests|overloaded|socket hang up/i.test(message);
}

function validateHost(host) {
	if (!host || typeof host !== "object") throw new ExecutorError("INVALID_HOST", "host adapter is required");
	for (const method of HOST_METHODS) {
		if (typeof host[method] !== "function") throw new ExecutorError("INVALID_HOST", "host." + method + " is required");
	}
	return host;
}

function snapshotProgress(progress) {
	const normalized = normalizeTaskProgress(progress);
	return Object.freeze({ ...normalized });
}

function snapshotTask(record) {
	return Object.freeze({
		taskId: record.taskId,
		sessionId: record.sessionId,
		state: record.state,
		attempt: record.attempt,
		maxAttempts: record.maxAttempts,
		requestId: record.requestId,
		progress: snapshotProgress(record.progress),
		lastHeartbeatAt: record.lastHeartbeatAt,
		startedAt: record.startedAt,
		finishedAt: record.finishedAt,
		lastError: record.lastError === "" ? "" : String(record.lastError).slice(0, 500)
	});
}

function withoutUndefined(value) {
	const output = {};
	for (const [key, item] of Object.entries(value)) {
		if (item !== undefined) output[key] = item;
	}
	return output;
}

/**
 * 创建执行器。
 *
 * host 适配器约定：
 * - create({ taskId, agentPreset?, workspaceId? }) → { sessionId }
 * - resume(sessionId) → { sessionId?, agent? }
 * - stop(sessionId) → void | Promise
 * - interrupt(sessionId, reason?) → void | Promise
 * - stop(sessionId, { delete?: boolean }) → void | Promise（delete 只清宿主运行态，不删持久会话）
 * - getStatus(sessionId) → { state?, status?, lastHeartbeatAt?, progress?, job? }
 * - sendTask(sessionId, { taskId, text, ... }) → void | { jobId?, messageId? }（可选）
 * - listJobs({ taskId? } = {}) → Job[]；Job 至少含 jobId/state，可有 sessionId/result/error
 * - cleanupJobs({ before?, states? } = {}) → { removed? } | void
 *
 * gate 可选，形状与 createAutoGate 一致：acquire(projectId, sessionId, config, depth)
 * 返回 {ok:true} 或 {ok:false, reason, retryAfterMs?}；release/cancel 由执行器在结束时调用。
 * gate 只做策略准入，硬并发槽始终由本模块的同步 acquireSlot 保证。
 */
export function createWorkerExecutor(options = {}) {
	if (!options || typeof options !== "object" || Array.isArray(options)) {
		throw new ExecutorError("INVALID_OPTIONS", "executor options must be an object");
	}
	const host = validateHost(options.host);
	const config = normalizeExecutorConfig(options.config);
	const now = typeof options.now === "function" ? options.now : Date.now;
	const gate = options.gate;
	if (gate !== undefined && gate !== null && (typeof gate.acquire !== "function" || typeof gate.release !== "function")) {
		throw new ExecutorError("INVALID_GATE", "gate must provide acquire and release");
	}
	const setTimeoutFn = typeof options.setTimeout === "function" ? options.setTimeout : setTimeout;
	const clearTimeoutFn = typeof options.clearTimeout === "function" ? options.clearTimeout : clearTimeout;
	const onEvent = typeof options.onEvent === "function" ? options.onEvent : () => {};

	const tasks = new Map();
	const sessions = new Map();
	const memo = new Map();
	const waiters = [];
	let activeSlots = 0;
	let disposed = false;

	function emit(type, detail = {}) {
		try { onEvent({ type, at: now(), ...detail }); } catch (error) { /* 观察者不能改变执行结果 */ }
	}

	function taskKey(taskId) {
		if (typeof taskId !== "string" || taskId.trim() === "") {
			throw new ExecutorError("INVALID_TASK", "taskId must be a non-empty string");
		}
		return taskId.trim();
	}

	function assertActive() {
		if (disposed) throw new ExecutorError("EXECUTOR_DISPOSED", "worker executor has been disposed");
	}

	function publicTask(record) {
		if (record.input) {
			return Object.freeze({
				taskId: record.taskId,
				sessionId: record.sessionId,
				state: "queued",
				attempt: 0,
				maxAttempts: config.maxAttempts,
				requestId: record.requestId,
				progress: snapshotProgress(record.input.progress),
				lastHeartbeatAt: undefined,
				startedAt: undefined,
				finishedAt: undefined,
				lastError: ""
			});
		}
		return snapshotTask(record);
	}

	function publicSession(record) {
		return Object.freeze({
			taskId: record.taskId,
			sessionId: record.sessionId,
			state: record.state,
			attempt: record.attempt,
			lastHeartbeatAt: record.lastHeartbeatAt,
			progress: snapshotProgress(record.progress),
			startedAt: record.startedAt,
			finishedAt: record.finishedAt
		});
	}

	function setTaskState(record, state, extra = {}) {
		record.state = state;
		Object.assign(record, extra);
		emit("task.state", { taskId: record.taskId, state, attempt: record.attempt });
	}

	/** 同步占槽，检查与 increments 之间没有 await，任何调度器都无法突破硬上限。 */
	function acquireSlot() {
		if (disposed) return { ok: false, reason: "disposed" };
		if (activeSlots >= config.maxConcurrent) return { ok: false, reason: "concurrent" };
		activeSlots += 1;
		return { ok: true };
	}

	function releaseSlot() {
		activeSlots = Math.max(0, activeSlots - 1);
	}

	function pump() {
		while (!disposed && activeSlots < config.maxConcurrent && waiters.length > 0) {
			const waiter = waiters.shift();
			if (waiter.settled) continue;
			const slot = acquireSlot();
			if (!slot.ok) {
				waiters.unshift(waiter);
				break;
			}
			waiter.settled = true;
			waiter.release = releaseSlot;
			waiter.resolve({ ok: true, release: releaseSlot });
		}
	}

	function waitForSlot(signal, currentTaskId) {
		if (activeSlots < config.maxConcurrent && waiters.length === 0 && !disposed) {
			const slot = acquireSlot();
			if (slot.ok) return Promise.resolve({ ok: true, release: releaseSlot });
		}
		if (disposed) return Promise.resolve({ ok: false, reason: "disposed" });
		return new Promise((resolve, reject) => {
			const waiter = { resolve, reject, signal, settled: false, release: undefined, taskId: currentTaskId };
			const onAbort = () => {
				if (waiter.settled) return;
				waiter.settled = true;
				const index = waiters.indexOf(waiter);
				if (index >= 0) waiters.splice(index, 1);
				resolve({ ok: false, reason: "aborted" });
			};
			waiter.onAbort = onAbort;
			if (signal) {
				if (signal.aborted) { onAbort(); return; }
				signal.addEventListener("abort", onAbort, { once: true });
			}
			waiters.push(waiter);
			pump();
		});
	}

	function releaseSlotRecord(record) {
		if (record.slotReleased) return;
		record.slotReleased = true;
		if (record.slot && typeof record.slot.release === "function") record.slot.release();
		else releaseSlot();
		pump();
	}

	function releaseWaiter(waiter) {
		if (waiter.settled) return;
		waiter.settled = true;
		if (waiter.signal && waiter.onAbort) waiter.signal.removeEventListener("abort", waiter.onAbort);
		if (waiter.release) waiter.release();
		waiter.resolve({ ok: false, reason: "released" });
	}

	function pruneMemo(at) {
		for (const [key, entry] of memo) {
			if (config.memoTtlMs > 0 && at - entry.at >= config.memoTtlMs) memo.delete(key);
		}
		while (memo.size > config.memoMaxEntries) memo.delete(memo.keys().next().value);
	}

	function remember(requestId, fingerprint, entry) {
		pruneMemo(now());
		memo.set(requestId, { fingerprint, at: now(), ...entry });
	}

	function memoResult(requestId, fingerprint) {
		pruneMemo(now());
		const entry = memo.get(requestId);
		if (entry === undefined) return undefined;
		if (entry.fingerprint !== fingerprint) {
			throw new ExecutorError("REQUEST_ID_REUSED", "requestId was already used with a different payload");
		}
		if (entry.kind === "completed") return { replayed: true, ...entry.result };
		return entry.promise;
	}

	function wait(ms, signal) {
		if (ms <= 0) return Promise.resolve();
		return new Promise((resolve, reject) => {
			const timer = setTimeoutFn(resolve, ms);
			if (timer && typeof timer.unref === "function") timer.unref();
			const onAbort = () => {
				clearTimeoutFn(timer);
				if (signal) signal.removeEventListener("abort", onAbort);
				reject(new ExecutorError("ABORTED", "task aborted during retry backoff"));
			};
			if (signal) {
				if (signal.aborted) { onAbort(); return; }
				signal.addEventListener("abort", onAbort, { once: true });
			}
		});
	}

	function abortError() {
		return new ExecutorError("ABORTED", "task execution was aborted");
	}

	function timeoutError(operation) {
		return new ExecutorError("HOST_TIMEOUT", "host operation timed out: " + operation);
	}

	/** 每次 host 调用独立超时；timeout 是 unknown，绝不盲目重放非幂等动作。 */
	async function callHost(operation, invoke, signal, timeoutMs = config.operationTimeoutMs) {
		if (signal && signal.aborted) throw abortError();
		let timer;
		const timeout = new Promise((resolve, reject) => {
			timer = setTimeoutFn(() => reject(timeoutError(operation)), timeoutMs);
			if (timer && typeof timer.unref === "function") timer.unref();
		});
		const onAbort = () => reject(abortError());
		if (signal) signal.addEventListener("abort", onAbort, { once: true });
		try {
			return await Promise.race([Promise.resolve().then(invoke), timeout]);
		} catch (error) {
			if (error instanceof ExecutorError) throw error;
			const wrapped = new ExecutorError(operation === "getStatus" ? "HEARTBEAT_TIMEOUT" : "HOST_UNAVAILABLE", "host " + operation + " failed: " + (error && error.message ? String(error.message) : String(error)), { cause: error });
			wrapped.retryable = operation !== "getStatus" && isRetryableError(error);
			wrapped.statusCode = error && error.statusCode;
			throw wrapped;
		} finally {
			clearTimeoutFn(timer);
			if (signal) signal.removeEventListener("abort", onAbort);
		}
	}

	function findExistingSession(taskId, sessionId) {
		const byTask = sessions.get(taskId);
		if (byTask && byTask.sessionId === sessionId) return byTask;
		if (sessionId) {
			for (const candidate of sessions.values()) {
				if (candidate.sessionId === sessionId) return candidate;
			}
		}
		return undefined;
	}

	async function ensureSession(record, task, signal) {
		const existing = findExistingSession(record.taskId, task.sessionId);
		if (existing) {
			if (existing.state === "stopping" || existing.state === "failed") {
				throw new ExecutorError("SESSION_UNAVAILABLE", "worker session is not recoverable", { taskId: record.taskId });
			}
			record.sessionId = existing.sessionId;
			record.lastHeartbeatAt = existing.lastHeartbeatAt;
			record.progress = snapshotProgress(existing.progress);
			return { session: existing, created: false, sessionId: existing.sessionId };
		}
		let sessionId = typeof task.sessionId === "string" ? task.sessionId.trim() : "";
		let created = false;
		if (sessionId === "") {
			const result = await callHost("create", () => host.create(withoutUndefined({
				taskId: record.taskId,
				agentPreset: task.agentPreset,
				workspaceId: task.workspaceId
			})), signal);
			sessionId = result && typeof result.sessionId === "string" ? result.sessionId.trim() : "";
			if (sessionId === "") throw new ExecutorError("INVALID_HOST_RESULT", "host.create returned no sessionId");
			created = true;
		} else {
			await callHost("resume", () => host.resume(sessionId), signal);
		}
		const session = {
			taskId: record.taskId,
			sessionId,
			state: "idle",
			attempt: record.attempt,
			lastHeartbeatAt: now(),
			progress: snapshotProgress(record.progress),
			startedAt: record.startedAt,
			finishedAt: now()
		};
		sessions.set(record.taskId, session);
		record.sessionId = sessionId;
		record.lastHeartbeatAt = session.lastHeartbeatAt;
		emit("session." + (created ? "created" : "resumed"), { taskId: record.taskId, sessionId });
		return { session, created, sessionId };
	}

	function timeoutTimer(callback, ms) {
		const timer = setTimeoutFn(callback, ms);
		if (timer && typeof timer.unref === "function") timer.unref();
		return timer;
	}

	function clearHeartbeat(record) {
		if (record.heartbeatTimer) clearTimeoutFn(record.heartbeatTimer);
		record.heartbeatTimer = undefined;
	}

	function startHeartbeat(record) {
		clearHeartbeat(record);
		const beat = () => {
			if (record.finished || record.state !== "running") return;
			const statusAt = now();
			Promise.resolve()
				.then(() => host.getStatus(record.sessionId))
				.then((status) => {
					if (record.finished || record.state !== "running") return;
					const row = status && typeof status === "object" ? status : {};
					record.lastHeartbeatAt = statusAt;
					if (row.progress !== undefined) record.progress = snapshotProgress(row.progress);
					const phase = terminalPhase(row.state ?? row.status);
					if (phase && (record.state === "running" || record.state === "waiting") && record.resolveRetry) {
						record.resolveRetry(new ExecutorError("TASK_" + phase.toUpperCase(), "worker ended before reporting a job", { outcome: phase }));
						return;
					}
					record.heartbeatTimer = timeoutTimer(beat, config.heartbeatIntervalMs);
				})
				.catch(() => {
					if (record.finished || record.state !== "running") return;
					record.lastHeartbeatAt = statusAt;
					record.heartbeatTimer = timeoutTimer(beat, config.heartbeatIntervalMs);
				});
		};
		record.heartbeatTimer = timeoutTimer(beat, config.heartbeatIntervalMs);
	}

	function expireHeartbeats() {
		for (const record of tasks.values()) {
			if (record.finished || record.state !== "running") continue;
			if (now() - record.lastHeartbeatAt <= config.heartbeatTimeoutMs) continue;
			record.heartbeatExpired = true;
			record.resolveRetry(new ExecutorError("HEARTBEAT_TIMEOUT", "worker heartbeat timed out"));
		}
	}

	function updateProgress(record, progress) {
		const normalized = snapshotProgress(progress);
		record.progress = normalized;
		const session = sessions.get(record.taskId);
		if (session) session.progress = normalized;
		emit("task.progress", { taskId: record.taskId, progress: normalized });
		return normalized;
	}

	async function stopSessionRecord(record, reason, signal) {
		if (!record.sessionId) return;
		const session = sessions.get(record.taskId);
		if (!session || (session.state !== "starting" && session.state !== "running" && session.state !== "waiting" && session.state !== "idle")) return;
		session.state = "stopping";
		try {
			await callHost("stop", () => host.stop(record.sessionId, { delete: false }), signal);
			session.state = "stopped";
			session.finishedAt = now();
			emit("session.stopped", { taskId: record.taskId, sessionId: record.sessionId, reason });
		} catch (error) {
			session.state = "failed";
			session.finishedAt = now();
			emit("session.stop-failed", { taskId: record.taskId, sessionId: record.sessionId, reason, error: error.message });
		}
	}

	async function executeTask(record, task, signal) {
		let lastError;
		for (let attempt = 1; attempt <= config.maxAttempts; attempt += 1) {
			if (signal && signal.aborted) throw abortError();
			record.attempt = attempt;
			record.heartbeatExpired = false;
			setTaskState(record, "starting", { lastError: "" });
			let acquiredGate = false;
			try {
				const session = await ensureSession(record, task, signal);
				if (gate) {
					const projectId = typeof task.projectId === "string" && task.projectId !== "" ? task.projectId : record.taskId;
					const decision = gate.acquire(projectId, session.sessionId, task.autoConfig, task.depth ?? 0);
					if (!decision || decision.ok !== true) {
						const reason = decision && decision.reason ? decision.reason : "rejected";
						const error = new ExecutorError("GATE_REJECTED", "dispatch gate rejected task: " + reason, { reason, retryAfterMs: decision && decision.retryAfterMs });
						error.retryable = false;
						throw error;
					}
					acquiredGate = true;
				}
				session.state = "running";
				setTaskState(record, "running", { lastHeartbeatAt: now() });
				startHeartbeat(record);
				const taskText = typeof task.text === "string" ? task.text : typeof task.message === "string" ? task.message : "";
				let sent;
				if (taskText.trim() !== "") {
					if (typeof host.sendTask !== "function") throw new ExecutorError("SEND_TASK_UNAVAILABLE", "host.sendTask is required when task text is provided");
					const payload = withoutUndefined({
						taskId: record.taskId,
						text: taskText,
						requestId: record.requestId,
						agentPreset: task.agentPreset,
						workspaceId: task.workspaceId
					});
					sent = await callHost("sendTask", () => host.sendTask(session.sessionId, payload), signal);
				}
				const status = await callHost("getStatus", () => host.getStatus(session.sessionId), signal);
				const row = status && typeof status === "object" ? status : {};
				const state = typeof row.state === "string" ? row.state : typeof row.status === "string" ? row.status : "idle";
				if (row.progress !== undefined) updateProgress(record, row.progress);
				const job = row.job && typeof row.job === "object" ? row.job : row;
				const jobId = job.jobId ?? (sent && sent.jobId) ?? task.jobId;
				if (!jobId && !terminalPhase(job.state ?? job.status) && !["idle", "ready", "stopped"].includes(state)) {
					throw new ExecutorError("INVALID_HOST_RESULT", "host.getStatus returned neither jobId nor a terminal state");
				}
				record.jobId = jobId === undefined ? undefined : String(jobId);
				record.stateBeforeWait = state;
				const finished = jobId === undefined
					? { cancelled: false, outcome: { phase: "succeeded", result: row.result, progress: row.progress } }
					: await waitForJob(record, session, job, signal);
				if (finished.cancelled) {
					throw new ExecutorError("ABORTED", "worker job was cancelled", { outcome: "cancelled" });
				}
				const outcome = finished.outcome;
				record.result = finished.result;
				record.progress = snapshotProgress(outcome.progress ?? record.progress);
				if (outcome.phase !== "succeeded") {
					const failure = new ExecutorError("TASK_" + String(outcome.phase).toUpperCase(), outcome.error && outcome.error.message ? outcome.error.message : String(outcome.error || ("worker job " + outcome.phase)), { outcome: outcome.phase });
					failure.retryable = outcome.phase === "retrying";
					throw failure;
				}
				setTaskState(record, "idle", { finishedAt: now(), lastError: "" });
				session.state = "idle";
				session.progress = record.progress;
				session.finishedAt = record.finishedAt;
				return { ok: true, taskId: record.taskId, sessionId: record.sessionId, result: record.result, progress: snapshotProgress(record.progress), attempts: attempt };
			} catch (error) {
				if (error instanceof ExecutorError && error.code === "HEARTBEAT_TIMEOUT") record.heartbeatExpired = true;
				lastError = error instanceof Error ? error : new Error(String(error));
				record.lastError = lastError.message;
				setTaskState(record, "failed", { finishedAt: now() });
				await stopSessionRecord(record, "attempt-failed", signal);
				const retryable = !record.heartbeatExpired
					&& !(error instanceof ExecutorError && (error.code === "ABORTED" || error.code === "GATE_REJECTED" || error.code === "SESSION_UNAVAILABLE"))
					&& isRetryableError(error);
				if (!retryable || attempt >= config.maxAttempts) throw error;
				record.pendingAttempt = attempt + 1;
				setTaskState(record, "waiting");
				record.heartbeatTimer = timeoutTimer(() => {
					if (!record.finished && !(signal && signal.aborted)) {
						record.heartbeatExpired = true;
						if (record.resolveRetry) record.resolveRetry(new ExecutorError("HEARTBEAT_TIMEOUT", "worker heartbeat timed out"));
					}
				}, config.heartbeatTimeoutMs);
				emit("task.retry", { taskId: record.taskId, attempt: attempt + 1, delayMs: retryDelayMs(attempt, config), error: lastError.message });
				await wait(retryDelayMs(attempt, config), signal);
			} finally {
				clearHeartbeat(record);
				if (acquiredGate) {
					const gateProjectId = typeof task.projectId === "string" && task.projectId !== "" ? task.projectId : record.taskId;
					gate.release(gateProjectId);
				}
			}
		}
		throw lastError || new ExecutorError("TASK_FAILED", "worker task failed");
	}

	function terminalPhase(state) {
		const normalized = typeof state === "string" ? state.trim().toLowerCase().replace(/[\s-]+/g, "_") : "";
		const aliases = {
			completed: "succeeded", complete: "succeeded", done: "succeeded", success: "succeeded", succeeded: "succeeded",
			failed: "failed", failure: "failed", error: "failed",
			cancelled: "cancelled", canceled: "cancelled", aborted: "cancelled",
			interrupted: "failed"
		};
		return aliases[normalized];
	}

	function waitForJob(record, session, job, signal) {
		const terminal = terminalPhase(job.state ?? job.status);
		if (terminal) {
			return Promise.resolve({
				cancelled: terminal === "cancelled",
				outcome: {
					phase: terminal,
					result: job.result,
					error: job.error && job.error.message ? job.error.message : job.error,
					progress: job.progress
				}
			});
		}
		return new Promise((resolve, reject) => {
			let pollTimer;
			let settled = false;
			let heartbeatDeadline = now() + config.heartbeatTimeoutMs;
			const finish = (callback, value) => {
				if (settled) return;
				settled = true;
				clearTimeoutFn(pollTimer);
				if (signal) signal.removeEventListener("abort", onAbort);
				record.resolveRetry = undefined;
				callback(value);
			};
			const fail = (error) => {
				record.heartbeatExpired = !(error instanceof ExecutorError && error.code === "ABORTED");
				finish(reject, error);
			};
			const onAbort = () => fail(abortError());
			const poll = () => {
				if (settled) return;
				Promise.resolve()
					.then(() => host.getStatus(session.sessionId))
					.then((status) => {
						if (settled) return;
						const row = status && typeof status === "object" ? status : {};
						const rowJob = row.job && typeof row.job === "object" ? row.job : row;
						heartbeatDeadline = now() + config.heartbeatTimeoutMs;
						record.lastHeartbeatAt = now();
						if (row.progress !== undefined) updateProgress(record, row.progress);
						const phase = terminalPhase(rowJob.state ?? rowJob.status);
						if (!phase) {
							pollTimer = timeoutTimer(poll, config.heartbeatIntervalMs);
							return;
						}
						finish(resolve, {
							cancelled: phase === "cancelled",
							outcome: { phase, result: rowJob.result, error: rowJob.error, progress: rowJob.progress }
						});
					})
					.catch(fail);
			};
			record.resolveRetry = (error) => fail(error);
			if (signal) {
				if (signal.aborted) { onAbort(); return; }
				signal.addEventListener("abort", onAbort, { once: true });
			}
			pollTimer = timeoutTimer(() => fail(new ExecutorError("HEARTBEAT_TIMEOUT", "worker heartbeat timed out")), config.heartbeatTimeoutMs);
			poll();
		});
	}

	function releaseTask(record) {
		releaseSlotRecord(record);
	}

	function execute(record, task, signal) {
		return executeTask(record, task, signal)
			.then((result) => {
				record.finished = true;
				clearHeartbeat(record);
				remember(record.requestId, record.fingerprint, { kind: "completed", result });
				emit("task.completed", { taskId: record.taskId, requestId: record.requestId, attempts: record.attempt });
				return { ...result, replayed: false };
			})
			.catch((error) => {
				record.finished = true;
				if (error instanceof ExecutorError && error.code === "HEARTBEAT_TIMEOUT") record.heartbeatExpired = true;
				clearHeartbeat(record);
				const failure = error instanceof Error ? error : new Error(String(error));
				const timeout = record.heartbeatExpired || failure.code === "HEARTBEAT_TIMEOUT";
				const outcome = failure instanceof ExecutorError && TASK_OUTCOMES.includes(failure.details.outcome)
					? failure.details.outcome
					: failure.code === "ABORTED" ? "interrupted" : timeout || failure.code === "HOST_TIMEOUT" ? "timeout" : "failed";
				const result = { ok: false, taskId: record.taskId, requestId: record.requestId, sessionId: record.sessionId, code: failure.code || "TASK_FAILED", error: failure.message.slice(0, 500), outcome, attempts: record.attempt, replayed: false };
				setTaskState(record, outcome === "interrupted" ? "idle" : "failed", { finishedAt: now(), lastError: result.error });
				remember(record.requestId, record.fingerprint, { kind: "completed", result });
				emit("task.failed", { taskId: record.taskId, requestId: record.requestId, code: result.code, outcome });
				return result;
			})
			.finally(() => {
				releaseTask(record);
				tasks.delete(record.taskId);
			});
	}

	/**
	 * 启动/恢复一个 per-task worker 并等待终态。同 requestId 并发调用共享 Promise；
	 * 已完成请求在 TTL 内回放。不同 taskId 同时使用同 sessionId 会明确拒绝。
	 */
	async function runTask(input = {}) {
		assertActive();
		if (!input || typeof input !== "object" || Array.isArray(input)) throw new ExecutorError("INVALID_TASK", "task input must be an object");
		const taskId = taskKey(input.taskId);
		const requestId = requireRequestId(input.requestId);
		const fingerprint = stableFingerprint(input);
		const replay = memoResult(requestId, fingerprint);
		if (replay) return replay;
		const current = tasks.get(taskId);
		if (current && !current.finished) {
			if (current.requestId !== requestId || current.fingerprint !== fingerprint) {
				throw new ExecutorError("TASK_ALREADY_RUNNING", "task is already running with another request", { taskId });
			}
			return current.promise;
		}
		const sessionId = typeof input.sessionId === "string" ? input.sessionId.trim() : "";
		const owner = findExistingSession(taskId, sessionId);
		if (owner && owner.taskId !== taskId) {
			throw new ExecutorError("SESSION_IN_USE", "worker session already belongs to another task", { taskId: owner.taskId });
		}
		const pending = { taskId, requestId, fingerprint, sessionId, input };
		const startup = waitForSlot(input.signal, taskId).then((slot) => {
			if (!slot.ok) {
				const error = new ExecutorError(slot.reason === "aborted" ? "ABORTED" : "EXECUTOR_DISPOSED", slot.reason === "aborted" ? "task aborted while waiting for a worker slot" : "worker executor has been disposed");
				return { ok: false, taskId, requestId, code: error.code, error: error.message, outcome: "interrupted", attempts: 0, replayed: false };
			}
			if (disposed) {
				slot.release();
				return { ok: false, taskId, requestId, code: "EXECUTOR_DISPOSED", error: "worker executor has been disposed", outcome: "interrupted", attempts: 0, replayed: false };
			}
			const record = {
				taskId, requestId, fingerprint, sessionId,
				state: "starting", attempt: 0, maxAttempts: config.maxAttempts,
				progress: snapshotProgress(input.progress), lastHeartbeatAt: now(),
				startedAt: now(), finishedAt: null, lastError: "", result: undefined,
				finished: false, slotReleased: false, slot, signal: input.signal, heartbeatTimer: undefined
			};
			tasks.set(taskId, record);
			pending.record = record;
			record.promise = execute(record, input, input.signal);
			return record.promise;
		});
		pending.promise = Promise.resolve(startup).finally(() => {
			if (tasks.get(taskId) === pending) tasks.delete(taskId);
		});
		tasks.set(taskId, pending);
		remember(requestId, fingerprint, { kind: "inflight", promise: pending.promise });
		emit("task.started", { taskId, requestId });
		return pending.promise;
	}

	/** 显式停止并删除 per-task worker；已结束会话重复停止是幂等 no-op。 */
	async function stopWorker(taskOrSessionId, reason = "manual") {
		const key = taskOrSessionId && typeof taskOrSessionId === "object" ? taskOrSessionId.taskId : taskOrSessionId;
		const taskId = taskKey(key);
		const record = tasks.get(taskId);
		const session = sessions.get(taskId) || (record && record.sessionId ? findExistingSession(taskId, record.sessionId) : undefined);
		if (record) {
			record.finished = true;
			clearHeartbeat(record);
			if (record.resolveRetry) record.resolveRetry(new ExecutorError("ABORTED", "worker stopped: " + reason));
		}
		if (session) {
			await stopSessionRecord(record || { taskId, sessionId: session.sessionId }, reason, record && record.signal);
			sessions.delete(taskId);
		}
		emit("worker.stopped", { taskId, sessionId: session && session.sessionId, reason });
		return { taskId, sessionId: session ? session.sessionId : undefined, stopped: Boolean(session) };
	}

	/** 请求当前 job 中断；宿主负责真正取消，执行器随后按终态回收槽位。 */
	async function interruptWorker(taskOrSessionId, reason = "manual") {
		const key = taskOrSessionId && typeof taskOrSessionId === "object" ? taskOrSessionId.taskId : taskOrSessionId;
		const taskId = taskKey(key);
		const record = tasks.get(taskId);
		const session = sessions.get(taskId) || (record && findExistingSession(taskId, record.sessionId));
		if (!session) throw new ExecutorError("SESSION_NOT_FOUND", "worker session not found", { taskId });
		await callHost("interrupt", () => host.interrupt(session.sessionId, reason));
		emit("worker.interrupted", { taskId, sessionId: session.sessionId, reason });
		return { taskId, sessionId: session.sessionId, interrupted: true };
	}

	/** 后台维护：停掉过期空闲会话、清理宿主历史 job，并驱逐过期幂等记录。 */
	async function cleanup() {
		const at = now();
		const stopped = [];
		for (const session of sessions.values()) {
			if (session.state !== "idle" || session.finishedAt === null || at - session.finishedAt < config.idleTtlMs) continue;
			const result = await stopWorker(session.taskId, "idle-ttl");
			if (result.stopped) stopped.push(result);
		}
		const cleaned = await callHost("cleanupJobs", () => host.cleanupJobs({ before: at - config.memoTtlMs }));
		pruneMemo(at);
		emit("executor.cleanup", { stopped: stopped.length, cleaned });
		return { stopped, cleaned };
	}

	function startMaintenance() {
		const intervalMs = Math.max(config.heartbeatIntervalMs, config.heartbeatTimeoutMs);
		const timer = timeoutTimer(() => {
			expireHeartbeats();
			cleanup().catch((error) => emit("executor.cleanup-failed", { error: error.message }));
		}, intervalMs);
		return timer;
	}

	const maintenanceTimer = startMaintenance();

	return Object.freeze({
		config: Object.freeze({ ...config }),
		runTask,
		/** 只创建/恢复会话，不获取执行槽、不派任务。 */
		async startWorker(input = {}) {
			assertActive();
			if (!input || typeof input !== "object" || Array.isArray(input)) throw new ExecutorError("INVALID_TASK", "task input must be an object");
			const taskId = taskKey(input.taskId);
			const existing = sessions.get(taskId);
			if (existing) return { taskId, sessionId: existing.sessionId, created: false, resumed: false };
			const controller = new AbortController();
			const record = { taskId, sessionId: input.sessionId || "", attempt: 0, state: "starting", progress: snapshotProgress(input.progress), lastHeartbeatAt: now(), startedAt: now(), finishedAt: null, heartbeatTimer: undefined, resolveRetry: undefined };
			const result = await ensureSession(record, input, controller.signal);
			return { taskId, sessionId: result.sessionId, created: result.created, resumed: !result.created };
		},
		stopWorker,
		interruptWorker,
		cleanup,
		acquireSlot,
		getTask(taskId) {
			const record = tasks.get(taskKey(taskId));
			return record ? publicTask(record) : undefined;
		},
		getSession(taskOrSessionId) {
			const key = taskOrSessionId && typeof taskOrSessionId === "object" ? taskOrSessionId.taskId : taskOrSessionId;
			const record = sessions.get(taskKey(key));
			return record ? publicSession(record) : undefined;
		},
		listSessions() { return Array.from(sessions.values(), publicSession); },
		listTasks() { return Array.from(tasks.values(), publicTask); },
		activeSlots() { return activeSlots; },
		queuedTasks() { return waiters.filter((waiter) => !waiter.settled).length; },
		/** 测试/宿主卸载时释放定时器并中断在途任务；不删除持久会话。 */
		async dispose() {
			if (disposed) return;
			disposed = true;
			clearTimeoutFn(maintenanceTimer);
			for (const waiter of waiters.splice(0)) releaseWaiter(waiter);
			const running = Array.from(tasks.values());
			await Promise.all(running.map((record) => stopWorker(record.taskId, "executor-disposed")));
			emit("executor.disposed", {});
		}
	});
}
