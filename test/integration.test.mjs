// 集成门禁纯函数：exact-tip review、artifact 人类验收、survey 零 diff、scope 与安全保护。
import test from "node:test";
import assert from "node:assert/strict";
import {
	checkTaskScope,
	cleanAcceptanceInput,
	cleanReviewInput,
	compileScopeGlob,
	evaluateMissionGate,
	evaluateTaskGate,
	isExecutionLive,
	isPathInScopes,
	normalizeIntegration,
	reviewBinding,
	selectTaskReview
} from "../lib/integration.js";

const BASE = "a".repeat(40);
const TIP = "b".repeat(40);
const MOVED = "c".repeat(40);

function task(extra) {
	return {
		taskId: "task-1",
		kind: "build",
		status: "completed",
		writeScopes: ["src/**"],
		report: { status: "done", commitTip: TIP },
		reviews: [],
		integration: {
			repoRoot: "C:/repo",
			baseBranch: "main",
			branch: "agent/task-1",
			worktreePath: "C:/repo work",
			baseTip: BASE,
			headTip: TIP,
			completionTip: TIP,
			status: "review"
		},
		...(extra || {})
	};
}

function review(extra) {
	return {
		taskId: "task-1",
		reviewerSessionId: "reviewer-1",
		status: "clean",
		merge: "merge",
		reviewedCommit: TIP,
		findings: [],
		at: 10,
		...(extra || {})
	};
}

function observations(extra) {
	return {
		baseTip: BASE,
		headTip: TIP,
		checkedOutBranch: "main",
		baseDirtyFiles: [],
		worktreeDirtyFiles: [],
		branch: { tip: TIP, baseIsAncestor: true, changedFiles: ["src/task.js"] },
		...(extra || {})
	};
}

function gate(input) {
	return evaluateTaskGate(input);
}

test("normalizeIntegration：补默认状态、丢非法 tip，不修改入参", () => {
	assert.deepEqual(normalizeIntegration(undefined), {
		repoRoot: "", baseBranch: "", branch: "", worktreePath: "",
		baseTip: "", headTip: "", completionTip: "", status: "prepared",
		mergeCommit: "", mergedAt: null, lastError: ""
	});
	const raw = { status: "merged", baseTip: BASE, headTip: "not-a-tip", mergeCommit: MOVED, mergedAt: 12 };
	const normalized = normalizeIntegration(raw);
	assert.equal(normalized.status, "merged");
	assert.equal(normalized.baseTip, BASE);
	assert.equal(normalized.headTip, "");
	assert.equal(normalized.mergeCommit, MOVED);
	assert.equal(normalized.mergedAt, 12);
	assert.equal(raw.headTip, "not-a-tip");
});

test("scope glob：目录前缀、*、**、?、字符类与零目录 **/", () => {
	assert.equal(isPathInScopes("lib/a.js", ["lib"]), true);
	assert.equal(isPathInScopes("lib/nested/a.js", ["lib/"]), true);
	assert.equal(isPathInScopes("library/a.js", ["lib"]), false);
	assert.equal(isPathInScopes("library/a.js", ["lib/"]), false);
	assert.equal(isPathInScopes("src/a.js", ["src/*"]), true);
	assert.equal(isPathInScopes("src/nested/a.js", ["src/*"]), false);
	assert.equal(isPathInScopes("src/nested/a.js", ["src/**"]), true);
	assert.equal(isPathInScopes("a.test.js", ["**/*.test.js"]), true);
	assert.equal(isPathInScopes("test/a.test.js", ["**/*.test.js"]), true);
	assert.equal(isPathInScopes("src/a1.js", ["src/a?.[jt]s"]), true);
	assert.equal(isPathInScopes("src/a12.js", ["src/a?.[jt]s"]), false);
	assert.equal(isPathInScopes("src/a.js", ["src/{a,b}.js"]), true);
	assert.equal(isPathInScopes("src\\a.js", ["src/**"]), true);
	assert.equal(isPathInScopes("../secret", ["**"]), false);
	assert.equal(isPathInScopes("/etc/passwd", ["**"]), false);
	assert.equal(isPathInScopes("C:/secret", ["**"]), false);
	assert.match(compileScopeGlob("../secret").error, /must not contain/);
	assert.match(compileScopeGlob("src/[abc").error, /unterminated/);
	assert.match(compileScopeGlob("src/[z-a]").error, /invalid scope glob/);
});

test("checkTaskScope：只允许 writeScopes 内文件；没有 scope 时 fail closed", () => {
	const scoped = task();
	assert.deepEqual(checkTaskScope(scoped, ["src/a.js", "src/nested/b.js"]), { ok: true, outside: [] });
	const outside = checkTaskScope(scoped, ["src/a.js", "README.md"]);
	assert.equal(outside.ok, false);
	assert.equal(outside.reason, "out-of-scope");
	assert.deepEqual(outside.outside, ["README.md"]);
	assert.equal(checkTaskScope(task({ writeScopes: [] }), ["src/a.js"]).ok, false);
	assert.equal(checkTaskScope(task({ writeScopes: [] }), []).ok, true);
});

test("build gate：exact-tip clean review 才放行，tip 一动立即失效", () => {
	const reviewed = task({ reviews: [review()] });
	const passed = gate({ task: reviewed, observations: observations() });
	assert.equal(passed.ready, true, JSON.stringify(passed.blocks));
	assert.equal(passed.reviewBinding, "exact-tip");
	assert.equal(passed.selectedReview.reviewerSessionId, "reviewer-1");

	const noReview = gate({ task: task(), observations: observations() });
	assert.equal(noReview.ready, false);
	assert.equal(noReview.blocks[0].reason, "no-review");

	const moved = gate({ task: reviewed, observations: observations({ branch: { tip: MOVED, baseIsAncestor: true, changedFiles: ["src/task.js"] } }) });
	assert.equal(moved.ready, false);
	assert.equal(moved.blocks[0].reason, "tip-moved");
	assert.equal(moved.reviewBinding, "stale-tip");

	const reportedMoved = gate({ task: task({ reviews: [review()], report: { status: "done", commitTip: MOVED } }), observations: observations() });
	assert.equal(reportedMoved.blocks[0].reason, "completion-tip-mismatch");
	assert.equal(reviewBinding(review(), TIP), "exact-tip");
	assert.equal(reviewBinding(review(), MOVED), "stale-tip");
});

test("review 选择：优先本任务 stamped review，多条取最新；hold / fix-then-merge 不放行", () => {
	const reviews = [
		review({ taskId: "", reviewerSessionId: "old-unstamped", at: 1 }),
		review({ reviewerSessionId: "older", at: 2 }),
		review({ reviewerSessionId: "latest", at: 3 })
	];
	assert.equal(selectTaskReview(reviews, "task-1").reviewerSessionId, "latest");
	const held = gate({ task: task({ reviews: [review({ merge: "hold" })] }), observations: observations() });
	assert.equal(held.blocks[0].reason, "review-hold");
	const fixThenMerge = gate({ task: task({ reviews: [review({ merge: "fix-then-merge" })] }), observations: observations() });
	assert.equal(fixThenMerge.blocks[0].reason, "review-not-approved");
	const dirtyReview = gate({ task: task({ reviews: [review({ status: "dirty" })] }), observations: observations() });
	assert.equal(dirtyReview.blocks[0].reason, "not-clean");
});

test("artifact gate：必须有人类验收、key artifacts 与 exact tip；验收可代替独立 reviewer", () => {
	const noAcceptance = gate({ task: task({ kind: "artifact" }), observations: observations() });
	assert.equal(noAcceptance.ready, false);
	assert.equal(noAcceptance.blocks[0].reason, "acceptance-required");

	const accepted = task({
		kind: "artifact",
		acceptance: { bySessionId: "human-1", commitTip: TIP, keyArtifacts: ["截图", "报告"], at: 20 }
	});
	const passed = gate({ task: accepted, observations: observations() });
	assert.equal(passed.ready, true, JSON.stringify(passed.blocks));
	assert.equal(passed.noop, false);

	const staleAcceptance = gate({
		task: task({ kind: "artifact", acceptance: { bySessionId: "human-1", commitTip: BASE, keyArtifacts: ["截图"], at: 20 } }),
		observations: observations()
	});
	assert.equal(staleAcceptance.blocks[0].reason, "acceptance-tip-mismatch");
	const missingArtifacts = gate({
		task: task({ kind: "artifact", acceptance: { bySessionId: "human-1", commitTip: TIP, keyArtifacts: [], at: 20 } }),
		observations: observations()
	});
	assert.equal(missingArtifacts.blocks[0].reason, "key-artifacts-required");
	const missingCompletion = gate({
		task: task({ kind: "artifact", acceptance: accepted.acceptance, integration: { ...task().integration, completionTip: "" } }),
		observations: observations()
	});
	assert.equal(missingCompletion.blocks[0].reason, "completion-tip-mismatch");
	const heldReview = gate({
		task: task({ kind: "artifact", reviews: [review({ merge: "hold", at: 30 })], acceptance: accepted.acceptance }),
		observations: observations()
	});
	assert.equal(heldReview.blocks[0].reason, "review-hold");
});

test("survey gate：零 diff 是 no-op；任何改动都拒绝且不需要 review", () => {
	const survey = task({ kind: "survey", reviews: [], report: { status: "done", commitTip: BASE } });
	const clean = gate({ task: survey, observations: observations({ branch: { tip: BASE, baseIsAncestor: true, changedFiles: [] } }) });
	assert.equal(clean.ready, true);
	assert.equal(clean.noop, true);
	const changed = gate({ task: survey, observations: observations({ branch: { tip: BASE, baseIsAncestor: true, changedFiles: ["note.md"] } }) });
	assert.equal(changed.ready, false);
	assert.equal(changed.blocks[0].reason, "read-only-survey");
});

test("安全门禁：dirty、live/unknown worker、stale base、base 分支错误全部拒绝", () => {
	const reviewed = task({ reviews: [review()] });
	assert.equal(gate({ task: reviewed, observations: observations({ worktreeDirtyFiles: ["src/task.js"] }) }).blocks[0].reason, "not-clean");
	assert.equal(gate({ task: reviewed, observations: observations({ baseDirtyFiles: ["README.md"] }) }).blocks[0].reason, "base-dirty");
	assert.equal(gate({ task: reviewed, observations: observations({ branch: { tip: TIP, baseIsAncestor: false, changedFiles: ["src/task.js"] } }) }).blocks[0].reason, "stale-base");
	assert.equal(gate({ task: reviewed, observations: observations({ checkedOutBranch: "develop" }) }).blocks[0].reason, "base-mismatch");
	assert.equal(gate({ task: reviewed, observations: observations(), workers: [{ agentId: "w1", status: "busy" }] }).blocks[0].reason, "worker-busy");
	assert.equal(gate({ task: reviewed, observations: observations(), workers: [{ agentId: "w1", status: "unknown" }] }).blocks[0].reason, "worker-unknown");
	const live = task({ reviews: [review()], execution: { sessionId: "worker", startedAt: 1 } });
	assert.equal(isExecutionLive(live.execution), true);
	assert.equal(gate({ task: live, observations: observations() }).blocks[0].reason, "worker-busy");
	assert.equal(isExecutionLive({ sessionId: "worker", startedAt: 1, finishedAt: 2 }), false);
	assert.equal(isExecutionLive({ sessionId: "worker", startedAt: 1, stopReason: "done" }), false);
});

test("未完工、blockers、out-of-scope 都不能合并；evaluateMissionGate 是同一纯门禁", () => {
	const reviewed = task({ reviews: [review()] });
	assert.equal(gate({ task: { ...reviewed, status: "in_progress", report: { status: "draft" } }, observations: observations() }).blocks[0].reason, "not-completed");
	assert.equal(gate({ task: { ...reviewed, blockers: ["等待接口"] }, observations: observations() }).blocks[0].reason, "blockers");
	assert.equal(gate({ task: reviewed, observations: observations({ branch: { tip: TIP, baseIsAncestor: true, changedFiles: ["README.md"] } }) }).blocks[0].reason, "out-of-scope");
	assert.deepEqual(evaluateMissionGate({ task: reviewed, observations: observations() }), gate({ task: reviewed, observations: observations() }));
});

test("review / acceptance 输入清洗：人、tip、merge verdict、key artifacts 必填", () => {
	const cleanedReview = cleanReviewInput({ reviewerSessionId: " human ", status: "clean", merge: "merge", reviewedCommit: TIP }, { taskId: "task-1", now: 7 });
	assert.equal(cleanedReview.value.reviewerSessionId, "human");
	assert.equal(cleanedReview.value.at, 7);
	assert.match(cleanReviewInput({ status: "clean", merge: "merge", reviewedCommit: TIP }).error, /reviewerSessionId/);
	assert.match(cleanReviewInput({ reviewerSessionId: "human", status: "clean", merge: "approve", reviewedCommit: TIP }).error, /merge/);
	assert.match(cleanReviewInput({ reviewerSessionId: "human", status: "clean", merge: "merge", reviewedCommit: "HEAD" }).error, /object id/);
	const cleanedAcceptance = cleanAcceptanceInput({ bySessionId: "human", commitTip: TIP, keyArtifacts: [" 截图 ", ""] }, { now: 8 });
	assert.deepEqual(cleanedAcceptance.value.keyArtifacts, ["截图"]);
	assert.equal(cleanedAcceptance.value.at, 8);
	assert.match(cleanAcceptanceInput({ bySessionId: "human", commitTip: TIP, keyArtifacts: [] }).error, /keyArtifacts/);
});
