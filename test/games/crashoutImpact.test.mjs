import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import * as THREE from '../../public/vendor/three/three.module.js';
import { CrashoutEngine } from '../../public/js/shared/crashoutEngine.js';
import { CrashRun } from '../../public/js/shared/crashoutPhysics.js';
import { courses, cars, elevation } from '../../public/js/shared/crashoutCourses.js';
import { MAX_EVENTS, EFFECT_LIFE } from '../../public/js/shared/crashoutScene.js';
import { makeBoard, damageCity } from '../../public/js/games/crashoutArt.js';
import { CrashoutFx } from '../../public/js/games/crashoutFx.js';

function record() {
  const wins = [];
  const e = new CrashoutEngine([{ id: 'red', isHost: true }], { onRoundWin: id => wins.push(id) });
  e.tick(.96);
  e.handleInput('red', { shoot: true });
  e.handleInput('red', { shoot: false });
  for (let n = 0; n < 1200 && e.phase !== 'round_over'; n++) {
    e.tick(1 / 30);
    if (e.phase === 'crash' && !e.run.breakers) e.handleInput('red', { shoot: true });
  }
  assert.equal(e.phase, 'round_over');
  const action = (crashout, value, who = 'red') => e.handleInput(who, { crashout, value });
  return { e, wins, action };
}

test('thin body panels have valid baked lighting normals on every model', () => {
  const models = new Set([...cars, ...courses.flatMap(c => c.traffic.map(l => l.spec))].map(s => s.model));
  assert.equal(models.size, 10);
  for (const model of models) {
    const data = readFileSync(new URL('../../public/assets/crashout/' + model + '.bin', import.meta.url));
    const count = data.readUInt32LE();
    for (let i = 0; i < count; i++) {
      const j = 16 + i * 10 + 7;
      const length = Math.hypot(data.readInt8(j), data.readInt8(j+1), data.readInt8(j+2));
      assert.ok(Math.abs(length - 127) < 1, model + ' normal ' + i);
    }
  }
});

test('lots only take damage on grounded contact and award no points', () => {
  for (const course of courses) {
    const run = new CrashRun(course, 0);
    const p = run.player;
    Object.assign(p, { x: 6, z: 11.5, y: 0, vx: 12 });
    run.hitBuildings(p);
    p.x = 7.45;
    p.y = 30;
    run.hitBuildings(p);
    assert.ok(run.buildings.every(d => !d));
    assert.equal(run.events.length, 0);
    p.y = 0;
    run.hitBuildings(p);
    assert.equal(run.buildings.filter(Boolean).length, 1);
    assert.ok(p.vx < 0 && p.crush > 0);
    const [, , x, y, z, size] = run.events[0];
    assert.equal(x, course === courses[3] ? 8.25 : 8);
    assert.equal(z, 11.5);
    assert.ok(y >= elevation(course, z) && size < 0);
    assert.equal(run.score, 0);
    assert.equal(run.chain, 0);
  }
});

test('seek reconstructs the same dents, buildings, flashes, smoke and debris in either direction', () => {
  const { e, action } = record();
  const board = makeBoard(courses[0], 0);
  const fx = new CrashoutFx(new THREE.Group());
  const blast = e.frames.findIndex(f => f.events.some(ev => ev[5] > 0));
  const wall = e.frames.findIndex(f => f.events.some(ev => ev[5] < 0));
  assert.ok(blast >= e.crashAt && wall > blast);
  for (const f of e.frames) {
    assert.ok(f.events.length <= MAX_EVENTS);
    for (const [, at, , , z] of f.events) {
      assert.ok(Number.isFinite(z) && f.simTime >= at && f.simTime - at <= EFFECT_LIFE + .011);
    }
    fx.update(f, courses[0], board.userData.lots);
    for (const m of fx.batches) assert.ok(m.count <= m.instanceMatrix.count);
  }
  const attributes = board.geometry.attributes;
  const geometry = () => [attributes.position.array.slice(), attributes.color.array.slice()];
  action('replay');
  function seek(frame) {
    action('seek', frame);
    const state = JSON.parse(JSON.stringify(e.getState()));
    assert.equal(state.frame, frame);
    assert.equal(state.replay.playing, false);
    damageCity(board, state.buildings);
    fx.update(state, courses[0], board.userData.lots);
    return {
      state, geometry: geometry(),
      particles: fx.batches.map(m => [m.instanceMatrix.array.slice(0, m.count * 16),
        m.instanceColor?.array.slice(0, m.count * 3)]),
    };
  }
  const start = seek(0);
  const fire = seek(blast + 2);
  assert.ok(fx.glow.visible && fx.rings.visible && fx.sparks.visible);
  const hit = seek(wall);
  assert.ok(hit.state.buildings.some(Boolean) && hit.state.bodies[0][4] > 0);
  assert.notDeepEqual(hit.geometry, start.geometry);
  const end = seek(e.frames.length - 1);
  assert.ok(end.state.buildings.some(Boolean) && end.state.bodies[0][4] > 0);
  assert.deepEqual(seek(0), start);
  assert.ok(fx.batches.every(mesh => !mesh.visible));
  assert.deepEqual(seek(wall), hit);
  assert.deepEqual(seek(blast + 2), fire);
  assert.deepEqual(seek(e.frames.length - 1), end);
  fx.dispose();
  board.geometry.dispose();
  board.material.dispose();
});

test('only host or driver can control playback, which cannot rerun simulation or scoring', () => {
  const { e, action, wins } = record();
  const final = e.getState(), tape = JSON.stringify(e.frames), time = e.run.time;
  action('replay', null, 'spectator');
  assert.equal(e.phase, 'round_over');
  action('replay');
  action('seek', 10, 'spectator');
  action('pause', null, 'spectator');
  action('speed', 5);
  action('seek', NaN);
  assert.equal(e.playing, true);
  assert.equal(e.rate, 1);
  assert.equal(e.replayIndex, 0);
  for (const speed of [.25, .5, 1, 2]) {
    action('restart');
    action('speed', speed);
    e.tick(2);
    action('pause');
    const f = e.getState().frame;
    assert.equal(f, 60 * speed);
    e.tick(3);
    assert.equal(e.getState().frame, f);
    action('seek', -5);
    assert.equal(e.getState().frame, 0);
    action('seek', 1e6);
    assert.equal(e.getState().frame, e.frames.length - 1);
    action('play');
    assert.equal(e.replayIndex, 0);
  }
  e.tick(40);
  assert.equal(e.playing, false);
  assert.equal(e.phase, 'replay');
  action('close');
  assert.equal(e.run.time, time);
  assert.deepEqual(e.getState(), { ...final, reviewed: true });
  assert.deepEqual(wins, ['red']);
  assert.equal(JSON.stringify(e.frames), tape);
});

test('impact bursts are bounded, prioritize explosions and expire even with a packed street', () => {
  const r = new CrashRun(courses[0], 0);
  r.impact(0, .65, 0, 7, 1);
  for (let i = 0; i < 100; i++) r.impact(i / 100, .65, 0, 0, 1);
  assert.equal(r.events.length, MAX_EVENTS);
  assert.equal(r.events[0][5], 7);
  r.launch(.9);
  for (let i = 0; i < 100; i++) r.step(1 / 60, { stickX: 0 });
  assert.equal(r.events.length, 0);
});
