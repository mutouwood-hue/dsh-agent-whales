import { test } from "node:test";
import assert from "node:assert/strict";

import {
	SOURCE_ERROR_CODES,
	createGithubSource,
	createLarkSource,
	createMspSource,
	createSourceRuntime
} from "../../lib/sources/index.js";

const NOW = Date.parse("2026-11-25T10:00:00.000Z");

function jsonResponse(payload, status = 200) {
	return new Response(JSON.stringify(payload), { status, headers: { "content-type": "application/json" } });
}

function requestUrl(input) {
	return new URL(typeof input === "string" ? input : input.url);
}

test("GitHub：Issue/PR/评论/CI 全部只读，认证来自 env，Runtime 去重且推进游标", async () => {
	const calls = [];
	const issue = {
		number: 1, title: "Bug", body: "details", state: "open", updated_at: "2026-11-25T09:00:00.000Z",
		html_url: "https://github.com/o/r/issues/1", user: { id: 1, login: "alice" }, labels: [{ name: "bug" }]
	};
	const pull = {
		number: 1, title: "Fix", body: "pr body", state: "open", draft: false, updated_at: "2026-11-25T09:10:00.000Z",
		html_url: "https://github.com/o/r/pull/1", user: { id: 2, login: "bob" },
		head: { ref: "fix", sha: "sha-1" }, base: { ref: "main" }
	};
	const comment = { id: 10, body: "comment", updated_at: "2026-11-25T09:20:00.000Z", html_url: "https://github.com/o/r/issues/1#issuecomment-10", user: { id: 3, login: "carol" } };
	const review = { id: 11, body: "review", path: "a.js", line: 2, updated_at: "2026-11-25T09:21:00.000Z", html_url: "https://github.com/o/r/pull/1#discussion_r11", user: { id: 3, login: "carol" } };
	const check = { id: 20, name: "test", status: "completed", conclusion: "failure", started_at: "2026-11-25T09:30:00.000Z", completed_at: "2026-11-25T09:31:00.000Z", head_sha: "sha-1", html_url: "https://github.com/o/r/runs/20", app: { id: 4, slug: "ci" } };
	const status = { id: 21, context: "lint", state: "success", description: "ok", updated_at: "2026-11-25T09:32:00.000Z", target_url: "https://github.com/o/r/status/21" };
	const workflow = { id: 22, name: "CI", status: "completed", conclusion: "failure", updated_at: "2026-11-25T09:33:00.000Z", html_url: "https://github.com/o/r/actions/runs/22", head_branch: "fix", head_sha: "sha-1", event: "push", actor: { id: 2, login: "bob" } };

	const fetchImpl = async (input, options) => {
		const url = requestUrl(input);
		calls.push({ url, method: options.method, headers: options.headers });
		if (url.pathname === "/repos/o/r/issues") return jsonResponse([issue]);
		if (url.pathname === "/repos/o/r/pulls") return jsonResponse([pull]);
		if (url.pathname === "/repos/o/r/issues/1/comments") return jsonResponse([comment]);
		if (url.pathname === "/repos/o/r/pulls/1/comments") return jsonResponse([review]);
		if (url.pathname === "/repos/o/r/commits/sha-1/check-runs") return jsonResponse({ check_runs: [check] });
		if (url.pathname === "/repos/o/r/commits/sha-1/status") return jsonResponse({ statuses: [status] });
		if (url.pathname === "/repos/o/r/actions/runs") return jsonResponse({ workflow_runs: [workflow] });
		throw new Error("unexpected route " + url.pathname);
	};
	const source = createGithubSource({ owner: "o", repo: "r", perPage: 50 }, { env: { GITHUB_TOKEN: "test-token" }, fetchImpl, now: () => NOW });
	const delivered = [];
	const runtime = createSourceRuntime(source, { onEvent: (event) => delivered.push(event), now: () => NOW });
	const first = await runtime.poll();
	assert.equal(first.events.length, 7);
	const kinds = new Set(first.events.map((event) => event.kind));
	for (const kind of ["github.issue", "github.pull_request", "github.issue_comment", "github.pull_review_comment", "github.ci.check_run", "github.ci.commit_status", "github.ci.workflow_run"]) {
		assert.equal(kinds.has(kind), true, kind);
	}
	assert.equal(first.cursor.updatedAfter, "2026-11-25T09:33:00.000Z");
	assert.equal(first.events.every((event) => event.intent.autoCreate === false), true);
	assert.equal(calls.every((call) => call.method === "GET"), true);
	assert.equal(calls.every((call) => call.headers.authorization === "Bearer test-token"), true);

	const second = await runtime.poll();
	assert.equal(second.events.length, 0);
	assert.equal(second.duplicates, 4);
	assert.equal(delivered.length, first.events.length);
});

test("GitHub 分页达到上限时游标停在已取到的最旧时间，避免跳过未取页面", async () => {
	const fetchImpl = async (input) => {
		const url = requestUrl(input);
		assert.equal(url.searchParams.get("page"), "1");
		return jsonResponse([{ number: 1, title: "one", updated_at: "2026-11-25T09:00:00.000Z", created_at: "2026-11-25T08:00:00.000Z" }]);
	};
	const source = createGithubSource({ owner: "o", repo: "r", perPage: 1, maxPages: 1, include: { pulls: false, comments: false, ci: false, workflowRuns: false } }, { fetchImpl, now: () => NOW });
	const result = await source.poll();
	assert.equal(result.events.length, 1);
	assert.equal(result.cursor.updatedAfter, "2026-11-25T09:00:00.000Z");
});

test("MSP：GET 分页、cursor 透传、API key 头与候选推荐", async () => {
	const calls = [];
	const fetchImpl = async (input, options) => {
		const url = requestUrl(input);
		calls.push({ url, method: options.method, headers: options.headers });
		if (url.searchParams.get("page") === "1") return jsonResponse({ items: [{ id: "m1", title: "修复告警", description: "details", priority: "high", updatedAt: "2026-11-25T09:00:00.000Z" }], nextCursor: "c2" });
		return jsonResponse({ items: [{ id: "m2", title: "检查容量", priority: "medium", updatedAt: "2026-11-25T09:05:00.000Z" }] });
	};
	const source = createMspSource({ baseUrl: "https://msp.example.test", authStyle: "api-key", pageSize: 1 }, {
		env: { MSP_API_KEY: "msp-secret" }, fetchImpl, now: () => NOW
	});
	const result = await source.poll();
	assert.equal(result.events.length, 2);
	assert.equal(result.events[0].kind, "msp.recommendation");
	assert.equal(result.events[0].recommendation.priority, "high");
	assert.equal(result.cursor.updatedAfter, "2026-11-25T09:05:00.000Z");
	assert.equal(calls[1].url.searchParams.get("cursor"), "c2");
	assert.equal(calls.every((call) => call.method === "GET"), true);
	assert.equal(calls.every((call) => call.headers["x-api-key"] === "msp-secret"), true);
});

test("MSP 缺少凭据时 fail-fast，不发起网络请求", async () => {
	let called = false;
	const source = createMspSource({ baseUrl: "https://msp.example.test" }, { env: {}, fetchImpl: async () => { called = true; } });
	await assert.rejects(source.poll(), (error) => error.code === SOURCE_ERROR_CODES.CREDENTIALS_MISSING);
	assert.equal(called, false);
});

test("飞书：settings 读取 app 凭据，唯一 POST 换 token，其余 GET，token 缓存复用", async () => {
	const calls = [];
	const fetchImpl = async (input, options) => {
		const url = requestUrl(input);
		calls.push({ url, method: options.method, headers: options.headers, body: options.body });
		if (url.pathname === "/open-apis/auth/v3/tenant_access_token/internal") return jsonResponse({ code: 0, tenant_access_token: "tenant-token", expire: 7200 });
		if (url.pathname === "/open-apis/im/v1/chats") return jsonResponse({ code: 0, data: { items: [{ chat_id: "chat-1" }], has_more: false } });
		if (url.pathname === "/open-apis/im/v1/messages") return jsonResponse({ code: 0, data: { items: [{ message_id: "msg-1", chat_id: "chat-1", msg_type: "text", create_time: String(Date.parse("2026-11-25T09:00:00.000Z")), body: { content: JSON.stringify({ text: "请排查这个问题" }) }, sender: { id: "u1", sender_type: "user" } }], has_more: false } });
		throw new Error("unexpected route " + url.pathname);
	};
	const source = createLarkSource({}, {
		settings: { sources: { lark: { appId: "app-id", appSecret: "app-secret" } } },
		fetchImpl,
		now: () => NOW
	});
	const first = await source.poll();
	assert.equal(first.events.length, 1);
	assert.equal(first.events[0].kind, "lark.message");
	assert.equal(first.events[0].summary, "请排查这个问题");
	assert.equal(calls.filter((call) => call.method === "POST").length, 1);
	assert.equal(calls.filter((call) => call.method === "GET").length, 2);
	assert.equal(calls[0].body.includes("app-secret"), true);
	assert.equal(calls.slice(1).every((call) => call.headers.authorization === "Bearer tenant-token"), true);
	await source.poll();
	assert.equal(calls.filter((call) => call.method === "POST").length, 1);
});

test("飞书可直接使用 settings 中的 tenant token，不请求认证端点", async () => {
	const methods = [];
	const source = createLarkSource({ chatIds: ["chat-1"] }, {
		settings: { sources: { lark: { tenantAccessToken: "direct-token" } } },
		fetchImpl: async (_input, options) => {
			methods.push(options.method);
			return jsonResponse({ code: 0, data: { items: [], has_more: false } });
		},
		now: () => NOW
	});
	const result = await source.poll();
	assert.deepEqual(result.events, []);
	assert.deepEqual(methods, ["GET"]);
});
