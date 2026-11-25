import { SourceError, SOURCE_ERROR_CODES, asSourceError, sanitizeSourceText } from "./errors.js";
import { normalizeSourceEvent } from "./events.js";
import { createSourceState } from "./state.js";

const SOURCE_ID_MAX = 160;

function assertSource(source) {
	if (!source || typeof source !== "object" || Array.isArray(source)) throw new SourceError(SOURCE_ERROR_CODES.SOURCE_INVALID, "source must be an object");
	if (typeof source.id !== "string" || source.id.trim() === "" || source.id.length > SOURCE_ID_MAX) {
		throw new SourceError(SOURCE_ERROR_CODES.SOURCE_INVALID, "source.id must be a non-empty string", { field: "id" });
	}
	if (typeof source.kind !== "string" || source.kind.trim() === "") throw new SourceError(SOURCE_ERROR_CODES.SOURCE_INVALID, "source.kind is required", { field: "kind" });
	if (source.readOnly !== true) throw new SourceError(SOURCE_ERROR_CODES.READ_ONLY_VIOLATION, "source.readOnly must be true", { field: "readOnly" });
	if (typeof source.poll !== "function") throw new SourceError(SOURCE_ERROR_CODES.SOURCE_INVALID, "source.poll must be a function", { field: "poll" });
	if (source.start !== undefined && typeof source.start !== "function") throw new SourceError(SOURCE_ERROR_CODES.SOURCE_INVALID, "source.start must be a function", { field: "start" });
	if (source.stop !== undefined && typeof source.stop !== "function") throw new SourceError(SOURCE_ERROR_CODES.SOURCE_INVALID, "source.stop must be a function", { field: "stop" });
	return source;
}

function normalizePollResult(result) {
	if (Array.isArray(result)) return { events: result, cursor: undefined };
	if (!result || typeof result !== "object" || result.events !== undefined && !Array.isArray(result.events)) {
		throw new SourceError(SOURCE_ERROR_CODES.SOURCE_INVALID, "source.poll must return an array or { events, cursor }", { field: "poll" });
	}
	return { events: result.events || [], cursor: result.cursor };
}

/**
 * Source 运行时：统一 start / poll / stop、事件边界清洗、去重、游标与健康度。
 * 它只把候选事件交给 onEvent；没有、也不会提供建任务 / 改项目 / 写 projects.json 的 API。
 */
export function createSourceRuntime(source, options = {}) {
	assertSource(source);
	const state = options.state || createSourceState({ now: options.now });
	const now = typeof options.now === "function" ? options.now : Date.now;
	const onEvent = typeof options.onEvent === "function" ? options.onEvent : () => {};
	let isStarted = false;
	let isStopped = false;
	let pollPromise = null;
	const pendingEmits = new Set();

	async function ingest(rawEvents) {
		const events = [];
		let duplicateCount = 0;
		for (const raw of rawEvents) {
			const event = normalizeSourceEvent(raw, { sourceId: source.id, now: now() });
			const key = `${source.id}\u0000${event.id}`;
			if (!state.dedupe.claim(key)) {
				duplicateCount += 1;
				continue;
			}
			await onEvent(event);
			events.push(event);
		}
		return { events, duplicateCount };
	}

	function emit(rawEvent) {
		const promise = ingest([rawEvent]).then((result) => result.events[0]).catch((error) => {
			const safe = asSourceError(error);
			state.health.recordFailure(safe);
			if (typeof options.onError === "function") options.onError(safe);
			return undefined;
		}).finally(() => pendingEmits.delete(promise));
		pendingEmits.add(promise);
		return promise;
	}

	async function start() {
		if (isStopped) throw new SourceError(SOURCE_ERROR_CODES.SOURCE_STOPPED, `${source.id} is stopped`, { field: "lifecycle" });
		if (isStarted) return { started: true, alreadyStarted: true };
		const startedAt = now();
		try {
			if (typeof source.start === "function") {
				await source.start({
					cursor: state.cursors.get(source.id),
					emit,
					signal: options.signal,
					reportError(error) {
						const safe = asSourceError(error);
						state.health.recordFailure(safe);
						if (typeof options.onError === "function") options.onError(safe);
					}
				});
			}
			if (pendingEmits.size > 0) await Promise.all(Array.from(pendingEmits));
			isStarted = true;
			state.health.recordStart(now() - startedAt);
			return { started: true, alreadyStarted: false };
		} catch (error) {
			const safe = asSourceError(error);
			state.health.recordFailure(safe);
			throw safe;
		}
	}

	function poll() {
		if (isStopped) return Promise.reject(new SourceError(SOURCE_ERROR_CODES.SOURCE_STOPPED, `${source.id} is stopped`, { field: "lifecycle" }));
		if (pollPromise) return pollPromise;
		pollPromise = (async () => {
			const startedAt = now();
			try {
				const result = normalizePollResult(await source.poll({
					cursor: state.cursors.get(source.id),
					signal: options.signal
				}));
				const ingested = await ingest(result.events);
				if (result.cursor !== undefined) state.cursors.set(source.id, result.cursor);
				state.health.recordSuccess({
					latencyMs: now() - startedAt,
					eventCount: ingested.events.length,
					duplicateCount: ingested.duplicateCount
				});
				return {
					events: ingested.events,
					duplicates: ingested.duplicateCount,
					cursor: state.cursors.get(source.id),
					health: state.health.snapshot()
				};
			} catch (error) {
				const safe = asSourceError(error);
				state.health.recordFailure(safe);
				throw safe;
			}
		})().finally(() => { pollPromise = null; });
		return pollPromise;
	}

	async function stop() {
		if (isStopped) return;
		isStopped = true;
		try {
			if (typeof source.stop === "function") await source.stop();
		} catch (error) {
			const safe = asSourceError(error);
			state.health.recordFailure(safe);
			throw safe;
		} finally {
			state.health.markStopped();
		}
	}

	return {
		id: source.id,
		kind: source.kind,
		start,
		poll,
		stop,
		health: () => state.health.snapshot(),
		state: () => state.snapshot()
	};
}

/** 多 Source 编排器：故障隔离，按 source 返回结果；依旧只产出候选事件。 */
export function createSourceManager(options = {}) {
	const runtimes = new Map();
	const state = options.state || createSourceState({ now: options.now });
	const now = typeof options.now === "function" ? options.now : Date.now;

	function register(source, runtimeOptions = {}) {
		assertSource(source);
		if (runtimes.has(source.id)) throw new SourceError(SOURCE_ERROR_CODES.CONFIG_INVALID, `duplicate source id: ${source.id}`, { field: "id" });
		const runtime = createSourceRuntime(source, {
			state,
			now,
			onEvent: runtimeOptions.onEvent || options.onEvent,
			onError: runtimeOptions.onError || options.onError,
			signal: runtimeOptions.signal || options.signal
		});
		runtimes.set(source.id, runtime);
		return runtime;
	}

	async function startAll() {
		const results = await Promise.all(Array.from(runtimes.values(), async (runtime) => {
			try {
				return { id: runtime.id, ...(await runtime.start()) };
			} catch (error) {
				return { id: runtime.id, started: false, error: asSourceError(error).toJSON() };
			}
		}));
		return results;
	}

	async function pollAll() {
		const settled = await Promise.allSettled(Array.from(runtimes.values(), (runtime) => runtime.poll()));
		const results = [];
		settled.forEach((item, index) => {
			const id = Array.from(runtimes.keys())[index];
			if (item.status === "fulfilled") results.push({ id, ...item.value });
			else results.push({ id, events: [], duplicates: 0, error: asSourceError(item.reason).toJSON() });
		});
		return results;
	}

	async function stop() {
		const settled = await Promise.allSettled(Array.from(runtimes.values(), (runtime) => runtime.stop()));
		return settled.map((item, index) => ({
			id: Array.from(runtimes.keys())[index],
			...(item.status === "rejected" ? { error: asSourceError(item.reason).toJSON() } : {})
		}));
	}

	return {
		register,
		get: (id) => runtimes.get(id),
		ids: () => Array.from(runtimes.keys()),
		startAll,
		pollAll,
		stop,
		snapshot: () => Object.fromEntries(Array.from(runtimes, ([id, runtime]) => [id, runtime.state()]))
	};
}

export { assertSource, sanitizeSourceText };
