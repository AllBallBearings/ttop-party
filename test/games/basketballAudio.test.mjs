import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BasketballAudio, getBasketballVolume, setBasketballVolume } from '../../public/js/games/basketballAudio.js';
import { sound } from '../../public/js/audio.js';

const param=()=>({value:0,setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){},setTargetAtTime(){}});
const mockNode=()=>({connect(){},disconnect(){},start(){},stop(){this.onended?.();},gain:param(),frequency:param(),pan:param(),Q:param(),
  threshold:param(),knee:param(),ratio:param(),attack:param(),release:param()});
const state=(id,type,time,bally=.3)=>({gameId:'tabletop-basketball',roundTime:time,event:{id,type,team:0},ball:{mode:'controlled',x:0,y:bally},players:[]});

test('basketball sound desk creates a dedicated mix only on an unlocked context and ignores repeat snapshots',()=>{
  const old=sound.ctx;
  let voices=0;
  const ctx={state:'suspended',currentTime:5,sampleRate:1000,destination:mockNode(),
    createGain:mockNode,createDynamicsCompressor:mockNode,createStereoPanner:mockNode,createBiquadFilter:mockNode,
    createOscillator:()=>{voices++;return mockNode();},createBufferSource:()=>{voices++;return mockNode();},
    createBuffer:(c,n)=>({getChannelData:()=>new Float32Array(n)})};
  sound.ctx=ctx;
  const mix=new BasketballAudio({arcade:true});
  try{
    mix.update(state(1,'score',0,1));assert.equal(voices,0);
    ctx.state='running';
    mix.update(state(2,'score',.2,1));assert.ok(voices>0);
    const before=voices;
    mix.update(state(2,'score',.3,1));assert.equal(voices,before);
    mix.update(state(2,'score',.5,.2));assert.ok(voices>before);
    const beforeDispose=voices;
    mix.dispose();mix.update(state(3,'miss',3,1));assert.equal(voices,beforeDispose);
  }finally{sound.ctx=old;mix.dispose();}
});

test('volume stays bounded and missing browser storage does not throw',()=>{
  const old=globalThis.localStorage;
  let v=null;
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>v,setItem:(k,value)=>{v=value;}}});
  try{
    assert.equal(getBasketballVolume(),.72);
    setBasketballVolume(2);assert.equal(getBasketballVolume(),1);
    setBasketballVolume(-1);assert.equal(getBasketballVolume(),0);
    setBasketballVolume(.45);assert.equal(getBasketballVolume(),.45);
  }finally{Object.defineProperty(globalThis,'localStorage',{configurable:true,value:old});}
});

test('two modes have distinctly different shot/dunk/skills audio cues',()=>{
  for(const arcade of [false,true]){
    const mix=new BasketballAudio({arcade});const cues=[];
    mix._court=(name)=>cues.push(name);mix._crowd=(name)=>cues.push(name);mix._comment=(names)=>cues.push(...names);
    const s=state(4,'score',2,2);s.ball.mode='made';s.event={id:4,type:'score',team:0,dunk:true,points:2};
    mix._event(s.event,s,{mode:'shot'});assert.ok(cues.includes('net'));
    assert.equal(cues.includes('slam'),arcade);
    assert.equal(cues.includes('rim'),!arcade);
    assert.equal(cues.some(c=>c.startsWith('arc_dunk')),arcade);
    assert.equal(cues.includes('real_dunk'),!arcade);
    cues.length=0;s.event={id:5,type:'skill'};mix._event(s.event,s,{mode:'controlled'});
    assert.ok(cues.includes('squeak'));assert.equal(cues.includes('dash'),arcade);
    mix.dispose();
  }
});

test('pan follows listener yaw rather than static world x',()=>{
 const mix=new BasketballAudio();
 mix.setViewYaw(0);assert.ok(mix._position(4,0).pan>.5);
 mix.setViewYaw(Math.PI);assert.ok(mix._position(4,0).pan<-.5);
 mix.setViewYaw(Math.PI/2);assert.ok(mix._position(0,4).pan<-.5);
 mix.dispose();
});

test('steady movement produces cadence footsteps, not merely direction-change squeaks',()=>{
 const mix=new BasketballAudio();const hits=[];
 mix.ctx={currentTime:0};mix._ensure=()=>true;mix._bed=()=>{};mix._event=()=>{};
 mix._court=(key)=>hits.push(key);mix._crowd=()=>{};
 const s=state(1,'inbound',0,1);s.phase='playing';s.players=[{id:'a',vx:3.6,vz:0,x:0,z:0,stamina:1,action:'idle'}];
 for(let i=0;i<22;i++){s.roundTime=i*.055;mix.update(s);}
 assert.ok(hits.filter(k=>k==='step').length>=2,hits.join(','));
 assert.ok(hits.filter(k=>k==='squeak').length<=1);
 mix.dispose();
});

test('authored motion contacts suppress synthetic footsteps and landings',()=>{
 const mix=new BasketballAudio(),hits=[];mix.ctx={currentTime:0};mix._ensure=()=>true;mix._bed=()=>{};mix._event=()=>{};
 mix._court=(key)=>hits.push(key);mix._crowd=()=>{};
 const s=state(1,'inbound',0,1);s.phase='playing';const p={id:'a',vx:3.6,vz:0,x:0,z:0,stamina:1,action:'idle'};s.players=[p];
 mix.setMotionContacts(p.id,true);
 for(let i=0;i<22;i++){s.roundTime=i*.055;mix.update(s);}
 assert.equal(hits.filter(k=>k==='step').length,0);
 mix.footContact(p,.8,true);assert.deepEqual(hits,['step','squeak']);
 mix.footContact(p,.8,true);assert.deepEqual(hits,['step','squeak']);
 mix.setMotionContacts(p.id,false);
 for(let i=22;i<44;i++){s.roundTime=i*.055;mix.update(s);}
 assert.ok(hits.filter(k=>k==='step').length>1);mix.dispose();
});

test('crowd reactions add persistent pressure rather than fading under speech',()=>{
 const mix=new BasketballAudio({arcade:true});mix.ctx={currentTime:0};mix._ensure=()=>true;mix._play=()=>.2;mix._court=()=>{};mix._comment=()=>{};
 const levels=[];mix._bed=(n)=>levels.push(n);mix.live=true;mix._crowd('cheer',mix.mix.cheer);
 assert.ok(mix.crowdEnergy>.5);
 const s=state(1,'inbound',1,1);s.phase='playing';s.ball.mode='shot';s.score=[20,19];s.clock=12;
 mix.voiceUntil=99;mix.update(s);
 assert.ok(levels.at(-1)>1.25);
 mix.dispose();
});

test('arena distinguishes ordinary score, dunk, defense and miss reaction banks',()=>{
 const mix=new BasketballAudio(),cues=[];
 mix._court=()=>{};mix._comment=()=>{};mix._crowd=key=>cues.push(key);
 const s=state(1,'score',1);
 for(const extra of [{type:'score',points:2},{type:'score',points:2,dunk:true},{type:'block'},{type:'miss'}])mix._event({...s.event,...extra},s,{mode:'shot'});
 assert.deepEqual(cues,['cheer','dunk_crowd','defense_crowd','gasp']);
 mix.dispose();
});

test('arena pressure blends independent distant seating beds and quiets during stoppages',()=>{
 const mix=new BasketballAudio();mix.ctx={currentTime:0};const g=()=>({gain:{value:0}});
 mix.bedGain=g();mix.energyGain=g();
 mix._bed(1);assert.equal(mix.bedGain.gain.value,mix.mix.bed);assert.equal(mix.energyGain.gain.value,0);
 mix._bed(1.5);assert.ok(mix.bedGain.gain.value<mix.mix.bed);assert.equal(mix.energyGain.gain.value,mix.mix.energy);
 mix._bed(.14);assert.ok(mix.bedGain.gain.value<.1);assert.equal(mix.energyGain.gain.value,0);
 mix.dispose();
});
