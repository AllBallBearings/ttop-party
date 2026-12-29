// Real Chromium integration test; run with Playwright installed and CHROMIUM_PATH optional.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from '../plinth/browser/run-e2e.mjs';
const server=await serve();
const url='http://127.0.0.1:'+server.address().port+'/public/index.html?solo=1&debug=1';
let browser;
try {
 browser=await chromium.launch({ executablePath:process.env.CHROMIUM_PATH, args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox'] });
 for(const [presentation,teamSize,blocked] of [['arcade',2,false],['realistic',2,false],['realistic',5,false],['realistic',2,true],['arcade',2,true]]){
  const context=await browser.newContext({viewport:{width:1100,height:800}});
  try {
   const page=await context.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   page.on('console',m=>{if(m.type()==='error'&&/Shader Error|WebGL: INVALID_OPERATION/.test(m.text()))errors.push(m.text());});
   if(blocked)await page.route('**/athlete.glb',route=>route.abort());
   await page.goto(url);await page.waitForSelector('#roleBadge:text("SOLO")');
   if(await page.locator('#nextToGamesBtn').isVisible())await page.click('#nextToGamesBtn');
   await page.click('.game-card-option[aria-label="Trademarked Basketball League Live Jam Dos Mil Veintisiete"]');
   await page.selectOption('[data-basketball-option="teamSize"]',String(teamSize));
   await page.selectOption('[data-basketball-option="presentation"]',presentation);
   await page.selectOption('[data-basketball-option="bigHeads"]','false');
   await page.click('#stepTabLaunch');await page.click('#startGameBtn');
   await page.waitForSelector('body.tabletop-basketball-active #lobbyModal.hidden',{state:'attached'});
   const want=!blocked?teamSize*2:0;
   if(want)await page.waitForFunction(n=>{let count=0;window.__tabletop.arTracker.boardRoot.traverse(o=>{if(o.isSkinnedMesh)count++});return count===n;},want,{timeout:30000});
   else await page.waitForTimeout(1000);
   const rendered=await page.evaluate(()=>{let count=0;const t=window.__tabletop.arTracker;t.boardRoot.traverse(o=>{if(o.isSkinnedMesh)count++});return {count,calls:t.renderer.info.render.calls,triangles:t.renderer.info.render.triangles};});
   assert.equal(rendered.count,want);assert.ok(rendered.calls>0);assert.deepEqual(errors,[]);
   await page.addStyleTag({content:'pre{display:none!important}'});
   if(process.env.ATHLETE_SHOTS&&!blocked){
    await page.screenshot({path:process.env.ATHLETE_SHOTS+'/athlete-'+presentation+'-'+teamSize+'v'+teamSize+'.png'});
    if(teamSize===2){
      // Inspect the actual live avatar at a closer broadcast-style angle.
      await page.evaluate(()=>{
        const t=window.__tabletop.arTracker;let head;
        t.boardRoot.traverse(o=>{if(o.isBone&&o.name==='head'&&!head)head=o;});
        const realUpdate=t.update.bind(t);
        t.update=(dt)=>{const target=head.position.clone();head.getWorldPosition(target);t.boardRoot.worldToLocal(target);target.y=.94;const eye=target.clone().add(target.clone().set(2.2,1.1,3.7));realUpdate(dt,{eye,target});};
      });
      await page.waitForTimeout(500);
      await page.screenshot({path:process.env.ATHLETE_SHOTS+'/athlete-'+presentation+'-close.png'});
    }
   }
   console.log('PASS',presentation,teamSize+'v'+teamSize,blocked?'blocked rig fallback':'normal heads',rendered);
  }finally{await context.close();}
 }
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
