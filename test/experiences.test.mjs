import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
	EXPERIENCE_ERROR_CODES,
	EXPERIENCE_LIMITS,
	EXPERIENCE_TRUST_LEVELS,
	applyExperienceUpdate,
	canReadExperience,
	cleanExperienceInput,
	createExperienceStore,
	disableExperienceRecord,
	experienceProjectDir,
	experienceStorePath,
	isSafeExperienceProjectId,
	newExperienceRecord,
	normalizeExperienceRecord,
	validateExperienceInput,
	validateExperiencePatch
} from "../lib/experiences.js";

async function withRoot(run) {
	const root = mkdtempSync(join(tmpdir(), "aw-experiences-"));
	try {
		return await run(root);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
}

function allowStore(root, overrides) {
	let clock = 1000;
	let sequence = 0;
	return createExperienceStore(Object.assign({
		root: root,
		canAccessProject: () => true,
		isProjectMain: () => true,
		now: () => clock++,
		id: () => "exp-" + (++sequence)
	}, overrides || {}));
}

function validRaw(overrides) {
	return Object.assign({
		experienceId: "exp-1",
		projectId: "p1",
		trigger: "导入失败",
		action: "先检查表头映射",
		condition: "xlsx 文件",
		trust_level: "medium",
		scope: "project",
		status: "active",
		createdBy: "main",
		updatedBy: "main",
		createdAt: 10,
		updatedAt: 20,
		disabledAt: null,
		disabledReason: "",
		revision: 1
	}, overrides || {});
}

test("路径：projectId 白名单拒绝穿越 / 分隔符 / 设备名，合法路径仍在项目目录下", async () => withRoot((root) => {
	for (const good of ["p1", "project-1", "A_B", "123", "a".repeat(64)]) {
		assert.equal(isSafeExperienceProjectId(good), true, good);
	}
	for (const bad of ["../x", "a/b", "a\\b", ".", "..", "", "CON", "nul", "COM1", "with space", "a".repeat(65), null, 5]) {
		assert.equal(isSafeExperienceProjectId(bad), false, String(bad));
	}
	const expectedDir = join(resolve(root), "experiences", "p1");
	assert.equal(experienceProjectDir(root, "p1"), expectedDir);
	assert.equal(experienceStorePath(root, "p1"), join(expectedDir, "experiences.json"));
	assert.throws(() => experienceProjectDir(root, "../escape"), (error) => error.code === EXPERIENCE_ERROR_CODES.invalidProject);
	assert.throws(() => experienceStorePath(root, "a/b"), (error) => error.code === EXPERIENCE_ERROR_CODES.invalidProject);
}));

test("validate：创建必填 / 长度 / trust_level / scope 词表；partial 只返回显式字段", () => {
	const created = validateExperienceInput({
		trigger: "  导入失败  ",
		action: "  先检查表头映射  ",
		condition: "  xlsx 文件  ",
		trust_level: " HIGH ",
		scope: " Requirement "
	});
	assert.deepEqual(created, {
		value: {
			trigger: "导入失败",
			action: "先检查表头映射",
			condition: "xlsx 文件",
			trust_level: "high",
			scope: "requirement"
		}
	});
	assert.deepEqual(cleanExperienceInput({ trigger: "t", action: "a" }), {
		value: { trigger: "t", action: "a", condition: "", trust_level: "low", scope: "project" }
	});
	assert.deepEqual(validateExperiencePatch({ action: "  new action  " }), { value: { action: "new action" } });
	assert.deepEqual(validateExperiencePatch({}), { value: {} });
	assert.match(validateExperienceInput({ action: "a" }).error, /trigger/);
	assert.match(validateExperienceInput({ trigger: "t" }).error, /action/);
	assert.match(validateExperienceInput({ trigger: " ", action: "a" }).error, /trigger/);
	assert.match(validateExperienceInput({ trigger: "t", action: "a", trust_level: "trusted" }).error, /trust_level/);
	assert.match(validateExperienceInput({ trigger: "t", action: "a", scope: "global" }).error, /global memory/);
	assert.match(validateExperienceInput({ trigger: "t", action: "a", scope: { kind: "task" } }).error, /scope.id/);
	assert.deepEqual(
		validateExperienceInput({ trigger: "t", action: "a", scope: { kind: "task", id: " task-1 " } }).value.scope,
		{ kind: "task", id: "task-1" }
	);
	assert.match(validateExperienceInput({ trigger: "x".repeat(EXPERIENCE_LIMITS.trigger + 1), action: "a" }).error, /exceeds/);
});

test("normalize：核心字段缺失或项目不符丢弃；非核心坏字段回安全默认", () => {
	assert.equal(normalizeExperienceRecord(null), undefined);
	assert.equal(normalizeExperienceRecord({ experienceId: "exp-1" }), undefined);
	assert.equal(normalizeExperienceRecord(validRaw({ projectId: "p2" }), { projectId: "p1" }), undefined);
	assert.equal(normalizeExperienceRecord(validRaw({ experienceId: "../bad" }), { projectId: "p1" }), undefined);

	const dirty = normalizeExperienceRecord(validRaw({
		trigger: "  t  ",
		action: "  a  ",
		condition: 5,
		trust_level: "awesome",
		scope: "global",
		status: "unknown",
		createdAt: "bad",
		updatedAt: Number.NaN,
		revision: 0,
		disabledAt: "bad"
	}), { projectId: "p1" });
	assert.equal(dirty.trigger, "t");
	assert.equal(dirty.action, "a");
	assert.equal(dirty.condition, "");
	assert.equal(dirty.trust_level, "low");
	assert.equal(dirty.scope, "project");
	assert.equal(dirty.status, "disabled", "未知状态不能变成 active");
	assert.equal(dirty.createdAt, 0);
	assert.equal(dirty.updatedAt, 0);
	assert.equal(dirty.revision, 1);
	assert.equal(dirty.disabledAt, null);
});

test("纯函数：更新不修改入参并 bump revision；禁用幂等", () => {
	const record = newExperienceRecord({
		experienceId: "exp-1",
		projectId: "p1",
		input: { trigger: "t", action: "a", condition: "", trust_level: "low", scope: "project" },
		sessionId: "alice",
		now: 100
	});
	const before = JSON.stringify(record);
	const updated = applyExperienceUpdate(record, { action: "b" }, { now: 200, sessionId: "alice" });
	assert.equal(JSON.stringify(record), before);
	assert.equal(updated.experience.action, "b");
	assert.equal(updated.experience.revision, 2);
	assert.equal(updated.experience.updatedBy, "alice");
	assert.equal(updated.changed, true);

	const disabled = disableExperienceRecord(updated.experience, { now: 300, sessionId: "alice", reason: " 过期 " });
	assert.equal(disabled.experience.status, "disabled");
	assert.equal(disabled.experience.disabledReason, "过期");
	assert.equal(disabled.experience.revision, 3);
	const again = disableExperienceRecord(disabled.experience, { now: 400, sessionId: "alice" });
	assert.equal(again.changed, false);
	assert.equal(again.experience.revision, 3);
});

test("CRUD：create / list / read / update / disable，持久化且不产生全局经验文件", async () => withRoot(async (root) => {
	const store = allowStore(root);
	const created = await store.create({
		projectId: "p1",
		sessionId: "main",
		trigger: "导入失败",
		action: "先检查表头映射",
		condition: "xlsx 文件",
		trust_level: "medium",
		scope: "project"
	});
	assert.equal(created.experienceId, "exp-1");
	assert.equal(created.status, "active");
	assert.equal(created.revision, 1);
	assert.equal(existsSync(store.storePath("p1")), true);
	assert.equal(existsSync(join(root, "experiences.json")), false, "不能写第二套全局记忆");
	assert.deepEqual(readdirSync(join(root, "experiences")), ["p1"]);

	const reopened = allowStore(root);
	assert.deepEqual(await reopened.list({ projectId: "p1", sessionId: "main" }), [created]);
	assert.deepEqual(await reopened.read({ projectId: "p1", sessionId: "main", experienceId: created.experienceId }), created);

	const updated = await reopened.update({
		projectId: "p1",
		sessionId: "main",
		experienceId: created.experienceId,
		patch: { action: "先检查表头映射，再检查字段类型", trust_level: "high" }
	});
	assert.equal(updated.action, "先检查表头映射，再检查字段类型");
	assert.equal(updated.trust_level, "high");
	assert.equal(updated.revision, 2);

	const disabled = await reopened.disable({
		projectId: "p1",
		sessionId: "main",
		experienceId: created.experienceId,
		reason: "规则已过时"
	});
	assert.equal(disabled.status, "disabled");
	assert.equal(disabled.disabledReason, "规则已过时");
	assert.equal(disabled.revision, 3);
	assert.deepEqual(await reopened.list({ projectId: "p1", sessionId: "main" }), []);
	assert.equal((await reopened.list({ projectId: "p1", sessionId: "main", includeDisabled: true })).length, 1);
	assert.equal((await reopened.read({ projectId: "p1", sessionId: "main", experienceId: created.experienceId })).status, "disabled");

	const again = await reopened.disable({ projectId: "p1", sessionId: "main", experienceId: created.experienceId });
	assert.equal(again.revision, 3, "重复禁用幂等");
	assert.equal(await reopened.read({ projectId: "p1", sessionId: "main", experienceId: "missing" }), undefined);
	assert.equal(await reopened.update({ projectId: "p1", sessionId: "main", experienceId: "missing", action: "x" }), undefined);
}));

test("项目隔离：不同 projectId 的经验互不混入", async () => withRoot(async (root) => {
	const store = allowStore(root);
	await store.create({ projectId: "p1", sessionId: "main", trigger: "p1 trigger", action: "p1 action" });
	await store.create({ projectId: "p2", sessionId: "main", trigger: "p2 trigger", action: "p2 action" });
	assert.equal((await store.list({ projectId: "p1", sessionId: "main" })).length, 1);
	assert.equal((await store.list({ projectId: "p2", sessionId: "main" })).length, 1);
	assert.equal((await store.list({ projectId: "p1", sessionId: "main" }))[0].trigger, "p1 trigger");
	assert.equal((await store.list({ projectId: "p2", sessionId: "main" }))[0].trigger, "p2 trigger");
}));

test("权限：主会话读全项目；普通成员只读自己创建 / 更新的经验，且不能改别人的", async () => withRoot(async (root) => {
	const members = { p1: ["main", "alice", "bob"] };
	const store = createExperienceStore({
		root: root,
		canAccessProject: (projectId, sessionId) => Boolean(members[projectId] && members[projectId].includes(sessionId)),
		isProjectMain: (projectId, sessionId) => projectId === "p1" && sessionId === "main",
		now: () => 1000,
		id: (() => {
			let n = 0;
			return () => "exp-" + (++n);
		})()
	});
	const mainRecord = await store.create({ projectId: "p1", sessionId: "main", trigger: "main", action: "main action" });
	const aliceRecord = await store.create({ projectId: "p1", sessionId: "alice", trigger: "alice", action: "alice action" });
	await store.create({ projectId: "p1", sessionId: "bob", trigger: "bob", action: "bob action" });

	assert.equal((await store.list({ projectId: "p1", sessionId: "main" })).length, 3);
	assert.deepEqual((await store.list({ projectId: "p1", sessionId: "alice" })).map((row) => row.experienceId), [aliceRecord.experienceId]);
	assert.equal(await store.read({ projectId: "p1", sessionId: "alice", experienceId: mainRecord.experienceId }), undefined);
	assert.equal((await store.read({ projectId: "p1", sessionId: "main", experienceId: mainRecord.experienceId })).experienceId, mainRecord.experienceId);

	await assert.rejects(
		store.update({ projectId: "p1", sessionId: "alice", experienceId: mainRecord.experienceId, action: "hijack" }),
		(error) => error.code === EXPERIENCE_ERROR_CODES.forbidden
	);
	await assert.rejects(
		store.disable({ projectId: "p1", sessionId: "alice", experienceId: mainRecord.experienceId }),
		(error) => error.code === EXPERIENCE_ERROR_CODES.forbidden
	);
	const mainUpdated = await store.update({ projectId: "p1", sessionId: "main", experienceId: mainRecord.experienceId, action: "main updated" });
	assert.equal(mainUpdated.action, "main updated");
	const aliceUpdated = await store.update({ projectId: "p1", sessionId: "alice", experienceId: aliceRecord.experienceId, action: "alice updated" });
	assert.equal(aliceUpdated.updatedBy, "alice");

	await assert.rejects(
		store.list({ projectId: "p1", sessionId: "mallory" }),
		(error) => error.code === EXPERIENCE_ERROR_CODES.forbidden
	);
	await assert.rejects(
		store.list({ projectId: "p1" }),
		(error) => error.code === EXPERIENCE_ERROR_CODES.invalidInput
	);
	assert.equal(canReadExperience(mainRecord, "alice", false), false);
	assert.equal(canReadExperience(aliceRecord, "alice", false), true);
	assert.equal(canReadExperience(mainRecord, "alice", true), true);
}));

test("主会话识别：getProject 可用；两者都没有时安全降级为只看自己的", async () => withRoot(async (root) => {
	const withGetProject = createExperienceStore({
		root: root,
		canAccessProject: () => true,
		getProject: () => ({ mainSessionId: "main" }),
		now: () => 1,
		id: (() => { let n = 0; return () => "exp-" + (++n); })()
	});
	await withGetProject.create({ projectId: "p1", sessionId: "alice", trigger: "t", action: "a" });
	assert.equal((await withGetProject.list({ projectId: "p1", sessionId: "main" })).length, 1);

	const noMainInfo = createExperienceStore({
		root: root,
		canAccessProject: () => true,
		now: () => 1,
		id: (() => { let n = 0; return () => "exp-" + (++n); })()
	});
	assert.deepEqual(await noMainInfo.list({ projectId: "p1", sessionId: "main" }), []);
	assert.equal((await noMainInfo.list({ projectId: "p1", sessionId: "alice" })).length, 1);
}));

test("坏数据：坏 JSON 备份后只读降级，读空写拒，绝不覆盖原文件", async () => withRoot(async (root) => {
	const store = allowStore(root);
	await store.create({ projectId: "p1", sessionId: "main", trigger: "t", action: "a" });
	const file = store.storePath("p1");
	writeFileSync(file, "{ not json", "utf8");

	const reopened = allowStore(root);
	assert.deepEqual(await reopened.list({ projectId: "p1", sessionId: "main" }), []);
	assert.equal(await reopened.read({ projectId: "p1", sessionId: "main", experienceId: "exp-1" }), undefined);
	await assert.rejects(
		reopened.create({ projectId: "p1", sessionId: "main", trigger: "t2", action: "a2" }),
		(error) => error.code === EXPERIENCE_ERROR_CODES.readonly
	);
	assert.equal(existsSync(file), false, "坏文件已被备份，不再占着原路径");
	const backups = readdirSync(join(root, "experiences", "p1")).filter((name) => name.indexOf("experiences.json.corrupt-") === 0);
	assert.equal(backups.length, 1);
	assert.equal(readFileSync(join(root, "experiences", "p1", backups[0]), "utf8"), "{ not json");
}));

test("坏数据：单条坏记录跳过；顶层结构错 / projectId 不符进入只读降级", async () => withRoot(async (root) => {
	const store = allowStore(root);
	const file = store.storePath("p1");
	const dir = join(root, "experiences", "p1");
	await import("node:fs").then(({ mkdirSync }) => mkdirSync(dir, { recursive: true }));
	writeFileSync(file, JSON.stringify({
		version: 1,
		projectId: "p1",
		experiences: [null, { experienceId: "bad" }, validRaw(), validRaw({ experienceId: "exp-2", projectId: "p2" })]
	}), "utf8");
	assert.deepEqual((await store.list({ projectId: "p1", sessionId: "main" })).map((row) => row.experienceId), ["exp-1"]);

	writeFileSync(file, JSON.stringify({ version: 1, projectId: "p2", experiences: [validRaw()] }), "utf8");
	const mismatch = allowStore(root);
	assert.deepEqual(await mismatch.list({ projectId: "p1", sessionId: "main" }), []);
	await assert.rejects(
		mismatch.create({ projectId: "p1", sessionId: "main", trigger: "t", action: "a" }),
		(error) => error.code === EXPERIENCE_ERROR_CODES.readonly
	);

	const wrongShape = allowStore(root);
	writeFileSync(file, JSON.stringify({ hello: "world" }), "utf8");
	assert.deepEqual(await wrongShape.list({ projectId: "p1", sessionId: "main" }), []);
}));

test("并发：同一项目并行 create 串行读改写，不丢记录", async () => withRoot(async (root) => {
	let n = 0;
	const store = createExperienceStore({
		root: root,
		canAccessProject: () => true,
		isProjectMain: () => true,
		now: () => 1000,
		id: () => "exp-" + (++n)
	});
	await Promise.all(Array.from({ length: 20 }, (_, index) => store.create({
		projectId: "p1",
		sessionId: "main",
		trigger: "trigger-" + index,
		action: "action-" + index
	})));
	const rows = await store.list({ projectId: "p1", sessionId: "main", limit: 100 });
	assert.equal(rows.length, 20);
	const disk = JSON.parse(readFileSync(store.storePath("p1"), "utf8"));
	assert.equal(disk.experiences.length, 20);
	assert.equal(new Set(rows.map((row) => row.experienceId)).size, 20);
}));

test("list 过滤：scope / query / status / limit 生效", async () => withRoot(async (root) => {
	const store = allowStore(root);
	await store.create({ projectId: "p1", sessionId: "main", trigger: "导入 xlsx 失败", action: "检查表头", scope: "project" });
	await store.create({ projectId: "p1", sessionId: "main", trigger: "导入 csv 失败", action: "检查编码", scope: { kind: "task", id: "task-1" } });
	await store.create({ projectId: "p1", sessionId: "main", trigger: "其它", action: "忽略", scope: "project" });
	assert.equal((await store.list({ projectId: "p1", sessionId: "main", scope: "project" })).length, 2);
	assert.equal((await store.list({ projectId: "p1", sessionId: "main", scope: { kind: "task", id: "task-1" } })).length, 1);
	assert.equal((await store.list({ projectId: "p1", sessionId: "main", query: "表头" })).length, 1);
	assert.equal((await store.list({ projectId: "p1", sessionId: "main", limit: 1 })).length, 1);
	await assert.rejects(store.list({ projectId: "p1", sessionId: "main", status: "unknown" }), /status/);
}));

test("配置：缺少项目权限校验时 fail closed", async () => withRoot((root) => {
	assert.throws(
		() => createExperienceStore({ root: root }),
		(error) => error.code === EXPERIENCE_ERROR_CODES.config && /canAccessProject/.test(error.message)
	);
	assert.deepEqual(EXPERIENCE_TRUST_LEVELS, ["low", "medium", "high"]);
}));
