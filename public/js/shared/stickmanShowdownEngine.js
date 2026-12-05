/**
 * Stickman Showdown - Authoritative Game Engine (runs in Host's browser)
 *
 * Expanded 20x14 tabletop party-brawler arena combining:
 * - 6 towering multi-story wooden play-block buildings that sway, topple, crush rivals,
 *   and settle into solid rubble piles
 * - 8 explosive & tactical weapons (Pistol, Rapid SMG, Shotgun, Rocket RPG,
 *   Grenade Launcher, Railgun, Cluster Mortar, Shockwave Cannon)
 * - Camera-relative direct steering (stick up = away from you) + RC fallback for bots
 * - Authoritative weapon recoil knockback & upward barrel climb pitch
 * - Chippable & destructible tactical cover barrier chunks
 */

export const ARENA_WIDTH = 20;
export const ARENA_DEPTH = 14;
const HALF_W = ARENA_WIDTH / 2;
const HALF_D = ARENA_DEPTH / 2;

const PLAYER_RADIUS = 0.34;
const PICKUP_RADIUS = 1.0;
const PLAYER_HEIGHT = 1.15;
const MUZZLE_HEIGHT = 0.62;

const MOVE_SPEED = 5.1;
const REVERSE_SPEED = 3.4;
const TURN_SPEED = 4.1;
const FACE_TURN_SPEED = 14.0;
const GROUND_ACCEL = 28.0;
const GROUND_DECEL = 18.0;
const AIR_ACCEL = 10.0;
const JUMP_VELOCITY = 7.6;
const GRAVITY = 20.5;

const MAX_RECOIL_PITCH = 0.85;
const RECOIL_PITCH_RECOVERY = 0.85;

export const WEAPONS = {
  pistol: {
    id: 'pistol',
    name: 'Blaster',
    shortName: 'PISTOL',
    icon: '🔫',
    color: '#38bdf8',
    ammo: -1,
    cooldown: 0.27,
    speed: 18.5,
    damage: 24,
    chunkDmg: 25,
    recoil: 3.4,
    pitchKick: 0.3,
    knockback: 4.2,
    blockDmg: 55,
    blockImpulse: 6.0,
    rangeLife: 1.4,
    tier: 1,
  },
  rapid: {
    id: 'rapid',
    name: 'Rapid SMG',
    shortName: 'SMG',
    icon: '⚡',
    color: '#f59e0b',
    ammo: 34,
    cooldown: 0.11,
    speed: 20.0,
    damage: 14,
    chunkDmg: 25,
    spread: 0.055,
    recoil: 2.6,
    pitchKick: 0.22,
    knockback: 2.4,
    blockDmg: 38,
    blockImpulse: 4.5,
    rangeLife: 1.25,
    tier: 2,
  },
  shotgun: {
    id: 'shotgun',
    name: 'Boomstick',
    shortName: 'SHOTGUN',
    icon: '💥',
    color: '#fb7185',
    ammo: 6,
    cooldown: 0.62,
    speed: 18.0,
    damage: 16,
    chunkDmg: 18,
    pellets: 5,
    spread: 0.25,
    recoil: 4.8,
    pitchKick: 0.36,
    knockback: 6.4,
    blockDmg: 48,
    blockImpulse: 8.5,
    rangeLife: 0.56,
    tier: 2,
  },
  rocket: {
    id: 'rocket',
    name: 'Rocket RPG',
    shortName: 'ROCKET',
    icon: '🚀',
    color: '#ef4444',
    ammo: 4,
    cooldown: 0.86,
    speed: 11.4,
    accel: 14.0,
    damage: 74,
    chunkDmg: 100,
    splashRadius: 3.6,
    knockback: 13.0,
    recoil: 5.6,
    pitchKick: 0.28,
    blockImpulse: 16.5,
    rangeLife: 2.3,
    explosive: true,
    tier: 3,
  },
  grenade: {
    id: 'grenade',
    name: 'Grenade Lch',
    shortName: 'GRENADE',
    icon: '💣',
    color: '#22c55e',
    ammo: 5,
    cooldown: 0.68,
    speed: 10.6,
    loftVy: 6.8,
    gravity: 17.5,
    damage: 68,
    chunkDmg: 100,
    splashRadius: 3.2,
    knockback: 11.5,
    recoil: 3.0,
    pitchKick: 0.2,
    blockImpulse: 14.5,
    fuse: 1.35,
    bounces: 2,
    explosive: true,
    tier: 3,
  },
  railgun: {
    id: 'railgun',
    name: 'Railgun',
    shortName: 'RAILGUN',
    icon: '🟣',
    color: '#a855f7',
    ammo: 4,
    cooldown: 0.78,
    damage: 60,
    chunkDmg: 100,
    range: 22.0,
    pierce: true,
    recoil: 5.0,
    pitchKick: 0.34,
    knockback: 9.5,
    blockDmg: 160,
    blockImpulse: 16.0,
    tier: 3,
  },
  cluster: {
    id: 'cluster',
    name: 'Cluster Mortar',
    shortName: 'CLUSTER',
    icon: '🎆',
    color: '#f97316',
    ammo: 3,
    cooldown: 0.92,
    speed: 9.6,
    loftVy: 7.9,
    gravity: 18.2,
    damage: 44,
    chunkDmg: 80,
    splashRadius: 2.5,
    miniCount: 4,
    miniDamage: 38,
    miniRadius: 2.2,
    knockback: 10.0,
    recoil: 3.8,
    pitchKick: 0.24,
    blockImpulse: 13.0,
    fuse: 1.05,
    explosive: true,
    tier: 3,
  },
  shockwave: {
    id: 'shockwave',
    name: 'Shockwave',
    shortName: 'SHOCK',
    icon: '🌀',
    color: '#06b6d4',
    ammo: 5,
    cooldown: 0.64,
    speed: 15.5,
    damage: 26,
    chunkDmg: 60,
    waveRadius: 2.0,
    knockback: 18.5,
    recoil: 4.2,
    pitchKick: 0.24,
    blockImpulse: 20.0,
    rangeLife: 0.78,
    tier: 3,
  },
};

const POWER_WEAPON_POOL = [
  'rocket',
  'grenade',
  'rocket',
  'grenade',
  'shotgun',
  'railgun',
  'cluster',
  'shockwave',
  'rapid',
];

export const OBSTACLES = [
  { id: 'wall-n', type: 'wall', x: 0.0, z: -3.85, halfW: 1.35, halfD: 0.26, height: 1.05, rotY: 0.0 },
  { id: 'wall-s', type: 'wall', x: 0.0, z: 3.85, halfW: 1.35, halfD: 0.26, height: 1.05, rotY: 0.0 },
  { id: 'wall-w', type: 'wall', x: -7.1, z: 0.0, halfW: 0.26, halfD: 1.15, height: 0.92, rotY: 0.0 },
  { id: 'wall-e', type: 'wall', x: 7.1, z: 0.0, halfW: 0.26, halfD: 1.15, height: 0.92, rotY: 0.0 },
  { id: 'rock-nw', type: 'rock', x: -3.1, z: -5.1, halfW: 0.52, halfD: 0.46, height: 0.68, rotY: 0.45 },
  { id: 'rock-ne', type: 'rock', x: 3.1, z: -5.1, halfW: 0.52, halfD: 0.46, height: 0.68, rotY: -0.35 },
  { id: 'rock-sw', type: 'rock', x: -3.1, z: 5.1, halfW: 0.52, halfD: 0.46, height: 0.68, rotY: 0.65 },
  { id: 'rock-se', type: 'rock', x: 3.1, z: 5.1, halfW: 0.52, halfD: 0.46, height: 0.68, rotY: -0.55 },
];

export const TOWER_SPECS = [
  { id: 'bldg-c1', name: 'Skyscraper', kind: 'skyscraper', x: -3.2, z: -0.15, footprint: 2.25 },
  { id: 'bldg-c2', name: 'Pagoda Tower', kind: 'pagoda', x: 3.2, z: 0.15, footprint: 2.25 },
  { id: 'bldg-nw', name: 'Castle Keep', kind: 'keep', x: -6.2, z: -3.55, footprint: 2.15 },
  { id: 'bldg-ne', name: 'Watchtower', kind: 'watchtower', x: 6.2, z: -3.55, footprint: 2.15 },
  { id: 'bldg-sw', name: 'Gatehouse', kind: 'gatehouse', x: -6.2, z: 3.55, footprint: 2.15 },
  { id: 'bldg-se', name: 'Citadel', kind: 'citadel', x: 6.2, z: 3.55, footprint: 2.15 },
];

const SPAWN_POINTS = [
  { x: -8.55, z: -5.45, yaw: Math.PI * 0.25 },
  { x: 8.55, z: 5.45, yaw: -Math.PI * 0.75 },
  { x: 8.55, z: -5.45, yaw: -Math.PI * 0.25 },
  { x: -8.55, z: 5.45, yaw: Math.PI * 0.75 },
  { x: 0.0, z: -5.8, yaw: 0 },
  { x: 0.0, z: 5.8, yaw: Math.PI },
  { x: -8.75, z: 0.0, yaw: Math.PI * 0.5 },
  { x: 8.75, z: 0.0, yaw: -Math.PI * 0.5 },
];

const INITIAL_DROP_PADS = [
  { x: 0.0, z: -1.55 },
  { x: 0.0, z: 1.55 },
  { x: -5.1, z: 0.0 },
  { x: 5.1, z: 0.0 },
];

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function normalizeAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Subdivide each cover barrier into individually chippable & destructible chunks.
 */
export function createBarrierChunks() {
  const chunks = [];
  for (const obs of OBSTACLES) {
    const cos = Math.cos(obs.rotY);
    const sin = Math.sin(obs.rotY);
    const toWorld = (lx, lz) => ({
      x: obs.x + lx * cos + lz * sin,
      z: obs.z - lx * sin + lz * cos,
    });

    if (obs.type === 'wall') {
      const alongX = obs.halfW >= obs.halfD;
      const cols = 4;
      const botH = Number((obs.height * 0.52).toFixed(3));
      const topH = Number((obs.height - botH).toFixed(3));
      const rows = [
        { row: 0, y: 0, height: botH },
        { row: 1, y: botH, height: topH },
      ];
      for (const r of rows) {
        for (let c = 0; c < cols; c++) {
          const span = alongX ? obs.halfW : obs.halfD;
          const cellHalf = span / cols;
          const offset = -span + cellHalf * (2 * c + 1);
          const pos = toWorld(alongX ? offset : 0, alongX ? 0 : offset);
          chunks.push({
            id: `${obs.id}-r${r.row}-c${c}`,
            parentId: obs.id,
            type: 'wall',
            isCap: r.row === 1,
            x: Number(pos.x.toFixed(3)),
            y: r.y,
            z: Number(pos.z.toFixed(3)),
            halfW: Number((alongX ? cellHalf : obs.halfW).toFixed(3)),
            halfD: Number((alongX ? obs.halfD : cellHalf).toFixed(3)),
            height: r.height,
            rotY: obs.rotY,
            hp: 50,
            maxHp: 50,
          });
        }
      }
    } else {
      const parts = [
        { tag: 'l', lx: -obs.halfW * 0.42, lz: 0.05, hw: obs.halfW * 0.56, hd: obs.halfD * 0.68, h: obs.height * 0.92 },
        { tag: 'r', lx: obs.halfW * 0.42, lz: -0.05, hw: obs.halfW * 0.56, hd: obs.halfD * 0.68, h: obs.height * 0.88 },
        { tag: 't', lx: 0, lz: 0, hw: obs.halfW * 0.52, hd: obs.halfD * 0.52, h: obs.height },
      ];
      for (const pt of parts) {
        const pos = toWorld(pt.lx, pt.lz);
        chunks.push({
          id: `${obs.id}-${pt.tag}`,
          parentId: obs.id,
          type: 'rock',
          isCap: pt.tag === 't',
          x: Number(pos.x.toFixed(3)),
          y: 0,
          z: Number(pos.z.toFixed(3)),
          halfW: Number(pt.hw.toFixed(3)),
          halfD: Number(pt.hd.toFixed(3)),
          height: Number(pt.h.toFixed(3)),
          rotY: obs.rotY,
          hp: 75,
          maxHp: 75,
        });
      }
    }
  }
  return chunks;
}

function collideObstacleXZ(x, z, radius, obs) {
  const cos = Math.cos(obs.rotY);
  const sin = Math.sin(obs.rotY);
  const dx = x - obs.x;
  const dz = z - obs.z;

  const lx = dx * cos - dz * sin;
  const lz = dx * sin + dz * cos;

  const cx = clamp(lx, -obs.halfW, obs.halfW);
  const cz = clamp(lz, -obs.halfD, obs.halfD);

  const distX = lx - cx;
  const distZ = lz - cz;
  const distSq = distX * distX + distZ * distZ;

  if (distSq >= radius * radius) return null;

  let pushLX = 0;
  let pushLZ = 0;
  if (distSq > 1e-6) {
    const dist = Math.sqrt(distSq);
    const overlap = radius - dist;
    pushLX = (distX / dist) * overlap;
    pushLZ = (distZ / dist) * overlap;
  } else {
    const penX = obs.halfW - Math.abs(lx) + radius;
    const penZ = obs.halfD - Math.abs(lz) + radius;
    if (penX < penZ) pushLX = (lx >= 0 ? 1 : -1) * penX;
    else pushLZ = (lz >= 0 ? 1 : -1) * penZ;
  }

  return {
    dx: pushLX * cos + pushLZ * sin,
    dz: -pushLX * sin + pushLZ * cos,
  };
}

function pointInObstacleXZ(x, z, margin, obs) {
  const cos = Math.cos(obs.rotY);
  const sin = Math.sin(obs.rotY);
  const dx = x - obs.x;
  const dz = z - obs.z;
  const lx = dx * cos - dz * sin;
  const lz = dx * sin + dz * cos;
  return Math.abs(lx) <= obs.halfW + margin && Math.abs(lz) <= obs.halfD + margin;
}

function collideBlockXZ(x, z, radius, b) {
  const cos = Math.cos(-b.ry);
  const sin = Math.sin(-b.ry);
  const dx = x - b.x;
  const dz = z - b.z;
  const lx = dx * cos - dz * sin;
  const lz = dx * sin + dz * cos;

  const cx = clamp(lx, -b.hx, b.hx);
  const cz = clamp(lz, -b.hz, b.hz);
  const distX = lx - cx;
  const distZ = lz - cz;
  const distSq = distX * distX + distZ * distZ;
  if (distSq >= radius * radius) return null;

  let pushLX = 0;
  let pushLZ = 0;
  if (distSq > 1e-6) {
    const dist = Math.sqrt(distSq);
    const overlap = radius - dist;
    pushLX = (distX / dist) * overlap;
    pushLZ = (distZ / dist) * overlap;
  } else {
    const penX = b.hx - Math.abs(lx) + radius;
    const penZ = b.hz - Math.abs(lz) + radius;
    if (penX < penZ) pushLX = (lx >= 0 ? 1 : -1) * penX;
    else pushLZ = (lz >= 0 ? 1 : -1) * penZ;
  }

  const wCos = Math.cos(b.ry);
  const wSin = Math.sin(b.ry);
  return {
    dx: pushLX * wCos - pushLZ * wSin,
    dz: pushLX * wSin + pushLZ * wCos,
  };
}

function pointInBlock(x, y, z, margin, b) {
  if (Math.abs(y - b.y) > b.hy + margin + 0.06) return false;
  const cos = Math.cos(-b.ry);
  const sin = Math.sin(-b.ry);
  const dx = x - b.x;
  const dz = z - b.z;
  const lx = dx * cos - dz * sin;
  const lz = dx * sin + dz * cos;
  return Math.abs(lx) <= b.hx + margin && Math.abs(lz) <= b.hz + margin;
}

export class StickmanShowdownEngine {
  constructor(players, callbacks = {}, rng = Math.random) {
    this.id = 'stickman-showdown';
    this.callbacks = callbacks;
    this.rng = rng;
    this.roundTime = 0;
    this.phase = 'dropping';
    this.dropDuration = 1.25;
    this.winnerId = null;
    this.winnerName = null;
    this.nextEntityId = 1;
    this.bonusSpawnTimer = 5.5;
    this.clackCooldown = 0;

    this.players = new Map();
    this.guns = [];
    this.bullets = [];
    this.chunks = [];
    this.blocks = [];
    this.towers = [];
    this.events = [];

    this._initRound(players);
  }

  _buildTowers() {
    this.blocks = [];
    this.towers = [];
    let idx = 0;

    for (const spec of TOWER_SPECS) {
      const tower = {
        id: spec.id,
        name: spec.name,
        kind: spec.kind,
        x: spec.x,
        z: spec.z,
        stories: 0,
        storyOrigSupports: [],
        storyOrigDecks: [],
        collapsed: false,
        blockIndices: [],
      };

      const addBlock = ({
        dx = 0,
        dz = 0,
        yBottom = 0,
        sx = 0.4,
        sy = 1.0,
        sz = 0.4,
        ry = 0,
        shape = 'box',
        theme = 'maple',
        story = 0,
        role = 'support',
        hp = 90,
      }) => {
        const bx = spec.x + dx;
        const bz = spec.z + dz;
        const by = yBottom + sy * 0.5;
        const block = {
          idx,
          towerId: spec.id,
          story,
          role,
          shape,
          theme,
          initX: bx,
          initY: by,
          initZ: bz,
          initRy: ry,
          x: bx,
          y: by,
          z: bz,
          vx: 0,
          vy: 0,
          vz: 0,
          rx: 0,
          ry,
          rz: 0,
          wx: 0,
          wy: 0,
          wz: 0,
          sx,
          sy,
          sz,
          hx: sx * 0.5,
          hy: sy * 0.5,
          hz: sz * 0.5,
          isTall: sy > Math.max(sx, sz) * 1.35,
          mass: clamp(sx * sy * sz * 2.2, 0.35, 3.2),
          hp,
          maxHp: hp,
          intact: true,
          dynamic: false,
          sleeping: false,
          supported: false,
          settleTime: 0,
          wobble: 0,
          detachTime: 0,
          lastAttackerId: null,
          hitCooldowns: new Map(),
        };
        this.blocks.push(block);
        tower.blockIndices.push(idx);
        tower.stories = Math.max(tower.stories, story + 1);
        if (role === 'support') {
          tower.storyOrigSupports[story] = (tower.storyOrigSupports[story] || 0) + 1;
        } else {
          tower.storyOrigDecks[story] = (tower.storyOrigDecks[story] || 0) + 1;
        }
        idx += 1;
      };

      const addStory = (curY, story, {
        pillarH = 1.15,
        pillarW = 0.34,
        pillarSpread = 0.68,
        pillarShape = 'box',
        pillarTheme = 'maple',
        pillarCount = 4,
        axis = 0,
        pillarDepth = null,
        deckH = 0.24,
        deckW = 1.9,
        deckD = 1.9,
        deckSplit = true,
        deckTheme = 'oak',
      }) => {
        if (pillarCount === 4) {
          for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
            addBlock({
              dx: sx * pillarSpread,
              dz: sz * pillarSpread,
              yBottom: curY,
              sx: pillarW,
              sy: pillarH,
              sz: pillarW,
              shape: pillarShape,
              theme: pillarTheme,
              story,
              role: 'support',
              hp: 85,
            });
          }
        } else {
          const pd = pillarDepth || pillarW;
          for (const side of [-1, 1]) {
            addBlock({
              dx: axis === 0 ? side * pillarSpread : 0,
              dz: axis === 1 ? side * pillarSpread : 0,
              yBottom: curY,
              sx: axis === 0 ? pillarW : pd,
              sy: pillarH,
              sz: axis === 0 ? pd : pillarW,
              shape: pillarShape,
              theme: pillarTheme,
              story,
              role: 'support',
              hp: 95,
            });
          }
        }

        const deckY = curY + pillarH;
        if (deckSplit) {
          const plankW = story % 2 === 0 ? deckW : deckW * 0.4;
          const plankD = story % 2 === 0 ? deckD * 0.4 : deckD;
          const off = (story % 2 === 0 ? deckD : deckW) * 0.26;
          for (const side of [-1, 1]) {
            addBlock({
              dx: story % 2 === 1 ? side * off : 0,
              dz: story % 2 === 0 ? side * off : 0,
              yBottom: deckY,
              sx: plankW,
              sy: deckH,
              sz: plankD,
              shape: 'box',
              theme: deckTheme,
              story,
              role: 'deck',
              hp: 100,
            });
          }
        } else {
          addBlock({
            dx: 0,
            dz: 0,
            yBottom: deckY,
            sx: deckW,
            sy: deckH,
            sz: deckD,
            shape: 'box',
            theme: deckTheme,
            story,
            role: 'deck',
            hp: 110,
          });
        }
        return deckY + deckH;
      };

      let y = 0;

      if (spec.kind === 'skyscraper') {
        y = addStory(y, 0, { pillarH: 1.24, pillarW: 0.36, pillarSpread: 0.72, pillarTheme: 'maple', deckH: 0.24, deckW: 1.96, deckD: 1.96, deckSplit: true, deckTheme: 'oak' });
        y = addStory(y, 1, { pillarH: 1.14, pillarW: 0.34, pillarSpread: 0.66, pillarShape: 'cylinder', pillarTheme: 'birch', deckH: 0.24, deckW: 1.82, deckD: 1.82, deckSplit: true, deckTheme: 'walnut' });
        y = addStory(y, 2, { pillarH: 1.06, pillarW: 0.32, pillarSpread: 0.56, pillarTheme: 'maple', deckH: 0.24, deckW: 1.6, deckD: 1.6, deckSplit: false, deckTheme: 'oak' });
        y = addStory(y, 3, { pillarH: 0.96, pillarW: 0.32, pillarDepth: 1.08, pillarSpread: 0.48, pillarCount: 2, axis: 0, pillarTheme: 'blueWood', deckH: 0.22, deckW: 1.4, deckD: 1.4, deckSplit: false, deckTheme: 'birch' });
        y = addStory(y, 4, { pillarH: 0.88, pillarW: 0.28, pillarSpread: 0.36, pillarCount: 2, axis: 1, pillarShape: 'cylinder', pillarTheme: 'maple', deckH: 0.22, deckW: 1.12, deckD: 1.12, deckSplit: false, deckTheme: 'oak' });
        addBlock({ yBottom: y, sx: 0.62, sy: 0.56, sz: 0.62, shape: 'box', theme: 'goldWood', story: 5, role: 'support', hp: 70 });
        y += 0.56;
        addBlock({ yBottom: y, sx: 0.96, sy: 0.95, sz: 0.96, shape: 'pyramid', theme: 'redWood', story: 5, role: 'deck', hp: 70 });
      } else if (spec.kind === 'pagoda') {
        y = addStory(y, 0, { pillarH: 1.2, pillarW: 0.36, pillarSpread: 0.7, pillarShape: 'cylinder', pillarTheme: 'redWood', deckH: 0.24, deckW: 2.18, deckD: 2.18, deckSplit: true, deckTheme: 'oak' });
        y = addStory(y, 1, { pillarH: 1.08, pillarW: 0.34, pillarSpread: 0.62, pillarTheme: 'birch', deckH: 0.24, deckW: 1.96, deckD: 1.96, deckSplit: true, deckTheme: 'walnut' });
        y = addStory(y, 2, { pillarH: 1.0, pillarW: 0.32, pillarSpread: 0.54, pillarShape: 'cylinder', pillarTheme: 'redWood', deckH: 0.22, deckW: 1.72, deckD: 1.72, deckSplit: false, deckTheme: 'maple' });
        y = addStory(y, 3, { pillarH: 0.92, pillarW: 0.3, pillarSpread: 0.44, pillarCount: 2, axis: 1, pillarDepth: 0.96, pillarTheme: 'birch', deckH: 0.22, deckW: 1.46, deckD: 1.46, deckSplit: false, deckTheme: 'oak' });
        y = addStory(y, 4, { pillarH: 0.84, pillarW: 0.28, pillarSpread: 0.34, pillarCount: 2, axis: 0, pillarShape: 'cylinder', pillarTheme: 'goldWood', deckH: 0.2, deckW: 1.18, deckD: 1.18, deckSplit: false, deckTheme: 'walnut' });
        addBlock({ yBottom: y, sx: 1.12, sy: 0.98, sz: 1.12, shape: 'pyramid', theme: 'redWood', story: 5, role: 'deck', hp: 75 });
      } else if (spec.kind === 'keep') {
        y = addStory(y, 0, { pillarH: 1.18, pillarW: 0.42, pillarSpread: 0.68, pillarTheme: 'oak', deckH: 0.24, deckW: 1.96, deckD: 1.96, deckSplit: true, deckTheme: 'maple' });
        y = addStory(y, 1, { pillarH: 1.08, pillarW: 0.38, pillarDepth: 1.3, pillarSpread: 0.64, pillarCount: 2, axis: 0, pillarTheme: 'birch', deckH: 0.24, deckW: 1.84, deckD: 1.84, deckSplit: false, deckTheme: 'walnut' });
        y = addStory(y, 2, { pillarH: 1.02, pillarW: 0.34, pillarSpread: 0.54, pillarShape: 'cylinder', pillarTheme: 'maple', deckH: 0.24, deckW: 1.62, deckD: 1.62, deckSplit: false, deckTheme: 'oak' });
        y = addStory(y, 3, { pillarH: 0.92, pillarW: 0.32, pillarDepth: 1.05, pillarSpread: 0.48, pillarCount: 2, axis: 1, pillarTheme: 'greenWood', deckH: 0.22, deckW: 1.4, deckD: 1.4, deckSplit: false, deckTheme: 'birch' });
        for (const [cx, cz] of [[-0.5, -0.5], [0.5, 0.5]]) {
          addBlock({ dx: cx, dz: cz, yBottom: y, sx: 0.36, sy: 0.44, sz: 0.36, shape: 'box', theme: 'goldWood', story: 4, role: 'deck', hp: 60 });
        }
        addBlock({ yBottom: y, sx: 1.08, sy: 0.92, sz: 1.08, shape: 'pyramid', theme: 'blueWood', story: 4, role: 'deck', hp: 75 });
      } else if (spec.kind === 'watchtower') {
        y = addStory(y, 0, { pillarH: 1.24, pillarW: 0.36, pillarSpread: 0.66, pillarTheme: 'walnut', deckH: 0.24, deckW: 1.88, deckD: 1.88, deckSplit: true, deckTheme: 'maple' });
        y = addStory(y, 1, { pillarH: 1.12, pillarW: 0.32, pillarSpread: 0.58, pillarShape: 'cylinder', pillarTheme: 'birch', deckH: 0.24, deckW: 1.68, deckD: 1.68, deckSplit: false, deckTheme: 'oak' });
        y = addStory(y, 2, { pillarH: 1.04, pillarW: 0.3, pillarSpread: 0.5, pillarTheme: 'maple', deckH: 0.22, deckW: 1.48, deckD: 1.48, deckSplit: false, deckTheme: 'walnut' });
        y = addStory(y, 3, { pillarH: 1.0, pillarW: 0.26, pillarSpread: 0.42, pillarShape: 'cylinder', pillarTheme: 'goldWood', deckH: 0.22, deckW: 1.32, deckD: 1.32, deckSplit: false, deckTheme: 'birch' });
        addBlock({ yBottom: y, sx: 1.18, sy: 1.12, sz: 1.18, shape: 'pyramid', theme: 'blueWood', story: 4, role: 'deck', hp: 75 });
      } else if (spec.kind === 'gatehouse') {
        y = addStory(y, 0, { pillarH: 1.32, pillarW: 0.44, pillarDepth: 1.38, pillarSpread: 0.78, pillarCount: 2, axis: 0, pillarTheme: 'oak', deckH: 0.26, deckW: 2.16, deckD: 1.65, deckSplit: false, deckTheme: 'walnut' });
        y = addStory(y, 1, { pillarH: 1.08, pillarW: 0.34, pillarSpread: 0.62, pillarTheme: 'maple', deckH: 0.24, deckW: 1.82, deckD: 1.62, deckSplit: true, deckTheme: 'birch' });
        y = addStory(y, 2, { pillarH: 1.0, pillarW: 0.32, pillarDepth: 1.1, pillarSpread: 0.54, pillarCount: 2, axis: 1, pillarTheme: 'redWood', deckH: 0.24, deckW: 1.56, deckD: 1.56, deckSplit: false, deckTheme: 'oak' });
        y = addStory(y, 3, { pillarH: 0.9, pillarW: 0.28, pillarSpread: 0.42, pillarShape: 'cylinder', pillarTheme: 'birch', deckH: 0.22, deckW: 1.34, deckD: 1.34, deckSplit: false, deckTheme: 'maple' });
        addBlock({ yBottom: y, sx: 1.24, sy: 0.92, sz: 1.1, shape: 'prism', theme: 'greenWood', story: 4, role: 'deck', hp: 75 });
      } else {
        y = addStory(y, 0, { pillarH: 1.18, pillarW: 0.4, pillarSpread: 0.68, pillarTheme: 'birch', deckH: 0.24, deckW: 1.98, deckD: 1.98, deckSplit: true, deckTheme: 'oak' });
        y = addStory(y, 1, { pillarH: 1.08, pillarW: 0.36, pillarSpread: 0.58, pillarShape: 'cylinder', pillarTheme: 'goldWood', deckH: 0.24, deckW: 1.76, deckD: 1.76, deckSplit: false, deckTheme: 'walnut' });
        y = addStory(y, 2, { pillarH: 1.02, pillarW: 0.34, pillarDepth: 1.15, pillarSpread: 0.5, pillarCount: 2, axis: 0, pillarTheme: 'maple', deckH: 0.24, deckW: 1.52, deckD: 1.52, deckSplit: false, deckTheme: 'birch' });
        y = addStory(y, 3, { pillarH: 0.94, pillarW: 0.3, pillarSpread: 0.38, pillarCount: 2, axis: 1, pillarShape: 'cylinder', pillarTheme: 'blueWood', deckH: 0.22, deckW: 1.26, deckD: 1.26, deckSplit: false, deckTheme: 'oak' });
        addBlock({ yBottom: y, sx: 0.64, sy: 0.52, sz: 0.64, shape: 'box', theme: 'maple', story: 4, role: 'support', hp: 65 });
        y += 0.52;
        addBlock({ yBottom: y, sx: 1.12, sy: 0.9, sz: 1.12, shape: 'pyramid', theme: 'goldWood', story: 4, role: 'deck', hp: 75 });
      }

      this.towers.push(tower);
    }
  }

  _createPlayerEntity(p, sp, ringOffset = 0) {
    const px = clamp(sp.x + ringOffset, -HALF_W + 0.9, HALF_W - 0.9);
    const pz = clamp(sp.z, -HALF_D + 0.9, HALF_D - 0.9);
    return {
      id: p.id,
      name: p.name,
      color: p.color,
      isBot: !!p.isBot,
      x: px,
      y: 5.4,
      z: pz,
      vx: 0,
      vy: -2.2,
      vz: 0,
      knockVx: 0,
      knockVz: 0,
      recoilKick: 0,
      recoilPitch: 0,
      yaw: sp.yaw,
      hp: 100,
      maxHp: 100,
      alive: true,
      hasGun: false,
      weaponType: 'pistol',
      ammo: -1,
      shootCooldown: 0,
      hitFlash: 0,
      tumble: 0,
      animPhase: 0,
      grounded: false,
      coyoteTimer: 0,
      jumpBuffer: 0,
      kills: 0,
      input: { throttle: 0, turn: 0, moveX: 0, moveZ: 0, shoot: false, jump: false },
      prevJumpInput: false,
      botState: {
        strafeDir: this.rng() < 0.5 ? 1 : -1,
        decisionTimer: 0.35 + this.rng() * 0.5,
        preferTowerShot: this.rng() < 0.55,
      },
    };
  }

  _pickRandomPowerWeapon() {
    return POWER_WEAPON_POOL[Math.floor(this.rng() * POWER_WEAPON_POOL.length)];
  }

  _findOpenDropSpot() {
    for (let attempt = 0; attempt < 20; attempt++) {
      const x = (this.rng() - 0.5) * (ARENA_WIDTH - 4.2);
      const z = (this.rng() - 0.5) * (ARENA_DEPTH - 3.6);
      let blocked = false;
      for (const ch of this.chunks) {
        if (ch.hp > 0 && pointInObstacleXZ(x, z, 0.75, ch)) {
          blocked = true;
          break;
        }
      }
      if (!blocked) {
        for (const t of this.towers) {
          if (!t.collapsed && Math.hypot(x - t.x, z - t.z) < 2.05) {
            blocked = true;
            break;
          }
        }
      }
      if (!blocked) return { x, z };
    }
    return { x: 0, z: 0 };
  }

  _spawnWeaponDrop(type, x, z, dropY = 6.2) {
    const def = WEAPONS[type] || WEAPONS.pistol;
    this.guns.push({
      id: `gun-${this.nextEntityId++}`,
      type: def.id,
      ammo: def.ammo,
      x: clamp(x, -HALF_W + 0.9, HALF_W - 0.9),
      y: dropY,
      z: clamp(z, -HALF_D + 0.9, HALF_D - 0.9),
      vy: -1.4,
      rotY: this.rng() * Math.PI * 2,
      grounded: false,
    });
  }

  _initRound(roster) {
    this.players.clear();
    this.guns = [];
    this.bullets = [];
    this.chunks = createBarrierChunks();
    this.events = [];
    this.roundTime = 0;
    this.phase = 'dropping';
    this.winnerId = null;
    this.winnerName = null;
    this.bonusSpawnTimer = 5.5;
    this.clackCooldown = 0;

    this._buildTowers();

    roster.forEach((p, idx) => {
      const sp = SPAWN_POINTS[idx % SPAWN_POINTS.length];
      const ringOffset = idx >= 8 ? 0.7 : 0;
      const entity = this._createPlayerEntity(p, sp, ringOffset);
      this.players.set(p.id, entity);

      const toCenterX = -entity.x;
      const toCenterZ = -entity.z;
      const len = Math.hypot(toCenterX, toCenterZ) || 1;
      const gunX = clamp(entity.x + (toCenterX / len) * 1.55, -HALF_W + 0.9, HALF_W - 0.9);
      const gunZ = clamp(entity.z + (toCenterZ / len) * 1.55, -HALF_D + 0.9, HALF_D - 0.9);

      this._spawnWeaponDrop('pistol', gunX, gunZ, 6.4);
    });

    const starterHeavies = ['rocket', 'grenade', this._pickRandomPowerWeapon()];
    starterHeavies.forEach((wType, i) => {
      const pad = INITIAL_DROP_PADS[i % INITIAL_DROP_PADS.length];
      this._spawnWeaponDrop(wType, pad.x, pad.z, 8.6 + i * 0.6);
    });

    this.events.push({ type: 'round_start' });
  }

  addPlayerMidMatch(player) {
    if (this.players.has(player.id)) return;
    const sp = SPAWN_POINTS[this.players.size % SPAWN_POINTS.length];
    const entity = this._createPlayerEntity(player, sp);
    this.players.set(player.id, entity);

    const len = Math.hypot(sp.x, sp.z) || 1;
    this._spawnWeaponDrop('pistol', sp.x - (sp.x / len) * 1.5, sp.z - (sp.z / len) * 1.5, 6.2);
  }

  removePlayer(playerId) {
    this.players.delete(playerId);
  }

  renamePlayer(playerId, name) {
    const p = this.players.get(playerId);
    if (p) p.name = name;
  }

  handleInput(playerId, input) {
    const p = this.players.get(playerId);
    if (!p || !p.alive) return;
    p.input.throttle = clamp(Number(input.throttle) || 0, -1, 1);
    p.input.turn = clamp(Number(input.turn) || 0, -1, 1);
    p.input.moveX = clamp(Number(input.moveX) || 0, -1, 1);
    p.input.moveZ = clamp(Number(input.moveZ) || 0, -1, 1);
    p.input.shoot = Boolean(input.shoot);
    p.input.jump = Boolean(input.jump);
  }

  _damageChunk(ch, chunkIdx, dmg, hitX, hitY, hitZ, color) {
    if (ch.hp <= 0) return;
    ch.hp = Math.max(0, ch.hp - dmg);
    const destroyed = ch.hp <= 0;
    this.events.push({
      type: 'wall_hit',
      chunkIdx,
      chunkId: ch.id,
      chunkType: ch.type,
      destroyed,
      x: hitX,
      y: hitY,
      z: hitZ,
      color,
    });
  }

  _damagePlayer(target, amount, attackerId, kbX = 0, kbZ = 0, kbY = 0, cause = 'weapon') {
    if (!target || !target.alive) return;
    target.hp = Math.max(0, target.hp - Math.round(amount));
    target.hitFlash = 0.24;

    if (kbX !== 0 || kbZ !== 0) {
      target.knockVx += kbX;
      target.knockVz += kbZ;
      const kbSpeed = Math.hypot(kbX, kbZ);
      if (kbSpeed > 5.5) {
        target.tumble = Math.max(target.tumble, clamp(kbSpeed * 0.055, 0.35, 0.95));
      }
    }
    if (kbY > 0) {
      target.vy = Math.max(target.vy, kbY);
      target.grounded = false;
    }

    const attacker = attackerId ? this.players.get(attackerId) : null;
    this.events.push({
      type: cause === 'tower' ? 'block_crush' : 'hit',
      targetId: target.id,
      attackerId: attackerId || null,
      damage: Math.round(amount),
      x: target.x,
      y: target.y + 0.65,
      z: target.z,
      color: attacker ? attacker.color : '#f59e0b',
    });

    if (target.hp <= 0) {
      target.alive = false;
      if (attacker && attacker.id !== target.id) {
        attacker.kills += 1;
      }

      if (target.hasGun && target.weaponType !== 'pistol' && target.ammo > 0) {
        this._spawnWeaponDrop(target.weaponType, target.x, target.z, target.y + 0.55);
      } else if (target.hasGun) {
        this._spawnWeaponDrop('pistol', target.x, target.z, target.y + 0.45);
      }

      this.events.push({
        type: 'elim',
        cause,
        targetId: target.id,
        targetName: target.name,
        targetColor: target.color,
        attackerId: attacker ? attacker.id : null,
        attackerName: attacker ? attacker.name : null,
        x: target.x,
        y: target.y + 0.55,
        z: target.z,
        vx: target.vx + target.knockVx,
        vy: Math.max(3.5, target.vy + 3.2),
        vz: target.vz + target.knockVz,
        color: attacker ? attacker.color : target.color,
      });
    }
  }

  _detachBlock(b, ivx, ivy, ivz, attackerId) {
    if (b.dynamic) {
      b.vx += ivx;
      b.vy += ivy;
      b.vz += ivz;
      b.wx += (this.rng() - 0.5) * 6;
      b.wy += (this.rng() - 0.5) * 5;
      b.wz += (this.rng() - 0.5) * 6;
      b.sleeping = false;
      b.supported = false;
      b.settleTime = 0;
      if (attackerId) b.lastAttackerId = attackerId;
      return false;
    }

    b.intact = false;
    b.dynamic = true;
    b.sleeping = false;
    b.supported = false;
    b.settleTime = 0;
    b.wobble = 0;
    b.detachTime = this.roundTime;
    b.lastAttackerId = attackerId || b.lastAttackerId;
    b.vx = ivx;
    b.vy = ivy;
    b.vz = ivz;
    b.wx = (this.rng() - 0.5) * 7.5 + ivz * 0.65;
    b.wy = (this.rng() - 0.5) * 6.0;
    b.wz = (this.rng() - 0.5) * 7.5 - ivx * 0.65;
    return true;
  }

  _evaluateTowerStability(towerId, attackerId, pushDirX = 0, pushDirZ = 0, fromBlast = false) {
    const tower = this.towers.find((t) => t.id === towerId);
    if (!tower || tower.collapsed) return;

    const storyData = [];
    for (let s = 0; s < tower.stories; s++) {
      storyData.push({ supports: [], decks: [], all: [] });
    }

    for (const bi of tower.blockIndices) {
      const b = this.blocks[bi];
      if (b.intact) {
        const sd = storyData[b.story];
        sd.all.push(b);
        if (b.role === 'support') sd.supports.push(b);
        else sd.decks.push(b);
      }
    }

    for (const bi of tower.blockIndices) {
      const b = this.blocks[bi];
      if (b.intact) b.wobble = 0;
    }

    let collapseFromStory = -1;
    let collapseIncludeSupports = true;
    let pivotY = 0;
    let fallX = 0;
    let fallZ = 0;

    for (let s = 0; s < tower.stories; s++) {
      const sd = storyData[s];
      const origSup = tower.storyOrigSupports[s] || 0;
      const origDeck = tower.storyOrigDecks[s] || 0;
      const remSup = sd.supports;
      const remDeck = sd.decks;

      const anyAbove = storyData.slice(s + 1).some((u) => u.all.length > 0);
      const anyDeckHere = remDeck.length > 0;

      if (origSup > 0 && remSup.length === 0 && (anyDeckHere || anyAbove)) {
        collapseFromStory = s;
        collapseIncludeSupports = false;
        pivotY = anyDeckHere ? remDeck[0].y - remDeck[0].hy : s * 1.3;
        fallX = pushDirX;
        fallZ = pushDirZ;
        break;
      }

      if (origDeck > 0 && remDeck.length === 0 && anyAbove) {
        collapseFromStory = s + 1;
        collapseIncludeSupports = true;
        pivotY = (s + 1) * 1.3;
        fallX = pushDirX * 0.7;
        fallZ = pushDirZ * 0.7;
        break;
      }

      if (origSup >= 2 && remSup.length > 0 && remSup.length < origSup && (anyDeckHere || anyAbove)) {
        let avgX = 0;
        let avgZ = 0;
        for (const sup of remSup) {
          avgX += sup.x;
          avgZ += sup.z;
        }
        avgX /= remSup.length;
        avgZ /= remSup.length;

        const offX = tower.x - avgX;
        const offZ = tower.z - avgZ;
        const offDist = Math.hypot(offX, offZ);

        if (
          (remSup.length === 1 && offDist > 0.24) ||
          (remSup.length === 2 && origSup >= 3 && offDist > 0.26)
        ) {
          collapseFromStory = s;
          collapseIncludeSupports = true;
          pivotY = Math.max(0, remSup[0].y - remSup[0].hy);
          if (fromBlast && Math.hypot(pushDirX, pushDirZ) > 0.25) {
            fallX = pushDirX;
            fallZ = pushDirZ;
          } else {
            fallX = offX / offDist + pushDirX * 0.25;
            fallZ = offZ / offDist + pushDirZ * 0.25;
          }
          break;
        } else {
          const sway = remSup.length === 2 ? 1.0 : 0.58;
          for (let us = s; us < tower.stories; us++) {
            const heightBoost = 1 + (us - s) * 0.22;
            for (const ub of storyData[us].all) {
              ub.wobble = Math.max(ub.wobble, clamp(sway * heightBoost, 0.4, 1.35));
            }
          }
        }
      }
    }

    if (collapseFromStory >= 0) {
      let detachedCount = 0;
      const fMag = Math.hypot(fallX, fallZ);
      const isDirectional = fMag > 0.35;
      const nfx = isDirectional ? fallX / fMag : 0;
      const nfz = isDirectional ? fallZ / fMag : 0;

      for (let s = collapseFromStory; s < tower.stories; s++) {
        for (const b of storyData[s].all) {
          if (s === collapseFromStory && !collapseIncludeSupports && b.role === 'support') continue;

          const heightAbove = Math.max(0.25, b.y - pivotY);
          const throwSpeed = isDirectional
            ? 1.35 + heightAbove * 1.12
            : 0.8 + heightAbove * 0.28;
          const jitterX = (this.rng() - 0.5) * 1.6;
          const jitterZ = (this.rng() - 0.5) * 1.6;

          const ivx = (isDirectional ? nfx * throwSpeed : 0) + jitterX;
          const ivz = (isDirectional ? nfz * throwSpeed : 0) + jitterZ;
          const ivy = 0.6 + Math.min(2.6, heightAbove * 0.25) + this.rng() * 0.6;

          this._detachBlock(b, ivx, ivy, ivz, attackerId);
          if (isDirectional) {
            const tipSpin = 1.8 + heightAbove * 0.55;
            b.wx = nfz * tipSpin + (this.rng() - 0.5) * 2.5;
            b.wz = -nfx * tipSpin + (this.rng() - 0.5) * 2.5;
          }
          detachedCount += 1;
        }
      }

      if (collapseFromStory <= 1) {
        tower.collapsed = true;
      }

      if (detachedCount > 0) {
        this.events.push({
          type: 'tower_collapse',
          towerId: tower.id,
          towerName: tower.name,
          x: tower.x,
          y: Math.max(1.2, pivotY + 2.2),
          z: tower.z,
          count: detachedCount,
          attackerId: attackerId || null,
        });
      }
    }
  }

  _hitBlock(b, damage, impX, impY, impZ, attackerId) {
    b.hp = Math.max(0, b.hp - damage);
    const dirLen = Math.hypot(impX, impZ) || 1;

    if (b.intact) {
      if (b.hp <= 0 || Math.hypot(impX, impY, impZ) >= 9.0) {
        this._detachBlock(b, impX, Math.max(0.8, impY), impZ, attackerId);
        this.events.push({ type: 'block_break', x: b.x, y: b.y, z: b.z, theme: b.theme });
        this._evaluateTowerStability(b.towerId, attackerId, impX / dirLen, impZ / dirLen);
      } else {
        b.wobble = Math.max(b.wobble, 0.55);
        this.events.push({ type: 'block_hit', x: b.x, y: b.y, z: b.z, theme: b.theme });
      }
    } else {
      this._detachBlock(b, impX * 0.85, Math.max(1.2, impY), impZ * 0.85, attackerId);
      this.events.push({ type: 'block_hit', x: b.x, y: b.y, z: b.z, theme: b.theme });
    }
  }

  _explode(x, y, z, radius, maxDamage, maxKnockback, blockImpulse, attackerId, kind = 'explosion', color = '#ff6b35') {
    this.events.push({
      type: 'explosion',
      kind,
      x,
      y: Math.max(0.15, y),
      z,
      radius,
      color,
    });

    // Damage & shatter cover barrier chunks in blast radius
    for (let ci = 0; ci < this.chunks.length; ci++) {
      const ch = this.chunks[ci];
      if (ch.hp <= 0) continue;
      const dist = Math.hypot(ch.x - x, ch.z - z);
      if (dist <= radius + 0.5) {
        const dmg = Math.round(90 * clamp(1 - dist / (radius + 0.7), 0.35, 1.0));
        this._damageChunk(ch, ci, dmg, ch.x, ch.y + ch.height * 0.5, ch.z, color);
      }
    }

    // Damage & launch players in splash radius
    for (const p of this.players.values()) {
      if (!p.alive) continue;
      const dx = p.x - x;
      const dy = p.y + 0.5 - y;
      const dz = p.z - z;
      const dist = Math.hypot(dx, dy * 0.65, dz);
      if (dist <= radius + PLAYER_RADIUS) {
        const falloff = clamp(1 - dist / (radius + PLAYER_RADIUS + 0.35), 0.2, 1.0);
        const selfMult = p.id === attackerId ? 0.55 : 1.0;
        const dmg = maxDamage * falloff * selfMult;
        const xzLen = Math.hypot(dx, dz) || 1;
        const kb = maxKnockback * falloff;
        const kbX = (dx / xzLen) * kb;
        const kbZ = (dz / xzLen) * kb;
        const kbY = 3.2 + falloff * 5.2;
        this._damagePlayer(p, dmg, attackerId, kbX, kbZ, kbY, 'explosion');
      }
    }

    // Blast wooden building blocks and topple towers!
    const affectedTowers = new Map();
    const blockRadius = radius + 0.85;

    for (const b of this.blocks) {
      const dx = b.x - x;
      const dy = b.y - y;
      const dz = b.z - z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > blockRadius) continue;

      const falloff = clamp(1 - dist / (blockRadius + 0.3), 0.18, 1.0);
      const xzLen = Math.hypot(dx, dz) || 1;
      const push = blockImpulse * falloff;
      const ivx = (dx / xzLen) * push + (this.rng() - 0.5) * 1.8;
      const ivz = (dz / xzLen) * push + (this.rng() - 0.5) * 1.8;
      const ivy = (2.0 + falloff * 5.8) + Math.max(0, dy) * 1.2;

      const wasIntact = b.intact;
      if (wasIntact) {
        b.hp = 0;
        this._detachBlock(b, ivx, ivy, ivz, attackerId);
        const rec = affectedTowers.get(b.towerId) || { dx: dx / xzLen, dz: dz / xzLen, count: 0 };
        rec.count += 1;
        affectedTowers.set(b.towerId, rec);
      } else {
        this._detachBlock(b, ivx * 0.9, ivy * 0.9, ivz * 0.9, attackerId);
      }
    }

    for (const [towerId, info] of affectedTowers.entries()) {
      const tower = this.towers.find((t) => t.id === towerId);
      const wasCollapsed = tower ? tower.collapsed : true;
      const beforeEvents = this.events.length;
      this._evaluateTowerStability(towerId, attackerId, info.dx, info.dz, true);
      const emittedCollapse = this.events.slice(beforeEvents).some((e) => e.type === 'tower_collapse');
      if (tower && !wasCollapsed && !emittedCollapse && info.count >= 4) {
        tower.collapsed = true;
        this.events.push({
          type: 'tower_collapse',
          towerId: tower.id,
          towerName: tower.name,
          x: tower.x,
          y: 2.2,
          z: tower.z,
          count: info.count,
          attackerId: attackerId || null,
        });
      }
    }
  }

  _fireRailgun(p, fwdX, fwdZ, muzzleX, muzzleY, muzzleZ, pitch) {
    const def = WEAPONS.railgun;
    const maxRange = def.range;
    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);
    let endX = muzzleX + fwdX * cosP * maxRange;
    let endY = muzzleY + sinP * maxRange;
    let endZ = muzzleZ + fwdZ * cosP * maxRange;

    const step = 0.25;
    const hitPlayers = new Set();
    const hitBlocks = new Set();

    for (let d = 0.2; d <= maxRange; d += step) {
      const rx = muzzleX + fwdX * cosP * d;
      const ry = muzzleY + sinP * d;
      const rz = muzzleZ + fwdZ * cosP * d;
      if (Math.abs(rx) > HALF_W || Math.abs(rz) > HALF_D || ry > 12) {
        endX = rx;
        endY = ry;
        endZ = rz;
        break;
      }

      let stoppedByWall = false;
      for (let ci = 0; ci < this.chunks.length; ci++) {
        const ch = this.chunks[ci];
        if (ch.hp <= 0) continue;
        if (ry >= ch.y && ry <= ch.y + ch.height && pointInObstacleXZ(rx, rz, 0.12, ch)) {
          this._damageChunk(ch, ci, def.chunkDmg || 100, rx, ry, rz, def.color);
          if (ch.hp > 0) {
            endX = rx;
            endY = ry;
            endZ = rz;
            stoppedByWall = true;
            break;
          }
        }
      }
      if (stoppedByWall) break;

      for (const b of this.blocks) {
        if (hitBlocks.has(b.idx)) continue;
        if (pointInBlock(rx, ry, rz, 0.22, b)) {
          hitBlocks.add(b.idx);
          this._hitBlock(b, def.blockDmg, fwdX * def.blockImpulse, 2.6, fwdZ * def.blockImpulse, p.id);
        }
      }

      for (const other of this.players.values()) {
        if (!other.alive || other.id === p.id || hitPlayers.has(other.id)) continue;
        const distXZ = Math.hypot(rx - other.x, rz - other.z);
        if (distXZ <= PLAYER_RADIUS + 0.26 && ry >= other.y - 0.1 && ry <= other.y + PLAYER_HEIGHT + 0.1) {
          hitPlayers.add(other.id);
          this._damagePlayer(other, def.damage, p.id, fwdX * def.knockback, fwdZ * def.knockback, 2.8, 'weapon');
        }
      }
    }

    this.events.push({
      type: 'rail_beam',
      playerId: p.id,
      x1: muzzleX,
      y1: muzzleY,
      z1: muzzleZ,
      x2: endX,
      y2: endY,
      z2: endZ,
      color: def.color,
    });
  }

  _fireWeapon(p) {
    const def = WEAPONS[p.weaponType] || WEAPONS.pistol;
    p.shootCooldown = def.cooldown;

    const fwdX = Math.sin(p.yaw);
    const fwdZ = Math.cos(p.yaw);

    // Authoritative gun recoil pitch climb (shots climb upward during rapid fire!)
    const shotPitch = p.recoilPitch;
    const cosP = Math.cos(shotPitch);
    const sinP = Math.sin(shotPitch);

    const muzzleX = p.x + fwdX * (0.62 * cosP);
    const muzzleY = p.y + MUZZLE_HEIGHT + sinP * 0.32;
    const muzzleZ = p.z + fwdZ * (0.62 * cosP);

    // Apply backward recoil impulse & barrel climb kick
    const recoilMag = def.recoil || 2.5;
    p.recoilKick = 1.0;
    p.recoilPitch = Math.min(MAX_RECOIL_PITCH, p.recoilPitch + (def.pitchKick || 0.22));
    p.knockVx -= fwdX * recoilMag;
    p.knockVz -= fwdZ * recoilMag;

    if (def.id === 'railgun') {
      this._fireRailgun(p, fwdX, fwdZ, muzzleX, muzzleY, muzzleZ, shotPitch);
    } else if (def.id === 'shotgun') {
      const count = def.pellets || 5;
      for (let i = 0; i < count; i++) {
        const frac = count > 1 ? i / (count - 1) - 0.5 : 0;
        const angle = p.yaw + frac * def.spread + (this.rng() - 0.5) * 0.04;
        const sx = Math.sin(angle);
        const sz = Math.cos(angle);
        const spd = def.speed * (0.92 + this.rng() * 0.16);
        this.bullets.push({
          id: `b-${this.nextEntityId++}`,
          kind: 'pellet',
          weaponId: def.id,
          ownerId: p.id,
          color: def.color,
          x: muzzleX,
          y: muzzleY,
          z: muzzleZ,
          vx: sx * cosP * spd,
          vy: sinP * spd + (this.rng() - 0.5) * 0.5,
          vz: sz * cosP * spd,
          life: def.rangeLife,
          damage: def.damage,
          chunkDmg: def.chunkDmg,
          knockback: def.knockback,
          blockDmg: def.blockDmg,
          blockImpulse: def.blockImpulse,
          radius: 0.14,
        });
      }
    } else if (def.id === 'rocket') {
      this.bullets.push({
        id: `b-${this.nextEntityId++}`,
        kind: 'rocket',
        weaponId: def.id,
        ownerId: p.id,
        color: def.color,
        x: muzzleX,
        y: muzzleY + 0.08,
        z: muzzleZ,
        vx: fwdX * cosP * def.speed,
        vy: sinP * def.speed * 0.5,
        vz: fwdZ * cosP * def.speed,
        dirX: fwdX * cosP,
        dirZ: fwdZ * cosP,
        accel: def.accel,
        life: def.rangeLife,
        damage: def.damage,
        splashRadius: def.splashRadius,
        knockback: def.knockback,
        blockImpulse: def.blockImpulse,
        radius: 0.22,
      });
    } else if (def.id === 'grenade' || def.id === 'cluster') {
      this.bullets.push({
        id: `b-${this.nextEntityId++}`,
        kind: def.id,
        weaponId: def.id,
        ownerId: p.id,
        color: def.color,
        x: muzzleX,
        y: muzzleY + 0.12,
        z: muzzleZ,
        vx: fwdX * def.speed + p.vx * 0.25,
        vy: def.loftVy + sinP * 3.0,
        vz: fwdZ * def.speed + p.vz * 0.25,
        gravity: def.gravity,
        life: def.fuse,
        bouncesLeft: def.bounces || 0,
        damage: def.damage,
        splashRadius: def.splashRadius,
        knockback: def.knockback,
        blockImpulse: def.blockImpulse,
        radius: 0.2,
      });
    } else if (def.id === 'shockwave') {
      this.bullets.push({
        id: `b-${this.nextEntityId++}`,
        kind: 'shockwave',
        weaponId: def.id,
        ownerId: p.id,
        color: def.color,
        x: muzzleX + fwdX * 0.25,
        y: muzzleY,
        z: muzzleZ + fwdZ * 0.25,
        vx: fwdX * def.speed,
        vy: 0,
        vz: fwdZ * def.speed,
        life: def.rangeLife,
        maxLife: def.rangeLife,
        damage: def.damage,
        chunkDmg: def.chunkDmg,
        waveRadius: def.waveRadius,
        knockback: def.knockback,
        blockImpulse: def.blockImpulse,
        hitIds: new Set(),
        hitBlocks: new Set(),
        hitChunks: new Set(),
        radius: 0.55,
      });
    } else {
      const spread = def.spread ? (this.rng() - 0.5) * def.spread : 0;
      const angle = p.yaw + spread;
      const sx = Math.sin(angle);
      const sz = Math.cos(angle);
      this.bullets.push({
        id: `b-${this.nextEntityId++}`,
        kind: def.id === 'rapid' ? 'rapid' : 'bullet',
        weaponId: def.id,
        ownerId: p.id,
        color: def.id === 'pistol' ? p.color : def.color,
        x: muzzleX,
        y: muzzleY,
        z: muzzleZ,
        vx: sx * cosP * def.speed,
        vy: sinP * def.speed,
        vz: sz * cosP * def.speed,
        life: def.rangeLife,
        damage: def.damage,
        chunkDmg: def.chunkDmg,
        knockback: def.knockback,
        blockDmg: def.blockDmg,
        blockImpulse: def.blockImpulse,
        radius: 0.15,
      });
    }

    this.events.push({
      type: 'shoot',
      weaponId: def.id,
      playerId: p.id,
      recoil: recoilMag,
      pitch: Number(shotPitch.toFixed(3)),
      x: muzzleX,
      y: muzzleY,
      z: muzzleZ,
      yaw: p.yaw,
      color: def.id === 'pistol' ? p.color : def.color,
    });

    if (p.ammo > 0) {
      p.ammo -= 1;
      if (p.ammo <= 0) {
        p.weaponType = 'pistol';
        p.ammo = -1;
      }
    }
  }

  _updateBotInput(bot, dt) {
    bot.botState.decisionTimer -= dt;
    if (bot.botState.decisionTimer <= 0) {
      bot.botState.decisionTimer = 0.5 + this.rng() * 0.75;
      if (this.rng() < 0.4) bot.botState.strafeDir *= -1;
      bot.botState.preferTowerShot = this.rng() < 0.55;
    }

    let targetX = 0;
    let targetZ = 0;
    let hasTarget = false;
    let wantShoot = false;
    let wantJump = false;

    let bestGun = null;
    let bestGunScore = Infinity;
    const currentTier = bot.hasGun ? (WEAPONS[bot.weaponType]?.tier || 1) : 0;

    for (const g of this.guns) {
      if (!g.grounded && g.y > 2.2) continue;
      const gTier = WEAPONS[g.type]?.tier || 1;
      if (bot.hasGun && gTier <= currentTier) continue;
      const d = Math.hypot(g.x - bot.x, g.z - bot.z);
      const maxSearch = bot.hasGun ? 7.2 : 99;
      if (d < maxSearch) {
        const score = d - gTier * 1.4;
        if (score < bestGunScore) {
          bestGunScore = score;
          bestGun = g;
        }
      }
    }

    let enemy = null;
    let enemyDist = Infinity;
    for (const other of this.players.values()) {
      if (other.id === bot.id || !other.alive) continue;
      const d = Math.hypot(other.x - bot.x, other.z - bot.z);
      if (d < enemyDist) {
        enemyDist = d;
        enemy = other;
      }
    }

    if (bestGun && (!bot.hasGun || enemyDist > 3.2)) {
      targetX = bestGun.x;
      targetZ = bestGun.z;
      hasTarget = true;
    } else if (enemy) {
      let towerTarget = null;
      if (bot.hasGun && bot.botState.preferTowerShot) {
        for (const t of this.towers) {
          if (t.collapsed) continue;
          const enemyToTower = Math.hypot(enemy.x - t.x, enemy.z - t.z);
          const botToTower = Math.hypot(bot.x - t.x, bot.z - t.z);
          if (enemyToTower < 3.4 && botToTower > 2.6 && botToTower < 13.5) {
            towerTarget = t;
            break;
          }
        }
      }

      targetX = towerTarget ? towerTarget.x : enemy.x;
      targetZ = towerTarget ? towerTarget.z : enemy.z;
      hasTarget = true;

      const desiredYaw = Math.atan2(targetX - bot.x, targetZ - bot.z);
      const diff = normalizeAngle(desiredYaw - bot.yaw);
      const fireRange = bot.weaponType === 'shotgun' ? 6.8 : bot.weaponType === 'shockwave' ? 9.5 : 15.5;
      const minSafeDist = bot.weaponType === 'rocket' || bot.weaponType === 'cluster' ? 2.6 : 0;
      const distToAim = Math.hypot(targetX - bot.x, targetZ - bot.z);

      if (Math.abs(diff) < 0.25 && bot.hasGun && distToAim < fireRange && distToAim > minSafeDist) {
        wantShoot = true;
      }
    }

    for (const b of this.bullets) {
      if (b.ownerId === bot.id) continue;
      const d = Math.hypot(b.x - bot.x, b.z - bot.z);
      if (d < 2.6 && bot.grounded) {
        wantJump = true;
        break;
      }
    }

    if (!hasTarget) {
      bot.input = { throttle: 0.2, turn: 0.45, moveX: 0, moveZ: 0, shoot: false, jump: false };
      return;
    }

    const desiredYaw = Math.atan2(targetX - bot.x, targetZ - bot.z);
    const angleDiff = normalizeAngle(desiredYaw - bot.yaw);
    const turn = clamp(-angleDiff * 2.5, -1, 1);

    const distToTarget = Math.hypot(targetX - bot.x, targetZ - bot.z);
    let throttle = 0;
    if (!bot.hasGun || bestGun) {
      throttle = Math.abs(angleDiff) < 1.15 ? 1.0 : 0.3;
    } else if (distToTarget > 5.8) {
      throttle = 0.92;
    } else if (distToTarget < 2.8) {
      throttle = -0.65;
    } else {
      throttle = 0.35 * bot.botState.strafeDir;
    }

    if (bot.grounded && Math.abs(throttle) > 0.5 && Math.hypot(bot.vx, bot.vz) < 1.2 && this.rng() < 0.14) {
      wantJump = true;
    } else if (bot.grounded && this.rng() < 0.012) {
      wantJump = true;
    }

    bot.input = { throttle, turn, moveX: 0, moveZ: 0, shoot: wantShoot, jump: wantJump };
  }

  _updateBlocks(dt) {
    if (this.clackCooldown > 0) this.clackCooldown = Math.max(0, this.clackCooldown - dt);

    const activeBlocks = [];
    for (const b of this.blocks) {
      if (b.hitCooldowns.size > 0) {
        for (const [pid, t] of b.hitCooldowns.entries()) {
          if (t - dt <= 0) b.hitCooldowns.delete(pid);
          else b.hitCooldowns.set(pid, t - dt);
        }
      }

      if (!b.dynamic || b.sleeping) continue;
      activeBlocks.push(b);

      b.vy -= 18.8 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;

      b.rx += b.wx * dt;
      b.ry += b.wy * dt;
      b.rz += b.wz * dt;

      const margin = 0.52;
      if (b.x < -HALF_W + margin) {
        b.x = -HALF_W + margin;
        b.vx = Math.abs(b.vx) * 0.45;
      } else if (b.x > HALF_W - margin) {
        b.x = HALF_W - margin;
        b.vx = -Math.abs(b.vx) * 0.45;
      }
      if (b.z < -HALF_D + margin) {
        b.z = -HALF_D + margin;
        b.vz = Math.abs(b.vz) * 0.45;
      } else if (b.z > HALF_D - margin) {
        b.z = HALF_D - margin;
        b.vz = -Math.abs(b.vz) * 0.45;
      }

      for (const ch of this.chunks) {
        if (ch.hp <= 0) continue;
        if (b.y < ch.y + ch.height + 0.15) {
          const push = collideObstacleXZ(b.x, b.z, 0.36, ch);
          if (push) {
            b.x += push.dx;
            b.z += push.dz;
            if (Math.abs(push.dx) > Math.abs(push.dz)) b.vx *= -0.45;
            else b.vz *= -0.45;
          }
        }
      }

      const minHalf = Math.min(b.hx, b.hy, b.hz);
      let floorY;
      if (b.isTall) {
        const upright = Math.abs(Math.cos(b.rx) * Math.cos(b.rz));
        floorY = minHalf + upright * (b.hy - minHalf);
      } else {
        const tilt = Math.min(1, Math.abs(Math.sin(b.rx)) + Math.abs(Math.sin(b.rz)));
        floorY = b.hy + tilt * Math.min(0.24, Math.max(b.hx, b.hz) * 0.22);
      }

      b.supported = false;
      if (b.y <= floorY) {
        const impactVy = Math.abs(b.vy);
        b.y = floorY;
        b.supported = true;
        if (impactVy > 2.3 && this.clackCooldown <= 0) {
          this.clackCooldown = 0.055;
          this.events.push({
            type: 'block_clack',
            x: b.x,
            y: 0.2,
            z: b.z,
            intensity: clamp(impactVy / 9, 0.3, 1.0),
          });
        }
        b.vy = impactVy > 1.4 ? impactVy * 0.24 : 0;
      }

      const speed = Math.hypot(b.vx, b.vy, b.vz);
      const isLethalMoving = speed > 2.2 || (b.vy < -1.5 && b.y > 0.4);
      if (isLethalMoving) {
        const hitRad = clamp(Math.max(b.hx, b.hz, b.hy * 0.6), 0.34, 0.92);
        const hitHalfY = clamp(Math.max(b.hy, 0.25), 0.25, 0.65);

        for (const p of this.players.values()) {
          if (!p.alive) continue;
          if (b.hitCooldowns.has(p.id)) continue;
          if (b.lastAttackerId === p.id && this.roundTime - b.detachTime < 0.28) continue;

          const distXZ = Math.hypot(b.x - p.x, b.z - p.z);
          if (distXZ <= PLAYER_RADIUS + hitRad && b.y + hitHalfY >= p.y && b.y - hitHalfY <= p.y + PLAYER_HEIGHT + 0.15) {
            const fromAbove = b.y > p.y + 0.58 && b.vy < -0.6;
            const massBonus = b.mass * 12;
            const dmg = clamp(28 + speed * 7.5 + massBonus + (fromAbove ? 30 : 0), 38, 100);
            const xzLen = Math.hypot(b.vx, b.vz);
            const dirX = xzLen > 0.4 ? b.vx / xzLen : (p.x - b.x) / (distXZ || 1);
            const dirZ = xzLen > 0.4 ? b.vz / xzLen : (p.z - b.z) / (distXZ || 1);
            const kb = clamp(4.0 + speed * 0.9, 4.5, 13.0);

            b.hitCooldowns.set(p.id, 0.42);
            b.vx *= 0.5;
            b.vz *= 0.5;
            b.vy = Math.max(b.vy * 0.3, 1.5);

            this._damagePlayer(p, dmg, b.lastAttackerId, dirX * kb, dirZ * kb, 3.0, 'tower');
          }
        }
      }
    }

    // Rubble pile stacking & horizontal separation
    const dynamicAll = this.blocks.filter((b) => b.dynamic);
    for (let i = 0; i < activeBlocks.length; i++) {
      const a = activeBlocks[i];
      const aRad = clamp(Math.max(a.hx, a.hz) * 0.72, 0.28, 0.78);
      const aThick = Math.min(a.hx, a.hy, a.hz) * 2;
      for (let j = 0; j < dynamicAll.length; j++) {
        const b = dynamicAll[j];
        if (a.idx === b.idx) continue;
        const bRad = clamp(Math.max(b.hx, b.hz) * 0.72, 0.28, 0.78);
        const minSep = aRad + bRad;
        const dx = a.x - b.x;
        const dz = a.z - b.z;
        const distSq = dx * dx + dz * dz;
        if (distSq > minSep * minSep) continue;
        const bThick = Math.min(b.hx, b.hy, b.hz) * 2;
        const stackH = (aThick + bThick) * 0.48;
        const dy = a.y - b.y;
        if (Math.abs(dy) >= stackH) continue;

        if (dy > 0.04 && a.vy <= 0.6) {
          a.y = b.y + stackH;
          a.supported = true;
          a.vy = a.vy < -1.6 ? -a.vy * 0.16 : 0;
        } else {
          const dist = Math.sqrt(distSq) || 0.01;
          const overlap = (minSep - dist) * 0.24;
          const nx = dx / dist;
          const nz = dz / dist;
          a.x = clamp(a.x + nx * overlap, -HALF_W + 0.5, HALF_W - 0.5);
          a.z = clamp(a.z + nz * overlap, -HALF_D + 0.5, HALF_D - 0.5);
          if (!b.sleeping) {
            b.x = clamp(b.x - nx * overlap, -HALF_W + 0.5, HALF_W - 0.5);
            b.z = clamp(b.z - nz * overlap, -HALF_D + 0.5, HALF_D - 0.5);
          }
        }
      }
    }

    // Apply friction, natural flat/side settling, and sleep to every supported block
    for (let i = 0; i < activeBlocks.length; i++) {
      const b = activeBlocks[i];
      if (b.supported) {
        const linFric = Math.max(0, 1 - dt * 6.8);
        const angFric = Math.max(0, 1 - dt * 10.5);
        b.vx *= linFric;
        b.vz *= linFric;
        b.wx *= angFric;
        b.wy *= angFric;
        b.wz *= angFric;

        const targetRx = b.isTall
          ? Math.round((b.rx - Math.PI * 0.5) / Math.PI) * Math.PI + Math.PI * 0.5
          : Math.round(b.rx / Math.PI) * Math.PI;
        const targetRz = Math.round(b.rz / Math.PI) * Math.PI;
        const alignBlend = Math.min(1, dt * 11.0);
        b.rx += (targetRx - b.rx) * alignBlend;
        b.rz += (targetRz - b.rz) * alignBlend;

        const speed = Math.hypot(b.vx, b.vy, b.vz);
        const angSpeed = Math.hypot(b.wx, b.wy, b.wz);
        const rotErr = Math.abs(targetRx - b.rx) + Math.abs(targetRz - b.rz);

        if (speed < 0.45 && angSpeed < 0.75) {
          b.settleTime += dt;
        } else {
          b.settleTime = 0;
        }

        if ((speed < 0.22 && angSpeed < 0.35 && rotErr < 0.08) || b.settleTime >= 0.35) {
          b.rx = targetRx;
          b.rz = targetRz;
          b.vx = 0;
          b.vy = 0;
          b.vz = 0;
          b.wx = 0;
          b.wy = 0;
          b.wz = 0;
          b.sleeping = true;
        }
      } else {
        const airLin = Math.max(0, 1 - dt * 0.3);
        const airAng = Math.max(0, 1 - dt * 0.85);
        b.vx *= airLin;
        b.vz *= airLin;
        b.wx *= airAng;
        b.wy *= airAng;
        b.wz *= airAng;
        b.settleTime = 0;
      }
    }
  }

  _updateBullets(dt) {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];

      if (b.kind === 'rocket' && b.accel) {
        b.vx += b.dirX * b.accel * dt;
        b.vz += b.dirZ * b.accel * dt;
      }

      if (b.gravity) {
        b.vy -= b.gravity * dt;
      }

      b.x += b.vx * dt;
      b.y += (b.vy || 0) * dt;
      b.z += b.vz * dt;
      b.life -= dt;

      if (b.kind === 'shockwave') {
        const progress = 1 - Math.max(0, b.life / b.maxLife);
        const curRadius = 0.6 + progress * (b.waveRadius - 0.6);
        const spd = Math.hypot(b.vx, b.vz) || 1;
        const dxN = b.vx / spd;
        const dzN = b.vz / spd;

        for (let ci = 0; ci < this.chunks.length; ci++) {
          const ch = this.chunks[ci];
          if (ch.hp <= 0 || b.hitChunks.has(ci)) continue;
          if (Math.hypot(ch.x - b.x, ch.z - b.z) <= curRadius + 0.5) {
            b.hitChunks.add(ci);
            this._damageChunk(ch, ci, b.chunkDmg || 60, ch.x, ch.y + ch.height * 0.5, ch.z, b.color);
          }
        }

        for (const p of this.players.values()) {
          if (!p.alive || p.id === b.ownerId || b.hitIds.has(p.id)) continue;
          const distXZ = Math.hypot(p.x - b.x, p.z - b.z);
          if (distXZ <= curRadius + PLAYER_RADIUS && Math.abs(b.y - (p.y + 0.55)) < 1.15) {
            b.hitIds.add(p.id);
            this._damagePlayer(p, b.damage, b.ownerId, dxN * b.knockback, dzN * b.knockback, 5.6, 'weapon');
          }
        }

        const affectedTowers = new Set();
        for (const blk of this.blocks) {
          if (b.hitBlocks.has(blk.idx)) continue;
          const distXZ = Math.hypot(blk.x - b.x, blk.z - b.z);
          if (distXZ <= curRadius + 0.65 && blk.y <= b.y + 1.1) {
            b.hitBlocks.add(blk.idx);
            const wasIntact = blk.intact;
            blk.hp = 0;
            this._detachBlock(
              blk,
              dxN * b.blockImpulse + (this.rng() - 0.5) * 2.5,
              2.8 + this.rng() * 2.5,
              dzN * b.blockImpulse + (this.rng() - 0.5) * 2.5,
              b.ownerId
            );
            if (wasIntact) affectedTowers.add(blk.towerId);
          }
        }
        for (const tid of affectedTowers) {
          this._evaluateTowerStability(tid, b.ownerId, dxN, dzN, true);
        }

        if (b.life <= 0 || Math.abs(b.x) > HALF_W + 0.5 || Math.abs(b.z) > HALF_D + 0.5) {
          this.bullets.splice(i, 1);
        }
        continue;
      }

      if (b.gravity && b.y <= 0.16) {
        b.y = 0.16;
        if (b.kind === 'cluster') {
          this._detonateCluster(b);
          this.bullets.splice(i, 1);
          continue;
        } else if (b.bouncesLeft > 0) {
          b.bouncesLeft -= 1;
          b.vy = Math.abs(b.vy) * 0.52;
          b.vx *= 0.72;
          b.vz *= 0.72;
          this.events.push({ type: 'grenade_bounce', x: b.x, y: 0.16, z: b.z });
        } else {
          b.vy = 0;
          b.vx *= 0.6;
          b.vz *= 0.6;
        }
      }

      if (b.life <= 0) {
        if (b.kind === 'grenade' || b.kind === 'bomblet') {
          this._explode(
            b.x, b.y, b.z, b.splashRadius, b.damage, b.knockback, b.blockImpulse, b.ownerId,
            b.kind === 'bomblet' ? 'mini_explosion' : 'grenade', b.color
          );
        } else if (b.kind === 'cluster') {
          this._detonateCluster(b);
        } else if (b.kind === 'rocket') {
          this._explode(b.x, b.y, b.z, b.splashRadius, b.damage, b.knockback, b.blockImpulse, b.ownerId, 'rocket', b.color);
        }
        this.bullets.splice(i, 1);
        continue;
      }

      if (Math.abs(b.x) > HALF_W + 0.25 || Math.abs(b.z) > HALF_D + 0.25 || b.y > 14) {
        if (b.kind === 'grenade' || b.kind === 'bomblet') {
          if (Math.abs(b.x) > HALF_W - 0.2) {
            b.x = clamp(b.x, -HALF_W + 0.2, HALF_W - 0.2);
            b.vx *= -0.6;
          }
          if (Math.abs(b.z) > HALF_D - 0.2) {
            b.z = clamp(b.z, -HALF_D + 0.2, HALF_D - 0.2);
            b.vz *= -0.6;
          }
        } else if (b.kind === 'rocket') {
          this._explode(b.x, b.y, b.z, b.splashRadius, b.damage, b.knockback, b.blockImpulse, b.ownerId, 'rocket', b.color);
          this.bullets.splice(i, 1);
        } else {
          this.bullets.splice(i, 1);
        }
        continue;
      }

      // Destructible barrier chunk collision
      let hitWall = false;
      for (let ci = 0; ci < this.chunks.length; ci++) {
        const ch = this.chunks[ci];
        if (ch.hp <= 0) continue;
        if (b.y >= ch.y - b.radius && b.y <= ch.y + ch.height + b.radius && pointInObstacleXZ(b.x, b.z, b.radius, ch)) {
          if (b.kind === 'grenade' || b.kind === 'bomblet') {
            const push = collideObstacleXZ(b.x, b.z, b.radius, ch);
            if (push) {
              b.x += push.dx;
              b.z += push.dz;
              if (Math.abs(push.dx) > Math.abs(push.dz)) b.vx *= -0.6;
              else b.vz *= -0.6;
              this.events.push({ type: 'grenade_bounce', x: b.x, y: b.y, z: b.z });
            }
          } else if (b.kind === 'rocket') {
            this._explode(b.x, b.y, b.z, b.splashRadius, b.damage, b.knockback, b.blockImpulse, b.ownerId, 'rocket', b.color);
            hitWall = true;
          } else if (b.kind === 'cluster') {
            this._detonateCluster(b);
            hitWall = true;
          } else {
            this._damageChunk(ch, ci, b.chunkDmg || 25, b.x, b.y, b.z, b.color);
            hitWall = true;
          }
          break;
        }
      }
      if (hitWall) {
        this.bullets.splice(i, 1);
        continue;
      }

      // Towering wooden block building collision
      let hitBlock = false;
      for (const blk of this.blocks) {
        if (!pointInBlock(b.x, b.y, b.z, b.radius + 0.04, blk)) continue;
        if (b.kind === 'rocket') {
          this._explode(b.x, b.y, b.z, b.splashRadius, b.damage, b.knockback, b.blockImpulse, b.ownerId, 'rocket', b.color);
          hitBlock = true;
        } else if (b.kind === 'cluster') {
          this._detonateCluster(b);
          hitBlock = true;
        } else if (b.kind === 'grenade' || b.kind === 'bomblet') {
          b.vx *= -0.45;
          b.vz *= -0.45;
          b.vy = Math.max(b.vy, 1.5);
          this.events.push({ type: 'grenade_bounce', x: b.x, y: b.y, z: b.z });
        } else {
          const bLen = Math.hypot(b.vx, b.vz) || 1;
          this._hitBlock(
            blk,
            b.blockDmg || 45,
            (b.vx / bLen) * (b.blockImpulse || 5.5),
            1.6,
            (b.vz / bLen) * (b.blockImpulse || 5.5),
            b.ownerId
          );
          hitBlock = true;
        }
        break;
      }
      if (hitBlock) {
        this.bullets.splice(i, 1);
        continue;
      }

      // Player collision
      let hitPlayer = false;
      for (const p of this.players.values()) {
        if (!p.alive || p.id === b.ownerId) continue;
        const distXZ = Math.hypot(b.x - p.x, b.z - p.z);
        if (distXZ <= PLAYER_RADIUS + b.radius && b.y >= p.y - 0.05 && b.y <= p.y + PLAYER_HEIGHT + 0.1) {
          if (b.kind === 'rocket') {
            this._explode(b.x, b.y, b.z, b.splashRadius, b.damage, b.knockback, b.blockImpulse, b.ownerId, 'rocket', b.color);
          } else if (b.kind === 'grenade' || b.kind === 'bomblet') {
            this._explode(
              b.x, b.y, b.z, b.splashRadius, b.damage, b.knockback, b.blockImpulse, b.ownerId,
              b.kind === 'bomblet' ? 'mini_explosion' : 'grenade', b.color
            );
          } else if (b.kind === 'cluster') {
            this._detonateCluster(b);
          } else {
            const bLen = Math.hypot(b.vx, b.vz) || 1;
            const kb = b.knockback || 2.5;
            this._damagePlayer(
              p,
              b.damage,
              b.ownerId,
              (b.vx / bLen) * kb,
              (b.vz / bLen) * kb,
              kb > 4.5 ? 2.4 : 0,
              'weapon'
            );
          }
          hitPlayer = true;
          break;
        }
      }
      if (hitPlayer) {
        this.bullets.splice(i, 1);
      }
    }
  }

  _detonateCluster(b) {
    const def = WEAPONS.cluster;
    this._explode(
      b.x, b.y, b.z, def.splashRadius, def.damage, def.knockback, def.blockImpulse,
      b.ownerId, 'cluster', def.color
    );
    const count = def.miniCount || 4;
    const baseAngle = this.rng() * Math.PI * 2;
    for (let k = 0; k < count; k++) {
      const a = baseAngle + (k * Math.PI * 2) / count + (this.rng() - 0.5) * 0.35;
      const spd = 4.2 + this.rng() * 2.2;
      this.bullets.push({
        id: `b-${this.nextEntityId++}`,
        kind: 'bomblet',
        weaponId: 'cluster',
        ownerId: b.ownerId,
        color: '#facc15',
        x: b.x + Math.cos(a) * 0.35,
        y: Math.max(0.45, b.y + 0.25),
        z: b.z + Math.sin(a) * 0.35,
        vx: Math.cos(a) * spd,
        vy: 5.2 + this.rng() * 1.8,
        vz: Math.sin(a) * spd,
        gravity: 19.0,
        life: 0.52 + this.rng() * 0.16,
        bouncesLeft: 1,
        damage: def.miniDamage,
        splashRadius: def.miniRadius,
        knockback: 8.5,
        blockImpulse: 11.5,
        radius: 0.16,
      });
    }
  }

  tick(dt) {
    this.events = [];
    this.roundTime += dt;

    if (this.phase === 'dropping' && this.roundTime >= this.dropDuration) {
      this.phase = 'playing';
      this.events.push({ type: 'fight_start' });
    }

    for (const g of this.guns) {
      if (!g.grounded) {
        g.vy -= GRAVITY * 0.62 * dt;
        g.y += g.vy * dt;
        if (g.y <= 0) {
          g.y = 0;
          g.vy = 0;
          g.grounded = true;
          this.events.push({ type: 'gun_land', weaponId: g.type, x: g.x, z: g.z });
        }
      }
      g.rotY = (g.rotY + dt * 2.2) % (Math.PI * 2);
    }

    if (this.phase === 'playing') {
      this.bonusSpawnTimer -= dt;
      if (this.bonusSpawnTimer <= 0 && this.guns.length < 9) {
        this.bonusSpawnTimer = 6.2;
        const spot = this._findOpenDropSpot();
        const wType = this._pickRandomPowerWeapon();
        this._spawnWeaponDrop(wType, spot.x, spot.z, 8.8);
        this.events.push({ type: 'bonus_drop', weaponId: wType, x: spot.x, z: spot.z });
      }
    }

    for (const p of this.players.values()) {
      if (!p.alive) continue;

      if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - dt);
      if (p.shootCooldown > 0) p.shootCooldown = Math.max(0, p.shootCooldown - dt);
      if (p.recoilKick > 0) p.recoilKick = Math.max(0, p.recoilKick - dt * 5.2);
      if (p.recoilPitch > 0) p.recoilPitch = Math.max(0, p.recoilPitch - dt * RECOIL_PITCH_RECOVERY);
      if (p.tumble > 0) p.tumble = Math.max(0, p.tumble - dt * 1.45);
      if (p.coyoteTimer > 0) p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
      if (p.jumpBuffer > 0) p.jumpBuffer = Math.max(0, p.jumpBuffer - dt);

      if (this.phase === 'dropping') {
        p.vy -= GRAVITY * 0.72 * dt;
        p.y += p.vy * dt;
        if (p.y <= 0) {
          p.y = 0;
          p.vy = 0;
          if (!p.grounded) {
            p.grounded = true;
            this.events.push({ type: 'land', playerId: p.id, x: p.x, z: p.z, color: p.color });
          }
        }
        continue;
      }

      if (this.phase === 'round_over') {
        p.vx *= 0.85;
        p.vz *= 0.85;
        p.knockVx *= Math.exp(-dt * 8);
        p.knockVz *= Math.exp(-dt * 8);
        continue;
      }

      if (p.isBot) {
        this._updateBotInput(p, dt);
      }

      if (p.input.jump && !p.prevJumpInput) {
        p.jumpBuffer = 0.14;
      } else if (p.input.jump && p.grounded) {
        p.jumpBuffer = 0.06;
      }
      p.prevJumpInput = p.input.jump;

      // Camera-relative direct steering (human players) OR RC steering (bots)
      const moveMag = Math.hypot(p.input.moveX || 0, p.input.moveZ || 0);
      let targetVx = 0;
      let targetVz = 0;

      if (moveMag > 0.001) {
        const desiredYaw = Math.atan2(p.input.moveX, p.input.moveZ);
        const diff = normalizeAngle(desiredYaw - p.yaw);
        const step = FACE_TURN_SPEED * dt;
        p.yaw = normalizeAngle(p.yaw + clamp(diff, -step, step));
        const spd = Math.min(1, moveMag) * MOVE_SPEED;
        targetVx = (p.input.moveX / moveMag) * spd;
        targetVz = (p.input.moveZ / moveMag) * spd;
      } else {
        p.yaw = normalizeAngle(p.yaw - p.input.turn * TURN_SPEED * dt);
        const fwdX = Math.sin(p.yaw);
        const fwdZ = Math.cos(p.yaw);
        const drive = p.input.throttle >= 0
          ? p.input.throttle * MOVE_SPEED
          : p.input.throttle * REVERSE_SPEED;
        targetVx = fwdX * drive;
        targetVz = fwdZ * drive;
      }

      const accel = p.grounded
        ? (Math.hypot(targetVx, targetVz) > 0.1 ? GROUND_ACCEL : GROUND_DECEL)
        : AIR_ACCEL;
      const blend = Math.min(1, accel * dt);
      p.vx += (targetVx - p.vx) * blend;
      p.vz += (targetVz - p.vz) * blend;

      const kbDrag = Math.exp(-dt * (p.grounded ? 7.2 : 2.1));
      p.knockVx *= kbDrag;
      p.knockVz *= kbDrag;
      if (Math.hypot(p.knockVx, p.knockVz) < 0.04) {
        p.knockVx = 0;
        p.knockVz = 0;
      }

      const totalVx = p.vx + p.knockVx;
      const totalVz = p.vz + p.knockVz;
      p.x = clamp(p.x + totalVx * dt, -HALF_W + PLAYER_RADIUS, HALF_W - PLAYER_RADIUS);
      p.z = clamp(p.z + totalVz * dt, -HALF_D + PLAYER_RADIUS, HALF_D - PLAYER_RADIUS);

      if (p.jumpBuffer > 0 && (p.grounded || p.coyoteTimer > 0)) {
        p.vy = JUMP_VELOCITY;
        p.grounded = false;
        p.coyoteTimer = 0;
        p.jumpBuffer = 0;
        this.events.push({ type: 'jump', playerId: p.id, x: p.x, z: p.z });
      }

      let floorHeight = 0;
      for (const ch of this.chunks) {
        if (ch.hp <= 0) continue;
        if (pointInObstacleXZ(p.x, p.z, PLAYER_RADIUS * 0.55, ch)) {
          const topY = ch.y + ch.height;
          if (p.y >= topY - 0.18) {
            floorHeight = Math.max(floorHeight, topY);
          }
        }
      }
      for (const blk of this.blocks) {
        const topY = blk.y + blk.hy;
        if (p.y >= topY - 0.2 && Math.abs(p.x - blk.x) <= blk.hx + 0.3 && Math.abs(p.z - blk.z) <= blk.hz + 0.3) {
          if (pointInBlock(p.x, blk.y, p.z, PLAYER_RADIUS * 0.5, blk)) {
            floorHeight = Math.max(floorHeight, topY);
          }
        }
      }

      const wasGrounded = p.grounded;
      const prevVy = p.vy;
      p.vy -= GRAVITY * dt;
      p.y += p.vy * dt;

      if (p.y <= floorHeight) {
        p.y = floorHeight;
        p.vy = 0;
        p.grounded = true;
        p.coyoteTimer = 0.12;
        if (!wasGrounded && prevVy < -4.2) {
          this.events.push({ type: 'land', playerId: p.id, x: p.x, z: p.z, color: p.color });
        }
      } else {
        p.grounded = false;
      }

      for (const ch of this.chunks) {
        if (ch.hp <= 0) continue;
        if (p.y < ch.y + ch.height - 0.16 && p.y + PLAYER_HEIGHT > ch.y) {
          const push = collideObstacleXZ(p.x, p.z, PLAYER_RADIUS, ch);
          if (push) {
            p.x = clamp(p.x + push.dx, -HALF_W + PLAYER_RADIUS, HALF_W - PLAYER_RADIUS);
            p.z = clamp(p.z + push.dz, -HALF_D + PLAYER_RADIUS, HALF_D - PLAYER_RADIUS);
          }
        }
      }

      for (const blk of this.blocks) {
        if (blk.y - blk.hy > p.y + PLAYER_HEIGHT - 0.1) continue;
        if (p.y >= blk.y + blk.hy - 0.16) continue;
        if (blk.dynamic && !blk.sleeping) continue;
        const push = collideBlockXZ(p.x, p.z, PLAYER_RADIUS, blk);
        if (push) {
          p.x = clamp(p.x + push.dx, -HALF_W + PLAYER_RADIUS, HALF_W - PLAYER_RADIUS);
          p.z = clamp(p.z + push.dz, -HALF_D + PLAYER_RADIUS, HALF_D - PLAYER_RADIUS);
        }
      }

      for (const other of this.players.values()) {
        if (other.id === p.id || !other.alive) continue;
        if (Math.abs(other.y - p.y) > 0.95) continue;
        const dx = p.x - other.x;
        const dz = p.z - other.z;
        const dist = Math.hypot(dx, dz);
        const minDist = PLAYER_RADIUS * 2;
        if (dist > 0.001 && dist < minDist) {
          const push = (minDist - dist) * 0.5;
          p.x += (dx / dist) * push;
          p.z += (dz / dist) * push;
          other.x -= (dx / dist) * push;
          other.z -= (dz / dist) * push;
        }
      }

      const groundSpeed = Math.hypot(p.vx, p.vz);
      if (groundSpeed > 0.2 && p.grounded) {
        p.animPhase += dt * (groundSpeed * 3.0);
      }

      for (let i = this.guns.length - 1; i >= 0; i--) {
        const g = this.guns[i];
        if (!g.grounded) continue;
        const d = Math.hypot(g.x - p.x, g.z - p.z);
        if (d <= PICKUP_RADIUS && p.y < 1.0) {
          const gDef = WEAPONS[g.type] || WEAPONS.pistol;
          const curDef = WEAPONS[p.weaponType] || WEAPONS.pistol;
          const shouldTake =
            !p.hasGun ||
            (g.type !== 'pistol' && (p.weaponType !== g.type || p.ammo < gDef.ammo)) ||
            (gDef.tier > curDef.tier);

          if (shouldTake) {
            p.hasGun = true;
            p.weaponType = g.type;
            p.ammo = g.ammo !== undefined ? g.ammo : gDef.ammo;
            this.guns.splice(i, 1);
            this.events.push({
              type: 'pickup',
              playerId: p.id,
              playerName: p.name,
              weaponType: g.type,
              x: p.x,
              y: p.y,
              z: p.z,
              color: gDef.color,
            });
            break;
          }
        }
      }

      if (p.input.shoot && p.hasGun && p.shootCooldown <= 0) {
        this._fireWeapon(p);
      }
    }

    this._updateBullets(dt);
    this._updateBlocks(dt);

    if (this.phase === 'playing' && this.players.size >= 2) {
      const aliveList = [];
      for (const p of this.players.values()) {
        if (p.alive) aliveList.push(p);
      }
      if (aliveList.length <= 1) {
        this.phase = 'round_over';
        const winner = aliveList[0] || null;
        this.winnerId = winner ? winner.id : null;
        this.winnerName = winner ? winner.name : 'Draw';
        this.events.push({
          type: 'round_over',
          winnerId: this.winnerId,
          winnerName: this.winnerName,
          winnerColor: winner ? winner.color : '#ffffff',
        });
        if (winner && this.callbacks.onRoundWin) {
          this.callbacks.onRoundWin(winner.id);
        }
      }
    }
  }

  getStaticConfig() {
    return {
      arenaWidth: ARENA_WIDTH,
      arenaDepth: ARENA_DEPTH,
      obstacles: OBSTACLES,
      chunks: this.chunks.map((c) => ({
        id: c.id,
        type: c.type,
        isCap: c.isCap,
        x: c.x,
        y: c.y,
        z: c.z,
        halfW: c.halfW,
        halfD: c.halfD,
        height: c.height,
        rotY: c.rotY,
        maxHp: c.maxHp,
      })),
      towers: TOWER_SPECS,
      initialBlocks: this.blocks.map((b) => [
        b.idx,
        Number(b.initX.toFixed(2)),
        Number(b.initY.toFixed(2)),
        Number(b.initZ.toFixed(2)),
        Number(b.initRy.toFixed(2)),
        Number(b.sx.toFixed(2)),
        Number(b.sy.toFixed(2)),
        Number(b.sz.toFixed(2)),
        b.shape,
        b.theme,
      ]),
    };
  }

  getState() {
    const players = [];
    for (const p of this.players.values()) {
      players.push({
        id: p.id,
        name: p.name,
        color: p.color,
        isBot: p.isBot,
        x: Number(p.x.toFixed(3)),
        y: Number(p.y.toFixed(3)),
        z: Number(p.z.toFixed(3)),
        vx: Number((p.vx + p.knockVx).toFixed(2)),
        vy: Number(p.vy.toFixed(2)),
        vz: Number((p.vz + p.knockVz).toFixed(2)),
        yaw: Number(p.yaw.toFixed(3)),
        turn: Number(p.input.turn.toFixed(2)),
        hp: p.hp,
        maxHp: p.maxHp,
        alive: p.alive,
        grounded: p.grounded,
        hasGun: p.hasGun,
        weaponType: p.weaponType,
        ammo: p.ammo,
        hitFlash: Number(p.hitFlash.toFixed(2)),
        recoil: Number(p.recoilKick.toFixed(2)),
        recoilKick: Number(p.recoilKick.toFixed(2)),
        recoilPitch: Number(p.recoilPitch.toFixed(3)),
        tumble: Number(p.tumble.toFixed(2)),
        animPhase: Number(p.animPhase.toFixed(2)),
        kills: p.kills,
      });
    }

    const changedBlocks = [];
    for (const b of this.blocks) {
      if (!b.intact || b.wobble > 0 || b.hp < b.maxHp) {
        changedBlocks.push([
          b.idx,
          Number(b.x.toFixed(2)),
          Number(b.y.toFixed(2)),
          Number(b.z.toFixed(2)),
          Number(b.rx.toFixed(2)),
          Number(b.ry.toFixed(2)),
          Number(b.rz.toFixed(2)),
          b.intact ? 0 : 1,
          Number(b.wobble.toFixed(2)),
          Number((b.hp / b.maxHp).toFixed(2)),
        ]);
      }
    }

    return {
      gameId: this.id,
      phase: this.phase,
      roundTime: Number(this.roundTime.toFixed(2)),
      winnerId: this.winnerId,
      winnerName: this.winnerName,
      players,
      guns: this.guns.map((g) => ({
        id: g.id,
        type: g.type,
        ammo: g.ammo,
        x: Number(g.x.toFixed(2)),
        y: Number(g.y.toFixed(2)),
        z: Number(g.z.toFixed(2)),
        rotY: Number(g.rotY.toFixed(2)),
        grounded: g.grounded,
      })),
      bullets: this.bullets.map((b) => ({
        id: b.id,
        kind: b.kind,
        color: b.color,
        x: Number(b.x.toFixed(2)),
        y: Number(b.y.toFixed(2)),
        z: Number(b.z.toFixed(2)),
        vx: Number(b.vx.toFixed(2)),
        vy: Number((b.vy || 0).toFixed(2)),
        vz: Number(b.vz.toFixed(2)),
        life: Number(b.life.toFixed(2)),
        maxLife: b.maxLife ? Number(b.maxLife.toFixed(2)) : undefined,
        waveRadius: b.waveRadius,
      })),
      chunkHps: this.chunks.map((c) => c.hp),
      blocks: changedBlocks,
      events: this.events,
    };
  }
}
