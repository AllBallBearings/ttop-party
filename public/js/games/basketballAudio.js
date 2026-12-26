// Original synthesized basketball sound design. No recorded game sounds,
// music, or branded callouts. Uses the suite's unlocked AudioContext, but a
// dedicated compressed/panned effects bus, so other games are unchanged.
import { sound } from '../audio.js';

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const STORAGE_KEY='ttop_basketball_effects_volume';
export function getBasketballVolume(){
  try {const v=localStorage.getItem(STORAGE_KEY);return v===null ? .72 : clamp(Number(v)||0,0,1);}catch{return .72;}
}
export function setBasketballVolume(value){
  try{localStorage.setItem(STORAGE_KEY,String(clamp(Number(value)||0,0,1)));}catch{}
}
export class BasketballAudio {
  constructor({arcade=false}={}) {
    this.arcade=arcade;this.ctx=null;this.lastEvent=null;this.lastBounce=-Infinity;
    this.lastBallY=1;this.steps=new Map();this.lastStep=-Infinity;this.disposed=false;
  }
  _ensure(){
    if(this.disposed||sound.muted||!sound.ctx||sound.ctx.state!=='running')return false;
    if(this.ctx===sound.ctx)return true;
    this.ctx=sound.ctx;const ctx=this.ctx;
    this.bus=ctx.createGain();this.bus.gain.value=getBasketballVolume();
    this.comp=ctx.createDynamicsCompressor();
    this.comp.threshold.value=-17;this.comp.knee.value=15;this.comp.ratio.value=8;
    this.comp.attack.value=.002;this.comp.release.value=.12;this.bus.connect(this.comp);this.comp.connect(ctx.destination);
    const length=Math.floor(ctx.sampleRate*1.2);
    this.noise=ctx.createBuffer(1,length,ctx.sampleRate);
    const samples=this.noise.getChannelData(0);let seed=261
    for(let i=0;i<length;i++){seed=(seed*16807)%2147483647;samples[i]=seed/2147483647*2-1;}
    return true;
  }
  _route(source,peak,life,offset,pan,filter){
    const ctx=this.ctx,t=ctx.currentTime+offset,g=ctx.createGain();
    g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(Math.max(.0002,peak),t+Math.min(.009,life*.2));
    g.gain.exponentialRampToValueAtTime(.0001,t+life);
    if(filter){source.connect(filter);filter.connect(g);}else source.connect(g);
    let out=g;
    if(ctx.createStereoPanner){const p=ctx.createStereoPanner();p.pan.value=clamp(pan,-.8,.8);g.connect(p);out=p;}
    out.connect(this.bus);source.onended=()=>{source.disconnect();filter?.disconnect();g.disconnect();if(out!==g)out.disconnect();};
    source.start(t);source.stop(t+life+.01);
  }
  _tone(f0,f1,life,peak,pan=0,offset=0,type='sine'){
    if(!this.ctx)return;const ctx=this.ctx,t=ctx.currentTime+offset,osc=ctx.createOscillator();osc.type=type;
    osc.frequency.setValueAtTime(Math.max(24,f0),t);osc.frequency.exponentialRampToValueAtTime(Math.max(24,f1),t+life);
    this._route(osc,peak,life,offset,pan,null);
  }
  _noise(f0,f1,life,peak,pan=0,offset=0,q=1.2,type='bandpass'){
    if(!this.ctx)return;const ctx=this.ctx,t=ctx.currentTime+offset,n=ctx.createBufferSource(),f=ctx.createBiquadFilter();
    n.buffer=this.noise;f.type=type;f.Q.value=q;f.frequency.setValueAtTime(f0,t);f.frequency.exponentialRampToValueAtTime(f1,t+life);
    this._route(n,peak,life,offset,pan,f);
  }
  _bounce(pan){
    this._tone(128,64,.10,.115,pan);
    this._tone(310,155,.045,.045,pan,0,'triangle');
    this._noise(1050,410,.045,.045,pan,0,.8,'lowpass');
  }
  _squeak(pan,intensity=1){
    this._noise(2200,980,.08,.036*intensity,pan,0,5.4);
    this._tone(1460,880,.045,.012*intensity,pan,.008,'triangle');
    this._noise(420,180,.055,.024*intensity,pan,0,1.1,'lowpass');
  }
  _rim(pan,hard){
    const k=hard?1:.62;
    for(const [freq,gain,life] of [[560,.04,.16],[1130,.035,.12],[2350,.021,.09]])
      this._tone(freq,freq*.98,life,gain*k,pan,0,'triangle');
    if(hard)this._bounce(pan);
  }
  _swish(pan){
    this._noise(3800,1350,.13,.073,pan,0,.8,'bandpass');
    this._noise(850,410,.14,.045,pan,.03,1.3);
  }
  _crowd(pan,amount=1){
    // Shaped broadband arena swell rather than a sampled audience.
    this._noise(770,550,.48,.065*amount,pan,0,.9);
    this._noise(1600,850,.38,.049*amount,-pan,.04,1.3);
    this._noise(2800,1800,.30,.028*amount,0,.12,1.4);
  }
  _horn(){
    this._tone(112,108,.45,.095,0,0,'sawtooth');
    this._tone(224,216,.42,.035,0,0,'square');
    this._noise(440,260,.19,.024,0,0,1.2);
  }
  _event(e,pan){
    switch(e.type){
      case 'score':
        if(e.dunk)this._rim(pan,true);
        this._swish(pan);this._crowd(pan,e.dunk?1.6:1);
        if(this.arcade){this._tone(110,52,.18,.09,pan,0,'triangle');this._noise(2700,440,.24,.07,pan,.02,.9);}
        break;
      case 'miss':this._rim(pan,true);break;
      case 'shot':case 'pass':this._noise(1700,650,.065,.037,pan,0,.8);break;
      case 'dunk':case 'alley_oop':this._noise(1000,260,.19,.058,pan,0,.95);break;
      case 'block':case 'steal':case 'intercept':this._bounce(pan);this._squeak(pan,.9);break;
      case 'skill':this._squeak(pan,1.3);if(this.arcade)this._noise(3100,580,.14,.046,pan,0,1);break;
      case 'foul':case 'turnover':case 'out_of_bounds':this._tone(2600,2430,.19,.034,pan,0,'triangle');this._tone(2610,2380,.12,.023,pan,.23,'triangle');break;
      case 'game_over':case 'overtime':this._horn();if(e.type==='game_over')this._crowd(0,1.5);break;
      default:break;
    }
  }
  update(state){
    if(!state?.ball)return;
    const time=Number(state.roundTime)||0,ball=state.ball,pan=clamp((Number(ball.x)||0)/7,-.8,.8);
    // Keep event/bounce state even when audio is locked so old events don't
    // suddenly fire when a user first interacts.
    const previousID=this.lastEvent;this.lastEvent=state.event?.id;
    const previousY=this.lastBallY;this.lastBallY=ball.y;
    if(!this._ensure())return;
    const ctx=this.ctx;this.bus.gain.setTargetAtTime(getBasketballVolume(),ctx.currentTime,.035);
    if(state.event&&state.event.id!==previousID)this._event(state.event,pan);
    if((ball.mode==='controlled'||ball.mode==='loose')&&ball.y<.38&&previousY>=.38&&time-this.lastBounce>.15){
      this.lastBounce=time;this._bounce(pan);
    }
    if(time-this.lastStep>.13)for(const p of state.players||[]){
      const speed=Math.hypot(p.vx,p.vz),prev=this.steps.get(p.id)||{vx:0,vz:0,time:-Infinity};
      const turning=Math.hypot(p.vx-prev.vx,p.vz-prev.vz)>1.15;
      this.steps.set(p.id,{vx:p.vx,vz:p.vz,time:prev.time});
      if(speed>1.3&&turning&&time-prev.time>.38){
        this.steps.get(p.id).time=time;this.lastStep=time;this._squeak((p.x||0)/7,clamp(speed/4,.5,1));break;
      }
    }
  }
  dispose(){
    this.disposed=true;
    this.bus?.disconnect();this.comp?.disconnect();this.noise=null;
  }
}
