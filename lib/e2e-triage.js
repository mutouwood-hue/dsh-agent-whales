import { checkSources } from "./verification.js";

// The same classification drives the preview and the write-side decision.
// Never infer ownership from a title, or from the last task still marked done.
function taskFor(entry, tasks, sourceIds) {
	const refs = entry?.checkIds || [];
	// Reopening a task clears its report. Keep the original evidence binding
	// so a later partial submission cannot silently move to another owner.
	if (entry?.reportedTaskIds?.length) return entry.reportedTaskIds.length === 1
		? tasks.find(t => t.taskId === entry.reportedTaskIds[0]) : undefined;
	const direct = tasks.filter(t => t.report?.artifacts?.some(a => a.checkIds?.some(id => refs.includes(id))));
	const bound = tasks.filter(t => t.basisRefs?.some(id => refs.includes(id) || refs.some(ref => sourceIds.get(ref)?.includes(id))));
	const matches = direct.length ? direct : bound.length ? bound : tasks;
	return matches.length === 1 ? matches[0] : undefined;
}

export function bindReportedTasks(run, tasks) {
	for (const entry of run.cases) {
		const ids = tasks.filter(t => t.report?.artifacts?.some(a => a.checkIds?.some(id => entry.checkIds?.includes(id)))).map(t => t.taskId);
		if (ids.length) entry.reportedTaskIds = ids;
	}
}

const norm = text => String(text || "").normalize("NFKC").replace(/\s+/g, " ").trim();
function groupKey(row, entry, item) {
	// Preserve numbers, negations and element names. Coalesce identical evidence
	// only within one target; never merge vaguely similar failures by keywords.
	const errors = (row.visual?.findings || []).filter(f => f.severity === "error")
		.map(f => [norm(f.actual), norm(f.expected)]).sort();
	const reason = norm(row.diagnosis?.reason);
	const evidence = errors.length ? errors : reason && item.taskId ? [reason] : [reason, norm(row.note) || norm(row.title)];
	return JSON.stringify([item.kind, item.reason, item.taskId, entry?.visual?.boardId, evidence]);
}

export function triageRun(run, tasks, checks, members) {
	const sources = new Map(checks.map(c => [c.id, checkSources(c)]));
	const entries = new Map(run.cases.map(c => [c.caseId, c]));
	const choices = tasks.filter(t => t.ready && t.ownerSessionId && members.has(t.ownerSessionId)).map(t => ({
		taskId: t.taskId, subject: t.subject, owner: members.get(t.ownerSessionId) || t.ownerSessionId, revision: t.revision
	}));
	const groups = new Map();
	for (const row of run.results) {
		if (!["failed", "error"].includes(row.status)) continue;
		const entry = entries.get(row.caseId);
		const kind = row.diagnosis?.kind;
		const task = taskFor(entry, tasks, sources);
		const ready = choices.find(c => c.taskId === task?.taskId);
		const item = { kind: "review", reason: "unknown" };
		if (row.reflowed) Object.assign(item, { kind: "sent", reason: row.reflowedTo, taskId: row.reflowedTaskId });
		else if (row.visual?.status === "running") item.reason = "running";
		else if (kind === "design" || kind === "requirement") Object.assign(item, { kind, reason: kind });
		else if (row.visual?.stalled) item.reason = "stalled";
		else if (row.visual?.status === "uncertain" || row.visual?.status === "error") item.reason = "evidence";
		else if (kind === "env") Object.assign(item, { kind: "env", reason: "env" });
		else if (row.status === "error") item.reason = "evidence";
		else if (kind === "code") {
			if (/(?:不确定|可能是|疑似|无法确认|待核实|尚不明确|\b(?:uncertain|possibly|unclear|unsure|suspect)\b)/i.test(row.diagnosis?.reason || row.note) ||
				(!norm(row.diagnosis?.reason || row.note) && !row.visual?.findings?.some(f => f.severity === "error"))) item.reason = "evidence";
			else if (!task) item.reason = tasks.length ? "ambiguous" : "missing";
			else if (!ready) item.reason = "unavailable";
			else Object.assign(item, { kind: "code", reason: "code", taskId: task.taskId });
		}
		const key = groupKey(row, entry, item);
		if (!groups.has(key)) {
			const finding = row.visual?.findings?.find(f => f.severity === "error");
			const label = norm(finding?.actual || row.diagnosis?.reason || row.note || row.title).slice(0, 200);
			groups.set(key, { ...item, label, caseIds: [] });
		}
		groups.get(key).caseIds.push(row.caseId);
	}
	const undelivered = (run.reflows || []).flatMap(r => r.delivery || []).filter(d => d.status !== "sent");
	return { groups: [...groups.values()], tasks: choices, undelivered };
}

// Per-case decisions are validated again under the project lock. A selected
// task must still belong to this run and to this version of the requirement.
export function routeRework(items, triage, assignments, allowed) {
	const choices = new Map(triage.tasks.map(t => [t.taskId, t]));
	const explicit = new Map();
	if (assignments !== undefined) {
		if (!Array.isArray(assignments)) throw new Error("请选择有效的返工任务");
		for (const a of assignments) {
			const choice = choices.get(a?.taskId);
			if (!choice || choice.revision !== a.revision || explicit.has(a.caseId) ||
				!items.some(i => i.caseId === a.caseId && i.to === "code")) throw new Error("任务归属或状态已变化，请刷新后重新选择");
			explicit.set(a.caseId, choice.taskId);
		}
	}
	const routes = new Map();
	for (const item of items.filter(i => i.to === "code")) {
		const group = triage.groups.find(g => g.caseIds.includes(item.caseId));
		const target = explicit.get(item.caseId) || (allowed?.length === 1 ? allowed[0] : group?.taskId);
		if (!target || (allowed && !allowed.includes(target))) throw new Error("请先为归属不明的用例选择返工任务");
		if (!routes.has(target)) routes.set(target, []);
		routes.get(target).push(item);
	}
	return routes;
}
