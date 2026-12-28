import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from '../plinth/browser/run-e2e.mjs';
// Every move, celebration, expression and crowd mood renders without shader or
// script errors in both styles, using the same modules as the live game.
const server=await serve(),root='http://127.0.0.1:'+server.address().port+'/test/browser/';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']});
const cases=['juke','spin','stepback','layup&left','fade','jumper','dribble&left','run'].map((a,i)=>`athleteStudio.html?n=4&act=${a}&mode=${i%2?'arcade':'realistic'}`);
for(const mode of ['realistic','arcade'])cases.push(`athleteStudio.html?mode=${mode}&cel=fistPump,flex,armsWide,skyPoint,chestTap,victory,clap,pointMate,handsOnHips,handsOnHead`,`athleteStudio.html?mode=${mode}&view=face&look=joy,roar,sad,focus,blink,tired`,`crowdStudio.html?mode=${mode}&home=1&away=-.7&wave=3&flash`);
try{
 const queue=[...cases];
 await Promise.all([0,1,2,3].map(async()=>{
  const page=await browser.newPage({viewport:{width:420,height:240}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/favicon|404/.test(m.text()))errors.push(m.text());});
  for(let c;(c=queue.shift());){
   await page.goto(root+c);const done=await (await page.waitForFunction(()=>window.done,null,{timeout:40000})).jsonValue();
   assert.deepEqual(errors,[],c);assert.ok(done.calls>1,c);if(done.heights)assert.ok(done.heights.every(h=>Number.isFinite(+h)&&+h<4),c+' '+done.heights);
  }
  await page.close();
 }));
 console.log('PASS',cases.length,'moves, celebrations, expressions and crowd moods');
}finally{await browser.close();await new Promise(r=>server.close(r));}
