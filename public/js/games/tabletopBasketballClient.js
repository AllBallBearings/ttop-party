import {BallHandle} from './basketballHandle.js';
import {updateFace,reactionsFor} from './basketballExpression.js';
import * as THREE from '../../vendor/three/three.module.js';
import { sound } from '../audio.js';
import {prepareAthlete,athleteReady,createAthleteRig,animateAthlete,disposeAthleteRig} from './basketballAthleteRig.js';
import {buildArena,makeBasketballMaterial} from './basketballArenaArt.js';
import {buildArcadeArena} from './basketballArcadeArena.js';
import {BasketballImpactFX} from './basketballImpactFX.js';
import {BasketballArcadeHud} from './basketballArcadeHud.js';
import {BasketballAudio} from './basketballAudio.js';
import {FloorReflection,REFLECT_LAYER} from './basketballFloor.js';
import {PerformanceLadder,startsLow} from './basketballQuality.js';

const PI=Math.PI;
function mesh(parent,geometry,material,x=0,y=0,z=0){const m=new THREE.Mesh(geometry,material);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
function group(parent,x=0,y=0,z=0){const g=new THREE.Group();g.position.set(x,y,z);parent.add(g);return g;}

// Bake pieces sharing a material into one mesh within each rigid joint.
// The articulated pivot groups remain independent; this reduces mobile draw calls.
function mergeRigidMeshes(parent){
 const buckets=new Map();
 for(const m of parent.children){if(!m.isMesh||m.isInstancedMesh||Array.isArray(m.material)||!m.geometry?.attributes?.position||!m.geometry.attributes.normal||!m.geometry.attributes.uv)continue;const list=buckets.get(m.material)||[];list.push(m);buckets.set(m.material,list);}
 for(const [mat,list] of buckets){if(list.length<2)continue;const geometries=list.map(m=>{m.updateMatrix();const g=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();g.applyMatrix4(m.matrix);return g;});
  const combined=new THREE.BufferGeometry();for(const key of ['position','normal','uv']){const n=geometries.reduce((a,g)=>a+g.attributes[key].array.length,0),array=new Float32Array(n);let offset=0;for(const g of geometries){array.set(g.attributes[key].array,offset);offset+=g.attributes[key].array.length;}combined.setAttribute(key,new THREE.BufferAttribute(array,key==='uv'?2:3));}
  for(const g of geometries)g.dispose();const merged=new THREE.Mesh(combined,mat);merged.castShadow=list.some(m=>m.castShadow);merged.receiveShadow=list.some(m=>m.receiveShadow);for(const m of list)parent.remove(m);parent.add(merged);
 }
}
function line(parent,points,color='#ffffff',radius=.025){const mats=(parent.userData.lineMaterials??={}),mat=(mats[color]??=new THREE.MeshBasicMaterial({color}));for(let i=1;i<points.length;i++){const a=new THREE.Vector3(...points[i-1]),b=new THREE.Vector3(...points[i]),v=b.clone().sub(a),m=mesh(parent,new THREE.CylinderGeometry(radius,radius,v.length(),5),mat);m.position.copy(a.clone().add(b).multiplyScalar(.5));m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),v.normalize());}}
function tex(w,h,paint){const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;const ctx=canvas.getContext('2d');paint(ctx,w,h);const t=new THREE.CanvasTexture(canvas);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t;}
function shape(parent,geom,mat,x,y,z,sx=1,sy=1,sz=1){const m=mesh(parent,geom,mat,x,y,z);m.scale.set(sx,sy,sz);return m;}
function makeMaterial(real,color,extra={}){return real?new THREE.MeshStandardMaterial({color,roughness:.72,...extra}):new THREE.MeshToonMaterial({color,...extra});}
function label(parent,txt,color='#fff'){const t=tex(256,96,(c,w,h)=>{c.fillStyle='#10141e';c.beginPath();c.roundRect(3,4,w-6,h-8,14);c.fill();c.fillStyle=color;c.textAlign='center';c.font='bold 45px sans-serif';c.fillText(txt,w/2,63);});const s=new THREE.Sprite(new THREE.SpriteMaterial({map:t,transparent:true}));s.scale.set(1.6,.60,1);parent.add(s);return s;}
function avatar(root,character,team,real,big){
 const body=group(root),skin=makeMaterial(real,character.skin),cloth=makeMaterial(real,team.color),accent=makeMaterial(real,team.accent),dark=makeMaterial(real,'#242736'),hair=makeMaterial(real,'#1a171a'),white=makeMaterial(real,'#f7f7ec');
 const sphere=new THREE.SphereGeometry(1,16,12),limbGeom=new THREE.CapsuleGeometry(.085,.25,5,10);
 const torsoPoints=[[0,.01],[.19,.02],[.205,.09],[.205,.18],[.236,.35],[.28,.43],[.245,.48],[.115,.53],[0,.54]].map(([r,y])=>new THREE.Vector2(r,y));
 shape(body,new THREE.LatheGeometry(torsoPoints,24),cloth,0,.84,0,1,1,.72);
 shape(body,new THREE.TorusGeometry(.11,.018,7,24),accent,0,1.374,0,1,1,.82).rotation.x=PI/2;
 for(const side of [-1,1]){shape(body,new THREE.CapsuleGeometry(.024,.36,4,8),accent,side*.187,1.08,0,1,1,1);}
 shape(body,sphere,cloth,0,1.29,0,.261,.115,.17);
 shape(body,new THREE.CylinderGeometry(.20,.22,.21,12),cloth,0,.79,0,1,1,.8);
 shape(body,sphere,skin,0,1.415,0,real?.072:.10,real?.095:.13,real?.075:.10);
 const head=group(body,0,1.59,0);head.scale.setScalar(big?1.47:real?.78:.92);
 if(real){
  const sculpt=new THREE.SphereGeometry(1,32,24),pos=sculpt.attributes.position;
  for(let n=0;n<pos.count;n++){const x=pos.getX(n),y=pos.getY(n),z=pos.getZ(n);const jaw=y<-.13?1-.25*Math.abs(y+.13):1,front=z>0?Math.exp(-((x/.25)**2+((y+.08)/.35)**2))*Math.max(0,z)*.043:0;pos.setXYZ(n,x*.151*jaw,y*.193+.04,z*.144+front);}
  sculpt.computeVertexNormals();mesh(head,sculpt,skin);
 }else shape(head,sphere,skin,0,.04,0,.165,.21,.154);
 for(const side of [-1,1]){shape(head,sphere,skin,side*(real?.146:.161),.04,0,real?.027:.048,real?.055:.07,.031);shape(head,sphere,white,side*.055,.065,.135,real?.026:.039,real?.012:.024,.009);shape(head,sphere,dark,side*.055,.065,.142,.010,real?.011:.017,.008);}
 if(!real)shape(head,sphere,skin,0,.026,.15,.037,.044,.055);else shape(head,sphere,skin,0,-.005,.156,.022,.014,.019);
 shape(head,sphere,dark,0,-.055,.137,.048,.012,.013);
 if(!real)shape(head,sphere,skin,0,-.085,.095,.105,.085,.08);
 for(const side of [-1,1]){shape(head,sphere,hair,side*.054,.097,.136,.037,real?.006:.012,.008);if(!real)shape(head,sphere,skin,side*.08,.003,.105,.045,.048,.035);}
 if(real){shape(head,sphere,skin,0,-.052,.145,.037,.012,.012);}
 if(character.hair!=='bald'){const s=character.hair==='afro'?(real?1.12:1.29):character.hair==='braids'?1.07:.94;shape(head,sphere,hair,0,.19,-.025,.19*s,.12*s,.17*s);if(character.hair==='afro'&&!real)for(let i=0;i<6;i++){const a=i*PI/3;shape(head,sphere,hair,Math.cos(a)*.12,.23,Math.sin(a)*.1,.12,.115,.11);}}
 const numberMap=tex(128,128,(c,w,h)=>{c.clearRect(0,0,w,h);c.fillStyle=team.accent;c.font='bold 76px sans-serif';c.textAlign='center';c.fillText(String(character.number),64,91);});
 const numberMat=new THREE.MeshBasicMaterial({map:numberMap,transparent:true,depthWrite:false});
 for(const s of [-1,1]){const decal=mesh(body,new THREE.PlaneGeometry(.35,.35),numberMat,0,1.10,s*.186);if(s<0)decal.rotation.y=PI;}
 const arms=[],legs=[];
 for(const side of [-1,1]){
  const shoulder=group(body,side*.245,1.28,0);shape(shoulder,sphere,skin,0,-.03,0,.09,.12,.09);shape(shoulder,limbGeom,skin,0,-.18,0,1,1,1);const elbow=group(shoulder,0,-.32,0);shape(elbow,limbGeom,skin,0,-.12,0,.83,.82,.85);shape(elbow,sphere,skin,0,-.255,0,.073,.1,.065);arms.push({shoulder,elbow});
  const hip=group(body,side*.115,.78,0);shape(hip,new THREE.CylinderGeometry(.115,.10,.31,10),cloth,0,-.16,0);shape(hip,new THREE.CylinderGeometry(.117,.102,.036,10),accent,0,-.29,0);
  const knee=group(hip,0,-.32,0);shape(knee,limbGeom,skin,0,-.105,0,.91,.76,.87);shape(knee,new THREE.CylinderGeometry(.075,.081,.10,9),white,0,-.23,0);
  shape(knee,sphere,dark,0,-.314,.052,.098,.07,.17);shape(knee,sphere,accent,0,-.336,.064,.1,.035,.17);
  for(let lace=0;lace<3;lace++)shape(knee,new THREE.BoxGeometry(.11,.013,.016),white,0,-.269,.032+lace*.043);legs.push({hip,knee});
 }
 const contactMap=tex(64,64,(c,w,h)=>{let g=c.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'rgba(19,14,12,.43)');g.addColorStop(.32,'rgba(19,14,12,.24)');g.addColorStop(1,'rgba(19,14,12,0)');c.fillStyle=g;c.fillRect(0,0,w,h);});
 const shadow=shape(root,new THREE.PlaneGeometry(.69,.69),new THREE.MeshBasicMaterial({map:contactMap,transparent:true,opacity:real?.6:.84,depthWrite:false}),0,.014,0,1,1,1);shadow.rotation.x=-PI/2;shadow.castShadow=false;
 const indicator=mesh(root,new THREE.RingGeometry(.32,.39,32),new THREE.MeshBasicMaterial({color:team.accent,side:THREE.DoubleSide}));indicator.rotation.x=-PI/2;indicator.position.y=.035;indicator.visible=false;
 if(real){
  // Taller athletic silhouette: longer femur/tibia, proportionately smaller
  // head and broader shoulders, with feet still planted at the same origin.
  const hipSet=new Set(legs.map(l=>l.hip));
  for(const child of body.children){
   if(hipSet.has(child)){child.position.y+=.15;child.scale.y=1.2;}
   else child.position.y+=.15;
  }
  for(const {shoulder} of arms){shoulder.position.x*=1.09;shoulder.scale.set(1.05,1.09,1.05);}
  const height=(character.look?.h??78)/12*.24/2.0;body.scale.set(height,height,height);
 }
 for(const pivot of [head,body,...arms.flatMap(a=>[a.shoulder,a.elbow]),...legs.flatMap(l=>[l.hip,l.knee])])mergeRigidMeshes(pivot);
 return {root,body,head,arms,legs,indicator,shadow,state:null,target:new THREE.Vector3(),angle:0};
}
export class TabletopBasketballClient{
 constructor(boardRoot,config,selfPlayerId,context={}){
  this.boardRoot=boardRoot;this.config=config;this.selfPlayerId=selfPlayerId;this.context=context;this.group=group(boardRoot);this.real=config.presentation==='realistic';this.audio=new BasketballAudio({arcade:!this.real});prepareAthlete();this.preferredPreviewDist=window.innerHeight>window.innerWidth?36:27;this.preferredPreviewLookAtY=.15;this.avatars=new Map();this.quality=startsLow()?'low':'high';this.controlLabels={jump:'JUKE',shoot:'SHOOT',jumpIcon:'↻',shootIcon:'🏀',badge:''};this.clock=0;
  this._court();this._controls();this.impactFX=new BasketballImpactFX(this.group,this.config,this.real,this.audio);if(!this.real)this.arcadeHud=new BasketballArcadeHud(this.config,this.selfPlayerId);
  this.ball=mesh(this.group,new THREE.SphereGeometry(.125,32,24),makeBasketballMaterial(this.real,this.arena.reflection));
  this.ball.layers.enable(REFLECT_LAYER);
  const ballShadowMap=tex(64,64,(c,w,h)=>{const g=c.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);g.addColorStop(0,'rgba(0,0,0,.65)');g.addColorStop(.48,'rgba(0,0,0,.36)');g.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=g;c.fillRect(0,0,w,h);});
  this.ballShadow=mesh(this.group,new THREE.PlaneGeometry(.47,.47),new THREE.MeshBasicMaterial({map:ballShadowMap,transparent:true,depthWrite:false,opacity:.8}));this.ballShadow.castShadow=false;this.ballShadow.rotation.x=-PI/2;this.ballShadow.position.y=.018;

 }
 _court(){
  this.arena=this.real?buildArena(this.group,this.config,true):buildArcadeArena(this.group,this.config);
  mergeRigidMeshes(this.group);
  this.mirror=new FloorReflection(this.arena.surface,{strength:this.real?.42:.46,size:this.quality==='low'?320:this.real?640:512});
  this.ladder=new PerformanceLadder(this.context.getRenderer?.(),this.mirror,()=>this.context.onPixelRatioChange?.());
  // Only the goals, boards and lit signs belong in the floor reflection. The
  // seated crowd stays out so the second pass is cheap enough for phones.
  for(const o of this.group.children)if(o!==this.arena.surface&&o!==this.arena.grandstand&&!o.isInstancedMesh)o.traverse(q=>q.layers.enable(REFLECT_LAYER));
  this.boardRoot.traverse(o=>{if(o.isLight)o.layers.enable(REFLECT_LAYER);});
 }
 _controls(){
  // Gamepad layout. Stick (left) plus SHOOT and JUKE/BLOCK come from the shared
  // touch overlay; this adds the other two face buttons and both shoulders.
  // basketball.css arranges all four face buttons as one diamond.
  const el=document.createElement('div');this.controlElement=el;el.className='basketball-extra-controls';document.body.append(el);
  const add=(label,cls)=>{const b=document.createElement('button');b.type='button';b.className=cls;b.setAttribute('aria-label',label);
   if(cls.includes('bb-face')){const icon=document.createElement('span');icon.className='btn-icon';b.append(icon);}
   const text=document.createElement('span');text.className='btn-label';text.textContent=label;b.append(text);el.append(b);return b;};
  const action=(b,name,hold=false)=>{
   const up=e=>{e.preventDefault();b.classList.remove('pressed');if(hold)this.context.sendAction?.({action:name,active:false});};
   b.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();sound.unlock();b.setPointerCapture(e.pointerId);b.classList.add('pressed');this.context.sendAction?.({action:name,active:true});});
   for(const ev of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(ev,up);return b;};
  action(add('PASS','bb-face bb-pass'),'pass');action(add('SWITCH','bb-face bb-switch'),'switch');
  this.turboButton=action(add('TURBO','bb-shoulder bb-turbo'),'turbo',true);
  if(this.config.teamSize===5)action(add('SUB','bb-shoulder bb-sub'),'substitute');
  const camera=document.createElement('button');camera.type='button';camera.textContent='TV CAM';camera.title='Switch between tabletop and broadcast camera (3D preview only)';camera.className='bb-shoulder basketball-camera-option';
  camera.addEventListener('click',()=>{this.broadcastCamera=!this.broadcastCamera;camera.textContent=this.broadcastCamera?'TABLE':'TV CAM';camera.setAttribute('aria-pressed',String(!!this.broadcastCamera));});
  camera.setAttribute('aria-pressed','false');el.append(camera);this.cameraButton=camera;
  this.keyDown=e=>{if(e.repeat||/INPUT|TEXTAREA|SELECT/.test(e.target?.tagName))return;const action={KeyE:'pass',ShiftLeft:'turbo',ShiftRight:'turbo',KeyQ:'switch',KeyR:'substitute'}[e.code];if(action)this.context.sendAction?.({action,active:true});};
  this.keyUp=e=>{if(e.code==='ShiftLeft'||e.code==='ShiftRight')this.context.sendAction?.({action:'turbo',active:false});};window.addEventListener('keydown',this.keyDown);window.addEventListener('keyup',this.keyUp);
 }
 applyState(s){this.state=s;for(const p of s.players){let v=this.avatars.get(p.id);const idx=p.characterIndex??p.index;if(v&&v.characterIndex!==idx){if(v.rig)disposeAthleteRig(v.rig);this._disposeObject(v.root);this.avatars.delete(p.id);v=null;}if(!v){const team=this.config.teams[p.team],character=team.players[idx];v=avatar(group(this.group,p.x,0,p.z),character,team,this.real,this.config.bigHeads);v.characterIndex=idx;this.avatars.set(p.id,v);v.root.traverse(o=>o.layers.enable(REFLECT_LAYER));v.shadow.layers.disable(REFLECT_LAYER);v.indicator.layers.disable(REFLECT_LAYER);}if(athleteReady()&&!v.rig&&!this.rigUnavailable){const team=this.config.teams[p.team],character=team.players[idx];const attachment=group(v.root);try{v.rig=createAthleteRig(attachment,character,team,this.config.bigHeads,this.real,p.team===1,this.quality);if(v.rig){v.rig.rimZ=this.config.court.hoopZ;v.body.visible=false;attachment.traverse(o=>o.layers.enable(REFLECT_LAYER));}}catch(error){v.root.remove(attachment);this.rigUnavailable=true;console.warn('Trademarked Basketball League Live Jam Dos Mil Veintisiete rig fallback:',error);}}v.state=p;v.target.set(p.x,0,p.z);v.indicator.visible=p.controllerId===this.selfPlayerId;}
  this.handle||=new BallHandle(this.real);this.ballView=this.handle.present(s,id=>this.avatars.get(id)?.rig?.height);this._react(s);this.arena.crowd.handle(s);this.ballTarget=new THREE.Vector3(this.ballView.x,this.ballView.y,this.ballView.z);
  const me=s.players.find(p=>p.controllerId===this.selfPlayerId),owns=me?.id===s.ball.owner;
  this.controlElement.style.display=me&&s.phase==='playing'&&!document.body.classList.contains('play-ui-hidden')?'block':'none';
  this.turboButton.style.setProperty('--fill',Math.round((me?.stamina??1)*100)+'%');
  const shootButton=document.getElementById('shootBtn');shootButton?.style.setProperty('--charge',(owns?me?.charge||0:0).toFixed(3));
  this.controlLabels={jump:owns?'JUKE':'BLOCK',shoot:owns?'SHOOT':'STEAL',jumpIcon:owns?'↻':'✋',shootIcon:owns?'🏀':'⇄',armed:owns,badge:me?(owns&&me.charge>0?'RELEASE':''):'WATCHING'};
  for(const clock of this.arena.clocks)clock.update(s.shotClock);
  this.arcadeHud?.update(s);this.audio.update(s);this.impactFX.handleEvent(s,this.arena.clocks);
 }
 // Everyone on the floor reacts to a basket, a stop or the final horn.
 _react(s){
  const e=s.event;if(!e||e.id===this.lastReaction)return;const first=this.lastReaction===undefined;this.lastReaction=e.id;if(first)return;
  for(const [id,kind,delay] of reactionsFor(e,s.players)){const rig=this.avatars.get(id)?.rig;if(rig)rig.reaction={kind,at:this.clock+delay};}
 }
 getHudPlayers(s){const mm=Math.floor(s.clock/60),ss=String(Math.ceil(s.clock)%60).padStart(2,'0');return this.config.teams.map((t,i)=>({id:'team-'+i,name:t.name+' '+s.score[i]+(i===0?' · '+mm+':'+ss:' · '+Math.ceil(s.shotClock)+'s'),color:t.color,hp:s.score[i],maxHp:this.config.scoreLimit,alive:true}));}
 update(dt){if(document.body.classList.contains('play-ui-hidden'))this.controlElement.style.visibility='hidden';else this.controlElement.style.visibility='visible';this.clock+=dt;this.ladder.tick(dt);const a=1-Math.exp(-dt*16);for(const v of this.avatars.values()){const p=v.state;if(!p)continue;v.root.position.lerp(v.target,a);let angle=p.angle-v.root.rotation.y;angle=Math.atan2(Math.sin(angle),Math.cos(angle));v.root.rotation.y+=angle*a;if(v.rig){const owns=this.state?.ball.owner===p.id,defending=this.state?.possess!==p.team;v.rig.hand=this.handle.hand(p.id,p.action);updateFace(v.rig,p,this.clock,dt,{owns,defending});animateAthlete(v.rig,p,this.clock,this.state?.ball.owner===p.id,this.state?.possess!==p.team,this.ballView);this.audio.setMotionContacts?.(p.id,!!v.rig.model?.userData?.recordedMotion);for(const f of v.rig.footContacts||[])this.audio.footContact?.(p,f.strength,f.squeak);continue;}this.audio.setMotionContacts?.(p.id,false);const speed=Math.hypot(p.vx,p.vz),run=Math.min(1,speed/3),t=this.clock*(5+speed*.9)+p.index;let jump=0;
    if(['shoot','dunk','block'].includes(p.action))jump=Math.sin(Math.min(1,p.actionTime/.5)*PI/2)*(p.action==='dunk'?.62:.28);
    v.body.position.y=jump-(this.real?.032:0)+Math.abs(Math.sin(t))*run*.025;v.body.rotation.x=-(this.real?.045:0)-run*.10;v.body.rotation.z=p.action==='juke'||p.action==='spin'?Math.sin(this.clock*16)*.2:0;
    for(let j=0;j<2;j++){const sign=j?-1:1,swing=Math.sin(t)*sign*run;v.legs[j].hip.rotation.x=swing*.52-(this.real?.13:.05);v.legs[j].knee.rotation.x=Math.max(0,-swing)*.55+(this.real?.19:.05);v.arms[j].shoulder.rotation.x=-swing*.44-.15;v.arms[j].shoulder.rotation.z=sign*.12;v.arms[j].elbow.rotation.x=-.4;
      if(['shoot','dunk','block'].includes(p.action)){v.arms[j].shoulder.rotation.x=-2.7;v.arms[j].elbow.rotation.x=-.16;}else if(p.action==='pass'){v.arms[j].shoulder.rotation.x=-1.35;v.arms[j].elbow.rotation.x=-.15;}else if(this.state?.ball.owner===p.id&&j===0){v.arms[j].shoulder.rotation.x=-.55+Math.sin(t*2)*.2;v.arms[j].elbow.rotation.x=-.45;}
    }
   }
   if(this.ballTarget){this.ball.position.lerp(this.ballTarget,Math.min(1,a*1.8));this.ball.rotation.x+=dt*4;this.ball.rotation.z+=dt*2;this.ballShadow.position.x=this.ball.position.x;this.ballShadow.position.z=this.ball.position.z;}
   this.arena.crowd.update(dt,this.ballTarget);this.impactFX.update(dt,this.state,this.ball.position,this.avatars,this.arena.clocks);
   this.audio.setViewYaw?.(this.context.getViewYaw?.());
   this._updateBroadcast(dt);
 }
 _updateBroadcast(dt){
  const preview=!!this.context.isPreview?.();if(this.cameraButton)this.cameraButton.style.display=preview?'':'none';
  const enabled=preview&&this.broadcastCamera;
  this.arena.grandstand.visible=!!enabled;
  if(!enabled){this.previewView=null;return;}
  const ball=this.ballTarget||this.ball.position,z=Math.max(-this.config.court.hoopZ,Math.min(this.config.court.hoopZ,ball.z));
  const portrait=window.innerHeight>window.innerWidth;
  this.previewView??={eye:new THREE.Vector3(10,6,z),target:new THREE.Vector3(0,.8,z),sky:this.real?0x10131c:0x080518};
  const small=this.config.teamSize===2;const k=1-Math.exp(-dt*3.2),eye=new THREE.Vector3(portrait?12.3:this.real?(small?7.8:9.3):(small?7.0:8.5),portrait?8.6:this.real?(small?3.45:4.4):(small?3.28:3.8),(portrait?z:z*.96)+(this.real?1.1:.35));
  const shake=this.impactFX.shake;eye.y+=Math.sin(this.clock*55)*shake*.25;eye.z+=Math.sin(this.clock*47)*shake*.27;this.previewView.eye.lerp(eye,k);this.previewView.target.lerp(new THREE.Vector3(Math.max(-2.7,Math.min(2.7,ball.x*.55)),.93,portrait?z:z*.91),k);
 }
 _disposeObject(o){o.parent?.remove(o);const materials=new Set(),geos=new Set(),textures=new Set();o.traverse(q=>{if(q.geometry)geos.add(q.geometry);for(const m of (Array.isArray(q.material)?q.material:[q.material]))if(m){materials.add(m);if(m.map)textures.add(m.map);if(m.roughnessMap)textures.add(m.roughnessMap);if(m.normalMap)textures.add(m.normalMap);}});for(const g of geos)g.dispose();for(const m of materials)m.dispose();for(const t of textures)t.dispose();}
 dispose(){this.ladder.dispose();this.mirror.dispose();this.arcadeHud?.dispose();this.impactFX.dispose();this.audio.dispose();this.arena.reflection.dispose();for(const v of this.avatars.values())if(v.rig)disposeAthleteRig(v.rig);window.removeEventListener('keydown',this.keyDown);window.removeEventListener('keyup',this.keyUp);this.controlElement.remove();document.getElementById('shootBtn')?.style.removeProperty('--charge');this.boardRoot.remove(this.group);const materials=new Set(),geos=new Set(),textures=new Set();this.group.traverse(o=>{if(o.geometry)geos.add(o.geometry);for(const m of (Array.isArray(o.material)?o.material:[o.material]))if(m){materials.add(m);if(m.map)textures.add(m.map);if(m.roughnessMap)textures.add(m.roughnessMap);if(m.normalMap)textures.add(m.normalMap);}});for(const g of geos)g.dispose();for(const m of materials)m.dispose();for(const t of textures)t.dispose();}
}
