// Actual multiplayer entry, host-only style, reload, next launch and cleanup.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {WebSocketServer} from 'ws';
import {RoomManager} from '../../server/roomManager.js';
import {serve} from '../plinth/browser/run-e2e.mjs';
const server=await serve(), rooms=new RoomManager(), sockets=new WebSocketServer({server});
sockets.on('connection',(ws,req)=>rooms.getRoom(new URL(req.url,'http://localhost').searchParams.get('room')||'local').attach(ws));
const origin='http://127.0.0.1:'+server.address().port;
const url=origin+'/public/index.html?debug=1&relay='+encodeURIComponent(origin.replace('http:','ws:')+'/ws');
let browser;
const errors=[];
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 const open=async()=>{const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1});const p=await ctx.newPage();
  await p.addInitScript(()=>{const raf=requestAnimationFrame.bind(window);window.requestAnimationFrame=cb=>setTimeout(()=>raf(cb),350);});
  p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.text().includes('Shader Error')||m.text().includes('using simplified body')||m.text().includes('street lighting unavailable'))errors.push(m.text());});return p;};
 const host=await open(),guest=await open();
 await host.goto(url);await host.click('#welcomeHostBtn');await host.waitForSelector('#roleBadge.is-host');
 await host.fill('#nameInput','Real Host');await host.click('#saveNameBtn');
 await guest.goto(host.url());await guest.waitForSelector('#roleBadge:text("HOST: Real Host")');
 await guest.fill('#nameInput','Real Guest');await guest.click('#saveNameBtn');
 for(const p of [host,guest]){await p.click('#stepTabBoard');await p.click('#setupModeBtn');await p.click('#stepTabGames');}
 await host.click('.game-card-option[aria-label="Crashout"]');await guest.waitForSelector('#crashoutSettings:visible');
 const opt=id=>'input[name="crashout-style"][value="'+id+'"]';
 console.log('Lobby synchronized');assert.ok(await host.isChecked(opt('voxel')));assert.ok(await guest.isDisabled(opt('realistic')));
 await host.check(opt('realistic'));await guest.waitForFunction(()=>document.querySelector('input[name="crashout-style"][value=realistic]').checked);
 if(process.env.CRASHOUT_SHOTS)await host.screenshot({path:process.env.CRASHOUT_SHOTS+'/picker.png'});
 await host.click('#stepTabLaunch');await host.click('#startGameBtn');
 for(const p of [host,guest]){
   await p.waitForSelector('body[data-crashout-style=realistic]',{state:'attached'});
   await p.waitForFunction(()=>window.__tabletop.arTracker.scene.environment!==null,null,{timeout:60000});
 }
 console.log('Realistic both launched');await guest.reload();await guest.waitForSelector('body[data-crashout-style=realistic]',{state:'attached',timeout:60000});
 assert.equal(await guest.evaluate(()=>window.__tabletop.arTracker.gamePresentation),'crashout-realistic');
 console.log('Style transition');await host.click('#hudMenuBtn');await host.click('#menuBtn');await host.waitForSelector('#lobbyModal:visible');
 await host.click('#stepTabGames');await host.check(opt('voxel'));
 assert.equal(await host.getAttribute('body','data-crashout-style'),'realistic','setting applies next launch only');
 await host.click('#stepTabLaunch');await host.click('#startGameBtn');
 for(const p of [host,guest]){
  await p.waitForSelector('body[data-crashout-style=voxel]',{state:'attached',timeout:60000});
  const s=await p.evaluate(()=>{const t=window.__tabletop.arTracker;return{environment:t.scene.environment,retro:t.retroPass,mode:t.gamePresentation,mapping:t.renderer.toneMapping};});
  assert.equal(s.environment,null);assert.equal(s.retro,null);assert.equal(s.mode,null);assert.equal(s.mapping,0);
 }
 await host.click('#hudMenuBtn');await host.click('#menuBtn');await host.waitForSelector('#lobbyModal:visible');
 await host.click('#stepTabGames');await host.click('.game-card-option[aria-label="Pixel Hoops 1-on-1"]');await host.click('#stepTabLaunch');await host.click('#startGameBtn');
 await host.waitForSelector('#lobbyModal.hidden',{state:'attached'});
 assert.equal(await host.getAttribute('body','data-crashout-style'),'');
 assert.deepEqual(errors,[]);
 console.log('PASS host and guest style sync, guest reload, queued next style, Classic relaunch, clean renderer and next title');
}finally{await browser?.close();for(const c of sockets.clients)c.terminate();sockets.close();await new Promise(r=>server.close(r));}
