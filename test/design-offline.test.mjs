// A directory install may contain only the shipped plugin files.
import test from "node:test";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("画板在没有 node_modules 的插件目录里能编译、定位、改类名并生成预览样式", () => {
	const dir = mkdtempSync(join(tmpdir(), "whales-design-offline-"));
	try {
		cpSync(new URL("../package.json", import.meta.url), join(dir, "package.json"));
		cpSync(new URL("../lib/design", import.meta.url), join(dir, "design"), { recursive: true });
		execFileSync(process.execPath, ["--no-global-search-paths", "--input-type=module", "-"], {
			cwd: dir,
			input: `
				import assert from "node:assert/strict";
				import { compileDesignSource } from "./design/compile.js";
				import { replaceClassName } from "./design/edit.js";
				import { designUtilityCss } from "./design/utility-css.js";
				const source = 'export default function Board({title}: {title: string}) { return <main className="p-4">{title}</main> }';
				const result = compileDesignSource(source);
				assert.equal(result.ok, true, JSON.stringify(result.errors));
				assert.match(result.code, /exports.default/);
				assert.equal(result.jsxTable[0].tag, "main");
				const edit = replaceClassName(source, result.jsxTable[0].wsrc, "p-4", "p-6");
				assert.equal(edit.ok, true);
				assert.match(await designUtilityCss(compileDesignSource(edit.source).code, "shadcn"), /padding: 1.5rem/);
			`
		});
	} finally { rmSync(dir, { recursive: true, force: true }); }
});
