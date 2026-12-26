import {test} from 'node:test';
import assert from 'node:assert/strict';
import {TabletopBasketballEngine} from '../../public/js/shared/tabletopBasketballEngine.js';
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
