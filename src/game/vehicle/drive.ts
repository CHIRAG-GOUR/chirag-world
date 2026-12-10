// Supercar driving model (pure maths, no three/rapier): 6-speed automatic with a torque curve,
// grip-limited bicycle-model yaw, world-space velocity so the tail can slide (handbrake drifts),
// and weight transfer that loads the nose under braking for sharper turn-in.

export const GEARS = [12, 21, 30, 40, 51, 63]; // road speed at the redline in each gear, m/s (top ≈ 227 km/h)
export const IDLE = 900, REDLINE = 8200;
export const TUNE = {
  power: 10.5, // m/s² at the wheels in 1st at peak torque (0–100 km/h ≈ 4 s)
  gearFall: 0.8, // each gear pulls 80% of the previous one
  aero: 0.00072, rollRes: 0.18, engineBrake: 1.1,
  brake: 12, handbrake: 4, reverse: 5, maxReverse: 11,
  wheelBase: 2.56, maxLock: 0.6, lockFalloff: 22, steerRate: 2.8, steerReturn: 5,
  mu: 1.4, // tyre grip in g (arcade-generous)
  latGrip: 9, driftGrip: 1.3, gripRecover: 6, shift: 0.16,
};

export type DriveInput = { throttle: number; brake: number; steer: number; handbrake: boolean }; // steer: left +
export type DriveState = {
  vx: number; vz: number; yaw: number; yawRate: number; steer: number;
  gear: number; rpm: number; shiftT: number; grip: number;
  fwd: number; lat: number; longAcc: number; latAcc: number;
};

export const newDrive = (yaw: number): DriveState => ({
  vx: 0, vz: 0, yaw, yawRate: 0, steer: 0, gear: 1, rpm: IDLE, shiftT: 0, grip: TUNE.latGrip, fwd: 0, lat: 0, longAcc: 0, latAcc: 0,
});

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const torque = (rpm: number) => Math.max(0.55, 1 - 1.6 * (rpm / REDLINE - 0.68) ** 2);

/** Advance the car one step. Nose direction = (sin yaw, cos yaw) in x/z; yaw grows turning left. */
export function step(s: DriveState, i: DriveInput, dt: number) {
  const sin = Math.sin(s.yaw), cos = Math.cos(s.yaw);
  let f = s.vx * sin + s.vz * cos; // along the nose
  let l = s.vx * cos - s.vz * sin; // toward the car's left
  const f0 = f;

  // W/throttle drives in the current direction, S/brake slows; once stopped, holding the other pedal reverses
  if (s.gear > 0 && i.brake > 0.05 && i.throttle < 0.05 && f < 0.6) s.gear = -1;
  else if (s.gear < 0 && i.throttle > 0.05 && f > -0.6) s.gear = 1;
  const drive = s.gear > 0 ? i.throttle : i.brake;
  const stop = s.gear > 0 ? i.brake : i.throttle;

  let a = 0;
  if (s.gear > 0) {
    if (s.shiftT > 0) s.shiftT -= dt; // no drive while the clutch is open
    else a += drive * TUNE.power * TUNE.gearFall ** (s.gear - 1) * torque(s.rpm);
    if (drive < 0.05) a -= TUNE.engineBrake * Math.sign(f) * Math.min(1, Math.abs(f));
  } else if (f > -TUNE.maxReverse) a -= drive * TUNE.reverse;
  a -= Math.sign(f) * (TUNE.aero * f * f + TUNE.rollRes * Math.min(1, Math.abs(f)));
  f += a * dt;
  const brakeDv = (stop * TUNE.brake + (i.handbrake ? TUNE.handbrake : 0)) * dt; // brakes never push backwards
  f = Math.abs(f) <= brakeDv ? 0 : f - Math.sign(f) * brakeDv;
  if (s.gear === GEARS.length && f > GEARS[GEARS.length - 1]) f = GEARS[GEARS.length - 1]; // rev limiter

  // engine speed + automatic gearbox
  const top = s.gear > 0 ? GEARS[s.gear - 1] : 12;
  let rpm = IDLE + (REDLINE - IDLE) * Math.min(1, Math.abs(f) / top);
  if (Math.abs(s.gear) === 1) rpm = Math.max(rpm, IDLE + drive * 2600); // clutch slip pulling away
  s.rpm += (rpm - s.rpm) * Math.min(1, 14 * dt);
  if (s.gear > 0 && s.gear < GEARS.length && f > GEARS[s.gear - 1] * 0.94) { s.gear++; s.shiftT = TUNE.shift; }
  else if (s.gear > 1 && f < GEARS[s.gear - 2] * 0.62) s.gear--;

  // steering: less lock at speed, rate-limited like a real rack
  const lock = TUNE.maxLock / (1 + Math.abs(f) / TUNE.lockFalloff);
  const target = clamp(i.steer, -1, 1) * lock;
  const rate = Math.abs(target) > Math.abs(s.steer) ? TUNE.steerRate : TUNE.steerReturn;
  s.steer += clamp(target - s.steer, -rate * dt, rate * dt);

  // yaw: bicycle model, capped by what the front tyres can hold (understeer at the limit)
  const front = clamp(1 - s.longAcc * 0.03, 0.8, 1.25); // braking (longAcc < 0) loads the nose
  let want = (f / TUNE.wheelBase) * Math.tan(s.steer);
  let limit = (TUNE.mu * 9.81 * front) / Math.max(4, Math.abs(f));
  const sliding = i.handbrake && Math.abs(f) > 4;
  if (sliding) { want *= 1.5; limit *= 1.8; } // locked rears let the tail swing round
  want = clamp(want, -limit, limit);
  s.yawRate += (want - s.yawRate) * Math.min(1, (sliding ? 3 : 9) * dt);

  // lateral grip: the velocity catches up with the nose; little grip with the handbrake, recovering after
  s.grip = i.handbrake ? TUNE.driftGrip : Math.min(TUNE.latGrip, s.grip + TUNE.gripRecover * dt);
  const l2 = l * Math.exp(-s.grip * dt);
  f -= Math.sign(f) * Math.min(Math.abs(f), Math.abs(l - l2) * 0.35); // sliding scrubs speed
  l = l2;

  s.vx = f * sin + l * cos;
  s.vz = f * cos - l * sin;
  s.yaw += s.yawRate * dt;
  s.longAcc += ((f - f0) / Math.max(dt, 1e-4) - s.longAcc) * Math.min(1, 6 * dt);
  s.latAcc += (f * s.yawRate - s.latAcc) * Math.min(1, 6 * dt);
  s.fwd = f;
  s.lat = l;
}
