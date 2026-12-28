import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from '../plinth/browser/run-e2e.mjs';
const {chromium}=createRequire(import.meta.url)('playwright');
const server=await serve();
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 const page=await browser.newPage({viewport:{width:1280,height:800},deviceScaleFactor:1});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 await page.goto('http://127.0.0.1:'+server.address().port+'/test/browser/crashoutRealVehicles.html');
 await page.waitForFunction(()=>window.ready===true,null,{timeout:120000});
 const models=await page.evaluate(()=>window.studio.models);assert.equal(models.length,10);
 for(const [name,ids,options] of [
  ['hero',[0,1,2,3],{angle:.17,zoom:1.28,spread:2.8}],
  ['close',[0],{angle:2.35,zoom:1.02}],
  ['damaged',[0],{damage:.92,dent:0,angle:2.35,zoom:1.02}],
  ['side-hit',[0],{damage:.92,dent:Math.PI/2,angle:1.1}],
  ['traffic',[4,5,6,7],{angle:2.9,zoom:1.24,spread:2.8}],
  ['heavy',[8,9],{angle:2.45,zoom:1.02,spread:3.8}],
  ['recovered',[0],{angle:2.35,zoom:1.02}],
 ]){
  const stats=await page.evaluate(([list,opts])=>window.studio.show(list,opts),[ids,options]);
  assert.ok(stats.triangles>15000);console.log(name,stats);
  if(process.env.CRASHOUT_CAR_SHOTS)await page.screenshot({path:process.env.CRASHOUT_CAR_SHOTS+'/'+name+'.png',timeout:120000});
 }
 assert.deepEqual(errors,[]);
 await page.close();
}finally{await browser?.close();server.close();}
