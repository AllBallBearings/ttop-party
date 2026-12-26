import * as THREE from '../../vendor/three/three.module.js';

// Original comic/coin-op impact graphics, rendered as 3D scene effects.
// No generated footage or third-party sound/visual assets.
function canvasMap(w,h,paint){
 const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d');paint(ctx,w,h);
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.magFilter=THREE.NearestFilter;t.minFilter=THREE.LinearMipmapLinearFilter;return t;
}
function starMap(){
 return canvasMap(128,128,(c,w,h)=>{
  c.translate(w/2,h/2);
  const g=c.createRadialGradient(0,0,0,0,0,60);g.addColorStop(0,'#ffffff');g.addColorStop(.23,'#fffbc2');g.addColorStop(.43,'#ffdf42');g.addColorStop(.77,'#ff6922');g.addColorStop(1,'rgba(255,44,0,0)');
  c.fillStyle=g;c.beginPath();
  for(let i=0;i<28;i++){const a=i*Math.PI/14,r=i%2?12+(i%5)*2:57-(i%3)*5;c.lineTo(Math.cos(a)*r,Math.sin(a)*r);}
  c.closePath();c.fill();c.fillStyle='#fffde7';c.beginPath();c.arc(0,0,8,0,Math.PI*2);c.fill();
 });
}
function fireMap(){
 // Multi-lobed hand-painted flame and white-hot core. The retro framebuffer
 // turns this into crisp low-resolution fire pixels rather than a fuzzy glow.
 return canvasMap(96,96,(c,w,h)=>{
  c.translate(w/2,h/2);const grad=c.createRadialGradient(5,5,1,0,0,45);
  grad.addColorStop(0,'#ffffff');grad.addColorStop(.14,'#fff8bd');grad.addColorStop(.33,'#ffd64a');grad.addColorStop(.62,'#ff6818');grad.addColorStop(.83,'#b92a12');grad.addColorStop(1,'rgba(90,0,0,0)');
  c.fillStyle=grad;c.beginPath();c.moveTo(-41,13);c.bezierCurveTo(-53,-4,-20,-20,-29,-32);c.bezierCurveTo(-7,-28,-12,-47,2,-40);c.bezierCurveTo(3,-16,25,-37,27,-24);c.bezierCurveTo(46,-17,40,-5,45,11);c.bezierCurveTo(35,29,6,44,-19,29);c.closePath();c.fill();
  const core=c.createRadialGradient(5,4,0,5,4,24);core.addColorStop(0,'#fffef3');core.addColorStop(.4,'#fff275');core.addColorStop(1,'rgba(255,127,14,0)');c.fillStyle=core;c.beginPath();c.arc(5,4,24,0,Math.PI*2);c.fill();
 });
}
function puffMap(){
 return canvasMap(64,64,(c,w,h)=>{
  const g=c.createRadialGradient(32,32,1,32,32,31);g.addColorStop(0,'rgba(249,224,162,.74)');g.addColorStop(.3,'rgba(230,198,139,.42)');g.addColorStop(1,'rgba(151,110,72,0)');c.fillStyle=g;c.fillRect(0,0,w,h);
 });
}
const spr=(map,color=0xffffff,blend=THREE.AdditiveBlending)=>new THREE.Sprite(new THREE.SpriteMaterial({map,color,transparent:true,depthWrite:false,opacity:0,blending:blend}));
const v3=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
export class BasketballImpactFX{
 constructor(parent,config,real,audio){
  this.root=new THREE.Group();parent.add(this.root);this.config=config;this.real=real;this.audio=audio;this.time=0;this.active=[];this.shake=0;this.flash=0;this.lastEvent=null;this.turbo=new Map();
  this.star=starMap();this.fire=fireMap();this.puff=puffMap();
  this.flames=[];this.prevBall=v3();
  if(!real)for(let i=0;i<11;i++){let f=spr(this.fire);f.visible=false;this.root.add(f);this.flames.push(f);}
  this.shardGeom=new THREE.BufferGeometry();
  this.shardGeom.setAttribute('position',new THREE.Float32BufferAttribute([-.075,-.05,0,.082,-.036,.009,.026,.093,-.006],3));this.shardGeom.computeVertexNormals();
  this.shardMat=new THREE.MeshStandardMaterial({color:'#a5e4ff',metalness:.4,roughness:.15,transparent:true,opacity:.80,side:THREE.DoubleSide,depthWrite:false});
  this.banner=document.createElement('div');this.banner.className='basketball-impact-banner';this.banner.setAttribute('aria-hidden','true');this.banner.hidden=true;
  if(!real)document.body.append(this.banner);
 }
 spawnSprite(map,pos,life,size,color=0xffffff,opacity=1,vel=v3(),blend=THREE.AdditiveBlending){
  const o=spr(map,color,blend);o.position.copy(pos);o.scale.set(size,size,1);o.material.opacity=opacity;this.root.add(o);this.active.push({o,life,total:life,size,opacity,velocity:vel,rotation:0,sprite:true});
 }
 burst(pos,heavy=false,shatter=false,side=1){
  this.spawnSprite(this.star,pos.clone(),heavy?.60:.35,heavy?1.85:1.1,0xffffff,1);
  const count=heavy?28:10,spin=this.time*4;
  for(let i=0;i<count;i++){
   const a=i*Math.PI*2/count+spin,v=v3(Math.cos(a)*(1.2+i%5*.46),.6+(i%4)*.32,Math.sin(a)*(1.2+(i%5)*.45));
   this.spawnSprite(this.star,pos.clone(),.30+(i%8)*.055,.24+(i%3)*.075,i%3===0?0xffd36a:0xff7830,.9,v);
  }
  if(shatter){
   for(let i=0;i<26;i++){
    const o=new THREE.Mesh(this.shardGeom,this.shardMat.clone());o.position.copy(pos).add(v3((i%7-3)*.11,(i%5-2)*.08,side*.30));o.rotation.set(i*.9,i*1.6,i*.67);
    const a=i*2.3999,velocity=v3(Math.cos(a)*(1.2+i%5*.27),1.2+i%4*.38,Math.sin(a)*1.7-side*.70);
    o.scale.setScalar(.7+(i%4)*.22);this.root.add(o);this.active.push({o,total:1.05,life:1.05,velocity,rotation:4+i%8,opacity:.82,sprite:false});
   }
  }
  this.shake=Math.max(this.shake,heavy?.29:.10);
 }
 handleEvent(state,hoops){
  const e=state.event;if(!e||e.id===this.lastEvent)return;
  this.lastEvent=e.id;
  if(e.type==='score'||e.type==='miss'){
   const team=e.team??0,hoop=hoops[team===0?1:0];
   if(!hoop)return;
   const dunk=e.type==='score'&&e.dunk,hot=state.players.some(p=>p.team===team&&p.heat>=2);
   const shatter=!this.real&&dunk&&(hot||e.id%5===0);
   hoop.impact(e.type==='score'?(dunk?1.8:1):.46,shatter);
   if(this.real){if(dunk)this.shake=Math.max(this.shake,.065);return;}
   if(e.type==='score'){
    this.burst(hoop.position,!!dunk,shatter,team===0?1:-1);
    this.showBanner(shatter?'GLASS STORM!':dunk?'RIM ROCKER!':e.points===3?'DEEP THREE!':hot?'HEAT WAVE!':'BUCKET!',dunk?1.1:.7,shatter||hot);
    if(shatter)this.audio?.special?.('shatter',hoop.position.x,hoop.position.z);
   }
  }else if(!this.real&&['steal','block','skill','intercept'].includes(e.type)){
   const player=state.players.find(p=>p.id===e.player)||state.players.find(p=>p.id===state.ball.owner);
   const pos=player?v3(player.x,1.0,player.z):v3(state.ball.x,state.ball.y,state.ball.z);
   this.spawnSprite(this.star,pos,.36,.70,e.type==='block'?0xfff6af:0x94dcff,.82);
   this.showBanner(e.type==='skill'?'BREAKAWAY!':e.type==='block'?'DENIED!':e.type==='steal'?'SNATCHED!':'PICKED OFF!',.47,false);
  }
 }
 showBanner(text,seconds,hot){
  this.banner.textContent=text;this.banner.hidden=false;this.banner.classList.toggle('hot',hot);this.banner.classList.remove('pop');
  // Reflow once per discrete event, not on the render loop.
  void this.banner.offsetWidth;this.banner.classList.add('pop');this.flash=seconds;
 }
 update(dt,state,ball,avatars,hoops){
  this.time+=dt;this.shake=Math.max(0,this.shake-dt*1.7);
  for(const h of hoops)h.animate(dt);
  if(this.flash>0){this.flash-=dt;if(this.flash<=0)this.banner.hidden=true;}
  const hide=document.body.classList.contains('play-ui-hidden');if(hide)this.banner.hidden=true;
  for(let i=this.active.length-1;i>=0;i--){
   const f=this.active[i];f.life-=dt;f.o.position.addScaledVector(f.velocity,dt);
   if(f.sprite){f.velocity.y-=dt*.9;f.o.scale.setScalar(f.size*(1+(1-f.life/f.total)*1.8));f.o.material.opacity=Math.max(0,f.life/f.total)**1.2*f.opacity;f.o.material.rotation+=(i%2?1:-1)*dt*.4;}
   else{f.velocity.y-=dt*5.7;f.o.rotation.x+=dt*f.rotation;f.o.rotation.z-=dt*f.rotation*.75;f.o.material.opacity=Math.max(0,f.life/f.total)*f.opacity;}
   if(f.life<=0){this.root.remove(f.o);f.o.material.dispose();this.active.splice(i,1);}
  }
  if(this.real||!state)return;
  const b=state.ball,owner=state.players.find(p=>p.id===b.owner||p.id===b.shooter),hot=(owner?.heat||0)>=2,air=['shot','pass'].includes(b.mode);
  const flying=hot&&(air||b.mode==='controlled'),positions=this.flames.map(f=>f.position.clone());
  this.flames.forEach((f,i)=>{
   f.visible=flying&&(air||i<4);const desired=i===0?ball:positions[i-1];
   if(!f.visible){f.position.copy(ball);return;}
   if(i===0)f.position.copy(ball);else f.position.lerp(desired,Math.min(1,dt*(i<4?18:10)));
   const a=1-i/this.flames.length;
   f.material.opacity=(air? .76:.56)*a;f.material.rotation=Math.sin(this.time*14+i)*.35+i*.15;
   f.scale.setScalar((air?1.02:.70)*a*(1+.10*Math.sin(this.time*29+i)));
  });
  for(const v of avatars.values()){
   const p=v.state;if(!p)continue;
   const speed=Math.hypot(p.vx,p.vz),last=this.turbo.get(p.id)??-100;
   if(speed>4.65&&this.time-last>.10){this.turbo.set(p.id,this.time);
    const pos=v3(v.root.position.x,.045,v.root.position.z);
    this.spawnSprite(this.puff,pos.clone(),.34,.28,0xffffff,.65,v3(-p.vx*.31,.12,-p.vz*.31),THREE.NormalBlending);
    if(speed>5.3)this.spawnSprite(this.star,pos.clone().add(v3(0,.13,0)),.20,.18,0xffd57a,.7,v3(-p.vx*.43,.12,-p.vz*.43));
   }
  }
 }
 dispose(){
  this.banner.remove();
  this.root.traverse(o=>{if(o.material)o.material.dispose();});this.root.removeFromParent();
  this.shardGeom.dispose();this.shardMat.dispose();this.star.dispose();this.fire.dispose();this.puff.dispose();this.active.length=0;
 }
}
