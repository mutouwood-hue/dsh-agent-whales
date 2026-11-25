/** Source 领域的稳定错误码。调用方按 code 决策，不解析自然语言。 */
export const SOURCE_ERROR_CODES = Object.freeze({
	CONFIG_INVALID: "SOURCE_CONFIG_INVALID",
	CREDENTIALS_MISSING: "SOURCE_CREDENTIALS_MISSING",
	HTTP_ERROR: "SOURCE_HTTP_ERROR",
	HTTP_INVALID_RESPONSE: "SOURCE_HTTP_INVALID_RESPONSE",
	READ_ONLY_VIOLATION: "SOURCE_READ_ONLY_VIOLATION",
	SOURCE_STOPPED: "SOURCE_STOPPED",
	SOURCE_INVALID: "SOURCE_INVALID",
	STATE_INVALID: "SOURCE_STATE_INVALID",
	TIMEOUT: "SOURCE_TIMEOUT"
});

/**
 * 所有连接器共用的错误类型。details 只保留可公开的元数据，原始响应体 / 堆栈不进入健康度。
 */
export class SourceError extends Error {
	constructor(code, message, details = {}) {
		super(message);
		this.name = "SourceError";
		this.code = code;
		if (Number.isInteger(details.status)) this.status = details.status;
		if (Number.isInteger(details.retryAfterMs) && details.retryAfterMs >= 0) this.retryAfterMs = details.retryAfterMs;
		if (details.field !== undefined) this.field = String(details.field);
	}

	toJSON() {
		return {
			code: this.code,
			message: this.message,
			...(this.status === undefined ? {} : { status: this.status }),
			...(this.retryAfterMs === undefined ? {} : { retryAfterMs: this.retryAfterMs }),
			...(this.field === undefined ? {} : { field: this.field })
		};
	}
}

export function sourceError(code, message, details) {
	return new SourceError(code, message, details);
}

const SECRET_PATTERNS = [
	/\b(?:bearer|basic)\s+[a-z0-9._~+/=-]+/gi,
	/\b(?:ghp|gho|ghu|ghs|ghr)_[a-z0-9_]+/gi,
	/\bgithub_pat_[a-z0-9_]+/gi,
	/\bxox[baprs]-[a-z0-9-]+/gi,
	/([?&](?:access_token|token|api_key|apikey|key)=)[^&\s]+/gi
];

/** 健康度 / 日志里只留脱敏文本，且限制长度，避免外部错误把秘密或超大响应带出去。 */
export function sanitizeSourceText(value, secrets = [], maxLength = 500) {
	let text = typeof value === "string" ? value : String(value ?? "");
	for (const secret of secrets) {
		if (typeof secret === "string" && secret.length > 0) text = text.split(secret).join("[redacted]");
	}
	for (const pattern of SECRET_PATTERNS) text = text.replace(pattern, "[redacted]");
	return text.slice(0, maxLength);
}

export function asSourceError(error, fallbackCode = SOURCE_ERROR_CODES.SOURCE_INVALID) {
	if (error instanceof SourceError) {
		return new SourceError(error.code, sanitizeSourceText(error.message), error);
	}
	const message = error instanceof Error ? error.message : String(error);
	return new SourceError(fallbackCode, sanitizeSourceText(message), { field: error && error.field });
}

/** 数据读取连接器只允许 GET / HEAD；写方法在 HTTP 边界直接拒绝。 */
export function assertReadOnlyMethod(method) {
	const normalized = String(method || "GET").toUpperCase();
	if (normalized !== "GET" && normalized !== "HEAD") {
		throw new SourceError(SOURCE_ERROR_CODES.READ_ONLY_VIOLATION, "source data requests must be read-only", { field: "method" });
	}
	return normalized;
}
