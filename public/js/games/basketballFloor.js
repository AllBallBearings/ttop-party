import * as THREE from '../../vendor/three/three.module.js';
import {CORNER_BREAK} from '../shared/basketballCourtSpec.js';

// Hardwood, markings, original team marks and the reflective finish, shared by
// both presentations. The painted map covers the apron as well as the court.
const TAU=Math.PI*2;
export const REFLECT_LAYER=1;
function random(seed){return ()=>((seed=(seed*16807)%2147483647)/2147483647);}
const clampByte=v=>Math.round(Math.min(255,Math.max(0,v)));
const tone=(base,d)=>'rgb('+base.map(v=>clampByte(v+d)).join(',')+')';

// Original marks: simple geometric emblems drawn in a unit circle, y up-screen.
const marks={
 // Foundry gear with a T-beam whose arms sweep upward.
 toros(c,fg,bg){
  c.fillStyle=fg;c.beginPath();
  for(let i=0;i<48;i++){const a=i*TAU/48,r=(i%4<2)?.86:.74;c.lineTo(Math.cos(a)*r,Math.sin(a)*r);}
  c.closePath();c.fill();c.fillStyle=bg;c.beginPath();c.arc(0,0,.62,0,TAU);c.fill();
  c.strokeStyle=fg;c.lineWidth=.17;c.lineCap='butt';c.lineJoin='round';
  c.beginPath();c.moveTo(-.44,-.36);c.quadraticCurveTo(-.40,-.12,-.14,-.12);c.lineTo(.14,-.12);c.quadraticCurveTo(.40,-.12,.44,-.36);c.stroke();
  c.lineWidth=.20;c.beginPath();c.moveTo(0,-.14);c.lineTo(0,.48);c.stroke();
 },
 // Four-point star crossed by a broken orbit.
 quasars(c,fg){
  c.fillStyle=fg;c.beginPath();
  for(let i=0;i<8;i++){const a=i*TAU/8-TAU/4,r=i%2?.17:.78;c.lineTo(Math.cos(a)*r,Math.sin(a)*r);}
  c.closePath();c.fill();c.strokeStyle=fg;c.lineWidth=.085;
  c.beginPath();c.ellipse(0,0,.82,.30,-.42,.35,Math.PI-.35);c.stroke();
  c.beginPath();c.ellipse(0,0,.82,.30,-.42,Math.PI+.35,TAU-.35);c.stroke();
 },
 // Lantern: stacked chevrons around a flame-shaped drop.
 spectres(c,fg){
  c.strokeStyle=fg;c.lineWidth=.12;c.lineJoin='miter';
  for(const k of [0,1]){const r=.82-k*.24;c.beginPath();c.moveTo(-r*.72,r*.30);c.lineTo(-r*.72,-r*.35);c.lineTo(0,-r);c.lineTo(r*.72,-r*.35);c.lineTo(r*.72,r*.30);c.stroke();}
  c.fillStyle=fg;c.beginPath();c.moveTo(0,-.30);c.bezierCurveTo(.34,.10,.28,.52,0,.56);c.bezierCurveTo(-.28,.52,-.34,.10,0,-.30);c.fill();
 },
 // Half sun over three swells.
 waves(c,fg){
  c.fillStyle=fg;c.beginPath();c.arc(0,-.04,.46,Math.PI,TAU);c.fill();c.strokeStyle=fg;c.lineWidth=.105;c.lineCap='round';
  for(let i=0;i<3;i++){const y=.16+i*.24,w=.72-i*.13;c.beginPath();c.moveTo(-w,y);c.bezierCurveTo(-w*.5,y-.2,-w*.2,y+.2,0,y);c.bezierCurveTo(w*.2,y-.2,w*.5,y+.2,w,y);c.stroke();}
 },
};
export function drawTeamMark(c,team,x,y,r,fg,bg){
 c.save();c.translate(x,y);c.scale(r,r);(marks[team.id]||marks.toros)(c,fg,bg);c.restore();
}

function hardwood(c,W,H,px,wood,style){
 // 2 1/4 in strips running baseline to baseline, with subtle board-to-board
 // variation. High contrast between strips reads as laminate, not maple.
 const r=random(4207),strip=Math.max(3,px*.045*(style==='arcade'?2.1:1.5)),spread=style==='arcade'?24:15;
 c.fillStyle=tone(wood,0);c.fillRect(0,0,W,H);
 for(let x=0;x<W;x+=strip){
  for(let y=-r()*px*1.6;y<H;){
   const len=px*(.7+r()*1.7),d=(r()+r()-1)*spread;
   c.fillStyle=tone(wood,d);c.fillRect(x,y,strip+.5,len);
   for(let k=0;k<3;k++){c.fillStyle=k?'rgba(96,56,24,.05)':'rgba(255,240,214,.07)';c.fillRect(x+r()*strip,y,.5+r()*.9,len);}
   c.fillStyle='rgba(58,32,14,.20)';c.fillRect(x,y,strip,.8);
   y+=len;
  }
  c.fillStyle='rgba(58,32,14,.13)';c.fillRect(x,0,.7,H);
 }
}

/**
 * @param o.court engine COURT; o.teams both teams; o.style 'arcade'|'realistic'
 * @param o.wood [r,g,b]; o.line line colour; o.apron apron colour; o.lane(side) lane colour
 */
export function paintFloor(o){
 const {court:C,teams,style}=o,FW=C.width+C.apronSide*2,FD=C.depth+C.apronEnd*2;
 const W=1536,H=Math.round(W*FD/FW),px=W/FW,canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
 const c=canvas.getContext('2d'),X=x=>(x+FW/2)*px,Z=z=>(z+FD/2)*px,home=teams[0];
 hardwood(c,W,H,px,o.wood,style);
 // Apron frame, leaving the playing surface as wood.
 c.fillStyle=o.apron;
 c.fillRect(0,0,W,Z(-C.depth/2));c.fillRect(0,Z(C.depth/2),W,H);
 c.fillRect(0,0,X(-C.width/2),H);c.fillRect(X(C.width/2),0,W,H);
 if(o.keyline){c.strokeStyle=o.keyline;c.lineWidth=px*.05;const g=px*.13;c.strokeRect(X(-C.width/2)-g,Z(-C.depth/2)-g,C.width*px+2*g,C.depth*px+2*g);}
 const line=px*FT2,seg=(...p)=>{c.beginPath();c.moveTo(X(p[0]),Z(p[1]));for(let i=2;i<p.length;i+=2)c.lineTo(X(p[i]),Z(p[i+1]));c.stroke();};
 const arc=(x,z,r,a,b)=>{c.beginPath();c.arc(X(x),Z(z),r*px,a,b);c.stroke();};
 // Lanes first so every line sits on top of the paint.
 for(const s of [-1,1]){
  c.fillStyle=o.lane(s);c.fillRect(X(-C.laneHalf),Math.min(Z(s*C.depth/2),Z(s*C.freeThrowZ)),C.laneHalf*2*px,(C.depth/2-C.freeThrowZ)*px);
 }
 // Centre mark, turned to read upright from the main TV sideline (+x).
 c.save();c.translate(X(0),Z(0));c.rotate(-Math.PI/2);
 const R=px*C.circle*1.42;
 c.fillStyle=home.color;c.beginPath();c.arc(0,0,R,0,TAU);c.fill();
 c.lineWidth=R*.05;c.strokeStyle=home.accent;c.beginPath();c.arc(0,0,R*.93,0,TAU);c.stroke();
 drawTeamMark(c,home,0,0,R*.86,home.accent,home.color);
 c.restore();
 c.strokeStyle=o.line;c.lineWidth=line;c.lineCap='butt';
 c.strokeRect(X(-C.width/2),Z(-C.depth/2),C.width*px,C.depth*px);
 seg(-C.width/2,0,C.width/2,0);
 arc(0,0,C.circle,0,TAU);
 for(const s of [-1,1]){
  const base=s*C.depth/2,ftz=s*C.freeThrowZ,rim=s*C.hoopZ,toCourt=s>0?Math.PI:0;
  seg(-C.laneHalf,base,-C.laneHalf,ftz,C.laneHalf,ftz,C.laneHalf,base);
  arc(0,ftz,C.circle,toCourt,toCourt+Math.PI);
  c.setLineDash([px*.30,px*.30]);arc(0,ftz,C.circle,toCourt+Math.PI,toCourt+TAU);c.setLineDash([]);
  // Three-point line: straight corners tangent-cut into the arc.
  const zb=rim-s*CORNER_BREAK,half=Math.asin(C.cornerThree/C.three),mid=s>0?-Math.PI/2:Math.PI/2;
  for(const k of [-1,1])seg(k*C.cornerThree,base,k*C.cornerThree,zb);
  arc(0,rim,C.three,mid-half,mid+half);
  arc(0,rim,C.restricted,toCourt,toCourt+Math.PI);
  for(const k of [-1,1])seg(k*C.restricted,rim,k*C.restricted,s*C.boardZ);
  for(const k of [-1,1]){
   // Lane-space marks at 7, 8, 11 and 14 ft; coaching-box mark at 28 ft.
   for(const f of [7,8,11,14])seg(k*C.laneHalf,base-s*f*.24,k*(C.laneHalf+.12),base-s*f*.24);
   seg(k*C.width/2,base-s*C.coachMark,k*(C.width/2-.72),base-s*C.coachMark);
  }
 }
 // Apron lettering, outside the lines. Every string faces its own viewer.
 const face=o.font,text=(str,x,z,size,rot,color)=>{c.save();c.translate(X(x),Z(z));c.rotate(rot);c.font=face.replace('$',Math.round(size*px));c.textAlign='center';c.textBaseline='middle';if('letterSpacing' in c)c.letterSpacing=Math.round(size*px*.16)+'px';c.fillStyle=color;c.fillText(str,0,0);c.restore();};
 for(const s of [-1,1]){
  text(home.name.toUpperCase(),0,s*(C.depth/2+.40),.46,s>0?0:Math.PI,home.accent);
  for(const k of [-1,1])text(k<0?home.city.toUpperCase():o.venue,s*(C.width/2+.42),k*C.depth*.27,.34,s>0?-Math.PI/2:Math.PI/2,home.accent);
 }
 const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=8;
 map.userData={width:FW,depth:FD};return map;
}
const FT2=.24/6; // 2 in painted line

/** Adds a blurred, fresnel-weighted planar reflection to a lit material. */
export class FloorReflection{
 constructor(mesh,{strength=.5,size=512}={}){
  this.mesh=mesh;this.enabled=true;this.busy=false;this.slow=0;this.samples=0;
  this.target=new THREE.WebGLRenderTarget(size,size,{type:THREE.HalfFloatType,samples:0});
  this.camera=new THREE.PerspectiveCamera();this.camera.matrixAutoUpdate=false;this.camera.layers.set(REFLECT_LAYER);
  this.uniforms={mirrorMap:{value:this.target.texture},mirrorMatrix:{value:new THREE.Matrix4()},mirrorStrength:{value:strength},mirrorTexel:{value:1/size}};
  this.strength=strength;
  const m=mesh.material;m.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,this.uniforms);
   shader.vertexShader='uniform mat4 mirrorMatrix;varying vec4 vMirror;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvMirror=mirrorMatrix*vec4(position,1.0);');
   shader.fragmentShader='uniform sampler2D mirrorMap;uniform float mirrorStrength;uniform float mirrorTexel;varying vec4 vMirror;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
    if(mirrorStrength>0.0){
     vec2 muv=vMirror.xy/vMirror.w;vec4 mirror=vec4(0.0);float weight=0.0;
     // Lacquered wood smears highlights toward the viewer: blur mostly along v.
     for(int i=-3;i<=3;i++){float f=float(i);for(int j=0;j<2;j++){float k=float(j)*2.0-1.0;float w=exp(-f*f*.16);mirror+=texture2D(mirrorMap,muv+vec2(k*1.1,f*2.3)*mirrorTexel)*w;weight+=w;}}
     mirror/=weight;
     float facing=clamp(dot(normalize(vViewPosition),normal),0.0,1.0);
     float amount=mirrorStrength*mix(.30,1.0,pow(1.0-facing,2.0))*mirror.a;
     outgoingLight=mix(outgoingLight,mirror.rgb/max(mirror.a,.001),clamp(amount,0.0,.75));
    }
    #include <opaque_fragment>`);
  };
  m.customProgramCacheKey=()=>'court-mirror';m.needsUpdate=true;
  this._clear=new THREE.Color();this._flip=new THREE.Matrix4().makeScale(1,1,-1);this._m=new THREE.Matrix4();
  this._plane=new THREE.Plane();this._n=new THREE.Vector3();this._p=new THREE.Vector3();this._c=new THREE.Vector4();this._q=new THREE.Vector4();
  mesh.onBeforeRender=(renderer,scene,camera)=>this.render(renderer,scene,camera);
 }
 render(renderer,scene,camera){
  if(!this.enabled||this.busy||camera===this.camera)return;
  const mesh=this.mesh,cam=this.camera;
  this._p.setFromMatrixPosition(mesh.matrixWorld);this._n.setFromMatrixColumn(mesh.matrixWorld,2).normalize();
  if(this._c.setFromMatrixPosition(camera.matrixWorld)&&(this._c.x-this._p.x)*this._n.x+(this._c.y-this._p.y)*this._n.y+(this._c.z-this._p.z)*this._n.z<=0)return;
  // Mirror the viewer through the floor: M = floor * flip(z) * floor^-1. A second
  // flip in view space keeps triangle winding intact; the lookup accounts for it.
  this._m.copy(mesh.matrixWorld).invert();
  cam.matrixWorld.copy(mesh.matrixWorld).multiply(this._flip).multiply(this._m).multiply(camera.matrixWorld).multiply(FLIP_X);
  cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
  cam.projectionMatrix.copy(camera.projectionMatrix);
  this.uniforms.mirrorMatrix.value.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse).multiply(mesh.matrixWorld);
  // Oblique near plane: nothing below the floor may leak into the reflection.
  this._plane.setFromNormalAndCoplanarPoint(this._n,this._p).applyMatrix4(cam.matrixWorldInverse);
  const e=cam.projectionMatrix.elements,clip=this._c.set(this._plane.normal.x,this._plane.normal.y,this._plane.normal.z,this._plane.constant),q=this._q;
  q.set((Math.sign(clip.x)+e[8])/e[0],(Math.sign(clip.y)+e[9])/e[5],-1,(1+e[10])/e[14]);
  clip.multiplyScalar(2/clip.dot(q));e[2]=clip.x;e[6]=clip.y;e[10]=clip.z+1;e[14]=clip.w;
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  const old=renderer.getRenderTarget(),auto=renderer.shadowMap.autoUpdate,clear=renderer.autoClear,alpha=renderer.getClearAlpha(),background=scene.background;
  renderer.getClearColor(this._clear);this.busy=true;
  try{
   renderer.shadowMap.autoUpdate=false;renderer.autoClear=false;scene.background=null;
   renderer.setRenderTarget(this.target);renderer.setClearColor(0x000000,0);renderer.clear(true,true,true);
   const world=scene.matrixWorldAutoUpdate;scene.matrixWorldAutoUpdate=false;renderer.render(scene,cam);scene.matrixWorldAutoUpdate=world;
  }finally{
   renderer.setRenderTarget(old);renderer.setClearColor(this._clear,alpha);renderer.autoClear=clear;renderer.shadowMap.autoUpdate=auto;scene.background=background;this.busy=false;
  }
 }
 /** Drop the extra pass if a phone cannot hold roughly 40 fps. */
 monitor(dt){
  if(!this.enabled||!(dt>0)||dt>.25)return;
  this.samples++;this.slow+=dt;
  if(this.samples>=150){if(this.slow/this.samples>1/38)this.disable();this.samples=0;this.slow=0;}
 }
 disable(){this.enabled=false;this.uniforms.mirrorStrength.value=0;}
 dispose(){this.mesh.onBeforeRender=()=>{};this.target.dispose();}
}
const FLIP_X=new THREE.Matrix4().makeScale(-1,1,1);
