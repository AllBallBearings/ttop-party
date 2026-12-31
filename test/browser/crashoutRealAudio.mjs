// Actual suite entrypoint: exercise host-selected Realistic audio during a live run.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {chromium} from 'playwright';
import {serve} from '../plinth/browser/run-e2e.mjs';
const server=await serve(),base='http://127.0.0.1:'+server.address().port+'/public/index.html?solo=1';
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--autoplay-policy=no-user-gesture-required']});
 const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
 await page.addInitScript(()=>{const raf=requestAnimationFrame.bind(window);window.requestAnimationFrame=cb=>setTimeout(()=>raf(cb),180);});
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base);
 await page.waitForSelector('#roleBadge.is-host');
 await page.evaluate(async()=>{
   const {CrashoutAudio}=await import('/public/js/games/crashoutAudio.js');
   const orig=CrashoutAudio.prototype.apply,play=CrashoutAudio.prototype.play;
   window.audioProbe={hits:[],mix:null};
   CrashoutAudio.prototype.apply=function(s,prev){window.audioProbe.mix=this;return orig.call(this,s,prev);};
   CrashoutAudio.prototype.play=function(buffer,...args){
     if(this.recordedBank)window.audioProbe.hits.push(Object.keys(this.recordedBank).find(k=>this.recordedBank[k]===buffer)||'variant');
     return play.call(this,buffer,...args);
   };
 });
 await page.click('#stepTabBoard');await page.click('#setupModeBtn');await page.click('#stepTabGames');
 await page.click('.game-card-option[aria-label="Crashout"]');await page.check('input[name="crashout-style"][value="realistic"]');await page.click('#stepTabLaunch');await page.click('#startGameBtn');
 await page.waitForSelector('[data-crashout=ready]');
 await page.click('#shootBtn');
 await page.waitForFunction(()=>window.audioProbe.mix?.recordedBank&&window.audioProbe.hits.includes('city'),null,{timeout:30000});
 await page.waitForFunction(()=>window.audioProbe.hits.some(k=>k.startsWith('motor')),null,{timeout:30000});
 const capture=await page.evaluate(async()=>{
   const m=window.audioProbe.mix;
   const d=m.ctx.createMediaStreamDestination();m.output.connect(d);
   const r=new MediaRecorder(d.stream,{mimeType:'audio/webm;codecs=opus',audioBitsPerSecond:128000}),chunks=[];
   r.ondataavailable=e=>chunks.push(e.data);
   const complete=new Promise(res=>r.onstop=res);
   r.start();window.audioProbe.capture={r,complete,chunks};
   return {count:Object.keys(m.recordedBank).length,city:m.recordedBank.city.duration,engine:m.recordedBank.motor.length};
 });
 assert.equal(capture.engine,4);assert.ok(capture.city>15);assert.deepEqual(errors,[]);
 await page.waitForSelector('[data-crashout=crash]',{timeout:60000});await page.click('#shootBtn');
 await page.waitForTimeout(3500);
 const data=await page.evaluate(async()=>{
   const {r,complete,chunks}=window.audioProbe.capture;r.stop();await complete;
   return {hits:window.audioProbe.hits,bytes:[...new Uint8Array(await new Blob(chunks).arrayBuffer())]};
 });
 assert.ok(data.hits.some(k=>['metal','metal2','metal3','stone','stone2','blast'].includes(k)),data.hits.join(','));
 if(process.env.CRASHOUT_AUDIO_SAMPLE)await fs.writeFile(process.env.CRASHOUT_AUDIO_SAMPLE,Buffer.from(data.bytes));
 console.log('PASS actual realistic Crashout audio',capture,[...new Set(data.hits)]);
 await page.close();
}finally{await browser?.close();server.close();}
