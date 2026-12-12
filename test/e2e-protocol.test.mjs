// 需求主线 P4：E2E 协议与状态机（lib/e2e.js 纯函数）。
import test from "node:test";
import assert from "node:assert/strict";
import {
  E2E_LIMITS, isSafeShotName, shotMime, shotByteLimit, sanitizeShotName, uniqueShotName,
  normalizeE2eConfig, cleanE2eConfigPatch, shouldAutoRun, buildRunBrief, E2E_DEFAULT_CONFIG, shotContentMatches, cleanAnnotationInput, addAnnotation, removeAnnotation, acceptResult, recomputeFinishedStatus, planReflow, buildFeedbackText, markReflowed, E2E_ANNOTATION_LIMITS, cleanRunInput, newRunRecord, cleanResultInput, applyResult, appendShots, finishRun, unfinishedCases, runSummary, normalizeRun, isRunOpen
} from "../lib/e2e.js";
import { runOutcome } from "../lib/requirements.js";

const NOW = Date.parse("2026-11-19T12:00:00Z");
const req = { title: "表单导入", acceptance: ["上传 xlsx 并识别表头", "未匹配字段给出建议"] };
const mkRun = (cases) => newRunRecord({ runId: "run-1", projectId: "p1", requirementId: "r1", designVersion: 1, taskIds: ["t1"], driver: "manual", cases: cases || [{ caseId: "c1", title: "A" }, { caseId: "c2", title: "B" }], now: NOW });

test("证据文件名：只允许安全的 ASCII 名 + 白名单扩展名；路径、隐藏文件、.. 一律拒绝", () => {
  for (const ok of ["step3.png", "run-0431.webm", "a_b-c.JPG", "x.jpeg", "s.webp"]) assert.equal(isSafeShotName(ok), true, ok);
  for (const bad of ["../a.png", "a/b.png", "a\\b.png", ".hidden.png", "a.exe", "a.png.exe", "a..png", "", "x".repeat(70) + ".png", "中文.png", null, 5]) assert.equal(isSafeShotName(bad), false, String(bad));
  assert.equal(shotMime("a.png"), "image/png");
  assert.equal(shotMime("a.JPG"), "image/jpeg");
  assert.equal(shotMime("a.webm"), "video/webm");
  assert.equal(shotMime("a.bin"), "application/octet-stream");
  assert.equal(shotByteLimit("a.webm"), E2E_LIMITS.videoBytes);
  assert.equal(shotByteLimit("a.png"), E2E_LIMITS.shotBytes);
});

test("sanitizeShotName：取 basename、收敛字符；收敛后仍不合法返回空串；uniqueShotName 去重", () => {
  assert.equal(sanitizeShotName("C:\\Users\\me\\Desktop\\Step 3 Actual.PNG"), "step-3-actual.png");
  assert.equal(sanitizeShotName("/tmp/../etc/passwd"), "", "没有合法扩展名");
  assert.equal(sanitizeShotName("截图.png"), "", "全是非 ASCII 收敛后为空");
  assert.equal(sanitizeShotName(undefined), "");
  assert.equal(sanitizeShotName("a..b.png"), "a.b.png", "连续的点收敛成一个，不会因为名字里带 .. 就整个被拒");
  assert.equal(sanitizeShotName("..\\..\\evil.png"), "evil.png", "路径部分被丢掉，只留文件名");
  assert.equal(uniqueShotName("a.png", []), "a.png");
  assert.equal(uniqueShotName("a.png", ["a.png"]), "a-2.png");
  assert.equal(uniqueShotName("a.png", ["a.png", "a-2.png"]), "a-3.png");
});

test("cleanRunInput：缺省用需求验收点；没有验收点给一条总用例；自定义用例清洗；非法驱动 / 过多 / 空标题拒绝", () => {
  const byAcceptance = cleanRunInput({}, req);
  assert.equal(byAcceptance.value.driver, "manual");
  assert.deepEqual(byAcceptance.value.cases, [{ caseId: "c1", title: "上传 xlsx 并识别表头" }, { caseId: "c2", title: "未匹配字段给出建议" }]);
  assert.deepEqual(cleanRunInput(undefined, { title: "对账", acceptance: [] }).value.cases, [{ caseId: "c1", title: "对账 · 整体验收" }]);
  assert.deepEqual(cleanRunInput({ driver: "tabbit-cli", cases: ["x", { title: " y " }] }, req).value.cases.map((c) => c.title), ["x", "y"]);
  assert.match(cleanRunInput({ driver: "selenium" }, req).error, /driver/);
  assert.match(cleanRunInput({ cases: [] }, req).error, /at least one/);
  assert.match(cleanRunInput({ cases: ["  "] }, req).error, /must not be empty/);
  assert.match(cleanRunInput({ cases: [1] }, req).error, /string or/);
  assert.match(cleanRunInput({ cases: "x" }, req).error, /array/);
  assert.match(cleanRunInput({ cases: Array(E2E_LIMITS.cases + 1).fill("x") }, req).error, /exceeds/);
  assert.match(cleanRunInput({ cases: ["x".repeat(E2E_LIMITS.caseTitle + 1)] }, req).error, /exceeds/);
  assert.equal(cleanRunInput({ note: " 备注 " }, req).value.note, "备注");
  assert.match(cleanRunInput({ note: 5 }, req).error, /note/);
});

test("newRunRecord：queued、每条用例 pending、记录设计版本与任务；视图不会把 pending 当通过", () => {
  const run = mkRun();
  assert.equal(run.status, "queued");
  assert.deepEqual(run.results.map((r) => [r.caseId, r.status]), [["c1", "pending"], ["c2", "pending"]]);
  assert.equal(run.designVersion, 1);
  assert.deepEqual(run.taskIds, ["t1"]);
  assert.equal(run.finishedAt, null);
  assert.equal(runOutcome(run), "pending", "刚建的运行对阶段推导来说是「进行中」");
  assert.equal(isRunOpen(run), true);
});

test("cleanResultInput：状态词表、备注、诊断（kind 词表 / 通过不能带诊断）", () => {
  assert.deepEqual(cleanResultInput({ status: "passed" }).value, { status: "passed", note: "" });
  assert.equal(cleanResultInput({ status: "failed", note: " 找不到 ", diagnosis: { kind: "code", reason: " 实现问题 " } }).value.diagnosis.reason, "实现问题");
  for (const bad of ["accepted", "pending", "oops", undefined]) assert.match(cleanResultInput({ status: bad }).error, /status must be/, String(bad));
  assert.match(cleanResultInput({ status: "failed", diagnosis: { kind: "weather" } }).error, /diagnosis.kind/);
  assert.match(cleanResultInput({ status: "passed", diagnosis: { kind: "code" } }).error, /passed case cannot/);
  assert.match(cleanResultInput({ status: "failed", diagnosis: "x" }).error, /diagnosis must be/);
  assert.match(cleanResultInput({ status: "failed", note: "n".repeat(E2E_LIMITS.note + 1) }).error, /note exceeds/);
  assert.match(cleanResultInput(null).error, /object/);
  assert.equal(cleanResultInput({ status: "failed", diagnosis: null }).value.diagnosis, undefined);
});

test("applyResult：第一次上报推进 queued→running；诊断 by 区分 ai / user；运行结束后不能再写；用例不存在拒绝；不改入参", () => {
  const run = mkRun();
  const frozen = JSON.stringify(run);
  const out = applyResult(run, "c1", { status: "failed", note: "断言失败", diagnosis: { kind: "code", reason: "映射建议缺失" } }, { now: NOW + 1, by: "session-exec", addShots: ["s1.png"] });
  assert.equal(JSON.stringify(run), frozen, "纯函数");
  assert.equal(out.run.status, "running");
  assert.deepEqual(out.run.results[0].shots, ["s1.png"]);
  assert.equal(out.run.results[0].diagnosis.by, "ai");
  assert.equal(out.run.results[0].by, "session-exec");
  assert.equal(out.run.results[1].status, "pending", "别的用例不受影响");
  const byUser = applyResult(run, "c1", { status: "failed", note: "", diagnosis: { kind: "design", reason: "x" } }, { now: NOW, by: "user" });
  assert.equal(byUser.run.results[0].diagnosis.by, "user");
  assert.match(applyResult(run, "c9", { status: "passed", note: "" }, { now: NOW }).error, /case not found/);
  const done = finishRun(applyResult(applyResult(run, "c1", { status: "passed", note: "" }, { now: NOW }).run, "c2", { status: "passed", note: "" }, { now: NOW }).run, { now: NOW }).run;
  assert.match(applyResult(done, "c1", { status: "failed", note: "" }, { now: NOW }).error, /already finished/);
});

test("applyResult：重复上报同一条覆盖旧结论但保留已有附件；附件总数超限拒绝", () => {
  let run = mkRun();
  run = applyResult(run, "c1", { status: "running", note: "" }, { now: NOW, addShots: ["a.png"] }).run;
  run = applyResult(run, "c1", { status: "failed", note: "x" }, { now: NOW + 1, addShots: ["b.png"] }).run;
  assert.equal(run.results[0].status, "failed");
  assert.deepEqual(run.results[0].shots, ["a.png", "b.png"]);
  const many = Array.from({ length: E2E_LIMITS.shotsPerResult }, (_, i) => "s" + i + ".png");
  assert.match(applyResult(run, "c1", { status: "failed", note: "" }, { now: NOW, addShots: many }).error, /at most/);
});

test("appendShots：只追加证据、不改结论；queued 推进到 running；超限拒绝；已结束拒绝", () => {
  const run = mkRun();
  const out = appendShots(run, "c2", ["a.png"]);
  assert.equal(out.run.status, "running");
  assert.equal(out.run.results[1].status, "pending", "上传截图不等于出结论");
  assert.deepEqual(out.run.results[1].shots, ["a.png"]);
  assert.match(appendShots(run, "c9", ["a.png"]).error, /case not found/);
  assert.match(appendShots(run, "c1", Array(E2E_LIMITS.shotsPerResult + 1).fill("a.png")).error, /at most/);
  assert.match(appendShots(Object.assign({}, run, { status: "passed" }), "c1", ["a.png"]).error, /already finished/);
});

test("finishRun：还有用例没出结论不能结束；强制结束把没报的记 error；结果折算 passed / failed / error", () => {
  let run = mkRun();
  assert.deepEqual(unfinishedCases(run), ["c1", "c2"]);
  const blocked = finishRun(run, { now: NOW });
  assert.match(blocked.error, /without a result: c1, c2/);
  assert.deepEqual(blocked.missing, ["c1", "c2"]);

  const forced = finishRun(run, { now: NOW, force: true }).run;
  assert.equal(forced.status, "error");
  assert.equal(forced.results[0].status, "error");
  assert.match(forced.results[0].note, /强制结束/);
  assert.equal(forced.finishedAt, NOW);

  run = applyResult(run, "c1", { status: "passed", note: "" }, { now: NOW }).run;
  run = applyResult(run, "c2", { status: "failed", note: "" }, { now: NOW }).run;
  const failed = finishRun(run, { now: NOW }).run;
  assert.equal(failed.status, "failed");
  assert.equal(runOutcome(failed), "failed", "与阶段推导口径一致");

  const passedRun = finishRun(applyResult(applyResult(mkRun(), "c1", { status: "passed", note: "" }, { now: NOW }).run, "c2", { status: "passed", note: "" }, { now: NOW }).run, { now: NOW }).run;
  assert.equal(passedRun.status, "passed");
  assert.equal(runOutcome(passedRun), "passed");

  const errored = finishRun(applyResult(applyResult(mkRun(), "c1", { status: "error", note: "浏览器崩了" }, { now: NOW }).run, "c2", { status: "failed", note: "" }, { now: NOW }).run, { now: NOW }).run;
  assert.equal(errored.status, "error", "有 error 压过 failed");
  assert.match(finishRun(passedRun, { now: NOW }).error, /already finished/);
});

test("runSummary：计数口径（accepted 算通过；pending / running 算未完成）", () => {
  const run = Object.assign(mkRun(), { results: [{ caseId: "c1", status: "passed" }, { caseId: "c2", status: "accepted" }, { caseId: "c3", status: "failed" }, { caseId: "c4", status: "error" }, { caseId: "c5", status: "running" }, { caseId: "c6", status: "pending" }] });
  const s = runSummary(run);
  assert.deepEqual([s.total, s.passed, s.failed, s.errored, s.pending], [6, 2, 1, 1, 2]);
  assert.equal(s.runId, "run-1");
  assert.equal(s.finishedAt, null);
});

test("normalizeRun：坏数据回默认；证据文件名不合法的被丢掉；缺 runId 丢弃", () => {
  assert.equal(normalizeRun(null), undefined);
  assert.equal(normalizeRun({}), undefined);
  const dirty = normalizeRun({ runId: "r", status: "weird", driver: "x", designVersion: -3, results: [null, { caseId: "c1", shots: ["ok.png", "../evil.png", 5] }], cases: "x", annotations: 1, createdAt: "x" });
  assert.equal(dirty.status, "error");
  assert.equal(dirty.driver, "manual");
  assert.equal(dirty.designVersion, 0);
  assert.deepEqual(dirty.results[0].shots, ["ok.png"]);
  assert.deepEqual(dirty.cases, []);
  assert.equal(dirty.createdAt, 0);
  assert.equal(dirty.finishedAt, null);
});

test("shotContentMatches：文件头魔数必须和扩展名相符；改个扩展名的任意内容 / 太短的 / 非 Buffer 都不行", () => {
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(8)]);
  const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(12)]);
  const webp = Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBP"), Buffer.alloc(4)]);
  const webm = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(12)]);
  assert.equal(shotContentMatches("a.png", png), true);
  assert.equal(shotContentMatches("a.jpg", jpg), true);
  assert.equal(shotContentMatches("a.JPEG", jpg), true);
  assert.equal(shotContentMatches("a.webp", webp), true);
  assert.equal(shotContentMatches("a.webm", webm), true);
  assert.equal(shotContentMatches("a.png", jpg), false, "jpeg 内容不能叫 png");
  assert.equal(shotContentMatches("a.png", Buffer.from("<script>alert(1)</script>")), false, "任意文本改扩展名不行");
  assert.equal(shotContentMatches("a.png", Buffer.from([0x89, 0x50])), false, "太短");
  assert.equal(shotContentMatches("a.exe", png), false);
  assert.equal(shotContentMatches("a.png", "not a buffer"), false);
});
// ── P5a：批注 / 可接受 / 回流 ─────────────────────────────────────────────────

function finishedRun(statuses, extra) {
  let run = mkRun(statuses.map((_, i) => ({ caseId: "c" + (i + 1), title: "用例" + (i + 1) })));
  statuses.forEach((spec, i) => {
    const [status, shots, diagnosis, note] = Array.isArray(spec) ? spec : [spec];
    run = applyResult(run, "c" + (i + 1), { status, note: note || "", ...(diagnosis ? { diagnosis } : {}) }, { now: NOW, addShots: shots || [] }).run;
  });
  return Object.assign(finishRun(run, { now: NOW + 5 }).run, extra || {});
}

test("cleanAnnotationInput：只能批注失败 / 出错的用例；预期必填；截图必须是这条用例的；框要在 0..1 内且有面积", () => {
  const run = finishedRun([["passed"], ["failed", ["s.png", "v.webm"]], ["error"]]);
  const ok = cleanAnnotationInput({ caseId: "c2", shot: "s.png", rect: { x: 0.1, y: 0.2, w: 0.3, h: 0.4 }, expected: " 应显示建议 " }, run);
  assert.deepEqual(ok.value, { caseId: "c2", expected: "应显示建议", shot: "s.png", rect: { x: 0.1, y: 0.2, w: 0.3, h: 0.4 } });
  assert.equal(cleanAnnotationInput({ caseId: "c3", expected: "x" }, run).value.caseId, "c3", "出错的用例也能写文字批注（不带框）");
  assert.match(cleanAnnotationInput({ caseId: "c1", expected: "x" }, run).error, /only a failed or errored/);
  assert.match(cleanAnnotationInput({ caseId: "c9", expected: "x" }, run).error, /case not found/);
  assert.match(cleanAnnotationInput({ caseId: "c2", expected: "  " }, run).error, /expected is required/);
  assert.match(cleanAnnotationInput({ caseId: "c2", expected: "x".repeat(E2E_ANNOTATION_LIMITS.expected + 1) }, run).error, /exceeds/);
  assert.match(cleanAnnotationInput({ caseId: "c2", expected: "x", shot: "other.png" }, run).error, /not attached/);
  assert.match(cleanAnnotationInput({ caseId: "c2", expected: "x", shot: "v.webm" }, run).error, /video cannot be annotated/);
  assert.match(cleanAnnotationInput({ caseId: "c2", expected: "x", rect: { x: 0, y: 0, w: 1, h: 1 } }, run).error, /needs the screenshot/);
  for (const rect of [{ x: -0.1, y: 0, w: 0.5, h: 0.5 }, { x: 0, y: 0, w: 0, h: 0.5 }, { x: 0.6, y: 0, w: 0.5, h: 0.5 }, { x: 0, y: 0.9, w: 0.2, h: 0.2 }, { x: "a", y: 0, w: 1, h: 1 }, { x: NaN, y: 0, w: 1, h: 1 }, "box"]) {
    assert.match(cleanAnnotationInput({ caseId: "c2", shot: "s.png", expected: "x", rect }, run).error, /rect/, JSON.stringify(rect));
  }
  assert.match(cleanAnnotationInput(null, run).error, /object/);
});

test("addAnnotation / removeAnnotation：追加、条数上限；已回流的不能删；不改入参", () => {
  const run = finishedRun([["failed", ["s.png"]]]);
  const frozen = JSON.stringify(run);
  const added = addAnnotation(run, { caseId: "c1", expected: "x", shot: "s.png" }, { now: NOW + 10, annId: "a1" });
  assert.equal(JSON.stringify(run), frozen);
  assert.deepEqual([added.annotation.annId, added.annotation.by, added.annotation.handled, added.annotation.at], ["a1", "user", false, NOW + 10]);
  assert.equal(removeAnnotation(added.run, "a1").run.annotations.length, 0);
  assert.match(removeAnnotation(added.run, "nope").error, /not found/);
  const handled = Object.assign({}, added.run, { annotations: [Object.assign({}, added.annotation, { handled: true })] });
  assert.match(removeAnnotation(handled, "a1").error, /already sent back/);
  const full = Object.assign({}, run, { annotations: Array.from({ length: E2E_ANNOTATION_LIMITS.perRun }, (_, i) => ({ annId: "a" + i })) });
  assert.match(addAnnotation(full, { caseId: "c1", expected: "x" }, { now: NOW, annId: "z" }).error, /too many/);
});

test("acceptResult：只能人在运行结束后把失败 / 出错标成可接受；全部可接受后整轮折算为通过", () => {
  const run = finishedRun([["passed"], ["failed"], ["error"]]);
  assert.equal(run.status, "error");
  const one = acceptResult(run, "c2", { now: NOW + 9 }).run;
  assert.equal(one.results[1].status, "accepted");
  assert.equal(one.results[1].acceptedBy, "user");
  assert.equal(one.status, "error", "还有出错的，整轮不通过");
  const all = acceptResult(one, "c3", { now: NOW + 10 }).run;
  assert.equal(all.status, "passed", "全部通过 / 可接受 → 整轮通过");
  assert.equal(runOutcome(all), "passed");
  const onlyFailed = acceptResult(finishedRun([["passed"], ["failed"]]), "c2", { now: NOW }).run;
  assert.equal(onlyFailed.status, "passed");
  assert.match(acceptResult(run, "c1", { now: NOW }).error, /only a failed or errored/);
  assert.match(acceptResult(run, "c9", { now: NOW }).error, /case not found/);
  assert.match(acceptResult(mkRun(), "c1", { now: NOW }).error, /finish the run/);
  assert.equal(recomputeFinishedStatus(mkRun()).status, "queued", "运行中的不动");
});

test("planReflow：按诊断分流（缺省 code）；环境问题不回流；显式 targets 覆盖；已回流的不再回；坏输入拒绝", () => {
  const run = finishedRun([
    ["failed", [], { kind: "design", reason: "d" }], ["failed", [], { kind: "requirement", reason: "r" }], ["failed", [], { kind: "env", reason: "e" }], ["failed"], ["passed"]
  ]);
  assert.deepEqual(planReflow(run).items, [{ caseId: "c1", to: "design" }, { caseId: "c2", to: "requirement" }, { caseId: "c4", to: "code" }], "env 不回流、通过的不回流、没诊断按 code");
  assert.deepEqual(planReflow(run, [{ caseId: "c3", to: "code" }, { caseId: "c1", to: "code" }]).items.map((i) => [i.caseId, i.to]), [["c1", "code"], ["c2", "requirement"], ["c3", "code"], ["c4", "code"]], "显式 targets 覆盖诊断，env 也能被人改落点");
  assert.match(planReflow(run, [{ caseId: "c5", to: "code" }]).error, /not a failed case/);
  assert.match(planReflow(run, [{ caseId: "c1", to: "moon" }]).error, /each target needs/);
  assert.match(planReflow(run, "x").error, /array/);
  assert.match(planReflow(mkRun()).error, /finish the run/);
  assert.match(planReflow(finishedRun([["passed"]])).error, /no failed case/);
  assert.match(planReflow(finishedRun([["failed", [], { kind: "env", reason: "e" }]])).error, /environment problems/);
  const sent = markReflowed(run, [{ caseId: "c1", to: "design" }], { now: NOW + 20, taskIds: [] });
  assert.equal(planReflow(sent).items.some((i) => i.caseId === "c1"), false, "已回流的不再出现");
});

test("buildFeedbackText：带需求名 / 设计版本 / 运行 / 实际与预期 / 框位置 / 证据文件；只写事实", () => {
  let run = finishedRun([["failed", ["step3.png"], { kind: "code", reason: "映射建议没出现" }, "找不到建议下拉"]]);
  run = addAnnotation(run, { caseId: "c1", shot: "step3.png", rect: { x: 0.1, y: 0.25, w: 0.5, h: 0.1 }, expected: "显示建议下拉" }, { now: NOW, annId: "a1" }).run;
  run = addAnnotation(run, { caseId: "c1", expected: "按钮和开关同一行" }, { now: NOW, annId: "a2" }).run;
  const text = buildFeedbackText(run, [{ caseId: "c1", to: "code" }], { title: "表单导入" });
  assert.match(text, /需求「表单导入」/);
  assert.match(text, /设计版本 v1/);
  assert.match(text, /运行 run-1/);
  assert.match(text, /用例「用例1」：不符；实际：找不到建议下拉/);
  assert.match(text, /初判（AI，code）：映射建议没出现/);
  assert.match(text, /1\. 预期：显示建议下拉（step3\.png 上 x10% y25% 宽50% 高10%）/);
  assert.match(text, /2\. 预期：按钮和开关同一行/);
  assert.match(text, /证据文件：step3\.png/);
  assert.doesNotMatch(text, /请你|必须|立刻/, "不带指令式措辞");
  assert.match(buildFeedbackText(Object.assign({}, run, { designVersion: 0 }), [{ caseId: "c1", to: "code" }], null), /设计版本 （未确认）/);
});

test("markReflowed：标记用例与批注已回流、记一条回流记录；不改入参；normalizeRun 保留回流记录", () => {
  let run = finishedRun([["failed"], ["failed"]]);
  run = addAnnotation(run, { caseId: "c1", expected: "x" }, { now: NOW, annId: "a1" }).run;
  const frozen = JSON.stringify(run);
  const out = markReflowed(run, [{ caseId: "c1", to: "code" }], { now: NOW + 30, taskIds: ["t1"] });
  assert.equal(JSON.stringify(run), frozen);
  assert.deepEqual([out.results[0].reflowed, out.results[0].reflowedTo, out.results[1].reflowed], [true, "code", undefined]);
  assert.equal(out.annotations[0].handled, true);
  assert.deepEqual(out.reflows, [{ at: NOW + 30, items: [{ caseId: "c1", to: "code" }], taskIds: ["t1"] }]);
  assert.deepEqual(normalizeRun(out).reflows, out.reflows);
  assert.equal(runSummary(out).reflowed, 1);
  assert.equal(runSummary(acceptResult(finishedRun([["failed"]]), "c1", { now: NOW }).run).accepted, 1);
});
// ── P5b：E2E 配置与自动触发 ────────────────────────────────────────────────────

test("normalizeE2eConfig：缺省 / 坏数据回默认（自动触发 + 手动驱动），字段被收敛", () => {
  assert.deepEqual(normalizeE2eConfig(undefined), E2E_DEFAULT_CONFIG);
  assert.deepEqual(normalizeE2eConfig({ trigger: "weird", driver: "selenium", executorSessionId: 5, baseUrl: null }), E2E_DEFAULT_CONFIG);
  assert.deepEqual(normalizeE2eConfig({ trigger: "manual", driver: "tabbit-cli", executorSessionId: " s1 ", baseUrl: " http://x " }), { trigger: "manual", driver: "tabbit-cli", executorSessionId: "s1", baseUrl: "http://x" });
});

test("cleanE2eConfigPatch：只改给了的字段；校验触发 / 驱动 / 执行器成员 / 被测地址；非手动驱动要有执行器", () => {
  const member = (id) => id === "session-exec";
  assert.deepEqual(cleanE2eConfigPatch({ trigger: "manual" }, undefined, member).value, Object.assign({}, E2E_DEFAULT_CONFIG, { trigger: "manual" }));
  const full = cleanE2eConfigPatch({ driver: "tabbit-cli", executorSessionId: "session-exec", baseUrl: "http://127.0.0.1:3250" }, undefined, member).value;
  assert.deepEqual(full, { trigger: "auto", driver: "tabbit-cli", executorSessionId: "session-exec", baseUrl: "http://127.0.0.1:3250" });
  assert.equal(cleanE2eConfigPatch({ baseUrl: "https://a.b/c" }, full, member).value.driver, "tabbit-cli", "只改地址不动驱动");
  assert.equal(cleanE2eConfigPatch({ baseUrl: "" }, full, member).value.baseUrl, "", "可清空地址");
  assert.match(cleanE2eConfigPatch({ trigger: "sometimes" }, undefined, member).error, /trigger must be/);
  assert.match(cleanE2eConfigPatch({ driver: "selenium" }, undefined, member).error, /driver must be/);
  assert.match(cleanE2eConfigPatch({ executorSessionId: "stranger" }, undefined, member).error, /project member/);
  assert.match(cleanE2eConfigPatch({ executorSessionId: 5 }, undefined, member).error, /string/);
  for (const bad of ["ftp://x", "javascript:alert(1)", "not a url", "http://" + "a".repeat(200)]) assert.match(cleanE2eConfigPatch({ baseUrl: bad }, undefined, member).error, /baseUrl/, bad);
  assert.equal(cleanE2eConfigPatch({ driver: "computer-use" }, undefined, member).value.executorSessionId, "");
  assert.equal(cleanE2eConfigPatch({ driver: "computer-use", executorSessionId: "session-exec" }, undefined, member).value.driver, "computer-use");
  assert.match(cleanE2eConfigPatch(null, undefined, member).error, /object/);
});

test("shouldAutoRun：任务全完工 + 设计已确认 + 没跑过 → 跑；各种不该跑的情形都给明确原因", () => {
  const view = (over) => Object.assign({ virtual: false, rerunPending: false, evidence: { taskTotal: 2, taskDone: 2, dirtyPrototypeCount: 0, latestRun: null } }, over || {});
  const auto = { trigger: "auto" };
  assert.deepEqual(shouldAutoRun(view(), auto, false), { run: true, reason: "first-run" });
  assert.deepEqual(shouldAutoRun(view({ rerunPending: true, evidence: { taskTotal: 2, taskDone: 2, dirtyPrototypeCount: 0, latestRun: { outcome: "failed" } } }), auto, false), { run: true, reason: "rerun" }, "回流返工完 → 重跑，即使对当前版本已有（失败的）运行");
  assert.equal(shouldAutoRun(view(), { trigger: "manual" }, false).reason, "trigger-manual");
  assert.equal(shouldAutoRun(view(), undefined, false).run, true, "没配置 = 默认自动");
  assert.equal(shouldAutoRun(view(), auto, true).reason, "run-open");
  assert.equal(shouldAutoRun(view({ evidence: { taskTotal: 0, taskDone: 0, dirtyPrototypeCount: 0, latestRun: null } }), auto, false).reason, "tasks-not-done", "没有任务不跑");
  assert.equal(shouldAutoRun(view({ evidence: { taskTotal: 2, taskDone: 1, dirtyPrototypeCount: 0, latestRun: null } }), auto, false).reason, "tasks-not-done");
  assert.equal(shouldAutoRun(view({ evidence: { taskTotal: 2, taskDone: 2, dirtyPrototypeCount: 1, latestRun: null } }), auto, false).reason, "design-unconfirmed", "设计没定不跑，哪怕要重跑");
  assert.equal(shouldAutoRun(view({ rerunPending: true, evidence: { taskTotal: 2, taskDone: 2, dirtyPrototypeCount: 1, latestRun: null } }), auto, false).reason, "design-unconfirmed");
  assert.equal(shouldAutoRun(view({ evidence: { taskTotal: 2, taskDone: 2, dirtyPrototypeCount: 0, latestRun: { outcome: "passed" } } }), auto, false).reason, "already-run", "已经跑过且没回流：不重复跑");
  assert.equal(shouldAutoRun(view({ evidence: { taskTotal: 2, taskDone: 2, dirtyPrototypeCount: 0, latestRun: { outcome: "error" } } }), auto, false).reason, "already-run", "出错的不自动重跑，避免循环");
  assert.equal(shouldAutoRun(view({ virtual: true }), auto, false).reason, "no-requirement");
  assert.equal(shouldAutoRun(null, auto, false).reason, "no-requirement");
});

test("buildRunBrief：带运行 / 需求 / 设计版本 / 被测地址 / 每条用例 / 上报方式", () => {
  const run = Object.assign(mkRun(), { driver: "tabbit-cli" });
  const text = buildRunBrief(run, { title: "表单导入" }, { baseUrl: "http://127.0.0.1:3250" });
  assert.match(text, /运行 run-1 · 需求「表单导入」 · 设计版本 v1 · 驱动 tabbit-cli/);
  assert.match(text, /被测地址：http:\/\/127\.0\.0\.1:3250/);
  assert.match(text, /c1\s+A/);
  assert.match(text, /c2\s+B/);
  assert.match(text, /whales_e2e_report/);
  assert.match(text, /同一次操作.*只做一次/);
  assert.match(text, /observations/);
  assert.match(text, /小改动.*高风险.*探索/);
  assert.match(text, /finish: true/);
  assert.doesNotMatch(buildRunBrief(run, null, undefined), /被测地址/, "没配地址就不写");
});