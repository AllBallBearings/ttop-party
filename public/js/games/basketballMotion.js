import * as THREE from '../../vendor/three/three.module.js';

// Recorded, offline retargeted CMU clip library. No source BVH or general
// motion-processing dependency is downloaded by the game.
let motionPromise, library;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n)), smooth=t=>t*t*(3-2*t);
const up=new THREE.Vector3(0,1,0),tmpA=new THREE.Vector3(),tmpB=new THREE.Vector3(),tmpC=new THREE.Vector3(),tmpD=new THREE.Vector3(),tmpE=new THREE.Vector3(),tmpF=new THREE.Vector3(),tmpG=new THREE.Vector3();
const localQ=new THREE.Quaternion(),worldQ=new THREE.Quaternion(),turnQ=new THREE.Quaternion(),footQ=new THREE.Quaternion(),modelQ=new THREE.Quaternion(),qa=new THREE.Quaternion(),qb=new THREE.Quaternion();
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
function sample(c,t,out){
 const frames=c.frames,position=clamp(t,0,1)*(frames-1),i=Math.min(frames-2,Math.floor(position)),f=position-i,a=i*library.stride,b=(i+1)*library.stride;
 for(let j=0;j<library.bones.length;j++){
  const k=j*4;qa.fromArray(c.samples,a+k).normalize();qb.fromArray(c.samples,b+k).normalize();
  out[j].copy(qa).slerp(qb,f);
 }
 const end=library.stride-3;
 return [THREE.MathUtils.lerp(c.samples[a+end],c.samples[b+end],f),THREE.MathUtils.lerp(c.samples[a+end+1],c.samples[b+end+1],f),THREE.MathUtils.lerp(c.samples[a+end+2],c.samples[b+end+2],f)];
}
function solveBoneDirection(v,b,target){
 b.getWorldPosition(tmpF);v.model.worldToLocal(tmpF);tmpG.copy(target).sub(tmpF);
 if(tmpG.lengthSq()<1e-8)return;
 v.model.getWorldQuaternion(modelQ);b.parent.getWorldQuaternion(worldQ).invert();
 tmpG.normalize().applyQuaternion(modelQ).applyQuaternion(worldQ);
 localQ.copy(b.quaternion);tmpF.copy(up).applyQuaternion(localQ);turnQ.setFromUnitVectors(tmpF,tmpG);b.quaternion.copy(turnQ.multiply(localQ));b.updateMatrixWorld(true);
}
function modelPoint(v,b,out){b.getWorldPosition(out);return v.model.worldToLocal(out);}
// Analytic two-bone positional IK using the recorded knee/elbow bend plane.
// Keep the end joint's captured absolute orientation, preserving shoe sole
// and wrist attitude instead of replacing the whole animation with IK.
function twoBone(v,first,second,end,target,weight){
 if(weight<.01)return;
 const a=v.bones[first],b=v.bones[second],c=v.bones[end];
 modelPoint(v,a,tmpA);modelPoint(v,b,tmpB);modelPoint(v,c,tmpC);
 const L1=tmpA.distanceTo(tmpB),L2=tmpB.distanceTo(tmpC);
 tmpD.copy(tmpC).lerp(target,clamp(weight,0,1)).sub(tmpA);
 const raw=tmpD.length();if(raw<.001||L1<.01||L2<.01)return;
 const d=clamp(raw,Math.abs(L1-L2)+.004,L1+L2-.003);tmpD.multiplyScalar(1/raw);
 const along=(L1*L1-L2*L2+d*d)/(2*d),height=Math.sqrt(Math.max(0,L1*L1-along*along));
 tmpE.copy(tmpB).sub(tmpA);tmpE.addScaledVector(tmpD,-tmpE.dot(tmpD));
 if(tmpE.lengthSq()<1e-7){tmpE.set(0,0,1);tmpE.addScaledVector(tmpD,-tmpE.dot(tmpD));if(tmpE.lengthSq()<1e-7)tmpE.set(1,0,0);}
 tmpE.normalize().multiplyScalar(height).addScaledVector(tmpD,along).add(tmpA);
 tmpC.copy(tmpA).addScaledVector(tmpD,d);
 c.getWorldQuaternion(footQ);solveBoneDirection(v,a,tmpE);solveBoneDirection(v,b,tmpC);
 c.parent.getWorldQuaternion(worldQ).invert();c.quaternion.copy(worldQ.multiply(footQ));c.updateMatrixWorld(true);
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
 if(!gathering&&(ball.mode!=='controlled'||ball.y<.60))return;
 const weight=gathering?.80:smooth(clamp((ball.y-.60)/.33,0,1))*.74;
 if(weight<.02)return;
 const target=new THREE.Vector3(ball.x,ball.y,ball.z);v.courtRoot.localToWorld(target);v.model.worldToLocal(target);
 const r=target.clone();r.y+=gathering?.06:.12;r.x-=gathering?.10:0;
 twoBone(v,'upperarm_r','lowerarm_r','hand_r',r,weight);
 if(gathering){const l=target.clone();l.x+=.10;l.y+=.06;twoBone(v,'upperarm_l','lowerarm_l','hand_l',l,weight*.8);}
}
function pick(p,owns,defending,speed,ball){
 if(p.action==='shoot')return 'shoot';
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
export function animateRecorded(v,p,clock,owns,defending,ball){
 if(!library)return false;
 let s=v.recorded||stateFor(v,clock,p),dt=clamp(clock-s.lastClock,0,.08);s.lastClock=clock;
 const speed=Math.hypot(p.vx,p.vz),name=pick(p,owns,defending,speed,ball),c=library.clips[name];
 if(!c)return false;
 const actionKey=p.actionId??p.action;
 if(s.lastAction!==actionKey){s.lastAction=actionKey;s.actionStart=clock;s.actionDuration=Math.max(.18,p.actionDuration||p.actionTime||.5);}
 if(name!==s.clip){
  s.from=library.bones.map(b=>v.bones[b].quaternion.clone());s.fromY=v.model.position.y;s.fromContacts=s.contacts.slice();s.transition=0;s.clip=name;s.time=c.loop?(p.index*.19)%c.seconds:0;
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
 // Arcade deliberately steps the captured action at a coin-op 12 poses/sec.
 const samplePhase=v.real?phase:Math.floor(phase*c.seconds*12)/(c.seconds*12);
 const out=s.sample||(s.sample=library.bones.map(()=>new THREE.Quaternion())),vals=sample(c,samplePhase,out);
 // High-speed drive uses actual running leg motion with measured dribbling
 // upper-body motion, rather than speeding a slow walking dribble ~3x.
 if(name==='drive'){
  const dr=s.dribble||(s.dribble=library.bones.map(()=>new THREE.Quaternion()));
  sample(library.clips.dribbleRun,(s.time/1.01)%1,dr);
  for(let j=0;j<library.bones.length;j++)if(/^(upperarm|lowerarm|hand|clavicle)/.test(library.bones[j]))out[j].slerp(dr[j],.80);
 }
 const blend=smooth(clamp(s.transition/(v.real?(isCharge?.10:.16):.075),0,1));
 for(let j=0;j<library.bones.length;j++)v.bones[library.bones[j]].quaternion.copy(s.from[j]).slerp(out[j],blend).normalize();
 const y=THREE.MathUtils.lerp(s.fromY,vals[0],blend);
 s.y=y;s.contacts[0]=THREE.MathUtils.lerp(s.fromContacts[0],vals[1],blend);s.contacts[1]=THREE.MathUtils.lerp(s.fromContacts[1],vals[2],blend);
 v.model.position.y=!v.real&&y>0?y*(name==='layup'?1.65:name==='shoot'||name==='blockBase'?1.28:1.08):y;v.model.rotation.set(0,0,0);
 // Face the ball in a defensive stance. The host remains authoritative for
 // navigation direction; this is solely a visible body orientation.
 if(defending&&ball&&(name==='guard'||name==='defense')){
  const want=Math.atan2(ball.x-p.x,ball.z-p.z);
  const delta=Math.atan2(Math.sin(want-p.angle),Math.cos(want-p.angle));
  v.model.rotation.y=clamp(delta,-1.55,1.55);
 }
 v.model.updateMatrixWorld(true);
 if(v.real)lockFeet(v,s,dt,speed,p.action);guideBall(v,s,p,ball,owns);
 v.footContacts=[];s.contactActive??=[false,false];
 for(let i=0;i<2;i++){if(s.contacts[i]>.58&&!s.contactActive[i]){s.contactActive[i]=true;if(speed>.4)v.footContacts.push({side:i===0?'l':'r',strength:clamp(speed/4.5,.18,1),squeak:name==='defense'||name==='pivot'||name==='juke'});}else if(s.contacts[i]<.38)s.contactActive[i]=false;}
 s.poseCount++;v.model.userData.recordedMotion={clip:name,phase,poseCount:s.poseCount,contacts:s.contacts.slice()};
 return true;
}
