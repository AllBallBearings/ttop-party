import * as THREE from '../../vendor/three/three.module.js';
import {prepareRecordedMotion,animateRecorded} from './basketballMotion.js';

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
  function accessor(index){
   const a=doc.accessors[index],bv=a.bufferView==null?null:doc.bufferViews[a.bufferView],n={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[a.type],Ctor={5126:Float32Array,5125:Uint32Array,5123:Uint16Array,5121:Uint8Array}[a.componentType];
   if(!Ctor||bv?.byteStride)throw new Error('Unexpected athlete accessor');
   let array=bv?new Ctor(buf,binaryOffset+(bv.byteOffset||0)+(a.byteOffset||0),a.count*n):new Ctor(a.count*n);
   if(a.sparse){const sp=a.sparse,ix=sp.indices,vl=sp.values,ib=doc.bufferViews[ix.bufferView],vb=doc.bufferViews[vl.bufferView],I={5125:Uint32Array,5123:Uint16Array,5121:Uint8Array}[ix.componentType];
    if(!I)throw Error('Invalid morph index');array=array.slice();
    const indices=new I(buf,binaryOffset+(ib.byteOffset||0)+(ix.byteOffset||0),sp.count),values=new Ctor(buf,binaryOffset+(vb.byteOffset||0)+(vl.byteOffset||0),sp.count*n);
    for(let i=0;i<sp.count;i++)array.set(values.subarray(i*n,(i+1)*n),indices[i]*n);
   }
   return {array,n,normalized:!!a.normalized};
  }
  const skin=doc.skins[0],inverses=accessor(skin.inverseBindMatrices).array;
  const primitives=doc.meshes[0].primitives.map(p=>{
   const g=new THREE.BufferGeometry();
   for(const [gltf,key] of [['POSITION','position'],['NORMAL','normal'],['JOINTS_0','skinIndex'],['WEIGHTS_0','skinWeight']]){const a=accessor(p.attributes[gltf]);g.setAttribute(key,new THREE.BufferAttribute(a.array,a.n,a.normalized));}
   const ind=accessor(p.indices);g.setIndex(new THREE.BufferAttribute(ind.array,1));
   if(['SKIN','HAIR','EYEWHITE','EYEIRIS','TEETH'].includes(doc.materials[p.material].name)&&p.targets?.some(t=>Object.values(t).some(i=>doc.accessors[i].bufferView!=null||doc.accessors[i].sparse?.count))){
    for(const [gltf,key] of [['POSITION','position'],['NORMAL','normal']]){
     g.morphAttributes[key]=p.targets.map(t=>{const a=accessor(t[gltf]);return new THREE.BufferAttribute(a.array,a.n,a.normalized);});
    }
    g.morphTargetsRelative=true;
   }
   g.computeBoundingSphere();
   return {geometry:g,mat:doc.materials[p.material]};
  });
  template={doc,skin,inverses,primitives};return template;
 }).catch(error=>{console.warn('Trademarked Basketball League Live Jam Dos Mil Veintisiete athlete fallback:',error);return null;});
 return modelPromise;
}
export function prepareAthlete(){prepareRecordedMotion();return loadAsset();}
export function athleteReady(){return Boolean(template);}

// Original team design atlas: print is projected in bind space, so it deforms with
// the uniform instead of floating as a rectangular rigid decal.
function uniformAtlas(character,team,away,real){
 const c=document.createElement('canvas');c.width=1024;c.height=512;
 const g=c.getContext('2d'),body=away&&real?'#e7e7e2':team.color,ink=away&&real?team.color:team.accent;
 for(const back of [false,true]){
  const offset=back?512:0;g.fillStyle=body;g.fillRect(offset,0,512,512);
  g.save();g.translate(offset,0);g.textAlign='center';
  // Stitch lines, side piping, and a narrow athletic collar/armhole trim.
  for(const x of [20,492]){g.fillStyle=ink;g.fillRect(x-6,0,12,512);g.fillStyle='#10151e';g.globalAlpha=.32;g.fillRect(x+6,0,2,512);g.globalAlpha=1;}
  g.fillStyle=ink;g.font='900 47px sans-serif';
  const label=back?character.name.split(' ').at(-1).toUpperCase():team.name.toUpperCase();
  g.fillText(label,256,back?143:165,370);
  g.font='900 176px sans-serif';g.lineWidth=5;g.strokeStyle=away&&real?'#ffffff':'#141820';g.strokeText(String(character.number),256,350);
  g.fillText(String(character.number),256,350);
  g.fillStyle=ink;g.fillRect(70,454,372,6);
  if(!back){g.fillStyle='#d0d2d4';g.fillRect(372,416,50,24);g.fillStyle='#222b39';g.font='800 12px sans-serif';g.fillText('R R',397,433);}
  g.restore();
 }
 const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;
 texture.anisotropy=4;return texture;
}
const restVertex=`varying vec3 vAthleteRest;
`;
const surfaceFns=`
 varying vec3 vAthleteRest;
 float athleteHash(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
 float athleteLine(float v,float p,float w){return 1.0-smoothstep(w,w*2.0,abs(fract(v/p)-.5));}
`;
// Five diffuse bands produce readable comic relief without replacing the
// anatomical mesh with toy primitives. No texture is fetched for this ramp.
const arcadeRamp=new THREE.DataTexture(new Uint8Array([82,124,173,218,255]),5,1,THREE.RedFormat);
arcadeRamp.minFilter=arcadeRamp.magFilter=THREE.NearestFilter;arcadeRamp.generateMipmaps=false;arcadeRamp.needsUpdate=true;
function matFor(mat,character,team,real,away,atlas){
 const p=mat.pbrMetallicRoughness,base=p.baseColorFactor;
 const body=away&&real?'#e7e7e2':team.color,trim=away&&real?team.color:team.accent;
 const covered=['SKIN','JERSEY','SHORTS','TRIM','SOCKS','SHOES'].includes(mat.name);
 const overrides={HAIR:'#29201f',EYEWHITE:'#d7ccc0',EYEIRIS:'#473327',TEETH:'#d8cfbc'};
 const color=covered?'#ffffff':overrides[mat.name]??new THREE.Color(base[0],base[1],base[2]);
 const m=real?new THREE.MeshStandardMaterial({color,roughness:covered?.69:p.roughnessFactor,metalness:0}):new THREE.MeshToonMaterial({color,gradientMap:arcadeRamp});
 if(!covered)return m;
 // One continuous surface evaluation across the baked clothing material slots.
 // All edges and decorations are defined in undeformed anatomical coordinates,
 // eliminating jagged per-face material boundaries at collar/armhole/hem.
 const surface=`
   vec3 rp=vAthleteRest;
   float ax=abs(rp.x);
   float pore=athleteHash(floor(rp*850.0));
   float warm=.5+.5*sin(rp.y*18.0+rp.x*17.0);
   vec3 skin=athleteSkin*vec3(1.0+warm*.04,.98+warm*.04,.96+warm*.035)*(0.975+pore*.05);
   float face=step(1.52,rp.y)*smoothstep(.09,.145,rp.z);
   float brow=(1.0-smoothstep(.004,.011,abs(rp.y-(1.641-.14*abs(ax-.029)))))*smoothstep(.013,.020,ax)*(1.0-smoothstep(.042,.054,ax));
   skin=mix(skin,vec3(.025,.016,.012),brow*face*.83);
   float lip=(1.0-smoothstep(.003,.009,abs(rp.y-1.569)))*(1.0-smoothstep(.022,.034,ax));
   skin=mix(skin,skin*vec3(.78,.43,.47),lip*face);
   float beard=(1.0-smoothstep(1.548,1.586,rp.y))*smoothstep(1.501,1.525,rp.y)*smoothstep(.018,.05,ax)*smoothstep(.07,.12,rp.z);
   skin=mix(skin,skin*vec3(.38,.31,.29),beard*athleteBeard*(.45+pore*.35));
   float front=step(.02,rp.z);
   vec2 printUV=vec2(clamp(rp.x/.46+.5,.001,.999)*.5+(1.0-front)*.5,clamp((rp.y-.93)/.55,.001,.999));
   if(front<.5)printUV.x=1.5-printUV.x;
   vec3 jersey=texture2D(athleteAtlas,printUV).rgb;
   float neckline=1.370+.075*smoothstep(.025,.127,ax)-.072*smoothstep(.135,.22,ax);
   float armhole=.185+.025*(1.-smoothstep(1.23,1.43,rp.y));
   float shirtDistance=min(min(rp.y-.93,neckline-rp.y),armhole-ax);
   float shirt=smoothstep(-.002,.002,shirtDistance);
   float shirtEdge=1.-smoothstep(.002,.014,shirtDistance);
   jersey=mix(jersey,athleteTrim,shirtEdge*.89);
   vec3 shorts=athleteBody;
   float shortMask=smoothstep(.49,.494,rp.y)*(1.-smoothstep(.96,.963,rp.y))*(1.-smoothstep(.29,.32,ax));
   float hem=1.-smoothstep(.003,.018,abs(rp.y-.505));
   float sidePanel=smoothstep(.15,.20,ax)*(1.-smoothstep(.019,.040,abs(rp.z-.012)));
   float seam=smoothstep(.155,.195,ax)*(1.-smoothstep(.008,.017,abs(rp.z-.012)));
   shorts=mix(shorts,athleteBody*.68,sidePanel);
   shorts=mix(shorts,athleteTrim,max(hem,seam)*.90);
   float weave=sin(rp.x*920.+rp.z*230.)*sin(rp.y*940.);
   float fold=sin(rp.y*66.+sin(rp.x*28.+rp.z*23.)*2.);
   float clothTex=1.+weave*.055+fold*.032+(athleteHash(floor(rp*1400.))-.5)*.04;
   vec3 sock=vec3(.79,.79,.76)*(1.+weave*.05);
   float sockStripe=(1.-smoothstep(.004,.009,abs(rp.y-.223)))*.78;
   sock=mix(sock,athleteTrim,sockStripe);
   float sockMask=(1.-smoothstep(.242,.246,rp.y))*smoothstep(.135,.145,rp.y);
   vec3 shoe=vec3(.81,.82,.80);
   float sole=1.-smoothstep(.025,.043,rp.y);
   shoe=mix(shoe,vec3(.045,.052,.062),sole);
   float shoeSide=smoothstep(.045,.075,rp.y)*(1.-smoothstep(.10,.12,rp.y));
   shoe=mix(shoe,athleteTrim,shoeSide*athleteLine(rp.z,.095,.18)*.75);
   float lace=smoothstep(.075,.10,rp.y)*athleteLine(rp.z,.025,.10);
   shoe*=1.-lace*.24;
   float shoeMask=1.-smoothstep(.142,.146,rp.y);
   vec3 painted=mix(skin,jersey*clothTex,shirt);
   painted=mix(painted,shorts*clothTex,shortMask);
   painted=mix(painted,sock,sockMask);
   painted=mix(painted,shoe,shoeMask);
   diffuseColor.rgb*=painted;
   float clothMask=max(max(shirt,shortMask),sockMask);
   float pixelFootprint=length(fwidth(rp))*500.;
   float detailFade=1.-smoothstep(.8,3.0,pixelFootprint);
   float thread=sin(rp.x*1250.+rp.z*340.)*sin(rp.y*1120.);
   float skinMicro=sin(rp.x*1620.+rp.y*730.)*cos(rp.z*1310.-rp.y*960.);
   float surfaceHeight=mix(skinMicro*.00008,thread*.00020,clothMask)*detailFade+clothMask*fold*.00045;

 `;
 m.onBeforeCompile=shader=>{
   shader.uniforms.athleteAtlas={value:atlas};
   shader.uniforms.athleteTrim={value:new THREE.Color(trim)};
   shader.uniforms.athleteBody={value:new THREE.Color(body)};
   shader.uniforms.athleteSkin={value:new THREE.Color(character.skin)};
   shader.uniforms.athleteBeard={value:character.number%3===0?1.:0.};
   shader.vertexShader=restVertex+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvAthleteRest=position;');
   shader.fragmentShader=surfaceFns+'uniform sampler2D athleteAtlas;uniform vec3 athleteTrim;uniform vec3 athleteBody;uniform vec3 athleteSkin;uniform float athleteBeard;\n'+shader.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\n'+surface).replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(.47,.83,clothMask);roughnessFactor=mix(roughnessFactor,.62,shoeMask);');
   if(real)shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    // Surface micro-relief in view-space using projected derivatives. Fades
    // knit/pore detail beyond the pixel footprint to prevent AR shimmer.
    vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);
    float scaleRel=length(sx)/max(length(dFdx(rp)),1e-6);
    vec3 r1=cross(sy,normal),r2=cross(normal,sx);
    float det=dot(sx,r1);vec3 grad=sign(det)*(dFdx(surfaceHeight)*scaleRel*r1+dFdy(surfaceHeight)*scaleRel*r2);
    normal=normalize(max(abs(det),1e-7)*normal-grad);
   `);
  };
 m.customProgramCacheKey=()=> 'athlete-continuous-surface-v4-'+(real?'pbr':'toon');
 return m;
}
function hair(root,bone,style,real,skin){
 if(style==='bald')return;
 const afro=style==='afro',braids=style==='braids',fade=style==='fade',buzz=style==='buzz';
 const g=new THREE.SphereGeometry(1,48,36,0,Math.PI*2,0,Math.PI*.74),a=g.attributes.position;
 const colors=new Float32Array(a.count*3),hairColor=new THREE.Color(afro?'#211916':'#25201e'),skinColor=new THREE.Color(skin);
 for(let i=0;i<a.count;i++){
  let x=a.getX(i),y=a.getY(i),z=a.getZ(i);
  // Original uneven hairline: higher at temples, lower at centre/front, and
  // a longer rear edge. Preserve the actual morph's forehead and brow.
  const line=.26+.13*Math.abs(x)+.035*Math.sin(x*10);
  if(z>.16&&y<line){y=line+(y-line)*.18;const radial=Math.sqrt(1-y*y),old=Math.hypot(x,z);x*=radial/old;z*=radial/old;}
  const ridge=braids?Math.pow(.5+.5*Math.cos(Math.atan2(z,x)*12),8)*.045:0;
  const curl=afro?.056*Math.sin(x*31+y*42)*Math.cos(z*37-y*24):.008*Math.sin(x*68+y*62)*Math.cos(z*77);
  const n=1+curl+ridge;
  a.setXYZ(i,x*n*(afro?.105:.086),y*n*(afro?.124:fade?.112:buzz?.103:.107),z*n*(afro?.108:.101));
  const variation=.86+.22*(.5+.5*Math.sin(x*119+y*79)*Math.cos(z*113));
  const color=hairColor.clone().multiplyScalar(variation);
  if(fade||buzz){const edge=THREE.MathUtils.clamp((.18-y)*1.3,0,fade?.70:.45);color.lerp(skinColor,edge);}
  color.toArray(colors,i*3);
 }
 g.setAttribute('color',new THREE.BufferAttribute(colors,3));g.computeVertexNormals();
 const mat=new THREE.MeshStandardMaterial({color:'#ffffff',vertexColors:true,roughness:real?.73:.96});
 if(real)mat.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   float strands=sin(vViewPosition.x*2400.0+vViewPosition.y*1900.0)*cos(vViewPosition.z*1800.0);
   roughnessFactor=clamp(roughnessFactor+strands*.045,.55,.90);
  `);
 };
 const m=new THREE.Mesh(g,mat);m.position.set(0,1.643,.052);m.castShadow=true;root.add(m);root.updateMatrixWorld(true);bone.attach(m);
}
export function createAthleteRig(root,character,team,bigHeads,real=true,away=false){
 if(!template)return null;
 const {doc,skin,inverses,primitives}=template,jointSet=new Set(skin.joints),nodes=doc.nodes.map((n,i)=>jointSet.has(i)?new THREE.Bone():new THREE.Group());
 for(let i=0;i<nodes.length;i++){const n=doc.nodes[i],o=nodes[i];o.name=n.name||'';if(n.translation)o.position.fromArray(n.translation);if(n.rotation)o.quaternion.fromArray(n.rotation);if(n.scale)o.scale.fromArray(n.scale);for(const child of n.children||[])o.add(nodes[child]);}
 const model=new THREE.Group();for(const i of doc.scenes[doc.scene||0].nodes)model.add(nodes[i]);root.add(model);model.updateMatrixWorld(true);
 const bones=skin.joints.map(i=>nodes[i]),inv=skin.joints.map((_,i)=>new THREE.Matrix4().fromArray(inverses,i*16)),skeleton=new THREE.Skeleton(bones,inv);
 const byName=Object.fromEntries(bones.map(b=>[b.name,b])),rest=Object.fromEntries(bones.map(b=>[b.name,b.quaternion.clone()]));
 const meshNode=nodes[doc.nodes.findIndex(n=>n.mesh!==undefined)],ownedMaterials=[],atlas=uniformAtlas(character,team,away,real);
 const seed=[...team.id+character.name].reduce((h,c)=>Math.imul(h^c.charCodeAt(0),16777619)>>>0,2166136261);
 const faceWeights=[0,1,2].map(i=>i===seed%3?.62+(seed%13)/48:.06+((seed>>>(i*7))&7)/70);

 for(const p of primitives){const mat=matFor(p.mat,character,team,real,away,atlas),m=new THREE.SkinnedMesh(p.geometry,mat);m.castShadow=true;m.receiveShadow=true;m.frustumCulled=false;meshNode.add(m);m.bind(skeleton,new THREE.Matrix4());if(m.morphTargetInfluences)for(let j=0;j<m.morphTargetInfluences.length;j++)m.morphTargetInfluences[j]=faceWeights[j]||0;ownedMaterials.push(mat);}
 root.updateMatrixWorld(true);hair(model,byName.head,character.hair,real,character.skin);
 // Distinct silhouettes by roster number without reconstructing real people.
 const variation=(character.number*31+team.id.charCodeAt(0)*7)%7/6;
 const headScale=bigHeads?1.50:real?1:1.10;
 byName.head.scale.multiply(new THREE.Vector3(headScale*(.95+variation*.10),headScale*(1.025-variation*.05),headScale*(.97+variation*.06)));
 const scale=character.role==='C'?1.08:character.role==='G'?1.02:1.055;model.scale.set(scale*(real?1:1.12),scale,scale*(real?1:1.07));
 return {model,bones:byName,rest,skeleton,ownedMaterials,atlas,real,courtRoot:root.parent?.parent,action:null,phase:0,lastClock:0};
}
function aim(v,boneName,x,y,z){
 const b=v.bones[boneName];if(!b)return;
 // Convert desired model-space direction into the parent bone's local frame.
 v.model.getWorldQuaternion(W);b.parent.getWorldQuaternion(P).invert();
 V.set(x,y,z).normalize().applyQuaternion(W).applyQuaternion(P);
 const original=v.rest[boneName];D.copy(Y).applyQuaternion(original);Q.setFromUnitVectors(D,V);b.quaternion.copy(Q.multiply(original));b.updateMatrixWorld(true);
}
export function animateAthlete(v,p,clock,owns,defending=false,ball=null){
 if(animateRecorded(v,p,clock,owns,defending,ball))return;
 const dt=Math.max(0,Math.min(.08,clock-v.lastClock));v.lastClock=clock;
 const speed=Math.hypot(p.vx,p.vz),run=Math.min(1,speed/3),arcade=!v.real;
 v.phase+=dt*(4.4+speed*1.55);
 const phase=v.phase+p.index*.8;
 if(v.action!==p.action){v.action=p.action;v.started=clock;v.duration=Math.max(.18,p.actionTime);}
 const progress=Math.max(0,Math.min(1,(clock-v.started)/v.duration));
 const shot=['shoot','dunk','block'].includes(p.action),jump=shot?Math.sin(Math.PI*progress)*(p.action==='dunk'?(arcade?1.12:.67):p.action==='block'?.43:.31):0;
 const ready=defending||owns||p.charge>0, crouch=(ready?.10:.025)*(1-run)+(shot?.04:0);
 v.model.position.y=jump-crouch+Math.abs(Math.sin(phase))*run*.027-.01;
 v.model.rotation.x=run*.13+(ready?.09:0)-jump*.10;
 v.model.rotation.z=(p.action==='juke'||p.action==='spin'||p.action==='stepback'?Math.sin(progress*Math.PI)*.20:Math.sin(phase)*run*.032);
 v.model.updateMatrixWorld(true);
 // Athletic base: staggered feet, low centre of gravity, bent knees, upright
 // gaze; continuous stride and action envelopes avoid held mannequin poses.
 aim(v,'spine_01',0,1,-.03);aim(v,'spine_02',0,1,.04);aim(v,'spine_03',0,1,.07+run*.03);
 for(const side of ['l','r']){
  const sign=side==='l'?1:-1,swing=Math.sin(phase)*sign*run;
  const spread=ready?.22:.055,step=.08+swing*.63;
  const thighZ=shot?.19+(side==='l'?-.07:.07):step+(ready?.23:0);
  aim(v,'thigh_'+side,sign*spread,-1,thighZ);
  aim(v,'calf_'+side,-sign*.065,-1,shot?-.34:-.16-Math.max(0,swing)*.68-(ready?.31:0));
  if(shot){
   const extend=Math.sin(Math.min(1,progress*1.9)*Math.PI/2),reach=p.action==='dunk'&&side==='l'?.35:1.;
   aim(v,'upperarm_'+side,sign*(p.action==='block'?.42:.16),.42+extend*reach,.62*(1-extend)+.17);
   aim(v,'lowerarm_'+side,sign*.065,.62+extend*reach,.31*(1-extend)+.15);
  }else if(p.action==='pass'||p.action==='steal'){
   aim(v,'upperarm_'+side,sign*.26,-.12,.96);aim(v,'lowerarm_'+side,sign*.05,.08,1);
  }else if(p.charge>0&&owns){
   aim(v,'upperarm_'+side,sign*.12,-.20,.89);aim(v,'lowerarm_'+side,-sign*.10,.66,.69);
  }else if(owns&&side==='r'){
   const bounce=Math.sin(clock*13.5);
   aim(v,'upperarm_'+side,-.27,-.87,.35);aim(v,'lowerarm_'+side,-.05,-.45-bounce*.39,.81);
  }else if(defending){
   aim(v,'upperarm_'+side,sign*.84,-.42,.28);aim(v,'lowerarm_'+side,sign*.42,.20,.72);
  }else{
   aim(v,'upperarm_'+side,sign*.16,-.92,-swing*.57+.10);aim(v,'lowerarm_'+side,sign*.02,-.32,.91-swing*.23);
  }
 }
}
export function disposeAthleteRig(v){v.skeleton.dispose();v.atlas.dispose();for(const m of v.ownedMaterials)m.dispose();v.model.traverse(o=>{if(o.isMesh&&!o.isSkinnedMesh){o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose();}});v.model.parent?.remove(v.model);}
