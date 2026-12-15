/* Runs in the document diagram iframe, with an opaque origin and no network. */
const diagram = document.getElementById("diagram");
const colorScheme = window.matchMedia("(prefers-color-scheme: dark)");
let renderId = 0;

function diagramTheme(dark) {
	const { surface, ink: text, fill: node, line: border, edge: arrow, "surface-muted": lane } = dark ? palettes.dark : palettes.light;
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

const layout = { htmlLabels: false, useMaxWidth: false, nodeSpacing: 40, rankSpacing: 48, curve: "bumpY", padding: 12, wrappingWidth: 174 };
async function render(source, exporting = false) {
	const id = ++renderId;
	try {
		// Use the DSH theme for every diagram. Front matter and directives can override renderer settings.
		if (!source.trim() || /^---\s*(?:\r?\n|$)/.test(source.trim()) || source.includes("%%{")) throw new Error("Unsupported Mermaid config");
		const dark = !exporting && colorScheme.matches;
		const theme = diagramTheme(dark);
		const colors = dark ? palettes.dark : palettes.light;
		function role(selector, token) {
			return `${selector}{fill:${colors[token+"-fill"]}!important;stroke:${colors[token+"-line"]}!important;stroke-width:1.5px}
				${selector.split(" > ")[0]} .label text, ${selector.split(" > ")[0]} .label tspan{fill:${colors[token+"-ink"]}!important}`;
		}
		mermaid.initialize({
			startOnLoad: false, securityLevel: "strict", suppressErrorRendering: true,
			maxTextSize: 12000, maxEdges: 100, htmlLabels: false,
			theme: "base", look: "classic", themeVariables: theme,
			themeCSS: `.node rect.label-container:not([rx]),rect.actor{rx:10px;ry:10px}
				.node .label text,.node .label tspan{font-weight:600}
				.node rect.label-container{stroke-width:1.5px}
				.flowchart-link{stroke-width:1.6px;stroke-linejoin:round;stroke-linecap:round}
				.edgeLabel text,.edgeLabel tspan{font-size:12px;font-weight:600;fill:${colors["edge-ink"]}}
				${role(".node.dawStart > .label-container path", "key")}
				${role(".node.dawEnd > .label-container path", "ok")}
				${role(".node:has(> polygon[points]) > polygon.label-container", "check")}
				text.actor,.cluster-label text{font-weight:650}
				.swimlane-title{fill:${theme.primaryColor}!important}
				.edgeLabel text{paint-order:stroke;stroke:${theme.edgeLabelBackground};stroke-width:4px;stroke-linejoin:round}`,
			flowchart: { ...layout, curve: /(?:flowchart|graph)\s+(?:LR|RL)\b/.test(source) ? "bumpX" : layout.curve }, swimlane: layout,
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
