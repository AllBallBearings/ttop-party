import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';
const root=process.cwd();
const server=createServer(async(req,res)=>{
 try{
  const fp=path.join(root,new URL(req.url,'http://localhost').pathname);
  const ct=fp.endsWith('.js')?'text/javascript':fp.endsWith('.jpg')?'image/jpeg':'text/html';
  res.writeHead(200,{'content-type':ct});res.end(await readFile(fp));
 }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']});
try{
 const page=await browser.newPage({viewport:{width:1200,height:760}});
 const errors=[]; page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(/Shader Error|WebGL: INVALID|Error creating context/.test(m.text()))errors.push(m.text());});
 await page.goto('http://127.0.0.1:'+server.address().port+'/test/browser/crashoutRealCityStudio.html');
 await page.waitForFunction(()=>window.ready);
 for(const [i,mode,d] of [[0,'overview',false],[0,'street',false],[0,'detail',false],[0,'detail',true],[0,'runway',false],[1,'overview',false],[1,'street',false],[2,'overview',false],[3,'overview',false]]){
   const state=await page.evaluate(([i,m,d])=>window.setupCity(i,m,d),[i,mode,d]);
   await page.waitForTimeout(300);
   const info=await page.evaluate(()=>window.renderCity());
   assert.equal(state.lots,16);
   assert.ok(info.triangles>15000);
   assert.ok(info.calls<90);
   if(process.env.CITY_SHOTS)await page.screenshot({path:process.env.CITY_SHOTS+'/'+i+'-'+mode+(d?'-damage':'')+'.jpg',quality:92});
   console.log(i,mode,d,info.calls,info.triangles);
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();server.close();}
