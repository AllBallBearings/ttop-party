import * as THREE from '../../vendor/three/three.module.js';
import { elevation } from '../shared/crashoutCourses.js';

// Replay-safe cinematic particles. All emission is reconstructed from the same
// authoritative collision event tuples, body damage and simulation time. No
// hidden physics or wall-clock randomness, and no full-screen AR filter.
const hash = n => { const f=Math.sin(n*127.1+311.7)*43758.5453; return f-Math.floor(f); };
const clamp = (v,a=0,b=1)=>Math.min(b,Math.max(a,v));
const smooth = (a,b,t)=>{const x=clamp((t-a)/(b-a));return x*x*(3-2*x);};
const mistVertex = `
  attribute vec4 plume;
  varying vec2 tex;
  varying vec4 p;
  varying vec3 tint;
  void main() {
    tex=uv*2.-1.; p=plume;
    tint=instanceColor;
    vec4 center=modelViewMatrix*instanceMatrix[3];
    vec2 size=vec2(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz))*length(modelViewMatrix[0].xyz);
    float c=cos(plume.y),s=sin(plume.y);
    vec2 xy=mat2(c,-s,s,c)*position.xy*size;
    center.xy+=xy;
    gl_Position=projectionMatrix*center;
  }
`;
const noise = `
  float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
  float fbm(vec2 p){float v=.5*n(p);p=mat2(.8,-.6,.6,.8)*p*2.03;v+=.25*n(p);p*=2.01;v+=.125*n(p);p*=2.05;v+=.0625*n(p);return v;}
`;
const mistFragment = `
  varying vec2 tex; varying vec4 p; varying vec3 tint;
  ${noise}
  void main(){
    vec2 uv=tex; vec2 q=uv*3.5+vec2(p.z*21.,-p.w*.9);
    float f=fbm(q+vec2(fbm(q+1.),fbm(q-4.))*1.5);
    float body=1.-smoothstep(.35,1.02,length(uv+vec2(.095*(f-.45),.12*(f-.45))));
    float density=body*smoothstep(.15,.65,f+body*.18);
    float shade=.67+.56*fbm(q+vec2(-.8,1.));
    gl_FragColor=vec4(tint*shade, density*p.x);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
const flameFragment = `
  varying vec2 tex; varying vec4 p; varying vec3 tint;
  ${noise}
  void main(){
    vec2 v=tex; v.x*=1.+.54*smoothstep(-.35,.96,v.y);
    vec2 q=v*3.9+vec2(p.z*16.,-p.w*2.6);
    float f=fbm(q+vec2(fbm(q+1.),fbm(q-4.))*2.0);
    float shape=1.-smoothstep(.18,.96,length(v+vec2((f-.48)*.49,.07))+(f-.48)*.31);
    float heat=shape*smoothstep(.17,.72,f+shape*.25);
    vec3 c=mix(vec3(1.,.10,.006),vec3(1.,.66,.08),smoothstep(.16,.53,heat));
    c=mix(c,vec3(1.35,.57,.17),smoothstep(.58,.95,heat));
    gl_FragColor=vec4(c*tint,heat*p.x);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export class CrashoutRealFx {
  constructor(root) {
    this.root=root;
    this.pose=new THREE.Object3D();
    this.color=new THREE.Color();
    this.batches=[];
    const batch=(geometry,material,capacity,plume=false)=>{
      const mesh=new THREE.InstancedMesh(geometry,material,capacity);
      mesh.name='Crashout realistic '+(plume?'plume':'debris');
      mesh.count=0;mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      // Allocate color before first shader compilation.
      mesh.setColorAt(0,new THREE.Color(0xffffff));
      mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      if(plume)geometry.setAttribute('plume',new THREE.InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(THREE.DynamicDrawUsage));
      root.add(mesh);this.batches.push(mesh);return mesh;
    };
    this.smoke=batch(new THREE.PlaneGeometry(), new THREE.ShaderMaterial({vertexShader:mistVertex,fragmentShader:mistFragment,transparent:true,depthWrite:false,side:THREE.DoubleSide}),200,true);
    this.fire=batch(new THREE.PlaneGeometry(), new THREE.ShaderMaterial({vertexShader:mistVertex,fragmentShader:flameFragment,transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending}),96,true);
    this.fire.renderOrder=20;this.smoke.renderOrder=21;
    // Irregular masonry/chipped paint as faceted fragments, curled metal and
    // triangular glass slivers instead of identical exploding cubes.
    const rock=new THREE.IcosahedronGeometry(1,0);
    const pos=rock.attributes.position;
    for(let i=0;i<pos.count;i++){const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);const f=.8+.24*hash(Math.round((x+2)*31+(y+2)*117+(z+2)*317));pos.setXYZ(i,x*f,y*f,z*f);}
    rock.computeVertexNormals();
    this.stone=batch(rock,new THREE.MeshStandardMaterial({roughness:.94,metalness:0,flatShading:true}),240);
    const panel=new THREE.BufferGeometry();
    panel.setAttribute('position',new THREE.Float32BufferAttribute([-.5,0,-.6,.43,.11,-.43,.5,-.08,.4,-.5,0,-.6,.5,-.08,.4,-.32,.16,.58],3));panel.computeVertexNormals();
    this.metal=batch(panel,new THREE.MeshStandardMaterial({metalness:.66,roughness:.4,side:THREE.DoubleSide}),160);
    const shard=new THREE.BufferGeometry();
    shard.setAttribute('position',new THREE.Float32BufferAttribute([-.35,0,-.5,.4,0,-.32,.08,0,.5],3));shard.computeVertexNormals();
    this.glass=batch(shard,new THREE.MeshPhysicalMaterial({color:0xffffff,metalness:.18,roughness:.13,transparent:true,opacity:.77,side:THREE.DoubleSide,depthWrite:false}),160);
    this.sparks=batch(new THREE.BoxGeometry(.16,.16,1),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}),220);
    this.scorch=batch(new THREE.CircleGeometry(1,20).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({transparent:true,opacity:.27,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}),64);
  }

  put(mesh,x,y,z,w,h,d,tint,yaw=0,spin=0,tilt=0){
    if(mesh.count>=mesh.instanceMatrix.count||w<.004||h<.004)return -1;
    const i=mesh.count++,p=this.pose;
    p.position.set(x,y,-z);p.rotation.set(tilt,-yaw,spin,'YXZ');p.scale.set(w,h,d);p.updateMatrix();
    mesh.setMatrixAt(i,p.matrix);mesh.setColorAt(i,this.color.setHex(tint));return i;
  }
  plume(mesh,x,y,z,r,height,tint,alpha,seed,age) {
    if(alpha<.005)return;
    const i=this.put(mesh,x,y,z,r*2,height*2,1,tint);
    if(i>=0)mesh.geometry.attributes.plume.setXYZW(i,alpha,hash(seed)*6.28,hash(seed+1),age);
  }

  update(s,course,lots){
    for(const mesh of this.batches)mesh.count=0;
    const now=s.simTime;
    // Events are bounded and replayed by the engine. Smoke lasts through
    // the collision window and follows a persistent wreck afterward.
    for(const [id,at,x,y,z,size,power] of s.events){
      const age=Math.max(0,now-at);
      const blast=size>0,wall=size<0, intensity=clamp(power,.05,2);
      const life=1.6, t=clamp(age/life), force=blast?clamp(1+size*.055,1,1.7):.50+intensity*.58;
      if(age>=life)continue;
      const smokeCount=blast?14:wall?7:4;
      for(let j=0;j<smokeCount;j++){
        const seed=id*31+j*13,a=hash(seed)*Math.PI*2, delay=hash(seed+4)*.15, q=Math.max(0,age-delay);
        if(age<delay)continue;
        const spread=force*(blast?3.8:1.6)*(1-Math.exp(-3*q))*hash(seed+1);
        const radius=force*(blast?1.3:wall?.9:.46)*(.48+q*1.25)*(.64+hash(seed+2)*.62);
        const px=x+Math.sin(a)*spread+q*.82,pz=z+Math.cos(a)*spread;
        const py=Math.max(elevation(course,pz)+radius*.5,y+.23+force*q*(1.2+hash(seed+3)*2.8));
        const alpha=(wall?.72:blast?.77:.39)*smooth(0,.08,q)*(1-smooth(.72,1.6,q));
        const shades=wall?[0xb7ab96,0xa39a8d,0x958879]:blast?[0x353638,0x555453,0x74716a]:[0x7c7c79,0x96928a,0x797674];
        this.plume(this.smoke,px,py,pz,radius,radius*(.94+hash(seed+5)*.23),shades[j%3],alpha,seed,q);
      }
      if(blast||(!wall&&intensity>.83)){
        const count=blast?11:3;
        const end=blast?.68:.16;
        if(age<end)for(let j=0;j<count;j++){
          const seed=id*51+j*7, a=hash(seed)*6.28;
          const q=clamp(age/end),r=force*(blast?1.4:.46)*(.45+Math.sin(Math.PI*Math.sqrt(q))*.88)*(.75+hash(seed+2)*.4);
          const spread=force*(blast?2.3:.65)*q*hash(seed+1);
          this.plume(this.fire,x+Math.sin(a)*spread,y+.4+q*force*(blast?2.5:.8),z+Math.cos(a)*spread,r,r*(.92+hash(seed+3)*.66),0xffffff,.30*(1-smooth(.35,1,q)),seed,age);
        }
      }
      const chips=blast?23:wall?18:12;
      for(let j=0;j<chips;j++){
        const seed=id*511+j*17,a=hash(seed)*6.28, speed=force*(3+hash(seed+1)*12);
        const travel=speed*age/(1+.9*age),px=x+Math.sin(a)*travel,pz=z+Math.cos(a)*travel;
        const floor=elevation(course,pz)+.08,py=y+.2+age*(speed*.36-4.9*age);
        if(age<.44&&py>floor&&j<16){
          const len=force*(.22+.4*hash(seed+2))*(1-age/.44);
          this.put(this.sparks,px,py,pz,.16,.16,len,j%3?0xffaa43:0xffe9af,a,0,.22);
        }
        const r=force*(wall?.25:.14)*(.5+hash(seed+3)*1.5)*(1-smooth(1.15,1.6,age));
        const mesh=wall||blast&&j%4===0?this.stone:j%3===0?this.glass:this.metal;
        const color=mesh===this.stone?[0x897e6e,0xc2b5a1,0x787775][j%3]:mesh===this.glass?0xb0d3d6:[0x58636a,0xb5b5b3,0x713e35,0x272d34][j%4];
        this.put(mesh,px,Math.max(py,floor),pz,r*(mesh===this.metal?2.1:1),r,r*1.4,color,a+age*(4+j%3),age*7+j,age*5+j);
      }
      if(blast)this.put(this.scorch,x,elevation(course,z)+.014,z,force*1.5,1,force*1.25,0x141416);
    }
    for(let i=0;i<s.buildings.length;i++){
      const d=s.buildings[i],lot=lots[i];if(!d||!lot)continue;
      for(let k=0;k<12;k++){
        const seed=i*119+k*7,a=hash(seed)*6.28;
        const r=d*(.13+hash(seed+3)*.43),dist=3.5+hash(seed+4)*1.4;
        this.put(this.stone,lot.x+Math.sin(a)*dist,r*.75+.1,lot.z+Math.cos(a)*dist,r,r*.72,r*1.3,k%3?0x968878:0xbab3a9,a,k*.3,k*.2);
      }
    }
    for(let i=0;i<s.bodies.length;i++){
      const b=s.bodies[i];if(!b||b[4]<.40)continue;
      const d=b[4],f=clamp((d-.4)/.6),x=b[0],y=b[1],z=b[2],heading=b[3];
      const hx=x+Math.sin(heading)*.86,hz=z+Math.cos(heading)*.86;
      for(let k=0;k<6;k++){
        const t=(now*.66+k/6+i*.713)%1,r=(.18+t*.85)*(.45+f*.72);
        this.plume(this.smoke,hx+t*.75,y+.75+t*2.85,hz+.20*Math.sin(i+k+t*2),r,r*1.15,d>.75?0x424344:0x969695,.64*f*Math.sin(Math.PI*t),i*17+k,now);
      }
      if(d>.82){
        for(let k=0;k<3;k++){
          const pulse=.72+.28*Math.sin(now*8+k*3.1),r=.20+f*.20;
          this.plume(this.fire,hx+.17*Math.sin(k*2.2),y+.52+k*.36*pulse,hz+.17*Math.cos(k*2.2),r,r*(1.9+.6*pulse),0xffffff,.33*pulse,i*11+k,now);
        }
        this.put(this.scorch,x,elevation(course,z)+.016,z,1.55,1,2.25,0x221f1d,heading);
      }
    }
    for(const mesh of this.batches){
      mesh.visible=mesh.count>0;
      if(mesh.visible){mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;if(mesh.geometry.attributes.plume)mesh.geometry.attributes.plume.needsUpdate=true;}
    }
  }
  dispose(){for(const mesh of this.batches){mesh.removeFromParent();mesh.geometry.dispose();mesh.material.dispose();mesh.dispose();}this.batches=[];}
}
