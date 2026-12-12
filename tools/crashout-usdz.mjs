// Build the no-install Quick Look preview using the same meshes as the game.
// Run from the repo root on macOS with node tools/crashout-usdz.mjs.
import { chmodSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { Vector3 } from 'three';
import { makeBoard, decodeCar } from '../public/js/games/crashoutArt.js';
import { courses, cars } from '../public/js/shared/crashoutCourses.js';
import { CrashRun } from '../public/js/shared/crashoutPhysics.js';

const course = courses[0];
const dest = 'public/assets/crashout';
const groups = new Map();
const point = new Vector3();
function add(mesh) {
  mesh.updateMatrixWorld();
  const { index, attributes: { position, color } } = mesh.geometry;
  const vertices = [];
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
    // Match the playable tabletop's quarter-turn about +Y.
    vertices.push('(' + [point.z, point.y + 1.9, -point.x].map(v => +(v * .007).toFixed(6)).join(',') + ')');
  }
  for (let i = 0; i < index.count; i += 3) {
    const tri = index.array.subarray(i, i + 3);
    const tint = [0, 1, 2].map(k => {
      const value = Math.sqrt(Math.max(0, color.array[tri[0] * 3 + k]));
      return (Math.round(value * 12) / 12) ** 2;
    }).map(v => +v.toFixed(3)).join(',');
    if (!groups.has(tint)) groups.set(tint, { points: new Map(), faces: [] });
    const { points, faces } = groups.get(tint);
    for (const j of tri) {
      const p = vertices[j];
      if (!points.has(p)) points.set(p, points.size);
      faces.push(points.get(p));
    }
  }
}

// Frame the junction, including a short approach, at ~36 cm wide.
add(makeBoard({ ...course, points: [[-38, 0], ...course.points.slice(1)] }, 0));
const run = new CrashRun(course, 0);
run.launch(.9);
while (run.player.z < -12) run.step(1 / 60, { stickX: 0 });
for (const body of run.bodies) {
  if (body.hidden || Math.abs(body.x) > 24) continue;
  const bytes = readFileSync(dest + '/' + body.spec.model + '.bin');
  const paint = body.spec.paint ?? (body.lane.target ? 0xffa726 : [0x35a7af, 0xd88548, 0x9ca6db, 0xe7e1d3][body.id % 4]);
  const mesh = decodeCar(body.spec, paint, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
  mesh.position.set(body.x, mesh.position.y + .075, -body.z);
  mesh.rotation.y = -body.yaw;
  add(mesh);
}
const usd = [`#usda 1.0
(
  defaultPrim = "Crashout"
  metersPerUnit = 1
  upAxis = "Y"
)
def Xform "Crashout" {
  token preliminary:anchoring:type = "plane"
  token preliminary:planeAnchoring:alignment = "horizontal"
`];
let i = 0;
for (const [color, { points, faces }] of groups) {
  usd.push(`def Material "Paint${i}" {
  token outputs:surface.connect = </Crashout/Paint${i}/Shader.outputs:surface>
  def Shader "Shader" {
    uniform token info:id = "UsdPreviewSurface"
    color3f inputs:diffuseColor = (${color})
    float inputs:roughness = 0.58
    token outputs:surface
  }
}
def Mesh "Part${i}" (
  prepend apiSchemas = ["MaterialBindingAPI"]
) {
  rel material:binding = </Crashout/Paint${i}>
  int[] faceVertexCounts = [${Array(faces.length / 3).fill(3)}]
  int[] faceVertexIndices = [${faces}]
  point3f[] points = [${[...points.keys()]}]
  uniform token subdivisionScheme = "none"
}
`);
  i++;
}
usd.push('}');
const file = 'node_modules/Crashout.usda';
const out = dest + '/Crashout.usdz';
writeFileSync(file, usd.join(''));
execFileSync('usdzip', ['--arkitAsset', file, out], { stdio: 'inherit' });
chmodSync(out, 0o644);
execFileSync('usdchecker', ['--arkit', out], { stdio: 'inherit' });
