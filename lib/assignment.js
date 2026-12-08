// Assignment uses the receiving session's existing capabilities and model.
import { accessSync, constants, statSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, join } from "node:path";

const roles = {
	frontend: /前端|页面|界面|交互|frontend|front-end|react|\.tsx?\b|\.css\b/i,
	backend: /后端|服务端|数据库|接口|backend|back-end|\bapi\b|database/i,
	fullstack: /全栈|前后端|full[- ]?stack/i,
	test: /验收|测试|回归|\bqa\b|\be2e\b|\btests?\b/i,
	docs: /文档|说明书|\bdocs?\b|documentation/i
};

function tabbitInstalled() {
	const windows = process.platform === "win32";
	const file = windows ? "tabbit-cli.exe" : "tabbit-cli";
	const dirs = (process.env.PATH || "").split(delimiter).filter(Boolean);
	dirs.push(windows ? join(process.env.LOCALAPPDATA || homedir(), "Tabbit", "LocalAgent", "bin") : join(homedir(), ".local", "bin"));
	return dirs.some(dir => {
		try {
			const path = join(dir, file);
			accessSync(path, constants.X_OK);
			return statSync(path).isFile();
		} catch { return false; }
	});
}

function visibleTools(get, agent) {
	try {
		const tools = agent.ctx?.get?.("tools") || get("tools");
		const visible = tools?.definitions?.(agent) ?? tools?.schemas?.(agent);
		if (Array.isArray(visible) && visible.length) return new Set(visible.map(tool => tool.name));
	} catch { /* The host may not expose a scoped catalog. */ }
	return null;
}

function browserDriver(names, requested, cliAvailable) {
	if (!names?.has("whales_e2e_report")) return "";
	if (requested !== "computer-use" && (names.has("bash") || names.has("pwsh")) && cliAvailable()) return "tabbit-cli";
	if (requested !== "tabbit-cli" && names.has("kimi_cu_observe") && names.has("kimi_cu_act")) return "computer-use";
	return "";
}

export function selectProjectExecutor(get, store, project, input) {
	const tasks = Object.values(store.tasks || {}).filter(task => task?.projectId === project.projectId && task.status !== "deleted");
	const task = input.task || {};
	const reqId = input.requirementId || task.requirementId;
	const version = input.designVersion ?? task.designVersion;
	const text = [task.subject, task.description, ...(task.writeScopes || [])].join(" ");
	const wanted = input.scope ? [input.scope] : input.driver ? ["test"] : Object.keys(roles).filter(role => roles[role].test(text));
	const members = new Map((project.members || []).filter(Boolean).map(member => [member.sessionId, member]));
	if (!members.has(project.mainSessionId)) members.set(project.mainSessionId, {});
	let cliAvailable;
	const candidates = [];
	for (const [id, member] of members) {
		if (!id || (input.pinnedId && input.pinnedId !== id)) continue;
		let agent;
		try { agent = get("agents")?.get(id); } catch { /* Session may be archived. */ }
		if (typeof agent?.followup !== "function" && !input.allowOffline) continue;
		const tools = agent && (input.scope || input.driver || task.writeScopes?.length) ? visibleTools(get, agent) : null;
		if (!input.driver && tools && !["write", "edit", "apply_patch", "bash", "pwsh"].some(name => tools.has(name))) continue;
		const driver = input.driver ? browserDriver(tools, input.driver, () => cliAvailable ??= tabbitInstalled()) : "";
		if (input.driver && !driver) continue;
		const owned = tasks.filter(row => row.ownerSessionId === id && row.taskId !== task.taskId);
		const related = owned.filter(row => reqId && row.requirementId === reqId);
		const sameScope = related.filter(row => !input.scope || row.designHandoff && (row.designHandoff.scope || "frontend") === input.scope);
		let title = member.title || agent?.session?.title || agent?.session?.header?.title || "";
		if (!title && agent?.session?.snapshotEvents) {
			try { title = get("sessionTitle")?.get(agent.session)?.title || ""; } catch { /* Older hosts have no title service. */ }
		}
		const brief = store.conversationBriefs?.[id];
		const profile = [title, brief?.projectId === project.projectId ? brief.duty : ""].join(" ");
		const matches = wanted.some(role => (Object.hasOwn(roles, role) && roles[role].test(profile)) ||
			(["frontend", "backend"].includes(role) && roles.fullstack.test(profile)) ||
			(role === "fullstack" && roles.frontend.test(profile) && roles.backend.test(profile)));
		const binding = project.developmentBindings?.[id];
		const previousRun = input.driver && Object.values(store.e2eRuns || {}).some(run =>
			run?.projectId === project.projectId && run.requirementId === reqId && run.driver === driver &&
			run.results?.some(row => row.by === id && ["passed", "failed"].includes(row.status)));
		const sameVersion = !input.driver && version > 0 && sameScope.some(row => row.designVersion === version);
		const knowsRequirement = previousRun || sameScope.length > 0 || (!!reqId && binding?.reqId === reqId && binding.version === version);
		const owner = id === task.ownerSessionId;
		const workload = owned.filter(row => row.status === "in_progress" && row.report?.status !== "done").length;
		// Compare in priority order to keep task history from outweighing driver eligibility.
		const idle = !!agent && !workload && agent.status !== "running";
		const rank = [owner, !!agent, !!previousRun, sameVersion, matches, !!knowsRequirement, idle, -workload, id !== project.mainSessionId];
		let reason = "member";
		if (owner) reason = "owner";
		else if (previousRun) reason = "requirement";
		else if (sameVersion) reason = "version";
		else if (matches) reason = "role";
		else if (knowsRequirement) reason = "requirement";
		else if (driver) reason = "driver";
		else if (idle) reason = "idle";
		candidates.push({ sessionId: id, title, reason, driver, rank });
	}
	candidates.sort((a, b) => {
		for (let i = 0; i < a.rank.length; i++) if (a.rank[i] !== b.rank[i]) return b.rank[i] - a.rank[i];
		return a.sessionId.localeCompare(b.sessionId);
	});
	if (!candidates.length) return null;
	const { sessionId, title, reason, driver } = candidates[0];
	return { sessionId, title, reason, ...(driver ? { driver } : {}) };
}
