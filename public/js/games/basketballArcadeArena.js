import * as THREE from '../../vendor/three/three.module.js';
import { buildHoop, makeArenaReflection } from './basketballArenaArt.js';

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
 const t=new THREE.CanvasTexture(cvs);t.colorSpace=THREE.SRGBColorSpace;t.magFilter=THREE.NearestFilter;t.minFilter=THREE.NearestMipmapNearestFilter;return t;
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
function mapCourt(config,p){
 const {width:w,depth:d,hoopZ,three}=config.court;
 return tex(480,760,(c,W,H)=>{
  const rand=rng(7795);
  c.fillStyle=p.wood;c.fillRect(0,0,W,H);
  const slit=5,colors=['#cf8131','#c26d25','#d58a36','#b96124','#c97a2d','#df953c'];
  for(let y=0;y<H;y+=slit)for(let x=-rand()*62;x<W;){
    const span=30+Math.floor(rand()*75);c.fillStyle=colors[Math.floor(rand()*colors.length)];c.fillRect(x,y,span,slit-1);
    c.fillStyle='rgba(255,221,132,.16)';c.fillRect(x,y,span,1);c.fillStyle='rgba(72,31,19,.23)';c.fillRect(x+span-1,y,1,slit);x+=span;
  }
  const sx=W/w,sz=H/d,X=x=>(x+w/2)*sx,Z=z=>(z+d/2)*sz;const line='#fffae2';
  c.fillStyle=p.edge;c.fillRect(0,0,W,21);c.fillRect(0,H-21,W,21);c.fillRect(0,0,8,H);c.fillRect(W-8,0,8,H);
  c.strokeStyle=line;c.lineWidth=2.5;c.strokeRect(8,21,W-16,H-42);
  c.beginPath();c.moveTo(8,H/2);c.lineTo(W-8,H/2);c.stroke();
  c.beginPath();c.ellipse(W/2,H/2,sx*1.45,sz*1.45,0,0,PI*2);c.stroke();
  for(const side of [-1,1]){
   const team=config.teams[side===1?0:1],t=palette(team.id),ft=side*(hoopZ-3.1),base=side*d/2,lo=Math.min(Z(base-side*.51),Z(ft)),high=Math.max(Z(base-side*.51),Z(ft));
   c.fillStyle=t.paint;c.fillRect(X(-1.8),lo,sx*3.6,high-lo);c.strokeRect(X(-1.8),lo,sx*3.6,high-lo);
   c.beginPath();c.ellipse(X(0),Z(ft),sx*1.2,sz*1.2,0,0,PI*2);c.stroke();
   c.beginPath();c.ellipse(X(0),Z(side*hoopZ),sx*three,sz*three,0,side===1?PI:0,side===1?PI*2:PI);c.stroke();
   for(const xx of [-three,three]){c.beginPath();c.moveTo(X(xx),Z(side*hoopZ));c.lineTo(X(xx),Z(base-side*.51));c.stroke();}
   c.save();c.translate(W/2,side>0?H-11:11);if(side>0)c.rotate(PI);word(c,t.city+' '+team.name.toUpperCase(),0,0,15,'#ffefd0','#15143c');c.restore();
  }
  // Original club crest: chrome shield and a big league monogram with motion lines.
  c.save();c.translate(W/2,H/2);
  c.fillStyle=p.edge;c.beginPath();c.moveTo(-60,-37);c.lineTo(60,-37);c.lineTo(73,4);c.lineTo(55,38);c.lineTo(0,54);c.lineTo(-55,38);c.lineTo(-73,4);c.closePath();c.fill();
  c.strokeStyle=p.trim;c.lineWidth=4;c.stroke();
  c.fillStyle=p.hot;c.fillRect(-63,-15,126,26);word(c,'TBL',0,0,40,'#fff6c4','#14173f');
  word(c,'BASKETBALL',0,30,10,'#e5e9ff','#171635');c.restore();
 });
}
function signMap(title,p,index=0){
 return tex(192,36,(c,W,H)=>{
  const g=c.createLinearGradient(0,0,W,H);g.addColorStop(0,index%2?'#a5246c':'#1a2aa6');g.addColorStop(1,index%2?'#431b9c':'#06629c');
  c.fillStyle=g;c.fillRect(0,0,W,H);c.fillStyle=p.trim;c.fillRect(0,1,W,2);c.fillRect(0,H-3,W,2);
  for(let x=1;x<W;x+=6){c.fillStyle='rgba(0,0,0,.1)';c.fillRect(x,0,1,H);}
  word(c,title,W/2,H/2,19,'#fff0a2','#110d3b');
 });
}
function crowd(parent,w,d,p,upper=false){
 const seed=rng(4341+Number(upper)*19), chairs=[],faces=Array.from({length:8},()=>[]);
 const stage=lightMat('#151634'),seat=flatMat('#282064'),rail=flatMat('#4b3789');
 const add=(x,y,z,a)=>{chairs.push([x,y,z,a]);faces[Math.floor(seed()*8)].push([x+Math.sin(a)*.18,y+.40+seed()*.035,z+Math.cos(a)*.18,a,seed()*.12]);};
 for(const side of [-1,1]){
   if(!upper||side===-1)for(let row=upper?3:0;row<(upper?8:3);row++){
    const y=.05+row*.31,x=side*(w/2+1.12+row*.41),a=side<0?PI/2:-PI/2;
    box(parent,stage,x,y-.11,0,.43,.24,d+1.86);
    for(let z=-d/2+.1;z<d/2;z+=.35){if(Math.abs(z)<.45||Math.abs(z-4.5)<.30||Math.abs(z+4.5)<.30)continue;add(x,y,z,a);}
    box(parent,rail,x,y+.02,0,.40,.02,d+1.86);
   }
   for(let row=upper?3:0;row<(upper?7:3);row++){
    const y=.05+row*.31,z=side*(d/2+1.05+row*.41),a=side<0?0:PI;
    box(parent,stage,0,y-.11,z,w+1.9,.24,.43);
    for(let x=-w/2+.04;x<w/2;x+=.35){if((!upper&&Math.abs(x)<1.15)||Math.abs(x-4)<.32||Math.abs(x+4)<.32)continue;add(x,y,z,a);}
   }
 }
 const obj=new THREE.Object3D(),seatObj=new THREE.InstancedMesh(new THREE.BoxGeometry(.29,.37,.21),seat,chairs.length);
 chairs.forEach(([x,y,z,a],i)=>{obj.position.set(x-Math.sin(a)*.05,y+.16,z-Math.cos(a)*.05);obj.rotation.set(0,a,0);obj.scale.setScalar(1);obj.updateMatrix();seatObj.setMatrixAt(i,obj.matrix);});
 parent.add(seatObj);
 // Digitized crowd cards: original portrait atlas sampled deliberately at the
 // low pixel grid. They are actual scene geometry, not a fixed screen layer.
 // A darker back surface ensures stable all-around AR spectator silhouettes.
 const loader=new THREE.TextureLoader(),atlas=loader.load(new URL('../../assets/tabletop-basketball/arena-spectators.webp',import.meta.url).href,()=>{
  if(!parent.parent){atlas.dispose();return;}
  atlas.colorSpace=THREE.SRGBColorSpace;atlas.magFilter=THREE.NearestFilter;atlas.minFilter=THREE.NearestMipmapNearestFilter;
  faces.forEach((data,index)=>{
   const map=atlas.clone();map.repeat.set(.125,1);map.offset.set(index*.125,0);map.needsUpdate=true;
   const m=new THREE.MeshBasicMaterial({map,color:0xa9a5ce,alphaTest:.38,side:THREE.FrontSide});
   const geometry=new THREE.PlaneGeometry(.38,.80),inst=new THREE.InstancedMesh(geometry,m,data.length);
   data.forEach(([x,y,z,a,v],i)=>{obj.position.set(x,y,z);obj.rotation.set(0,a,0);obj.scale.set(1,1+v,1);obj.updateMatrix();inst.setMatrixAt(i,obj.matrix);});
   inst.castShadow=false;parent.add(inst);
   const rear=new THREE.InstancedMesh(geometry,new THREE.MeshBasicMaterial({map,color:0x27213e,alphaTest:.38,side:THREE.BackSide}),data.length);rear.instanceMatrix.copy(inst.instanceMatrix);parent.add(rear);
  });
  atlas.dispose();
 },undefined,()=>atlas.dispose());
 if(upper){
  box(parent,flatMat('#08071c'),-w/2-4.48,2.0,0,.3,4.35,d+2.4);
  const map=signMap(p.room,p);
  panel(parent,map,-w/2-4.30,3.0,0,d+1.2,.62,PI/2);
  for(const side of [-1,1]){box(parent,flatMat('#08071c'),0,1.77,side*(d/2+4.14),w+5.3,3.7,.25);panel(parent,map,0,2.84,side*(d/2+3.99),w+2.3,.55,side<0?0:PI);}
 }
}
export function buildArcadeArena(parent,config){
 const {width:w,depth:d,hoopZ,rimY}=config.court,team=config.teams[0],p=palette(team.id),reflection=makeArenaReflection(true);
 const floor=mapCourt(config,p),base=flatMat(p.edge),band=flatMat('#100e2c'),trim=flatMat(p.trim);
 box(parent,base,0,-.12,0,w+2.42,.23,d+2.34);
 box(parent,band,0,-.293,0,w+2.75,.12,d+2.63);
 const court=mesh(parent,new THREE.PlaneGeometry(w,d),new THREE.MeshLambertMaterial({map:floor,color:0xffffff}),0,.004,0);court.rotation.x=-PI/2;court.receiveShadow=true;
 for(const side of [-1,1]){
  box(parent,trim,side*(w/2+1.17),-.02,0,.055,.055,d+2.22);
  box(parent,trim,0,-.02,side*(d/2+1.12),w+2.3,.055,.055);
 }
 const signs=[signMap('FULL COURT',p,0),signMap('TURBO  JAM',p,1),signMap(p.room,p,0)];
 for(const s of [-1,1]){
  for(const z of [-d*.30,0,d*.30]){
   box(parent,base,s*(w/2+.75),.28,z,.18,.51,5.1);
   panel(parent,signs[z===0?1:0],s*(w/2+.65),.28,z,4.96,.44,s<0?PI/2:-PI/2);
  }
  box(parent,base,0,.31,s*(d/2+.74),w-.9,.53,.16);
  panel(parent,signs[2],0,.30,s*(d/2+.645),w-1.1,.45,s===1?PI:0);
 }
 crowd(parent,w,d,p,false);
 const grandstand=new THREE.Group();grandstand.visible=false;parent.add(grandstand);crowd(grandstand,w,d,p,true);
 const clocks=[-1,1].map(s=>buildHoop(parent,s,hoopZ,rimY,team,false,reflection));
 return {floor,reflection,clocks,grandstand};
}
