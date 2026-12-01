// Sound made from nothing but oscillators and noise: pick strikes, block thuds, shard chimes, the sea's
// low drone, and the win and loss stingers. No audio files, no network.
let ctx = null;
let master = null;
let seaGain = null;
let seaFilter = null;
let noiseBuffer = null;
let started = false;

function ensureContext() {
  if (ctx) return ctx;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  ctx = new Ctx();
  master = ctx.createGain();
  master.gain.value = 0.55;
  master.connect(ctx.destination);
  seaFilter = ctx.createBiquadFilter();
  seaFilter.type = 'lowpass';
  seaFilter.frequency.value = 340;
  seaGain = ctx.createGain();
  seaGain.gain.value = 0.16;
  seaFilter.connect(seaGain);
  seaGain.connect(master);
  return ctx;
}

function noise() {
  if (!noiseBuffer) {
    const length = Math.floor(ctx.sampleRate * 0.5);
    noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  }
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  return src;
}

function tone(freq, duration, { type = 'sine', gain = 0.2, delay = 0, glide = 0 } = {}) {
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (glide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + glide), start + duration);
  env.gain.setValueAtTime(0.0001, start);
  env.gain.exponentialRampToValueAtTime(gain, start + 0.012);
  env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(env);
  env.connect(master);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

function burst(duration, { gain = 0.25, freq = 900, q = 1.2, delay = 0 } = {}) {
  const start = ctx.currentTime + delay;
  const src = noise();
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  filter.Q.value = q;
  const env = ctx.createGain();
  env.gain.setValueAtTime(gain, start);
  env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  src.connect(filter);
  filter.connect(env);
  env.connect(master);
  src.start(start);
  src.stop(start + duration + 0.02);
}

function startSea() {
  if (started || !ctx) return;
  started = true;
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.value = 54;
  const osc2 = ctx.createOscillator();
  osc2.type = 'sine';
  osc2.frequency.value = 81.5;
  const swell = ctx.createOscillator();
  swell.type = 'sine';
  swell.frequency.value = 0.07;
  const swellGain = ctx.createGain();
  swellGain.gain.value = 0.06;
  swell.connect(swellGain);
  swellGain.connect(seaGain.gain);
  osc.connect(seaFilter);
  osc2.connect(seaFilter);
  const wash = noise();
  wash.loop = true;
  const washFilter = ctx.createBiquadFilter();
  washFilter.type = 'lowpass';
  washFilter.frequency.value = 500;
  const washGain = ctx.createGain();
  washGain.gain.value = 0.05;
  wash.connect(washFilter);
  washFilter.connect(washGain);
  washGain.connect(master);
  osc.start();
  osc2.start();
  swell.start();
  wash.start();
}

export function createAudio() {
  return {
    unlock() {
      if (!ensureContext()) return;
      if (ctx.state === 'suspended') ctx.resume();
      startSea();
    },
    play(name) {
      if (!ensureContext() || ctx.state === 'suspended') return;
      switch (name) {
        case 'dig':
          burst(0.11, { gain: 0.22, freq: 520 + Math.random() * 700, q: 0.9 });
          tone(120, 0.08, { type: 'triangle', gain: 0.05 });
          break;
        case 'place':
          burst(0.09, { gain: 0.16, freq: 240, q: 0.7 });
          tone(96, 0.13, { type: 'sine', gain: 0.16, glide: -40 });
          break;
        case 'shard':
          tone(880, 0.28, { gain: 0.16 });
          tone(1320, 0.32, { gain: 0.12, delay: 0.06 });
          tone(1760, 0.5, { gain: 0.09, delay: 0.12 });
          break;
        case 'win':
          [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.55, { gain: 0.16, delay: i * 0.13, type: 'triangle' }));
          break;
        case 'lose':
          tone(220, 0.9, { type: 'sawtooth', gain: 0.12, glide: -150 });
          tone(110, 1.2, { type: 'sine', gain: 0.16, glide: -60 });
          burst(0.7, { gain: 0.1, freq: 220, q: 0.5 });
          break;
        case 'tick':
          tone(660, 0.06, { type: 'square', gain: 0.04 });
          break;
        case 'deny':
          tone(140, 0.18, { type: 'square', gain: 0.05, glide: -40 });
          break;
        default:
          break;
      }
    },
    setDanger(level) {
      if (!ctx || !seaGain) return;
      seaGain.gain.value = 0.16 + level * 0.22;
      seaFilter.frequency.value = 340 + level * 520;
    },
  };
}

[executed on device: localhost (f7b66533-5ca1-446b-85d6-162bf7b58293)]