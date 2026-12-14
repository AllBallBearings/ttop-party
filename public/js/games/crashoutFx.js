import * as THREE from '../../vendor/three/three.module.js';
import { MAX_EVENTS, EFFECT_LIFE } from '../shared/crashoutScene.js';
import { elevation } from '../shared/crashoutCourses.js';

// Five shared draw calls regardless of collision count. Reconstruct from
// simulation time, never wall time or random numbers, including paused seeks.
export class CrashoutFx {
  constructor(root) {
    this.pose = new THREE.Object3D();
    this.tint = new THREE.Color();
    this.batches = [];
    const batch = (geometry, capacity, options = {}) => {
      const mesh = new THREE.InstancedMesh(geometry, options.isMaterial ? options : new THREE.MeshBasicMaterial(options), capacity);
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      root.add(mesh);
      this.batches.push(mesh);
      return mesh;
    };
    const puff = new THREE.IcosahedronGeometry(1, 1);
    const shades = [];
    const normals = puff.attributes.normal;
    for (let i = 0; i < normals.count; i++) {
      const l = .72 + .25 * normals.getY(i) - .17 * normals.getX(i);
      shades.push(l, l, l);
    }
    puff.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3));
    this.clouds = batch(puff, 180, { vertexColors: true });
    // Camera-facing flash on the near surface of the fireball. Keep depth
    // testing so solid buildings can occlude it, with no full-screen pass.
    this.glow = batch(new THREE.PlaneGeometry(), MAX_EVENTS, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `
        varying vec2 p;
        varying float heat;
        void main() {
          p = uv * 2. - 1.;
          heat = instanceMatrix[2].z;
          vec4 center = modelViewMatrix * instanceMatrix[3];
          float width = instanceMatrix[0].x * length(modelViewMatrix[0].xyz);
          center.xyz += vec3(position.xy, .26) * width;
          gl_Position = projectionMatrix * center;
        }
      `,
      fragmentShader: `
        varying vec2 p;
        varying float heat;
        void main() {
          float r = dot(p, p);
          float core = max(0., 1. - r * 4.);
          gl_FragColor = vec4(1., .27 + .58 * core, .04 + .36 * core,
            heat * (1. - smoothstep(.0, 1., r)) * (.53 + .47 * core));
        }
      `,
    }));
    this.fragments = batch(new THREE.BoxGeometry(), 200);
    this.sparks = batch(new THREE.BoxGeometry(), MAX_EVENTS * 14, {
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    });
    this.rings = batch(new THREE.RingGeometry(.93, 1, 48).rotateX(-Math.PI / 2), MAX_EVENTS, {
      side: THREE.DoubleSide, transparent: true, opacity: .73, depthWrite: false,
    });
  }

  put(mesh, x, y, z, w, h, d, tint, yaw = 0, spin = 0) {
    if (mesh.count >= mesh.instanceMatrix.count || w < .001) return;
    const p = this.pose;
    p.position.set(x, y, -z);
    p.rotation.set(0, -yaw, spin, 'YXZ');
    p.scale.set(w, h, d);
    p.updateMatrix();
    mesh.setMatrixAt(mesh.count, p.matrix);
    mesh.setColorAt(mesh.count++, this.tint.setHex(tint));
  }

  update(state, course, lots) {
    for (const mesh of this.batches) mesh.count = 0;
    const now = state.simTime;
    for (const [id, at, x, y, z, size, power] of state.events) {
      const age = Math.max(0, now - at);
      if (age >= EFFECT_LIFE) continue;
      const blast = size > 0, wall = size < 0;
      const force = blast ? 1 + size * .036 : .5 + power * .6;
      const ground = elevation(course, z);
      if (age < .56 && (blast || power > .72)) {
        const radius = (blast ? size : 3.3) * (1 - (1 - age / .56) ** 3);
        this.put(this.rings, x, ground + .09, z, radius, 1, radius, blast ? 0xffb32d : 0xfff3c0);
      }
      if (blast && age < .78) {
        const width = (6 + 4 * Math.min(1, age * 6)) * force;
        this.put(this.glow, x, y + 1.1 + age * 3, z, width, width, 1 - age / .78, 0xffffff);
      }
      // Bright cores, rolling flame lobes and cooler smoke drifting up.
      const count = blast ? 13 : wall ? 6 : 3;
      for (let j = 0; j < count; j++) {
        const a = id * 1.7 + j * 2.4;
        const hot = age < (blast ? .48 + .055 * (j % 6) : wall ? 0 : .095);
        const life = blast || wall ? EFFECT_LIFE : .58;
        if (age >= life) break;
        const t = age / life;
        const dist = force * (blast ? 2.35 : 1.55) * (1 - Math.exp(-6 * age)) * (j % 4) / 3;
        const r = force * (blast ? 1.6 : wall ? .91 : .64) * (1 - t) *
          (.46 + .78 * Math.sin(Math.PI * Math.sqrt(t))) * (.73 + .09 * (j % 5));
        const tint = hot ? [0xff5a0a, 0xffb41f, 0xfff797, 0xff3307][j % 4]
          : wall ? 0xcab7a2 : [0x464351, 0x625760, 0x837a78][j % 3];
        this.put(this.clouds, x + Math.sin(a) * dist + t, Math.max(ground + r, y + age * (2 + j % 4)),
          z + Math.cos(a) * dist, r, r * 1.1, r, tint);
      }
      for (let j = 0; j < 14; j++) {
        const a = id * .87 + j * 2.4;
        const speed = force * (5 + j * 7 % 13);
        const dx = Math.sin(a), dz = Math.cos(a);
        const travel = speed * age / (1 + 1.8 * age);
        const px = x + dx * travel, pz = z + dz * travel;
        const floor = elevation(course, pz) + .12;
        const py = y + age * (speed * .54 - 11 * age);
        if (age < .48 && py > floor) {
          const w = (.1 + force * .08) * (1 - age / .48);
          this.put(this.sparks, px, py, pz, w, w, w * 10, j % 2 ? 0xff6915 : 0xffde62, a);
        }
        if (j >= 7 || age > 1.1) continue;
        const chip = (wall ? .38 : .2) * force * Math.min(1, (1.1 - age) * 6);
        this.put(this.fragments, px, Math.max(py, floor + chip * .45), pz, chip, chip * .65, chip * 1.6,
          wall ? 0xab8975 : j % 2 ? 0x273442 : 0xadd5db, a, age * 11 + j);
      }
    }
    // Persistent rubble and exhaust remain attached to each damaged object.
    for (let i = 0; i < state.buildings.length; i++) {
      const d = state.buildings[i];
      if (!d) continue;
      const lot = lots[i];
      for (let k = 0; k < 8; k++) {
        const a = k * 2.4 + i;
        const r = .26 + d * (.52 + k % 3 * .14);
        const x = lot.x + Math.sin(a) * 3.8, z = lot.z + Math.cos(a) * 3.8;
        this.put(this.fragments, x, .33 + r * .4, z, r, r * .72, r * 1.5,
          k % 2 ? 0xa96c51 : 0x625754, a, k * .26);
      }
    }
    for (let i = 0; i < state.bodies.length; i++) {
      const b = state.bodies[i];
      if (!b || b[4] < .53) continue;
      for (let k = 0; k < 3; k++) {
        const t = (now * .71 + k / 3 + i * .61) % 1;
        const r = b[4] * (.28 + t) * Math.sin(t * Math.PI);
        this.put(this.clouds, b[0] + .64 * t, b[1] + 1.1 + t * 3.4, b[2] + .36 * Math.sin(i + t * 3),
          r, r, r, t < .5 ? 0x3d3944 : 0x696271);
      }
    }
    for (const mesh of this.batches) {
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) continue;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
    }
  }

  dispose() {
    for (const mesh of this.batches) mesh.dispose();
  }
}
