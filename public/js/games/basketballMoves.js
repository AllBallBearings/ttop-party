import * as THREE from '../../vendor/three/three.module.js';
import {clamp,smooth,twoBone,modelPoint,turnInModel} from './basketballIK.js';
// Original procedural movement layered over the recorded clips: momentum,
// follow-through, celebrations, gaze and fingers. Presentation only.
const T=new THREE.Vector3(),S=new THREE.Vector3(),POLE=new THREE.Vector3(),E=new THREE.Euler(),Q=new THREE.Quaternion(),H=new THREE.Quaternion();
const elapsed=p=>clamp((p.actionDuration||0)-p.actionTime,0,p.actionDuration||0);

/** Full turn away from the ball hand, eased, for the length of a spin move. */
export function spinAngle(p,hand){
 if(p.action!=='spin'||!(p.actionDuration>0))return 0;
 return smooth(clamp(elapsed(p)/(p.actionDuration*.92),0,1))*Math.PI*2*(hand>0?1:-1);
}
/** Lean into acceleration, bank through turns, sit back when stopping. */
export function bodyLean(v,s,p,dt,speed){
 const m=s.lean||(s.lean={vx:p.vx,vz:p.vz,pitch:0,roll:0});
 if(dt>0){
  const ax=clamp((p.vx-m.vx)/dt,-30,30),az=clamp((p.vz-m.vz)/dt,-30,30);m.vx=p.vx;m.vz=p.vz;
  const yaw=p.angle+v.model.rotation.y,fwd=ax*Math.sin(yaw)+az*Math.cos(yaw),side=ax*Math.cos(yaw)-az*Math.sin(yaw);
  const moving=p.vx*Math.sin(yaw)+p.vz*Math.cos(yaw),a=1-Math.exp(-dt*7),gain=v.real?1:1.5;
  m.pitch+=(clamp(fwd*.016+moving*.018,-.16,.20)*gain-m.pitch)*a;m.roll+=(clamp(-side*.015,-.17,.17)*gain-m.roll)*a;
 }
 const air=p.action==='shoot'||p.action==='block'?0:1;
 v.model.rotation.x=m.pitch*air;v.model.rotation.z=m.roll*air;
 if(p.action==='juke'||p.action==='stepback'){
  const t=clamp(elapsed(p)/(p.actionDuration||1),0,1),w=Math.sin(t*Math.PI);
  // Sell one way, go the other: drop the hips and shoulders, then snap back.
  v.model.rotation.z+=(p.action==='juke'?Math.sin(t*Math.PI*2)*.20*(v.hand??1):0)*(v.real?.8:1.2);
  if(p.action==='stepback')v.model.rotation.x-=w*.17;
  dip(v,w*(v.real?.055:.08));
 }
}
// Lower the hips while the feet stay where they are.
function dip(v,amount){
 if(amount<.004)return;v.model.updateMatrixWorld(true);
 const feet=['l','r'].map(k=>modelPoint(v,v.bones['foot_'+k],new THREE.Vector3()));
 v.model.position.y-=amount*v.model.scale.y;v.model.updateMatrixWorld(true);
 ['l','r'].forEach((k,i)=>{feet[i].y+=amount;twoBone(v,'thigh_'+k,'calf_'+k,'foot_'+k,feet[i],1);});
}
/** Shooting hand stays up and folds over; fadeaways drift back off one leg. */
export function finishShot(v,s,p,ball){
 if(p.action!=='shoot'||!(p.actionDuration>0))return;
 const t=elapsed(p),release=p.actionRelease||.3,after=t-release,layup=p.move==='layup';
 const main=layup&&(v.hand??1)<0?'l':'r',sx=main==='r'?-1:1;
 if(layup){
  // Carry real height into the finish and swing the inside knee up.
  const rise=smooth(clamp((t-release*.35)/(release*.65),0,1))*(1-smooth(clamp(after/.34,0,1)));
  v.model.position.y=Math.max(v.model.position.y,rise*(v.real?.40:.72)*v.model.scale.y);v.model.rotation.x=-.10*rise;v.model.updateMatrixWorld(true);
  if(rise>.05){const hip=modelPoint(v,v.bones['thigh_'+main],new THREE.Vector3());twoBone(v,'thigh_'+main,'calf_'+main,'foot_'+main,hip.add(T.set(sx*.02,-.42,.22)),rise*.8,POLE.set(0,.3,1));}
 }else if(p.move==='fade'){
  const w=Math.sin(clamp(t/(release+.42),0,1)*Math.PI);v.model.rotation.x=-(v.real?.17:.26)*w;v.model.updateMatrixWorld(true);
  const hip=modelPoint(v,v.bones.thigh_r,new THREE.Vector3());twoBone(v,'thigh_r','calf_r','foot_r',hip.add(T.set(-.05,-.66,.36)),w*.7,POLE.set(0,.3,1));
 }
 if(after<=0)return;
 const hold=smooth(clamp(after/.05,0,1))*(1-smooth(clamp((after-.30)/.20,0,1)));if(hold<.02)return;
 modelPoint(v,v.bones['upperarm_'+main],S);T.set(S.x-sx*.05,S.y+.50,S.z+(layup?.14:.24));
 twoBone(v,'upperarm_'+main,'lowerarm_'+main,'hand_'+main,T,hold,POLE.set(sx*.25,-.2,1),true);
 Q.setFromEuler(E.set(layup?.35:1.15,0,0));turnInModel(v,'hand_'+main,Q,hold);
}

// Celebration poses: hand positions relative to each shoulder, in units of the
// neutral body. sx mirrors x. `pole` is where the elbow points, `fist` the grip.
const beat=(t,hz)=>.5+.5*Math.sin(t*Math.PI*2*hz);
export const CELEBRATIONS={
 fistPump:{seconds:1.25,fist:1,arms:(t,sx)=>sx<0?[-.02,lerp(.26,-.10,smooth(beat(t,2.1))),.30]:[.10,-.40,.10],pole:[.5,-1,-.4],pitch:t=>.08*beat(t,2.1),face:'roar'},
 flex:{seconds:1.5,fist:1,arms:(t,sx)=>[sx*.24,.20+.03*Math.sin(t*30)*Math.exp(-t*2),.12],pole:[1,-.10,.05],pitch:()=>-.08,face:'roar'},
 armsWide:{seconds:1.4,fist:0,arms:(t,sx)=>[sx*.42,.06+.10*beat(t,1.1),.14],pole:[.2,-1,-.3],pitch:()=>-.10,face:'joy'},
 skyPoint:{seconds:1.4,fist:1,point:true,arms:(t,sx)=>sx<0?[-.10,.49,.12]:[.12,-.42,.10],pole:[1,0,.3],pitch:()=>-.09,face:'joy'},
 chestTap:{seconds:1.2,fist:1,arms:(t,sx)=>sx<0?[.16,-.12,.16+.10*beat(t,2.6)]:[.14,-.42,.06],pole:[1,-.5,.2],pitch:()=>0,face:'joy'},
 victory:{seconds:6,fist:.8,hop:true,arms:(t,sx)=>[sx*.16,.44+.05*beat(t,2.2),.08],pole:[1,0,.1],pitch:()=>-.06,face:'joy'},
 clap:{seconds:1.3,fist:0,arms:(t,sx)=>[-sx*(.130-.085*beat(t,3.1)),-.13,.30],pole:[1,-1,.1],palms:true,pitch:()=>.04,face:'joy'},
 pointMate:{seconds:1.1,fist:1,point:true,arms:(t,sx)=>sx<0?[-.10,-.02,.49]:[.08,-.43,.06],pole:[.4,-1,0],pitch:()=>0,face:'joy'},
 handsOnHips:{seconds:1.5,fist:.3,arms:(t,sx)=>[sx*.015,-.43,.05],pole:[1,.1,-.45],pitch:()=>.09,down:.25,face:'sad'},
 handsOnHead:{seconds:1.3,fist:.1,arms:(t,sx)=>[-sx*.035,.25,.04],pole:[1,.25,.1],pitch:()=>-.05,down:-.12,face:'sad'},
};
function lerp(a,b,t){return a+(b-a)*t;}
/** v.reaction = {kind, at}: started by the client when something happens. */
export function celebrate(v,s,p,clock,owns){
 const r=v.reaction;s.headDown=0;if(!r)return;
 const pose=CELEBRATIONS[r.kind],t=clock-r.at;if(!pose||t>pose.seconds){v.reaction=null;return;}
 // Playing always wins: hands go back to basketball the moment they are needed.
 r.fade=clamp((r.fade??1)+((owns||p.action!=='idle')?-.12:.12),0,1);
 const w=smooth(clamp(t/.18,0,1))*smooth(clamp((pose.seconds-t)/.28,0,1))*r.fade;if(w<.02)return;
 const amp=v.real?1:1.12;
 if(pose.hop){const h=Math.abs(Math.sin(t*Math.PI*1.5+p.index))*(v.real?.13:.28)*w;v.model.position.y+=h;}
 Q.setFromEuler(E.set(pose.pitch(t)*amp,0,0));turnInModel(v,'spine_02',Q,w);v.model.updateMatrixWorld(true);
 for(const side of ['l','r']){
  const sx=side==='l'?1:-1,a=pose.arms(t,sx);modelPoint(v,v.bones['upperarm_'+side],S);
  T.set(S.x+a[0],S.y+a[1],S.z+a[2]);
  twoBone(v,'upperarm_'+side,'lowerarm_'+side,'hand_'+side,T,w,POLE.set(pose.pole[0]*sx,pose.pole[1],pose.pole[2]).normalize(),true);
  v.bones['hand_'+side].quaternion.slerp(v.rest['hand_'+side],w*.7);
  if(pose.palms){Q.setFromEuler(E.set(-.35,sx*.95,0));turnInModel(v,'hand_'+side,Q,w);}
 }
 s.grip=pose.fist*w;s.point=!!pose.point;s.headDown=(pose.down||0)*w;
}
/** Eyes on the play: shooters find the rim, everyone else tracks the ball. */
export function lookAt(v,s,p,ball,dt,owns){
 const g=s.gaze||(s.gaze={yaw:0,pitch:0});if(!ball||!v.courtRoot)return;
 const rim=owns||p.action==='shoot'||p.action==='dunk';
 if(rim)T.set(0,2.4,(p.team===1?-1:1)*(v.rimZ||10.02));else T.set(ball.x,ball.y,ball.z);
 v.courtRoot.localToWorld(T);v.model.worldToLocal(T);modelPoint(v,v.bones.head,S);T.sub(S);
 let yaw=Math.atan2(T.x,T.z),pitch=-Math.atan2(T.y,Math.hypot(T.x,T.z));
 if(Math.abs(yaw)>2.2)yaw=pitch=0; // play is behind: keep looking ahead
 const a=1-Math.exp(-dt*7);g.yaw+=(clamp(yaw,-1.0,1.0)-g.yaw)*a;g.pitch+=(clamp(pitch,-.55,.35)-g.pitch)*a;
 // Aim relative to where the clip already points the face, shared by neck and head.
 v.bones.head.getWorldQuaternion(H);v.model.getWorldQuaternion(Q).invert();H.premultiply(Q);S.copy(FACE).applyQuaternion(H);
 const haveYaw=Math.atan2(S.x,S.z),havePitch=-Math.atan2(S.y,Math.hypot(S.x,S.z));
 const dy=clamp(g.yaw-haveYaw,-.95,.95),dp=clamp(g.pitch+(s.headDown||0)-havePitch,-.6,.6);
 // What the neck has not turned yet, the eyes cover: about 0.2 mm per degree.
 v.eyes=[clamp((yaw-g.yaw)*.012,-.0026,.0026),clamp(-(pitch-g.pitch)*.010,-.0014,.0012)];
 Q.setFromEuler(E.set(dp*.4,dy*.4,0,'YXZ'));turnInModel(v,'neck_01',Q,.9);Q.setFromEuler(E.set(dp*.6,dy*.6,0,'YXZ'));turnInModel(v,'head',Q,.9);
}
const FACE=new THREE.Vector3(0,0,1),FINGERS=['index','middle','ring','pinky'];
/** Loose natural curl; closes to a fist when a pose asks for one. */
export function relaxHands(v,s,p,owns){
 const want=s.grip??(owns?.16:.30);const point=s.point;s.grip=undefined;s.point=false;s.curl=(s.curl??.3)+(want-(s.curl??.3))*.25;
 if(Math.abs(s.curl-(s.curled??-1))<.01)return;s.curled=s.curl;
 for(const side of ['l','r']){
  for(const f of FINGERS)for(let i=1;i<=3;i++){const n=f+'_0'+i+'_'+side,b=v.bones[n];if(b)b.quaternion.copy(v.rest[n]).multiply(Q.setFromAxisAngle(CURL,(point&&f==='index'&&side==='r'?.05:s.curl)*(i===1?1.15:1.45)));}
  for(let i=2;i<=3;i++){const n='thumb_0'+i+'_'+side,b=v.bones[n];if(b)b.quaternion.copy(v.rest[n]).multiply(Q.setFromAxisAngle(CURL,s.curl*.6));}
 }
}
const CURL=new THREE.Vector3(1,0,0);
