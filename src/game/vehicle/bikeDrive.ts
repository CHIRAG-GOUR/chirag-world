// Retro roadster motorcycle model (pure maths, no three/rapier): 1200 cc parallel twin with a 6-speed
// gearbox, steering by leaning (the lean angle follows from speed × yaw rate, as on a real bike), no
// sideways sliding, and a slow paddle backwards when you hold the brake at a standstill.

export const B_GEARS = [12, 19, 26, 33, 40, 47]; // road speed at the redline in each gear, m/s (top ≈ 170 km/h)
export const B_IDLE = 1000, B_REDLINE = 7000;
export const B_TUNE = {
  power: 8.6, // m/s² in 1st at peak torque (0–100 km/h ≈ 5.5 s)
  gearFall: 0.8, aero: 0.0011, rollRes: 0.2, engineBrake: 1.6,
  brake: 9.5, rearBrake: 4, paddle: 1.4,
  wheelBase: 1.45, maxLock: 0.5, maxLean: 0.72, steerRate: 3.2, leanRate: 5, shift: 0.12,
};

export type BikeInput = { throttle: number; brake: number; steer: number; rear: boolean }; // steer: left +
export type BikeState = { yaw: number; yawRate: number; fwd: number; steer: number; lean: number; gear: number; rpm: number; shiftT: number; longAcc: number };

export const newBike = (yaw: number): BikeState => ({ yaw, yawRate: 0, fwd: 0, steer: 0, lean: 0, gear: 1, rpm: B_IDLE, shiftT: 0, longAcc: 0 });

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const torque = (rpm: number) => Math.max(0.6, 1 - 1.3 * (rpm / B_REDLINE - 0.5) ** 2); // twins pull from low down

/** Advance one step. Nose direction = (sin yaw, cos yaw) in x/z; yaw grows turning left; lean > 0 = leaning left. */
export function step(s: BikeState, i: BikeInput, dt: number) {
  let f = s.fwd;
  const f0 = f;
  let a = 0;
  if (i.throttle > 0.05 && f >= -0.1) {
    if (s.shiftT > 0) s.shiftT -= dt;
    else a += i.throttle * B_TUNE.power * B_TUNE.gearFall ** (s.gear - 1) * torque(s.rpm);
  } else if (f > 0) a -= B_TUNE.engineBrake * Math.min(1, f);
  if (i.brake > 0.05 && f < 0.3 && i.throttle < 0.05) f = Math.max(-B_TUNE.paddle, f - 3 * dt); // feet paddling back
  a -= Math.sign(f) * (B_TUNE.aero * f * f + B_TUNE.rollRes * Math.min(1, Math.abs(f)));
  f += a * dt;
  if (f > 0) {
    const dv = (i.brake * B_TUNE.brake + (i.rear ? B_TUNE.rearBrake : 0)) * dt;
    f = Math.max(0, f - dv);
  }
  if (s.gear === B_GEARS.length) f = Math.min(f, B_GEARS[B_GEARS.length - 1]);

  // engine + gearbox
  const top = B_GEARS[s.gear - 1];
  let rpm = B_IDLE + (B_REDLINE - B_IDLE) * Math.min(1, Math.max(0, f) / top);
  if (s.gear === 1) rpm = Math.max(rpm, B_IDLE + i.throttle * 2200); // clutch slip pulling away
  s.rpm += (rpm - s.rpm) * Math.min(1, 12 * dt);
  if (s.gear < B_GEARS.length && f > top * 0.93) { s.gear++; s.shiftT = B_TUNE.shift; }
  else if (s.gear > 1 && f < B_GEARS[s.gear - 2] * 0.6) s.gear--;

  // steering: bar angle at walking pace, lean at speed. Yaw rate is capped by the lean a tyre can hold.
  s.steer += clamp(clamp(i.steer, -1, 1) - s.steer, -B_TUNE.steerRate * dt, B_TUNE.steerRate * dt);
  const v = Math.abs(f);
  const byBar = (f / B_TUNE.wheelBase) * Math.tan(s.steer * B_TUNE.maxLock);
  const byLean = (9.81 * Math.tan(B_TUNE.maxLean)) / Math.max(v, 4);
  const want = clamp(byBar, -byLean, byLean);
  s.yawRate += (want - s.yawRate) * Math.min(1, 4 * dt);
  s.yaw += s.yawRate * dt;
  const leanWant = clamp(Math.atan((f * s.yawRate) / 9.81), -B_TUNE.maxLean, B_TUNE.maxLean);
  s.lean += (leanWant - s.lean) * Math.min(1, B_TUNE.leanRate * dt);

  s.longAcc += ((f - f0) / Math.max(dt, 1e-4) - s.longAcc) * Math.min(1, 6 * dt);
  s.fwd = f;
}
