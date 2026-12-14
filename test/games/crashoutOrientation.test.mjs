import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from '../../public/vendor/three/three.module.js';
import { ARTracker } from '../../public/js/arTracker.js';
import { orientCrashout } from '../../public/js/games/crashoutClient.js';
import { courses, elevation } from '../../public/js/shared/crashoutCourses.js';
import { makeBoard } from '../../public/js/games/crashoutArt.js';
import { CrashRun } from '../../public/js/shared/crashoutPhysics.js';
import { Intrinsics } from '../../public/lib/plinth/core/camera-model.js';
import { quatFromAxisAngle, quatFromYaw, quatMul, quatRotate } from '../../public/lib/plinth/core/math.js';
import { MarkerAnchor } from '../../public/lib/plinth/marker/marker-anchor.js';
import { projectPoint } from '../../public/lib/plinth/vision/geometry.js';
import { lookAtQuat } from '../plinth/synth.mjs';

const half = .0967 / 2;
const origin = [0, 0, 0];
const K = Intrinsics.fromFocal(390, 844, 730);
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' vs ' + b);

// Render a physical QR into the image using ground truth. The tracker may
// have a different local coordinate system, including an incorrect vertical.
function sight(eye, error = quatFromYaw(0), roll = 0, qrHalf = half) {
  const real = { q: lookAtQuat(eye, origin, roll), t: eye };
  const pose = { q: quatMul(error, real.q), t: quatRotate(error, eye) };
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => {
    const [u, v] = projectPoint(real, K, [x * qrHalf, 0, z * qrHalf]);
    return { x: u, y: v };
  });
  const marker = new MarkerAnchor({ trackSurface: true, autoScale: false });
  marker.engine = {
    getPose: () => pose, captureK: K, points: [], emit() {},
    createAnchor: (position, rotation) => ({ position, rotation }),
  };
  const detection = { corners, scanW: K.width, scanH: K.height };
  marker._process(1, detection);
  const anchor = marker.anchor;
  assert.ok(anchor);
  const board = new THREE.Group(), root = new THREE.Group();
  board.position.fromArray(anchor.position);
  board.quaternion.fromArray(anchor.rotation);
  board.scale.setScalar(marker.lastMeasurement.size / 2);
  board.add(root);
  orientCrashout(root, false, anchor.surfaceAlignment);
  const world = (x, y, z) => root.localToWorld(new THREE.Vector3(x, y, z)).toArray();
  const screen = (x, y, z) => projectPoint(pose, K, world(x, y, z));
  return { marker, detection, board, root, world, screen, pose };
}

test('QR clients share one physical course, including a sideways gravity estimate', () => {
  const sideways = quatFromAxisAngle([1, 0, 0], -Math.PI / 2);
  for (const [eye, error, roll, side] of [
    [[0, .45, .45], quatFromYaw(0), 0, 1],
    [[0, .45, .45], sideways, 0, 1],
    [[0, .45, -.45], quatFromYaw(1.2), 0, -1],
    [[.24, 1.05, .85], quatFromAxisAngle([0, 0, 1], .25), 0, 1],
    [[0, .65, 0], quatFromYaw(.3), 0, 1],
    [[0, .45, .45], quatFromYaw(0), Math.PI / 2, 0],
  ]) {
    const { screen, world, root, board, pose } = sight(eye, error, roll);
    const actual = (x, y, z) => quatRotate(error, [z, y, -x].map(v => v * .75 / 52));
    // Road base, roof and both course axes, in the same physical frame.
    for (const point of [[0, 0, 0], [10, 0, 62], [10, 12, 62], [0, 0, 124]]) {
      world(...point).forEach((v, i) => close(v, actual(...point)[i]));
    }
    const camera = new THREE.PerspectiveCamera();
    camera.quaternion.fromArray(pose.q);
    const basis = ARTracker.prototype.getBoardViewBasis.call({ mode: 'ar', anchor: {}, camera, boardRoot: board }, root);
    const junction = screen(0, 0, 0);
    if (side) assert.equal(Math.sign(basis.right[1]), side);
    for (const course of courses) {
      const run = new CrashRun(course, 0);
      const player = () => screen(run.player.x, run.player.y, -run.player.z);
      const start = player();
      const axis = side ? 0 : 1;
      const direction = side || 1;
      assert.ok(direction * (start[axis] - junction[axis]) > 100, course.name);
      close(junction[0], K.cx);
      close(junction[1], K.cy);
      run.launch(.9);
      for (let i = 0; i < 60; i++) run.step(1 / 60, { stickX: 0 });
      assert.ok(direction * (start[axis] - player()[axis]) > 0, 'moving toward junction');
    }
  }
});

test('changing scale keeps the crossroads at the physical QR center', () => {
  for (const angle of [0, .05, .25, -Math.PI / 2]) {
    const error = quatFromAxisAngle([1, 0, 0], angle);
    const { marker, board, root, world } = sight([0, .45, .45], error);
    for (const scale of [.5, .8, 1, 1.8, 2]) {
      board.scale.setScalar(marker.lastMeasurement.size * scale / 2);
      orientCrashout(root, false, marker.anchor.surfaceAlignment, scale);
      world(0, 0, 0).forEach(v => close(v, 0));
    }
  }
});

test('a larger digital QR can be compensated without moving the junction', () => {
  // Express marker-relative world units back in physical metres. On an
  // iPad the square between detected corners may actually span 16 cm.
  const { board, root, marker, world } = sight([.1, .85, .63], quatFromYaw(.1), 0, .08);
  close(marker.lastMeasurement.size, .16);
  for (const scale of [1, .6]) {
    board.scale.setScalar(marker.lastMeasurement.size * scale / 2);
    orientCrashout(root, false, marker.anchor.surfaceAlignment, scale);
    const a = world(-26, 0, 0), b = world(26, 0, 0);
    const span = Math.hypot(...a.map((v, i) => v - b[i]));
    close(span, .75 * .16 / .0967 * scale);
    if (scale === .6) assert.ok(Math.abs(span - .75) < .01);
    world(0, 0, 0).forEach(v => close(v, 0));
  }
});

test('all approaches are narrow, uncovered decks through the launch area', () => {
  for (const [index, course] of courses.entries()) {
    const mesh = makeBoard(course, index);
    const vertices = mesh.geometry.attributes.position;
    // The first box is the slab, without the approach. Measure the baked
    // vertices in tracker space, also with a different guest scale setting.
    const slab = Array.from({ length: 24 }, (_, i) => vertices.getZ(i));
    const { marker, root, board, world } = sight([.24, 1.05, .85]);
    for (const local of [.5, 1, 1.8]) for (const host of [.5, 1, 1.8]) {
      board.scale.setScalar(marker.lastMeasurement.size * local / 2);
      orientCrashout(root, false, marker.anchor.surfaceAlignment, local, host);
      const left = world(0, 0, Math.min(...slab)), right = world(0, 0, Math.max(...slab));
      close(right[0] - left[0], .75 * host);
      close(left[0] + right[0], 0);
      world(0, 0, 0).forEach(v => close(v, 0));
      close(world(0, 0, -course.start)[0], -course.start * .75 * host / 52);
    }
    let extent = 0;
    for (let i = 0; i < vertices.count; i++) {
      const z = vertices.getZ(i);
      if (z <= 26.1) continue;
      extent = Math.max(extent, z);
      assert.ok(Math.abs(vertices.getX(i)) < 5.4, course.name);
      const height = vertices.getY(i) - elevation(course, -z);
      assert.ok(height > -1.6 && height < 1, course.name + ' ' + z + ' ' + height);
    }
    assert.ok(extent >= -course.start + 10);
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
});

test('pin freezes the QR correction and preview restores chase coordinates', () => {
  const { marker, detection, root, board } = sight([0, .45, .45], quatFromAxisAngle([1, 0, 0], -Math.PI / 2));
  const alignment = marker.anchor.surfaceAlignment;
  marker.frozen = true;
  marker._process(2, detection);
  assert.equal(marker.anchor.surfaceAlignment, alignment);
  assert.equal(board.quaternion.x, 0); // parent stays level for other games
  orientCrashout(root, true, alignment);
  assert.deepEqual(root.position.toArray(), origin);
  assert.deepEqual(root.quaternion.toArray(), [0, 0, 0, 1]);
  assert.equal(root.scale.x, .125);
});

test('overhead tap records screen right once and leaves the course on the plane', () => {
  const q = lookAtQuat([0, .5, 0], origin, .7);
  const t = {
    mode: 'ar', surfaceScan: true, _emitStatus() {},
    _surfaceHit: () => ({ position: origin, rotation: quatFromYaw(-1.1) }),
    engine: {
      trackingStatus: 'NORMAL', frameState: { pose: { q } },
      createAnchor: (position, rotation) => ({ position, rotation }),
    },
  };
  ARTracker.prototype._tapToPlace.call(t, 0, 0);
  t.engine.frameState.pose.q = quatFromYaw(2);
  const root = new THREE.Group();
  orientCrashout(root, false, t.anchor.surfaceAlignment);
  assert.deepEqual(root.position.toArray(), origin);
  close(root.scale.x * half * 52, .75);
  const start = root.localToWorld(new THREE.Vector3(0, 0, 124)).normalize().toArray();
  const right = quatRotate(q, [1, 0, 0]);
  quatRotate(t.anchor.rotation, start).forEach((v, i) => close(v, right[i]));
});
