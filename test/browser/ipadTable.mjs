// Synthetic rear camera + iPad sensor events, real GPU, tracker worker,
// Three camera and touch UI. Run with Playwright and Chromium installed.
import assert from 'node:assert/strict';
import { WebSocketServer } from 'ws';
import { RoomManager } from '../../server/roomManager.js';
import { chromium } from 'playwright';
import { serve } from '../plinth/browser/run-e2e.mjs';

const server = await serve();
const relay = new WebSocketServer({ server });
const rooms = new RoomManager();
relay.on('connection', ws => rooms.getRoom('ipad').attach(ws));
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
});
const errors = [];
const portrait = { width: 768, height: 1024 };
const landscape = { width: 1024, height: 768 };
const shots = process.env.CRASHOUT_SHOTS;
const fixture = async (initial) => {
  const scan = initial !== -90;
  const page = await browser.newPage({
    userAgent: initial === 0 ? 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) AppleWebKit/605.1.15'
      : 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15',
    viewport: initial ? landscape : portrait, hasTouch: true, isMobile: true,
  });
  await page.addInitScript(() => Object.defineProperty(navigator, 'maxTouchPoints', { value: 5 }));
  page.on('pageerror', e => { errors.push(e.message); console.error(e); });
  page.on('console', m => { if (/worker failed|module .* failed|Shader Error/.test(m.text())) errors.push(m.text()); });
  // Swap only the camera input. Advance one textured frame per worker
  // result so motion is reproducible on slow software WebGL.
  await page.route('**/core/camera-source.js', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()) + `
      CameraSource.prototype.start = async function () { window.feed = this; };
      CameraSource.prototype.poll = function () {
        const frame = this.next;
        this.next = null;
        return frame;
      };` });
  });
  const query = scan ? 'crashout=surface' : '';
  await page.goto('http://127.0.0.1:' + server.address().port + '/public/index.html?' + query + '&debug');
  await page.waitForFunction(() => window.__tabletop?.arTracker.engine.state === 'running');
  await page.addStyleTag({ content: 'pre {display:none!important}' });
  await page.evaluate(async initial => {
    const { render, defaultScene, lookAtQuat } = await import('/test/plinth/synth.mjs');
    const { Intrinsics } = await import('/public/lib/plinth/core/camera-model.js');
    const scene = defaultScene(9);
    scene.boxes = [];
    const camera = document.createElement('canvas');
    Object.defineProperties(feed, { width: { get: () => camera.width }, height: { get: () => camera.height } });
    const ctx = camera.getContext('2d');
    const tracker = window.__tabletop.arTracker;
    const engine = tracker.engine;
    // Real-world camera is pitched 55 degrees down, facing the same
    // textured patch as the tablet rolls. The input image is always upright.
    const h = .45, z = h * Math.tan(35 * Math.PI / 180);
    const q = lookAtQuat([0, h, z], [0, 0, 0]);
    window.frame = async (angle, x, motion) => {
      const [width, height] = angle ? [640, 480] : [480, 640];
      camera.width = width;
      camera.height = height;
      const K = Intrinsics.fromFocal(width, height, 506.4104);
      const { data } = render(scene, { q, t: [x, h, z] }, K);
      const image = ctx.createImageData(width, height);
      for (let i = 0; i < data.length; i++) {
        image.data.fill(data[i], 4 * i, 4 * i + 3);
        image.data[4 * i + 3] = 255;
      }
      ctx.putImageData(image, 0, 0);
      Object.defineProperty(window, 'orientation', { configurable: true, value: initial === 0 ? 0 : angle });
      // Reproduce a stale portrait reading or opposite landscape sign.
      Object.defineProperty(screen.orientation, 'angle', { configurable: true, value: angle === -90 ? 90 : 0 });
      if (motion) {
        // Rotation about physical X in portrait, physical Y in landscape.
        // Include an arbitrary compass heading independent of the image.
        const event = Object.assign(new Event('deviceorientation'), {
          alpha: (angle + 397) % 360, beta: angle ? 0 : 35, gamma: -Math.sign(angle) * 35,
        });
        dispatchEvent(event);
      }
      const id = ++feed.frameId;
      feed.next = { source: camera, width, height, id, time: performance.now() };
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('No result for frame ' + id)), 10000);
        const off = engine.on('result', r => {
          if (r.id === id) { off(); clearTimeout(timer); requestAnimationFrame(() => resolve()); }
        });
      });
    };
    window.measure = () => {
      const board = tracker.boardRoot.getObjectByName('Crashout');
      const cam = tracker.camera;
      const toScreen = obj => {
        const p = obj.getWorldPosition(obj.position.clone()).project(cam);
        return [(1 + p.x) * innerWidth / 2, (1 - p.y) * innerHeight / 2];
      };
      const normal = board.up.clone().transformDirection(board.matrixWorld).transformDirection(cam.matrixWorldInverse);
      return { center: toScreen(board), launch: toScreen(board.getObjectByName('Crashout player')),
        normal: normal.toArray(), anchor: tracker.anchor.position, status: engine.trackingStatus };
    };
  }, initial);
  const frames = (angle, xs, motion = true) => page.evaluate(async args => {
    for (const x of args.xs) await window.frame(args.angle, x, args.motion);
  }, { angle, xs, motion });
  const measure = () => page.evaluate(() => window.measure());
  if (!scan) {
    await page.tap('#welcomeHostBtn');
    await page.waitForSelector('#roleBadge.is-host');
    await page.tap('#stepTabBoard');
    await page.waitForTimeout(400);
    await page.tap('#scanBoardBtn');
    await page.waitForSelector('#lobbyModal.hidden', { state: 'attached' });
    await frames(initial, [0, 0, 0], false); // motion permission granted late
  }
  // The host locks an estimated placement before granting motion.
  // Solo scan requires parallax and a verified plane.
  if (scan) await frames(initial, Array.from({ length: 19 }, (_, i) => (i - 18) * .005));
  if (scan) await page.waitForSelector('#anchorReticle.qr-seen', { timeout: 5000 });
  const { width, height } = page.viewportSize();
  const tap = [Math.round(width * .53), Math.round(height * .47)];
  // Tap twice to reposition before locking.
  await page.touchscreen.tap(width / 2, height / 2);
  await page.waitForSelector('#confirmPlayBtn:visible', { timeout: 5000 });
  const original = await page.evaluate(() => window.__tabletop.arTracker.anchor.id);
  await page.touchscreen.tap(...tap);
  assert.notEqual(await page.evaluate(() => window.__tabletop.arTracker.anchor.id), original);
  await page.waitForTimeout(400); // suite's double-tap zoom guard
  await page.tap('#confirmPlayBtn');
  if (!scan) {
    await page.waitForTimeout(400);
    await page.tap('#stepTabGames');
    await page.waitForTimeout(400);
    await page.tap('.roller-dot[aria-label="Crashout"]');
    await page.tap('#stepTabLaunch');
    await page.waitForSelector('#startGameBtn[aria-label="Start Crashout"]');
    await page.waitForTimeout(400);
    await page.tap('#stepTabLaunch');await page.tap('#startGameBtn');
  }
  await page.waitForSelector('#shootBtn:visible');
  await frames(initial, [0]);
  const first = await measure();
  console.log('placed', initial, first);
  assert.ok(Math.hypot(...tap.map((v, i) => v - first.center[i])) < 3);
  assert.ok(first.launch[0] > first.center[0] + 100);
  for (const angle of [initial, ...[0, 90, -90].filter(a => a !== initial)]) {
    const size = angle ? landscape : portrait;
    await page.setViewportSize(size);
    await frames(angle, [0, 0]);
    const before = await measure();
    // A level table has no sideways normal and its vertical appears
    // foreshortened by the independently specified optical pitch.
    assert.ok(Math.abs(before.normal[0]) < .035 && Math.abs(before.normal[1] - Math.sin(35 * Math.PI / 180)) < .035,
      JSON.stringify(before));
    assert.ok(Math.hypot(...before.center.map((v, i) => v - [size.width, size.height][i] / 2)) < 70);
    assert.deepEqual(before.anchor, first.anchor);
    assert.ok(before.launch[0] > before.center[0]);
    await frames(angle, [.005, .01, .015, .02, .025, .03]);
    const after = await measure();
    const [dx, dy] = after.center.map((v, i) => v - before.center[i]);
    console.log('screen angle, dx, dy', angle, dx.toFixed(2), dy.toFixed(2));
    assert.equal(after.status, 'NORMAL');
    assert.ok(dx < -24 && Math.abs(dy) < 4);
    if (shots && angle === initial) await page.screenshot({
      path: shots + '/' + (initial === 90 ? 'landscape' : initial ? 'host' : 'portrait') + '.png',
    });
    await frames(angle, [.025, .02, .015, .01, .005, 0]);
    const back = await measure();
    assert.ok(Math.hypot(...back.center.map((v, i) => v - before.center[i])) < 4);
  }
  await page.tap('#shootBtn');
  await page.waitForSelector('[data-crashout=driving]');
  await page.close();
};
try {
  for (const angle of [-90, 90, 0]) await fixture(angle);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  relay.close();
  server.close();
}
