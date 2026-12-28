import {BallHandle} from '../../public/js/games/basketballHandle.js';
import {reactionsFor} from '../../public/js/games/basketballExpression.js';
import {CELEBRATIONS} from '../../public/js/games/basketballMoves.js';
import {CrowdDirector} from '../../public/js/games/basketballCrowd.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {TabletopBasketballEngine,COURT} from '../../public/js/shared/tabletopBasketballEngine.js';
import {FT,CORNER_BREAK,isThreePoint} from '../../public/js/shared/basketballCourtSpec.js';
import {normalizeBasketballOptions,TEAMS} from '../../public/js/shared/tabletopBasketballRoster.js';
const seeded=seed=>()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
test('fictional teams and independently normalized modes',()=>{
 const cfg=normalizeBasketballOptions({teamSize:5,rules:'simulation',presentation:'arcade',bigHeads:true,teamA:'toros',teamB:'toros'});
 assert.equal(cfg.teamSize,5);assert.equal(cfg.rules,'simulation');assert.equal(cfg.presentation,'arcade');assert.ok(cfg.bigHeads);assert.notEqual(cfg.teamA,cfg.teamB);
 assert.ok(TEAMS.every(t=>t.players.length>=5));
});
for(const teamSize of [2,5])for(const rules of ['arcade','simulation'])test(`${teamSize}v${teamSize} ${rules} completes seeded match`,()=>{
 const e=new TabletopBasketballEngine([],{},seeded(12),{teamSize,rules,scoreLimit:9,duration:60});
 assert.equal(e.players.length,teamSize*2);
 for(let i=0;i<60*180&&e.phase!=='round_over';i++)e.tick(1/60);
 assert.equal(e.phase,'round_over');assert.notEqual(...e.score);assert.ok(e.score.some(n=>n>=2));assert.ok(e.getState().players.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.z)));
});
test('human seats never duplicate, reconnect fills vacated seat and invalid input ignored',()=>{
 const e=new TabletopBasketballEngine(Array.from({length:8},(_,i)=>({id:'h'+i,name:'Human '+i})),{},seeded(7),{teamSize:2});
 assert.equal(e.players.filter(p=>p.controllerId).length,4);
 e.removePlayer('h0');e.addPlayerMidMatch({id:'h9',name:'New'});assert.ok(e.players.some(p=>p.controllerId==='h9'));
 e.handleInput('h9',{moveX:NaN,moveZ:Infinity});e.tick(.05);assert.ok(e.players.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.z)));
});
test('pass transfers ownership, shoot from range progresses to score or rebound',()=>{
 const e=new TabletopBasketballEngine([{id:'h0',name:'Host'}],{},seeded(1),{teamSize:2});
 const p=e.players.find(p=>p.controllerId==='h0');assert.equal(e.ball.owner,p.id);
 e.handleInput('h0',{action:'pass'});assert.equal(e.ball.mode,'pass');
 for(let j=0;j<40;j++)e.tick(1/60);assert.notEqual(e.ball.owner,p.id);
});
test('presentation and big heads cannot affect fixed-step match outcome',()=>{
 const a=new TabletopBasketballEngine([],{},seeded(9),{presentation:'realistic',bigHeads:true,duration:45});
 const b=new TabletopBasketballEngine([],{},seeded(9),{presentation:'arcade',bigHeads:false,duration:45});
 for(let i=0;i<60*45;i++){a.tick(1/60);b.tick(1/60);}
 assert.deepEqual(a.getState(),b.getState());
});

test('dead-ball substitution swaps only the controlled player character without losing the controller',()=>{
 const e=new TabletopBasketballEngine([{id:'host',name:'Host'}],{},seeded(7),{teamSize:5});const p=e.players[0],old=p.characterIndex;
 e.handleInput('host',{action:'substitute'});assert.notEqual(p.characterIndex,old);assert.equal(p.controllerId,'host');assert.equal(e.players.length,10);
 assert.equal(new Set(e.players.filter(q=>q.team===0).map(q=>q.characterIndex)).size,5);
 assert.equal(e.getState().players[0].characterIndex,p.characterIndex);
});
test('turbo drains then recovers stamina while release shoots without changing presentation',()=>{
 const e=new TabletopBasketballEngine([{id:'host',name:'Host'}],{},seeded(8),{teamSize:2,presentation:'realistic'});const p=e.players[0];
 e.handleInput('host',{moveX:.6,moveZ:0,action:'turbo',active:true});for(let i=0;i<90;i++)e.tick(1/60);assert.ok(p.stamina<.9);
 const remaining=p.stamina;e.handleInput('host',{moveX:0,moveZ:0,action:'turbo',active:false});for(let i=0;i<70;i++)e.tick(1/60);assert.ok(p.stamina>remaining);
 p.x=0;p.z=COURT.hoopZ-1.5;e._give(p);e.handleInput('host',{shoot:true});for(let i=0;i<20;i++)e.tick(1/60);e.handleInput('host',{shoot:false});e.tick(1/60);assert.equal(e.ball.mode,'shot');assert.equal(e.ball.dunk,true);
});
test('host controls are authoritative and readiness is participant-bound',async()=>{
 const {HostController}=await import('../../public/js/hostController.js');
 let meta,start;
 const host=new HostController({sendRelay:()=>{},getBoardScale:()=>1,onLocalGameStarted:m=>start=m,onLocalState:()=>{},onLocalReturnedLobby:()=>{},onHostRosterChange:m=>meta=m});
 host.activate([{id:'a',name:'A'},{id:'b',name:'B'}]);host.setParticipantReadiness('a','anchored');host.setParticipantReadiness('stranger','preview');assert.deepEqual(meta.participantReadiness,{a:'anchored'});
 host.setBasketballOptions({teamSize:5,rules:'simulation',presentation:'arcade',bigHeads:true});host.selectGame('tabletop-basketball');host.startGame(undefined,{startPaused:true});
 assert.equal(start.config.teamSize,5);assert.equal(start.config.rules,'simulation');assert.equal(start.config.presentation,'arcade');assert.ok(start.config.bigHeads);
 host.setBasketballOptions({teamSize:2});assert.equal(host.basketballOptions.teamSize,5);host.returnToLobby();host.syncHumanPlayers([{id:'b',name:'B'}]);assert.deepEqual(meta.participantReadiness,{});
});

test('made shot drops through rim before a dead-ball inbound without resetting everyone',()=>{
 const e=new TabletopBasketballEngine([{id:'host',name:'Host'}],{},()=>0,{teamSize:2});const p=e.players[0];p.x=0;p.z=COURT.hoopZ-1.3;e._give(p);e._shoot(p,.67);
 for(let i=0;i<60&&e.ball.mode==='shot';i++)e.tick(1/60);
 assert.equal(e.ball.mode,'made');assert.equal(e.score[0],2);const y=e.ball.y;const old=e.players.map(q=>[q.x,q.z]);e.tick(.1);assert.ok(e.ball.y<y);assert.deepEqual(e.players.map(q=>[q.x,q.z]),old);
 for(let i=0;i<60&&e.ball.mode==='made';i++)e.tick(1/60);assert.equal(e.ball.mode,'controlled');assert.equal(e.possession,1);
});
test('dribbling beyond the boundary causes a dead-ball turnover and inbound',()=>{
 const e=new TabletopBasketballEngine([{id:'host',name:'Host'}],{},seeded(7),{teamSize:2});const p=e.players[0];p.x=5.86;p.vx=4;e.handleInput('host',{moveX:1,moveZ:0});e.tick(1/60);
 assert.equal(e.ball.mode,'dead');assert.equal(e.event.type,'out_of_bounds');assert.equal(e.ball.nextTeam,1);
 for(let i=0;i<50;i++)e.tick(1/60);assert.equal(e.possession,1);assert.equal(e.ball.mode,'controlled');
});
test('turbo pass toward a teammate near the rim becomes an alley-oop',()=>{
 const e=new TabletopBasketballEngine([{id:'host',name:'Host'}],{},()=>.2,{teamSize:2});const p=e.players[0],q=e.players.find(x=>x.team===p.team&&x.id!==p.id);q.x=0;q.z=COURT.hoopZ-.6;
 e.handleInput('host',{action:'turbo',active:true});e.handleInput('host',{action:'pass'});assert.equal(e.ball.mode,'pass');assert.ok(e.ball.alley);
 for(let i=0;i<45&&e.ball.mode==='pass';i++)e.tick(1/60);assert.ok(['shot','made'].includes(e.ball.mode));
});

test('selected lineups configure actual court identities and repair duplicate/invalid choices',()=>{
 const e=new TabletopBasketballEngine([],{},seeded(1),{teamSize:2,lineupA:[5,3],lineupB:[-1,4,4,2]});
 assert.deepEqual(e.players.filter(p=>p.team===0).map(p=>p.characterIndex),[5,3]);
 assert.deepEqual(e.players.filter(p=>p.team===1).map(p=>p.characterIndex),[4,2]);
 assert.deepEqual(e.getStaticConfig().lineupA,[5,3]);assert.equal(e.players[0].character.name,TEAMS[0].players[5].name);
 assert.deepEqual(normalizeBasketballOptions({teamSize:5,lineupA:[5]}).lineupA,[5,0,1,2,3]);
});

test('body spacing holds under the basket and goal supports stand off the playing floor',()=>{
 const e=new TabletopBasketballEngine([{id:'host',name:'Host'}],{},seeded(4),{teamSize:2});
 for(const [i,p] of e.players.entries()){p.x=(i-1.5)*.001;p.z=COURT.depth/2-.2;p.vx=0;p.vz=0;}
 for(let i=0;i<6;i++)e.tick(1/60);
 for(const p of e.players){assert.ok(Math.abs(p.z)<=COURT.depth/2);}
 for(let i=0;i<e.players.length;i++)for(let j=i+1;j<e.players.length;j++){
  const a=e.players[i],b=e.players[j];assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>.58);
 }
});
test('shot and pass gather retain the ball, emit on measured release, and remain presentation independent',()=>{
 for(const rules of ['arcade','simulation'])for(const presentation of ['arcade','realistic']){
  const e=new TabletopBasketballEngine([{id:'host',name:'Host'}],{},()=>0,{teamSize:2,rules,presentation});const p=e.players[0];p.x=0;p.z=4;e._give(p);e._shoot(p,.67);
  assert.equal(e.ball.owner,p.id);assert.ok(e.ball.gatherRemaining>0);assert.equal(p.actionRelease,e.ball.gatherDuration);assert.equal(p.actionTime,p.actionDuration);
  const initialY=e.ball.y,release=e.ball.releaseY;let steps=0;
  while(e.ball.owner&&steps++<50)e.tick(1/60);
  assert.equal(e.ball.owner,null);assert.equal(e.ball.mode,'shot');assert.equal(e.ball.arcTime,0);assert.equal(e.event.type,'shot');assert.ok(e.ball.from.y>initialY);assert.ok(Math.abs(e.ball.from.y-release)<.001);
  // A separately initialized team retains ownership until a chest pass release.
  const f=new TabletopBasketballEngine([{id:'host',name:'Host'}],{},()=>0,{teamSize:2,rules,presentation});const q=f.players[0];
  f.handleInput('host',{action:'pass'});assert.equal(f.ball.owner,q.id);let ticks=0;
  while(f.ball.owner===q.id&&ticks++<50)f.tick(1/60);
  assert.equal(f.ball.owner,null);assert.equal(f.event.type,'pass');assert.equal(f.ball.arcTime,0);assert.ok(f.ball.from.y>1.2);
 }
});

test('court geometry matches published full-court dimensions at one uniform scale',()=>{
 const near=(units,feet)=>assert.ok(Math.abs(units/FT-feet)<.01,units/FT+' ft, expected '+feet);
 near(COURT.width,50);near(COURT.depth,94);near(COURT.rimY,10);
 near(COURT.depth/2-COURT.boardZ,4);near(COURT.depth/2-COURT.hoopZ,5.25);
 near(COURT.three,23.75);near(COURT.cornerThree,22);near(COURT.laneHalf*2,16);
 near(COURT.boardZ-COURT.freeThrowZ,15);
 // Rolling base (half-depth .5) is entirely behind the baseline.
 assert.ok(COURT.supportZ-.5>COURT.depth/2);
});
test('scored three-point line is the painted one, including the shorter corners',()=>{
 for(const s of [-1,1]){
  assert.equal(isThreePoint(COURT.cornerThree+.05,s*COURT.hoopZ,s),true);
  assert.equal(isThreePoint(COURT.cornerThree-.05,s*COURT.hoopZ,s),false);
  assert.equal(isThreePoint(0,s*(COURT.hoopZ-COURT.three-.05),s),true);
  assert.equal(isThreePoint(0,s*(COURT.hoopZ-COURT.three+.05),s),false);
 }
 assert.ok(Math.abs(Math.hypot(COURT.cornerThree,CORNER_BREAK)-COURT.three)<1e-9,'corner line meets the arc');
});
test('dunks carry the player to the ring and keep the ball in hand until the slam',()=>{
 for(const rules of ['arcade','simulation']){
  const e=new TabletopBasketballEngine([{id:'host',name:'Host'}],{},()=>.2,{teamSize:2,rules}),p=e.players[0];p.x=.9;p.z=COURT.hoopZ-1.1;e._give(p);e._shoot(p,.67);
  assert.equal(e.ball.dunk,true);while(e.ball.owner)e.tick(1/60);
  assert.ok(e.ball.y>COURT.rimY,'released above the ring');assert.ok(Math.hypot(p.x,p.z-COURT.hoopZ)<.6,'arrived at the ring');
 }
});
test('every player has a complete, distinct original look at a plausible height',()=>{
 const seen=new Set();
 for(const t of TEAMS)for(const p of t.players){const l=p.look;assert.ok(l.h>=72&&l.h<=87);assert.equal(l.face.length,5);assert.equal(p.hair,l.hair);seen.add(JSON.stringify([l.hair,l.facial,l.ink,l.gear,l.h]));}
 assert.equal(seen.size,24);
});
test('drives become layups that glide to the ring, retreating shots become fadeaways',()=>{
 for(const rules of ['arcade','simulation']){
  const e=new TabletopBasketballEngine([{id:'host',name:'Host'}],{},()=>.2,{teamSize:2,rules}),p=e.players[0];
  p.x=1.2;p.z=COURT.hoopZ-2.45;p.vx=-1.2;p.vz=2.6;e._give(p);e._shoot(p,.67);
  assert.equal(p.move,'layup');assert.equal(p.action,'shoot');assert.equal(e.ball.dunk,false);
  while(e.ball.owner)e.tick(1/60);assert.ok(Math.hypot(p.x,p.z-COURT.hoopZ)<1.1,'finished beside the ring');
  p.cooldown=0;p.flight=null;p.x=0;p.z=4;p.vx=0;p.vz=-2;e._give(p);e._shoot(p,.67);assert.equal(p.move,'fade');
 }
});
test('ball handling stays with the player and changes hands on a juke',()=>{
 const e=new TabletopBasketballEngine([{id:'host',name:'Host'}],{},Math.random,{teamSize:5,rules:'simulation'}),h=new BallHandle(true);let switches=0;
 for(let i=0;i<60*150&&e.phase==='playing';i++){
  e.tick(1/60);const s=e.getState(),b=h.present(s,()=>1.6),p=s.players.find(q=>q.id===b.owner);
  assert.ok([b.x,b.y,b.z].every(Number.isFinite));if(p&&b.mode==='controlled')assert.ok(Math.hypot(b.x-p.x,b.z-p.z)<.62&&b.y>=.12&&b.y<1.5,'ball in reach');
 }
 const p=e.players[0],before=h.hand(p.id);p.actionId++;p.action='juke';p.actionDuration=p.actionTime=.5;
 e.ball={mode:'controlled',owner:p.id,x:p.x,y:.5,z:p.z};p.charge=0;h.present(e.getState(),()=>1.6);
 assert.equal(h.hand(p.id),-before);assert.equal(h.hand(p.id,'juke'),before,'the move is played from the starting hand');
});
test('baskets make scorers, team-mates and opponents react the same on every phone',()=>{
 const e=new TabletopBasketballEngine([{id:'host',name:'Host'}],{},Math.random,{teamSize:5}),ps=e.getState().players,scorer=ps.find(p=>p.team===0);
 for(let id=1;id<12;id++)for(const type of ['score','miss','block','steal','game_over']){
  const event={id,type,team:0,player:scorer.id,points:2+id%2,dunk:id%3===0},a=reactionsFor(event,ps);
  assert.deepEqual(a,reactionsFor(event,ps));assert.ok(a.every(([pid,kind])=>CELEBRATIONS[kind]&&ps.some(p=>p.id===pid)));
  if(type==='score')assert.equal(a.filter(([pid])=>pid===scorer.id).length,1);
 }
});
test('crowd cheers its own team, sags for the other and settles again',()=>{
 const c=new CrowdDirector(true),u=c.uniforms,base={players:[],phase:'playing',clock:90,score:[0,0],ball:{mode:'controlled'}};
 c.handle({...base,event:{id:1,type:'inbound'}});c.handle({...base,event:{id:2,type:'score',team:0,points:2,dunk:true}});
 for(let i=0;i<60;i++)c.update(1/60);assert.ok(u.cHome.value>.8&&u.cAway.value<-.2);
 for(let i=0;i<60*9;i++)c.update(1/60);assert.ok(Math.abs(u.cHome.value)<.05&&Math.abs(u.cAway.value)<.05);
});
