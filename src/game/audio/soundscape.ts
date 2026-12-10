// All game sound is synthesised with WebAudio (no recorded or licensed audio):
// a V10-style engine, tyre screech, wind, city ambience (traffic hum, voices, birds, distant horns)
// and a generative lo-fi soundtrack. Created on the first user gesture (browser autoplay rules).

type Car = { rpm: number; throttle: number; speed: number; slip: number; driving: boolean };

let ctx: AudioContext | null = null;
let master: GainNode, music: GainNode, sfx: GainNode, amb: GainNode;
let eng: { o1: OscillatorNode; o2: OscillatorNode; o3: OscillatorNode; lp: BiquadFilterNode; gain: GainNode; lfo: OscillatorNode };
let screech: GainNode, wind: GainNode, windLp: BiquadFilterNode;
let noise: AudioBuffer;
let timer = 0;

const midi = (n: number) => 440 * 2 ** ((n - 69) / 12);

function noiseBuffer(c: AudioContext, brown = false) {
  const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0);
  let last = 0;
  for (let i = 0; i < d.length; i++) {
    const w = Math.random() * 2 - 1;
    d[i] = brown ? (last = (last + 0.02 * w) / 1.02) * 3.5 : w;
  }
  return b;
}

function loop(buf: AudioBuffer, ...chain: AudioNode[]) {
  const s = ctx!.createBufferSource();
  s.buffer = buf; s.loop = true;
  let n: AudioNode = s;
  for (const c of chain) { n.connect(c); n = c; }
  s.start();
  return s;
}

function filter(type: BiquadFilterType, freq: number, q = 0.7) {
  const f = ctx!.createBiquadFilter();
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  return f;
}

function gainNode(v: number, to?: AudioNode) {
  const g = ctx!.createGain();
  g.gain.value = v;
  if (to) g.connect(to);
  return g;
}

/** One enveloped voice: osc type at freq, attack/decay to silence, through `out`. */
function note(type: OscillatorType, freq: number, t: number, dur: number, vol: number, out: AudioNode, attack = 0.01) {
  const o = ctx!.createOscillator(), g = ctx!.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out);
  o.start(t); o.stop(t + dur + 0.05);
  return o;
}

function burst(t: number, dur: number, vol: number, out: AudioNode, type: BiquadFilterType, freq: number, q = 1) {
  const s = ctx!.createBufferSource(), f = filter(type, freq, q), g = ctx!.createGain();
  s.buffer = noise;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(out);
  s.start(t, Math.random()); s.stop(t + dur + 0.05);
}

// ------------------------------------------------------------------ generative lo-fi soundtrack (84 bpm, swung)
const BPM = 84, BEAT = 60 / BPM;
const CHORDS = [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]]; // Fmaj7 Em7 Dm7 Cmaj7
const SCALE = [72, 74, 76, 79, 81, 84]; // C major pentatonic for the melody
let nextStep = 0, stepIdx = 0, melody = 2;
let keys: GainNode, melodyBus: GainNode, drums: GainNode;

function scheduleMusic() {
  const c = ctx!;
  while (nextStep < c.currentTime + 0.25) {
    const bar = Math.floor(stepIdx / 8) % CHORDS.length, eighth = stepIdx % 8;
    const swing = eighth % 2 ? BEAT * 0.08 : 0;
    const t = nextStep + swing;
    const chord = CHORDS[bar];
    if (eighth === 0 || eighth === 5) chord.forEach((n, i) => {
      note('sine', midi(n), t + i * 0.012, BEAT * 3.2, 0.06, keys, 0.02);
      note('triangle', midi(n + 12), t + i * 0.012, BEAT * 1.2, 0.012, keys);
    });
    if (eighth === 0) note('sine', midi(chord[0] - 12), t, BEAT * 1.8, 0.16, keys, 0.02); // bass
    if (eighth === 4) note('sine', midi(chord[0] - 12 + 7), t, BEAT * 1.2, 0.11, keys, 0.02);
    if ((eighth % 2 === 0 || Math.random() < 0.2) && Math.random() < 0.38) {
      melody = Math.max(0, Math.min(SCALE.length - 1, melody + Math.round((Math.random() - 0.5) * 3)));
      note('sine', midi(SCALE[melody]), t, BEAT * 1.4, 0.035, melodyBus, 0.03);
    }
    // drums: soft kick, brushed snare, hats
    if (eighth === 0 || eighth === 3 || (eighth === 6 && bar % 2)) {
      const o = c.createOscillator(), g = c.createGain();
      o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.18);
      g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      o.connect(g).connect(drums); o.start(t); o.stop(t + 0.4);
    }
    if (eighth === 2 || eighth === 6) burst(t, 0.18, 0.12, drums, 'bandpass', 1800, 0.8);
    burst(t, 0.035, eighth % 2 ? 0.025 : 0.04, drums, 'highpass', 7000);
    nextStep += BEAT / 2;
    stepIdx++;
  }
}

// ------------------------------------------------------------------ city ambience events
let nextBird = 0, nextHorn = 0;
function scheduleAmbience() {
  const c = ctx!, t = c.currentTime;
  if (t > nextBird) {
    const base = 2600 + Math.random() * 1800, n = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) {
      const o = c.createOscillator(), g = c.createGain(), s = t + i * (0.09 + Math.random() * 0.05);
      o.frequency.setValueAtTime(base, s); o.frequency.exponentialRampToValueAtTime(base * (1.2 + Math.random() * 0.4), s + 0.06);
      g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(0.02, s + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.08);
      o.connect(g).connect(amb); o.start(s); o.stop(s + 0.1);
    }
    nextBird = t + 2 + Math.random() * 6;
  }
  if (t > nextHorn) {
    if (nextHorn) {
      const lp = filter('lowpass', 1100); lp.connect(amb);
      const d = 0.18 + Math.random() * 0.35;
      note('square', 392, t, d, 0.012, lp, 0.02); note('square', 494, t, d, 0.01, lp, 0.02);
    }
    nextHorn = t + 14 + Math.random() * 26;
  }
}

function start() {
  const c = (ctx = new AudioContext());
  noise = noiseBuffer(c);
  master = gainNode(0, c.destination);
  const comp = c.createDynamicsCompressor(); comp.connect(master);
  sfx = gainNode(1, comp); amb = gainNode(0.9, comp); music = gainNode(0, comp);

  // engine: firing-frequency sawtooths + sub + rasp through a soft clipper and a throttle-opened lowpass
  const shaper = c.createWaveShaper();
  const curve = new Float32Array(1024);
  for (let i = 0; i < curve.length; i++) { const x = (i / 1023) * 2 - 1; curve[i] = Math.tanh(2.5 * x); }
  shaper.curve = curve;
  const lp = filter('lowpass', 600, 1.2), egain = gainNode(0, sfx), burble = gainNode(1, egain);
  shaper.connect(lp).connect(burble);
  const mk = (type: OscillatorType, vol: number) => { const o = c.createOscillator(); o.type = type; o.connect(gainNode(vol, shaper)); o.start(); return o; };
  const o1 = mk('sawtooth', 0.5), o2 = mk('sawtooth', 0.45), o3 = mk('square', 0.12);
  const lfo = c.createOscillator(); lfo.connect(gainNode(0.3)).connect(burble.gain); lfo.start(); // per-rev burble, silenced by egain
  eng = { o1, o2, o3, lp, gain: egain, lfo };

  screech = gainNode(0, sfx);
  loop(noise, filter('bandpass', 1900, 7), filter('peaking', 2600, 3), screech);
  windLp = filter('lowpass', 400);
  wind = gainNode(0, sfx);
  loop(noise, windLp, wind);

  // ambience beds: low traffic hum (brown noise) + a murmur of voices (band-passed, slowly breathing)
  const hum = gainNode(0.32, amb);
  loop(noiseBuffer(c, true), filter('lowpass', 260), hum);
  const murmur = gainNode(0.03, amb);
  loop(noise, filter('bandpass', 650, 1.4), filter('lowpass', 1200), murmur);
  const swell = c.createOscillator(), swellDepth = gainNode(0.012); swell.frequency.value = 0.07; swell.connect(swellDepth).connect(murmur.gain); swell.start();

  keys = gainNode(0.9);
  keys.connect(filter('lowpass', 2000)).connect(music);
  melodyBus = gainNode(1); const delay = c.createDelay(1); delay.delayTime.value = BEAT * 0.75;
  const fb = gainNode(0.3); melodyBus.connect(music); melodyBus.connect(delay).connect(fb).connect(delay); fb.connect(music);
  drums = gainNode(0.8, music);
  loop(noise, filter('highpass', 4000), gainNode(0.004, music)); // vinyl hiss
  nextStep = c.currentTime + 0.1;

  timer = window.setInterval(() => { if (c.state === 'running') { scheduleMusic(); scheduleAmbience(); } }, 50);
}

/** Call from a user gesture. Safe to call repeatedly. */
export function unlockAudio() {
  if (!ctx) start();
  if (ctx!.state === 'suspended') void ctx!.resume();
}

export function setMix(volume: number, muted: boolean, musicOn: boolean, hidden: boolean) {
  if (!ctx) return;
  const t = ctx.currentTime;
  master.gain.setTargetAtTime(muted || hidden ? 0 : volume, t, 0.1);
  music.gain.setTargetAtTime(musicOn ? 0.55 : 0, t, 0.4);
}

/** Per-frame car sound parameters. */
export function updateCar(c: Car) {
  if (!ctx) return;
  const t = ctx.currentTime, r = Math.min(1, c.rpm / 8200);
  const f0 = (c.rpm / 60) * 5; // V10: five firings per crank revolution
  eng.o1.frequency.setTargetAtTime(f0, t, 0.03);
  eng.o2.frequency.setTargetAtTime(f0 * 0.5 * 1.01, t, 0.03);
  eng.o3.frequency.setTargetAtTime(f0 * 2, t, 0.03);
  eng.lfo.frequency.setTargetAtTime(c.rpm / 60, t, 0.05);
  eng.lp.frequency.setTargetAtTime(350 + 900 * r + 2600 * c.throttle * r, t, 0.05);
  eng.gain.gain.setTargetAtTime(c.driving ? 0.07 + 0.09 * c.throttle + 0.06 * r : 0, t, c.driving ? 0.08 : 0.4);
  screech.gain.setTargetAtTime(c.driving ? Math.min(0.22, Math.max(0, c.slip - 1.5) * 0.04) : 0, t, 0.06);
  const v = Math.min(1, Math.abs(c.speed) / 60);
  wind.gain.setTargetAtTime(c.driving ? v * v * 0.35 : 0, t, 0.2);
  windLp.frequency.setTargetAtTime(300 + 1500 * v, t, 0.2);
  amb.gain.setTargetAtTime(c.driving ? 0.55 : 0.9, t, 0.5);
}

export function stopAudio() {
  window.clearInterval(timer);
  void ctx?.close();
  ctx = null;
}
