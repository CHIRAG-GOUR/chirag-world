// The scroll-driven intro: one timeline of chapters shared by the camera (IntroCamera) and the overlay (Intro.tsx).
// Scroll position u runs 0..TOTAL; each chapter holds [start, start + len], with GAP-long transitions between them.
// A transition marked `cut` jumps between shots behind the iris wipe instead of flying through walls.
import * as THREE from 'three';
import { exhibits } from '../data/exhibits';

type V = [number, number, number];
type Pose = { pos: V; look: V };
export type Chapter = { id: string; rail: string; len: number; cut?: boolean; from: Pose; to: Pose; pull: number; ref?: string };

// The six boulevard exhibits on the south side, west to east; the camera dollies past each one in turn.
export const FEATURED = exhibits.filter(e => e.kind === 'project' && e.z < 0 && e.z > -20).sort((a, b) => a.x - b.x);
const SCREEN_Y = 4.35, SCREEN_Z = -18.33; // MuseumExhibit screen centre (south row)

export const CHAPTERS: Chapter[] = [
  { id: 'hello', rail: 'Hello', len: 1, pull: 1.35,
    from: { pos: [27.5, 1.78, 86.8], look: [30.25, 1.12, 90.7] }, to: { pos: [28.2, 1.7, 87.5], look: [30.25, 1.12, 90.7] } },
  { id: 'desk', rail: 'Desk', len: 1, pull: 1.15,
    from: { pos: [30.75, 1.85, 89.85], look: [29.95, 1.08, 91.05] }, to: { pos: [30.5, 1.7, 90.1], look: [29.97, 1.1, 91.05] } },
  { id: 'city', rail: 'City', len: 1.2, cut: true, pull: 1.3,
    from: { pos: [5, 72, 178], look: [40, 0, 62] }, to: { pos: [62, 78, 66], look: [112, 0, -58] } },
  { id: 'career', rail: 'Career', len: 1.4, pull: 1.6,
    from: { pos: [111, 15, -103], look: [140, 1.5, -140] }, to: { pos: [127, 10.5, -114], look: [156, 1.5, -156] } },
  ...FEATURED.map((e, i): Chapter => ({
    id: `work-${e.ref}`, rail: 'Work', len: 0.8, cut: i === 0, pull: 1.8, ref: e.ref,
    from: { pos: [e.x - 2.6, 4.0, -4.6], look: [e.x, SCREEN_Y - 0.15, SCREEN_Z] }, to: { pos: [e.x + 2.6, 3.8, -4.6], look: [e.x, SCREEN_Y - 0.15, SCREEN_Z] }, // in the road, clear of the street trees
  })),
  { id: 'start', rail: 'Start', len: 1, cut: true, pull: 1.1,
    from: { pos: [32.9, 2.0, 87.2], look: [30.1, 1.05, 90.7] }, to: { pos: [32.4, 1.8, 87.9], look: [30.1, 1.05, 90.7] } },
];

export const GAP = 0.5;
export const STARTS = CHAPTERS.map((_, i) => CHAPTERS.slice(0, i).reduce((s, c) => s + c.len + GAP, 0));
export const TOTAL = STARTS[STARTS.length - 1] + CHAPTERS[CHAPTERS.length - 1].len;

const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

/** Where the timeline is at u: the chapter index, and if inside a transition, how far through it (0..1). */
export function locate(u: number): { i: number; l: number; gap: number | null } {
  for (let i = CHAPTERS.length - 1; i >= 0; i--) {
    const s = STARTS[i], e = s + CHAPTERS[i].len;
    if (u >= s) return u <= e || i === CHAPTERS.length - 1 ? { i, l: clamp01((u - s) / CHAPTERS[i].len), gap: null } : { i, l: 1, gap: clamp01((u - e) / GAP) };
  }
  return { i: 0, l: 0, gap: null };
}

/** Iris openness 0 (closed) .. 1 (open) at u: only closes during `cut` transitions. */
export function irisAt(u: number) {
  const { i, gap } = locate(u);
  if (gap === null || !CHAPTERS[i + 1]?.cut) return 1;
  return Math.min(1, Math.abs(gap - 0.5) * 2.4);
}

const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3();
const right = new THREE.Vector3(), up = new THREE.Vector3(), fwd = new THREE.Vector3();

function lerpPose(p: Pose, q: Pose, t: number, pos: THREE.Vector3, look: THREE.Vector3) {
  pos.copy(a.set(...p.pos)).lerp(b.set(...q.pos), t);
  look.copy(c.set(...p.look)).lerp(d.set(...q.look), t);
}

/**
 * Camera pose at u. On portrait screens the shot pulls back (up to the chapter's `pull`, walls permitting), and
 * the subject is nudged off-centre so the overlay text (left on wide screens, bottom on tall ones) never covers it.
 */
export function poseAt(u: number, aspect: number, pos: THREE.Vector3, look: THREE.Vector3) {
  const { i, l, gap } = locate(u);
  const ch = CHAPTERS[i], next = CHAPTERS[i + 1];
  let pull = ch.pull;
  if (gap === null) lerpPose(ch.from, ch.to, l, pos, look);
  else if (next.cut) { if (gap < 0.5) lerpPose(ch.from, ch.to, 1, pos, look); else { lerpPose(next.from, next.to, 0, pos, look); pull = next.pull; } }
  else { lerpPose(ch.to, next.from, ease(gap), pos, look); pull = THREE.MathUtils.lerp(ch.pull, next.pull, gap); }

  const k = THREE.MathUtils.clamp(0.8 / aspect, 1, pull);
  pos.sub(look).multiplyScalar(k).add(look);
  const dist = pos.distanceTo(look);
  fwd.subVectors(look, pos).normalize();
  right.crossVectors(fwd, THREE.Object3D.DEFAULT_UP).normalize();
  up.crossVectors(right, fwd);
  if (aspect >= 1) look.addScaledVector(right, -dist * 0.2);
  else look.addScaledVector(up, -dist * 0.16);
}
