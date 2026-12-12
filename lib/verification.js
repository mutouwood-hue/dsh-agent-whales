// Only bind an image when the source names one board unambiguously. An inferred
// aesthetic preference never becomes a hard requirement.
// A control name alone says nothing about whether a screenshot can prove the assertion.
const visualRule = /参考图|设计[稿图]|对照截图|插图|还原度|像素|字号|字体|字重|排版|布局|留白|间距|视觉|对齐|遮挡|重叠|截断|裁切|溢出|换行|折行|配色|背景色|颜色|暗色|亮色|深色模式|响应式|样式|视口|(?:按钮|弹窗|面板|对话框|图标|侧栏|抽屉).{0,10}(?:位置|尺寸|边距|宽度|高度|居中)|\b(?:visual|viewport|layout|typography|spacing|alignment|responsive|overflow|dark mode|overlap|clipped|truncation)\b/i;
const plain = text => text.trim().replace(/\*\*/g, "").replace(/^\d+[.)、]\s*/, "");
const advisory = /(?:^|[（(【|]\s*)(?:建议(?!列表|按钮|栏|框)|可(?:以)?考虑|备选方案|可选增强|背景[:：])|(?:待核实|待确认|待定|未决问题)(?:[：:）)】|\s]|$)|暂不验收|\b(?:optional|suggestion|tbd)\b|[?？]$/i;
const tentative = text => advisory.test(plain(text));

export function visualSpec(item, boards = {}, prototypes = {}, preview, comments) {
	const text = item.title;
	const board = Object.hasOwn(boards, item.id) ? boards[item.id] : null;
	const prototype = Object.hasOwn(prototypes, item.id) ? prototypes[item.id] : null;
	if (!board && !prototype && (item.source === "画板跳转" || tentative(text))) return;
	const direct = Object.hasOwn(boards, item.sourceId) ? item.sourceId :
		item.source === "确认版批注" && Object.hasOwn(boards, item.sourceId?.replace(/^board:/, "")) ? item.sourceId.replace(/^board:/, "") : "";
	if (!board && !prototype && !direct && !visualRule.test(text)) return;
	const mobile = /移动端|手机端|手机屏|小屏|\bmobile\b/i.test(text);
	const desktop = /桌面端|电脑端|\bdesktop\b/i.test(text);
	const explicitWidth = text.match(/(?:视口|屏宽|viewport|屏幕宽度)\s*(?:宽度|为|[:：])?\s*(\d{3,4})\s*(?:px|像素)/i);
	const named = !direct && !prototype ? Object.keys(boards).filter((id) => {
		const row = boards[id];
		return row.title?.length > 1 && text.includes(row.title) && (!(mobile || desktop) || (mobile && desktop) || row.width === (mobile ? "mobile" : "desktop"));
	}) : [];
	const boardId = direct || (named.length === 1 ? named[0] : "");
	const width = (boardId && boards[boardId]?.width) || prototype?.width;
	const viewport = explicitWidth ? explicitWidth[1] + "px" : mobile && desktop && !board && !prototype ? "mobile+desktop" :
		width || (mobile ? "mobile" : desktop ? "desktop" : "");
	const state = text.match(/空状态|空态|加载中|加载态|错误态|禁用态|选中态|展开态|收起态|无数据|暗色模式|深色模式|弹窗打开|\b(?:loading|disabled|empty state|dark mode)\b/i)?.[0];
	const assertions = board ? ["对照确认画板「" + text + "」核对可见内容、布局层级、控件状态和对齐。"] :
		prototype ? ["按确认原型「" + text + "」核对控件、内容和页面状态。"] : [text];
	if (board) {
		const frozen = preview?.boards?.find((row) => row.id === boardId.replace(/^board:/, ""));
		const labels = new Map([["h1", "主标题"], ["nav", "导航"], ["button", "按钮"], ["input", "输入框"], ["table", "表格"], ["dialog", "弹窗"], ["aside", "侧栏"], ["img", "图片"]]);
		const roles = [...new Set((frozen?.jsxTable || []).map((entry) => labels.get(entry.tag)).filter(Boolean))];
		if (roles.length) assertions.push("以参考图中当前可见的" + roles.join("、") + "为准，核对位置、可读性及遮挡。未展示的状态另行验证。");
		for (const comment of comments || []) {
			if ([boardId, "board:" + boardId].includes(comment.target) && comment.body && !tentative(comment.body) && assertions.length < 10)
				assertions.push("确认版批注：" + comment.body.slice(0, 500));
		}
	}
	return { assertions, ...(boardId ? { boardId } : {}), ...(viewport ? { viewport } : {}), ...(state ? { state } : {}) };
}

// Keep the complete source in the frozen bundle. Only actionable text belongs in the checklist.
const nonBindingSection = /^(?:(?:需求|项目|设计|问题)?背景(?!色|图)|现状|建议(?!列表|按钮|栏|框)|可选(?:增强|建议|方案)|备选|替代方案|待核实|待确认|待定|未决问题|非目标|后续规划|background\b|alternatives?\b|suggestions?\b|open questions?\b|to be confirmed\b)/i;
const tableSeparator = line => line.includes("|") && /^\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)+\|?$/.test(line);

export function checkSources(item) {
	return item.sourceIds || [item.sourceId];
}

// All IDs below are relative to one immutable (project, requirement, version) snapshot.
export function verificationItems(bundle) {
	const items = [];
	const add = (id, sourceId, source, title) => items.push({ id, sourceId, source, title });
	const rules = new Map();
	function rule(id, sourceId, source, title) {
		const text = plain(title);
		if (!text || advisory.test(text)) return;
		const key = text.replace(/[。.]$/, "");
		const prior = rules.get(key);
		if (prior) {
			if (!checkSources(prior).includes(sourceId)) prior.sourceIds = [...checkSources(prior), sourceId];
			return;
		}
		add(id, sourceId, source, title);
		rules.set(key, items.at(-1));
	}
	for (const [index, text] of (bundle.acceptance || []).entries()) {
		const id = "acceptance:" + (index + 1);
		rule(id, id, "验收标准", text);
	}
	function document(id, title, markdown) {
		let section = "", fence = "", ordinal = 0, skipDepth = 0;
		const lines = (markdown || "").split(/\r?\n/).map(line => line.trim());
		const addText = (text) => rule(id + "/item/" + (++ordinal), id, section ? title + " · " + section : title, text);
		for (const [index, line] of lines.entries()) {
			if (fence) {
				if (line.startsWith(fence)) fence = "";
				continue;
			}
			const marker = line.match(/^(`{3,}|~{3,})/);
			if (marker) { fence = marker[1]; continue; }
			const heading = line.match(/^(#{1,6})\s+(.+)/);
			if (heading) {
				const depth = heading[1].length;
				if (skipDepth && depth > skipDepth) continue;
				section = heading[2];
				skipDepth = nonBindingSection.test(plain(section)) ? depth : 0;
				if (!skipDepth && /必须|不得|应当|禁止|\b(?:must|shall)\b/i.test(section)) addText(section);
				continue;
			}
			if (skipDepth || !line || /^:{3,}|^[\s|:\-]+$/.test(line)) continue;
			if (line.includes("|") && tableSeparator(lines[index + 1] || "")) continue;
			const text = line.replace(/^(?:[-*+]\s+(?:\[[ xX]\]\s*)?|\d+[.)、]\s*)/, "");
			if (text.includes("|")) addText(text);
			else for (const clause of text.split(/(?<=[。！？；])\s*/u)) addText(clause.trim());
		}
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
		if (comment.body && !tentative(comment.body)) add("comment:" + (index + 1), comment.target, "确认版批注", comment.body);
	}
	for (const item of items) {
		const spec = visualSpec(item, bundle.snapshot.artboards || {}, bundle.snapshot.prototypes || {}, bundle.preview, bundle.comments);
		if (spec) item.visual = spec;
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
			if (task.basisRefs && (task.basisRefs.includes(row.id) || checkSources(row).some(id => task.basisRefs.includes(id)))) row.tasks.push({ taskId: task.taskId, subject: task.subject });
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

// Automatic rework only. Retain checks without a clear owner and include downstream tasks.
export function reworkChecks(coverage, tasks, previous) {
	const changed = new Set((previous?.results || []).map(row => row.reflowedTaskId).filter(Boolean));
	if (!changed.size || !tasks.some(task => changed.has(task.taskId))) return coverage;
	for (const id of changed) {
		for (const task of tasks) if (task.blockedBy?.includes(id)) changed.add(task.taskId);
	}
	return coverage.filter(row => {
		if (row.status !== "passed" && row.status !== "accepted") return true;
		const owners = [...row.tasks, ...row.artifacts];
		return !owners.length || owners.some(owner => changed.has(owner.taskId));
	});
}
