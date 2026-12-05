/* Talk selector: candidates and contracts only; never routes, connects or sends. */
(() => {
  'use strict';
  const d=document, id=x=>d.getElementById(x);
  const dock=id("talk-preceptor-selector"), help=id("mvp-first-run-talk-help");
  const contract=id("orchestrator-contract"), ops=id("tab-cuaderno");
  if(!dock||!contract||!ops) return;
  const rail=d.createElement("div");
  rail.className="preceptor-selector-rail";
  rail.setAttribute("role","group");
  rail.setAttribute("aria-label","Talk plan selector");
  dock.append(rail);
  const svgPaths={
    Agents:"M12 6l-7 11h14zM12 3v3M5 17v4m14-4v4",
    Preceptor:"M2 9l10-5 10 5-10 5zM6 11v5q6 4 12 0v-5m4-2v7",
    Colony:"M12 3l9 5v8l-9 5-9-5V8zM3 8l9 5 9-5m-9 5v8",
    Device:"M6 6h12v12H6zM9 9h6v6H9zM8 3v3m8-3v3M8 18v3m8-3v3M3 8h3m12 0h3M3 16h3m12 0h3",
    Hexelion:"M12 3l8 5v8l-8 5-8-5V8zM8 8l8 8m0-8-8 8",
    Dots:"M5 12h.1m6.9 0h.1m6.9 0h.1"
  };
  const roles=["A","B","C","D","E","F","G","I","J","K","ACHO","NEXO"];
  const team=new Set();
  let step="root", scope="", preceptor="", deviceOrigin="";
  const result=id("orchestrator-contract-preview"), status=id("orchestrator-contract-status");
  const showContract=()=>{
    const docs=d.querySelector('input[name="ops-view"][value="documents"]');
    ops.click();
    docs?.click();
    contract.open=true;
    id("orchestrator-contract-name").focus();
  };
  function button(label, tap, opts={}) {
    const b=d.createElement("button");
    b.type="button"; b.textContent=label; b.dataset.selectorKey=opts.key||label;
    if(opts.expanded!=null) b.setAttribute("aria-expanded",String(opts.expanded));
    if(opts.pressed!=null) b.setAttribute("aria-pressed",String(opts.pressed));
    if(opts.aria) b.setAttribute("aria-label",opts.aria);
    if(svgPaths[label]){
      const ns="http://www.w3.org/2000/svg", s=d.createElementNS(ns,"svg"), p=d.createElementNS(ns,"path");
      s.setAttribute("viewBox","0 0 24 24");s.setAttribute("aria-hidden","true");p.setAttribute("d",svgPaths[label]);s.append(p);b.prepend(s);
    }
    b.addEventListener("click",tap);
    rail.append(b);return b;
  }
  function focus(key){
    const target=[...rail.children].find(n=>n.dataset.selectorKey===key);
    target?.focus({preventScroll:true});
    const r=rail.getBoundingClientRect(), t=target?.getBoundingClientRect();
    if(t&&t.right>r.right) rail.scrollLeft+=t.right-r.right+8;
    if(t&&t.left<r.left) rail.scrollLeft-=r.left-t.left+8;
  }
  function move(next,key){step=next;scope="";paint(key);}
  function open(w,key){scope=scope===w?"":w;paint(scope?key:(w==="colony"?"Colony":"Device"));}
  function back(){
    if(scope){const key=scope==="colony"?"Colony":"Device";scope="";paint(key);}
    else if(step==="plan")move("preceptor",preceptor);
    else if(step==="preceptor")move("categories","Preceptor");
    else move("root","Agents");
  }
  function fit(){
    const agents=rail.querySelector('[data-selector-key="Agents"]');
    if(!agents)return;
    agents.hidden=false;
    if(step!=="root"&&rail.scrollWidth>rail.clientWidth+2&&d.activeElement!==agents)agents.hidden=true;
  }
  new ResizeObserver(fit).observe(rail);
  function paint(key){
    const prior=rail.scrollLeft;
    rail.replaceChildren();
    if(step!=="root")button("‹",back,{key:"back",aria:"Back to previous step"});
    button("Agents",()=>step==="root"?move("categories","Preceptor"):move("root","Agents"),{expanded:step!=="root"});
    if(step!=="root")button("Preceptor",()=>move("preceptor","Hexelion"),{expanded:step==="preceptor"||step==="plan"});
    if(step==="preceptor"){
      for(const name of ["Hexelion","Dots"]) button(name,()=>{preceptor=name;move("plan","Colony");},{aria:name+" (plan reference)"});
      button("Create orchestrator",showContract);
    }
    if(step==="plan"){
      button(preceptor,()=>move("preceptor",preceptor),{pressed:true});
      const device=()=>button("Device",()=>open("device","All"),{expanded:scope==="device"});
      if(scope==="colony")device();
      button("Colony",()=>open("colony","A"),{expanded:scope==="colony"});
      if(scope==="colony")for(const name of roles)button(name,()=>{team.has(name)?team.delete(name):team.add(name);paint(name);},{pressed:team.has(name),aria:"SWARM "+name});
      if(scope!=="colony")device();
      if(scope==="device")for(const name of ["All","This device"])button(name,()=>{
        deviceOrigin=name;paint(name);
        status.textContent="Device scope selected for the draft. No model connection was changed.";
        id("talk-selector-status").textContent="No verified model catalog in this selector.";
      },{pressed:deviceOrigin===name});
      button("Review draft",()=>{
        id("orchestrator-contract-name").value ||= preceptor;
        result.value=["Preceptor: "+preceptor,"Colony SWARM: "+([...team].join(", ")||"None"),"Device scope: "+(deviceOrigin||"None"),"No connections or context sharing authorized."].join("\n");
        status.textContent="Plan draft only. No message was sent.";
        showContract();
      });
    }
    fit();
    rail.scrollLeft=prior;
    if(key)focus(key);
  }
  rail.addEventListener("wheel",e=>{
    if(e.ctrlKey||e.metaKey||!e.cancelable||rail.scrollWidth<=rail.clientWidth+1)return;
    const step=Math.abs(e.deltaX)>=Math.abs(e.deltaY)?e.deltaX:e.deltaY;
    if(!step)return;
    e.preventDefault();
    rail.scrollBy({left:step*(e.deltaMode===1?18:e.deltaMode===2?rail.clientWidth:1),behavior:"instant"});
  },{passive:false});
  rail.addEventListener("keydown",e=>{
    if(e.key==="Escape"&&step!=="root"){e.preventDefault();back();}
  });
  let drag=null,skip=false;
  rail.addEventListener("pointerdown",e=>{
    if(e.pointerType==="mouse"&&e.button===0&&rail.scrollWidth>rail.clientWidth){
      drag={id:e.pointerId,x:e.clientX,left:rail.scrollLeft,moved:false};skip=false;
    }
  });
  rail.addEventListener("pointermove",e=>{
    if(drag?.id!==e.pointerId||(!drag.moved&&Math.abs(e.clientX-drag.x)<8))return;
    if(!drag.moved){drag.moved=true;rail.setPointerCapture(e.pointerId);}
    rail.scrollLeft=drag.left+drag.x-e.clientX;e.preventDefault();
  });
  for(const type of ["pointerup","pointercancel"])rail.addEventListener(type,()=>{skip=!!drag?.moved;drag=null;});
  rail.addEventListener("click",e=>{if(skip&&e.detail){skip=false;e.stopImmediatePropagation();e.preventDefault();}},true);
  if(help)buttonInDock("Help",()=>help.click());
  function buttonInDock(label,fn){
    const b=d.createElement("button");b.type="button";b.textContent=label;b.onclick=fn;dock.append(b);
  }
  id("orchestrator-contract-form").addEventListener("submit",e=>{
    e.preventDefault();
    const get=key=>id("orchestrator-contract-"+key).value.trim();
    const name=get("name"), server=get("origin"), md=get("md"), harness=get("harness");
    if(!name||!server||!md||!harness){status.textContent="Enter a server name, an MD reference and a harness reference.";return;}
    result.value=JSON.stringify({kind:"orchestrator_contract_draft",name,server_label:server,md_reference:md,harness_reference:harness},null,2);
    status.textContent="Contract draft generated in this view. No connection or permissions were created.";
    result.focus();
  });
  paint();
})();
