// Reports from the browser and the visual reviewer are observations only.
// Bound all text and never merge their arbitrary fields into persisted design data.
const clean = (value, limit = 160) => typeof value === "string" ? value.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, limit) : "";

export function capturedImage(result) {
	if (!result?.ok || result.timeout || typeof result.png !== "string" || result.png.length > 7_000_000 ||
		!result.png.startsWith("data:image/png;base64,")) return;
	const data = Buffer.from(result.png.slice(22), "base64");
	if (data.length < 45 || data.subarray(0, 16).toString("hex") !== "89504e470d0a1a0a0000000d49484452") return;
	const w = data.readUInt32BE(16), h = data.readUInt32BE(20);
	if (!w || !h || w > 16384 || h > 20000 || w * h > 32_000_000) return;
	return { mime: "image/png", data };
}

export function auditReport(raw, previous) {
	const issues = [];
	for (const issue of Array.isArray(raw?.issues) ? raw.issues.slice(0, 8) : []) {
		if (!["clipped", "overflow", "overlap"].includes(issue?.kind) || !clean(issue.detail)) continue;
		const anchor = typeof issue.anchor === "string" && /^[-\w]{1,60}$/.test(issue.anchor) ? issue.anchor : "";
		issues.push({ kind: issue.kind, anchor, detail: clean(issue.detail) });
	}
	const styles = {};
	for (const [role, label] of [["heading", "标题"], ["button", "按钮"], ["field", "输入框"]]) {
		const style = raw?.styles?.[role];
		if (!style) continue;
		styles[role] = {};
		for (const [attr, name] of [["fontSize", "字号"], ["fontFamily", "字体"], ["borderRadius", "圆角"]]) {
			const value = clean(style[attr], 80);
			if (!value) continue;
			styles[role][attr] = value;
			const baseline = previous?.styles[role]?.[attr];
			if (baseline && baseline !== value && issues.length < 10) issues.push({
				kind: "consistency", severity: "suggestion",
				detail: label + name + "为 " + value + "，同一需求画板「" + previous.title + "」为 " + baseline + "，请核对差异是否有意。"
			});
		}
	}
	return { issues, styles, scanned: Number.isInteger(raw?.scanned) ? Math.max(0, Math.min(raw.scanned, 350)) : 0, truncated: raw?.truncated === true };
}

export async function reviewCapture(review, result, audit, timeoutMs = 30000) {
	const image = capturedImage(result);
	const controller = new AbortController();
	let response, timer;
	try {
		if (image) response = await Promise.race([
			review(image, controller.signal),
			new Promise((resolve) => { timer = setTimeout(() => { controller.abort(); resolve(undefined); }, timeoutMs); })
		]);
	} catch { /* Never discard a completed write on a reviewer or transport failure. */ }
	finally { clearTimeout(timer); }
	const summary = clean(response?.summary, 300);
	const verdict = ["passed", "failed", "uncertain"].includes(response?.verdict) && summary ? response.verdict : "uncertain";
	const findings = Array.isArray(response?.findings) ? response.findings.slice(0, 8) : [];
	const note = summary || (image ? "独立视觉审查未完成，请复核画板。" : "画板截图不可用，请复核实际画面。");
	if (verdict !== "passed") audit.issues.push({ kind: "review", detail: note });
	for (const issue of findings) {
		if (!clean(issue?.actual)) continue;
		audit.issues.push({ kind: "review", severity: issue.severity === "error" ? "error" : "suggestion",
			detail: (issue.severity === "error" ? "" : "建议核对：") + clean(issue.actual) + (clean(issue.expected) ? "，预期 " + clean(issue.expected) : ""),
			...(issue.rect ? { rect: issue.rect } : {}) });
	}
	return { verdict, summary: note };
}
