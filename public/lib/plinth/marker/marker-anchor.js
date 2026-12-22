// Marker anchors: a printed marker (QR code by default) of known size gives
// every device the same, metric, world-fixed reference — what a shared
// tabletop needs for multiplayer.
//
// How it fuses with tracking:
//   * Detection runs on a throttled, downscaled copy of exactly the camera
//     frame being tracked (captured in onCameraFrame) in a separate worker.
//   * When a detection for frame k arrives, it is combined with the tracked
//     camera pose of frame k: the corner rays are intersected with the plane
//     the marker lies on, giving its world position, heading and size.
//   * Size vs. the known physical size reveals the true scale, so the world
//     is rescaled once (and drift corrected gently afterwards): world units
//     become metres.
//   * The anchor is filtered; when the marker leaves the view the anchor
//     simply stays where it is in the tracked world.

import {
  quatFromYaw, normalizeAngle, sub3, add3, scale3, norm3, cross3, dot3, normalize3,
  quatMul, quatRotate, quatSlerp, quatIdentity, lerp3, mat3T, mat3ToQuat,
} from '../core/math.js';
import { pixelRay, projectPoint } from '../vision/geometry.js';

/**
 * Detector backed by jsQR in a worker (with automatic main-thread fallback if
 * the worker fails to initialize). Runs a full-frame pass followed by a
 * contrast-enhanced center-crop pass so small, tilted, or dimly lit printed
 * QR anchors still decode reliably on mobile cameras.
 */
export function createJsQrDetector({ scriptUrl, inversionAttempts = 'attemptBoth' } = {}) {
  const abs = new URL(scriptUrl, typeof document !== 'undefined' ? document.baseURI : undefined).href;
  const src = `
    importScripts(${JSON.stringify(abs)});
    function formatCode(code, ox, oy) {
      if (!code || !code.location) return null;
      const l = code.location;
      return {
        data: code.data,
        corners: [
          { x: l.topLeftCorner.x + ox, y: l.topLeftCorner.y + oy },
          { x: l.topRightCorner.x + ox, y: l.topRightCorner.y + oy },
          { x: l.bottomRightCorner.x + ox, y: l.bottomRightCorner.y + oy },
          { x: l.bottomLeftCorner.x + ox, y: l.bottomLeftCorner.y + oy },
        ],
      };
    }
    function stretchRegion(rgba, width, height, x0, y0, rw, rh) {
      const out = new Uint8ClampedArray(rw * rh * 4);
      let lo = 255;
      let hi = 0;
      for (let y = 0; y < rh; y += 2) {
        let row = ((y0 + y) * width + x0) * 4;
        for (let x = 0; x < rw; x += 2) {
          const i = row + x * 4;
          const lum = (rgba[i] * 77 + rgba[i + 1] * 150 + rgba[i + 2] * 29) >> 8;
          if (lum < lo) lo = lum;
          if (lum > hi) hi = lum;
        }
      }
      const span = Math.max(24, hi - lo);
      const scale = 255 / span;
      let dst = 0;
      for (let y = 0; y < rh; y++) {
        let row = ((y0 + y) * width + x0) * 4;
        for (let x = 0; x < rw; x++) {
          const i = row + x * 4;
          const lum = (rgba[i] * 77 + rgba[i + 1] * 150 + rgba[i + 2] * 29) >> 8;
          const v = Math.max(0, Math.min(255, ((lum - lo) * scale) | 0));
          out[dst++] = v;
          out[dst++] = v;
          out[dst++] = v;
          out[dst++] = 255;
        }
      }
      return out;
    }
    self.onmessage = (e) => {
      const { id, buffer, width, height, tryEnhanced } = e.data;
      let out = null;
      try {
        const rgba = new Uint8ClampedArray(buffer);
        const opts = { inversionAttempts: ${JSON.stringify(inversionAttempts)} };
        let code = jsQR(rgba, width, height, opts);
        if (code) {
          out = formatCode(code, 0, 0);
        } else if (tryEnhanced && width >= 160 && height >= 160) {
          // Contrast-normalized center crop (covers the reticle area cleanly).
          const rw = Math.round(width * 0.68);
          const rh = Math.round(height * 0.68);
          const x0 = (width - rw) >> 1;
          const y0 = (height - rh) >> 1;
          const crop = stretchRegion(rgba, width, height, x0, y0, rw, rh);
          code = jsQR(crop, rw, rh, opts);
          if (code) out = formatCode(code, x0, y0);
        }
      } catch (err) { out = null; }
      self.postMessage({ id, result: out });
    };`;

  let worker = null;
  let workerFailed = false;
  let mainThreadLoader = null;
  let nextId = 1;
  let scanSeq = 0;
  const waiting = new Map();

  const failWorker = () => {
    workerFailed = true;
    if (worker) {
      try { worker.terminate(); } catch {}
      worker = null;
    }
    for (const [id, entry] of waiting) {
      clearTimeout(entry.timer);
      entry.resolve(null);
      waiting.delete(id);
    }
  };

  try {
    worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    worker.onmessage = (e) => {
      const entry = waiting.get(e.data.id);
      if (!entry) return;
      clearTimeout(entry.timer);
      waiting.delete(e.data.id);
      entry.resolve(e.data.result);
    };
    worker.onerror = () => failWorker();
    worker.onmessageerror = () => failWorker();
  } catch {
    workerFailed = true;
  }

  const ensureMainThreadJsQr = () => {
    if (typeof globalThis.jsQR === 'function') return Promise.resolve(globalThis.jsQR);
    if (mainThreadLoader) return mainThreadLoader;
    if (typeof document === 'undefined') return Promise.resolve(null);
    mainThreadLoader = new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = abs;
      s.async = true;
      s.onload = () => resolve(typeof globalThis.jsQR === 'function' ? globalThis.jsQR : null);
      s.onerror = () => resolve(null);
      document.head.appendChild(s);
    });
    return mainThreadLoader;
  };

  return {
    detect({ data, width, height }) {
      scanSeq++;
      const tryEnhanced = scanSeq % 2 === 0;
      if (worker && !workerFailed) {
        const id = nextId++;
        return new Promise((resolve) => {
          const timer = setTimeout(() => {
            if (!waiting.has(id)) return;
            waiting.delete(id);
            resolve(null);
          }, 2000);
          waiting.set(id, { resolve, timer });
          try {
            worker.postMessage({ id, buffer: data.buffer, width, height, tryEnhanced }, [data.buffer]);
          } catch {
            clearTimeout(timer);
            waiting.delete(id);
            failWorker();
            resolve(null);
          }
        });
      }
      return ensureMainThreadJsQr().then((fn) => {
        if (!fn) return null;
        try {
          const code = fn(data, width, height, { inversionAttempts });
          if (!code || !code.location) return null;
          const l = code.location;
          return {
            data: code.data,
            corners: [l.topLeftCorner, l.topRightCorner, l.bottomRightCorner, l.bottomLeftCorner],
          };
        } catch {
          return null;
        }
      });
    },
    dispose() {
      failWorker();
    },
  };
}

function quadIsPlausible(c) {
  const sides = [0, 1, 2, 3].map((i) => Math.hypot(c[(i + 1) % 4].x - c[i].x, c[(i + 1) % 4].y - c[i].y));
  const mn = Math.min(...sides);
  const mx = Math.max(...sides);
  if (mn < 12 || mx / mn > 3.5) return false;
  // Convex and consistently wound.
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = c[i]; const b = c[(i + 1) % 4]; const d = c[(i + 2) % 4];
    const cr = (b.x - a.x) * (d.y - b.y) - (b.y - a.y) * (d.x - b.x);
    if (!sign) sign = Math.sign(cr); else if (Math.sign(cr) !== sign) return false;
  }
  return true;
}

// Recover the printed square's axes independently of the tracker's estimate
// of gravity. The two diagonals have the same midpoint, so corner depths d
// satisfy d0*r0 + d2*r2 = d1*r1 + d3*r3. Taking dot products with cross
// products of ray pairs gives the four depths up to a common scale.
function surfaceAlignment(rays, yaw, centerRay, size) {
  const [a, b, c, d] = rays; // canonical TL, TR, BR, BL, even from the far side
  const depths = [dot3(b, cross3(c, d)), dot3(a, cross3(c, d)),
    dot3(a, cross3(b, d)), dot3(a, cross3(b, c))];
  if (depths.some(v => Math.abs(v) < 1e-7 || v * depths[0] <= 0)) return null;
  const [tl, tr, br, bl] = rays.map((r, i) => scale3(r, depths[i] / depths[0]));
  const across = sub3(tr, tl), down = sub3(bl, tl);
  const x = normalize3(across), z = normalize3(down);
  // Ignore ill-conditioned sightings. Prefer stable gravity for small errors
  // rather than amplifying subpixel corner noise along a long board.
  const ratio = norm3(across) / norm3(down);
  if (!(ratio > .87 && ratio < 1.15) || Math.abs(dot3(x, z)) > .12) return null;
  const up = normalize3(cross3(z, x));
  if (dot3(up, tl) >= 0) return null;
  const level = up[1] > Math.cos(5 * Math.PI / 180);
  const frame = mat3ToQuat(mat3T([...x, ...up, ...cross3(x, up)]));
  // The level-plane intersections also bias the apparent center and size.
  // Express their correction in marker widths in the original yaw frame,
  // so world rescaling and pinning still operate on the same anchor.
  const mid = scale3(add3(tl, br), .5);
  const depth = centerRay[1] / mid[1];
  const local = quatFromYaw(-yaw);
  return {
    rotation: level ? quatIdentity() : quatMul(local, frame),
    offset: quatRotate(local, scale3(sub3(scale3(mid, depth), centerRay), 1 / size)),
    scale: level ? 1 : depth * (norm3(across) + norm3(down)) / (2 * size),
  };
}

export class MarkerAnchor {
  /**
   * options:
   *   detector    {detect(imageData) -> Promise<{corners, data}|null>}
   *   size        physical side length of the marker (metres), as measured
   *               between the detector's corner points
   *   match       string or RegExp the payload must match (optional)
   *   every       scan every N camera frames (default 3)
   *   scanLongSide  scan resolution long side in px (default 720)
   *   autoScale   rescale the world so it is metric (default true)
   *   trackSurface expose a local QR-plane correction alongside the level anchor
   *   smoothing   anchor blend factor per detection (default 0.3)
   *   lostAfterMs time without detections before 'markerlost' (default 1500)
   */
  constructor(options) {
    this.o = {
      every: 3,
      scanLongSide: 720,
      autoScale: true,
      smoothing: 0.3,
      lostAfterMs: 1500,
      ...options,
    };
    this.name = 'plinth-marker';
    this.engine = null;
    this.anchor = null;
    this.state = 'searching';
    this.lastSeen = 0;
    this.frameCount = 0;
    this.busy = false;
    this.busySince = 0;
    this.lastRecoveryAt = -Infinity;
    this.pending = new Map(); // frameId -> detection waiting for its pose
    this.scaleVotes = [];
    this.calibrated = !this.o.autoScale;
    this.lastMeasurement = null;
    this.canvas = null;
    this.ctx = null;
    this.frozen = false; // when true, sightings no longer move the anchor
  }

  onAttach({ engine }) {
    this.engine = engine;
    this._onResult = (r) => {
      const det = this.pending.get(r.id);
      if (det) {
        this.pending.delete(r.id);
        this._process(r.id, det);
      }
    };
    engine.on('result', this._onResult);
  }

  // Discard detections from the previous pixel axes, retaining the anchor.
  onCaptureChange() {
    this.session = (this.session || 0) + 1;
    this.busy = false;
    this.pending.clear();
    this.scaleVotes = [];
    this.lastMeasurement = null;
  }

  /** Engine stopped: the next start is a new world, so start over. */
  onStop() {
    this.onCaptureChange();
    this.anchor = null;
    this.state = 'searching';
    this.lastSeen = 0;
    this.busySince = 0;
    this.lastRecoveryAt = -Infinity;
    this.calibrated = !this.o.autoScale;
  }

  onDetach({ engine }) {
    engine.off('result', this._onResult);
    this.o.detector?.dispose?.();
  }

  onCameraFrame({ engine, frame }) {
    this.frameCount++;
    const now = performance.now();
    if (this.busy && now - this.busySince > 2500) {
      this.busy = false;
    }
    if (this.busy || this.frameCount % this.o.every !== 0) return;
    const long = this.o.scanLongSide;
    const s = Math.min(1, long / Math.max(frame.width, frame.height));
    const w = Math.max(1, Math.round(frame.width * s));
    const h = Math.max(1, Math.round(frame.height * s));
    if (!this.canvas) {
      this.canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : document.createElement('canvas');
    }
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.ctx = null;
    }
    if (!this.ctx) this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    // Same JS task as the texture upload: this is the same camera frame.
    this.ctx.drawImage(frame.source, 0, 0, w, h);
    const img = this.ctx.getImageData(0, 0, w, h);
    this.busy = true;
    this.busySince = now;
    const frameId = frame.id;
    const capW = frame.width;
    const capH = frame.height;
    const session = this.session;
    this.o.detector.detect({ data: img.data, width: w, height: h }).then((res) => {
      if (session !== this.session) return;
      this.busy = false;
      if (!res || !res.corners) return;
      const payload = typeof res.data === 'string' ? res.data.trim() : '';
      const matched = !this.o.match
        || (typeof this.o.match === 'string' ? payload === this.o.match : this.o.match.test(payload));
      engine.emit('markerseen', { data: payload, matched, trackingStatus: engine.trackingStatus });
      if (!matched) return;
      if (!quadIsPlausible(res.corners)) return;
      // If SLAM is stuck in RELOCALIZING before the board is placed, seeing the
      // QR anchor right in front of the camera breaks the deadlock immediately.
      if (!this.anchor && engine.trackingReason === 'RELOCALIZING') {
        const t = performance.now();
        if (t - this.lastRecoveryAt > 1500) {
          this.lastRecoveryAt = t;
          engine.resetTracking();
        }
      }
      const det = { ...res, data: payload, scanW: w, scanH: h, capW, capH, time: performance.now() };
      if (engine.getPose(frameId)) this._process(frameId, det);
      else {
        this.pending.set(frameId, det);
        if (this.pending.size > 8) this.pending.delete(this.pending.keys().next().value);
      }
    }).catch(() => { if (session === this.session) this.busy = false; });
  }

  onUpdate() {
    if (this.state === 'tracking' && performance.now() - this.lastSeen > this.o.lostAfterMs) {
      this.state = 'lost';
      this.engine.emit('markerlost', { anchor: this.anchor });
    }
  }

  /** Marker measurement in the world for frame `frameId`. */
  measure(frameId, det) {
    const engine = this.engine;
    const pose = engine.getPose(frameId);
    const K = engine.captureK?.cropAndScale(det.scanW, det.scanH);
    if (!pose || !K) return null;
    // Only fuse sightings from frames whose camera pose is trustworthy.
    if (pose.status && pose.status !== 'NORMAL') return null;
    const rays = det.corners.map((c) => pixelRay(pose, K, c.x, c.y));
    const minDownRay = this.anchor ? -0.05 : -0.01;
    if (rays.some((d) => d[1] > minDownRay)) return null; // must look down at the marker

    // Which horizontal plane is the marker on? Use trusted map points that
    // project inside the marker quad; default to the ground plane y = 0.
    let planeY = 0;
    const pts = engine.points;
    const ys = [];
    const inside = (u, v) => {
      let pos = 0; let neg = 0;
      for (let i = 0; i < 4; i++) {
        const a = det.corners[i]; const b = det.corners[(i + 1) % 4];
        const cr = (b.x - a.x) * (v - a.y) - (b.y - a.y) * (u - a.x);
        if (cr > 0) pos++; else neg++;
      }
      return pos === 4 || neg === 4;
    };
    for (let i = 0; i < pts.length; i += 4) {
      if (pts[i + 3] < 0.3) continue;
      const pr = projectPoint(pose, K, [pts[i], pts[i + 1], pts[i + 2]]);
      if (pr && inside(pr[0], pr[1])) ys.push(pts[i + 1]);
    }
    if (ys.length >= 4) {
      ys.sort((a, b) => a - b);
      const med = ys[ys.length >> 1];
      if (Math.abs(med) > 0.08 * Math.max(1e-3, pose.t[1])) planeY = med;
    }
    const h = pose.t[1] - planeY;
    if (h <= 1e-4) return null;
    const W = rays.map((d) => add3(pose.t, scale3(d, -h / d[1])));
    const sides = [0, 1, 2, 3].map((i) => norm3(sub3(W[(i + 1) % 4], W[i])));
    const size = sides.reduce((a, b) => a + b, 0) / 4;
    const diag1 = norm3(sub3(W[2], W[0]));
    const diag2 = norm3(sub3(W[3], W[1]));
    const maxSideRatio = this.anchor ? 1.35 : 1.95;
    const maxDiagErr = this.anchor ? 0.25 : 0.42;
    if (Math.max(...sides) / Math.min(...sides) > maxSideRatio || Math.abs(diag1 - diag2) / Math.max(diag1, diag2) > maxDiagErr) return null;
    const center = scale3(add3(add3(W[0], W[1]), add3(W[2], W[3])), 0.25);
    const xAxis = add3(sub3(W[1], W[0]), sub3(W[2], W[3]));
    const yaw = Math.atan2(-xAxis[2], xAxis[0]);
    const measurement = { center, yaw, size, planeY, frameId, data: det.data };
    if (this.o.trackSurface) measurement.surfaceAlignment = surfaceAlignment(rays, yaw, sub3(center, pose.t), size);
    return measurement;
  }

  _process(frameId, det) {
    const engine = this.engine;
    const m = this.measure(frameId, det);
    if (!m) return;
    const physical = this.o.size;

    // Metric scale.
    if (this.o.autoScale && physical) {
      const k = physical / m.size;
      if (!this.calibrated) {
        if (m.planeY !== 0) {
          // The tracker's ground is not the marker's surface (e.g. it started
          // on the floor): restart tracking with the marker plane as ground.
          const pose = engine.lastResult?.pose;
          const cur = pose ? { q: pose.q, t: [pose.t[0] * k, (pose.t[1] - m.planeY) * k, pose.t[2] * k] } : null;
          engine.resetTracking({ continuePose: cur, cameraHeight: cur ? cur.t[1] : engine.opts.cameraHeight * k });
          if (this.anchor) engine.removeAnchor(this.anchor);
          this.anchor = null;
          return;
        }
        engine.rescaleWorld(k, m.center);
        this.calibrated = true;
        m.size *= k;
      } else {
        // Gentle drift correction once several detections agree.
        this.scaleVotes.push(k);
        if (this.scaleVotes.length >= 5) {
          const sorted = [...this.scaleVotes].sort((a, b) => a - b);
          const med = sorted[2];
          this.scaleVotes = [];
          if (Math.abs(med - 1) > 0.03) engine.rescaleWorld(1 + (med - 1) * 0.5, m.center);
        }
      }
    }

    const found = !this.anchor;
    if (this.frozen && !found) {
      // Locked by the app: keep the anchor exactly where it is.
      this.lastSeen = performance.now();
      if (this.state !== 'tracking') {
        this.state = 'tracking';
        engine.emit('markerfound', { anchor: this.anchor, data: m.data, size: m.size });
      } else {
        engine.emit('markerupdated', { anchor: this.anchor, data: m.data, size: m.size });
      }
      return;
    }
    if (found) {
      this.anchor = engine.createAnchor(m.center, quatFromYaw(m.yaw), { marker: m.data });
    } else {
      const a = this.anchor;
      const d = norm3(sub3(m.center, a.position));
      const big = d > 0.25 * (physical || m.size);
      const prev = this.lastMeasurement;
      // A large jump must be confirmed by a second consistent detection.
      if (big && !(prev && norm3(sub3(prev.center, m.center)) < 0.1 * (physical || m.size))) {
        this.lastMeasurement = m;
        return;
      }
      const alpha = big ? 1 : this.o.smoothing;
      a.position = add3(a.position, scale3(sub3(m.center, a.position), alpha));
      const curYaw = 2 * Math.atan2(a.rotation[1], a.rotation[3]);
      a.rotation = quatFromYaw(curYaw + normalizeAngle(m.yaw - curYaw) * alpha);
    }
    if (m.surfaceAlignment) {
      const previous = this.anchor.surfaceAlignment;
      const next = m.surfaceAlignment, alpha = this.o.smoothing;
      this.anchor.surfaceAlignment = previous ? {
        rotation: quatSlerp(previous.rotation, next.rotation, alpha),
        offset: lerp3(previous.offset, next.offset, alpha),
        scale: previous.scale + alpha * (next.scale - previous.scale),
      } : next;
    }
    this.lastMeasurement = m;
    this.lastSeen = performance.now();
    const wasTracking = this.state === 'tracking';
    this.state = 'tracking';
    engine.emit(found || !wasTracking ? 'markerfound' : 'markerupdated', { anchor: this.anchor, data: m.data, size: m.size });
  }
}
