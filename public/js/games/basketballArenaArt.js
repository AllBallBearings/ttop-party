import * as THREE from '../../vendor/three/three.module.js';

// All artwork is original and independent of the authoritative simulation.
// Court maps are generated once per match and sampled in world space via UVs.
const TAU = Math.PI * 2;
const themes = {
 toros: {wood:[220,182,143],dark:'#24191e',seat:'#572633',trim:'#d8ab7a',arena:'IRON FOUNDRY',city:'CHICAGO'},
 quasars:{wood:[229,197,154],dark:'#141f30',seat:'#1f4770',trim:'#eec75d',arena:'ORBIT ARENA',city:'HOUSTON'},
 spectres:{wood:[206,171,134],dark:'#142722',seat:'#285c49',trim:'#cbd6b0',arena:'RAINLINE PAVILION',city:'SEATTLE'},
 waves:{wood:[231,184,139],dark:'#241b35',seat:'#52376e',trim:'#e9a662',arena:'SUNSET FORUM',city:'LOS ANGELES'},
};
export const arenaTheme = id => themes[id] || themes.toros;
function random(seed){return ()=>((seed=(seed*16807)%2147483647)/2147483647);}
function rgb(base,delta){return 'rgb('+base.map(v=>Math.round(Math.min(255,Math.max(0,v+delta)))).join(',')+')';}
function texture(w,h,paint,color=true){
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
 paint(canvas.getContext('2d'),w,h);
 const map=new THREE.CanvasTexture(canvas);
 if(color)map.colorSpace=THREE.SRGBColorSpace;
 map.anisotropy=8;return map;
}
const mat=(color,roughness=.7,metalness=0)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
function mesh(parent,g,m,x=0,y=0,z=0){
 const o=new THREE.Mesh(g,m);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;
}
const box=(parent,m,x,y,z,w,h,d)=>mesh(parent,new THREE.BoxGeometry(w,h,d),m,x,y,z);
function cylinderBetween(parent,mat,a,b,r,segments=10){
 const va=new THREE.Vector3(...a),vb=new THREE.Vector3(...b),delta=vb.clone().sub(va);
 const meshObj=mesh(parent,new THREE.CylinderGeometry(r,r,delta.length(),segments),mat);
 meshObj.position.copy(va.add(vb).multiplyScalar(.5));meshObj.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());return meshObj;
}
function tube(parent,material,points,r,sides=6){
 const curve=new THREE.CatmullRomCurve3(points.map(v=>new THREE.Vector3(...v)));
 return mesh(parent,new THREE.TubeGeometry(curve,Math.max(points.length*3,12),r,sides,false),material);
}
function flat(parent,m,x,y,z,w,d){
 const o=mesh(parent,new THREE.PlaneGeometry(w,d),m,x,y,z);o.rotation.x=-Math.PI/2;o.castShadow=false;return o;
}
function inst(parent,g,m,transforms,colors){
 if(!transforms.length)return;
 const o=new THREE.InstancedMesh(g,m,transforms.length),dummy=new THREE.Object3D();
 transforms.forEach((t,i)=>{dummy.position.set(t[0],t[1],t[2]);dummy.rotation.set(t[6]||0,t[7]||0,t[8]||0);dummy.scale.set(t[3],t[4],t[5]);dummy.updateMatrix();o.setMatrixAt(i,dummy.matrix);if(colors)o.setColorAt(i,new THREE.Color(colors[i]));});
 o.castShadow=false;o.receiveShadow=true;parent.add(o);return o;
}
// An equirectangular roof reflection with luminous sports-arena strip lights.
// Physically-based materials pick up specular highlights, without a visible sky dome.
export function makeArenaReflection(arcade){
 const t=texture(512,256,(c,w,h)=>{
  const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#d0d8dc');g.addColorStop(.30,arcade?'#676074':'#717a84');g.addColorStop(.52,'#272b34');g.addColorStop(1,'#261d18');c.fillStyle=g;c.fillRect(0,0,w,h);
  for(let i=0;i<8;i++){
   const x=i*w/8+6;c.fillStyle='#bbc6d6';c.fillRect(x-3,24,44,38);
   c.fillStyle='#fffdf0';c.fillRect(x+3,30,32,22);
   c.fillStyle='#fff8e6';c.fillRect(x+3,78,32,9);
  }
 });t.mapping=THREE.EquirectangularReflectionMapping;return t;
}
function paintWood(c,W,H,theme,real){
 const r=random(4207), plank=real?12:14;
 c.fillStyle=rgb(theme.wood,0);c.fillRect(0,0,W,H);
 // Individual narrow maple boards with staggered joints, anisotropic grain
 // and fine pore variation; no alternating giant cartoon strips.
 for(let x=0;x<W;x+=plank){
  let y=-r()*190;
  while(y<H){
   const length=100+r()*230,shift=(r()-.5)*(real?42:34);
   c.fillStyle=rgb(theme.wood,shift);c.fillRect(x,y,plank,length);
   c.fillStyle='rgba(63,38,21,.18)';c.fillRect(x,y,.65,length);c.fillRect(x,y,plank,.6);
   for(let j=0;j<11;j++){
    const xx=x+r()*plank,yy=y+r()*length,span=25+r()*length;
    c.strokeStyle=j%3?'rgba(84,49,22,.055)':'rgba(255,236,208,.16)';c.lineWidth=.4+r()*.65;
    c.beginPath();c.moveTo(xx,yy);c.bezierCurveTo(xx+(r()-.5)*3,yy+span*.35,xx+(r()-.5)*3,yy+span*.65,xx,Math.min(y+length,yy+span));c.stroke();
   }
   if(r()<.18){
    c.strokeStyle='rgba(115,77,44,.10)';c.lineWidth=.5;c.beginPath();c.ellipse(x+plank*.6,y+length*.55,1.4,10+r()*10,0,0,TAU);c.stroke();
   }
   y+=length;
  }
 }
 // fine-scale imperfections and grain soften plastic-like uniformity.
 for(let i=0;i<18000;i++){c.fillStyle=i%2?'rgba(60,29,8,.035)':'rgba(255,249,232,.10)';c.fillRect(r()*W,r()*H,.6+r()*1.8,2+r()*6);}
}
function arc(c,x,z,rx,ry,start,end){c.beginPath();c.ellipse(x,z,rx,ry,0,start,end);c.stroke();}
function centerEmblem(c,x,y,w,team,theme,real){
 c.save();c.translate(x,y);
 const r=w*.125;
 c.fillStyle=team.color;c.beginPath();c.arc(0,0,r,0,TAU);c.fill();c.lineWidth=real?4:7;c.strokeStyle=team.accent;c.stroke();
 // Distinct geometric fictional franchise wordmark + graphic.
 c.fillStyle=team.accent;c.strokeStyle=team.accent;c.lineWidth=w*.012;c.lineCap='round';c.lineJoin='round';
 if(team.id==='toros'){
  // Original angular horned shield (not a copy of a real team emblem).
  c.beginPath();c.moveTo(-r*.18,r*.48);c.lineTo(0,r*.64);c.lineTo(r*.18,r*.48);c.lineTo(r*.39,.02*r);
  c.bezierCurveTo(r*.83,-r*.06,r*.90,-r*.47,r*.71,-r*.61);c.bezierCurveTo(r*.78,-r*.28,r*.49,-r*.30,r*.30,-r*.24);
  c.lineTo(r*.18,-r*.45);c.lineTo(-r*.18,-r*.45);c.lineTo(-r*.30,-r*.24);
  c.bezierCurveTo(-r*.49,-r*.30,-r*.78,-r*.28,-r*.71,-r*.61);c.bezierCurveTo(-r*.90,-r*.47,-r*.83,-r*.06,-r*.39,.02*r);c.closePath();c.fill();
  c.fillStyle=team.color;c.beginPath();c.moveTo(-r*.31,-r*.08);c.lineTo(-r*.07,.02*r);c.lineTo(-r*.23,r*.14);c.closePath();c.fill();
  c.beginPath();c.moveTo(r*.31,-r*.08);c.lineTo(r*.07,.02*r);c.lineTo(r*.23,r*.14);c.closePath();c.fill();
  c.fillRect(-r*.085,r*.39,r*.17,r*.055);
 }
 else if(team.id==='quasars'){c.beginPath();c.ellipse(0,0,r*.75,r*.24,-.5,0,TAU);c.stroke();c.beginPath();c.arc(0,0,r*.25,0,TAU);c.fill();}
 else if(team.id==='spectres'){c.beginPath();c.moveTo(-r*.55,r*.41);c.quadraticCurveTo(-r*.7,-r*.55,0,-r*.55);c.quadraticCurveTo(r*.7,-r*.55,r*.55,r*.41);c.lineTo(r*.27,r*.12);c.lineTo(0,r*.42);c.lineTo(-r*.27,r*.12);c.closePath();c.stroke();}
 else for(let i=-1;i<=1;i++){c.beginPath();c.moveTo(-r*.62,i*r*.22);c.bezierCurveTo(-r*.25,i*r*.22-r*.28,r*.25,i*r*.22+r*.28,r*.62,i*r*.22);c.stroke();}
 c.fillStyle=team.accent;c.font='900 '+Math.round(w*.017)+'px sans-serif';c.textAlign='center';c.fillText(team.name.toUpperCase(),0,-r*.70);
 c.restore();
}
export function makeCourtMap({width,depth,hoopZ,three,teams,real}) {
 const theme=arenaTheme(teams[0].id);
 const W=1280,H=2048; // >100 texels per court unit; one mipmapped texture.
 return texture(W,H,(c,W,H)=>{
  paintWood(c,W,H,real?theme:{...theme,wood:theme.wood.map((x,i)=>Math.max(0,Math.min(255,x+(i===0?17:i===1?-7:-21))))},real);
  const sx=W/width,sz=H/depth,X=x=>(x+width/2)*sx,Z=z=>(z+depth/2)*sz;
  // Painted court paint, away / home color keys, sidelines and original baseline graphics.
  for(const side of [-1,1]){
   const team=real?teams[0]:teams[side===1?0:1],base=Z(side*depth/2),ft=Z(side*(hoopZ-3.1)),top=Math.min(base,ft),height=Math.abs(base-ft);
   c.fillStyle=team.color;c.globalAlpha=.96;c.fillRect(X(-1.8),top,sx*3.6,height);c.globalAlpha=1;
   c.strokeStyle=team.accent;c.lineWidth=7;c.strokeRect(X(-1.8),top,sx*3.6,height);
   c.fillStyle=theme.dark;c.fillRect(0,side<0?0:H-46,W,46);
   c.fillStyle=team.accent;c.font='900 31px sans-serif';c.textAlign='center';c.textBaseline='middle';
   c.save();c.translate(W/2,side<0?22:H-22);if(side===1)c.rotate(Math.PI);c.fillText(team.name.toUpperCase().split(' ').join('  '),0,0);c.restore();
  }
  c.strokeStyle=real?'#352d29':'#fffcf0';c.lineWidth=real?4.8:6.5;c.strokeRect(12,47,W-24,H-94);
  c.beginPath();c.moveTo(12,H/2);c.lineTo(W-12,H/2);c.stroke();
  arc(c,W/2,H/2,sx*1.47,sz*1.47,0,TAU);
  for(const side of [-1,1]){
   const team=real?teams[0]:teams[side===1?0:1],ft=side*(hoopZ-3.1),base=side*depth/2;
   c.strokeStyle=real?'#332c27':'#fff9e6';c.lineWidth=real?5:6.5;
   arc(c,X(0),Z(side*hoopZ),sx*three,sz*three,side===1?Math.PI:0,side===1?TAU:Math.PI);
   for(const xx of [-three,three]) {c.beginPath();c.moveTo(X(xx),Z(side*hoopZ));c.lineTo(X(xx),Z(base-side*.35));c.stroke();}
   c.strokeStyle=team.accent;arc(c,X(0),Z(ft),sx*1.20,sz*1.20,side===1?0:Math.PI,side===1?Math.PI:TAU);
   c.setLineDash([11,10]);arc(c,X(0),Z(ft),sx*1.20,sz*1.20,side===1?Math.PI:0,side===1?TAU:Math.PI);c.setLineDash([]);
   c.lineWidth=4;arc(c,X(0),Z(side*hoopZ),sx*.90,sz*.90,side===1?Math.PI:0,side===1?TAU:Math.PI);
   for(const xx of [-1.8,1.8])for(let i=1;i<=4;i++){let zz=base-side*(.65+i*.48);c.beginPath();c.moveTo(X(xx),Z(zz));c.lineTo(X(xx+Math.sign(xx)*.22),Z(zz));c.stroke();}
  }
  centerEmblem(c,W/2,H/2,W,teams[0],theme,real);
  c.textAlign='center';c.font='800 25px sans-serif';c.fillStyle=theme.dark;c.fillText(theme.arena,W/2,H/2+W*.153);
  // baked contact falloff close to sidelines. Keep actual court uncluttered.
  const edge=20;for(let i=0;i<edge;i++){c.strokeStyle='rgba(19,10,8,'+(.018*(1-i/edge))+')';c.lineWidth=1;c.strokeRect(i,i,W-2*i,H-2*i);}
 });
}
function courtMaterial(map,reflection,real) {
 const wear=texture(256,384,(c,w,h)=>{const rnd=random(2183);c.fillStyle='#a9a9a9';c.fillRect(0,0,w,h);
  for(let x=0;x<w;x+=4){c.fillStyle=rgb([172,172,172],(rnd()-.5)*22);c.fillRect(x,0,4,h);}
  for(let i=0;i<2400;i++){const tone=130+Math.floor(rnd()*90);c.fillStyle='rgba('+tone+','+tone+','+tone+',.19)';c.fillRect(rnd()*w,rnd()*h,1,1+rnd()*3);}
 },false);
 return new THREE.MeshPhysicalMaterial({map,color:0xffffff,roughness:.67,roughnessMap:wear,metalness:0,envMap:reflection,envMapIntensity:.51,clearcoat:.56,clearcoatRoughness:.31});
}
function signMap(text,sub,color,background,emissive=false) {
 return texture(768,144,(c,w,h)=>{
  const grad=c.createLinearGradient(0,0,0,h);grad.addColorStop(0,background);grad.addColorStop(1,'#0b1019');c.fillStyle=grad;c.fillRect(0,0,w,h);
  c.fillStyle=color;c.fillRect(0,0,w,5);c.fillRect(0,h-6,w,6);
  c.textAlign='center';c.textBaseline='middle';c.font='italic 900 60px sans-serif';c.fillText(text,w/2,63);
  c.font='700 22px sans-serif';c.fillStyle='#c9d4df';c.fillText(sub,w/2,112);
  if(emissive)for(let y=0;y<h;y+=4){c.fillStyle='rgba(0,0,0,.10)';c.fillRect(0,y,w,1);}
 });
}
function signage(parent,map,w,h,x,y,z,rotation,real=true){
 const sign=mesh(parent,new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map,side:THREE.DoubleSide}),x,y,z);sign.rotation.y=rotation;sign.castShadow=false;return sign;
}
export function buildArena(parent,config,real){
 const {width:w,depth:d,hoopZ,rimY}=config.court,[team]=config.teams,theme=arenaTheme(team.id),reflection=makeArenaReflection(!real);
 const floor=makeCourtMap({...config.court,teams:config.teams,real});
 const deck=mat(theme.dark,.55,.04),edgeMat=mat('#12171c',.66),woodEdge=mat('#b98b57',.55);
 box(parent,deck,0,-.26,0,w+2.7,.24,d+2.7);
 box(parent,edgeMat,0,-.445,0,w+3.1,.13,d+3.1);
 box(parent,woodEdge,0,-.085,0,w,.17,d);
 flat(parent,courtMaterial(floor,reflection,real),0,.003,0,w,d);
 // Apron is glossy sealed dark material; baseline text and sideline coach areas.
 const apron=mat(theme.dark,.38,.07);
 for(const s of [-1,1]){
  box(parent,apron,s*(w/2+.65),-.065,0,1.30,.13,d+2.6);
  box(parent,apron,0,-.065,s*(d/2+.65),w,.13,1.30);
 }
 const fascia=signMap(theme.arena,theme.city+'  /  COURTSIDE',theme.trim,theme.dark,true);
 const ad=signMap(real?'FULL COURT':'TURBO TIME',real?'BASKETBALL LEAGUE':'ARCADE ALL-STARS',real?'#e9edf4':'#ffcf63',real?'#182844':'#4d2546',true);
 for(const s of [-1,1]){
  for(const end of [-1,1]){
   const panel=box(parent,mat('#151a20'),s*(w/2+1.02),.28,end*d*.30,.13,.48,d*.39);
   signage(parent,ad,d*.37,.40,panel.position.x-s*.075,.29,panel.position.z,s*-Math.PI/2);
  }
  box(parent,deck,0,.30,s*(d/2+1.03),w-1.8,.54,.12);
  signage(parent,fascia,w-2.1,.48,0,.30,s*(d/2+.955),s>0?Math.PI:0);
 }
 buildSeating(parent,w,d,team,theme,real);
 if(real)buildCourtsideDetails(parent,w,d,team,theme);
 // The taller upper bowl is visible exclusively in optional non-AR broadcast
 // view, never in the physical coffee-table or top-down preview.
 const grandstand=new THREE.Group();grandstand.visible=false;parent.add(grandstand);
 buildSeating(grandstand,w,d,team,theme,real,true);
 const clocks=[];for(const s of [-1,1])clocks.push(buildHoop(parent,s,hoopZ,rimY,team,real,reflection));
 return {floor,reflection,clocks,grandstand};
}
export function buildHoop(parent,side,zAbs,y,team,real,reflection) {
 const z=zAbs*side,behind=z+side*1.15,bb=z+side*.37;
 const dark=mat(real?'#242a31':'#19246c',.53),steel=mat(real?'#323b45':'#4564bc',real?.36:.65,real?.76:.12);steel.envMap=reflection;steel.envMapIntensity=.6;
 const orange=mat('#ed4b19',.35,.45);orange.envMap=reflection;
 const pad=mat(team.color,.87),white=mat('#f5f6ef',.68);
 // Heavy padded wheeled base, angled arm and actual structural braces.
 box(parent,dark,0,.11,behind,.95,.22,1.05);
 box(parent,pad,0,.49,behind,.78,.78,.80);
 box(parent,dark,0,.92,behind,.73,.11,.67);
 cylinderBetween(parent,steel,[0,.45,behind+side*.13],[0,y+.23,behind+side*.22],.085,12);
 cylinderBetween(parent,steel,[0,y+.25,behind+side*.22],[0,y+.25,bb+side*.06],.085,12);
 cylinderBetween(parent,steel,[0,1.37,behind+side*.15],[0,y+.25,bb+side*.21],.045,10);
 const glass=new THREE.MeshPhysicalMaterial({color:real?'#cce2ec':'#89b8fa',transparent:true,opacity:real?.20:.41,roughness:real?.14:.33,metalness:.04,envMap:reflection,envMapIntensity:.8,side:THREE.DoubleSide,depthWrite:false});
 const boardGlass=box(parent,glass,0,y+.25,bb,1.84,.96,.045);boardGlass.castShadow=false;
 // white backboard outlines, square, padding.
 const front=bb-side*.029,strip=.032;
 for(const x of [-.92,.92])box(parent,white,x,y+.25,front,strip,.96,.016);
 for(const yy of [y-.23,y+.73])box(parent,white,0,yy,front,1.84,strip,.016);
 for(const x of [-.29,.29])box(parent,white,x,y+.18,front,strip,.42,.016);
 box(parent,white,0,y+.39,front,.6,strip,.016);box(parent,white,0,y-.03,front,.6,strip,.016);
 box(parent,pad,0,y-.247,bb,1.86,.075,.10);
 box(parent,orange,0,y,bb-side*.07,.22,.13,.19);
 const netRig=new THREE.Group();netRig.position.set(0,y,z);parent.add(netRig);
 const rim=mesh(netRig,new THREE.TorusGeometry(.27,real?.017:.024,10,48),orange,0,0,0);rim.rotation.x=Math.PI/2;
 // A diamond net, three staggered rings, open bottom; no thick toy-like cords.
 const netMat=mat('#fff9e9',.94),strands=[];
 for(let j=0;j<12;j++){
  const a=j*TAU/12;
  for(const twist of [-1,1]){
   const pts=[];for(let k=0;k<4;k++){const ratio=k/3,r=.26-.087*ratio,angle=a+twist*k*TAU/24;pts.push([Math.cos(angle)*r,-.34*ratio,Math.sin(angle)*r]);}
   const strand=tube(netRig,netMat,pts,real?.0055:.008,4);strand.castShadow=false;strands.push(strand);
  }
 }
 // Batch the net's moving pieces into a single mesh, retaining the rim pivot.
 const flatGeos=strands.map(o=>o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone()),ng=new THREE.BufferGeometry();
 for(const attr of ['position','normal','uv']){
  const size=flatGeos.reduce((sum,g)=>sum+g.attributes[attr].array.length,0),buffer=new Float32Array(size);let start=0;
  for(const g of flatGeos){buffer.set(g.attributes[attr].array,start);start+=g.attributes[attr].array.length;}
  ng.setAttribute(attr,new THREE.BufferAttribute(buffer,attr==='uv'?2:3));
 }
 for(const g of flatGeos)g.dispose();
 for(const o of strands){netRig.remove(o);o.geometry.dispose();}
 const netMesh=new THREE.Mesh(ng,netMat);netMesh.receiveShadow=true;netMesh.castShadow=false;netRig.add(netMesh);
 // A genuine shot-clock face, drawn live in-place with readable seven-segment figures.
 const canvas=document.createElement('canvas');canvas.width=256;canvas.height=128;
 const clockMap=new THREE.CanvasTexture(canvas);clockMap.colorSpace=THREE.SRGBColorSpace;
 box(parent,dark,0,y+.89,bb,.72,.38,.17);
 signage(parent,clockMap,.65,.31,0,y+.89,bb-side*.093,side>0?Math.PI:0);
 const clockCtx=canvas.getContext('2d');
 let old;
 const update=value=>{
  const n=Math.max(0,Math.ceil(value));if(n===old)return;old=n;clockCtx.fillStyle='#101219';clockCtx.fillRect(0,0,256,128);
  clockCtx.textAlign='center';clockCtx.textBaseline='middle';clockCtx.font='900 96px monospace';clockCtx.fillStyle='#37231a';clockCtx.fillText('88',128,65);clockCtx.fillStyle=n<=5?'#ff5348':'#ffbd52';clockCtx.shadowColor=clockCtx.fillStyle;clockCtx.shadowBlur=8;clockCtx.fillText(String(n).padStart(2,'0'),128,65);clockCtx.shadowBlur=0;clockMap.needsUpdate=true;
 };update(24);
 let bump=0,breakTime=0,amplitude=0;
 const impact=(power=1,shatter=false)=>{
  amplitude=Math.max(amplitude,Math.min(2,Math.max(0,power)));bump=.70;
  if(shatter&&!real){breakTime=1.05;boardGlass.visible=false;}
 };
 const animate=dt=>{
  if(bump>0){bump=Math.max(0,bump-dt);const t=.7-bump,envelope=Math.exp(-t*6.5)*amplitude,osc=Math.sin(t*39);netRig.rotation.x=osc*envelope*.075;netRig.rotation.z=Math.sin(t*31)*envelope*.035;netRig.scale.y=1+Math.sin(t*25)*envelope*.19;netRig.position.y=y+osc*envelope*.015;}
  else{netRig.rotation.set(0,0,0);netRig.scale.y=1;netRig.position.y=y;}
  if(breakTime>0){breakTime-=dt;if(breakTime<=0)boardGlass.visible=true;}
 };
 return {update,impact,animate,position:new THREE.Vector3(0,y,z),glassPosition:new THREE.Vector3(0,y+.25,bb)};
}
function buildCourtsideDetails(parent,w,d,team,theme){
 const dark=mat('#171c23',.58),metal=mat('#5f6671',.35,.55),leather=mat('#242b35',.78),white=mat('#f8f3eb',.70),powder=mat('#9fb7c4',.74);
 // Slim scorer's desks with actual monitors and original signage. The low
 // dimensions leave visibility across the physical table.
 const monitor=mat('#121722',.32),screen=new THREE.MeshBasicMaterial({color:'#9fc4e1'});
 const deskSign=signMap('TBL LIVE','COURTSIDE STATS','#edf2f6',theme.dark,true);
 for(const side of [-1,1]){
  const x=side*(w/2+.70);
  box(parent,dark,x,.26,0,.56,.48,2.28);
  box(parent,leather,x,.525,0,.66,.075,2.39);
  signage(parent,deskSign,2.22,.39,x-side*.295,.255,0,side*-Math.PI/2);
  for(const z of [-.85,0,.85]){
   box(parent,metal,x,.57,z,.20,.04,.26);
   box(parent,monitor,x+side*.045,.69,z,.075,.22,.32);
   const m=box(parent,screen,x-side*.002,.69,z,.016,.17,.275);m.castShadow=false;
  }
  // Padded team benches and cloth / squeeze bottles.
  for(const z of [-2.9,2.9]){
   box(parent,metal,x,.12,z,.28,.23,1.54);
   box(parent,leather,x,.28,z,.39,.09,1.69);
   box(parent,leather,x+side*.16,.47,z,.08,.33,1.69);
   const towel=box(parent,white,x-side*.07,.337,z-.54,.24,.027,.30);towel.rotation.y=side*.14;
   for(let k=0;k<3;k++){
    const b=mesh(parent,new THREE.CylinderGeometry(.039,.047,.14,10),powder,x-side*.055,.40,z+.20+k*.13);
    mesh(parent,new THREE.CylinderGeometry(.035,.035,.025,10),mat(team.color,.6),b.position.x,.482,b.position.z);
   }
  }
 }
 // Broadcast camera tripods behind each baseline at either side of hoop.
 for(const side of [-1,1])for(const x of [-3.9,3.9]){
  const z=side*(d/2+.67),y=.74;
  for(let i=0;i<3;i++){const a=i*TAU/3;cylinderBetween(parent,metal,[x,.06,z+Math.sin(a)*.23],[x+Math.cos(a)*.025,y-.13,z],.017,6);}
  mesh(parent,new THREE.BoxGeometry(.39,.20,.21),dark,x,y,z);
  const lens=mesh(parent,new THREE.CylinderGeometry(.084,.071,.18,12),monitor,x,y,z-side*.19);lens.rotation.x=Math.PI/2;
  mesh(parent,new THREE.BoxGeometry(.19,.07,.025),monitor,x,y+.145,z);
 }
}
function buildSeating(parent,w,d,team,theme,real,grandstand=false){
 const rng=random(7231),tier=[],seats=[],backs=[],metal=[],shirts=[],heads=[],hair=[],pants=[],shoes=[],arms=[],shirtCol=[],headCol=[],hairCol=[],pantCol=[],shoeCol=[],armCol=[],portraits=Array.from({length:8},()=>[]);
 const skin=['#ad795e','#d9a584','#74503c','#e0b49a','#9a664d','#543829'],clothes=[team.color,'#e4dcd1','#a49b92','#1d334e','#9b5140','#43545c','#292c38','#687b65','#b8a1a5',theme.trim];
 function seatAt(x,y,z,angle){
  seats.push([x,y+.1,z,.30,.08,.35,0,angle]);backs.push([x+Math.sin(angle)*-.14,y+.25,z+Math.cos(angle)*-.14,.30,.29,.065,0,angle]);
  if(rng()<.10)return;
  const shade=skin[Math.floor(rng()*skin.length)],shirt=clothes[Math.floor(rng()*clothes.length)],trouser=['#1c2534','#3d4146','#485d75','#514741'][Math.floor(rng()*4)];
  const forward=new THREE.Vector3(Math.sin(angle),0,Math.cos(angle)),right=new THREE.Vector3(Math.cos(angle),0,-Math.sin(angle));
  const off=(f,r)=>[x+forward.x*f+right.x*r,z+forward.z*f+right.z*r];
  const h=.9+rng()*.18;
  const [px,pz]=off(.285,0);portraits[Math.floor(rng()*8)].push([px,y+.275*h,pz,.415,.75*h,1,0,angle]);
  shirts.push([x,y+.30*h,z,.28,.36*h,.205,0,angle]);shirtCol.push(shirt);
  heads.push([x,y+.535*h,z,.142,.17,.145,0,angle]);headCol.push(shade);
  if(rng()>.13){hair.push([x,y+.594*h,z,.144,.065,.146,0,angle]);hairCol.push(['#24180f','#38291d','#17191c','#67452b'][Math.floor(rng()*4)]);}
  for(const s of [-1,1]){
   let [lx,lz]=off(.13,s*.088);pants.push([lx,y+.15,lz,.118,.13,.23,0,angle]);pantCol.push(trouser);
   [lx,lz]=off(.24,s*.088);pants.push([lx,y+.045,lz,.108,.21,.105,0,angle]);pantCol.push(trouser);shoes.push([lx,y-.058,lz,.10,.075,.16,0,angle]);shoeCol.push(rng()<.45?'#d2cfc9':'#24282d');
   [lx,lz]=off(.055,s*.172);arms.push([lx,y+.255,lz,.087,.19,.084,0,angle]);armCol.push(shade);
   [lx,lz]=off(.15,s*.145);arms.push([lx,y+.205,lz,.082,.075,.16,0,angle]);armCol.push(shade);
  }
 }
 // Tiered four-sided arena, not a low plastic fence. Bleachers remain below
 // the basket height so players can see the whole tabletop from any side.
 for(const s of [-1,1]){
  if(!grandstand||s===-1)for(let row=grandstand?3:0;row<(grandstand?8:3);row++){
   const y=.12+row*.29,x=s*(w/2+1.52+row*.43),angle=s===1?-Math.PI/2:Math.PI/2;
   tier.push([x,y-.11,0,.44,.22,d+1.4]);
   for(let z=-d/2+.1;z<d/2-.1;z+=.36){if(Math.abs(z)<.48||Math.abs(z-4.8)<.32||Math.abs(z+4.8)<.32)continue;seatAt(x,y,z,angle);}
   for(const z of [-4.8,0,4.8])metal.push([x,y+.04,z,.45,.035,.52]);
  }
  for(let row=grandstand?3:0;row<(grandstand?7:3);row++){
   const y=.13+row*.29,z=s*(d/2+1.53+row*.43),angle=s===1?Math.PI:0;
   tier.push([0,y-.11,z,w+1.6,.22,.44]);
   for(let x=-w/2+.1;x<w/2;x+=.36){if((!grandstand&&Math.abs(x)<1.13)||Math.abs(x-4)<.33||Math.abs(x+4)<.33)continue;seatAt(x,y,z,angle);}
  }
 }
 if(grandstand){
  // Radial corner sectors connect the end and side bowls with angled
  // spectator rows. Leave an aisle at the very corner, rather than black void.
  for(const side of [-1,1])for(let row=3;row<7;row++){
   const radius=1.5+row*.43,y=.13+row*.29;
   for(let angle=.18;angle<1.42;angle+=.105){
    const x=-w/2-radius*Math.cos(angle),z=side*(d/2+radius*Math.sin(angle)),a=Math.atan2(Math.cos(angle),-side*Math.sin(angle));
    tier.push([x,y-.11,z,.43,.22,.40,0,a]);
    if(Math.abs(angle-.78)>.12)seatAt(x,y,z,a);
   }
  }
 }
 inst(parent,new THREE.BoxGeometry(1,1,1),mat('#25252c'),tier);
 inst(parent,new THREE.BoxGeometry(1,1,1),new THREE.MeshLambertMaterial({color:theme.seat}),seats);
 inst(parent,new THREE.BoxGeometry(1,1,1),new THREE.MeshLambertMaterial({color:theme.seat}),backs);
 inst(parent,new THREE.BoxGeometry(1,1,1),mat('#77747a',.58,.25),metal);
 const bodyGeom=new THREE.SphereGeometry(.5,6,4),headGeom=new THREE.SphereGeometry(.5,8,5),limbGeom=new THREE.SphereGeometry(.5,5,3);
 const spectatorMat=new THREE.MeshLambertMaterial({color:'#d9d3ce'});
 inst(parent,bodyGeom,spectatorMat,shirts,shirtCol);
 inst(parent,headGeom,spectatorMat,heads,headCol);
 inst(parent,headGeom,spectatorMat,hair,hairCol);
 inst(parent,limbGeom,spectatorMat,pants,pantCol);
 inst(parent,limbGeom,spectatorMat,arms,armCol);
 inst(parent,limbGeom,spectatorMat,shoes,shoeCol);
 // Photographic spectator fronts, backed by full 3D silhouettes and seats.
 // Front-side and alpha-tested: never show a mirrored face from the rear.
 const portraitAtlas=new THREE.TextureLoader().load(new URL('../../assets/tabletop-basketball/arena-spectators.webp',import.meta.url).href,()=>{
  if(!parent.parent){portraitAtlas.dispose();return;}
  portraitAtlas.colorSpace=THREE.SRGBColorSpace;
  for(let i=0;i<8;i++){
   const map=portraitAtlas.clone();map.repeat.set(1/8,1);map.offset.set(i/8,0);map.needsUpdate=true;
   const m=new THREE.MeshBasicMaterial({color:real?'#adaab0':'#c9bbc4',map,alphaTest:.38,side:THREE.FrontSide});
   inst(parent,new THREE.PlaneGeometry(1,1),m,portraits[i]);
  }
  portraitAtlas.dispose();
 },undefined,()=>{portraitAtlas.dispose();});
 if(grandstand){
  // Back wall, ribbon boards, entrance gaps and dark structural facade.
  const wall=mat('#10141f',.86),trim=mat('#2a303c',.6);
  box(parent,wall,-w/2-5.51,2.0,0,.28,5.0,d+2.0);
  box(parent,trim,-w/2-5.32,3.45,0,.17,.58,d+2.0);
  const map=signMap(theme.arena,theme.city+'  •  BASKETBALL LEAGUE',theme.trim,theme.dark,true);
  signage(parent,map,d-1,0.51,-w/2-5.22,3.45,0,Math.PI/2);
  // Actual public-domain distant crowd photography, not a repeated generated
  // closeup. This is an upper-concourse texture above the 3D seated bowl; its
  // faces are unidentifiable and there are no players, logos or signage.
  const upperMap=new THREE.TextureLoader().load(new URL('../../assets/tabletop-basketball/distant-crowd.webp',import.meta.url).href);
  upperMap.colorSpace=THREE.SRGBColorSpace;upperMap.wrapS=THREE.RepeatWrapping;upperMap.repeat.x=2;
  signage(parent,upperMap,d+1.3,1.10,-w/2-5.32,4.04,0,Math.PI/2);
  for(const s of [-1,1]){
   box(parent,wall,0,1.78,s*(d/2+4.55),w+6.6,4.2,.25);
   box(parent,trim,0,2.94,s*(d/2+4.39),w+6.6,.54,.16);
   signage(parent,map,w+2.6,.45,0,2.94,s*(d/2+4.28),s>0?Math.PI:0);
   signage(parent,upperMap,w+6.1,.82,0,3.58,s*(d/2+4.37),s>0?Math.PI:0);
  }
  return;
 }
 // Front rail and LED ribbon separation; seat bowl is dark relative to athletes.
 const rimMat=mat('#141b24',.59),stripeMat=new THREE.MeshBasicMaterial({color:theme.trim});
 for(const s of [-1,1]){
  box(parent,rimMat,s*(w/2+2.62),.56,0,.13,1.12,d+1.5);
  box(parent,stripeMat,s*(w/2+2.55),1.13,0,.028,.025,d+1.5);
  box(parent,rimMat,0,.56,s*(d/2+2.61),w+1.6,1.12,.13);
  box(parent,stripeMat,0,1.13,s*(d/2+2.55),w+1.6,.025,.028);
 }
}
export function makeBasketballMaterial(real,reflection){
 const map=texture(512,256,(c,w,h)=>{
  c.fillStyle=real?'#ba5c24':'#e57927';c.fillRect(0,0,w,h);
  const r=random(6487);
  for(let i=0;i<21000;i++){const x=r()*w,y=r()*h;c.fillStyle=i%2?'rgba(42,15,7,.21)':'rgba(255,203,136,.25)';c.beginPath();c.ellipse(x,y,0.6+r()*.55,.5+r()*.42,0,0,TAU);c.fill();}
  c.strokeStyle='#31261f';c.lineWidth=3.6;c.beginPath();c.moveTo(0,h/2);c.lineTo(w,h/2);c.stroke();
  for(const x of [0,w/2,w]){c.beginPath();c.moveTo(x,0);c.lineTo(x,h);c.stroke();}
  c.lineWidth=2.7;for(const s of [-1,1]){c.beginPath();c.moveTo(0,h/2);c.bezierCurveTo(w*.18,h/2+s*h*.56,w*.32,h/2+s*h*.56,w*.5,h/2);c.bezierCurveTo(w*.68,h/2-s*h*.56,w*.82,h/2-s*h*.56,w,h/2);c.stroke();}
 });
 return new THREE.MeshStandardMaterial({map,roughness:.62,envMap:reflection,envMapIntensity:.25});
}
