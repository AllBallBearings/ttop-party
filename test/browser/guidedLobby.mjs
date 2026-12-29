// End-to-end guided flow from the ordinary landing page; isolated relay, no real contacts.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {WebSocketServer} from 'ws';
import {RoomManager} from '../../server/roomManager.js';
import {serve} from '../plinth/browser/run-e2e.mjs';
const server=await serve(), rooms=new RoomManager(), sockets=new WebSocketServer({server});
let openConnections=0;
sockets.on('connection',(ws,req)=>{
  openConnections++;
  rooms.getRoom(new URL(req.url,'http://localhost').searchParams.get('room')||'local-wifi').attach(ws);
});
const origin='http://127.0.0.1:'+server.address().port, home=origin+'/public/index.html';
const errors=[];
let browser;
try {
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 const open=async(width=390,height=844)=>{
   const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1});
   const page=await context.newPage();
   await page.addInitScript(()=>{Object.defineProperty(navigator,'connection',{value:{type:'wifi',addEventListener(){}}});const raf=requestAnimationFrame.bind(window);window.requestAnimationFrame=cb=>setTimeout(()=>raf(cb),250);});
   page.on('pageerror',e=>errors.push(e.message));
   await page.goto(home);
   await page.waitForSelector('#lobbyWelcome:visible');
   return page;
 };
 const screenshot=async(p,name)=>{if(process.env.GUIDED_SHOTS)await p.screenshot({path:process.env.GUIDED_SHOTS+'/'+name+'.png'});};
 const tab=async(p,id)=>{await p.click('#'+id);};
 const host=await open(), guest=await open(390,844);
 assert.equal(openConnections,0,'landing does not silently connect to shared lobby');
 await screenshot(host,'01-home-mobile');
 await tab(host,'welcomeHostBtn');
 await host.waitForSelector('#roleBadge.is-host');
 assert.match(new URL(host.url()).searchParams.get('room'),/^[a-f0-9]{32}$/);
 await host.fill('#nameInput','Demo Host'); await tab(host,'saveNameBtn');
 await host.click('#hostNetworkEditor summary');await host.fill('#hostNetworkInput','Tabletop Test WiFi'); await tab(host,'saveNetworkBtn');await host.click('#hostNetworkEditor summary');
 await tab(host,'joinQrBtn');
 await screenshot(host,'02-invite-mobile');
 const invite=await host.textContent('#joinUrlText');
 await tab(host,'closeJoinQrBtn');
 await tab(guest,'welcomeJoinBtn'); await guest.fill('#joinInput','bad invite'); await guest.locator('#joinForm button').click();
 assert.match(await guest.textContent('#joinError'),/valid/);
 // A syntactically valid typo creates an empty relay room on the older
 // Worker. It must remain a retry, even during the relay's host grace period.
 const wrong='does-not-exist-'+Date.now().toString(36);
 for(let attempt=0;attempt<2;attempt++){
  await guest.fill('#joinInput',wrong); await guest.locator('#joinForm button').click();
  await guest.waitForSelector('#joinError:text("No active host found")',{timeout:16000});
  assert.equal(await guest.locator('#lobbyWelcome').isVisible(),true);
  assert.equal(await guest.locator('#roleBadge.is-host').count(),0);
  assert.equal(await guest.inputValue('#joinInput'),wrong);
 }
 // QR/deep-link joins have the same protection, not just the pasted form.
 const invalidLink=new URL(invite);invalidLink.searchParams.set('room','expired-invite');
 const expired=await open();await expired.goto(invalidLink.toString());
 await expired.waitForSelector('#joinError:text("No active host found")');
 assert.equal(await expired.locator('#lobbyWelcome').isVisible(),true);
 const connectionsBeforeMalformed= openConnections;
 await expired.goto(home+'?room=');
 await expired.waitForSelector('#joinError:text("invalid table code")');
 assert.equal(openConnections,connectionsBeforeMalformed,'malformed invite must not open a shared room');
 await expired.context().close();
 await guest.fill('#joinInput',invite); await guest.locator('#joinForm button').click();
 await guest.waitForSelector('#roleBadge:text("HOST: Demo Host")');
 await guest.fill('#nameInput','Demo Guest'); await tab(guest,'saveNameBtn');
 await guest.waitForSelector('#guestNetworkName:text("Tabletop Test WiFi")');
 await host.waitForSelector('.roster-item:has-text("Demo Guest")');
 await host.locator('.lobby-card').evaluate(el=>el.scrollTop=0);await screenshot(host,'03-players-mobile');
 await guest.locator('.lobby-card').evaluate(el=>el.scrollTop=0);await screenshot(guest,'04-guest-mobile');
 for(const p of [host,guest]) await tab(p,'nextToGamesBtn');
 assert.equal(await host.locator('.game-card-option').count(),4);
 assert.equal(await guest.locator('.game-card-option:not(:disabled)').count(),0);
 assert.equal(await host.locator('.game-card-option:has-text("Panda")').count(),0);
 await host.click('[data-game-id="crashout"]'); await host.waitForSelector('#crashoutSettings:visible');
 await host.check('input[name="crashout-style"][value="realistic"]');
 await guest.waitForFunction(()=>document.querySelector('input[name="crashout-style"][value=realistic]').checked);
 await screenshot(host,'05-crashout-options-mobile');
 await host.click('[data-game-id="tabletop-basketball"]');
 await host.selectOption('[data-basketball-option=teamSize]','5');
 await host.selectOption('[data-basketball-option=presentation]','realistic');
 await guest.waitForFunction(()=>document.querySelector('[data-basketball-option=teamSize]').value==='5');
 assert.equal(await guest.isDisabled('[data-basketball-option=teamSize]'),true);
 assert.equal(await host.locator('#lineupDetails').evaluate(el=>el.open),false);
 await screenshot(host,'06-basketball-options-mobile');
 for(const p of [host,guest]) await tab(p,'nextToBoardBtn');
 await screenshot(host,'07-table-mobile');
 for(const p of [host,guest]) await tab(p,'setupModeBtn');
 await host.waitForSelector('.roster-item:has-text("Demo Guest"):has-text("3D VIEW")',{state:'attached'});
 for(const p of [host,guest]) await tab(p,'nextToLaunchBtn');
 assert.equal(await host.textContent('#reviewReadiness'),'2 of 2 connected ready');
 assert.match(await host.textContent('#reviewRules'),/5v5.*realistic/);
 assert.equal(await guest.locator('#startGameBtn').isVisible(),false);
 await screenshot(host,'08-ready-mobile');
 await screenshot(guest,'09-wait-mobile');
 // Use the lighter Pixel Hoops client for the network launch in software Chromium.
 // The 5v5 realistic options above have already been verified across both peers.
 await tab(host,'stepTabGames');await host.click('[data-game-id="pixel-hoops"]');await tab(host,'stepTabLaunch');
 await guest.waitForFunction(()=>document.querySelector('#reviewGame').textContent==='Pixel Hoops 1-on-1');
 await host.click('#startGameBtn',{timeout:90000});
 for(const p of [host,guest]) await p.waitForSelector('#lobbyModal.hidden',{state:'attached',timeout:60000});
 await guest.reload(); await guest.waitForSelector('#lobbyModal.hidden',{state:'attached',timeout:60000});
 // An already confirmed guest can take over after a genuine host disconnect.
 await host.context().close();
 await guest.waitForSelector('#roleBadge.is-host',{state:'attached',timeout:20000});
 // Host recovery returns the active game to the lobby.
 await guest.waitForSelector('#lobbyModal:visible',{timeout:20000});
 assert.equal(await guest.locator('#lobbyWelcome').isVisible(),false);
 await guest.context().close();
 // True standalone fallback from a fresh root, even without any relay connection.
 const solo=await open(1280,800);await screenshot(solo,'10-home-desktop');
 await tab(solo,'welcomeSoloBtn');await solo.waitForSelector('#roleBadge:text("SOLO")');
 assert.equal(await solo.locator('#networkPanel').isVisible(),false);
 await tab(solo,'nextToGamesBtn');await solo.click('[data-game-id="pixel-hoops"]');
 await tab(solo,'addBotBtn');await solo.click('[data-difficulty=hard]');
 await solo.locator('.lobby-card').evaluate(el=>el.scrollTop=0);await screenshot(solo,'11-game-desktop');
 await tab(solo,'nextToBoardBtn');await tab(solo,'setupModeBtn');await tab(solo,'nextToLaunchBtn');
 assert.match(await solo.textContent('#reviewRules'),/hard/);
 await screenshot(solo,'12-review-desktop');
 await tab(solo,'startGameBtn');await solo.waitForSelector('#touchOverlay:visible',{timeout:60000});
 assert.deepEqual(errors,[]);
 console.log('PASS landing isolation, wrong/repeated code and expired invite retry, valid join, host-only options, readiness, launch/reload, guest promotion and solo');
} finally {
 await browser?.close();for(const c of sockets.clients)c.terminate();sockets.close();await new Promise(r=>server.close(r));
}
