import { promises as fsPromises, watch as fsWatch } from "node:fs";
import { homedir } from "node:os";
import { posix as posixPath, win32 as win32Path } from "node:path";
import { SourceError, SOURCE_ERROR_CODES, sanitizeSourceText } from "./errors.js";
import { candidateEventId, createCandidateEvent } from "./events.js";

const REQUIRED_IGNORED_SEGMENTS = Object.freeze([".dsh-superagent", ".tower"]);
const DEFAULT_IGNORED_SEGMENTS = Object.freeze([".git", "node_modules"]);
const DEFAULT_DEBOUNCE_MS = 120;
const DEFAULT_MAX_DEPTH = 32;

function isWindowsPath(value) {
	return /^[a-zA-Z]:[\\/]/.test(value) || /^\\\\/.test(value);
}

function pathApiFor(value, platform = process.platform) {
	return platform === "win32" || isWindowsPath(value) ? win32Path : posixPath;
}

function expandHome(raw, homeDir, api) {
	if (raw === "~") return homeDir;
	if (raw.startsWith("~/") || raw.startsWith("~\\")) return api.join(homeDir, raw.slice(2));
	return raw;
}

/** 路径归一化同时接受 Windows / POSIX 写法；Windows 比较不区分大小写。 */
export function normalizeWorkspacePath(input, options = {}) {
	if (typeof input !== "string" || input.trim() === "") throw new SourceError(SOURCE_ERROR_CODES.CONFIG_INVALID, "workspace path must be a non-empty string", { field: "roots" });
	const platform = options.platform || process.platform;
	const api = pathApiFor(input, platform);
	const homeDir = options.homeDir || homedir();
	const cwd = options.cwd || process.cwd();
	const expanded = expandHome(input, homeDir, api);
	return api.resolve(api.isAbsolute(cwd) || isWindowsPath(cwd) ? cwd : api.resolve(cwd), expanded);
}

function comparisonKey(value, api) {
	return api === win32Path ? value.toLowerCase() : value;
}

export function workspacePathsEqual(left, right, options = {}) {
	const api = pathApiFor(left, options.platform);
	return comparisonKey(api.normalize(left), api) === comparisonKey(api.normalize(right), api);
}

export function isWorkspacePathInside(parent, child, options = {}) {
	const api = pathApiFor(parent, options.platform);
	const normalizedParent = api.normalize(parent);
	const normalizedChild = api.normalize(child);
	const relative = api.relative(comparisonKey(normalizedParent, api), comparisonKey(normalizedChild, api));
	return relative === "" || (!relative.startsWith("..") && !api.isAbsolute(relative));
}

function normalizeIgnoreSegments(ignore) {
	const values = Array.isArray(ignore) ? ignore : [];
	return new Set([...REQUIRED_IGNORED_SEGMENTS, ...DEFAULT_IGNORED_SEGMENTS, ...values]
		.filter((item) => typeof item === "string" && item.trim() !== "")
		.map((item) => item.trim().replace(/^[\\/]+|[\\/]+$/g, "").toLowerCase()));
}

function pathSegments(value) {
	return value.split(/[\\/]+/).filter(Boolean).map((segment) => segment.toLowerCase());
}

function resolveDshHome(options, api) {
	const env = options.env && typeof options.env === "object" ? options.env : {};
	const configured = typeof env.DSH_HOME === "string" ? env.DSH_HOME : "";
	const homeDir = options.homeDir || homedir();
	if (configured.trim() === "") return api.resolve(api.join(homeDir, ".dsh"));
	return api.resolve(expandHome(configured, homeDir, api));
}

/**
 * 解析显式 roots。历史 bug 是 roots 为空时偷偷回退 process.cwd()/项目根，导致监听宿主状态目录；
 * 这里缺失、空数组、非数组一律 fail-fast，只有调用方明确列出的目录才会成为监听根。
 */
export function resolveWorkspaceRoots(config = {}, options = {}) {
	if (!Array.isArray(config.roots) || config.roots.length === 0) {
		throw new SourceError(SOURCE_ERROR_CODES.CONFIG_INVALID, "workspace source requires an explicit non-empty roots array", { field: "roots" });
	}
	const roots = [];
	for (const raw of config.roots) {
		const root = normalizeWorkspacePath(raw, options);
		if (!roots.some((item) => workspacePathsEqual(item, root, options))) roots.push(root);
	}
	return roots;
}

export function createWorkspacePolicy(config = {}, options = {}) {
	const roots = resolveWorkspaceRoots(config, options);
	const platform = options.platform || process.platform;
	const rootApi = pathApiFor(roots[0], platform);
	const dshHome = normalizeWorkspacePath(config.dshHome || resolveDshHome(options, rootApi), { ...options, platform });
	const stateDir = config.stateDir || options.env && options.env.DSH_STATE_DIR || options.env && options.env.STATE_DIR;
	const normalizedStateDir = stateDir ? normalizeWorkspacePath(stateDir, { ...options, platform }) : null;
	const ignoredSegments = normalizeIgnoreSegments(config.ignore);
	return { roots, dshHome, stateDir: normalizedStateDir, ignoredSegments, platform };
}

/** 统一排除规则：目录名、DSH_HOME、stateDir 三者命中任意一个即排除。 */
export function isExcludedWorkspacePath(filePath, policy) {
	if (typeof filePath !== "string" || filePath === "") return true;
	const api = pathApiFor(filePath, policy.platform);
	const absolute = api.isAbsolute(filePath) || isWindowsPath(filePath);
	const normalized = absolute ? api.resolve(filePath) : filePath.replace(/\\/g, "/");
	const segments = pathSegments(normalized);
	if (segments.some((segment) => policy.ignoredSegments.has(segment))) return true;
	if (!absolute) return false;
	if (isWorkspacePathInside(policy.dshHome, normalized, { platform: policy.platform })) return true;
	if (policy.stateDir && isWorkspacePathInside(policy.stateDir, normalized, { platform: policy.platform })) return true;
	return false;
}

function relativeToRoot(root, filePath, platform) {
	const api = pathApiFor(root, platform);
	return api.relative(root, filePath).split(api.sep).join("/");
}

function signatureOf(stats) {
	return `${stats.mtimeMs}:${stats.size}:${stats.ino || ""}`;
}

function fsMethod(fsImpl, name) {
	if (fsImpl && typeof fsImpl[name] === "function") return fsImpl[name].bind(fsImpl);
	if (fsImpl && fsImpl.promises && typeof fsImpl.promises[name] === "function") return fsImpl.promises[name].bind(fsImpl.promises);
	const fallback = name === "watch" ? fsWatch : fsPromises[name];
	if (typeof fallback !== "function") throw new SourceError(SOURCE_ERROR_CODES.CONFIG_INVALID, `filesystem implementation lacks ${name}`, { field: "fsImpl" });
	return fallback.bind(name === "watch" ? undefined : fsPromises);
}

function normalizeWorkspaceConfig(raw = {}) {
	const debounceMs = Number.isInteger(raw.debounceMs) && raw.debounceMs >= 0 && raw.debounceMs <= 10_000 ? raw.debounceMs : DEFAULT_DEBOUNCE_MS;
	const maxDepth = Number.isInteger(raw.maxDepth) && raw.maxDepth >= 0 && raw.maxDepth <= 256 ? raw.maxDepth : DEFAULT_MAX_DEPTH;
	return {
		id: typeof raw.id === "string" && raw.id.trim() !== "" ? raw.id.trim() : "workspace",
		projectId: typeof raw.projectId === "string" ? raw.projectId : "",
		debounceMs,
		maxDepth,
		emitExisting: raw.emitExisting === true
	};
}

/** 工作区只读文件监听器：显式 roots、排除宿主状态目录、Windows 路径归一化。 */
export function createWorkspaceSource(rawConfig = {}, options = {}) {
	const config = normalizeWorkspaceConfig(rawConfig);
	const policy = createWorkspacePolicy(rawConfig, options);
	const fsImpl = options.fsImpl;
	const watcherImpl = options.watcherImpl;
	const now = typeof options.now === "function" ? options.now : Date.now;
	const readdir = fsMethod(fsImpl, "readdir");
	const stat = fsMethod(fsImpl, "stat");
	const watch = watcherImpl || fsMethod(fsImpl, "watch");
	const snapshots = new Map(policy.roots.map((root) => [root, new Map()]));
	const initialized = new Set();
	const watchers = new Map();
	const timers = new Map();
	let eventSink = null;
	let reportError = null;
	let isStarted = false;

	async function scanRoot(root, options = {}) {
		const previous = snapshots.get(root) || new Map();
		const next = new Map();
		const events = [];
		const api = pathApiFor(root, policy.platform);
		const rootKey = comparisonKey(root, api);
		const isBaseline = !initialized.has(rootKey);

		async function walk(directory, depth) {
			if (depth > config.maxDepth || isExcludedWorkspacePath(directory, policy)) return;
			let entries;
			try {
				entries = await readdir(directory, { withFileTypes: true });
			} catch (error) {
				throw new SourceError(SOURCE_ERROR_CODES.SOURCE_INVALID, `cannot read workspace directory: ${sanitizeSourceText(directory, [], 300)}`, { field: "roots" });
			}
			entries.sort((left, right) => String(left.name).localeCompare(String(right.name)));
			for (const entry of entries) {
				const fullPath = api.join(directory, entry.name);
				if (isExcludedWorkspacePath(fullPath, policy)) continue;
				const isDirectory = typeof entry.isDirectory === "function" ? entry.isDirectory() : false;
				const isSymbolicLink = typeof entry.isSymbolicLink === "function" && entry.isSymbolicLink();
				if (isSymbolicLink) continue;
				if (isDirectory) {
					await walk(fullPath, depth + 1);
					continue;
				}
				let stats;
				try {
					stats = await stat(fullPath);
				} catch {
					continue;
				}
				if (!stats.isFile()) continue;
				const relative = relativeToRoot(root, fullPath, policy.platform);
				const signature = signatureOf(stats);
				next.set(comparisonKey(relative, posixPath), { relative, signature, mtimeMs: stats.mtimeMs });
			}
		}

		await walk(root, 0);
		for (const [key, current] of next) {
			const old = previous.get(key);
			if (old && old.signature === current.signature) continue;
			if (isBaseline && options.emitExisting !== true) continue;
			const change = old ? "changed" : "created";
			const at = Number.isFinite(current.mtimeMs) && current.mtimeMs > 0 ? new Date(current.mtimeMs).toISOString() : new Date(now()).toISOString();
			events.push(createCandidateEvent({
				id: candidateEventId("workspace", rootKey, current.relative, change, current.signature),
				sourceId: config.id,
				kind: `workspace.file.${change}`,
				externalId: current.relative,
				occurredAt: at,
				title: `工作区文件${change === "created" ? "新增" : "变更"}：${current.relative}`,
				summary: `${root} / ${current.relative}`,
				projectId: config.projectId,
				resource: { type: "workspace_file", id: current.relative },
				recommendation: {
					title: `检查工作区文件${change === "created" ? "新增" : "变更"}：${current.relative}`,
					description: summaryFor(root, current.relative),
					reason: "文件监听只产出候选，需人工决定是否建任务",
					priority: "low"
				},
				metadata: { root, relativePath: current.relative, change },
				now: now()
			}));
		}
		for (const [key, old] of previous) {
			if (next.has(key)) continue;
			events.push(createCandidateEvent({
				id: candidateEventId("workspace", rootKey, old.relative, "deleted", now()),
				sourceId: config.id,
				kind: "workspace.file.deleted",
				externalId: old.relative,
				occurredAt: new Date(now()).toISOString(),
				title: `工作区文件删除：${old.relative}`,
				summary: `${root} / ${old.relative}`,
				projectId: config.projectId,
				resource: { type: "workspace_file", id: old.relative },
				recommendation: {
					title: `检查工作区文件删除：${old.relative}`,
					description: summaryFor(root, old.relative),
					reason: "文件监听只产出候选，需人工决定是否建任务",
					priority: "low"
				},
				metadata: { root, relativePath: old.relative, change: "deleted" },
				now: now()
			}));
		}
		snapshots.set(root, next);
		initialized.add(rootKey);
		return events;
	}

	function summaryFor(root, relative) {
		return `${root}/${relative}`;
	}

	function closeWatchers() {
		for (const watcher of watchers.values()) {
			try { watcher.close(); } catch { /* 已关闭 */ }
		}
		watchers.clear();
		for (const timer of timers.values()) clearTimeout(timer);
		timers.clear();
	}

	async function attachWatchers(root) {
		const api = pathApiFor(root, policy.platform);
		async function walk(directory, depth) {
			if (depth > config.maxDepth || isExcludedWorkspacePath(directory, policy) || watchers.has(comparisonKey(directory, api))) return;
			const watcher = watch(directory, { persistent: false }, (eventType, filename) => {
				const name = filename === null || filename === undefined ? "" : String(filename);
				const changed = name === "" ? directory : api.join(directory, name);
				if (changed !== directory && isExcludedWorkspacePath(changed, policy)) return;
				const key = comparisonKey(root, api);
				if (timers.has(key)) clearTimeout(timers.get(key));
				timers.set(key, setTimeout(() => {
					timers.delete(key);
					scanRoot(root).then(async (events) => {
						if (eventSink) for (const event of events) eventSink(event);
						await attachWatchers(root);
					}).catch((error) => {
						if (reportError) reportError(error);
					});
				}, config.debounceMs));
			});
			if (typeof watcher.on === "function") watcher.on("error", (error) => {
				if (reportError) reportError(error);
			});
			watchers.set(comparisonKey(directory, api), watcher);
			let entries = await readdir(directory, { withFileTypes: true });
			entries.sort((left, right) => String(left.name).localeCompare(String(right.name)));
			for (const entry of entries) {
				const fullPath = api.join(directory, entry.name);
				if (isExcludedWorkspacePath(fullPath, policy)) continue;
				if (typeof entry.isDirectory === "function" && entry.isDirectory() && !(typeof entry.isSymbolicLink === "function" && entry.isSymbolicLink())) {
					await walk(fullPath, depth + 1);
				}
			}
		}
		await walk(root, 0);
	}

	async function start(context = {}) {
		if (isStarted) return;
		eventSink = typeof context.emit === "function" ? context.emit : null;
		reportError = typeof context.reportError === "function" ? context.reportError : null;
		try {
			for (const root of policy.roots) {
				const stats = await stat(root);
				if (!stats.isDirectory()) throw new SourceError(SOURCE_ERROR_CODES.CONFIG_INVALID, `workspace root is not a directory: ${root}`, { field: "roots" });
				if (isExcludedWorkspacePath(root, policy)) throw new SourceError(SOURCE_ERROR_CODES.CONFIG_INVALID, `workspace root is excluded: ${root}`, { field: "roots" });
				snapshots.set(root, new Map());
				initialized.delete(comparisonKey(root, pathApiFor(root, policy.platform)));
				const baselineEvents = await scanRoot(root, { emitExisting: config.emitExisting });
				if (config.emitExisting && eventSink) {
					for (const event of baselineEvents) eventSink(event);
				}
				await attachWatchers(root);
			}
			isStarted = true;
		} catch (error) {
			closeWatchers();
			throw error;
		}
	}

	async function poll() {
		const events = [];
		for (const root of policy.roots) events.push(...await scanRoot(root));
		return { events, cursor: { version: 1 } };
	}

	async function stop() {
		isStarted = false;
		eventSink = null;
		reportError = null;
		closeWatchers();
	}

	return {
		id: config.id,
		kind: "workspace",
		readOnly: true,
		start,
		poll,
		stop,
		config: Object.freeze({
			...config,
			roots: Object.freeze([...policy.roots]),
			dshHome: policy.dshHome,
			stateDir: policy.stateDir,
			ignoredSegments: Object.freeze([...policy.ignoredSegments])
		})
	};
}

export { normalizeWorkspaceConfig };
