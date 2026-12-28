import {lookFor} from './basketballLooks.js';
// Fictional, original league. Ratings normalized 0..1.
const players = (names, archetypes, offset=0) => names.map((name,i)=>({id:'p'+i,name,number:[7,18,31,42,56,64][i],role:['G','G','F','F','C','F'][i],skin:['#9e613c','#e0ac83','#70442c','#be835d','#d9aa79','#7f4b37'][(i+offset)%6],hair:['afro','fade','buzz','braids','bald','fade'][(i+offset)%6],...archetypes[i]}));
const all = [
 {speed:.93,shoot:.85,finish:.95,defense:.68,stamina:.88,signature:'Skyhook Jam'},
 {speed:.89,shoot:.93,finish:.69,defense:.77,stamina:.81,signature:'Pocket Rocket'},
 {speed:.77,shoot:.72,finish:.85,defense:.83,stamina:.83,signature:'Turnaround'},
 {speed:.68,shoot:.66,finish:.89,defense:.92,stamina:.88,signature:'Lockdown'},
 {speed:.60,shoot:.59,finish:.98,defense:.94,stamina:.78,signature:'Tower Slam'},
 {speed:.79,shoot:.81,finish:.76,defense:.79,stamina:.91,signature:'Quick Step'}
];
export const TEAMS=[
 {id:'toros',city:'Chicago',name:'Toros',color:'#ad2443',accent:'#f9d8a2',players:players(['Milo Skylark','Dante Flick','Victor Glide','Rex Granite','Benny Tower','Theo Miles'],all)},
 {id:'quasars',city:'Houston',name:'Quasars',color:'#196dba',accent:'#efcb53',players:players(['Nova Vega','Cole Sparks','Jax Orbit','Leon Jet','Atlas Stone','Reggie Dash'],[all[1],all[0],all[2],all[3],all[4],all[5]],2)},
 {id:'spectres',city:'Seattle',name:'Spectres',color:'#188860',accent:'#f3b634',players:players(['Perry Flash','Darius Bounce','Marcus Echo','Wes Steel','Bo Zenith','Kai Tempo'],[all[0],all[1],all[2],all[3],all[4],all[5]],3)},
 {id:'waves',city:'Los Angeles',name:'Waves',color:'#663bc3',accent:'#f4d145',players:players(['Eddie Showtime','Cal Rhythm','Vince Groove','Roy Harbor','Oscar Summit','Sam Moon'],[all[1],all[0],all[2],all[3],all[4],all[5]],4)}
];
for(const team of TEAMS)team.players.forEach((p,i)=>{p.look=lookFor(team.id,i);p.hair=p.look.hair;});
export const getTeam=id=>TEAMS.find(t=>t.id===id)||TEAMS[0];
export function normalizeBasketballOptions(o={}){
 const teamA=TEAMS.some(t=>t.id===o.teamA)?o.teamA:TEAMS[0].id;
 const teamB=TEAMS.some(t=>t.id===o.teamB&&t.id!==teamA)?o.teamB:TEAMS.find(t=>t.id!==teamA).id;
 const bounded=(v,d,min,max)=>Number.isFinite(Number(v))&&v!==null&&v!==''?Math.round(Math.max(min,Math.min(max,Number(v)))):d;
 const teamSize=Number(o.teamSize)===5?5:2;
 const lineup=(v,team)=>{const max=getTeam(team).players.length,out=[];for(const i of Array.isArray(v)?v:[]){const n=Number(i);if(Number.isInteger(n)&&n>=0&&n<max&&!out.includes(n))out.push(n);}for(let i=0;i<max&&out.length<teamSize;i++)if(!out.includes(i))out.push(i);return out.slice(0,teamSize);};
 return {teamSize,lineupA:lineup(o.lineupA,teamA),lineupB:lineup(o.lineupB,teamB),rules:o.rules==='simulation'?'simulation':'arcade',presentation:o.presentation==='realistic'?'realistic':'arcade',bigHeads:o.bigHeads===true,teamA,teamB,duration:bounded(o.duration,180,30,600),scoreLimit:bounded(o.scoreLimit,21,5,99)};
}
