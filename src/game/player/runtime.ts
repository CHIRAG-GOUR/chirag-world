// Mutable per-frame player/camera/car state shared between systems without React re-renders.
import * as THREE from 'three';
import CLIPS from './chiragClips.json';

export type AnimState = 'idle' | 'walk' | 'jog' | 'run' | 'sprint' | 'start' | 'stop' | 'turn' | 'jump' | 'fall' | 'land' | 'sit';

/** Gait speeds (m/s): every gait plays at its natural cadence at exactly this ground speed. */
const MOCAP_GAIT = { walk: CLIPS.walk.speed, jog: CLIPS.jog.speed, run: CLIPS.run.speed, sprint: CLIPS.sprint.speed }; // source mocap root travel
// AutoWalker method: planted ball-of-foot drift on Chirag's own rig (assets/blender/scripts/autowalker_speeds.py)
const FOOT_GAIT = { walk: 1.046, jog: 2.561, run: 5.845, sprint: 8.831 };
export const GAIT = { ...FOOT_GAIT };
/** Trial switch (Settings → AutoWalker gait); swaps the speeds in place so every reader sees them next frame. */
export const setGait = (autoWalker: boolean) => Object.assign(GAIT, autoWalker ? FOOT_GAIT : MOCAP_GAIT);

/** Full handlebar lock (rad); the rider's baked ride_l / ride_r poses grip the bars at ± this (anims.py RIDE_LOCK). */
export const BAR_LOCK = 0.5;

export const HOME = {
  chair: new THREE.Vector3(30, 0, 90.6), // seated at the desk, facing the south wall (+Z)
  standUp: new THREE.Vector3(30, 1.3, 88.6),
  stood: new THREE.Vector3(30, 0, 90.3), // where he ends up after pushing back from the desk
  door: new THREE.Vector3(30.1, 0, 80),
  carSpot: new THREE.Vector3(22, 0, 63.4),
  bikeSpot: new THREE.Vector3(27.4, 0, 64.2), // parked on its side stand by the garden gate
  bean: new THREE.Vector3(33.7, 0, 90), // bean bag in front of the game TV, facing +X
  beanStand: new THREE.Vector3(32.8, 1.3, 89.2),
};

export const runtime = {
  position: HOME.chair.clone(), // feet position
  velocity: new THREE.Vector3(),
  facing: 0, // character yaw (0 = facing +Z)
  grounded: true,
  anim: 'sit' as AnimState,
  speed: 0, // horizontal ground speed, m/s
  accel: 0, // d(speed)/dt (start / stop lean)
  vy: 0, // vertical velocity (jump / fall blending)
  turnRate: 0, // facing angular velocity, rad/s (lean + turn-in-place clips)
  turningInPlace: 0, // -1 / +1 while pivoting on the spot, 0 otherwise
  walkMode: false, // CapsLock on: run by default (Shift then walks)
  seated: true, // the day starts at the desk
  standT: -1, // >= 0 while getting up from the desk chair (seconds into the stand-up clip)
  gaming: false, // sitting on the bean bag, playing on the TV
  hands: [] as THREE.Object3D[], // [left, right] hand bones of the character (props can follow them)
  cameraYaw: Math.PI * 0.82, // behind-left of the chair, looking at the desk
  cameraPitch: 0.28,
  cameraDistance: 3.4,
  teleport: null as THREE.Vector3 | null, // set by fast travel; Player consumes it
  inputEnabled: true,
  intro: { target: 0, p: 0 }, // scroll-driven intro: target from the scroller, p = smoothed (introPath units)
  viewer: null as THREE.Vector3 | null, // during the intro: what the camera looks at (drives district mounting, videos, shadows)
  // vehicles: `driving` = on board either one, `vehicle` = which one
  driving: false,
  vehicle: 'car' as 'car' | 'bike',
  carNear: false,
  bikeNear: false,
  rider: null as THREE.Object3D | null, // Chirag's drawn body: the bike seats it on the saddle while riding
  bike: {
    position: HOME.bikeSpot.clone(), yaw: Math.PI / 2, speed: 0, steer: 0, lean: 0, bar: 0, // bar: drawn handlebar angle (rad, left +)
    rpm: 1000, gear: 1, throttle: 0, brake: 0, handbrake: false, slip: 0,
  },
  car: {
    position: HOME.carSpot.clone(), yaw: Math.PI / 2, speed: 0, steer: 0,
    rpm: 900, gear: 1, // gear: -1 reverse, 1..6 forward
    throttle: 0, brake: 0, handbrake: false, slip: 0, // 0..1 pedal inputs; slip = tyre slide (m/s) for screech
  },
};

export const SPAWN = HOME.standUp.clone();
/** The vehicle being driven or ridden (camera, HUD, speedo and engine sound follow it). */
export const ride = () => (runtime.vehicle === 'bike' ? runtime.bike : runtime.car);
export const STAND_RATE = 0.8; // the stand-up clip plays a touch slower than authored: an unhurried get-up

// Development-only test handle (stripped from production builds): lets automated checks place the player
// and the camera precisely, e.g. window.__chiragRuntime.teleport = new THREE.Vector3(...).
if (typeof window !== 'undefined' && process.env.NODE_ENV !== 'production') {
  (window as unknown as { __chiragRuntime: typeof runtime; __THREE: typeof THREE }).__chiragRuntime = runtime;
  (window as unknown as { __THREE: typeof THREE }).__THREE = THREE;
}
