/**
 * 任务级 Git 集成门禁的纯逻辑层。
 *
 * 这里只读「事实」并给结论，不执行 git、不碰磁盘、不取当前时间：
 *   - build / artifact 的 review 必须绑定 exact tip；rebase 后 tip 一变，旧 review 立即失效；
 *   - artifact 还必须有绑定同一 tip 的人类验收（bySessionId + keyArtifacts）；
 *   - survey 只允许零 diff；
 *   - scope 之外的改动、dirty checkout、仍在执行的 agent 都不能合并。
 *
 * 宿主适配在 lib/git-worktree.js。数据形状对应 docs/plans/absorption-p1-p3.md，
 * 不引入 Tower 的 .tower 状态协议，也不在这里自动提交 base。
 */

export const TASK_KINDS = Object.freeze(["build", "survey", "artifact"]);
export const INTEGRATION_STATUSES = Object.freeze(["prepared", "running", "review", "ready", "merged", "conflict", "abandoned"]);
export const REVIEW_STATUSES = Object.freeze(["clean", "dirty", "changes-requested", "pending"]);
export const MERGE_VERDICTS = Object.freeze(["merge", "hold", "fix-then-merge", ""]);

const GIT_OBJECT_ID = /^[0-9a-f]{40,64}$/i;

function isPlainObject(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value);
}

function text(value) {
	return typeof value === "string" ? value.trim() : "";
}

function objectId(value) {
	const id = text(value);
	return GIT_OBJECT_ID.test(id) ? id : "";
}

function stringList(value) {
	return Array.isArray(value) ? value.filter((item) => typeof item === "string" && item.trim() !== "").map((item) => item.trim()) : [];
}

/** 旧任务没有新字段时得到一个安全的空 integration，不修改入参。 */
export function normalizeIntegration(raw) {
	const source = isPlainObject(raw) ? raw : {};
	const status = INTEGRATION_STATUSES.includes(source.status) ? source.status : "prepared";
	return {
		repoRoot: text(source.repoRoot),
		baseBranch: text(source.baseBranch),
		branch: text(source.branch),
		worktreePath: text(source.worktreePath),
		baseTip: objectId(source.baseTip),
		headTip: objectId(source.headTip),
		completionTip: objectId(source.completionTip),
		status,
		mergeCommit: objectId(source.mergeCommit),
		mergedAt: typeof source.mergedAt === "number" && Number.isFinite(source.mergedAt) ? source.mergedAt : null,
		lastError: text(source.lastError)
	};
}

/** task.kind 缺省按 build；未知值也回 build，避免坏数据绕过 review。 */
export function taskKind(task) {
	const kind = isPlainObject(task) ? task.kind : "";
	return TASK_KINDS.includes(kind) ? kind : "build";
}

/**
 * execution 只要没有 finishedAt / stopReason，就仍可能正在写 worktree。
 * 心跳过期不代表进程已退出；未知状态不能当 idle。
 */
export function isExecutionLive(execution) {
	if (!isPlainObject(execution) || text(execution.sessionId) === "") return false;
	if (typeof execution.finishedAt === "number" && Number.isFinite(execution.finishedAt)) return false;
	return text(execution.stopReason) === "";
}

export function liveWorkerBlocks(task, workers) {
	const blocks = [];
	const list = Array.isArray(workers) ? workers : [];
	const busy = list.filter((worker) => isPlainObject(worker) && worker.status === "busy");
	const unknown = list.filter((worker) => isPlainObject(worker) && worker.status !== "idle" && worker.status !== "busy");
	if (busy.length > 0) {
		blocks.push({ reason: "worker-busy", message: "worker(s) are still running: " + busy.map((worker) => text(worker.name) || text(worker.agentId) || "unknown").join(", ") });
	}
	if (unknown.length > 0) {
		blocks.push({ reason: "worker-unknown", message: "worker runtime is not authoritatively idle: " + unknown.map((worker) => text(worker.name) || text(worker.agentId) || "unknown").join(", ") });
	}
	if (isExecutionLive(task && task.execution)) {
		blocks.push({ reason: "worker-busy", message: "task execution has not finished; wait for the agent to stop before merging or tearing down" });
	}
	return blocks;
}

/** 任务是否已报完工；done 是执行器自报，不等同于人工验收。 */
export function isTaskCompleted(task) {
	if (!isPlainObject(task) || task.status === "deleted") return false;
	if (task.status === "completed") return true;
	return isPlainObject(task.report) && task.report.status === "done";
}

// ── scope glob ────────────────────────────────────────────────────────────────

/**
 * 把单个 scope glob 编译成正则。语义是 git 路径风格：
 *   *         不跨 /
 *   **        跨 /
 *   双星加斜杠  零个或多个目录
 *   ?         一个非 / 字符
 *   [abc]     字符类
 * 结尾 / 或没有 magic 的路径按目录前缀处理（lib 与 lib/ 都覆盖 lib 下全部文件）。
 * 绝对路径、Windows 盘符和 .. 一律拒绝，避免 scope 被写成逃逸仓外的路径。
 */
export function compileScopeGlob(rawPattern) {
	if (typeof rawPattern !== "string") return { error: "scope must be a string" };
	let pattern = rawPattern.trim().replace(/\\/g, "/");
	if (pattern === "") return { error: "scope must not be empty" };
	if (pattern.startsWith("/") || /^[A-Za-z]:\//.test(pattern) || pattern.includes("\0")) return { error: "scope must be repository-relative: " + rawPattern };
	while (pattern.startsWith("./")) pattern = pattern.slice(2);
	if (pattern === "" || pattern === ".") return { error: "scope must name a path: " + rawPattern };
	const directoryPrefix = pattern.endsWith("/");
	if (directoryPrefix) pattern = pattern.replace(/\/+$/, "");
	const segments = pattern.split("/");
	if (segments.some((segment) => segment === "..")) return { error: "scope must not contain '..': " + rawPattern };
	if (segments.some((segment) => segment === "")) return { error: "scope must not contain empty path segments: " + rawPattern };
	const plainPath = directoryPrefix || !/[*?[{]/.test(pattern);

	// 只支持一层、无嵌套的 {a,b} 扩展；复杂表达式交给调用方拆成多个 scope。
	const alternatives = expandBraces(pattern);
	if (alternatives.length > 1) {
		const compiled = alternatives.map((item) => compileScopeGlob(item));
		const failed = compiled.find((item) => item.error);
		if (failed) return failed;
		const combined = regexOrError("^(?:" + compiled.map((item) => item.regex.source).join("|") + ")$");
		return combined === undefined ? { error: "invalid scope glob: " + rawPattern } : { regex: combined };
	}

	let out = "^";
	for (let i = 0; i < pattern.length; i += 1) {
		const char = pattern[i];
		if (char === "*") {
			if (pattern[i + 1] === "*") {
				while (pattern[i + 1] === "*") i += 1;
				if (pattern[i + 1] === "/") {
					i += 1;
					out += "(?:[^/]+/)*";
				} else out += ".*";
			} else out += "[^/]*";
			continue;
		}
		if (char === "?") { out += "[^/]"; continue; }
		if (char === "[") {
			const close = pattern.indexOf("]", i + 1);
			if (close < 0) return { error: "unterminated character class in scope: " + rawPattern };
			let body = pattern.slice(i + 1, close);
			if (body === "") return { error: "empty character class in scope: " + rawPattern };
			if (body[0] === "!") body = "^" + body.slice(1);
			body = body.replace(/\\/g, "\\\\");
			out += "[" + body + "]";
			i = close;
			continue;
		}
		if ("\\^$+.()|{}".includes(char)) out += "\\" + char;
		else out += char;
	}
	// 没有 magic 的目录前缀：lib 精确匹配 lib，也匹配 lib/a.js。
	if (plainPath) out += "(?:/.*)?";
	out += "$";
	const regex = regexOrError(out);
	return regex === undefined ? { error: "invalid scope glob: " + rawPattern } : { regex };
}

function regexOrError(source) {
	try {
		return new RegExp(source);
	} catch {
		return undefined;
	}
}

function expandBraces(pattern) {
	const open = pattern.indexOf("{");
	if (open < 0) return [pattern];
	const close = pattern.indexOf("}", open + 1);
	if (close < 0 || pattern.slice(open + 1, close).includes("{")) return [pattern];
	const body = pattern.slice(open + 1, close);
	if (!body.includes(",")) return [pattern];
	const parts = body.split(",");
	if (parts.length < 2) return [pattern];
	const prefix = pattern.slice(0, open);
	const suffix = pattern.slice(close + 1);
	return parts.flatMap((part) => expandBraces(prefix + part + suffix));
}

export function validateScopeGlobs(scopes) {
	if (!Array.isArray(scopes)) return { error: "writeScopes must be an array" };
	const compiled = [];
	for (const scope of scopes) {
		const result = compileScopeGlob(scope);
		if (result.error) return result;
		compiled.push(result.regex);
	}
	return { regexes: compiled };
}

export function isPathInScopes(file, scopes) {
	if (typeof file !== "string" || file === "" || file.includes("\0")) return false;
	const normalized = file.replace(/\\/g, "/").replace(/^\.\//, "");
	if (normalized.startsWith("/") || /^[A-Za-z]:\//.test(normalized) || normalized.split("/").includes("..")) return false;
	const checked = validateScopeGlobs(scopes);
	if (checked.error) return false;
	return checked.regexes.some((regex) => regex.test(normalized));
}

export function checkTaskScope(task, changedFiles) {
	const scopes = isPlainObject(task) && Array.isArray(task.writeScopes) ? task.writeScopes : [];
	const files = Array.isArray(changedFiles) ? changedFiles : [];
	const outside = files.filter((file) => !isPathInScopes(file, scopes));
	if (outside.length > 0) {
		return {
			ok: false,
			reason: "out-of-scope",
			message: "changed files outside declared writeScopes" + (scopes.length > 0 ? " (" + scopes.join(", ") + ")" : " (none declared)") + ": " + outside.join(", "),
			outside
		};
	}
	return { ok: true, outside: [] };
}

// ── review / acceptance ───────────────────────────────────────────────────────

/** 取最新一条明确盖了本任务章的 review；有 stamped review 时不拿旧 unstamped review 冒充。 */
export function selectTaskReview(reviews, taskId) {
	const list = (Array.isArray(reviews) ? reviews : []).filter(isPlainObject);
	const stamped = list.filter((review) => text(review.taskId) === text(taskId));
	const candidates = stamped.length > 0 ? stamped : list.filter((review) => text(review.taskId) === "");
	let selected;
	for (const review of candidates) {
		const at = typeof review.at === "number" && Number.isFinite(review.at) ? review.at : 0;
		if (selected === undefined || at >= selected.at) selected = { review, at };
	}
	return selected === undefined ? undefined : selected.review;
}

export function reviewBinding(review, tip) {
	if (review === undefined || objectId(tip) === "") return undefined;
	return objectId(review.reviewedCommit) === objectId(tip) ? "exact-tip" : "stale-tip";
}

/** 清洗 review 上报；时间与 taskId 由宿主传入，保持纯函数。 */
export function cleanReviewInput(payload, options) {
	if (!isPlainObject(payload)) return { error: "review must be an object" };
	const reviewerSessionId = text(payload.reviewerSessionId);
	if (reviewerSessionId === "") return { error: "reviewerSessionId is required" };
	const status = text(payload.status);
	if (!REVIEW_STATUSES.includes(status)) return { error: "status must be one of " + REVIEW_STATUSES.join(", ") };
	const merge = payload.merge === undefined ? "" : text(payload.merge);
	if (!MERGE_VERDICTS.includes(merge)) return { error: "merge must be one of merge, hold, fix-then-merge" };
	const reviewedCommit = objectId(payload.reviewedCommit);
	if (reviewedCommit === "") return { error: "reviewedCommit must be a git object id" };
	const value = {
		taskId: text(options && options.taskId),
		reviewerSessionId,
		status,
		merge,
		reviewedCommit,
		findings: stringList(payload.findings),
		at: options && typeof options.now === "number" && Number.isFinite(options.now) ? options.now : 0
	};
	return { value };
}

export function cleanAcceptanceInput(payload, options) {
	if (!isPlainObject(payload)) return { error: "acceptance must be an object" };
	const bySessionId = text(payload.bySessionId);
	if (bySessionId === "") return { error: "bySessionId is required" };
	const commitTip = objectId(payload.commitTip);
	if (commitTip === "") return { error: "commitTip must be a git object id" };
	const keyArtifacts = stringList(payload.keyArtifacts);
	if (keyArtifacts.length === 0) return { error: "keyArtifacts must not be empty" };
	return {
		value: {
			bySessionId,
			commitTip,
			keyArtifacts,
			at: options && typeof options.now === "number" && Number.isFinite(options.now) ? options.now : 0
		}
	};
}

function artifactAcceptanceBlocks(task, tip, completionTip) {
	const acceptance = isPlainObject(task.acceptance) ? task.acceptance : undefined;
	if (acceptance === undefined || text(acceptance.bySessionId) === "") {
		return [{ reason: "acceptance-required", message: "artifact task requires explicit human acceptance with bySessionId" }];
	}
	const acceptedTip = objectId(acceptance.commitTip);
	if (completionTip === "") {
		return [{ reason: "completion-tip-mismatch", message: "artifact task has no recorded completionTip; acceptance cannot be bound to a delivery" }];
	}
	if (acceptedTip !== tip || acceptedTip !== completionTip) {
		return [{ reason: "acceptance-tip-mismatch", message: "artifact acceptance is not bound to the current completion tip; fresh human acceptance is required" }];
	}
	if (stringList(acceptance.keyArtifacts).length === 0) {
		return [{ reason: "key-artifacts-required", message: "artifact acceptance must name at least one key artifact" }];
	}
	return [];
}

function reviewBlocks(review, tip, kind) {
	if (review === undefined) {
		return [{ reason: "no-review", message: kind === "artifact" ? "artifact task requires human acceptance or an exact-tip clean review" : "task has no exact-tip review" }];
	}
	if (review.merge === "hold") return [{ reason: "review-hold", message: "latest review says hold" }];
	if (review.status !== "clean") return [{ reason: "not-clean", message: "latest review is not clean" }];
	if (review.merge !== "merge" && (kind === "artifact" || review.merge === "fix-then-merge")) {
		return [{ reason: "review-not-approved", message: "latest review does not approve merge" }];
	}
	if (objectId(review.reviewedCommit) !== tip) {
		return [{ reason: "tip-moved", message: "branch tip moved after review; re-review the exact tip" }];
	}
	return [];
}

/**
 * 任务合并门禁。observations 由 git-worktree 宿主采集，形状为：
 *   { baseTip, headTip, checkedOutBranch, baseDirtyFiles, worktreeDirtyFiles,
 *     branch: { tip, baseIsAncestor, changedFiles } }
 *
 * 返回 { ready, noop, blocks, selectedReview, reviewBinding, observations }。
 * 与 Tower 不同：这里不实现 clean-rebase-waived，rebase 后所有 review / acceptance 都必须重做。
 */
export function evaluateTaskGate(input) {
	const task = isPlainObject(input.task) ? input.task : {};
	const observations = isPlainObject(input.observations) ? input.observations : {};
	const kind = taskKind(task);
	const integration = normalizeIntegration(task.integration);
	const branch = isPlainObject(observations.branch) ? observations.branch : undefined;
	const tip = objectId(branch ? branch.tip : observations.headTip);
	const baseTip = objectId(observations.baseTip);
	const reviews = Array.isArray(input.reviews) ? input.reviews : (Array.isArray(task.reviews) ? task.reviews : []);
	const selectedReview = kind === "survey" ? undefined : selectTaskReview(reviews, task.taskId);
	const binding = kind === "survey" ? undefined : reviewBinding(selectedReview, tip);
	const result = (blocks) => ({
		ready: blocks.length === 0,
		noop: blocks.length === 0 && kind === "survey",
		blocks,
		selectedReview,
		reviewBinding: binding,
		observations
	});
	const block = (reason, message) => result([{ reason, message }]);

	if (!isTaskCompleted(task)) return block("not-completed", "only a completed task can merge");
	const blockers = stringList(task.blockers);
	if (blockers.length > 0) return block("blockers", "task still has blockers: " + blockers.join(" | "));
	const workerBlocks = liveWorkerBlocks(task, input.workers);
	if (workerBlocks.length > 0) return result(workerBlocks);
	if (branch === undefined || tip === "") return block("branch-missing", "task branch or head tip is missing");

	if (kind === "survey") {
		const changed = stringList(branch.changedFiles);
		if (changed.length > 0) return block("read-only-survey", "survey task must have zero diff; changed: " + changed.join(", "));
		return result([]);
	}

	if (branch.baseIsAncestor === false) return block("stale-base", "base moved after the task branch was prepared; rebase and obtain fresh review first");
	if (baseTip !== "" && integration.baseTip !== "" && baseTip !== integration.baseTip) {
		return block("base-mismatch", "observed base tip differs from the task's recorded baseTip");
	}

	const completionTip = objectId(integration.completionTip);
	if (kind === "artifact") {
		const acceptanceBlocks = artifactAcceptanceBlocks(task, tip, completionTip);
		if (acceptanceBlocks.length > 0) return result(acceptanceBlocks);
		// artifact 的人类验收可以代替独立 reviewer；若另有 review，则它也不能是否决/过期状态。
		if (selectedReview !== undefined) {
			const blocks = reviewBlocks(selectedReview, tip, kind);
			if (blocks.length > 0) return result(blocks);
		}
	} else {
		const blocks = reviewBlocks(selectedReview, tip, kind);
		if (blocks.length > 0) return result(blocks);
	}

	const reportTip = objectId(task.report && task.report.commitTip);
	if (reportTip !== "" && reportTip !== tip) return block("completion-tip-mismatch", "reported commitTip differs from the branch tip");
	if (completionTip !== "" && completionTip !== tip) return block("completion-tip-mismatch", "recorded completionTip differs from the branch tip");

	const scope = checkTaskScope(task, branch.changedFiles);
	if (!scope.ok) return block(scope.reason, scope.message);
	if (integration.baseBranch !== "" && observations.checkedOutBranch !== integration.baseBranch) {
		return block("base-mismatch", "main checkout must be on recorded base branch " + integration.baseBranch);
	}
	if (stringList(observations.baseDirtyFiles).length > 0) return block("base-dirty", "base checkout has uncommitted changes");
	if (stringList(observations.worktreeDirtyFiles).length > 0) return block("not-clean", "task worktree has uncommitted changes");
	return result([]);
}

/** 兼容参考设计的命名；实现仍是鲸鱼任务级门禁，不读取 Tower 状态。 */
export const evaluateMissionGate = evaluateTaskGate;

/** 给 UI/宿主用的一句话原因；无 block 时返回空串。 */
export function gateMessage(gate) {
	if (!gate || gate.ready !== true) {
		const blocks = gate && Array.isArray(gate.blocks) ? gate.blocks : [];
		return blocks.length > 0 ? blocks[0].message : "merge gate is not ready";
	}
	return "";
}
