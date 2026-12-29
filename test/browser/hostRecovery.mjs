// Run with Playwright Chromium or --webkit. RELAY_URL can point at a local
// Worker emulator to check the same static files against the previous relay.
import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright';
import { WebSocket, WebSocketServer } from 'ws';
import { RoomManager } from '../../server/roomManager.js';
import { serve } from '../plinth/browser/run-e2e.mjs';
import { writeY4M } from '../plinth/browser/fake-camera.mjs';
import { defaultScene, lookAtQuat } from '../plinth/synth.mjs';
import { referenceFocal } from '../../public/lib/plinth/core/device-calibration.js';
import qrcode from 'qrcode-generator';
import path from 'node:path';

const safari = process.argv.includes('--webkit');
const browserName = safari ? 'webkit' : 'chromium';
const server = await serve();
const rooms = new RoomManager();
const sockets = new WebSocketServer({ server });
sockets.on('connection', (ws, req) => {
  const room = new URL(req.url, 'http://localhost').searchParams.get('room');
  rooms.getRoom(room || 'local-wifi').attach(ws);
});
const origin = 'http://127.0.0.1:' + server.address().port;
const relay = process.env.RELAY_URL || origin.replace('http:', 'ws:') + '/ws';
const home = origin + '/public/index.html?debug=1&relay=' + encodeURIComponent(relay);
const errors = [];
const peers = [];
async function peer(name, room) {
  const url = new URL(relay);
  if (room) url.searchParams.set('room', room);
  const ws = new WebSocket(url);
  peers.push(ws);
  return new Promise((resolve, reject) => {
    ws.on('error', reject);
    ws.on('open', () => ws.send(JSON.stringify({ type: 'hello', name })));
    ws.on('message', data => {
      const msg = JSON.parse(data);
      if (msg.type === 'welcome') {
        if (msg.isHost) ws.send(JSON.stringify({type:'relay_broadcast',payload:{type:'host_meta',selectedGameId:'stickman-showdown',inGame:false,bots:[],wins:{}}}));
        resolve({ ws, ...msg });
      }
    });
  });
}
function camera() {
  const scene = defaultScene(1);
  const code = qrcode(0, 'H');
  code.addData('TABLETOP-AR-ANCHOR-V1');
  code.make();
  const rows = { length: code.getModuleCount() };
  const matrix = Array.from(rows, (_, y) => Array.from(rows, (_, x) => code.isDark(y, x)));
  scene.qr = { matrix, size: .0967, center: [0, 0] };
  const t = [0, .45, .47];
  return writeY4M(path.resolve('node_modules/host-qr.y4m'), Array(12).fill({ t, q: lookAtQuat(t, [0, 0, 0]) }),
    { width: 720, height: 960, scene, focal480: referenceFocal({ platform: 'desktop' }) });
}

let browser;
try {
  browser = safari ? await webkit.launch() : await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
      '--use-file-for-fake-video-capture=' + camera(), '--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  });
  const dad = await peer('Dad');
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  page.on('pageerror', error => { console.error(error.message); errors.push(error.message); });
  const shot = async name => {
    if (process.env.HOST_SHOTS) await page.screenshot({ path: process.env.HOST_SHOTS + '/' + browserName + '-' + name + '.png' });
  };
  const tap = async selector => {
    await page.waitForTimeout(400);
    await page.tap(selector);
  };
  const visible = selector => page.waitForSelector(selector + ':visible');
  // No live camera in the WebKit runner. Exercise its 3D fallback.
  if (safari) await page.addInitScript(() => {
    if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException('No test camera', 'NotAllowedError');
    };
  });
  await page.goto(home + '&shared=1');
  await page.addStyleTag({ content: 'pre { display: none !important }' });
  await visible('#roleBadge:text("HOST: Dad")');
  if (!safari) {
    // Camera is intentionally off until a user requests placement.
    await tap('#stepTabBoard');
    await tap('#scanBoardBtn');
    await page.waitForFunction(() => window.__tabletop.arTracker.anchorSource === 'marker', null, { timeout: 45000 });
    await visible('#confirmPlayBtn');
    await tap('#confirmPlayBtn');
    await page.evaluate(() => { window.originalAnchor = window.__tabletop.arTracker.anchor; });
  }
  await tap('#stepTabGames');
  await visible('#gamesPlayerChip:text("2 Players")');
  await tap('.session-menu summary');
  await visible('#newTableBtn');
  await shot('guest');
  assert.equal(await page.isDisabled('#startGameBtn'), true);
  assert.ok(await page.locator('.game-roller.readonly').count());
  if(!(await page.isVisible('#newTableBtn'))) await tap('.session-menu summary');
    await tap('#newTableBtn');
  await visible('#roleBadge.is-host');
  await tap('#stepTabGames');
  await visible('#gamesPlayerChip:text("1 Player")');
  const room = new URL(page.url()).searchParams.get('room');
  assert.match(room, /^[a-f0-9]{32}$/);
  if (!safari) assert.ok(await page.evaluate(() => {
    const t = window.__tabletop.arTracker;
    return t.anchor === window.originalAnchor && t.locked && t.anchorSource === 'marker';
  }));
  await tap('.roller-dot[aria-label="Crashout"]');
  await tap('#stepTabLaunch');
  await visible('#startGameBtn[aria-label="Start Crashout"]');
  await page.waitForTimeout(700);
  await shot('host');
  await tap('#stepTabSetup');
  await tap('#joinQrBtn');
  const invite = new URL(await page.textContent('#joinUrlText'));
  assert.equal(invite.searchParams.get('room'), room);
  assert.equal(invite.searchParams.get('relay'), relay);
  await tap('#closeJoinQrBtn');
  const friend = await peer('Friend', room);
  assert.equal(friend.isHost, false);
  assert.equal(friend.roomKey, room);
  assert.notEqual(friend.hostId, dad.playerId);
  assert.equal((await peer('Guest')).hostId, dad.playerId);
  await tap('#stepTabGames');
  await visible('#gamesPlayerChip:text("2 Players")');
  await tap('#stepTabLaunch');
  await tap('#startGameBtn');
  await visible('[data-crashout=ready]');
  console.log(browserName, 'fresh host, independent original host, invite and Crashout start passed');
  await page.goto(home + '&shared=1');
  await visible('#roleBadge:text("HOST: Dad")');
  await tap('#stepTabGames');
  if(!(await page.isVisible('#soloModeBtn'))) await tap('.session-menu summary');
  await tap('#soloModeBtn');
  await visible('#roleBadge:text("SOLO")');
  await tap('#stepTabGames');
  await visible('#gamesPlayerChip:text("1 Player")');
  await page.waitForTimeout(1800);
  assert.equal(new URL(page.url()).searchParams.get('solo'), '1');
  await tap('.roller-dot[aria-label="Crashout"]');
  await tap('#stepTabLaunch');
  await visible('#startGameBtn[aria-label="Start Crashout"]');
  await tap('#startGameBtn');
  await page.waitForFunction(() => document.body.dataset.crashout === 'ready');
  if (safari) {
    await tap('#hudMenuBtn');
    await tap('#menuBtn');
    const solo = page.url();
    page.once('dialog', dialog => dialog.dismiss());
    if(!(await page.isVisible('#newTableBtn'))) await tap('.session-menu summary');
    await tap('#newTableBtn');
    assert.equal(page.url(), solo);
    await visible('#closeLobbyBtn');
  }
  await page.reload();
  await visible('#roleBadge:text("SOLO")');
  if(!(await page.isVisible('#newTableBtn'))) await tap('.session-menu summary');
    await tap('#newTableBtn');
  await visible('#roleBadge:text("YOU ARE HOST")');
  assert.notEqual(new URL(page.url()).searchParams.get('room'), room);
  console.log(browserName, 'solo, reload and return to hosting passed');
  const departing = await peer('Departing', 'handoff');
  await page.goto(home + '&room=handoff');
  await visible('#roleBadge:text("HOST: Departing")');
  await tap('#stepTabGames');
  departing.ws.close();
  await visible('#tableStatus:text("reconnect")');
  await visible('#roleBadge.is-host');
  await tap('#stepTabLaunch');
  await visible('#startGameBtn:enabled');
  let attempts = 0;
  await page.routeWebSocket('**/offline', async socket => {
    attempts++;
    await socket.close();
  });
  await page.goto(origin + '/public/index.html?relay=' + encodeURIComponent(origin.replace('http:', 'ws:') + '/offline') + '&shared=1');
  await visible('#tableStatus:text("Retrying")');
  if(!(await page.isVisible('#soloModeBtn'))) await tap('.session-menu summary');
  await tap('#soloModeBtn');
  await visible('#roleBadge:text("SOLO")');
  await tap('#stepTabGames');
  const stopped = attempts;
  await page.waitForTimeout(1800);
  assert.equal(attempts, stopped);
  assert.equal(await page.isEnabled('#startGameBtn'), true);
  assert.deepEqual(errors, []);
  console.log(browserName, 'guest promotion and offline recovery passed');
} finally {
  await browser?.close();
  for (const peer of peers) peer.close();
  sockets.close();
  server.close();
}
