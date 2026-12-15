// 任务级 worktree：真实临时 git 仓库 + Windows 安全参数数组。
import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import {
	changedFiles,
	dirtyFiles,
	integrateTask,
	mergeWorktree,
	prepareWorktree,
	teardownWorktree
} from "../lib/git-worktree.js";
import { evaluateTaskGate } from "../lib/integration.js";

const exec = promisify(execFile);

async function git(cwd, args) {
	const result = await exec("git", args, { cwd, windowsHide: true, env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } });
	return result.stdout.replace(/[\r\n]+$/, "");
}

async function readText(path) {
	return (await readFile(path, "utf8")).replace(/\r\n/g, "\n");
}

async function commitFile(repo, file, content, message) {
	const path = join(repo, file);
	await mkdir(dirname(path), { recursive: true });
	await writeFile(path, content, "utf8");
	await git(repo, ["add", "--", file]);
	await git(repo, ["commit", "-m", message]);
	return git(repo, ["rev-parse", "HEAD"]);
}

async function repository(t) {
	const root = await mkdtemp(join(tmpdir(), "whales git "));
	const repo = join(root, "repo with spaces 仓库");
	await mkdir(repo, { recursive: true });
	t.after(() => rm(root, { recursive: true, force: true }));
	await git(repo, ["init", "-b", "main"]);
	await git(repo, ["config", "user.name", "Whale Test"]);
	await git(repo, ["config", "user.email", "whale@example.invalid"]);
	await commitFile(repo, "README.md", "base\n", "chore: 初始化测试仓库");
	await commitFile(repo, "src/base.js", "export const base = 1;\n", "feat: 基础代码");
	return { root, repo };
}

function preparedTask(result, extra) {
	return {
		taskId: "task-1",
		kind: "build",
		status: "completed",
		writeScopes: ["src/**"],
		report: { status: "done", commitTip: result.integration.headTip },
		reviews: [],
		integration: result.integration,
		...(extra || {})
	};
}

test("prepareWorktree：从 base tip 建分支，不提交 base；含空格/中文路径可复用", async (t) => {
	const { root, repo } = await repository(t);
	const baseTip = await git(repo, ["rev-parse", "HEAD"]);
	const worktreePath = join(root, "work tree 任务");
	const first = await prepareWorktree({ repoRoot: repo, taskId: "task-1", baseBranch: "main", worktreePath });
	assert.equal(first.ok, true, first.message);
	assert.equal(first.baseTip, baseTip);
	assert.equal(first.headTip, baseTip);
	assert.equal(first.branch, "agent/task-1");
	assert.equal(first.reused, false);
	assert.equal(await git(repo, ["rev-parse", "HEAD"]), baseTip, "prepare 不得产生 base 提交");
	assert.equal(await git(repo, ["status", "--porcelain"]), "", "prepare 不得弄脏主 checkout");
	assert.equal(await git(first.worktreePath, ["branch", "--show-current"]), "agent/task-1");
	assert.equal(await readText(join(first.worktreePath, "README.md")), "base\n");

	const second = await prepareWorktree({ repoRoot: repo, taskId: "task-1", baseBranch: "main", worktreePath });
	assert.equal(second.ok, true, second.message);
	assert.equal(second.reused, true);
	assert.equal(second.headTip, baseTip);

	await commitFile(repo, "README.md", "base moved after prepare\n", "docs: 主线前进");
	const reusedAfterBaseMoved = await prepareWorktree({ repoRoot: repo, taskId: "task-1", baseBranch: "main", worktreePath });
	assert.equal(reusedAfterBaseMoved.ok, true, reusedAfterBaseMoved.message);
	assert.equal(reusedAfterBaseMoved.baseTip, baseTip, "复用不得把旧分支的 fork base 改成最新主线 tip");

	await writeFile(join(worktreePath, "dirty.txt"), "not committed", "utf8");
	const dirty = await prepareWorktree({ repoRoot: repo, taskId: "task-1", baseBranch: "main", worktreePath });
	assert.equal(dirty.ok, false);
	assert.equal(dirty.reason, "worktree-dirty");
});

test("commit tip / changedFiles：只列任务分支相对 merge-base 的改动，保留空格文件名", async (t) => {
	const { root, repo } = await repository(t);
	const worktreePath = join(root, "task work");
	const prepared = await prepareWorktree({ repoRoot: repo, taskId: "task-1", worktreePath });
	assert.equal(prepared.ok, true, prepared.message);
	const tip = await commitFile(worktreePath, "src/file with spaces.js", "export default 1;\n", "feat: 任务改动");
	const files = await changedFiles(worktreePath, prepared.baseTip, tip);
	assert.deepEqual(files, ["src/file with spaces.js"]);
	assert.equal(await git(worktreePath, ["rev-parse", "HEAD"]), tip);
	assert.deepEqual(await dirtyFiles(worktreePath), []);
});

test("rebase：base 前进后 rebase 到新 tip，并返回新 head；旧 review 因 exact-tip 失效", async (t) => {
	const { root, repo } = await repository(t);
	const worktreePath = join(root, "rebase work");
	const prepared = await prepareWorktree({ repoRoot: repo, taskId: "task-1", worktreePath });
	assert.equal(prepared.ok, true, prepared.message);
	const oldTip = await commitFile(worktreePath, "src/task.js", "export const task = true;\n", "feat: 任务代码");
	const newBaseTip = await commitFile(repo, "README.md", "base advanced\n", "docs: 主线前进");
	let task = preparedTask({ integration: { ...prepared, headTip: oldTip, completionTip: oldTip } }, {
		reviews: [{ taskId: "task-1", reviewerSessionId: "reviewer", status: "clean", merge: "merge", reviewedCommit: oldTip, at: 1 }]
	});
	const rebased = await integrateTask(task, "rebase", { now: 2 });
	assert.equal(rebased.ok, true, rebased.message);
	assert.equal(rebased.task.integration.baseTip, newBaseTip);
	assert.notEqual(rebased.task.integration.headTip, oldTip);
	assert.equal(rebased.task.integration.completionTip, "");
	assert.equal(await readText(join(worktreePath, "README.md")), "base advanced\n");
	assert.equal(await readText(join(worktreePath, "src/task.js")), "export const task = true;\n");

	const gate = evaluateTaskGate({
		task: rebased.task,
		observations: {
			baseTip: newBaseTip,
			headTip: rebased.task.integration.headTip,
			checkedOutBranch: "main",
			baseDirtyFiles: [],
			worktreeDirtyFiles: [],
			branch: { tip: rebased.task.integration.headTip, baseIsAncestor: true, changedFiles: ["src/task.js"] }
		}
	});
	assert.equal(gate.ready, false);
	assert.equal(gate.blocks[0].reason, "tip-moved");
});

test("merge：exact-tip clean review 后 --no-ff 合入 main，teardown 删除已合并分支", async (t) => {
	const { root, repo } = await repository(t);
	const worktreePath = join(root, "merge work");
	const prepared = await prepareWorktree({ repoRoot: repo, taskId: "task-1", worktreePath });
	assert.equal(prepared.ok, true, prepared.message);
	const tip = await commitFile(worktreePath, "src/task.js", "export const task = 1;\n", "feat: 可合并代码");
	let task = preparedTask({ integration: { ...prepared, headTip: tip, completionTip: tip } });
	const reviewed = await integrateTask(task, "review", {
		now: 10,
		review: { reviewerSessionId: "reviewer", status: "clean", merge: "merge", reviewedCommit: tip, findings: ["looks good"] }
	});
	assert.equal(reviewed.ok, true, reviewed.message);
	task = reviewed.task;
	const merged = await integrateTask(task, "merge", { now: 11 });
	assert.equal(merged.ok, true, merged.message);
	assert.equal(merged.noop, false);
	assert.equal(merged.task.integration.status, "merged");
	assert.match(merged.mergeCommit, /^[0-9a-f]{40,64}$/);
	assert.equal(await readText(join(repo, "src/task.js")), "export const task = 1;\n");
	assert.equal(await git(repo, ["status", "--porcelain"]), "");
	const parents = await git(repo, ["rev-list", "--parents", "-n", "1", "HEAD"]);
	assert.equal(parents.trim().split(/\s+/).length, 3, "merge 必须是 --no-ff 双亲提交");

	const tornDown = await integrateTask(merged.task, "teardown", { now: 12 });
	assert.equal(tornDown.ok, true, tornDown.message);
	assert.equal(tornDown.removed.branchDeleted, true);
	await assert.rejects(exec("git", ["show-ref", "--verify", "refs/heads/agent/task-1"], { cwd: repo }));
});

test("artifact：agent 不能自验， authenticated human 的 exact-tip 验收才能合并", async (t) => {
	const { root, repo } = await repository(t);
	const worktreePath = join(root, "artifact work");
	const prepared = await prepareWorktree({ repoRoot: repo, taskId: "task-1", worktreePath });
	assert.equal(prepared.ok, true, prepared.message);
	const tip = await commitFile(worktreePath, "src/report.html", "<h1>report</h1>\n", "feat: 生成验收报告");
	const task = preparedTask({ integration: { ...prepared, headTip: tip, completionTip: tip } }, { kind: "artifact" });
	const reviewInput = { reviewerSessionId: "human-1", status: "clean", merge: "merge", reviewedCommit: tip, findings: ["人工看过关键产物"] };
	const agentAttempt = await integrateTask(task, "review", { now: 20, review: reviewInput, keyArtifacts: ["src/report.html"] });
	assert.equal(agentAttempt.ok, false);
	assert.equal(agentAttempt.reason, "human-acceptance-required");
	const mismatchedActor = await integrateTask(task, "review", {
		now: 20,
		review: reviewInput,
		keyArtifacts: ["src/report.html"],
		actorKind: "human",
		actorSessionId: "human-2"
	});
	assert.equal(mismatchedActor.ok, false);
	assert.equal(mismatchedActor.reason, "reviewer-mismatch");
	const accepted = await integrateTask(task, "review", {
		now: 21,
		review: reviewInput,
		keyArtifacts: ["src/report.html"],
		actorKind: "human",
		actorSessionId: "human-1"
	});
	assert.equal(accepted.ok, true, accepted.message);
	assert.equal(accepted.task.acceptance.bySessionId, "human-1");
	assert.equal(accepted.task.acceptance.commitTip, tip);
	assert.deepEqual(accepted.task.acceptance.keyArtifacts, ["src/report.html"]);
	const merged = await integrateTask(accepted.task, "merge", { now: 22 });
	assert.equal(merged.ok, true, merged.message);
	assert.equal(merged.task.integration.status, "merged");
});

test("merge 冲突会恢复 pre-merge checkout；dirty base / dirty worktree 均拒绝", async (t) => {
	const { root, repo } = await repository(t);
	const worktreePath = join(root, "conflict work");
	const prepared = await prepareWorktree({ repoRoot: repo, taskId: "task-1", worktreePath });
	assert.equal(prepared.ok, true, prepared.message);
	await commitFile(worktreePath, "README.md", "task side\n", "feat: 任务侧修改");
	const newBase = await commitFile(repo, "README.md", "base side\n", "docs: 主线侧修改");
	const conflicted = await mergeWorktree({
		repoRoot: repo,
		worktreePath,
		branch: "agent/task-1",
		baseBranch: "main",
		headTip: await git(worktreePath, ["rev-parse", "HEAD"]),
		expectedBaseTip: newBase
	});
	assert.equal(conflicted.ok, false);
	assert.equal(conflicted.reason, "merge-conflict");
	assert.equal(await git(repo, ["rev-parse", "HEAD"]), newBase);
	assert.equal(await readText(join(repo, "README.md")), "base side\n");
	assert.equal(await git(repo, ["status", "--porcelain"]), "");

	await writeFile(join(repo, "base-dirty.txt"), "dirty", "utf8");
	const baseDirty = await mergeWorktree({ repoRoot: repo, worktreePath, branch: "agent/task-1", baseBranch: "main" });
	assert.equal(baseDirty.ok, false);
	assert.equal(baseDirty.reason, "base-dirty");
	await rm(join(repo, "base-dirty.txt"));

	await writeFile(join(worktreePath, "task-dirty.txt"), "dirty", "utf8");
	const taskDirty = await mergeWorktree({ repoRoot: repo, worktreePath, branch: "agent/task-1", baseBranch: "main" });
	assert.equal(taskDirty.ok, false);
	assert.equal(taskDirty.reason, "not-clean");
	const teardown = await teardownWorktree({ repoRoot: repo, worktreePath, branch: "agent/task-1" });
	assert.equal(teardown.ok, false);
	assert.equal(teardown.reason, "not-clean");
});

test("teardown 不强删未合并分支：移除 worktree，但保留 branch 并说明原因", async (t) => {
	const { root, repo } = await repository(t);
	const worktreePath = join(root, "abandoned work");
	const prepared = await prepareWorktree({ repoRoot: repo, taskId: "task-1", worktreePath });
	assert.equal(prepared.ok, true, prepared.message);
	const taskTip = await commitFile(worktreePath, "src/unmerged.js", "export default 1;\n", "feat: 未合并代码");
	const removed = await teardownWorktree({ repoRoot: repo, worktreePath, branch: "agent/task-1" });
	assert.equal(removed.ok, true, removed.message);
	assert.equal(removed.removed, true);
	assert.equal(removed.branchDeleted, false);
	assert.equal(removed.branchKeepReason, "branch-not-merged");
	assert.equal(await git(repo, ["rev-parse", "refs/heads/agent/task-1"]), taskTip);
});

test("rebase 冲突会恢复旧 tip，不留下半截 rebase 状态", async (t) => {
	const { root, repo } = await repository(t);
	const prepared = await prepareWorktree({ repoRoot: repo, taskId: "task-1" });
	assert.equal(prepared.ok, true, prepared.message);
	const worktreePath = prepared.worktreePath;
	const oldTip = await commitFile(worktreePath, "README.md", "task side\n", "feat: 任务侧修改");
	await commitFile(repo, "README.md", "base side\n", "docs: 主线侧修改");
	const task = preparedTask({ integration: { ...prepared, headTip: oldTip, completionTip: oldTip } });
	const rebased = await integrateTask(task, "rebase", { now: 3 });
	assert.equal(rebased.ok, false);
	assert.equal(rebased.reason, "rebase-conflict");
	assert.equal(await git(worktreePath, ["rev-parse", "HEAD"]), oldTip);
	assert.equal(await readText(join(worktreePath, "README.md")), "task side\n");
	assert.equal(await git(worktreePath, ["status", "--porcelain"]), "");
});

test("未 prepare 的 task 不会误操作当前目录", async () => {
	const unprepared = await integrateTask({ taskId: "task-1", kind: "build" }, "merge");
	assert.equal(unprepared.ok, false);
	assert.equal(unprepared.reason, "integration-not-prepared");
	const noRepo = await prepareWorktree({ taskId: "task-1" });
	assert.equal(noRepo.ok, false);
	assert.equal(noRepo.reason, "invalid-repo-root");
});

test("live-agent 保护与 survey 零 diff no-op", async (t) => {
	const { repo } = await repository(t);
	const prepared = await prepareWorktree({ repoRoot: repo, taskId: "task-1" });
	assert.equal(prepared.ok, true, prepared.message);
	const worktreePath = prepared.worktreePath;
	const baseTip = await git(repo, ["rev-parse", "HEAD"]);
	const survey = preparedTask({ integration: { ...prepared, headTip: baseTip, completionTip: baseTip } }, { kind: "survey" });
	const live = await integrateTask({ ...survey, execution: { sessionId: "worker", startedAt: 0 } }, "teardown", { now: 1 });
	assert.equal(live.ok, false);
	assert.equal(live.reason, "worker-busy");

	const merged = await integrateTask(survey, "merge", { now: 2 });
	assert.equal(merged.ok, true, merged.message);
	assert.equal(merged.noop, true);
	assert.equal(merged.task.integration.status, "merged");
	assert.equal(await git(repo, ["rev-parse", "HEAD"]), baseTip, "survey 不应产生 merge commit");
});
