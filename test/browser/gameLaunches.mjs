// Smoke all catalog games via the new lobby, in the actual static suite entry.
// --launch-only stops continuous rAF drawing in resource-limited software Chromium; the real game constructor, host state, and controls still run.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from '../plinth/browser/run-e2e.mjs';
const server = await serve();
const base = 'http://127.0.0.1:' + server.address().port + '/public/index.html?solo=1';
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--no-sandbox'] });
  for (const title of ['Stickman Showdown', 'Crashout', 'Pixel Hoops 1-on-1', 'Trademarked Basketball League Live Jam Dos Mil Veintisiete']) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await page.addInitScript(launchOnly=>{if(launchOnly)window.requestAnimationFrame=()=>0;else{const raf=requestAnimationFrame.bind(window);window.requestAnimationFrame=cb=>setTimeout(()=>raf(cb),250);}},process.argv.includes('--launch-only'));
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.goto(base);
    await page.waitForSelector('#roleBadge.is-host');
    await page.click('#stepTabBoard');
    await page.click('#setupModeBtn');
    await page.click('#stepTabGames');
    await page.click('.game-card-option[aria-label="' + title + '"]');
    assert.equal(await page.textContent('#selectedGameHeading'), title);
    assert.equal(await page.getAttribute('#startGameBtn','aria-label'), 'Start ' + title);
    await page.click('#stepTabLaunch');await page.click('#startGameBtn',{timeout:90000});
    await page.waitForSelector('#lobbyModal.hidden', { state: 'attached', timeout: 90000 });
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
