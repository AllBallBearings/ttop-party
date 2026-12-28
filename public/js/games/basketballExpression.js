import {CELEBRATIONS} from './basketballMoves.js';
// What each player's face is doing: [smile, mouth open, brow, eyelids].
export const LOOKS={
 neutral:[.08,0,-.05,.10],focus:[-.06,.02,-.55,.16],effort:[.10,.24,-.80,.24],
 joy:[.90,.24,.15,.16],roar:[.30,.80,-.70,.20],sad:[-.70,.03,.55,.20],tired:[-.05,.20,.15,.24],
};
export function updateFace(v,p,clock,dt,{owns=false,defending=false}={}){
 if(!v.face)return;
 const mood=v.reaction&&CELEBRATIONS[v.reaction.kind]?.face;
 let look=mood||(p.action==='dunk'?(p.actionTime<(p.actionDuration||1)*.55?'roar':'effort'):
  p.action==='steal'||p.action==='block'||p.action==='spin'||p.action==='juke'?'effort':
  p.action==='shoot'||p.charge>0?'focus':p.stamina<.38?'tired':owns||defending?'focus':'neutral');
 const target=LOOKS[look],now=v.expression||(v.expression=[...LOOKS.neutral]),a=1-Math.exp(-dt*(look==='roar'?16:9));
 for(let i=0;i<4;i++)now[i]+=(target[i]-now[i])*a;
 // Tired players breathe through the mouth; everyone blinks, never in step.
 const open=now[1]*(look==='tired'?.65+.35*Math.sin(clock*5.2+p.index):1);
 const period=2.9+(p.index*.73+p.team*.41)%1.8,phase=(clock+p.index*1.37+p.team*.8)%period;
 const blink=phase<.15?Math.sin(phase/.15*Math.PI):0;
 v.face.set(now[0],open,now[2],Math.max(now[3],blink));
 // Eyes lead the head and never sit perfectly still.
 if(v.gaze){const dart=Math.floor(clock*1.6+p.index*.37+p.team*.5),jump=k=>{const n=Math.sin((dart+k)*127.1+p.index*31.7)*43758.5;return (n-Math.floor(n)-.5)*.0011;},e=v.eyes||[0,0],k=1-Math.exp(-dt*26);
  v.gaze.x+=(e[0]+jump(0)-v.gaze.x)*k;v.gaze.y+=(e[1]+jump(9)*.5-v.gaze.y)*k;}
}
// Who reacts to an event, and how. Variety comes from the event id, so every
// phone in the room sees the same celebration.
const BIG=['flex','fistPump','chestTap'],THREE_PT=['skyPoint','armsWide','fistPump'],BASIC=['fistPump','pointMate','chestTap'];
export function reactionsFor(event,players){
 const out=[],n=event.id||0,mates=players.filter(p=>p.team===event.team),others=players.filter(p=>p.team!==event.team);
 const pick=(list,k=0)=>list[(n+k)%list.length];
 if(event.type==='score'){
  for(const p of mates)out.push([p.id,p.id===event.player?pick(event.dunk?BIG:event.points===3?THREE_PT:BASIC):pick(['clap','pointMate','fistPump'],p.index),p.id===event.player?.12:.25+.12*p.index]);
  others.forEach((p,i)=>{if((n+i)%2===0)out.push([p.id,event.dunk&&i%4===0?'handsOnHead':'handsOnHips',.3+.1*i]);});
 }else if(event.type==='miss'){if(event.player&&n%2===0)out.push([event.player,'handsOnHead',.1]);}
 else if(event.type==='block'||event.type==='steal'){mates.forEach((p,i)=>{if(p.id!==event.player)out.push([p.id,'clap',.15+.1*i]);});}
 else if(event.type==='game_over'){for(const p of mates)out.push([p.id,'victory',.1*p.index]);for(const p of others)out.push([p.id,pick(['handsOnHips','handsOnHead'],p.index),.2]);}
 return out;
}
