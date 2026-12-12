// CrashScenario, RunwayProfile, PlayerCarCatalog and VehicleSpec in Unity metres.
// Simulation faces +Z. Only the renderer and screen-relative controls reflect Z.
export const cars = [
  { model: 'PlayerMuscle', name: '70s Muscle', paint: 0xd91017, width: 1.88, length: 4.46, mass: 1640, top: 40, motor: 9600 },
  { model: 'Player', name: 'GT-R Coupe', paint: 0xf13236, width: 1.82, length: 4.35, mass: 1420, top: 41, motor: 8600 },
  { model: 'PlayerBmw', name: 'M4 GT', paint: 0xc6f024, width: 1.84, length: 4.38, mass: 1480, top: 42.5, motor: 8900 },
  { model: 'PlayerSuv', name: 'Tactical SUV', paint: 0x249eff, width: 1.96, length: 4.58, mass: 2250, top: 36, motor: 11400 },
];

const vehicle = (model, width, length, mass, cap, charge) => ({ model, width, length, mass, cap, charge });
const sedan = vehicle('Sedan', 1.7, 4.15, 1400, 16000, .1);
const van = vehicle('Van', 1.83, 4.45, 2100, 22000, .14);
const pickup = vehicle('Pickup', 1.86, 4.65, 1900, 20000, .12);
const hatch = vehicle('Hatch', 1.6, 3.65, 1100, 14000, .09);
const bus = vehicle('Bus', 2.3, 7.4, 7500, 42000, .3);
const tanker = vehicle('Tanker', 2.3, 8, 9000, 48000, .35);

// Positions are relative to the design arrival time on the original 22 m approach.
function lane(coord, speed, slots, axis = 'x') {
  return slots.map(([along, spec, target = false]) => ({ coord, speed, along, spec, target, axis }));
}

export const courses = [
  {
    name: 'Cross Traffic', runway: 'Hilltop Drop', medals: [80000, 150000, 250000],
    start: -124, points: [[-157, 16], [-112, 16, 20], [-50, 0, 26], [-26, 0]],
    traffic: [
      ...lane(-1.25, 9, [[-25.3, van], [-14.3, sedan], [-3.3, hatch], [7.7, sedan]]),
      ...lane(-3.75, 10.5, [[-27.2, hatch], [-16.2, pickup, true], [-5.2, sedan], [6, van], [17, sedan]]),
      ...lane(1.25, -9.5, [[29.7, sedan], [18.7, van], [7.7, hatch], [-3.3, pickup]]),
      ...lane(3.75, -11.5, [[22.9, sedan], [9.9, bus], [-2.1, hatch], [-13.1, sedan]]),
    ],
  },
  {
    name: 'Rush Hour', runway: 'The Overpass', medals: [120000, 220000, 360000],
    start: -118, points: [[-174, 9], [-72, 9, 22], [-34, 0, 16], [-26, 0]],
    traffic: [
      ...lane(-1.25, 10, [[-23, hatch], [-16, sedan], [-9, van], [-2, sedan], [5, hatch]]),
      ...lane(-3.75, 12, [[-22, sedan], [-12, bus], [0, pickup, true], [8, sedan], [15, van]]),
      ...lane(1.25, -10.5, [[23, pickup], [16, hatch], [9, sedan], [2, van], [-5, sedan]]),
      ...lane(3.75, -13, [[22, van], [12, sedan], [2, bus], [-10, hatch]]),
    ],
  },
  {
    name: 'Tanker Run', runway: 'Mountain Pass', medals: [140000, 240000, 380000],
    start: -129, points: [[-148.5, 13], [-120, 13, 16], [-76, 0, 22], [-26, 0]], ramp: [-62, 16, .7],
    traffic: [
      ...lane(-1.25, 9.5, [[-22, sedan], [-13, hatch], [-5, van]]),
      ...lane(-3.75, 11, [[-20, pickup], [-9, sedan], [1, van], [10, hatch]]),
      ...lane(1.25, -10, [[22, sedan], [13, tanker, true], [0, hatch], [-8, pickup]]),
      ...lane(3.75, -12, [[20, bus], [6, sedan], [-5, van]]),
      ...lane(-1.25, -9, [[22, hatch], [12, sedan]], 'z'),
      ...lane(-3.75, -11, [[16, van]], 'z'),
    ],
  },
  {
    name: 'Harbor Run', runway: 'Ferry Ramp', medals: [110000, 200000, 330000],
    start: -126, points: [[-139, 8], [-118, 8, 12], [-90, 0, 14], [-26, 0]], ramp: [-66, 14, .75],
    traffic: [
      ...lane(-1.25, 9.5, [[-22, sedan], [-13, van], [-4, hatch], [6, pickup]]),
      ...lane(-3.75, 11, [[-20, hatch], [-9, tanker, true], [4, sedan], [13, van]]),
      ...lane(1.25, -10, [[22, pickup], [13, sedan], [3, van], [-7, hatch]]),
      ...lane(3.75, -12, [[20, bus], [7, sedan], [-4, hatch], [-13, sedan]]),
      ...lane(-1.25, -9, [[21, van], [11, sedan]], 'z'),
    ],
  },
];

// Integrate each change of grade over a parabolic vertical curve.
export function elevation(course, z) {
  const { points, ramp } = course;
  if (ramp && z >= ramp[0] && z <= ramp[0] + ramp[1]) return ramp[2] * ((z - ramp[0]) / ramp[1]) ** 2;
  const [, [crest, height, inLength], [base, , outLength]] = points;
  const slope = height / (base - crest);
  if (z < crest - inLength / 2) return height;
  if (z < crest + inLength / 2) return height - slope * (z - crest + inLength / 2) ** 2 / (2 * inLength);
  if (z < base - outLength / 2) return slope * (base - z);
  if (z < base + outLength / 2) return slope * (base + outLength / 2 - z) ** 2 / (2 * outLength);
  return 0;
}

export function medal(course, score) {
  return ['No medal', 'Bronze', 'Silver', 'Gold'][course.medals.filter(goal => score >= goal).length];
}
