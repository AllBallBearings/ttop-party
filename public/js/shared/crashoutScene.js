// In simulation metres. The long approach is deliberately outside this square.
export const CITY_SIZE = 52;
export const CITY_METRES = .75;
export const MODEL_SCALE = CITY_METRES / CITY_SIZE;
export const REPLAY_SPEEDS = [.25, .5, 1, 2];
export const MAX_EVENTS = 12;
export const EFFECT_LIFE = 1.6;

// Street-facing building envelopes shared by the renderer and contact solver.
// Each quadrant has four lots, in row order from the junction outwards.
export function cityLots(index) {
  const lots = [];
  for (const s of [-1, 1]) for (const t of [-1, 1]) {
    for (let j = 0; j < 4; j++) {
      const x = (11.5 + (j % 2) * 9) * s, z = (11.5 + (j >> 1) * 9) * t;
      const n = (j + (s > 0 ? 1 : 0) + (t > 0 ? 2 : 0)) % 4;
      const floors = (index === 1 ? 4 : 1) + n;
      const silo = index === 2 && j % 2;
      const port = index === 3;
      const height = port ? .35 + Math.ceil((n + 2) / 2) * 2.7 : silo ? 6 : floors * 2.45;
      lots.push({ x, z, n, floors, height, yaw: 0,
        spec: { width: port ? 6.5 : silo ? 7.5 : 7, length: port ? 7.3 : silo ? 4 : 7 } });
    }
  }
  return lots;
}
