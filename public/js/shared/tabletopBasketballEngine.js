import { TEAMS,getTeam,normalizeBasketballOptions } from './tabletopBasketballRoster.js';

import { COURT,isThreePoint } from './basketballCourtSpec.js';
export { COURT };
const DT=1/60,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z),dir=t=>t===0?1:-1;
const hoop=t=>({x:0,z:COURT.hoopZ*dir(t),y:COURT.rimY});
const finite=v=>Number.isFinite(v)?v:0;
export class TabletopBasketballEngine{
 constructor(roster=[],callbacks={},random=Math.random,options={}){
  this.options=normalizeBasketballOptions(options);this.callbacks=callbacks;this.random=random;this.difficulty=options.botDifficulty||'medium';
  this.teams=[getTeam(this.options.teamA),getTeam(this.options.teamB)];
  this.players=[];this.roster=new Map(roster.map(p=>[p.id,p]));this.inputs=new Map();this.score=[0,0];this.clock=this.options.duration;this.shotClock=this.options.rules==='simulation'?24:16;
  this.phase='playing';this.roundTime=0;this.acc=0;this.event=null;this.eventId=0;this.winner=null;this.possession=0;this.fouls=[0,0];this.lastInbound=0;this.ball={mode:'controlled',owner:null,x:0,y:.55,z:0};this.period=1;
  for(let i=0;i<this.options.teamSize;i++)for(let t=0;t<2;t++){
   const characterIndex=(t===0?this.options.lineupA:this.options.lineupB)[i],char=this.teams[t].players[characterIndex];
   this.players.push({id:'court-'+t+'-'+i,team:t,index:i,characterIndex,character:char,controllerId:null,controllerName:null,x:0,z:0,vx:0,vz:0,angle:0,stamina:1,action:'idle',actionTime:0,actionDuration:0,actionRelease:0,actionId:0,cooldown:0,charge:0,holdShoot:false,holdJump:false,heat:0});
  }
  roster.filter(p=>!p.isBot).forEach(p=>this._assign(p));this._startPossession(0,true);
 }
 getStaticConfig(){return {gameId:'tabletop-basketball',...this.options,court:COURT,teams:this.teams,botDifficulty:this.difficulty};}
 _assign(p){if(!p||p.isBot||this.players.some(q=>q.controllerId===p.id))return;const slots=this.players.filter(q=>!q.controllerId).sort((a,b)=>a.index-b.index||a.team-b.team);const s=slots[0];if(s){s.controllerId=p.id;s.controllerName=p.name;}}
 addPlayerMidMatch(p){this.roster.set(p.id,p);this._assign(p);}
 renamePlayer(id,name){if(this.roster.has(id))this.roster.get(id).name=name;for(const p of this.players)if(p.controllerId===id)p.controllerName=name;}
 removePlayer(id){this.roster.delete(id);this.inputs.delete(id);for(const p of this.players)if(p.controllerId===id){p.controllerId=null;p.controllerName=null;p.holdJump=p.holdShoot=false;p.charge=0;}}
 setBotDifficulty(level){this.difficulty=['easy','medium','hard'].includes(level)?level:'medium';}
 _emit(type,extra={}){this.event={id:++this.eventId,type,...extra};}
 _action(p,name,duration,release=0){p.action=name;p.actionTime=p.actionDuration=duration;p.actionRelease=release;p.actionId++;}
 _startPossession(team,reset=false){this.possession=team;this.lastInbound=this.roundTime;this.shotClock=this.options.rules==='simulation'?24:16;
  if(reset)for(const p of this.players){p.flight=null;p.move=null;p.stepback=-9;const offense=p.team===team,sgn=dir(team);p.x=p.index===0?0:((p.index%2===1?-1:1)*(2.4+(p.index>2?1.3:0)));p.z=(offense?-2.8:2.0)*sgn+(p.index>2?2*sgn:0);p.vx=p.vz=0;p.charge=0;p.holdShoot=false;}
  const q=this.players.find(p=>p.team===team&&p.controllerId)||this.players.find(p=>p.team===team);if(!reset){q.x=0;q.z=-dir(team)*(COURT.hoopZ-.3);q.vx=q.vz=0;q.cooldown=.2;for(const p of this.players)if(p!==q&&dist(p,q)<1.4){p.z+=dir(team)*1.4;p.vz=0;}}this._give(q);this._emit('inbound',{team});
 }
 _queueInbound(team,reason){this.ball={mode:'dead',owner:null,x:this.ball.x,y:.2,z:this.ball.z,deadTime:0,nextTeam:team};this._emit(reason,{team});}
 _give(p){if(!p)return;const changed=this.possession!==p.team;this.possession=p.team;if(changed)this.shotClock=this.options.rules==='simulation'?24:16;this.ball={mode:'controlled',owner:p.id,x:p.x,y:.95,z:p.z,dribblePhase:.5};}
 _finish(){this.phase='round_over';this.winner=this.score[0]>this.score[1]?0:1;this._emit('game_over',{team:this.winner});const p=this.players.find(q=>q.team===this.winner&&q.controllerId);if(p)this.callbacks.onRoundWin?.(p.controllerId);}
 handleInput(id,input={}){const p=this.players.find(q=>q.controllerId===id);if(!p||this.phase!=='playing')return;const i=this.inputs.get(id)||{moveX:0,moveZ:0,jump:false,shoot:false,turbo:false};if('moveX'in input)i.moveX=clamp(finite(input.moveX),-1,1);if('moveZ'in input)i.moveZ=clamp(finite(input.moveZ),-1,1);if('jump'in input)i.jump=!!input.jump;if('shoot'in input)i.shoot=!!input.shoot;
  if(input.action==='turbo')i.turbo=input.active!==false;
  if(input.action==='pass')this._pass(p,i);
  if(input.action==='substitute'&&this.options.teamSize===5&&this.roundTime-this.lastInbound<2){const occupied=new Set(this.players.filter(q=>q.team===p.team).map(q=>q.characterIndex));const idx=this.teams[p.team].players.findIndex((_,idx)=>!occupied.has(idx));if(idx>=0){p.characterIndex=idx;p.character=this.teams[p.team].players[idx];p.stamina=1;p.heat=0;this._emit('substitution',{team:p.team,player:p.id});}}
  if(input.action==='switch'){const q=this.players.filter(q=>q.team===p.team&&!q.controllerId).sort((a,b)=>dist(a,this.ball)-dist(b,this.ball))[0];if(q){q.controllerId=id;q.controllerName=p.controllerName;p.controllerId=null;p.controllerName=null;p.holdShoot=p.holdJump=false;p.charge=0;}}
  this.inputs.set(id,i);
 }
 _pass(p,i={}){if(this.ball.owner!==p.id||p.cooldown>0||this.ball.gatherRemaining>0)return;let candidates=this.players.filter(q=>q.team===p.team&&q.id!==p.id);const len=Math.hypot(i.moveX||0,i.moveZ||0);candidates.sort((a,b)=>{const f=q=>len>.25?((q.x-p.x)*i.moveX+(q.z-p.z)*i.moveZ)/(Math.max(.01,dist(p,q))*len):dir(p.team)*(q.z-p.z)-dist(p,q)*.15+(!p.controllerId&&q.controllerId?2.5:0)+Math.min(2.2,...this.players.filter(op=>op.team!==p.team).map(op=>dist(op,q)))*.8;return f(b)-f(a)});const q=candidates[0];if(!q)return;const alley=Boolean(i.turbo&&dist(q,hoop(p.team))<2.4);const release=this.options.rules==='simulation'?.20:.11,startY=this.ball.y;this.ball={mode:'pass',alley,owner:p.id,x:this.ball.x,y:startY,z:this.ball.z,from:{x:p.x,y:1.25,z:p.z},to:q.id,arcTime:0,duration:clamp(dist(p,q)/12,.18,.55),team:p.team,gatherRemaining:release,gatherDuration:release,gatherStartY:startY,releaseY:1.25,gatherer:p.id};this._action(p,'pass',release+.32,release);p.cooldown=release+.35;}
 _shoot(p,charge=.65){if(this.ball.owner!==p.id||p.cooldown>0||this.ball.gatherRemaining>0)return;const h=hoop(p.team),d=dist(p,h);if(d>13)return;const sim=this.options.rules==='simulation',dunk=d<(sim?1.6:2.3),points=isThreePoint(p.x,p.z,dir(p.team))?3:2;const contest=this.players.filter(q=>q.team!==p.team&&dist(p,q)<1.4).length;
  const timing=1-Math.min(1,Math.abs(charge-.67)*1.45);
  let prob=clamp((dunk?.91:.72)-d*.041+(p.character.shoot-.7)*.3+(timing-.5)*.27-contest*(sim?.14:.07)+(sim?-.05:.13)+(p.heat>=3?.13:0),.09,.98);
  const success=this.random()<prob;
  const miss=success?0:(this.random()<.5?-1:1)*(.35+this.random()*.45);
  const toward=d>.01?(p.vx*(h.x-p.x)+p.vz*(h.z-p.z))/d:0,layup=!dunk&&(d<1.7||d<(sim?3.0:3.3)&&toward>1.1);
  p.move=dunk?'dunk':layup?'layup':(p.action==='stepback'||this.roundTime-(p.stepback??-9)<.8||toward<-1.2)?'fade':'jumper';
  const release=dunk?(sim?.54:.62):layup?(sim?.46:.42):(sim?.30:.18),startY=this.ball.y,releaseY=dunk?COURT.rimY+.16:layup?2.12:1.99;
  // Dunks travel: leave the floor where the drive ended, arrive in front of the ring.
  if(dunk){const dx=p.x-h.x,dz=p.z-h.z,back=dz*dir(p.team)>-.12,l=Math.hypot(dx,dz)||1,ux=back?Math.sign(dx||1)*.8:dx/l,uz=back?-dir(p.team)*.6:dz/l;p.flight={x:p.x,z:p.z,tx:h.x+ux*.46,tz:h.z+uz*.46,t:0,duration:release*.94};}
  // Layups take two gliding steps and release beside the ring.
  else if(layup){const dx=p.x-h.x,dz=p.z-h.z,l=Math.hypot(dx,dz)||1,back=dz*dir(p.team)>-.12,reach=Math.min(l,.95),ux=back?Math.sign(dx||1)*.9:dx/l,uz=back?-dir(p.team)*.45:dz/l;p.flight={x:p.x,z:p.z,tx:h.x+ux*reach,tz:h.z+uz*reach,t:0,duration:release*.96};}
  this.ball={mode:'shot',owner:p.id,x:this.ball.x,y:startY,z:this.ball.z,from:{x:p.x,y:releaseY,z:p.z},target:{x:miss,y:h.y,z:h.z+(success?0:.25)},arcTime:0,arc:dunk?0:layup?.42:1.8,duration:dunk?.10:layup?.40:clamp(.65+d*.055,.7,1.35),team:p.team,shooter:p.id,success,points,dunk,gatherRemaining:release,gatherDuration:release,gatherStartY:startY,releaseY,gatherer:p.id};
  this._action(p,dunk?'dunk':'shoot',release+(dunk?.56:.52),release);p.cooldown=Math.max(.75,p.actionDuration);p.charge=0;
 }
 _steal(p){if(p.cooldown>0||this.roundTime-this.lastInbound<.55||this.ball.mode==='shot')return;const q=this.players.find(q=>q.id===this.ball.owner);if(!q||q.team===p.team||dist(p,q)>(this.options.rules==='arcade'?1.35:1.02))return;this._action(p,'steal',.3);p.cooldown=.65;if(this.random()<(this.options.rules==='arcade'?.36:.23)*p.character.defense){this._give(p);this._emit('steal',{team:p.team,player:p.id});}else if(this.options.rules==='simulation'&&this.random()<.15){this.fouls[p.team]++;const offense=q.team;this._queueInbound(offense,'foul');this._emit('foul',{team:p.team,player:p.id});}}
 _block(p){this._action(p,'block',.52);p.cooldown=.45;if(this.ball.mode==='shot'&&p.team!==this.ball.team&&(this.ball.owner?this.ball.dunk&&this.ball.gatherRemaining<this.ball.gatherDuration*.55:this.ball.arcTime<.34)&&dist(p,this.ball)<(this.ball.dunk?.95:1.5)&&this.random()<(this.ball.dunk?.34:.65)*p.character.defense){this._emit('block',{team:p.team,player:p.id});this.ball={mode:'loose',x:this.ball.x,y:this.ball.y,z:this.ball.z,vy:1.8,vx:1.3,vz:-dir(p.team)*1.7,looseTime:0};}}
 _ai(p,dt){const b=this.ball,owns=b.owner===p.id,h=hoop(p.team),isOffense=this.possession===p.team;let x,z;
  if(owns){const d=dist(p,h);x=h.x;z=h.z-dir(p.team)*.7;if(p.cooldown<=0&&this.players.some(q=>q.team===p.team&&q.controllerId&&q.id!==p.id&&dist(q,h)<d+2)&&this.random()<dt*.9){this._pass(p);return {moveX:0,moveZ:0};}if(p.cooldown<=0&&d<6.4&&this.random()<dt*(d<2?4.1:1.4)){this._shoot(p,.6+this.random()*.14);return{moveX:0,moveZ:0};}if(p.cooldown<=0&&d>4&&this.random()<dt*.34){this._pass(p);return{moveX:0,moveZ:0};}}
  else if(b.mode==='pass'&&b.to===p.id){x=b.alley?h.x:p.x;z=b.alley?h.z-dir(p.team)*.55:p.z;}
  else if(b.mode==='loose'||b.mode==='pass'&&!isOffense){x=b.x;z=b.z;}
  else if(isOffense){const handler=this.players.find(q=>q.id===b.owner);const ahead=handler?handler.z*dir(p.team):0;const lane=p.index===0?0:(p.index%2===0?1:-1)*(p.index<3?3.3:1.8);x=lane;z=clamp(ahead+(p.index<3?2.4:4),-7.2,8.6)*dir(p.team);if(handler&&dist(p,handler)<1.3){x=clamp(p.x+(p.x<=handler.x?-1:1)*2,-4.6,4.6);z=handler.z+dir(p.team)*2.8;}}
  else{const opponent=this.players.find(q=>q.team!==p.team&&q.index===p.index);const q=opponent||b;x=q.x*.9;z=q.z-dir(q.team??(1-p.team))*.64;if(dist(p,b)<1.1&&p.cooldown<=0&&this.random()<dt*(this.difficulty==='hard'?2.3:1.0))this._steal(p);}
  const dx=x-p.x,dz=z-p.z,l=Math.hypot(dx,dz);return{moveX:l>.18?dx/Math.max(1,l):0,moveZ:l>.18?dz/Math.max(1,l):0,turbo:owns&&p.stamina>.55&&l>3};
 }
 tick(dt){this.acc+=clamp(finite(dt),0,.12);while(this.acc+1e-9>=DT){this.acc-=DT;this._step(DT);}}
 _step(dt){if(this.phase!=='playing')return;this.roundTime+=dt;this.clock-=dt;this.shotClock-=dt;
  if(this.ball.mode==='made'||this.ball.mode==='dead'){const b=this.ball;b.deadTime+=dt;this.clock+=dt;this.shotClock+=dt;if(b.mode==='made')b.y=Math.max(.2,b.y-dt*3.8);if(b.deadTime>=.72)this._startPossession(b.nextTeam);return;}
  if(this.score.some(n=>n>=this.options.scoreLimit)&&this.score[0]!==this.score[1]){this._finish();return;}
  if(this.clock<=0){if(this.score[0]!==this.score[1]){this._finish();return;}this.clock=30;this.period++;this._emit('overtime');}
  if(this.shotClock<=0&&this.ball.mode!=='shot'){this._queueInbound(1-this.possession,'shot_clock');return;}
  for(const p of this.players){
   p.cooldown=Math.max(0,p.cooldown-dt);p.actionTime=Math.max(0,p.actionTime-dt);if(p.actionTime===0&&p.action!=='idle'){p.action='idle';p.actionDuration=0;p.actionRelease=0;p.actionId++;}
   const i=p.controllerId?this.inputs.get(p.controllerId)||{}:this._ai(p,dt);const owns=this.ball.owner===p.id;
   if(p.controllerId){if(i.shoot&&!p.holdShoot&&owns)p.charge=.05;if(i.shoot&&owns)p.charge=clamp(p.charge+dt*1.6,0,1);if(!i.shoot&&p.holdShoot&&owns)this._shoot(p,p.charge);if(i.shoot&&!p.holdShoot&&!owns)this._steal(p);if(i.jump&&!p.holdJump&&!(owns&&this.ball.gatherRemaining>0)){if(owns){this._action(p,p.character.finish>.88?'spin':p.character.shoot>.88?'stepback':'juke',this.options.rules==='simulation'?.54:.38);p.cooldown=.2;if(p.action==='stepback')p.stepback=this.roundTime;this._emit('skill',{team:p.team,player:p.id,signature:p.character.signature});}else this._block(p);}p.holdJump=!!i.jump;p.holdShoot=!!i.shoot;}
   const boost=(i.turbo||p.action==='juke'||p.action==='spin'||p.action==='stepback')&&p.stamina>.05;const sim=this.options.rules==='simulation';p.stamina=clamp(p.stamina+dt*(boost?-(sim?.25:.17):.13),0,1);
   const speed=(sim?3.45:4.2)*(.8+p.character.speed*.3)*(boost?1.6:1)*(owns?.91:1);
   const gathering=owns&&this.ball.gatherRemaining>0,slow=gathering?.10:1;const dx=finite(i.moveX)*slow,dz=finite(i.moveZ)*slow,len=Math.max(1,Math.hypot(dx,dz)),lerp=1-Math.exp(-dt*(sim?12:18));p.vx+=(dx/len*speed-p.vx)*lerp;p.vz+=(dz/len*speed-p.vz)*lerp;
   const nx=p.x+p.vx*dt,nz=p.z+p.vz*dt;if(owns&&p.controllerId&&(Math.abs(nx)>COURT.width/2-.14||Math.abs(nz)>COURT.depth/2-.14)){this._queueInbound(1-p.team,'out_of_bounds');return;}p.x=clamp(nx,-COURT.width/2+.15,COURT.width/2-.15);p.z=clamp(nz,-COURT.depth/2+.15,COURT.depth/2-.15);if(gathering){const target=this.ball.mode==='shot'?hoop(p.team):this.players.find(q=>q.id===this.ball.to);if(target)p.angle=Math.atan2(target.x-p.x,target.z-p.z);}else if(Math.hypot(p.vx,p.vz)>.2)p.angle=Math.atan2(p.vx,p.vz);
  }
  // Body-radius spacing: resolve crowded paint in several deterministic
  // passes. The goal supports stand on the apron, beyond the baseline.
  // This preserves authoritative engine coordinates across all clients.
  const constrain=p=>{
   p.x=clamp(p.x,-COURT.width/2+.15,COURT.width/2-.15);p.z=clamp(p.z,-COURT.depth/2+.15,COURT.depth/2-.15);
  };
  const radius=p=>p.character.role==='C'?.43:p.character.role==='F'?.40:.37;
  for(let pass=0;pass<4;pass++){
   for(let i=0;i<this.players.length;i++)for(let j=i+1;j<this.players.length;j++){
    const a=this.players[i],b=this.players[j],d=dist(a,b),space=radius(a)+radius(b);
    if(d<space){const dx=d>.001?(a.x-b.x)/d:1,dz=d>.001?(a.z-b.z)/d:0,k=(space-d)*.5;a.x+=dx*k;b.x-=dx*k;a.z+=dz*k;b.z-=dz*k;constrain(a);constrain(b);}
   }
   for(const p of this.players)constrain(p);
  }
  for(const p of this.players)if(p.flight){
   const f=p.flight;f.t+=dt;const t=clamp(f.t/f.duration,0,1);p.x=f.x+(f.tx-f.x)*t;p.z=f.z+(f.tz-f.z)*t;p.vx=p.vz=0;p.angle=Math.atan2(-f.tx,hoop(p.team).z-f.tz);
   if(f.t>=f.duration+(p.move==='dunk'?.20:0)||p.action!==(p.move==='dunk'?'dunk':'shoot'))p.flight=null;
  }
  const b=this.ball;
  if(b.gatherRemaining>0&&b.owner){
   const p=this.players.find(p=>p.id===b.gatherer);if(!p){this._queueInbound(1-b.team,'turnover');return;}
   b.gatherRemaining=Math.max(0,b.gatherRemaining-dt);
   const raw=1-b.gatherRemaining/b.gatherDuration,t=raw*raw*(3-2*raw),front=b.dunk?.26+.16*t:.38;
   b.x=p.x+Math.sin(p.angle)*front;b.z=p.z+Math.cos(p.angle)*front;b.y=b.gatherStartY+(b.releaseY-b.gatherStartY)*t;
   if(b.gatherRemaining<=1e-6){b.gatherRemaining=0;b.owner=null;b.from={x:b.x,y:b.y,z:b.z};b.arcTime=0;this._emit(b.mode==='shot'?(b.dunk?'dunk':'shot'):(b.alley?'alley_oop':'pass'),{team:b.team,player:p.id});}
   return;
  }
  if(b.mode==='controlled'){const p=this.players.find(p=>p.id===b.owner);if(p){const charge=p.charge>0,side=charge?0:.15,front=charge?.30:.38;b.x=p.x+Math.sin(p.angle)*front-Math.cos(p.angle)*side;b.z=p.z+Math.cos(p.angle)*front+Math.sin(p.angle)*side;if(charge){b.y=1.0+p.charge*.25;b.dribblePhase=.5;}else{const rate=(this.options.rules==='simulation'?1.78:2.18)+Math.min(.55,Math.hypot(p.vx,p.vz)*.10);b.dribblePhase=((b.dribblePhase??.5)+dt*rate)%1;const t=b.dribblePhase;b.y=.12+4*t*(1-t)*.83;}}}
  else if(b.mode==='pass'){const to=this.players.find(p=>p.id===b.to);b.arcTime+=dt;const t=clamp(b.arcTime/b.duration,0,1);if(to){b.x=b.from.x+(to.x-b.from.x)*t;b.z=b.from.z+(to.z-b.from.z)*t;b.y=1+Math.sin(t*Math.PI)*(b.alley?2:.55);const defender=this.players.find(q=>q.team!==b.team&&dist(q,b)<.48&&b.y<1.45&&t>.15&&t<.85);if(defender&&this.random()<dt*(this.options.rules==='simulation'?2.1:1.1)){this._give(defender);this._emit('intercept',{team:defender.team});return;}if(t>=1){this._give(to);if(b.alley&&dist(to,hoop(to.team))<2.4){to.cooldown=0;this._shoot(to,.76);}}}}
  else if(b.mode==='shot'){b.arcTime+=dt;const t=clamp(b.arcTime/b.duration,0,1);b.x=b.from.x+(b.target.x-b.from.x)*t;b.z=b.from.z+(b.target.z-b.from.z)*t;b.y=b.from.y+(b.target.y-b.from.y)*t+Math.sin(t*Math.PI)*b.arc;
   if(t>=1){const shooter=this.players.find(p=>p.id===b.shooter);if(b.success){this.score[b.team]+=b.points;if(shooter)shooter.heat++;this.ball={mode:'made',owner:null,x:b.target.x,y:COURT.rimY,z:b.target.z,deadTime:0,nextTeam:1-b.team};this._emit('score',{team:b.team,points:b.points,dunk:b.dunk,player:b.shooter});}
    else{if(shooter)shooter.heat=0;this.shotClock=this.options.rules==='simulation'?14:12;this.ball={mode:'loose',x:b.x,y:b.y,z:b.z,vx:(this.random()-.5)*3,vz:-dir(b.team)*2.2,vy:1.2,looseTime:0};this._emit('miss',{team:b.team,player:b.shooter});}}}
  else if(b.mode==='loose'){b.looseTime+=dt;b.x+=b.vx*dt;b.z+=b.vz*dt;if(Math.abs(b.x)>COURT.width/2||Math.abs(b.z)>COURT.depth/2){b.x=clamp(b.x,-COURT.width/2,COURT.width/2);b.z=clamp(b.z,-COURT.depth/2,COURT.depth/2);this._queueInbound(1-this.possession,'out_of_bounds');return;}b.vy-=8.5*dt;b.y=Math.max(.12,b.y+b.vy*dt);if(b.y===.12){b.vy=Math.max(0,-b.vy*.48);b.vx*=.92;b.vz*=.92;}const q=[...this.players].sort((a,p)=>dist(a,b)-dist(p,b))[0];if((dist(q,b)<.9&&b.y<1.8)||b.looseTime>2.6)this._give(q);}
 }
 getState(){return {gameId:'tabletop-basketball',phase:this.phase,roundTime:this.roundTime,clock:Math.max(0,this.clock),shotClock:Math.max(0,this.shotClock),score:[...this.score],fouls:[...this.fouls],period:this.period,possess:this.possession,winner:this.winner,winnerName:this.winner==null?null:this.teams[this.winner].name,players:this.players.map(p=>({id:p.id,team:p.team,index:p.index,characterIndex:p.characterIndex,controllerId:p.controllerId,name:p.controllerName||p.character.name,x:p.x,z:p.z,vx:p.vx,vz:p.vz,angle:p.angle,stamina:p.stamina,action:p.action,actionTime:p.actionTime,actionDuration:p.actionDuration,actionRelease:p.actionRelease,actionId:p.actionId,move:p.move||null,charge:p.charge,heat:p.heat})),ball:{...this.ball},event:this.event};}
}
