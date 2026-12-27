import {spinAngle} from './basketballMoves.js';
// Presentation-only ball handling. The host decides who has the ball and where
// it can be stolen; this draws how it is dribbled: which hand, and the change
// of hands on a juke, spin or when a defender crowds the ball side.
const RIGHT=1,LEFT=-1,smooth=t=>t*t*(3-2*t);
export class BallHandle{
 constructor(real){this.real=real;this.hands=new Map();}
 // A move is played from the hand it started in; the ball ends in the other.
 hand(id,action){const h=this.hands.get(id);return !h?RIGHT:action==='juke'||action==='spin'||action==='stepback'?h.from:h.hand;}
 _switch(h,style,time){h.from=h.hand;h.hand=-h.hand;h.style=style;h.start=time;h.last=time;}
 present(s,heightOf){
  const b=s.ball;if(!b.owner||b.dunk)return b;
  const p=s.players.find(q=>q.id===b.owner);if(!p)return b;
  const k=this.real?1+((heightOf(p.id)||1.58)/1.86-1):1,time=s.roundTime;
  if(b.mode!=='controlled'||p.charge>0){ // gathers blend back to the shared simulation path
   const gather=b.gatherRemaining>0?1-b.gatherRemaining/b.gatherDuration:0,g=1+(k-1)*(1-gather);
   if(b.mode==='shot'&&p.move==='layup'&&!this.hands.get(p.id)?.layup){const h=this._get(p);h.layup=true;h.hand=this._layupHand(p);}
   return {...b,x:p.x+(b.x-p.x)*g,z:p.z+(b.z-p.z)*g,y:.125+(b.y-.12)*g};
  }
  const h=this._get(p),cos=Math.cos(p.angle),sin=Math.sin(p.angle);h.layup=false;
  if(time<h.last-1||time-h.start>60)h.last=h.start=-9; // rematch
  const moving=time-h.start<(this.real?.38:.30);
  if(p.actionId!==h.actionId){
   h.actionId=p.actionId;
   if(p.action==='juke')this._switch(h,['front','legs','back'][(p.actionId+p.index)%3],time);
   else if(p.action==='stepback')this._switch(h,'legs',time);
   else if(p.action==='spin')this._switch(h,'spin',time);
  }else if(!moving&&time-h.last>1.1&&p.action==='idle'){
   // Keep the body between the ball and a crowding defender.
   for(const q of s.players){if(q.team===p.team)continue;const dx=q.x-p.x,dz=q.z-p.z;if(dx*dx+dz*dz>2.6)continue;
    const lateral=dx*cos-dz*sin;if(-lateral*h.hand>.16){this._switch(h,'front',time);break;}}
  }
  const D=h.style==='spin'?Math.max(.3,p.actionDuration||.4):this.real?.38:.30,u=(time-h.start)/D;
  let x=-.21*h.hand,z=.33,y=b.y,spin=0;
  if(u<1&&h.style){
   const e=smooth(u),v=Math.abs(2*u-1);
   x=-.21*(h.from+(h.hand-h.from)*e);
   const bounce=.12+.64*Math.pow(v,1.6);
   if(h.style==='front'){z=.36;y=bounce;}
   else if(h.style==='legs'){z=.33-.33*Math.sin(Math.PI*Math.min(1,u*1.15));y=bounce;}
   else if(h.style==='back'){x=-.29*h.from*Math.cos(Math.PI*e);z=.20-.46*Math.sin(Math.PI*e);y=u<.6?.84:.12+.72*(1-(u-.6)/.4)**1.4;}
   else{spin=spinAngle(p,h.from);x=-.20*h.from*(1-2*Math.max(0,e-.5));z=.24;y=.86;}
   h.offset=y-b.y;h.offsetAt=time; // eases out below, so the dribble never jumps
  }else if(h.offset){y+=h.offset*Math.exp(-(time-h.offsetAt)*13);if(time-h.offsetAt>.5)h.offset=0;}
  const c2=Math.cos(p.angle+spin),s2=Math.sin(p.angle+spin);
  return {...b,x:p.x+(c2*x+s2*z)*k,z:p.z+(c2*z-s2*x)*k,y:Math.max(.125,.125+(y-.12)*k)};
 }
 _get(p){let h=this.hands.get(p.id);if(!h)this.hands.set(p.id,h={hand:RIGHT,from:RIGHT,style:null,start:-9,last:-9,actionId:p.actionId});return h;}
 // Finish with the outside hand: left of the ring means left hand.
 _layupHand(p){const side=-p.x*Math.cos(p.angle);return Math.abs(p.x)<.25?this.hand(p.id):side<0?LEFT:RIGHT;}
}
