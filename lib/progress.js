/**
 * 任务进度归一：把宿主/工具产生的零散进度值收敛成一个可持久化、可比较的快照。
 *
 * 这里只处理形状与数值，不决定任务该不该运行，也不复制 auto-dispatch 的派发策略。
 */

export const TASK_PHASES = Object.freeze(["pending", "running", "waiting", "succeeded", "failed", "cancelled"]);

export const TERMINAL_TASK_PHASES = Object.freeze(["succeeded", "failed", "cancelled"]);

export const DEFAULT_TASK_PROGRESS = Object.freeze({
	phase: "pending",
	percent: 0,
	currentStep: 0,
	totalSteps: 0,
	message: ""
});

const PERCENT_SCALE = 100;
const MAX_MESSAGE_LENGTH = 500;

function clampInteger(value, min, max, fallback = min) {
	const numeric = typeof value === "number" ? value : Number.NaN;
	if (!Number.isFinite(numeric)) return fallback;
	return Math.min(max, Math.max(min, Math.trunc(numeric)));
}

function cleanMessage(value) {
	return typeof value === "string" ? value.trim().slice(0, MAX_MESSAGE_LENGTH) : "";
}

function progressInput(value) {
	if (value === null || typeof value !== "object" || Array.isArray(value)) return {};
	if (value.progress !== null && typeof value.progress === "object" && !Array.isArray(value.progress)) {
		return value.progress;
	}
	return value;
}

function statusPhase(value) {
	const status = typeof value === "string" ? value.trim().toLowerCase().replace(/[\s-]+/g, "_") : "";
	const aliases = {
		pending: "pending",
		queued: "pending",
		created: "pending",
		blocked: "waiting",
		waiting: "waiting",
		waiting_approval: "waiting",
		in_progress: "running",
		running: "running",
		active: "running",
		started: "running",
		succeeded: "succeeded",
		success: "succeeded",
		completed: "succeeded",
		complete: "succeeded",
		done: "succeeded",
		failed: "failed",
		failure: "failed",
		error: "failed",
		cancelled: "cancelled",
		canceled: "cancelled",
		aborted: "cancelled"
	};
	return aliases[status];
}

function phaseOf(value) {
	const source = progressInput(value);
	if (TASK_PHASES.includes(source.phase)) return source.phase;
	return statusPhase(source.phase) || statusPhase(source.status) || undefined;
}

/**
 * 从 completed / total（或 currentStep / totalSteps）推导 0–100 的整数百分比。
 * total 缺失、为 0 或非法时返回 null，调用方应使用显式百分比，而不是编造 100%。
 */
export function progressPercentFromSteps(completed, total) {
	const done = typeof completed === "number" ? completed : Number.NaN;
	const count = typeof total === "number" ? total : Number.NaN;
	if (!Number.isFinite(done) || !Number.isFinite(count) || count <= 0) return null;
	return clampInteger((done / count) * PERCENT_SCALE, 0, PERCENT_SCALE, 0);
}

function derivePercent(source) {
	if (source.percent !== undefined && source.percent !== null && source.percent !== "") {
		const explicit = typeof source.percent === "number" ? source.percent : Number(source.percent);
		if (Number.isFinite(explicit)) return clampInteger(explicit, 0, PERCENT_SCALE, 0);
	}
	if (source.progress !== undefined && source.progress !== null && source.progress !== "" && typeof source.progress !== "object") {
		const ratio = typeof source.progress === "number" ? source.progress : Number(source.progress);
		if (Number.isFinite(ratio)) {
			const scaled = ratio > 1 ? ratio : ratio * PERCENT_SCALE;
			return clampInteger(scaled, 0, PERCENT_SCALE, 0);
		}
	}
	return progressPercentFromSteps(
		source.completed ?? source.completedSteps ?? source.currentStep,
		source.total ?? source.totalSteps ?? source.stepCount
	);
}

function terminalPercent(phase) {
	if (phase === "succeeded") return PERCENT_SCALE;
	if (phase === "failed" || phase === "cancelled") return null;
	return undefined;
}

/**
 * 归一任意进度输入。百分比优先，其次是 completed/total；终态只允许成功补到 100%，
 * 失败/取消不能伪装成完成。调用方不传 phase 时，缺省视为 pending。
 */
export function normalizeTaskProgress(value) {
	const source = progressInput(value);
	const phase = phaseOf(source) || "pending";
	const terminal = terminalPercent(phase);
	const derived = terminal !== undefined ? terminal : derivePercent(source);
	const currentStep = clampInteger(
		source.currentStep ?? source.completed ?? source.completedSteps,
		0,
		Number.MAX_SAFE_INTEGER,
		0
	);
	const totalSteps = clampInteger(
		source.totalSteps ?? source.total ?? source.stepCount,
		0,
		Number.MAX_SAFE_INTEGER,
		0
	);
	const percent = derived === null
		? (TERMINAL_TASK_PHASES.includes(phase) ? null : 0)
		: clampInteger(derived, 0, PERCENT_SCALE, 0);
	return {
		phase,
		percent,
		currentStep: totalSteps > 0 ? Math.min(currentStep, totalSteps) : currentStep,
		totalSteps,
		message: cleanMessage(source.message ?? source.detail)
	};
}

/** 创建归一快照，不暴露共享可变对象。 */
export function createTaskProgress(value = DEFAULT_TASK_PROGRESS) {
	return normalizeTaskProgress(value);
}

/**
 * 单调合并进度：终态不被迟到的 running 心跳覆盖；百分比与步骤只前进不回退。
 * 消息可更新为空，以清除已经过时的提示。
 */
export function mergeTaskProgress(previous, update) {
	const before = normalizeTaskProgress(previous);
	const next = normalizeTaskProgress(update);
	let phase = next.phase;
	if (TERMINAL_TASK_PHASES.includes(before.phase)) {
		phase = before.phase;
		if (before.percent !== null) next.percent = before.percent;
	}
	if (next.percent !== null && before.percent !== null) next.percent = Math.max(before.percent, next.percent);
	if (next.totalSteps === 0) next.totalSteps = before.totalSteps;
	next.currentStep = Math.max(before.currentStep, next.currentStep);
	if (next.totalSteps > 0) next.currentStep = Math.min(next.currentStep, next.totalSteps);
	if (phase === "succeeded") next.percent = PERCENT_SCALE;
	next.phase = phase;
	return next;
}
