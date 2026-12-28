import * as THREE from '../../vendor/three/three.module.js';
import { BOARD_UNIT_M } from '../arTracker.js';
import { MODEL_SCALE } from '../shared/crashoutScene.js';
import { CrashoutAudio } from './crashoutAudio.js';
import { sound } from '../audio.js';
import { cars, courses, elevation } from '../shared/crashoutCourses.js';
import { Batch, makeBoard, damageCity, makeBackdrop, makeSky, carMesh } from './crashoutArt.js';
import { normalizeCrashoutPresentation } from '../shared/crashoutPresentation.js';
import { makeRealVehicle, updateRealVehicleDamage } from './crashoutRealVehicles.js';
import { makeRealBoard, damageRealCity, disposeRealCity, makeRealBackdrop, disposeRealBackdrop, makeRealSky } from './crashoutRealCity.js';
import { CrashoutRealFx } from './crashoutRealFx.js';
import { CrashoutFx } from './crashoutFx.js';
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
const TABLE_SCALE = MODEL_SCALE / BOARD_UNIT_M;
const paints = [0x41afe6, 0xf6d06b, 0xe2edf6, 0x30bc93, 0xd46854, 0x9980d4];
const realPaints=[0x283744,0xa4a6a5,0xc7c6bf,0x383e3d,0x622c2d,0x2b4a5d,0x9a896c,0x47484b,0x63766a];
const clamp = (x, min, max) => Math.min(max, Math.max(min, x));

function remove(object) {
  if (!object) return;
  object.removeFromParent();
  object.traverse(child => {
    child.geometry?.dispose();
    if(Array.isArray(child.material)) child.material.forEach(m=>m.dispose());
    else child.material?.dispose();
  });
}

function realMarker(tint) {
  const g=new THREE.Group(),m=new THREE.MeshBasicMaterial({color:tint,transparent:true,opacity:.86,depthWrite:false});
  const pointer=new THREE.Mesh(new THREE.ConeGeometry(.37,.8,4).rotateX(Math.PI),m);
  pointer.position.y=-.3;g.add(pointer);
  const hoop=new THREE.Mesh(new THREE.TorusGeometry(.37,.035,8,24).rotateX(Math.PI/2),m.clone());
  hoop.position.y=.24;g.add(hoop);return g;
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
export function orientCrashout(root, preview, alignment, boardScale = 1, tableScale = boardScale) {
  root.quaternion.identity();
  root.position.set(0, 0, 0);
  root.scale.setScalar(preview ? SCALE : TABLE_SCALE * tableScale / boardScale);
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
    this.presentation = normalizeCrashoutPresentation(config.presentation);
    this.realistic = this.presentation === 'realistic';
    this.hud = new CrashoutHud(self, config.host, sendAction);
    this.isPreview = isPreview;
    this.getSurfaceAlignment = getSurfaceAlignment;
    this.getBoardScale = getBoardScale;
    this.root = new THREE.Group();
    this.controlRoot = this.root; // camera-relative aftertouch follows the course
    this.root.name = 'Crashout';
    this.root.scale.setScalar(SCALE);
    boardRoot.add(this.root);
    this.backdrop = this.realistic ? makeRealBackdrop() : makeBackdrop();
    this.sky = this.realistic ? makeRealSky() : makeSky();
    this.root.add(this.sky);
    this.target = this.realistic?realMarker(0xf1b351):marker(0xffcc21);
    this.arrow = this.realistic?realMarker(0xe4eff2):marker(0x46ffdf);
    this.root.add(this.backdrop, this.target, this.arrow);
    this.previewView = { eye: new THREE.Vector3(), target: new THREE.Vector3(), sky: 0xacdafa, fog: new THREE.FogExp2(0xb6dcf3, .053) };
    this.vehicles = [];
    this.fx = this.realistic ? new CrashoutRealFx(this.root) : new CrashoutFx(this.root);
    this.shade = contactShadow();
    this.clock = 0;
    this.audio = new CrashoutAudio(sound);
    if(this.realistic) this.audio.setStyle('realistic');
  }

  getHudPlayers() { return null; }

  buildVehicle(i, spec, target) {
    remove(this.vehicles[i]?.group);
    const group = new THREE.Group();
    if (!i) group.name = 'Crashout player';
    this.root.add(group);
    const paint = spec.paint ?? (this.realistic ? (target ? 0xc68c40 : realPaints[i % realPaints.length]) : (target ? 0xffa726 : paints[i % paints.length]));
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
    const v = { group, shadow, mesh: fallback, assetReady:false };
    this.vehicles[i] = v;
    const loader = this.realistic ? makeRealVehicle : carMesh;
    loader(spec, paint).then(mesh => {
      if (!group.parent) return remove(mesh);
      remove(fallback);
      v.mesh = mesh;
      v.assetReady = true;
      group.add(mesh);
    }).catch(err => console.warn('Crashout using simplified body', err));
  }

  applyState(s) {
    const prev = this.state;
    this.state = s;
    this.controlLabels = this.hud.apply(s);
    if (prev?.course !== s.course) {
      if(this.realistic && this.board) { disposeRealCity(this.board); this.board.removeFromParent(); }
      else remove(this.board);
      for (const v of this.vehicles) remove(v.group);
      this.vehicles = [];
      this.course = courses[s.course];
      if(this.realistic && (prev || s.course!==0)) {
        disposeRealBackdrop(this.backdrop); this.backdrop=makeRealBackdrop(s.course); this.root.add(this.backdrop);
      }
      this.board = this.realistic ? makeRealBoard(this.course, s.course) : makeBoard(this.course, s.course);
      this.root.add(this.board);
      this.course.traffic.forEach((l, i) => this.buildVehicle(i + 1, l.spec, l.target));
    }
    if (prev?.course !== s.course || prev?.car !== s.car) this.buildVehicle(0, cars[s.car]);
    const next = prev && prev.course === s.course && prev.turn === s.turn && s.frame === prev.frame + 1;
    if (prev?.frame !== s.frame || prev?.phase !== s.phase || prev?.replay?.playing !== s.replay?.playing) {
      this.previous = next && (!s.replay || s.replay.playing) ? prev : null;
      this.blend = 0;
    }
    this.audio.apply(s, prev);
    if (prev?.frame !== s.frame || prev?.turn !== s.turn || prev?.course !== s.course) {
      if(this.realistic) damageRealCity(this.board, s.buildings);
      else damageCity(this.board, s.buildings);
      this.fx.update(s, this.course, this.board.userData.lots);
    }
  }

  update(dt) {
    const s = this.state;
    if (!s) return;
    this.clock = s.phase === 'ready' ? this.clock + dt : s.simTime;
    this.blend = Math.min(1, this.blend + dt * 30);
    this.backdrop.visible = this.isPreview();
    orientCrashout(this.root, this.backdrop.visible, this.getSurfaceAlignment?.(), this.getBoardScale?.(),
      this.hud.host ? undefined : s.tableScale);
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
      const damage = b[4];
      if (this.realistic && this.vehicles[i].assetReady) {
        const speed=prev ? Math.hypot(b[0]-prev[0],b[2]-prev[2])*30
          : i===0 ? s.speed/3.6 : damage<.01 ? Math.abs(this.course.traffic[i-1].speed) : 0;
        updateRealVehicleDamage(mesh,damage,b[5],{speed:s.replay&&!s.replay.playing?0:speed,dt,steer:clamp((prev?b[3]-prev[3]:0)*16,-1,1)});
      } else {
        mesh.scale.y = 1 - damage * .09;
        if (mesh.material?.uniforms) {
          mesh.material.uniforms.damage.value = damage;
          mesh.material.uniforms.dent.value = b[5];
        }
      }
      const airborne=clamp(y-elevation(this.course,z),0,1);
      if(this.realistic){
        // Stable sag on the damaged corner, plus the observed yaw/vertical
        // change in sequential snapshots. No canned cartoon oscillation.
        mesh.rotation.z=-Math.sin(b[5])*damage*.085+airborne*clamp(prev?(b[3]-prev[3])*1.8:0,-.30,.30);
        mesh.rotation.x=Math.cos(b[5])*damage*.035+airborne*clamp(prev?(b[1]-prev[1])*.6:0,-.18,.18);
      }else mesh.rotation.z=airborne*Math.sin(this.clock*7+i)*.45;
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
    this.previewView.fog.density = this.realistic ? .022 : .046;
    this.previewView.sky = this.realistic ? 0xbfc9cc : 0xacdafa;
    const ready = s.phase === 'ready';
    // Transition up and away before impact, keeping the pile-up in frame.
    let t = s.stage === 'crash' ? 1 : clamp((46 - p.z) / 38, 0, 1);
    t = t * t * (3 - 2 * t);
    const distance = ready ? (portrait ? 9.75 : 7.8) : 12;
    const offset = ready ? (portrait ? .8 : 4.1) : 0;
    const follow = ready ? 1.4 : 4.3;
    const height = this.realistic ? clamp(17 / aspect, 19, 36) : clamp(22 / aspect, 29, 54);
    const cx = clamp(p.x * .65, -17, 17), cz = clamp(p.z * .57, -18, 18);
    eye.set(p.x + offset, p.y + (ready ? 2.99 : 4.4), p.z + distance);
    target.set(p.x, p.y + (ready ? 1.32 : 1.26), p.z - follow);
    for (const v of [eye, target]) {
      v.x += (cx + (this.realistic && v===eye ? 4.6 : 0) - v.x) * t;
      v.y += ((v === eye ? height : 0) - v.y) * t;
      v.z += (cz + (v === eye ? height * (this.realistic ? .73 : .5) : 0) - v.z) * t;
      v.multiplyScalar(SCALE);
    }
    if(this.realistic && !matchMedia('(prefers-reduced-motion: reduce)').matches){
      let kick=0;
      for(const event of s.events){
        const age=Math.max(0,s.simTime-event[1]);
        if(age<.22)kick=Math.max(kick,(event[5]>0?.23:Math.min(1,event[6])*.095)*(1-age/.22));
      }
      eye.x+=kick*Math.sin(s.simTime*39);eye.y+=kick*.36*Math.cos(s.simTime*51);
    }
  }

  dispose() {
    this.audio.dispose();
    this.hud.dispose();
    this.shade.dispose();
    this.fx.dispose();
    if(this.realistic && this.board) { disposeRealCity(this.board); this.board.removeFromParent(); }
    if(this.realistic) disposeRealBackdrop(this.backdrop);
    remove(this.root);
    this.root.clear();
  }
}
