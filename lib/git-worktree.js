/**
 * 任务级 Git worktree 生命周期与宿主适配。
 *
 * 安全边界：
 *   - 所有 git 调用都走 node:child_process.execFile 的参数数组，不经过 shell；
 *   - prepare 只从已存在的 base tip 建分支/worktree，绝不自动提交 base；
 *   - merge / rebase / teardown 遇到 dirty worktree 或未结束的 task execution 都会拒绝；
 *   - teardown 默认用 git branch -d，未合并分支保留，绝不强删；
 *   - 冲突只回滚本次 merge/rebase 产生的状态，不 reset/clean 用户原有改动。
 *
 * 纯门禁在 lib/integration.js。这里暴露的 integrateTask 只返回新的 task 副本，
 * 存储、路由与同源鉴权由宿主负责。
 */

import { execFile } from "node:child_process";
import { access, mkdir, realpath } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";
import {
	cleanAcceptanceInput,
	cleanReviewInput,
	evaluateTaskGate,
	isExecutionLive,
	normalizeIntegration
} from "./integration.js";

const GIT_TIMEOUT_MS = 60_000;
const GIT_MAX_BUFFER = 16 * 1024 * 1024;
const OBJECT_ID = /^[0-9a-f]{40,64}$/i;

export class GitError extends Error {
	constructor(args, stderr, exitCode) {
		super("git " + args.join(" ") + " failed: " + String(stderr || "unknown error").trim());
		this.name = "GitError";
		this.args = [...args];
		this.stderr = String(stderr || "");
		this.exitCode = exitCode;
	}
}

/** execFile 参数数组是 Windows 兼容性的关键：路径含空格、中文也不需拼 pwsh 命令。 */
export function git(cwd, args, options = {}) {
	return new Promise((resolvePromise, reject) => {
		const child = execFile(
			"git",
			[...args],
			{
				cwd,
				timeout: typeof options.timeoutMs === "number" ? options.timeoutMs : GIT_TIMEOUT_MS,
				maxBuffer: typeof options.maxBuffer === "number" ? options.maxBuffer : GIT_MAX_BUFFER,
				windowsHide: true,
				env: { ...process.env, GIT_TERMINAL_PROMPT: "0", ...(options.env || {}) },
				encoding: "utf8"
			},
			(error, stdout, stderr) => {
				if (error !== null) {
					reject(new GitError(args, stderr || error.message, typeof error.code === "number" ? error.code : undefined));
					return;
				}
				resolvePromise(options.trimEnd === false ? stdout : stdout.replace(/[\r\n]+$/, ""));
			}
		);
		if (options.input !== undefined) child.stdin?.end(options.input);
	});
}

export async function tryGit(cwd, args, options = {}) {
	try {
		return await git(cwd, args, options);
	} catch (error) {
		if (error instanceof GitError && error.exitCode === 1) return null;
		throw error;
	}
}

function fail(reason, message, extra) {
	return { ok: false, reason, message, ...(extra || {}) };
}

function gitErrorResult(error) {
	return fail("git-error", error instanceof Error ? error.message : String(error));
}

async function pathExists(path) {
	try {
		await access(path);
		return true;
	} catch (error) {
		if (error && error.code === "ENOENT") return false;
		throw error;
	}
}

// Git 注册的是实际父目录（macOS 的 /var 指向 /private/var）。
// 不解析末级符号链接，避免通过别名移除另一个工作树。
async function registeredPath(path) {
	const absolute = resolve(path);
	try {
		return join(await realpath(dirname(absolute)), basename(absolute));
	} catch (error) {
		if (error.code === "ENOENT") return absolute;
		throw error;
	}
}

function samePath(a, b) {
	const left = resolve(a);
	const right = resolve(b);
	return process.platform === "win32" ? left.toLowerCase() === right.toLowerCase() : left === right;
}

function cleanObjectId(value) {
	return typeof value === "string" && OBJECT_ID.test(value) ? value : "";
}

export async function resolveRepoRoot(cwd) {
	const inside = await git(cwd, ["rev-parse", "--is-inside-work-tree"]);
	if (inside !== "true") throw new GitError(["rev-parse", "--is-inside-work-tree"], "not inside a git work tree", 1);
	const top = await git(cwd, ["rev-parse", "--show-toplevel"]);
	return realpath(top);
}

export async function currentBranch(cwd) {
	const branch = await git(cwd, ["rev-parse", "--abbrev-ref", "HEAD"]);
	if (branch === "HEAD") throw new GitError(["rev-parse", "--abbrev-ref", "HEAD"], "detached HEAD is not allowed", 1);
	return branch;
}

export async function branchTip(cwd, ref) {
	const tip = await git(cwd, ["rev-parse", "--verify", "--end-of-options", ref + "^{commit}"]);
	const id = cleanObjectId(tip);
	if (id === "") throw new GitError(["rev-parse", ref], "invalid object id: " + tip, 1);
	return id;
}

export async function branchExists(cwd, branch) {
	try {
		await git(cwd, ["show-ref", "--verify", "--quiet", "refs/heads/" + branch]);
		return true;
	} catch (error) {
		if (error instanceof GitError && error.exitCode === 1) return false;
		throw error;
	}
}

async function validateBranch(repoRoot, branch) {
	if (typeof branch !== "string" || branch === "" || branch.startsWith("-")) return false;
	try {
		await git(repoRoot, ["check-ref-format", "refs/heads/" + branch]);
		return true;
	} catch (error) {
		if (error instanceof GitError) return false;
		throw error;
	}
}

export async function isAncestor(cwd, ancestor, ref) {
	try {
		await git(cwd, ["merge-base", "--is-ancestor", ancestor, ref]);
		return true;
	} catch (error) {
		if (error instanceof GitError && error.exitCode === 1) return false;
		throw error;
	}
}

export async function mergeBase(cwd, left, right) {
	const tip = await git(cwd, ["merge-base", left, right]);
	const id = cleanObjectId(tip);
	if (id === "") throw new GitError(["merge-base", left, right], "invalid merge-base object id", 1);
	return id;
}

/** porcelain -z 保留原始路径；重命名/复制条目后面还有旧路径，需要跳过。 */
export async function dirtyFiles(cwd) {
	const output = await git(cwd, ["status", "--porcelain=v1", "-z", "--untracked-files=all"], { trimEnd: false });
	if (output === "") return [];
	const entries = output.split("\0");
	const files = [];
	for (let i = 0; i < entries.length; i += 1) {
		const entry = entries[i];
		if (entry === "") continue;
		const status = entry.slice(0, 2);
		const file = entry.slice(3);
		if (file !== "") files.push(file);
		if (status.includes("R") || status.includes("C")) i += 1;
	}
	return files;
}

export async function isWorktreeDirty(cwd) {
	return (await dirtyFiles(cwd)).length > 0;
}

/** 只比较任务分支相对 merge-base 的改动；base 是否落后由 isAncestor 单独判断。 */
export async function changedFiles(cwd, base, ref) {
	if (!OBJECT_ID.test(base) || !OBJECT_ID.test(ref)) throw new TypeError("base and ref must be full git object ids");
	const output = await git(cwd, ["diff", "--name-only", "-z", "--no-renames", "--end-of-options", base + "..." + ref, "--"], { trimEnd: false });
	return output === "" ? [] : output.split("\0").filter((file) => file !== "");
}

export async function worktreeRecords(repoRoot) {
	const output = await git(repoRoot, ["worktree", "list", "--porcelain"]);
	const records = [];
	let current;
	for (const line of output.split(/\r?\n/)) {
		if (line.startsWith("worktree ")) {
			if (current !== undefined) records.push(current);
			current = { path: line.slice("worktree ".length), headTip: "", branch: "", locked: false, prunable: false };
		} else if (current !== undefined && line.startsWith("HEAD ")) {
			current.headTip = line.slice("HEAD ".length);
		} else if (current !== undefined && line.startsWith("branch ")) {
			current.branch = line.slice("branch ".length).replace(/^refs\/heads\//, "");
		} else if (current !== undefined && line.startsWith("locked")) {
			current.locked = true;
		} else if (current !== undefined && line.startsWith("prunable")) {
			current.prunable = true;
		}
	}
	if (current !== undefined) records.push(current);
	return records;
}

async function commonGitDir(repoRoot) {
	try {
		return resolve(await git(repoRoot, ["rev-parse", "--path-format=absolute", "--git-common-dir"]));
	} catch (error) {
		if (!(error instanceof GitError)) throw error;
		const raw = await git(repoRoot, ["rev-parse", "--git-common-dir"]);
		return resolve(repoRoot, raw);
	}
}

function validTaskId(taskId) {
	return typeof taskId === "string" && /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(taskId) && taskId !== "." && taskId !== "..";
}

function defaultBranch(taskId) {
	return "agent/" + taskId;
}

/**
 * 准备任务分支与 worktree。重复调用只有路径、分支、HEAD 都吻合且干净时才复用；
 * 不删除已存在路径、不强制 checkout、不提交 base。
 */
export async function prepareWorktree(options) {
	if (!options || typeof options.repoRoot !== "string" || options.repoRoot === "") return fail("invalid-repo-root", "repoRoot is required");
	const taskId = options.taskId;
	if (!validTaskId(taskId)) return fail("invalid-task-id", "taskId must be a safe path segment");
	const repoRoot = await resolveRepoRoot(options.repoRoot);
	const baseBranch = typeof options.baseBranch === "string" && options.baseBranch !== "" ? options.baseBranch : "main";
	const normalizedBase = baseBranch.replace(/^refs\/heads\//, "");
	if (!(await validateBranch(repoRoot, normalizedBase))) return fail("invalid-base-branch", "invalid base branch: " + baseBranch);
	const branch = typeof options.branch === "string" && options.branch !== "" ? options.branch : defaultBranch(taskId);
	if (!(await validateBranch(repoRoot, branch))) return fail("invalid-branch", "invalid task branch: " + branch);
	const baseTip = await branchTip(repoRoot, "refs/heads/" + normalizedBase);
	const worktreePath = resolve(
		repoRoot,
		typeof options.worktreePath === "string" && options.worktreePath !== ""
			? options.worktreePath
			: join(await commonGitDir(repoRoot), "dsh-agent-whales", "work", taskId)
	);

	const records = await worktreeRecords(repoRoot);
	const canonical = await registeredPath(worktreePath);
	const atPath = records.find((record) => samePath(record.path, canonical));
	if (atPath !== undefined) {
		if (atPath.branch !== branch) return fail("worktree-branch-mismatch", "worktree path is already registered to branch " + (atPath.branch || "(detached)"));
		const inspected = await inspectWorktree({ repoRoot, worktreePath, branch });
		if (!inspected.ok) return inspected;
		if (inspected.dirtyFiles.length > 0) return fail("worktree-dirty", "existing task worktree is dirty", { dirtyFiles: inspected.dirtyFiles });
		const forkTip = await mergeBase(repoRoot, "refs/heads/" + normalizedBase, atPath.headTip);
		return {
			ok: true,
			reused: true,
			repoRoot,
			baseBranch: normalizedBase,
			baseTip: forkTip,
			branch,
			worktreePath,
			headTip: inspected.headTip
		};
	}
	if (await branchExists(repoRoot, branch)) return fail("branch-exists", "task branch already exists: " + branch);
	if (await pathExists(worktreePath)) return fail("worktree-path-exists", "worktree path already exists and is not registered");
	await mkdir(dirname(worktreePath), { recursive: true });
	await git(repoRoot, ["worktree", "add", "-b", branch, worktreePath, baseTip]);
	return { ok: true, reused: false, repoRoot, baseBranch: normalizedBase, baseTip, branch, worktreePath, headTip: baseTip };
}

export async function inspectWorktree(options) {
	if (!options || typeof options.worktreePath !== "string" || options.worktreePath === "") return fail("worktree-missing", "worktreePath is required");
	try {
		const worktreePath = await realpath(options.worktreePath);
		const top = await git(worktreePath, ["rev-parse", "--show-toplevel"]);
		if (!samePath(await realpath(top), worktreePath)) return fail("worktree-mismatch", "path is not the root of its git worktree");
		const branch = await currentBranch(worktreePath);
		if (options.branch !== undefined && options.branch !== branch) return fail("worktree-branch-mismatch", "expected branch " + options.branch + ", found " + branch);
		const headTip = await branchTip(worktreePath, "HEAD");
		const dirty = await dirtyFiles(worktreePath);
		return { ok: true, worktreePath, branch, headTip, dirtyFiles: dirty, dirty: dirty.length > 0 };
	} catch (error) {
		if (error && error.code === "ENOENT") return fail("worktree-missing", "worktree path does not exist");
		throw error;
	}
}

async function hasMergeHead(cwd) {
	return (await tryGit(cwd, ["rev-parse", "--verify", "--quiet", "MERGE_HEAD"])) !== null;
}

async function hasRebaseState(cwd) {
	for (const name of ["rebase-merge", "rebase-apply"]) {
		const raw = await git(cwd, ["rev-parse", "--git-path", name]);
		if (await pathExists(resolve(cwd, raw))) return true;
	}
	return false;
}

/** 在 base 分支当前 checkout 上做 --no-ff merge；任何 dirty / branch / tip 漂移都先拒绝。 */
export async function mergeWorktree(options) {
	if (!options || typeof options.repoRoot !== "string" || options.repoRoot === "") return fail("invalid-repo-root", "repoRoot is required");
	const repoRoot = await resolveRepoRoot(options.repoRoot);
	const baseDirty = await dirtyFiles(repoRoot);
	if (baseDirty.length > 0) return fail("base-dirty", "base checkout has uncommitted changes", { dirtyFiles: baseDirty });
	const checkedOutBranch = await currentBranch(repoRoot);
	if (checkedOutBranch !== options.baseBranch) return fail("base-mismatch", "base checkout is on " + checkedOutBranch + ", expected " + options.baseBranch);
	const baseTip = await branchTip(repoRoot, "refs/heads/" + options.baseBranch);
	if (options.expectedBaseTip !== undefined && options.expectedBaseTip !== baseTip) return fail("base-mismatch", "base branch moved after gate evaluation");
	const inspected = await inspectWorktree({ repoRoot, worktreePath: options.worktreePath, branch: options.branch });
	if (!inspected.ok) return inspected;
	if (inspected.dirty) return fail("not-clean", "task worktree has uncommitted changes", { dirtyFiles: inspected.dirtyFiles });
	if (options.headTip !== undefined && options.headTip !== inspected.headTip) return fail("tip-moved", "task branch tip moved after gate evaluation");
	if (inspected.headTip === baseTip) return { ok: true, noop: true, mergeCommit: null, baseTip, headTip: inspected.headTip };
	if (await hasMergeHead(repoRoot)) return fail("merge-in-progress", "base checkout already has MERGE_HEAD");
	const beforeStatus = await git(repoRoot, ["status", "--porcelain=v1", "-z", "--untracked-files=all"], { trimEnd: false });
	try {
		await git(repoRoot, ["merge", "--no-ff", "--no-edit", inspected.headTip]);
	} catch (error) {
		if (!(error instanceof GitError)) throw error;
		if (!(await hasMergeHead(repoRoot))) throw error;
		try {
			await git(repoRoot, ["merge", "--abort"]);
			const afterTip = await branchTip(repoRoot, "HEAD");
			const afterStatus = await git(repoRoot, ["status", "--porcelain=v1", "-z", "--untracked-files=all"], { trimEnd: false });
			if (afterTip !== baseTip || afterStatus !== beforeStatus) throw new Error("merge abort did not restore the pre-merge checkout");
		} catch (abortError) {
			throw new GitError(["merge", "--abort"], "recovery-required: " + (abortError instanceof Error ? abortError.message : String(abortError)));
		}
		return fail("merge-conflict", "merge conflicted; the pre-merge checkout was restored");
	}
	return { ok: true, noop: false, mergeCommit: await branchTip(repoRoot, "HEAD"), baseTip, headTip: inspected.headTip };
}

/** 在任务 worktree 内 rebase 到当前 base；冲突则 abort，旧 tip 与旧 review 保持不变。 */
export async function rebaseWorktree(options) {
	if (!options || typeof options.repoRoot !== "string" || options.repoRoot === "") return fail("invalid-repo-root", "repoRoot is required");
	const repoRoot = await resolveRepoRoot(options.repoRoot);
	const inspected = await inspectWorktree({ repoRoot, worktreePath: options.worktreePath, branch: options.branch });
	if (!inspected.ok) return inspected;
	if (inspected.dirty) return fail("not-clean", "task worktree has uncommitted changes", { dirtyFiles: inspected.dirtyFiles });
	if (options.expectedHeadTip !== undefined && options.expectedHeadTip !== inspected.headTip) return fail("tip-moved", "task branch tip moved before rebase");
	const baseTip = await branchTip(repoRoot, "refs/heads/" + options.baseBranch);
	if (await isAncestor(inspected.worktreePath, baseTip, inspected.headTip)) {
		return { ok: true, changed: false, baseTip, headTip: inspected.headTip, previousHeadTip: inspected.headTip };
	}
	try {
		await git(inspected.worktreePath, ["rebase", baseTip]);
	} catch (error) {
		if (!(error instanceof GitError)) throw error;
		if (!(await hasRebaseState(inspected.worktreePath))) throw error;
		try {
			await git(inspected.worktreePath, ["rebase", "--abort"]);
			const restored = await branchTip(inspected.worktreePath, "HEAD");
			if (restored !== inspected.headTip) throw new Error("rebase abort did not restore the previous tip");
		} catch (abortError) {
			throw new GitError(["rebase", "--abort"], "recovery-required: " + (abortError instanceof Error ? abortError.message : String(abortError)));
		}
		return fail("rebase-conflict", "rebase conflicted; the previous task tip was restored");
	}
	return {
		ok: true,
		changed: true,
		baseTip,
		headTip: await branchTip(inspected.worktreePath, "HEAD"),
		previousHeadTip: inspected.headTip
	};
}

/** 安全 teardown：不 force remove、不 branch -D；未合入分支保留并明确回报。 */
export async function teardownWorktree(options) {
	if (!options || typeof options.repoRoot !== "string" || options.repoRoot === "") return fail("invalid-repo-root", "repoRoot is required");
	if (typeof options.worktreePath !== "string" || options.worktreePath === "") return fail("worktree-missing", "worktreePath is required");
	const repoRoot = await resolveRepoRoot(options.repoRoot);
	const records = await worktreeRecords(repoRoot);
	const canonical = await registeredPath(options.worktreePath);
	const record = records.find((item) => samePath(item.path, canonical));
	let removed = false;
	if (record !== undefined) {
		const inspected = await inspectWorktree({ repoRoot, worktreePath: options.worktreePath, branch: options.branch });
		if (!inspected.ok) return inspected;
		if (inspected.dirty) return fail("not-clean", "refusing to remove a dirty worktree", { dirtyFiles: inspected.dirtyFiles });
		if (record.locked) return fail("worktree-locked", "worktree is locked; unlock it explicitly first");
		await git(repoRoot, ["worktree", "remove", inspected.worktreePath]);
		removed = true;
	} else if (await pathExists(options.worktreePath)) {
		return fail("worktree-not-registered", "path exists but is not a registered worktree");
	}

	let branchDeleted = false;
	let branchKeepReason = "";
	if (options.deleteBranch !== false && options.branch !== "" && await branchExists(repoRoot, options.branch)) {
		try {
			await git(repoRoot, ["branch", "-d", options.branch]);
			branchDeleted = true;
		} catch (error) {
			if (!(error instanceof GitError)) throw error;
			branchKeepReason = "branch-not-merged";
		}
	}
	return { ok: true, removed, branchDeleted, ...(branchKeepReason !== "" ? { branchKeepReason } : {}) };
}

function withIntegration(task, patch) {
	return { ...task, integration: { ...normalizeIntegration(task.integration), ...patch } };
}

/**
 * 工具动作的纯编排入口：prepare/review/merge/rebase/teardown/status。
 * 不修改传入 task；宿主负责 CAS 写回。review 动作对 artifact 同时记录人类验收，
 * 且必须由宿主传入已鉴权的 actorKind="human" 与 actorSessionId（等于 reviewerSessionId）。
 */
export async function integrateTask(task, action, options = {}) {
	if (task === null || typeof task !== "object" || Array.isArray(task)) return fail("invalid-task", "task must be an object");
	const integration = normalizeIntegration(task.integration);
	const now = typeof options.now === "number" && Number.isFinite(options.now) ? options.now : Date.now();
	const repoRoot = integration.repoRoot || options.repoRoot;
	const worktreePath = integration.worktreePath || options.worktreePath;
	const branch = integration.branch || options.branch;
	const baseBranch = integration.baseBranch || options.baseBranch || "main";

	if (action === "prepare") {
		if (isExecutionLive(task.execution)) return fail("worker-busy", "task execution is still live");
		try {
			const prepared = await prepareWorktree({
				repoRoot,
				taskId: options.taskId || task.taskId,
				baseBranch,
				branch,
				worktreePath
			});
			if (!prepared.ok) return prepared;
			const next = withIntegration(task, {
				repoRoot: prepared.repoRoot,
				baseBranch: prepared.baseBranch,
				branch: prepared.branch,
				worktreePath: prepared.worktreePath,
				baseTip: prepared.baseTip,
				headTip: prepared.headTip,
				completionTip: "",
				status: "prepared",
				mergeCommit: "",
				mergedAt: null,
				lastError: ""
			});
			return { ok: true, reused: prepared.reused, task: next, integration: next.integration };
		} catch (error) {
			return gitErrorResult(error);
		}
	}

	if (action === "status") {
		if (!worktreePath || !repoRoot) return { ok: true, exists: false, integration };
		try {
			const inspected = await inspectWorktree({ repoRoot, worktreePath, branch });
			if (!inspected.ok && inspected.reason === "worktree-missing") return { ok: true, exists: false, integration };
			return { ok: inspected.ok, ...inspected, integration };
		} catch (error) {
			return gitErrorResult(error);
		}
	}

	if (action === "review" || action === "merge" || action === "rebase" || action === "teardown") {
		if (!repoRoot || !worktreePath || !branch) return fail("integration-not-prepared", "task integration has no repoRoot/worktreePath/branch; prepare it first");
	}

	if (action === "review") {
		if (isExecutionLive(task.execution)) return fail("worker-busy", "task execution is still live");
		try {
			const inspected = await inspectWorktree({ repoRoot, worktreePath, branch });
			if (!inspected.ok) return inspected;
			if (inspected.dirty) return fail("not-clean", "cannot review a dirty worktree", { dirtyFiles: inspected.dirtyFiles });
			const cleaned = cleanReviewInput(options.review, { taskId: task.taskId, now });
			if (cleaned.error) return fail("invalid-review", cleaned.error);
			const review = cleaned.value;
			if (task.kind === "artifact") {
				if (options.actorKind !== "human" || typeof options.actorSessionId !== "string" || options.actorSessionId === "") {
					return fail("human-acceptance-required", "artifact acceptance must be submitted by an authenticated human actor");
				}
				if (review.reviewerSessionId !== options.actorSessionId) return fail("reviewer-mismatch", "artifact acceptance reviewerSessionId must match the authenticated human actor");
			}
			if (review.reviewedCommit !== inspected.headTip) return fail("tip-moved", "reviewedCommit must equal the current worktree HEAD");
			if (integration.completionTip !== "" && integration.completionTip !== inspected.headTip) return fail("completion-tip-mismatch", "completionTip differs from the reviewed tip");
			const reviews = (Array.isArray(task.reviews) ? task.reviews : []).concat([review]);
			let acceptance = task.acceptance;
			if (task.kind === "artifact") {
				const cleanedAcceptance = cleanAcceptanceInput({
					bySessionId: review.reviewerSessionId,
					commitTip: inspected.headTip,
					keyArtifacts: options.keyArtifacts
				}, { now });
				if (cleanedAcceptance.error) return fail("invalid-acceptance", cleanedAcceptance.error);
				acceptance = cleanedAcceptance.value;
			}
			const next = withIntegration({ ...task, reviews, ...(acceptance !== undefined ? { acceptance } : {}) }, {
				headTip: inspected.headTip,
				completionTip: inspected.headTip,
				status: "review",
				lastError: ""
			});
			return { ok: true, task: next, review, ...(acceptance !== undefined ? { acceptance } : {}) };
		} catch (error) {
			return gitErrorResult(error);
		}
	}

	if (action === "merge") {
		try {
			const inspected = await inspectWorktree({ repoRoot, worktreePath, branch });
			if (!inspected.ok) return inspected;
			const baseRoot = await resolveRepoRoot(repoRoot);
			const checkedOutBranch = await currentBranch(baseRoot);
			const baseTip = await branchTip(baseRoot, "refs/heads/" + baseBranch);
			const baseDirtyFiles = await dirtyFiles(baseRoot);
			const changed = await changedFiles(inspected.worktreePath, integration.baseTip || baseTip, inspected.headTip);
			const observations = {
				baseTip,
				headTip: inspected.headTip,
				checkedOutBranch,
				baseDirtyFiles,
				worktreeDirtyFiles: inspected.dirtyFiles,
				branch: {
					tip: inspected.headTip,
					baseIsAncestor: await isAncestor(inspected.worktreePath, integration.baseTip || baseTip, inspected.headTip),
					changedFiles: changed
				}
			};
			const gate = evaluateTaskGate({ task, observations, workers: options.workers });
			if (!gate.ready) return { ok: false, reason: gate.blocks[0].reason, message: gate.blocks[0].message, gate, observations };
			if (gate.noop) {
				const next = withIntegration(task, { headTip: inspected.headTip, completionTip: inspected.headTip, status: "merged", mergeCommit: "", mergedAt: now, lastError: "" });
				return { ok: true, noop: true, task: next, gate, observations };
			}
			const merged = await mergeWorktree({ repoRoot: baseRoot, worktreePath, branch, baseBranch, headTip: inspected.headTip, expectedBaseTip: baseTip });
			if (!merged.ok) return { ...merged, gate, observations };
			const next = withIntegration(task, {
				baseTip,
				headTip: inspected.headTip,
				completionTip: inspected.headTip,
				status: "merged",
				mergeCommit: merged.mergeCommit || "",
				mergedAt: now,
				lastError: ""
			});
			return { ok: true, noop: false, task: next, mergeCommit: merged.mergeCommit, gate, observations };
		} catch (error) {
			return gitErrorResult(error);
		}
	}

	if (action === "rebase") {
		if (isExecutionLive(task.execution)) return fail("worker-busy", "task execution is still live");
		try {
			const rebased = await rebaseWorktree({ repoRoot, worktreePath, branch, baseBranch, expectedHeadTip: integration.headTip || undefined });
			if (!rebased.ok) return rebased;
			const next = withIntegration(task, {
				baseTip: rebased.baseTip,
				headTip: rebased.headTip,
				completionTip: "",
				status: "prepared",
				lastError: ""
			});
			return { ok: true, task: next, rebased };
		} catch (error) {
			return gitErrorResult(error);
		}
	}

	if (action === "teardown") {
		if (isExecutionLive(task.execution)) return fail("worker-busy", "task execution is still live");
		try {
			const removed = await teardownWorktree({ repoRoot, worktreePath, branch, deleteBranch: options.deleteBranch });
			if (!removed.ok) return removed;
			const next = withIntegration(task, { status: "abandoned", lastError: "" });
			return { ok: true, task: next, removed };
		} catch (error) {
			return gitErrorResult(error);
		}
	}

	return fail("invalid-action", "action must be prepare, review, merge, rebase, teardown or status");
}
