import * as THREE from '../../vendor/three/three.module.js';
import {prepareRecordedMotion,animateRecorded} from './basketballMotion.js';
import {HEAD,FACE,headMask,faceSheet,inkSheet,prepareLimbs,sculpt,hairGeometry} from './basketballAthleteLook.js';
import {FT} from '../shared/basketballCourtSpec.js';
import {lookFor} from '../shared/basketballLooks.js';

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
  g.fillStyle=ink;g.font='900 56px sans-serif';
  const label=back?character.name.split(' ').at(-1).toUpperCase():team.name.toUpperCase();
  g.fillText(label,256,back?143:165,370);
  g.font='900 176px sans-serif';g.lineWidth=5;g.strokeStyle=away&&real?'#ffffff':'#141820';g.strokeText(String(character.number),256,350);
  g.fillText(String(character.number),256,350);
  g.restore();
 }
 const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;
 texture.anisotropy=4;return texture;
}
const surfaceFns=`
 varying vec3 vRest;varying vec4 vLimb;varying vec4 vTint;
 uniform sampler2D athleteAtlas,headMap,inkMap,faceMap;uniform vec3 irisColor;uniform vec2 gaze;uniform vec3 athleteTrim,athleteBody,athleteSkin,hairColor,lipColor,inkColor;
 uniform float inkAmount,muscle;uniform vec4 gearArm,gearLeg,face;
 float athleteHash(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
 float athleteNoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(mix(athleteHash(i),athleteHash(i+vec3(1,0,0)),f.x),mix(athleteHash(i+vec3(0,1,0)),athleteHash(i+vec3(1,1,0)),f.x),f.y),
   mix(mix(athleteHash(i+vec3(0,0,1)),athleteHash(i+vec3(1,0,1)),f.x),mix(athleteHash(i+vec3(0,1,1)),athleteHash(i+vec3(1,1,1)),f.x),f.y),f.z);}
 float ovalEdge(vec2 q,vec2 r){float f=length(q/r);return f*(f-1.)/max(length(q/(r*r)),1e-4);}
 float athleteLine(float v,float p,float w){return 1.0-smoothstep(w,w*2.0,abs(fract(v/p)-.5));}
`;
// Five diffuse bands produce readable comic relief without replacing the
// anatomical mesh with toy primitives. No texture is fetched for this ramp.
const arcadeRamp=new THREE.DataTexture(new Uint8Array([82,124,173,218,255]),5,1,THREE.RedFormat);
arcadeRamp.minFilter=arcadeRamp.magFilter=THREE.NearestFilter;arcadeRamp.generateMipmaps=false;arcadeRamp.needsUpdate=true;
// Height of the crown in the neutral mesh, and how much longer an athlete's
// limbs are than the neutral anatomy they are built from.
const CROWN=1.738,LEG=1.045,ARM=1.05;
export const playerHeight=look=>look.h/12*FT; // board units, same scale as the court

// Merge the source primitives into one skinned mesh: one draw call per player
// (plus one shadow draw) instead of nine, with eyes and teeth as vertex tints.
// The scanned shorts have a crumpled fly that reads as a tear on a jersey kit:
// lay that patch flat before anything is measured from it.
function flattenFly(base,joints){
 const S=THREE.MathUtils.smoothstep,P=base.position,N=base.normal;
 for(let i=0;i<P.length;i+=3){
  const x=P[i],y=P[i+1];if(P[i+2]<.08||Math.abs(x)>.07||y<.78||y>.99)continue;
  const w=(1-S(Math.abs(x),.045,.070))*S(y,.78,.82)*(1-S(y,.968,.99));if(!w)continue;
  const z=.1435+.0035*Math.sin((y-.80)/.17*Math.PI)-x*x*.9,n=new THREE.Vector3(x*2.2,S(y,.93,.98)*.3,1).normalize();
  if(w>.15&&y>.862){ // both sides of the old fold must follow the hips alike, or it reopens in a stride
   const ax=Math.abs(x),thigh=Math.min(.8,Math.max(.02,.15+(.96-y)*6.3))*(.5+.5*Math.min(1,ax/.065)),spine=Math.min(.52,Math.max(0,(y-.87)*5.5)),l=S(x,-.028,.028),k=i/3*4;
   base.skinIndex.set(joints,k);base.skinWeight.set([1-thigh-spine,spine,thigh*l,thigh*(1-l)],k);
  }
  P[i+2]+=(z-P[i+2])*w;n.lerp(new THREE.Vector3(N[i],N[i+1],N[i+2]),1-w).normalize().toArray(N,i);
 }
}
function buildBase(){
 const {doc,skin}=template,fixed={HAIR:['#120d0b',.3],EYEWHITE:['#ddd5cb',.2],EYEIRIS:['#33211a',.2],TEETH:['#d9d1c2',.3]};
 // The scan's lash strips ring the whole eye like make-up; lids carry a painted lash line instead.
 const primitives=template.primitives.filter(p=>p.mat.name!=='HAIR');
 const total=primitives.reduce((n,p)=>n+p.geometry.attributes.position.count,0),f=n=>new Float32Array(total*n);
 const base={position:f(3),normal:f(3),skinIndex:new Uint16Array(total*4),skinWeight:f(4),tint:f(4),armWeight:f(1),morphs:[f(3),f(3),f(3)]},index=[];
 const armJoint=new Set(skin.joints.map((n,k)=>/^(upperarm|lowerarm|hand|index|middle|pinky|ring|thumb)_/.test(doc.nodes[n].name)?k:-1));
 let at=0;
 for(const p of primitives){
  const g=p.geometry,n=g.attributes.position.count,look=fixed[p.mat.name],c=new THREE.Color(look?look[0]:'#ffffff');
  base.position.set(g.attributes.position.array,at*3);base.normal.set(g.attributes.normal.array,at*3);
  base.skinIndex.set(g.attributes.skinIndex.array,at*4);
  for(let i=0;i<n;i++){
   let sum=0,arm=0;for(let k=0;k<4;k++){const w=g.attributes.skinWeight.getComponent(i,k);base.skinWeight[(at+i)*4+k]=w;sum+=w;if(armJoint.has(g.attributes.skinIndex.array[i*4+k]))arm+=w;}
   base.armWeight[at+i]=sum?arm/sum:0;base.tint.set([c.r,c.g,c.b,look?look[1]:1],(at+i)*4);
  }
  (g.morphAttributes.position||[]).forEach((m,k)=>{if(base.morphs[k])base.morphs[k].set(m.array,at*3);});
  for(const v of g.index.array)index.push(v+at);at+=n;
 }
 base.index=new Uint32Array(index);flattenFly(base,['pelvis','spine_01','thigh_l','thigh_r'].map(k=>skin.joints.findIndex(n=>doc.nodes[n].name===k)));
 // Rest-pose joint centres.
 const {root,byName}=skeletonFrom(template);root.updateMatrixWorld(true);
 const at3=name=>byName[name].getWorldPosition(new THREE.Vector3());
 base.joints=Object.fromEntries(['l','r'].map(k=>[k,{shoulder:at3('upperarm_'+k),elbow:at3('lowerarm_'+k),wrist:at3('hand_'+k),hip:at3('thigh_'+k),knee:at3('calf_'+k),ankle:at3('foot_'+k)}]));
 prepareLimbs(base,base.joints);splitLips(base);
 base.shared={skinIndex:new THREE.BufferAttribute(base.skinIndex,4),skinWeight:new THREE.BufferAttribute(base.skinWeight,4),tint:new THREE.BufferAttribute(base.tint,4),limb:new THREE.BufferAttribute(base.limb,4),index:new THREE.BufferAttribute(base.index,1)};
 return base;
}
// Which lip does a vertex belong to? The closed lips touch, so height cannot
// tell; walk the surface from the nose and from the chin and see which is nearer.
// Stored in limb.x of head vertices, which no limb uses: +1 lower jaw, -1 upper.
function splitLips(base){
 const P=base.position,near=i=>Math.abs(P[i*3])<.05&&P[i*3+1]>1.51&&P[i*3+1]<1.59&&P[i*3+2]>.105&&base.tint[i*4+3]===1;
 const weld=new Map(),nodes=[],id=new Int32Array(P.length/3).fill(-1);
 for(let i=0;i<id.length;i++)if(near(i)){const k=[0,1,2].map(d=>Math.round(P[i*3+d]*2e5)).join();if(!weld.has(k)){weld.set(k,nodes.length);nodes.push({i,to:[]});}id[i]=weld.get(k);}
 for(let t=0;t<base.index.length;t+=3)for(let e=0;e<3;e++){const a=id[base.index[t+e]],b=id[base.index[t+(e+1)%3]];if(a>=0&&b>=0&&a!==b){nodes[a].to.push(b);nodes[b].to.push(a);}}
 const walk=seed=>{const dist=nodes.map(n=>seed(P[n.i*3+1],P[n.i*3+2])?0:Infinity),queue=dist.flatMap((d,k)=>d===0?[k]:[]);
  while(queue.length){const k=queue.shift(),a=nodes[k].i*3;for(const j of nodes[k].to){const b=nodes[j].i*3,d=dist[k]+Math.hypot(P[a]-P[b],P[a+1]-P[b+1],P[a+2]-P[b+2]);if(d<dist[j]-1e-7){dist[j]=d;queue.push(j);}}}return dist;};
 const up=walk((y,z)=>y>1.5575&&z>.1535),low=walk((y,z)=>y<1.5445&&y>1.535&&z>.150);
 for(let i=0;i<id.length;i++){
  const y=P[i*3+1];if(y<1.45||Math.abs(base.limb[i*4+3])>.4)continue;
  base.limb[i*4]=id[i]>=0?(low[id[i]]<=up[id[i]]?1:-1):base.tint[i*4+3]>.25&&base.tint[i*4+3]<.35?-1:y<1.549?1:-1; // teeth: the upper row shows
 }
}
function skeletonFrom({doc,skin}){
 const jointSet=new Set(skin.joints),nodes=doc.nodes.map((n,i)=>jointSet.has(i)?new THREE.Bone():new THREE.Group());
 for(let i=0;i<nodes.length;i++){const n=doc.nodes[i],o=nodes[i];o.name=n.name||'';if(n.translation)o.position.fromArray(n.translation);if(n.rotation)o.quaternion.fromArray(n.rotation);if(n.scale)o.scale.fromArray(n.scale);for(const child of n.children||[])o.add(nodes[child]);}
 const root=new THREE.Group();for(const i of doc.scenes[doc.scene||0].nodes)root.add(nodes[i]);
 const bones=skin.joints.map(i=>nodes[i]);return {root,nodes,bones,byName:Object.fromEntries(bones.map(b=>[b.name,b]))};
}
// Facial expression as soft displacement around rest-pose landmarks, so every
// sculpted face shares it. Lips part, corners pull, cheeks lift, brows move.
const faceMotion=`
 if(rest.y>1.47&&rest.y<1.70&&rest.z>.03){
  float fx=abs(rest.x),sx=sign(rest.x),front=smoothstep(.08,.125,rest.z),flesh=step(.9,tint.a);
  float up=max(face.x,0.),down=max(-face.x,0.);
  // Lip corners travel out and back toward the ears, only a little upward; the
  // whole lip follows in a gentle curve, so a smile is an arc and never a V.
  float ring=exp(-pow((rest.y-1.549)/.015,2.))*front*flesh,along=smoothstep(.002,.030,fx)*(1.-smoothstep(.034,.062,fx));
  transformed+=ring*along*vec3(sx*(up*.0058-down*.0008),up*.0058-down*.0036,-up*.0030);
  transformed.y+=ring*step(limb.x,0.)*(1.-smoothstep(.018,.034,fx))*up*.0014;
  // Cheek raiser: fuller, higher cheeks that push the lower lid up.
  vec2 dk=vec2(fx-.040,rest.y-1.590);float cheek=exp(-dot(dk,dk)/.00050)*front*flesh;
  transformed+=cheek*up*vec3(sx*.0012,.0036,.0030);
  float eyeWin=max(0.,1.-pow((fx-.0305)/.0165,2.))*step(.122,rest.z)*flesh;
  transformed.y+=eyeWin*up*.0016*smoothstep(1.604,1.613,rest.y)*(1.-smoothstep(1.6175,1.6195,rest.y));
  // Real eyelids: the upper lid slides down over the eyeball.
  float lid=smoothstep(1.6195,1.6222,rest.y)*(1.-smoothstep(1.6245,1.6345,rest.y));
  transformed.y-=eyeWin*lid*face.w*.0100;transformed.z+=eyeWin*lid*face.w*.0011;
  float taper=1.-smoothstep(.013,.029,fx);
  float jaw=step(0.,limb.x)*smoothstep(1.478,1.500,rest.y)*smoothstep(.035,.115,rest.z)*(1.-smoothstep(.035,.075,fx)*.75)*mix(taper,1.,smoothstep(1.546,1.527,rest.y));
  transformed.y-=face.y*jaw*.021;transformed.z-=face.y*jaw*.005;
  float upper=step(limb.x,0.)*step(1.54,rest.y)*(1.-smoothstep(1.558,1.572,rest.y))*taper*front*flesh;
  transformed.y+=face.y*upper*.0024;
  // Brows: worry lifts the inner ends, effort lowers and gathers the whole brow.
  float brow=smoothstep(1.630,1.638,rest.y)*(1.-smoothstep(1.650,1.676,rest.y))*front*flesh*(1.-smoothstep(.050,.068,fx));
  float inner=1.-smoothstep(.010,.040,fx),lift=max(face.z,0.),knit=max(-face.z,0.);
  transformed.y+=brow*(lift*mix(.0036,.0010+.0044*inner,down)-knit*(.0024+.0016*inner));
  transformed.x-=brow*inner*sx*knit*.0016;transformed.z+=brow*inner*knit*.0008;
 }
`;
const HAIR_COLORS=['#15100e','#1b1310','#241711','#0f0d0e'];
const IRIS=['#2a160d','#1f110b','#3a2113','#24140c','#4a2f18','#2d190f'];
function athleteMaterial(character,team,real,away,atlas,mask,ink,look,detail,sheet){
 const body=away&&real?'#e7e7e2':team.color,trim=away&&real?team.color:team.accent,gear=look.gear,skin=new THREE.Color(character.skin);
 const m=real?new THREE.MeshStandardMaterial({roughness:.6,metalness:0}):new THREE.MeshToonMaterial({gradientMap:arcadeRamp});
 const lum=skin.r*.3+skin.g*.6+skin.b*.1;
 const uniforms={
  athleteAtlas:{value:atlas},headMap:{value:mask},inkMap:{value:ink},
  athleteTrim:{value:new THREE.Color(trim)},athleteBody:{value:new THREE.Color(body)},athleteSkin:{value:skin},
  hairColor:{value:new THREE.Color(HAIR_COLORS[character.number%4])},
  lipColor:{value:skin.clone().multiply(new THREE.Color(.86,.50,.50)).lerp(new THREE.Color(.42,.13,.12),.22)},
  inkColor:{value:new THREE.Color(.035,.045,.055)},inkAmount:{value:lum>.22?.78:.86},
  // Arm covers: sleeve start per side, wristband, then legs: pad L/R, sleeve R.
  faceMap:{value:sheet},irisColor:{value:new THREE.Color(IRIS[(character.number*5+look.h)%6])},gaze:{value:new THREE.Vector2()},
  face:{value:new THREE.Vector4(0,0,0,.1)}, // smile(-1..1), open, brow(-1..1), eyelids
  gearArm:{value:new THREE.Vector4(gear.sleeveL?1:0,gear.sleeveR?1:0,gear.wristL?1:0,gear.wristR?1:0)},
  gearLeg:{value:new THREE.Vector4(gear.kneeL?1:0,gear.kneeR?1:0,gear.legR?1:0,gear.headband?1:0)},
  muscle:{value:real?.35+look.mus*.85:.9+look.mus*.6},
 };
 // One continuous surface evaluated in undeformed anatomical coordinates, so
 // collars, hems, ink and hairlines stay crisp however the body bends.
 const surface=`
   const float WARMTH=${real?'1.':'.6'};
   vec3 rp=vRest;float ax=abs(rp.x);
   float leftSide=step(0.0,rp.x),arm=step(.5,vLimb.w),leg=step(.5,-vLimb.w);
   float lt=vLimb.x,around=atan(vLimb.z,vLimb.y);
   float micro=athleteHash(floor(rp*850.0));
   vec3 skin=athleteSkin*(.965+.07*athleteNoise(rp*26.0));
   // Warmer, thinner skin over joints; darker creases between muscle groups.
   float muscleShade=0.0,relief=0.0;
   float fr=vLimb.y,la=vLimb.z;
   if(arm>.5){
    float deltoid=(1.-smoothstep(.0,.05,abs(lt-.33-.10*fr)))*smoothstep(-.35,.5,la);
    float bicepsLine=exp(-pow((la-.62*sign(la))/.17,2.))*smoothstep(.34,.44,lt)*(1.-smoothstep(.82,.95,lt))*step(-.55,fr);
    float triceps=exp(-pow((la-.15)/.15,2.))*step(fr,-.3)*smoothstep(.30,.45,lt)*(1.-smoothstep(.72,.86,lt));
    float fore=exp(-pow((la-.35)/.13,2.))*smoothstep(1.02,1.12,lt)*(1.-smoothstep(1.55,1.8,lt));
    muscleShade=deltoid*.42+bicepsLine*.46+triceps*.38+fore*.32;
    float vein=exp(-pow((fr-.30-.16*sin(lt*9.))/.045,2.))*step(0.,la)*smoothstep(1.15,1.3,lt)*(1.-smoothstep(1.7,1.85,lt));
    relief+=vein*.0009;
   }else if(leg>.5){
    float calfSplit=exp(-pow(la/.13,2.))*step(fr,-.2)*smoothstep(1.08,1.18,lt)*(1.-smoothstep(1.38,1.5,lt));
    float calfEdge=(1.-smoothstep(.0,.07,abs(lt-1.46+.10*abs(la))))*step(fr,-.1);
    float shin=exp(-pow((la-.28)/.12,2.))*step(.2,fr)*smoothstep(1.1,1.2,lt)*(1.-smoothstep(1.6,1.8,lt));
    float patella=(1.-smoothstep(.0,.03,abs(length(vec2((lt-.985)*4.2,la*.75))-.30)))*step(.2,fr);
    muscleShade=calfSplit*.42+calfEdge*.38+shin*.26+patella*.34;
   }else if(rp.y>1.36&&rp.y<1.49){
    float clav=(1.-smoothstep(.0,.010,abs(rp.y-1.424-.09*ax)))*smoothstep(.02,.04,ax)*(1.-smoothstep(.13,.17,ax))*step(.02,rp.z);
    float neckCord=exp(-pow((ax-.030-(rp.y-1.43)*.38)/.007,2.))*smoothstep(1.425,1.44,rp.y)*step(.03,rp.z)*(1.-smoothstep(1.462,1.488,rp.y));
    muscleShade=clav*.40+neckCord*.32;
   }
   muscleShade*=muscle;relief-=muscleShade*.0016;
   skin*=1.-muscleShade*vec3(.42,.50,.52);
   skin*=mix(vec3(1.),vec3(1.05,.95,.92),(leg*exp(-pow((lt-1.)/.09,2.))*step(0.,fr)+arm*exp(-pow((lt-1.)/.08,2.))*step(fr,0.))*.8);
   float hairMask=0.0;
   if(rp.y>1.45&&ax<.125&&arm<.5){
    float th=atan(rp.x,rp.z-${HEAD.z.toFixed(4)})/6.2831853+.5;
    vec2 huv=vec2(th,(rp.y-${HEAD.y0.toFixed(3)})/${(HEAD.y1-HEAD.y0).toFixed(3)}),seam=vec2(fract(th+.5),huv.y);
    vec2 gx=dFdx(huv),gy=dFdy(huv),sgx=dFdx(seam),sgy=dFdy(seam);
    if(abs(sgx.x)+abs(sgy.x)<abs(gx.x)+abs(gy.x)){gx=sgx;gy=sgy;}
    vec4 head=textureGrad(headMap,huv,gx,gy);
    float strands=.62+.38*sin(rp.x*2900.+rp.y*900.+athleteNoise(rp*300.)*7.)*sin(rp.z*2500.-rp.y*1300.);
    skin*=1.-head.b*vec3(.46,.56,.58);
    float frontFace=step(.06,rp.z)*(1.-smoothstep(.054,.068,ax))*step(1.4905,rp.y)*(1.-smoothstep(1.700,1.708,rp.y));
    vec4 sheet=texture2D(faceMap,vec2(rp.x/${(FACE.x*2).toFixed(3)}+.5,(rp.y-${FACE.y0.toFixed(3)})/${(FACE.y1-FACE.y0).toFixed(3)}));
    // Blood shows through thin skin: nose, cheeks, ears and lower lids run warmer.
    float warm=exp(-dot(vec2(ax-.040,rp.y-1.592),vec2(ax-.040,rp.y-1.592))/.00035)*.7+exp(-dot(vec2(ax,rp.y-1.580),vec2(ax,rp.y-1.580))/.00014)*.8+smoothstep(.074,.082,ax)*.7;
    skin*=mix(vec3(1.),vec3(1.05,.94,.91),clamp(warm,0.,1.)*WARMTH);
    float form=(sheet.b-.5019)*2.*frontFace;
    skin*=form<0.?1.+form*vec3(.62,.74,.78):1.+form*vec3(.55,.48,.44);
    float smileFold=sheet.a*frontFace*(rp.y<1.632?clamp(max(face.x,face.y*.55),0.,1.):clamp(-face.z,0.,1.));
    skin*=1.-smileFold*vec3(.34,.42,.44);relief-=smileFold*.0009;relief+=form*.0005;
    skin=mix(skin,lipColor*(rp.y>1.549?.86:1.),sheet.g*frontFace*.78);
    skin=mix(skin,inkColor+skin*.12,head.a*inkAmount);
    float strandsHere=clamp(head.r*(1.12-.30*strands*(1.-head.r)),0.,1.);
    float fine=min(1.,sheet.r*(1.+clamp(fwidth(rp.y)*350.,0.,.9)*step(1.6,rp.y)))*frontFace;hairMask=max(strandsHere,fine);
    relief+=strandsHere*strands*.0006+fine*.0005;
    skin=mix(skin,hairColor*(.75+.6*strands),strandsHere);
    skin=mix(skin,hairColor*(.80+.55*fine),clamp(fine*1.12,0.,.96));
    float band=1.-smoothstep(.0125,.0135,abs(rp.y-1.668-(rp.z-.05)*.10));
    band*=gearLeg.w;skin=mix(skin,athleteTrim*(.92+.08*sin(rp.y*3600.)),band);hairMask=max(hairMask,band);
   }
   if(arm>.5&&lt<2.12){
    float u=around/6.2831853+.5,su=fract(u+.5);
    float half0=leftSide>.5?0.:.5;vec2 iuv=vec2(half0+clamp(u,.004,.996)*.5,lt/2.15*.8398);
    vec2 gx=vec2(dFdx(u)*.5,dFdx(iuv.y)),gy=vec2(dFdy(u)*.5,dFdy(iuv.y));
    if(abs(dFdx(su))+abs(dFdy(su))<abs(dFdx(u))+abs(dFdy(u))){gx.x=dFdx(su)*.5;gy.x=dFdy(su)*.5;}
    skin=mix(skin,inkColor+skin*.12,textureGrad(inkMap,iuv,gx,gy).a*inkAmount);
   }
   if(leg>.5&&leftSide>.5&&lt>1.1&&lt<1.6){
    vec2 cuv=vec2(.75+clamp(la,-1.,1.)*.115,.924+(lt-1.32)*.42);
    skin=mix(skin,inkColor+skin*.12,texture2D(inkMap,cuv).a*inkAmount*step(fr,.25)*step(abs(lt-1.32),.17));
   }
   float front=step(.02,rp.z);
   vec2 printUV=vec2(clamp(rp.x/.46+.5,.001,.999)*.5+(1.0-front)*.5,clamp((rp.y-.93)/.55,.001,.999));
   if(front<.5)printUV.x=1.5-printUV.x;
   vec3 jersey=textureGrad(athleteAtlas,printUV,vec2(dFdx(rp.x)*1.087,dFdx(rp.y)*1.818),vec2(dFdy(rp.x)*1.087,dFdy(rp.y)*1.818)).rgb;
   jersey=mix(jersey,athleteBody,smoothstep(.135,.15,ax));
   // A real tank top: scooped neck, straps over the shoulder, deep armholes.
   float neckEdge=ovalEdge(vec2(ax,max(0.,1.470-rp.y)),vec2(.084,mix(.060,.116,smoothstep(-.02,.03,rp.z))));
   float armEdge=ovalEdge(vec2(min(0.,ax-.207),rp.y-1.374),vec2(.075,.102));
   float shirtDistance=min(min(neckEdge,armEdge),.216-ax);
   float edgeAA=max(fwidth(shirtDistance),.0004);
   float shirt=smoothstep(-edgeAA*.6,edgeAA*.6,shirtDistance)*step(.93,rp.y)*step(rp.y,1.50)*step(ax,mix(.188,.216,smoothstep(1.28,1.34,rp.y))); // never on the underside of the arm
   float trimBand=1.-smoothstep(.0105-edgeAA*.6,.0105+edgeAA*.6,shirtDistance);
   jersey=mix(jersey,athleteTrim,trimBand);
   // Rolled binding, stitch line, and the soft shadow cloth drops on skin.
   float bind=clamp(shirtDistance/.0105,0.,1.);
   jersey*=1.-.20*trimBand*pow(abs(bind*2.-1.),3.);
   jersey*=1.-.28*(1.-smoothstep(.0004,.0004+max(edgeAA,.0008),abs(shirtDistance-.0113)));
   if(rp.y>1.0&&rp.y<1.50)skin*=1.-.30*exp(-max(-shirtDistance,0.)/.0045)*step(shirtDistance,0.);
   vec3 shorts=athleteBody;
   float shortMask=smoothstep(.49,.494,rp.y)*(1.-smoothstep(.96,.963,rp.y))*(1.-smoothstep(.29,.32,ax))*(1.-arm);
   float hem=1.-smoothstep(.003,.018,abs(rp.y-.505));
   float sidePanel=smoothstep(.15,.20,ax)*(1.-smoothstep(.019,.040,abs(rp.z-.012)));
   float seam2=smoothstep(.155,.195,ax)*(1.-smoothstep(.008,.017,abs(rp.z-.012)));
   shorts=mix(shorts,athleteBody*.68,sidePanel);
   shorts=mix(shorts,athleteTrim,max(hem,seam2)*.90);
   float waistband=smoothstep(.925,.930,rp.y)*(1.-smoothstep(.955,.96,rp.y));shorts=mix(shorts,athleteTrim,waistband*.8);
   float weave=sin(rp.x*920.+rp.z*230.)*sin(rp.y*940.);
   // Cloth hangs from the chest and hips: long diagonal folds, not stripes.
   float drape=athleteNoise(vec3(rp.x*17.+rp.y*5.,rp.y*4.2,rp.z*17.))-.5;
   float fold=drape*1.5+.35*sin(rp.x*34.+rp.y*9.+drape*7.);
   float clothTex=1.+weave*.04+fold*.085;
   vec3 sock=vec3(.79,.79,.76)*(1.+weave*.05);
   sock=mix(sock,athleteTrim,(1.-smoothstep(.004,.009,abs(rp.y-.223)))*.78);
   float sockMask=(1.-smoothstep(.242,.246,rp.y))*smoothstep(.135,.145,rp.y);
   vec3 shoe=vec3(.83,.84,.82);
   float sole=1.-smoothstep(.025,.043,rp.y);
   shoe=mix(shoe,athleteBody*.9,smoothstep(.060,.064,rp.y)*(1.-smoothstep(.02,.05,rp.z)));
   shoe=mix(shoe,athleteTrim,smoothstep(.045,.05,rp.y)*(1.-smoothstep(.06,.064,rp.y))*.9);
   shoe=mix(shoe,vec3(.93),sole);shoe=mix(shoe,vec3(.05),1.-smoothstep(.010,.014,rp.y));
   float lace=smoothstep(.075,.10,rp.y)*smoothstep(.03,.05,rp.z)*athleteLine(rp.z,.025,.10);
   shoe*=1.-lace*.35;
   float shoeMask=1.-smoothstep(.142,.146,rp.y);
   // Compression gear and bands.
   float sleeveOn=mix(gearArm.y,gearArm.x,leftSide),wristOn=mix(gearArm.w,gearArm.z,leftSide);
   float sleeve=arm*sleeveOn*smoothstep(.50,.505,lt)*(1.-smoothstep(1.86,1.865,lt));
   float wrist=arm*wristOn*smoothstep(1.70,1.705,lt)*(1.-smoothstep(1.90,1.905,lt));
   float padOn=mix(gearLeg.y,gearLeg.x,leftSide);
   float pad=leg*padOn*smoothstep(.80,.805,lt)*(1.-smoothstep(1.17,1.175,lt));
   float tight=leg*gearLeg.z*(1.-leftSide)*step(.5,lt)*(1.-smoothstep(1.62,1.625,lt));
   float cover=max(max(sleeve,wrist),max(pad,tight));
   vec3 coverColor=mix(vec3(.055,.058,.066),athleteTrim,max(wrist,0.));
   coverColor*=1.+.10*sin(lt*420.);
   vec3 painted=mix(skin,coverColor,cover);
   painted=mix(painted,jersey*clothTex,shirt);
   painted=mix(painted,shorts*clothTex,shortMask);
   painted=mix(painted,sock,sockMask);
   painted=mix(painted,shoe,shoeMask);
   float isBody=step(.9,vTint.a);
   // Dark behind parted lips; eyelids slide down over the eyeball.
   float inside=(1.-smoothstep(.1520,.1532,rp.z+16.*ax*ax))*step(ax,.030)*step(1.5420,rp.y)*step(rp.y,1.5625)*step(.10,rp.z);
   painted=mix(painted,vec3(.055,.012,.012),inside);
   vec3 tint=vTint.rgb;
   float teeth=step(.25,vTint.a)*(1.-step(.35,vTint.a))*step(rp.y,1.60);
   tint=mix(tint,vec3(.05,.01,.01),teeth*step(rp.y,mix(1.538,1.5462,smoothstep(.25,.65,face.y))));
   tint*=mix(1.,mix(.10,1.,smoothstep(.10,.34,face.y+max(face.x-.1,0.)*.12)),teeth); // closed lips show no teeth
   if(teeth>.5){ // off-white, rounded back into the mouth, a hint of gaps, shaded by the lip
    float gap=abs(fract(ax/.0078)-.5)*2.;
    tint*=vec3(.80,.77,.70)*(.30+.70*exp(-pow(ax/.0185,2.)))*(1.-.30*smoothstep(.80,1.,gap))*mix(1.,.62,smoothstep(1.5485,1.5545,rp.y));
   }
   float eye=step(.1,vTint.a)*(1.-step(.25,vTint.a));
   if(eye>.5){
    // Iris 11.7 mm across, its top tucked under the lid; sclera is never white.
    vec2 q=vec2(rp.x-sign(rp.x)*.0298,rp.y-1.6208)-gaze;float d=length(q),aa=max(fwidth(d),.0002);
    float win=1.-pow((ax-.0305)/.0165,2.),ang=atan(q.y,q.x);
    float upperLid=1.6205+.0056*win-face.w*.0100*max(win,0.),lowerLid=1.6190-.0036*win+max(face.x,0.)*.0016*max(win,0.);
    vec3 sclera=mix(vec3(.60,.545,.50),vec3(.46,.29,.24),smoothstep(.0085,.0165,abs(rp.x-sign(rp.x)*.0305)));
    float fibre=.72+.28*sin(ang*23.+sin(ang*7.)*2.);
    vec3 iris=irisColor*(1.1+1.5*smoothstep(.0020,.0046,d)*fibre);
    iris*=1.-.75*smoothstep(.0046,.0058,d);iris=mix(vec3(.004),iris,smoothstep(.0021-aa,.0021+aa,d));
    tint=mix(iris,sclera,smoothstep(.0056-aa,.0062+aa,d));
    tint*=mix(.26,1.,smoothstep(-.0004,.0046,upperLid-rp.y))*mix(.55,1.,smoothstep(-.0004,.0016,rp.y-lowerLid));
    tint+=vec3(.62)*min(1.,.0000006/(aa*aa))*(1.-smoothstep(.0005,.0010+aa,length(q-vec2(-.0017,.0021)))); // fades with size, or it bleaches distant eyes
   }else if(isBody>.5&&rp.z>.13){
    // Lash line and wet rim along the lid edges, fine enough to vanish at distance.
    float win=1.-pow((ax-.0312)/.0168,2.);
    float far=fwidth(rp.y);
    float lash=(1.-smoothstep(.0004,.0014+far,abs(rp.y-(1.6204+.0032*win))))*smoothstep(-.10,.25,win);
    painted*=1.-mix(.62,.80,clamp(far*400.,0.,1.))*lash;
    float rim=(1.-smoothstep(.0003,.0011,abs(rp.y-(1.6190-.0025*win))))*smoothstep(.05,.4,win);
    painted=mix(painted,painted*vec3(.92,.66,.60),rim*.6);
   }
   diffuseColor.rgb=mix(tint,painted,isBody);
   float clothMask=max(max(max(shirt,shortMask),sockMask),cover)*isBody;
   float bare=isBody*(1.-clothMask)*(1.-shoeMask)*(1.-hairMask);
   float pixelFootprint=length(fwidth(rp))*500.;
   float detailFade=1.-smoothstep(.35,1.1,pixelFootprint);
   float thread=sin(rp.x*1250.+rp.z*340.)*sin(rp.y*1120.);
   float skinMicro=athleteNoise(rp*1500.)*1.4-.7;
   float surfaceHeight=(mix(skinMicro*.000022,thread*.00012,clothMask)*detailFade+max(shirt*smoothstep(.012,.045,shirtDistance),shortMask)*fold*.0030+relief*(1.-clothMask)*(rp.y<1.0||rp.y>1.49?1.:smoothstep(.001,.014,-shirtDistance))+pad*(1.-shortMask)*.0012*sin(lt*70.))*isBody;
 `;
 m.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,uniforms);
  shader.vertexShader='uniform vec4 face;attribute vec4 tint;attribute vec4 limb;varying vec3 vRest;varying vec4 vLimb;varying vec4 vTint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvRest=rest;vLimb=limb;vTint=tint;'+faceMotion).replace('void main() {','attribute vec3 rest;\nvoid main() {');
  shader.fragmentShader=surfaceFns+shader.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\n'+surface);
  if(real){
   shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    roughnessFactor=mix(.86,.50+.10*micro,bare);roughnessFactor=mix(roughnessFactor,.55,shoeMask*isBody);roughnessFactor=mix(roughnessFactor,.52,cover);roughnessFactor=mix(roughnessFactor,.40,bare*exp(-dot(vec2(ax*.6,rp.y-1.60),vec2(ax*.6,rp.y-1.60))/.0016)*.5);roughnessFactor=mix(mix(.16,.62,teeth),roughnessFactor,isBody);`)
   .replace('#include <opaque_fragment>',`
    // Light scattering through skin: soft warm rim that lifts edges off the floor.
    float grazing=1.-clamp(dot(normalize(vViewPosition),normal),0.,1.);
    outgoingLight+=bare*athleteSkin*vec3(.42,.17,.10)*pow(grazing,2.4)*.55;
    #include <opaque_fragment>`);
   if(detail)shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);
    float scaleRel=length(sx)/max(length(dFdx(rp)),1e-6);
    vec3 r1=cross(sy,normal),r2=cross(normal,sx);
    float det=dot(sx,r1);vec3 grad=sign(det)*(dFdx(surfaceHeight)*scaleRel*r1+dFdy(surfaceHeight)*scaleRel*r2);
    normal=normalize(max(abs(det),1e-7)*normal-grad);
   `);
  }
 };
 m.userData.face=uniforms.face.value;m.userData.gaze=uniforms.gaze.value;
 m.customProgramCacheKey=()=>'athlete-v7-'+(real?'pbr':'toon')+(detail?'-hi':'');
 return m;
}
let blankInk;
const emptyInk=()=>blankInk||=(()=>{const t=new THREE.DataTexture(new Uint8Array(4),1,1);t.needsUpdate=true;return t;})();
function hairMesh(model,bone,look,character,real,seed){
 const g=hairGeometry(look.hair,seed,!real);if(!g)return;
 const tone=new THREE.Color(HAIR_COLORS[character.number%4]).multiplyScalar(real?1.5:1.9);
 const mat=real?new THREE.MeshStandardMaterial({color:tone,vertexColors:true,roughness:.82}):new THREE.MeshToonMaterial({color:tone,vertexColors:true,gradientMap:arcadeRamp});
 const m=new THREE.Mesh(g,mat);m.castShadow=true;model.add(m);model.updateMatrixWorld(true);bone.attach(m);
}
/** @param quality 'high' | 'low': texture size and surface relief only. */
export function createAthleteRig(root,character,team,bigHeads,real=true,away=false,quality='high'){
 if(!template)return null;
 const base=template.base||=buildBase(),look=character.look||lookFor(team.id,team.players?.indexOf(character));
 const {root:model,nodes,bones,byName}=skeletonFrom(template);root.add(model);model.updateMatrixWorld(true);
 const skeleton=new THREE.Skeleton(bones,template.skin.joints.map((_,i)=>new THREE.Matrix4().fromArray(template.inverses,i*16)));
 const rest=Object.fromEntries(bones.map(b=>[b.name,b.quaternion.clone()]));
 const seed=[...team.id+character.name].reduce((h,c)=>Math.imul(h^c.charCodeAt(0),16777619)>>>0,2166136261);
 const faceWeights=[0,1,2].map(i=>i===seed%3?.55+(seed%13)/52:.06+((seed>>>(i*7))&7)/70);
 const shape=sculpt(base,base.joints,look,{arcade:!real,faceWeights}),g=new THREE.BufferGeometry(),hi=quality==='high';
 g.setAttribute('position',new THREE.BufferAttribute(shape.position,3));g.setAttribute('normal',new THREE.BufferAttribute(shape.normal,3));
 g.setAttribute('rest',base.shared.rest||=new THREE.BufferAttribute(base.position,3));
 for(const k of ['skinIndex','skinWeight','tint','limb'])g.setAttribute(k,base.shared[k]);g.setIndex(base.shared.index);
 const atlas=uniformAtlas(character,team,away,real),mask=headMask(look,seed,hi?512:256),ink=inkSheet(look.ink,seed,hi?512:256),sheet=faceSheet(look,seed,hi?512:256);
 const material=athleteMaterial(character,team,real,away,atlas,mask,ink||emptyInk(),look,hi,sheet);
 const mesh=new THREE.SkinnedMesh(g,material);mesh.name='athlete';mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false;
 nodes[template.doc.nodes.findIndex(n=>n.mesh!==undefined)].add(mesh);mesh.bind(skeleton,new THREE.Matrix4());
 root.updateMatrixWorld(true);hairMesh(model,byName.head,look,character,real,seed);
 // Long-limbed athletic proportions: rig lengths change, the skin follows.
 const before=byName.calf_l.position.length()+byName.foot_l.position.length();
 for(const k of ['l','r']){
  byName['calf_'+k].position.multiplyScalar(LEG);byName['foot_'+k].position.multiplyScalar(LEG);
  byName['lowerarm_'+k].position.multiplyScalar(ARM);byName['hand_'+k].position.multiplyScalar(ARM);
  byName['upperarm_'+k].position.multiplyScalar(real?1.02+look.mus*.07+look.bulk*.03:1.12+look.mus*.08);
 }
 const lift=before*(LEG-1);byName.pelvis.position.y+=0;byName.pelvis.position.z+=lift; // rig root is Z-up
 const headScale=bigHeads?1.50:real?.97:1.12;byName.head.scale.multiplyScalar(headScale);
 // Realistic players are true to the court's scale. Arcade stays larger than life.
 const height=playerHeight(look),scale=real?height/(CROWN+lift):1.02+(look.h-74)*.011;
 model.scale.set(scale*(real?1:1.10),scale,scale*(real?1:1.08));
 return {model,bones:byName,rest,skeleton,ownedMaterials:[material],textures:[atlas,mask,sheet,...(ink?[ink]:[])],geometry:g,look,face:material.userData.face,gaze:material.userData.gaze,scale,height:real?height:scale*(CROWN+lift),real,courtRoot:root.parent?.parent,action:null,phase:0,lastClock:0};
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
export function disposeAthleteRig(v){
 v.skeleton.dispose();for(const t of v.textures)t.dispose();for(const m of v.ownedMaterials)m.dispose();
 // Shared skinning attributes belong to every athlete, so only drop references.
 for(const k of ['skinIndex','skinWeight','tint','limb','rest'])v.geometry.deleteAttribute(k);v.geometry.setIndex(null);v.geometry.dispose();
 v.model.traverse(o=>{if(o.isMesh&&!o.isSkinnedMesh){o.geometry?.dispose();o.material?.dispose();}});v.model.parent?.remove(v.model);
}
