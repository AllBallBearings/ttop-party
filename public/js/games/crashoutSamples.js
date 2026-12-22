// Original mono source material. Bake once per AudioContext, then pitch and
// position whole voices in Web Audio instead of scheduling each shard live.
const rate = 24000;
const tau = Math.PI * 2;
let samples;
let pending;

// Start during vehicle selection. Keep one bank across rematches and provide
// a synchronous fallback for browsers that block module workers.
export function prepareSamples() {
  if (!pending) pending = new Promise(resolve => {
    const fallback = () => resolve(samples = synthesize());
    try {
      const worker = new Worker(new URL('./crashoutAudioWorker.js', import.meta.url), { type: 'module' });
      worker.onmessage = event => resolve(samples = event.data);
      worker.onerror = fallback;
    } catch {
      fallback();
    }
  });
  return pending;
}

export function crashoutSamples(ctx) {
  if (!samples) return null;
  function buffer(data) {
    const result = ctx.createBuffer(1, data.length, rate);
    result.getChannelData(0).set(data);
    return result;
  }
  return Object.fromEntries(Object.entries(samples).map(([key, value]) =>
    [key, Array.isArray(value) ? value.map(buffer) : buffer(value)]));
}

export function synthesize() {
  let seed = 827;
  const rand = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296;

  function sample(seconds, render, seamless = false) {
    const data = new Float32Array(Math.round(seconds * rate));
    // Exponentially damped modes. A downward chirp adds weight to the attack.
    function ring(start, hz, decay, level, drop = 0) {
      const offset = Math.round(start * rate);
      const end = Math.min(data.length - offset, Math.ceil(7 * decay * rate));
      const damping = Math.exp(-1 / (decay * rate));
      let phase = 0;
      for (let i = 0; i < end; i++) {
        phase += tau * (hz + drop) / rate;
        data[offset + i] += Math.sin(phase) * level;
        level *= damping;
        drop *= .997;
      }
    }
    // Difference of two low passes, with a short attack for each grain.
    function burst(start, low, high, decay, level, attack = .001) {
      const offset = Math.round(start * rate);
      const end = Math.min(data.length - offset, Math.ceil(7 * decay * rate));
      const a = 1 - Math.exp(-tau * low / rate), b = 1 - Math.exp(-tau * high / rate);
      const damping = Math.exp(-1 / (decay * rate));
      let bass = 0, treble = 0;
      for (let i = 0; i < end; i++) {
        const x = rand() * 2 - 1;
        bass += (x - bass) * a;
        treble += (x - treble) * b;
        data[offset + i] += (treble - bass) * level * Math.min(1, i / (rate * attack));
        level *= damping;
      }
    }
    render(ring, burst, data);
    let peak = .001;
    for (const x of data) peak = Math.max(peak, Math.abs(x));
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.tanh(1.6 * data[i] / peak) * (seamless ? 1 : Math.min(1, (data.length - i) / 240));
    }
    return data;
  }

  function collision(stone) {
    return sample(1.15, (ring, burst) => {
      ring(0, 66 + rand() * 23, .067, .67, 155);
      burst(0, 65, 8300, .019, 1.45);
      burst(.012, 45, 470, .14, 3.7);
      if (!stone) {
        for (const f of [178, 283, 453, 727, 1118, 1725]) {
          ring(.004, f * (.92 + .16 * rand()), .06 + rand() * .12, .14, 45);
        }
      }
      // Buckling panels and glass scatter, or a longer cascade of rubble.
      for (let i = 0; i < 54; i++) {
        const t = .009 + rand() ** 2 * (stone ? .88 : .65);
        const volume = .78 * Math.exp(-t * 3);
        burst(t, stone ? 90 : 450, stone ? 1700 : 6400, .004 + .018 * rand(), volume);
        const f = stone ? 140 + 520 * rand() : 1800 + 5700 * rand();
        ring(t, f, stone ? .012 : .028, volume * (stone ? .36 : .12));
      }
    });
  }

  const bank = {
    metal: [collision(false), collision(false), collision(false)],
    stone: [collision(true), collision(true)],
    blast: sample(2.45, (ring, burst) => {
      burst(0, 160, 9800, .028, 1.7);
      ring(.006, 48, .16, .91, 149);
      burst(.008, 32, 310, .42, 6.2);
      burst(.04, 95, 1200, .26, 1.6, .06);
      for (let i = 0; i < 38; i++) {
        const t = .08 + rand() ** 2 * 1.53;
        burst(t, 230, 3900, .023, .61 * Math.exp(-2 * t));
      }
    }),
    glass: sample(1.3, (ring, burst) => {
      for (let i = 0; i < 90; i++) {
        const t = .018 + rand() ** 2 * .96;
        const f = 1450 + rand() * 4750;
        const level = (.4 + rand()) * Math.exp(-2.8 * t);
        ring(t, f, .013 + rand() * .04, level);
        ring(t + .002, f * 1.41, .018, level * .36);
        burst(t, 2100, 8900, .008, level);
      }
    }),
    scrape: sample(.52, (ring, burst) => {
      burst(0, 260, 4200, .12, 1, .04);
      for (let i = 0; i < 32; i++) {
        const t = .02 + rand() * .31;
        const level = Math.sin(t * 9) * .3;
        ring(t, 640 + rand() * 230, .023, level, 70);
        burst(t, 80, 1400, .015, level * 3);
      }
    }),
    shift: sample(.28, (ring, burst) => {
      ring(0, 99, .035, .7, 130);
      burst(0, 120, 1600, .04, 2);
      burst(.026, 700, 6200, .042, .45);
    }),
    rush: sample(.72, (_, burst) => {
      burst(0, 140, 2600, .14, 1, .045);
      burst(.04, 1100, 7900, .11, .26, .09);
    }),
    bell: sample(.82, ring => {
      ring(0, 523, .16, .66);
      ring(0, 1048, .092, .28);
      ring(0, 2760, .045, .11);
    }),
    // 72 exhaust pulses per second, with uneven firing and cylinder accents.
    motor: [8, 6, 6, 8].map((cylinders, car) => sample(1, (_, __, data) => {
      for (let n = 0; n < 72; n++) {
        const accent = n % cylinders === 0 ? 1.4 : n % 2 ? .74 : 1;
        const offset = Math.round((n + (n % 2 ? [.19, .04, .08, .13][car] : 0) + .035 * rand()) * rate / 72);
        for (let i = 0; i < 1440; i++) {
          const t = i / rate;
          const pressure = Math.sin(tau * 85 * t) + .48 * Math.sin(tau * (168 + car * 14) * t)
            + .26 * Math.sin(tau * (341 + car * 26) * t) + (rand() - .5) * .37;
          data[(offset + i) % data.length] += accent * pressure * Math.exp(-143 * t);
        }
      }
    }, true)),
    road: sample(1.5, (_, __, data) => {
      let rumble = 0;
      for (let i = 0; i < data.length; i++) {
        const x = rand() - .5;
        rumble += (x - rumble) * .105;
        data[i] = (rumble + .074 * x) * Math.min(1, i / 240);
      }
    }),
    skid: sample(1, (_, __, data) => {
      let phase = 0;
      for (let i = 0; i < data.length; i++) {
        phase += tau * (930 + 36 * Math.sin(i / 750) + 460 * (rand() - .5)) / rate;
        data[i] = (Math.sin(phase) + .44 * Math.sin(phase * 1.57) + rand() - .5) * Math.min(1, i / 240);
      }
    }),
  };
  return bank;
}
