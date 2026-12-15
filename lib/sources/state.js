import { SourceError, SOURCE_ERROR_CODES, asSourceError, sanitizeSourceText } from "./errors.js";

const DEFAULT_DEDUPE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const DEFAULT_DEDUPE_MAX_ENTRIES = 20_000;
const DEFAULT_FAILURE_THRESHOLD = 3;

function cloneJson(value) {
	if (value === undefined) return undefined;
	try {
		return JSON.parse(JSON.stringify(value));
	} catch {
		throw new SourceError(SOURCE_ERROR_CODES.STATE_INVALID, "source state must be JSON-serializable", { field: "state" });
	}
}

/** 有界 LRU + TTL 去重。claim 是原子操作，事件流重放不会重复通知接入方。 */
export class EventDeduplicator {
	constructor(options = {}) {
		this.ttlMs = Number.isInteger(options.ttlMs) && options.ttlMs > 0 ? options.ttlMs : DEFAULT_DEDUPE_TTL_MS;
		this.maxEntries = Number.isInteger(options.maxEntries) && options.maxEntries > 0 ? options.maxEntries : DEFAULT_DEDUPE_MAX_ENTRIES;
		this.now = typeof options.now === "function" ? options.now : Date.now;
		this.entries = new Map();
	}

	prune(now = this.now()) {
		for (const [key, at] of this.entries) {
			if (now - at >= this.ttlMs) this.entries.delete(key);
		}
	}

	claim(key) {
		if (typeof key !== "string" || key === "") throw new SourceError(SOURCE_ERROR_CODES.STATE_INVALID, "dedupe key must be a non-empty string", { field: "key" });
		const now = this.now();
		this.prune(now);
		if (this.entries.has(key)) {
			const previousAt = this.entries.get(key);
			this.entries.delete(key);
			this.entries.set(key, previousAt ?? now);
			return false;
		}
		this.entries.set(key, now);
		while (this.entries.size > this.maxEntries) this.entries.delete(this.entries.keys().next().value);
		return true;
	}

	snapshot() {
		this.prune();
		return Array.from(this.entries, ([key, at]) => ({ key, at }));
	}

	restore(entries) {
		this.entries.clear();
		if (!Array.isArray(entries)) return;
		const now = this.now();
		for (const entry of entries) {
			if (!entry || typeof entry.key !== "string" || !Number.isFinite(entry.at)) continue;
			if (now - entry.at >= this.ttlMs) continue;
			this.entries.set(entry.key, entry.at);
		}
		while (this.entries.size > this.maxEntries) this.entries.delete(this.entries.keys().next().value);
	}
}

/** 游标只驻留内存；快照由调用方决定是否落到 projects.json 之外的存储。 */
export class CursorStore {
	constructor(initial = {}) {
		this.cursors = new Map();
		this.restore(initial);
	}

	get(sourceId) {
		return cloneJson(this.cursors.get(sourceId));
	}

	set(sourceId, cursor) {
		if (typeof sourceId !== "string" || sourceId === "") throw new SourceError(SOURCE_ERROR_CODES.STATE_INVALID, "sourceId is required", { field: "sourceId" });
		this.cursors.set(sourceId, cloneJson(cursor));
	}

	snapshot() {
		return cloneJson(Object.fromEntries(this.cursors));
	}

	restore(snapshot) {
		this.cursors.clear();
		if (snapshot === undefined || snapshot === null) return;
		if (typeof snapshot !== "object" || Array.isArray(snapshot)) throw new SourceError(SOURCE_ERROR_CODES.STATE_INVALID, "cursor snapshot must be an object", { field: "cursors" });
		for (const [sourceId, cursor] of Object.entries(snapshot)) this.cursors.set(sourceId, cloneJson(cursor));
	}
}

/** 健康度只记录计数、耗时与脱敏错误，不记录请求头、凭据或外部响应正文。 */
export class HealthTracker {
	constructor(options = {}) {
		this.now = typeof options.now === "function" ? options.now : Date.now;
		this.failureThreshold = Number.isInteger(options.failureThreshold) && options.failureThreshold > 0 ? options.failureThreshold : DEFAULT_FAILURE_THRESHOLD;
		this.state = {
			status: "unknown",
			consecutiveFailures: 0,
			polls: 0,
			eventsEmitted: 0,
			duplicates: 0,
			lastSuccessAt: null,
			lastFailureAt: null,
			lastLatencyMs: null,
			maxLatencyMs: null,
			lastError: null
		};
	}

	recordStart(latencyMs) {
		const latency = Number.isFinite(latencyMs) ? Math.max(0, Math.round(latencyMs)) : null;
		this.state.status = "healthy";
		this.state.lastLatencyMs = latency;
		this.state.maxLatencyMs = latency === null ? this.state.maxLatencyMs : Math.max(this.state.maxLatencyMs || 0, latency);
	}

	recordSuccess(details = {}) {
		const at = this.now();
		const latency = Number.isFinite(details.latencyMs) ? Math.max(0, Math.round(details.latencyMs)) : null;
		this.state.status = "healthy";
		this.state.consecutiveFailures = 0;
		this.state.polls += 1;
		this.state.eventsEmitted += Number.isInteger(details.eventCount) && details.eventCount >= 0 ? details.eventCount : 0;
		this.state.duplicates += Number.isInteger(details.duplicateCount) && details.duplicateCount >= 0 ? details.duplicateCount : 0;
		this.state.lastSuccessAt = at;
		this.state.lastLatencyMs = latency;
		this.state.maxLatencyMs = latency === null ? this.state.maxLatencyMs : Math.max(this.state.maxLatencyMs || 0, latency);
	}

	recordFailure(error) {
		const safe = asSourceError(error);
		this.state.status = "degraded";
		this.state.consecutiveFailures += 1;
		this.state.polls += 1;
		this.state.lastFailureAt = this.now();
		this.state.lastError = {
			code: safe.code,
			message: sanitizeSourceText(safe.message),
			...(safe.status === undefined ? {} : { status: safe.status }),
			...(safe.retryAfterMs === undefined ? {} : { retryAfterMs: safe.retryAfterMs })
		};
		if (this.state.consecutiveFailures >= this.failureThreshold) this.state.status = "error";
	}

	markStopped() {
		this.state.status = "stopped";
	}

	snapshot() {
		return cloneJson(this.state);
	}
}

export function createSourceState(options = {}) {
	const initial = options.initial && typeof options.initial === "object" ? options.initial : {};
	const dedupe = new EventDeduplicator({ now: options.now, ttlMs: options.dedupeTtlMs, maxEntries: options.dedupeMaxEntries });
	dedupe.restore(initial.dedupe);
	const cursors = new CursorStore(initial.cursors || {});
	const health = new HealthTracker({ now: options.now, failureThreshold: options.failureThreshold });
	return {
		cursors,
		dedupe,
		health,
		snapshot() {
			return {
				cursors: cursors.snapshot(),
				dedupe: dedupe.snapshot(),
				health: health.snapshot()
			};
		}
	};
}
