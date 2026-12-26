import * as THREE from '../../vendor/three/three.module.js';

// Narrow GLB reader for the bundled, uncompressed, single-skin MPFB asset.
// Avoids bringing an additional general-purpose asset loader into the web suite.
let modelPromise,template;
const Y=new THREE.Vector3(0,1,0);
const V=new THREE.Vector3(),Q=new THREE.Quaternion(),D=new THREE.Vector3(),P=new THREE.Quaternion(),W=new THREE.Quaternion();
function loadAsset(){
 if(!modelPromise)modelPromise=fetch(new URL('../../assets/tabletop-basketball/athlete.glb',import.meta.url)).then(r=>{
  if(!r.ok)throw new Error('athlete asset '+r.status);return r.arrayBuffer();
 }).then(buf=>{
  const view=new DataView(buf);
  if(view.getUint32(0,true)!==0x46546c67||view.getUint32(4,true)!==2)throw new Error('Invalid athlete GLB');
  const jsonLength=view.getUint32(12,true),doc=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,20,jsonLength)));
  const binaryOffset=28+jsonLength;
  function accessor(index){const a=doc.accessors[index],bv=doc.bufferViews[a.bufferView],n={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[a.type],Ctor={5126:Float32Array,5123:Uint16Array,5121:Uint8Array}[a.componentType];if(!Ctor||bv.byteStride)throw new Error('Unexpected athlete accessor');return {array:new Ctor(buf,binaryOffset+(bv.byteOffset||0)+(a.byteOffset||0),a.count*n),n,normalized:!!a.normalized};}
  const skin=doc.skins[0],inverses=accessor(skin.inverseBindMatrices).array;
  const primitives=doc.meshes[0].primitives.map(p=>{
   const g=new THREE.BufferGeometry();
   for(const [gltf,key] of [['POSITION','position'],['NORMAL','normal'],['JOINTS_0','skinIndex'],['WEIGHTS_0','skinWeight']]){const a=accessor(p.attributes[gltf]);g.setAttribute(key,new THREE.BufferAttribute(a.array,a.n,a.normalized));}
   const ind=accessor(p.indices);g.setIndex(new THREE.BufferAttribute(ind.array,1));g.computeBoundingSphere();
   return {geometry:g,mat:doc.materials[p.material]};
  });
  template={doc,skin,inverses,primitives};return template;
 }).catch(error=>{console.warn('Trademarked Basketball League Live Jam Dos Mil Veintisiete athlete fallback:',error);return null;});
 return modelPromise;
}
export function prepareAthlete(){return loadAsset();}
export function athleteReady(){return Boolean(template);}

function matFor(mat,character,team){
 const p=mat.pbrMetallicRoughness,base=p.baseColorFactor,overrides={SKIN:character.skin,JERSEY:team.color,SHORTS:new THREE.Color(team.color).multiplyScalar(.75),TRIM:team.accent,HAIR:'#18151a'};
 const color=overrides[mat.name]??new THREE.Color(base[0],base[1],base[2]);
 return new THREE.MeshStandardMaterial({color,roughness:p.roughnessFactor,metalness:0});
}
function numberDecal(root,bone,character,team,z){
 const c=document.createElement('canvas');c.width=c.height=128;const ctx=c.getContext('2d');ctx.clearRect(0,0,128,128);ctx.fillStyle=team.accent;ctx.font='800 78px system-ui';ctx.textAlign='center';ctx.fillText(String(character.number),64,93);
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;
 const m=new THREE.Mesh(new THREE.PlaneGeometry(.235,.235),new THREE.MeshBasicMaterial({map:t,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));m.position.set(0,1.27,z);if(z<0)m.rotation.y=Math.PI;root.add(m);root.updateMatrixWorld(true);bone.attach(m);return m;
}
function hair(root,bone,style){
 if(style==='bald')return;
 const radius=style==='afro'?.115:style==='braids'?.096:.088;
 const g=new THREE.SphereGeometry(radius,20,14,0,Math.PI*2,0,Math.PI*.56),a=g.attributes.position;
 if(style==='afro')for(let i=0;i<a.count;i++){const x=a.getX(i),y=a.getY(i),z=a.getZ(i),s=1+.045*Math.sin(x*230)*Math.sin(y*220)*Math.cos(z*170);a.setXYZ(i,x*s,y*s,z*s);}
 g.computeVertexNormals();const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:'#201a1c',roughness:.93}));m.position.set(0,1.692,.058);m.scale.set(.88,style==='afro'?1.15:.69,1.05);root.add(m);root.updateMatrixWorld(true);bone.attach(m);
}
export function createAthleteRig(root,character,team,bigHeads){
 if(!template)return null;
 const {doc,skin,inverses,primitives}=template,jointSet=new Set(skin.joints),nodes=doc.nodes.map((n,i)=>jointSet.has(i)?new THREE.Bone():new THREE.Group());
 for(let i=0;i<nodes.length;i++){const n=doc.nodes[i],o=nodes[i];o.name=n.name||'';if(n.translation)o.position.fromArray(n.translation);if(n.rotation)o.quaternion.fromArray(n.rotation);if(n.scale)o.scale.fromArray(n.scale);for(const child of n.children||[])o.add(nodes[child]);}
 const model=new THREE.Group();for(const i of doc.scenes[doc.scene||0].nodes)model.add(nodes[i]);root.add(model);model.updateMatrixWorld(true);
 const bones=skin.joints.map(i=>nodes[i]),inv=skin.joints.map((_,i)=>new THREE.Matrix4().fromArray(inverses,i*16)),skeleton=new THREE.Skeleton(bones,inv);
 const byName=Object.fromEntries(bones.map(b=>[b.name,b])),rest=Object.fromEntries(bones.map(b=>[b.name,b.quaternion.clone()]));
 const meshNode=nodes[doc.nodes.findIndex(n=>n.mesh!==undefined)],ownedMaterials=[];
 for(const p of primitives){const mat=matFor(p.mat,character,team),m=new THREE.SkinnedMesh(p.geometry,mat);m.castShadow=true;m.receiveShadow=true;m.frustumCulled=false;meshNode.add(m);m.bind(skeleton,new THREE.Matrix4());ownedMaterials.push(mat);}
 root.updateMatrixWorld(true);hair(model,byName.head,character.hair);
 numberDecal(model,byName.spine_03,character,team,.152);numberDecal(model,byName.spine_03,character,team,-.116);
 if(bigHeads)byName.head.scale.multiplyScalar(1.36);
 const scale=character.role==='C'?1.08:character.role==='G'?1.02:1.055;model.scale.setScalar(scale);
 return {model,bones:byName,rest,skeleton,ownedMaterials};
}
function aim(v,boneName,x,y,z){
 const b=v.bones[boneName];if(!b)return;
 // Convert desired model-space direction into the parent bone's local frame.
 v.model.getWorldQuaternion(W);b.parent.getWorldQuaternion(P).invert();
 V.set(x,y,z).normalize().applyQuaternion(W).applyQuaternion(P);
 const original=v.rest[boneName];D.copy(Y).applyQuaternion(original);Q.setFromUnitVectors(D,V);b.quaternion.copy(Q.multiply(original));b.updateMatrixWorld(true);
}
export function animateAthlete(v,p,clock,owns){
 const speed=Math.hypot(p.vx,p.vz),run=Math.min(1,speed/3),phase=clock*(5+speed*.9)+p.index;
 let jump=0;if(['shoot','dunk','block'].includes(p.action))jump=Math.sin(Math.min(1,p.actionTime/.5)*Math.PI/2)*(p.action==='dunk'?.62:.28);
 v.model.position.y=jump-.025+Math.abs(Math.sin(phase))*run*.025;v.model.updateMatrixWorld(true);
 for(const side of ['l','r']){
  const sign=side==='l'?1:-1,swing=Math.sin(phase)*sign*run;
  aim(v,'thigh_'+side,sign*.04,-1,.14+swing*.48);aim(v,'calf_'+side,0,-1,-.19-Math.max(0,swing)*.5);
  if(['shoot','dunk','block'].includes(p.action)){aim(v,'upperarm_'+side,sign*.16,.82,.45);aim(v,'lowerarm_'+side,sign*.08,.9,.19);}
  else if(p.action==='pass'){aim(v,'upperarm_'+side,sign*.17,-.22,.95);aim(v,'lowerarm_'+side,-sign*.08,.12,1);}
  else if(owns&&side==='r'){aim(v,'upperarm_'+side,-.12,-.85,.47);aim(v,'lowerarm_'+side,.04,-.46,.85+Math.sin(clock*13)*.1);}
  else{aim(v,'upperarm_'+side,sign*.13,-.95,-swing*.36+.16);aim(v,'lowerarm_'+side,0,-.6,.8-swing*.22);}
 }
}
export function disposeAthleteRig(v){v.skeleton.dispose();for(const m of v.ownedMaterials)m.dispose();v.model.traverse(o=>{if(o.isMesh&&!o.isSkinnedMesh){o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose();}});v.model.parent?.remove(v.model);}
