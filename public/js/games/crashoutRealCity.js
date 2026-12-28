import * as THREE from '../../vendor/three/three.module.js';
import { cityLots, CITY_SIZE } from '../shared/crashoutScene.js';
import { courses, elevation } from '../shared/crashoutCourses.js';

// Coordinates here are simulation metres, with Z reflected only at the art
// boundary. Realistic lots preserve the exact contact envelopes; artwork is
// independently authored and does not change network or physics state.
const WHITE=0xffffff;
const atlasPath = new URL('../../assets/crashout/realistic/', import.meta.url);
const cube = new THREE.BoxGeometry(1,1,1);
const plane = new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2);
const leafCard = new THREE.PlaneGeometry(1,1);
const cyl = new THREE.CylinderGeometry(.5,.5,1,14);
const taper = new THREE.CylinderGeometry(.22,.5,1,10);
const sphere = new THREE.IcosahedronGeometry(.5,1);
const shard = new THREE.DodecahedronGeometry(.5,0);
const shrubGeo = new THREE.IcosahedronGeometry(.5,0);
// Four irregular triangles share identical upright UVs in intact state.
// Front and reverse faces are authored, not a global double-sided draw.
const paneCorners=[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]], paneCenter=[.13,-.12];
const paneShards=paneCorners.map((corner,i)=>{
  const next=paneCorners[(i+1)%4],points=[corner,next,paneCenter],g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(points.concat(points.slice().reverse()).flatMap(([x,y])=>[x,y,0]),3));
  g.setAttribute('normal',new THREE.Float32BufferAttribute([0,0,1,0,0,1,0,0,1,0,0,-1,0,0,-1,0,0,-1],3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(points.concat(points.slice().reverse()).flatMap(([x,y])=>[x+.5,y+.5]),2));
  return g;
});
const color = new THREE.Color(), matrix = new THREE.Matrix4(), quaternion = new THREE.Quaternion(), euler = new THREE.Euler();
const pos=new THREE.Vector3(), size=new THREE.Vector3(), v=new THREE.Vector3(), n=new THREE.Vector3(), norm=new THREE.Matrix3();
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const lerp=(a,b,t)=>a+(b-a)*t;
function rand(seed) { let n=Math.sin(seed*91.713+13.27)*43758.5453; return n-Math.floor(n); }
function texture(file, colorSpace) {
  const t=typeof document!=='undefined'?new THREE.TextureLoader().load(new URL(file,atlasPath).href):new THREE.DataTexture(new Uint8Array([255,255,255,255]),1,1);
  if(colorSpace) t.colorSpace=colorSpace;
  t.anisotropy=4; t.wrapS=t.wrapT=THREE.ClampToEdgeWrapping; t.needsUpdate=true;
  return t;
}
function material() {
  const map=texture('city-color.jpg',THREE.SRGBColorSpace), normalMap=texture('city-normal.jpg'), surface=texture('city-surface.jpg');
  return new THREE.MeshStandardMaterial({color:WHITE,vertexColors:true,map,normalMap,
    normalScale:new THREE.Vector2(.72,.72),roughness:1,metalness:1,roughnessMap:surface,metalnessMap:surface,
    envMapIntensity:.62});
}
function disposeMaterial(m) {
  for(const t of new Set([m.map,m.normalMap,m.roughnessMap,m.metalnessMap]))t?.dispose();
  m.dispose();
}
function tileUV(tile, sub) {
  if(tile<0)return [0,0,1,1];
  let u0=(tile%4)/4, v0=1-(Math.floor(tile/4)+1)/4;
  let w=.25,h=.25;
  if(sub!==undefined){const sx=sub%2,sy=Math.floor(sub/2);u0+=sx*w/2;v0+=(3-sy)*h/4;w/=2;h/=4;}
  const bleed=2.5/1024;
  return [u0+bleed,v0+bleed,w-2*bleed,h-2*bleed];
}
// Batches retain face normals and UVs, use a single indexed PBR draw per lot,
// and identify the separable structural components for damage/replay.
class CityBatch {
  p=[]; n=[]; uv=[]; c=[]; i=[]; chunks=[];
  begin(kind,y,face=0,threshold=0) {return {start:this.p.length,kind,y,face,threshold};}
  end(chunk) {chunk.end=this.p.length;this.chunks.push(chunk);}
  part(shape,x,y,z,w,h,d,tile=0,tint=WHITE,rx=0,ry=0,rz=0,sub) {
    const a=shape.attributes,index=shape.index;
    const start=this.p.length/3;
    pos.set(x,y,-z); size.set(w,h,d); quaternion.setFromEuler(euler.set(rx,ry,rz));
    matrix.compose(pos,quaternion,size);norm.getNormalMatrix(matrix);color.set(tint);
    const [u0,v0,uw,vh]=tileUV(tile,sub);
    for(let i=0;i<a.position.count;i++){
      v.fromBufferAttribute(a.position,i).applyMatrix4(matrix);
      n.fromBufferAttribute(a.normal,i).applyMatrix3(norm).normalize();
      this.p.push(v.x,v.y,v.z);this.n.push(n.x,n.y,n.z);
      this.uv.push(u0+uw*(a.uv?.getX(i)??.5),v0+vh*(a.uv?.getY(i)??.5));
      // Slight baked cavity/floor shading; key lighting remains real PBR.
      const ao=n.y<-.3?.80:n.y>.3?1:.94;
      this.c.push(color.r*ao,color.g*ao,color.b*ao);
    }
    if(index)for(let i=0;i<index.count;i++)this.i.push(start+index.getX(i));
    else for(let i=0;i<a.position.count;i++)this.i.push(start+i);
  }
  box(x,y,z,w,h,d,tile,tint,rx=0,ry=0,rz=0,sub) {this.part(cube,x,y,z,w,h,d,tile,tint,rx,ry,rz,sub);}
  flat(x,y,z,w,d,tile,tint,rx=0) {this.part(plane,x,y,z,w,1,d,tile,tint,rx);}
  terrain(x1,x2,z1,z2,height,tile,tint) {
    const verts=[[x1,z1],[x2,z1],[x2,z2],[x1,z2]],uv=[[0,0],[1,0],[1,1],[0,1]],start=this.p.length/3;
    const [u0,v0,uw,vh]=tileUV(tile);
    color.set(tint);
    for(let i=0;i<4;i++){
      const [x,z]=verts[i],y=height(x,z);
      const dx=(height(x+.12,z)-height(x-.12,z))/.24;
      const dz=(height(x,z+.12)-height(x,z-.12))/.24;
      n.set(-dx,1,dz).normalize();
      this.p.push(x,y,-z);this.n.push(n.x,n.y,n.z);
      this.uv.push(u0+uv[i][0]*uw,v0+uv[i][1]*vh);this.c.push(color.r,color.g,color.b);
    }
    this.i.push(start,start+1,start+2,start,start+2,start+3);
  }
  mesh(mat,name) {
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(this.p,3));
    g.setAttribute('normal',new THREE.Float32BufferAttribute(this.n,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(this.uv,2));
    g.setAttribute('color',new THREE.Float32BufferAttribute(this.c,3));
    g.setIndex(this.i);g.computeBoundingSphere();
    const o=new THREE.Mesh(g,mat);o.name=name;o.castShadow=true;o.receiveShadow=true;return o;
  }
}
function patch(b,x,z,w,d,y,tile=0,tint=WHITE,unit=3.25) {
  const nx=Math.ceil(w/unit),nz=Math.ceil(d/unit);
  for(let i=0;i<nx;i++)for(let j=0;j<nz;j++)
    b.flat(x-w/2+(i+.5)*w/nx,y,z-d/2+(j+.5)*d/nz,w/nx,d/nz,tile,tint);
}
function roadMark(b,x,z,w,d,tile,rx=0,y=.013){b.flat(x,y,z,w,d,tile,WHITE,rx);}
function groundCity(b,index) {
  b.box(0,-.48,0,CITY_SIZE,.84,CITY_SIZE,10,0x414544);
  patch(b,0,0,52,52,0,0,WHITE,3.3);
  for(const s of [-1,1])for(const t of [-1,1]){
    b.box(15.5*s,.07,15.5*t,21,.16,21,1,0xe1ded5);
    // Curb blocks are a separate exposed vertical stone face.
    for(let k=0;k<14;k++){
      b.box(s*5.08,.12,t*(5.75+k*1.5),.20,.24,1.49,3,0xaaa49a);
      b.box(s*(5.75+k*1.5),.12,t*5.08,1.49,.24,.20,3,0xaaa49a);
    }
    patch(b,s*15.56,t*15.56,20.7,20.7,.162,1,WHITE,1.5);
    // Pedestrian crossing, stop bar and tactile curb ramp.
    for(let i=0;i<5;i++){
      roadMark(b,s*(i+.5),t*5.96,.55,1.30,11);
      roadMark(b,t*5.96,s*(i+.5),1.30,.55,11);
    }
    roadMark(b,s*2.5,t*7.05,4.7,.27,11);
    roadMark(b,t*7.05,s*2.5,.27,4.7,11);
    b.flat(s*5.45,.171,t*5.45,.7,.7,12,0xc0bba9);
    for(let k=0;k<5;k++){
      roadMark(b,s*2.5,t*(9.5+k*3.65),.12,1.85,11);
      roadMark(b,t*(9.5+k*3.65),s*2.5,1.85,.12,11);
    }
    // Double yellow center line, worn paint along road, dark rain gutters.
    if(t===1)for(const offset of [-.12,.12]){
      roadMark(b,offset,s*16.8,.10,17.8,12);
      roadMark(b,s*16.8,offset,17.8,.10,12);
    }
    for(let k=0;k<8;k++){
      const side=t*(6.8+k*2.35);
      b.flat(s*4.83,.004,side,.28,2.33,0,0x8b8e84);
      b.flat(side,.004,s*4.83,2.33,.28,0,0x8b8e84);
    }
    // Storm drains, utility covers, subtle repaired asphalt patches.
    b.box(s*4.63,.009,t*12.4,.40,.018,.72,6,0x393c39);
    for(let k=0;k<6;k++)b.box(s*4.63,.022,t*(12.1+k*.115),.32,.009,.025,6,0x717571);
    b.part(cyl,s*1.65,.006,t*13.4,.68,.018,.68,6,0x555854);
    b.flat(s*1.6,.006,t*19.9,1.18,1.80,0,0xb8bab1);
  }
}
function runway(b,course,index) {
  const far=course.start-12;
  for(let z=-26,i=0;z>far;z-=2,i++){
    const a=elevation(course,z),e=elevation(course,z-2),y=(a+e)/2,pitch=Math.atan2(a-e,2);
    // Reflect Z at the art boundary so the roof of each span follows elevation.
    const len=Math.hypot(2,a-e);
    b.box(0,y-.28,z-1,10.6,.56,len+.018,10,0x858783,pitch);
    for(let k=0;k<4;k++){
      b.flat(-3.75+k*2.5,y+.004,z-1,2.5,len+.013,0,WHITE,pitch);
    }
    for(const s of [-1,1]){
      b.flat(s*.12,y+.014,z-1,.10,len,12,WHITE,pitch);
      if(i%2)b.flat(s*2.5,y+.014,z-1,.12,len,11,WHITE,pitch);
      b.flat(s*4.82,y+.015,z-1,.13,len,11,WHITE,pitch);
      b.box(s*5.21,y+.14,z-1,.30,.30,len+.016,3,0xd0cfc3,pitch);
      // W-beam steel guardrail with real support posts, kept beyond drivable deck.
      b.box(s*5.29,y+.62,z-1,.095,.28,len+.025,6,0xaaaead,pitch);
      b.box(s*5.24,y+.69,z-1,.14,.075,len+.025,6,0xd1d2ce,pitch);
      b.box(s*5.24,y+.55,z-1,.14,.075,len+.025,6,0xb6b9b7,pitch);
      if(i%2===0)b.box(s*5.32,y+.34,z-1,.13,.70,.13,6,0x727875);
    }
    // Concrete span piers underneath the elevated roadway.
    if(i%10===3&&y>1.5) {
      for(const s of [-1,1])b.box(s*3.45,(y-.50)/2,z-1,.93,y-.5,.87,10,0x96958e);
      b.box(0,y-.84,z-1,8.5,.46,.9,10,0x9b9c96);
    }
  }
  const line=course.start+3;
  for(let i=0;i<18;i++)for(let row=0;row<2;row++){
    const z=line+(row-.5)*.5,p=Math.atan2(elevation(course,z+.5)-elevation(course,z-.5),1);
    b.flat((i-8.5)*.5,elevation(course,z)+.027,z,.49,.49,(i+row)%2===0?11:0,WHITE,p);
  }
}
function tree(b,leaves,x,z,h,seed){
  b.part(taper,x,h*.35+.17,z,.30,h*.70,.30,2,0x786f5e,0,0,.055);
  // Connected wooden branches reach organically into a layered, irregular
  // canopy of leaf sprays. No opaque spheres. A single alpha-tested foliage
  // batch for the entire board gives moving viewpoints actual gaps/silhouette.
  const tint=[0xe2eacb,0xc3d2b1,0xf5e1a3,0xbcd1a5];
  const up=new THREE.Vector3(0,1,0),q=new THREE.Quaternion(),rot=new THREE.Euler();
  for(let k=0;k<7;k++){
    const a=k*2.399+seed,r=.55+rand(seed+k)*.64;
    const y0=h*(.49+rand(seed+k*9)*.10)+.18,y1=h*(.75+rand(seed+k*3)*.13)+.18;
    const dx=Math.sin(a)*r,dz=Math.cos(a)*r;
    const delta=new THREE.Vector3(dx,y1-y0,-dz);
    const length=delta.length();
    q.setFromUnitVectors(up,delta.normalize());rot.setFromQuaternion(q);
    b.part(taper,x+dx/2,(y0+y1)/2,z+dz/2,.15,length,.15,2,0x81735f,rot.x,rot.y,rot.z);
  }
  for(let k=0;k<76;k++){
    const a=k*2.399+seed, r=.25+Math.sqrt(rand(k+seed*17))*1.50;
    const u=rand(seed+k*7), y=h*.53+(1-r/2.25)*h*.36+u*.88+.17;
    const sx=.91+rand(seed+k*51)*.77,sy=.71+rand(seed+k*31)*.66;
    leaves.part(leafCard,x+Math.sin(a)*r,y,z+Math.cos(a)*r,sx,sy,1,-1,tint[k%4],
      (rand(seed+k*43)-.5)*2.2,a,rand(seed+k*19)*Math.PI);
  }
  b.flat(x,.177,z,1.58,1.58,13,0x9c9773);
  for(const s of [-1,1]){
    b.box(x+.92*s,.23,z,.13,.12,1.97,1,0x98958a);
    b.box(x,.23,z+.92*s,1.97,.12,.13,1,0x98958a);
  }
}
function streetProps(b,leaves,index) {
  for(const s of [-1,1])for(const t of [-1,1]){
    // Signal pole with masthead and three optical lenses facing intersection.
    const x=s*5.61,z=t*5.61;
    b.part(cyl,x,2.53,z,.17,4.9,.17,6,0x737b7a);
    b.box(x-s*.79,4.97,z,1.66,.11,.13,6,0x8b9490);
    b.box(x-s*1.49,4.58,z,.44,.92,.24,6,0x282b29);
    const lights=[0xff3d31,0xae7830,0x2d503c];
    for(let k=0;k<3;k++){
      b.part(cyl,x-s*1.49,4.89-k*.30,z-t*.147,.20,.071,.20,11,lights[k],Math.PI/2);
      b.box(x-s*1.49,4.99-k*.30,z-t*.19,.25,.035,.16,6,0x353936);
    }
    b.box(x,1.08,z,.33,.26,.34,6,0x797e76);
    // Real lamp pole & LED canopy.
    for(let i=0;i<2;i++){
      const zz=t*(12+i*9),xx=s*5.82;
      b.part(taper,xx,2.53,zz,.21,4.8,.21,6,0x888b86);
      b.part(cyl,xx-s*.65,4.85,zz,.105,1.40,.105,6,0x8f9694,0,0,Math.PI/2);
      b.box(xx-s*1.30,4.82,zz,.64,.11,.34,6,0x515c5b);
      b.box(xx-s*1.30,4.745,zz,.55,.045,.29,11,0xd3d9d2);
    }
    if(index<2)for(const zz of [11,17,23])tree(b,leaves,s*6.72,t*zz,4.4+(zz%3),zz+s+t*6);
    else{
      for(let k=0;k<4;k++){
        const xx=s*(6+k*.62),zz=t*8.2;
        b.part(cyl,xx,.59,zz,.13,.91,.13,12,0xddddc1);
      }
    }
    for(let k=0;k<2;k++){
      const xx=s*7.3,zz=t*(9+k*12);
      b.box(xx,.52,zz,.75,.72,.48,6,0x5f6e69);
      b.box(xx,.91,zz,.78,.10,.50,6,0x758580);
      b.box(xx,.51,zz-.25,.28,.13,.018,6,0x303834);
    }
    // A pair of municipal bollards along the walking route, fire hydrant.
    const hx=s*6.04,hz=t*8.15;
    b.part(cyl,hx,.49,hz,.28,.54,.28,6,0xad4c46);
    b.part(sphere,hx,.78,hz,.35,.24,.35,6,0xb64339);
    b.part(cyl,hx,.52,hz,.16,.48,.16,6,0xb64339,0,0,Math.PI/2);
    b.box(hx,.18,hz,.36,.12,.36,6,0xb64339);
  }
}

function face(b,lot,side,u,y,depth,w,h,tile,tint=WHITE,sub=undefined,thick=.07) {
  // Face 0/-Z in simulation, 1/+X, 2/+Z, 3/-X. Local width is
  // tangent, depth is radial; texture stays upright on each facade.
  const {x,z,spec}=lot,rx=spec.width/2,rz=spec.length/2;
  if(side===0)b.box(x+u,y,z-rz-depth,w,h,thick,tile,tint,0,0,0,sub);
  if(side===1)b.box(x+rx+depth,y,z+u,w,h,thick,tile,tint,0,Math.PI/2,0,sub);
  if(side===2)b.box(x-u,y,z+rz+depth,w,h,thick,tile,tint,0,Math.PI,0,sub);
  if(side===3)b.box(x-rx-depth,y,z-u,w,h,thick,tile,tint,0,-Math.PI/2,0,sub);
}

function paneFace(b,lot,side,u,y,depth,w,h,tile,tint,shape){
  const {x,z,spec}=lot,rx=spec.width/2,rz=spec.length/2;
  if(side===0)b.part(shape,x+u,y,z-rz-depth,w,h,1,tile,tint,0,0);
  if(side===1)b.part(shape,x+rx+depth,y,z+u,w,h,1,tile,tint,0,Math.PI/2);
  if(side===2)b.part(shape,x-u,y,z+rz+depth,w,h,1,tile,tint,0,Math.PI);
  if(side===3)b.part(shape,x-rx-depth,y,z-u,w,h,1,tile,tint,0,-Math.PI/2);
}
const facadePalettes=[
  [2,0xf3dfd4], // brick apartment/shop
  [3,0xbdb8a7], // limestone commercial
  [2,0xc1c4c4], // cool industrial masonry
  [10,0xe1d9c7], // reinforced concrete
];
function building(b,lot,index,id) {
  const {x,z,height,floors,n,spec}=lot,W=spec.width,D=spec.length,F=height/floors;
  const [wall,baseTint]=facadePalettes[(n+(index===2?2:0))%4];
  const tint=rand(id+index*82)>.53?new THREE.Color(baseTint).multiplyScalar(.85).getHex():baseTint;
  const modern=(index===1&&(n===1||n===3))||(index===0&&n===3);
  const industrial=index===2;
  const base=.18,roofY=height-.15;
  let chunk;
  // Core features stay independent from exterior curtain walls.
  chunk=b.begin('foundation',.28);
  b.box(x,.22,z,W,.44,D,10,0x8e8c84);
  b.box(x,.46,z,W-.15,.11,D-.15,3,0xb2ada0);
  b.end(chunk);
  for(let floor=0;floor<floors;floor++){
    const bottom=base+floor*F,top=Math.min(height,bottom+F),fh=top-bottom;
    const cy=bottom+fh*.50;
    chunk=b.begin('slab',bottom+.13,0,.24);
    b.box(x,bottom+.12,z,W-.30,.24,D-.30,10,0xc2c1b8);
    // Columns and staircase/service core leave authentic open slab edges.
    for(const sx of [-1,1])for(const sz of [-1,1])
      b.box(x+sx*(W*.5-.43),cy,z+sz*(D*.5-.43),.32,fh-.17,.32,10,0xc0c1bb);
    b.box(x-.55,cy,z+.31,W*.36,fh-.04,D*.37,10,0x797a73);
    b.end(chunk);
    for(let side=0;side<4;side++){
      const width=side%2===0?W:D;
      const seed=id*19+floor*31+side*17;
      const shop=floor===0&&!industrial;
      // A facade is an independently fractured shell section rather than a
      // solid uniformly scaled box. Each opening has a recess and frame.
      const count=modern?4:shop?3:industrial?2:3;
      const pitch=width/count;
      const lower=shop?.20:industrial?.54:.61,upper=shop?.33:modern?.21:.42;
      const wy=bottom+lower+(fh-lower-upper)*.5,wh=Math.max(.48,fh-lower-upper),ww=pitch*(modern?.88:shop?.84:industrial?.77:.68);
      chunk=b.begin('shell',cy,side,.11+rand(seed)*.20);
      face(b,lot,side,0,bottom+lower*.5,.0,width,lower,wall,tint,undefined,.17);
      face(b,lot,side,0,top-upper*.5,.0,width,upper,wall,tint,undefined,.18);
      const pier=(pitch-ww)*.5;
      for(let k=0;k<=count;k++){
        const u=(k-count*.5)*pitch;
        const pw=(k===0||k===count)?pier:2*pier;
        const uc=u+(k===0?pw*.5:k===count?-pw*.5:0);
        face(b,lot,side,uc,wy,0,pw,wh,wall,tint,undefined,.20);
      }
      // Projecting masonry sill, lintels and honest depth at windows.
      if(!modern){
        if(!shop&&n===1){
          for(let k=0;k<count;k++){
            const u=(k-(count-1)*.5)*pitch;
            for(const v of [-1,1])
              face(b,lot,side,u+v*(ww*.5+.07),wy,.06,.15,wh+.22,3,0xbeb7a7,undefined,.17);
            face(b,lot,side,u,wy+wh*.5+.19,.09,ww+.28,.18,3,0xc7bc9e,undefined,.25);
          }
        }
        if(index===0&&n===2){
          for(const edge of [-1,1])face(b,lot,side,edge*(width/2-.20),cy,.07,.20,fh,3,0xb6a796,undefined,.20);
        }
        for(let k=0;k<count;k++){
          const u=(k-(count-1)*.5)*pitch;
          face(b,lot,side,u,wy-wh*.5-.045,.085,ww+.16,.11,3,0xc9c0ae,undefined,.25);
          face(b,lot,side,u,wy+wh*.5+.02,.055,ww+.11,.10,wall,tint,undefined,.20);
        }
      }
      if(!shop && floor>0&&(!modern||floor%2===0))
        face(b,lot,side,0,bottom+.09,.075,width+.08,.14,3,0xc9c1ae,undefined,.23);
      b.end(chunk);
      // Glass panels have a different failure threshold and can detach into
      // the exposed core as the masonry cracks. No glass draws in the mode alone.
      for(let k=0;k<count;k++){
        const u=(k-(count-1)*.5)*pitch;
        const seed2=seed+k*13;
        const glass=shop||rand(seed2)>.61?5:4;
        const glTint=rand(seed2+1)>.6?0xc4d7d8:rand(seed2+2)>.65?0xa6b0b2:0xffffff;
        for(let q=0;q<4;q++){
          chunk=b.begin('glass',wy,side,.09+rand(seed2+q*7)*.30);chunk.u=u;
          paneFace(b,lot,side,u,wy,-.065,ww-.025,wh-.025,glass,glTint,paneShards[q]);
          b.end(chunk);
        }
        chunk=b.begin('frame',wy,side,.14+rand(seed2+11)*.27);chunk.u=u;
        const mt=modern?0x56666b:shop?0x383c3b:0x696a60;
        const frameW=shop?.064:modern?.05:.069;
        for(const ss of [-1,1]){
          face(b,lot,side,u+ss*(ww*.5-frameW*.5),wy,-.035,frameW,wh,6,mt,undefined,.095);
          face(b,lot,side,u,wy+ss*(wh*.5-frameW*.5),-.035,ww,frameW,6,mt,undefined,.095);
        }
        if(shop||modern){
          face(b,lot,side,u,wy,-.015,.05,wh-.05,6,mt,undefined,.075);
          face(b,lot,side,u,wy+wh*.19,-.015,ww,.043,6,mt,undefined,.075);
          if(shop&&k===1)face(b,lot,side,u+.20,wy-.10,.005,.07,.21,6,0xc8bfb0,undefined,.075);
        }else{
          face(b,lot,side,u,wy+wh*.03,-.015,ww,.045,6,mt,undefined,.07);
        }
        b.end(chunk);
      }
      const inward=(side===0&&z>0)||(side===2&&z<0)||(side===3&&x>0)||(side===1&&x<0);
      if(index===0&&n===2&&floor>0&&!inward){
        chunk=b.begin('awning',bottom+.45,side,.18);
        for(const u of [-width*.29,width*.29]){
          face(b,lot,side,u,bottom+.23,.28,1.69,.13,3,0xab9b85,undefined,.52);
          face(b,lot,side,u,bottom+.92,.48,1.65,.057,6,0x59605b,undefined,.06);
          for(let k=0;k<9;k++)
            face(b,lot,side,u+(k-4)*.19,bottom+.59,.48,.041,.67,6,0x5f6660,undefined,.052);
        }
        b.end(chunk);
      }
      if(index===1&&modern&&floor===floors-1){
        chunk=b.begin('shell',top-.12,side,.24);
        face(b,lot,side,0,top-.13,.09,width+.08,.19,6,0x9da9a5,undefined,.19);
        b.end(chunk);
      }
      if(index===0&&n===0&&inward){
        chunk=b.begin('shell',height-.06,side,.21);
        face(b,lot,side,0,height-.05,.10,width+.07,.18,3,0xc8bc99,undefined,.26);
        for(let corn=-3;corn<=3;corn++)face(b,lot,side,corn*.94,height-.22,.13,.28,.20,3,0xbeb28f,undefined,.17);
        b.end(chunk);
      }
      if(shop&&inward){
        chunk=b.begin('awning',top,side,.17);
        // Real signs are texture assets, horizontal eave canopy kept small
        // to avoid significantly extending the contact envelope.
        const sign=(id+side+(index===1?4:0))%6;
        face(b,lot,side,0,top-.24,.115,width*.68,.42,14,WHITE,sign,.12);
        const cornice=modern?0x7b8077:0x9f685b;
        face(b,lot,side,0,top-.53,.19,width*.86,.075,6,cornice,undefined,.37);
        if(index===0){
          const canopyColor=[0x80644a,0x6d8064,0x9e775f,0x748598][n];
          for(let k=0;k<9;k++)
            face(b,lot,side,(k-4)*width*.091,top-.66,.31,width*.09,.084,11,k%2?0xc7c2a8:canopyColor,undefined,.48);
        }
        b.end(chunk);
      }
      if(industrial && floor===0 && inward){
        // Loading dock face with corrugated rolling shutter and bumper.
        chunk=b.begin('awning',1.2,side,.17);
        face(b,lot,side,0,1.02,.05,2.55,1.72,8,0x9da5a3,undefined,.15);
        face(b,lot,side,0,.32,.19,2.83,.14,6,0x565a53,undefined,.23);
        for(let k=0;k<7;k++)face(b,lot,side,0,.32+k*.245,.15,2.56,.025,6,0x68706e,undefined,.08);
        b.end(chunk);
      }
    }
  }
  chunk=b.begin('roof',height,0,.26);
  b.box(x,roofY,z,W-.16,.21,D-.16,10,0xa5a39b);
  patch(b,x,z,W-.18,D-.18,roofY+.11,7,WHITE,2.6);
  for(const s of [-1,1]){
    b.box(x+s*(W/2-.10),height-.05,z,.20,.28,D,3,0xb4aa95);
    b.box(x,height-.05,z+s*(D/2-.10),W,.28,.20,3,0xb4aa95);
  }
  if(!modern && index===0&&n===0){
    // Two shallow pitched roof faces over brick gables.
    const slope=.24;
    for(const side of [-1,1])
      b.box(x+side*W*.245,height+.46,z,W*.515,.14,D+.08,7,0x85645b,0,0,-side*slope);
    b.box(x,height+.69,z,.34,.18,D+.15,7,0x82645e);
    b.box(x+W*.25,height+.62,z+1.1,.63,1.15,.60,2,0xb8a38d);
    b.box(x+W*.25,height+1.20,z+1.1,.78,.18,.73,3,0xaaa397);
  }else{
    // Mechanical roof features, metal ductwork, rooftop service access.
    b.box(x-1.56,height+.36,z+.87,1.66,.80,1.12,8,0xb4b8b5);
    b.box(x-1.56,height+.80,z+.87,1.79,.10,1.22,6,0xabb1ae);
    for(let k=0;k<6;k++)b.box(x-2.19+k*.25,height+.83,z+.87,.055,.06,1.02,6,0x424b49);
    b.box(x+.58,height+.12,z-.44,2.92,.31,.38,8,0xb1b7b6);
    b.box(x+1.92,height+.67,z-1.67,1.13,1.36,1.26,10,0xc5c2b6);
    b.box(x+1.92,height+1.38,z-1.67,1.29,.16,1.41,3,0xb6b5aa);
    b.part(cyl,x+.09,height+.43,z+2.09,.44,.86,.44,6,0x9da7a3);
    b.part(cyl,x+.09,height+.88,z+2.09,.58,.1,.58,6,0x8d9a94);
  }
  b.end(chunk);
}
function silos(b,lot,id){
  const {x,z,height}=lot;
  let c=b.begin('foundation',.27);
  b.box(x,.23,z,lot.spec.width,.46,lot.spec.length,10,0x9f9e91);b.end(c);
  for(const off of [-1.9,1.9]){
    c=b.begin('tank',2.7,off<0?3:1,.15);
    b.part(cyl,x+off,2.92,z,3.3,5.56,3.3,8,0xa9b0ad);
    b.part(taper,x+off,5.78,z,3.29,.44,3.29,8,0x9fa8a5);
    for(let k=0;k<4;k++)b.part(cyl,x+off,1+k*1.32,z,3.36,.08,3.36,6,0x72817d);
    b.box(x+off,5.93,z,.84,.12,.84,6,0x666f67);
    b.end(c);
    c=b.begin('awning',3.0,0,.12);
    for(let k=0;k<2;k++)b.part(cyl,x+off+.29*(k?1:-1),3.05,z-1.70,.075,5.48,.075,6,0x6c766f);
    for(let k=0;k<17;k++)b.box(x+off,.43+k*.31,z-1.70,.65,.055,.055,6,0x788179);
    b.end(c);
  }
}
function containers(b,lot,id) {
  const {x,z,n}=lot;
  let c=b.begin('foundation',.18);b.box(x,.21,z,6.5,.42,7.3,10,0xa5a198);b.end(c);
  const paints=[0x8f4a3d,0x607c72,0xb9a784,0x758595,0x987851];
  for(let k=0;k<n+2;k++){
    const side=k%2?1:-1,row=Math.floor(k/2),cx=x+side*1.60,cy=1.59+row*2.7;
    c=b.begin('container',cy,side===1?1:3,.1+row*.08);
    const tint=paints[(id+k)%paints.length];
    b.box(cx,cy,z,3.06,2.55,7.15,9,tint);
    for(const s of [-1,1]){
      for(const e of [-1,1]){
        b.box(cx+s*1.53,cy,z+e*3.57,.11,2.62,.11,6,0x66685d);
        b.box(cx+s*1.53,cy+e*1.29,z,.12,.10,7.22,6,0x8e8f80);
      }
      for(const e of [-1,1]){
        b.box(cx,cy+e*1.29,z+s*3.56,3.08,.10,.12,6,0x8e8f80);
        // Door locking rods and hinge hardware at both ends.
        b.box(cx+e*.66,cy,z+s*3.612,.032,2.44,.04,6,0xc4bfb1);
        b.box(cx+e*.49,cy-.18,z+s*3.638,.35,.05,.08,6,0x9a9b8c);
      }
      b.box(cx,cy,z+s*3.603,.045,2.46,.065,6,0x5c635e);
    }
    b.end(c);
  }
}
function rubble(lot,mat,id){
  const b=new CityBatch(), {x,z,spec}=lot;
  for(let k=0;k<21;k++){
    const a=k*2.399+id, rr=2.3+rand(id*121+k*13)*2.45;
    const s=.22+rand(id+k*37)*.9;
    const px=x+Math.sin(a)*rr,pz=z+Math.cos(a)*rr;
    b.part(k%4===0?cube:shard,px,.21+s*.31,pz,s*(.8+rand(k)*.7),s*.53,s*.77,k%3===0?15:10,
      [0xb2afa1,0x9a8c7b,0x858682][k%3],rand(k*7)*2.5,rand(k*3)*3.14,rand(k*11)*1.4);
    if(k%4===0)b.part(cyl,px,.26,pz,.065,s*2,.065,6,0x62625c,Math.PI/2,rand(k)*3.14);
  }
  const m=b.mesh(mat,'Masonry and reinforcing debris');m.visible=false;return m;
}
export function makeRealBoard(course,index){
  const root=new THREE.Group(),mat=material();
  root.name='Realistic Crashout diorama';
  const batch=new CityBatch(),leaves=new CityBatch();
  groundCity(batch,index);runway(batch,course,index);streetProps(batch,leaves,index);
  root.add(batch.mesh(mat,'Roads, sidewalks and infrastructure'));
  if(leaves.p.length){
    const leafMat=new THREE.MeshStandardMaterial({map:texture('city-leaves.png',THREE.SRGBColorSpace),
      vertexColors:true,roughness:.86,metalness:0,side:THREE.DoubleSide,alphaTest:.40,envMapIntensity:.19});
    const leafMesh=leaves.mesh(leafMat,'Leaf spray canopies');
    // Shadow silhouette follows opacity; alpha-tested depth writing retains
    // leaf details on a moving physical tablet, unlike sorted blend cards.
    root.add(leafMesh);root.userData.leafMaterial=leafMat;
  }
  const lots=cityLots(index).map((lot,id)=>{
    const b=new CityBatch();
    if(index===3)containers(b,lot,id);
    else if(index===2&&id%2===1)silos(b,lot,id);
    else building(b,lot,index,id);
    const mesh=b.mesh(mat,'Lot '+id),debris=rubble(lot,mat,id);
    root.add(mesh,debris);
    return {...lot,mesh,debris,chunks:b.chunks,damage:0};
  });
  root.userData.lots=lots;root.userData.cityMaterial=mat;
  return root;
}
const axis=[new THREE.Vector3(0,0,1),new THREE.Vector3(1,0,0),new THREE.Vector3(0,0,-1),new THREE.Vector3(-1,0,0)];
const piv=new THREE.Vector3(),move=new THREE.Vector3(),rotation=new THREE.Quaternion(),damageEuler=new THREE.Euler();
// Transform original structural sections rather than shrinking the silhouette.
// The authoritative scalar controls progressive breaking: facade panels separate
// and lean, glass recesses and twists, columns and slabs rotate/slump while
// exposing the building skeleton. All transforms are deterministic and rebuilt
// from pristine positions/normals/colors on replay seeks.
export function damageRealCity(board,damage){
  board?.userData.lots?.forEach((lot,id)=>{
    const d=clamp(Number(damage?.[id])||0);if(d===lot.damage)return;
    const g=lot.mesh.geometry,p=g.attributes.position,nm=g.attributes.normal,c=g.attributes.color;
    const rest=lot.rest??={p:p.array.slice(),n:nm.array.slice(),c:c.array.slice()};
    if(d===0){
      p.array.set(rest.p);nm.array.set(rest.n);c.array.set(rest.c);
      p.needsUpdate=nm.needsUpdate=c.needsUpdate=true;
      lot.damage=0;lot.debris.visible=false;g.computeBoundingSphere();return;
    }
    for(let ci=0;ci<lot.chunks.length;ci++){
      const ch=lot.chunks[ci],seed=id*734+ci*19+9;
      const a=axis[ch.face],dirX=-Math.sign(lot.x),dirZ=Math.sign(lot.z);
      const f=clamp((d-ch.threshold)/(1-ch.threshold));
      const base=(ch.kind==='foundation');
      const structural=['slab','roof','tank','container'].includes(ch.kind);
      const face=['shell','glass','frame','awning'].includes(ch.kind);
      const glass=ch.kind==='glass';
      const elevationFactor=clamp(ch.y/(lot.height||1));
      const sideFall=(rand(seed)>.5?1:-1);
      const corner=(a.x*dirX+a.z*dirZ)*.5+.6;
      const drop=base?0:structural?f*ch.y*(.46+rand(seed+2)*.24):f*ch.y*(.26+.35*corner);
      const t=base?0:f*(structural?.22+.25*elevationFactor:glass?.62:face?.40:.18);
      piv.set(lot.x,ch.y,-lot.z);
      if(face){
        piv.x+=a.x*(lot.spec.width/2-.12);piv.z+=a.z*(lot.spec.length/2-.12);
        piv.x+=a.z*(ch.u??0);piv.z-=a.x*(ch.u??0);
      }
      const peel=face?f*(glass?(-.72+1.74*rand(seed+4)):.24+.68*rand(seed+4)):0;
      move.set(dirX*(f*.65*elevationFactor)+a.x*peel, -drop,
        dirZ*(f*.52*elevationFactor)+a.z*peel);
      if(glass && f>.38)move.y-=Math.min(ch.y*.30,(f-.38)*2.10);
      damageEuler.set(t*sideFall*(face?a.z||.35:dirZ),t*(rand(seed+6)-.5),t*(face?-a.x||.35:dirX));
      rotation.setFromEuler(damageEuler);
      for(let i=ch.start;i<ch.end;i+=3){
        v.fromArray(rest.p,i).sub(piv).applyQuaternion(rotation).add(piv).add(move);
        // Jagged shell displacement near the corners, uniform section tilt
        // plus a small local bend. Ground stays visible rather than sinking.
        if(face&&!glass){
          const fx=(rest.p[i]-lot.x),fz=(rest.p[i+2]+lot.z);
          v.x+=Math.sin(fz*1.9+ch.y)*f*.12;
          v.z+=Math.sin(fx*1.65+ch.y)*f*.13;
        }
        v.y=Math.max(Math.min(.19,rest.p[i+1]),v.y);v.toArray(p.array,i);
        n.fromArray(rest.n,i).applyQuaternion(rotation).toArray(nm.array,i);
        const scorch=base?d*.07: f*(glass?.78: .20+.19*rand(seed+9));
        for(let k=0;k<3;k++)c.array[i+k]=rest.c[i+k]*(1-scorch);
      }
    }
    p.needsUpdate=nm.needsUpdate=c.needsUpdate=true;
    lot.damage=d;lot.debris.visible=d>.24;
    // Rubble grows into a broader field as damage progresses; hide on seek.
    const f=clamp((d-.24)/.76,.14,1);
    lot.debris.scale.set(1,f,1);
    g.computeBoundingSphere();
  });
}
export function disposeRealCity(board){
  if(!board)return;
  board.removeFromParent();
  board.traverse(o=>o.geometry?.dispose());
  disposeMaterial(board.userData.cityMaterial);
  if(board.userData.leafMaterial)disposeMaterial(board.userData.leafMaterial);
}

// Preview-only surroundings: natural atmospheric perspective beyond the
// miniature's edge without adding objects to the shared AR camera image.
function previewTerrain(b,index){
  const course=courses[index],water=index===3,embank=index===0||index===2;
  const far=Math.min(course.start-24,-160);
  const h=(x,z)=>{
    if(!embank)return -.96;
    const distance=Math.max(0,Math.abs(x)-5.37);
    const near=clamp(1-distance/23);
    const grade=elevation(course,Math.min(-26,z));
    const taper=clamp((-26-z)/9);
    const undulation=(Math.sin(x*.127+z*.071)*.55+Math.cos(z*.096-x*.051)*.43+.30)*clamp(distance/13);
    return -.96+(grade-.12)*near*taper+undulation*(1-near*.60);
  };
  // Fine tiled terrain only in chase preview, not collision/AR. The
  // longitudinal embankment slopes naturally under guardrail on hill routes.
  if(!water)for(const side of [-1,1]){
    const xx=[5.38,7.4,10.5,14,18,23,29,36,44,52,62,74,88,104,122];
    const zNear=-26,step=4.4;
    for(let j=0;zNear-j*step>far;j++)for(let i=0;i<xx.length-1;i++){
      const za=zNear-(j+1)*step,zb=zNear-j*step,x0=xx[i]*side,x1=xx[i+1]*side;
      const shoulder=i===0;
      const noise=rand(j*31+i*9+side*71);
      const tint=shoulder?0xb6b3a1:noise>.60?0xd3d9c0:noise>.28?0xe5e5cb:0xc3cdb2;
      b.terrain(Math.min(x0,x1),Math.max(x0,x1),za,zb,h,shoulder?1:13,tint);
    }
    // Dry scrub, scattered low bushes and verge markers. These are outside
    // the game board; low organic shapes add parallax without extra draws.
    for(let k=0;k<132;k++){
      const z=-30-rand(k*73+side*11)*(Math.abs(far)-35),x=side*(8.0+rand(k*17+side*97)*45);
      const y=h(x,z),r=.32+rand(k*3+side)*1.23;
      if(k%6===0){
        b.part(taper,x,y+1.05,z,.15,2.1,.15,2,0x8c846d);
        for(let j=0;j<6;j++) {
          const a=j*2.4+k;
          b.part(shrubGeo,x+Math.sin(a)*r*.6,y+1.8+rand(j*17+k)*.69,z+Math.cos(a)*r*.6,r*1.36,r*.94,r*1.13,13,0xaac397,0,a);
        }
      }else{
        for(let j=0;j<3;j++)b.part(shrubGeo,x+Math.sin(j*2.4+k)*r*.45,y+r*.24,z+Math.cos(j*2.4+k)*r*.45,r*.91,r*.47,r*.93,13,0xb0bd92,0,k);
      }
    }
    for(let k=0;k<6;k++){
      const x=side*6.65,z=-39-k*17,y=h(x,z);
      b.box(x,y+.48,z,.075,.96,.075,11,0xd4cfb9);
      b.box(x,y+.82,z,.103,.21,.105,6,0xa89a64);
    }
    // Roadside service/industrial buildings with true footprint and sloped
    // roofs, rather than identical slab silhouettes. Keep far from driving lane.
    for(let k=0;k<5;k++){
      const z=-42-k*18.2+rand(k+side*27)*4.8,x=side*(26+rand(k*7+side*14)*9);
      const y=h(x,z),w=5.5+rand(k*3+side)*4.3,d=7.2+rand(k*19+side)*4.8,hh=3.5+rand(k*51+side)*2.7;
      const tint=[0xd4c8ba,0xc5bbb0,0xc1c8c6,0xb6beb7][k%4];
      b.box(x,y+hh/2,z,w,hh,d,k%3===0?2:3,tint);
      if(k%2===0){
        for(const ss of [-1,1])b.box(x+ss*w*.245,y+hh+.38,z,w*.52,.12,d+.15,7,0xb4a096,0,0,-ss*.25);
      }else b.box(x,y+hh+.10,z,w+.24,.22,d+.24,7,0xb1b5af);
      for(let q=0;q<3;q++){
        b.box(x+(q-1)*w*.28,y+1.65,z+d*.5+.05,w*.19,1.65,.09,4,0xc0c9ca);
        b.box(x-side*(w*.5+.06),y+1.63,z+(q-1)*d*.29,.09,1.65,d*.19,4,0xb3c0c1);
      }
      b.flat(x,y+.02,z+d*.75,w+1.1,d*.5,0,0xc3c6be);
    }
  }
  else{
    // Harbor approach over estuary water: deck poles, low bulkhead and
    // quayside stacks add recognizable port details without a sky-only void.
    for(const side of [-1,1])for(let k=0;k<8;k++){
      const x=side*(16+(k%2)*9),z=-33-k*13;
      b.box(x,-.24,z,12,.50,9,10,0xbfb8a8);
      b.box(x,1.4,z,3.1,2.6,7,9,[0xa17c62,0x839d95,0xb3a48c][k%3]);
      b.box(x,2.8,z,3.1,.14,7.1,9,0xb7a68f);
      for(const end of [-1,1])b.part(cyl,x+end*5.5,.42,z+4.6,.55,.90,.55,6,0x8e8272);
    }
  }
}
export function makeRealBackdrop(index=0) {
  const b=new CityBatch();
  const map=texture('city-color.jpg',THREE.SRGBColorSpace);
  const mat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.94,metalness:0,map});
  const water=index===3;
  // Outside the active intersection only, visual streets extend into a
  // surrounding neighbourhood. The square remains the sole physics arena.
  // Fine repeated surface eliminates a stretched ground texture.
  b.box(0,-1.53,-32,360,1.0,350,10,water?0x81969d:0xb9bab2);
  patch(b,0,-32,360,350,-1.01,water?4:13,water?0xaabfc4:0xc6cdb8,6);
  previewTerrain(b,index);
  for(const s of [-1,1]){
    // Road segments outside the contact city at its original street width.
    for(let j=0;j<20;j++){
      const along=s*(28+j*4.5);
      if(s>0)b.flat(0,-.89,along,10,4.5,0,WHITE);
      b.flat(along,-.89,0,4.5,10,0,WHITE);
      for(const o of [-.12,.12]){
        if(s>0)b.flat(o,-.877,along,.11,4.5,12,WHITE);
        b.flat(along,-.877,o,4.5,.11,12,WHITE);
      }
    }
  }
  for(let j=0;j<23;j++){
    const x=-155+j*13.5,seed=j*19+index*13;
    if(index!==1 && !water)b.part(sphere,x,-10.3,116+rand(seed)*37,52+rand(seed+1)*44,34+rand(seed+2)*21,59,13,
      index===2?0xd4dbc8:0xc9d7c2,0,rand(seed+3)*3);
  }
  // Distant skyline is baked as strips of actual window/stone UVs. Fog
  // creates a soft depth layer instead of cartoon silhouette towers.
  for(let row=0;row<2;row++)for(let j=0;j<20;j++){
    const seed=j*17+row*73+index*11,wx=-119+j*12.4+row*3.4,wz=48+row*27+rand(seed)*8;
    if(Math.abs(wx)<6.1)continue;
    const ww=6+rand(seed+1)*5,deep=7+rand(seed+2)*5;
    const height=5+rand(seed+3)*(index===1?39:index===3?14:24)+(row===1?6:0);
    const tint=[0xe0dbce,0xb2b7b7,0xbdc8cc,0xc9ccc7,0xd5c5b8][j%5];
    const wall=(j+row)%4===1?2:3;
    b.box(wx,(height-2)/2,wz,ww,height+2,deep,wall,tint);
    b.box(wx,height+.30,wz,ww+.16,.48,deep+.16,7,0xd4d7cf);
    if(j%5===0){
      const bonus=5+rand(seed+7)*7;
      b.box(wx+ww*.12,height+bonus*.5,wz,ww*.63,bonus,deep*.73,wall,tint);
      b.box(wx+ww*.12,height+bonus,wz,ww*.68,.21,deep*.77,3,0xc7c7bc);
      for(let level=1;level<bonus-1;level+=2.6)b.box(wx+ww*.12,height+level,wz-deep*.366-.04,ww*.49,1.4,.08,4,0xc2d0d2);
    }
    for(let floor=1;floor<height-1;floor+=2.85){
      const windows=Math.max(2,Math.floor(ww/2.5));
      for(let k=0;k<windows;k++){
        const xx=wx+(k-(windows-1)*.5)*ww/windows, win=ww/windows*.72;
        const lit=rand(seed+floor*3+k*13);
        const shade=lit>.83?0xd3c9ac:lit>.54?0xdce4e6:lit>.36?0x87959b:0xb9c8ce;
        b.box(xx,floor,wz-deep*.5-.05,win,1.63,.055,lit>.83?5:4,shade);
        if(j%4===2)b.box(xx,floor,wz-deep*.5-.085,.10,1.67,.10,6,0x9fa7a2);
        b.box(xx,floor-.86,wz-deep*.5-.056,win+.13,.10,.14,3,0xbcc4bd);
        b.box(xx,floor,wz+deep*.5+.05,win,1.63,.055,4,0xc4d0d3);
      }
      for(let side of [-1,1]){
        for(let k=0;k<3;k++){
          b.box(wx+side*(ww/2+.04),floor,wz+(k-1)*deep*.30,.06,1.51,deep*.22,4,0x9db1bc);
        }
      }
    }
    if(j%4===1){
      b.box(wx,height+1,wz,ww*.56,1.4,deep*.60,8,0xc8cdc8);
      if(row===1)b.part(cyl,wx,height+3.9,wz,.14,4.5,.14,6,0xb8bebe);
    }else if(j%4===2){
      b.box(wx,height+.8,wz,ww*.73,1.4,deep*.75,wall,tint);
      b.box(wx,height+1.55,wz,ww*.76,.18,deep*.78,3,0xc4c6bf);
    }else if(j%4===3){
      b.box(wx,height+.57,wz+deep*.17,ww*.37,.94,deep*.36,8,0xb1b7b2);
      b.box(wx-ww*.33,height+.54,wz-deep*.34,.60,1.08,.60,10,0xb6b8ae);
    }
  }
  // Side blocks and green lots away from the active street.
  for(let j=0;j<8;j++)for(const s of [-1,1]){
    const xx=s*(39+j*13),zz=15+rand(j+s*4)*10;
    b.box(xx,2.8,zz,8.3,7.4,8.6,3,j%2?0xc7c8b9:0xb5aaa1);
    for(let floor=1;floor<6;floor+=2.40)
      for(let k=0;k<3;k++)b.box(xx+(k-1)*2.55,floor,zz-4.35,1.56,1.4,.14,4,0xced6d3);
    b.box(xx,6.7,zz,8.5,.28,8.8,7,0xb2b4a9);
  }
  const o=b.mesh(mat,'Preview atmospheric skyline');
  o.castShadow=false;o.receiveShadow=false;return o;
}
export function disposeRealBackdrop(backdrop) {
  backdrop?.removeFromParent();
  backdrop?.geometry?.dispose();if(backdrop?.material)disposeMaterial(backdrop.material);
}
export function makeRealSky(){
  return new THREE.Mesh(new THREE.SphereGeometry(340,40,24),new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,
    uniforms:{sun:{value:new THREE.Vector3(.38,.65,.46).normalize()}},
    vertexShader:'varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`
      varying vec3 ray;uniform vec3 sun;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453123);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),f.x),f.y);}
      float fbm(vec2 p){float f=0.,a=.55;for(int i=0;i<5;i++){f+=noise(p)*a;p=p*2.04+vec2(9.2,1.7);a*=.51;}return f;}
      void main(){
        vec3 d=normalize(ray);
        float h=pow(max(0.,d.y),.48);
        vec3 col=mix(vec3(.77,.80,.81),vec3(.18,.39,.64),h);
        float glow=pow(max(0.,dot(d,sun)),12.);
        col=mix(col,vec3(.96,.91,.78),glow*.25);
        vec2 p=d.xz/(max(.07,d.y)+.27)*2.4;
        float c=smoothstep(.53,.75,fbm(p+vec2(.4,2.8)))*smoothstep(.01,.19,d.y);
        vec3 cloud=mix(vec3(.69,.72,.76),vec3(.94,.94,.91),smoothstep(.47,.85,fbm(p+vec2(.12,.25))));
        col=mix(col,cloud,c*.82);
        col=mix(col,vec3(.68,.73,.75),(1.-smoothstep(-.12,.10,d.y))*.75);
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`
  }));
}
