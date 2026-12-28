import test from 'node:test';
import assert from 'node:assert/strict';
import { CrashoutAudio } from '../../public/js/games/crashoutAudio.js';
import { prepareSamples } from '../../public/js/games/crashoutSamples.js';

const samples = await prepareSamples();
const hit = (id, size = 0, x = 0) => [id, 0, x, 0, 0, size, .5];
const frame = (index, events, extra) => ({
  course: 0, turn: 1, car: 0, phase: 'crash', stage: 'crash', simTime: index / 30,
  frame: index, events, bodies: [[0, 0, 0, 0]], ...extra,
});

function fixture() {
  const mix = new CrashoutAudio({ ctx: { state: 'running', currentTime: 0 } });
  mix.ctx = mix.sound.ctx;
  mix.bank = samples;
  const calls = [];
  mix.play = (...args) => calls.push(args);
  return { mix, calls };
}

test('every car and collision variant has finite audio and headroom', () => {
  assert.equal(samples.motor.length, 4);
  for (const data of Object.values(samples).flat()) {
    const peak = data.reduce((max, x) => Math.max(max, Math.abs(x)), 0);
    assert.ok(peak > .1 && peak < 1);
  }
});

test('late join, repeats, rewind, replay exit and mute never re-fire a collision', () => {
  const { mix, calls } = fixture();
  let prev;
  function send(s) {
    mix.apply(s, prev);
    prev = s;
  }
  send(frame(4, [hit(1)]));
  send(frame(5, [hit(1)]));
  send(frame(5, [hit(1)]));
  send(frame(2, []));
  send(frame(6, [hit(1)]));
  send(frame(2, [hit(2)], { replay: { playing: true } }));
  send(frame(6, [hit(2)]));
  mix.sound.muted = true;
  send(frame(7, [hit(3)]));
  mix.sound.muted = false;
  send(frame(8, [hit(3)]));
  assert.equal(calls.length, 0);
  send(frame(9, [hit(4)]));
  send(frame(0, [], { turn: 2 }));
  send(frame(1, [hit(1)], { turn: 2 }));
  assert.equal(calls.filter(([buffer]) => samples.metal.includes(buffer)).length, 2);
});

test('skipped frames preserve distinct materials and stereo direction, with blasts first', () => {
  const { mix, calls } = fixture();
  const prev = frame(1, []);
  mix.apply(prev);
  mix.apply(frame(4, [hit(1, 0, -3), hit(2, -1, 6), hit(3, 10), hit(4, 0, 20), hit(5, 0, 22)]), prev);
  assert.equal(calls.length, 4);
  assert.equal(calls[0][0], samples.blast);
  assert.ok(samples.metal.includes(calls[1][0]) && calls[1][3] < 0);
  assert.ok(samples.stone.includes(calls[2][0]) && calls[2][3] > 0);
});

test('realistic mode selection is isolated and defaults to original voxel', () => {
  const audio = new CrashoutAudio({});
  assert.equal(audio.style,'voxel');
  audio.setStyle('realistic');
  assert.equal(audio.style,'realistic');
  audio.recordedBank = {city:1};
  audio.setStyle('voxel');
  assert.equal(audio.recordedBank,null);
  assert.equal(audio.bank,null);
  assert.equal(audio.style,'voxel');
  assert.equal(new CrashoutAudio({}, {style:'realistic'}).style,'realistic');
});
