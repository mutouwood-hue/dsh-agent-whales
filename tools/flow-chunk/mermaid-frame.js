/* Runs in the document diagram iframe, with an opaque origin and no network. */
const diagram = document.getElementById("diagram");
const colorScheme = window.matchMedia("(prefers-color-scheme: dark)");
let renderId = 0;

function diagramTheme(dark) {
	const [surface, text, node, border, lane, arrow] = dark
		? ["#181B22", "#E8EAEE", "#253755", "#5774A1", "#222833", "#9FB5D6"]
		: ["#FAFBFD", "#1B2333", "#E7EFFD", "#7C98C2", "#F0F3F9", "#506989"];
	return {
		darkMode: dark, background: surface, textColor: text,
		fontFamily: '"Noto Sans SC", system-ui, -apple-system, sans-serif', fontSize: "14px",
		primaryColor: node, primaryTextColor: text, primaryBorderColor: border,
		secondaryColor: node, secondaryTextColor: text, secondaryBorderColor: border,
		tertiaryColor: lane, tertiaryTextColor: text, tertiaryBorderColor: border,
		mainBkg: node, nodeBorder: border, nodeTextColor: text, lineColor: arrow,
		clusterBkg: lane, clusterBorder: border, edgeLabelBackground: surface,
		actorBkg: node, actorBorder: border, actorTextColor: text, actorLineColor: border,
		signalColor: arrow, signalTextColor: text, labelBoxBkgColor: lane,
		labelBoxBorderColor: border, labelTextColor: text, loopTextColor: text,
		noteBkgColor: lane, noteBorderColor: border, noteTextColor: text,
	};
}

function reply(height, wide = false) {
	parent.postMessage({ type: "daw-mermaid-preview", height, wide }, "*");
}

const layout = { htmlLabels: false, useMaxWidth: false, nodeSpacing: 32, rankSpacing: 36, curve: "linear" };
async function render(source, exporting = false) {
	const id = ++renderId;
	try {
		// Use the DSH theme for every diagram. Front matter and directives can override renderer settings.
		if (!source.trim() || /^---\s*(?:\r?\n|$)/.test(source.trim()) || source.includes("%%{")) throw new Error("Unsupported Mermaid config");
		const theme = diagramTheme(!exporting && colorScheme.matches);
		mermaid.initialize({
			startOnLoad: false, securityLevel: "strict", suppressErrorRendering: true,
			maxTextSize: 12000, maxEdges: 100, htmlLabels: false,
			theme: "base", look: "classic", themeVariables: theme,
			themeCSS: `.node rect.label-container,rect.actor{rx:7px;ry:7px}
				text.actor,.cluster-label text{font-weight:650}
				.swimlane-title{fill:${theme.primaryColor}!important}
				.edgeLabel text{paint-order:stroke;stroke:${theme.edgeLabelBackground};stroke-width:4px;stroke-linejoin:round}`,
			flowchart: layout, swimlane: layout,
			sequence: { useMaxWidth: false, actorMargin: 44, messageMargin: 32, mirrorActors: false }
		});
		const { svg } = await mermaid.render("diagram-svg-" + id, source);
		if (id !== renderId) return;
		if (exporting) {
			parent.postMessage({ type: "daw-mermaid-exported", svg }, "*");
			return;
		}
		diagram.innerHTML = svg;
		measure();
	} catch {
		if (id === renderId) {
			if (exporting) parent.postMessage({ type: "daw-mermaid-exported", svg: "" }, "*");
			else reply(0);
		}
	}
}

function measure() {
	const svg = diagram.querySelector("svg");
	if (!svg) return;
	const { width, height } = svg.viewBox.baseVal;
	if (width > 0 && height > 0) {
		const gutter = parseFloat(getComputedStyle(diagram).paddingLeft) * 2;
		const fittedWidth = Math.min(width, Math.max(width * 0.8, document.documentElement.clientWidth - gutter));
		svg.style.width = fittedWidth + "px";
		svg.style.height = height * fittedWidth / width + "px";
	}
	const wide = diagram.scrollWidth > document.documentElement.clientWidth + 1;
	const scrollbar = wide ? 16 : 0;
	reply(Math.ceil(diagram.getBoundingClientRect().height) + scrollbar, wide);
}

function receive(event) {
	if (event.source !== parent || typeof event.data?.source !== "string") return;
	const exporting = event.data.type === "daw-mermaid-export";
	if (!exporting && event.data.type !== "daw-mermaid-source") return;
	window.removeEventListener("message", receive);
	const source = event.data.source;
	render(source, exporting);
	if (exporting) return;
	colorScheme.addEventListener("change", () => render(source));
	window.addEventListener("resize", measure);
}
window.addEventListener("message", receive);
