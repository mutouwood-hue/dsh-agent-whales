import { SourceError, SOURCE_ERROR_CODES } from "./errors.js";
import { createCredentialResolver, requireCredential } from "./credentials.js";
import { joinApiUrl, requestReadOnlyJson } from "./http.js";
import { candidateEventId, createCandidateEvent } from "./events.js";

const DEFAULT_PATH = "/api/v1/recommendations";
const DEFAULT_PAGE_SIZE = 50;
const DEFAULT_MAX_PAGES = 5;
const AUTH_STYLES = new Set(["bearer", "api-key", "header"]);

function positiveInt(value, fallback, min, max) {
	const number = Number(value);
	return Number.isInteger(number) && number >= min && number <= max ? number : fallback;
}

function normalizeMspConfig(raw = {}) {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new SourceError(SOURCE_ERROR_CODES.CONFIG_INVALID, "msp config must be an object");
	if (typeof raw.baseUrl !== "string" || raw.baseUrl.trim() === "") throw new SourceError(SOURCE_ERROR_CODES.CONFIG_INVALID, "msp baseUrl is required", { field: "baseUrl" });
	const authStyle = AUTH_STYLES.has(raw.authStyle) ? raw.authStyle : "bearer";
	return {
		id: typeof raw.id === "string" && raw.id.trim() !== "" ? raw.id.trim() : "msp",
		baseUrl: raw.baseUrl,
		path: typeof raw.path === "string" && raw.path.trim() !== "" ? raw.path : DEFAULT_PATH,
		projectId: typeof raw.projectId === "string" ? raw.projectId : "",
		pageSize: positiveInt(raw.pageSize, DEFAULT_PAGE_SIZE, 1, 200),
		maxPages: positiveInt(raw.maxPages, DEFAULT_MAX_PAGES, 1, 20),
		pageParam: typeof raw.pageParam === "string" && raw.pageParam !== "" ? raw.pageParam : "page",
		pageSizeParam: typeof raw.pageSizeParam === "string" && raw.pageSizeParam !== "" ? raw.pageSizeParam : "page_size",
		cursorParam: typeof raw.cursorParam === "string" && raw.cursorParam !== "" ? raw.cursorParam : "cursor",
		sinceParam: typeof raw.sinceParam === "string" ? raw.sinceParam : "updated_since",
		itemsKey: typeof raw.itemsKey === "string" && raw.itemsKey !== "" ? raw.itemsKey : undefined,
		authStyle,
		apiKeyHeader: typeof raw.apiKeyHeader === "string" && raw.apiKeyHeader !== "" ? raw.apiKeyHeader : "X-API-Key",
		requireAuth: raw.requireAuth !== false,
		timeoutMs: positiveInt(raw.timeoutMs, 15_000, 100, 120_000)
	};
}

function authHeaders(credentials, config) {
	if (credentials.token === undefined) return {};
	if (config.authStyle === "bearer") return { authorization: `Bearer ${credentials.token}` };
	return { [config.authStyle === "header" ? config.apiKeyHeader : "X-API-Key"]: credentials.token };
}

function extractPage(payload, itemsKey) {
	if (Array.isArray(payload)) return { items: payload, nextCursor: undefined };
	if (!payload || typeof payload !== "object") throw new SourceError(SOURCE_ERROR_CODES.HTTP_INVALID_RESPONSE, "msp response must be an object or array", { field: "response" });
	const containers = [payload];
	if (payload.data && typeof payload.data === "object" && !Array.isArray(payload.data)) containers.push(payload.data);
	const keys = itemsKey ? [itemsKey] : ["items", "recommendations", "results", "data"];
	for (const container of containers) {
		for (const key of keys) {
			const value = container[key];
			if (Array.isArray(value)) {
				return {
					items: value,
					nextCursor: container.nextCursor ?? container.next_cursor ?? container.nextPageToken ?? container.next_page_token ?? container.cursor ?? (container.meta && (container.meta.nextCursor || container.meta.next_cursor || container.meta.nextPageToken))
				};
			}
		}
	}
	throw new SourceError(SOURCE_ERROR_CODES.HTTP_INVALID_RESPONSE, "msp response has no item collection", { field: "response" });
}

function priorityOf(value) {
	const priority = typeof value === "string" ? value.toLowerCase() : "";
	return ["low", "medium", "high", "urgent"].includes(priority) ? priority : "medium";
}

function recommendationEvent(config, record, now) {
	if (!record || typeof record !== "object" || Array.isArray(record)) throw new SourceError(SOURCE_ERROR_CODES.HTTP_INVALID_RESPONSE, "msp item must be an object", { field: "items" });
	const id = record.id ?? record.recommendationId ?? record.key;
	if (id === undefined || id === null || id === "") throw new SourceError(SOURCE_ERROR_CODES.HTTP_INVALID_RESPONSE, "msp item requires id", { field: "items.id" });
	const title = typeof record.title === "string" && record.title.trim() !== "" ? record.title : `MSP 推荐 ${id}`;
	const description = record.description || record.summary || record.content || "";
	const occurredAt = record.updatedAt || record.updated_at || record.createdAt || record.created_at || now;
	return createCandidateEvent({
		id: candidateEventId("msp", config.id, id, record.updatedAt || record.updated_at || ""),
		sourceId: config.id,
		kind: "msp.recommendation",
		externalId: String(id),
		occurredAt,
		title: `MSP 推荐：${title}`,
		summary: description,
		url: record.url || record.link,
		projectId: record.projectId || config.projectId,
		actor: { id: record.actorId || "", displayName: record.actor || record.author || "" },
		resource: { type: "msp_recommendation", id: String(id), url: record.url || record.link },
		recommendation: {
			title,
			description,
			reason: record.reason || "MSP 返回的推荐只作为候选，需人工确认",
			priority: priorityOf(record.priority)
		},
		metadata: { externalKind: record.kind || record.type, status: record.status, score: record.score },
		now
	});
}

/** MSP 只读推荐连接器：GET 分页，支持 bearer / API key / 自定义头，凭据仅来自 env/settings。 */
export function createMspSource(rawConfig = {}, options = {}) {
	const config = normalizeMspConfig(rawConfig);
	const credentials = createCredentialResolver(options);
	const fetchImpl = options.fetchImpl;
	const now = typeof options.now === "function" ? options.now : Date.now;

	async function poll({ cursor, signal } = {}) {
		const auth = await credentials.msp();
		if (config.requireAuth && auth.token === undefined) requireCredential(auth, "token", config.id);
		const headers = authHeaders(auth, config);
		const previous = cursor && typeof cursor === "object" ? cursor : {};
		const events = [];
		let nextCursor = previous.nextCursor;
		let page = 1;
		let updatedAfter = previous.updatedAfter || null;
		const seenCursors = new Set();
		while (page <= config.maxPages) {
			const url = new URL(joinApiUrl(config.baseUrl, config.path));
			url.searchParams.set(config.pageParam, String(page));
			url.searchParams.set(config.pageSizeParam, String(config.pageSize));
			if (nextCursor !== undefined && nextCursor !== null && nextCursor !== "") url.searchParams.set(config.cursorParam, String(nextCursor));
			else if (previous.updatedAfter && config.sinceParam) url.searchParams.set(config.sinceParam, String(previous.updatedAfter));
			const payload = await requestReadOnlyJson(url.toString(), { fetchImpl, headers, timeoutMs: config.timeoutMs, signal });
			const result = extractPage(payload, config.itemsKey);
			for (const record of result.items) {
				const event = recommendationEvent(config, record, now());
				events.push(event);
				const at = Date.parse(event.occurredAt);
				if (Number.isFinite(at)) updatedAfter = updatedAfter ? new Date(Math.max(Date.parse(updatedAfter), at)).toISOString() : new Date(at).toISOString();
			}
			const following = result.nextCursor;
			if (following === undefined || following === null || following === "") {
				nextCursor = undefined;
				break;
			}
			const key = String(following);
			if (seenCursors.has(key)) throw new SourceError(SOURCE_ERROR_CODES.HTTP_INVALID_RESPONSE, "msp pagination cursor repeated", { field: "cursor" });
			seenCursors.add(key);
			nextCursor = following;
			page += 1;
		}
		return { events, cursor: { version: 1, ...(nextCursor ? { nextCursor } : {}), updatedAfter } };
	}

	return { id: config.id, kind: "msp", readOnly: true, poll, config: Object.freeze(config) };
}

export { normalizeMspConfig };
