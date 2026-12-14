import test from 'node:test';
import assert from 'node:assert/strict';
import { CrashoutEngine } from '../../public/js/shared/crashoutEngine.js';
import { courses, cars, elevation, medal } from '../../public/js/shared/crashoutCourses.js';
import { CrashRun, launchQuality } from '../../public/js/shared/crashoutPhysics.js';
import { HostController } from '../../public/js/hostController.js';
import { getGameDefinition } from '../../public/js/shared/gameCatalog.js';

const red = { id: 'a', name: 'Red', isHost: true };
const blue = { id: 'b', name: 'Blue' };
const idle = { moveX: 0, moveZ: 0, stickX: 0, jump: false, shoot: false };

function until(e, phase, limit = 50) {
  for (let n = 0; e.phase !== phase && n < limit * 30; n++) e.tick(1 / 30);
  assert.equal(e.getState().phase, phase);
}

test('four junctions retain their traffic, elevations, medal gates and one target', () => {
  assert.equal(cars[0].model, 'PlayerMuscle');
  assert.deepEqual(courses.map(c => c.traffic.length), [17, 19, 17, 18]);
  assert.deepEqual(courses.map(c => elevation(c, c.start)), [16, 9, 13, 8]);
  for (const c of courses) {
    assert.equal(c.traffic.filter(t => t.target).length, 1);
    assert.equal(elevation(c, -26), 0);
    assert.deepEqual(c.medals.map(m => medal(c, m)), ['Bronze', 'Silver', 'Gold']);
    if (c.ramp) assert.equal(elevation(c, c.ramp[0] + c.ramp[1]), c.ramp[2]);
  }
});

test('tap timing, steering, braking, and finite boost budget', () => {
  assert.equal(launchQuality(0), .25);
  assert.equal(launchQuality(.8), 1);
  assert.equal(launchQuality(.95), 1);
  assert.ok(launchQuality(.96) < 1);
  const run = new CrashRun(courses[0], 0);
  run.launch(.84);
  assert.equal(run.score, 2500);
  for (let i = 0; i < 120; i++) run.step(1 / 60, { ...idle, stickX: -.3, shoot: true });
  assert.ok(run.player.x < 1.5 && run.boost > 2 && run.boost < 3.2);
  const speed = run.speed;
  run.step(1 / 60, { ...idle, jump: true });
  assert.ok(run.speed < speed);
});

test('each car can reach traffic on each runway, chain damage, use aftertouch and settle', () => {
  for (const c of courses) for (const car of cars.keys()) {
    const r = new CrashRun(c, car);
    r.launch(.9);
    let done = false;
    for (let i = 0; i < 60 * 44 && !done; i++) {
      if (r.crashTime !== null && !r.breakers) {
        assert.ok(r.slow > 0);
        r.crashbreak();
        assert.equal(r.breakers, 1);
        r.step(1 / 60, { ...idle, moveX: 1 });
        assert.ok(r.after < 3.6);
      }
      done = r.step(1 / 60, idle);
    }
    assert.ok(done && r.chain > 1 && r.breakers > 0);
    assert.equal(r.score, r.bonus + r.bodies.reduce((n, b) => n + b.points, 0));
    assert.ok(r.bodies.every(b => !b.id || b.points <= b.spec.cap));
  }
});

test('only the active driver can launch, first driver selects the shared course, one win across replay', () => {
  const wins = [];
  const e = new CrashoutEngine([red], { onRoundWin: id => wins.push(id) });
  e.addPlayerMidMatch(blue);
  e.handleInput('b', { shoot: true });
  assert.equal(e.phase, 'ready');
  e.handleInput('a', { crashout: 'course', delta: -1 });
  e.tick(.96);
  e.handleInput('a', { shoot: true });
  until(e, 'crash');
  e.handleInput('a', { shoot: true });
  assert.equal(e.run.breakers, 0, 'holding boost must not detonate on impact');
  e.handleInput('a', { shoot: false });
  e.handleInput('a', { shoot: true });
  assert.equal(e.run.breakers, 1);
  until(e, 'results');
  const total = e.getState().score;
  assert.ok(e.run.targetDown);
  e.handleInput('a', { crashout: 'replay' });
  e.tick(e.frames.length / 30 + .1);
  assert.equal(e.getState().phase, 'replay');
  assert.equal(e.getState().replay.playing, false);
  e.handleInput('a', { crashout: 'close' });
  until(e, 'results');
  assert.equal(e.getState().score, total);
  e.handleInput('a', { crashout: 'next' });
  e.handleInput('b', { crashout: 'course', delta: 1 });
  assert.equal(e.course, 3);
  assert.equal(e.getState().driver, 'b');
  e.handleInput('b', { shoot: true });
  until(e, 'round_over');
  const final = e.getState();
  assert.equal(final.players[0].score, total);
  assert.deepEqual(wins, [final.players[0].score > final.players[1].score ? 'a' : 'b']);
  e.handleInput('a', { crashout: 'replay' });
  e.handleInput('b', { crashout: 'close' });
  until(e, 'round_over');
  assert.equal(wins.length, 1);
  assert.deepEqual(e.getState().players, final.players);
});

test('disconnected driver is skipped, bot finishes, host can restart and return to lobby', () => {
  const e = new CrashoutEngine([red, blue, { id: 'bot', name: 'Bot', isBot: true }]);
  e.handleInput('a', { shoot: true });
  until(e, 'results');
  e.handleInput('a', { crashout: 'next' });
  e.removePlayer(blue.id);
  assert.equal(e.getState().driver, 'bot');
  until(e, 'round_over');
  assert.ok(e.getState().players[1].score > 0);
  assert.equal(getGameDefinition('crashout').status, 'playable');
  const noop = () => {};
  const host = new HostController({ sendRelay: noop, onLocalGameStarted: noop, onLocalState: noop,
    onHostRosterChange: noop, onLocalReturnedLobby: noop });
  try {
    host.activate([red]);
    host.startGame('crashout');
    host.handleGuestInput('a', { crashout: 'course' });
    host.handleGuestInput('a', { shoot: true });
    until(host.activeEngine, 'round_over');
    assert.equal(host.winsById.get('a'), 1);
    host.startGame();
    const state = host.activeEngine.getState();
    assert.equal(state.phase, 'ready');
    assert.equal(state.score, 0);
    assert.equal(state.course, 1);
    host.returnToLobby();
    assert.equal(host.activeEngine, null);
  } finally {
    host.deactivate();
  }
});

test('host size reaches guests at initial placement, paused join and subsequent adjustment', () => {
  const noop = () => {}, states = [];
  let size = .7;
  const host = new HostController({
    getBoardScale: () => size,
    sendRelay: msg => { if (msg.payload.type === 'game_state') states.push(msg.payload.state); },
    onLocalGameStarted: noop, onLocalState: noop, onHostRosterChange: noop, onLocalReturnedLobby: noop,
  });
  try {
    host.activate([red]);
    host.startGame('crashout', { startPaused: true });
    host.syncHumanPlayers([red, blue]);
    size = 1.4;
    host.broadcastState();
    assert.deepEqual(states.map(s => [s.players.length, s.tableScale]), [[1, .7], [2, .7], [2, 1.4]]);
    assert.ok(states.every(s => s.phase === 'ready' && s.elapsed === 0));
  } finally {
    host.deactivate();
  }
});
