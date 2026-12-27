import {CELEBRATIONS} from './basketballMoves.js';
// What each player's face is doing: [smile, mouth open, brow, eyelids].
const LOOKS={
 neutral:[.05,0,0,.10],focus:[-.12,.04,-.62,.30],effort:[-.15,.42,-.80,.34],
 joy:[1,.42,.45,.26],roar:[.25,1,-.75,.30],sad:[-.95,.06,.42,.42],tired:[-.10,.42,.18,.38],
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
