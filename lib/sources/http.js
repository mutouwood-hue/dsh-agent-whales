import { SourceError, SOURCE_ERROR_CODES, asSourceError, assertReadOnlyMethod, sanitizeSourceText } from "./errors.js";

const DEFAULT_TIMEOUT_MS = 15_000;
const DEFAULT_MAX_BYTES = 5 * 1024 * 1024;
const DEFAULT_USER_AGENT = "dsh-agent-whales-source/1";

function headerValue(headers, name) {
	if (!headers) return undefined;
	if (typeof headers.get === "function") return headers.get(name) || undefined;
	const key = Object.keys(headers).find((item) => item.toLowerCase() === name.toLowerCase());
	return key === undefined ? undefined : headers[key];
}

function retryAfterMs(value) {
	if (value === undefined || value === null || value === "") return undefined;
	const seconds = Number(value);
	if (Number.isFinite(seconds) && seconds >= 0) return Math.round(seconds * 1000);
	const at = Date.parse(String(value));
	return Number.isFinite(at) ? Math.max(0, at - Date.now()) : undefined;
}

function safeUrl(url) {
	try {
		const parsed = new URL(url);
		if (parsed.protocol !== "https:" && parsed.protocol !== "http:") throw new Error("protocol");
		if (parsed.username !== "" || parsed.password !== "") throw new Error("credentials");
		return parsed;
	} catch {
		throw new SourceError(SOURCE_ERROR_CODES.CONFIG_INVALID, "source URL must be http(s) without userinfo", { field: "url" });
	}
}

async function readLimitedBody(response, maxBytes) {
	if (!response.body || typeof response.body.getReader !== "function") {
		const text = await response.text();
		if (Buffer.byteLength(text, "utf8") > maxBytes) {
			throw new SourceError(SOURCE_ERROR_CODES.HTTP_INVALID_RESPONSE, "source response exceeds byte limit", { field: "response" });
		}
		return text;
	}
	const reader = response.body.getReader();
	const chunks = [];
	let total = 0;
	try {
		while (true) {
			const { done, value } = await reader.read();
			if (done) break;
			total += value.byteLength;
			if (total > maxBytes) {
				throw new SourceError(SOURCE_ERROR_CODES.HTTP_INVALID_RESPONSE, "source response exceeds byte limit", { field: "response" });
			}
			chunks.push(Buffer.from(value));
		}
	} finally {
		reader.releaseLock();
	}
	return Buffer.concat(chunks).toString("utf8");
}

/**
 * 统一 HTTP 边界：超时、响应体上限、脱敏错误与重试提示都在这里，连接器不重复实现。
 * 默认只允许 GET / HEAD；飞书换取 tenant token 的认证端点显式传入 POST 白名单。
 */
export async function requestJson(url, options = {}) {
	const method = String(options.method || "GET").toUpperCase();
	const allowedMethods = Array.isArray(options.allowedMethods) ? options.allowedMethods.map((item) => String(item).toUpperCase()) : ["GET", "HEAD"];
	if (!allowedMethods.includes(method)) {
		throw new SourceError(SOURCE_ERROR_CODES.READ_ONLY_VIOLATION, `source request method ${method} is not allowed`, { field: "method" });
	}
	const parsed = safeUrl(url);
	const fetchImpl = options.fetchImpl || globalThis.fetch;
	if (typeof fetchImpl !== "function") throw new SourceError(SOURCE_ERROR_CODES.CONFIG_INVALID, "fetch implementation is required", { field: "fetchImpl" });
	const timeoutMs = Number.isInteger(options.timeoutMs) && options.timeoutMs > 0 ? options.timeoutMs : DEFAULT_TIMEOUT_MS;
	const maxBytes = Number.isInteger(options.maxBytes) && options.maxBytes > 0 ? options.maxBytes : DEFAULT_MAX_BYTES;
	const controller = new AbortController();
	let timedOut = false;
	const timer = setTimeout(() => {
		timedOut = true;
		controller.abort();
	}, timeoutMs);
	const externalSignal = options.signal;
	const onExternalAbort = () => controller.abort();
	if (externalSignal) {
		if (externalSignal.aborted) controller.abort();
		else externalSignal.addEventListener("abort", onExternalAbort, { once: true });
	}
	const headers = {
		accept: "application/json",
		"user-agent": options.userAgent || DEFAULT_USER_AGENT
	};
	for (const [key, value] of Object.entries(options.headers || {})) headers[key.toLowerCase()] = value;
	let body;
	if (options.body !== undefined) {
		body = typeof options.body === "string" ? options.body : JSON.stringify(options.body);
		headers["content-type"] = headers["content-type"] || "application/json";
	}
	try {
		const response = await fetchImpl(parsed.toString(), {
			method,
			headers,
			body,
			signal: controller.signal,
			redirect: "error"
		});
		const text = await readLimitedBody(response, maxBytes);
		const requestPath = parsed.pathname || "/";
		if (!response.ok) {
			throw new SourceError(SOURCE_ERROR_CODES.HTTP_ERROR, `HTTP ${response.status} ${method} ${requestPath}`, {
				status: response.status,
				retryAfterMs: retryAfterMs(headerValue(response.headers, "retry-after"))
			});
		}
		if (text.trim() === "") return undefined;
		let payload;
		try {
			payload = JSON.parse(text);
		} catch {
			throw new SourceError(SOURCE_ERROR_CODES.HTTP_INVALID_RESPONSE, `invalid JSON from ${method} ${requestPath}`, { field: "response" });
		}
		return payload;
	} catch (error) {
		if (error instanceof SourceError) throw error;
		if (timedOut) throw new SourceError(SOURCE_ERROR_CODES.TIMEOUT, `source request timed out after ${timeoutMs}ms`, { field: "timeoutMs" });
		if (externalSignal && externalSignal.aborted) throw new SourceError(SOURCE_ERROR_CODES.TIMEOUT, "source request was aborted", { field: "signal" });
		const message = sanitizeSourceText(error instanceof Error ? error.message : String(error));
		throw new SourceError(SOURCE_ERROR_CODES.HTTP_ERROR, `source request failed: ${message}`, { field: "network" });
	} finally {
		clearTimeout(timer);
		if (externalSignal) externalSignal.removeEventListener("abort", onExternalAbort);
	}
}

export async function requestReadOnlyJson(url, options = {}) {
	return requestJson(url, { ...options, method: assertReadOnlyMethod(options.method || "GET"), allowedMethods: ["GET", "HEAD"] });
}

export function authorizationHeaders(token, scheme = "Bearer") {
	return token === undefined || token === "" ? {} : { authorization: `${scheme} ${token}` };
}

/** GitHub Link: <...>; rel="next" → 下一页绝对 URL；没有 next 返回 undefined。 */
export function nextLink(linkHeader) {
	if (typeof linkHeader !== "string" || linkHeader === "") return undefined;
	for (const part of linkHeader.split(",")) {
		const match = part.match(/<([^>]+)>\s*;\s*rel="([^"]+)"/);
		if (match && match[2].split(/\s+/).includes("next")) return match[1];
	}
	return undefined;
}

export function joinApiUrl(baseUrl, pathAndQuery) {
	const base = new URL(baseUrl);
	const path = String(pathAndQuery || "");
	if (/^https?:\/\//i.test(path)) return new URL(path).toString();
	const normalizedBase = base.toString().replace(/\/+$/, "") + "/";
	return new URL(path.replace(/^\/+/, ""), normalizedBase).toString();
}

export { asSourceError };
