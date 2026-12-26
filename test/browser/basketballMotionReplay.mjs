// Optional deterministic visual evidence. Runs the production host engine and
// production client/rig in Chromium; renders fixed 24Hz game-time frames to
// avoid misleadingly treating software-WebGL capture throughput as device FPS.
import { chromium } from 'playwright';
import { serve } from '../plinth/browser/run-e2e.mjs';
import { mkdir,writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const server=await serve(),url='http://127.0.0.1:'+server.address().port+'/public/motion-replay.html';
const output=process.env.MOTION_REPLAY_DIR||'/tmp/basketball-motion-replay';await mkdir(output,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']});
try{
 const page=await browser.newPage({viewport:{width:960,height:540}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/Shader Error|WebGL: INVALID_OPERATION/.test(m.text()))errors.push(m.text());});
 await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html><body style="margin:0"></body></html>'}));
 await page.goto(url);
 await page.evaluate(async()=>{
  const THREE=await import('/public/vendor/three/three.module.js');
  const {TabletopBasketballClient}=await import('/public/js/games/tabletopBasketballClient.js');
  const {TabletopBasketballEngine}=await import('/public/js/shared/tabletopBasketballEngine.js');
  const {prepareAthlete}=await import('/public/js/games/basketballAthleteRig.js');
  const {prepareRecordedMotion}=await import('/public/js/games/basketballMotion.js');
  const scene=new THREE.Scene();scene.background=new THREE.Color('#171c27');const root=new THREE.Group();scene.add(root);
  const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setSize(800,450);renderer.setPixelRatio(1);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;document.body.append(renderer.domElement);
  scene.add(new THREE.HemisphereLight('#e4edff','#5c5145',1.35));
  const key=new THREE.DirectionalLight('#fff2df',2.0);key.position.set(-7,13,10);key.castShadow=true;key.shadow.mapSize.set(512,512);key.shadow.camera.left=-14;key.shadow.camera.right=14;key.shadow.camera.top=14;key.shadow.camera.bottom=-14;scene.add(key);
  const fill=new THREE.DirectionalLight('#c5d9ff',1.05);fill.position.set(6,7,-8);scene.add(fill);
  const participants=[{id:'a',name:'A'},{id:'b',name:'B'},{id:'c',name:'C'},{id:'d',name:'D'}];
  const engine=new TabletopBasketballEngine(participants,{},()=>.15,{teamSize:2,rules:'simulation',presentation:'realistic'});
  const client=new TabletopBasketballClient(root,engine.getStaticConfig(),'a',{isPreview:()=>true});
  const p=engine.players.find(p=>p.controllerId==='a');
  p.x=-2.1;p.z=1.1;engine._give(p);
  const opponent=engine.players.find(q=>q.team!==p.team&&q.index===0);opponent.x=-.85;opponent.z=2.2;opponent.angle=Math.PI;
  engine.players.filter(q=>q.index===1).forEach(q=>{q.x=2.3;q.z=q.team===0?2.8:4.2;});
  await Promise.all([prepareAthlete(),prepareRecordedMotion()]);client.applyState(engine.getState());client.update(1/24);
  const camera=new THREE.PerspectiveCamera(41,800/450,.1,60);let cameraZ=p.z,events=new Set(),clips=new Set();
  window.replay={step:(frame)=>{
   const t=frame/24,dt=1/24;
   engine.handleInput('a',{moveX:t<.80?.20:0,moveZ:t<1.0?.75:0,shoot:t>1.10&&t<1.50});
   engine.handleInput('b',{moveX:t<1.0?-.18:0,moveZ:t<1.0?-.15:0});
   engine.tick(dt);const s=engine.getState();if(s.event)events.add(s.event.type);client.applyState(s);client.update(dt);
   for(const av of client.avatars.values())if(av.rig?.model.userData.recordedMotion)clips.add(av.rig.model.userData.recordedMotion.clip);
   cameraZ+=(p.z-cameraZ)*.11;camera.position.set(4.9,2.75,cameraZ+5.7);camera.lookAt(p.x*.7,1.08,cameraZ+.65);renderer.render(scene,camera);
   return {jpg:renderer.domElement.toDataURL('image/jpeg',.9).split(',')[1],events:[...events],clips:[...clips]};
  }};
 });
 let last;
 for(let i=0;i<84;i++){last=await page.evaluate(i=>window.replay.step(i),i);await writeFile(output+'/frame-'+String(i).padStart(4,'0')+'.jpg',Buffer.from(last.jpg,'base64'));if(i%24===0)console.log('rendered',i,last.events,last.clips);}
 assert.ok(last.events.includes('shot'));assert.ok(last.clips.includes('shoot'));assert.deepEqual(errors,[]);console.log('PASS fixed-step actual engine replay',last.events,last.clips);
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
