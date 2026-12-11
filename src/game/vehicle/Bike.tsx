'use client';
// Chirag's motorcycle: an original retro roadster (parallel twin, wire wheels, peashooter pipes) in orange
// with a light-blue tank top. Built from primitives here, no manufacturer names or badges. Handling is
// bikeDrive.ts at a fixed 120 Hz, interpolated for display like the car; a kinematic collider follows it, and
// while he rides, Chirag's own body is seated on the saddle and leans with the bike.
import { useEffect, useMemo, useRef, type ReactNode, type Ref } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { RoundedBox, useKeyboardControls } from '@react-three/drei';
import { RigidBody, CuboidCollider, useRapier, type RapierRigidBody } from '@react-three/rapier';
import type { Collider, KinematicCharacterController } from '@dimforge/rapier3d-compat';
import { runtime } from '../player/runtime';
import { touch } from '../player/touch';
import { useSession } from '../state/stores';
import type { Controls } from '../player/Player';
import { newBike, step } from './bikeDrive';
import { pop } from '../audio/soundscape';

const HALF = { x: 0.32, y: 0.55, z: 1.05 };
const R = 0.33, FRONT = 0.73, REAR = -0.72; // wheel radius and axle positions (m, along the bike)
const HEAD = new THREE.Vector3(0, 1.0, 0.5); // steering head
const RAKE = Math.atan2(HEAD.z - FRONT, HEAD.y - R); // fork leans back from the axle up to the head
const FORK = Math.hypot(HEAD.z - FRONT, HEAD.y - R);
export const SEAT = { y: -0.02, z: -0.24 }; // rider root offset so his hips sit on the saddle
const STEP = 1 / 120;
const UP = new THREE.Vector3(0, 1, 0), FWD = new THREE.Vector3(0, 0, 1), SIDE = new THREE.Vector3(1, 0, 0);
const PARK_LEAN = 0.16; // resting on the side stand (left)
const lerpAngle = (a: number, b: number, t: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

// one bike: shared module-level materials
const M = {
  orange: new THREE.MeshPhysicalMaterial({ color: '#ec6b12', roughness: 0.28, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08 }),
  blue: new THREE.MeshPhysicalMaterial({ color: '#c4e4ee', roughness: 0.28, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.08 }),
  black: new THREE.MeshStandardMaterial({ color: '#141416', roughness: 0.45, metalness: 0.4 }),
  satin: new THREE.MeshStandardMaterial({ color: '#232428', roughness: 0.6, metalness: 0.5 }),
  chrome: new THREE.MeshStandardMaterial({ color: '#f1f2f4', roughness: 0.08, metalness: 1, envMapIntensity: 1.6 }),
  alu: new THREE.MeshStandardMaterial({ color: '#b9bcc1', roughness: 0.35, metalness: 0.85 }),
  rubber: new THREE.MeshStandardMaterial({ color: '#121212', roughness: 0.92 }),
  seat: new THREE.MeshStandardMaterial({ color: '#1b1a19', roughness: 0.75 }),
  lamp: new THREE.MeshStandardMaterial({ color: '#fff7e6', emissive: '#fff1cc', emissiveIntensity: 0.6, roughness: 0.1 }),
  tail: new THREE.MeshStandardMaterial({ color: '#7a0b0b', emissive: '#ff1a1a', emissiveIntensity: 0.6 }),
  flame: new THREE.MeshBasicMaterial({ color: '#ff6a10', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }),
};
const FLAME_GEO = new THREE.ConeGeometry(0.05, 0.35, 10, 1, true).translate(0, 0.175, 0).rotateX(-Math.PI / 2);

/** A cylinder from a to b. */
function Tube({ a, b, r, m }: { a: [number, number, number]; b: [number, number, number]; r: number; m: THREE.Material }) {
  const { pos, q, len } = useMemo(() => {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), d = vb.clone().sub(va);
    return { pos: va.add(vb).multiplyScalar(0.5), len: d.length(), q: new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()) };
  }, [a, b]);
  return <mesh position={pos} quaternion={q} material={m} castShadow><cylinderGeometry args={[r, r, len, 10]} /></mesh>;
}
/** Polyline of tubes (frame rails, exhaust headers). */
const Pipe = ({ pts, r, m }: { pts: [number, number, number][]; r: number; m: THREE.Material }) => <>{pts.slice(1).map((p, i) => <Tube key={i} a={pts[i]} b={p} r={r} m={m} />)}</>;
const mirrorX = (pts: [number, number, number][]): [number, number, number][] => pts.map(([x, y, z]) => [-x, y, z]);

/** Arc of a mudguard round a wheel axle (axis along x): angle 0 = forward, π/2 = up. */
function Guard({ r, w, from, to, m }: { r: number; w: number; from: number; to: number; m: THREE.Material }) {
  // cylinder theta 0 points along +z, theta π/2 along +x; after rotating the axis onto x, +x becomes +y
  return <mesh rotation-z={Math.PI / 2} material={m} castShadow><cylinderGeometry args={[r, r, w, 28, 1, true, from, to - from]} /></mesh>;
}

/** Wire-spoked wheel (axle along x). */
function Wheel({ disc }: { disc?: boolean }) {
  const spokes = useMemo(() => Array.from({ length: 32 }, (_, i) => {
    const a = (i / 32) * Math.PI * 2, sx = i % 2 ? 1 : -1;
    return { a: [sx * 0.045, Math.sin(a) * 0.045, Math.cos(a) * 0.045] as [number, number, number], b: [sx * 0.008, Math.sin(a + sx * 0.45) * 0.232, Math.cos(a + sx * 0.45) * 0.232] as [number, number, number] };
  }), []);
  return (
    <group>
      <mesh rotation-y={Math.PI / 2} material={M.rubber} castShadow><torusGeometry args={[0.272, 0.058, 14, 40]} /></mesh>
      <mesh rotation-y={Math.PI / 2} material={M.chrome}><torusGeometry args={[0.236, 0.014, 8, 40]} /></mesh>
      <mesh rotation-z={Math.PI / 2} material={M.alu}><cylinderGeometry args={[0.055, 0.055, 0.12, 16]} /></mesh>
      {spokes.map((s, i) => <Tube key={i} a={s.a} b={s.b} r={0.0028} m={M.chrome} />)}
      {disc ? <mesh position={[0.075, 0, 0]} rotation-z={Math.PI / 2} material={M.alu}><cylinderGeometry args={[0.15, 0.15, 0.006, 28]} /></mesh> : null}
    </group>
  );
}

function Gauge({ x }: { x: number }) {
  return (
    <group position={[x, 0.13, 0.02]} rotation-x={-0.9}>
      <mesh material={M.chrome}><cylinderGeometry args={[0.042, 0.04, 0.05, 20]} /></mesh>
      <mesh position={[0, 0.026, 0]} rotation-x={-Math.PI / 2}><circleGeometry args={[0.036, 20]} /><meshStandardMaterial color="#f4f1e8" emissive="#fff4d8" emissiveIntensity={0.25} /></mesh>
    </group>
  );
}

/** Everything that turns with the handlebar, in the fork's frame (origin at the steering head, y up the fork). */
function Steering({ bars, front }: { bars: Ref<THREE.Group>; front: Ref<THREE.Group> }) {
  const tilt = -RAKE; // undo the rake for parts that sit level in the world
  return (
    <group position={HEAD.toArray()} rotation-x={RAKE}>
      <group ref={bars}>
        {[-1, 1].map(s => (
          <group key={s}>
            <Tube a={[s * 0.1, -0.02, 0]} b={[s * 0.1, -0.36, 0]} r={0.022} m={M.chrome} />
            <Tube a={[s * 0.1, -0.36, 0]} b={[s * 0.1, -FORK + 0.06, 0]} r={0.034} m={M.rubber} />{/* fork gaiters */}
            <Tube a={[s * 0.1, -FORK + 0.06, 0]} b={[s * 0.1, -FORK, 0]} r={0.026} m={M.alu} />
          </group>
        ))}
        <mesh position={[0, 0.0, 0]} material={M.alu}><boxGeometry args={[0.28, 0.035, 0.08]} /></mesh>
        <mesh position={[0, -0.14, 0]} material={M.alu}><boxGeometry args={[0.28, 0.035, 0.08]} /></mesh>
        {/* bars sweep back to the rider; grips, levers, mirrors, twin clocks */}
        <Pipe pts={[[-0.36, 0.11, -0.13], [-0.14, 0.07, -0.03], [0.14, 0.07, -0.03], [0.36, 0.11, -0.13]]} r={0.012} m={M.chrome} />
        {[-1, 1].map(s => (
          <group key={s}>
            <Tube a={[s * 0.3, 0.1, -0.105]} b={[s * 0.4, 0.115, -0.15]} r={0.019} m={M.rubber} />
            <Tube a={[s * 0.26, 0.105, -0.07]} b={[s * 0.36, 0.1, -0.03]} r={0.006} m={M.alu} />
            <Tube a={[s * 0.26, 0.09, -0.08]} b={[s * 0.31, 0.32, -0.08]} r={0.006} m={M.black} />
            <mesh position={[s * 0.315, 0.34, -0.08]} rotation-x={Math.PI / 2} material={M.chrome}><cylinderGeometry args={[0.045, 0.045, 0.015, 20]} /></mesh>
          </group>
        ))}
        <Gauge x={-0.065} /><Gauge x={0.065} />
        {/* round headlamp in a chrome bucket, on black ears */}
        <group position={[0, -0.09, 0.2]} rotation-x={tilt}>
          <mesh scale={[1, 1, 0.85]} material={M.chrome} castShadow><sphereGeometry args={[0.095, 24, 16]} /></mesh>
          <mesh position={[0, 0, 0.068]} material={M.lamp}><circleGeometry args={[0.083, 28]} /></mesh>
          <mesh position={[0, 0, 0.066]} material={M.chrome}><torusGeometry args={[0.085, 0.01, 8, 28]} /></mesh>
          {[-1, 1].map(s => <Tube key={s} a={[s * 0.095, 0, 0]} b={[s * 0.11, 0.06, -0.12]} r={0.012} m={M.black} />)}
        </group>
        <group position={[0, -FORK, 0]}>
          <group ref={front}><Wheel disc /></group>
          <group rotation-x={tilt}><Guard r={0.36} w={0.14} from={-0.35} to={1.9} m={M.black} /></group>
        </group>
      </group>
    </group>
  );
}

function BikeModel({ rear, stand, front, bars, tailLamp }: {
  rear: Ref<THREE.Group>; front: Ref<THREE.Group>; bars: Ref<THREE.Group>; stand: Ref<THREE.Group>; tailLamp?: ReactNode;
}) {
  const header: [number, number, number][] = [[0.09, 0.62, 0.33], [0.13, 0.42, 0.45], [0.16, 0.25, 0.3], [0.18, 0.25, -0.05]];
  const muffler: [number, number, number][] = [[0.18, 0.25, -0.05], [0.2, 0.36, -0.85]];
  return (
    <group>
      {/* tank: orange, light-blue top, black knee pads, chrome filler */}
      <mesh position={[0, 0.98, 0.18]} scale={[0.165, 0.115, 0.31]} material={M.orange} castShadow><sphereGeometry args={[1, 32, 20]} /></mesh>
      <mesh position={[0, 0.985, 0.18]} scale={[0.167, 0.116, 0.312]} material={M.blue}><sphereGeometry args={[1, 32, 12, 0, Math.PI * 2, 0, 0.95]} /></mesh>
      {[-1, 1].map(s => <mesh key={s} position={[s * 0.15, 0.95, 0.05]} scale={[0.025, 0.055, 0.085]} material={M.rubber}><sphereGeometry args={[1, 16, 10]} /></mesh>)}
      {[-1, 1].map(s => <mesh key={s} position={[s * 0.152, 0.99, 0.27]} scale={[0.012, 0.022, 0.06]} material={M.chrome}><sphereGeometry args={[1, 12, 8]} /></mesh>)}
      <mesh position={[0, 1.09, 0.24]} material={M.chrome}><cylinderGeometry args={[0.035, 0.035, 0.02, 18]} /></mesh>
      {/* bench seat with a chrome grab rail */}
      <RoundedBox args={[0.27, 0.09, 0.62]} radius={0.04} smoothness={4} position={[0, 0.87, -0.34]} material={M.seat} castShadow />
      <Pipe pts={[[0.13, 0.86, -0.45], [0.13, 0.88, -0.72], [0, 0.89, -0.78], [-0.13, 0.88, -0.72], [-0.13, 0.86, -0.45]]} r={0.012} m={M.chrome} />
      {/* frame */}
      {[1, -1].map(s => <Pipe key={s} pts={[[s * 0.05, 0.93, 0.46], [s * 0.07, 0.3, 0.33], [s * 0.07, 0.2, -0.1], [s * 0.08, 0.45, -0.2], [s * 0.1, 0.8, -0.28], [s * 0.1, 0.81, -0.82]]} r={0.02} m={M.black} />)}
      <Tube a={[0, 0.97, 0.46]} b={[0, 0.88, -0.2]} r={0.025} m={M.black} />
      {/* parallel twin: crankcase, finned barrels leaning forward, head, throttle bodies, chrome covers */}
      <RoundedBox args={[0.36, 0.24, 0.44]} radius={0.05} position={[0, 0.37, 0.06]} material={M.satin} castShadow />
      <group position={[0, 0.58, 0.19]} rotation-x={0.22}>
        <mesh material={M.satin}><boxGeometry args={[0.28, 0.2, 0.15]} /></mesh>
        {Array.from({ length: 7 }, (_, i) => <mesh key={i} position={[0, -0.09 + i * 0.03, 0]} material={M.alu}><boxGeometry args={[0.31, 0.008, 0.18]} /></mesh>)}
        <mesh position={[0, 0.13, 0]} material={M.alu} castShadow><boxGeometry args={[0.32, 0.07, 0.19]} /></mesh>
      </group>
      {[-1, 1].map(s => <Tube key={s} a={[s * 0.08, 0.66, 0.1]} b={[s * 0.1, 0.62, -0.06]} r={0.032} m={M.alu} />)}
      <mesh position={[-0.185, 0.38, 0.02]} rotation-z={Math.PI / 2} material={M.chrome}><cylinderGeometry args={[0.11, 0.11, 0.02, 28]} /></mesh>
      <mesh position={[0.185, 0.4, 0.14]} rotation-z={Math.PI / 2} material={M.chrome}><cylinderGeometry args={[0.085, 0.085, 0.02, 24]} /></mesh>
      {/* twin chrome headers into peashooter mufflers */}
      <Pipe pts={header} r={0.024} m={M.chrome} /><Pipe pts={mirrorX(header)} r={0.024} m={M.chrome} />
      <Pipe pts={muffler} r={0.045} m={M.chrome} /><Pipe pts={mirrorX(muffler)} r={0.045} m={M.chrome} />
      {/* swingarm, twin shocks, side panels, chain guard, pegs */}
      {[-1, 1].map(s => (
        <group key={s}>
          <Tube a={[s * 0.09, 0.42, -0.18]} b={[s * 0.09, R, REAR]} r={0.022} m={M.black} />
          <Tube a={[s * 0.11, 0.38, -0.64]} b={[s * 0.11, 0.8, -0.52]} r={0.028} m={M.chrome} />
          <Tube a={[s * 0.11, 0.6, -0.59]} b={[s * 0.11, 0.8, -0.52]} r={0.036} m={M.black} />
          <mesh position={[s * 0.12, 0.68, -0.2]} scale={[0.02, 0.09, 0.12]} material={M.black}><sphereGeometry args={[1, 14, 10]} /></mesh>
          <Tube a={[s * 0.12, 0.38, -0.13]} b={[s * 0.24, 0.38, -0.13]} r={0.014} m={M.alu} />
        </group>
      ))}
      <mesh position={[0.12, 0.39, -0.36]} material={M.black}><boxGeometry args={[0.02, 0.05, 0.6]} /></mesh>
      {/* rear guard, tail lamp, blank plate */}
      <group position={[0, R, REAR]}>
        <group ref={rear}><Wheel /></group>
        <Guard r={0.37} w={0.16} from={0.5} to={3.5} m={M.black} />
      </group>
      <mesh position={[0, 0.75, -1.02]} rotation-x={-0.25} material={M.tail}><boxGeometry args={[0.1, 0.05, 0.05]} /></mesh>
      <mesh position={[0, 0.63, -1.05]} rotation-x={-0.15}><boxGeometry args={[0.2, 0.13, 0.01]} /><meshStandardMaterial color="#e9e7e1" roughness={0.6} /></mesh>
      {tailLamp}
      {/* side stand (down while parked) */}
      <group ref={stand} position={[0.14, 0.36, -0.12]}>
        <Tube a={[0, 0, 0]} b={[0.2, -0.36, 0.06]} r={0.014} m={M.black} />
      </group>
      <Steering bars={bars} front={front} />
    </group>
  );
}

export default function Bike() {
  const rb = useRef<RapierRigidBody>(null);
  const col = useRef<Collider | null>(null);
  const visual = useRef<THREE.Group>(null);
  const front = useRef<THREE.Group>(null), rear = useRef<THREE.Group>(null), bars = useRef<THREE.Group>(null);
  const stand = useRef<THREE.Group>(null), flames = useRef<THREE.Group>(null);
  const { world, rapier } = useRapier();
  const [, getKeys] = useKeyboardControls<Controls>();
  const ctrl = useRef<KinematicCharacterController | null>(null);
  const b0 = runtime.bike;
  const st = useRef({
    s: newBike(b0.yaw), acc: 0, spin: 0, dt: 1 / 60,
    x: b0.position.x, z: b0.position.z, px: b0.position.x, pz: b0.position.z, pyaw: b0.yaw, y: HALF.y + 0.25,
    input: { throttle: 0, brake: 0, steer: 0, rear: false },
    q: new THREE.Quaternion(), qr: new THREE.Quaternion(), qp: new THREE.Quaternion(), off: new THREE.Vector3(),
    ray: null as null | InstanceType<typeof rapier.Ray>,
    lean: PARK_LEAN, pitch: 0, lastThr: 0, pops: 0, nextPop: 0, flame: 0, clock: 0,
  });

  useEffect(() => {
    const c = world.createCharacterController(0.03);
    c.enableAutostep(0.3, 0.3, true);
    c.enableSnapToGround(0.5);
    c.setMaxSlopeClimbAngle(0.6);
    ctrl.current = c;
    return () => { ctrl.current = null; world.removeCharacterController(c); };
  }, [world]);

  useFrame((_, rawDt) => {
    const body = rb.current, collider = col.current, c = ctrl.current, g = visual.current;
    if (!body || !collider || !c || !g) return;
    const S = st.current, s = S.s, bike = runtime.bike;
    const riding = runtime.driving && runtime.vehicle === 'bike';
    const session = useSession.getState();
    const k = riding && session.phase === 'playing' && !session.panel ? getKeys() : null;
    const td = touch.drive, input = S.input;
    input.throttle = k ? Math.max(k.forward ? 1 : 0, td.throttle, -touch.move.y) : 0;
    input.brake = k ? Math.max(k.back ? 1 : 0, td.brake, touch.move.y) : s.fwd > 0.1 ? 0.6 : 0;
    input.steer = k ? THREE.MathUtils.clamp((k.left ? 1 : 0) - (k.right ? 1 : 0) + td.steer - touch.move.x, -1, 1) : 0;
    input.rear = !!(k && (k.jump || td.handbrake));

    S.dt += (Math.min(rawDt, 0.05) - S.dt) * 0.15;
    S.acc = Math.min(S.acc + (rawDt > 0.05 ? rawDt : S.dt), 0.1);
    while (S.acc >= STEP) {
      S.px = S.x; S.pz = S.z; S.pyaw = s.yaw;
      step(s, input, STEP);
      S.x += Math.sin(s.yaw) * s.fwd * STEP; S.z += Math.cos(s.yaw) * s.fwd * STEP;
      S.acc -= STEP;
    }
    const a = S.acc / STEP;
    const tx = S.px + (S.x - S.px) * a, tz = S.pz + (S.z - S.pz) * a, yaw = lerpAngle(S.pyaw, s.yaw, a);

    // collide (same scheme as the car): whatever the world refuses is fed back into the sim
    const p = body.translation();
    const wx = tx - p.x, wz = tz - p.z;
    c.computeColliderMovement(collider, { x: wx, y: -0.02, z: wz }, rapier.QueryFilterFlags.EXCLUDE_SENSORS);
    const m = c.computedMovement();
    const nx = p.x + m.x, nz = p.z + m.z;
    const ex = nx - tx, ez = nz - tz;
    if (ex * ex + ez * ez > 1e-6) {
      S.x += ex; S.z += ez; S.px += ex; S.pz += ez;
      const wanted = Math.hypot(wx, wz);
      if (wanted > 0.01 && Math.hypot(m.x, m.z) < wanted * 0.6) { s.fwd *= 0.4; s.yawRate *= 0.5; }
    }
    let ny = p.y + m.y;
    if (!S.ray) S.ray = new rapier.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
    S.ray.origin.x = nx; S.ray.origin.y = ny; S.ray.origin.z = nz;
    const hit = world.castRay(S.ray, HALF.y + 1, true, rapier.QueryFilterFlags.EXCLUDE_SENSORS, undefined, collider, body);
    if (hit) ny = ny - hit.timeOfImpact + HALF.y + 0.02;
    S.y += (ny - S.y) * Math.min(1, 12 * S.dt);
    S.q.setFromAxisAngle(UP, yaw);
    body.setNextKinematicTranslation({ x: nx, y: ny, z: nz });
    body.setNextKinematicRotation(S.q);

    // drawn pose: lean (from the model, or the side stand / a foot down when stopped) and a little brake dive
    const v = Math.abs(s.fwd);
    const restLean = riding ? 0.05 : PARK_LEAN; // stopped with his left foot down, or resting on the stand
    const leanWant = v < 1.2 ? restLean + (s.lean - restLean) * (v / 1.2) : s.lean;
    S.lean += (leanWant - S.lean) * Math.min(1, 6 * S.dt);
    S.pitch += (THREE.MathUtils.clamp(-s.longAcc * 0.004, -0.03, 0.02) - S.pitch) * Math.min(1, 5 * S.dt);
    S.qr.setFromAxisAngle(FWD, -S.lean); // lean left = top towards +x
    S.qp.setFromAxisAngle(SIDE, S.pitch);
    g.position.set(nx, S.y - HALF.y, nz);
    g.quaternion.copy(S.q).multiply(S.qr).multiply(S.qp);
    bike.position.set(nx, S.y - HALF.y, nz);
    bike.yaw = yaw; bike.speed = s.fwd; bike.steer = s.steer; bike.lean = S.lean;
    bike.rpm = s.rpm; bike.gear = s.gear; bike.throttle = input.throttle; bike.brake = input.brake; bike.handbrake = input.rear; bike.slip = 0;

    // rider on the saddle, leaning with the bike
    const rider = runtime.rider;
    if (riding && rider) {
      rider.position.copy(g.position).add(S.off.set(0, SEAT.y, SEAT.z).applyQuaternion(g.quaternion));
      rider.quaternion.copy(g.quaternion);
    }

    // wheels, bars, stand, lamps
    S.spin += (s.fwd / R) * rawDt;
    if (front.current) front.current.rotation.x = S.spin;
    if (rear.current) rear.current.rotation.x = S.spin;
    if (bars.current) bars.current.rotation.y = s.steer * (0.45 / (1 + v * 0.25)); // big bar angles only at walking pace
    if (stand.current) stand.current.visible = !riding && v < 0.2;
    M.lamp.emissiveIntensity = riding ? 3 : 0.6;
    M.tail.emissiveIntensity = riding ? (input.brake > 0.05 || input.rear ? 5 : 1.6) : 0.4;

    // twin pipes crackle on a closed throttle from high revs
    S.clock += rawDt;
    if (riding && S.lastThr > 0.5 && input.throttle < 0.1 && s.rpm > 4200) { S.pops = 2 + Math.floor(Math.random() * 4); S.nextPop = S.clock + 0.05; }
    if (!riding) S.pops = 0;
    S.lastThr = input.throttle;
    if (S.pops > 0 && S.clock >= S.nextPop) {
      S.pops--; S.nextPop = S.clock + 0.07 + Math.random() * 0.15;
      S.flame = 1; pop(0.4 + Math.random() * 0.4);
    }
    S.flame = Math.max(0, S.flame - rawDt / 0.08);
    if (flames.current) { flames.current.visible = S.flame > 0; M.flame.opacity = S.flame; }

    runtime.bikeNear = !runtime.driving && Math.hypot(runtime.position.x - nx, runtime.position.z - nz) < 2.6;
  });

  return (
    <>
      <RigidBody ref={rb} type="kinematicPosition" colliders={false} position={[b0.position.x, HALF.y + 0.25, b0.position.z]} rotation={[0, b0.yaw, 0]}>
        <CuboidCollider ref={(c) => { col.current = (c as unknown as Collider) ?? null; }} args={[HALF.x, HALF.y, HALF.z]} />
      </RigidBody>
      <group ref={visual} position={[b0.position.x, 0.25, b0.position.z]} rotation={[0, b0.yaw, 0]}>
        <BikeModel front={front} rear={rear} bars={bars} stand={stand}
          tailLamp={<group ref={flames} visible={false}>{[-1, 1].map(s => <mesh key={s} geometry={FLAME_GEO} material={M.flame} position={[s * 0.2, 0.36, -0.86]} />)}</group>} />
      </group>
    </>
  );
}
