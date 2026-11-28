"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const E=require("../interface/evidence_chip.js");
test("legacy personal message without correlation adds no metadata",()=>{
  assert.equal(E.talkFields({kind:"person"}),null);
});
test("external route without attestation never claims identity or authorization",()=>{
  const p=E.talkFields({kind:"external",state:"AUTHENTICATED",identity_state:"VERIFIED",authorization_state:"AUTHORIZED"});
  assert.equal(p.identity,"NO_DATA");assert.equal(p.authorization,"NO_DATA");
  assert.match(p.text,/Reported state: AUTHENTICATED/);assert.match(p.text,/host attestation not projected/);
});
test("safe correlation preserves reply, mission, receipt and source without asserting delivery",()=>{
  const p=E.talkFields({kind:"external",message_id:"orquesta:12",in_reply_to:"orquesta:11",mission_id:"R3-TALK-02",
    receipt_ref:"receipt:12",source:"orquesta",state:"DELIVERED_TO_THREAD"});
  assert.equal(p.fields.in_reply_to,"orquesta:11");assert.equal(p.fields.mission_id,"R3-TALK-02");
  assert.match(p.text,/Receipt reference: receipt:12/);assert.match(p.text,/Reported state: DELIVERED_TO_THREAD/);
  assert.doesNotMatch(p.text,/Identity and authorization: VERIFIED/);
});
test("unsafe or oversized references are not projected",()=>{
  const p=E.talkFields({kind:"external",source:"https://invalid/private",message_id:"<tag>",mission_id:"x".repeat(97)});
  assert.deepEqual(p.fields,{});
});
test("same evidence text in existing row and machine dataset",()=>{
  const el={dataset:{},text:"",append(x){this.text+=x;}};
  E.talkMeta(el,{kind:"external",message_id:42,mission_id:"R3-TALK-01"});
  const p=JSON.parse(el.dataset.talkEvidence);
  assert.equal(p.fields.message_id,"42");assert.equal(el.text," · "+p.text);
});
test("keyboard navigation stays inside history and handles selection boundaries",()=>{
  const rows=[{}, {}, {}];
  assert.equal(E.historyTarget(rows,null,"ArrowDown"),rows[0]);
  assert.equal(E.historyTarget(rows,rows[1],"ArrowUp"),rows[0]);
  assert.equal(E.historyTarget(rows,rows[2],"ArrowDown"),rows[2]);
  assert.equal(E.historyTarget(rows,null,"End"),rows[2]);
  assert.equal(E.historyTarget(rows,rows[2],"Home"),rows[0]);
  assert.equal(E.historyTarget(rows,null,"Enter"),null);
  assert.equal(E.historyTarget([],null,"ArrowDown"),null);
});
test("voice reads the same visible sender, message and evidence in order",()=>{
  const row={children:[{textContent:"ORC-01"},{textContent:"Hello"},{textContent:"Mission: R3-TALK-01"}]};
  assert.equal(E.visiblePhrase(row),"ORC-01. Hello. Mission: R3-TALK-01");
  assert.equal(E.visiblePhrase({children:[],textContent:"local message"}),"local message");
});

test("executor host reference is reported, never independently verified by UI",()=>{
  const m={kind:"external",source:"talk-agent-sshsig",n:42,message_id:42,in_reply_to:41,mission_id:"a".repeat(32),operation_id:"b".repeat(32),auth_ref:7,from:"orc-01",to:"orc-02"};
  const p=E.talkFields(m);assert.equal(p.host_reference,"REPORTED");assert.equal(p.fields.auth_ref,"7");assert.equal(p.fields.from,"orc-01");assert.equal(p.identity,"NO_DATA");
  for(const bad of [{auth_ref:0},{message_id:43},{source:"user-text"},{from:"invalid name"},{in_reply_to:42},{mission_id:"R3-TALK-02"},{operation_id:"bad"}])assert.equal(E.talkFields({...m,...bad}).host_reference,"NO_DATA");
});
