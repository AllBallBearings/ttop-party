import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RelayRoom } from '../../server/roomManager.js';
import worker from '../../cloudflare-worker/src/index.js';

class Phone extends EventTarget {
  readyState = 1;
  messages = [];
  constructor(room, token = '', heartbeat = false) {
    super();
    room.attach(this);
    this.write({ type: 'hello', token, heartbeat });
    const welcome = this.messages.find(msg => msg.type === 'welcome');
    this.id = welcome.playerId;
    this.token = welcome.token;
  }
  send(text) { this.messages.push(JSON.parse(text)); }
  write(payload) { this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(payload) })); }
  broadcast(type) { this.write({ type: 'relay_broadcast', payload: { type } }); }
  close(code) { this.code = code; this.readyState = 3; }
  finish() { this.close(); this.dispatchEvent(new Event('close')); }
}

function setup(t) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  return new RelayRoom('family');
}

test('Worker discovery uses the public IP unless the invite specifies a room', async () => {
  const env = { ROOMS: { idFromName: key => key, get: key => ({ fetch: () => key }) } };
  const discover = (ip, query = '') => worker.fetch(new Request('https://relay.invalid/ws' + query, {
    headers: { Upgrade: 'websocket', 'CF-Connecting-IP': ip },
  }), env);
  const a = '192.0.2.1', b = '192.0.2.2';
  assert.equal(await discover(a), await discover(a));
  assert.notEqual(await discover(a), await discover(b));
  assert.equal(await discover(a, '?room=My_Table'), 'my_table');
  assert.equal(await discover(b, '?room=my_table'), 'my_table');
});

test('a real guest cannot reset the host or select a game for the table', t => {
  const room = setup(t);
  const host = new Phone(room), guest = new Phone(room);
  guest.write({ type: 'reset' });
  guest.broadcast('game_started');
  guest.write({ type: 'hello', token: host.token });
  assert.equal(room.lastGameStarted, null);
  assert.equal(room.hostId, host.id);
  assert.equal(room.sockets.get(host.id), host);
  assert.equal(room.players.size, 2);
});

test('latest reconnect wins, even with late messages, errors and closes', t => {
  const room = setup(t);
  const first = new Phone(room), guest = new Phone(room);
  const second = new Phone(room, first.token);
  const third = new Phone(room, first.token);
  assert.equal(first.code, 4001);
  assert.equal(second.code, 4001);
  first.broadcast('game_started');
  second.dispatchEvent(new Event('error'));
  first.finish();
  second.finish();
  t.mock.timers.tick(8000);
  assert.equal(room.sockets.get(first.id), third);
  assert.equal(room.hostId, third.id);
  assert.equal(room.lastGameStarted, null);
  third.broadcast('game_started');
  assert.equal(guest.messages.at(-1).type, 'game_started');
});

test('host reconnect within grace keeps the seat and drops the lost engine', t => {
  const room = setup(t);
  const host = new Phone(room), guest = new Phone(room);
  host.broadcast('game_started');
  host.finish();
  t.mock.timers.tick(6000);
  assert.equal(room.hostId, host.id);
  const back = new Phone(room, host.token);
  t.mock.timers.tick(2000);
  assert.equal(room.hostId, back.id);
  assert.equal(room.lastGameStarted, null);
  assert.ok(guest.messages.some(msg => msg.type === 'returned_lobby'));
});

test('expired host promotes the oldest connected guest and clears stale match state', t => {
  const room = setup(t);
  const host = new Phone(room), offline = new Phone(room), next = new Phone(room);
  host.broadcast('host_meta');
  host.broadcast('game_started');
  host.finish();
  t.mock.timers.tick(2000);
  offline.finish();
  t.mock.timers.tick(5001);
  assert.equal(room.hostId, next.id);
  assert.equal(room.lastHostMeta, null);
  assert.equal(room.lastGameStarted, null);
  assert.equal(next.messages.filter(msg => msg.type === 'you_are_host').length, 1);
  const late = new Phone(room);
  assert.ok(!late.messages.some(msg => msg.type === 'game_started'));
  assert.equal(new Phone(room, offline.token).id, offline.id);
  assert.equal(room.hostId, next.id);
});

test('a half-open host times out only after two missed probes and reconnect grace', t => {
  const room = setup(t);
  const host = new Phone(room, '', true), next = new Phone(room, '', true);
  for (let i = 0; i < 3; i++) {
    t.mock.timers.tick(20000);
    next.write({ type: 'pong' });
    assert.equal(room.hostId, host.id);
  }
  assert.equal(host.code, 4000);
  t.mock.timers.tick(7001);
  assert.equal(room.hostId, next.id);
});
