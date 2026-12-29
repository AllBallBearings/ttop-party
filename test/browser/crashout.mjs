// Run against npm start with Playwright and Chromium installed.
// Optional CRASHOUT_SHOTS directory for visual inspection.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const base = process.env.TTOP_URL || 'http://127.0.0.1:3000/';
const errors = [];
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
});
async function phone(url) {
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1,
  });
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.text().includes('simplified body') || m.text().includes('Shader Error')) errors.push(m.text()); });
  // Capture the actual host-to-room snapshot to find a blast in the
  // recorded run, independent of launch timing and rendering speed.
  p.on('websocket', socket => socket.on('framesent', ({ payload }) => {
    const state = JSON.parse(payload).payload?.state;
    if (state?.phase === 'crash' && state.events.some(e => e[5] > 0)) p.firstBlast ??= state.frame;
  }));
  await p.goto(url);
  if(await p.locator('#welcomeHostBtn').isVisible())await p.tap('#welcomeHostBtn');
  return p;
}
async function shot(p, name) {
  if (process.env.CRASHOUT_SHOTS) await p.screenshot({ path: process.env.CRASHOUT_SHOTS + '/' + name + '.png' });
}
async function start(p) {
  await p.tap('#stepTabGames');
  await p.tap('.roller-dot[aria-label="Crashout"]');
  await p.tap('#stepTabLaunch');
  await p.waitForSelector('#startGameBtn[aria-label="Start Crashout"]');
  await p.waitForTimeout(700);
  await shot(p, 'catalog');
  await p.tap('#startGameBtn');
  await p.waitForSelector('[data-crashout=ready]');
}
async function drive(p) {
  await p.tap('#shootBtn');
  await p.waitForSelector('[data-crashout=driving]');
  await p.waitForTimeout(1400);
  await shot(p, 'driving');
  await p.waitForSelector('[data-crashout=crash]');
  await shot(p, 'impact');
  await p.tap('#shootBtn');
  await p.waitForTimeout(240);
  await shot(p, 'blast');
}
async function finish(p) {
  await p.waitForSelector('#roundBanner:not(.hidden)', { timeout: 70000 });
  console.log(await p.locator('.round-card').innerText());
}
try {
  const host = await phone(base + '?room=crash-' + Date.now());
  await host.waitForSelector('#roleBadge.is-host');
  await start(host);
  await host.waitForTimeout(900);
  assert.equal(await host.locator('.co-car').textContent(), '70s Muscle');
  await shot(host, 'ready');
  await drive(host);
  await finish(host);
  assert.equal(await host.locator('.co-results span:nth-child(3)').count(), 1);
  await host.tap('.co-results button');
  await host.waitForSelector('.co-guide:text("Replay")');
  await host.tap('.co-toggle');
  await host.waitForSelector('.co-toggle:text-is("Play")');
  const seek = host.locator('.co-seek');
  const bounds = await seek.boundingBox();
  const frame = async p => Number(await p.locator('.co-seek').inputValue());
  const last = Number(await seek.getAttribute('max'));
  const progress = value => host.touchscreen.tap(bounds.x + bounds.width * value, bounds.y + bounds.height / 2);
  const touch = await host.context().newCDPSession(host);
  const scrub = (type, value) => touch.send('Input.dispatchTouchEvent', { type, touchPoints:
    value == null ? [] : [{ x: bounds.x + bounds.width * value, y: bounds.y + bounds.height / 2 }] });
  await scrub('touchStart', .12);
  await scrub('touchMove', .48);
  await scrub('touchMove', .73);
  await scrub('touchEnd');
  await host.waitForTimeout(350);
  assert.ok(Math.abs(await frame(host) / last - .73) < .02);
  await shot(host, 'damage');
  await progress(.17);
  await host.waitForTimeout(350);
  const early = await frame(host);
  assert.ok(Math.abs(early / last - .17) < .02);
  await seek.press('ArrowRight');
  await host.waitForTimeout(350);
  assert.equal(await frame(host), early + 1);
  const impact = await seek.evaluate(el => parseFloat(el.style.getPropertyValue('--impact')) / 100);
  await progress(impact + .038);
  await host.waitForTimeout(400);
  await shot(host, 'replay-impact');
  assert.ok(host.firstBlast > 0);
  await progress((host.firstBlast + 5) / last);
  await host.waitForFunction(target => Math.abs(Number(document.querySelector('.co-seek').value) - target) < 2,
    host.firstBlast + 5);
  await host.waitForTimeout(400);
  await shot(host, 'replay-blast');
  const paused = await frame(host);
  await host.tap('[aria-label="Back one second"]');
  await host.waitForFunction(value => Number(document.querySelector('.co-seek').value) === value, paused - 30);
  await host.tap('[aria-label="Forward one second"]');
  await host.waitForFunction(value => Number(document.querySelector('.co-seek').value) === value, paused);
  await host.tap('[data-delta="0.25"]');
  await host.waitForSelector('[data-delta="0.25"][aria-pressed=true]');
  await host.tap('.co-toggle');
  await host.waitForSelector('.co-toggle:text-is("Pause")');
  await host.waitForTimeout(400);
  await host.tap('.co-toggle');
  await host.waitForSelector('.co-toggle:text-is("Play")');
  await seek.press('End');
  await host.waitForSelector('.co-toggle:text-is("Play again")');
  await shot(host, 'replay-end');
  await host.tap('[data-action=restart]');
  await host.waitForSelector('.co-toggle:text-is("Pause")');
  assert.ok(await frame(host) < last / 2);
  await host.tap('[data-action=close]');
  await finish(host);
  await host.waitForTimeout(380); await host.tap('#nextRoundBtn');
  await host.waitForSelector('[data-crashout=ready]');
  assert.equal(await host.locator('.co-score').textContent(), '$0');
  await host.waitForTimeout(380); await host.tap('#hudMenuBtn');
  await host.waitForTimeout(380); await host.tap('#menuBtn');
  await host.waitForTimeout(380); await host.tap('#stepTabSetup');
  await host.waitForTimeout(380); await host.tap('#joinQrBtn');
  await host.waitForSelector('#joinQrBox svg');
  const url = await host.locator('#joinUrlText').textContent();
  assert.equal(url, host.url());
  const guest = await phone(url);
  await guest.waitForSelector('[data-crashout=watch]');
  assert.ok(await guest.locator('#scaleSlider').isDisabled());
  await host.waitForTimeout(380); await host.tap('#closeJoinQrBtn');
  await host.waitForTimeout(380); await host.tap('#closeLobbyBtn');
  assert.equal(await guest.locator('#shootBtn').isVisible(), false);
  for (let i = 1; i <= 3; i++) {
    await host.tap('[aria-label="Next junction"]');
    await host.tap('[aria-label="Next car"]');
    await host.waitForTimeout(450);
    await shot(host, 'course-' + i);
  }
  await guest.waitForSelector('.co-course:text("Harbor Run")');
  await drive(host);
  await host.waitForSelector('[data-action=next]:visible', { timeout: 70000 });
  await host.tap('[data-action=replay]');
  await guest.waitForSelector('.co-guide:text("Watching")');
  assert.ok(await guest.locator('.co-seek').isDisabled());
  assert.equal(await guest.locator('.co-toggle').isVisible(), false);
  await host.tap('[data-action=close]');
  await host.waitForSelector('[data-action=next]:visible');
  await host.tap('[data-action=next]');
  await guest.waitForSelector('[data-crashout=ready]');
  assert.equal(await guest.locator('[aria-label="Next junction"]').isVisible(), false);
  await guest.tap('[aria-label="Next car"]');
  await host.waitForSelector('.co-car:text("GT-R Coupe")');
  await shot(guest, 'guest');
  await drive(guest);
  await Promise.all([finish(host), finish(guest)]);
  const board = p => p.locator('.co-results > div').innerText();
  assert.equal(await board(host), await board(guest));
  await shot(host, 'results');
  await host.tap('.co-results button');
  await guest.waitForSelector('.co-guide:text("Replay")');
  await guest.tap('.co-toggle');
  await host.waitForSelector('.co-toggle:text-is("Play")');
  await guest.tap('[data-delta="2"]');
  await host.waitForSelector('[data-delta="2"][aria-pressed=true]');
  await progress(.62);
  await guest.waitForTimeout(500);
  assert.equal(await frame(host), await frame(guest));
  await shot(guest, 'replay');
  await guest.locator('.co-seek').press('Home');
  await host.waitForFunction(() => document.querySelector('.co-seek').value === '0');
  await guest.tap('.co-toggle');
  await host.waitForSelector('.co-toggle:text-is("Play again")', { timeout: 70000 });
  await guest.tap('[data-action=close]');
  await Promise.all([finish(host), finish(guest)]);
  assert.equal(await board(host), await board(guest));
  await host.waitForTimeout(380); await host.tap('#nextRoundBtn');
  await guest.waitForSelector('.co-guide:text("Waiting")');
  assert.equal(await host.locator('.co-course').textContent(), 'Harbor Run');
  assert.equal(await guest.locator('.co-score').textContent(), '$0');
  assert.deepEqual(errors, []);
  console.log('Solo, late QR join, two drivers, replay, scores and rematch passed.');
} finally {
  if (errors.length) console.error(errors.slice(0, 4));
  await browser.close();
}
