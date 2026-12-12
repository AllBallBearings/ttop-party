// Exercise GitHub Pages-style subpath hosting and real Plinth tracking against
// a synthetic camera moving over a textured plane. No relay or live camera.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { writeY4M } from '../plinth/browser/fake-camera.mjs';
import { lookAtQuat } from '../plinth/synth.mjs';

const root = path.resolve('public');
const server = http.createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  const file = path.resolve(root, pathname.replace(/^\/ttop-party\//, '') || 'index.html');
  const data = file.startsWith(root + path.sep) && await readFile(file).catch(() => null);
  const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.usdz': 'model/vnd.usdz+zip' };
  res.writeHead(data ? 200 : 404, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' });
  res.end(data || '');
});
const eye = [0, .45, .47];
const poses = Array.from({ length: 100 }, (_, i) => ({
  q: lookAtQuat(eye, [0, 0, 0]),
  t: [.12 * Math.sin(i * Math.PI / 50), eye[1], eye[2]],
}));
const video = writeY4M(path.resolve('node_modules/crashout-camera.y4m'), poses);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
    '--use-file-for-fake-video-capture=' + video, '--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
});
try {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('websocket', () => errors.push('Unexpected relay connection'));
  const url = 'http://127.0.0.1:' + server.address().port + '/ttop-party/';
  await page.goto(url + 'crashout.html');
  const model = await page.locator('a[rel=ar]').getAttribute('href');
  assert.ok((await page.request.get(new URL(model, url).href)).ok());
  await page.tap('#play');
  await page.waitForSelector('#anchorReticle.qr-seen', { timeout: 45000 });
  await page.touchscreen.tap(195, 422);
  await page.waitForSelector('#confirmPlayBtn:visible');
  if (process.env.CRASHOUT_SHOTS) await page.screenshot({ path: process.env.CRASHOUT_SHOTS + '/synthetic-table.png' });
  await page.waitForTimeout(400);
  await page.tap('#confirmPlayBtn');
  await page.waitForSelector('#shootBtn:visible');
  await page.tap('#shootBtn');
  await page.waitForSelector('[data-crashout=driving]');
  assert.deepEqual(errors, []);
  console.log('Static subpath, measured plane hit, placement, confirmation, launch passed.');
} finally {
  await browser.close();
  server.close();
}
