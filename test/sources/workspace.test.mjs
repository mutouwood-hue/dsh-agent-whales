import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, unlink, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
	SOURCE_ERROR_CODES,
	createWorkspacePolicy,
	createWorkspaceSource,
	isExcludedWorkspacePath,
	isWorkspacePathInside,
	normalizeWorkspacePath,
	resolveWorkspaceRoots,
	workspacePathsEqual
} from "../../lib/sources/index.js";

const WINDOWS = { platform: "win32", cwd: "D:\\work", homeDir: "C:\\Users\\tester" };

test("自动 roots bug 回归：roots 缺失或空数组必须 fail-fast，不能回退 cwd", () => {
	assert.throws(() => resolveWorkspaceRoots({}, { cwd: "/tmp/project" }), (error) => error.code === SOURCE_ERROR_CODES.CONFIG_INVALID && error.field === "roots");
	assert.throws(() => createWorkspaceSource({ roots: [] }, { cwd: "/tmp/project" }), /explicit non-empty roots/);
	const roots = resolveWorkspaceRoots({ roots: ["./repo"] }, { cwd: "/tmp/project", platform: "linux", homeDir: "/home/tester" });
	assert.deepEqual(roots, ["/tmp/project/repo"]);
});

test("Windows 路径归一化、大小写去重与 containment", () => {
	const normalized = normalizeWorkspacePath("C:\\Work\\Repo\\..\\Repo", WINDOWS);
	assert.equal(normalized, "C:\\Work\\Repo");
	const roots = resolveWorkspaceRoots({ roots: ["C:\\Work\\Repo", "c:/work/repo/"] }, WINDOWS);
	assert.deepEqual(roots, ["C:\\Work\\Repo"]);
	assert.equal(workspacePathsEqual("C:\\Work\\Repo", "c:/work/repo", WINDOWS), true);
	assert.equal(isWorkspacePathInside("C:\\Work", "c:\\work\\repo\\file.txt", WINDOWS), true);
	assert.equal(isWorkspacePathInside("C:\\Work", "C:\\Workbench", WINDOWS), false);
});

test("排除规则覆盖 .dsh-superagent / .tower / DSH_HOME / stateDir，Windows 分隔符也生效", () => {
	const policy = createWorkspacePolicy({
		roots: ["C:\\Work\\Repo"],
		dshHome: "C:\\Work\\Repo\\.dev\\home",
		stateDir: "C:\\Work\\Repo\\.dev\\state"
	}, WINDOWS);
	assert.equal(isExcludedWorkspacePath("C:\\Work\\Repo\\.dsh-superagent\\x", policy), true);
	assert.equal(isExcludedWorkspacePath("C:/Work/Repo/.tower/x", policy), true);
	assert.equal(isExcludedWorkspacePath("C:\\Work\\Repo\\.dev\\home\\projects.json", policy), true);
	assert.equal(isExcludedWorkspacePath("C:\\Work\\Repo\\.dev\\state\\cache", policy), true);
	assert.equal(isExcludedWorkspacePath("C:\\Work\\Repo\\src\\index.js", policy), false);
	const relativePolicy = createWorkspacePolicy({ roots: ["/work/repo"], dshHome: "/work/repo/.dsh" }, { platform: "linux", cwd: "/", homeDir: "/home/tester" });
	assert.equal(isExcludedWorkspacePath(".dsh-superagent\\x", relativePolicy), true);
	assert.equal(isExcludedWorkspacePath("src/index.js", relativePolicy), false);
});

test("文件 poll：首次建立基线，新增/变更/删除产出候选，排除目录永不产出", async () => {
	const temp = await mkdtemp(join(tmpdir(), "whales-source-"));
	try {
		const root = join(temp, "repo");
		const dshHome = join(root, ".dev", "home");
		const stateDir = join(root, ".dev", "state");
		await mkdir(join(root, ".dsh-superagent"), { recursive: true });
		await mkdir(join(root, ".tower"), { recursive: true });
		await mkdir(dshHome, { recursive: true });
		await mkdir(stateDir, { recursive: true });
		await mkdir(join(root, "src"), { recursive: true });
		await writeFile(join(root, "src", "visible.txt"), "one");
		await writeFile(join(root, ".dsh-superagent", "hidden.txt"), "hidden");
		await writeFile(join(root, ".tower", "hidden.txt"), "hidden");
		await writeFile(join(dshHome, "projects.json"), "{}");
		await writeFile(join(stateDir, "cache.json"), "{}");
		const source = createWorkspaceSource({ roots: [root], dshHome, stateDir, debounceMs: 0 }, { platform: "linux", cwd: temp, homeDir: temp });
		const baseline = await source.poll();
		assert.deepEqual(baseline.events, []);

		await writeFile(join(root, ".dsh-superagent", "hidden.txt"), "changed");
		await writeFile(join(root, ".tower", "hidden.txt"), "changed");
		await writeFile(join(dshHome, "projects.json"), '{"changed":true}');
		await writeFile(join(stateDir, "cache.json"), '{"changed":true}');
		assert.deepEqual((await source.poll()).events, []);

		await writeFile(join(root, "src", "new.txt"), "new");
		const created = await source.poll();
		assert.equal(created.events.length, 1);
		assert.equal(created.events[0].kind, "workspace.file.created");
		assert.equal(created.events[0].intent.autoCreate, false);
		assert.equal(created.events[0].resource.id, "src/new.txt");

		await writeFile(join(root, "src", "new.txt"), "changed");
		const changed = await source.poll();
		assert.equal(changed.events.length, 1);
		assert.equal(changed.events[0].kind, "workspace.file.changed");

		await unlink(join(root, "src", "new.txt"));
		const deleted = await source.poll();
		assert.equal(deleted.events.length, 1);
		assert.equal(deleted.events[0].kind, "workspace.file.deleted");
	} finally {
		await rm(temp, { recursive: true, force: true });
	}
});

test("start 只监听显式 roots，排除目录不会创建 watcher，stop 释放全部 watcher", async () => {
	const temp = await mkdtemp(join(tmpdir(), "whales-watch-"));
	const watched = [];
	const listeners = new Map();
	let closed = 0;
	try {
		const root = join(temp, "repo");
		await mkdir(join(root, "src"), { recursive: true });
		await mkdir(join(root, ".tower"), { recursive: true });
		await writeFile(join(root, "src", "a.txt"), "a");
		const source = createWorkspaceSource({ roots: [root], debounceMs: 0 }, {
			platform: "linux",
			cwd: temp,
			homeDir: temp,
			watcherImpl(directory, _options, listener) {
				watched.push(directory);
				listeners.set(directory, listener);
				return { close() { closed += 1; }, on() {} };
			}
		});
		const emitted = [];
		await source.start({ emit: (event) => emitted.push(event), reportError: () => {} });
		assert.equal(watched.includes(root), true);
		assert.equal(watched.includes(join(root, "src")), true);
		assert.equal(watched.includes(join(root, ".tower")), false);
		await writeFile(join(root, "src", "a.txt"), "changed");
		listeners.get(join(root, "src"))("change", "a.txt");
		await new Promise((resolve) => setTimeout(resolve, 40));
		assert.equal(emitted.length, 1);
		assert.equal(emitted[0].kind, "workspace.file.changed");
		await source.stop();
		assert.equal(closed, watched.length);
	} finally {
		await rm(temp, { recursive: true, force: true });
	}
});
