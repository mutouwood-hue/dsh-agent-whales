import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { clientPath, loadPlugin, walk } from "./harness.mjs";

test("对话文档预览不依赖视图 chunk，Mermaid 仍直接生成图表组件", () => {
	const { plugin } = loadPlugin({ requireAsync: async () => { throw new Error("document preview must not load client.view.js"); } });
	const api = plugin.__test;
	const outer = api.WbDocumentMarkdown({
		text: "# 合同层级\n\n```mermaid\nflowchart TD\nA --> B\n```",
		t: (key) => key
	});
	assert.equal(outer.props.children.props.className, "daw-md");
	const tree = outer.props.children;
	let diagrams = 0;
	let headings = 0;
	walk(tree, (node) => {
		if (node.type === api.WbMermaidDiagram) diagrams += 1;
		if (node.type === "h2") headings += 1;
	});
	assert.equal(headings, 1);
	assert.equal(diagrams, 1);
});

test("文档预览保留表格、列表与普通代码，未闭合 Mermaid 回退源码", () => {
	const api = loadPlugin().plugin.__test;
	const tree = api.WbMiniMarkdown({
		text: [
			"| 类型 | 结论 |", "| --- | --- |", "| 采购 | 进入审批 |",
			"- 第一项", "- 第二项", "```js", "const ok = true;", "```",
			"```mermaid", "flowchart TD", "A --> B"
		].join("\n"),
		allowLinks: true,
		allowColumns: true,
		Diagram: () => null
	});
	let tables = 0;
	let listItems = 0;
	let codeBlocks = 0;
	walk(tree, (node) => {
		if (node.type === "table") tables += 1;
		if (node.type === "li") listItems += 1;
		if (node.type === "pre") codeBlocks += 1;
	});
	assert.equal(tables, 1);
	assert.equal(listItems, 2);
	assert.equal(codeBlocks, 2);
});

test("Mermaid iframe 在挂载后设置 srcdoc，避免隐藏预渲染量出 0 高度", () => {
	const source = readFileSync(clientPath, "utf8");
	assert.match(source, /frame\.current\.srcdoc = chunk\.lib\.html/);
	assert.doesNotMatch(source, /ref: frame, srcDoc:/);
});
