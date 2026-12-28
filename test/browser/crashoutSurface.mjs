// Exercise GitHub Pages-style subpath hosting and real Plinth tracking against
// a synthetic camera moving over a textured plane. No relay or live camera.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { writeY4M } from '../plinth/browser/fake-camera.mjs';
import qrcode from 'qrcode-generator';
import { referenceFocal } from '../../public/lib/plinth/core/device-calibration.js';
import { lookAtQuat, defaultScene } from '../plinth/synth.mjs';

const root = path.resolve('public');
const server = http.createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  const file = path.resolve(root, pathname.replace(/^\/ttop-party\//, '') || 'index.html');
  const data = file.startsWith(root + path.sep) && await readFile(file).catch(() => null);
  const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.usdz': 'model/vnd.usdz+zip' };
  res.writeHead(data ? 200 : 404, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' });
  res.end(data || '');
});
// --qr uses the printable payload. Add --portrait to test the narrower view.
const qr = process.argv.includes('--qr');
const realistic = process.argv.includes('--realistic');
const landscape = qr && !process.argv.includes('--portrait');
const scene = defaultScene(1);
if (qr) {
  const code = qrcode(0, 'H');
  code.addData('TABLETOP-AR-ANCHOR-V1');
  code.make();
  const modules = { length: code.getModuleCount() };
  const matrix = Array.from(modules, (_, y) => Array.from(modules, (_, x) => code.isDark(y, x)));
  scene.qr = { matrix, size: .0967, center: [0, 0] };
}
const eye = landscape ? [0, .83, .89] : [0, .45, .47];
// Sweep to build the map, then hold the phone still for placement.
const poses = Array.from({ length: 48 }, (_, i) => ({
  q: lookAtQuat(eye, [0, 0, 0]),
  t: [.08 * Math.sin(i * Math.PI / 24), eye[1], eye[2]],
}));
const video = qr
  ? writeY4M(path.resolve('node_modules/crashout-qr.y4m'), Array(20).fill(poses[0]),
    { width: landscape ? 1280 : 720, height: landscape ? 720 : 960, focal480: referenceFocal({ platform: 'desktop' }), scene })
  : writeY4M(path.resolve('node_modules/crashout-camera.y4m'), poses.concat(Array(300).fill(poses[0])));
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
    '--use-file-for-fake-video-capture=' + video, '--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
});
try {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const page = await browser.newPage({ viewport: landscape ? { width: 844, height: 390 } : { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: realistic ? 1 : 2 });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('websocket', () => errors.push('Unexpected relay connection'));
  const url = 'http://127.0.0.1:' + server.address().port + '/ttop-party/';
  await page.goto(url + 'crashout.html');
  const model = await page.locator('a[rel=ar]').getAttribute('href');
  assert.ok((await page.request.get(new URL(model, url).href)).ok());
  const link=realistic?'#realPlay':'#play';
  await page.locator(link).evaluate(a => { a.href += '&debug'; });
  await page.tap(link);
  await page.waitForURL(realistic?'**/?crashout=surface&style=realistic&debug':'**/?crashout=surface&debug');
  await page.addStyleTag({ content: 'pre { display:none !important }' });
  if (qr) {
    await page.waitForFunction(() => window.__tabletop?.arTracker.anchorSource === 'marker', null, { timeout: 45000 });
  } else {
    await page.waitForSelector('#anchorReticle.qr-seen', { timeout: 45000 });
    await page.waitForTimeout(2000);
    await page.touchscreen.tap(195, 422);
  }
  await page.waitForSelector('#confirmPlayBtn:visible');
  await page.waitForTimeout(800);
  const project = () => page.evaluate(() => {
    const t = window.__tabletop.arTracker;
    const course = t.boardRoot.getObjectByName('Crashout');
    const player = course.getObjectByName('Crashout player');
    const screen = obj => obj.getWorldPosition(obj.position.clone()).project(t.camera);
    const up = course.up.clone().transformDirection(course.matrixWorld).transformDirection(t.camera.matrixWorldInverse);
    const edge = x => course.localToWorld(course.position.clone().set(x, 0, 0));
    const span = edge(-26).distanceTo(edge(26));
    return { span, source: t.anchorSource, start: screen(player).x, junction: screen(course).toArray().slice(0, 2), up: up.toArray() };
  });
  if(realistic){
    await page.waitForFunction(()=>{const t=window.__tabletop,c=t.crashoutClient;return c?.realistic&&c.vehicles.every(v=>v.assetReady)&&!c.backdrop.visible&&!c.sky.visible&&t.arTracker.ar.renderVirtualScene===null;},null,{timeout:60000});
    assert.equal(await page.getAttribute('body','data-crashout-style'),'realistic');
  }
  const projection = await project();
  console.log(projection);
  if (process.env.CRASHOUT_SHOTS) await page.screenshot({
    path: process.env.CRASHOUT_SHOTS + (landscape ? '/synthetic-qr.png' : qr ? '/synthetic-qr-portrait.png' : '/synthetic-table.png'),
  });
  assert.equal(projection.source, qr ? 'marker' : 'tap');
  // Compare with the synthetic table normal in camera space, even if
  // visual-only tracking initialized with a different pitch.
  const agreement = (projection.up[1] * eye[2] + projection.up[2] * eye[1]) / Math.hypot(...eye);
  assert.ok(agreement > .99, 'table and board normals must agree');
  // Aim at the physical QR center or the center tap. Close portrait views
  // can crop the approach, but the intersection must stay under the anchor.
  function checkCenter(view) {
    const [x, y] = view.junction;
    assert.ok(Math.abs(x) < (qr ? .025 : .12) && Math.abs(y) < .025, 'crossroads centered on marker or tap');
    assert.ok(view.start > x + .3, 'launch on the right');
  }
  checkCenter(projection);
  assert.ok(Math.abs(projection.span - .75) < .035, 'city spans 75 cm at default scale');
  if (landscape) {
    assert.ok(projection.start > 1, 'the approach can extend past the table');
    if (process.env.CRASHOUT_SHOTS) {
      await page.screenshot({
        path: process.env.CRASHOUT_SHOTS + '/city.png',
        style: '#placeConfirmBar, #hudMenuBtn { visibility: hidden !important; }',
      });
    }
    for (const scale of [.5, 1.8, 1]) {
      await page.locator('#cityScale').evaluate((slider, scale) => {
        slider.value = scale;
        slider.dispatchEvent(new Event('input'));
      }, scale);
      await page.waitForTimeout(300);
      const scaled = await project();
      checkCenter(scaled);
      assert.ok(Math.abs(scaled.span - scale * projection.span) < .01);
      if (scale === .5 && process.env.CRASHOUT_SHOTS) {
        await page.screenshot({ path: process.env.CRASHOUT_SHOTS + '/qr-half-scale.png' });
      }
    }
  }
  await page.tap('#confirmPlayBtn');
  await page.waitForSelector('#shootBtn:visible');
  if (landscape) {
    for (const name of ['Rush Hour', 'Tanker Run', 'Harbor Run', 'Cross Traffic']) {
      await page.tap('[aria-label="Next junction"]');
      await page.waitForSelector('.co-course:text("' + name + '")');
      await page.waitForTimeout(500);
      checkCenter(await project());
      if (process.env.CRASHOUT_SHOTS) await page.screenshot({
        path: process.env.CRASHOUT_SHOTS + '/qr-' + name.toLowerCase().replace(' ', '-') + '.png',
      });
    }
  }
  await page.tap('#shootBtn');
  await page.waitForSelector('[data-crashout=driving]');
  assert.deepEqual(errors, []);
  console.log('Static subpath, placement, projected orientation, confirmation and launch passed.');
} finally {
  await browser.close();
  server.close();
}
