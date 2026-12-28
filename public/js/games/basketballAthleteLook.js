import * as THREE from '../../vendor/three/three.module.js';

// Turns one shared anatomical mesh into distinct athletes: per-player body
// sculpting on the CPU, a small painted head mask, original tattoo art and
// hair geometry. All coordinates are the mesh's undeformed rest pose, metres.
const {clamp,lerp,smoothstep:ss3}=THREE.MathUtils;
const ss=(a,b,x)=>ss3(x,a,b),bump=(x,c,w)=>Math.exp(-(((x-c)/w)**2));
export const HEAD={z:.052,y0:1.44,y1:1.75};   // cylindrical unwrap of head and neck
const table=(rows,x)=>{for(let i=1;i<rows.length;i++)if(x<=rows[i][0]){const [a,b]=rows[i-1],[c,d]=rows[i];return lerp(b,d,(x-a)/(c-a));}return rows.at(-1)[1];};
function rng(seed){let s=(seed>>>0)||1;return ()=>((s=Math.imul(s^(s>>>15),2246822519)+0x9e3779b9>>>0)/4294967296);}
function noise2(x,y){const h=(i,j)=>{const v=Math.sin(i*127.1+j*311.7)*43758.5453;return v-Math.floor(v);};const i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j,u=f*f*(3-2*f),v=g*g*(3-2*g);return lerp(lerp(h(i,j),h(i+1,j),u),lerp(h(i,j+1),h(i+1,j+1),u),v);}

// ------------------------------------------------------------ face & scalp
// a = |angle from the nose| in radians; ears sit near a = 1.5.
const HAIRLINE=[[0,1.683],[.42,1.684],[.80,1.689],[1.02,1.662],[1.16,1.600],[1.34,1.600],[1.42,1.640],[1.72,1.642],[1.95,1.600],[2.3,1.545],[3.2,1.540]];
const CHEEKLINE=[[0,1.571],[.30,1.571],[.45,1.560],[.85,1.571],[1.12,1.598],[1.34,1.604],[1.5,1.56],[1.7,1.50]];
const JAWLINE=[[0,1.500],[.5,1.500],[1.0,1.508],[1.35,1.530],[1.6,1.56]];
export const scalpMask=(a,y)=>ss(-.002,.003,y-table(HAIRLINE,a));
const mouthGap=(a,y)=>1-ss(.85,1.15,Math.hypot(a/.30,(y-1.5475)/.0098));
function facialHair(kind,a,y){
 if(kind==='clean')return 0;
 const area=ss(-.002,.004,table(CHEEKLINE,a)-y)*ss(-.004,.005,y-table(JAWLINE,a))*(1-ss(1.36,1.50,a));
 const keep=area*(1-mouthGap(a,y));
 // Follows the lip: full beside the philtrum, thinning and dropping to a point past the corners.
 const rise=1.5553-.012*Math.max(0,a-.13),drop=1.5655-.012*a-.030*Math.max(0,a-.16);
 const stache=ss(-.0012,.0014,y-rise)*(1-ss(-.0018,.0014,y-drop))*(1-ss(.23,.34,a))*(.55+.45*ss(.015,.06,a));
 // Rounded chin patch with a narrow soul patch under the lip.
 const chin=Math.max((1-ss(.80,1.10,Math.hypot(a/.36,(y-1.5135)/.0165))),(1-ss(.05,.10,a))*ss(1.516,1.520,y)*(1-ss(1.5335,1.5365,y))*.85);
 const connect=bump(a,.345,.048)*ss(1.508,1.522,y)*(1-ss(1.553,1.562,y));
 const edge=1-ss(.012,.018,y-table(JAWLINE,a)-.004); // narrow band along the jaw
 switch(kind){
  case 'stubble':return Math.max(keep*.40,stache*.42);
  case 'mustache':return stache;
  case 'goatee':return Math.max(stache*.85,chin);
  case 'circle':return Math.max(stache,chin,connect);
  case 'chinstrap':return Math.max(area*edge*(1-mouthGap(a,y)),chin*.9);
  case 'short':return Math.max(keep*.80,stache*.85);
  case 'full':return Math.max(keep,stache,connect);
 }
 return 0;
}
const HAIR_LENGTH={buzz:.0025,waves:.004,fade:.008,cornrows:.002,twists:.003,locs:.003,flattop:.006,puff:.004,afro:.004,bald:0};
const BEARD_LENGTH={mustache:.0025,goatee:.004,circle:.0035,chinstrap:.0025,short:.0035,full:.0095};
function scalpDensity(style,a,y){
 if(style==='bald')return scalpMask(a,y)*.13;          // clean-shaven shadow
 let d=scalpMask(a,y);
 if(['fade','flattop','puff','waves'].includes(style))d*=lerp(1,ss(1.585,1.672,y),ss(.95,1.12,a)); // tapered sides
 if(style==='buzz')d*=.78;
 return d;
}
/** The front of the face, projected flat at about 0.3 mm per texel and drawn
 * hair by hair. R hair, G lips, B shading (128 neutral), A expression creases.
 * Landmarks are measured from the mesh; proportions follow adult male averages. */
export const FACE={x:.080,y0:1.490,y1:1.710};
export function faceSheet(look,seed,size=512){
 const R=rng(seed+77),layer=fill=>{const c=document.createElement('canvas');c.width=c.height=size;const g=c.getContext('2d',{willReadFrequently:true});g.fillStyle=fill;g.fillRect(0,0,size,size);g.lineCap='round';return g;};
 const X=x=>(x/FACE.x*.5+.5)*size,Y=y=>(FACE.y1-y)/(FACE.y1-FACE.y0)*size,mm=size/(FACE.x*2)/1000;
 const hair=layer('#000'),lips=layer('#000'),shade=layer('#808080'),crease=layer('#000');
 const tone=(v,a)=>v>0?`rgba(255,255,255,${a})`:`rgba(0,0,0,${a})`;
 const dab=(g,x,y,rx,ry,v,a,rot=0)=>{g.save();g.translate(X(x),Y(y));g.rotate(rot);g.scale(rx*1000*mm,ry*1000*mm*.727);const q=g.createRadialGradient(0,0,0,0,0,1);q.addColorStop(0,tone(v,a));q.addColorStop(.5,tone(v,a*.55));q.addColorStop(1,tone(v,0));g.fillStyle=q;g.fillRect(-1,-1,2,2);g.restore();};
 // Soft line: several translucent passes, no canvas filters (Safari lacks them).
 const line=(g,pts,width,v,a)=>{for(const k of [3.6,3,2.5,2.05,1.65,1.3,1,.7,.4]){g.strokeStyle=tone(v,a*.15);g.lineWidth=width*mm*k;g.beginPath();g.moveTo(X(pts[0][0]),Y(pts[0][1]));if(pts.length===3)g.quadraticCurveTo(X(pts[1][0]),Y(pts[1][1]),X(pts[2][0]),Y(pts[2][1]));else g.bezierCurveTo(...pts.slice(1).flatMap(p=>[X(p[0]),Y(p[1])]));g.stroke();}};
 const both=f=>{for(const s of [-1,1])f(s);};
 const age=(seed>>>5)%10/10,browW=1+look.face[2]*.28,lipFull=1+look.face[3]*.16;
 // --- form shading: what light does around a skull, kept low so real lights lead
 both(s=>{
  dab(shade,s*.0150,1.6270,.0075,.0085,-1,.30);                               // inner socket beside the bridge
  line(shade,[[s*.0175,1.6262],[s*.0300,1.6372],[s*.0465,1.6262]],.75,-1,.34);  // lid crease
  dab(shade,s*.0310,1.6345,.0170,.0050,-1,.13);
  line(shade,[[s*.0165,1.6165],[s*.0240,1.6085],[s*.0350,1.6085]],1.9,-1,.10+age*.07); // tear trough
  dab(shade,s*.0310,1.6085,.0130,.0032,1,.05);
  dab(shade,s*.0078,1.5722,.0046,.0022,-1,.80,s*.25);                          // nostril
  line(shade,[[s*.0128,1.5830],[s*.0202,1.5800],[s*.0158,1.5690]],.9,-1,.22);   // wing of the nose
  dab(shade,s*.0125,1.5950,.0050,.0160,-1,.12);                               // side plane of the nose
  dab(shade,s*.0270,1.5485,.0032,.0026,-1,.34);                               // corner of the mouth
  dab(shade,s*.0430,1.5980,.0150,.0075,1,.10,s*-.35);                         // cheekbone
  dab(shade,s*.0400,1.5720,.0130,.0140,-1,.10);
  line(shade,[[s*.0185,1.5745],[s*.0275,1.5670],[s*.0325,1.5520]],1.8,-1,.11+age*.12); // resting fold
  line(shade,[[s*.0040,1.5660],[s*.0050,1.5620],[s*.0056,1.5588]],.8,1,.10);    // philtrum ridges
 });
 dab(shade,0,1.5615,.0032,.0046,-1,.14);dab(shade,0,1.5815,.0060,.0050,1,.12);dab(shade,0,1.6060,.0040,.0190,1,.10);
 dab(shade,0,1.5348,.0150,.0040,-1,.26);dab(shade,0,1.5200,.0120,.0080,1,.07);dab(shade,0,1.6600,.0260,.0110,1,.05);
 // Skin is never even: faint mottling, a few pores of colour, the odd mole.
 for(let i=0;i<90;i++)dab(shade,(R()*2-1)*.062,1.505+R()*.175,.003+R()*.006,.003+R()*.006,R()<.5?-1:1,.030);
 for(let i=0;i<4+seed%5;i++)dab(shade,(R()*2-1)*.050,1.515+R()*.150,.0007+R()*.0005,.0009+R()*.0006,-1,.32);
 // --- creases that only appear with an expression
 both(s=>{
  line(crease,[[s*.0178,1.5765],[s*.0300,1.5700],[s*.0355,1.5500]],1.7,1,.80);
  for(const d of [0,1,2])line(crease,[[s*.0485,1.6210-d*.0022],[s*.0525,1.6218-d*.0036],[s*.0565,1.6235-d*.0062]],.5,1,.24);
  line(crease,[[s*.0050,1.6350],[s*.0062,1.6400],[s*.0056,1.6455]],1.0,1,.42);
 });
 // --- lips: cupid's bow above, fuller below, soft at the border
 const top=1.5572+.0008*(lipFull-1)*6,low=1.5380-.0010*(lipFull-1)*6;
 for(const [k,a] of [[1.05,.30],[1,.45],[.94,.75]]){
  lips.fillStyle=tone(1,a);lips.beginPath();const c=1.5490,y=v=>Y(c+(v-c)*k),x=v=>X(v*k);
  lips.moveTo(x(-.0262),y(1.5488));lips.bezierCurveTo(x(-.0170),y(1.5545),x(-.0100),y(top+.0006),x(-.0055),y(top));lips.quadraticCurveTo(x(-.0022),y(top-.0004),x(0),y(top-.0015));lips.quadraticCurveTo(x(.0022),y(top-.0004),x(.0055),y(top));lips.bezierCurveTo(x(.0100),y(top+.0006),x(.0170),y(1.5545),x(.0262),y(1.5488));
  lips.bezierCurveTo(x(.0180),y(1.5405),x(.0090),y(low),x(0),y(low));lips.bezierCurveTo(x(-.0090),y(low),x(-.0180),y(1.5405),x(-.0262),y(1.5488));lips.fill();
 }
 both(s=>line(shade,[[0,1.5487],[s*.0090,1.5502],[s*.0255,1.5488]],.55,-1,.62)); // where the lips meet
 dab(shade,0,1.5530,.0190,.0032,-1,.16);dab(shade,0,1.5432,.0110,.0026,1,.10);
 // --- hair: short strokes that follow growth direction
 const stroke=(x,y,ang,len,w,a)=>{hair.strokeStyle=tone(1,a);hair.lineWidth=Math.max(.8,w*mm);hair.beginPath();const dx=Math.cos(ang)*len,dy=Math.sin(ang)*len;hair.moveTo(X(x),Y(y));hair.quadraticCurveTo(X(x+dx*.55),Y(y+dy*.55+len*.06),X(x+dx),Y(y+dy));hair.stroke();};
 both(s=>{
  // Male brow: low on the orbital rim, nearly level, thick then tapering past the outer corner.
  const mid=t=>1.6392+.0040*Math.sin(Math.min(1,t/.72)*Math.PI/2)-.0062*Math.max(0,(t-.62)/.38)**1.5,wide=t=>(.0046*ss(-.05,.22,t)*(1-.80*ss(.42,1,t))+.0006)*browW;
  for(let i=0;i<330;i++){const t=R()**.92,v=(R()+R()-1),x=.0118+t*.0430,y=mid(t)+v*wide(t);
   const up=lerp(1.15,.10,ss(0,.42,t))-.55*ss(.55,1,t)-v*.45,ang=s>0?up:Math.PI-up;
   stroke(s*x,y,ang,.0030+R()*.0028,.24+R()*.16,(.34+R()*.40)*(.45+.55*ss(0,.18,t)));}
  for(let i=0;i<16;i++){const t=i/15;dab(hair,s*(.0135+t*.0385),mid(t),.0036,wide(t)*1.25,1,.26);}
 });
 if(look.facial!=='clean'){
  const stubble=look.facial==='stubble',dense=look.facial==='full'||look.facial==='short',count=Math.round((stubble?4200:look.facial==='mustache'?1100:dense?3000:1900)*(size<512?.55:1)),ymax=look.facial==='mustache'?1.549:1.496;
  const density=(x,y)=>{const a=Math.asin(Math.min(1,Math.abs(x)/.078));return facialHair(look.facial,a,y)*(1-ss(.72,.90,a));};
  if(!stubble){ // depth under the strands: one small density map, smoothed as it is scaled up
   const n=72,c=document.createElement('canvas');c.width=c.height=n;const g=c.getContext('2d'),im=g.createImageData(n,n);
   for(let j=0;j<n;j++)for(let i=0;i<n;i++){const k=(j*n+i)*4;im.data[k]=im.data[k+1]=im.data[k+2]=255;im.data[k+3]=255*(dense?.80:.42)*Math.min(1,density(((i+.5)/n*2-1)*FACE.x,FACE.y1-(j+.5)/n*(FACE.y1-FACE.y0)));}
   g.putImageData(im,0,0);hair.imageSmoothingEnabled=true;hair.imageSmoothingQuality='high';hair.drawImage(c,0,0,size,size);
  }
  let made=0;for(let i=0;i<count*9&&made<count;i++){
   const x=(R()*2-1)*.066,y=ymax+R()*(1.580-ymax),a=Math.asin(Math.min(1,Math.abs(x)/.078)),d=density(x,y);
   if(R()>d*(stubble?2:1))continue;made++;const s=Math.sign(x)||1,lip=y>1.5525&&a<.40;
   if(stubble){hair.fillStyle=tone(1,.30+R()*.35);hair.fillRect(X(x),Y(y),Math.max(1,.32*mm),Math.max(1,.32*mm));continue;}
   const out=lip?-.55-1.0*(1-Math.min(1,a/.10)):-1.35+.35*Math.min(1,a/.7)+(R()-.5)*.5,ang=s>0?out:Math.PI-out;
   stroke(x,y,ang,.0024+R()*(look.facial==='full'?.0042:.0026),.22+R()*.18,.26+R()*.42);
  }
 }
 const px=[hair,lips,shade,crease].map(g=>g.getImageData(0,0,size,size).data),data=new Uint8Array(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){const a=(y*size+x)*4,b=((size-1-y)*size+x)*4;for(let k=0;k<4;k++)data[b+k]=px[k][a];}
 const t=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=8;t.needsUpdate=true;return t;
}
/** Signed distance (metres) inside a basketball jersey's top edge: a scooped
 * neck, straps over the shoulder and deep round armholes. Twin of the shader. */
export function jerseyEdge(x,y,z){
 const ax=Math.abs(x),oval=(px,py,rx,ry)=>{const a=px/rx,b=py/ry,f=Math.hypot(a,b);return f<1e-4?-Math.min(rx,ry):f*(f-1)/Math.hypot(px/(rx*rx),py/(ry*ry));};
 const neck=oval(ax,Math.max(0,1.470-y),.084,lerp(.060,.116,ss(-.02,.03,z))),arm=oval(Math.min(0,ax-.207),y-1.374,.075,.102);
 return Math.min(neck,arm);
}
/** RGBA mask: r hair density, g lips, b form shading, a neck ink. */
export function headMask(look,seed,size=512){
 const W=size,H=size/2,data=new Uint8Array(W*H*4),r0=seed%97;
 const neck=look.ink.neck?neckInk(W,H,seed):null;
 for(let j=0;j<H;j++){
  const y=lerp(HEAD.y0,HEAD.y1,(j+.5)/H);
  for(let i=0;i<W;i++){
   const th=((i+.5)/W*2-1)*Math.PI,a=Math.abs(th),k=(j*W+i)*4,n=noise2(i*.55+r0,j*.55),fine=noise2(i*1.7+r0,j*.8);
   let hair=scalpDensity(look.hair,a,y);
   if(look.hair==='waves')hair*=.93+.07*Math.sin((y-1.735)*760+Math.cos(th*2)*2.6+n*1.5);
   if(look.hair==='cornrows'){const part=Math.abs(((Math.sin(th)*5.2)%1+1)%1-.5)*2;hair*=lerp(1,.35+.65*ss(.05,.3,part),ss(1.64,1.68,y));}
   const beard=facialHair(look.facial,a,y)*ss(.60,.80,a);
   data[k]=255*clamp(Math.max(hair*(.86+n*.18),beard*(.80+fine*.26)),0,1);data[k+1]=0;
   const sh=.16*bump(a,.90,.20)*bump(y,1.566,.024)+.12*bump(a,.98,.12)*bump(y,1.655,.02)+.22*bump(a,1.0,.5)*bump(y,1.500,.010);
   data[k+2]=255*clamp(sh,0,1);
   data[k+3]=neck?neck[((H-1-j)*W+i)*4+3]:0;
  }
 }
 const t=new THREE.DataTexture(data,W,H,THREE.RGBAFormat);
 t.wrapS=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;return t;
}

// ------------------------------------------------------------ tattoo art
// Original geometric and botanical motifs, drawn as ink coverage only.
function inkCanvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');g.strokeStyle=g.fillStyle='#000';g.lineCap=g.lineJoin='round';return [c,g];}
const motifs=[
 function star(g,r){g.beginPath();for(let i=0;i<16;i++){const a=i*Math.PI/8,q=i%4===0?r:i%2?r*.24:r*.52;g.lineTo(Math.sin(a)*q,-Math.cos(a)*q);}g.closePath();g.stroke();g.beginPath();g.arc(0,0,r*.72,0,7);g.stroke();g.beginPath();g.arc(0,0,r*.14,0,7);g.fill();},
 function rosette(g,r){for(let k=0;k<3;k++){const n=5+k*2,q=r*(.34+k*.31);for(let i=0;i<n;i++){g.save();g.rotate(i*Math.PI*2/n+k*.3);g.beginPath();g.moveTo(0,-q*.35);g.quadraticCurveTo(q*.42,-q*.72,0,-q);g.quadraticCurveTo(-q*.42,-q*.72,0,-q*.35);g.stroke();g.restore();}}},
 function mountain(g,r){g.beginPath();g.moveTo(-r,r*.5);g.lineTo(-r*.35,-r*.6);g.lineTo(0,-r*.05);g.lineTo(r*.3,-r*.4);g.lineTo(r,r*.5);g.closePath();g.stroke();for(let i=0;i<7;i++){const x=-r*.35+i*r*.05;g.beginPath();g.moveTo(x,-r*.55+i*r*.13);g.lineTo(x-r*.12,r*.45);g.stroke();}},
 function wing(g,r){for(let i=0;i<7;i++){g.beginPath();g.moveTo(-r*.7,r*.5-i*r*.09);g.quadraticCurveTo(r*.1,r*.45-i*r*.22,r*(.95-i*.09),r*.25-i*r*.21);g.stroke();}g.beginPath();g.moveTo(-r*.7,r*.55);g.quadraticCurveTo(-r*.9,-r*.2,-r*.25,-r*.95);g.stroke();},
 function eyeDiamond(g,r){for(const q of [1,.74]){g.beginPath();g.moveTo(0,-r*q);g.lineTo(r*.62*q,0);g.lineTo(0,r*q);g.lineTo(-r*.62*q,0);g.closePath();g.stroke();}g.beginPath();g.arc(0,0,r*.2,0,7);g.fill();for(let i=0;i<8;i++){g.save();g.rotate(i*Math.PI/4);g.beginPath();g.moveTo(0,-r*.28);g.lineTo(0,-r*.42);g.stroke();g.restore();}},
];
function filler(g,w,y0,y1,R){ // flowing background that binds the pieces together
 for(let i=0;i<Math.round((y1-y0)/9);i++){const y=y0+R()*(y1-y0),x=R()*w,l=18+R()*34,d=R()<.5?-1:1;g.lineWidth=1.2+R()*2.4;g.beginPath();g.moveTo(x,y);g.bezierCurveTo(x+l*.4,y-d*14,x+l*.7,y+d*16,x+l,y+d*2);g.stroke();if(R()<.35){g.beginPath();g.arc(x+l+5,y,1.5+R()*2,0,7);g.fill();}}
}
function armDesign(g,w,h,kind,R){
 const Y=t=>t/2.15*h,place=(t0,t1,n)=>{for(let i=0;i<n;i++){const y=Y(lerp(t0,t1,(i+.5)/n)),r=lerp(26,40,R());for(const x of [w*(.24+R()*.12),w*(.70+R()*.12)]){g.save();g.translate(x,y+(R()-.5)*16);g.rotate((R()-.5)*.7);g.lineWidth=2.6;motifs[Math.floor(R()*motifs.length)](g,r);g.restore();}}};
 const band=(t,th)=>{const y=Y(t);g.fillRect(0,y,w,th);g.fillRect(0,y+th*3.4,w,th);for(let i=0;i<10;i++){const x=(i+.5)*w/10;g.beginPath();g.moveTo(x-w/20,y+th*3);g.lineTo(x,y+th*1.4);g.lineTo(x+w/20,y+th*3);g.closePath();g.fill();}};
 if(kind==='band')band(.48,6);
 if(kind==='half'){filler(g,w,Y(.10),Y(.92),R);place(.10,.90,3);band(.93,4);}
 if(kind==='forearm'){filler(g,w,Y(1.10),Y(1.80),R);place(1.12,1.74,3);}
 if(kind==='sleeve'){filler(g,w,Y(.08),Y(1.86),R);filler(g,w,Y(.08),Y(1.86),R);place(.10,1.82,6);band(1.86,3);}
}
/** Both arms and calves in one sheet: [left arm | right arm], with legs below t=2.15. */
export function inkSheet(ink,seed,size=512){
 if(!ink.L&&!ink.R&&!ink.calf)return null;
 const R=rng(seed),[c,g]=inkCanvas(size,size),k=size/512,h=430,w=256;g.scale(k,k);
 for(const [side,x] of [['L',0],['R',w]])if(ink[side]){g.save();g.beginPath();g.rect(x,0,w,h);g.clip();g.translate(x,0);armDesign(g,w,h,ink[side],R);g.restore();}
 if(ink.calf){g.save();g.beginPath();g.rect(w,h+4,w,78);g.clip();g.translate(w+w*.5,h+42);g.lineWidth=2.4;motifs[Math.floor(R()*motifs.length)](g,34);g.restore();}
 const t=new THREE.CanvasTexture(c);t.flipY=false;t.anisotropy=4;return t;
}
function neckInk(W,H,seed){
 const [c,g]=inkCanvas(W,H),R=rng(seed+5),Y=y=>(1-(y-HEAD.y0)/(HEAD.y1-HEAD.y0))*H;g.lineWidth=W/300;
 g.translate(W*(.5+.26*(seed%2?1:-1)),Y(1.482));g.scale(1,.9);motifs[Math.floor(R()*motifs.length)](g,H*.075);
 return g.getImageData(0,0,W,H).data;
}

// ------------------------------------------------------------ body sculpting
export function prepareLimbs(base,joints){
 // joints: rest positions of shoulder/elbow/wrist/hip/knee/ankle, per side.
 const n=base.position.length/3,limb=new Float32Array(n*4),p=new THREE.Vector3(),u=new THREE.Vector3(),f=new THREE.Vector3(),o=new THREE.Vector3(),q=new THREE.Vector3();
 for(let i=0;i<n;i++){
  p.fromArray(base.position,i*3);const side=p.x>=0?'l':'r',s=side==='l'?1:-1,J=joints[side],arm=base.armWeight[i];
  const chain=arm>.02?[J.shoulder,J.elbow,J.wrist]:[J.hip,J.knee,J.ankle];
  const project=(a,b)=>{u.copy(b).sub(a);const L=u.length();u.divideScalar(L);return q.copy(p).sub(a).dot(u)/L;};
  let t=project(chain[0],chain[1]),origin=chain[0],end=chain[1],offset=0;
  if(t>1){const t2=project(chain[1],chain[2]);if(t2>0||t>1.2){t=Math.max(0,t2);origin=chain[1];end=chain[2];offset=1;}else t=1;}
  u.copy(end).sub(origin).normalize();f.set(0,0,1).addScaledVector(u,-u.z).normalize();o.crossVectors(u,f).multiplyScalar(-s);
  q.copy(p).sub(origin);const cf=q.dot(f),co=q.dot(o),r=Math.hypot(cf,co)||1;
  limb.set([offset+t,cf/r,co/r,arm>.02?arm:(p.y<.93&&p.y>.10?-1:0)],i*4);
 }
 base.limb=limb;base.weld=weld(base.position);base.weldedNormals=weldedNormals(base,base.position);
}
function weld(pos){const map=new Map(),id=new Uint32Array(pos.length/3);for(let i=0;i<id.length;i++){const k=Math.round(pos[i*3]*2e4)+'_'+Math.round(pos[i*3+1]*2e4)+'_'+Math.round(pos[i*3+2]*2e4);let v=map.get(k);if(v===undefined)map.set(k,v=map.size);id[i]=v;}id.count=map.size;return id;}
function weldedNormals(base,pos){
 const acc=new Float32Array(base.weld.count*3),ix=base.index,id=base.weld;
 for(let i=0;i<ix.length;i+=3){const a=ix[i]*3,b=ix[i+1]*3,c=ix[i+2]*3;
  const e1x=pos[b]-pos[a],e1y=pos[b+1]-pos[a+1],e1z=pos[b+2]-pos[a+2],e2x=pos[c]-pos[a],e2y=pos[c+1]-pos[a+1],e2z=pos[c+2]-pos[a+2];
  const nx=e1y*e2z-e1z*e2y,ny=e1z*e2x-e1x*e2z,nz=e1x*e2y-e1y*e2x;for(const v of [a,b,c]){const w=id[v/3]*3;acc[w]+=nx;acc[w+1]+=ny;acc[w+2]+=nz;}}
 for(let i=0;i<acc.length;i+=3){const l=Math.hypot(acc[i],acc[i+1],acc[i+2])||1;acc[i]/=l;acc[i+1]/=l;acc[i+2]/=l;}
 return acc;
}
export function sculpt(base,joints,look,{arcade=false,faceWeights=[0,0,0]}={}){
 const n=base.position.length/3,pos=new Float32Array(base.position),out=new Float32Array(n*3),p=new THREE.Vector3(),o=new THREE.Vector3(),u=new THREE.Vector3();
 for(let k=0;k<base.morphs.length;k++){const w=faceWeights[k]||0,d=base.morphs[k];if(w)for(let i=0;i<pos.length;i++)pos[i]+=d[i]*w;}
 // m: signed muscle amount around the neutral mesh. Arcade exaggerates.
 const m=arcade?.55+look.mus*.95:(look.mus-.38)*1.35,fat=look.bulk*(arcade?1.1:1),[jaw,nose,browR,lips,cheek]=look.face;
 for(let i=0;i<n;i++){
  p.fromArray(pos,i*3);const t=base.limb[i*4],front=base.limb[i*4+1],lat=base.limb[i*4+2],kind=base.limb[i*4+3],J=joints[p.x>=0?'l':'r'];
  if(kind>.02){
   const a=t<1?J.shoulder:J.elbow,b=t<1?J.elbow:J.wrist,tt=t<1?t:t-1;u.copy(b).sub(a);o.copy(a).addScaledVector(u,tt);
   const biceps=bump(t,.60,.21)*Math.max(0,front),triceps=bump(t,.44,.26)*Math.max(0,-front),delt=bump(t,.10,.20)*(.45+.55*Math.max(0,lat)),fore=bump(t,1.24,.23)*(.75+.25*Math.max(0,lat));
   const wrist=1-ss(1.72,1.95,t);
   const s=1+kind*wrist*(m*(.27*biceps+.24*triceps+.24*delt+.22*fore+.035)+fat*.055);
   p.sub(o).multiplyScalar(s).add(o);
  }else if(kind<0){
   const a=t<1?J.hip:J.knee,b=t<1?J.knee:J.ankle,tt=t<1?t:t-1;u.copy(b).sub(a);o.copy(a).addScaledVector(u,tt);
   const quad=bump(t,.55,.30)*(.6+.4*Math.max(0,front)),calf=bump(t,1.26,.20)*(.35+.65*Math.max(0,-front)),knee=bump(t,.98,.07);
   const fade=ss(0,.35,t)*(1-ss(1.72,1.9,t));
   p.sub(o).multiplyScalar(1+fade*(m*(.06*quad+.22*calf)-knee*.03*Math.max(0,m)+fat*.05)).add(o);
  }
  if(kind>=0&&p.y>.88&&p.y<1.52){ // torso: V-taper, chest, traps, waist
   const body=1-Math.min(1,kind*1.4),chest=bump(p.y,1.30,.12),waist=bump(p.y,1.02,.11);
   p.x*=1+body*(m*.075*chest+fat*(.05*chest+.085*waist)-m*.025*waist);
   p.z+=body*(p.z>.03?1:-1)*(m*.014*bump(p.y,1.315,.06)*ss(.01,.05,Math.abs(p.x))+fat*.020*waist+m*.008*chest);
   p.y+=body*(.010+Math.max(0,m)*.018)*bump(p.y,1.445,.035)*bump(Math.abs(p.x),.095,.045); // trapezius
  }
  // Game cloth: the jersey hangs straight from the chest and blouses over the
  // waistband; shorts fall straight from the hip and flare slightly at the hem.
  if(kind<.3&&p.y>.49&&p.y<1.30){
   const hang=ss(.90,1.02,p.y)*(1-ss(1.16,1.30,p.y));p.x*=1+.175*hang;p.z=.020+(p.z-.020)*(1+.13*hang);
   if(p.y<.97){const hip=bump(p.y,.80,.10),flare=1-ss(.50,.66,p.y),cx=Math.sign(p.x)*.125;p.x*=1-.085*hip;p.x=cx+(p.x-cx)*(1+.07*flare);p.z=.012+(p.z-.012)*(1-.05*hip+.09*flare);
    // Loose fabric spans the seat instead of clinging to it.
    if(p.z<.01){const span=ss(.60,.72,p.y)*(1-ss(.90,.96,p.y))*(1-ss(.10,.17,Math.abs(p.x)));p.z=lerp(p.z,Math.min(p.z,-.112),span*.85);}}
  }
  if(p.y>1.435&&p.y<1.585&&Math.abs(p.x)<.10){ // neck column follows the build
   const w=ss(1.435,1.465,p.y)*(1-ss(1.500,1.545,p.y)),zc=.026;p.x*=1+w*(m*.17+fat*.08);p.z=zc+(p.z-zc)*(1+w*(m*.10+fat*.07));
  }
  if(kind>=0&&base.position[i*3+1]>1.0&&base.position[i*3+1]<1.49){
   const rx=base.position[i*3],ry=base.position[i*3+1],rz=base.position[i*3+2],cloth=ss(-.022,.022,jerseyEdge(rx,ry,rz))*(1-ss(.215,.225,Math.abs(rx)))*.0040,w=base.weld[i]*3,N=base.weldedNormals;
   p.x+=N[w]*cloth;p.y+=N[w+1]*cloth;p.z+=N[w+2]*cloth;
  }
  if(p.y>1.49&&Math.abs(p.x)<.12&&kind<.02){
   const by=base.position[i*3+1],lx=(Math.abs(base.position[i*3])-.0305)/.0165;
   if(base.tint[i*4+3]===1&&lx*lx<1&&base.position[i*3+2]>.122){ // the scan squints: raise the upper lid, ease the lower
    const w=1-lx*lx;p.y+=w*(.0014*ss(1.6195,1.6222,by)*(1-ss(1.6245,1.6370,by))-.0007*(1-ss(1.6172,1.6195,by))*ss(1.6080,1.6155,by));
   }
   const th=Math.atan2(p.x,p.z-HEAD.z),ab=Math.abs(th),face=1-ss(1.15,1.5,ab),sgn=Math.sign(p.x);
   p.x+=sgn*jaw*.0065*bump(p.y,1.527,.022)*ss(.35,.9,ab)*(1-ss(1.6,2.0,ab));
   p.z+=jaw*.0035*bump(p.y,1.512,.010)*(1-ss(.25,.5,ab));
   p.x+=sgn*nose*.0040*bump(p.y,1.576,.008)*bump(ab,.13,.08);p.z+=nose*.0030*bump(p.y,1.580,.010)*(1-ss(.08,.22,ab));
   p.z+=(.35+browR)*.0032*bump(p.y,1.643,.008)*face*ss(.05,.15,ab)*(1-ss(.5,.75,ab));
   p.z+=(.3+lips)*.0034*bump(p.y,1.548,.0085)*(1-ss(.15,.30,ab));
   p.x+=sgn*cheek*.0036*bump(p.y,1.593,.013)*bump(ab,.72,.22);p.z+=cheek*.002*bump(p.y,1.593,.012)*bump(ab,.6,.2);
   // Real volume for short hair and beards, so profiles read, not just colour.
   const grow=scalpDensity(look.hair,ab,p.y)*(HAIR_LENGTH[look.hair]||0)+Math.min(1,facialHair(look.facial,ab,p.y))*(BEARD_LENGTH[look.facial]||0)*(1+.7*(1-ss(1.505,1.53,p.y)));
   if(grow>0){const N=base.normal;p.x+=N[i*3]*grow;p.y+=N[i*3+1]*grow*(p.y<1.53?1.3:1);p.z+=N[i*3+2]*grow;}
  }
  p.toArray(pos,i*3);
 }
 const now=weldedNormals(base,pos),was=base.weldedNormals;
 for(let i=0;i<n;i++){const w=base.weld[i]*3;p.set(base.normal[i*3]+now[w]-was[w],base.normal[i*3+1]+now[w+1]-was[w+1],base.normal[i*3+2]+now[w+2]-was[w+2]).normalize();
  const y=base.position[i*3+1];if(y>1.0&&y<1.48)p.lerp(o.fromArray(now,w),ss(1.0,1.1,y)*(1-ss(1.46,1.48,y))).normalize(); // no seam where sleeve met arm
  p.toArray(out,i*3);}
 return {position:pos,normal:out};
}

// ------------------------------------------------------------ hair geometry
function join(list){
 const total=list.reduce((n,g)=>n+(g.index?g.index.count:g.attributes.position.count),0),P=new Float32Array(total*3),N=new Float32Array(total*3),C=new Float32Array(total*3);let k=0;
 for(const g of list){const s=g.index?g.toNonIndexed():g;P.set(s.attributes.position.array,k);N.set(s.attributes.normal.array,k);if(s.attributes.color)C.set(s.attributes.color.array,k);else C.fill(1,k,k+s.attributes.position.array.length);k+=s.attributes.position.array.length;if(s!==g)s.dispose();g.dispose();}
 const o=new THREE.BufferGeometry();o.setAttribute('position',new THREE.BufferAttribute(P,3));o.setAttribute('normal',new THREE.BufferAttribute(N,3));o.setAttribute('color',new THREE.BufferAttribute(C,3));return o;
}
function strand(points,r0,r1,sides=6,twist=0){ // tapered, optionally rope-twisted tube with rounded tip
 const curve=new THREE.CatmullRomCurve3(points),seg=Math.max(4,points.length*3),g=new THREE.TubeGeometry(curve,seg,1,sides,false),P=g.attributes.position,c=new THREE.Vector3(),v=new THREE.Vector3(),C=new Float32Array(P.count*3);
 for(let i=0;i<=seg;i++){curve.getPointAt(i/seg,c);const t=i/seg,r=lerp(r0,r1,t)*(t>.93?Math.sqrt(Math.max(.02,1-((t-.93)/.07)**2)):1)*(1+twist*Math.sin(i*2.1));
  for(let j=0;j<=sides;j++){const k=i*(sides+1)+j;v.fromBufferAttribute(P,k).sub(c).multiplyScalar(r).add(c);P.setXYZ(k,v.x,v.y,v.z);C.fill(.72+.4*((i+j)%2)*Math.abs(twist)*3+.15*t,k*3,k*3+3);}}
 g.setAttribute('color',new THREE.BufferAttribute(C,3));g.deleteAttribute('uv');g.computeVertexNormals();return g;
}
// Smooth stand-in for the skull, fitted to the measured mesh profile.
const skull=(th,phi,k=1)=>new THREE.Vector3(Math.sin(th)*Math.cos(phi)*.0745*k,1.6385+Math.sin(phi)*.0950*k,HEAD.z+Math.cos(th)*Math.cos(phi)*.1000*k);
export function hairGeometry(style,seed,arcade){
 const R=rng(seed+31);
 if(style==='afro'||style==='puff'){
  const big=style==='afro'?1:.62,g=new THREE.IcosahedronGeometry(1,arcade?14:18),P=g.attributes.position,C=new Float32Array(P.count*3);
  for(let i=0;i<P.count;i++){
   let x=P.getX(i),y=P.getY(i),z=P.getZ(i);const th=Math.atan2(x,z),a=Math.abs(th),lum=noise2(x*17+z*9+40,y*17+z*13+40),fine=noise2(x*46+y*31+90,z*46-y*27+90);
   // Clip to the hairline: in front of the ears the mass lifts clear of the brow.
   const floor=lerp(1.690,style==='afro'?1.585:1.655,ss(.75,1.55,a));
   const k=1+(lum-.5)*.085+(fine-.5)*.055,w=.0745+.047*big,h=.092+.052*big,d=.098+.030*big;
   let py=1.650+y*h*k,px=x*w*k,pz=.040+z*d*k;
   // Roll the lower edge under toward the scalp so it never reads as a brim.
   const edge=floor+.030,under=1-ss(floor-.045,edge,py);if(py<floor)py=floor+(lum-.5)*.010-(floor-py)*.06;
   px*=1-.36*under;pz=.044+(pz-.044)*(1-.30*under);
   P.setXYZ(i,px,py,pz);const c=.62+lum*.30+fine*.42;C.fill(c,i*3,i*3+3);
  }
  g.setAttribute('color',new THREE.BufferAttribute(C,3));g.deleteAttribute('uv');g.computeVertexNormals();return join([g]);
 }
 if(style==='flattop'){
  const g=new THREE.CylinderGeometry(1,1,1,40,10,false),P=g.attributes.position,C=new Float32Array(P.count*3);
  for(let i=0;i<P.count;i++){const x=P.getX(i),t=P.getY(i)+.5,z=P.getZ(i),f=noise2(x*30+t*21+50,z*30+t*17+50),round=1-.13*ss(.55,1,t)**2,w=lerp(.0725,.0790,t)*round,d=lerp(.094,.094,t)*round;
   P.setXYZ(i,x*w*(1+(f-.5)*.07),lerp(1.676,1.750,t)-(t>.45?.009*(t-.45)/.55*Math.hypot(x,z)**3:0)+(f-.5)*.007*t+z*.006,.048+z*d*(1+(f-.5)*.07));C.fill(.7+f*.5,i*3,i*3+3);}
  g.setAttribute('color',new THREE.BufferAttribute(C,3));g.deleteAttribute('uv');g.computeVertexNormals();return join([g]);
 }
 const parts=[];
 if(style==='cornrows'){
  for(let k=0;k<9;k++){const lane=lerp(-1,1,k/8),pts=[];for(let i=0;i<=9;i++){const t=i/9,ang=lerp(.62,2.75,t),x=lane*.066*Math.sin(clamp(ang,.35,2.6))**.5,r=Math.sqrt(Math.max(0,1-(x/.0745)**2));pts.push(new THREE.Vector3(x,1.6385+Math.sin(ang)*.0985*r,HEAD.z+Math.cos(ang)*.1035*r));}
   const tail=pts.at(-1).clone();tail.y-=.035;tail.z-=.006;pts.push(tail);parts.push(strand(pts,.0052,.0040,6,.22));}
 }
 if(style==='twists'||style==='locs'){
  const long=style==='locs',count=long?64:88;
  for(let i=0;i<count;i++){
   const g=(i+.5)/count,phi=Math.asin(lerp(.30,.99,1-g)),th=i*2.39996,a=Math.abs(Math.atan2(Math.sin(th),Math.cos(th)));
   if(Math.sin(phi)<.45&&a<1.0)continue; // keep the forehead clear
   const root=skull(th,phi,1.0),out=skull(th,phi,1.25).sub(root).normalize(),pts=[root];
   if(long){const len=.075+R()*.045,side=new THREE.Vector3(Math.sin(th),0,Math.cos(th));if(a<1.15)side.set(Math.sign(Math.sin(th)||1)*.9,0,.25);
    const mid=root.clone().addScaledVector(out,.018).addScaledVector(side,.014),rim=skull(Math.atan2(side.x,side.z),.12,1.16);
    pts.push(mid,rim.clone().lerp(mid,.25).setY(Math.max(1.655,mid.y-.03)),new THREE.Vector3(rim.x*(1+R()*.06),1.655-len*.5,rim.z),new THREE.Vector3(rim.x*(1+R()*.05),1.650-len,rim.z-.004));}
   else{const l=.020+R()*.012;pts.push(root.clone().addScaledVector(out,l*.55),root.clone().addScaledVector(out,l).add(new THREE.Vector3((R()-.5)*.012,-.002-R()*.004,(R()-.5)*.012)));}
   parts.push(strand(pts,long?.0068:.0070,long?.0046:.0050,5,long?.14:.20));
  }
 }
 return parts.length?join(parts):null;
}
