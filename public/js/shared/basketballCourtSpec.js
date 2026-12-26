// Single source of truth for court geometry. The engine, both floors and the
// goals read these numbers, so a painted line is always the line being scored.
//
// Layout follows published professional full-court dimensions (94 x 50 ft),
// converted at one uniform scale. Axes: x = sideline to sideline,
// z = baseline to baseline, y = up. Court centre is the origin.
export const FT=.24; // board units per foot
const ft=n=>Math.round(n*FT*1e4)/1e4;

export const COURT=Object.freeze({
 width:ft(50),depth:ft(94),
 rimY:ft(10),
 hoopZ:ft(47-5.25),        // rim centre: 5 ft 3 in inside the baseline
 boardZ:ft(47-4),          // backboard face: 4 ft inside the baseline
 boardWidth:ft(6),boardHeight:ft(3.5),
 three:ft(23.75),          // arc radius from the rim centre
 cornerThree:ft(22),       // straight corner lines, measured from centre
 laneHalf:ft(8),freeThrowZ:ft(47-19),
 circle:ft(6),innerCircle:ft(2),restricted:ft(4),
 coachMark:ft(28),         // sideline hash marks, measured from the baseline
 apronSide:1.1,apronEnd:1.75,
 supportZ:ft(47)+1.15,     // goal support stands on the apron, off the floor
});

// Distance from the rim (along z) where the corner line meets the arc.
export const CORNER_BREAK=Math.sqrt(COURT.three**2-COURT.cornerThree**2);

/** True when (x,z) is beyond the painted three-point line for the goal at z sign `side`. */
export function isThreePoint(x,z,side){
 const toBaseline=z*side-COURT.hoopZ;            // >0 is behind the rim
 if(toBaseline>-CORNER_BREAK)return Math.abs(x)>COURT.cornerThree;
 return Math.hypot(x,toBaseline)>COURT.three;
}
