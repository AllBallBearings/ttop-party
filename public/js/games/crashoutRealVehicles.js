import * as THREE from '../../vendor/three/three.module.js';

// Dedicated physically lit, authored-component asset path. Keep raw immutable asset
// data cached per model; a mesh owns all its GPU attributes and uniforms. It can be
// disposed through the existing Crashout scene traversal without touching another car.
const dataCache = new Map();
const SURFACES = [
 // tint, metallic, rough, clearcoat, emission
 [null,.46,.27,.92,0],[null,.31,.34,.65,0],[0x202023,.05,.51,.24,0],
 [0xd4d9db,.58,.31,.6,0],[0xb49c58,.77,.33,.44,0],
 [0x556d78,.30,.105,.9,0],[0x191d20,.04,.46,.15,0],
 [0x333638,.4,.77,0,0],[0x25282b,.04,.8,0,0],[0xc1c9ce,.97,.16,.35,0],
 [0x787d80,.72,.37,.17,0],[0xf2f5ee,.13,.19,.8,.32],
 [0xa9120b,.14,.21,.8,.23],[0xd57119,.13,.21,.75,.17],[0xe4e4d8,.04,.38,.25,0],
 [0x1e1f20,.015,.85,0,0],[0x2a2b2c,.02,.78,0,0],[0x101112,.01,.92,0,0],
 [0x7c7d7b,.83,.43,0,0],[0xbbbcc0,.89,.21,.27,0],
 [0x35373b,.52,.38,.08,0],[0xb32916,.49,.35,.25,0],
 [0x8e9190,.75,.38,0,0],[0x121415,.13,.6,0,0],[0xf2a8a1,.06,.17,.75,.14],
 [0x25292a,.02,.68,0,0],
];
const white = new THREE.Color(), dark = new THREE.Color();
const half = (spec) => new THREE.Vector2(spec.width*.5,spec.length*.5);

export function decodeRealVehicle(data) {
 const v=new DataView(data);
 if(v.byteLength<16||v.getUint32(0,true)!==0x31564352)throw new Error('Invalid RCV1 asset');
 const count=v.getUint32(4,true), indexCount=v.getUint32(8,true), parts=v.getUint32(12,true);
 const vertexOffset=16+parts*7,indexOffset=vertexOffset+count*11;
 if(!count||count>=65536||!parts||parts>=256||indexCount%3||v.byteLength!==indexOffset+indexCount*2)throw new Error('Invalid RCV1 dimensions');
 const components=[];
 for(let i=0;i<parts;i++){
  const o=16+i*7;components.push([v.getInt16(o+1,true)/1000,v.getInt16(o+3,true)/1000,v.getInt16(o+5,true)/1000,v.getUint8(o)]);
 }
 const positions=new Float32Array(count*3),normals=new Float32Array(count*3),roles=new Uint8Array(count),part=new Float32Array(count*4),indices=new Uint16Array(indexCount);
 for(let i=0;i<count;i++){
  const o=vertexOffset+i*11;
  for(let j=0;j<3;j++){positions[i*3+j]=v.getInt16(o+j*2,true)/1000;normals[i*3+j]=v.getInt8(o+6+j)/127;}
  const role=v.getUint8(o+9), p=v.getUint8(o+10);
  if(role>=SURFACES.length||p>=parts)throw new Error('Invalid RCV1 component');
  roles[i]=role;part.set(components[p],i*4);
 }
 for(let i=0;i<indexCount;i++){const id=v.getUint16(indexOffset+i*2,true);if(id>=count)throw new Error('Invalid RCV1 index');indices[i]=id;}
 return {positions,normals,roles,part,indices,components};
}

async function loadAsset(model){
 if(!dataCache.has(model)){
  const url=new URL('../../assets/crashout-real/'+model+'.rcv.gz',import.meta.url);
  dataCache.set(model,fetch(url).then(async r=>{
   if(!r.ok)throw new Error('Could not load '+url);
   const bytes=await r.arrayBuffer();
   // Content-Encoding on some hosts may have already decoded the file.
   if(new DataView(bytes).getUint32(0,true)===0x31564352)return decodeRealVehicle(bytes);
   const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
   return decodeRealVehicle(await new Response(stream).arrayBuffer());
  }).catch(e=>{dataCache.delete(model);throw e;}));
 }
 return dataCache.get(model);
}

const transformGLSL=`
attribute vec4 crPart;
attribute vec4 crFinish;
attribute float crRole;
uniform vec2 crHalf;
uniform float crDamage,crDent,crSpin,crSteer;
varying vec4 vCrFinish;
varying float vCrRole;
varying vec3 vCrRest;
varying float vCrHit;
float crSat(float v){return clamp(v,0.,1.);}
vec3 crRotX(vec3 v,float a){float c=cos(a),s=sin(a);return vec3(v.x,c*v.y-s*v.z,s*v.y+c*v.z);}
vec3 crRotY(vec3 v,float a){float c=cos(a),s=sin(a);return vec3(c*v.x+s*v.z,v.y,-s*v.x+c*v.z);}
vec3 crRotZ(vec3 v,float a){float c=cos(a),s=sin(a);return vec3(c*v.x-s*v.y,s*v.x+c*v.y,v.z);}
vec2 crAxis(){return vec2(sin(crDent),-cos(crDent));}
float crHit(vec3 p){return smoothstep(-.12,1.,dot(p.xz/crHalf,crAxis()))*crDamage;}
vec3 crWheelRotate(vec3 p,float kind){
 if(kind<15.5)return p;
 if(kind<23.5)p=crRotX(p,crSpin);
 // The foremost wheels and their fixed calipers steer; rear wheels roll only.
 if(kind<17.5||kind>23.5&&kind<25.5)p=crRotY(p,crSteer*.55);
 return p;
}
vec3 crBend(vec3 p){
 vec3 pivot=crPart.xyz;
 float kind=crPart.w;
 vec3 q=p;
 if(kind>15.5){
  vec3 local=p-pivot;vec2 axis=crAxis();
  local=crWheelRotate(local,kind);
  float w=crHit(pivot);
  float broken=smoothstep(.58,.96,w);
  // Buckled suspension tilts the hub, then turns the assembly outward after the
  // crushed wheel arch opens. Same result for all replay seek directions.
  local=crRotZ(local,sign(pivot.x)*broken*.52);
  local=crRotY(local,sign(pivot.x)*broken*.44);
  q=pivot+local;
  q.x+=sign(pivot.x)*(.18*broken);
  q.y-=.10*broken;
  q.z-=axis.y*.19*w;
  q.y=max(.015,q.y);
  return q;
 }
 if(crDamage<.001)return q;
 vec2 axis=crAxis(),crossAxis=vec2(-axis.y,axis.x);
 float impact=dot(p.xz/crHalf,axis);
 float strain=crHit(p),steel=(1.-smoothstep(.15,.85,p.y))*.55+.45;
 // Compress the struck end or side into alternating diagonal folds, rather than
 // uniformly miniaturizing the object. The unstruck end stays in place.
 float ridge=sin(p.y*13.+dot(p.xz,crossAxis)*7.+impact*8.);
 float crease=sin(p.y*21.-p.z*11.+p.x*8.);
 float fold=strain*(.47+.075*ridge+.038*crease)*steel;
 q.xz-=axis*crHalf*fold;
 q.xz+=crossAxis*strain*(.036*ridge+.019*crease);
 q.y+=strain*(.042*ridge-.047*crease+.09*steel);
 // Recovered source panel islands are independently hinged and can tear free.
 float ph=crHit(pivot);
 if(kind>.5&&kind<2.5)ph=max(ph,crHit(vec3(0.,pivot.y,(kind<1.5?-1.:1.)*crHalf.y*.83)));
 float hinge=smoothstep(.28,.72,ph),tear=smoothstep(.66,.98,ph);
 if(kind>.5&&kind<2.5){
  q=pivot+crRotX(q-pivot,(kind<1.5?1.:-1.)*hinge*1.04);
  q.y+=tear*.21;q.z+=(kind<1.5?-1.:1.)*tear*.43;
 }else if(kind>2.5&&kind<4.5){
  q=pivot+crRotX(q-pivot,(kind<3.5?1.:-1.)*hinge*.65);
  q.xz+=axis*tear*.73+crossAxis*tear*.23;q.y-=tear*.32;
 }else if(kind>4.5&&kind<6.5){
  q=pivot+crRotY(q-pivot,sign(pivot.x)*hinge*1.15);
  q.x+=sign(pivot.x)*tear*.48;q.y-=tear*.21;
 }else if(kind>6.5&&kind<8.5){
  q=pivot+crRotZ(q-pivot,sign(pivot.x)*hinge*.39);
  q.x+=sign(pivot.x)*tear*.29;
 }
 return vec3(q.x,max(.035,q.y),q.z);
}
vec3 crNormal(vec3 n){
 if(crDamage<.001)return normalize(crWheelRotate(n,crPart.w));
 // Finite differences of the same deformation used for position recompute
 // lighting normals on buckled panels and wheel assemblies, even mid-replay.
 vec3 u=normalize(cross(n,abs(n.y)>.87?vec3(1.,0.,0.):vec3(0.,1.,0.)));
 vec3 v=cross(n,u),p=crBend(position);
 vec3 t=crBend(position+.007*u)-p,b=crBend(position+.007*v)-p;
 vec3 N=cross(t,b);
 return dot(N,N)>1e-12?normalize(N):normalize(crWheelRotate(n,crPart.w));
}
`;
const fragmentGLSL=`
varying vec4 vCrFinish;
varying float vCrRole;
varying vec3 vCrRest;
varying float vCrHit;
uniform float crDamage;
float crHash(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
float crLine(vec3 p){vec3 q=abs(fract(p)-.5);return min(min(q.x,q.y),q.z);}
`;
function materialFor(uniforms,glass=false){
 const mat=new THREE.MeshPhysicalMaterial({
  vertexColors:true,roughness:.35,metalness:.45,clearcoat:1,clearcoatRoughness:.17,
  envMapIntensity:1.15,specularIntensity:1.0,side:THREE.DoubleSide,transparent:glass,opacity:glass?.63:1,depthWrite:!glass,
 });
 mat.forceSinglePass=glass;
 mat.customProgramCacheKey=()=> 'Crashout-real-vehicle-RCV1-3';
 mat.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,uniforms);
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\n'+transformGLSL)
   .replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\nobjectNormal=crNormal(objectNormal);')
   .replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed=crBend(position);vCrRest=position;vCrFinish=crFinish;vCrRole=crRole;vCrHit=crHit(position);');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\n'+fragmentGLSL)
   .replace('#include <color_fragment>',`#include <color_fragment>
    float hit=vCrHit;
    float sweep=sin(vCrRest.y*38.+vCrRest.x*8.+sin(vCrRest.z*15.)*1.7);
    float brokenCoat=sin(vCrRest.x*21.-vCrRest.z*15.+sin(vCrRest.y*19.)*1.45)+.42*sin(vCrRest.z*37.+vCrRest.y*31.);
    float metalChip=smoothstep(.4,.89,hit)*(smoothstep(.48,.82,brokenCoat)*.85+smoothstep(.87,1.,sweep)*.15);
    float paint=1.-step(1.6,vCrRole),glass=(1.-step(.49,abs(vCrRole-5.)));
    hit=max(hit,glass*max(0.,crDamage-.42)*.79);
    float grime=.5+.5*sin(vCrRest.y*9.+vCrRest.z*13.+sin(vCrRest.x*21.));
    diffuseColor.rgb*=1.-crDamage*.06-hit*(.17+.18*grime);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.12,.117,.10),metalChip*paint*.84);
    // Fine crack network appears across the actual damaged window surface, not
    // a screen decal. At high crush the glazing frosts into shattered safety glass.
    if(glass>.5&&hit>.15){
      vec3 g=vCrRest*vec3(13.,22.,16.);
      float fissure=crLine(vec3(g.x+g.z*.41+sin(g.y*2.)*.15,g.y-g.x*.5+sin(g.z*2.)*.17,g.z+g.y*.62+sin(g.x)*.22));
      float line=(1.-smoothstep(.012,.047,fissure))*smoothstep(.16,.48,hit);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.30,.36,.39),line*.48+smoothstep(.75,.97,hit)*.56);
      diffuseColor.a=mix(diffuseColor.a,.94,smoothstep(.16,.75,hit));
    }
    // Fresnel-lit lens material with fine molded prism ribbing and darker unlit cells.
    float lens=step(10.5,vCrRole)*(1.-step(13.5,vCrRole));
    if(lens>.5){
      float rib=.8+.2*cos(vCrRest.x*160.)*cos(vCrRest.y*147.);
      diffuseColor.rgb*=rib;
    }
    totalEmissiveRadiance += diffuseColor.rgb*vCrFinish.w*(1.-smoothstep(.30,.72,hit));`)
   .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=clamp(vCrFinish.y+hit*.49,.08,1.);')
   .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor=mix(vCrFinish.x,.57,metalChip*paint);')
   .replace('#include <lights_physical_fragment>','#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat*=vCrFinish.z*(1.-hit*.82);\n#endif');
 };
 return mat;
}

export function makeRealVehicleFromData(spec,paint,data){
 const {positions,normals,roles,part,indices}=data;
 const count=roles.length,colors=new Float32Array(count*3),finish=new Float32Array(count*4);
 for(let i=0;i<count;i++){
  const r=roles[i], [tint,metal,rough,coat,glow]=SURFACES[r];
  white.setHex(tint??paint);
  // Paint has tiny component-to-component shade differences and near-road grime.
  if(tint==null){
   const pivot=part[i*4], end=part[i*4+2], y=positions[i*3+1];
   white.multiplyScalar((.96+.035*Math.sin(pivot*23+end*11))*(.88+.12*THREE.MathUtils.smoothstep(y,.16,.65)));
  }
  // Broad neutral tones retain controlled reflections from venue HDR/scene lights.
  if(r===5&&spec.model==='Bus')white.lerp(dark.setHex(0x27343a),.32);
  white.toArray(colors,i*3);
  finish.set([metal,rough,coat,glow],i*4);
 }
 const uniforms={
  crHalf:{value:half(spec)},crDamage:{value:0},crDent:{value:0},
  crSpin:{value:0},crSteer:{value:0},
 };
 const root=new THREE.Group();root.name='Realistic '+spec.model;
 // Transparent glazing is a second draw over the real source cabin interior.
 // Everything opaque, including separate body components, shares one draw.
 for(const glass of [false,true]){
  const geometry=new THREE.BufferGeometry();
  const selected=[], remap=new Map(), index=[];
  for(let n=0;n<indices.length;n+=3){
   const a=indices[n],b=indices[n+1],c=indices[n+2];
   if((roles[a]===5&&roles[b]===5&&roles[c]===5)!==glass)continue;
   for(const id of [a,b,c]){
    if(!remap.has(id)){remap.set(id,selected.length);selected.push(id);}
    index.push(remap.get(id));
   }
  }
  if(!index.length)continue;
  function attribute(name,source,size){
   const out=new Float32Array(selected.length*size);
   selected.forEach((id,i)=>{for(let k=0;k<size;k++)out[i*size+k]=source[id*size+k];});
   geometry.setAttribute(name,new THREE.BufferAttribute(out,size));
  }
  attribute('position',positions,3);attribute('normal',normals,3);attribute('color',colors,3);
  attribute('crRole',roles,1);attribute('crPart',part,4);attribute('crFinish',finish,4);
  geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(index),1));
  geometry.computeBoundingSphere();geometry.boundingSphere.radius+=1.35;
  const mesh=new THREE.Mesh(geometry,materialFor(uniforms,glass));
  mesh.name=glass?'Tinted safety glazing':'PBR authored panels and running gear';mesh.receiveShadow=true;root.add(mesh);
 }
 const axle=data.components.find(c=>c[3]===16);
 root.userData.realVehicle={uniforms,mesh:root.children[0],radius:axle?.[1]??.345};
 return root;
}
export async function makeRealVehicle(spec,paint){
 return makeRealVehicleFromData(spec,paint,await loadAsset(spec.model));
}
export function updateRealVehicleDamage(mesh,damage,dent,{speed=0,dt=0,steer=0}={}){
 const data=mesh?.userData?.realVehicle;
 if(!data)return;
 const u=data.uniforms;
 u.crDamage.value=THREE.MathUtils.clamp(Number.isFinite(damage)?damage:0,0,1);
 u.crDent.value=Number.isFinite(dent)?dent:0;
 if(Number.isFinite(speed)&&Number.isFinite(dt))u.crSpin.value=(u.crSpin.value+speed*Math.min(.05,Math.max(0,dt))/data.radius)%(Math.PI*2);
 u.crSteer.value=THREE.MathUtils.lerp(u.crSteer.value,THREE.MathUtils.clamp(Number.isFinite(steer)?steer:0,-1,1),.19)*(1-u.crDamage.value*.25);
}
