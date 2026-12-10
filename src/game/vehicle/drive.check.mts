// Self-check for the driving model: node src/game/vehicle/drive.check.mts
import assert from 'node:assert/strict';
import { newDrive, step } from './drive.ts';

const dt = 1 / 60;
const go = { throttle: 1, brake: 0, steer: 0, handbrake: false };

// 0–100 km/h in a supercar's 3.5–4.8 s
let s = newDrive(0), t = 0;
while (s.fwd < 27.8 && t < 20) { step(s, go, dt); t += dt; }
assert.ok(t > 3.5 && t < 4.8, `0-100 took ${t.toFixed(2)} s`);

// top speed ~227 km/h, in 6th
for (let k = 0; k < 60 * 90; k++) step(s, go, dt);
assert.ok(s.fwd > 58 && s.fwd < 64 && s.gear === 6, `top ${s.fwd} m/s in gear ${s.gear}`);

// 100–0 under 3 s, and holding the brake then reverses
s = newDrive(0); while (s.fwd < 27.8) step(s, go, dt);
t = 0; while (s.fwd > 0 && t < 10) { step(s, { ...go, throttle: 0, brake: 1 }, dt); t += dt; }
assert.ok(t < 3, `100-0 took ${t.toFixed(2)} s`);
for (let k = 0; k < 120; k++) step(s, { ...go, throttle: 0, brake: 1 }, dt);
assert.ok(s.gear === -1 && s.fwd < -1, 'reverse');

// steering left turns left (yaw grows), and a handbrake turn slides the tail
s = newDrive(0); while (s.fwd < 15) step(s, go, dt);
for (let k = 0; k < 30; k++) step(s, { ...go, steer: 1 }, dt);
assert.ok(s.yawRate > 0.3, `yaw rate ${s.yawRate}`);
let maxSlide = 0;
for (let k = 0; k < 60; k++) { step(s, { ...go, steer: 1, handbrake: true }, dt); maxSlide = Math.max(maxSlide, Math.abs(s.lat)); }
assert.ok(maxSlide > 2, `drift slide ${maxSlide}`);
console.log('drive model ok');
