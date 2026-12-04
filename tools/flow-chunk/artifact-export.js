import { controls } from "./ui/bindings.js";
import { createElement as h, useEffect, useState } from "react";

export function artifactFilename(title, extension) {
	const safe = Array.from(String(title || "").replace(/[<>:"/\\|?*\p{Cc}\p{Cf}]/gu, "-").replace(/^[.\s]+|[.\s]+$/g, "")).slice(0, 100).join("");
	return (safe || "DSH") + "." + extension;
}

export function escapeArtifactHtml(value) {
	return String(value).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}

export function downloadArtifact(title, extension, content, type) {
	const url = typeof content === "string" && extension === "png" ? content : URL.createObjectURL(new Blob([content], { type }));
	const link = document.createElement("a");
	link.href = url;
	link.download = artifactFilename(title, extension);
	document.body.append(link);
	try { link.click(); } finally {
		link.remove();
		if (url.startsWith("blob:")) setTimeout(() => URL.revokeObjectURL(url), 1000);
	}
}

function openArtifactPrint() {
	const popup = window.open("", "_blank");
	if (popup) popup.opener = null;
	return popup;
}

export async function printArtifact(popup, html) {
	if (popup.closed) return;
	popup.document.open();
	popup.document.write(html);
	popup.document.close();
	await Promise.all(Array.from(popup.document.images, (image) => image.decode()));
	await popup.document.fonts?.ready;
	if (!popup.closed) {
		popup.focus();
		popup.print();
	}
}
export function ArtifactExport({ target, options, labels, runExport }) {
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	useEffect(() => { setError(""); }, [target]);
	async function run(format) {
		if (!format) return;
		let popup = null;
		setError("");
		setBusy(true);
		try {
			if (format === "pdf") popup = openArtifactPrint();
			if (format === "pdf" && !popup) throw new Error(labels.popup);
			await runExport(format, popup);
		} catch (failure) {
			popup?.close();
			setError(failure?.message || labels.failed);
		} finally { setBusy(false); }
	}
	return h("span", { className: "nodrag nopan", onClick: (event) => event.stopPropagation() },
		controls.ActionMenu ? h(controls.ActionMenu, { label: busy ? labels.working : labels.action, options, disabled: busy, onAction: run }) :
		h("select", { className: "daw-wb-select", value: "", disabled: busy, "aria-label": labels.action, onChange: event => run(event.currentTarget.value) },
			h("option", { value: "", disabled: true }, busy ? labels.working : labels.action),
			options.map(([value, label]) => h("option", { key: value, value }, label))),
		error ? h("span", { role: "alert", style: { display: "block", whiteSpace: "normal" } }, error) : null);
}
