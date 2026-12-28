// Physical identity for each fictional player. These are invented people:
// builds, hair, faces and tattoo designs are original combinations and are not
// based on any real athlete. Presentation only; the engine never reads them.
//
// h: height in inches. mus: muscularity 0..1. bulk: frame -1 lean .. 1 heavy.
// hair: bald|buzz|waves|fade|flattop|afro|puff|cornrows|twists|locs
// facial: clean|stubble|mustache|goatee|circle|chinstrap|short|full
// face: small signed offsets (jaw, nose, brow, lips, cheek), roughly -1..1.
// ink: arm designs by limb (L/R) plus optional neck and calf pieces.
// gear: headband, arm sleeves, wristbands, knee pads, leg sleeve.
const look=(h,mus,bulk,hair,facial,face,ink={},gear={})=>({h,mus,bulk,hair,facial,face,ink,gear});
export const LOOKS={
 toros:[
  look(76,.68,-.1,'afro','goatee',[.2,.1,.3,.3,.4],{L:'sleeve',R:'band'},{headband:1}),
  look(74,.42,-.5,'fade','mustache',[-.3,.3,-.2,-.2,.1],{},{wristR:1}),
  look(79,.60,.0,'waves','short',[.4,-.3,.2,.1,-.2],{R:'half'},{sleeveL:1}),
  look(80,.95,.6,'cornrows','full',[.8,.5,.6,.2,.1],{L:'sleeve',R:'sleeve',neck:1},{kneeL:1,kneeR:1}),
  look(84,.80,.8,'bald','full',[.7,.6,.7,.4,-.2],{L:'half'},{wristL:1,wristR:1}),
  look(78,.55,-.2,'twists','stubble',[-.1,-.1,0,.3,.5],{R:'forearm'},{}),
 ],
 quasars:[
  look(75,.50,-.4,'flattop','clean',[-.2,.2,.1,.4,.5],{R:'band'},{wristL:1}),
  look(77,.58,-.1,'locs','goatee',[.1,-.2,.2,.3,.3],{L:'sleeve',calf:1},{}),
  look(80,.72,.1,'buzz','chinstrap',[.6,.1,.4,-.1,.1],{L:'half',R:'half'},{sleeveR:1}),
  look(81,.88,.4,'bald','circle',[.5,.4,.5,.2,-.3],{R:'sleeve',neck:1},{kneeR:1}),
  look(85,.92,.9,'waves','full',[.9,.5,.8,.1,-.1],{},{wristL:1,wristR:1}),
  look(78,.48,-.3,'puff','mustache',[-.4,-.1,-.1,.2,.4],{L:'forearm'},{headband:1}),
 ],
 spectres:[
  look(75,.46,-.5,'cornrows','stubble',[-.2,.1,0,.2,.4],{L:'forearm',R:'band'},{legR:1}),
  look(76,.64,.0,'afro','short',[.3,.4,.2,.4,.1],{R:'sleeve'},{headband:1}),
  look(80,.56,-.1,'fade','goatee',[.2,-.3,.3,-.2,.2],{},{sleeveL:1}),
  look(81,.96,.5,'buzz','full',[.9,.2,.7,0,0],{L:'half',R:'sleeve'},{kneeL:1}),
  look(84,.70,.5,'locs','circle',[.3,.5,.4,.3,.3],{L:'sleeve'},{}),
  look(79,.52,-.4,'bald','mustache',[.1,.2,.1,.1,-.2],{neck:1},{wristR:1}),
 ],
 waves:[
  look(78,.62,.1,'flattop','mustache',[.2,.2,.1,.2,.5],{},{kneeL:1,wristL:1}),
  look(74,.44,-.5,'twists','clean',[-.4,0,-.2,.4,.4],{L:'sleeve'},{}),
  look(80,.70,.0,'puff','chinstrap',[.4,.1,.3,.2,.1],{R:'half',calf:1},{sleeveL:1}),
  look(80,.90,.7,'waves','short',[.7,.6,.6,.1,-.1],{L:'band',R:'band'},{}),
  look(86,.74,.6,'fade','full',[.6,.3,.5,-.1,-.2],{R:'forearm'},{legR:1}),
  look(79,.58,-.2,'locs','goatee',[0,-.2,.1,.4,.3],{L:'half',R:'sleeve',neck:1},{headband:1}),
 ],
};
const plain=look(78,.55,0,'fade','stubble',[0,0,0,0,0]);
export const lookFor=(teamId,index)=>LOOKS[teamId]?.[index]||plain;
