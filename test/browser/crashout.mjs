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
  p.on('console', m => { if (m.text().includes('simplified body')) errors.push(m.text()); });
  await p.goto(url);
  return p;
}
async function shot(p, name) {
  if (process.env.CRASHOUT_SHOTS) await p.screenshot({ path: process.env.CRASHOUT_SHOTS + '/' + name + '.png' });
}
async function start(p) {
  await p.tap('#stepTabGames');
  await p.tap('.roller-dot[aria-label="Crashout"]');
  await p.waitForSelector('#startGameBtn:text("Start Crashout")');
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
  await shot(guest, 'replay');
  await finish(host);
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
