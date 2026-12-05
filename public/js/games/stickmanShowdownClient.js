import * as THREE from '../../vendor/three/three.module.js';
import { sound } from '../audio.js';
import { WEAPONS } from '../shared/stickmanShowdownEngine.js';

// ---------------------------------------------------------------------------
// Procedural Canvas Textures (Zero external assets, crisp AAA stylized look)
// ---------------------------------------------------------------------------

function makeArenaFloorTexture(w, d, towers = []) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = Math.round(1024 * (d / w));
  const ctx = canvas.getContext('2d');
  const cw = canvas.width;
  const ch = canvas.height;

  // Deep slate tactical court base with subtle radial arena spotlight gradient
  const grad = ctx.createRadialGradient(cw * 0.5, ch * 0.5, cw * 0.06, cw * 0.5, ch * 0.5, cw * 0.65);
  grad.addColorStop(0, '#334155');
  grad.addColorStop(0.55, '#253144');
  grad.addColorStop(1, '#182233');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, cw, ch);

  // Fine tactical grid
  const pxPerUnitX = cw / w;
  const pxPerUnitZ = ch / d;
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
  ctx.lineWidth = 2;
  for (let x = -w / 2; x <= w / 2; x += 2) {
    const px = (x + w / 2) * pxPerUnitX;
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, ch);
    ctx.stroke();
  }
  for (let z = -d / 2; z <= d / 2; z += 2) {
    const py = (z + d / 2) * pxPerUnitZ;
    ctx.beginPath();
    ctx.moveTo(0, py);
    ctx.lineTo(cw, py);
    ctx.stroke();
  }

  // Court perimeter inset line
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
  ctx.lineWidth = 5;
  ctx.strokeRect(24, 24, cw - 48, ch - 48);

  // Centerline & Hot-Drop Ring
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.setLineDash([14, 10]);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cw * 0.5, 24);
  ctx.lineTo(cw * 0.5, ch - 24);
  ctx.stroke();
  ctx.setLineDash([]);

  // Center glowing weapon drop arena ring
  ctx.save();
  ctx.translate(cw * 0.5, ch * 0.5);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(0, 0, pxPerUnitX * 1.65, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.arc(0, 0, pxPerUnitX * 1.2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Building foundation pads beneath each towering wooden block structure!
  for (const t of towers) {
    const tx = (t.x + w / 2) * pxPerUnitX;
    const ty = (t.z + d / 2) * pxPerUnitZ;
    const fp = t.footprint || 2.2;
    const padW = fp * pxPerUnitX;
    const padH = fp * pxPerUnitZ;

    ctx.save();
    ctx.translate(tx, ty);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
    ctx.fillRect(-padW * 0.5, -padH * 0.5, padW, padH);

    ctx.strokeStyle = 'rgba(250, 204, 21, 0.65)';
    ctx.lineWidth = 4;
    ctx.strokeRect(-padW * 0.5, -padH * 0.5, padW, padH);

    // Corner brackets
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.9)';
    ctx.lineWidth = 6;
    const b = 16;
    const hw = padW * 0.5 + 8;
    const hh = padH * 0.5 + 8;
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      ctx.beginPath();
      ctx.moveTo(sx * hw, sy * (hh - b));
      ctx.lineTo(sx * hw, sy * hh);
      ctx.lineTo(sx * (hw - b), sy * hh);
      ctx.stroke();
    }
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const WOOD_TEXTURE_CACHE = new Map();
function getWoodMaterial(theme = 'maple') {
  if (WOOD_TEXTURE_CACHE.has(theme)) return WOOD_TEXTURE_CACHE.get(theme);

  // Classic natural toy woods + warm matte-painted wooden building blocks!
  const palettes = {
    maple: { base: '#e5b97b', grain: '#c6924f', highlight: '#f3d4a2', edge: '#9a6831' },
    oak: { base: '#cc9355', grain: '#a86e33', highlight: '#deb078', edge: '#7d4d20' },
    birch: { base: '#ecd3a4', grain: '#cfb07a', highlight: '#f7e6c6', edge: '#a68754' },
    walnut: { base: '#8d5b36', grain: '#6c4123', highlight: '#aa774f', edge: '#4f2c15' },
    redWood: { base: '#d94848', grain: '#b03030', highlight: '#eb6e6e', edge: '#7f1d1d' },
    blueWood: { base: '#3b82b6', grain: '#286391', highlight: '#63a4d4', edge: '#1e3a5f' },
    greenWood: { base: '#4a9b6e', grain: '#337a53', highlight: '#6ec091', edge: '#215438' },
    goldWood: { base: '#e5a93c', grain: '#c4861f', highlight: '#f5c76b', edge: '#8f5d0f' },
  };
  const pal = palettes[theme] || palettes.maple;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = pal.base;
  ctx.fillRect(0, 0, 256, 128);

  // Subtle wood grain fibers (shows through painted toy blocks too!)
  for (let i = 0; i < 34; i++) {
    const y = (i / 34) * 128;
    ctx.strokeStyle = i % 3 === 0 ? pal.highlight : pal.grain;
    ctx.globalAlpha = 0.24 + (i % 4) * 0.06;
    ctx.lineWidth = 1.5 + (i % 3);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(85, y + Math.sin(i) * 4, 170, y - Math.cos(i) * 4, 256, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Crisp beveled toy-block edges
  ctx.strokeStyle = pal.edge;
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 250, 122);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.56,
    metalness: 0.04,
  });
  WOOD_TEXTURE_CACHE.set(theme, mat);
  return mat;
}

function makeLabelTexture(name, color, hp, maxHp, isSelf, weaponType, ammo, hasGun) {
  const canvas = document.createElement('canvas');
  canvas.width = 280;
  canvas.height = 104;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 280, 104);

  // Name & weapon pill
  ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const wDef = hasGun ? WEAPONS[weaponType] : null;
  const wBadge = wDef && wDef.id !== 'pistol'
    ? ` ${wDef.icon}${ammo > 0 ? ammo : ''}`
    : '';
  const label = (isSelf ? `${name} ★` : name) + wBadge;

  ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
  ctx.beginPath();
  ctx.roundRect(12, 8, 256, 40, 14);
  ctx.fill();

  ctx.strokeStyle = isSelf ? color : 'rgba(255,255,255,0.22)';
  ctx.lineWidth = isSelf ? 3 : 1.5;
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.fillText(label, 140, 28);

  // Health bar background
  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.beginPath();
  ctx.roundRect(36, 56, 208, 22, 9);
  ctx.fill();

  // Health bar fill
  const ratio = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
  ctx.fillStyle = ratio > 0.4 ? color : ratio > 0.2 ? '#f59e0b' : '#ef4444';
  if (ratio > 0) {
    ctx.beginPath();
    ctx.roundRect(40, 60, Math.max(10, 200 * ratio), 14, 6);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const WEAPON_TAG_CACHE = new Map();
function getWeaponTagMaterial(weaponId) {
  if (WEAPON_TAG_CACHE.has(weaponId)) return WEAPON_TAG_CACHE.get(weaponId);
  const def = WEAPONS[weaponId] || WEAPONS.pistol;

  const canvas = document.createElement('canvas');
  canvas.width = 220;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 220, 64);

  ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
  ctx.beginPath();
  ctx.roundRect(10, 8, 200, 46, 16);
  ctx.fill();

  ctx.strokeStyle = def.color;
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.font = '800 24px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${def.icon} ${def.shortName}`, 110, 32);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  WEAPON_TAG_CACHE.set(weaponId, mat);
  return mat;
}

function makeCalloutSprite(text, color = '#fbbf24') {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 320, 96);

  ctx.font = '900 44px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 9;
  ctx.strokeStyle = '#0f172a';
  ctx.strokeText(text, 160, 48);
  ctx.fillStyle = color;
  ctx.fillText(text, 160, 48);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.1, 0.65, 1);
  return sprite;
}

// ---------------------------------------------------------------------------
// Detailed Stylized 3D Weapon Meshes (All 8 Weapons)
// ---------------------------------------------------------------------------

function createGunMesh(type = 'pistol') {
  const group = new THREE.Group();
  const def = WEAPONS[type] || WEAPONS.pistol;

  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.32, metalness: 0.68 });
  const gunMetal = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.4, metalness: 0.55 });
  const oliveMat = new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.55, metalness: 0.25 });
  const accentMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(def.color) });

  if (type === 'rocket') {
    // Iconic shoulder-mounted RPG launcher with warhead!
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.92, 12), oliveMat);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, 0.08, 0.06);
    tube.castShadow = true;
    group.add(tube);

    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.125, 0.18, 12), darkMetal);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(0, 0.08, -0.44);
    group.add(exhaust);

    const warhead = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 12), accentMat);
    warhead.rotation.x = Math.PI / 2;
    warhead.position.set(0, 0.08, 0.62);
    group.add(warhead);

    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.092, 0.08, 12), accentMat);
    band.rotation.x = Math.PI / 2;
    band.position.set(0, 0.08, 0.36);
    group.add(band);

    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.18, 0.09), darkMetal);
    grip.position.set(0, -0.05, 0.05);
    group.add(grip);
  } else if (type === 'grenade') {
    // Chunky drum-fed Grenade Launcher!
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.46, 10), darkMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.07, 0.22);
    barrel.castShadow = true;
    group.add(barrel);

    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.18, 12), gunMetal);
    drum.rotation.x = Math.PI / 2;
    drum.position.set(0, 0.04, -0.02);
    drum.castShadow = true;
    group.add(drum);

    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 10), accentMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, 0.07, 0.42);
    group.add(ring);

    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.13, 0.24), darkMetal);
    stock.position.set(0, 0.03, -0.22);
    group.add(stock);
  } else if (type === 'shotgun') {
    // Twin-tube Boomstick pump shotgun
    const topTube = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.66, 8), darkMetal);
    topTube.rotation.x = Math.PI / 2;
    topTube.position.set(0, 0.09, 0.2);
    topTube.castShadow = true;
    group.add(topTube);

    const pump = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.08, 0.24), accentMat);
    pump.position.set(0, 0.02, 0.22);
    group.add(pump);

    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.28), new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.65 }));
    stock.position.set(0, 0.04, -0.18);
    group.add(stock);
  } else if (type === 'railgun') {
    // Twin-prong glowing purple plasma Railgun!
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.34), darkMetal);
    body.position.set(0, 0.07, -0.02);
    body.castShadow = true;
    group.add(body);

    const railL = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.055, 0.56), gunMetal);
    railL.position.set(0.055, 0.08, 0.35);
    group.add(railL);

    const railR = railL.clone();
    railR.position.x = -0.055;
    group.add(railR);

    const core = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.54), accentMat);
    core.position.set(0, 0.08, 0.34);
    group.add(core);
  } else if (type === 'cluster') {
    // Heavy Orange Cluster Mortar cannon
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.56, 10), darkMetal);
    body.rotation.x = Math.PI / 2;
    body.position.set(0, 0.08, 0.12);
    body.castShadow = true;
    group.add(body);

    const podL = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), accentMat);
    podL.position.set(0.11, 0.08, 0.16);
    group.add(podL);
    const podR = podL.clone();
    podR.position.x = -0.11;
    group.add(podR);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 6, 12), accentMat);
    rim.position.set(0, 0.08, 0.4);
    group.add(rim);
  } else if (type === 'shockwave') {
    // Parabolic Sonic Shockwave Repulsor
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.32), darkMetal);
    handle.position.set(0, 0.06, 0.0);
    group.add(handle);

    const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.06, 0.24, 14, 1, false), gunMetal);
    dish.rotation.x = -Math.PI / 2;
    dish.position.set(0, 0.07, 0.26);
    dish.castShadow = true;
    group.add(dish);

    const glowRing = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.028, 8, 16), accentMat);
    glowRing.position.set(0, 0.07, 0.38);
    group.add(glowRing);
  } else if (type === 'rapid') {
    // Rapid SMG
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.52), darkMetal);
    body.position.set(0, 0.07, 0.12);
    body.castShadow = true;
    group.add(body);

    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, 0.08), gunMetal);
    mag.position.set(0, -0.07, 0.16);
    mag.rotation.x = -0.22;
    group.add(mag);

    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.035, 0.36), accentMat);
    strip.position.set(0, 0.13, 0.12);
    group.add(strip);
  } else {
    // Crisp Pistol Blaster
    const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.11, 0.38), darkMetal);
    barrel.position.set(0, 0.07, 0.12);
    barrel.castShadow = true;
    group.add(barrel);

    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.17, 0.1), darkMetal);
    grip.position.set(0, -0.04, -0.02);
    grip.rotation.x = 0.26;
    group.add(grip);

    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.032, 0.24), accentMat);
    strip.position.set(0, 0.125, 0.13);
    group.add(strip);
  }

  return group;
}

// ---------------------------------------------------------------------------
// AAA Stylized Articulated Stickman Character
// ---------------------------------------------------------------------------

function createStickmanVisual(player, isSelf) {
  const root = new THREE.Group();
  const color = new THREE.Color(player.color);

  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.26,
    metalness: 0.12,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.42,
    metalness: 0.25,
  });
  const bandColor = color.clone().lerp(new THREE.Color(0xffffff), 0.48);
  const bandMat = new THREE.MeshStandardMaterial({
    color: bandColor,
    emissive: color,
    emissiveIntensity: 0.28,
    roughness: 0.35,
  });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });

  // Ground shadow
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.36, 22),
    new THREE.MeshBasicMaterial({
      color: isSelf ? color : 0x020617,
      transparent: true,
      opacity: isSelf ? 0.38 : 0.32,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  root.add(shadow);

  // Self highlight ring + directional floor aim guide!
  let aimGuide = null;
  let aimLineMat = null;
  if (isSelf) {
    aimGuide = new THREE.Group();
    aimGuide.position.y = 0.024;

    const selfRing = new THREE.Mesh(
      new THREE.RingGeometry(0.38, 0.47, 28),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
    );
    selfRing.rotation.x = -Math.PI / 2;
    aimGuide.add(selfRing);

    // Forward chevron arrow
    const arrowShape = new THREE.Shape();
    arrowShape.moveTo(0, 0.24);
    arrowShape.lineTo(0.18, 0);
    arrowShape.lineTo(0, 0.07);
    arrowShape.lineTo(-0.18, 0);
    arrowShape.closePath();
    const arrow = new THREE.Mesh(
      new THREE.ShapeGeometry(arrowShape),
      new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
    );
    arrow.rotation.x = Math.PI / 2;
    arrow.position.set(0, 0.005, 0.52);
    aimGuide.add(arrow);

    // Subtle glowing aim sightline on the floor
    aimLineMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    });
    const aimLine = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 4.2), aimLineMat);
    aimLine.rotation.x = -Math.PI / 2;
    aimLine.position.set(0, 0.003, 2.75);
    aimGuide.add(aimLine);

    root.add(aimGuide);
  }

  // Articulated hierarchy: body (Y & Yaw) -> squashGroup -> leanGroup -> hipsGroup
  const body = new THREE.Group();
  root.add(body);

  const squashGroup = new THREE.Group();
  body.add(squashGroup);

  const leanGroup = new THREE.Group();
  squashGroup.add(leanGroup);

  const hipsGroup = new THREE.Group();
  leanGroup.add(hipsGroup);

  // Pelvis / hip joint bead
  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 8), darkMat);
  pelvis.position.y = 0.4;
  hipsGroup.add(pelvis);

  // Sleek tapered athletic torso
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.28, 8, 14), mat);
  torso.position.y = 0.61;
  torso.castShadow = true;
  hipsGroup.add(torso);

  // Waist belt accent
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.112, 0.065, 12), darkMat);
  belt.position.y = 0.47;
  hipsGroup.add(belt);

  // Expressive Head Group (with glossy visor, glowing eyes & fluttering headband tails!)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.99, 0);
  hipsGroup.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 18, 16), mat);
  head.castShadow = true;
  headGroup.add(head);

  // Sleek wrap-around visor
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.085, 0.1), darkMat);
  visor.position.set(0, 0.01, 0.145);
  headGroup.add(visor);

  // Expressive glowing eyes
  const eyeGeo = new THREE.BoxGeometry(0.052, 0.036, 0.02);
  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.position.set(0.055, 0.015, 0.192);
  const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
  rightEye.position.set(-0.055, 0.015, 0.192);
  headGroup.add(leftEye, rightEye);

  // Headband + 2 trailing tails!
  const headband = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.026, 8, 20), bandMat);
  headband.rotation.x = Math.PI / 2;
  headband.position.y = 0.075;
  headGroup.add(headband);

  const tailGeo = new THREE.BoxGeometry(0.045, 0.022, 0.28);
  const tailLPivot = new THREE.Group();
  tailLPivot.position.set(0.04, 0.07, -0.17);
  const tailL = new THREE.Mesh(tailGeo, bandMat);
  tailL.position.set(0.02, 0, -0.13);
  tailLPivot.add(tailL);
  headGroup.add(tailLPivot);

  const tailRPivot = new THREE.Group();
  tailRPivot.position.set(-0.04, 0.07, -0.17);
  const tailR = new THREE.Mesh(tailGeo, bandMat);
  tailR.position.set(-0.02, 0, -0.11);
  tailR.scale.set(0.9, 1, 0.85);
  tailRPivot.add(tailR);
  headGroup.add(tailRPivot);

  // Two-Segment Articulated Legs (Thigh -> Knee -> Shin + Boot)
  const thighGeo = new THREE.CapsuleGeometry(0.052, 0.13, 5, 8);
  const shinGeo = new THREE.CapsuleGeometry(0.046, 0.14, 5, 8);
  const bootGeo = new THREE.BoxGeometry(0.1, 0.075, 0.16);
  const jointGeo = new THREE.SphereGeometry(0.052, 8, 8);

  function buildLeg(xSign) {
    const hipPivot = new THREE.Group();
    hipPivot.position.set(xSign * 0.085, 0.4, 0);

    const thigh = new THREE.Mesh(thighGeo, mat);
    thigh.position.y = -0.1;
    thigh.castShadow = true;
    hipPivot.add(thigh);

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.19, 0);
    hipPivot.add(kneePivot);

    const kneeJoint = new THREE.Mesh(jointGeo, darkMat);
    kneePivot.add(kneeJoint);

    const shin = new THREE.Mesh(shinGeo, mat);
    shin.position.y = -0.1;
    shin.castShadow = true;
    kneePivot.add(shin);

    const boot = new THREE.Mesh(bootGeo, darkMat);
    boot.position.set(0, -0.19, 0.035);
    boot.castShadow = true;
    kneePivot.add(boot);

    hipsGroup.add(hipPivot);
    return { hipPivot, kneePivot };
  }

  const leftLeg = buildLeg(1);
  const rightLeg = buildLeg(-1);

  // Two-Segment Articulated Arms (Upper Arm -> Elbow -> Forearm + Glove)
  const upperArmGeo = new THREE.CapsuleGeometry(0.044, 0.12, 5, 8);
  const foreArmGeo = new THREE.CapsuleGeometry(0.04, 0.12, 5, 8);
  const gloveGeo = new THREE.SphereGeometry(0.056, 8, 8);

  function buildArm(xSign) {
    const shoulderPivot = new THREE.Group();
    shoulderPivot.position.set(xSign * 0.165, 0.74, 0);

    const shoulderJoint = new THREE.Mesh(jointGeo, darkMat);
    shoulderJoint.scale.setScalar(0.88);
    shoulderPivot.add(shoulderJoint);

    const upper = new THREE.Mesh(upperArmGeo, mat);
    upper.position.y = -0.095;
    upper.castShadow = true;
    shoulderPivot.add(upper);

    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(0, -0.18, 0);
    shoulderPivot.add(elbowPivot);

    const fore = new THREE.Mesh(foreArmGeo, mat);
    fore.position.y = -0.085;
    fore.castShadow = true;
    elbowPivot.add(fore);

    const glove = new THREE.Mesh(gloveGeo, darkMat);
    glove.position.y = -0.17;
    elbowPivot.add(glove);

    hipsGroup.add(shoulderPivot);
    return { shoulderPivot, elbowPivot };
  }

  const leftArm = buildArm(1);
  const rightArm = buildArm(-1);

  // Held weapon mount (contains all 8 weapon meshes, toggled by weaponType)
  const weaponMount = new THREE.Group();
  weaponMount.position.set(-0.08, 0.62, 0.3);
  hipsGroup.add(weaponMount);

  const heldWeapons = {};
  for (const wKey of Object.keys(WEAPONS)) {
    const mesh = createGunMesh(wKey);
    mesh.visible = false;
    weaponMount.add(mesh);
    heldWeapons[wKey] = mesh;
  }

  // Muzzle flash mesh
  const muzzleFlashMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0,
  });
  const muzzleFlash = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), muzzleFlashMat);
  muzzleFlash.position.set(0, 0.08, 0.62);
  weaponMount.add(muzzleFlash);

  // Floating Name & Health Sprite
  const labelTex = makeLabelTexture(
    player.name, player.color, player.hp, player.maxHp, isSelf,
    player.weaponType, player.ammo, player.hasGun
  );
  const labelMat = new THREE.SpriteMaterial({ map: labelTex, transparent: true, depthTest: false });
  const labelSprite = new THREE.Sprite(labelMat);
  labelSprite.position.set(0, 1.54, 0);
  labelSprite.scale.set(1.55, 0.58, 1);
  body.add(labelSprite);

  return {
    root,
    body,
    squashGroup,
    leanGroup,
    hipsGroup,
    headGroup,
    tailLPivot,
    tailRPivot,
    shadow,
    aimGuide,
    aimLineMat,
    mat,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    weaponMount,
    heldWeapons,
    muzzleFlash,
    muzzleFlashMat,
    labelSprite,
    lastLabelKey: `${player.name}|${player.hp}|${player.weaponType}|${player.ammo}|${player.hasGun}`,
    targetX: player.x,
    targetY: player.y,
    targetZ: player.z,
    targetYaw: player.yaw,
    vx: 0,
    vy: 0,
    vz: 0,
    turn: 0,
    grounded: true,
    wasGrounded: true,
    hasGun: false,
    weaponType: 'pistol',
    animPhase: 0,
    recoil: 0,
    tumble: 0,
    squashY: 1,
    flashTimer: 0,
  };
}

// ---------------------------------------------------------------------------
// Main Client Renderer & VFX Controller
// ---------------------------------------------------------------------------

export class StickmanShowdownClient {
  constructor(boardRoot, config, selfPlayerId, callbacks = {}) {
    this.boardRoot = boardRoot;
    this.config = config;
    this.selfPlayerId = selfPlayerId;
    this.callbacks = callbacks || {};
    this.preferredPreviewDist = 25.5;
    this.preferredPreviewLookAtY = 1.85;

    this.group = new THREE.Group();
    this.boardRoot.add(this.group);

    this.playerVisuals = new Map();
    this.gunVisuals = new Map();
    this.bulletVisuals = new Map();
    this.chunkVisuals = [];
    this.blockVisuals = [];
    this.particles = [];
    this.effects = []; // Shockwave rings, fireballs, railgun beams, callouts
    this.ragdolls = []; // Tumbling KO stickmen!

    this.time = 0;
    this.shakeIntensity = 0;

    // Reusable geometries for fast VFX
    this._sphereGeo = new THREE.SphereGeometry(1, 8, 8);
    this._boxGeo = new THREE.BoxGeometry(1, 1, 1);
    this._ringGeo = new THREE.RingGeometry(0.72, 1.0, 28);

    this._buildArena(config);
    this._buildInitialBlocks(config);
  }

  _buildArena(config) {
    const w = config.arenaWidth || 20;
    const d = config.arenaDepth || 14;

    // Main stylized tabletop arena slab with procedural court texture
    const floorTex = makeArenaFloorTexture(w, d, config.towers || []);
    const slabThickness = 0.28;
    const sideMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.25 });
    const topMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.72, metalness: 0.1 });

    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(w, slabThickness, d),
      [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]
    );
    floor.position.y = -slabThickness / 2;
    floor.receiveShadow = true;
    this.group.add(floor);

    // Beveled glowing neon-accent tabletop border rails
    const railMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.35,
      metalness: 0.45,
    });
    const neonMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.75,
      roughness: 0.25,
    });
    const bt = 0.22;
    const bh = 0.18;

    const topRail = new THREE.Mesh(new THREE.BoxGeometry(w + bt * 2, bh, bt), railMat);
    topRail.position.set(0, bh / 2, -d / 2 - bt / 2);
    const botRail = topRail.clone();
    botRail.position.z = d / 2 + bt / 2;

    const leftRail = new THREE.Mesh(new THREE.BoxGeometry(bt, bh, d), railMat);
    leftRail.position.set(-w / 2 - bt / 2, bh / 2, 0);
    const rightRail = leftRail.clone();
    rightRail.position.x = w / 2 + bt / 2;
    this.group.add(topRail, botRail, leftRail, rightRail);

    // Glowing inner trim strip along borders
    const trimTop = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.05, 0.06), neonMat);
    trimTop.position.set(0, bh + 0.02, -d / 2 - bt * 0.35);
    const trimBot = trimTop.clone();
    trimBot.position.z = d / 2 + bt * 0.35;
    const trimLeft = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, d + 0.08), neonMat);
    trimLeft.position.set(-w / 2 - bt * 0.35, bh + 0.02, 0);
    const trimRight = trimLeft.clone();
    trimRight.position.x = w / 2 + bt * 0.35;
    this.group.add(trimTop, trimBot, trimLeft, trimRight);

    // Corner glowing beacon posts
    const postGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.42, 10);
    const capGeo = new THREE.SphereGeometry(0.14, 10, 8);
    const postCapMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    for (const [cx, cz] of [[-w / 2 - bt / 2, -d / 2 - bt / 2], [w / 2 + bt / 2, -d / 2 - bt / 2], [-w / 2 - bt / 2, d / 2 + bt / 2], [w / 2 + bt / 2, d / 2 + bt / 2]]) {
      const post = new THREE.Mesh(postGeo, railMat);
      post.position.set(cx, 0.21, cz);
      post.castShadow = true;
      const cap = new THREE.Mesh(capGeo, postCapMat);
      cap.position.set(cx, 0.46, cz);
      this.group.add(post, cap);
    }

    // Destructible cover barrier chunks (chippable masonry walls & boulders!)
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.72, metalness: 0.14 });
    const wallCapMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.5, metalness: 0.2 });
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85, flatShading: true });

    this.chunkVisuals = [];
    if (config.chunks && config.chunks.length > 0) {
      for (const ch of config.chunks) {
        const mat = (ch.type === 'wall' ? (ch.isCap ? wallCapMat : wallMat) : rockMat).clone();
        let mesh;
        if (ch.type === 'wall') {
          mesh = new THREE.Mesh(
            new THREE.BoxGeometry(ch.halfW * 2 - 0.02, ch.height - 0.015, ch.halfD * 2 - 0.015),
            mat
          );
          mesh.position.set(ch.x, ch.y + ch.height / 2, ch.z);
          mesh.rotation.y = ch.rotY;
        } else {
          mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(Math.max(ch.halfW, ch.halfD) * 1.15, 0), mat);
          mesh.scale.set(1.0, ch.height / (Math.max(ch.halfW, ch.halfD) * 1.45), ch.halfD / Math.max(0.01, ch.halfW));
          mesh.position.set(ch.x, ch.y + ch.height * 0.45, ch.z);
          mesh.rotation.y = ch.rotY;
        }
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.group.add(mesh);
        this.chunkVisuals.push({
          mesh,
          mat,
          maxHp: ch.maxHp || 50,
          lastHp: ch.maxHp || 50,
          baseScaleY: mesh.scale.y,
        });
      }
    } else {
      for (const obs of config.obstacles || []) {
        const obsGroup = new THREE.Group();
        obsGroup.position.set(obs.x, 0, obs.z);
        obsGroup.rotation.y = obs.rotY;
        const base = new THREE.Mesh(new THREE.BoxGeometry(obs.halfW * 2, obs.height, obs.halfD * 2), wallMat);
        base.position.y = obs.height / 2;
        base.castShadow = true;
        base.receiveShadow = true;
        obsGroup.add(base);
        this.group.add(obsGroup);
      }
    }
  }

  _buildInitialBlocks(config) {
    // Unit reusable geometries scaled per-block so every toy building block has crisp proportions!
    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    const unitCyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 14);
    // 4-sided pyramid oriented with square base aligned to X/Z axes
    const unitPyramid = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4);
    unitPyramid.rotateY(Math.PI / 4);
    // Triangular roof prism (pitched gable roof block!)
    const prismShape = new THREE.Shape();
    prismShape.moveTo(-0.5, -0.5);
    prismShape.lineTo(0.5, -0.5);
    prismShape.lineTo(0, 0.5);
    prismShape.closePath();
    const unitPrism = new THREE.ExtrudeGeometry(prismShape, { depth: 1, bevelEnabled: false });
    unitPrism.translate(0, 0, -0.5);

    this.blockVisuals = [];
    for (const entry of config.initialBlocks || []) {
      const [idx, x, y, z, ry, sx, sy, sz, shape, theme] = entry;
      const baseMat = getWoodMaterial(theme).clone();
      let geo = unitBox;
      if (shape === 'cylinder') geo = unitCyl;
      else if (shape === 'pyramid') geo = unitPyramid;
      else if (shape === 'prism') geo = unitPrism;

      const mesh = new THREE.Mesh(geo, baseMat);
      mesh.scale.set(sx || 1, sy || 1, sz || 1);
      mesh.position.set(x, y, z);
      mesh.rotation.set(0, ry, 0);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);

      this.blockVisuals[idx] = {
        idx,
        mesh,
        mat: baseMat,
        initX: x,
        initY: y,
        initZ: z,
        initRy: ry,
        targetX: x,
        targetY: y,
        targetZ: z,
        targetRx: 0,
        targetRy: ry,
        targetRz: 0,
        wobble: 0,
        detached: false,
        hpRatio: 1,
      };
    }
  }

  // -------------------------------------------------------------------------
  // VFX Helpers
  // -------------------------------------------------------------------------

  _addShake(amount) {
    this.shakeIntensity = Math.min(0.42, Math.max(this.shakeIntensity, amount));
  }

  _spawnBurst(x, y, z, color, count = 10, speed = 3.0, size = 0.08, gravity = 10.0) {
    const baseColor = new THREE.Color(color);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: baseColor, transparent: true, opacity: 0.95 });
      const mesh = new THREE.Mesh(this._sphereGeo, mat);
      const s = size * (0.65 + Math.random() * 0.7);
      mesh.scale.setScalar(s);
      mesh.position.set(x, y, z);

      const a = Math.random() * Math.PI * 2;
      const up = 0.35 + Math.random() * 1.4;
      const spd = (0.35 + Math.random() * 0.85) * speed;
      const maxLife = 0.34 + Math.random() * 0.32;
      this.group.add(mesh);
      this.particles.push({
        mesh,
        vx: Math.cos(a) * spd,
        vy: up * spd * 0.62,
        vz: Math.sin(a) * spd,
        gravity,
        life: maxLife,
        maxLife,
        grow: 0,
      });
    }
  }

  _spawnWoodSplinters(x, y, z, count = 7) {
    const colors = [0xe5b97b, 0xc6924f, 0xf3d4a2];
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: colors[i % colors.length],
        roughness: 0.7,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(this._boxGeo, mat);
      mesh.scale.set(0.22 + Math.random() * 0.16, 0.06, 0.07);
      mesh.position.set(x + (Math.random() - 0.5) * 0.4, y, z + (Math.random() - 0.5) * 0.4);
      const a = Math.random() * Math.PI * 2;
      const spd = 2.0 + Math.random() * 3.8;
      const maxLife = 0.45 + Math.random() * 0.35;
      this.group.add(mesh);
      this.particles.push({
        mesh,
        vx: Math.cos(a) * spd,
        vy: 2.2 + Math.random() * 3.2,
        vz: Math.sin(a) * spd,
        gravity: 16.0,
        spin: 9.0,
        life: maxLife,
        maxLife,
        grow: 0,
      });
    }
  }

  _spawnExplosion(x, y, z, radius = 3.0, color = '#ff6b35', kind = 'rocket') {
    const big = radius >= 2.8;
    this._addShake(big ? 0.34 : 0.2);

    // 1. Bright expanding fireball core
    const coreMat = new THREE.MeshBasicMaterial({
      color: kind === 'grenade' ? 0x86efac : 0xfef08a,
      transparent: true,
      opacity: 0.95,
    });
    const core = new THREE.Mesh(this._sphereGeo, coreMat);
    core.position.set(x, Math.max(0.25, y), z);
    core.scale.setScalar(0.3);
    this.group.add(core);
    this.effects.push({
      kind: 'fireball',
      mesh: core,
      mat: coreMat,
      life: 0.32,
      maxLife: 0.32,
      maxScale: radius * 0.72,
      c0: new THREE.Color(0xffffff),
      c1: new THREE.Color(color),
    });

    // 2. Ground shockwave ring
    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this._ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.05, z);
    ring.scale.setScalar(0.35);
    this.group.add(ring);
    this.effects.push({
      kind: 'ring',
      mesh: ring,
      mat: ringMat,
      life: 0.42,
      maxLife: 0.42,
      maxScale: radius * 1.18,
    });

    // 3. Billowing smoke & fireballs
    const smokeCount = big ? 12 : 7;
    for (let i = 0; i < smokeCount; i++) {
      const isFire = i < smokeCount * 0.55;
      const mat = new THREE.MeshBasicMaterial({
        color: isFire ? (i % 2 === 0 ? 0xf97316 : 0xfacc15) : 0x334155,
        transparent: true,
        opacity: isFire ? 0.92 : 0.72,
      });
      const mesh = new THREE.Mesh(this._sphereGeo, mat);
      const s = (isFire ? 0.26 : 0.34) * (0.7 + Math.random() * 0.7);
      mesh.scale.setScalar(s);
      const a = Math.random() * Math.PI * 2;
      const rOff = Math.random() * radius * 0.32;
      mesh.position.set(x + Math.cos(a) * rOff, Math.max(0.2, y + Math.random() * 0.4), z + Math.sin(a) * rOff);
      const maxLife = isFire ? 0.38 + Math.random() * 0.2 : 0.65 + Math.random() * 0.4;
      this.group.add(mesh);
      this.particles.push({
        mesh,
        vx: Math.cos(a) * (1.2 + Math.random() * 3.4),
        vy: (isFire ? 2.0 : 1.8) + Math.random() * 2.8,
        vz: Math.sin(a) * (1.2 + Math.random() * 3.4),
        gravity: isFire ? 5.5 : -1.4, // smoke rises!
        life: maxLife,
        maxLife,
        grow: isFire ? 0.8 : 1.6,
      });
    }

    // 4. Hot flying sparks
    this._spawnBurst(x, Math.max(0.3, y), z, '#fde047', big ? 18 : 10, big ? 7.5 : 5.0, 0.085, 14.0);
  }

  _spawnRailBeam(x1, y1, z1, x2, y2, z2, color = '#a855f7') {
    const start = new THREE.Vector3(x1, y1, z1);
    const end = new THREE.Vector3(x2, y2, z2);
    const diff = new THREE.Vector3().subVectors(end, start);
    const len = Math.max(0.1, diff.length());
    const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);

    const beamGroup = new THREE.Group();
    beamGroup.position.copy(mid);
    beamGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), diff.clone().normalize());

    const outerMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color),
      transparent: true,
      opacity: 0.75,
    });
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.98,
    });

    const outer = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, len, 8), outerMat);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, len, 6), coreMat);
    beamGroup.add(outer, core);
    this.group.add(beamGroup);

    this.effects.push({
      kind: 'beam',
      mesh: beamGroup,
      mat: outerMat,
      coreMat,
      life: 0.34,
      maxLife: 0.34,
    });

    this._addShake(0.14);
    this._spawnBurst(x2, y2, z2, color, 10, 4.2, 0.075, 11);
  }

  _spawnCallout(x, y, z, text, color) {
    const sprite = makeCalloutSprite(text, color);
    sprite.position.set(x, y + 0.9, z);
    this.group.add(sprite);
    this.effects.push({
      kind: 'callout',
      mesh: sprite,
      mat: sprite.material,
      life: 1.05,
      maxLife: 1.05,
    });
  }

  _spawnRagdoll(ev) {
    // Hilarious tumbling mini-stickman corpse launched on KO!
    const group = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(ev.targetColor || ev.color || '#ffffff'),
      roughness: 0.3,
    });
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.28, 5, 8), mat);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), mat);
    head.position.y = 0.38;
    const limbGeo = new THREE.CapsuleGeometry(0.045, 0.26, 4, 6);
    const l1 = new THREE.Mesh(limbGeo, mat);
    l1.position.set(0.18, 0.12, 0);
    l1.rotation.z = -1.1;
    const l2 = new THREE.Mesh(limbGeo, mat);
    l2.position.set(-0.18, 0.12, 0);
    l2.rotation.z = 1.1;
    const l3 = new THREE.Mesh(limbGeo, mat);
    l3.position.set(0.12, -0.28, 0);
    l3.rotation.z = -0.45;
    const l4 = new THREE.Mesh(limbGeo, mat);
    l4.position.set(-0.12, -0.28, 0);
    l4.rotation.z = 0.45;
    group.add(torso, head, l1, l2, l3, l4);
    group.position.set(ev.x, ev.y + 0.3, ev.z);
    this.group.add(group);

    this.ragdolls.push({
      mesh: group,
      vx: (ev.vx || 0) * 1.1 + (Math.random() - 0.5) * 3.0,
      vy: Math.max(4.5, ev.vy || 5.2),
      vz: (ev.vz || 0) * 1.1 + (Math.random() - 0.5) * 3.0,
      wx: (Math.random() - 0.5) * 14,
      wy: (Math.random() - 0.5) * 12,
      wz: (Math.random() - 0.5) * 14,
      color: ev.targetColor || ev.color || '#ffffff',
      life: 1.05,
    });
  }

  // -------------------------------------------------------------------------
  // Projectile Visual Creation
  // -------------------------------------------------------------------------

  _createProjectileVisual(b) {
    const container = new THREE.Group();

    if (b.kind === 'rocket') {
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.075, 0.075, 0.44, 8),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.5, roughness: 0.3 })
      );
      body.rotation.x = Math.PI / 2;
      const tip = new THREE.Mesh(
        new THREE.ConeGeometry(0.088, 0.22, 8),
        new THREE.MeshBasicMaterial({ color: 0xef4444 })
      );
      tip.rotation.x = Math.PI / 2;
      tip.position.z = 0.31;
      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.08, 0.36, 8),
        new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.9 })
      );
      flame.rotation.x = -Math.PI / 2;
      flame.position.z = -0.36;
      container.add(body, tip, flame);
      return { container, flame, kind: b.kind, trailTimer: 0 };
    }

    if (b.kind === 'grenade' || b.kind === 'cluster' || b.kind === 'bomblet') {
      const rad = b.kind === 'bomblet' ? 0.14 : 0.2;
      const shell = new THREE.Mesh(
        new THREE.DodecahedronGeometry(rad, 0),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.5 })
      );
      const glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(b.color) });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(rad * 0.95, 0.04, 6, 12), glowMat);
      container.add(shell, ring);
      return { container, glowMat, kind: b.kind, trailTimer: 0 };
    }

    if (b.kind === 'shockwave') {
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
      });
      const torus = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.08, 8, 22), ringMat);
      const inner = new THREE.Mesh(
        new THREE.TorusGeometry(0.42, 0.05, 6, 18),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75 })
      );
      container.add(torus, inner);
      return { container, ringMat, kind: b.kind, trailTimer: 0 };
    }

    // Standard bullet / rapid / shotgun pellet
    const rad = b.kind === 'pellet' ? 0.075 : 0.105;
    const bolt = new THREE.Mesh(
      new THREE.SphereGeometry(rad, 8, 8),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(b.color) })
    );
    const trail = new THREE.Mesh(
      new THREE.CylinderGeometry(rad * 0.35, rad * 0.75, b.kind === 'pellet' ? 0.32 : 0.52, 6),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 })
    );
    trail.rotation.x = Math.PI / 2;
    trail.position.z = -0.24;
    container.add(bolt, trail);
    return { container, kind: b.kind, trailTimer: 0 };
  }

  // -------------------------------------------------------------------------
  // Apply Authoritative State Snapshot (30Hz)
  // -------------------------------------------------------------------------

  applyState(state) {
    const activePlayerIds = new Set();

    for (const p of state.players) {
      activePlayerIds.add(p.id);
      let vis = this.playerVisuals.get(p.id);
      if (!vis) {
        vis = createStickmanVisual(p, p.id === this.selfPlayerId);
        vis.root.position.set(p.x, 0, p.z);
        vis.body.position.y = p.y;
        vis.body.rotation.y = p.yaw;
        this.group.add(vis.root);
        this.playerVisuals.set(p.id, vis);
      }

      vis.root.visible = p.alive;
      vis.targetX = p.x;
      vis.targetY = p.y;
      vis.targetZ = p.z;
      vis.targetYaw = p.yaw;
      vis.vx = p.vx || 0;
      vis.vy = p.vy || 0;
      vis.vz = p.vz || 0;
      vis.turn = p.turn || 0;
      vis.wasGrounded = vis.grounded;
      vis.grounded = p.grounded !== undefined ? p.grounded : p.y <= 0.08;
      vis.hasGun = p.hasGun;
      vis.weaponType = p.weaponType || 'pistol';
      vis.animPhase = p.animPhase || 0;
      vis.recoil = p.recoil || 0;
      vis.recoilPitch = p.recoilPitch || 0;
      vis.tumble = p.tumble || 0;

      // Landing squash detection!
      if (!vis.wasGrounded && vis.grounded) {
        vis.squashY = 0.74;
      }

      // Weapon visuals
      for (const [wKey, mesh] of Object.entries(vis.heldWeapons)) {
        mesh.visible = p.hasGun && vis.weaponType === wKey;
      }

      // Position weapon mount specifically for Rocket Launcher (shoulder-mounted!) vs Rifle/Pistol
      if (vis.weaponType === 'rocket') {
        vis.weaponMount.position.set(-0.22, 0.84, 0.08);
      } else if (vis.weaponType === 'pistol') {
        vis.weaponMount.position.set(-0.1, 0.65, 0.3);
      } else {
        vis.weaponMount.position.set(-0.08, 0.62, 0.28);
      }

      // Tint self aim guide to match current weapon!
      if (vis.aimLineMat) {
        const wDef = p.hasGun ? WEAPONS[vis.weaponType] : null;
        vis.aimLineMat.color.set(wDef ? wDef.color : p.color);
        vis.aimLineMat.opacity = p.hasGun ? 0.36 : 0.16;
      }

      // Hit flash
      if (p.hitFlash > 0) {
        vis.mat.emissive.setHex(0xffffff);
        vis.mat.emissiveIntensity = 0.75;
      } else {
        vis.mat.emissive.setHex(0x000000);
        vis.mat.emissiveIntensity = 0;
      }

      // Floating HP / Weapon label update
      const labelKey = `${p.name}|${p.hp}|${p.weaponType}|${p.ammo}|${p.hasGun}`;
      if (vis.lastLabelKey !== labelKey) {
        vis.lastLabelKey = labelKey;
        const nextTex = makeLabelTexture(
          p.name, p.color, p.hp, p.maxHp, p.id === this.selfPlayerId,
          p.weaponType, p.ammo, p.hasGun
        );
        vis.labelSprite.material.map.dispose();
        vis.labelSprite.material.map = nextTex;
        vis.labelSprite.material.needsUpdate = true;
      }
    }

    for (const [id, vis] of this.playerVisuals.entries()) {
      if (!activePlayerIds.has(id)) {
        this.group.remove(vis.root);
        this.playerVisuals.delete(id);
      }
    }

    // Sync dropped weapons
    const activeGunIds = new Set();
    for (const g of state.guns) {
      activeGunIds.add(g.id);
      let gv = this.gunVisuals.get(g.id);
      if (!gv) {
        const def = WEAPONS[g.type] || WEAPONS.pistol;
        const container = new THREE.Group();
        const mesh = createGunMesh(g.type);
        mesh.position.y = 0.34;
        mesh.scale.setScalar(g.type === 'pistol' ? 1.35 : 1.5);
        container.add(mesh);

        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.36, 0.5, 24),
          new THREE.MeshBasicMaterial({
            color: new THREE.Color(def.color),
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.9,
          })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.03;
        container.add(ring);

        // Beacon beam & floating name tag for non-pistol power weapons!
        let tag = null;
        if (g.type !== 'pistol') {
          tag = new THREE.Sprite(getWeaponTagMaterial(g.type));
          tag.position.set(0, 1.02, 0);
          tag.scale.set(1.42, 0.42, 1);
          container.add(tag);

          const beam = new THREE.Mesh(
            new THREE.CylinderGeometry(0.06, 0.36, 1.5, 10, 1, true),
            new THREE.MeshBasicMaterial({
              color: new THREE.Color(def.color),
              transparent: true,
              opacity: 0.16,
              side: THREE.DoubleSide,
              depthWrite: false,
            })
          );
          beam.position.y = 0.75;
          container.add(beam);
        }

        this.group.add(container);
        gv = { container, mesh, ring, tag, type: g.type };
        this.gunVisuals.set(g.id, gv);
      }
      gv.container.position.set(g.x, g.y, g.z);
      gv.mesh.rotation.y = g.rotY;
      gv.mesh.position.y = g.grounded ? 0.36 + Math.sin(this.time * 4.2 + g.x) * 0.08 : 0.34;
      gv.ring.visible = g.grounded;
      if (gv.ring.visible) {
        const pulse = 1 + Math.sin(this.time * 5.0) * 0.1;
        gv.ring.scale.setScalar(pulse);
      }
    }

    for (const [id, gv] of this.gunVisuals.entries()) {
      if (!activeGunIds.has(id)) {
        this.group.remove(gv.container);
        this.gunVisuals.delete(id);
      }
    }

    // Sync projectiles
    const activeBulletIds = new Set();
    for (const b of state.bullets) {
      activeBulletIds.add(b.id);
      let bv = this.bulletVisuals.get(b.id);
      if (!bv) {
        bv = this._createProjectileVisual(b);
        this.group.add(bv.container);
        this.bulletVisuals.set(b.id, bv);
      }
      bv.container.position.set(b.x, b.y, b.z);
      if (b.kind === 'shockwave') {
        const progress = b.maxLife ? 1 - Math.max(0, b.life / b.maxLife) : 0.5;
        const sc = 0.65 + progress * ((b.waveRadius || 2.0) * 1.15);
        bv.container.scale.set(sc, sc * 0.85, sc);
        bv.container.rotation.y = Math.atan2(b.vx, b.vz);
        if (bv.ringMat) bv.ringMat.opacity = Math.max(0.15, 0.9 * (1 - progress * 0.7));
      } else if (b.kind === 'grenade' || b.kind === 'cluster' || b.kind === 'bomblet') {
        bv.container.rotation.x += 0.25;
        bv.container.rotation.z += 0.18;
      } else {
        bv.container.rotation.y = Math.atan2(b.vx, b.vz);
        const horiz = Math.hypot(b.vx, b.vz) || 1;
        bv.container.rotation.x = -Math.atan2(b.vy || 0, horiz);
      }
    }

    for (const [id, bv] of this.bulletVisuals.entries()) {
      if (!activeBulletIds.has(id)) {
        this.group.remove(bv.container);
        this.bulletVisuals.delete(id);
      }
    }

    // Sync destructible cover barrier chunk HPs
    if (state.chunkHps && this.chunkVisuals.length > 0) {
      for (let i = 0; i < this.chunkVisuals.length; i++) {
        const cv = this.chunkVisuals[i];
        const hp = state.chunkHps[i];
        if (hp === undefined || hp === cv.lastHp) continue;
        cv.lastHp = hp;
        if (hp <= 0) {
          cv.mesh.visible = false;
        } else {
          cv.mesh.visible = true;
          const ratio = Math.max(0.25, hp / cv.maxHp);
          cv.mesh.scale.y = cv.baseScaleY * (0.72 + 0.28 * ratio);
          cv.mat.color.setScalar(0.55 + 0.45 * ratio);
        }
      }
    }

    // Sync changed Jenga blocks (delta-from-initial)
    for (const entry of state.blocks || []) {
      const [idx, x, y, z, rx, ry, rz, detached, wobble, hpRatio] = entry;
      const bv = this.blockVisuals[idx];
      if (!bv) continue;
      bv.targetX = x;
      bv.targetY = y;
      bv.targetZ = z;
      bv.targetRx = rx;
      bv.targetRy = ry;
      bv.targetRz = rz;
      bv.detached = detached === 1;
      bv.wobble = wobble;
      if (bv.hpRatio !== hpRatio) {
        bv.hpRatio = hpRatio;
        // Darken / warm-tint damaged blocks slightly so cracks/damage read clearly
        const shade = 0.75 + 0.25 * hpRatio;
        bv.mat.color.setRGB(shade, shade * (0.9 + 0.1 * hpRatio), shade * (0.85 + 0.15 * hpRatio));
      }
    }

    // Handle authoritative events for juicy VFX, Audio & Kill Feed!
    for (const ev of state.events || []) {
      if (this.callbacks.onGameEvent) {
        this.callbacks.onGameEvent(ev);
      }

      switch (ev.type) {
        case 'land':
          this._spawnBurst(ev.x, 0.08, ev.z, 0xe2e8f0, 8, 2.2, 0.065);
          sound.playLand();
          break;
        case 'jump': {
          const vis = this.playerVisuals.get(ev.playerId);
          if (vis) vis.squashY = 1.32;
          if (ev.playerId === this.selfPlayerId) sound.playJump();
          this._spawnBurst(ev.x, 0.05, ev.z, 0xcbd5e1, 6, 1.8, 0.055);
          break;
        }
        case 'pickup':
          this._spawnBurst(ev.x, ev.y + 0.5, ev.z, ev.color || 0x38bdf8, 14, 3.2, 0.075);
          sound.playPickup(ev.weaponType);
          if (ev.weaponType && ev.weaponType !== 'pistol') {
            const wDef = WEAPONS[ev.weaponType];
            if (wDef) this._spawnCallout(ev.x, ev.y + 0.7, ev.z, `${wDef.icon} ${wDef.shortName}!`, wDef.color);
          }
          break;
        case 'bonus_drop':
          sound.playSupplyDrop();
          break;
        case 'shoot': {
          const vis = this.playerVisuals.get(ev.playerId);
          if (vis) vis.flashTimer = 0.07;
          this._spawnBurst(ev.x, ev.y, ev.z, ev.color, ev.weaponId === 'shotgun' ? 9 : 5, 2.5, 0.06);
          sound.playWeaponFire(ev.weaponId);
          if (ev.weaponId === 'rocket' || ev.weaponId === 'shotgun' || ev.weaponId === 'shockwave') {
            this._addShake(0.08);
          }
          break;
        }
        case 'rail_beam':
          this._spawnRailBeam(ev.x1, ev.y1, ev.z1, ev.x2, ev.y2, ev.z2, ev.color);
          break;
        case 'grenade_bounce':
          this._spawnBurst(ev.x, ev.y, ev.z, 0x86efac, 4, 1.4, 0.045);
          sound.playBounce();
          break;
        case 'explosion':
          this._spawnExplosion(ev.x, ev.y, ev.z, ev.radius || 3.0, ev.color || '#ff6b35', ev.kind);
          sound.playExplosion(ev.kind === 'mini_explosion' ? 0.65 : 1.0);
          break;
        case 'wall_hit':
          this._spawnBurst(ev.x, ev.y, ev.z, ev.destroyed ? 0x94a3b8 : 0xfbbf24, ev.destroyed ? 14 : 7, ev.destroyed ? 3.8 : 2.6, ev.destroyed ? 0.08 : 0.055);
          break;
        case 'block_hit':
          this._spawnWoodSplinters(ev.x, ev.y, ev.z, 4);
          sound.playWoodClack(0.5);
          break;
        case 'block_break':
          this._spawnWoodSplinters(ev.x, ev.y, ev.z, 9);
          sound.playWoodBreak();
          break;
        case 'block_clack':
          sound.playWoodClack(ev.intensity || 0.5);
          break;
        case 'tower_collapse':
          this._spawnWoodSplinters(ev.x, ev.y, ev.z, 16);
          this._spawnBurst(ev.x, 0.35, ev.z, 0xe2e8f0, 14, 3.6, 0.14, 4.0);
          this._addShake(0.28);
          this._spawnCallout(ev.x, ev.y + 0.6, ev.z, 'TIMBER!!', '#fbbf24');
          sound.playTowerCollapse();
          break;
        case 'block_crush':
          this._spawnWoodSplinters(ev.x, ev.y, ev.z, 10);
          this._spawnBurst(ev.x, ev.y, ev.z, '#f97316', 12, 3.8, 0.085);
          this._spawnCallout(ev.x, ev.y + 0.4, ev.z, 'SMASH!', '#fb923c');
          sound.playCrush();
          break;
        case 'hit':
          this._spawnBurst(ev.x, ev.y, ev.z, ev.color, 10, 3.2, 0.075);
          sound.playHit();
          break;
        case 'elim':
          this._spawnBurst(ev.x, ev.y, ev.z, ev.targetColor || ev.color, 26, 5.2, 0.11);
          this._spawnRagdoll(ev);
          this._addShake(0.24);
          this._spawnCallout(
            ev.x,
            ev.y + 0.5,
            ev.z,
            ev.cause === 'tower' ? 'CRUSHED!!' : ev.cause === 'explosion' ? 'BOOM KO!' : 'K.O.!',
            ev.cause === 'tower' ? '#facc15' : '#f87171'
          );
          sound.playElim();
          break;
        case 'round_over':
          sound.playWin();
          break;
        default:
          break;
      }
    }
  }

  // -------------------------------------------------------------------------
  // 60fps Fluid Procedural Character Animation & VFX Update
  // -------------------------------------------------------------------------

  update(dt) {
    this.time += dt;
    const smooth = Math.min(1, dt * 19);

    // Board micro-shake on big impacts (local to this.group so AR anchor is untouched)
    if (this.shakeIntensity > 0.002) {
      this.group.position.set(
        (Math.random() - 0.5) * this.shakeIntensity,
        (Math.random() - 0.5) * this.shakeIntensity * 0.5,
        (Math.random() - 0.5) * this.shakeIntensity
      );
      this.shakeIntensity *= Math.max(0, 1 - dt * 11.5);
    } else {
      this.group.position.set(0, 0, 0);
      this.shakeIntensity = 0;
    }

    // Animate Stickmen (fluid stride, knees, squash & stretch, lean/bank, fluttering headband, recoil!)
    for (const vis of this.playerVisuals.values()) {
      vis.root.position.x += (vis.targetX - vis.root.position.x) * smooth;
      vis.root.position.z += (vis.targetZ - vis.root.position.z) * smooth;
      vis.body.position.y += (vis.targetY - vis.body.position.y) * smooth;

      let diff = vis.targetYaw - vis.body.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      vis.body.rotation.y += diff * smooth;

      if (vis.aimGuide) {
        vis.aimGuide.rotation.y = vis.body.rotation.y;
      }

      // Dynamic shadow scale with jump height
      const heightScale = Math.max(0.35, 1 - vis.body.position.y * 0.22);
      vis.shadow.scale.setScalar(heightScale);

      // Squash & stretch spring recovery
      vis.squashY += (1 - vis.squashY) * Math.min(1, dt * 14);
      const invSqrt = 1 / Math.sqrt(Math.max(0.55, vis.squashY));
      vis.squashGroup.scale.set(invSqrt, vis.squashY, invSqrt);

      // Compute forward speed relative to facing direction
      const speed = Math.hypot(vis.vx, vis.vz);
      const fwdX = Math.sin(vis.body.rotation.y);
      const fwdZ = Math.cos(vis.body.rotation.y);
      const fwdVel = vis.vx * fwdX + vis.vz * fwdZ;
      const runFactor = Math.min(1, speed / 4.8);

      // Body lean forward when running, bank sideways when turning, pitch back on recoil or tumble!
      const targetPitch =
        vis.tumble > 0.05
          ? -vis.tumble * 0.85
          : (fwdVel * 0.055) - (vis.recoil * 0.26);
      const targetRoll = -vis.turn * runFactor * 0.22;
      vis.leanGroup.rotation.x += (targetPitch - vis.leanGroup.rotation.x) * Math.min(1, dt * 14);
      vis.leanGroup.rotation.z += (targetRoll - vis.leanGroup.rotation.z) * Math.min(1, dt * 14);

      // Vertical run bounce & idle breathing
      if (vis.grounded) {
        const runBob = Math.abs(Math.sin(vis.animPhase)) * 0.085 * runFactor;
        const idleBreath = Math.sin(this.time * 3.4 + vis.targetX) * 0.018 * (1 - runFactor);
        vis.hipsGroup.position.y = runBob + idleBreath;
      } else {
        vis.hipsGroup.position.y *= Math.max(0, 1 - dt * 10);
      }

      // Expressive head subtle bob & counter-stabilize
      vis.headGroup.rotation.x = -vis.leanGroup.rotation.x * 0.35;

      // Fluttering headband tails!
      const flutter = Math.sin(this.time * (9 + speed * 3.2)) * (0.14 + runFactor * 0.32);
      const lift = Math.max(-0.55, Math.min(0.65, -vis.vy * 0.08 + runFactor * 0.35));
      vis.tailLPivot.rotation.x = lift + flutter * 0.5;
      vis.tailLPivot.rotation.y = 0.22 + flutter;
      vis.tailRPivot.rotation.x = lift - flutter * 0.45;
      vis.tailRPivot.rotation.y = -0.22 - flutter * 0.9;

      // Articulated 2-segment legs (thigh + natural knee bend!)
      if (!vis.grounded || vis.body.position.y > 0.15) {
        if (vis.tumble > 0.1) {
          // Wild knockback flail!
          const flail = Math.sin(this.time * 24) * 0.95;
          vis.leftLeg.hipPivot.rotation.x = flail;
          vis.leftLeg.kneePivot.rotation.x = 0.65;
          vis.rightLeg.hipPivot.rotation.x = -flail;
          vis.rightLeg.kneePivot.rotation.x = 0.65;
        } else {
          // Athletic jump tuck pose
          vis.leftLeg.hipPivot.rotation.x = -0.62;
          vis.leftLeg.kneePivot.rotation.x = 0.95;
          vis.rightLeg.hipPivot.rotation.x = 0.38;
          vis.rightLeg.kneePivot.rotation.x = 0.35;
        }
      } else if (runFactor > 0.08) {
        const sL = Math.sin(vis.animPhase);
        const sR = Math.sin(vis.animPhase + Math.PI);
        vis.leftLeg.hipPivot.rotation.x = sL * 0.85 * runFactor;
        vis.leftLeg.kneePivot.rotation.x = Math.max(0, -sL) * 1.15 * runFactor;
        vis.rightLeg.hipPivot.rotation.x = sR * 0.85 * runFactor;
        vis.rightLeg.kneePivot.rotation.x = Math.max(0, -sR) * 1.15 * runFactor;
      } else {
        // Relaxed athletic ready stance
        vis.leftLeg.hipPivot.rotation.x *= 0.8;
        vis.leftLeg.kneePivot.rotation.x = 0.1;
        vis.rightLeg.hipPivot.rotation.x *= 0.8;
        vis.rightLeg.kneePivot.rotation.x = 0.1;
      }

      // Articulated 2-segment arms + weapon recoil & upward barrel climb pitch!
      const recoilKick = vis.recoil;
      const recoilPitch = vis.recoilPitch || 0;
      if (vis.tumble > 0.15) {
        const wave = Math.sin(this.time * 26) * 0.8;
        vis.leftArm.shoulderPivot.rotation.set(-2.3 + wave, 0, 0.65);
        vis.leftArm.elbowPivot.rotation.x = -0.4;
        vis.rightArm.shoulderPivot.rotation.set(-2.3 - wave, 0, -0.65);
        vis.rightArm.elbowPivot.rotation.x = -0.4;
      } else if (vis.hasGun) {
        if (vis.weaponType === 'rocket') {
          vis.rightArm.shoulderPivot.rotation.set(-1.95 - recoilKick * 0.35 - recoilPitch * 0.55, -0.15, -0.12);
          vis.rightArm.elbowPivot.rotation.x = -0.9;
          vis.leftArm.shoulderPivot.rotation.set(-1.55 - recoilKick * 0.25 - recoilPitch * 0.45, 0.55, 0.15);
          vis.leftArm.elbowPivot.rotation.x = -0.65;
        } else {
          vis.leftArm.shoulderPivot.rotation.set(-1.3 - recoilKick * 0.32 - recoilPitch * 0.65, 0.34, 0.08);
          vis.leftArm.elbowPivot.rotation.x = -0.45;
          vis.rightArm.shoulderPivot.rotation.set(-1.35 - recoilKick * 0.32 - recoilPitch * 0.65, -0.22, -0.06);
          vis.rightArm.elbowPivot.rotation.x = -0.35;
        }
        vis.weaponMount.rotation.x = -recoilKick * 0.32 - recoilPitch * 0.85;
        vis.weaponMount.position.z = (vis.weaponType === 'rocket' ? 0.08 : 0.28) - recoilKick * 0.14;
      } else {
        // Natural athletic arm pump
        const swing = Math.sin(vis.animPhase) * 0.78 * runFactor;
        vis.leftArm.shoulderPivot.rotation.set(-swing, 0, 0.12);
        vis.leftArm.elbowPivot.rotation.x = -0.35 - Math.max(0, swing) * 0.65;
        vis.rightArm.shoulderPivot.rotation.set(swing, 0, -0.12);
        vis.rightArm.elbowPivot.rotation.x = -0.35 - Math.max(0, -swing) * 0.65;
      }

      // Muzzle flash decay
      if (vis.flashTimer > 0) {
        vis.flashTimer -= dt;
        vis.muzzleFlashMat.opacity = Math.max(0, vis.flashTimer / 0.07);
        vis.muzzleFlash.scale.setScalar(0.75 + Math.random() * 0.65);
        vis.muzzleFlash.rotation.z += dt * 25;
      } else {
        vis.muzzleFlashMat.opacity = 0;
      }
    }

    // Interpolate Jenga blocks smoothly + apply danger wobble to precarious intact blocks!
    const blkSmooth = Math.min(1, dt * 22);
    for (const bv of this.blockVisuals) {
      if (!bv) continue;
      if (!bv.detached && bv.wobble === 0) continue;

      bv.mesh.position.x += (bv.targetX - bv.mesh.position.x) * blkSmooth;
      bv.mesh.position.y += (bv.targetY - bv.mesh.position.y) * blkSmooth;
      bv.mesh.position.z += (bv.targetZ - bv.mesh.position.z) * blkSmooth;

      bv.mesh.rotation.x += (bv.targetRx - bv.mesh.rotation.x) * blkSmooth;
      bv.mesh.rotation.y += (bv.targetRy - bv.mesh.rotation.y) * blkSmooth;
      bv.mesh.rotation.z += (bv.targetRz - bv.mesh.rotation.z) * blkSmooth;

      if (!bv.detached && bv.wobble > 0) {
        const jig = Math.sin(this.time * 24 + bv.idx * 1.7) * bv.wobble * 0.045;
        bv.mesh.rotation.z = bv.targetRz + jig;
        bv.mesh.rotation.x = bv.targetRx + jig * 0.6;
        bv.mat.emissive.setHex(0xd97706);
        bv.mat.emissiveIntensity = 0.14 * bv.wobble * (0.5 + 0.5 * Math.sin(this.time * 12));
      } else {
        bv.mat.emissive.setHex(0x000000);
        bv.mat.emissiveIntensity = 0;
      }
    }

    // Rocket & Grenade live smoke/spark trails!
    for (const bv of this.bulletVisuals.values()) {
      if (bv.kind === 'rocket') {
        bv.trailTimer += dt;
        if (bv.flame) {
          bv.flame.scale.setScalar(0.8 + Math.random() * 0.45);
        }
        if (bv.trailTimer >= 0.025) {
          bv.trailTimer = 0;
          const p = bv.container.position;
          const smokeMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.65 });
          const puff = new THREE.Mesh(this._sphereGeo, smokeMat);
          puff.scale.setScalar(0.12);
          puff.position.set(p.x, p.y, p.z);
          this.group.add(puff);
          this.particles.push({
            mesh: puff,
            vx: (Math.random() - 0.5) * 0.7,
            vy: 0.4 + Math.random() * 0.5,
            vz: (Math.random() - 0.5) * 0.7,
            gravity: -0.5,
            life: 0.38,
            maxLife: 0.38,
            grow: 1.5,
          });
        }
      } else if (bv.kind === 'grenade' || bv.kind === 'cluster' || bv.kind === 'bomblet') {
        if (bv.glowMat) {
          const blink = Math.sin(this.time * 28) > 0;
          bv.glowMat.color.setHex(blink ? 0xffffff : bv.kind === 'grenade' ? 0x22c55e : 0xf97316);
        }
      }
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.group.remove(pt.mesh);
        pt.mesh.material.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      pt.vy -= (pt.gravity !== undefined ? pt.gravity : 9.5) * dt;
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y = Math.max(0.03, pt.mesh.position.y + pt.vy * dt);
      pt.mesh.position.z += pt.vz * dt;
      if (pt.spin) {
        pt.mesh.rotation.x += pt.spin * dt;
        pt.mesh.rotation.y += pt.spin * 0.8 * dt;
      }
      if (pt.grow) {
        pt.mesh.scale.multiplyScalar(1 + pt.grow * dt);
      }
      pt.mesh.material.opacity = Math.max(0, pt.life / pt.maxLife);
    }

    // Update composite effects (fireballs, shockwave rings, rail beams, callouts)
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.life -= dt;
      if (fx.life <= 0) {
        this.group.remove(fx.mesh);
        if (fx.mat && fx.mat.map) fx.mat.map.dispose();
        if (fx.mat) fx.mat.dispose();
        if (fx.coreMat) fx.coreMat.dispose();
        this.effects.splice(i, 1);
        continue;
      }
      const t = 1 - fx.life / fx.maxLife;
      if (fx.kind === 'fireball') {
        const s = 0.25 + Math.sin(t * Math.PI * 0.65) * fx.maxScale;
        fx.mesh.scale.setScalar(s);
        fx.mat.color.copy(fx.c0).lerp(fx.c1, Math.min(1, t * 1.8));
        fx.mat.opacity = Math.max(0, 1 - t * t);
      } else if (fx.kind === 'ring') {
        const s = 0.35 + (1 - Math.pow(1 - t, 2.4)) * fx.maxScale;
        fx.mesh.scale.setScalar(s);
        fx.mat.opacity = Math.max(0, (1 - t) * 0.9);
      } else if (fx.kind === 'beam') {
        const shrink = Math.max(0.05, 1 - t);
        fx.mesh.scale.set(shrink, 1, shrink);
        fx.mat.opacity = shrink * 0.8;
        if (fx.coreMat) fx.coreMat.opacity = shrink;
      } else if (fx.kind === 'callout') {
        fx.mesh.position.y += dt * 1.15;
        const pop = t < 0.18 ? 0.5 + (t / 0.18) * 0.65 : 1.15 - (t - 0.18) * 0.18;
        fx.mesh.scale.set(2.1 * pop, 0.65 * pop, 1);
        fx.mat.opacity = t > 0.65 ? Math.max(0, 1 - (t - 0.65) / 0.35) : 1;
      }
    }

    // Update tumbling KO ragdolls!
    for (let i = this.ragdolls.length - 1; i >= 0; i--) {
      const r = this.ragdolls[i];
      r.life -= dt;
      if (r.life <= 0) {
        this._spawnBurst(r.mesh.position.x, r.mesh.position.y, r.mesh.position.z, r.color, 12, 3.6, 0.08);
        this.group.remove(r.mesh);
        this.ragdolls.splice(i, 1);
        continue;
      }
      r.vy -= 18.0 * dt;
      r.mesh.position.x += r.vx * dt;
      r.mesh.position.y += r.vy * dt;
      r.mesh.position.z += r.vz * dt;
      if (r.mesh.position.y < 0.22) {
        r.mesh.position.y = 0.22;
        r.vy = Math.abs(r.vy) * 0.45;
        r.vx *= 0.72;
        r.vz *= 0.72;
      }
      r.mesh.rotation.x += r.wx * dt;
      r.mesh.rotation.y += r.wy * dt;
      r.mesh.rotation.z += r.wz * dt;
    }
  }

  dispose() {
    this.boardRoot.remove(this.group);
  }
}
