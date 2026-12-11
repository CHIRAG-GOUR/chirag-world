// Boxing at the home punching bag, third person: Chirag circles the bag in a guard (WASD footwork) and throws
// jab / cross combos from retargeted CC0 punch clips. Plain mutable state (like runtime) shared by the player,
// the character animation, the bag, the camera and the overlay.
import * as THREE from 'three';
import { runtime } from '../player/runtime';
import CLIPS from '../player/chiragClips.json';

export const BAG = { x: 33.8, z: 84.6, hitY: 1.35 };
export const GOALS = [10, 25] as const; // hits that unlock career card 1 and 2
export const RANGE = { min: 0.7, max: 1.6, reach: 1.05 }; // distance from the bag's centre (m)

export type PunchClip = 'box_jab' | 'box_cross';

export const boxing = {
  active: false,
  hits: 0,
  enterT: 0, // seconds since the guard went up
  angle: 0, // where Chirag stands around the bag (0 = south, +z)
  r: 1.0, // distance from the bag
  hop: 0, // footwork bounce phase
  punch: null as null | { clip: PunchClip; t: number; landed: boolean },
  next: 'box_jab' as PunchClip,
  queued: false, // a press during the current punch chains the next one
  hitAt: { box_jab: 0.3, box_cross: 0.35 } as Record<PunchClip, number>, // refined from the clips by the character
  swing: { x: 0, z: 0, vx: 0, vz: 0 }, // bag pendulum angles (rad) and velocities
  shake: 0,
};

/** Throw the next punch (jab, cross, jab...); a press during a punch chains into a combo. */
export function punch() {
  if (!boxing.active) return;
  const p = boxing.punch;
  if (p && p.t < CLIPS[p.clip].seconds * 0.55) { boxing.queued = true; return; }
  boxing.punch = { clip: boxing.next, t: 0, landed: false };
  boxing.next = boxing.next === 'box_jab' ? 'box_cross' : 'box_jab';
  boxing.queued = false;
}

/** Advance the punch; a punch in reach lands at the clip's contact frame. Call once per frame. */
export function stepPunch(dt: number) {
  const p = boxing.punch;
  if (!p) return;
  p.t += dt;
  if (!p.landed && p.t >= boxing.hitAt[p.clip]) {
    p.landed = true;
    if (boxing.r <= RANGE.reach) land(p.clip === 'box_jab' ? 0 : 1);
  }
  if (boxing.queued && p.t >= CLIPS[p.clip].seconds * 0.55) { boxing.punch = null; punch(); return; }
  if (p.t >= CLIPS[p.clip].seconds) boxing.punch = null;
}

function land(side: number) {
  boxing.hits++;
  // push the bag away from Chirag (+x tilt swings it to -z, +z tilt to +x), with a small sideways kick
  const ax = -Math.sin(boxing.angle), az = -Math.cos(boxing.angle);
  const k = 1.1 + Math.random() * 0.3, s = (side ? -1 : 1) * (0.35 + Math.random() * 0.25);
  boxing.swing.vx += -az * k + ax * s;
  boxing.swing.vz += ax * k + az * s;
  boxing.shake = 0.03;
}

/** Damped pendulum for the bag; call once per frame. */
export function stepBag(dt: number) {
  const w = boxing.swing, k = 9, c = 1.6;
  w.vx += (-k * w.x - c * w.vx) * dt; w.x += w.vx * dt;
  w.vz += (-k * w.z - c * w.vz) * dt; w.z += w.vz * dt;
  boxing.shake = Math.max(0, boxing.shake - dt * 0.3);
}

export function toggleBoxing() {
  if (boxing.active) {
    boxing.active = false;
    boxing.punch = null;
    runtime.teleport = new THREE.Vector3(BAG.x + Math.sin(boxing.angle) * boxing.r, 1.3, BAG.z + Math.cos(boxing.angle) * boxing.r);
    return;
  }
  if (document.pointerLockElement) document.exitPointerLock();
  boxing.active = true;
  boxing.hits = 0;
  boxing.enterT = 0;
  boxing.next = 'box_jab';
  // step in from wherever he is standing
  boxing.angle = Math.atan2(runtime.position.x - BAG.x, runtime.position.z - BAG.z);
  boxing.r = 1.0;
}
