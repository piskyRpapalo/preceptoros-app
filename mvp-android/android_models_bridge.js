/* Android-only: the EXISTING model picker (#modelos-menu) gains the rack models, and the EXISTING Talk form and
 * thread (#form-chat, #hilo) talk to the chosen one. No second chat, no second orchestrator.
 * Every visible state comes from a native event (sent, loading, token, done, error, cancelled, speech start/end):
 * the crab (#talk-processing data-state), Acho (data-acho + sentence + voice) and the JSON say the same thing.
 */
(function(root){
 "use strict";
 const doc=root.document, native=root.PreceptorModelsNative;
 const menu=doc&&doc.getElementById("modelos-menu"), toggle=doc&&doc.getElementById("modelos-toggle");
 const form=doc&&doc.getElementById("form-chat"), thread=doc&&doc.getElementById("hilo");
 const crab=doc&&doc.getElementById("talk-processing");
 if(!native||typeof native.postMessage!=="function"||!menu||!form||!thread||doc.getElementById("rack-models"))return;
 const input=form.querySelector("textarea,input[type=text]");
 const el=(t,p)=>Object.assign(doc.createElement(t),p||{});
 const DEVICE_KEY="preceptoros.rack-model/1";
 const COLONY_KEY="preceptoros.colony-model/1";
 const HISTORY_KEY="preceptoros.android.device-talk/1";
 const PENDING_KEY="preceptoros.colony-pending/1";
 const inColony=()=>form.dataset.talkRoute==="private_orchestrator";
 const orchestrator={key:"colony/orchestrator",name:"Hexelion",device:"colony"};
 const isLocalModel=m=>m?.key?.startsWith("this-phone/")===true;
 const read=key=>{try{return JSON.parse(root.localStorage.getItem(key)||"null");}catch{return null;}};
 const saveValue=(key,value)=>{try{root.localStorage.setItem(key,JSON.stringify(value));}catch{/* private storage unavailable */}};
 const chooseKey=()=>inColony()?COLONY_KEY:DEVICE_KEY;
 const box=el("section",{id:"rack-models"});
 box.setAttribute("aria-labelledby","rack-models-title");
 const title=el("h4",{id:"rack-models-title",textContent:"Rack models"});
 const help=el("p",{id:"rack-models-help",className:"pie",textContent:"Choose the AI that answers in Talk. «this phone» models run here, offline; rack models run on the device shown. READY means loaded now. Only a completed answer from this APP marks it verified."});
 const setup=el("button",{type:"button",id:"rack-models-setup",textContent:"Connect to my rack"});
 const refresh=el("button",{type:"button",id:"rack-models-refresh",textContent:"Refresh models"});
 const list=el("div",{id:"rack-models-list",role:"radiogroup"});
 list.setAttribute("aria-labelledby","rack-models-title");
 const status=el("p",{id:"rack-model-status"});
 status.setAttribute("role","status");status.setAttribute("aria-live","polite");
 const json=el("pre",{id:"rack-model-json"});json.setAttribute("aria-label","Model state as JSON");
 const speakToggle=el("button",{type:"button",id:"rack-model-speak",textContent:"Read answers aloud"});
 speakToggle.setAttribute("aria-pressed","false");
 const ragToggle=el("button",{type:"button",id:"rack-model-rag",textContent:"Use my documents"});
 ragToggle.setAttribute("aria-pressed","false");
 const ragStatus=el("p",{id:"rack-model-rag-status",className:"pie"});
 const unload=el("button",{type:"button",id:"rack-model-unload",textContent:"Unload phone model"});
 const stop=el("button",{type:"button",id:"rack-model-stop",textContent:"Stop",hidden:true});
 for(const b of [setup,refresh,speakToggle,ragToggle,unload,stop])b.style.minHeight="44px";
 box.append(title,setup,refresh,list,status,speakToggle,ragToggle,unload,ragStatus,help);
 const diagnostics=el("details",{className:"model-available-catalog"});
 diagnostics.append(el("summary",{textContent:"Model connection details"}),json);
 box.append(diagnostics);
 const scopeSelector=menu.querySelector("#private-talk-switch");
 if(scopeSelector)scopeSelector.after(box);else menu.prepend(box);
 form.append(stop);

 // ---- one state, every reading ----
 const SAY={
  NO_MODEL:"Choose a model from the active Talk scope.",
  NOT_CONNECTED:"Not connected to your rack yet. Press Connect to my rack.",
  LISTING:"Reading available models…",
  STORED:"Colony · message stored. The model has not answered yet.",
  READY:"Selected: {m} · {d}.",
  SENT:"Question sent to {m}.",
  LOADING:"{m} is loading on {d}. The crab walks while it loads.",
  LOADING_LOCAL:"{m} is loading into this phone's memory. The crab walks while it loads.",
  GENERATING:"{m} is answering.",
  SPEAKING:"Reading the answer aloud.",
  DONE:"{m} answered.",
  CANCELLED:"Stopped. No more of this answer will arrive.",
  ERROR:"Not answered: {c}."
 };
 const CRAB={LOADING:"LOADING",LOADING_LOCAL:"LOADING",SENT:"LOADING",GENERATING:"GENERATING",SPEAKING:"SPEAKING"};
 const ACHO={NO_MODEL:"silent",NOT_CONNECTED:"needs_you",LISTING:"thinking",STORED:"waiting",READY:"ok",SENT:"thinking",LOADING:"thinking",LOADING_LOCAL:"thinking",
   GENERATING:"thinking",SPEAKING:"speaking",DONE:"ok",CANCELLED:"silent",ERROR:"uncertain"};
 let chosen=null,catalog=null,run=null,speaking=false;
 const savedHistory=read(HISTORY_KEY);
 const conversation=Array.isArray(savedHistory)?savedHistory.filter(m=>m&&["user","assistant"].includes(m.role)
   &&typeof m.content==="string"&&m.content.length<=65536).slice(-24):[];
 let pendingTurn=read(PENDING_KEY);
 function remember(role,content){
   if(!content)return;
   conversation.push({role,content});
   if(conversation.length>24)conversation.splice(0,conversation.length-24);
   saveValue(HISTORY_KEY,conversation);
 }
 const pub={};
 function show(state,extra){
   Object.keys(pub).forEach(k=>delete pub[k]);
   const active=chosen||(inColony()?orchestrator:null);
   Object.assign(pub,{state,scope:inColony()?"COLONY":"DEVICE",model:active?.key||null,device:active?.device||null},extra||{});
   const c=typeof pub.cause==="string"&&/^[a-z0-9_]{1,96}$/.test(pub.cause)?pub.cause:"unknown";
   status.textContent=SAY[state].replace("{m}",active?.name||"Mini").replace("{d}",active?.device||"").replace("{c}",c.replace(/_/g," "));
   status.dataset.state=state;status.dataset.acho=ACHO[state];status.dataset.scope=pub.scope;
   if(pub.cause)status.dataset.cause=c;else delete status.dataset.cause;
   json.textContent=JSON.stringify(pub,null,1);
   doc.dispatchEvent(new root.CustomEvent("acho:event",{detail:{
     id:"talk/model",scope:pub.scope,state,model:pub.model,device:pub.device,cause:pub.cause||null,
     sentence:status.textContent
   }}));
   if(crab){
     crab.dataset.state=CRAB[state]||"IDLE";
     crab.dataset.acho=ACHO[state];
     const label=doc.getElementById("talk-processing-label");
     if(label){label.hidden=!CRAB[state];label.textContent=CRAB[state]?status.textContent:"";}
   }
   stop.hidden=!(run||speaking);
 }
 const rid=()=>Array.from(root.crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,"0")).join("");
 const waiting=new Map();
 native.onmessage=evt=>{
   let d;try{d=JSON.parse(evt.data);}catch(e){return;}
   const h=waiting.get(d.id);if(h)h(d);
 };
 function ask(msg,handler){const id=rid();waiting.set(id,handler);native.postMessage(JSON.stringify(Object.assign({id},msg)));return id;}

 // ---- the picker ----
 function label(m){
   const local=m.where==="LOCAL_ANDROID";
   const parts=[m.name,local?"this phone":m.device,local?"local, offline":"rack",m.state];
   if(m.parameters)parts.push(m.parameters);
   if(m.size_gb)parts.push(m.size_gb+" GB");
   if(Array.isArray(m.capabilities))parts.push("declares: "+m.capabilities.join(", "));
   if(local&&m.memory)parts.push(m.memory.fits_now?"fits in free memory now":"not enough free memory now ("+m.memory.available_mb+" of "+m.memory.needs_mb+" MB)");
   if(local&&m.runner!=="PACKAGED")parts.push("runner not in this APK");
   parts.push(m.e2e?"verified from this APP":"not verified yet");
   parts.push(local?"no network":"needs network");
   return parts.join(" · ");
 }
 function setPickerLabel(){
   const caption=toggle.querySelector(".talk-action-label")||toggle;
   caption.textContent=chosen?chosen.name+" · "+chosen.device:inColony()?"Colony · Hexelion":"Device · Local Mini";
 }
 function paintList(){
   title.textContent=inColony()?"Colony models":"Device models";
   ragToggle.hidden=inColony();
   unload.hidden=inColony();
   ragStatus.hidden=inColony();
   list.textContent="";
   const mini=el("label",{className:"fila-switch"});
   const r0=el("input",{type:"radio",name:"rack-model",value:"",checked:!chosen});
   mini.append(r0,inColony()?" Hexelion · colony orchestrator":" Mini Orchestrator · local, deterministic");list.append(mini);
   r0.addEventListener("change",()=>{if(run){paintList();return;}chosen=null;save();setPickerLabel();show("NO_MODEL");});
   for(const m of (catalog&&catalog.models)||[]){
     if(isLocalModel(m)===inColony())continue;
     const row=el("label",{className:"fila-switch"});
     const r=el("input",{type:"radio",name:"rack-model",value:m.key,checked:!!chosen&&chosen.key===m.key,disabled:!m.chat});
     row.append(r," "+label(m)+(m.chat?"":" · not a chat model"));
     r.addEventListener("change",()=>{if(run){paintList();return;}chosen={key:m.key,name:m.name,device:m.device};save();
       setPickerLabel();show("READY");});
     list.append(row);
   }
   for(const d of (catalog&&catalog.devices)||[])if(d.state!=="ONLINE"){
     list.append(el("p",{className:"pie",textContent:d.id+" · OFFLINE · "+(d.cause||"").replace(/_/g," ")}));
   }
 }
 function save(){saveValue(chooseKey(),chosen);}
 function restoreChoice(){
   const saved=read(chooseKey());
   chosen=saved&&typeof saved.key==="string"&&typeof saved.name==="string"&&isLocalModel(saved)!==inColony()?saved:null;
   setPickerLabel();
 }
 root.PreceptorAndroidModelChoice=Object.freeze({isRack:inColony,busy:()=>!!run});
 doc.addEventListener("preceptoros:talk-scope",()=>{
   restoreChoice();paintList();show(chosen?"READY":"NO_MODEL");
 });
 restoreChoice();
 function load(){
   show("LISTING");
   ask({op:"list"},d=>{
     if(!d.ok){show(d.cause==="serve_not_configured"?"NOT_CONNECTED":"ERROR",{cause:d.cause});return;}
     catalog=d.catalog;
     paintHarness(catalog.harness);
     if(chosen&&!catalog.models.some(m=>m.key===chosen.key&&m.chat))chosen=null;
     paintList();
     setPickerLabel();
     show(chosen?"READY":"NO_MODEL",{models:catalog.models.length,chat_models:catalog.models.filter(m=>m.chat).length,
       devices:catalog.devices.map(x=>x.id+":"+x.state),rack_cause:d.rack_cause||null});
   });
 }
 setup.addEventListener("click",()=>ask({op:"configure"},d=>{if(d.configured)load();else show("NOT_CONNECTED",{cause:d.cause});}));
 refresh.addEventListener("click",load);
 function paintHarness(h){
   if(!h){ragStatus.textContent="";return;}
   ragStatus.textContent=h.files?("My documents: "+h.files+" files, "+h.passages+" passages on this phone."):
     "My documents: none yet. Put .md or .txt files in this APP's rag folder.";
   if(h.custom_instruction)ragStatus.textContent+=" Custom instruction active.";
 }
 ragToggle.addEventListener("click",()=>ragToggle.setAttribute("aria-pressed",String(ragToggle.getAttribute("aria-pressed")!=="true")));
 unload.addEventListener("click",()=>ask({op:"unload"},()=>load()));
 speakToggle.addEventListener("click",()=>speakToggle.setAttribute("aria-pressed",String(speakToggle.getAttribute("aria-pressed")!=="true")));

 // ---- Talk: the same form and thread ----
 function bubble(who,text,colony=false){
   const li=el("li",{className:who==="user"?"yo":"hexelion"});
   if(colony){li.dataset.ownerThread="true";li.classList.add("local");}
   const p=el("p",{textContent:text});li.append(p);thread.append(li);thread.scrollTop=thread.scrollHeight;return p;
 }
 for(const m of conversation)bubble(m.role,m.content);
 // Document capture runs before ANY listener on the form (the Mini router listens there): a chosen model owns the turn.
 doc.addEventListener("submit",e=>{
   const selected=chosen||(inColony()?orchestrator:null);
   if(e.target!==form||!selected||!input)return;
   e.preventDefault();e.stopImmediatePropagation();
   const text=input.value.trim();
   if(!text||run)return;
   const isLocal=isLocalModel(selected), model=selected.key;
   if(isLocal===inColony())return;
   if(!isLocal&&pendingTurn&&(pendingTurn.model!==model||pendingTurn.text!==text)){
     show("ERROR",{cause:"colony_retry_original_request"});return;
   }
   if(!isLocal&&!pendingTurn){
     pendingTurn={id:"app-"+rid(),model,text};
     saveValue(PENDING_KEY,pendingTurn);
   }
   input.value="";
   const question=bubble("user",text,!isLocal);
   const answer=bubble("assistant","",!isLocal);
   answer.parentNode.dataset.model=model;
   let got="";
   show("SENT");
   const message={role:"user",content:text};
   const request=isLocal?{op:"chat",modelo:model,mensajes:[...conversation.slice(-10),message],
     rag:ragToggle.getAttribute("aria-pressed")==="true"}:{op:"chat",modelo:model,mensajes:[message],request_id:pendingTurn.id};
   run=ask(request,d=>{
     const ev=d.ev||{};
     if(ev.e==="stored")show("STORED",{question_n:ev.n});
     else if(ev.e==="committed"&&!isLocal&&ev.request_id===request.request_id){
       got=ev.text;answer.textContent=got;
     }
     else if(ev.e==="loading")show(isLocal?"LOADING_LOCAL":"LOADING",isLocal?{available_mb:ev.available_mb,needs_mb:ev.needs_mb}:{});
     else if(ev.e==="thinking"){if(status.dataset.state!=="GENERATING")show("GENERATING");}
     else if(ev.e==="sources"){
       const ol=el("ol",{className:"pie"});ol.setAttribute("aria-label","Sources from my documents");
       for(const s of ev.sources||[])ol.append(el("li",{textContent:"["+s.n+"] "+s.file+" — "+s.excerpt}));
       if((ev.sources||[]).length)answer.parentNode.append(ol);
     }
     else if(ev.e==="token"){got+=ev.t;answer.textContent=got;thread.scrollTop=thread.scrollHeight;
       if(status.dataset.state!=="GENERATING")show("GENERATING");}
     else if(ev.e==="done"){run=null;waiting.delete(d.id);
       if(!isLocal&&(!ev.committed||ev.request_id!==request.request_id||ev.state!=="MEASURED")){
         input.value=text;show("ERROR",{cause:"colony_commit_unverified"});return;
       }
       if(isLocal){remember("user",text);remember("assistant",got);}
       else{pendingTurn=null;saveValue(PENDING_KEY,null);root.PreceptorPrivateTalkRoute?.syncHistory();}
       show("DONE",{tokens:ev.tokens,first_token_ms:ev.first_token_ms,total_ms:ev.total_ms,where:ev.where||"RACK",observed_model:ev.model||null,tokens_per_s:ev.tokens_per_s});
       if(chosen&&catalog){const m=catalog.models.find(x=>x.key===chosen.key);if(m)m.e2e={at:ev.at};}
       if(speakToggle.getAttribute("aria-pressed")==="true")speak(got);}
     else if(ev.e==="error"||ev.e==="cancelled"){run=null;waiting.delete(d.id);
       if(!got)answer.parentNode.remove();
       if(!isLocal){
         input.value=text;
         question.parentNode.remove();
         if(got)answer.parentNode.remove();
         if(ev.replayed&&ev.cause!=="stream_outcome_unknown"){pendingTurn=null;saveValue(PENDING_KEY,null);}
       }
       show(ev.e==="error"?"ERROR":"CANCELLED",ev.e==="error"?{cause:ev.cause,available_mb:ev.available_mb,needs_mb:ev.needs_mb}:{});}
   });
   show("SENT");
 },true);
 function speak(text){
   ask({op:"speak",texto:text.slice(0,3800)},d=>{
     const ev=d.ev||{};
     if(ev.e==="speak_start"){speaking=true;show("SPEAKING");}
     else if(ev.e==="speak_done"||ev.e==="speak_stopped"){speaking=false;waiting.delete(d.id);show("DONE");}
     else if(ev.e==="speak_error"){speaking=false;waiting.delete(d.id);show("ERROR",{cause:ev.cause});}
   });
 }
 stop.addEventListener("click",()=>{
   if(run)ask({op:"cancel"},()=>{});
   if(speaking)ask({op:"stop_speech"},()=>{});
 });
 show(chosen?"READY":"NO_MODEL");
 ask({op:"status"},d=>{paintHarness(d.harness);load();});
})(typeof window!=="undefined"?window:globalThis);
