import { test } from "node:test";
import assert from "node:assert/strict";

import {
	CANDIDATE_INTENT,
	CursorStore,
	EventDeduplicator,
	HealthTracker,
	SOURCE_ERROR_CODES,
	SourceError,
	createCandidateEvent,
	createCredentialResolver,
	createSourceManager,
	createSourceRuntime,
	normalizeSourceEvent,
	requestReadOnlyJson,
	sanitizeSourceText
} from "../../lib/sources/index.js";

const NOW = Date.parse("2026-11-25T10:00:00.000Z");

function sampleEvent(overrides = {}) {
	return createCandidateEvent({
		id: "event-1",
		sourceId: "fake",
		kind: "fake.change",
		title: "外部变化",
		summary: "只作为候选",
		recommendation: { title: "人工评估", description: "不要自动建任务" },
		now: NOW,
		...overrides
	});
}

test("candidate 事件固定只读意图，不携带 taskId / owner / status", () => {
	const event = sampleEvent();
	assert.deepEqual(event.intent, CANDIDATE_INTENT);
	assert.equal(event.intent.autoCreate, false);
	assert.equal(event.intent.requiresConfirmation, true);
	assert.equal("taskId" in event, false);
	assert.equal("owner" in event, false);
	assert.equal("status" in event, false);
	assert.equal(Object.isFrozen(event.intent), true);
	assert.equal(Object.isFrozen(event.recommendation), true);
});

test("Runtime 边界清洗会剥离误传的 task / autoCreate，并脱敏 metadata", () => {
	const event = normalizeSourceEvent({
		id: "event-2",
		sourceId: "fake",
		kind: "fake.change",
		title: "候选",
		taskId: "must-not-leak",
		autoCreate: true,
		metadata: { token: "ghp_secret", safe: "ok", nested: { password: "x", value: 1 } }
	}, { sourceId: "fake", now: NOW });
	assert.equal(event.intent.kind, "candidate");
	assert.equal(event.intent.autoCreate, false);
	assert.equal("taskId" in event, false);
	assert.deepEqual(event.metadata, { safe: "ok", nested: { value: 1 } });
});

test("去重：重复 claim 返回 false，TTL 到期后重新可 claim，容量有界", () => {
	let now = 1000;
	const dedupe = new EventDeduplicator({ ttlMs: 100, maxEntries: 2, now: () => now });
	assert.equal(dedupe.claim("a"), true);
	assert.equal(dedupe.claim("a"), false);
	now += 100;
	assert.equal(dedupe.claim("a"), true);
	assert.equal(dedupe.claim("b"), true);
	assert.equal(dedupe.claim("c"), true);
	assert.equal(dedupe.snapshot().length, 2);
	assert.equal(dedupe.claim("b"), false);
});

test("游标快照是可序列化副本，修改返回值不污染内部状态", () => {
	const cursors = new CursorStore();
	cursors.set("github", { updatedAfter: "2026-11-25T00:00:00.000Z" });
	const snapshot = cursors.snapshot();
	snapshot.github.updatedAfter = "changed";
	assert.equal(cursors.get("github").updatedAfter, "2026-11-25T00:00:00.000Z");
	const restored = new CursorStore(JSON.parse(JSON.stringify(snapshot)));
	assert.equal(restored.get("github").updatedAfter, "changed");
});

test("Runtime 轮询：去重、游标推进、健康度成功与恢复", async () => {
	const delivered = [];
	let calls = 0;
	const source = {
		id: "fake",
		kind: "fake",
		readOnly: true,
		async poll({ cursor }) {
			calls += 1;
			return { events: [sampleEvent()], cursor: { page: calls, previous: cursor } };
		}
	};
	const runtime = createSourceRuntime(source, { onEvent: (event) => delivered.push(event), now: () => NOW });
	const first = await runtime.poll();
	assert.equal(first.events.length, 1);
	assert.equal(first.duplicates, 0);
	assert.equal(first.cursor.page, 1);
	assert.equal(first.health.status, "healthy");
	const second = await runtime.poll();
	assert.equal(second.events.length, 0);
	assert.equal(second.duplicates, 1);
	assert.equal(second.cursor.page, 2);
	assert.equal(delivered.length, 1);
	assert.equal(second.health.polls, 2);
});

test("Runtime 连续失败进入 error，成功后恢复 healthy，错误不泄露凭据", async () => {
	let shouldFail = true;
	const source = {
		id: "fake",
		kind: "fake",
		readOnly: true,
		async poll() {
			if (shouldFail) throw new SourceError(SOURCE_ERROR_CODES.HTTP_ERROR, "failed Bearer super-secret");
			return { events: [], cursor: { ok: true } };
		}
	};
	const runtime = createSourceRuntime(source, { now: () => NOW });
	for (let index = 0; index < 3; index += 1) await assert.rejects(runtime.poll());
	assert.equal(runtime.health().status, "error");
	assert.equal(runtime.health().lastError.message.includes("super-secret"), false);
	shouldFail = false;
	await runtime.poll();
	assert.equal(runtime.health().status, "healthy");
	assert.equal(runtime.health().consecutiveFailures, 0);
});

test("SourceManager 只提供注册/轮询/快照，不提供建任务能力", async () => {
	const manager = createSourceManager({ now: () => NOW });
	manager.register({ id: "fake", kind: "fake", readOnly: true, poll: async () => [sampleEvent()] });
	const results = await manager.pollAll();
	assert.equal(results[0].events.length, 1);
	assert.equal("createTask" in manager, false);
	assert.equal("projects" in manager, false);
});

test("凭据只从 env / DSH settings 读取，settings 支持 get()", async () => {
	const resolver = createCredentialResolver({
		env: { GITHUB_TOKEN: "env-token" },
		settings: { get: (path) => path === "sources.msp.token" ? "settings-token" : undefined }
	});
	assert.deepEqual(await resolver.github(), { token: "env-token" });
	assert.deepEqual(await resolver.msp(), { token: "settings-token" });
	assert.deepEqual(await resolver.lark(), {});
});

test("HTTP 边界拒绝非 GET/HEAD 数据请求", async () => {
	await assert.rejects(requestReadOnlyJson("https://example.com/data", { method: "POST" }), (error) => error.code === SOURCE_ERROR_CODES.READ_ONLY_VIOLATION);
});

test("脱敏会覆盖 bearer、GitHub token 与 query token", () => {
	const safe = sanitizeSourceText("Authorization: Bearer abc123 ghp_xyz https://x.test/?access_token=secret");
	assert.equal(safe.includes("abc123"), false);
	assert.equal(safe.includes("ghp_xyz"), false);
	assert.equal(safe.includes("secret"), false);
});
