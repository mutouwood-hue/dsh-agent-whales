// All IDs below are relative to one immutable (project, requirement, version) snapshot.
export function verificationItems(bundle) {
	const items = [];
	const add = (id, sourceId, source, title) => items.push({ id, sourceId, source, title });
	for (const [index, text] of (bundle.acceptance || []).entries()) {
		const id = "acceptance:" + (index + 1);
		add(id, id, "验收标准", text);
	}
	function document(id, title, markdown) {
		let section = "", fence = "", code = [], ordinal = 0;
		const pending = [];
		const addText = (text) => {
			if (text && !pending.length) add(id + "/item/" + (++ordinal), id, section ? title + " · " + section : title, text);
		};
		for (const raw of (markdown || "").split(/\r?\n/)) {
			const line = raw.trim();
			if (fence) {
				if (line.startsWith(fence)) { addText(code.join("\n")); code = []; fence = ""; }
				else code.push(raw);
				continue;
			}
			const marker = line.match(/^(`{3,}|~{3,})/);
			if (marker) { fence = marker[1]; continue; }
			const heading = line.match(/^(#{1,6})\s+(.+)/);
			if (heading) {
				const depth = heading[1].length;
				while (pending.length && pending.at(-1) >= depth) pending.pop();
				section = heading[2];
				if (/待确认|待定|未决问题|^建议|open questions|to be confirmed/i.test(section)) pending.push(depth);
				else if (/必须|不得|应当|禁止|\b(?:must|shall)\b/i.test(section)) addText(section);
				continue;
			}
			const text = line.replace(/^(?:[-*+]\s+(?:\[[ xX]\]\s*)?|\d+[.)、]\s*)/, "");
			if (!text || /^[\s|:\-]+$/.test(text)) continue;
			for (const clause of text.split(/(?<=[。！？；])\s*/u)) {
				const rule = clause.trim();
				if (!/(?:^|[（(【])(?:待确认|待定|建议)(?:[：:）)】]|$)/.test(rule)) addText(rule);
			}
		}
		if (fence) addText(code.join("\n"));
	}
	if (bundle.goal) document("goal", "需求目标", bundle.goal);
	if (bundle.prd?.markdown) document("prd", "PRD", bundle.prd.markdown);
	else if (bundle.prd?.url) add("prd", "prd", "PRD · 外部链接", bundle.prd.url);
	for (const doc of bundle.documents || []) document(doc.id, (doc.kind === "technical" ? "技术文档" : "PRD") + " · " + doc.title, doc.markdown);
	for (const [id, row] of Object.entries(bundle.snapshot.artboards || {})) {
		add(id, id, "设计图", row.title || id);
		for (const target of row.links || []) add(id + "/link/" + target, id, "画板跳转", (row.title || id) + " → " + (bundle.snapshot.artboards["board:" + target]?.title || target));
	}
	for (const [id, row] of Object.entries(bundle.snapshot.prototypes || {})) add(id, id, "原型", row.title || id);
	for (const [id, row] of Object.entries(bundle.snapshot.flows || {})) add(id, id, "流程图", row.title || id);
	for (const [index, comment] of (bundle.comments || []).entries()) {
		if (comment.body && !/待确认|待定/.test(comment.body)) add("comment:" + (index + 1), comment.target, "确认版批注", comment.body);
	}
	return items;
}

// Keep the newest attempt at each named test for this item. Different tests of the
// same rule remain independent, even when they were executed in separate runs.
export function verificationCoverage(items, runs, tasks, projectId, reqId, version) {
	const rows = items.map((item) => ({ ...item, tests: new Map(), artifacts: [], tasks: [] }));
	const byId = new Map(rows.map((row) => [row.id, row]));
	const same = (record) => record && record.projectId === projectId && record.requirementId === reqId && record.designVersion === version;
	for (const run of runs.filter(same).sort((a, b) => a.startedAt - b.startedAt)) {
		const results = new Map((run.results || []).map((result) => [result.caseId, result]));
		for (const entry of run.cases || []) {
			const result = results.get(entry.caseId);
			for (const ref of entry.checkIds || []) {
				byId.get(ref)?.tests.set(entry.testKey || entry.title, { runId: run.runId, caseId: entry.caseId, title: entry.title,
					status: result?.status || "pending", note: result?.note || "", shots: result?.shots || [] });
			}
		}
	}
	for (const task of tasks.filter(same)) {
		if (task.status === "deleted") continue;
		for (const row of rows) {
			if (task.basisRefs?.includes(row.id) || task.basisRefs?.includes(row.sourceId)) row.tasks.push({ taskId: task.taskId, subject: task.subject });
		}
		for (const artifact of task.report?.artifacts || []) {
			for (const ref of artifact?.checkIds || []) byId.get(ref)?.artifacts.push({ taskId: task.taskId, subject: task.subject, ref: artifact.ref, note: artifact.note });
		}
	}
	return rows.map((row) => {
		const tests = [...row.tests.values()];
		const statuses = tests.map((test) => test.status);
		let status = "pending";
		if (statuses.includes("failed")) status = "failed";
		else if (statuses.includes("error")) status = "error";
		else if (statuses.length && statuses.every((value) => value === "passed" || value === "accepted")) status = statuses.includes("accepted") ? "accepted" : "passed";
		else if (statuses.includes("running")) status = "running";
		return { ...row, tests, status };
	});
}
