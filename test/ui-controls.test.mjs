import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const buildRequire = createRequire(new URL("../tools/flow-chunk/package.json", import.meta.url));
const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("共享控件随离线包交付并按宿主协议注册", () => {
	const pkg = JSON.parse(read("package.json"));
	assert.ok(pkg.files.includes("lib/client.ui.js"));
	assert.ok(pkg.files.includes("lib/LICENSE-ui"));
	let entry;
	new Function("window", read("lib/client.ui.js"))({ __ModuleLoader__: { load: e => { entry = e; } } });
	assert.equal(entry.id, pkg.name);
	assert.equal(entry.chunk, "client.ui.js");
	assert.equal(typeof entry.factory, "function");
});

test("共享控件通过宿主 React 渲染选项、普通按钮和独立操作菜单", t => {
	try { buildRequire.resolve("react-dom/server"); } catch { return t.skip("需要 tools/flow-chunk 的构建依赖"); }
	const React = buildRequire("react");
	const { renderToStaticMarkup } = buildRequire("react-dom/server");
	let entry;
	new Function("window", read("lib/client.ui.js"))({ __ModuleLoader__: { load: e => { entry = e; } } });
	const ui = entry.factory(buildRequire);
	const h = React.createElement;
	for (const [element, slot, value] of [
		[h(ui.Button, { disabled: true }, "保存"), "button", "disabled"],
		[h(ui.Choice, { "aria-pressed": true }, "选项"), "toggle", 'aria-pressed="true"'],
		[h(ui.Select, { value: "b" }, h("option", { value: "a" }, "第一版"), h("option", { value: "b" }, "第二版")), "select-trigger", "第二版"],
		[h(ui.ActionMenu, { label: "导出", options: [["md", "Markdown"]] }), "dropdown-menu-trigger", 'aria-haspopup="menu"']
	]) {
		const html = renderToStaticMarkup(element);
		assert.ok(html.includes('data-slot="' + slot + '"'), slot);
		assert.ok(html.includes(value), value);
	}
});
