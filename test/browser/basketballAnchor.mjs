// Synthetic printed tabletop QR, actual camera pipeline and game launch.
// This verifies marker placement in a browser, not physical phone tracking.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from '../plinth/browser/run-e2e.mjs';
import { writeY4M } from '../plinth/browser/fake-camera.mjs';
import { defaultScene, lookAtQuat } from '../plinth/synth.mjs';
import { referenceFocal } from '../../public/lib/plinth/core/device-calibration.js';
import qrcode from 'qrcode-generator';
import path from 'node:path';
const server = await serve();
const origin = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  const scene = defaultScene(1);
  const qr = qrcode(0, 'H');
  qr.addData('TABLETOP-AR-ANCHOR-V1');
  qr.make();
  scene.qr = { matrix: Array.from({ length: qr.getModuleCount() }, (_, y) =>
      Array.from({ length: qr.getModuleCount() }, (_, x) => qr.isDark(y, x))),
    size: .0967, center: [0, 0] };
  const t = [0, .45, .47];
  const file = writeY4M(path.resolve('node_modules/basketball-qr.y4m'),
    Array(12).fill({ t, q: lookAtQuat(t, [0, 0, 0]) }),
    { width: 720, height: 960, scene, focal480: referenceFocal({ platform: 'desktop' }) });
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: [
    '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
    '--use-file-for-fake-video-capture=' + file, '--enable-unsafe-swiftshader', '--use-angle=swiftshader'
  ] });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  await page.goto(origin + '/public/index.html?solo=1&debug=1');
  await page.waitForSelector('#roleBadge.is-host');
  await page.click('#stepTabBoard');
  assert.equal(await page.evaluate(() => window.__tabletop.arTracker.cameraStarted), false);
  await page.click('#scanBoardBtn');
  await page.waitForFunction(() => window.__tabletop.arTracker.anchorSource === 'marker', null, { timeout: 45000 });
  await page.waitForSelector('#confirmPlayBtn:visible');
  await page.click('#confirmPlayBtn');
  const before = await page.evaluate(() => {
    const t = window.__tabletop.arTracker;
    window.anchorBeforeGame = t.anchor;
    return { source: t.anchorSource, locked: t.locked, mode: t.mode };
  });
  assert.deepEqual(before, { source: 'marker', locked: true, mode: 'ar' });
  await page.click('#stepTabGames');
  await page.click('.game-card-option[aria-label="Trademarked Basketball League Live Jam Dos Mil Veintisiete"]');
  await page.click('#stepTabLaunch');await page.click('#startGameBtn');
  await page.waitForSelector('body.tabletop-basketball-active #touchOverlay:visible');
  const after = await page.evaluate(() => {
    const t = window.__tabletop.arTracker;
    return { same: t.anchor === window.anchorBeforeGame, mode: t.mode, locked: t.locked,
      visible: t.boardPivot.visible, children: t.boardRoot.children.length };
  });
  assert.equal(after.same, true);
  assert.equal(after.mode, 'ar');
  assert.equal(after.locked, true);
  assert.equal(after.visible, true);
  assert.ok(after.children > 0);
  await page.waitForFunction(()=>window.__tabletop.arTracker.retroPass?.lastSceneStats?.overlay===true,null,{timeout:30000});
  const retro=await page.evaluate(()=>{const t=window.__tabletop.arTracker;return {grid:t.retroPass.lastSceneStats.width,full:t.renderer.domElement.width};});
  assert.ok(retro.grid<retro.full,'only virtual layer is drawn on arcade pixel grid');
  assert.deepEqual(errors, []);
  console.log('PASS: synthetic printed QR anchors and launches Trademarked Basketball League Live Jam Dos Mil Veintisiete without moving shared board');
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
