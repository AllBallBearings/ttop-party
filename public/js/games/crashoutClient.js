import * as THREE from '../../vendor/three/three.module.js';
import { sound } from '../audio.js';
import { cars, courses, elevation } from '../shared/crashoutCourses.js';
import { Batch, makeBoard, makeBackdrop, makeSky, carMesh } from './crashoutArt.js';
import { CrashoutHud } from './crashoutHud.js';

function contactShadow() {
  const data = new Uint8Array(64 * 64);
  for (let i = 0; i < data.length; i++) {
    const x = Math.abs((i % 64 - 31.5) / 32), z = Math.abs((Math.floor(i / 64) - 31.5) / 32);
    data[i] = 255 * Math.max(0, 1 - (x ** 4 + z ** 6)) ** 2;
  }
  const texture = new THREE.DataTexture(data, 64, 64, THREE.RedFormat);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const SCALE = .125;
// At 1x the city block spans 10 cm. Its crossroads are the local origin.
const TABLE_SCALE = .04;
const paints = [0x41afe6, 0xf6d06b, 0xe2edf6, 0x30bc93, 0xd46854, 0x9980d4];
const clamp = (x, min, max) => Math.min(max, Math.max(min, x));

function remove(object) {
  if (!object) return;
  object.removeFromParent();
  object.traverse(child => {
    child.geometry?.dispose();
    child.material?.dispose();
  });
}

function marker(tint) {
  const b = new Batch();
  for (let i = 0; i < 4; i++) {
    for (const side of [-1, 1]) b.box(side * i * .23, i * .13, i * .23, .41, .17, .41, tint);
  }
  return b.mesh();
}

// In Three coordinates the runway starts on +Z. Viewed from above, a
// quarter-turn about the surface normal sends +Z to QR-right (+X).
export function orientCrashout(root, preview, alignment, boardScale = 1) {
  root.quaternion.identity();
  root.position.set(0, 0, 0);
  root.scale.setScalar(preview ? SCALE : TABLE_SCALE);
  if (preview) return;
  if (alignment) {
    root.quaternion.fromArray(alignment.rotation);
    // The QR center correction is physical. Scaling the game around it
    // must never scale the correction itself (one marker = two units at 1x).
    if (alignment.offset) root.position.fromArray(alignment.offset).multiplyScalar(2 / boardScale);
    root.scale.multiplyScalar(alignment.scale ?? 1);
  }
  root.rotateY(Math.PI / 2);
}

export class CrashoutClient {
  constructor(boardRoot, config, self, { sendAction, isPreview, getSurfaceAlignment, getBoardScale }) {
    this.hud = new CrashoutHud(self, config.host, sendAction);
    this.isPreview = isPreview;
    this.getSurfaceAlignment = getSurfaceAlignment;
    this.getBoardScale = getBoardScale;
    this.root = new THREE.Group();
    this.controlRoot = this.root; // camera-relative aftertouch follows the course
    this.root.name = 'Crashout';
    this.root.scale.setScalar(SCALE);
    boardRoot.add(this.root);
    this.backdrop = makeBackdrop();
    this.sky = makeSky();
    this.root.add(this.sky);
    this.target = marker(0xffcc21);
    this.arrow = marker(0x46ffdf);
    this.root.add(this.backdrop, this.target, this.arrow);
    this.previewView = { eye: new THREE.Vector3(), target: new THREE.Vector3(), sky: 0xacdafa, fog: new THREE.FogExp2(0xb6dcf3, .053) };
    this.vehicles = [];
    this.fx = [];
    this.shade = contactShadow();
    this.clock = 0;
  }

  getHudPlayers() { return null; }

  buildVehicle(i, spec, target) {
    remove(this.vehicles[i]?.group);
    const group = new THREE.Group();
    if (!i) group.name = 'Crashout player';
    this.root.add(group);
    const paint = spec.paint ?? (target ? 0xffa726 : paints[i % paints.length]);
    const simple = new Batch();
    simple.box(0, .55, 0, spec.width, .85, spec.length, paint);
    simple.box(0, 1.2, 0, spec.width * .85, .55, spec.length * .55, 0x273952);
    const fallback = simple.mesh();
    group.add(fallback);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(spec.width * 1.68, spec.length * 1.37),
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, uniforms: { shade: { value: this.shade } },
        vertexShader: 'varying vec2 st; void main(){ st=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: 'uniform sampler2D shade; varying vec2 st; void main(){ gl_FragColor=vec4(.02,.04,.11,.86*texture2D(shade,st).r); }',
      }));
    shadow.rotation.x = -Math.PI / 2;
    group.add(shadow);
    const v = { group, shadow, mesh: fallback };
    this.vehicles[i] = v;
    carMesh(spec, paint).then(mesh => {
      if (!group.parent) return remove(mesh);
      remove(fallback);
      v.mesh = mesh;
      group.add(mesh);
    }).catch(err => console.warn('Crashout using simplified body', err));
  }

  applyState(s) {
    const prev = this.state;
    this.state = s;
    this.controlLabels = this.hud.apply(s);
    if (prev?.course !== s.course) {
      remove(this.board);
      for (const v of this.vehicles) remove(v.group);
      this.vehicles = [];
      this.course = courses[s.course];
      this.board = makeBoard(this.course, s.course);
      this.root.add(this.board);
      this.course.traffic.forEach((l, i) => this.buildVehicle(i + 1, l.spec, l.target));
    }
    if (prev?.course !== s.course || prev?.car !== s.car) this.buildVehicle(0, cars[s.car]);
    if (prev?.turn !== s.turn || s.frame < prev.frame || prev.course !== s.course) {
      this.previous = null;
      this.clearFx();
    } else if (prev.frame !== s.frame) this.previous = prev;
    if (prev?.frame !== s.frame) {
      this.blend = 0;
      for (const [x, z, radius] of s.events) this.burst(x, z, radius);
      if (s.stage === 'driving' && prev?.stage !== 'driving') sound.playNotes([[220], [330], [440]], { gain: .05 });
      if (s.targetDown && !prev?.targetDown) sound.playNotes([[523], [784]], { gain: .06 });
    }
    if (s.phase === 'round_over' && prev?.phase === 'crash') sound.playWin();
  }

  burst(x, z, radius) {
    if (this.fx.length >= 12) return;
    if (radius) sound.playExplosion(.85);
    else if (this.fx.length < 3) sound.playCrush();
    const b = new Batch();
    for (let i = 0; i < 16; i++) {
      const angle = i * 2.4, r = .35 + (i % 4) * .17;
      const size = radius ? .23 : .14;
      b.box(r * Math.cos(angle), (i % 5) * .1, r * Math.sin(angle), size, size, size,
        [0xff4d22, 0xff962c, 0xffe445, 0xfff1c4][i % 4]);
    }
    const mesh = b.mesh();
    mesh.position.set(x, .85, -z);
    this.root.add(mesh);
    this.fx.push({ mesh, age: 0, radius });
  }

  clearFx() {
    for (const f of this.fx) remove(f.mesh);
    this.fx = [];
  }

  update(dt) {
    const s = this.state;
    if (!s) return;
    this.clock += dt;
    this.blend = Math.min(1, this.blend + dt * 30);
    this.backdrop.visible = this.isPreview();
    orientCrashout(this.root, this.backdrop.visible, this.getSurfaceAlignment?.(), this.getBoardScale?.());
    this.hud.view.hidden = !this.backdrop.visible;
    this.target.visible = false;
    for (let i = 0; i < s.bodies.length; i++) {
      const { group, mesh, shadow } = this.vehicles[i];
      const b = s.bodies[i], prev = this.previous?.bodies[i];
      group.visible = !!b;
      if (!b) continue;
      const lerp = j => prev ? prev[j] + (b[j] - prev[j]) * this.blend : b[j];
      const x = lerp(0), y = lerp(1), z = lerp(2);
      const tilt = z < -26 ? Math.atan(elevation(this.course, z + .5) - elevation(this.course, z - .5)) : 0;
      group.position.set(x, y + .075, -z);
      group.rotation.set(tilt, -lerp(3), 0);
      shadow.position.y = elevation(this.course, z) - y;
      const damage = i ? b[4] : s.stage === 'crash' ? .65 : 0;
      mesh.scale.set(1, 1 - damage * .22, 1 - damage * .25);
      if (mesh.material.uniforms) mesh.material.uniforms.damage.value = damage;
      mesh.rotation.z = clamp(y - elevation(this.course, z), 0, 1) * Math.sin(this.clock * 7 + i) * .45;
      if (i && this.course.traffic[i - 1].target && !s.targetDown) {
        this.target.visible = true;
        this.target.position.set(x, y + 3.8 + .25 * Math.sin(this.clock * 5), -z);
      }
    }
    const p = this.vehicles[0].group.position;
    this.arrow.visible = this.hud.overview || !this.backdrop.visible || s.stage === 'crash';
    this.arrow.position.copy(p);
    this.arrow.position.y += 3.1;
    this.arrow.position.z -= 1.1;
    this.fx = this.fx.filter(f => {
      f.age += dt / (f.radius ? .64 : .38);
      f.mesh.scale.setScalar(.12 + f.age * (f.radius || 3));
      f.mesh.position.y = .9 + Math.sin(Math.PI * f.age) * 1.75;
      f.mesh.material.transparent = true;
      f.mesh.material.opacity = 1 - f.age ** 2;
      if (f.age < 1) return true;
      remove(f.mesh);
      return false;
    });
    if (this.backdrop.visible) this.camera(p, s);
    this.sky.visible = this.backdrop.visible;
    if (this.sky.visible) this.sky.position.copy(this.previewView.eye).multiplyScalar(1 / SCALE);
  }

  camera(p, s) {
    const { eye, target } = this.previewView;
    const aspect = innerWidth / innerHeight;
    const portrait = aspect < .85;
    if (this.hud.overview) {
      const d = Math.max(74, 85 / aspect);
      eye.set(d * .33, d * .83, d * .55 + 6).multiplyScalar(SCALE);
      target.set(0, 0, 6 * SCALE);
      this.backdrop.visible = false;
      this.previewView.fog.density = 0;
      this.previewView.sky = 0x26374c;
      return;
    }
    this.previewView.fog.density = .046;
    this.previewView.sky = 0xacdafa;
    const ready = s.phase === 'ready';
    // Transition up and away before impact, keeping the pile-up in frame.
    let t = s.stage === 'crash' ? 1 : clamp((46 - p.z) / 38, 0, 1);
    t = t * t * (3 - 2 * t);
    const distance = ready ? (portrait ? 9.75 : 7.8) : 12;
    const offset = ready ? (portrait ? .8 : 4.1) : 0;
    const follow = ready ? 1.4 : 4.3;
    const height = clamp(22 / aspect, 29, 54);
    const cx = clamp(p.x * .65, -17, 17), cz = clamp(p.z * .57, -18, 18);
    eye.set(p.x + offset, p.y + (ready ? 2.99 : 4.4), p.z + distance);
    target.set(p.x, p.y + (ready ? 1.32 : 1.26), p.z - follow);
    for (const v of [eye, target]) {
      v.x += (cx - v.x) * t;
      v.y += ((v === eye ? height : 0) - v.y) * t;
      v.z += (cz + (v === eye ? height * .5 : 0) - v.z) * t;
      v.multiplyScalar(SCALE);
    }
  }

  dispose() {
    this.hud.dispose();
    this.shade.dispose();
    remove(this.root);
    this.root.clear();
  }
}
