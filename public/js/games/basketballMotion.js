import * as THREE from '../../vendor/three/three.module.js';
import {clamp,smooth,twoBone,modelPoint} from './basketballIK.js';
import {spinAngle,bodyLean,finishShot,celebrate,lookAt,relaxHands} from './basketballMoves.js';

// Recorded, offline retargeted CMU clip library. No source BVH or general
// motion-processing dependency is downloaded by the game.
let motionPromise, library;
const tmpA=new THREE.Vector3(),tmpB=new THREE.Vector3(),qa=new THREE.Quaternion(),qb=new THREE.Quaternion();
export function prepareRecordedMotion(){
 if(!motionPromise)motionPromise=fetch(new URL('../../assets/tabletop-basketball/motions.json',import.meta.url)).then(r=>{
  if(!r.ok)throw Error('motion asset '+r.status);return r.json();
 }).then(doc=>{
  if(doc.version!==1||doc.fps!==30||doc.stride!==doc.bones.length*4+3||!doc.clips)throw Error('invalid recorded-motion layout');
  const clips={};
  for(const [name,c] of Object.entries(doc.clips)){
   const bytes=Uint8Array.from(atob(c.data),x=>x.charCodeAt(0));
   if(c.frames<2||bytes.length!==c.frames*doc.stride*2)throw Error('invalid clip '+name);
   const dv=new DataView(bytes.buffer),samples=new Float32Array(bytes.length/2);
   for(let i=0;i<samples.length;i++)samples[i]=dv.getInt16(i*2,true)/(i%doc.stride===doc.stride-3?10000:32767);
   clips[name]={...c,samples};
  }
  library={...doc,clips};return library;
 }).catch(e=>{console.warn('Recorded basketball motion unavailable; fallback pose engine:',e);return null;});
 return motionPromise;
}
export function recordedMotionReady(){return !!library;}
function stateFor(v,clock,p){
 return v.recorded={clip:null,lastClock:clock,time:p.index*.17,transition:0,from:library.bones.map(b=>v.bones[b].quaternion.clone()),fromY:v.model.position.y,fromContacts:[0,0],contacts:[0,0],y:v.model.position.y,locks:[null,null],lockWeights:[0,0],lastAction:null,actionStart:clock,actionId:null,poseCount:0};
}
// The rig is an exact left/right mirror, so any clip can be played left-handed.
let mirrorOf;
function mirrorPose(out,vals,scratch){
 mirrorOf||=library.bones.map(b=>library.bones.indexOf(/_l$/.test(b)?b.replace(/_l$/,'_r'):b.replace(/_r$/,'_l')));
 for(let j=0;j<out.length;j++)scratch[j].copy(out[mirrorOf[j]]);
 for(let j=0;j<out.length;j++)out[j].set(scratch[j].x,-scratch[j].y,-scratch[j].z,scratch[j].w);
 [vals[1],vals[2]]=[vals[2],vals[1]];
}
const HANDED=new Set(['dribbleIdle','dribbleRun','drive','juke','pivot','layup']);
function sample(c,t,out){
 const frames=c.frames,position=clamp(t,0,1)*(frames-1),i=Math.min(frames-2,Math.floor(position)),f=position-i,a=i*library.stride,b=(i+1)*library.stride;
 for(let j=0;j<library.bones.length;j++){
  const k=j*4;qa.fromArray(c.samples,a+k).normalize();qb.fromArray(c.samples,b+k).normalize();
  out[j].copy(qa).slerp(qb,f);
 }
 const end=library.stride-3;
 return [THREE.MathUtils.lerp(c.samples[a+end],c.samples[b+end],f),THREE.MathUtils.lerp(c.samples[a+end+1],c.samples[b+end+1],f),THREE.MathUtils.lerp(c.samples[a+end+2],c.samples[b+end+2],f)];
}
function lockFeet(v,s,dt,speed,action){
 const court=v.courtRoot;if(!court)return;
 for(let i=0;i<2;i++){
  const side=i===0?'l':'r',foot=v.bones['foot_'+side],weight=s.contacts[i];
  const canLock=weight>.50&&action!=='dunk'&&action!=='shoot'&&action!=='block';
  if(canLock){
   foot.getWorldPosition(tmpA);court.worldToLocal(tmpA);
   if(!s.locks[i])s.locks[i]=tmpA.clone();
   // Release stale targets after the authoritative host displaces a player
   // (collision, inbound, or reconnect); this avoids stretching a planted leg.
   if(tmpA.distanceTo(s.locks[i])>.32){s.locks[i]=null;s.lockWeights[i]=0;continue;}
   s.lockWeights[i]=Math.min(weight,s.lockWeights[i]+dt*8);
  }else{s.lockWeights[i]=Math.max(0,s.lockWeights[i]-dt*10);if(!s.lockWeights[i])s.locks[i]=null;}
  if(s.locks[i]){
   tmpA.copy(s.locks[i]);court.localToWorld(tmpA);v.model.worldToLocal(tmpA);
   // Source pose controls lift; lock only horizontal drift while in contact.
   modelPoint(v,foot,tmpB);tmpA.y=tmpB.y;
   const target=tmpA.clone();twoBone(v,'thigh_'+side,'calf_'+side,'foot_'+side,target,s.lockWeights[i]*.85);
  }
 }
}
function guideBall(v,s,p,ball,owns){
 if(!ball||!owns||!v.courtRoot)return;
 const gathering=ball.gatherRemaining>0||p.charge>.02;
 if(!gathering&&ball.mode!=='controlled')return;
 const target=new THREE.Vector3(ball.x,ball.y,ball.z);v.courtRoot.localToWorld(target);v.model.worldToLocal(target);
 if(!gathering){
  // Whichever hand the ball is nearer to meets it, rides it down and lets go.
  const side=target.x<0?'r':'l',weight=smooth(clamp((ball.y-.42)/.30,0,1))*clamp(Math.abs(target.x)/.10,.25,1)*.88;
  if(weight<.02)return;
  target.y+=.13;twoBone(v,'upperarm_'+side,'lowerarm_'+side,'hand_'+side,target,weight);return;
 }
 const main=p.move==='layup'&&p.action==='shoot'&&(v.hand??1)<0?'l':'r',other=main==='r'?'l':'r',sx=main==='r'?-1:1;
 const layup=p.move==='layup'&&p.action==='shoot',late=layup?1-ball.gatherRemaining/ball.gatherDuration:0;
 const m=target.clone();m.y+=layup?-.09:.06;m.x+=sx*(layup?.02:.10);
 twoBone(v,'upperarm_'+main,'lowerarm_'+main,'hand_'+main,m,.80+.15*late);
 const o=target.clone();o.x-=sx*.10;o.y+=.06;twoBone(v,'upperarm_'+other,'lowerarm_'+other,'hand_'+other,o,.64*(1-smooth(clamp((late-.45)/.3,0,1))));
}
function pick(p,owns,defending,speed,ball){
 if(p.action==='shoot')return p.move==='layup'?'layup':'shoot';
 if(p.action==='dunk')return 'layup'; // real recorded lay-up is the nearest available dunk base
 if(p.action==='pass')return 'pass';
 if(p.action==='block')return 'blockBase'; // measured jumping reach adapted as block
 if(p.action==='spin')return 'pivot';
 if(p.action==='juke'||p.action==='stepback')return 'juke';
 if(p.action==='steal')return 'defense';
 if(p.charge>.02&&owns)return 'shoot';
 if(owns)return speed>2.75?'drive':speed>.45?'dribbleRun':'dribbleIdle';
 if(defending)return speed>.45?'defense':'guard';
 return speed>.45?'run':'idle';
}
// Dunk flight over the captured approach: rise to the ring, throw it down with
// one or two hands, hang, drop. Height is solved from the player's own reach,
// so a 6'2" guard visibly climbs higher than a 7'1" centre.
const DUNKS=['tomahawk','twoHand','windmill'],RIM=2.4;
function poseDunk(v,s,p,ball){
 const total=p.actionDuration,release=p.actionRelease||total*.5,t=clamp(total-p.actionTime,0,total),k=v.model.scale.y;
 const style=DUNKS[(p.actionId+p.index)%DUNKS.length],arcade=!v.real,takeoff=release*.26,land=total;
 const reach=v.height*1.275,peak=arcade?Math.max(.78,RIM+.40-reach):Math.max(.24,RIM+.13-reach),hang=release+(arcade?.20:.12);
 let y;
 if(t<takeoff)y=-.10*k*Math.sin(t/takeoff*Math.PI);
 else if(t<release){const u=(t-takeoff)/(release-takeoff);y=(peak+(arcade?.22:.05)*Math.sin(u*Math.PI))*(1-(1-u)**2);}
 else if(t<hang)y=peak-.05*(t-release)/(hang-release);
 else{const u=clamp((t-hang)/(land-hang-.06),0,1);y=(peak-.05)*(1-u*u)-.07*k*Math.sin(clamp((u-.82)/.18,0,1)*Math.PI);}
 const air=clamp(y/peak,0,1),wind=clamp((t-takeoff)/(release-takeoff),0,1),slam=clamp((t-release+.07)/.09,0,1);
 v.model.position.y=y;v.model.rotation.set((arcade?-.26:-.15)*air*(1-slam)+.10*slam*air,0,0);
 if(arcade&&(p.actionId+p.index)%4===1&&t<release)v.model.rotation.y=smooth(wind)*Math.PI*2; // full spin on the way up
 v.model.updateMatrixWorld(true);
 // Knees gather on the rise, one leg trailing, then extend for the landing.
 const tuck=air*(1-.55*slam),aimLeg=(side,fwd,bend)=>{const hip=modelPoint(v,v.bones['thigh_'+side],new THREE.Vector3()),sign=side==='l'?1:-1;
  twoBone(v,'thigh_'+side,'calf_'+side,'foot_'+side,hip.add(new THREE.Vector3(sign*.06,-.88+bend*.34,fwd)),tuck);};
 aimLeg('l',.12,.95);aimLeg('r',-.24,arcade?1.25:.75);
 const ring=new THREE.Vector3(0,RIM+.05,Math.sign(p.z||1)*(v.rimZ||10.02)),onBall=ball&&ball.owner===p.id;
 const target=onBall?new THREE.Vector3(ball.x,ball.y,ball.z):ring;v.courtRoot.localToWorld(target);v.model.worldToLocal(target);
 const holdRim=t>=release&&t<hang+.05,w=t<release?smooth(clamp(t/(release*.35),0,1)):holdRim?1:Math.max(0,1-(t-hang)*7);
 const hands=style==='twoHand'?['r','l']:['r'];
 for(const side of hands){const h=target.clone();h.x+=side==='r'?-.055:.055;h.y+=.03;twoBone(v,'upperarm_'+side,'lowerarm_'+side,'hand_'+side,h,w*.97);}
 if(hands.length===1){const sh=modelPoint(v,v.bones.upperarm_l,new THREE.Vector3());twoBone(v,'upperarm_l','lowerarm_l','hand_l',sh.add(new THREE.Vector3(.30,.12-.30*slam,.22)),air*.85);}
 s.contacts[0]=s.contacts[1]=air>.08?0:1;s.y=y/k;
}
export function animateRecorded(v,p,clock,owns,defending,ball){
 if(!library)return false;
 let s=v.recorded||stateFor(v,clock,p),dt=clamp(clock-s.lastClock,0,.08);s.lastClock=clock;
 const speed=Math.hypot(p.vx,p.vz),name=pick(p,owns,defending,speed,ball),c=library.clips[name];
 if(!c)return false;
 const left=HANDED.has(name)&&(v.hand??1)<0,clipKey=left?name+'_left':name;
 const actionKey=p.actionId??p.action;
 if(s.lastAction!==actionKey){s.lastAction=actionKey;s.actionStart=clock;s.actionDuration=Math.max(.18,p.actionDuration||p.actionTime||.5);}
 if(clipKey!==s.clip){
  s.from=library.bones.map(b=>v.bones[b].quaternion.clone());s.fromY=v.model.position.y;s.fromContacts=s.contacts.slice();s.transition=0;
  // Keep the stride going when only the hand or the pace changes.
  const running=/^(run|drive|dribbleRun)/;s.time=c.loop?(running.test(s.clip||'')&&running.test(name)?s.time%c.seconds:(p.index*.19)%c.seconds):0;s.clip=clipKey;
 }
 s.transition+=dt;
 const isCharge=name==='shoot'&&p.action!=='shoot';
 let phase;
 if(isCharge){phase=.08+clamp(p.charge,0,1)*.27;}
 else if(!c.loop){
  const duration=Math.max(.18,p.actionDuration||s.actionDuration),elapsed=p.actionDuration!=null?clamp(duration-p.actionTime,0,duration):clamp(clock-s.actionStart,0,duration);
  const release=p.actionRelease;
  if(c.release!=null&&Number.isFinite(release)&&release>0&&release<duration){
   phase=elapsed<release?(elapsed/release)*c.release:c.release+(elapsed-release)/(duration-release)*(1-c.release);
  }else phase=elapsed/duration;
 }else{
  let rate=speed>.45&&c.speed>.4?clamp(speed/c.speed,.60,1.65):1;
  if(name==='guard'||name==='idle'||name==='dribbleIdle')rate=.9;
  s.time=(s.time+dt*rate)%c.seconds;phase=s.time/c.seconds;
 }
 const samplePhase=phase;
 const out=s.sample||(s.sample=library.bones.map(()=>new THREE.Quaternion())),vals=sample(c,samplePhase,out);
 // High-speed drive uses actual running leg motion with measured dribbling
 // upper-body motion, rather than speeding a slow walking dribble ~3x.
 if(name==='drive'){
  const dr=s.dribble||(s.dribble=library.bones.map(()=>new THREE.Quaternion()));
  sample(library.clips.dribbleRun,(s.time/1.01)%1,dr);
  for(let j=0;j<library.bones.length;j++)if(/^(upperarm|lowerarm|hand|clavicle)/.test(library.bones[j]))out[j].slerp(dr[j],.80);
 }
 // Jogging is a smaller stride, not a sprint in slow motion.
 if(name==='run'&&speed<3.2){
  const calm=s.calm||(s.calm=library.bones.map(()=>new THREE.Quaternion())),w=.5*(1-smooth(clamp((speed-.45)/2.75,0,1)));
  sample(library.clips.idle,(clock*.45+p.index*.19)%1,calm);for(let j=0;j<out.length;j++)out[j].slerp(calm[j],w);
 }
 if(left)mirrorPose(out,vals,s.scratch||(s.scratch=library.bones.map(()=>new THREE.Quaternion())));
 const blend=smooth(clamp(s.transition/(v.real?(isCharge?.10:.16):.075),0,1));
 for(let j=0;j<library.bones.length;j++)v.bones[library.bones[j]].quaternion.copy(s.from[j]).slerp(out[j],blend).normalize();
 const y=THREE.MathUtils.lerp(s.fromY,vals[0],blend);
 // Captured clavicles ride high on this rig; settle them so shoulders slope from the neck.
 // The arm keeps its captured direction: cancel the clavicle change in its child.
 for(const side of ['l','r']){
  const clav=v.bones['clavicle_'+side],arm=v.bones['upperarm_'+side];qa.copy(clav.quaternion);
  clav.quaternion.slerp(v.rest['clavicle_'+side],['shoot','layup','blockBase'].includes(name)?.25:.55);
  arm.quaternion.premultiply(qa.premultiply(qb.copy(clav.quaternion).invert()));
 }
 s.y=y;s.contacts[0]=THREE.MathUtils.lerp(s.fromContacts[0],vals[1],blend);s.contacts[1]=THREE.MathUtils.lerp(s.fromContacts[1],vals[2],blend);
 v.model.position.y=y*v.scale;if(!v.real&&y>0&&(name==='shoot'||name==='blockBase'))v.model.position.y*=1.35;v.model.rotation.set(0,0,0);
 if(p.action==='dunk'&&p.actionDuration>0){poseDunk(v,s,p,ball);lookAt(v,s,p,ball,dt,owns);return finish(v,s,name,phase,speed);}
 bodyLean(v,s,p,dt,speed);if(p.action==='spin')v.model.rotation.y=spinAngle(p,v.hand??1);
 // Face the ball in a defensive stance. The host remains authoritative for
 // navigation direction; this is solely a visible body orientation.
 if(defending&&ball&&(name==='guard'||name==='defense')){
  const want=Math.atan2(ball.x-p.x,ball.z-p.z);
  const delta=Math.atan2(Math.sin(want-p.angle),Math.cos(want-p.angle));
  v.model.rotation.y=clamp(delta,-1.55,1.55);
 }
 v.model.updateMatrixWorld(true);
 if(v.real&&p.action!=='spin')lockFeet(v,s,dt,speed,p.action);guideBall(v,s,p,ball,owns);
 finishShot(v,s,p,ball);celebrate(v,s,p,clock,owns);lookAt(v,s,p,ball,dt,owns);relaxHands(v,s,p,owns);
 return finish(v,s,name,phase,speed);
}
function finish(v,s,name,phase,speed){
 v.footContacts=[];s.contactActive??=[false,false];
 for(let i=0;i<2;i++){if(s.contacts[i]>.58&&!s.contactActive[i]){s.contactActive[i]=true;if(speed>.4)v.footContacts.push({side:i===0?'l':'r',strength:clamp(speed/4.5,.18,1),squeak:name==='defense'||name==='pivot'||name==='juke'});}else if(s.contacts[i]<.38)s.contactActive[i]=false;}
 s.poseCount++;v.model.userData.recordedMotion={clip:name,left:/_left$/.test(s.clip||''),phase,poseCount:s.poseCount,contacts:s.contacts.slice()};
 return true;
}
