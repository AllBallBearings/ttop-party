// The arcade render override must be removed when another game is launched
// from the same room, not just when opening a fresh browser.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from '../plinth/browser/run-e2e.mjs';
const srv=await serve(),url='http://127.0.0.1:'+srv.address().port+'/public/index.html?solo=1&debug=1';
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']});
 const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url);await page.waitForSelector('#roleBadge:text("SOLO")');
 if(await page.locator('#nextToGamesBtn').isVisible())await page.click('#nextToGamesBtn');
 await page.click('.game-card-option[aria-label="Trademarked Basketball League Live Jam Dos Mil Veintisiete"]');
 await page.selectOption('[data-basketball-option="presentation"]','arcade');
 await page.click('#stepTabLaunch');await page.click('#startGameBtn');await page.waitForSelector('body.tabletop-basketball-active');
 await page.waitForFunction(()=>window.__tabletop.arTracker.retroPass?.lastSceneStats?.triangles>10000);
 await page.click('#hudMenuBtn');await page.click('#menuBtn');await page.waitForSelector('#lobbyModal:visible');
 await page.click('#stepTabGames');await page.click('.game-card-option[aria-label="Crashout"]');await page.click('#stepTabLaunch');await page.click('#startGameBtn');
 await page.waitForSelector('#lobbyModal.hidden',{state:'attached'});
 await page.waitForFunction(()=>!document.body.classList.contains('tabletop-basketball-active'));
 const state=await page.evaluate(()=>{const t=window.__tabletop.arTracker;return {retro:t.retroPass,virtual:t.ar.renderVirtualScene,card:!!document.querySelector('.basketball-arcade-stars'),banner:!!document.querySelector('.basketball-impact-banner')};});
 assert.deepEqual(state,{retro:null,virtual:null,card:false,banner:false});assert.deepEqual(errors,[]);
 console.log('PASS: arcade-only framebuffer, HUD and effects disposed before another game launches');
}finally{await browser?.close();await new Promise(resolve=>srv.close(resolve));}
