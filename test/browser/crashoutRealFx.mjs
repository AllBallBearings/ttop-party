import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { serve } from '../plinth/browser/run-e2e.mjs';
const server=await serve();let browser;
try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']});
  const p=await browser.newPage({viewport:{width:900,height:600}});const errors=[];
  p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'&&m.text().includes('Shader Error'))errors.push(m.text());});
  await p.goto('http://127.0.0.1:'+server.address().port+'/public/crashout.html');
  const stats=await p.evaluate(async()=>{
    const THREE=await import('/public/vendor/three/three.module.js');
    const {CrashoutRealFx}=await import('/public/js/games/crashoutRealFx.js');
    const {courses}=await import('/public/js/shared/crashoutCourses.js');
    const {cityLots}=await import('/public/js/shared/crashoutScene.js');
    const scene=new THREE.Scene();scene.background=new THREE.Color(0x8997a0);
    document.body.replaceChildren();document.body.style.maxWidth='none';document.body.style.padding=0;
    const r=new THREE.WebGLRenderer({antialias:true});r.setSize(innerWidth,innerHeight);r.toneMapping=THREE.ACESFilmicToneMapping;document.body.append(r.domElement);
    scene.add(new THREE.HemisphereLight(0xd6e3fd,0x77716c,2));const d=new THREE.DirectionalLight(0xffe6ca,3);d.position.set(-5,9,6);scene.add(d);
    const g=new THREE.Mesh(new THREE.PlaneGeometry(26,26),new THREE.MeshStandardMaterial({color:0x494e50,roughness:.92}));g.rotateX(-Math.PI/2);scene.add(g);
    const car=new THREE.Mesh(new THREE.BoxGeometry(1.8,1.1,4.2),new THREE.MeshStandardMaterial({color:0x781819,metalness:.3,roughness:.3}));car.position.y=.61;scene.add(car);
    const camera=new THREE.PerspectiveCamera(42,innerWidth/innerHeight,.1,80);camera.position.set(10,7,12);camera.lookAt(0,1.3,0);
    const f=new CrashoutRealFx(scene);
    const lots=cityLots(0);
    const state={simTime:4.24,events:[[1,4,0,.65,0,7,1],[2,4.1,2,.5,0,-1,.9]],buildings:lots.map(()=>0),bodies:[[0,0,0,0,.91,0]]};
    f.update(state,courses[0],lots);r.render(scene,camera);
    return {draws:r.info.render.calls,particles:f.batches.map(m=>m.count)};
  });
  assert.ok(stats.particles[0]>0&&stats.particles[1]>0);assert.deepEqual(errors,[]);
  if(process.env.CRASHOUT_FX_SHOT)await p.screenshot({path:process.env.CRASHOUT_FX_SHOT});
  console.log('PASS realistic particle shaders and instance batches',stats);
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
