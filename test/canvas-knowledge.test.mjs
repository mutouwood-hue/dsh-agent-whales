import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createCanvasKnowledge, overlap } from "../lib/canvas-knowledge.js";

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "canvas-context-"));
  const file = join(dir, "knowledge.json");
  const calls = [], posted = [], graph = [];
  const row = { projectId:"p", main:"main", source:"other", id:"child", title:"移动端", relay:false, tasks:[], mainTasks:[], peers:[] };
  const state = { live:true, model:"default", seq:1, output:{ duty:"核对流程", refs:["m1"] } };
  const create = () => createCanvasKnowledge({
    file, graph: () => graph, onError(e) { throw e; }, delay:100000,
    read: async id => ({ title:id, events:[{type:"request/header",data:{header:{config:{provider:"p",model:"offline-main"}}}}],
      rows:[{role:"user",seq:state.seq,text:"只在输入出现的消息原文"+state.seq}],trace:[] }),
    agent: id => id === "main" && state.live ? { steer() {}, session:{ requestHeader:()=>({ config:{provider:"p",model:state.model} }) } } : null,
    llm: () => ({ listProviders:()=>[{id:"p"}],listModels:()=>[{id:"choice"}],async *stream(req) {
      calls.push(req);
      if (state.hold) await state.hold;
      yield { type:"text-delta",text: JSON.stringify(state.output) };
    } }),
    notify: (main, text) => posted.push({main,text})
  });
  const service = create();
  t.after(()=>{ service.stop(); rmSync(dir,{recursive:true,force:true}); });
  const add = async () => { graph.push(row); service.reconcile(); await service.drain(); };
  return { row, service, graph, state, calls, posted, create, file, add };
}

test("普通进展静默、相同证据不重复推理、重要变化只投递一次、冲突随任务解除", async t => {
  const { row,service,calls,posted,state,add,file }=fixture(t);
  await add();
  assert.equal(posted.length,1);
  const turn = async () => { service.event("child","turn/end"); await service.drain(); };
  await turn();
  assert.equal(calls.length,1);
  state.seq++;
  state.output={progress:"完成排查",refs:["m2"]};
  await turn();
  assert.equal(posted.length,1);
  assert.equal(service.view("p")[0].progress,"完成排查");
  state.seq++;
  state.output={blocker:"缺少接口文档",refs:["m3"]};
  await turn();
  await turn();
  assert.equal(posted.length,2);
  row.tasks=[{taskId:"T1",writeScopes:["src/form"]}];
  row.mainTasks=[{taskId:"T2",writeScopes:["src/form/view.ts"]}];
  service.reconcile();
  await service.drain();
  assert.match(posted.at(-1).text,/写入范围重叠/);
  assert.equal(posted.length,3);
  row.mainTasks[0].status="completed";
  service.reconcile();
  await service.drain();
  assert.equal(service.view("p")[0].conflict,"");
  assert.equal(posted.length,3);
  assert.ok(!readFileSync(file,"utf8").includes("只在输入出现的消息原文"));
});

test("撤销时丢弃在途摘要，断开重连不复用旧授权", async t => {
  const {row,service,state,graph,posted,calls}=fixture(t);
  let resume;
  state.hold = new Promise(resolve=>{resume=resolve;});
  graph.push(row);
  service.reconcile();
  const drained = service.drain();
  await new Promise(resolve=>setImmediate(resolve));
  graph.pop();
  service.reconcile();
  assert.ok(calls[0].signal.aborted);
  resume();
  await drained;
  assert.deepEqual(service.view("p"),[]);
  assert.equal(posted.length,0);
  graph.push({...row,relay:true});
  service.reconcile();
  await service.drain();
  assert.equal(posted.length,1);
  assert.match(posted[0].text,/允许互发/);
});

test("离线主对话使用自己的日志路由，恢复后投递，项目覆盖可持久化和清除", async t => {
  const {service,state,calls,posted,create,add}=fixture(t);
  state.live=false;
  await add();
  assert.equal(calls[0].model,"offline-main");
  assert.equal(posted.length,0);
  state.live=true;
  service.event("main","turn/start");
  service.event("main","user/message");
  assert.equal(posted.length,1);
  const project = {projectId:"p",mainSessionId:"main"};
  await service.action(project,{model:{provider:"p",model:"choice"}});
  await service.drain();
  service.stop();
  const next=create();
  t.after(()=>next.stop());
  assert.equal((await next.action(project,{})).model.model,"choice");
  state.model="main-next";
  await next.action(project,{model:null});
  await next.drain();
  assert.equal(calls.at(-1).model,"main-next");
  assert.equal(posted.length,1);
});

test("无可核实引用时保留上次摘要，不把模型推测写入背景", async t => {
  const {service,state,posted,add}=fixture(t);
  await add();
  state.output={impact:"推测",refs:["unknown"]};
  state.seq++;
  service.event("child","turn/end");
  await service.drain();
  assert.equal(service.view("p")[0].error,"model");
  assert.equal(service.view("p")[0].duty,"核对流程");
  assert.equal(posted.length,1);
});

test("相似前缀和有序依赖不会触发写入冲突", () => {
  const a={taskId:"a",writeScopes:["src/auth"]};
  assert.equal(overlap([a],[{taskId:"b",writeScopes:["src/author"]}]),"");
  assert.equal(overlap([a],[{taskId:"b",writeScopes:["src/auth/file"],blockedBy:["a"]}]),"");
});
