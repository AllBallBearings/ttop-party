class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this._noiseBuffer = null;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _getNoiseBuffer() {
    if (!this.ctx) return null;
    if (this._noiseBuffer) return this._noiseBuffer;
    const len = Math.floor(this.ctx.sampleRate * 0.6);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this._noiseBuffer = buf;
    return buf;
  }

  _tone({ type = 'sine', f0 = 440, f1 = 220, duration = 0.12, gain = 0.14, delay = 0 }) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(25, f0), t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(25, f1), t + duration);

    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);

    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + duration);
  }

  _noise({ duration = 0.18, gain = 0.14, filterType = 'lowpass', freq = 1000, freqEnd = 220, q = 1, delay = 0 }) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const buf = this._getNoiseBuffer();
    if (!buf) return;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(Math.max(60, freq), t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(60, freqEnd), t + duration);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.ctx.destination);
    src.start(t);
    src.stop(t + duration);
  }

  playShoot() {
    this._tone({ type: 'sawtooth', f0: 680, f1: 160, duration: 0.085, gain: 0.11 });
  }

  playWeaponFire(weaponId) {
    switch (weaponId) {
      case 'rocket':
        this._tone({ type: 'sawtooth', f0: 210, f1: 58, duration: 0.24, gain: 0.18 });
        this._noise({ duration: 0.28, gain: 0.16, filterType: 'bandpass', freq: 1400, freqEnd: 380, q: 0.8 });
        break;
      case 'grenade':
      case 'cluster':
        this._tone({ type: 'triangle', f0: 240, f1: 72, duration: 0.16, gain: 0.2 });
        this._noise({ duration: 0.1, gain: 0.1, filterType: 'bandpass', freq: 720, freqEnd: 240, q: 1.5 });
        break;
      case 'shotgun':
        this._tone({ type: 'sawtooth', f0: 290, f1: 55, duration: 0.16, gain: 0.18 });
        this._noise({ duration: 0.2, gain: 0.2, filterType: 'lowpass', freq: 2400, freqEnd: 320 });
        break;
      case 'railgun':
        this._tone({ type: 'sawtooth', f0: 1550, f1: 180, duration: 0.26, gain: 0.16 });
        this._tone({ type: 'sine', f0: 900, f1: 90, duration: 0.22, gain: 0.14 });
        this._noise({ duration: 0.16, gain: 0.13, filterType: 'highpass', freq: 1800, freqEnd: 600 });
        break;
      case 'shockwave':
        this._tone({ type: 'sine', f0: 320, f1: 42, duration: 0.34, gain: 0.22 });
        this._tone({ type: 'triangle', f0: 640, f1: 120, duration: 0.24, gain: 0.12 });
        this._noise({ duration: 0.22, gain: 0.12, filterType: 'bandpass', freq: 900, freqEnd: 180 });
        break;
      case 'rapid':
        this._tone({ type: 'square', f0: 760, f1: 210, duration: 0.06, gain: 0.09 });
        break;
      default:
        this.playShoot();
        break;
    }
  }

  playExplosion(scale = 1.0) {
    const g = 0.22 * scale;
    this._tone({ type: 'sine', f0: 135, f1: 28, duration: 0.42 * scale, gain: g });
    this._tone({ type: 'sawtooth', f0: 95, f1: 30, duration: 0.32 * scale, gain: g * 0.6 });
    this._noise({ duration: 0.46 * scale, gain: g * 1.15, filterType: 'lowpass', freq: 1400, freqEnd: 130 });
    this._noise({ duration: 0.22 * scale, gain: g * 0.65, filterType: 'bandpass', freq: 2400, freqEnd: 650, delay: 0.03 });
  }

  playBounce() {
    this._tone({ type: 'triangle', f0: 420, f1: 220, duration: 0.065, gain: 0.09 });
  }

  playWoodClack(intensity = 0.6) {
    const f = 360 + Math.random() * 240;
    this._tone({ type: 'triangle', f0: f, f1: f * 0.55, duration: 0.055, gain: 0.09 * intensity });
    this._noise({ duration: 0.04, gain: 0.07 * intensity, filterType: 'bandpass', freq: 1200 + Math.random() * 500, freqEnd: 600, q: 2.2 });
  }

  playWoodBreak() {
    this._tone({ type: 'square', f0: 340, f1: 110, duration: 0.09, gain: 0.12 });
    this._noise({ duration: 0.12, gain: 0.14, filterType: 'bandpass', freq: 1500, freqEnd: 420, q: 1.4 });
  }

  playTowerCollapse() {
    this._tone({ type: 'sine', f0: 140, f1: 42, duration: 0.36, gain: 0.16 });
    for (let i = 0; i < 6; i++) {
      const delay = i * 0.055 + Math.random() * 0.02;
      const f = 290 + Math.random() * 280;
      this._tone({ type: 'triangle', f0: f, f1: f * 0.5, duration: 0.06, gain: 0.085, delay });
      this._noise({ duration: 0.06, gain: 0.07, filterType: 'bandpass', freq: 1100 + Math.random() * 600, freqEnd: 500, q: 1.8, delay });
    }
  }

  playCrush() {
    this._tone({ type: 'sawtooth', f0: 190, f1: 48, duration: 0.22, gain: 0.19 });
    this._noise({ duration: 0.18, gain: 0.16, filterType: 'lowpass', freq: 1100, freqEnd: 180 });
  }

  playSupplyDrop() {
    this._tone({ type: 'sine', f0: 660, f1: 880, duration: 0.12, gain: 0.1 });
    this._tone({ type: 'sine', f0: 880, f1: 1175, duration: 0.15, gain: 0.1, delay: 0.1 });
  }

  playJump() {
    this._tone({ type: 'triangle', f0: 250, f1: 580, duration: 0.12, gain: 0.11 });
  }

  playPickup(weaponType) {
    if (weaponType && weaponType !== 'pistol') {
      this._tone({ type: 'triangle', f0: 520, f1: 780, duration: 0.09, gain: 0.14 });
      this._tone({ type: 'triangle', f0: 780, f1: 1180, duration: 0.13, gain: 0.14, delay: 0.075 });
    } else {
      this._tone({ type: 'sine', f0: 520, f1: 980, duration: 0.11, gain: 0.13 });
    }
  }

  playHit() {
    this._tone({ type: 'square', f0: 220, f1: 80, duration: 0.1, gain: 0.13 });
  }

  playLand() {
    this._tone({ type: 'sine', f0: 155, f1: 65, duration: 0.08, gain: 0.08 });
  }

  playElim() {
    this._tone({ type: 'sawtooth', f0: 360, f1: 58, duration: 0.34, gain: 0.17 });
    this._noise({ duration: 0.24, gain: 0.12, filterType: 'lowpass', freq: 1200, freqEnd: 200 });
  }

  /** Play a chiptune note sequence: [[freqHz | 0 (rest), beats], ...]. */
  playNotes(seq, { type = 'square', step = 0.07, gain = 0.09 } = {}) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    let t = this.ctx.currentTime + 0.005;
    for (const [freq, beats = 1] of seq) {
      const dur = step * beats;
      if (freq > 0) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(gain, t);
        g.gain.setValueAtTime(gain, t + dur * 0.7);
        g.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.98);
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + dur);
      }
      t += dur;
    }
  }

  /** Filtered white-noise burst (swish, crowd, thud). */
  playNoise({ duration = 0.2, freq = 3000, q = 0.8, gain = 0.12, type = 'bandpass' } = {}) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.ctx.destination);
    src.start(t);
  }

  playWin() {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      this._tone({ type: 'triangle', f0: freq, f1: freq * 1.02, duration: 0.2, gain: 0.13, delay: i * 0.095 });
    });
  }

  /** Crisp mechanical detent click when rolling the slot-machine game selector. */
  playRollerTick() {
    this._tone({ type: 'triangle', f0: 760, f1: 360, duration: 0.036, gain: 0.065 });
  }
}

export const sound = new SoundEngine();
