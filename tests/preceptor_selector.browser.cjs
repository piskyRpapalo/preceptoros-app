'use strict';
const assert=require('node:assert/strict');
const puppet=require(process.env.PUPPETEER_MODULE||'puppeteer');
(async()=>{
 const browser=await puppet.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox']});
 try{
 for(const base of process.argv.slice(2)){
  for(const width of [390,1280]){
   const page=await browser.newPage();await page.setViewport({width,height:820});
   const errors=[];const posts=[];
   page.on('pageerror',e=>{if(e.stack?.includes('preceptor_selector'))errors.push(e.message);});
   page.on('request',r=>{if(r.method()==='POST')posts.push(r.url());});
   await page.goto(base,{waitUntil:'domcontentloaded'});
   const b=key=>'[data-selector-key="'+key+'"]';
   await page.waitForSelector(b('Agents'),{visible:true});
   const click=key=>page.$eval(b(key),n=>n.click());
   await click('Agents');await click('Preceptor');
   assert.ok(await page.$(b('Dots')));
   await click('Hexelion');await click('Colony');
   const layout=await page.evaluate(()=>{
    const rail=document.querySelector('.preceptor-selector-rail');
    const order=[...rail.querySelectorAll('button')].map(n=>n.dataset.selectorKey);
    return {placed:order.indexOf('Device')===order.indexOf('Hexelion')+1&&order.indexOf('Colony')===order.indexOf('Device')+1,
            valid:rail.querySelectorAll('[aria-label^="SWARM "]').length===12,overflow:document.documentElement.scrollWidth>innerWidth};
   });
   assert.deepEqual(layout,{placed:true,valid:true,overflow:false});
   await click('A');await click('NEXO');
   assert.equal(await page.$eval(b('A'),n=>n.getAttribute('aria-pressed')),'true');
   const coords=await page.$eval('.preceptor-selector-rail',rail=>{
    rail.scrollLeft=0;const r=rail.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};
   });
   await page.mouse.move(coords.x,coords.y);await page.mouse.wheel({deltaY:450});
   await page.waitForFunction(()=>document.querySelector('.preceptor-selector-rail').scrollLeft>0);
   await click('Review draft');
   assert.equal(await page.$eval('#orchestrator-contract',n=>n.open),true);
   assert.match(await page.$eval('#orchestrator-contract-preview',n=>n.value),/Colony SWARM: A, NEXO/);
   await page.type('#orchestrator-contract-origin','Local model host');
   await page.type('#orchestrator-contract-md','profiles/orchestrator.md');
   await page.type('#orchestrator-contract-harness','harness/review.md');
   await page.click('#orchestrator-contract-form button');
   const draft=JSON.parse(await page.$eval('#orchestrator-contract-preview',n=>n.value));
   assert.equal(draft.server_label,'Local model host');
   assert.equal(draft.name,'Hexelion');
   assert.deepEqual(errors,[]);assert.deepEqual(posts,[]);
   console.log(width,base,'PASS');
   await page.close();
  }
 }
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
