import test from "node:test";
import assert from "node:assert/strict";
import { analyzeVisual, VISUAL_ACTIONS } from "../lib/visual-tools.js";

const png = { mime: "image/png", data: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64") };
const rect = { x: 0, y: .1, w: .4, h: .6 };
const issue = { severity: "error", actual: "列表盖住按钮", expected: "按钮可见", rect };
const failed = { verdict: "failed", summary: "遮挡", findings: [issue] };
const passed = { verdict: "passed", summary: "可见", findings: [] };

function host(answer = passed) {
	const saved = [], calls = [];
	const session = { id: "qa", requestHeader: () => ({ config: { provider: "existing", model: "active", tools: ["bash"], system: "private" } }) };
	const services = {
		agents: { get: id => id === "qa" && { session } },
		attachments: {
			async saveImages(inputs) {
				saved.push(...inputs);
				return inputs.map((input, index) => ({ attachmentId: "ref" + index, mediaType: input.mediaType }));
			}
		},
		llm: {
			async resolveModelInfo() { return { inputModalities: ["text", "image"] }; },
			async *stream(request) {
				calls.push(request);
				const text = typeof answer === "string" ? answer : JSON.stringify(answer);
				yield { type: "reasoning-delta", text: "ignore me" };
				yield { type: "text-delta", text: text.slice(0, 5) };
				yield { type: "text-delta", text: text.slice(5) };
				yield { type: "finish", reason: { kind: "stop" } };
			}
		}
	};
	const ctx = { get: key => services[key] };
	const run = options => analyzeVisual({ ctx, sessionId: "qa", action: "review", images: [png], ...options });
	return { run, calls, services, saved };
}

test("视觉工具分别校验结构、定位、细节、断言、差异和独立复核，丢弃模型追加的身份和路径", async () => {
	const answers = {
		transcribe: { summary: "上下结构", regions: [{ name: "导航", rect, parent: "页面" }] },
		grep: { summary: "右上角", matches: [{ name: "新增", rect }] },
		inspect: { summary: "局部", text: "新增", details: ["图标与文字居中"] },
		align: { summary: "证据不足", match: null }, diff: failed, review: passed
	};
	for (const action of VISUAL_ACTIONS) {
		const answer = answers[action];
		const { run } = host("```json\n" + JSON.stringify({ ...answer, by: "user", shot: "/etc", status: "accepted" }) + "\n```");
		assert.deepEqual(await run({ action, query: "新增按钮", images: action === "diff" ? [png, png] : [png] }), answer);
	}
});

test("视觉检查复用且只用指定会话的路由，传真实附件引用，隔离上下文与工具", async () => {
	const { run, calls, saved } = host(failed);
	assert.deepEqual(await run({ images: [png, png], bbox: rect, query: "保持按钮可见" }), failed);
	assert.deepEqual(saved, [png, png].map(({ mime, data }) => ({ mediaType: mime, data })));
	assert.equal(calls.length, 1);
	const [req] = calls;
	assert.deepEqual([req.provider, req.model, req.sessionId], ["existing", "active", "qa"]);
	assert.deepEqual(req.toolHistory, []);
	assert.equal(req.tools, undefined);
	assert.equal(req.system, undefined);
	assert.equal(req.messages.length, 1);
	const [prompt, first, last] = req.messages[0].content;
	assert.match(prompt.text, /保持按钮可见/);
	assert.match(prompt.text, /最后一张是实际图/);
	assert.ok(prompt.text.includes(JSON.stringify(rect)));
	assert.deepEqual([first, last].map(b => b.attachment.attachmentId), ["ref0", "ref1"]);
	assert.ok([first, last].every(b => b.type === "image" && !b.data));
	await assert.rejects(run({ sessionId: "offline" }), /会话/);
	assert.equal(calls.length, 1);
});

test("无参考图仅检查可见问题，审美建议不能单独判失败", async () => {
	const suggestion = { ...issue, severity: "suggestion" };
	const { run, calls } = host({ ...passed, findings: [suggestion] });
	assert.equal((await run()).verdict, "passed");
	assert.match(calls[0].messages[0].content[0].text, /无参考图/);
	await assert.rejects(host({ ...failed, findings: [suggestion] }).run(), /冲突/);
});

test("错误图片、操作、断言或范围在写入和推理之前拒绝", async () => {
	const { run, saved, calls } = host();
	for (const options of [
		{ action: "__proto__" }, { action: "align" }, { action: "grep", query: " " }, { action: "diff" },
		{ images: [] }, { images: Array(5).fill(png) }, { images: [{ ...png, mime: "image/jpeg" }] },
		{ images: [{ ...png, data: Buffer.concat([png.data, Buffer.alloc(5 * 1024 * 1024)]) }] },
		{ bbox: { ...rect, w: 0 } }, { bbox: { ...rect, y: NaN } }, { bbox: { ...rect, x: .7 } },
		{ query: "x".repeat(12001) }
	]) await assert.rejects(run(options));
	assert.deepEqual(saved, []);
	assert.deepEqual(calls, []);
});

test("模型无图像能力、附件丢失、服务异常均无通过结论，不泄露底层错误", async () => {
	const { run, services, saved, calls } = host();
	services.llm.resolveModelInfo = async () => ({ inputModalities: ["text"] });
	await assert.rejects(run(), /图片输入/);
	assert.deepEqual(saved, []);
	delete services.llm.resolveModelInfo;
	services.attachments.saveImages = async () => [];
	await assert.rejects(run(), /附件保存不完整/);
	services.attachments.saveImages = async () => { throw new Error("secret"); };
	await assert.rejects(run(), error => !error.message.includes("secret"));
	assert.deepEqual(calls, []);
});

test("拒绝损坏的 JSON、伪通过、越界批注、超长文本及矛盾结论", async () => {
	for (const answer of [
		"ok", null, "extra " + JSON.stringify(passed), JSON.stringify(passed).repeat(2),
		{ ...passed, findings: [issue] }, { ...failed, findings: [] },
		{ ...failed, findings: [{ ...issue, rect: { ...rect, h: 2 } }] },
		{ ...failed, findings: [{ ...issue, rect: undefined }] },
		{ ...failed, findings: [{ ...issue, severity: "warning" }] },
		{ ...failed, findings: Array(13).fill(issue) }, { ...passed, verdict: "accepted" }, "x".repeat(48001)
	]) await assert.rejects(host(answer).run());
});

test("即使输出包含通过 JSON，流中断、工具调用、生成截断和取消也不能通过", async () => {
	for (const end of [null, { type: "tool-call-delta" }, { type: "finish", reason: { kind: "max-tokens" } }, { type: "finish", reason: { kind: "error" } }]) {
		const { run, services } = host();
		services.llm.stream = async function* () {
			yield { type: "text-delta", text: JSON.stringify(passed) };
			if (end) yield end;
		};
		await assert.rejects(run());
	}
	const { run, services, saved } = host();
	const controller = new AbortController();
	services.llm.resolveModelInfo = () => new Promise(() => {});
	const pending = run({ signal: controller.signal });
	controller.abort();
	await assert.rejects(pending, /已取消/);
	await assert.rejects(run({ signal: controller.signal }), /已取消/);
	assert.deepEqual(saved, []);
});

test("绑定实际派发路由的图片能力，不把聊天转写桥声明的能力当作原生视觉", async () => {
	const { run, services, saved, calls } = host();
	services.llm.prepareCall = async config => ({ config, inputModalities: ["text"] });
	await assert.rejects(run(), /图片输入/);
	assert.equal(saved.length, 0);
	const stream = services.llm.stream;
	services.llm.prepareCall = async config => ({
		config: { ...config, reasoningEffort: "low" }, inputModalities: ["text", "image"], stream
	});
	services.llm.stream = () => { throw new Error("route changed"); };
	assert.deepEqual(await run(), passed);
	assert.equal(calls[0].reasoningEffort, "low");
});
