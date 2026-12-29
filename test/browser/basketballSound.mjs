// Test real audio decoding and playback through the playable app. Optional
// separate deterministic "foley montage" capture uses identical production
// mixer, but is not advertised as a live match recording.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { serve } from '../plinth/browser/run-e2e.mjs';
const server=await serve(),base='http://127.0.0.1:'+server.address().port+'/public/index.html?solo=1&debug=1';
let browser;
const title='Trademarked Basketball League Live Jam Dos Mil Veintisiete';
try {
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox','--autoplay-policy=no-user-gesture-required']});
 for(const mode of ['realistic','arcade']){
  const page=await browser.newPage({viewport:{width:800,height:600}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base);await page.waitForSelector('#roleBadge:text("SOLO")');
  await page.evaluate(async()=>{
   const {BasketballAudio}=await import('/public/js/games/basketballAudio.js');
   const update=BasketballAudio.prototype.update,play=BasketballAudio.prototype._play;
   window.__basketballAudioProbe={keys:[],mix:null};
   BasketballAudio.prototype.update=function(s){
    window.__basketballAudioProbe.mix=this;return update.call(this,s);
   };
   BasketballAudio.prototype._play=function(key,opts){
    const len=play.call(this,key,opts);
    if(len>0)window.__basketballAudioProbe.keys.push({key,source:this.bank?'sample':'fallback'});
    return len;
   };
  });
  if(await page.locator('#nextToGamesBtn').isVisible())await page.click('#nextToGamesBtn');
  await page.click('.game-card-option[aria-label="'+title+'"]');
  await page.selectOption('[data-basketball-option="presentation"]',mode);
  await page.selectOption('[data-basketball-option="teamSize"]','2');
  await page.click('#stepTabLaunch');await page.click('#startGameBtn');
  await page.waitForSelector('body.tabletop-basketball-active');
  // App has unlocked context by gesture; if platform defers it, use a
  // normal in-game keyboard action to exercise the same unlock path.
  await page.keyboard.press('KeyD');
  await page.waitForFunction(()=>{
   const m=window.__basketballAudioProbe?.mix;return m?.ctx?.state==='running'&&m.bankState==='ready'&&m.bedState==='ready'&&m.bedSource&&m.energyState==='ready'&&m.energySource&&m.reactionState==='ready';
  },null,{timeout:45000});
  await page.waitForFunction(()=>window.__basketballAudioProbe.keys.some(k=>k.source==='sample'&&['bounce','bounce_far','step','catch','rim','net'].includes(k.key)),null,{timeout:30000});
  const result=await page.evaluate(()=>{
   const p=window.__basketballAudioProbe,m=p.mix;
   return {duration:m.bank.duration,bankChannels:m.bank.numberOfChannels,bedDuration:m.bedBuffer.duration,bedChannels:m.bedBuffer.numberOfChannels,loop:m.bedSource.loop,energyDuration:m.energyBuffer.duration,energyLoop:m.energySource.loop,reactionDuration:m.reactionBank.duration,reactionChannels:m.reactionBank.numberOfChannels,arcade:m.arcade,keys:[...new Set(p.keys.filter(k=>k.source==='sample').map(k=>k.key))],active:m.active.size};
  });
  assert.ok(result.duration>60);assert.equal(result.bankChannels,2);assert.ok(result.bedDuration>18);assert.ok(result.energyDuration>12);assert.ok(result.energyLoop);assert.ok(result.reactionDuration>48);assert.equal(result.reactionChannels,2);assert.equal(result.bedChannels,2);assert.ok(result.loop);assert.equal(result.arcade,mode==='arcade');assert.ok(result.active<=24);
  assert.deepEqual(errors,[]);
  console.log('PASS real app audio',mode,result);
  if(process.env.BASKETBALL_AUDIO_DEMOS){
   // The fixture montage calls the production event/mix API against a
   // controlled sequence. Separate instance keeps it isolated from live
   // match timing and from the other game's sound engine.
   const bytes=await page.evaluate(async(mode)=>{
    const {BasketballAudio}=await import('/public/js/games/basketballAudio.js');
    const mix=new BasketballAudio({arcade:mode==='arcade'});
    mix._ensure();const sleep=ms=>new Promise(r=>setTimeout(r,ms));
    for(let i=0;i<100&&[mix.bankState,mix.bedState,mix.energyState,mix.reactionState].some(s=>s!=='ready');i++)await sleep(20);
    if([mix.bankState,mix.bedState,mix.energyState,mix.reactionState].some(s=>s!=='ready'))throw new Error('fixture banks did not load');
    const dest=mix.ctx.createMediaStreamDestination(),rec=new MediaRecorder(dest.stream,{mimeType:'audio/webm;codecs=opus',audioBitsPerSecond:96000}),chunks=[];
    mix.output.connect(dest);
    rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
    const complete=new Promise(resolve=>rec.onstop=resolve);rec.start();
    mix.live=true;mix._startBed();
    const play=(key,gain,x,z,opts={})=>mix._court(key,gain,x,z,opts);
    let id=0;const ev=(type,extra={},z=1)=>{const e={id:++id,type,team:0,...extra};mix._event(e,{event:e,ball:{x:.5,y:2.4,z},players:[]},{mode:'shot'});};
    await sleep(650);
    for(let i=0;i<5;i++){play('bounce',mix.mix.bounce,-3+i*.9,0);play('step',mix.mix.step,-3+i*.9,0,{delay:.10});await sleep(245);}
    ev('skill');await sleep(330);ev('pass');await sleep(330);play('catch',mix.mix.catch,2,-1);
    await sleep(320);mix._bed(1.32);ev('shot');await sleep(520);ev('score',{points:3});await sleep(1800);
    ev('dunk');await sleep(450);ev('score',{points:2,dunk:true},7);
    if(mode==='arcade')mix.special('shatter',0,7);
    await sleep(1800);ev('miss');await sleep(530);ev('steal');await sleep(850);ev('game_over');
    await sleep(1900);rec.stop();await complete;
    const blob=new Blob(chunks,{type:rec.mimeType});mix.dispose();
    return [...new Uint8Array(await blob.arrayBuffer())];
   },mode);
   await fs.mkdir(process.env.BASKETBALL_AUDIO_DEMOS,{recursive:true});
   await fs.writeFile(path.join(process.env.BASKETBALL_AUDIO_DEMOS,mode+'-mixer-demo.webm'),Buffer.from(bytes));
  }
  const disposed=await page.evaluate(()=>{const m=window.__basketballAudioProbe.mix;m.dispose();return {disposed:m.disposed,active:m.active.size,bed:m.bedSource,energy:m.energySource};});
  assert.equal(disposed.disposed,true);assert.equal(disposed.active,0);assert.equal(disposed.bed,null);assert.equal(disposed.energy,null);
  await page.close();
 }
}finally{await browser?.close();server.close();}
