import * as THREE from '../../vendor/three/three.module.js';

// Original game artwork. Low courtside architecture intentionally preserves
// tabletop sightlines. All repeated shapes share geometry and material via
// InstancedMesh; dressing is cosmetic and never changes engine coordinates.
const PI = Math.PI;
const PALETTES = {
  toros: { deck:'#291c22', seat:'#853341', metal:'#544953', trim:'#e6b268', wood:[184,142,101], style:'foundry' },
  quasars: { deck:'#172839', seat:'#235b94', metal:'#3f6a90', trim:'#ffd15c', wood:[218,178,119], style:'orbit' },
  spectres: { deck:'#27332d', seat:'#366850', metal:'#6b8a72', trim:'#f3cf5b', wood:[170,140,102], style:'rainline' },
  waves: { deck:'#392e46', seat:'#72509b', metal:'#987bad', trim:'#f5b96b', wood:[230,169,119], style:'sunset' },
};
const get = id => PALETTES[id] || PALETTES.toros;
const seeded = initial => { let seed = initial; return () => ((seed = (seed*16807)%2147483647)/2147483647); };
const color = (a,d) => 'rgb('+a.map(x=>Math.max(0,Math.min(255,Math.round(x+d)))).join(',')+')';

/** Subtle but materially distinct flooring; 90s indoor maple vs street concrete. */
export function paintCourtSurface(c,W,H,id,real) {
  const p=get(id),rnd=seeded(901 + Object.keys(PALETTES).indexOf(id)*83);
  const outdoor=!real && (p.style==='rainline'||p.style==='sunset');
  if(outdoor) {
    c.fillStyle=p.style==='rainline'?'#556d66':'#ca9e82';c.fillRect(0,0,W,H);
    for(let i=0;i<22000;i++) {
      c.fillStyle=i%2===0?'rgba(10,15,18,.07)':'rgba(255,255,255,.12)';
      c.fillRect(rnd()*W,rnd()*H,1+rnd()*4,1+rnd()*4);
    }
    c.strokeStyle='rgba(10,15,18,.17)';c.lineWidth=2;
    for(let x=0;x<W;x+=W/4){c.beginPath();c.moveTo(x,0);c.lineTo(x,H);c.stroke();}
    for(let y=0;y<H;y+=H/6){c.beginPath();c.moveTo(0,y);c.lineTo(W,y);c.stroke();}
  } else {
    c.fillStyle=color(p.wood,0);c.fillRect(0,0,W,H);
    const plankWidth=18, plankHeight=p.style==='foundry'?120:p.style==='orbit'?190:145;
    for(let x=0;x<W;x+=plankWidth) {
      let y=-Math.floor(rnd()*plankHeight);
      while(y<H) {
        const length=plankHeight*(.72+rnd()*.56);
        c.fillStyle=color(p.wood,(rnd()-.5)*28);c.fillRect(x,y,plankWidth-1,length-1);
        c.fillStyle='rgba(43,25,10,.19)';c.fillRect(x,y,1,length);
        c.strokeStyle='rgba(70,38,13,.075)';c.lineWidth=.8;
        for(let j=0;j<6;j++) {
          const xx=x+1+rnd()*(plankWidth-2);
          c.beginPath();c.moveTo(xx,y+1);c.bezierCurveTo(xx+rnd()*3,y+length*.3,xx-rnd()*3,y+length*.7,xx,y+length-2);c.stroke();
        }
        y+=length;
      }
    }
    c.fillStyle='rgba(255,255,255,.035)';c.fillRect(0,0,W,H);
  }
}

/** A bespoke symbol for each fictional franchise, not a copy of an NBA mark. */
export function paintCenterMark(c,W,H,team,venueName,real) {
  const x=W/2,y=H/2,r=92;
  c.save();c.translate(x,y);c.globalAlpha=real?.85:.98;
  c.fillStyle=team.color;c.beginPath();c.arc(0,0,r,0,2*PI);c.fill();
  c.lineWidth=4;c.strokeStyle=team.accent;c.beginPath();c.arc(0,0,r-7,0,2*PI);c.stroke();
  c.lineWidth=12;c.lineJoin='round';c.lineCap='round';c.strokeStyle=team.accent;
  if(team.id==='toros') {
    // Angular rising twin blades, an abstract charge motif.
    c.beginPath();c.moveTo(-54,-30);c.lineTo(-30,-43);c.lineTo(-13,9);c.lineTo(0,28);
    c.lineTo(13,9);c.lineTo(30,-43);c.lineTo(54,-30);c.stroke();
  } else if(team.id==='quasars') {
    c.beginPath();c.ellipse(0,0,54,20,-PI/5,0,2*PI);c.stroke();
    c.fillStyle=team.accent;c.beginPath();c.arc(0,0,19,0,2*PI);c.fill();
    c.beginPath();c.arc(43,-25,8,0,2*PI);c.fill();
  } else if(team.id==='spectres') {
    c.beginPath();c.moveTo(-45,25);c.quadraticCurveTo(-42,-37,0,-37);c.quadraticCurveTo(42,-37,44,25);
    c.lineTo(22,10);c.lineTo(0,25);c.lineTo(-22,10);c.closePath();c.stroke();
    c.fillStyle=team.accent;for(const t of [-15,15]){c.beginPath();c.arc(t,-8,5,0,2*PI);c.fill();}
  } else {
    for(let j=0;j<3;j++){c.beginPath();c.moveTo(-47,-24+j*25);c.bezierCurveTo(-15,-47+j*25,15,0+j*25,47,-24+j*25);c.stroke();}
  }
  c.fillStyle=team.accent;c.textAlign='center';c.font='800 18px sans-serif';c.fillText(team.name.toUpperCase(),0,61);
  c.restore();c.fillStyle=real?'#33271f':'#f6e9c9';c.font='800 17px sans-serif';c.textAlign='center';
  c.fillText(venueName,W/2,H/2+116);
}

function material(real, color, roughness=.7) {
  return real ? new THREE.MeshStandardMaterial({color,roughness}) : new THREE.MeshToonMaterial({color});
}
function inst(parent,geometry,mat,transforms) {
  if(!transforms.length)return;
  const m=new THREE.InstancedMesh(geometry,mat,transforms.length),obj=new THREE.Object3D();
  transforms.forEach((t,i)=>{
    obj.position.set(t[0],t[1],t[2]);obj.rotation.set(0,t[6]||0,0);obj.scale.set(t[3]??1,t[4]??1,t[5]??1);obj.updateMatrix();m.setMatrixAt(i,obj.matrix);
  });
  m.instanceMatrix.needsUpdate=true;m.castShadow=false;m.receiveShadow=true;parent.add(m);
  return m;
}
export function addVenueDressing(parent, { width:w, depth:d, team, real }) {
  const p=get(team.id), box=new THREE.BoxGeometry(1,1,1);
  const dark=material(real,p.deck),metal=material(real,p.metal,.48),accent=material(real,p.trim),seat=material(real,p.seat);
  const tBase=[],tTrim=[],tSeats=[],tMetal=[],tAccent=[];
  const crowd=[[],[],[],[]], heads=[[],[],[],[]], random=seeded(77+Object.keys(PALETTES).indexOf(team.id));
  // Actual rows of seats (backs and benches), modest sideline depth, aisles.
  for(const side of [-1,1]) {
    for(let j=0;j<3;j++) {
      const x=side*(w/2+.16+j*.29),y=.03+j*.12;
      tBase.push([x,y,0,.30,.13+j*.08,d-1.0]);
      for(let z=-d/2+.75;z<d/2-.5;z+=.39) {
        if(Math.abs(z)<.48||Math.abs(z-4)<.31||Math.abs(z+4)<.31)continue;
        tSeats.push([x,y+.15,z,.24,.09,.30],[x+side*.11,y+.24,z,.06,.25,.30]);
        if(random()<.73){
          const jersey=Math.floor(random()*crowd.length),skin=Math.floor(random()*heads.length);
          const dx=side*(.008+random()*.035),zz=z+(random()-.5)*.05;
          crowd[jersey].push([x-dx,y+.27,zz,.12,.17,.12]);
          heads[skin].push([x-dx,y+.43,zz,.075,.088,.075]);
        }
      }
    }
    // Repeating low railings, edge stripe, aisle steps.
    tTrim.push([side*(w/2+.18),.12,0,.018,.03,d-1]);
    for(const z of [-4,0,4]) {
      for(let j=0;j<3;j++)tAccent.push([side*(w/2+.16+j*.28),.08+j*.12,z,.28,.035,.44]);
    }
    for(let z=-d/2+.7;z<d/2-.4;z+=1.6) tMetal.push([side*(w/2+.16),.16,z,.05,.22,.05]);
  }
  // Team benches and scorer's table at center sideline. Keep every piece below rim height.
  for(const side of [-1,1]) {
    tMetal.push([side*(w/2+.28),.27,0,.46,.44,1.4]);
    tBase.push([side*(w/2+.28),.51,0,.56,.09,1.49]);
    tAccent.push([side*(w/2+.04),.29,0,.035,.20,1.28]);
    for(const z of [-2.0,2.0]) {
      tMetal.push([side*(w/2+.26),.12,z,.12,.24,.12],[side*(w/2+.26),.12,z+.75,.12,.24,.12]);
      tSeats.push([side*(w/2+.26),.24,z+.375,.48,.08,1.05]);
    }
  }
  // Venue-specific architectural accent striping and low panels.
  if(p.style==='foundry') {
    for(const side of [-1,1])for(let z=-8;z<=8;z+=.65)for(let j=0;j<2;j++)
      tBase.push([side*(w/2+.88),.38+j*.15,z+(j%2)*.28,.08,.12,.58]);
  } else if(p.style==='orbit') {
    for(const side of [-1,1])for(let z=-8;z<=8;z+=1.3) {
      tAccent.push([side*(w/2+.91),.48,z,.06,.07,.92]);
      tMetal.push([side*(w/2+.91),.36,z,.08,.20,1.0]);
    }
  } else if(p.style==='rainline') {
    for(const side of [-1,1]) {
      tMetal.push([side*(w/2+.89),.62,0,.035,.035,d-1.7]);
      for(let z=-8;z<=8;z+=.55)tMetal.push([side*(w/2+.89),.44,z,.022,.39,.022]);
      for(let z=-8;z<=8;z+=1.5)tAccent.push([side*(w/2+.87),.26,z,.055,.1,.55]);
    }
  } else {
    for(const side of [-1,1])for(let z=-8;z<=8;z+=1.1) {
      tAccent.push([side*(w/2+.91),.36,z,.05,.06,.62]);
      tSeats.push([side*(w/2+.94),.32,z,.06,.23,.72]);
    }
  }
  inst(parent,box,dark,tBase);inst(parent,box,metal,tMetal);inst(parent,box,accent,[...tTrim,...tAccent]);inst(parent,box,seat,tSeats);
  const torso=new THREE.SphereGeometry(1,8,6),head=new THREE.SphereGeometry(1,8,6);
  const jerseys=[team.color,team.accent,'#566571','#28313a'].map(v=>material(real,v));
  const skins=['#b38360','#e1b08c','#754a32','#9b6648'].map(v=>material(real,v));
  crowd.forEach((t,i)=>inst(parent,torso,jerseys[i],t));
  heads.forEach((t,i)=>inst(parent,head,skins[i],t));
}
