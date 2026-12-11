// Self-check for the motorcycle model: node src/game/vehicle/bikeDrive.check.mts
import assert from 'node:assert/strict';
import { newBike, step } from './bikeDrive.ts';

const dt = 1 / 60;
const go = { throttle: 1, brake: 0, steer: 0, rear: false };

// 0–100 km/h in a roadster's 4.5–7 s
const s = newBike(0);
let t = 0;
while (s.fwd < 27.8 && t < 20) { step(s, go, dt); t += dt; }
assert.ok(t > 4.5 && t < 7, `0-100 took ${t.toFixed(2)} s`);
assert.ok(s.gear >= 3, `still in gear ${s.gear}`);

// turning left at speed leans left, within the tyre's limit
for (let i = 0; i < 120; i++) step(s, { ...go, steer: 1 }, dt);
assert.ok(s.lean > 0.3 && s.lean <= 0.72, `lean ${s.lean.toFixed(2)}`);
assert.ok(s.yawRate > 0, 'turns left');

// brakes stop it and never push it backwards; holding the brake at a stop paddles back slowly
for (let i = 0; i < 600; i++) step(s, { throttle: 0, brake: 1, steer: 0, rear: false }, dt);
assert.ok(s.fwd < 0 && s.fwd >= -1.4, `paddle ${s.fwd.toFixed(2)}`);
assert.ok(Math.abs(s.lean) < 0.05, 'upright at walking pace');
console.log('bike model ok');
