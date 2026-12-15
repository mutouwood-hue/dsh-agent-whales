import { SourceError, SOURCE_ERROR_CODES, sanitizeSourceText } from "./errors.js";

export const SOURCE_EVENT_SCHEMA_VERSION = 1;
export const CANDIDATE_INTENT = Object.freeze({ kind: "candidate", autoCreate: false, requiresConfirmation: true });
const SENSITIVE_KEY = /(?:token|secret|password|passwd|authorization|credential|api[-_]?key|cookie)/i;
const MAX_METADATA_DEPTH = 4;
const MAX_METADATA_KEYS = 64;

function text(value, maxLength) {
	if (value === undefined || value === null) return "";
	return sanitizeSourceText(String(value), [], maxLength);
}

function isoOrNull(value) {
	if (value === undefined || value === null || value === "") return null;
	const at = value instanceof Date ? value.getTime() : Date.parse(String(value));
	return Number.isFinite(at) ? new Date(at).toISOString() : null;
}

function safeMetadata(value, depth = 0, seen = new Set()) {
	if (value === undefined || value === null) return {};
	if (depth > MAX_METADATA_DEPTH || typeof value !== "object") return {};
	if (seen.has(value)) return {};
	seen.add(value);
	const output = Array.isArray(value) ? [] : {};
	const entries = Array.isArray(value) ? value.entries() : Object.entries(value);
	let count = 0;
	for (const [key, item] of entries) {
		if (count >= MAX_METADATA_KEYS) break;
		if (!Array.isArray(value) && SENSITIVE_KEY.test(String(key))) continue;
		if (item === undefined || typeof item === "function" || typeof item === "symbol") continue;
		if (item !== null && typeof item === "object") {
			output[key] = safeMetadata(item, depth + 1, seen);
		} else if (typeof item === "string") {
			output[key] = text(item, 1000);
		} else if (typeof item === "number" && Number.isFinite(item)) {
			output[key] = item;
		} else if (typeof item === "boolean") {
			output[key] = item;
		}
		count += 1;
	}
	seen.delete(value);
	return output;
}

function cleanRecommendation(raw, title) {
	const source = raw !== null && typeof raw === "object" ? raw : {};
	return Object.freeze({
		title: text(source.title || title || "评估外部事件", 160),
		description: text(source.description || source.summary, 4000),
		reason: text(source.reason || "来自外部 Source 的候选，需要人工确认", 500),
		...(source.priority === undefined ? {} : { priority: text(source.priority, 20) })
	});
}

/**
 * 所有 Source 唯一允许产出的事件形状。intent 固定为 candidate，永远不携带 taskId / owner /
 * status，也不提供 autoCreate=true 的路径；接入方可以展示推荐，但必须另走人工建任务流程。
 */
export function createCandidateEvent(input) {
	if (!input || typeof input !== "object") throw new SourceError(SOURCE_ERROR_CODES.SOURCE_INVALID, "source event must be an object");
	const sourceId = text(input.sourceId, 160);
	const kind = text(input.kind, 120);
	const id = text(input.id, 300);
	const title = text(input.title, 300);
	if (sourceId === "" || kind === "" || id === "" || title === "") {
		throw new SourceError(SOURCE_ERROR_CODES.SOURCE_INVALID, "source event requires sourceId, kind, id and title");
	}
	const now = input.now || Date.now();
	const event = {
		schemaVersion: SOURCE_EVENT_SCHEMA_VERSION,
		id,
		sourceId,
		kind,
		externalId: text(input.externalId || id, 200),
		occurredAt: isoOrNull(input.occurredAt),
		observedAt: new Date(Number.isFinite(now) ? now : Date.now()).toISOString(),
		title,
		summary: text(input.summary || input.body, 2000),
		url: text(input.url, 2048),
		projectId: text(input.projectId, 160),
		actor: Object.freeze({
			id: text(input.actor && input.actor.id, 200),
			displayName: text(input.actor && (input.actor.displayName || input.actor.login || input.actor.name), 200)
		}),
		resource: Object.freeze({
			type: text(input.resource && input.resource.type, 80),
			id: text(input.resource && input.resource.id, 200),
			url: text(input.resource && input.resource.url, 2048)
		}),
		intent: CANDIDATE_INTENT,
		recommendation: cleanRecommendation(input.recommendation, title),
		metadata: safeMetadata(input.metadata)
	};
	return Object.freeze(event);
}

/** Runtime 的边界清洗：即使某个连接器误传 task / autoCreate，也不会把它带进事件流。 */
export function normalizeSourceEvent(raw, options = {}) {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
		throw new SourceError(SOURCE_ERROR_CODES.SOURCE_INVALID, "source returned a non-object event");
	}
	const sourceId = options.sourceId || raw.sourceId;
	const recommendation = raw.recommendation || {
		title: raw.title,
		description: raw.summary || raw.body,
		reason: "来自外部 Source 的候选，需要人工确认"
	};
	const observedAt = options.now !== undefined ? options.now : Date.parse(raw.observedAt);
	return createCandidateEvent({
		...raw,
		sourceId,
		recommendation,
		now: Number.isFinite(observedAt) ? observedAt : Date.now()
	});
}

export function candidateEventId(...parts) {
	return parts.map((part) => String(part ?? "")).join(":");
}
