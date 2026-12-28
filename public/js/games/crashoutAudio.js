import { crashoutSamples, prepareSamples } from './crashoutSamples.js';
import { loadRealCrashoutBank } from './crashoutRealSamples.js';

const unit = x => Math.min(1, Math.max(0, x));

// Snapshots can overlap, skip frames or contain the tail of an old explosion.
// Keep a high-water mark even after the physics event list has emptied.
export class CrashoutAudio {
  constructor(sound, { style = 'voxel' } = {}) {
    this.sound = sound;
    prepareSamples();
    this.voices = new Set();
    this.lastFrame = this.lastEvent = -1;
    this.style = style === 'realistic' ? style : 'voxel';
  }

  setStyle(style) {
    style = style === 'realistic' ? style : 'voxel';
    if (style === this.style) return;
    if (this.ctx) this.stop(this.voices);
    this.city = this.fire = this.bank = this.recordedBank = null;
    this.fireUntil = 0;
    this.realPromise = null;
    this.style = style;
  }

  connect(ctx) {
    this.ctx = ctx;

    this.bus = ctx.createGain();
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -10;
    compressor.knee.value = 9;
    compressor.ratio.value = 3;
    compressor.attack.value = .003;
    compressor.release.value = .18;
    const ceiling = ctx.createWaveShaper();
    ceiling.curve = Float32Array.from({ length: 2049 }, (_, i) => .9 * Math.tanh(i / 1024 - 1));
    this.bus.connect(compressor).connect(ceiling).connect(ctx.destination);
    // Short, dark street reflections. No feedback loop or persistent tail.
    const wall = ctx.createBiquadFilter();
    wall.frequency.value = 2100;
    this.bus.connect(wall);
    for (const [time, level, pan] of [[.057, .15, -.73], [.103, .09, .63]]) {
      const delay = ctx.createDelay();
      delay.delayTime.value = time;
      const wet = ctx.createGain();
      wet.gain.value = level;
      wall.connect(delay).connect(wet);
      this.route(wet, pan, compressor);
    }
    this.output = ceiling;
  }

  route(node, pan, destination) {
    if (pan && this.ctx.createStereoPanner) {
      const stereo = this.ctx.createStereoPanner();
      stereo.pan.value = pan;
      node.connect(stereo).connect(destination);
    } else node.connect(destination);
  }

  play(buffer, volume, pitch = 1, pan = 0, delay = 0, loop = false) {
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = loop;
    source.playbackRate.value = pitch;
    const gain = this.ctx.createGain();
    gain.gain.value = volume;
    source.connect(gain);
    this.route(gain, pan, this.bus);
    const voice = { source, gain: gain.gain, rate: source.playbackRate };
    this.voices.add(voice);
    source.onended = () => {
      source.disconnect();
      this.voices.delete(voice);
    };
    source.start(this.ctx.currentTime + delay);
    return voice;
  }

  stop(voices) {
    const now = this.ctx.currentTime;
    for (const v of voices) {
      v.gain.cancelScheduledValues(now);
      v.gain.setTargetAtTime(0, now, .007);
      v.source.stop(now + .04);
      this.voices.delete(v);
    }
    if (voices === this.voices) this.city = this.fire = null;
    this.drive = null;
  }

  engine(s, prev) {
    const now = this.ctx.currentTime;
    const speed = s.speed;
    const gear = [48, 84, 126, 172].filter(k => speed >= k).length;
    if (!this.drive) {
      this.drive = ['motor', 'road', 'skid'].map(key =>
        this.play(key === 'motor' ? this.bank.motor[s.car] : this.bank[key], 0, 1, 0, 0, true));
      this.gear = gear;
      this.shiftUntil = 0;
    }
    const [motor, road, skid] = this.drive;
    if (gear > this.gear && now >= this.shiftUntil) {
      this.play(this.bank.shift, .23);
      this.shiftUntil = now + .09;
    }
    this.gear = gear;
    const braking = prev && speed < prev.speed - 1;
    const slip = unit(Math.abs(s.bodies[0][3]) * 4 - .55);
    const load = braking ? .32 : now < this.shiftUntil ? .42 : 1;
    const pitch = [46, 27, 18, 13, 10][gear] * speed / 1000 + .67;
    motor.rate.setTargetAtTime(pitch * [.91, 1.08, 1.17, .8][s.car], now, .055);
    road.rate.setTargetAtTime(.57 + speed / 180, now, .09);
    skid.rate.setTargetAtTime(.78 + unit(speed / 155) * .38, now, .06);
    const real = this.style === 'realistic' && this.recordedBank;
    const levels = [
      ((real ? .20 : .115) + (s.boosting ? .04 : 0)) * load,
      (real ? .135 : .087) * unit(speed / 165) + (s.boosting ? .025 : 0),
      (real ? .16 : .068) * unit(speed / 60) * (braking ? 1 : slip),
    ];
    this.drive.forEach(({ gain }, i) => {
      // If the host pauses or drops, fade without depending on another tick.
      gain.cancelScheduledValues(now);
      gain.setTargetAtTime(levels[i], now, .035);
      gain.setTargetAtTime(0, now + .28, .06);
    });
  }

  slide(s, prev) {
    const [x, y, z] = s.bodies[0];
    const [px, py, pz] = prev.bodies[0];
    const dt = s.simTime - prev.simTime;
    if (dt <= 0 || dt > .2 || y > .05) return;
    const speed = Math.hypot(x - px, z - pz) / dt;
    if (py > .12) this.play(this.bank.shift, .29, .59);
    if (speed > 3 && this.ctx.currentTime >= this.nextScrape) {
      this.play(this.bank.scrape, .16 * unit(speed / 18), s.slow ? .64 : .87 + .01 * speed);
      this.nextScrape = this.ctx.currentTime + .21;
    }
  }

  impacts(events, s) {
    const [x, , z] = s.bodies[0];
    const ranked = events.map(([, , px, , pz, size, power]) => {
      const distance = Math.hypot(px - x, pz - z);
      const level = (.2 + .8 * power) / (1 + distance / 21);
      return { size, power, level, pan: Math.tanh((px - x) / 11) * .84 };
    }).sort((a, b) => (Number(b.size > 0) - Number(a.size > 0)) || b.level - a.level);
    let delay = 0;
    for (const { size, power, level, pan } of ranked.slice(0, 4)) {
      if (this.voices.size >= 18 && size <= 0) break;
      const pitch = (s.slow ? .76 : 1) * (.94 + Math.random() * .12);
      if (size > 0) {
        this.play(this.bank.blast, .94 * level, pitch * (1.24 - .022 * size), pan, delay);
        if (this.recordedBank) this.fireUntil = this.ctx.currentTime + 5 + Math.min(8, size*.3);
      } else {
        const pool = size < 0 ? this.bank.stone : this.bank.metal;
        const buffer = pool[Math.floor(Math.random() * pool.length)];
        if (this.recordedBank && power > .58 && this.voices.size < 20) {
          this.play(this.bank.scrape, .18 * level, pitch*.72, pan, delay+.07);
        }
        this.play(buffer, .78 * level, pitch * (1.22 - .31 * power), pan, delay);
        if (!size && level > (this.recordedBank ? .43 : .58) && this.ctx.currentTime >= this.nextGlass) {
          // Let fragments carry past the dry hit and spread across the stereo field.
          const side = pan > 0 ? 1 : -1;
          this.play(this.bank.glass, .24 * level, pitch, .76 * side, delay + .038);
          this.play(this.bank.glass, .15 * level, pitch * 1.18, -.61 * side, delay + .067);
          this.nextGlass = this.ctx.currentTime + .55;
        }
      }
      delay += .016;
    }
  }

  apply(s, prev) {
    const same = prev && prev.course === s.course && prev.turn === s.turn && prev.car === s.car;
    if (!same) {
      this.lastFrame = this.lastEvent = -1;
      this.nextGlass = this.nextScrape = 0;
      this.fireUntil = 0;
    }
    const forward = same && !prev.replay && !s.replay && s.frame > this.lastFrame;
    const fresh = forward ? s.events.filter(e => e[0] > this.lastEvent) : [];
    this.lastFrame = Math.max(this.lastFrame, s.frame);
    this.lastEvent = Math.max(this.lastEvent, s.events.at(-1)?.[0] ?? 0);
    const { ctx, muted } = this.sound;
    if (!same || s.replay || muted || ctx?.state !== 'running') {
      if (this.ctx) this.stop(this.voices);
      if (s.replay || muted || ctx?.state !== 'running') return;
    }
    if (this.style === 'realistic' && !this.realPromise && typeof window !== 'undefined') {
      const promise = loadRealCrashoutBank(ctx);
      this.realPromise = promise;
      promise.then(bank => {
        if (this.realPromise !== promise || this.style !== 'realistic') return;
        if (this.ctx) this.stop(this.voices);
        this.recordedBank = bank;
        this.bank = { ...crashoutSamples(ctx), ...bank };
      }).catch(() => {});
    }
    this.bank ??= crashoutSamples(ctx);
    if (!this.bank) return;
    if (!this.ctx) this.connect(ctx);
    if (this.recordedBank) {
      if (!this.city) this.city = this.play(this.bank.city, .11, 1, 0, 0, true);
      this.city.gain.setTargetAtTime(s.phase === 'driving' ? .095 : .13, ctx.currentTime, .4);
      if (ctx.currentTime < (this.fireUntil || 0) && s.phase === 'crash') {
        if (!this.fire) this.fire = this.play(this.bank.fire, .12, 1, 0, 0, true);
      } else if (this.fire) {
        this.fire.source.stop(); this.fire = null;
      }
    }
    if (s.phase === 'driving') {
      if (forward || !this.drive) this.engine(s, prev);
    } else if (this.drive) this.stop(this.drive);
    if (!forward) return;
    if (s.stage === 'driving' && prev.stage !== 'driving') this.play(this.bank.shift, .34, .77);
    if (s.boosting && !prev.boosting) this.play(this.bank.rush, .24);
    if (fresh.length) this.impacts(fresh, s);
    if (s.phase === 'crash' && prev.phase === 'crash') this.slide(s, prev);
    if (!this.recordedBank && s.targetDown && !prev.targetDown) {
      this.play(this.bank.bell, .14, 1.5, 0, .15);
      this.play(this.bank.bell, .14, 2, 0, .23);
    }
    if (!this.recordedBank && s.phase === 'round_over') {
      [1, 1.25, 1.5, 2].forEach((pitch, i) => this.play(this.bank.bell, .13, pitch, 0, .1 * i));
    }
  }

  dispose() {
    this.realPromise = null;
    if (!this.ctx) return;
    this.stop(this.voices);
    this.output.disconnect();
  }
}
