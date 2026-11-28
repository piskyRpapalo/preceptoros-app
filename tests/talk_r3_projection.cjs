"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const source=fs.readFileSync(path.join(__dirname,"../interface/conversacion.js"),"utf8");
function element(){
  return {children:[],dataset:{},attrs:{},textContent:"",
    appendChild(x){this.children.push(x);return x;},
    setAttribute(k,v){this.attrs[k]=v;},removeAttribute(k){delete this.attrs[k];},
    scrollIntoView(){},contains(){return false;},querySelector(sel){const m=sel.match(/data-n="(\d+)"/);return m?this.children.find(x=>x.dataset.n===m[1]):null;},
    querySelectorAll(){return [];},get lastElementChild(){return this.children.at(-1);}};
}
function message(n,from="fixture-one",text="same"){
  return {n,from,name:from,kind:"external",text,t:"2026-11-28T18:00:00Z",seal:"DECLARADO"};
}
function setup(profile="private_rack"){
  const list=element(),status=element();
  let batch=[],last=0,reads=0,hidden=0;
  const doc={readyState:"complete",getElementById(id){return id==="hilo"?list:id==="conv-destinos"?status:null;},
    createElement:element,createTextNode(textContent){return {textContent};}};
  const ctx={document:doc,PreceptorProfile:profile,fetch:async()=>{reads++;return {ok:true,json:async()=>({
    schema:"preceptoros.multipreceptor/1",state:"MEASURED",destinations:[],messages:batch,last,hidden})};}};
  ctx.window=ctx;vm.runInNewContext(source,ctx);
  return {ctx,list,reads:()=>reads,set(messages,cursor,omitted=0){batch=messages;last=cursor;hidden=omitted;},sync:()=>ctx.PreceptorConversacion.sync(),
    ids:()=>list.children.map(x=>x.dataset.n)};
}
test("repeated ledger id within one response renders once",async()=>{
  const f=setup();f.set([message(1),message(1),message(2,"fixture-two")],2);
  await f.sync();assert.deepEqual(f.ids(),["1","2"]);
});
test("identical text from distinct ledger events remains distinct",async()=>{
  const f=setup();f.set([message(1),message(2,"fixture-two")],2);
  await f.sync();assert.deepEqual(f.ids(),["1","2"]);
});
test("refresh does not duplicate previous events and preserves a later mission message",async()=>{
  const f=setup();f.set([message(1)],1);await f.sync();
  f.set([message(1),message(2,"fixture-two","later")],2);await f.sync();
  assert.deepEqual(f.ids(),["1","2"]);
});
test("personal profile does not read private thread",async()=>{
  const f=setup("personal_mvp");f.set([message(1)],1);
  const result=await f.sync();assert.equal(result.cause,"personal_profile_shared_thread_denied");
  assert.equal(f.reads(),0);assert.deepEqual(f.ids(),[]);
});

test("incremental overflow records an explicit gap without inventing missing events",async()=>{
  const f=setup();f.set([message(1)],1);await f.sync();
  f.set([message(4),message(5)],5,2);await f.sync();
  assert.deepEqual(f.ids(),["1",undefined,"4","5"]);
  assert.equal(f.list.children[1].dataset.cause,"history_window_truncated");
  assert.equal(f.list.children[1].dataset.state,"NO_DATA");
  assert.match(f.list.children[1].textContent,/2 messages omitted since last refresh/);
  f.set([message(6)],6);await f.sync();
  assert.deepEqual(f.ids(),["1",undefined,"4","5","6"]);
});
test("conflicting duplicate event rejects batch and allows retry at previous cursor",async()=>{
  const f=setup();f.set([message(1)],1);await f.sync();
  f.set([message(2,"one","a"),message(2,"one","b")],2);
  const result=await f.sync();assert.equal(result.cause,"history_event_conflict");
  assert.deepEqual(f.ids(),["1"]);
  f.set([message(2,"one","a")],2);await f.sync();
  assert.deepEqual(f.ids(),["1","2"]);
});
