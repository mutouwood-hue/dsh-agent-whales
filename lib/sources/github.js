import { SourceError, SOURCE_ERROR_CODES } from "./errors.js";
import { createCredentialResolver } from "./credentials.js";
import { authorizationHeaders, joinApiUrl, requestReadOnlyJson } from "./http.js";
import { candidateEventId, createCandidateEvent } from "./events.js";

const DEFAULT_API_BASE = "https://api.github.com";
const DEFAULT_PER_PAGE = 50;
const DEFAULT_MAX_PAGES = 3;
const DEFAULT_MAX_COMMENT_PAGES = 1;
const DEFAULT_MAX_CI_PULLS = 10;
const MAX_CI_SIGNATURES = 100;

function positiveInt(value, fallback, min, max) {
	const number = Number(value);
	if (!Number.isInteger(number) || number < min || number > max) return fallback;
	return number;
}

function normalizeGithubConfig(raw = {}) {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new SourceError(SOURCE_ERROR_CODES.CONFIG_INVALID, "github config must be an object");
	const owner = typeof raw.owner === "string" ? raw.owner.trim() : "";
	const repo = typeof raw.repo === "string" ? raw.repo.trim() : "";
	if (owner === "" || repo === "" || !/^[^/\s]+$/.test(owner) || !/^[^/\s]+$/.test(repo)) {
		throw new SourceError(SOURCE_ERROR_CODES.CONFIG_INVALID, "github owner and repo are required", { field: "owner/repo" });
	}
	const includeRaw = raw.include && typeof raw.include === "object" ? raw.include : {};
	return {
		id: typeof raw.id === "string" && raw.id.trim() !== "" ? raw.id.trim() : `github:${owner}/${repo}`,
		owner,
		repo,
		projectId: typeof raw.projectId === "string" ? raw.projectId : "",
		apiBaseUrl: typeof raw.apiBaseUrl === "string" && raw.apiBaseUrl.trim() !== "" ? raw.apiBaseUrl : DEFAULT_API_BASE,
		perPage: positiveInt(raw.perPage, DEFAULT_PER_PAGE, 1, 100),
		maxPages: positiveInt(raw.maxPages, DEFAULT_MAX_PAGES, 1, 10),
		maxCommentPages: positiveInt(raw.maxCommentPages, DEFAULT_MAX_COMMENT_PAGES, 1, 10),
		maxCiPullRequests: positiveInt(raw.maxCiPullRequests, DEFAULT_MAX_CI_PULLS, 1, 50),
		timeoutMs: positiveInt(raw.timeoutMs, 15_000, 100, 120_000),
		include: {
			issues: includeRaw.issues !== false,
			pulls: includeRaw.pulls !== false,
			comments: includeRaw.comments !== false,
			ci: includeRaw.ci !== false,
			workflowRuns: includeRaw.workflowRuns !== false
		}
	};
}

function repositoryPath(config, suffix) {
	return `repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}${suffix}`;
}

async function fetchCollection(options) {
	const items = [];
	let page = 1;
	let minUpdated = null;
	let maxUpdated = null;
	let truncated = false;
	const perPage = options.params && options.params.per_page ? options.params.per_page : DEFAULT_PER_PAGE;
	while (page <= options.maxPages) {
		const url = new URL(joinApiUrl(options.apiBaseUrl, options.path));
		for (const [key, value] of Object.entries(options.params || {})) {
			if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, String(value));
		}
		url.searchParams.set("page", String(page));
		const payload = await requestReadOnlyJson(url.toString(), {
			fetchImpl: options.fetchImpl,
			headers: options.headers,
			timeoutMs: options.timeoutMs,
			signal: options.signal
		});
		if (!Array.isArray(payload)) throw new SourceError(SOURCE_ERROR_CODES.HTTP_INVALID_RESPONSE, "github collection response must be an array", { field: "response" });
		for (const item of payload) {
			items.push(item);
			const at = Date.parse(item && (item.updated_at || item.created_at));
			if (Number.isFinite(at)) {
				minUpdated = minUpdated === null ? at : Math.min(minUpdated, at);
				maxUpdated = maxUpdated === null ? at : Math.max(maxUpdated, at);
			}
		}
		if (payload.length < perPage) break;
		if (page >= options.maxPages) {
			truncated = true;
			break;
		}
		page += 1;
	}
	return { items, minUpdated, maxUpdated, truncated, pages: page };
}

function actorOf(value) {
	return { id: String(value && value.id !== undefined ? value.id : ""), displayName: value && (value.login || value.name) || "" };
}

function issueEvent(config, issue, now) {
	const number = String(issue.number);
	const updatedAt = issue.updated_at || issue.created_at || now;
	return createCandidateEvent({
		id: candidateEventId("github", config.owner, config.repo, "issue", number, updatedAt),
		sourceId: config.id,
		kind: "github.issue",
		externalId: number,
		occurredAt: updatedAt,
		title: `Issue #${number}: ${issue.title || "(untitled)"}`,
		summary: issue.body || "",
		url: issue.html_url,
		projectId: config.projectId,
		actor: actorOf(issue.user),
		resource: { type: "github_issue", id: number, url: issue.html_url },
		recommendation: {
			title: `评估 GitHub Issue #${number}`,
			description: issue.title || "",
			reason: "GitHub Issue 是外部候选，需确认是否转为项目任务",
			priority: "medium"
		},
		metadata: { state: issue.state, labels: (issue.labels || []).map((label) => typeof label === "string" ? label : label && label.name).filter(Boolean) },
		now
	});
}

function pullEvent(config, pull, now) {
	const number = String(pull.number);
	const updatedAt = pull.updated_at || pull.created_at || now;
	return createCandidateEvent({
		id: candidateEventId("github", config.owner, config.repo, "pull", number, updatedAt),
		sourceId: config.id,
		kind: "github.pull_request",
		externalId: number,
		occurredAt: updatedAt,
		title: `PR #${number}: ${pull.title || "(untitled)"}`,
		summary: pull.body || "",
		url: pull.html_url,
		projectId: config.projectId,
		actor: actorOf(pull.user),
		resource: { type: "github_pull_request", id: number, url: pull.html_url },
		recommendation: {
			title: `评审 GitHub PR #${number}`,
			description: pull.title || "",
			reason: "GitHub PR 是外部候选，不会自动创建或领取任务",
			priority: "medium"
		},
		metadata: {
			state: pull.state,
			draft: pull.draft === true,
			headRef: pull.head && pull.head.ref,
			headSha: pull.head && pull.head.sha,
			baseRef: pull.base && pull.base.ref
		},
		now
	});
}

function commentEvent(config, comment, parent, kind, now) {
	const id = String(comment.id);
	const updatedAt = comment.updated_at || comment.created_at || now;
	const parentNumber = String(parent.number);
	return createCandidateEvent({
		id: candidateEventId("github", config.owner, config.repo, kind, id, updatedAt),
		sourceId: config.id,
		kind,
		externalId: id,
		occurredAt: updatedAt,
		title: `GitHub 评论 #${id}: ${(comment.body || "").slice(0, 120)}`,
		summary: comment.body || "",
		url: comment.html_url,
		projectId: config.projectId,
		actor: actorOf(comment.user),
		resource: { type: kind === "github.issue_comment" ? "github_issue_comment" : "github_pull_review_comment", id, url: comment.html_url },
		recommendation: {
			title: `评估 GitHub 评论 #${id}`,
			description: `关联 ${kind === "github.issue_comment" ? "Issue/PR" : "PR"} #${parentNumber}`,
			reason: "评论只生成候选，需人工决定是否回应",
			priority: "low"
		},
		metadata: { parentNumber, path: comment.path, line: comment.line },
		now
	});
}

function checkRunEvent(config, pull, run, now) {
	const id = String(run.id);
	const signature = [run.status, run.conclusion, run.started_at, run.completed_at].join("|");
	const failed = run.conclusion === "failure" || run.conclusion === "timed_out" || run.conclusion === "action_required";
	return createCandidateEvent({
		id: candidateEventId("github", config.owner, config.repo, "ci", "check", id, signature),
		sourceId: config.id,
		kind: "github.ci.check_run",
		externalId: id,
		occurredAt: run.completed_at || run.started_at || now,
		title: `CI ${run.name || "check"} #${id}: ${run.conclusion || run.status}`,
		summary: failed ? `PR #${pull.number} 的检查失败` : `PR #${pull.number} 的检查状态更新`,
		url: run.html_url || run.details_url || pull.html_url,
		projectId: config.projectId,
		actor: actorOf(run.app),
		resource: { type: "github_check_run", id, url: run.html_url || run.details_url },
		recommendation: {
			title: failed ? `检查 GitHub CI 失败 #${id}` : `查看 GitHub CI 检查 #${id}`,
			description: `PR #${pull.number} / ${run.name || "check"}`,
			reason: failed ? "CI 失败是排查候选，不自动建任务" : "CI 状态变化仅作为参考候选",
			priority: failed ? "high" : "low"
		},
		metadata: { pullNumber: pull.number, headSha: run.head_sha, status: run.status, conclusion: run.conclusion },
		now
	});
}

function statusEvent(config, pull, status, now) {
	const id = candidateEventId(status.context, status.id, status.updated_at);
	const failed = status.state === "failure" || status.state === "error";
	return createCandidateEvent({
		id: candidateEventId("github", config.owner, config.repo, "ci", "status", pull.number, id),
		sourceId: config.id,
		kind: "github.ci.commit_status",
		externalId: id,
		occurredAt: status.updated_at || now,
		title: `CI ${status.context || "status"}: ${status.state}`,
		summary: `PR #${pull.number} / ${status.description || ""}`,
		url: status.target_url || pull.html_url,
		projectId: config.projectId,
		resource: { type: "github_commit_status", id, url: status.target_url },
		recommendation: {
			title: failed ? `检查 GitHub 状态失败：${status.context || "status"}` : `查看 GitHub 状态：${status.context || "status"}`,
			description: status.description || "",
			reason: failed ? "CI 状态失败是排查候选，不自动建任务" : "CI 状态变化仅作为参考候选",
			priority: failed ? "high" : "low"
		},
		metadata: { pullNumber: pull.number, state: status.state, context: status.context },
		now
	});
}

function workflowRunEvent(config, run, now) {
	const id = String(run.id);
	const updatedAt = run.updated_at || run.created_at || now;
	const failed = run.conclusion === "failure" || run.conclusion === "timed_out" || run.conclusion === "cancelled";
	return createCandidateEvent({
		id: candidateEventId("github", config.owner, config.repo, "ci", "workflow", id, run.status, run.conclusion, updatedAt),
		sourceId: config.id,
		kind: "github.ci.workflow_run",
		externalId: id,
		occurredAt: updatedAt,
		title: `Workflow ${run.name || "workflow"} #${id}: ${run.conclusion || run.status}`,
		summary: `分支 ${run.head_branch || ""} / ${run.event || ""}`,
		url: run.html_url,
		projectId: config.projectId,
		actor: actorOf(run.actor || run.triggering_actor),
		resource: { type: "github_workflow_run", id, url: run.html_url },
		recommendation: {
			title: failed ? `检查 GitHub Workflow 失败 #${id}` : `查看 GitHub Workflow #${id}`,
			description: run.name || "workflow",
			reason: failed ? "Workflow 失败是排查候选，不自动建任务" : "Workflow 状态仅作为参考候选",
			priority: failed ? "high" : "low"
		},
		metadata: { status: run.status, conclusion: run.conclusion, headBranch: run.head_branch, headSha: run.head_sha, event: run.event },
		now
	});
}

function mergeUpdatedCursor(previous, collections) {
	const times = collections.map((item) => item.minUpdated === null ? null : item.minUpdated);
	const maxTimes = collections.map((item) => item.maxUpdated).filter((value) => Number.isFinite(value));
	if (collections.some((item) => item.truncated)) {
		const safeTimes = times.filter(Number.isFinite);
		return safeTimes.length > 0 ? new Date(Math.min(...safeTimes)).toISOString() : previous || null;
	}
	return maxTimes.length > 0 ? new Date(Math.max(...maxTimes)).toISOString() : previous || null;
}

/** GitHub 只读连接器：Issue / PR / Issue 评论 / Review 评论 / Check Run / Commit Status / Workflow Run。 */
export function createGithubSource(rawConfig = {}, options = {}) {
	const config = normalizeGithubConfig(rawConfig);
	const credentials = createCredentialResolver(options);
	const fetchImpl = options.fetchImpl;
	const now = typeof options.now === "function" ? options.now : Date.now;

	async function poll({ cursor, signal } = {}) {
		const auth = await credentials.github();
		const headers = authorizationHeaders(auth.token, "Bearer");
		const previous = cursor && typeof cursor === "object" ? cursor : {};
		const since = typeof previous.updatedAfter === "string" && Number.isFinite(Date.parse(previous.updatedAfter)) ? previous.updatedAfter : undefined;
		const events = [];
		const collections = [];
		const common = { apiBaseUrl: config.apiBaseUrl, fetchImpl, headers, timeoutMs: config.timeoutMs, signal, maxPages: config.maxPages };
		let issues = [];
		let pulls = [];
		let recentPulls = [];

		if (config.include.issues) {
			const result = await fetchCollection({
				...common,
				path: repositoryPath(config, "/issues"),
				params: { state: "all", since, per_page: config.perPage, sort: "updated", direction: "desc" }
			});
			collections.push(result);
			issues = result.items.filter((item) => item && item.pull_request === undefined);
			for (const issue of issues) events.push(issueEvent(config, issue, now()));
		}

		if (config.include.pulls) {
			const result = await fetchCollection({
				...common,
				path: repositoryPath(config, "/pulls"),
				params: { state: "all", per_page: config.perPage, sort: "updated", direction: "desc" }
			});
			collections.push(result);
			recentPulls = result.items.filter((item) => item);
			pulls = recentPulls.filter((item) => !since || Date.parse(item.updated_at || item.created_at) > Date.parse(since));
			for (const pull of pulls) events.push(pullEvent(config, pull, now()));
		}

		if (config.include.comments) {
			for (const issue of issues) {
				const result = await fetchCollection({
					...common,
					maxPages: config.maxCommentPages,
					path: repositoryPath(config, `/issues/${encodeURIComponent(issue.number)}/comments`),
					params: { since, per_page: config.perPage, sort: "updated", direction: "desc" }
				});
				collections.push(result);
				for (const comment of result.items) events.push(commentEvent(config, comment, issue, "github.issue_comment", now()));
			}
			for (const pull of recentPulls) {
				const result = await fetchCollection({
					...common,
					maxPages: config.maxCommentPages,
					path: repositoryPath(config, `/issues/${encodeURIComponent(pull.number)}/comments`),
					params: { since, per_page: config.perPage, sort: "updated", direction: "desc" }
				});
				collections.push(result);
				for (const comment of result.items) events.push(commentEvent(config, comment, pull, "github.issue_comment", now()));
				const reviewResult = await fetchCollection({
					...common,
					maxPages: config.maxCommentPages,
					path: repositoryPath(config, `/pulls/${encodeURIComponent(pull.number)}/comments`),
					params: { since, per_page: config.perPage, sort: "updated", direction: "desc" }
				});
				collections.push(reviewResult);
				for (const comment of reviewResult.items) events.push(commentEvent(config, comment, pull, "github.pull_review_comment", now()));
			}
		}

		const ciSignatures = previous.ci && typeof previous.ci === "object" && !Array.isArray(previous.ci) ? { ...previous.ci } : {};
		if (config.include.ci) {
			for (const pull of recentPulls.slice(0, config.maxCiPullRequests)) {
				const sha = pull.head && pull.head.sha;
				if (!sha) continue;
				const checkPayload = await requestReadOnlyJson(joinApiUrl(config.apiBaseUrl, repositoryPath(config, `/commits/${encodeURIComponent(sha)}/check-runs`)), {
					fetchImpl, headers, timeoutMs: config.timeoutMs, signal
				});
				const runs = checkPayload && Array.isArray(checkPayload.check_runs) ? checkPayload.check_runs : [];
				const checkSignature = JSON.stringify(runs.map((run) => [run.id, run.status, run.conclusion, run.started_at, run.completed_at]));
				if (ciSignatures[sha] !== checkSignature) {
					for (const run of runs) events.push(checkRunEvent(config, pull, run, now()));
					ciSignatures[sha] = checkSignature;
				}
				const statusPayload = await requestReadOnlyJson(joinApiUrl(config.apiBaseUrl, repositoryPath(config, `/commits/${encodeURIComponent(sha)}/status`)), {
					fetchImpl, headers, timeoutMs: config.timeoutMs, signal
				});
				const statuses = statusPayload && Array.isArray(statusPayload.statuses) ? statusPayload.statuses : [];
				const statusSignature = JSON.stringify(statuses.map((status) => [status.id, status.state, status.updated_at]));
				const statusKey = `${sha}:status`;
				if (ciSignatures[statusKey] !== statusSignature) {
					for (const status of statuses) events.push(statusEvent(config, pull, status, now()));
					ciSignatures[statusKey] = statusSignature;
				}
			}
		}

		if (config.include.workflowRuns) {
			const payload = await requestReadOnlyJson(joinApiUrl(config.apiBaseUrl, repositoryPath(config, "/actions/runs")), {
				fetchImpl, headers, timeoutMs: config.timeoutMs, signal
			});
			const runs = payload && Array.isArray(payload.workflow_runs) ? payload.workflow_runs : [];
			const filtered = runs.filter((run) => !since || Date.parse(run.updated_at || run.created_at) > Date.parse(since));
			for (const run of filtered) events.push(workflowRunEvent(config, run, now()));
			const times = runs.map((run) => Date.parse(run.updated_at || run.created_at)).filter(Number.isFinite);
			collections.push({ items: runs, minUpdated: times.length ? Math.min(...times) : null, maxUpdated: times.length ? Math.max(...times) : null, truncated: false });
		}

		const updatedAfter = mergeUpdatedCursor(since, collections);
		const trimmedCi = Object.fromEntries(Object.entries(ciSignatures).slice(-MAX_CI_SIGNATURES));
		return {
			events,
			cursor: { version: 1, updatedAfter, ci: trimmedCi }
		};
	}

	return { id: config.id, kind: "github", readOnly: true, poll, config: Object.freeze({ ...config, include: Object.freeze(config.include) }) };
}

export { normalizeGithubConfig };
