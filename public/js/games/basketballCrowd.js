import * as THREE from '../../vendor/three/three.module.js';
// Living crowd. Every fan has a seat, a team and a temperament; the GPU moves
// them, so hundreds of people cost the phone a handful of uniforms per frame.
const crowdGLSL=`
 uniform float cTime,cHome,cAway,cLean,cWave,cClap;uniform vec3 cBall;
 attribute vec4 fan;
 float fanAway(){return step(.84,fract(fan.w*7.31));}
 float fanEnergy(){ // -1 deflated .. 1 out of the seat
  float e=mix(cHome,cAway,fanAway()),r=fract(fan.w*13.7);
  float w=atan(fan.z,fan.x)-cWave,wave=cWave>-90.?exp(-w*w*9.):0.;
  return max(e>0.?smoothstep(.10+.42*r,.36+.42*r,e)*(.55+.45*e):e,wave);
 }
 vec3 fanMove(vec3 P,vec2 facing){
  vec3 d=P-fan.xyz;float r=fract(fan.w*5.3),e=fanEnergy(),h=clamp(d.y/.5,0.,1.3),up=max(e,0.),t=cTime;
  vec2 to=normalize(cBall.xz-fan.xz+vec2(1e-4));
  float turn=clamp(atan(facing.y*to.x-facing.x*to.y,dot(facing,to)),-.75,.75)*.55*smoothstep(.1,.8,h);
  float cs=cos(turn),sn=sin(turn);d.xz=vec2(cs*d.x+sn*d.z,cs*d.z-sn*d.x);
  float hop=up*abs(sin(t*(5.+2.4*r)+r*6.28))*.055;
  d.y+=up*.19*smoothstep(.02,.62,h)+hop*smoothstep(.0,.3,h)-max(-e,0.)*.045*h;
  float lean=(cLean*.10*(1.-up)+max(-e,0.)*.075-up*.02)*h*h;
  float sway=(.010*sin(t*(.5+.5*r)+r*40.)+up*.030*sin(t*(3.+2.*r)+r*20.))*h;
  d.xz+=facing*lean+vec2(facing.y,-facing.x)*sway;d.y+=.004*sin(t*1.7+r*30.)*h;
  return fan.xyz+d;
 }
`;
export class CrowdDirector{
 constructor(real){
  this.real=real;this.level=[0,0];this.hold=[0,0];this.lean=0;this.wave=-99;this.flash=-9;this.last=null;
  this.uniforms={cTime:{value:0},cHome:{value:0},cAway:{value:0},cLean:{value:0},cWave:{value:-99},cClap:{value:0},cFlash:{value:-9},cBall:{value:new THREE.Vector3()}};
  this.flashes=!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 }
 /** Give a material's instances the crowd's motion. Geometry needs a `fan` attribute. */
 animate(material){
  const u=this.uniforms;
  material.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,u);
   shader.vertexShader=crowdGLSL+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    vec3 c0=instanceMatrix[0].xyz,c1=instanceMatrix[1].xyz,c2=instanceMatrix[2].xyz,o=instanceMatrix[3].xyz;
    vec3 moved=fanMove((instanceMatrix*vec4(transformed,1.)).xyz,normalize(c2.xz))-o;
    transformed=vec3(dot(moved,c0)/dot(c0,c0),dot(moved,c1)/dot(c1,c1),dot(moved,c2)/dot(c2,c2));`);
  };
  material.customProgramCacheKey=()=>'crowd-v1';return material;
 }
 static seat(mesh,fans){mesh.geometry.setAttribute('fan',new THREE.InstancedBufferAttribute(new Float32Array(fans.flat()),4));mesh.frustumCulled=false;return mesh;}
 /** Arms that come up when a fan does: cheering, clapping, some with a rally towel. */
 addArms(parent,people,towel,toon=false){
  if(!people.length)return;
  const g=armGeometry(),n=people.length,mesh=new THREE.InstancedMesh(g,toon?new THREE.MeshBasicMaterial({color:0xc4bfe0}):new THREE.MeshLambertMaterial({color:0xf0eae6}),n),o=new THREE.Object3D(),skin=new Float32Array(n*3),c=new THREE.Color();
  people.forEach((f,i)=>{o.position.set(f.x,f.y,f.z);o.rotation.set(0,f.a,0);o.updateMatrix();mesh.setMatrixAt(i,o.matrix);mesh.setColorAt(i,c.set(f.shirt));c.set(f.skin).toArray(skin,i*3);});
  CrowdDirector.seat(mesh,people.map(f=>[f.x,f.y,f.z,f.seed]));g.setAttribute('skinTone',new THREE.InstancedBufferAttribute(skin,3));
  const u=this.uniforms,towelColor={value:new THREE.Color(towel)};
  mesh.material.side=THREE.DoubleSide;
  mesh.material.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,u,{towelColor});
   shader.vertexShader='attribute vec3 part;attribute vec3 skinTone;uniform vec3 towelColor;\n'+crowdGLSL+shader.vertexShader
   .replace('#include <color_vertex>',`#include <color_vertex>
    vColor.rgb=part.y>1.5?towelColor:mix(vColor.rgb,skinTone,step(.5,part.y));`)
   .replace('#include <begin_vertex>',`#include <begin_vertex>
    float en=fanEnergy(),r=fract(fan.w*3.7),side=part.x,hasTowel=step(.90,fract(fan.w*23.1));
    float raise=smoothstep(.12,.55,en),clapper=step(.62,r)*(1.-hasTowel);
    float show=smoothstep(.04,.16,en);
    // Up and waving, or clapping in front of the chest.
    float ang=mix(-.9,2.75+.22*sin(cTime*(7.+3.*r)+r*30.+side),raise);
    float splay=side*(.24+.16*sin(cTime*5.+r*17.));
    if(clapper>.5){ang=mix(-.9,1.75,raise);splay=-side*(.10+.34*abs(sin(cTime*(8.+2.*r)+r*9.)));}
    if(hasTowel>.5&&side>0.)ang=mix(-.9,2.95,raise);
    vec3 a=transformed;
    if(part.y>1.5){a*=hasTowel*step(0.,side);float w=cTime*10.+r*20.;a.x+=sin(w-part.z*1.6)*.15*part.z;a.z+=cos(w-part.z*1.6)*.12*part.z;a.y-=part.z*part.z*.05;}
    float ca=cos(ang),sa=sin(ang);
    a=vec3(a.x+a.y*sin(splay),-a.y*ca-a.z*sa,a.y*sa-a.z*ca)*show;
    transformed=vec3(side*.118,.385,.10)+a;
    vec3 c0=instanceMatrix[0].xyz,c2=instanceMatrix[2].xyz,o=instanceMatrix[3].xyz;
    vec3 moved=fanMove((instanceMatrix*vec4(transformed,1.)).xyz,normalize(c2.xz))-o;
    transformed=vec3(dot(moved,c0),moved.y,dot(moved,c2));`);
  };
  mesh.material.customProgramCacheKey=()=>'crowd-arms-v1'+toon;parent.add(mesh);
  this._addFlashes(parent,people);return mesh;
 }
 _addFlashes(parent,people){
  if(!this.flashes)return;
  const some=people.filter((f,i)=>i%7===3),g=new THREE.BufferGeometry();if(!some.length)return;
  g.setAttribute('position',new THREE.Float32BufferAttribute(some.flatMap(f=>[f.x+Math.sin(f.a)*.22,f.y+.62,f.z+Math.cos(f.a)*.22]),3));g.setAttribute('seed',new THREE.Float32BufferAttribute(some.map(f=>f.seed),1));
  const m=new THREE.ShaderMaterial({uniforms:this.uniforms,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
   vertexShader:`uniform float cTime,cFlash;attribute float seed;varying float glow;void main(){float t=cTime-cFlash-fract(seed*91.7)*1.7;glow=step(0.,t)*exp(-t*13.);vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=glow>.02?clamp(projectionMatrix[1][1]*170./-p.z,2.,34.)*(.5+.5*glow):0.;}`,
   fragmentShader:`varying float glow;void main(){float d=length(gl_PointCoord-.5)*2.;float a=exp(-d*d*5.)*glow*.8;if(a<.01)discard;gl_FragColor=vec4(vec3(.92,.96,1.)*a,a);}`});
  const points=new THREE.Points(g,m);points.frustumCulled=false;parent.add(points);
 }
 _cheer(team,level,seconds){this.level[team]=Math.max(this.level[team],level);this.hold[team]=Math.max(this.hold[team],seconds);}
 _sag(team,level){if(this.hold[team]<=0)this.level[team]=Math.min(this.level[team],-level);}
 handle(state){
  this.state=state;const e=state.event;if(!e||e.id===this.last)return;const first=this.last===null;this.last=e.id;if(first&&e.type==='inbound')return;
  const t=e.team??0;
  if(e.type==='score'){
   const hot=state.players.some(p=>p.team===t&&p.heat>=2);
   this._cheer(t,e.dunk||hot?1:e.points===3?.92:.62,e.dunk?2.6:e.points===3?2.1:1.3);this._sag(1-t,e.dunk?.9:.5);
   if(e.dunk||e.points===3)this.flash=this.uniforms.cTime.value;
   if(t===0&&hot&&this.wave<-90)this.wave=-Math.PI-.9;
  }else if(e.type==='dunk'){this._cheer(t,.55,.5);}
  else if(e.type==='block'||e.type==='steal'||e.type==='intercept')this._cheer(t,.66,1.1);
  else if(e.type==='miss'){this._sag(t,.45);this._cheer(1-t,.34,.6);}
  else if(e.type==='skill')this._cheer(t,.30,.4);
  else if(e.type==='foul'||e.type==='shot_clock')this._sag(t,.4);
  else if(e.type==='overtime'){this._cheer(0,.8,2);this._cheer(1,.8,2);}
  else if(e.type==='game_over'){this._cheer(t,1,9);this._sag(1-t,1);this.flash=this.uniforms.cTime.value;}
 }
 update(dt,ball){
  const u=this.uniforms,s=this.state;u.cTime.value+=dt;if(ball)u.cBall.value.lerp(ball,1-Math.exp(-dt*4));
  // Shots in the air pull people forward; the closing seconds keep them up.
  const tense=s?.ball?.mode==='shot'?1:0,late=s&&s.phase==='playing'&&s.clock<15&&Math.abs(s.score[0]-s.score[1])<=3?.42:0;
  this.lean+=(tense-this.lean)*(1-Math.exp(-dt*(tense?6:2.5)));u.cLean.value=this.lean;
  for(const i of [0,1]){
   if(this.hold[i]>0)this.hold[i]-=dt;else this.level[i]+=((i===0?late:late*.8)-this.level[i])*(1-Math.exp(-dt*1.5));
   const v=i===0?u.cHome:u.cAway;v.value+=(this.level[i]-v.value)*(1-Math.exp(-dt*(this.level[i]>v.value?11:4)));
  }
  if(this.wave>-90){this.wave+=dt*2.1;if(this.wave>Math.PI+.9)this.wave=-99;}u.cWave.value=this.wave;u.cFlash.value=this.flash;
 }
}
// Two arms from the shoulder down +y: sleeve, forearm, hand, plus a towel.
// part = (side, 0 sleeve | 1 skin | 2 towel, distance along the towel).
function armGeometry(){
 const pos=[],nor=[],part=[],index=[],ring=(side,y,r,kind)=>{const at=pos.length/3;for(let i=0;i<5;i++){const a=i/5*Math.PI*2;pos.push(Math.cos(a)*r,y,Math.sin(a)*r);nor.push(Math.cos(a),0,Math.sin(a));part.push(side,kind,0);}return at;};
 const join=(a,b)=>{for(let i=0;i<5;i++){const j=(i+1)%5;index.push(a+i,b+i,a+j,a+j,b+i,b+j);}};
 for(const side of [-1,1]){
  let last=null;for(const [y,r,kind] of [[0,.034,0],[.13,.030,0],[.19,.027,0],[.19,.020,1],[.265,.017,1],[.285,.026,1],[.325,.024,1],[.350,.006,1]]){const now=ring(side,y,r,kind);if(last!==null)join(last,now);last=now;}
 }
 const at=pos.length/3;for(const [k,y,hw] of [[0,.325,.012],[.35,.37,.034],[.7,.42,.042],[1,.465,.040]])for(const x of [-hw,hw]){pos.push(x,y,0);nor.push(0,0,1);part.push(1,2,k);}
 for(const k of [0,2,4])index.push(at+k,at+k+1,at+k+2,at+k+1,at+k+3,at+k+2);
 const g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));g.setAttribute('part',new THREE.Float32BufferAttribute(part,3));g.setIndex(index);return g;
}
// Sleeve and skin colours that match the eight seated portraits.
export const PORTRAIT_HAIR=['#2a1a12','#17110f','#5b4634','#3d2416','#1c1c1e','#15120f','#6a5a48','#a5834f'];
export const PORTRAIT_TONES=[['#1f3b35','#c99a80'],['#5c1f2c','#a06a4c'],['#4a4854','#c79273'],['#4a2550','#c98f74'],['#27493b','#7a4c34'],['#23295c','#d3a489'],['#54383a','#c4917a'],['#234640','#d6a68b']];
