// Original arcade-style stat display. Per-athlete stamina/name readout stays
// independent of match rules, and is never shown in the simulation view.
export class BasketballArcadeHud{
 constructor(config,self){
  this.config=config;this.self=self;this.root=document.createElement('div');
  this.root.className='basketball-arcade-stars';this.root.setAttribute('aria-label','Arcade player turbo meters');
  this.cards=Array.from({length:4},()=>{
   const card=document.createElement('div');card.className='arcade-star-card';
   const name=document.createElement('span');name.className='arcade-star-name';
   const label=document.createElement('span');label.className='arcade-star-label';label.textContent='TURBO';
   const meter=document.createElement('span');meter.className='arcade-star-meter';
   const bar=document.createElement('i');meter.append(bar);card.append(name,label,meter);this.root.append(card);
   return {card,name,label,bar};
  });
  document.body.append(this.root);
 }
 update(s){
  const displayed=[];
  for(let side=0;side<2;side++){
   const players=s.players.filter(p=>p.team===side).sort((a,b)=>Number(b.controllerId===this.self)-Number(a.controllerId===this.self)||Number(b.id===s.ball.owner)-Number(a.id===s.ball.owner)||a.index-b.index);
   displayed.push(...players.slice(0,2));
  }
  this.cards.forEach(({card,name,label,bar},i)=>{
   const p=displayed[i];if(!p){card.hidden=true;return;}card.hidden=false;
   const team=this.config.teams[p.team],character=team.players[p.characterIndex??p.index];
   const text=character.name.split(' ').at(-1).toUpperCase();
   if(name.textContent!==text)name.textContent=text;
   card.style.setProperty('--star-team',team.color);card.dataset.side=p.team;
   card.classList.toggle('controlling',p.controllerId===this.self);
   card.classList.toggle('hot',p.heat>=2);
   label.textContent=p.heat>=2?'HEAT':'TURBO';
   bar.style.width=Math.max(0,Math.min(100,Math.round(p.stamina*100)))+'%';
  });
 }
 dispose(){this.root.remove();}
}
