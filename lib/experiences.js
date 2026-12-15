/**
 * 项目级经验库：把「什么情况下触发 → 做什么 → 满足什么条件 → 多可信 → 作用范围」
 * 收敛成每个项目独立的一份经验记录。
 *
 * 这份模块只提供项目内记忆，不创建跨项目全局经验表。存储布局：
 *
 *   <root>/experiences/<projectId>/experiences.json
 *
 * 安全边界：
 *   1. projectId 先过白名单，再拼路径；拼完仍确认位于 experiences 根下。
 *   2. 所有读写都要经过 canAccessProject；主会话可读全项目，普通成员只读自己创建 / 更新的记录。
 *   3. 坏 JSON 备份后进入只读降级：读返回空，写拒绝，绝不拿空表覆盖原文件。
 *   4. 写使用临时文件 + rename，同一项目内串行读改写，避免并发丢更新。
 */

import { lstatSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { randomUUID } from "node:crypto";

export const EXPERIENCE_STORE_VERSION = 1;
export const EXPERIENCE_TRUST_LEVELS = Object.freeze(["low", "medium", "high"]);
export const EXPERIENCE_SCOPES = Object.freeze(["project", "requirement", "task", "session"]);
export const EXPERIENCE_STATUSES = Object.freeze(["active", "disabled"]);

export const EXPERIENCE_LIMITS = Object.freeze({
	projectId: 64,
	experienceId: 64,
	trigger: 500,
	action: 4000,
	condition: 4000,
	scopeId: 64,
	disableReason: 500,
	recordsPerProject: 1000,
	listDefault: 100,
	listMax: 500,
	storeBytes: 8 * 1024 * 1024
});

export const EXPERIENCE_ERROR_CODES = Object.freeze({
	config: "EXPERIENCE_CONFIG_ERROR",
	invalidProject: "EXPERIENCE_INVALID_PROJECT",
	invalidPath: "EXPERIENCE_INVALID_PATH",
	invalidInput: "EXPERIENCE_INVALID_INPUT",
	forbidden: "EXPERIENCE_FORBIDDEN",
	notFound: "EXPERIENCE_NOT_FOUND",
	conflict: "EXPERIENCE_CONFLICT",
	readonly: "EXPERIENCE_STORE_READONLY",
	io: "EXPERIENCE_IO_ERROR"
});

const ERROR_STATUS = Object.freeze({
	[EXPERIENCE_ERROR_CODES.config]: 500,
	[EXPERIENCE_ERROR_CODES.invalidProject]: 400,
	[EXPERIENCE_ERROR_CODES.invalidPath]: 400,
	[EXPERIENCE_ERROR_CODES.invalidInput]: 400,
	[EXPERIENCE_ERROR_CODES.forbidden]: 403,
	[EXPERIENCE_ERROR_CODES.notFound]: 404,
	[EXPERIENCE_ERROR_CODES.conflict]: 409,
	[EXPERIENCE_ERROR_CODES.readonly]: 503,
	[EXPERIENCE_ERROR_CODES.io]: 500
});

const PROJECT_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const EXPERIENCE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const WINDOWS_RESERVED_RE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
const STORE_FILE_NAME = "experiences.json";

/** 业务错误：HTTP 层可以只根据 code/status 转统一响应，不依赖 message。 */
export class ExperienceError extends Error {
	constructor(code, message, details) {
		super(message);
		this.name = "ExperienceError";
		this.code = code;
		this.status = ERROR_STATUS[code] || 500;
		this.details = details === undefined ? {} : details;
		if (details && details.cause !== undefined) this.cause = details.cause;
	}
}

function isPlainObject(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value);
}

function invalidInput(message, details) {
	return new ExperienceError(EXPERIENCE_ERROR_CODES.invalidInput, message, details);
}

function cloneScope(scope) {
	if (!isPlainObject(scope)) return scope;
	return scope.id === undefined ? { kind: scope.kind } : { kind: scope.kind, id: scope.id };
}

function scopeKey(scope) {
	if (typeof scope === "string") return scope;
	if (isPlainObject(scope)) return scope.kind + (scope.id ? ":" + scope.id : "");
	return "";
}

function cleanRequiredText(payload, field, maxLength) {
	if (typeof payload[field] !== "string") return { error: field + " must be a string" };
	const value = payload[field].trim();
	if (value === "") return { error: field + " is required" };
	if (value.length > maxLength) return { error: field + " exceeds " + maxLength + " chars" };
	return { value };
}

function cleanOptionalText(payload, field, maxLength) {
	if (typeof payload[field] !== "string") return { error: field + " must be a string" };
	const value = payload[field].trim();
	if (value.length > maxLength) return { error: field + " exceeds " + maxLength + " chars" };
	return { value };
}

function cleanTrustLevel(value) {
	if (typeof value !== "string") return { error: "trust_level must be one of " + EXPERIENCE_TRUST_LEVELS.join(", ") };
	const normalized = value.trim().toLowerCase();
	if (EXPERIENCE_TRUST_LEVELS.indexOf(normalized) < 0) {
		return { error: "trust_level must be one of " + EXPERIENCE_TRUST_LEVELS.join(", ") };
	}
	return { value: normalized };
}

function cleanScope(value) {
	if (typeof value === "string") {
		const normalized = value.trim().toLowerCase();
		if (EXPERIENCE_SCOPES.indexOf(normalized) < 0) {
			return { error: "scope must be one of " + EXPERIENCE_SCOPES.join(", ") + " (global memory is not supported)" };
		}
		return { value: normalized };
	}
	if (!isPlainObject(value)) return { error: "scope must be a scope name or { kind, id }" };
	const rawKind = value.kind === undefined ? value.type : value.kind;
	const kind = typeof rawKind === "string" ? rawKind.trim().toLowerCase() : "";
	if (EXPERIENCE_SCOPES.indexOf(kind) < 0) {
		return { error: "scope.kind must be one of " + EXPERIENCE_SCOPES.join(", ") };
	}
	const id = value.id === undefined ? "" : value.id;
	if (typeof id !== "string") return { error: "scope.id must be a string" };
	const normalizedId = id.trim();
	if (normalizedId !== "" && !EXPERIENCE_ID_RE.test(normalizedId)) {
		return { error: "scope.id contains unsupported characters or exceeds " + EXPERIENCE_LIMITS.scopeId + " chars" };
	}
	if (kind === "project") {
		if (normalizedId !== "") return { error: "project scope must not carry an id" };
		return { value: { kind: "project" } };
	}
	if (normalizedId === "") return { error: "scope.id is required for " + kind + " scope" };
	return { value: { kind: kind, id: normalizedId } };
}

/** projectId 白名单：拒绝路径分隔符、点、Windows 设备名和超长名字。 */
export function isSafeExperienceProjectId(projectId) {
	return typeof projectId === "string"
		&& PROJECT_ID_RE.test(projectId)
		&& !WINDOWS_RESERVED_RE.test(projectId)
		&& projectId !== "."
		&& projectId !== "..";
}

export function validateExperienceProjectId(projectId) {
	if (!isSafeExperienceProjectId(projectId)) {
		return { error: "projectId must be 1–64 ASCII letters, digits, underscore or hyphen (not a path or reserved device name)" };
	}
	return { value: projectId };
}

export function isSafeExperienceId(experienceId) {
	return typeof experienceId === "string" && EXPERIENCE_ID_RE.test(experienceId);
}

export function validateExperienceId(experienceId) {
	if (!isSafeExperienceId(experienceId)) {
		return { error: "experienceId must be 1–64 ASCII letters, digits, underscore or hyphen and start with a letter or digit" };
	}
	return { value: experienceId };
}

function assertExperienceRoot(root) {
	if (typeof root !== "string" || root.trim() === "") {
		throw new ExperienceError(EXPERIENCE_ERROR_CODES.config, "experience root is required");
	}
	return resolve(root);
}

function assertNotSymlink(path) {
	let stat;
	try {
		stat = lstatSync(path);
	} catch (error) {
		if (error && error.code === "ENOENT") return;
		if (error instanceof ExperienceError) throw error;
		throw new ExperienceError(EXPERIENCE_ERROR_CODES.invalidPath, "failed to inspect experience path", { path: path, cause: error });
	}
	if (stat.isSymbolicLink()) {
		throw new ExperienceError(EXPERIENCE_ERROR_CODES.invalidPath, "experience path must not be a symbolic link: " + path);
	}
}

/** 项目经验目录；任何非法 projectId 都在拼路径前拒绝。 */
export function experienceProjectDir(root, projectId) {
	const safeRoot = assertExperienceRoot(root);
	const checked = validateExperienceProjectId(projectId);
	if (checked.error) {
		throw new ExperienceError(EXPERIENCE_ERROR_CODES.invalidProject, checked.error, { projectId });
	}
	const base = resolve(safeRoot, "experiences");
	const target = resolve(base, projectId);
	const rel = relative(base, target);
	if (rel === "" || rel === ".." || rel.startsWith(".." + sep) || isAbsolute(rel)) {
		throw new ExperienceError(EXPERIENCE_ERROR_CODES.invalidPath, "experience project path escapes its root", { projectId });
	}
	assertNotSymlink(base);
	assertNotSymlink(target);
	return target;
}

/** 项目经验文件；只允许落在 <root>/experiences/<projectId>/experiences.json。 */
export function experienceStorePath(root, projectId) {
	return join(experienceProjectDir(root, projectId), STORE_FILE_NAME);
}

/**
 * 清洗建 / 改经验的入参。partial=true 时只返回调用方显式给的字段。
 * 这是纯函数，HTTP 层与存储层共用同一套校验，避免两套口径。
 */
export function validateExperienceInput(payload, options) {
	const partial = Boolean(options && options.partial);
	if (!isPlainObject(payload)) return { error: "experience input must be an object" };
	const value = {};

	if (!partial || payload.trigger !== undefined) {
		const cleaned = cleanRequiredText(payload, "trigger", EXPERIENCE_LIMITS.trigger);
		if (cleaned.error) return cleaned;
		value.trigger = cleaned.value;
	}
	if (!partial || payload.action !== undefined) {
		const cleaned = cleanRequiredText(payload, "action", EXPERIENCE_LIMITS.action);
		if (cleaned.error) return cleaned;
		value.action = cleaned.value;
	}
	if (!partial || payload.condition !== undefined) {
		const rawCondition = payload.condition === undefined && !partial ? "" : payload.condition;
		const cleaned = cleanOptionalText({ condition: rawCondition }, "condition", EXPERIENCE_LIMITS.condition);
		if (cleaned.error) return cleaned;
		value.condition = cleaned.value;
	}
	if (!partial || payload.trust_level !== undefined) {
		const cleaned = cleanTrustLevel(payload.trust_level === undefined && !partial ? "low" : payload.trust_level);
		if (cleaned.error) return cleaned;
		value.trust_level = cleaned.value;
	}
	if (!partial || payload.scope !== undefined) {
		const cleaned = cleanScope(payload.scope === undefined && !partial ? "project" : payload.scope);
		if (cleaned.error) return cleaned;
		value.scope = cleaned.value;
	}
	return { value };
}

/** 与 validateExperienceInput 同义；保留一个更贴近存储层语义的名字。 */
export const cleanExperienceInput = validateExperienceInput;

export function validateExperiencePatch(payload) {
	return validateExperienceInput(payload, { partial: true });
}

/** 新建记录（纯函数）；id、项目、时间、操作者由调用方给。 */
export function newExperienceRecord(args) {
	const input = isPlainObject(args.input) ? args.input : {};
	return {
		experienceId: args.experienceId,
		projectId: args.projectId,
		trigger: input.trigger,
		action: input.action,
		condition: typeof input.condition === "string" ? input.condition : "",
		trust_level: EXPERIENCE_TRUST_LEVELS.indexOf(input.trust_level) >= 0 ? input.trust_level : "low",
		scope: cloneScope(input.scope === undefined ? "project" : input.scope),
		status: "active",
		createdBy: typeof args.sessionId === "string" ? args.sessionId : "",
		updatedBy: typeof args.sessionId === "string" ? args.sessionId : "",
		createdAt: args.now,
		updatedAt: args.now,
		disabledAt: null,
		disabledReason: "",
		revision: 1
	};
}

function normalizeScope(raw) {
	const cleaned = cleanScope(raw);
	return cleaned.error ? "project" : cleaned.value;
}

/**
 * 读盘时的防御性归一：核心字段缺失 / projectId 不符 → 丢弃；
 * 非核心字段坏掉 → 回安全默认。单条坏数据不会拖垮整份经验库。
 */
export function normalizeExperienceRecord(raw, options) {
	if (!isPlainObject(raw)) return undefined;
	const opts = options || {};
	const projectId = opts.projectId === undefined ? raw.projectId : opts.projectId;
	if (!isSafeExperienceProjectId(projectId)) return undefined;
	if (raw.projectId !== undefined && raw.projectId !== projectId) return undefined;
	const experienceId = raw.experienceId === undefined ? raw.id : raw.experienceId;
	if (!isSafeExperienceId(experienceId)) return undefined;
	if (typeof raw.trigger !== "string" || raw.trigger.trim() === "") return undefined;
	if (typeof raw.action !== "string" || raw.action.trim() === "") return undefined;

	const trustLevel = typeof raw.trust_level === "string" ? raw.trust_level.trim().toLowerCase() : "";
	const status = raw.status === undefined || raw.status === "active" ? "active" : "disabled";
	const createdAt = typeof raw.createdAt === "number" && Number.isFinite(raw.createdAt) ? raw.createdAt : 0;
	const updatedAt = typeof raw.updatedAt === "number" && Number.isFinite(raw.updatedAt) ? raw.updatedAt : createdAt;
	const revision = Number.isInteger(raw.revision) && raw.revision >= 1 ? raw.revision : 1;

	return {
		experienceId: experienceId,
		projectId: projectId,
		trigger: raw.trigger.trim().slice(0, EXPERIENCE_LIMITS.trigger),
		action: raw.action.trim().slice(0, EXPERIENCE_LIMITS.action),
		condition: typeof raw.condition === "string" ? raw.condition.trim().slice(0, EXPERIENCE_LIMITS.condition) : "",
		trust_level: EXPERIENCE_TRUST_LEVELS.indexOf(trustLevel) >= 0 ? trustLevel : "low",
		scope: normalizeScope(raw.scope),
		status: status,
		createdBy: typeof raw.createdBy === "string" ? raw.createdBy : "",
		updatedBy: typeof raw.updatedBy === "string" ? raw.updatedBy : "",
		createdAt: createdAt,
		updatedAt: updatedAt,
		disabledAt: typeof raw.disabledAt === "number" && Number.isFinite(raw.disabledAt) ? raw.disabledAt : null,
		disabledReason: typeof raw.disabledReason === "string" ? raw.disabledReason.slice(0, EXPERIENCE_LIMITS.disableReason) : "",
		revision: revision
	};
}

/** 主会话可读全项目；普通成员只能读自己创建或最近更新的经验。 */
export function canReadExperience(record, sessionId, isProjectMain) {
	if (!isPlainObject(record)) return false;
	if (isProjectMain === true) return true;
	if (typeof sessionId !== "string" || sessionId === "") return false;
	return record.createdBy === sessionId || record.updatedBy === sessionId;
}

/** 写权限与读权限同口径，避免普通成员接管别人的经验。 */
export function canWriteExperience(record, sessionId, isProjectMain) {
	return canReadExperience(record, sessionId, isProjectMain);
}

/** 应用一次 PATCH（纯函数）；不修改入参，revision 单调递增。 */
export function applyExperienceUpdate(record, payload, options) {
	if (!isPlainObject(record)) return { error: "experience record is invalid" };
	const cleaned = validateExperiencePatch(payload);
	if (cleaned.error) return cleaned;
	const opts = options || {};
	const keys = Object.keys(cleaned.value);
	if (keys.length === 0) return { experience: record, changed: false };
	const next = Object.assign({}, record, cleaned.value, {
		scope: cloneScope(cleaned.value.scope === undefined ? record.scope : cleaned.value.scope),
		updatedAt: opts.now,
		updatedBy: typeof opts.sessionId === "string" ? opts.sessionId : record.updatedBy,
		revision: (Number.isInteger(record.revision) && record.revision >= 1 ? record.revision : 1) + 1
	});
	return { experience: next, changed: true };
}

/** 禁用经验（纯函数）；重复禁用幂等，不重复 bump revision。 */
export function disableExperienceRecord(record, options) {
	if (!isPlainObject(record)) return { error: "experience record is invalid" };
	const opts = options || {};
	const reason = opts.reason === undefined ? "" : opts.reason;
	if (typeof reason !== "string") return { error: "disable reason must be a string" };
	if (reason.length > EXPERIENCE_LIMITS.disableReason) {
		return { error: "disable reason exceeds " + EXPERIENCE_LIMITS.disableReason + " chars" };
	}
	if (record.status === "disabled") return { experience: record, changed: false };
	const next = Object.assign({}, record, {
		status: "disabled",
		disabledAt: opts.now,
		disabledReason: reason.trim(),
		updatedAt: opts.now,
		updatedBy: typeof opts.sessionId === "string" ? opts.sessionId : record.updatedBy,
		revision: (Number.isInteger(record.revision) && record.revision >= 1 ? record.revision : 1) + 1
	});
	return { experience: next, changed: true };
}

function defaultExperienceId() {
	return "exp-" + randomUUID().replace(/-/g, "").slice(0, 12);
}

function normalizeNow(clock) {
	const value = clock();
	if (typeof value === "number" && Number.isFinite(value)) return value;
	if (value instanceof Date) {
		const parsed = value.getTime();
		if (Number.isFinite(parsed)) return parsed;
	}
	if (typeof value === "string") {
		const parsed = Date.parse(value);
		if (Number.isFinite(parsed)) return parsed;
	}
	return Date.now();
}

/**
 * 创建项目经验库。
 *
 * @param {object|string} optionsOrRoot
 *   root/dataRoot/storeRoot：经验库根目录（最终写 <root>/experiences/<projectId>/experiences.json）
 *   canAccessProject(projectId, sessionId, { operation })：项目成员权限校验，返回 false 即拒绝
 *   isProjectMain(projectId, sessionId)：可选，识别主会话
 *   getProject(projectId)：可选，返回带 mainSessionId 的项目对象
 *   now()：可选，测试注入时钟
 *   id()：可选，测试注入经验 id
 */
export function createExperienceStore(optionsOrRoot, legacyOptions) {
	const options = typeof optionsOrRoot === "string"
		? Object.assign({}, legacyOptions || {}, { root: optionsOrRoot })
		: optionsOrRoot;
	if (!isPlainObject(options)) {
		throw new ExperienceError(EXPERIENCE_ERROR_CODES.config, "experience store options must be an object");
	}
	const root = assertExperienceRoot(options.root === undefined ? (options.dataRoot === undefined ? options.storeRoot : options.dataRoot) : options.root);
	const authorizer = options.canAccessProject || options.assertProjectAccess || options.authorizeProject;
	if (typeof authorizer !== "function") {
		throw new ExperienceError(EXPERIENCE_ERROR_CODES.config, "canAccessProject is required; experience storage fails closed without a project permission check");
	}
	const isProjectMain = options.isProjectMain;
	const getProject = options.getProject;
	if (isProjectMain !== undefined && typeof isProjectMain !== "function") {
		throw new ExperienceError(EXPERIENCE_ERROR_CODES.config, "isProjectMain must be a function");
	}
	if (getProject !== undefined && typeof getProject !== "function") {
		throw new ExperienceError(EXPERIENCE_ERROR_CODES.config, "getProject must be a function");
	}
	const clock = options.now || Date.now;
	const makeId = options.id || options.makeId || defaultExperienceId;
	if (typeof clock !== "function" || typeof makeId !== "function") {
		throw new ExperienceError(EXPERIENCE_ERROR_CODES.config, "now and id must be functions");
	}

	const states = new Map();
	const queues = new Map();

	function stateOf(projectId, file) {
		let state = states.get(projectId);
		if (state === undefined) {
			state = { file: file, readonly: false, backupPath: undefined };
			states.set(projectId, state);
		}
		return state;
	}

	function backupCorrupt(file) {
		const backupPath = file + ".corrupt-" + Date.now() + "-" + randomUUID().slice(0, 8);
		try {
			renameSync(file, backupPath);
			return backupPath;
		} catch (error) {
			return undefined;
		}
	}

	function degraded(state, backupPath) {
		state.readonly = true;
		state.backupPath = backupPath;
		return { records: [], readonly: true, backupPath: backupPath };
	}

	function readProjectFile(projectId) {
		const file = experienceStorePath(root, projectId);
		const state = stateOf(projectId, file);
		if (state.readonly) return { records: [], readonly: true, backupPath: state.backupPath };
		let raw;
		try {
			assertNotSymlink(file);
		} catch (error) {
			if (error instanceof ExperienceError) throw error;
			return degraded(state, undefined);
		}
		try {
			raw = readFileSync(file, "utf8");
		} catch (error) {
			if (error && error.code === "ENOENT") return { records: [], readonly: false, backupPath: undefined };
			return degraded(state, undefined);
		}
		if (Buffer.byteLength(raw, "utf8") > EXPERIENCE_LIMITS.storeBytes) {
			return degraded(state, backupCorrupt(file));
		}
		let parsed;
		try {
			parsed = JSON.parse(raw);
		} catch (error) {
			return degraded(state, backupCorrupt(file));
		}
		let rows;
		if (Array.isArray(parsed)) {
			rows = parsed;
		} else if (isPlainObject(parsed) && Array.isArray(parsed.experiences)) {
			if (parsed.projectId !== undefined && parsed.projectId !== projectId) {
				return degraded(state, backupCorrupt(file));
			}
			rows = parsed.experiences;
		} else {
			return degraded(state, backupCorrupt(file));
		}
		const records = [];
		const seen = new Set();
		for (const row of rows) {
			const record = normalizeExperienceRecord(row, { projectId: projectId });
			if (record === undefined || seen.has(record.experienceId)) continue;
			seen.add(record.experienceId);
			records.push(record);
		}
		return { records: records, readonly: false, backupPath: undefined };
	}

	function writeProjectFile(projectId, records) {
		const file = experienceStorePath(root, projectId);
		const state = stateOf(projectId, file);
		if (state.readonly) {
			throw new ExperienceError(EXPERIENCE_ERROR_CODES.readonly, "experience store is read-only after corruption; restore or remove the backup before writing", {
				projectId: projectId,
				backupPath: state.backupPath
			});
		}
		if (records.length > EXPERIENCE_LIMITS.recordsPerProject) {
			throw new ExperienceError(EXPERIENCE_ERROR_CODES.conflict, "too many experiences in this project (limit " + EXPERIENCE_LIMITS.recordsPerProject + ")");
		}
		const temp = file + ".tmp-" + process.pid + "-" + randomUUID();
		try {
			mkdirSync(dirname(file), { recursive: true });
			assertNotSymlink(file);
			writeFileSync(temp, JSON.stringify({
				version: EXPERIENCE_STORE_VERSION,
				projectId: projectId,
				experiences: records
			}, null, 2), "utf8");
			renameSync(temp, file);
		} catch (error) {
			try { unlinkSync(temp); } catch (cleanupError) { /* 临时文件可能根本没创建 */ }
			if (error instanceof ExperienceError) throw error;
			throw new ExperienceError(EXPERIENCE_ERROR_CODES.io, "failed to persist project experiences", {
				projectId: projectId,
				cause: error
			});
		}
	}

	function withProjectLock(projectId, operation) {
		const previous = queues.get(projectId) || Promise.resolve();
		const next = previous.then(operation, operation);
		queues.set(projectId, next.then(function () {}, function () {}));
		return next;
	}

	function requestContext(input, operation) {
		if (!isPlainObject(input)) throw invalidInput("experience request must be an object");
		const checkedProject = validateExperienceProjectId(input.projectId);
		if (checkedProject.error) {
			throw new ExperienceError(EXPERIENCE_ERROR_CODES.invalidProject, checkedProject.error, { projectId: input.projectId });
		}
		const rawSessionId = input.sessionId === undefined ? input.actorSessionId : input.sessionId;
		if (typeof rawSessionId !== "string" || rawSessionId.trim() === "") {
			throw invalidInput("sessionId is required for project permission checks");
		}
		return { projectId: checkedProject.value, sessionId: rawSessionId.trim(), operation: operation };
	}

	async function resolveProjectMain(projectId, sessionId, projectFromAuthorizer) {
		if (typeof isProjectMain === "function") {
			try {
				return Boolean(await isProjectMain(projectId, sessionId));
			} catch (error) {
				throw new ExperienceError(EXPERIENCE_ERROR_CODES.forbidden, "failed to resolve project main session", { cause: error });
			}
		}
		if (isPlainObject(projectFromAuthorizer) && typeof projectFromAuthorizer.mainSessionId === "string") {
			return projectFromAuthorizer.mainSessionId === sessionId;
		}
		if (typeof getProject === "function") {
			try {
				const project = await getProject(projectId);
				return isPlainObject(project) && project.mainSessionId === sessionId;
			} catch (error) {
				throw new ExperienceError(EXPERIENCE_ERROR_CODES.forbidden, "failed to resolve project main session", { cause: error });
			}
		}
		// 没有主会话信息时按普通成员处理：只能看自己的记录，绝不默认放开全项目。
		return false;
	}

	async function authorize(context) {
		let project;
		try {
			project = await authorizer(context.projectId, context.sessionId, { operation: context.operation });
		} catch (error) {
			if (error instanceof ExperienceError) throw error;
			throw new ExperienceError(EXPERIENCE_ERROR_CODES.forbidden, "project access check failed", { cause: error });
		}
		if (project === false || project === null || project === 0) {
			throw new ExperienceError(EXPERIENCE_ERROR_CODES.forbidden, "session is not allowed to access this project", {
				projectId: context.projectId,
				sessionId: context.sessionId,
				operation: context.operation
			});
		}
		const isMain = await resolveProjectMain(context.projectId, context.sessionId, project);
		return { isMain: isMain, project: isPlainObject(project) ? project : undefined };
	}

	function requestExperienceId(input) {
		const checked = validateExperienceId(input.experienceId === undefined ? input.id : input.experienceId);
		if (checked.error) throw invalidInput(checked.error);
		return checked.value;
	}

	function payloadOf(input) {
		if (isPlainObject(input.experience)) return input.experience;
		if (isPlainObject(input.patch)) return input.patch;
		return input;
	}

	async function list(input) {
		const context = requestContext(input || {}, "list");
		const access = await authorize(context);
		const snapshot = readProjectFile(context.projectId);
		const includeDisabled = input.includeDisabled === true;
		const status = input.status === undefined ? undefined : input.status;
		if (status !== undefined && EXPERIENCE_STATUSES.indexOf(status) < 0) {
			throw invalidInput("status must be one of " + EXPERIENCE_STATUSES.join(", "));
		}
		let scopeFilter;
		if (input.scope !== undefined) {
			const cleanedScope = cleanScope(input.scope);
			if (cleanedScope.error) throw invalidInput(cleanedScope.error);
			scopeFilter = scopeKey(cleanedScope.value);
		}
		const query = typeof input.query === "string" ? input.query.trim().toLowerCase() : "";
		const limit = input.limit === undefined ? EXPERIENCE_LIMITS.listDefault : input.limit;
		if (!Number.isInteger(limit) || limit < 1 || limit > EXPERIENCE_LIMITS.listMax) {
			throw invalidInput("limit must be an integer in 1.." + EXPERIENCE_LIMITS.listMax);
		}
		const offset = input.offset === undefined ? 0 : input.offset;
		if (!Number.isInteger(offset) || offset < 0) throw invalidInput("offset must be a non-negative integer");

		let rows = snapshot.records.filter(function (record) {
			if (!canReadExperience(record, context.sessionId, access.isMain)) return false;
			if (status !== undefined) return record.status === status;
			return includeDisabled || record.status === "active";
		});
		if (scopeFilter !== undefined) rows = rows.filter(function (record) { return scopeKey(record.scope) === scopeFilter; });
		if (query !== "") {
			rows = rows.filter(function (record) {
				return (record.trigger + "\n" + record.action + "\n" + record.condition).toLowerCase().indexOf(query) >= 0;
			});
		}
		rows.sort(function (left, right) {
			if (left.updatedAt !== right.updatedAt) return right.updatedAt - left.updatedAt;
			return left.experienceId.localeCompare(right.experienceId);
		});
		return rows.slice(offset, offset + limit);
	}

	async function read(input) {
		const context = requestContext(input || {}, "read");
		const access = await authorize(context);
		const experienceId = requestExperienceId(input || {});
		const snapshot = readProjectFile(context.projectId);
		const record = snapshot.records.find(function (row) { return row.experienceId === experienceId; });
		if (record === undefined || !canReadExperience(record, context.sessionId, access.isMain)) return undefined;
		return record;
	}

	async function create(input) {
		const context = requestContext(input || {}, "create");
		await authorize(context);
		const cleaned = validateExperienceInput(payloadOf(input));
		if (cleaned.error) throw invalidInput(cleaned.error);
		return withProjectLock(context.projectId, function () {
			const snapshot = readProjectFile(context.projectId);
			if (snapshot.readonly) {
				throw new ExperienceError(EXPERIENCE_ERROR_CODES.readonly, "experience store is read-only after corruption; restore or remove the backup before writing", {
					projectId: context.projectId,
					backupPath: snapshot.backupPath
				});
			}
			if (snapshot.records.length >= EXPERIENCE_LIMITS.recordsPerProject) {
				throw new ExperienceError(EXPERIENCE_ERROR_CODES.conflict, "too many experiences in this project (limit " + EXPERIENCE_LIMITS.recordsPerProject + ")");
			}
			const taken = new Set(snapshot.records.map(function (record) { return record.experienceId; }));
			let experienceId;
			for (let attempt = 0; attempt < 10; attempt += 1) {
				const candidate = makeId();
				const checked = validateExperienceId(candidate);
				if (checked.error) throw invalidInput("id() returned an invalid experienceId: " + checked.error);
				if (!taken.has(candidate)) {
					experienceId = candidate;
					break;
				}
			}
			if (experienceId === undefined) {
				throw new ExperienceError(EXPERIENCE_ERROR_CODES.conflict, "could not allocate a unique experienceId");
			}
			const now = normalizeNow(clock);
			const record = newExperienceRecord({
				experienceId: experienceId,
				projectId: context.projectId,
				input: cleaned.value,
				sessionId: context.sessionId,
				now: now
			});
			writeProjectFile(context.projectId, snapshot.records.concat([record]));
			return record;
		});
	}

	async function update(input) {
		const context = requestContext(input || {}, "update");
		const access = await authorize(context);
		const experienceId = requestExperienceId(input || {});
		const cleaned = validateExperiencePatch(payloadOf(input));
		if (cleaned.error) throw invalidInput(cleaned.error);
		return withProjectLock(context.projectId, function () {
			const snapshot = readProjectFile(context.projectId);
			if (snapshot.readonly) {
				throw new ExperienceError(EXPERIENCE_ERROR_CODES.readonly, "experience store is read-only after corruption; restore or remove the backup before writing", {
					projectId: context.projectId,
					backupPath: snapshot.backupPath
				});
			}
			const index = snapshot.records.findIndex(function (record) { return record.experienceId === experienceId; });
			if (index < 0) return undefined;
			const current = snapshot.records[index];
			if (!canWriteExperience(current, context.sessionId, access.isMain)) {
				throw new ExperienceError(EXPERIENCE_ERROR_CODES.forbidden, "only the project main session or the experience owner can update it", {
					projectId: context.projectId,
					experienceId: experienceId
				});
			}
			const applied = applyExperienceUpdate(current, cleaned.value, { now: normalizeNow(clock), sessionId: context.sessionId });
			if (applied.error) throw invalidInput(applied.error);
			if (!applied.changed) return current;
			const records = snapshot.records.slice();
			records[index] = applied.experience;
			writeProjectFile(context.projectId, records);
			return applied.experience;
		});
	}

	async function disable(input) {
		const context = requestContext(input || {}, "disable");
		const access = await authorize(context);
		const experienceId = requestExperienceId(input || {});
		const reason = input.reason === undefined ? "" : input.reason;
		if (typeof reason !== "string") throw invalidInput("disable reason must be a string");
		if (reason.length > EXPERIENCE_LIMITS.disableReason) {
			throw invalidInput("disable reason exceeds " + EXPERIENCE_LIMITS.disableReason + " chars");
		}
		return withProjectLock(context.projectId, function () {
			const snapshot = readProjectFile(context.projectId);
			if (snapshot.readonly) {
				throw new ExperienceError(EXPERIENCE_ERROR_CODES.readonly, "experience store is read-only after corruption; restore or remove the backup before writing", {
					projectId: context.projectId,
					backupPath: snapshot.backupPath
				});
			}
			const index = snapshot.records.findIndex(function (record) { return record.experienceId === experienceId; });
			if (index < 0) return undefined;
			const current = snapshot.records[index];
			if (!canWriteExperience(current, context.sessionId, access.isMain)) {
				throw new ExperienceError(EXPERIENCE_ERROR_CODES.forbidden, "only the project main session or the experience owner can disable it", {
					projectId: context.projectId,
					experienceId: experienceId
				});
			}
			const applied = disableExperienceRecord(current, { now: normalizeNow(clock), sessionId: context.sessionId, reason: reason });
			if (applied.error) throw invalidInput(applied.error);
			if (!applied.changed) return current;
			const records = snapshot.records.slice();
			records[index] = applied.experience;
			writeProjectFile(context.projectId, records);
			return applied.experience;
		});
	}

	return {
		root: root,
		projectDir: function (projectId) { return experienceProjectDir(root, projectId); },
		storePath: function (projectId) { return experienceStorePath(root, projectId); },
		list: list,
		read: read,
		create: create,
		update: update,
		disable: disable
	};
}
