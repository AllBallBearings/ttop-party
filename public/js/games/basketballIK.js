import * as THREE from '../../vendor/three/three.module.js';

export const clamp=(n,a,b)=>Math.max(a,Math.min(b,n)), smooth=t=>t*t*(3-2*t);
const up=new THREE.Vector3(0,1,0),tmpA=new THREE.Vector3(),tmpB=new THREE.Vector3(),tmpC=new THREE.Vector3(),tmpD=new THREE.Vector3(),tmpE=new THREE.Vector3(),tmpF=new THREE.Vector3(),tmpG=new THREE.Vector3();
const localQ=new THREE.Quaternion(),worldQ=new THREE.Quaternion(),turnQ=new THREE.Quaternion(),footQ=new THREE.Quaternion(),modelQ=new THREE.Quaternion(),qa=new THREE.Quaternion(),qb=new THREE.Quaternion();
// Rotate a bone by a model-space rotation, whatever its parents are doing.
export function turnInModel(v,bone,q,weight=1){
 const b=v.bones[bone];v.model.getWorldQuaternion(modelQ);b.parent.getWorldQuaternion(worldQ);
 worldQ.premultiply(modelQ.invert()); // parent orientation in model space
 qa.identity().slerp(q,weight);qb.copy(worldQ).invert().multiply(qa).multiply(worldQ);
 b.quaternion.premultiply(qb);b.updateMatrixWorld(true);
}
export function solveBoneDirection(v,b,target){
 b.getWorldPosition(tmpF);v.model.worldToLocal(tmpF);tmpG.copy(target).sub(tmpF);
 if(tmpG.lengthSq()<1e-8)return;
 v.model.getWorldQuaternion(modelQ);b.parent.getWorldQuaternion(worldQ).invert();
 tmpG.normalize().applyQuaternion(modelQ).applyQuaternion(worldQ);
 localQ.copy(b.quaternion);tmpF.copy(up).applyQuaternion(localQ);turnQ.setFromUnitVectors(tmpF,tmpG);b.quaternion.copy(turnQ.multiply(localQ));b.updateMatrixWorld(true);
}
export function modelPoint(v,b,out){b.getWorldPosition(out);return v.model.worldToLocal(out);}
// Analytic two-bone positional IK using the recorded knee/elbow bend plane.
// `pole` (model space) picks the bend direction instead. Unless `follow` is set,
// keep the end joint's captured absolute orientation, preserving shoe sole
// and wrist attitude instead of replacing the whole animation with IK.
export function twoBone(v,first,second,end,target,weight,pole=null,follow=false){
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
 if(pole){tmpE.copy(pole).addScaledVector(tmpD,-pole.dot(tmpD));if(tmpE.lengthSq()<1e-6)tmpE.set(0,0,-1);}
 tmpE.normalize().multiplyScalar(height).addScaledVector(tmpD,along).add(tmpA);
 tmpC.copy(tmpA).addScaledVector(tmpD,d);
 if(!follow)c.getWorldQuaternion(footQ);solveBoneDirection(v,a,tmpE);solveBoneDirection(v,b,tmpC);
 if(follow)return; // the hand stays in line with the forearm
 c.parent.getWorldQuaternion(worldQ).invert();c.quaternion.copy(worldQ.multiply(footQ));c.updateMatrixWorld(true);
}
