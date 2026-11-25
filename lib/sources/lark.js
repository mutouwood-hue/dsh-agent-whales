import { SourceError, SOURCE_ERROR_CODES, sanitizeSourceText } from "./errors.js";
import { createCredentialResolver, requireCredential } from "./credentials.js";
import { authorizationHeaders, joinApiUrl, requestJson, requestReadOnlyJson } from "./http.js";
import { candidateEventId, createCandidateEvent } from "./events.js";

const DEFAULT_API_BASE = "https://open.feishu.cn";
const DEFAULT_PAGE_SIZE = 50;
const DEFAULT_MAX_PAGES = 3;
const TOKEN_EXPIRY_SKEW_MS = 60_000;

function positiveInt(value, fallback, min, max) {
	const number = Number(value);
	return Number.isInteger(number) && number >= min && number <= max ? number : fallback;
}

function normalizeLarkConfig(raw = {}) {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new SourceError(SOURCE_ERROR_CODES.CONFIG_INVALID, "lark config must be an object");
	const chatIds = Array.isArray(raw.chatIds) ? raw.chatIds.filter((item) => typeof item === "string" && item.trim() !== "").map((item) => item.trim()) : undefined;
	return {
		id: typeof raw.id === "string" && raw.id.trim() !== "" ? raw.id.trim() : "lark",
		projectId: typeof raw.projectId === "string" ? raw.projectId : "",
		apiBaseUrl: typeof raw.apiBaseUrl === "string" && raw.apiBaseUrl.trim() !== "" ? raw.apiBaseUrl : DEFAULT_API_BASE,
		chatIds: chatIds && chatIds.length > 0 ? Object.freeze(chatIds) : undefined,
		pageSize: positiveInt(raw.pageSize, DEFAULT_PAGE_SIZE, 1, 100),
		maxPages: positiveInt(raw.maxPages, DEFAULT_MAX_PAGES, 1, 10),
		timeoutMs: positiveInt(raw.timeoutMs, 15_000, 100, 120_000)
	};
}

function assertLarkOk(payload, operation) {
	if (!payload || typeof payload !== "object") throw new SourceError(SOURCE_ERROR_CODES.HTTP_INVALID_RESPONSE, `lark ${operation} returned invalid payload`, { field: "response" });
	if (payload.code !== undefined && payload.code !== 0) {
		throw new SourceError(SOURCE_ERROR_CODES.HTTP_ERROR, `lark ${operation} failed: ${sanitizeSourceText(payload.msg || payload.error || payload.code, [], 200)}`, { field: operation });
	}
	return payload;
}

function messageText(message) {
	const content = typeof message.body === "string" ? message.body : message.body && message.body.content;
	if (typeof content !== "string" || content === "") return "";
	try {
		const parsed = JSON.parse(content);
		if (typeof parsed.text === "string") return parsed.text;
		if (typeof parsed.content === "string") return parsed.content;
		return JSON.stringify(parsed);
	} catch {
		return content;
	}
}

function messageEvent(config, message, chatId, now) {
	const id = message.message_id || message.id;
	if (!id) throw new SourceError(SOURCE_ERROR_CODES.HTTP_INVALID_RESPONSE, "lark message requires message_id", { field: "message_id" });
	const text = messageText(message).slice(0, 500);
	const createdAtMs = Number(message.create_time);
	const createdAt = Number.isFinite(createdAtMs) && createdAtMs > 0 ? new Date(createdAtMs).toISOString() : new Date(now()).toISOString();
	const url = `https://applink.feishu.cn/client/chat/open?openChatId=${encodeURIComponent(chatId)}`;
	return createCandidateEvent({
		id: candidateEventId("lark", config.id, id),
		sourceId: config.id,
		kind: "lark.message",
		externalId: String(id),
		occurredAt: createdAt,
		title: `飞书消息：${text || message.msg_type || "message"}`,
		summary: text,
		url,
		projectId: config.projectId,
		actor: { id: message.sender && message.sender.id || "", displayName: message.sender && message.sender.sender_type || "" },
		resource: { type: "lark_message", id: String(id), url },
		recommendation: {
			title: `评估飞书消息 ${id}`,
			description: text,
			reason: "飞书消息只生成候选，需人工决定是否建任务",
			priority: "low"
		},
		metadata: { chatId, messageType: message.msg_type, deleted: message.deleted === true, updated: message.updated === true },
		now
	});
}

/** 飞书只读连接器：读取会话与消息；唯一 POST 用于换取 tenant access token，不修改业务数据。 */
export function createLarkSource(rawConfig = {}, options = {}) {
	const config = normalizeLarkConfig(rawConfig);
	const credentials = createCredentialResolver(options);
	const fetchImpl = options.fetchImpl;
	const now = typeof options.now === "function" ? options.now : Date.now;
	let tokenCache = null;

	async function accessToken(signal) {
		if (tokenCache && tokenCache.expiresAt > now()) return tokenCache.token;
		const auth = await credentials.lark();
		if (auth.tenantAccessToken) {
			tokenCache = { token: auth.tenantAccessToken, expiresAt: now() + 24 * 60 * 60 * 1000 };
			return auth.tenantAccessToken;
		}
		const appId = requireCredential(auth, "appId", config.id);
		const appSecret = requireCredential(auth, "appSecret", config.id);
		const payload = await requestJson(joinApiUrl(config.apiBaseUrl, "/open-apis/auth/v3/tenant_access_token/internal"), {
			method: "POST",
			allowedMethods: ["POST"],
			body: { app_id: appId, app_secret: appSecret },
			fetchImpl,
			timeoutMs: config.timeoutMs,
			signal
		});
		const result = assertLarkOk(payload, "tenant token");
		const token = result.tenant_access_token;
		if (typeof token !== "string" || token === "") throw new SourceError(SOURCE_ERROR_CODES.CREDENTIALS_MISSING, "lark tenant token response is empty", { field: "tenantAccessToken" });
		const expiresIn = positiveInt(result.expire, 7200, 1, 24 * 60 * 60);
		tokenCache = { token, expiresAt: now() + expiresIn * 1000 - TOKEN_EXPIRY_SKEW_MS };
		return token;
	}

	async function listChatIds(token, signal) {
		if (config.chatIds) return [...config.chatIds];
		const ids = [];
		let pageToken;
		const seen = new Set();
		for (let page = 0; page < config.maxPages; page += 1) {
			const url = new URL(joinApiUrl(config.apiBaseUrl, "/open-apis/im/v1/chats"));
			url.searchParams.set("page_size", String(config.pageSize));
			if (pageToken) url.searchParams.set("page_token", pageToken);
			const payload = assertLarkOk(await requestReadOnlyJson(url.toString(), {
				fetchImpl, headers: authorizationHeaders(token, "Bearer"), timeoutMs: config.timeoutMs, signal
			}), "list chats");
			const items = payload.data && Array.isArray(payload.data.items) ? payload.data.items : [];
			for (const chat of items) if (chat && chat.chat_id) ids.push(chat.chat_id);
			const next = payload.data && payload.data.page_token;
			if (!payload.data || payload.data.has_more !== true || !next || seen.has(next)) break;
			seen.add(next);
			pageToken = next;
		}
		return Array.from(new Set(ids));
	}

	async function poll({ cursor, signal } = {}) {
		const token = await accessToken(signal);
		const headers = authorizationHeaders(token, "Bearer");
		const chatIds = await listChatIds(token, signal);
		const previous = cursor && typeof cursor === "object" ? cursor : {};
		const previousChats = previous.chats && typeof previous.chats === "object" && !Array.isArray(previous.chats) ? previous.chats : {};
		const chats = {};
		const events = [];
		for (const chatId of chatIds) {
			let pageToken = previousChats[chatId];
			const seen = new Set();
			for (let page = 0; page < config.maxPages; page += 1) {
				const url = new URL(joinApiUrl(config.apiBaseUrl, "/open-apis/im/v1/messages"));
				url.searchParams.set("container_id_type", "chat");
				url.searchParams.set("container_id", chatId);
				url.searchParams.set("sort_type", "ByCreateTimeDesc");
				url.searchParams.set("page_size", String(config.pageSize));
				if (pageToken) url.searchParams.set("page_token", pageToken);
				const payload = assertLarkOk(await requestReadOnlyJson(url.toString(), {
					fetchImpl, headers, timeoutMs: config.timeoutMs, signal
				}), "list messages");
				const data = payload.data || {};
				const items = Array.isArray(data.items) ? data.items : [];
				for (const message of items) events.push(messageEvent(config, message, chatId, now()));
				const next = data.page_token;
				if (data.has_more !== true || !next || seen.has(next)) {
					pageToken = undefined;
					break;
				}
				seen.add(next);
				pageToken = next;
			}
			if (pageToken) chats[chatId] = pageToken;
		}
		return { events, cursor: { version: 1, chats } };
	}

	return { id: config.id, kind: "lark", readOnly: true, poll, config: Object.freeze(config) };
}

export { normalizeLarkConfig };
