// Actual game entry-point, not an offline render. Test both styles and the
// optional broadcast view; screenshots can be captured during the live match.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from '../plinth/browser/run-e2e.mjs';
const server=await serve(),base='http://127.0.0.1:'+server.address().port+'/public/index.html?solo=1&debug=1';
let browser;
const title='Trademarked Basketball League Live Jam Dos Mil Veintisiete';
try {
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']});
 for(const [mode,teamSize,viewport] of [['realistic',5,{width:1280,height:800}],['arcade',2,{width:1280,height:800}],['realistic',2,{width:390,height:844}],['arcade',2,{width:390,height:844}],['arcade',2,{width:776,height:358}]].filter(([, ,v])=>process.env.BASKETBALL_ART_ONLY==='portrait'?v.width<v.height:process.env.BASKETBALL_ART_ONLY==='landscape'?v.width>v.height:true)){
  const page=await browser.newPage({viewport,deviceScaleFactor:1});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  page.on('console',msg=>{if(msg.type()==='error'&&/Shader Error|WebGL: INVALID_OPERATION/.test(msg.text()))errors.push(msg.text());});
  await page.goto(base);await page.waitForSelector('#roleBadge:text("SOLO")');
  if(await page.locator('#nextToGamesBtn').isVisible())await page.click('#nextToGamesBtn');
  await page.click('.game-card-option[aria-label="'+title+'"]');
  await page.selectOption('[data-basketball-option="presentation"]',mode);
  await page.selectOption('[data-basketball-option="teamSize"]',String(teamSize));
  await page.selectOption('[data-basketball-option="bigHeads"]',mode==='arcade'?'true':'false');
  await page.click('#stepTabLaunch');await page.click('#startGameBtn');await page.waitForSelector('body.tabletop-basketball-active');
  await page.waitForFunction(n=>{let count=0;window.__tabletop.arTracker.boardRoot.traverse(o=>{if(o.isSkinnedMesh)count++});return count===n;},2*teamSize,{timeout:60000});
  // The score overlay never covers the menu, and stays a slim strip on a phone held sideways.
  const hud=await page.evaluate(()=>{const box=q=>[...document.querySelectorAll(q)].map(e=>e.getBoundingClientRect()).filter(r=>r.width),menu=box('#hudMenuBtn')[0],parts=box('.basketball-scoreboard,.arcade-star-card');
   return {bottom:Math.max(...parts.map(r=>r.bottom)),covered:parts.some(r=>r.left<menu.right&&menu.left<r.right&&r.top<menu.bottom&&menu.top<r.bottom)};});
  assert.equal(hud.covered,false);if(viewport.height<500)assert.ok(hud.bottom<viewport.height*.15,'overlay reaches '+hud.bottom);
  const camera=page.locator('.basketball-camera-option');await camera.waitFor();
  assert.equal(await camera.textContent(),'TV CAM');
  const collect=()=>page.evaluate(()=>{const t=window.__tabletop.arTracker;const stats=t.retroPass?.lastSceneStats??t.renderer.info.render;return {calls:stats.calls,triangles:stats.triangles,pixelGrid:t.retroPass?[stats.width,stats.height]:null,eye:t.previewCamera.position.toArray(),light:t.gamePresentation};});
  const before=await collect();if(mode==='arcade'){assert.ok(before.pixelGrid[0]<viewport.width);assert.ok(before.triangles>10000);}else assert.equal(before.pixelGrid,null);
  await camera.click();await page.waitForFunction(()=>document.querySelector('.basketball-camera-option').textContent==='TABLE');
  await page.waitForTimeout(1100);
  const broadcast=await collect();assert.ok(Math.abs(broadcast.eye[0]-before.eye[0])>.2 || Math.abs(broadcast.eye[2]-before.eye[2])>.2);
  assert.equal(broadcast.light,mode);
  if(process.env.BASKETBALL_ART_SHOTS){
   // Freeze one live frame for a screenshot on a software renderer.
   // Preserve/restart the requestAnimationFrame callback after capture;
   // no gameplay/scene geometry is manipulated for these captures.
   await page.evaluate(()=>{
    document.querySelectorAll('pre').forEach(e=>e.style.display='none');
    window.savedRaf=window.requestAnimationFrame;window.requestAnimationFrame=fn=>{window.pausedFrame=fn;return 0;};
   });
   await page.waitForTimeout(300);
   await page.screenshot({timeout:90000,path:process.env.BASKETBALL_ART_SHOTS+'/'+mode+'-'+teamSize+'v'+teamSize+'-broadcast.png'});
   await page.evaluate(()=>{window.requestAnimationFrame=window.savedRaf;if(window.pausedFrame)window.requestAnimationFrame(window.pausedFrame);});
  }
  await camera.click();await page.waitForFunction(()=>document.querySelector('.basketball-camera-option').textContent==='TV CAM');
  await page.waitForTimeout(500);
  const after=await collect();assert.ok(Math.abs(after.eye[0]-before.eye[0])<.15);
  assert.deepEqual(errors,[]);
  console.log('PASS',mode,teamSize+'v'+teamSize,viewport.width+'px', {tabletop:before,broadcast,returned:after});
  if(process.env.BASKETBALL_ART_SHOTS){
    await page.evaluate(()=>{document.querySelectorAll('pre').forEach(e=>e.style.display='none');window.requestAnimationFrame=()=>0;});
    await page.waitForTimeout(300);
    await page.screenshot({timeout:90000,path:process.env.BASKETBALL_ART_SHOTS+'/'+mode+'-'+teamSize+'v'+teamSize+'-tabletop.png'});
  }
  await page.close();
 }
}finally{await browser?.close();server.close();}
