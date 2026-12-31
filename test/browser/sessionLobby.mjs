// Requires Playwright and Chromium, uses an isolated local relay and real
// browser contexts. No camera hardware is needed for this 3D/readiness test.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { WebSocketServer } from 'ws';
import { RoomManager } from '../../server/roomManager.js';
import { serve } from '../plinth/browser/run-e2e.mjs';

const server = await serve();
const rooms = new RoomManager();
const sockets = new WebSocketServer({ server });
sockets.on('connection', (ws, req) => {
  const room = new URL(req.url, 'http://localhost').searchParams.get('room');
  rooms.getRoom(room || 'local-wifi').attach(ws);
});
const origin = 'http://127.0.0.1:' + server.address().port;
const relay = origin.replace('http:', 'ws:') + '/ws';
const url = origin + '/public/index.html?debug=1&relay=' + encodeURIComponent(relay);

let browser;
const errors = [];
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--no-sandbox'] });
  const open = async (viewport) => {
    const ctx = await browser.newContext({ viewport });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', msg => {
      if (msg.text().includes('Shader Error')) errors.push(msg.text());
    });
    return page;
  };
  let snapshot;
  const wait = async (condition, timeout=15000) => {
    const end = Date.now()+timeout;
    while (!condition() && Date.now()<end) await new Promise(resolve => setTimeout(resolve, 80));
    assert.ok(condition(), 'expected authoritative snapshot');
  };
  const host = await open({ width: 390, height: 844 });
  host.on('websocket', socket => socket.on('framesent', ({payload}) => {
    try {
      const state = JSON.parse(payload).payload?.state;
      if (state?.gameId === 'tabletop-basketball') snapshot = state;
    } catch {}
  }));
  const guest = await open({ width: 1100, height: 760 });
  await host.goto(url);
  await host.click('#welcomeHostBtn');
  await host.waitForSelector('#roleBadge.is-host');
  assert.equal(await host.evaluate(() => window.__tabletop.arTracker.cameraStarted), false);
  await host.fill('#nameInput', 'Host Tester');
  await host.click('#saveNameBtn');
  await host.click('#joinQrBtn');
  const invite = await host.textContent('#joinUrlText');
  assert.equal(new URL(invite).searchParams.get('room'), new URL(host.url()).searchParams.get('room'));
  await host.click('#closeJoinQrBtn');
  await guest.goto(invite);
  await guest.waitForSelector('#roleBadge:text("HOST: Host Tester")');
  await guest.fill('#nameInput', 'Guest Tester');
  await guest.click('#saveNameBtn');
  await host.waitForSelector('.roster-item:has-text("Guest Tester")');
  await host.click('#stepTabBoard'); await host.click('#setupModeBtn');
  await guest.click('#stepTabBoard'); await guest.click('#setupModeBtn');
  await host.waitForSelector('.roster-item:has-text("Guest Tester"):has-text("3D VIEW")',{state:'attached'});
  await host.click('#stepTabGames');
  await guest.click('#stepTabGames');
  assert.equal(await guest.isDisabled('#startGameBtn'), true);
  assert.equal(await guest.locator('.game-card-option:not(:disabled)').count(), 0);
  await host.click('.game-card-option[aria-label="Trademarked Basketball League Live Jam Dos Mil Veintisiete"]');
  await guest.waitForSelector('#basketballSettings:visible');
  const select = key => '[data-basketball-option="' + key + '"]';
  assert.equal(await guest.isDisabled(select('teamSize')), true);
  await host.selectOption(select('teamSize'), '5');
  await host.selectOption(select('rules'), 'simulation');
  await host.selectOption(select('presentation'), 'realistic');
  await host.selectOption(select('bigHeads'), 'true');
  await host.selectOption(select('teamA'), 'spectres');
  await host.click('#lineupDetails summary'); await guest.click('#lineupDetails summary');
  await host.selectOption('[data-lineup="lineupA"][data-slot="0"]', '5');
  await guest.waitForFunction(() => document.querySelector('[data-basketball-option=teamSize]').value === '5'
    && document.querySelector('[data-basketball-option=teamA]').value === 'spectres'
    && document.querySelector('[data-basketball-option=bigHeads]').value === 'true'
    && document.querySelector('[data-lineup=lineupA][data-slot="0"]').value === '5');
  assert.equal(await guest.inputValue(select('rules')), 'simulation');
  assert.equal(await guest.inputValue(select('presentation')), 'realistic');
  await host.click('#stepTabBoard'); await guest.click('#stepTabBoard');
  await host.locator('#scaleSlider').evaluate(el=>{el.value='1.3';el.dispatchEvent(new Event('input',{bubbles:true}));});
  await guest.waitForFunction(()=>document.querySelector('#scaleSlider').value==='1.3');
  assert.equal(await guest.isDisabled('#scaleSlider'),true);
  await host.click('#stepTabGames'); await guest.click('#stepTabGames');
  if (process.env.LOBBY_SHOTS) {
    await host.locator('.lobby-card').evaluate(el => el.scrollTop = 0);
    await host.screenshot({ path: process.env.LOBBY_SHOTS + '/game-setup-mobile.png' });
    await guest.screenshot({ path: process.env.LOBBY_SHOTS + '/game-setup-desktop.png' });
  }
  await host.click('#stepTabLaunch');await host.click('#startGameBtn');
  await host.waitForSelector('body.tabletop-basketball-active #lobbyModal.hidden', { state: 'attached' });
  await guest.waitForSelector('body.tabletop-basketball-active #lobbyModal.hidden', { state: 'attached' });
  await host.waitForSelector('#shootBtn:visible');
  await guest.waitForSelector('#shootBtn:visible');
  await host.waitForSelector('#basketballScoreboard:visible');
  await guest.waitForSelector('#basketballScoreboard:visible');
  assert.equal(await host.textContent('#bbHomeScore .bb-team-name'), 'SPECTRES');
  await wait(() => snapshot?.players?.some(p => p.name === 'Guest Tester'));
  assert.equal(snapshot.players.find(p => p.team === 0 && p.index === 0).characterIndex, 5);
  assert.equal(snapshot.tableScale,1.3);
  const seated = () => snapshot?.players?.find(p => p.name === 'Guest Tester');
  const old = { ...seated() };
  await guest.keyboard.down('ArrowRight');
  try {
    await wait(() => {
      const now = seated();
      return now && Math.hypot(now.x-old.x, now.z-old.z) > .3;
    });
  } finally {
    await guest.keyboard.up('ArrowRight');
  }
  // A guest can reload into an active match without changing the host's rules.
  await guest.reload();
  await guest.waitForSelector('body.tabletop-basketball-active', { state: 'attached' });
  await wait(() => snapshot?.players?.some(p => p.name === 'Guest Tester'));
  // Reopen lobby over a running game, check menu and local preview persist.
  await host.click('#hudMenuBtn');
  await host.click('#menuBtn');
  await host.waitForSelector('#lobbyModal:visible');
  assert.equal(await host.evaluate(() => window.__tabletop.arTracker.mode), 'preview');
  // Rematch uses same configured lineups/settings and starts clock anew.
  const timeBefore = snapshot?.roundTime;
  await host.click('#stepTabGames');
  await host.click('#stepTabLaunch');await host.click('#startGameBtn');
  await wait(() => snapshot?.roundTime < timeBefore);
  assert.equal(snapshot.players.length,10);
  assert.deepEqual(errors, []);
  console.log('PASS: names, invite, independent browsers, readiness, host authority, settings sync, 5v5 launch, remote movement, guest reconnect, rematch');
} finally {
  await browser?.close();
  for (const client of sockets.clients) client.terminate();
  sockets.close();
  await new Promise(resolve => server.close(resolve));
}
