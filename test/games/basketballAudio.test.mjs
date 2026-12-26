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
