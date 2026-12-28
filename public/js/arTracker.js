import { HDRLoader } from '../vendor/three/HDRLoader.js';
import { BasketballRetroPass } from './games/basketballRetroPass.js';
// AR layer for the tabletop suite, built on the Plinth library
// (public/lib/plinth). Keeps the interface app.js expects:
//   boardRoot, update(dt), startCamera(), toggleMode(), setLocked(),
//   setBoardScale(), requestMotionPermission(), locked, mode
//
// The board is attached to a world anchor:
//   * the printed QR marker (shared reference for every player's phone,
//     with metric scale from its known printed size), or
//   * a tap on the table when no marker is used (solo play).
// Plinth's visual-inertial tracking keeps the anchor fixed in the room when
// the marker leaves the view, and draws the camera feed in sync with the pose.

import * as THREE from '../vendor/three/three.module.js';
import { PlinthThree } from '../lib/plinth/three/index.js';
import { MarkerAnchor, createJsQrDetector } from '../lib/plinth/marker/marker-anchor.js';
import { quatConj, quatFromYaw, quatMul, quatRotate } from '../lib/plinth/core/math.js';
import { HitTestType } from '../lib/plinth/core/engine.js';

const MARKER_PAYLOAD = 'TABLETOP-AR-ANCHOR-V1';
// anchor.html prints the code in an 11 cm box including a 2-module quiet zone:
// a version-3 code (29 modules) is 11 * 29 / 33 = 9.67 cm between its corners.
const MARKER_SIZE_M = 0.0967;
// Game units: the board was designed around the marker's half-width = 1 unit.
export const BOARD_UNIT_M = MARKER_SIZE_M / 2;
// Typical phone height above a table when looking down at it.
const ASSUMED_CAMERA_HEIGHT_M = 0.45;

export class ARTracker {
  constructor({ videoEl, canvasEl, onStatus, surfaceScan = false }) {
    this.surfaceScan = surfaceScan;
    this.surfaceReady = false;
    this.videoEl = videoEl;
    this.canvasEl = canvasEl;
    this.onStatus = onStatus || (() => {});
    this.mode = 'ar';
    this.locked = false;
    this.boardScale = 1.0;
    this.anchorSource = null; // 'marker' | 'tap'
    this.anchor = null; // engine anchor the board follows
    this.markerVisible = false;
    this.lastMarkerAt = 0;
    this.lastQrSeenAt = 0;
    this.lastWrongQrAt = 0;
    this.cameraStarted = false;

    // The camera feed is drawn by WebGL in sync with tracking; the <video>
    // element only decodes frames and must stay (invisibly) in the DOM.
    Object.assign(videoEl.style, {
      position: 'fixed', left: '0', top: '0', width: '2px', height: '2px',
      opacity: '0', pointerEvents: 'none', zIndex: '-1',
    });

    this.ar = new PlinthThree({
      canvas: canvasEl,
      cameraHeight: ASSUMED_CAMERA_HEIGHT_M,
      tracker: { verifiedSurfacesOnly: surfaceScan },
      capture: { video: videoEl, resolution: 'high' },
      near: 0.01,
      far: 60,
    });
    this.renderer = this.ar.renderer;
    this.scene = this.ar.scene;
    this.camera = this.ar.camera;
    this.engine = this.ar.engine;

    // Board: pivot follows the anchor; boardRoot is in game units.
    this.boardPivot = new THREE.Group();
    this.boardPivot.visible = false;
    this.scene.add(this.boardPivot);
    this.boardRoot = new THREE.Group();
    this.boardPivot.add(this.boardRoot);
    this._applyBoardScale();
    this._addBoardLights();

    // Preview mode (no camera): a virtual table and an orbit camera.
    this.previewEnv = this._createPreviewTabletop();
    this.previewEnv.visible = false;
    this.scene.add(this.previewEnv);
    this.previewCamera = new THREE.PerspectiveCamera(48, 1, 0.05, 200);
    this.previewAngle = 0.0;
    this.previewPitch = 0.58;
    this.previewDist = 13.5;
    this.previewLookAtY = 0.4;
    this._bindPreviewDrag();

    // Printed QR marker.
    this.marker = new MarkerAnchor({
      detector: createJsQrDetector({
        scriptUrl: new URL('../vendor/jsqr/jsQR.js', import.meta.url).href,
        inversionAttempts: 'attemptBoth',
      }),
      size: MARKER_SIZE_M,
      match: MARKER_PAYLOAD,
      trackSurface: true,
      every: 2,
      scanLongSide: 960,
    });
    this.engine.addPipelineModule(this.marker);
    this.engine.on('markerseen', ({ matched }) => {
      if (this.anchor) return;
      const now = performance.now();
      if (matched) {
        this.lastQrSeenAt = now;
        this._emitStatus({ qrSeen: true, message: 'QR detected — hold steady to lock...' });
      } else if (now - this.lastWrongQrAt > 2000) {
        this.lastWrongQrAt = now;
        this._emitStatus({ message: 'Different QR — use Printable QR Anchor' });
      }
    });
    this.engine.on('markerfound', ({ anchor }) => this._onMarker(anchor, true));
    this.engine.on('markerupdated', ({ anchor }) => this._onMarker(anchor, false));
    this.engine.on('markerlost', () => { this.markerVisible = false; this._emitStatus(); });
    this.engine.on('trackingstatus', () => this._emitStatus());
    this.engine.on('motionpermission', () => this._emitStatus());
    this.engine.on('camerastatuschange', ({ status, error }) => {
      if (status === 'failed') this.setPreviewMode(`Camera unavailable — Tabletop Preview active (${error?.message || error})`);
    });

    // Tap on the table to place the board when no marker is in use.
    this._tapStart = null;
    canvasEl.addEventListener('pointerdown', (e) => { this._tapStart = { x: e.clientX, y: e.clientY, t: performance.now() }; });
    canvasEl.addEventListener('pointerup', (e) => {
      const s = this._tapStart;
      this._tapStart = null;
      if (!s || performance.now() - s.t > 350 || Math.hypot(e.clientX - s.x, e.clientY - s.y) > 12) return;
      this._tapToPlace(e.clientX, e.clientY);
    });

    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  // ------------------------------------------------------------ setup helpers

  _addBoardLights() {
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x334155, 1.2);
    const dir = new THREE.DirectionalLight(0xffffff, 1.38);
    dir.position.set(9, 19, 10);
    dir.castShadow = true;
    dir.shadow.mapSize.set(2048, 2048);
    dir.shadow.camera.near = 1;
    dir.shadow.camera.far = 54;
    dir.shadow.camera.left = -16.5;
    dir.shadow.camera.right = 16.5;
    dir.shadow.camera.top = 16.5;
    dir.shadow.camera.bottom = -16.5;
    this.boardRoot.add(hemi, dir, dir.target);
    const fill = new THREE.DirectionalLight(0xbacfff, 0);
    fill.position.set(-10, 8, -6);
    this.boardRoot.add(fill);
    this.lights = { hemi, dir, fill };
    this.setGamePresentation(null);
  }

  // Game-specific lighting preserves the other games and the physical AR pose.
  setGamePresentation(presentation) {
    const crashoutReal = presentation === 'crashout-realistic';
    const wasCrashoutReal = this.gamePresentation === 'crashout-realistic';
    this.gamePresentation = presentation;
    if(crashoutReal !== wasCrashoutReal) this._setCrashoutEnvironment(crashoutReal);
    if(presentation==='arcade'){
      this.retroPass ||= new BasketballRetroPass(this.renderer);
      this.ar.renderVirtualScene=(scene,camera,overlay)=>this.retroPass.render(scene,camera,overlay);
    }else{
      this.ar.renderVirtualScene=null;
      this.retroPass?.dispose();
      this.retroPass=null;
    }
    const {hemi,dir,fill} = this.lights;
    const basketball = presentation === 'realistic' || presentation === 'arcade';
    const realistic = presentation === 'realistic';
    hemi.color.set(basketball ? (realistic?0xe4ebff:0xffead3) : 0xdbeafe);
    hemi.groundColor.set(basketball ? (realistic?0x4a3e39:0x20164e) : 0x334155);
    dir.color.set(basketball ? (realistic?0xfff3e3:0xffeba1) : 0xffffff);
    this.lightPreset = basketball ? {hemi:realistic?.55:.79,key:realistic?2.45:1.90,fill:realistic?.34:.54} : {hemi:1.2,key:1.38,fill:0};
    dir.position.set(basketball?7:9, basketball?13:19, basketball?4:10);
    dir.shadow.normalBias = basketball ? .026 : 0;
    dir.shadow.bias = basketball ? -.0001 : 0;
    dir.shadow.radius = basketball ? 2.5 : 1;
    if(crashoutReal){
      hemi.color.set(0xcde2f3);
      hemi.groundColor.set(0x595248);
      dir.color.set(0xffe5c8);
      this.lightPreset={hemi:.77,key:2.0,fill:.28};
      dir.position.set(-8,15,9);
      dir.shadow.normalBias=.018;
      dir.shadow.bias=-.0001;
      dir.shadow.radius=2.0;
    }
    this._applyGameLights(1);
    if(basketball){
      this.previewAngle = window.innerWidth > window.innerHeight ? (realistic?1.14:1.40) : .12;
      this.previewPitch = realistic?.64:.53;
    }
  }

  _setCrashoutEnvironment(enabled) {
    const token = this.crashoutEnvironmentToken = (this.crashoutEnvironmentToken || 0) + 1;
    if (!enabled) {
      if (this.crashoutOldLighting) {
        this.scene.environment = this.crashoutOldLighting.env;
        this.scene.environmentIntensity = this.crashoutOldLighting.intensity;
        this.renderer.toneMapping = this.crashoutOldLighting.mapping;
        this.renderer.toneMappingExposure = this.crashoutOldLighting.exposure;
        this.renderer.shadowMap.autoUpdate=this.crashoutOldLighting.autoShadows;
        const shadow=this.lights.dir.shadow;
        if(shadow.mapSize.x!==this.crashoutOldLighting.shadowSize){shadow.map?.dispose();shadow.map=null;shadow.mapSize.setScalar(this.crashoutOldLighting.shadowSize);}
        this.renderer.shadowMap.needsUpdate=true;
      }
      this.crashoutEnvironment?.dispose();
      this.crashoutEnvironment=null;
      this.crashoutOldLighting=null;
      return;
    }
    this.crashoutOldLighting = {env:this.scene.environment,intensity:this.scene.environmentIntensity,
      mapping:this.renderer.toneMapping,exposure:this.renderer.toneMappingExposure,autoShadows:this.renderer.shadowMap.autoUpdate,shadowSize:this.lights.dir.shadow.mapSize.x};
    this.crashoutQuality={frame:0,average:0,samples:0,last:performance.now(),level:0};
    // A 1024 shadow map is enough at phone/table scale and avoids allocating a
    // 2048 map for the densely modeled city. Dynamic contact shadows remain.
    if(innerWidth<800||navigator.hardwareConcurrency<=4){
      const shadow=this.lights.dir.shadow;
      shadow.map?.dispose();shadow.map=null;shadow.mapSize.setScalar(1024);
    }
    this.renderer.shadowMap.autoUpdate=false;
    this.renderer.shadowMap.needsUpdate=true;
    this.renderer.toneMapping=THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure=1.05;
    this.scene.environmentIntensity=.85;
    // This is only lighting/reflection data, not a photographic background.
    // In AR the physical camera pass remains unmodified.
    new HDRLoader().loadAsync(new URL('../assets/crashout/realistic/street-light.hdr',import.meta.url).href).then(texture=>{
      if(this.crashoutEnvironmentToken!==token||this.gamePresentation!=='crashout-realistic'){texture.dispose();return;}
      texture.mapping=THREE.EquirectangularReflectionMapping;
      this.crashoutEnvironment=texture;this.scene.environment=texture;
    }).catch(error=>console.warn('Crashout street lighting unavailable; using direct lighting',error));
  }

  _applyGameLights(scale) {
    this.lights.hemi.intensity=this.lightPreset.hemi*scale;
    this.lights.dir.intensity=this.lightPreset.key*scale;
    this.lights.fill.intensity=this.lightPreset.fill*scale;
  }

  setPreviewDist(dist) {
    this.previewDist = Math.max(9, Math.min(40, Number(dist) || 13.5));
  }

  setPreviewLookAtY(y) {
    this.previewLookAtY = Number.isFinite(Number(y)) ? Number(y) : 0.4;
  }

  _createPreviewTabletop() {
    const group = new THREE.Group();
    const table = new THREE.Mesh(
      new THREE.BoxGeometry(32, 0.6, 23),
      new THREE.MeshStandardMaterial({ color: 0x7c4d2b, roughness: 0.72, metalness: 0.05 }),
    );
    table.position.set(0, -0.45, 0);
    table.receiveShadow = true;
    group.add(table);
    return group;
  }

  _bindPreviewDrag() {
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    this.canvasEl.addEventListener('pointerdown', (e) => {
      if (this.mode !== 'preview') return;
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    });
    window.addEventListener('pointermove', (e) => {
      if (!dragging || this.mode !== 'preview') return;
      this.previewAngle -= (e.clientX - lastX) * 0.006;
      this.previewPitch = Math.max(0.25, Math.min(1.25, this.previewPitch + (e.clientY - lastY) * 0.005));
      lastX = e.clientX;
      lastY = e.clientY;
    });
    window.addEventListener('pointerup', () => { dragging = false; });
    this.canvasEl.addEventListener('wheel', (e) => {
      if (this.mode !== 'preview') return;
      this.previewDist = Math.max(10, Math.min(40, this.previewDist + e.deltaY * 0.015));
    }, { passive: true });
  }

  _applyBoardScale() {
    this.boardRoot.scale.setScalar(BOARD_UNIT_M * this.boardScale);
  }

  resize() {
    this.ar.resize();
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.previewCamera.aspect = w / Math.max(1, h);
    this.previewCamera.updateProjectionMatrix();
  }

  // ------------------------------------------------------------ anchoring

  _onMarker(anchor, found) {
    this.markerVisible = true;
    this.lastMarkerAt = performance.now();
    this.marker.o.every = 5;
    if (this.anchorSource !== 'marker' || this.anchor !== anchor) {
      // The shared marker always wins over a tap placement.
      if (this.anchorSource === 'tap' && this.anchor) this.engine.removeAnchor(this.anchor);
      this.anchor = anchor;
      this.anchorSource = 'marker';
    }
    if (found) this._emitStatus({ message: 'QR Anchor locked — board placed' });
  }

  _tapToPlace(x, y) {
    if (this.mode !== 'ar' || this.locked || this.anchorSource === 'marker') return;
    if (this.engine.trackingStatus !== 'NORMAL') {
      if (!this.anchor && this.engine.trackingReason === 'RELOCALIZING') {
        this.engine.resetTracking();
        this._emitStatus({ message: 'Resetting tracking — tap again to place' });
      }
      return;
    }
    const hit = this.surfaceScan
      ? this._surfaceHit(x, y)
      : this.ar.hitTest(x, y, [HitTestType.DETECTED_SURFACE, HitTestType.ESTIMATED_SURFACE])[0];
    if (!hit) return;
    if (this.anchor && this.anchorSource === 'tap') this.engine.removeAnchor(this.anchor);
    // Face the board's +Z side (its "front") toward the player.
    this.anchor = this.engine.createAnchor(hit.position, hit.rotation, { source: 'tap' });
    // At a near-vertical tap the camera-to-hit heading is unstable. Record
    // screen right in the detected plane once, never as the viewer moves.
    const right = quatRotate(this.engine.frameState.pose.q, [1, 0, 0]);
    if (Math.hypot(right[0], right[2]) > .1) {
      const heading = quatFromYaw(Math.atan2(-right[2], right[0]));
      this.anchor.surfaceAlignment = { rotation: quatMul(quatConj(hit.rotation), heading) };
    }
    this.anchorSource = 'tap';
    this._emitStatus({ message: 'Board placed — tap elsewhere to move it' });
  }

  _surfaceHit(x, y) {
    if (this.engine.trackingStatus !== 'NORMAL') return null;
    const hits = this.ar.hitTest(x, y, [HitTestType.DETECTED_SURFACE]);
    return hits.find(({ plane, position }) =>
      position[1] < this.engine.frameState.pose.t[1] &&
      plane.maxX - plane.minX > .08 && plane.maxZ - plane.minZ > .08);
  }

  get hasAnchoredOnce() {
    return !!this.anchor;
  }

  // ------------------------------------------------------------ public API

  async startCamera() {
    if (this.cameraStarted) {
      this.mode = 'ar';
      this.previewEnv.visible = false;
      this._emitStatus();
      return true;
    }
    try {
      await this.ar.start();
      this.cameraStarted = true;
      this.mode = 'ar';
      this.previewEnv.visible = false;
      this._emitStatus();
      return true;
    } catch (err) {
      console.warn('Camera start failed, switching to Tabletop Preview Mode:', err);
      this.setPreviewMode('Camera unavailable — Tabletop Preview active');
      return false;
    }
  }

  stopCamera() {
    this.ar.stop();
    this.cameraStarted = false;
    // Restarting the camera starts a new tracking world, so the old anchor
    // means nothing: re-find the QR (or tap the table) after returning.
    this.anchor = null;
    this.anchorSource = null;
    this.markerVisible = false;
    this.boardPivot.visible = false;
  }

  async requestMotionPermission() {
    const ok = await this.ar.requestMotionPermission();
    this._emitStatus();
    return ok;
  }

  setPreviewMode(reason) {
    this.mode = 'preview';
    this.previewEnv.visible = true;
    this.boardPivot.visible = true;
    this.boardPivot.position.set(0, 0, 0);
    this.boardPivot.quaternion.identity();
    this._emitStatus({ anchored: true, locked: false, message: reason || 'Tabletop Preview Mode (drag sky to orbit)' });
  }

  async toggleMode() {
    if (this.mode === 'preview') {
      const ok = await this.startCamera();
      return ok ? 'ar' : 'preview';
    }
    this.stopCamera();
    this.setPreviewMode('Tabletop Preview Mode');
    return 'preview';
  }

  /**
   * Which way the player is looking across the board, in board (game) space:
   * { forward: [x, z], right: [x, z] } unit vectors on the board plane, or
   * null if there is no board yet. Recomputed from the live camera pose, so
   * it follows the player as they walk around the table.
   */
  getBoardViewBasis(root = this.boardRoot) {
    const cam = this.mode === 'preview' ? this.previewCamera : this.camera;
    if (this.mode !== 'preview' && !this.anchor) return null;
    const v = this._basisTmp || (this._basisTmp = {
      camQ: new THREE.Quaternion(),
      boardQ: new THREE.Quaternion(),
      fwd: new THREE.Vector3(),
      up: new THREE.Vector3(),
    });
    root.updateWorldMatrix(true, false);
    cam.updateWorldMatrix(true, false);
    cam.getWorldQuaternion(v.camQ);
    root.getWorldQuaternion(v.boardQ);
    // Camera direction in board space: q_board^-1 * q_cam.
    v.camQ.premultiply(v.boardQ.invert());
    v.fwd.set(0, 0, -1).applyQuaternion(v.camQ);
    v.up.set(0, 1, 0).applyQuaternion(v.camQ);
    // View direction + screen-up, flattened onto the board: the view
    // direction dominates when the phone is held upright, screen-up when it
    // is held flat over the table, and the sum is well defined in between.
    let fx = v.fwd.x + v.up.x;
    let fz = v.fwd.z + v.up.z;
    const len = Math.hypot(fx, fz);
    if (len < 1e-4) return null;
    fx /= len;
    fz /= len;
    // Right-hand side on a y-up board: forward x up.
    return { forward: [fx, fz], right: [-fz, fx] };
  }

  setLocked(locked) {
    this.locked = Boolean(locked);
    this.marker.frozen = this.locked;
    this._emitStatus({
      message: this.locked ? 'Board pinned' : 'Tap table to adjust board',
    });
  }

  replaceBoard() {
    if (this.mode !== 'ar') return;
    if (this.anchor) {
      this.engine.removeAnchor(this.anchor);
      this.anchor = null;
    }
    this.anchorSource = null;
    this.markerVisible = false;
    this.locked = false;
    this.marker.frozen = false;
    this.marker.anchor = null;
    this.marker.state = 'searching';
    this.marker.o.every = 2;
    this.boardPivot.visible = false;
    this._emitStatus({ message: 'Tap table or scan QR to place board' });
  }

  setBoardScale(scale) {
    this.boardScale = Math.max(0.5, Math.min(2.0, Number(scale) || 1.0));
    this._applyBoardScale();
  }

  _emitStatus(extra = {}) {
    const engine = this.engine;
    const tracking = engine.trackingStatus;
    const reason = engine.trackingReason;
    const anchored = !!this.anchor;
    const stale = anchored && this.anchorSource === 'marker' && !this.markerVisible;
    const qrSeen = !anchored && (performance.now() - this.lastQrSeenAt < 1200);
    let message;
    if (this.mode === 'preview') message = '3D Tabletop View';
    else if (!this.cameraStarted) message = 'Starting camera...';
    else if (qrSeen) message = 'QR detected — hold steady to lock...';
    else if (this.surfaceScan && !anchored) message = this.surfaceReady
      ? 'Surface detected · Tap the green target'
      : 'Scanning · Move sideways over a textured table';
    else if (reason === 'RELOCALIZING') message = 'Point back at the table';
    else if (!anchored) {
      message = tracking === 'NORMAL'
        ? 'Tap table or scan QR to place board'
        : 'Point camera at the table';
    } else if (this.locked) message = 'Board pinned';
    else if (tracking !== 'NORMAL') message = 'Move slowly';
    else message = this.anchorSource === 'marker'
      ? (stale ? 'Board placed (QR)' : 'QR board placed')
      : 'Board placed — tap to adjust';
    this.onStatus({
      mode: this.mode,
      anchored,
      locked: this.locked,
      stale,
      qrSeen,
      surfaceReady: this.surfaceScan && this.surfaceReady,
      tracking,
      reason,
      hasImu: !!engine.imu?.available,
      needsMotionPermission: engine.needsMotionPermission,
      message,
      ...extra,
    });
  }

  update(dt, previewView) {
    if(this.gamePresentation==='crashout-realistic'&&this.crashoutQuality){
      const q=this.crashoutQuality,now=performance.now(),elapsed=now-q.last;q.last=now;
      // Loading/background-tab pauses are not samples of steady rendering.
      if(elapsed>0&&elapsed<500){
        q.average=q.samples?q.average*.94+elapsed*.06:elapsed;q.samples++;
        if(q.samples>45&&q.average>42)q.level=Math.max(1,q.level);
        if(q.samples>90&&q.average>57)q.level=2;
      }
      if(++q.frame%(q.level===2?6:q.level===1?4:2)===0)this.renderer.shadowMap.needsUpdate=true;
    }
    if (this.mode === 'preview') {
      this.previewEnv.visible = !previewView && !this.gamePresentation;
      this._applyGameLights(1);
      if (previewView) {
        // Optional game camera in board units, never applied to the AR pose.
        this.previewCamera.position.copy(previewView.eye).multiplyScalar(this.boardScale);
        this.previewCamera.lookAt(previewView.target.clone().multiplyScalar(this.boardScale));
      } else {
        const camX = Math.sin(this.previewAngle) * Math.cos(this.previewPitch) * this.previewDist;
        const camY = Math.sin(this.previewPitch) * this.previewDist;
        const camZ = Math.cos(this.previewAngle) * Math.cos(this.previewPitch) * this.previewDist;
        this.previewCamera.position.set(camX, camY, camZ);
        this.previewCamera.lookAt(0, this.previewLookAtY, 0);
      }
      // Preview renders the board at game-unit scale around the origin.
      this.boardRoot.scale.setScalar(this.boardScale);
      this.renderer.setRenderTarget(null);
      this.renderer.setClearColor(previewView?.sky ?? (this.gamePresentation==='arcade'?0x09051e:this.gamePresentation?0x10131d:0x0b1220), 1);
      this.renderer.clear();
      const fog = this.scene.fog;
      if (previewView?.fog) {
        this.scene.fog = previewView.fog.clone();
        this.scene.fog.density /= this.boardScale;
      }
      if(this.retroPass)this.retroPass.render(this.scene,this.previewCamera,false);
      else this.renderer.render(this.scene, this.previewCamera);
      this.scene.fog = fog;
      return;
    }
    this._applyBoardScale();
    if (this.anchor) {
      const a = this.anchor;
      this.boardPivot.position.set(a.position[0], a.position[1], a.position[2]);
      this.boardPivot.quaternion.set(a.rotation[0], a.rotation[1], a.rotation[2], a.rotation[3]);
      this.boardPivot.visible = true;
    } else {
      this.boardPivot.visible = false;
    }
    if (this.markerVisible && performance.now() - this.lastMarkerAt > 2000) {
      this.markerVisible = false;
      this._emitStatus();
    }
    this._applyGameLights(this.ar.lightScale);
    this.ar.update(performance.now());
    if (this.surfaceScan && !this.anchor) {
      const hit = this._surfaceHit(window.innerWidth / 2, window.innerHeight / 2);
      if (this.surfaceReady !== Boolean(hit)) {
        this.surfaceReady = Boolean(hit);
        this._emitStatus();
      }
    }
  }
}
