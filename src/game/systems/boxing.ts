// Boxing at the home punching bag: first-person gloves, a swinging bag, and two career cards to unlock.
// Plain mutable state (like runtime) shared by the gloves, the bag, the camera and the overlay.
import * as THREE from 'three';
import { runtime } from '../player/runtime';

export const BAG = { x: 33.8, z: 84.6, hitY: 1.35 };
export const BOX_SPOT = new THREE.Vector3(33.8, 0, 85.65); // where Chirag stands, facing the bag (-z)
export const GOALS = [10, 25] as const; // hits that unlock career card 1 and 2

export const boxing = {
  active: false,
  hits: 0,
  side: 0 as 0 | 1, // next glove: 0 left, 1 right
  punchT: [9, 9], // seconds since each glove started its punch
  swing: { x: 0, z: 0, vx: 0, vz: 0 }, // bag pendulum angles (rad) and velocities
  shake: 0,
};

export const PUNCH_HIT = 0.09, PUNCH_LEN = 0.24;

/** Throw the next glove (alternating). Ignored while that glove is still out. */
export function punch() {
  if (!boxing.active) return;
  const s = boxing.side;
  if (boxing.punchT[s] < PUNCH_LEN) return;
  boxing.punchT[s] = 0;
  boxing.side = s ? 0 : 1;
}

/** Called by the gloves when a punch lands. */
export function land(side: number) {
  boxing.hits++;
  boxing.swing.vx += 1.1 + Math.random() * 0.3; // away from Chirag (-z)
  boxing.swing.vz += (side ? -1 : 1) * (0.35 + Math.random() * 0.25);
  boxing.shake = 0.05;
}

/** Damped pendulum for the bag; call once per frame. */
export function stepBag(dt: number) {
  const w = boxing.swing, k = 9, c = 1.6;
  w.vx += (-k * w.x - c * w.vx) * dt; w.x += w.vx * dt;
  w.vz += (-k * w.z - c * w.vz) * dt; w.z += w.vz * dt;
  boxing.shake = Math.max(0, boxing.shake - dt * 0.4);
}

export function toggleBoxing() {
  if (boxing.active) {
    boxing.active = false;
    runtime.teleport = BOX_SPOT.clone().setY(1.3);
    return;
  }
  if (document.pointerLockElement) document.exitPointerLock();
  boxing.active = true;
  boxing.hits = 0;
}
