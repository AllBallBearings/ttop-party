// Basketball-only production sound desk. Real CC0 court foley, original
// spoken callouts and designed impacts; see assets/tabletop-basketball/audio.
// Arcade and realistic are separate mixes; never change shared game audio.
import { sound } from '../audio.js';
import { EFFECTS } from '../../assets/tabletop-basketball/audio/manifest.js';
import { BOWL_EFFECTS } from '../../assets/tabletop-basketball/audio/bowlManifest.js';

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const finite=x=>Number.isFinite(x)?x:0;
const STORAGE_KEY='ttop_basketball_effects_volume';
const base=new URL('../../assets/tabletop-basketball/audio/',import.meta.url);
const bytesCache=new Map();
const decodedCache=new WeakMap();
const bytes=name=>{
 if(!bytesCache.has(name)){
  const p=fetch(new URL(name,base)).then(r=>{if(!r.ok)throw Error('Audio '+r.status);return r.arrayBuffer();});
  bytesCache.set(name,p);p.catch(()=>{if(bytesCache.get(name)===p)bytesCache.delete(name);});
 }
 return bytesCache.get(name);
};
function decoded(ctx,name){
 let map=decodedCache.get(ctx);if(!map)decodedCache.set(ctx,map=new Map());
 if(!map.has(name)){
  const p=bytes(name).then(b=>ctx.decodeAudioData(b.slice(0)));
  map.set(name,p);p.catch(()=>{if(map.get(name)===p)map.delete(name);});
 }
 return map.get(name);
}
// Full-band audio retains a little headroom before the group limiter.
const MIX = {
 real:{bounce:.67,far:.48,catch:.37,rim:.49,net:.41,step:.105,squeak:.24,
  whistle:.27,horn:.33,bed:.53,energy:.32,cheer:.68,gasp:.44,voice:.17,wet:.13},
 arcade:{bounce:.73,far:.51,catch:.46,rim:.59,net:.46,step:.105,squeak:.28,
  whistle:.29,horn:.36,bed:.56,energy:.39,cheer:.77,gasp:.49,voice:.36,wet:.075},
};
const bend=(x)=>Math.tanh(x);
export function getBasketballVolume(){
 try{const v=localStorage.getItem(STORAGE_KEY);return v===null?.72:clamp(Number(v)||0,0,1);}catch{return .72;}
}
export function setBasketballVolume(value){
 try{localStorage.setItem(STORAGE_KEY,String(clamp(Number(value)||0,0,1)));}catch{}
}
export class BasketballAudio {
 constructor({arcade=false}={}){
  this.arcade=arcade;this.mix=arcade?MIX.arcade:MIX.real;
  this.ctx=null;this.bank=null;this.bedBuffer=null;this.lastEvent=null;this.lastBounce=-Infinity;
  this.previousBall=null;this.lastTime=null;this.steps=new Map();this.lastStep=-Infinity;
  this.lastSpecial=-Infinity;this.lastTurbo=-Infinity;this.voiceUntil=0;this.crowdEnergy=0;this.disposed=false;
  this.active=new Set();this.motionContacts=new Set();this.fallback=new Map();this.variants=new Map();this.seed=27181;this.yaw=0;
  this.live=false;this.loading=false;this.bankState='loading';this.bedState='loading';this.energyState='loading';this.reactionState='loading';
  // Start local fetch before the first gesture. No external URLs, no playback
  // until the existing user-unlocked AudioContext can decode the buffers.
  if(typeof window!=='undefined'&&typeof fetch==='function'){
   bytes('soundbank.mp3').catch(()=>{});
   bytes(this.arcade?'arena-arcade.mp3':'arena-real.mp3').catch(()=>{});
   bytes('arena-energy.mp3').catch(()=>{});bytes('arena-reactions.mp3').catch(()=>{});
  }
 }
 random(){this.seed=(this.seed*16807)%2147483647;return this.seed/2147483647;}
 setViewYaw(yaw){if(Number.isFinite(yaw))this.yaw=yaw;}
 // Recorded-motion rigs report explicit visual contact edges. Mark them
 // before forwarding contacts so state-derived footsteps/landings do not
 // double-fire. Disable this if the recorded model is missing.
 setMotionContacts(playerId,enabled){if(!playerId)return;if(enabled)this.motionContacts.add(playerId);else this.motionContacts.delete(playerId);}
 _position(x=0,z=0){
  const c=Math.cos(this.yaw),s=Math.sin(this.yaw);
  const side=finite(x)*c-finite(z)*s,back=finite(x)*s+finite(z)*c;
  return {pan:clamp(side/7,-.93,.93),distance:clamp(Math.hypot(side,back*.64)/12,0,1)};
 }
 _target(param,value,t=.035){if(!param)return;if(param.setTargetAtTime)param.setTargetAtTime(value,this.ctx.currentTime,t);else param.value=value;}
 _ensure(){
  if(this.disposed||!sound.ctx||sound.ctx.state!=='running')return false;
  if(this.ctx===sound.ctx){this._target(this.bus.gain,sound.muted?0:getBasketballVolume(),.035);return !sound.muted;}
  if(sound.muted)return false;
  if(this.ctx)this._release();
  const ctx=this.ctx=sound.ctx;this.bankState='loading';this.bedState='loading';this.energyState='loading';this.reactionState='loading';
  this.bus=ctx.createGain();this.bus.gain.value=getBasketballVolume();
  this.comp=ctx.createDynamicsCompressor();this.comp.threshold.value=-14;this.comp.knee.value=12;this.comp.ratio.value=this.arcade?4.5:3.3;
  this.comp.attack.value=.003;this.comp.release.value=.16;
  this.bus.connect(this.comp);
  // Leave codec/phone speaker headroom even for simultaneous full-crowd and
  // rim impacts. The limiter catches dynamic peaks; a final trim prevents
  // the near-full-scale transients from reaching the destination.
  this.output=ctx.createGain();this.output.gain.value=.87;this.comp.connect(this.output);this.output.connect(ctx.destination);
  // Separate direct court, atmosphere, voice and spatial room sends with a
  // venue-scaled stereo impulse. Nothing connects directly to the suite's other FX.
  this.court=ctx.createGain();this.court.gain.value=1;this.court.connect(this.bus);
  this.crowd=ctx.createGain();this.crowd.gain.value=1;this.crowd.connect(this.bus);
  this.voices=ctx.createGain();this.voices.gain.value=1;this.voices.connect(this.bus);
  if(ctx.createConvolver){
   this.reverb=ctx.createConvolver();this.reverb.normalize=false;
   const len=Math.floor(ctx.sampleRate*(this.arcade?1.05:2.1)),ir=ctx.createBuffer(2,len,ctx.sampleRate);
   const taps=this.arcade?[[.034,.28],[.064,.20],[.103,.14],[.156,.08]]:[[.053,.26],[.086,.20],[.131,.15],[.193,.12],[.257,.075]];
   for(let c=0;c<2;c++){
    const a=ir.getChannelData(c);
    for(let i=0;i<len;i++){const t=i/ctx.sampleRate;a[i]=(this.random()*2-1)*Math.exp(-t*(this.arcade?7.2:3.9))*.010*(Math.min(1,t/.045));}
    for(const [t,g] of taps){const i=Math.round((t+c*.006)*ctx.sampleRate);if(i<len)a[i]+=g;}
   }
   this.reverb.buffer=ir;this.wet=ctx.createGain();this.wet.gain.value=this.mix.wet;
   this.reverb.connect(this.wet);this.wet.connect(this.bus);
  }
  if(typeof window!=='undefined'&&ctx.decodeAudioData){
   decoded(ctx,'soundbank.mp3').then(b=>{if(this.disposed||this.ctx!==ctx)return;this.bank=b;this.bankState='ready';})
    .catch(()=>{if(this.ctx===ctx)this.bankState='fallback';});
   decoded(ctx,this.arcade?'arena-arcade.mp3':'arena-real.mp3').then(b=>{if(this.disposed||this.ctx!==ctx)return;this.bedBuffer=b;this.bedState='ready';if(this.live)this._startBed();})
    .catch(()=>{if(this.ctx===ctx)this.bedState='fallback';});
   decoded(ctx,'arena-energy.mp3').then(b=>{if(this.disposed||this.ctx!==ctx)return;this.energyBuffer=b;this.energyState='ready';if(this.live)this._startBed();})
    .catch(()=>{if(this.ctx===ctx)this.energyState='fallback';});
   decoded(ctx,'arena-reactions.mp3').then(b=>{if(this.disposed||this.ctx!==ctx)return;this.reactionBank=b;this.reactionState='ready';})
    .catch(()=>{if(this.ctx===ctx)this.reactionState='fallback';});
  }else{this.bankState='fallback';this.bedState='fallback';this.energyState='fallback';this.reactionState='fallback';}
  return true;
 }
 _startBed(){
  if(this.disposed||!this.live||!this.ctx)return;
  const ctx=this.ctx;
  for(const [buffer,source,gain,offset] of [['bedBuffer','bedSource','bedGain',0],['energyBuffer','energySource','energyGain',3.1]]){
   if(!this[buffer]||this[source])continue;
   const src=ctx.createBufferSource(),g=ctx.createGain();
   this[source]=src;this[gain]=g;src.buffer=this[buffer];src.loop=true;
   g.gain.value=0;src.connect(g);g.connect(this.crowd);src.start(0,offset);
   if(gain==='bedGain')this._target(g.gain,this.mix.bed,.8);
  }
 }
 _bed(level){
  if(this.live)this._startBed();
  const energy=clamp((level-1)/.42,0,1);
  if(this.bedGain)this._target(this.bedGain.gain,this.mix.bed*(level<1?level:1-.12*energy),.65);
  if(this.energyGain)this._target(this.energyGain.gain,this.mix.energy*energy,.65);
 }
 _fallbackBuffer(key){
  // Audio assets unavailable while loading/offline? Generate a short material
  // resonance, never a sequence of cheap placeholder beeps. Speech is silent.
  if(this.fallback.has(key))return this.fallback.get(key);
  if(key.startsWith('arc_')||key.startsWith('real_'))return null;
  const ctx=this.ctx,sr=ctx.sampleRate,
   profiles={
    bounce:[.19,94,14,.78,.2],bounce_far:[.27,83,11,.65,.24],catch:[.14,210,28,.30,.47],
    rim:[.52,558,11,.45,.16],bankshot:[.48,315,12,.50,.3],net:[.19,430,17,.11,.62],
    step:[.14,79,30,.60,.24],squeak:[.14,1590,15,.22,.42],whistle:[.55,2210,4,.25,.22],
    buzzer:[.72,120,3,.63,.11],cheer:[1.55,300,2,.03,.7],gasp:[.65,735,3,.06,.58],
    slam:[.55,77,10,.82,.41],shatter:[.82,2253,13,.37,.5],
    fire:[.63,130,4,.15,.60],dash:[.23,170,13,.20,.56],charge:[.47,230,5,.13,.5],whoosh:[.20,215,12,.13,.45],
   };
  const [life,f,d,tonal,noisy]=profiles[key]||profiles.catch;
  const buf=ctx.createBuffer(1,Math.max(1,Math.floor(sr*life)),sr),a=buf.getChannelData(0);
  let low=0,oldN=0;
  for(let i=0;i<a.length;i++){
   const t=i/sr,n=this.random()*2-1;low+=((key==='squeak'||key==='net')?.19:.065)*(n-low);
   const env=Math.min(1,t/.004)*Math.exp(-t*d);
   const ring=Math.sin(2*Math.PI*(f*t-f*.17*t*t))*tonal+Math.sin(2*Math.PI*f*2.21*t)*tonal*.23;
   const texture=(key==='net'||key==='squeak'||key==='shatter')?(n-low*.8):low+((n-oldN)*.22);oldN=n;
   a[i]=bend((ring+texture*noisy)*env*.78);
  }
  this.fallback.set(key,buf);return buf;
 }
 _next(key,variantCount){
  const prev=this.variants.get(key);let idx=Math.floor(this.random()*variantCount);
  if(variantCount>1&&idx===prev)idx=(idx+1)%variantCount;
  this.variants.set(key,idx);return idx;
 }
 _play(key,{gain=1,x=0,z=0,delay=0,rate=1,group='court',priority=0,reverb=true}={}){
  if(!this.ctx||this.disposed||sound.muted||getBasketballVolume()===0)return 0;
  const ctx=this.ctx;let b=this.bank,offset=0,duration=0;
  const reaction={cheer:'cheer',dunk_crowd:'dunk',gasp:'gasp',defense_crowd:'defense'}[key];
  const bowlKey=reaction&&(this.arcade?'arcade_':'real_')+reaction;
  let regionKey=key;
  if(group==='crowd'&&this.reactionBank&&BOWL_EFFECTS[bowlKey]){
   b=this.reactionBank;regionKey=bowlKey;
  }else if(reaction){regionKey=reaction==='dunk'?'cheer':reaction==='defense'?'gasp':key;}
  const regions=b===this.reactionBank?BOWL_EFFECTS[regionKey]:EFFECTS[regionKey];
  if(b&&regions?.length){const region=regions[this._next(regionKey,regions.length)];[offset,duration]=region;}
  else{b=this._fallbackBuffer(regionKey);if(!b)return 0;duration=b.duration||.26;}
  if(this.active.size>=24){
   // Favor rim, buzzer and voice over a distant incidental footstep.
   const weak=[...this.active].sort((a,b)=>a.priority-b.priority||a.started-b.started)[0];
   if(!weak||weak.priority>priority)return 0;
   this._stop(weak);
  }
  const t=ctx.currentTime+Math.max(0,delay),src=ctx.createBufferSource(),g=ctx.createGain();
  const {pan,distance}=this._position(x,z);
  src.buffer=b;if(src.playbackRate)src.playbackRate.value=rate;
  // Physically modest distance/air attenuation; voice and crowd are diffuse
  // in the arena, court transients retain distinct positions.
  const positioned=group==='court';g.gain.value=gain*(positioned?(1-distance*.31):1);
  let input=src,eq=null,panner=null;
  if(ctx.createBiquadFilter&&positioned&&distance>.18){
   eq=ctx.createBiquadFilter();eq.type='lowpass';eq.frequency.value=12500-distance*7700;src.connect(eq);input=eq;
  }
  input.connect(g);let tail=g;
  if(positioned&&ctx.createStereoPanner){panner=ctx.createStereoPanner();panner.pan.value=pan;g.connect(panner);tail=panner;}
  tail.connect(group==='voice'?this.voices:group==='crowd'?this.crowd:this.court);
  if(reverb&&this.reverb&&group!=='crowd'){
   // The real mode hears hardwood and metal reflections; the arcade mix is
   // shorter and drier, so player calls and huge effects stay punchy.
   tail.connect(this.reverb);
  }
  const v={src,g,eq,panner,started:t,priority,group};this.active.add(v);
  src.onended=()=>this._clean(v);
  try{if(b===this.bank||b===this.reactionBank)src.start(t,offset,duration);else src.start(t);}
  catch{this._clean(v);return 0;}
  // Duration is sample content time, playbackRate scales wall-clock time.
  return duration/Math.max(.1,rate);
 }
 _clean(v){if(!this.active.delete(v))return;try{v.src.disconnect();v.eq?.disconnect();v.g.disconnect();v.panner?.disconnect();}catch{}}
 _stop(v){try{v.src.onended=null;v.src.stop();}catch{}this._clean(v);}
 _court(key,level,x,z,opts={}){return this._play(key,{gain:level,x,z,rate:.92+this.random()*.16,...opts});}
 _crowd(key,level,opts={}){
  if(key==='cheer'||key==='dunk_crowd'){this.crowdEnergy=Math.min(1.2,this.crowdEnergy+(key==='dunk_crowd'?.95:.62));if(this.ctx)this.lastCheerAt=this.ctx.currentTime;}
  else if(key==='defense_crowd')this.crowdEnergy=Math.min(1.2,this.crowdEnergy+.34);
  else if(key==='gasp')this.crowdEnergy=Math.max(0,this.crowdEnergy-.16);
  if(this.live)this._bed(1+this.crowdEnergy*.24);
  return this._play(key,{gain:level,group:'crowd',reverb:false,priority:2,rate:.97+this.random()*.06,...opts});
 }
 _comment(keys,{delay=0,critical=false}={}){
  if(!this.bank||!this.ctx||!keys.length)return;
  const t=this.ctx.currentTime+delay;
  if(t<this.voiceUntil&&!critical)return;
  if(t<this.voiceUntil&&critical){
   // Do not let voices talk over one another. Cut the reaction only for a
   // final buzzer or visible glass break.
   for(const v of [...this.active])if(v.group==='voice')this._stop(v);
  }
  const key=keys[Math.floor(this.random()*keys.length)];
  const length=this._play(key,{gain:this.mix.voice,group:'voice',delay,priority:4,rate:this.arcade?1.03:1,reverb:!this.arcade});
  if(length){this.voiceUntil=t+length+(this.arcade?.86:1.1);}
 }
 footContact(player,strength=1,squeak=false){
  const t=this.lastTime??0,old=this.steps.get(player?.id);if(!player||!this._ensure())return;
  if(old&&t-(old.externalAt??-Infinity)<.09)return;
  if(old)old.externalAt=t;
  const v=clamp(strength,.15,1.3);
  this._court('step',this.mix.step*v,player.x,player.z);
  if(squeak)this._court('squeak',this.mix.squeak*v,player.x,player.z,{priority:1,delay:.008});
 }
 special(type,x=0,z=0){
  if(!this.arcade||!this._ensure())return;
  const t=this.lastTime??0;if(t-this.lastSpecial<.40)return;this.lastSpecial=t;
  if(type==='shatter'){
   this._court('shatter',.67,x,z,{priority:5,rate:.95});
   if(this.ctx.currentTime-(this.lastCheerAt??-Infinity)>.4)this._crowd('dunk_crowd',this.mix.cheer*1.05,{delay:.12});
   this._comment(['arc_shatter'],{delay:.27,critical:true});
  }else if(type==='fire'||type==='overdrive')this._court('fire',.43,x,z,{priority:3,rate:1});
 }
 _event(e,state,previousBall){
  const b=state.ball,m=this.mix;
  let at=state.players?.find(p=>p.id===e.player)||b;
  const x=finite(at.x),z=finite(at.z);
  switch(e.type){
   case 'inbound':
    if(!this.live&&this.arcade)this._comment(['arc_start'],{delay:.05});
    break;
   case 'score':{
    const dunk=!!e.dunk,shooter=state.players?.find(p=>p.id===previousBall?.shooter);
    if(dunk){
     if(this.arcade)this._court('slam',.66,x,z,{priority:5,rate:.96});
     else{this._court('rim',m.rim*1.13,x,z,{priority:4});this._court('bounce',m.bounce*.56,x,z,{priority:3,delay:.035,rate:.77});}
    }
    this._court('net',m.net*(dunk?1.05:1),x,z,{priority:3,delay:dunk?.055:0});
    this._crowd(dunk?'dunk_crowd':'cheer',m.cheer*(dunk?1.19:e.points===3?1.06:.83),{delay:.055});
    if(this.arcade){
     const hot=Number(shooter?.heat)>=2;
     if(hot&&Number(shooter?.heat)===2){
      this._court('fire',.36,x,z,{priority:3,delay:.11});
      this._comment(['arc_hot'],{delay:.21});
     }else if(dunk||e.points===3||this.random()<.38)this._comment(dunk?['arc_dunk1','arc_dunk2','arc_dunk3']:e.points===3?['arc_three1','arc_three2']:['arc_two1','arc_two2'],{delay:.16});
    }else{
     // Arena PA acknowledges a made basket rather than constantly calling
     // routine dribbles, steals and ordinary possessions.
     if(dunk||e.points===3)
      this._comment(dunk?['real_dunk']:e.points===3?['real_three']:['real_two'],{delay:.24});
    }
    break;
   }
   case 'miss':
    this._court('rim',m.rim,x,z,{priority:4,rate:.88+this.random()*.19});
    this._crowd('gasp',m.gasp*.8);break;
   case 'shot':
    this._court('catch',m.catch*.45,x,z,{priority:2,rate:1.17});
    if(this.arcade)this._court('whoosh',.16,x,z,{priority:1,delay:.01});
    break;
   case 'pass':
    this._court('catch',m.catch*.56,x,z,{priority:2,rate:1.12});
    if(this.arcade)this._court('whoosh',.20,x,z,{delay:.015});
    break;
   case 'dunk':case 'alley_oop':
    this._court('catch',m.catch*.5,x,z,{priority:2});
    if(this.arcade){this._court('charge',e.type==='dunk'?.28:.25,x,z,{priority:3});if(e.type==='alley_oop')this._comment(['arc_oop'],{delay:.07});}
    break;
   case 'block':case 'steal':case 'intercept':
    this._court('catch',m.catch*(e.type==='block'?1.24:1.05),x,z,{priority:3,rate:e.type==='block'?.8:1.02});
    this._court('squeak',m.squeak*.75,x,z,{delay:.02,priority:1});
    this._crowd('defense_crowd',m.gasp,{delay:.05});
    if(this.arcade){this._court('dash',.30,x,z,{priority:3});this._comment(e.type==='block'?['arc_block']:['arc_steal'],{delay:.10});}
    break;
   case 'skill':
    this._court('squeak',m.squeak*1.22,x,z,{priority:2});
    if(this.arcade)this._court('dash',.30,x,z,{priority:2});break;
   case 'foul':case 'turnover':case 'out_of_bounds':
    this._court('whistle',m.whistle,x,z,{priority:4,rate:.98});break;
   case 'shot_clock':
    this._court('buzzer',m.horn,0,z,{priority:5,rate:1});
    this._comment(this.arcade?['arc_clock']:['real_clock'],{delay:.47});break;
   case 'overtime':
    this._court('buzzer',m.horn,0,0,{priority:5,rate:1});
    this._crowd('cheer',m.cheer*.8,{delay:.23});break;
   case 'game_over':
    this._court('buzzer',m.horn,0,0,{priority:5,rate:.91});
    this._crowd('dunk_crowd',m.cheer*1.12,{delay:.2});
    this._comment(this.arcade?['arc_final']:['real_final'],{delay:.55,critical:true});
    break;
   default:break;
  }
 }
 update(state){
  if(!state?.ball||this.disposed)return;
  const time=finite(state.roundTime),ball=state.ball,oldTime=this.lastTime,oldBall=this.previousBall,oldID=this.lastEvent;
  this.lastTime=time;this.previousBall={...ball};this.lastEvent=state.event?.id;
  const dt=oldTime===null?0:clamp(time-oldTime,0,.2);
  const playing=state.phase?state.phase==='playing':true;
  const first=!this.live&&playing;
  if(!this._ensure()){this.live=playing;for(const p of state.players||[])this.steps.set(p.id,{vx:finite(p.vx),vz:finite(p.vz),stamina:p.stamina,action:p.action,stride:0});return;}
  // A prior unlocked snapshot is required for events except fresh live
  // inbound. Prevent old score calls replaying after tab or audio resumption.
  if(state.event&&state.event.id!==oldID)this._event(state.event,state,oldBall);
  this.live=playing;
  if(first)this._startBed();
  this.crowdEnergy=Math.max(0,this.crowdEnergy-dt*.31);
  // The crowd persists under commentary and rises in anticipation while a
  // shot hangs in the air. Tight late games have a higher pressure floor.
  const close=Array.isArray(state.score)&&Math.abs(finite(state.score[0])-finite(state.score[1]))<4;
  const late=(Number.isFinite(state.clock)&&state.clock<20&&close)? .13 : 0;
  const owner=state.players?.find(p=>p.id===ball.owner);
  const driving=ball.mode==='controlled'&&owner&&Math.hypot(finite(owner.vx),finite(owner.vz))>3&&Math.abs(finite(ball.z))>4?.09:0;
  const urgent=Number.isFinite(state.shotClock)&&state.shotClock<5&&state.shotClock>0?.08:0;
  const pressure=playing?(1+this.crowdEnergy*.29+(ball.mode==='shot'?.16:0)+late+driving+urgent):.14;
  this._bed(pressure);
  if(!playing)return;
  let caught=false;
  if(oldBall&&ball.mode==='controlled'&&oldBall.mode!=='controlled'&&oldBall.mode!=='dead'&&state.event?.type!=='steal'&&state.event?.type!=='intercept'){
   this._court('catch',this.mix.catch*.93,ball.x,ball.z,{priority:2});caught=true;
  }
  if(oldBall&&(ball.mode==='controlled'||ball.mode==='loose')&&!caught&&ball.mode===oldBall.mode&&ball.y<.38&&oldBall.y>=.38&&time-this.lastBounce>.16){
   this.lastBounce=time;
   const key=(Math.abs(finite(ball.z))>6||Math.abs(finite(ball.x))>4.3)&&!this.arcade?'bounce_far':'bounce';
   const owner=state.players?.find(p=>p.id===ball.owner);
   const speed=Math.hypot(finite(owner?.vx),finite(owner?.vz));
   const descent=dt>0?Math.max(0,(oldBall.y-ball.y)/dt):0;
   const force=clamp(.84+descent*.018+speed*.038,.85,1.14);
   this._court(key,(key==='bounce'?this.mix.bounce:this.mix.far)*force,ball.x,ball.z,{priority:2,rate:clamp(.94+force*.055+this.random()*.075,.92,1.12)});
  }
  const activeBall=ball.mode!=='dead'&&ball.mode!=='made',near=[];
  for(const p of state.players||[]){
   const prev=this.steps.get(p.id)||{vx:finite(p.vx),vz:finite(p.vz),stamina:p.stamina,action:p.action,stride:this.random()*.5};
   const vx=finite(p.vx),vz=finite(p.vz),speed=Math.hypot(vx,vz),turn=Math.hypot(vx-prev.vx,vz-prev.vz);
   const q={...prev,vx,vz,stamina:p.stamina,action:p.action,stride:prev.stride};
   const dist=Math.hypot(finite(p.x)-finite(ball.x),finite(p.z)-finite(ball.z));
   const scale=clamp(1-dist*.073,.28,1);
   const authored=this.motionContacts.has(p.id);
   const air=['shoot','block','dunk'].includes(p.action),wasAir=['shoot','block','dunk'].includes(prev.action);
   // Distance-integrated cadence produces footfalls while running, not only
   // while steering. Visual controller can override with exact contacts.
   if(!authored&&activeBall&&speed>.52&&!air&&dt>0){
    q.stride+=(Math.min(speed,7)*dt)/(.67+Math.min(speed,6)*.085);
    const crossed=q.stride>=1;q.stride%=1;
    if(time-(q.externalAt??-Infinity)>.18&&(crossed||(turn>1.6&&speed>1.45)))near.push({p,speed,scale,turn});
   }
   if(!authored&&activeBall&&wasAir&&!air&&time-(q.externalAt??-Infinity)>.18){
    this._court('step',this.mix.step*(prev.action==='dunk'?1.60:1.15)*scale,p.x,p.z,{priority:1,rate:.83});
    q.stride=0;
   }
   if(this.arcade&&speed>4&&Number.isFinite(p.stamina)&&Number.isFinite(prev.stamina)&&prev.stamina-p.stamina>dt*.11&&time-this.lastTurbo>1.0){
    this.lastTurbo=time;this._court('dash',.19*scale,p.x,p.z,{priority:1});
   }
   this.steps.set(p.id,q);
  }
  // Cap incidental events in 5v5 so phones don't churn dozens of nodes per
  // frame. Focus closest/fastest players; always retain spatially distinct
  // foreground dribble, catches, rim and calls.
  near.sort((a,b)=>b.scale-a.scale||b.turn-a.turn);
  if(time-this.lastStep>.085&&near.length){
   for(const n of near.slice(0,2)){
    const {p,speed,scale,turn}=n;
    this._court('step',this.mix.step*clamp(speed/3,.38,1.2)*scale,p.x,p.z);
    if(turn>1.25&&speed>1.4)this._court('squeak',this.mix.squeak*scale*clamp(turn/2,.45,1.25),p.x,p.z,{delay:.013,priority:1});
   }
   this.lastStep=time;
  }
 }
 _release(){
  for(const v of [...this.active])this._stop(v);
  for(const [src,gain] of [[this.bedSource,this.bedGain],[this.energySource,this.energyGain]]){try{src?.stop();src?.disconnect();gain?.disconnect();}catch{}}
  for(const n of [this.court,this.crowd,this.voices,this.reverb,this.wet,this.bus,this.comp,this.output])try{n?.disconnect();}catch{}
  this.bedSource=null;this.bedGain=null;this.energySource=null;this.energyGain=null;this.energyBuffer=null;this.reactionBank=null;this.reverb=null;this.wet=null;this.bank=null;this.bedBuffer=null;this.fallback.clear();
 }
 dispose(){if(this.disposed)return;this.disposed=true;this.live=false;this.motionContacts.clear();this._release();}
}
