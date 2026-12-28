// Party games run on whatever phone people bring. Start from a cautious guess,
// then step down only when measured frame time says so. Nothing here touches
// gameplay, camera tracking or the look of the uniforms and faces.
export function startsLow(nav=globalThis.navigator){
 return (nav?.deviceMemory??8)<=3||(nav?.hardwareConcurrency??8)<=2;
}
export class PerformanceLadder{
 constructor(renderer,mirror,resized=()=>{}){
  this.resized=resized;
  this.renderer=renderer;this.samples=0;this.time=0;this.level=0;this.frame=0;
  this.ratio=renderer?.getPixelRatio?.();
  this.steps=[
   ()=>mirror.disable(),                                             // 1: floor reflection pass
   ()=>{if(renderer)renderer.shadowMap.autoUpdate=false;this.halfShadows=true;}, // 2: shadows every other frame
   ()=>{if(this.ratio>1){renderer.setPixelRatio(Math.max(1,this.ratio*.75));resized();}},   // 3: fewer pixels
  ];
 }
 tick(dt){
  if(this.halfShadows&&(this.frame++&1))this.renderer.shadowMap.needsUpdate=true;
  if(!(dt>0)||dt>.25||this.level>=this.steps.length)return; // ignore tab switches and loading hitches
  this.time+=dt;if(++this.samples<120)return;
  if(this.time/this.samples>1/36)this.steps[this.level++]();
  this.samples=this.time=0;
 }
 dispose(){
  if(!this.renderer)return;
  if(this.halfShadows)this.renderer.shadowMap.autoUpdate=true;
  if(this.level>=3&&this.ratio){this.renderer.setPixelRatio(this.ratio);this.resized();}
 }
}
