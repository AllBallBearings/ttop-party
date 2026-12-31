// Matched, deterministic scripted play through the actual game entry point.
// This is a visual/motion QA capture, NOT a real-time FPS benchmark or
// physical-device validation. It steps the same real authoritative engine in
// local solo (debug-only); no concept art or replacement scene is involved.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from '../plinth/browser/run-e2e.mjs';
import { mkdir,writeFile } from 'node:fs/promises';
const server=await serve(),url='http://127.0.0.1:'+server.address().port+'/public/index.html?solo=1&debug=1';
const output=process.env.BASKETBALL_REVIEW_DIR;
if(output)await mkdir(output,{recursive:true});
const modes=['realistic','arcade'],frames=72;
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']});
 const checkpoints=[];
 for(const mode of modes){
  const page=await browser.newPage({viewport:{width:960,height:600},deviceScaleFactor:1});
  const errors=[];page.on('pageerror',err=>errors.push(err.message));page.on('console',msg=>{if(msg.type()==='error'&&/Shader Error|WebGL: INVALID_OPERATION/.test(msg.text()))errors.push(msg.text());});
  await page.goto(url);await page.waitForSelector('#roleBadge:text("SOLO")');
  if(await page.locator('#nextToGamesBtn').isVisible())await page.click('#nextToGamesBtn');
  await page.click('.game-card-option[aria-label="Trademarked Basketball League Live Jam Dos Mil Veintisiete"]');
  await page.selectOption('[data-basketball-option="teamSize"]','2');
  await page.selectOption('[data-basketball-option="presentation"]',mode);
  await page.selectOption('[data-basketball-option="bigHeads"]','false');
  await page.selectOption('[data-basketball-option="rules"]','arcade');
  await page.click('#stepTabLaunch');await page.click('#startGameBtn');await page.waitForSelector('body.tabletop-basketball-active');
  await page.waitForFunction(()=>{let n=0;const t=window.__tabletop;t.arTracker.boardRoot.traverse(o=>{if(o.isSkinnedMesh)n++});return n>=4;},null,{timeout:60000});
  // Wait for retarget and audio data to finish loading when available in this build.
  await page.waitForTimeout(1800);
  const ready=await page.evaluate(()=>{
    const h=window.__tabletop.soloHost,g=window.__tabletop.basketballClient;
    h.setPaused(true);window.requestAnimationFrame=()=>0;
    const e=h.activeEngine,me=e.players.find(p=>p.controllerId);
    // A deterministic scripted drive to the basket: valid players and engine
    // state, not a fabricated scoreboard. Place the initial drive at the wing
    // and seed the provider so both visual modes execute the same play.
    e.players.forEach((p,i)=>{p.vx=0;p.vz=0;p.cooldown=0;p.action='idle';p.actionTime=0;p.heat=0;p.holdShoot=false;p.holdJump=false;p.charge=0;p.angle=0;
      p.x=[-.5,2.1,-2.6,3.4][i];p.z=[4.2,3.2,5.3,5.8][i]+1.72;});
    me.x=-.5;me.z=6.82;me.heat=2;me.angle=0;e.score=[0,0];e.clock=180;e.shotClock=16;e.roundTime=0;e.acc=0;e.eventId=0;e.random=()=>.99;e._give(me);
    e._emit('inbound',{team:me.team});h.broadcastState();g.broadcastCamera=true;
    // Reset interpolation from a prior random match, retain actual geometry.
    for(const v of g.avatars.values()){v.root.position.copy(v.target);v.root.rotation.y=v.state.angle;}
    document.querySelectorAll('pre').forEach(o=>o.style.display='none');g.update(1/24);
    return {mode:g.real?'realistic':'arcade',positions:e.players.map(p=>[p.x,p.z]),recorded:[...g.avatars.values()].filter(v=>v.rig?.model?.userData?.recordedMotion).length};
  });
  assert.equal(ready.mode,mode);assert.equal(ready.recorded,4,'recorded clips must be active on all four players');console.log('fixture ready',mode,ready);
  const frameOut=output?output+'/'+mode:null;if(frameOut)await mkdir(frameOut,{recursive:true});
  const events=[];let didImpactShot=false;
  for(let i=0;i<frames;i++){
   const render=!!frameOut;
   const shot=await page.evaluate(({i,render})=>{
    const d=window.__tabletop,h=d.soloHost,g=d.basketballClient,e=h.activeEngine,t=d.arTracker,me=e.players.find(p=>p.controllerId);
    // Turbo approach, shot gather + dunk release. Advance the exact same
    // simulation timestep in both modes, preserving visual/game separation.
    const move=i<15?1:0,shoot=i>=14&&i<25;
    e.random=()=>i>=25?.01:.99;
    e.handleInput(me.controllerId,{moveZ:move,moveX:0,shoot,action:'turbo',active:i<15});
    e.tick(1/24);h.broadcastState();g.update(1/24);
    // Identical framing, roster, heads and rules; camera is a fixed TV
    // shot into the paint. Physical AR is not modified.
    const eye=t.previewCamera.position.clone().set(8.6,3.9,6.1),target=eye.clone().set(0,.95,7.35);
    t.update(1/24,{eye,target,sky:g.real?0x10131c:0x080518});
    return {x:me.x,z:me.z,score:[...e.score],ball:{mode:e.ball.mode,x:e.ball.x,y:e.ball.y,z:e.ball.z},event:e.event?.type,dunk:e.event?.dunk,shards:g.impactFX.active.filter(f=>!f.sprite).length,frame:render?t.renderer.domElement.toDataURL('image/jpeg',.82):null};
   },{i,render});
   if(frameOut){const b64=shot.frame.split(',')[1];await writeFile(frameOut+'/frame-'+String(i).padStart(3,'0')+'.jpg',Buffer.from(b64,'base64'));}
   delete shot.frame;events.push(shot);
   if(output&&i===39){
    await page.screenshot({timeout:90000,path:output+'/'+mode+'-matched.png'});
   }
   if(output&&!didImpactShot&&shot.event==='score'&&shot.dunk){didImpactShot=true;await page.screenshot({timeout:90000,path:output+'/'+mode+'-dunk.png'});}
  }
  const dunk=events.find(x=>x.event==='score'&&x.dunk);
  assert.ok(dunk,'scripted actual dunk must score');
  if(mode==='arcade')assert.ok(events.some(x=>x.shards>0),'arcade hot dunk must show glass shards');
  else assert.ok(events.every(x=>x.shards===0),'realistic does not shatter glass');
  assert.deepEqual(errors,[]);
  checkpoints.push(events.map(({x,z,score,ball,event,dunk})=>({x,z,score,ball,event,dunk})));
  console.log('PASS matched scripted game',mode,'score',events.at(-1).score,'recorded motion rigs',ready.recorded);
  await page.close();
 }
 assert.deepEqual(checkpoints[0],checkpoints[1],'visual presentation must not change authoritative play');
}finally{await browser?.close();server.close();}
