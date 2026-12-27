import {CrowdDirector,PORTRAIT_TONES} from './basketballCrowd.js';
import * as THREE from '../../vendor/three/three.module.js';
import { buildHoop, makeArenaReflection } from './basketballArenaArt.js';
import { paintFloor } from './basketballFloor.js';

// Deliberate 1990s arcade environment art. It does not reuse the realistic
// arena layout, court material, signs, or lighting. All geometry is 3D and
// stays aligned to the shared tabletop/engine coordinates.
const PI=Math.PI;
const palettes={
 toros:{wood:'#c47228',paint:'#20379d',edge:'#162058',trim:'#fff4aa',hot:'#ed313b',city:'CHICAGO',room:'METRO DOME'},
 quasars:{wood:'#d38130',paint:'#183f9e',edge:'#242064',trim:'#ffdc51',hot:'#f76229',city:'HOUSTON',room:'ORBIT DOME'},
 spectres:{wood:'#b56a26',paint:'#136e49',edge:'#102744',trim:'#ffe36d',hot:'#fedc51',city:'SEATTLE',room:'EMERALD COURT'},
 waves:{wood:'#db8a31',paint:'#652bad',edge:'#291755',trim:'#ffdc6c',hot:'#f3af35',city:'LOS ANGELES',room:'SUNSET DOME'},
};
const palette=id=>palettes[id]||palettes.toros;
function rng(seed){return ()=>((seed=(seed*16807)%2147483647)/2147483647);}
function tex(w,h,paint){
 const cvs=document.createElement('canvas');cvs.width=w;cvs.height=h;const c=cvs.getContext('2d');c.imageSmoothingEnabled=false;paint(c,w,h);
 const t=new THREE.CanvasTexture(cvs);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t; // The retro pass pixelates; textures stay filtered to avoid shimmer.
}
function mesh(parent,geom,mat,x=0,y=0,z=0){
 const o=new THREE.Mesh(geom,mat);o.position.set(x,y,z);parent.add(o);o.receiveShadow=true;return o;
}
const flatMat=color=>new THREE.MeshBasicMaterial({color});
const lightMat=color=>new THREE.MeshLambertMaterial({color});
function box(parent,mat,x,y,z,w,h,d){return mesh(parent,new THREE.BoxGeometry(w,h,d),mat,x,y,z);}
function panel(parent,map,x,y,z,w,h,yaw){
 const o=mesh(parent,new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map,side:THREE.DoubleSide}),x,y,z);o.rotation.y=yaw;return o;
}
function word(c,str,x,y,size,color,outline='#111335'){
 c.font='900 '+size+'px Impact, sans-serif';c.textAlign='center';c.textBaseline='middle';c.lineWidth=Math.max(1,size*.08);c.strokeStyle=outline;c.strokeText(str,x,y);c.fillStyle=color;c.fillText(str,x,y);
}
function signMap(title,p,index=0){
 return tex(192,36,(c,W,H)=>{
  const g=c.createLinearGradient(0,0,W,H);g.addColorStop(0,index%2?'#a5246c':'#1a2aa6');g.addColorStop(1,index%2?'#431b9c':'#06629c');
  c.fillStyle=g;c.fillRect(0,0,W,H);c.fillStyle=p.trim;c.fillRect(0,1,W,2);c.fillRect(0,H-3,W,2);
  for(let x=1;x<W;x+=6){c.fillStyle='rgba(0,0,0,.1)';c.fillRect(x,0,1,H);}
  word(c,title,W/2,H/2,19,'#fff0a2','#110d3b');
 });
}
function crowd(parent,w,d,p,upper=false,E=0,director){
 const people=[],fans=Array.from({length:8},()=>[]);
 const seed=rng(4341+Number(upper)*19), chairs=[],faces=Array.from({length:8},()=>[]);
 const stage=lightMat('#151634'),seat=flatMat('#282064'),rail=flatMat('#4b3789');
 const add=(x,y,z,a)=>{chairs.push([x,y,z,a]);const kind=Math.floor(seed()*8),r=seed();fans[kind].push([x,y,z,r]);people.push({x:x+Math.sin(a)*.08,y:y+.10,z:z+Math.cos(a)*.08,a,seed:r,shirt:PORTRAIT_TONES[kind][0],skin:PORTRAIT_TONES[kind][1]});faces[kind].push([x+Math.sin(a)*.18,y+.40+seed()*.035,z+Math.cos(a)*.18,a,seed()*.12]);};
 for(const side of [-1,1]){
   if(!upper||side===-1)for(let row=upper?3:0;row<(upper?8:3);row++){
    const y=.05+row*.31,x=side*(w/2+1.34+row*.41),a=side<0?PI/2:-PI/2;
    box(parent,stage,x,y-.11,0,.43,.24,d+1.86+2*E);
    for(let z=-d/2+.1;z<d/2;z+=.35){if(Math.abs(z)<.45||Math.abs(z-4.5)<.30||Math.abs(z+4.5)<.30)continue;add(x,y,z,a);}
    box(parent,rail,x,y+.02,0,.40,.02,d+1.86+2*E);
   }
   for(let row=upper?3:0;row<(upper?7:3);row++){
    const y=.05+row*.31,z=side*(d/2+E+1.05+row*.41),a=side<0?0:PI;
    box(parent,stage,0,y-.11,z,w+1.9,.24,.43);
    for(let x=-w/2+.04;x<w/2;x+=.35){if((!upper&&Math.abs(x)<1.15)||Math.abs(x-4)<.32||Math.abs(x+4)<.32)continue;add(x,y,z,a);}
   }
 }
 const obj=new THREE.Object3D(),seatObj=new THREE.InstancedMesh(new THREE.BoxGeometry(.29,.37,.21),seat,chairs.length);
 chairs.forEach(([x,y,z,a],i)=>{obj.position.set(x-Math.sin(a)*.05,y+.16,z-Math.cos(a)*.05);obj.rotation.set(0,a,0);obj.scale.setScalar(1);obj.updateMatrix();seatObj.setMatrixAt(i,obj.matrix);});
 parent.add(seatObj);director.addArms(parent,people,p.trim,true);
 // Digitized crowd cards: original portrait atlas sampled deliberately at the
 // low pixel grid. They are actual scene geometry, not a fixed screen layer.
 // A darker back surface ensures stable all-around AR spectator silhouettes.
 const loader=new THREE.TextureLoader(),atlas=loader.load(new URL('../../assets/tabletop-basketball/arena-spectators.webp',import.meta.url).href,()=>{
  if(!parent.parent){atlas.dispose();return;}
  atlas.colorSpace=THREE.SRGBColorSpace;atlas.magFilter=THREE.NearestFilter;atlas.minFilter=THREE.NearestMipmapNearestFilter;
  faces.forEach((data,index)=>{
   const map=atlas.clone();map.repeat.set(.125,1);map.offset.set(index*.125,0);map.needsUpdate=true;
   const m=director.animate(new THREE.MeshBasicMaterial({map,color:0xa9a5ce,alphaTest:.38,side:THREE.FrontSide}));
   const geometry=new THREE.PlaneGeometry(.38,.80,1,5),inst=new THREE.InstancedMesh(geometry,m,data.length);
   data.forEach(([x,y,z,a,v],i)=>{obj.position.set(x,y,z);obj.rotation.set(0,a,0);obj.scale.set(1,1+v,1);obj.updateMatrix();inst.setMatrixAt(i,obj.matrix);});
   inst.castShadow=false;CrowdDirector.seat(inst,fans[index]);parent.add(inst);
   const rear=new THREE.InstancedMesh(geometry,director.animate(new THREE.MeshBasicMaterial({map,color:0x27213e,alphaTest:.38,side:THREE.BackSide})),data.length);rear.instanceMatrix.copy(inst.instanceMatrix);rear.frustumCulled=false;parent.add(rear);
  });
  atlas.dispose();
 },undefined,()=>atlas.dispose());
 if(upper){
  box(parent,flatMat('#08071c'),-w/2-4.48,2.0,0,.3,4.35,d+2.4+2*E);
  const map=signMap(p.room,p);
  panel(parent,map,-w/2-4.30,3.0,0,d+1.2,.62,PI/2);
  for(const side of [-1,1]){box(parent,flatMat('#08071c'),0,1.77,side*(d/2+E+4.14),w+5.3,3.7,.25);panel(parent,map,0,2.84,side*(d/2+E+3.99),w+2.3,.55,side<0?0:PI);}
 }
}
export function buildArcadeArena(parent,config){
 const court=config.court,{width:w,depth:d}=court,E=court.apronEnd-.70,team=config.teams[0],p=palette(team.id),reflection=makeArenaReflection(true);
 const floor=paintFloor({court,teams:config.teams,style:'arcade',wood:[214,132,52],line:'#fffbe8',apron:p.edge,keyline:p.trim,lane:s=>palette(config.teams[s===1?0:1].id).paint,venue:p.room,font:'900 $px Impact,"Arial Black",sans-serif'}),base=flatMat(p.edge),band=flatMat('#100e2c'),trim=flatMat(p.trim);
 box(parent,base,0,-.12,0,w+2.42,.23,d+2.34+2*E);
 box(parent,band,0,-.293,0,w+2.75,.12,d+2.63+2*E);
 const surface=mesh(parent,new THREE.PlaneGeometry(floor.userData.width,floor.userData.depth),new THREE.MeshPhongMaterial({map:floor,color:0xffffff,specular:0x6b5a48,shininess:70}),0,.004,0);surface.rotation.x=-PI/2;
 for(const side of [-1,1]){
  box(parent,trim,side*(w/2+1.17),-.02,0,.055,.055,d+2.22+2*E);
  box(parent,trim,0,-.02,side*(d/2+E+1.12),w+2.3,.055,.055);
 }
 const signs=[signMap('FULL COURT',p,0),signMap('TURBO  JAM',p,1),signMap(p.room,p,0)];
 for(const s of [-1,1]){
  for(const z of [-d*.30,0,d*.30]){
   box(parent,base,s*(w/2+1.02),.28,z,.18,.51,d*.29);
   panel(parent,signs[z===0?1:0],s*(w/2+.92),.28,z,d*.28,.44,s<0?PI/2:-PI/2);
  }
  box(parent,base,0,.31,s*(d/2+E+.74),w-.9,.53,.16);
  panel(parent,signs[2],0,.30,s*(d/2+E+.645),w-1.1,.45,s===1?PI:0);
 }
 const director=new CrowdDirector(false);crowd(parent,w,d,p,false,E,director);
 const grandstand=new THREE.Group();grandstand.visible=false;parent.add(grandstand);crowd(grandstand,w,d,p,true,E,director);
 const clocks=[-1,1].map(s=>buildHoop(parent,s,court,team,false,reflection));
 return {floor,surface,reflection,clocks,grandstand,crowd:director};
}
