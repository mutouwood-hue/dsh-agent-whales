import { test } from "node:test";
import assert from "node:assert/strict";

import {
	DEFAULT_TASK_PROGRESS,
	TASK_PHASES,
	createTaskProgress,
	mergeTaskProgress,
	normalizeTaskProgress,
	progressPercentFromSteps
} from "../lib/progress.js";

test("默认进度是 pending / 0，且每次调用返回独立对象", () => {
	assert.deepEqual(normalizeTaskProgress(), DEFAULT_TASK_PROGRESS);
	const first = createTaskProgress();
	first.percent = 80;
	assert.equal(createTaskProgress().percent, 0);
});

test("百分比：数字、数字字符串、0–1 比例与越界值", () => {
	assert.equal(normalizeTaskProgress({ percent: 42.8 }).percent, 42);
	assert.equal(normalizeTaskProgress({ percent: "42.8" }).percent, 42);
	assert.equal(normalizeTaskProgress({ percent: 180 }).percent, 100);
	assert.equal(normalizeTaskProgress({ percent: -20 }).percent, 0);
	assert.equal(normalizeTaskProgress({ progress: 0.425 }).percent, 42);
	assert.equal(normalizeTaskProgress({ progress: 42 }).percent, 42);
	assert.equal(normalizeTaskProgress({ progress: 180 }).percent, 100);
});

test("completed / total 推导百分比，非法分母不编造完成度", () => {
	assert.equal(progressPercentFromSteps(2, 4), 50);
	assert.equal(progressPercentFromSteps(8, 4), 100);
	assert.equal(progressPercentFromSteps(-1, 4), 0);
	for (const total of [undefined, null, 0, -1, NaN, Infinity, "4"]) {
		assert.equal(progressPercentFromSteps(2, total), null);
	}
	assert.deepEqual(normalizeTaskProgress({ completed: 2, total: 4 }), {
		phase: "pending", percent: 50, currentStep: 2, totalSteps: 4, message: ""
	});
	assert.equal(normalizeTaskProgress({ currentStep: 2, totalSteps: 4 }).percent, 50);
});

test("状态别名归一到稳定 phase，终态只让成功到 100%", () => {
	for (const [status, phase] of Object.entries({
		queued: "pending", blocked: "waiting", "in-progress": "running",
		completed: "succeeded", error: "failed", canceled: "cancelled"
	})) {
		assert.equal(normalizeTaskProgress({ status }).phase, phase);
	}
	assert.equal(normalizeTaskProgress({ phase: "succeeded" }).percent, 100);
	assert.equal(normalizeTaskProgress({ phase: "failed", percent: 80 }).percent, null);
	assert.equal(normalizeTaskProgress({ phase: "cancelled", completed: 3, total: 3 }).percent, null);
});

test("非法输入安全回落，消息截断且去掉首尾空白", () => {
	for (const bad of [undefined, null, "", 7, [], { percent: "bad" }]) {
		const row = normalizeTaskProgress(bad);
		assert.equal(row.phase, "pending");
		assert.equal(row.percent, 0);
	}
	const row = normalizeTaskProgress({ phase: "mystery", currentStep: 99, totalSteps: 4, message: "  " + "x".repeat(600) + "  " });
	assert.equal(row.phase, "pending");
	assert.equal(row.currentStep, 4);
	assert.equal(row.totalSteps, 4);
	assert.equal(row.message.length, 500);
	assert.equal(row.message.startsWith("x"), true);
});

test("merge：终态不被迟到心跳覆盖，进度不回退，total 可补齐", () => {
	const done = mergeTaskProgress({ phase: "succeeded", percent: 100 }, { phase: "running", percent: 20 });
	assert.equal(done.phase, "succeeded");
	assert.equal(done.percent, 100);
	const merged = mergeTaskProgress(
		{ phase: "running", percent: 70, currentStep: 7, totalSteps: 10, message: "old" },
		{ phase: "running", percent: 60, currentStep: 6, message: "new" }
	);
	assert.equal(merged.percent, 70);
	assert.equal(merged.currentStep, 7);
	assert.equal(merged.totalSteps, 10);
	assert.equal(merged.message, "new");
});

test("导出的 phase 集合完整且终态集合稳定", () => {
	assert.deepEqual(TASK_PHASES, ["pending", "running", "waiting", "succeeded", "failed", "cancelled"]);
});
