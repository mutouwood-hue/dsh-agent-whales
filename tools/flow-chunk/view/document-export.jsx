import { jsx, jsxs } from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server.browser";
import { ArtifactExport, downloadArtifact, escapeArtifactHtml, printArtifact } from "../artifact-export.js";

const DOCUMENT_STYLE = `
	@page{size:A4;margin:17mm}
	*{box-sizing:border-box}
	body{color:#1b2333;background:#fff;font:15px/1.6 system-ui,-apple-system,sans-serif}
	main{max-width:52rem;margin:40px auto;padding:0 20px;overflow-wrap:anywhere}
	header{border-bottom:1px solid #d7dee8;margin-bottom:20px;padding-bottom:10px}
	h1,h2,h3,h4,h5,h6{color:#151d2e;line-height:1.25;break-after:avoid}
	header h1{margin:0}
	.meta{color:#4c586c;font-size:.88em}
	a{color:#2158a0}
	pre,code{font-family:ui-monospace,monospace;background:#f0f3f8}
	pre{padding:10px 12px;white-space:pre-wrap;overflow-wrap:anywhere}
	table{border-collapse:collapse;width:100%}
	td,th{border:1px solid #d7dee8;padding:5px 8px;vertical-align:top;text-align:left}
	th{background:#f0f3f8}
	tr,figure{break-inside:avoid}
	figure{margin:14px 0}
	img{display:block;max-width:100%;max-height:235mm;height:auto}
	.daw-md-columns{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px}
	@media screen and (max-width:520px){.daw-md-columns{grid-template-columns:1fr}}
	@media print{body,main{margin:0;padding:0}body{font-size:11pt;print-color-adjust:exact}}
`;

function markdownHeading(text) {
	return /^\s*#[ \t]+([^\r\n]+?)[ \t]*(?:\r?\n|$)/.exec(text);
}

function safeSource(prd) {
	return /^https?:\/\//i.test(prd?.url || "") ? prd.url : "";
}

export function documentMarkdown(doc, labels) {
	const { title, prd, version } = doc;
	const content = doc.markdown || prd?.markdown || "";
	const parts = [];
	const heading = markdownHeading(content);
	if (heading && !version) parts.push(content);
	else {
		parts.push(heading ? heading[0].trim() : "# " + title.replace(/[\r\n]+/g, " "));
		if (version) parts.push(labels.version + " " + version);
		const body = heading ? content.slice(heading[0].length).trimStart() : content;
		if (body) parts.push(body);
	}
	const source = safeSource(prd) || prd?.file;
	if (source) parts.push(labels.source + "\n\n" + source);
	if (doc.acceptance?.length) parts.push("## " + labels.acceptance + "\n\n" + doc.acceptance.map((item) => "- " + item.replace(/\r?\n/g, "\n  ")).join("\n"));
	return parts.join("\n\n") + (parts[parts.length - 1]?.endsWith("\n") ? "" : "\n");
}

function renderDiagram(frameHtml, source) {
	return new Promise((resolve) => {
		const frame = document.createElement("iframe");
		frame.setAttribute("sandbox", "allow-scripts");
		frame.setAttribute("aria-hidden", "true");
		frame.tabIndex = -1;
		frame.style.cssText = "position:fixed;left:-10000px;top:0;width:800px;height:600px;visibility:hidden";
		const timeout = setTimeout(() => finish(""), 10000);
		function finish(svg) {
			clearTimeout(timeout);
			window.removeEventListener("message", receive);
			frame.remove();
			resolve(svg);
		}
		function receive(event) {
			if (event.source !== frame.contentWindow || event.origin !== "null" || event.data?.type !== "daw-mermaid-exported") return;
			const svg = event.data.svg;
			finish(typeof svg === "string" && svg.startsWith("<svg") ? svg : "");
		}
		window.addEventListener("message", receive);
		frame.addEventListener("load", () => frame.contentWindow?.postMessage({ type: "daw-mermaid-export", source }, "*"), { once: true });
		frame.srcdoc = frameHtml;
		document.body.append(frame);
	});
}

async function documentHtml(doc, Markdown, labels, loadDiagramFrame) {
	const { title, prd, version } = doc;
	const content = doc.markdown || prd?.markdown || "";
	const heading = markdownHeading(content);
	const body = heading?.[1].trim() === title ? content.slice(heading[0].length) : content;
	const source = safeSource(prd);
	const diagrams = new Map();
	const Diagram = ({ source: syntax }) => {
		const svg = diagrams.get(syntax);
		if (svg) return jsx("figure", { children: jsx("img", { alt: labels.diagram, src: "data:image/svg+xml," + encodeURIComponent(svg) }) });
		if (!diagrams.has(syntax)) diagrams.set(syntax, "");
		return jsx("pre", { children: jsx("code", { children: syntax }) });
	};
	const article = jsxs("main", { children: [
		jsxs("header", { children: [
			jsx("h1", { children: title }),
			version ? jsx("div", { className: "meta", children: labels.version + " " + version }) : null,
		] }),
		body ? jsx(Markdown, { text: body, allowLinks: true, allowColumns: true, Diagram }) : null,
		source || prd?.file ? jsxs("p", { className: "meta", children: [
			labels.source + " ",
			source ? jsx("a", { href: source, rel: "noreferrer", children: source }) : jsx("code", { children: prd.file }),
		] }) : null,
		doc.acceptance?.length ? jsxs("section", { children: [
			jsx("h2", { children: labels.acceptance }),
			jsx("ul", { children: doc.acceptance.map((point, index) => jsx("li", { children: point }, index)) }),
		] }) : null,
	] });
	let html = renderToStaticMarkup(article);
	if (diagrams.size && loadDiagramFrame) {
		const frame = await loadDiagramFrame().catch(() => "");
		if (frame) {
			await Promise.all(Array.from(diagrams.keys(), async (syntax) => diagrams.set(syntax, await renderDiagram(frame, syntax))));
			html = renderToStaticMarkup(article);
		}
	}
	return '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
		+ '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">'
		+ "<title>" + escapeArtifactHtml(title + (version ? " · v" + version : "")) + "</title><style>" + DOCUMENT_STYLE + "</style>" + html;
}

export function DocumentExportMenu({ doc, labels, loadDiagramFrame, Markdown }) {
	const name = doc.title + (doc.version ? "-v" + doc.version : "");
	return jsx(ArtifactExport, {
		target: name, labels, options: [["md", "Markdown (.md)"], ["html", "HTML"], ["pdf", labels.pdf]],
		async runExport(format, popup) {
			if (format === "md") {
				downloadArtifact(name, format, documentMarkdown(doc, labels), "text/markdown;charset=utf-8");
				return;
			}
			const html = await documentHtml(doc, Markdown, labels, loadDiagramFrame);
			if (format === "pdf") await printArtifact(popup, html);
			else downloadArtifact(name, format, html, "text/html;charset=utf-8");
		},
	});
}
