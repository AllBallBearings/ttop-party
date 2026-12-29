import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {chromium} from 'playwright';
import {serve} from '../plinth/browser/run-e2e.mjs';
const server=await serve(),url='http://127.0.0.1:'+server.address().port+'/public/index.html?solo=1&debug=1';
const output=process.env.CRASHOUT_SHOTS;let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 const results=[];
 for(const style of (process.env.CRASHOUT_ONLY?[process.env.CRASHOUT_ONLY]:['voxel','realistic'])){
  console.log('Starting review:',style);
  const page=await browser.newPage({viewport:{width:960,height:600},deviceScaleFactor:1});const errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.text().includes('Shader Error')||m.text().includes('using simplified body'))errors.push(m.text());});
  page.on('console', m=>{ if(m.type()==='error') console.log(style,m.text().slice(0,300)); });
  await page.addInitScript(()=>{
    const raf=requestAnimationFrame.bind(window);
    window.requestAnimationFrame=cb=>setTimeout(()=>raf(cb),500);
  });
  await page.goto(url);await page.waitForSelector('#roleBadge.is-host');
  await page.click('#stepTabBoard');await page.click('#setupModeBtn');await page.click('#stepTabGames');
  await page.click('.game-card-option[aria-label="Crashout"]');
  await page.check('input[name="crashout-style"][value='+style+']');
  await page.click('#stepTabLaunch');await page.click('#startGameBtn');await page.waitForSelector('[data-crashout=ready]');console.log(style,'launched');
  await page.waitForFunction(()=>{const c=window.__tabletop.crashoutClient;return c?.vehicles?.length>=18&&c.vehicles.every(v=>v.assetReady&&v.mesh?.parent);},null,{timeout:60000});
  // Wait for async models and real environment.
  if(style==='realistic')await page.waitForFunction(()=>window.__tabletop.arTracker.scene.environment,null,{timeout:60000});
  console.log(style,'models/environment ready');await page.waitForTimeout(1300);
  await page.evaluate(()=>{const {soloHost}=window.__tabletop;soloHost.stopGameLoop();soloHost.paused=true;window.requestAnimationFrame=()=>0;});
  const shot=async(name)=>{
    const frame=await page.evaluate(()=>{
      const {arTracker:t,crashoutClient:c}=window.__tabletop;c.update(1/24);t.update(1/24,c.previewView);
      return t.renderer.domElement.toDataURL('image/jpeg',.9).split(',')[1];
    });
    if(output)await fs.writeFile(output+'/'+style+'-'+name+'.jpg',Buffer.from(frame,'base64'));
  };
  await shot('ready');console.log(style,'ready captured');
  const outcome=await page.evaluate(async()=>{
    const t=window.__tabletop,host=t.soloHost,e=host.activeEngine,client=t.crashoutClient;
    e.elapsed=.99;e.launch();host.broadcastState();
    let capture;
    // Drive the authoritative run until a real collision, using existing controls.
    for(let i=0;i<1200;i++){
      e.handleInput(e.driver.id,{shoot:true,stickX:0,moveX:0,moveZ:0});e.tick(1/30);
      if(e.phase==='crash'&&e.run.events.length){capture=e.getState();break;}
    }
    if(!capture)throw new Error('No authoritative collision');
    host.broadcastState();
    return {collision:capture.events,score:capture.score,course:capture.course,frame:capture.frame};
  });
  await page.waitForTimeout(500);await shot('impact');console.log(style,'impact captured');
  const blast=await page.evaluate(()=>{
    const {soloHost:h}=window.__tabletop,e=h.activeEngine;
    e.handleInput(e.driver.id,{shoot:false});
    for(let i=0;i<200;i++){
      e.handleInput(e.driver.id,{shoot:i%8<4});e.tick(1/30);
      if(e.run.events.some(ev=>ev[5]>0))break;
      if(e.phase!=='crash')break;
    }
    // Advance a few snapshots so flame and smoke have expanded while blast is still active.
    for(let i=0;i<7&&e.phase==='crash';i++)e.tick(1/30);
    h.broadcastState();return e.getState();
  });
  await page.waitForTimeout(550);await shot('wreck');console.log(style,'wreck captured');
  const stats=await page.evaluate(()=>{const {arTracker:t,crashoutClient:c}=window.__tabletop;return{draws:t.renderer.info.render.calls,triangles:t.renderer.info.render.triangles,vehicles:c.vehicles.length,style:c.presentation,fx:c.fx.batches.map(m=>m.count),damage:c.state.bodies.filter(b=>b&&b[4]>.1).length};});
  assert.deepEqual(errors,[]);assert.ok(stats.damage>0);assert.equal(stats.style,style);
  // Independently seed a valid wreck against a shared lot and let the real
  // contact solver create the masonry damage (not manually editing its damage).
  const masonry=await page.evaluate(()=>{
    const {soloHost:h,crashoutClient:c,arTracker:t}=window.__tabletop,e=h.activeEngine,r=e.run,p=r.player,lot=r.lots[0];
    p.x=lot.x+lot.spec.width/2+p.spec.width/2-.13;p.z=lot.z;p.y=0;p.yaw=0;p.vx=-23;p.vz=0;
    r.hitBuildings(p);e.frames.push(e.snapshot());h.broadcastState();c.update(1/24);
    const eye=t.previewCamera.position.clone().set((lot.x+11)*.125,10*.125,(-lot.z+11)*.125);
    const target=eye.clone().set(lot.x*.125,2.5*.125,-lot.z*.125);
    t.update(1/24,{eye,target,sky:c.previewView.sky,fog:c.previewView.fog});
    return {damage:r.buildings[0],wall:r.events.some(ev=>ev[5]<0),frame:t.renderer.domElement.toDataURL('image/jpeg',.85).split(',')[1]};
  });
  assert.ok(masonry.damage>.35&&masonry.wall);
  if(output)await fs.writeFile(output+'/'+style+'-masonry.jpg',Buffer.from(masonry.frame,'base64'));
  delete masonry.frame;
  results.push({style,outcome,score:blast.score,stats,masonry});
  await page.close();
 }
 if(results.length===2){assert.deepEqual(results[0].outcome,results[1].outcome);assert.equal(results[0].score,results[1].score);assert.deepEqual(results[0].masonry,results[1].masonry);}
 console.log('PASS same authoritative collision/replay state for both visual styles',JSON.stringify(results,null,2));
 if(output)await fs.writeFile(output+'/review.json',JSON.stringify(results,null,2));
}finally{await browser?.close();await new Promise(r=>server.close(r));}
