import * as THREE from '../../vendor/three/three.module.js';
import { sound } from '../audio.js';

const PI=Math.PI;
const VENUES={toros:{name:'IRON FOUNDRY',apron:'#3b1723',wood:'#d3a47c',wall:'#6b2734',trim:'#ffcc83'},quasars:{name:'ORBIT ARENA',apron:'#102d49',wood:'#efd099',wall:'#164776',trim:'#f6cd61'},spectres:{name:'RAINLINE PAVILION',apron:'#163e36',wood:'#b68b55',wall:'#245344',trim:'#f6cf53'},waves:{name:'SUNSET FORUM',apron:'#3b2855',wood:'#f2af75',wall:'#5b3382',trim:'#ffd353'}};
function mesh(parent,geometry,material,x=0,y=0,z=0){const m=new THREE.Mesh(geometry,material);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
function group(parent,x=0,y=0,z=0){const g=new THREE.Group();g.position.set(x,y,z);parent.add(g);return g;}

// Bake pieces sharing a material into one mesh within each rigid joint.
// The articulated pivot groups remain independent; this reduces mobile draw calls.
function mergeRigidMeshes(parent){
 const buckets=new Map();
 for(const m of parent.children){if(!m.isMesh||Array.isArray(m.material)||!m.geometry?.attributes?.position||!m.geometry.attributes.normal||!m.geometry.attributes.uv)continue;const list=buckets.get(m.material)||[];list.push(m);buckets.set(m.material,list);}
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
 const shadow=shape(root,new THREE.CircleGeometry(.34,24),new THREE.MeshBasicMaterial({color:'#151326',transparent:true,opacity:.27,depthWrite:false}),0,.012,0,1,1,1);shadow.rotation.x=-PI/2;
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
  const height=character.role==='C'?1.06:character.role==='G'?.97:1.02;body.scale.set(1.05,height,1.02);
 }
 for(const pivot of [head,body,...arms.flatMap(a=>[a.shoulder,a.elbow]),...legs.flatMap(l=>[l.hip,l.knee])])mergeRigidMeshes(pivot);
 return {root,body,head,arms,legs,indicator,shadow,state:null,target:new THREE.Vector3(),angle:0};
}
export class TabletopBasketballClient{
 constructor(boardRoot,config,selfPlayerId,context={}){
  this.boardRoot=boardRoot;this.config=config;this.selfPlayerId=selfPlayerId;this.context=context;this.group=group(boardRoot);this.real=config.presentation==='realistic';this.preferredPreviewDist=window.innerHeight>window.innerWidth?31:24;this.preferredPreviewLookAtY=.15;this.avatars=new Map();this.lastEvent=null;this.fx=[];this.controlLabels={jump:'JUKE',shoot:'SHOOT',jumpIcon:'↻',shootIcon:'🏀',badge:''};this.clock=0;
  this._court();this._controls();
  this.ball=mesh(this.group,new THREE.SphereGeometry(.15,24,18),makeMaterial(this.real,'#cc6b27'));
  const seamMat=new THREE.MeshBasicMaterial({color:'#3f2416'});
  for(const rot of [0,PI/2]){const s=mesh(this.ball,new THREE.TorusGeometry(.151,.006,5,32),seamMat);s.rotation.y=rot;}
  this.ballShadow=mesh(this.group,new THREE.CircleGeometry(.17,20),new THREE.MeshBasicMaterial({color:'#211b18',opacity:.27,transparent:true,depthWrite:false}));this.ballShadow.rotation.x=-PI/2;this.ballShadow.position.y=.018;
 }
 _court(){const {width:w,depth:d,hoopZ,rimY,three}=this.config.court;const a=this.config.teams[0],b=this.config.teams[1];const real=this.real;const venue=VENUES[a.id]||VENUES.toros;
  const floorTexture=tex(1024,1536,(c,W,H)=>{let seed=5;const rand=()=>((seed=(seed*16807)%2147483647)/2147483647);c.fillStyle='#d5a265';c.fillRect(0,0,W,H);
   for(let x=0;x<W;x+=20)for(let y=-Math.floor(rand()*70);y<H;y+=75+Math.floor(rand()*95)){const len=70+Math.floor(rand()*100),tone=Math.floor(rand()*35)+178;c.fillStyle='rgb('+ (tone+20)+','+(tone-12)+','+(tone-58)+')';c.fillRect(x,y,19,len);c.fillStyle='rgba(61,35,12,.18)';c.fillRect(x,y,1,len);c.strokeStyle='rgba(94,52,14,.10)';for(let j=0;j<4;j++){const xx=x+rand()*17;c.beginPath();c.moveTo(xx,y);c.lineTo(xx+rand()*2,y+len-3);c.stroke();}}
   const sx=W/w,sz=H/d;const X=x=>(x+w/2)*sx,Z=z=>(z+d/2)*sz;
   c.lineWidth=5;c.strokeStyle=real?'#f9f1d9':'#fff7e4';c.strokeRect(14,14,W-28,H-28);c.beginPath();c.moveTo(14,H/2);c.lineTo(W-14,H/2);c.stroke();c.beginPath();c.ellipse(W/2,H/2,sx*1.45,sz*1.45,0,0,2*PI);c.stroke();
   for(const side of [-1,1]){const t=side===1?a:b,base=side*d/2,ft=side*(hoopZ-3.1),start=Math.min(Z(base),Z(ft)),height=Math.abs(Z(base)-Z(ft));c.globalAlpha=.77;c.fillStyle=t.color;c.fillRect(X(-1.8),start,sx*3.6,height);c.globalAlpha=1;c.strokeRect(X(-1.8),start,sx*3.6,height);c.beginPath();c.ellipse(X(0),Z(ft),sx*1.18,sz*1.18,0,0,2*PI);c.stroke();c.beginPath();c.ellipse(X(0),Z(side*hoopZ),sx*three,sz*three,0,side===1?PI:0,side===1?2*PI:PI);c.stroke();c.fillStyle=t.accent;c.font='bold 38px sans-serif';c.textAlign='center';c.save();c.translate(W/2,Z(side*(d/2-.23)));if(side===1)c.rotate(PI);c.fillText(t.name.toUpperCase(),0,12);c.restore();}
   c.fillStyle=venue.apron;c.textAlign='center';c.font='900 50px sans-serif';c.fillText('RIM RIVALS',W/2,H/2+18);c.font='600 19px sans-serif';c.fillText(venue.name,W/2,H/2+46);
  });this.floorTexture=floorTexture;
  const floor=mesh(this.group,new THREE.BoxGeometry(w,.17,d),[makeMaterial(real,'#232b39'),makeMaterial(real,'#232b39'),makeMaterial(real,'#fff',{map:floorTexture}),makeMaterial(real,'#232b39'),makeMaterial(real,'#232b39'),makeMaterial(real,'#232b39')],0,-.085,0);
  // Low arena surrounds, preserving sightlines and touch controls from every side.
  const apron=makeMaterial(real,venue.apron),rail=makeMaterial(real,venue.wall),trim=makeMaterial(real,venue.trim);
  mesh(this.group,new THREE.BoxGeometry(w+1.2,.13,d+1.2),apron,0,-.24,0);
  const stand=group(this.group),crowdMats=[makeMaterial(real,a.accent),makeMaterial(real,a.color),makeMaterial(real,'#64748b')],crowdSkin=['#a9683f','#dbb098','#714b35'].map(color=>makeMaterial(real,color));
  for(const side of [-1,1]){
   for(let level=0;level<3;level++)mesh(stand,new THREE.BoxGeometry(.29,.16+level*.11,d-1.4),rail,side*(w/2+.28+level*.27),.02+level*.065,0);
   for(let j=0;j<7;j++)mesh(stand,new THREE.BoxGeometry(.025,.13,1.5),trim,side*(w/2+.09),.095,-6+j*2);
   for(let j=0;j<17;j++){
    const z=-8+j;const crowdColor=crowdMats[j%3===0?0:j%2===0?1:2];
    shape(stand,new THREE.CapsuleGeometry(.065,.12,3,6),crowdColor,side*(w/2+.75),.43,z);
    shape(stand,new THREE.SphereGeometry(.072,8,6),crowdSkin[j%3],side*(w/2+.75),.59,z);
   }
  }
  const signage=tex(512,96,(ctx,W,H)=>{ctx.fillStyle=venue.apron;ctx.fillRect(0,0,W,H);ctx.fillStyle=venue.trim;ctx.font='bold 52px sans-serif';ctx.textAlign='center';ctx.fillText(venue.name,W/2,67);});
  for(const side of [-1,1]){const board=mesh(this.group,new THREE.PlaneGeometry(6,.58),new THREE.MeshBasicMaterial({map:signage,side:THREE.DoubleSide}),0,.28,side*(d/2+.28));if(side===1)board.rotation.y=PI;}
  const steel=makeMaterial(real,'#c4cbd2'),orange=makeMaterial(real,'#ff6932'),dark=makeMaterial(real,'#283040');
  for(const side of [-1,1]){
    const z=side*hoopZ;mesh(this.group,new THREE.BoxGeometry(.64,.16,1.2),dark,0,.08,z+side*.95);mesh(this.group,new THREE.CylinderGeometry(.09,.13,rimY+.36,12),steel,0,(rimY+.36)/2,z+side*.95);mesh(this.group,new THREE.BoxGeometry(.16,.12,.6),steel,0,rimY+.20,z+side*.65);
    const back=mesh(this.group,new THREE.BoxGeometry(1.78,.81,.07),new THREE.MeshStandardMaterial({color:'#e9f4ff',transparent:true,opacity:.72,roughness:.18}),0,rimY+.24,z+side*.39);
    const outline=[[-.89,rimY-.165,z+side*.32],[.89,rimY-.165,z+side*.32],[.89,rimY+.645,z+side*.32],[-.89,rimY+.645,z+side*.32],[-.89,rimY-.165,z+side*.32]];line(this.group,outline,'#f8f8f8',.022);
    line(this.group,[[-.29,rimY,z+side*.32],[.29,rimY,z+side*.32],[.29,rimY+.4,z+side*.32],[-.29,rimY+.4,z+side*.32],[-.29,rimY,z+side*.32]],'#e05437',.018);
    const rim=mesh(this.group,new THREE.TorusGeometry(.27,.025,8,36),orange,0,rimY,z);rim.rotation.x=PI/2;
    for(let j=0;j<8;j++){const th=j*PI/4,next=th+PI/4;line(this.group,[[Math.cos(th)*.26,rimY,z+Math.sin(th)*.26],[Math.cos(th+.25)*.18,rimY-.3,z+Math.sin(th+.25)*.18]],'#f7f4eb',.009);line(this.group,[[Math.cos(th)*.26,rimY,z+Math.sin(th)*.26],[Math.cos(next-.25)*.18,rimY-.3,z+Math.sin(next-.25)*.18]],'#f7f4eb',.009);}
   }
   mergeRigidMeshes(stand);mergeRigidMeshes(this.group);
 }
 _controls(){const el=document.createElement('div');el.style.cssText='position:fixed;z-index:30;bottom:calc(env(safe-area-inset-bottom,0px) + 122px);left:50%;transform:translateX(-50%);display:flex;gap:6px;pointer-events:auto;';this.controlElement=el;el.className='basketball-extra-controls';document.body.append(el);const add=(label,action,hold=false)=>{const b=document.createElement('button');b.textContent=label;b.type='button';b.style.cssText='touch-action:none;min-height:40px;padding:6px 10px;border:1px solid #94a3b8;border-radius:10px;background:#121c2bea;color:white;font:700 11px system-ui;';b.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();sound.unlock();b.setPointerCapture(e.pointerId);this.context.sendAction?.({action,active:true});});if(hold)for(const ev of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(ev,e=>{e.preventDefault();this.context.sendAction?.({action,active:false});});el.append(b);return b;};
  add('PASS','pass');add('TURBO','turbo',true);add('SWITCH','switch');if(this.config.teamSize===5)add('SUB','substitute');
  this.keyDown=e=>{if(e.repeat||/INPUT|TEXTAREA|SELECT/.test(e.target?.tagName))return;const action={KeyE:'pass',ShiftLeft:'turbo',ShiftRight:'turbo',KeyQ:'switch',KeyR:'substitute'}[e.code];if(action)this.context.sendAction?.({action,active:true});};
  this.keyUp=e=>{if(e.code==='ShiftLeft'||e.code==='ShiftRight')this.context.sendAction?.({action:'turbo',active:false});};window.addEventListener('keydown',this.keyDown);window.addEventListener('keyup',this.keyUp);
 }
 applyState(s){this.state=s;for(const p of s.players){let v=this.avatars.get(p.id);const idx=p.characterIndex??p.index;if(v&&v.characterIndex!==idx){this._disposeObject(v.root);this.avatars.delete(p.id);v=null;}if(!v){const team=this.config.teams[p.team],character=team.players[idx];v=avatar(group(this.group,p.x,0,p.z),character,team,this.real,this.config.bigHeads);v.characterIndex=idx;this.avatars.set(p.id,v);}v.state=p;v.target.set(p.x,0,p.z);v.indicator.visible=p.controllerId===this.selfPlayerId;}
  this.ballTarget=new THREE.Vector3(s.ball.x,s.ball.y,s.ball.z);
  const me=s.players.find(p=>p.controllerId===this.selfPlayerId),owns=me?.id===s.ball.owner;
  this.controlElement.style.display=me&&s.phase==='playing'&&!document.body.classList.contains('play-ui-hidden')?'flex':'none';
  this.controlLabels={jump:owns?'JUKE':'BLOCK',shoot:owns?'SHOOT':'STEAL',jumpIcon:owns?'↻':'✋',shootIcon:owns?'🏀':'⇄',armed:owns,badge:me?(owns&&me.charge>0?'RELEASE '+Math.round(me.charge*100)+'%':'TURBO '+Math.round(me.stamina*100)+'%'):'SPECTATOR'};
  if(s.event?.id!==this.lastEvent){this.lastEvent=s.event?.id;if(s.event?.type==='score'){sound.playBounce();sound.playNoise({duration:.15,freq:1800,gain:.05});if(!this.real)this._celebrate(s.event.team,s.event.dunk);}else if(s.event?.type==='shot'||s.event?.type==='dunk')sound.playJump();else if(s.event?.type==='miss'||s.event?.type==='steal')sound.playBounce();}
 }
 getHudPlayers(s){const mm=Math.floor(s.clock/60),ss=String(Math.ceil(s.clock)%60).padStart(2,'0');return this.config.teams.map((t,i)=>({id:'team-'+i,name:t.name+' '+s.score[i]+(i===0?' · '+mm+':'+ss:' · '+Math.ceil(s.shotClock)+'s'),color:t.color,hp:s.score[i],maxHp:this.config.scoreLimit,alive:true}));}
 update(dt){if(document.body.classList.contains('play-ui-hidden'))this.controlElement.style.visibility='hidden';else this.controlElement.style.visibility='visible';this.clock+=dt;const a=1-Math.exp(-dt*16);for(const v of this.avatars.values()){const p=v.state;if(!p)continue;v.root.position.lerp(v.target,a);let angle=p.angle-v.root.rotation.y;angle=Math.atan2(Math.sin(angle),Math.cos(angle));v.root.rotation.y+=angle*a;const speed=Math.hypot(p.vx,p.vz),run=Math.min(1,speed/3),t=this.clock*(5+speed*.9)+p.index;let jump=0;
    if(['shoot','dunk','block'].includes(p.action))jump=Math.sin(Math.min(1,p.actionTime/.5)*PI/2)*(p.action==='dunk'?.62:.28);
    v.body.position.y=jump-(this.real?.032:0)+Math.abs(Math.sin(t))*run*.025;v.body.rotation.x=-(this.real?.045:0)-run*.10;v.body.rotation.z=p.action==='juke'||p.action==='spin'?Math.sin(this.clock*16)*.2:0;
    for(let j=0;j<2;j++){const sign=j?-1:1,swing=Math.sin(t)*sign*run;v.legs[j].hip.rotation.x=swing*.52-(this.real?.13:.05);v.legs[j].knee.rotation.x=Math.max(0,-swing)*.55+(this.real?.19:.05);v.arms[j].shoulder.rotation.x=-swing*.44-.15;v.arms[j].shoulder.rotation.z=sign*.12;v.arms[j].elbow.rotation.x=-.4;
      if(['shoot','dunk','block'].includes(p.action)){v.arms[j].shoulder.rotation.x=-2.7;v.arms[j].elbow.rotation.x=-.16;}else if(p.action==='pass'){v.arms[j].shoulder.rotation.x=-1.35;v.arms[j].elbow.rotation.x=-.15;}else if(this.state?.ball.owner===p.id&&j===0){v.arms[j].shoulder.rotation.x=-.55+Math.sin(t*2)*.2;v.arms[j].elbow.rotation.x=-.45;}
    }
   }
   for(let j=this.fx.length-1;j>=0;j--){const fx=this.fx[j];fx.life-=dt;fx.m.position.addScaledVector(fx.v,dt);fx.v.y-=3*dt;fx.m.material.opacity=Math.max(0,fx.life/.65);if(fx.life<=0){this._disposeObject(fx.m);this.fx.splice(j,1);}}
   if(this.ballTarget){this.ball.position.lerp(this.ballTarget,Math.min(1,a*1.8));this.ball.rotation.x+=dt*4;this.ball.rotation.z+=dt*2;this.ballShadow.position.x=this.ball.position.x;this.ballShadow.position.z=this.ball.position.z;}
 }
 _celebrate(team,dunk){const z=this.config.court.hoopZ*(team===0?1:-1),color=this.config.teams[team].accent;for(let i=0;i<(dunk?18:10);i++){const theta=i*2*PI/10,m=mesh(this.group,new THREE.IcosahedronGeometry(.055,0),new THREE.MeshBasicMaterial({color,transparent:true,opacity:1,depthWrite:false}),0,this.config.court.rimY,z);this.fx.push({m,v:new THREE.Vector3(Math.cos(theta)*1.2,1+Math.sin(theta*3)*.4,Math.sin(theta)*1.2),life:.65});}}
 _disposeObject(o){o.parent?.remove(o);const materials=new Set(),geos=new Set(),textures=new Set();o.traverse(q=>{if(q.geometry)geos.add(q.geometry);for(const m of (Array.isArray(q.material)?q.material:[q.material]))if(m){materials.add(m);if(m.map)textures.add(m.map);}});for(const g of geos)g.dispose();for(const m of materials)m.dispose();for(const t of textures)t.dispose();}
 dispose(){window.removeEventListener('keydown',this.keyDown);window.removeEventListener('keyup',this.keyUp);this.controlElement.remove();this.boardRoot.remove(this.group);const materials=new Set(),geos=new Set(),textures=new Set();this.group.traverse(o=>{if(o.geometry)geos.add(o.geometry);for(const m of (Array.isArray(o.material)?o.material:[o.material]))if(m){materials.add(m);if(m.map)textures.add(m.map);}});for(const g of geos)g.dispose();for(const m of materials)m.dispose();for(const t of textures)t.dispose();}
}
