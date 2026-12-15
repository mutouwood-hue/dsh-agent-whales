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

test("Mermaid 复制保留源码注释、缩进与空行，排除 Markdown 围栏", () => {
	const api = loadPlugin().plugin.__test;
	const code = "flowchart LR\n  %% 保留注释\n\n  A -->|通过| B";
	const tree = api.WbDocumentMarkdown({ text: "开头\n~~~mermaid\n" + code + "\n~~~\n结尾" });
	const copies = [];
	walk(tree, node => {
		if (node.type === api.WbMermaidDiagram) walk(node.type(node.props), child => {
			if (child.type === api.WbMermaidCopy) copies.push(child.props.source);
		});
	});
	assert.deepEqual(copies, [code]);
});

test("多张画布分别生成 Mermaid，长文字不截断，跨图残留连线不混入", async () => {
	const { flowSources } = await import("../lib/index.js");
	const text = "交付前检查".repeat(16);
	const sources = flowSources([
		{ id:"a", kind:"flow", data:{flowId:"a", shape:"start", text} },
		{ id:"b", kind:"flow", data:{flowId:"b", shape:"end", text:"结束"} },
		{ id:"e", kind:"edge", data:{flowId:"a", source:"a", target:"b"} }
	]);
	assert.equal(sources["flow:a"], 'flowchart TB\nn0(["' + text + '"]):::dawStart');
	assert.equal(sources["flow:b"], 'flowchart TB\nn0(["结束"]):::dawEnd');
});
