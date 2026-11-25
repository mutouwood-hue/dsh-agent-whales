import { SourceError, SOURCE_ERROR_CODES, sanitizeSourceText } from "./errors.js";

const ENV_KEYS = Object.freeze({
	github: Object.freeze(["GITHUB_TOKEN", "GH_TOKEN"]),
	msp: Object.freeze(["MSP_TOKEN", "MSP_API_TOKEN", "MSP_API_KEY"]),
	lark: Object.freeze(["LARK_APP_ID", "FEISHU_APP_ID", "LARK_APP_SECRET", "FEISHU_APP_SECRET", "LARK_TENANT_ACCESS_TOKEN", "FEISHU_TENANT_ACCESS_TOKEN"])
});

const SETTINGS_PATHS = Object.freeze({
	github: Object.freeze(["sources.github.token", "github.token", "credentials.github.token"]),
	msp: Object.freeze(["sources.msp.token", "sources.msp.apiKey", "msp.token", "msp.apiKey", "credentials.msp.token"]),
	lark: Object.freeze([
		"sources.lark.appId", "sources.feishu.appId", "lark.appId", "feishu.appId",
		"sources.lark.appSecret", "sources.feishu.appSecret", "lark.appSecret", "feishu.appSecret",
		"sources.lark.tenantAccessToken", "sources.feishu.tenantAccessToken",
		"lark.tenantAccessToken", "feishu.tenantAccessToken"
	])
});

function isObject(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value);
}

function readObjectPath(root, path) {
	let current = root;
	for (const segment of path.split(".")) {
		if (!isObject(current) || !Object.prototype.hasOwnProperty.call(current, segment)) return undefined;
		current = current[segment];
	}
	return current;
}

async function readSetting(settings, path) {
	if (settings === undefined || settings === null) return undefined;
	try {
		if (typeof settings === "function") return await settings(path);
		if (typeof settings.get === "function") return await settings.get(path);
		return readObjectPath(settings, path);
	} catch {
		// settings 是宿主边界：读取失败按“未配置”处理，错误细节可能含配置值，不能向外抛。
		return undefined;
	}
}

function firstNonEmpty(values) {
	for (const value of values) {
		if (typeof value === "string" && value.trim() !== "") return value;
	}
	return undefined;
}

async function fromSettings(settings, paths) {
	for (const path of paths) {
		const value = await readSetting(settings, path);
		if (typeof value === "string" && value.trim() !== "") return value;
	}
	return undefined;
}

/**
 * 凭据解析器：只读 process.env / 调用方注入的 DSH settings，不读项目文件，也不接受 config.token。
 * env 优先于 settings，便于 CI 临时覆盖；返回值仅驻留内存，由连接器按请求组成认证头。
 */
export function createCredentialResolver(options = {}) {
	const env = isObject(options.env) ? options.env : process.env;
	const settings = options.settings;
	return {
		async github() {
			const token = firstNonEmpty(ENV_KEYS.github.map((key) => env[key])) || await fromSettings(settings, SETTINGS_PATHS.github);
			return token === undefined ? {} : { token };
		},
		async msp() {
			const token = firstNonEmpty(ENV_KEYS.msp.map((key) => env[key])) || await fromSettings(settings, SETTINGS_PATHS.msp);
			return token === undefined ? {} : { token };
		},
		async lark() {
			const appId = firstNonEmpty([env.LARK_APP_ID, env.FEISHU_APP_ID])
				|| await fromSettings(settings, ["sources.lark.appId", "sources.feishu.appId", "lark.appId", "feishu.appId"]);
			const appSecret = firstNonEmpty([env.LARK_APP_SECRET, env.FEISHU_APP_SECRET])
				|| await fromSettings(settings, ["sources.lark.appSecret", "sources.feishu.appSecret", "lark.appSecret", "feishu.appSecret"]);
			const tenantAccessToken = firstNonEmpty([env.LARK_TENANT_ACCESS_TOKEN, env.FEISHU_TENANT_ACCESS_TOKEN])
				|| await fromSettings(settings, ["sources.lark.tenantAccessToken", "sources.feishu.tenantAccessToken", "lark.tenantAccessToken", "feishu.tenantAccessToken"]);
			return {
				...(appId === undefined ? {} : { appId }),
				...(appSecret === undefined ? {} : { appSecret }),
				...(tenantAccessToken === undefined ? {} : { tenantAccessToken })
			};
		}
	};
}

export function requireCredential(credentials, field, sourceId) {
	const value = credentials && credentials[field];
	if (typeof value !== "string" || value.trim() === "") {
		throw new SourceError(SOURCE_ERROR_CODES.CREDENTIALS_MISSING, `${sourceId} credential is not configured`, { field });
	}
	return value;
}

export function credentialSecrets(credentials) {
	if (!isObject(credentials)) return [];
	return Object.values(credentials).filter((value) => typeof value === "string" && value !== "");
}

export function redactCredentialText(text, credentials, maxLength) {
	return sanitizeSourceText(text, credentialSecrets(credentials), maxLength);
}
