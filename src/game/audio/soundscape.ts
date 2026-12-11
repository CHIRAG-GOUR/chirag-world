// All game sound is synthesised with WebAudio (no recorded or licensed audio):
// a V10-style engine and a 270° parallel-twin motorcycle, tyre screech, wind, city ambience (traffic hum, voices, birds, distant horns)
// and a generative lo-fi soundtrack. Created on the first user gesture (browser autoplay rules).

type Car = { rpm: number; throttle: number; speed: number; slip: number; driving: boolean; bike?: boolean };

let ctx: AudioContext | null = null;
let master: GainNode, music: GainNode, sfx: GainNode, amb: GainNode;
let eng: { on: OscillatorNode; off: OscillatorNode; gOn: GainNode; gOff: GainNode; lp: BiquadFilterNode; intake: BiquadFilterNode; ig: GainNode; gain: GainNode };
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

// ------------------------------------------------------------------ intro theme
// Original cinematic cue for the scroll story: slow i–VI–III–VII strings in A minor over a sub bass, a pulsing
// low synth that drives the scroll, timpani-like hits on each bar and a sparse bell motif. To use a recorded
// track you hold the rights to instead, put it in public/audio and set INTRO_TRACK (e.g. '/audio/intro.mp3').
const INTRO_TRACK: string | null = null;
const I_BEAT = 60 / 72;
const I_CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]; // Am F C G
const BELLS = [76, 72, 74, 71];
let introBus: GainNode, introOn = false, iNext = 0, iStep = 0, trackSrc: AudioBufferSourceNode | null = null;

function pad(freq: number, t: number, dur: number, vol: number) {
  const c = ctx!, g = c.createGain(), lp = filter('lowpass', 900, 0.5);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.4); g.gain.linearRampToValueAtTime(0, t + dur);
  for (const d of [-7, 7]) {
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = freq; o.detune.value = d;
    o.connect(lp); o.start(t); o.stop(t + dur + 0.05);
  }
  lp.connect(g).connect(introBus);
}

function scheduleIntro() {
  const c = ctx!;
  if (iNext < c.currentTime) iNext = c.currentTime + 0.05;
  while (iNext < c.currentTime + 0.3) {
    const t = iNext, bar = Math.floor(iStep / 8) % I_CHORDS.length, e = iStep % 8, chord = I_CHORDS[bar];
    if (e === 0) {
      chord.forEach(n => pad(midi(n), t, I_BEAT * 4.4, 0.035));
      note('sine', midi(chord[0] - 24), t, I_BEAT * 4, 0.22, introBus, 0.3); // sub
      const o = c.createOscillator(), g = c.createGain(); // timpani
      o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.5);
      g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
      o.connect(g).connect(introBus); o.start(t); o.stop(t + 1.3);
      burst(t, 0.4, 0.05, introBus, 'lowpass', 300);
    }
    note('sawtooth', midi(chord[0] - 12), t, I_BEAT * 0.4, e % 2 ? 0.012 : 0.02, introBus, 0.01); // pulse
    if (e === 4 && bar % 2 === 0) note('sine', midi(BELLS[bar]), t, I_BEAT * 3, 0.03, introBus, 0.005);
    if (e === 6 && bar % 2 === 1) note('triangle', midi(BELLS[bar] + 12), t, I_BEAT * 2, 0.012, introBus, 0.005);
    iNext += I_BEAT / 2;
    iStep++;
  }
}

async function playTrack() {
  if (!ctx || !INTRO_TRACK || trackSrc) return;
  try {
    const buf = await ctx.decodeAudioData(await (await fetch(INTRO_TRACK)).arrayBuffer());
    if (!introOn || !ctx) return;
    trackSrc = ctx.createBufferSource(); trackSrc.buffer = buf; trackSrc.loop = true;
    trackSrc.connect(introBus); trackSrc.start();
  } catch { /* missing or undecodable file: the synthesised cue keeps playing */ }
}

/** The scroll intro is on screen: its theme replaces the city soundtrack (crossfades both ways). */
export function setIntro(on: boolean) {
  introOn = on;
  if (!ctx) return;
  const t = ctx.currentTime;
  introBus.gain.setTargetAtTime(on ? 0.9 : 0, t, on ? 0.6 : 1.2);
  amb.gain.setTargetAtTime(on ? 0.25 : 0.9, t, 1);
  if (on) { void playTrack(); musicMix(); }
  else {
    const src = trackSrc; trackSrc = null;
    if (src) src.stop(t + 4);
    musicMix();
  }
}

/** True once the browser lets the page play sound. */
export const audioRunning = () => ctx?.state === 'running';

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

// ------------------------------------------------------------------ V10 engine
/** One 720-degree cycle of a V10: ten exhaust pulses, each cylinder slightly uneven in strength and timing
 *  (that unevenness is what makes it sound like an engine rather than a buzzer), turned into a PeriodicWave. */
/** One 720° engine cycle. `fires` = firing points as fractions of the cycle (default: an even-firing V10). */
function engineWave(c: AudioContext, seed: number, sharp: number, fires = Array.from({ length: 10 }, (_, k) => k / 10)) {
  const N = 2048, H = 160, x = new Float32Array(N), per = N / Math.max(fires.length, 4);
  let r = seed;
  const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  for (const fr of fires) {
    const amp = 0.8 + 0.4 * rnd(), at = Math.floor((fr + (rnd() - 0.5) * 0.02) * N);
    for (let i = 0; i < per * 3; i++) {
      const tn = i / per;
      x[(at + i + N) % N] += amp * Math.exp(-tn * sharp) * Math.sin(2 * Math.PI * tn * 1.7);
    }
  }
  const real = new Float32Array(H), imag = new Float32Array(H);
  for (let h = 1; h < H; h++) {
    let re = 0, im = 0;
    for (let i = 0; i < N; i++) { const a = (2 * Math.PI * h * i) / N; re += x[i] * Math.cos(a); im += x[i] * Math.sin(a); }
    real[h] = re / N; imag[h] = im / N;
  }
  return c.createPeriodicWave(real, imag);
}

/** Exhaust pop/crackle: a sharp crack, a low thump and a tiny tick. */
export function pop(strength = 1) {
  if (!ctx) return;
  const t = ctx.currentTime;
  burst(t, 0.05 + Math.random() * 0.05, 0.55 * strength, sfx, 'bandpass', 600 + Math.random() * 1000, 0.9);
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.setValueAtTime(120 + Math.random() * 40, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.09);
  g.gain.setValueAtTime(0.4 * strength, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
  o.connect(g).connect(sfx); o.start(t); o.stop(t + 0.16);
  burst(t, 0.012, 0.5 * strength, sfx, 'highpass', 2500);
}

function start() {
  const c = (ctx = new AudioContext());
  noise = noiseBuffer(c);
  master = gainNode(0, c.destination);
  const comp = c.createDynamicsCompressor(); comp.connect(master);
  sfx = gainNode(1, comp); amb = gainNode(0.9, comp); music = gainNode(0, comp); introBus = gainNode(0, comp);

  // engine: one 720-degree V10 cycle per period (see engineWave); on-load and off-load timbres crossfaded by throttle
  const shaper = c.createWaveShaper();
  const curve = new Float32Array(1024);
  for (let i = 0; i < curve.length; i++) { const x = (i / 1023) * 2 - 1; curve[i] = Math.tanh(1.8 * x); }
  shaper.curve = curve;
  const egain = gainNode(0, sfx), lp = filter('lowpass', 800, 0.9), body = filter('peaking', 180, 1.2);
  body.gain.value = 5;
  shaper.connect(lp).connect(body).connect(egain);
  const mk = (seed: number, sharp: number) => {
    const o = c.createOscillator(), g = gainNode(0.5, shaper);
    o.setPeriodicWave(engineWave(c, seed, sharp)); o.frequency.value = 7.5; o.connect(g); o.start();
    return [o, g] as const;
  };
  const [on, gOn] = mk(7, 2.5), [off, gOff] = mk(13, 4.5);
  // the twin fires at 0° and 270° of its 720° cycle: the lumpy, uneven beat of a 270° crank
  waves = { car: [engineWave(c, 7, 2.5), engineWave(c, 13, 4.5)], bike: [engineWave(c, 5, 1.6, [0, 0.375]), engineWave(c, 11, 2.6, [0, 0.375])] };
  const intake = filter('bandpass', 300, 1.5), ig = gainNode(0, egain);
  loop(noise, intake, ig);
  eng = { on, off, gOn, gOff, lp, intake, ig, gain: egain };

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

  timer = window.setInterval(() => {
    if (c.state !== 'running') return;
    if (introOn) { if (!trackSrc) scheduleIntro(); nextStep = c.currentTime + 0.1; }
    else { scheduleMusic(); scheduleAmbience(); }
  }, 50);
  if (introOn) setIntro(true);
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
  musicOn_ = musicOn;
  musicMix();
}
let musicOn_ = true;
function musicMix() {
  if (!ctx) return;
  const t = ctx.currentTime;
  music.gain.setTargetAtTime(musicOn_ && !introOn ? 0.55 : 0, t, 0.4);
  if (introOn) introBus.gain.setTargetAtTime(musicOn_ ? 0.9 : 0, t, 0.4);
}

/** Per-frame car sound parameters. */
let waves: { car: PeriodicWave[]; bike: PeriodicWave[] } | null = null, engineKind = 'car';

export function updateCar(c: Car) {
  if (!ctx) return;
  const bike = !!c.bike;
  if (waves && engineKind !== (bike ? 'bike' : 'car')) {
    engineKind = bike ? 'bike' : 'car';
    const [w0, w1] = waves[engineKind as 'car' | 'bike'];
    eng.on.setPeriodicWave(w0); eng.off.setPeriodicWave(w1);
  }
  const t = ctx.currentTime, r = Math.min(1, c.rpm / (bike ? 7000 : 8200));
  const fc = c.rpm / 120; // one wave period = two crank revolutions = every cylinder fires once
  eng.on.frequency.setTargetAtTime(fc, t, 0.02);
  eng.off.frequency.setTargetAtTime(fc, t, 0.02);
  eng.gOn.gain.setTargetAtTime(0.15 + 0.85 * c.throttle, t, 0.06);
  eng.gOff.gain.setTargetAtTime(0.1 + 0.6 * (1 - c.throttle), t, 0.06);
  // the twin: darker, chunkier exhaust note (lower filter), no V10 induction shriek
  eng.lp.frequency.setTargetAtTime(bike ? 260 + 900 * r + 1500 * c.throttle * r : 500 + 1700 * r + 3800 * c.throttle * r, t, 0.05);
  eng.intake.frequency.setTargetAtTime(fc * (bike ? 4 : 20), t, 0.03); // induction roar
  eng.ig.gain.setTargetAtTime((bike ? 0.18 : 0.35) * c.throttle * r, t, 0.08);
  eng.gain.gain.setTargetAtTime(c.driving ? (bike ? 0.12 + 0.1 * c.throttle + 0.05 * r : 0.07 + 0.09 * c.throttle + 0.06 * r) : 0, t, c.driving ? 0.08 : 0.4);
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
