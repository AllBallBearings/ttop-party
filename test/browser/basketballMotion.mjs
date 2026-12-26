import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from '../plinth/browser/run-e2e.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
const server=await serve(),url='http://127.0.0.1:'+server.address().port+'/public/index.html?solo=1&debug=1';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']});
try{
 for(const [size,blocked,presentation] of [[2,false,'realistic'],[5,false,'realistic'],[2,false,'arcade'],[2,true,'realistic']]){
  const context=await browser.newContext({viewport:{width:1100,height:800}}),page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/Shader Error|WebGL: INVALID_OPERATION/.test(m.text()))errors.push(m.text());});
  if(blocked)await page.route('**/motions.json',route=>route.abort());
  await page.goto(url);await page.waitForSelector('#roleBadge:text("SOLO")');
  if(await page.locator('#nextToGamesBtn').isVisible())await page.click('#nextToGamesBtn');
  await page.click('.game-card-option[aria-label="Trademarked Basketball League Live Jam Dos Mil Veintisiete"]');
  await page.selectOption('[data-basketball-option="presentation"]',presentation);
  await page.selectOption('[data-basketball-option="teamSize"]',String(size));
  await page.selectOption('[data-basketball-option="bigHeads"]','false');
  await page.click('#startGameBtn');
  await page.waitForSelector('body.tabletop-basketball-active #lobbyModal.hidden',{state:'attached'});
  await page.waitForFunction(n=>{let count=0;window.__tabletop.arTracker.boardRoot.traverse(o=>{if(o.isSkinnedMesh)count++});return count===n*9;},size*2,{timeout:30000});
  if(!blocked)await page.waitForFunction(n=>{let count=0;window.__tabletop.arTracker.boardRoot.traverse(o=>{if(o.userData.recordedMotion?.poseCount>5)count++});return count===n},size*2,{timeout:30000});
  if(blocked){await page.waitForTimeout(800);assert.equal(await page.evaluate(()=>{let n=0;window.__tabletop.arTracker.boardRoot.traverse(o=>{if(o.userData.recordedMotion)n++});return n}),0);}
  else {
   const read=()=>page.evaluate(()=>{const poses=[];window.__tabletop.arTracker.boardRoot.traverse(o=>{if(o.userData.recordedMotion){let arm,morph; o.traverse(b=>{if(b.isBone&&b.name==='upperarm_r')arm=b.quaternion.toArray();if(b.isSkinnedMesh&&b.morphTargetInfluences?.length===3&&!morph)morph=b.morphTargetInfluences.slice()});poses.push({...o.userData.recordedMotion,arm,morph,y:o.position.y})}});return poses});
   const a=await read();await page.waitForTimeout(500);const b=await read();
   assert.equal(b.length,size*2);assert.ok(b.every((v,i)=>v.poseCount>a[i].poseCount&&v.phase>=0&&v.phase<=1&&v.arm.every(Number.isFinite)&&Number.isFinite(v.y)));
   assert.ok(b.some((v,i)=>v.arm.some((q,j)=>Math.abs(q-a[i].arm[j])>.01)), 'actual pose changes over time');
   assert.ok(b.every(v=>v.morph?.length===3));assert.ok(new Set(b.map(v=>JSON.stringify(v.morph))).size>1,'distinct genuine per-player face morphs');
   await page.addStyleTag({content:'pre{display:none!important}'});
   if(size===2&&presentation==='realistic'){
    await page.getByRole('button',{name:'TV CAM',exact:true}).click().catch(()=>{});
    // Capture the actual live browser (no synthesized frames, no fake pose).
    if(process.env.MOTION_CAPTURE_DIR){
     const dir=process.env.MOTION_CAPTURE_DIR;await mkdir(dir,{recursive:true});
     await page.screenshot({path:dir+'/motion-2v2.png'});
     // Copy the actual drawing buffer directly after each render. Headless
     // Chromium may not emit CDP screencast frames; this captures real output.
     await page.evaluate(()=>{const t=window.__tabletop.arTracker,r=t.renderer,original=r.render.bind(r),c=document.createElement('canvas');c.width=880;c.height=640;const ctx=c.getContext('2d');window.__recordedFrames=[];let last=0;r.render=(...args)=>{const v=original(...args),now=performance.now();if(now-last>=70&&window.__recordedFrames.length<150){last=now;ctx.drawImage(r.domElement,0,0,c.width,c.height);window.__recordedFrames.push({timestamp:now/1000,data:c.toDataURL('image/jpeg',.78)});}return v;};});
     const shot=page.locator('#shootBtn'),box=await shot.boundingBox();
     if(box){await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();await page.waitForTimeout(320);await page.mouse.up();}
     await page.waitForTimeout(6000);
     const captured=await page.evaluate(()=>window.__recordedFrames);const frames=[];
     for(let i=0;i<captured.length;i++){const file='frame-'+String(i).padStart(4,'0')+'.jpg';frames.push({timestamp:captured[i].timestamp,file});await writeFile(dir+'/'+file,Buffer.from(captured[i].data.split(',')[1],'base64'));}
     await writeFile(dir+'/frames.json',JSON.stringify(frames));console.log('capture frames',frames.length);
    }
   }
   console.log('live poses',size,b.map(x=>({clip:x.clip,phase:x.phase,frames:x.poseCount,contacts:x.contacts})));
  }
  assert.deepEqual(errors,[]);console.log('PASS',presentation,size+'v'+size,blocked?'blocked recorded data fallback':'recorded motion');await context.close();
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
