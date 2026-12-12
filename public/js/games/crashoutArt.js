import * as THREE from '../../vendor/three/three.module.js';
import { elevation } from '../shared/crashoutCourses.js';

const cube = new THREE.BoxGeometry();
const drum = new THREE.CylinderGeometry(.5, .5, 1, 24).rotateZ(Math.PI / 2);
const oval = new THREE.SphereGeometry(.5, 16, 10);
const leaf = new THREE.SphereGeometry(.5, 8, 5);
const exhaust = new THREE.CylinderGeometry(.5, .5, 1, 20).rotateX(Math.PI / 2);
const post = new THREE.CylinderGeometry(.5, .5, 1, 12);
const cone = new THREE.CylinderGeometry(.04, .5, 1, 12);
const roof = new THREE.CylinderGeometry(.1, .7, 1, 4).rotateY(Math.PI / 4);
const color = new THREE.Color();

// Bake the diorama into a single indexed, vertex-coloured mesh. Broad areas of
// colour and fixed face shading stay stable as a phone moves around the board.
export class Batch {
  positions = [];
  colors = [];
  indices = [];
  normals = [];

  box(x, y, z, w, h, d, tint, pitch = 0, shape = cube) {
    const start = this.positions.length / 3;
    const { position, normal } = shape.attributes;
    const c = Math.cos(pitch), s = Math.sin(pitch);
    color.setHex(tint);
    for (let i = 0; i < position.count; i++) {
      const dy = h * position.getY(i), dz = d * position.getZ(i);
      this.positions.push(x + w * position.getX(i), y + dy * c - dz * s, -z + dy * s + dz * c);
      this.normals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      const light = .75 * normal.getY(i) - .56 * normal.getX(i) + .32 * normal.getZ(i);
      const shade = .44 + .15 * normal.getY(i) + .62 * Math.max(0, light);
      this.colors.push(color.r * shade, color.g * shade, color.b * shade);
    }
    for (const index of shape.index.array) this.indices.push(start + index);
  }

  mesh() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    g.setIndex(this.indices);
    return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true }));
  }
}

function tree(b, x, y, z, h, palm = false) {
  b.box(x, y + h * .37, z, .24, h * .74, .24, 0x815a3a, 0, post);
  if (palm) {
    // Arching fronds, five sections each with a light ridge down the centre.
    b.box(x, y + h * .77, z, .42, h * .55, .42, 0x976948, 0, post);
    for (let i = 0; i < 13; i++) {
      const a = i * 2.4, dx = Math.sin(a), dz = Math.cos(a);
      const length = 1.8 + .43 * (i % 4);
      const start = b.positions.length / 3;
      for (let j = 0; j <= 6; j++) {
        const r = j / 6;
        const width = .37 * Math.sin(r * Math.PI);
        const rise = length * r * (1.7 - 2.1 * r) + (i % 3 - 1) * r;
        for (const side of [-1, 0, 1]) {
          b.positions.push(x + dx * length * r + side * width * dz, y + h + rise - Math.abs(side) * width * .62,
            -z - dz * length * r + side * width * dx);
          color.setHex([0x3f802d, 0x87ad34, 0x649c31, 0xaaca49][i % 4]).multiplyScalar(side === 1 ? .64 : 1);
          b.colors.push(color.r, color.g, color.b);
        }
        if (j) for (const k of [0, 1]) {
          const p = start + (j - 1) * 3 + k;
          b.indices.push(p, p+1, p+3, p+1, p+4, p+3, p, p+3, p+1, p+1, p+3, p+4);
        }
      }
    }
  } else {
    const w = Math.min(3.6, h * .79);
    b.box(x, y + h * .73, z, w, h * .54, w, 0x427e31, 0, oval);
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4 + z, r = (.33 - .012 * i) * w;
      const size = w * (.45 + .07 * (i % 3));
      b.box(x + Math.sin(a) * r, y + h * (.58 + i * .034), z + Math.cos(a) * r,
        size, size * .97, size, [0x357232, 0x528f2d, 0x76a533, 0x9ec438][Math.floor(i / 3)], 0, leaf);
    }
  }
}

const lampCurves = new Map();
function lamp(b, x, y, z) {
  const s = Math.sign(x);
  b.box(x, y + 2.25, z, .105, 4.5, .105, 0x244843, 0, post);
  b.box(x, y + .49, z, .29, .98, .29, 0x2b554a, 0, post);
  b.box(x, y + .12, z, .45, .24, .45, 0x254439, 0, post);
  for (let j = 0; j < 8; j++) {
    const a = (j + .5) / 8 * Math.PI * .71;
    if (!lampCurves.has(s * a)) lampCurves.set(s * a, post.clone().scale(.11,.26,.11).rotateZ(s * a));
    b.box(x - s * .85 * (1 - Math.cos(a)), y + 4.5 + .85 * Math.sin(a), z, 1, 1, 1,
      0x244843, 0, lampCurves.get(s * a));
  }
  b.box(x - s * 1.37, y + 5.07, z, .68, .39, .68, 0x274f48, 0, cone);
  b.box(x - s * 1.37, y + 4.87, z, .48, .23, .48, 0xffebad, 0, oval);
}

// The slope runs past a row of stepped storefronts. The skirting on each
// building extends to the lower end of the sidewalk.
function storefront(b, s, y, z, i) {
  const paint = [0xf0ad69, 0x8cc6bd, 0xf5ce88, 0xe98b68, 0xe6bf98, 0x8baac7][i % 6];
  const accent = [0xe34230, 0x25976c, 0xf6a027, 0x27657b][i % 4];
  const floors = 2 + (i % 3);
  const x = s * 11.65, h = floors * 2.85;
  b.box(x, y + h / 2 - .85, z, 6.9, h + 1.7, 9.84, paint);
  b.box(x, y + h, z, 7.28, .38, 10, 0xffefc8);
  b.box(x + s * .68, y + h + .63, z + 1.25, 2.65, 1.1, 3, 0x8f979a);
  b.box(x + s * .68, y + h + 1.21, z + 1.25, 2.76, .15, 3.1, 0xc4c4bf);
  for (const offset of [-3.25, -1.1, 1.1, 3.25]) {
    b.box(s * 8.16, y + .96, z + offset, .14, 3.55, 1.96, 0x24485c);
    b.box(s * 8.05, y + .68, z + offset, .1, 2.85, .08, 0x987149);
    for (let j = 1; j < floors; j++) {
      const level = y + j * 2.85 + 1.6;
      b.box(s * 8.16, level, z + offset, .14, 1.69, 1.25, 0x385670);
      b.box(s * 8.07, level + .41, z + offset, .08, .59, 1.17, 0x648ba3);
      b.box(s * 8.02, level - .89, z + offset, .31, .15, 1.45, 0xffe3bc);
    }
  }
  for (let j = 0; j < 17; j++) {
    const tint = j % 2 ? 0xffedc5 : accent;
    const off = z - 4 + j * .5;
    b.box(s * 7.54, y + 2.63, off, 1, 1, 1, tint, 0, awnings[s]);
    b.box(s * 6.87, y + 2.12, off, .11, .34, .5, tint);
  }
  for (const offset of [-4.52, 4.52]) {
    b.box(s * 7.61, y + .38, z + offset, .72, 1.55, .84, 0xc89860);
    b.box(s * 7.61, y + 1.23, z + offset, .99, 1, .99, 0x769538, 0, oval);
  }
}

const awnings = { '1': cube.clone().scale(1.58,.1,.5).rotateZ(.48), '-1': cube.clone().scale(1.58,.1,.5).rotateZ(-.48) };

function city(b, index) {
  b.box(0, -1, 0, 52, 1.8, 52, 0x364865);
  b.box(0, -.05, 0, 52, .1, 52, 0x4e586b);
  for (const s of [-1, 1]) {
    b.box(0, .02, s * 16, .21, .04, 20, 0xffcf52);
    b.box(s * 16, .02, 0, 20, .04, .21, 0xffcf52);
    for (const t of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        b.box(s * 2.5, .02, t * (9 + i * 4), .14, .04, 2, 0xf3f2dc);
        b.box(t * (9 + i * 4), .02, s * 2.5, 2, .04, .14, 0xf3f2dc);
        b.box(s * (i + .5), .02, t * 6.15, .57, .04, 1.35, 0xede6d5);
        b.box(t * 6.15, .02, s * (i + .5), 1.35, .04, .57, 0xede6d5);
      }
      b.box(15.5 * s, .08, 15.5 * t, 21, .32, 21, 0xb2bdc3);
      b.box(16 * s, .24, 16 * t, 18, .14, 18, index === 0 ? 0x80ca74 : 0x8195a2);
      const paint = [0xe47751, 0x368ea7, 0xffbf58, 0x7284ab];
      for (let j = 0; j < 4; j++) {
        const x = (11.5 + (j % 2) * 9) * s, z = (11.5 + (j >> 1) * 9) * t;
        const n = (j + (s > 0 ? 1 : 0) + (t > 0 ? 2 : 0)) % 4;
        if (index === 3) {
          for (let k = 0; k < n + 2; k++) {
            b.box(x + (k % 2 ? 1.7 : -1.7), 1.65 + Math.floor(k / 2) * 2.7, z, 3.1, 2.6, 7.3, paint[(k + n) % 4]);
          }
        } else if (index === 2 && j % 2) {
          for (const offset of [-2, 2]) {
            b.box(x + offset, 3, z, 3.5, 6, 4, 0xcbd8da, 0, post);
            b.box(x + offset, 4.8, z, 3.6, .9, 4.1, 0xf46343, 0, post);
          }
        } else {
          const floors = (index === 1 ? 4 : 1) + n;
          const height = floors * 2.45;
          b.box(x, height / 2, z, 7, height, 7, paint[n]);
          b.box(x, height, z, 7.5, .5, 7.5, 0xf4ebce);
          if (index === 0 && n % 2 === 0) {
            b.box(x, height + 1.3, z, 7.75, 2.25, 7.75, 0xd64f3e, 0, roof);
            b.box(x + 1.9, height + 1.7, z, .7, 2.4, .9, 0xc27350);
          } else {
            b.box(x, height + .8, z, 5.2, 1.4, 5.2, 0x658494);
            b.box(x, height + 1.58, z, 5.4, .21, 5.4, 0xf4ebce);
            b.box(x + 1.3, height + 2, z, 1.75, 1.8, 1.75, 0x82b4c0, 0, post);
          }
          // Storefront canopies, recessed ground-floor entrances and sun shades.
          b.box(x, 1.14, z - t * 3.6, 1.44, 2.2, .23, 0x19344f);
          b.box(x - s * 3.68, 2.27, z, .84, .36, 7.25, 0xffefc1);
          for (let k = -3; k <= 3; k++) {
            b.box(x + k, 2.25, z - t * 3.72, 1, .35, 1.1, k % 2 ? 0xfff2c9 : 0xf05f44, t * .24);
          }
          for (let floor = 0; floor < floors; floor++) {
            if (floor > 0) b.box(x, floor * 2.45 + .2, z, 7.18, .17, 7.18, 0xffecc9);
            for (let dx = -2; dx <= 2; dx += 2) {
              b.box(x + dx, 1.36 + floor * 2.45, z, 1.3, 1.25, 7.14, 0x265070);
              b.box(x - s * 3.5, 1.36 + floor * 2.45, z + dx, .17, 1.25, 1.3, 0x265070);
            }
          }
        }
      }
      if (index < 2) for (const a of [10, 16, 22]) tree(b, 6.65 * s, .22, a * t, 3.75 + a % 3);
      lamp(b, 6.15 * s, .2, 19 * t);
      b.box(5.65 * s, 2.45, 5.65 * t, .23, 4.9, .23, 0x283747);
      b.box(5.65 * s, 4.5, 5.65 * t, .67, 1.65, .67, 0x1f2a3d);
      b.box(5.65 * s, 4.9, 5.65 * t, .69, .38, .69, 0xff514b);
    }
  }
}

export function makeBoard(course, index) {
  const b = new Batch();
  city(b, index);
  const far = course.points[0][0];
  for (let z = -26, i = 0; z > far; z -= 2, i++) {
    const end = elevation(course, z);
    const start = elevation(course, z - 2);
    const y = (end + start) / 2;
    const pitch = Math.atan2(end - start, 2);
    const length = Math.hypot(2, end - start);
    b.box(0, y - .45, z - 1, 10.6, .9, length + .04, 0x454d5e, pitch);
    b.box(0, y + .016, z - 1, .18, .024, length, 0xffc64a, pitch);
    for (const s of [-1, 1]) {
      if (i % 2) b.box(2.52 * s, y + .016, z - 1, .14, .024, length, 0xfff8e4, pitch);
      b.box(4.77 * s, y + .016, z - 1, .15, .024, length, 0xfff8e4, pitch);
      b.box(5.23 * s, y + .22, z - 1, .52, .52, length + .02, i % 4 < 2 ? 0xff593c : 0xffedd3, pitch);
      if (index !== 0) b.box(5.33 * s, y + .8, z - 1, .17, .21, length + .02, 0xc8dfed, pitch);
      if (index !== 0) b.box(5.33 * s, y + .58, z - 1, .16, .62, .18, 0x3d5571);
      if (i % 7 === 2) lamp(b, 5.82 * s, y + .16, z - 1);
      if (index === 0) {
        b.box(s * 10, y - .17, z - 1, 9.45, .7, length + .05, 0xd7bd9e, pitch);
        if (i % 5 === 2) storefront(b, s, y, z - 1, Math.floor(i / 5) + (s === 1 ? 0 : 3));
        if (i % 4 === 0) {
          const palm = (i + s * 4) % 12 === 0;
          tree(b, s * 6.41, y + .18, z - 1, palm ? 9.6 : 4.9 + (i % 3) * .45, palm);
        }
      } else if (index === 2) {
        const h = 4 + (i % 7) * .65;
        b.box(10 * s, (y + h) / 2 - 1.05, z - 1, 9.5, y + h + 1.7, 2.01, 0x9a7d78);
        if (i % 3 === 1) tree(b, (8 + i % 4) * s, y + h - .26, z - 1, 4 + (i % 5), false);
        if (i % 3 === 0) b.box(7 * s, y + h, z - 1, 2.2, 1.6, 3.8, 0x449f4d, 0, oval);
        if (i % 6 === 0) b.box(14 * s, y + h - 1, z - 1, 9, 7, 17, 0x76bf63, 0, oval);
      } else if (i % 6 === 0) {
        b.box(4 * s, (y - 2) / 2, z - 1, 1.4, y + 1, 1.4, 0x7992a4);
      }
    }
  }
  if (index === 1 || index === 3) {
    b.box(0, -2.2, (far - 26) / 2, 39, .6, -26 - far, 0x249fc4);
    for (let i = 0; i < 48; i++) {
      b.box((i % 2 ? 1 : -1) * (7 + i * 7 % 11), -1.87, -28 - i * 13 % 103, 2.9, .07, .44, 0x66c9dc);
    }
    for (const s of [-1, 1]) {
      if (index === 1) {
        for (const z of [-110, -86]) {
          b.box(s * 5.7, 12, z, 1.25, 26, 1.8, 0xe54d3a);
          for (const d of [-1, 1]) for (let i = 1; i < 5; i++) {
            b.box(s * 5.62, 16.5, z + d * 1.6 * i, .15, .18, Math.hypot(14, i * 3.2), 0xfff6dc, -d * Math.atan2(14, i * 3.2));
          }
        }
      } else {
        b.box(s * 8, 4, -128, 5.5, 8.2, 21, 0xeff0df);
        b.box(s * 8, 6.4, -128, 5.6, 1.5, 21.1, 0xd15143);
        b.box(s * 9, 11, -128, 2.6, 6, 15, 0xfffaf2);
        b.box(s * 9, 12, -128, 2.7, 1.2, 15.2, 0x24567a);
      }
    }
  }
  if (index === 2) b.box(0, 21, -133, 27, 3, 18, 0x947975);
  if (index === 0) {
    const street = b.mesh();
    // Soft shade on the street below the western row of shops and trees.
    // Board-space coordinates keep the projected shadows fixed in AR.
    street.material.onBeforeCompile = shader => {
      shader.vertexShader = 'varying vec3 streetPos;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\n streetPos = position;');
      shader.fragmentShader = 'varying vec3 streetPos;\n' + shader.fragmentShader.replace(
        '#include <color_fragment>', `
        #include <color_fragment>
        float block = mod(streetPos.z + 2. - streetPos.x * .39, 8.) - 4.;
        float tree = length(vec2((streetPos.x + 3.6) * .89, block));
        float shadow = max(1. - smoothstep(1.7, 2.6, tree),
          1. - smoothstep(-4.9, -3.9, streetPos.x + .58 * sin(streetPos.z * .74)));
        shadow *= smoothstep(25., 28., streetPos.z) * (1. - smoothstep(5.4, 6.7, abs(streetPos.x)));
        diffuseColor.rgb *= mix(vec3(1.), vec3(.46, .53, .69), shadow);
        `);
    };
    return street;
  }
  // Start gantry, backlit chevrons and signal lamps.
  const start = course.start + 11, height = elevation(course, start);
  for (const s of [-1, 1]) {
    b.box(5.4 * s, height + 3, start, .45, 6, .5, 0x203b54);
    for (let i = 0; i < 3; i++) {
      b.box(s * (2.3 + i * .76), height + 5.6, start - .44, .46, .46, .1, 0x55f6a0);
    }
  }
  b.box(0, height + 5.6, start, 11.4, 1.25, .8, 0x213049);
  for (let i = -4; i <= 4; i++) b.box(i * .4, height + 5.6 + (i % 2 ? .2 : -.2), start - .43, .4, .4, .09, 0xfff8dc);
  return b.mesh();
}

// Only visible with the virtual chase camera. Never occlude the AR feed.
export function makeBackdrop() {
  const b = new Batch();
  b.box(0, -4.5, -50, 420, 1, 360, 0x47b7cb);
  for (let i = -12; i <= 12; i++) {
    const h = 22 + Math.sin(i * 31.9) * 17;
    b.box(i * 16, -4, 74, 49, h * 2, 44, 0x88b0c9, 0, oval);
    b.box(i * 16 + 2, -4, 44, 36, h * 1.16, 24, 0x599e92, 0, oval);
    const x = i * 8.4, z = 44 + 7 * (i % 3), top = 13 + Math.abs(Math.sin(i * 4.3)) * 22;
    b.box(x, top / 2 - 2, z, 7.7, top + 4, 9, i % 2 ? 0x758ba9 : 0x99afc8);
    for (let j = 2; j < top; j += 2.5) b.box(x, j, z - 4.55, 6.9, 1.4, .22, 0x385779);
    b.box(x, top + .6, z, 5.6, 2, 5, 0x8397b5);
    if (i % 4 === 1) b.box(x, top + 4, z, .43, 6, .43, 0x7896af);
  }
  return b.mesh();
}

export function makeSky() {
  return new THREE.Mesh(new THREE.SphereGeometry(360, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: `
      varying vec3 ray;
      void main() {
        ray = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      varying vec3 ray;
      void main() {
        vec3 d = normalize(ray);
        float h = smoothstep(-.075, .28, d.y);
        vec3 sky = mix(vec3(.67,.845,1.), vec3(.032,.29,.89), h);
        vec2 p = d.xy * 15.;
        float clouds = sin(1.7*p.x + .7*p.y) + .5*cos(4.1*p.x - 1.8*p.y) + .22*sin(8.*p.x + 3.*p.y);
        float cloud = smoothstep(.36, 1.8, clouds - abs(p.y - 1.4 + .33*sin(p.x)) * 1.55 + .75);
        gl_FragColor = vec4(mix(sky, vec3(1.,.937,.82), cloud),1.);
        #include <colorspace_fragment>
      }
    `,
  }));
}

const buffers = new Map();
export async function carMesh(spec, paint) {
  if (!buffers.has(spec.model)) {
    const path = new URL('../../assets/crashout/' + spec.model + '.bin', import.meta.url);
    buffers.set(spec.model, fetch(path).then(r => {
      if (!r.ok) throw new Error('Could not load ' + path);
      return r.arrayBuffer();
    }).catch(err => { buffers.delete(spec.model); throw err; }));
  }
  return decodeCar(spec, paint, await buffers.get(spec.model));
}

export function decodeCar(spec, paint, data) {
  const view = new DataView(data);
  const count = view.getUint32(0, true);
  const [radius, track, tyre] = new Float32Array(data, 4, 3);
  const palette = [paint, paint, 0x181923, 0xff562c, 0xffc342, 0x306387, 0x182033, 0x171923,
    0x202435, 0xceebf3, 0x8897a8, 0xfffacd, 0xff2832, 0xff9324, 0xffdd86];
  const b = new Batch();
  const finishes = [];
  for (let i = 0; i < count; i++) {
    const offset = 16 + i * 10;
    for (let j = 0; j < 3; j++) b.positions.push(view.getInt16(offset + j * 2, true) / 1000);
    const role = view.getUint8(offset + 6);
    color.setHex(palette[role]);
    b.colors.push(color.r, color.g, color.b);
    finishes.push(role < 2 ? 1 : role === 5 ? 2 : role === 9 ? 3 : role >= 11 ? 4 : 0);
    for (let j = 0; j < 3; j++) b.normals.push(view.getInt8(offset + 7 + j) / 127);
  }
  for (const id of new Uint16Array(data, 16 + count * 10)) b.indices.push(id);
  const root = spec.model.startsWith('Player') ? .56 : ({ Tanker: 1.55, Bus: 1.45 }[spec.model] || .44);
  const axles = spec.model === 'Tanker' ? [3, -1.6, -3] : [spec.length * .31, -spec.length * .31];
  for (const s of [-1, 1]) for (const z of axles) {
    b.box(s * track, radius - root, z, tyre, radius * 2, radius * 2, 0x101420, 0, drum);
    b.box(s * track, radius - root, z, tyre + .04, radius * 1.3, radius * 1.3, 0xb1c6d2, 0, drum);
    b.box(s * track, radius - root, z, tyre + .06, radius * .65, radius * .65, 0x293141, 0, drum);
  }
  if (spec.model === 'PlayerMuscle') {
    // Recessed fascia, three vertical lamps per side and twin exhausts.
    b.box(0, .295, -2.352, 1.72, .205, .029, 0x140e16);
    b.box(0, .108, -2.315, .464, .208, .043, 0x361e22);
    b.box(0, .113, -2.348, .388, .162, .031, 0xffe2a5);
    b.box(0, .465, -2.209, 1.76, .074, .15, 0x181821);
    b.box(0, -.025, -2.328, 1.65, .04, .06, 0xd8d7c9);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const x = s * (.456 + i * .128);
        b.box(x, .292, -2.378, .101, .141, .028, 0xff1a0d);
        b.box(x, .313, -2.395, .08, .036, .009, 0xff9671);
      }
      for (const dx of [.49, .64]) {
        b.box(s * dx, -.12, -2.34, .139, .139, .154, 0xe2e1d7, 0, exhaust);
        b.box(s * dx, -.12, -2.418, .105, .105, .011, 0x0e0b12, 0, exhaust);
      }
    }
  }
  const mesh = b.mesh();
  mesh.geometry.setAttribute('normal', new THREE.Float32BufferAttribute(b.normals, 3));
  const surface = new Float32Array(b.positions.length / 3);
  surface.set(finishes);
  mesh.geometry.setAttribute('finish', new THREE.BufferAttribute(surface, 1));
  mesh.material.dispose();
  mesh.material = new THREE.ShaderMaterial({
    vertexColors: true,
    uniforms: { damage: { value: 0 } },
    vertexShader: `
      attribute float finish;
      varying vec3 n, v, albedo;
      varying float coating;
      void main() {
        n = normalMatrix * normal;
        vec4 pos = modelViewMatrix * vec4(position, 1.);
        v = -pos.xyz;
        albedo = color;
        coating = finish;
        gl_Position = projectionMatrix * pos;
      }
    `,
    fragmentShader: `
      varying vec3 n, v, albedo;
      varying float coating;
      uniform float damage;
      void main() {
        vec3 N = normalize(n), V = normalize(v);
        vec3 L = normalize(vec3(-.55, .85, .36));
        float diffuse = smoothstep(-.45, .85, dot(N, L));
        vec3 c = albedo * (.39 + .73 * diffuse);
        if (coating > .5 && coating < 3.5) {
          vec3 R = reflect(-V, N);
          float sky = smoothstep(-.25, .31, R.y);
          vec3 env = mix(vec3(.034,.045,.065), vec3(.35,.64,.92), sky);
          float reflection = smoothstep(.28, .77, sin(R.x*11. + R.y*9.) * .62 + .35*cos(R.x*19. - R.y*13.));
          env = mix(env, vec3(1.,.94,.84), reflection * sky * .64);
          env += .43 * exp(-18. * abs(R.y - .12));
          float rim = pow(1.-clamp(dot(N, V), 0., 1.), 3.);
          float gleam = pow(max(0., dot(R, L)), 38.);
          if (coating > 2.5) c = env;
          else if (coating > 1.5) c = vec3(.007,.013,.032) + env * (.115 + rim * .55);
          else c += env * (.022 + rim * .45) + vec3(.38,.042,.024) * pow(max(0., N.y), 6.) * albedo.r;
          c += vec3(.95,.92,.82) * gleam;
        } else if (coating > 3.5) c = albedo * 1.3;
        gl_FragColor = vec4(c * (1. - .54 * damage), 1.);
        #include <colorspace_fragment>
      }
    `,
  });
  if (spec.model === 'PlayerMuscle') mesh.scale.x = 1.045;
  mesh.position.y = root;
  return mesh;
}
