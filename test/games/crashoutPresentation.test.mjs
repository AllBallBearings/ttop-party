import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../public/vendor/three/three.module.js';
import { HostController } from '../../public/js/hostController.js';
import { CrashoutEngine } from '../../public/js/shared/crashoutEngine.js';
import { normalizeCrashoutPresentation, CRASHOUT_PRESENTATIONS } from '../../public/js/shared/crashoutPresentation.js';
import { courses } from '../../public/js/shared/crashoutCourses.js';
import { cityLots } from '../../public/js/shared/crashoutScene.js';
import { CrashoutRealFx } from '../../public/js/games/crashoutRealFx.js';
const roster=[{id:'h',name:'Host',isHost:true,color:'#aaa'},{id:'g',name:'Guest',color:'#abc'}];
test('Classic is the backward-compatible default; unsupported styles normalize safely',()=>{
  assert.deepEqual(CRASHOUT_PRESENTATIONS.map(s=>s.id),['voxel','realistic']);
  assert.equal(normalizeCrashoutPresentation(undefined),'voxel');
  assert.equal(normalizeCrashoutPresentation('made-up'),'voxel');
  assert.equal(normalizeCrashoutPresentation('realistic'),'realistic');
  assert.equal(new CrashoutEngine(roster).getStaticConfig().presentation,'voxel');
});
test('Host configuration broadcasts and is frozen for an active Crashout match',()=>{
  let meta,started;
  const host=new HostController({sendRelay(){},onHostRosterChange:m=>meta=m,onLocalGameStarted:m=>started=m,onLocalState(){},onLocalReturnedLobby(){},getBoardScale:()=>1});
  host.activate(roster);host.selectGame('crashout');host.setCrashoutPresentation('realistic');
  assert.equal(meta.crashoutPresentation,'realistic');
  try{
    host.startGame('crashout',{startPaused:true});assert.equal(started.config.presentation,'realistic');
    host.startGame('crashout',{startPaused:true});assert.equal(started.config.presentation,'realistic');
    host.setCrashoutPresentation('voxel');assert.equal(meta.crashoutPresentation,'voxel');
    assert.equal(host.activeEngine.getStaticConfig().presentation,'realistic');
    host.returnToLobby();host.setCrashoutPresentation('voxel');
    host.startGame('crashout',{startPaused:true});assert.equal(started.config.presentation,'voxel');
  } finally {host.deactivate();}
});
test('realistic and classic presentation simulate identical authoritative crashes',()=>{
  const a=new CrashoutEngine(roster,{},0,{presentation:'voxel'}), b=new CrashoutEngine(roster,{},0,{presentation:'realistic'});
  for(const e of [a,b]){e.tick(.5);e.launch();}
  for(let i=0;i<600;i++){
    if(i%60===0)for(const e of [a,b]) e.handleInput('h',{shoot:true,stickX:0});
    for(const e of [a,b])e.tick(1/30);
    assert.deepEqual(a.getState(),b.getState());
  }
});
test('realistic collision effects reconstruct and clear deterministically on backward replay',()=>{
  const scene=new THREE.Group(),fx=new CrashoutRealFx(scene),lots=cityLots(0);
  const state={simTime:4.4,events:[[1,4,0,.8,0,7,1],[2,4.1,4,.6,0,-1,.87]],buildings:lots.map((_,i)=>i===0?.8:0),bodies:[[0,0,0,0,.91,.4]]};
  fx.update(state,courses[0],lots);
  const capture=()=>fx.batches.map(m=>[m.count,Array.from(m.instanceMatrix.array.slice(0,m.count*16))]);
  const first=capture();assert.ok(fx.fire.count>0&&fx.smoke.count>0&&fx.stone.count>0&&fx.glass.count>0);
  fx.update({...state,simTime:1,events:[],buildings:lots.map(()=>0),bodies:[[0,0,0,0,0,0]]},courses[0],lots);
  assert.ok(fx.batches.every(m=>m.count===0));
  fx.update(state,courses[0],lots);assert.deepEqual(capture(),first);
  fx.dispose();assert.equal(scene.children.length,0);
});
