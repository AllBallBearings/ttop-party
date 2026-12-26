// Smoke all catalog games via the new lobby, in the actual static suite entry.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from '../plinth/browser/run-e2e.mjs';
const server = await serve();
const base = 'http://127.0.0.1:' + server.address().port + '/public/index.html?solo=1';
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--no-sandbox'] });
  for (const title of ['Stickman Showdown', 'Crashout', 'Pixel Hoops 1-on-1', 'Panda Ramen Rumble', 'Trademarked Basketball League Live Jam Dos Mil Veintisiete']) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.goto(base);
    await page.waitForSelector('#roleBadge.is-host');
    await page.click('#stepTabSetup');
    await page.click('#setupModeBtn');
    await page.click('#nextToGamesBtn');
    await page.click('.game-card-option[aria-label="' + title + '"]');
    assert.equal(await page.textContent('#selectedGameHeading'), title);
    assert.equal(await page.textContent('#startGameBtn'), 'Start ' + title);
    await page.click('#startGameBtn');
    await page.waitForSelector('#lobbyModal.hidden', { state: 'attached' });
    await page.waitForSelector('#touchOverlay:visible');
    await page.waitForTimeout(500);
    assert.deepEqual(errors, [], title);
    console.log('PASS launch: ' + title);
    await ctx.close();
  }
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
