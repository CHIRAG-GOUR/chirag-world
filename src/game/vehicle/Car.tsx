'use client';
// Chirag's car: an original yellow mid-engine wedge modelled in Blender (assets/blender/scripts/build_car.py),
// no manufacturer names or badges. Handling (drive.ts) runs at a fixed 120 Hz and is interpolated for display,
// so it feels identical at any frame rate. The visible car is drawn from that interpolated pose, the same pose
// the chase camera reads this frame: car and camera can never drift apart (no judder). A kinematic collider
// follows it for collisions with the city and the player.
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useGLTF, useKeyboardControls } from '@react-three/drei';
import { RigidBody, CuboidCollider, useRapier, type RapierRigidBody } from '@react-three/rapier';
import type { Collider, KinematicCharacterController } from '@dimforge/rapier3d-compat';
import { runtime } from '../player/runtime';
import { touch } from '../player/touch';
import { useSession } from '../state/stores';
import type { Controls } from '../player/Player';
import { newDrive, step } from './drive';
import { pop } from '../audio/soundscape';

export const CAR_URL = '/models/car.glb';
useGLTF.preload(CAR_URL);

const HALF = { x: 0.95, y: 0.45, z: 2.15 };
const WHEEL_R = 0.335;
const STEP = 1 / 120;
const UP = new THREE.Vector3(0, 1, 0);
// exhaust flame: open cone pointing out of the tailpipe (-Z), additive and untoned so bloom picks it up
const FLAME_GEO = new THREE.ConeGeometry(0.075, 0.5, 10, 1, true).translate(0, 0.25, 0).rotateX(-Math.PI / 2);
const GLOW_GEO = new THREE.IcosahedronGeometry(0.1, 1); // reads from the chase camera, which sees the cone end-on
const CORE_GEO = new THREE.ConeGeometry(0.04, 0.22, 8, 1, true).translate(0, 0.11, 0).rotateX(-Math.PI / 2);
const flameMat = (c: string) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
const FLAME = { outer: flameMat('#ff6a10'), core: flameMat('#6fb7ff') }; // one car, so shared module-level materials
const lerpAngle = (a: number, b: number, t: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

export default function Car() {
  const rb = useRef<RapierRigidBody>(null);
  const col = useRef<Collider | null>(null);
  const visual = useRef<THREE.Group>(null);
  const { scene } = useGLTF(CAR_URL);
  const { world, rapier } = useRapier();
  const [, getKeys] = useKeyboardControls<Controls>();
  const ctrl = useRef<KinematicCharacterController | null>(null);
  // sim state + the previous fixed step (for interpolation) + scratch objects (no per-frame allocation)
  const st = useRef({
    s: newDrive(runtime.car.yaw), acc: 0, spin: 0,
    x: runtime.car.position.x, z: runtime.car.position.z, px: runtime.car.position.x, pz: runtime.car.position.z, pyaw: runtime.car.yaw,
    y: HALF.y + 0.25, dt: 1 / 60, input: { throttle: 0, brake: 0, steer: 0, handbrake: false },
    q: new THREE.Quaternion(), ray: null as null | InstanceType<typeof rapier.Ray>,
    pitch: 0, roll: 0, lastThr: 0, lastGear: 1, pops: 0, nextPop: 0, flame: 0, clock: 0,
  });

  const model = useMemo(() => {
    let brake: THREE.MeshStandardMaterial | null = null, head: THREE.MeshStandardMaterial | null = null;
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      for (const mat of (Array.isArray(m.material) ? m.material : [m.material]) as THREE.MeshStandardMaterial[]) {
        if (mat.name === 'M_Brake') brake = mat;
        if (mat.name === 'M_Head') head = mat;
        if (mat.name === 'M_Paint' || mat.name === 'M_Glass' || mat.name === 'M_Rim') mat.envMapIntensity = 1.4;
        if (mat.name === 'M_Glass') { mat.side = THREE.FrontSide; mat.needsUpdate = true; } // see out of it from the cockpit
      }
    });
    const wheels = ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR'].map(n => scene.getObjectByName(n)!);
    for (const w of wheels) w.rotation.order = 'YXZ'; // spin about the axle, then steer
    const exhausts = ['Exhaust_L0', 'Exhaust_L1', 'Exhaust_R0', 'Exhaust_R1'].map(n => scene.getObjectByName(n)?.position.clone()).filter(Boolean) as THREE.Vector3[];
    return { exhausts, wheels, body: scene.getObjectByName('CarBody')!, brake: brake as THREE.MeshStandardMaterial | null, head: head as THREE.MeshStandardMaterial | null };
  }, [scene]);
  const flames = useRef<THREE.Group>(null);
  const parts = useRef(model);
  useEffect(() => { parts.current = model; }, [model]);

  useEffect(() => {
    const c = world.createCharacterController(0.03);
    c.enableAutostep(0.3, 0.4, true);
    c.enableSnapToGround(0.5);
    c.setMaxSlopeClimbAngle(0.6);
    ctrl.current = c;
    return () => { ctrl.current = null; world.removeCharacterController(c); };
  }, [world]);

  useFrame((_, rawDt) => {
    const body = rb.current, collider = col.current, c = ctrl.current, g = visual.current;
    if (!body || !collider || !c || !g) return;
    const S = st.current, s = S.s, car = runtime.car;
    const session = useSession.getState();
    const active = runtime.driving && session.phase === 'playing' && !session.panel;
    const k = active ? getKeys() : null;
    const td = touch.drive, input = S.input;
    input.throttle = k ? Math.max(k.forward ? 1 : 0, td.throttle, -touch.move.y) : 0;
    input.brake = k ? Math.max(k.back ? 1 : 0, td.brake, touch.move.y) : Math.abs(s.fwd) > 0.1 ? 0.6 : 0; // abandoned: roll to a stop
    input.steer = k ? THREE.MathUtils.clamp((k.left ? 1 : 0) - (k.right ? 1 : 0) + td.steer - touch.move.x, -1, 1) : 0;
    input.handbrake = !!(k && (k.jump || td.handbrake));

    // fixed-rate handling
    // smoothed frame time: measured deltas jitter by a few ms even when frames are presented evenly
    S.dt += (Math.min(rawDt, 0.05) - S.dt) * 0.15;
    S.acc = Math.min(S.acc + (rawDt > 0.05 ? rawDt : S.dt), 0.1);
    while (S.acc >= STEP) {
      S.px = S.x; S.pz = S.z; S.pyaw = s.yaw;
      step(s, input, STEP);
      S.x += s.vx * STEP; S.z += s.vz * STEP;
      S.acc -= STEP;
    }
    const a = S.acc / STEP;
    const tx = S.px + (S.x - S.px) * a, tz = S.pz + (S.z - S.pz) * a, yaw = lerpAngle(S.pyaw, s.yaw, a);

    // collide: move the kinematic collider toward the interpolated pose; whatever the world refuses is
    // fed back into the sim so it never drifts into walls (and hitting things bleeds speed)
    const p = body.translation();
    const wx = tx - p.x, wz = tz - p.z;
    c.computeColliderMovement(collider, { x: wx, y: -0.02, z: wz }, rapier.QueryFilterFlags.EXCLUDE_SENSORS);
    const m = c.computedMovement();
    const nx = p.x + m.x, nz = p.z + m.z;
    const ex = nx - tx, ez = nz - tz;
    if (ex * ex + ez * ez > 1e-6) {
      S.x += ex; S.z += ez; S.px += ex; S.pz += ez;
      const wanted = Math.hypot(wx, wz);
      if (wanted > 0.01 && Math.hypot(m.x, m.z) < wanted * 0.6) { s.vx *= 0.5; s.vz *= 0.5; s.yawRate *= 0.5; }
    }
    // ground guard (same as the player): the tyres always sit on the real road surface
    let ny = p.y + m.y;
    if (!S.ray) S.ray = new rapier.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
    S.ray.origin.x = nx; S.ray.origin.y = ny; S.ray.origin.z = nz;
    const hit = world.castRay(S.ray, HALF.y + 1, true, rapier.QueryFilterFlags.EXCLUDE_SENSORS, undefined, collider, body);
    if (hit) ny = ny - hit.timeOfImpact + HALF.y + 0.02;
    S.y += (ny - S.y) * Math.min(1, 12 * S.dt); // kerbs rise like suspension, not a hop
    S.q.setFromAxisAngle(UP, yaw);
    body.setNextKinematicTranslation({ x: nx, y: ny, z: nz });
    body.setNextKinematicRotation(S.q);

    // the drawn car and everything that follows it (camera, shadows, map, audio) use this exact pose
    g.position.set(nx, S.y - HALF.y, nz);
    g.quaternion.copy(S.q);
    car.position.set(nx, S.y - HALF.y, nz);
    car.yaw = yaw; car.speed = s.fwd; car.steer = s.steer;
    car.rpm = s.rpm; car.gear = s.gear; car.throttle = input.throttle; car.brake = input.brake; car.handbrake = input.handbrake;
    car.slip = Math.abs(s.lat) + (input.brake > 0.6 && Math.abs(s.fwd) > 12 && s.gear > 0 ? 2 : 0);

    // wheels, weight transfer, lights
    const model = parts.current;
    S.spin += (s.fwd / WHEEL_R) * rawDt;
    for (let i = 0; i < 4; i++) { const w = model.wheels[i]; w.rotation.x = S.spin; if (i < 2) w.rotation.y = s.steer; }
    // body pitch/roll eased like dampers: raw accelerations step at gear shifts and would make the body twitch
    const ease = Math.min(1, 5 * S.dt);
    S.pitch += (THREE.MathUtils.clamp(-s.longAcc * 0.003, -0.025, 0.025) - S.pitch) * ease; // nose dips braking, squats accelerating
    S.roll += (THREE.MathUtils.clamp(s.latAcc * 0.003, -0.035, 0.035) - S.roll) * ease; // leans to the outside of the turn
    model.body.rotation.x = S.pitch;
    model.body.rotation.z = S.roll;

    // exhaust pops: a burst of crackles on lift-off from high revs, a single bang on a full-throttle upshift
    S.clock += rawDt;
    if (runtime.driving) {
      if (S.lastThr > 0.5 && input.throttle < 0.1 && s.rpm > 4500) { S.pops = 3 + Math.floor(Math.random() * 4); S.nextPop = S.clock + 0.04; }
      if (s.gear > S.lastGear && S.lastGear > 0 && input.throttle > 0.5) { S.pops = Math.max(S.pops, 1 + (Math.random() < 0.5 ? 1 : 0)); S.nextPop = S.clock; }
    } else S.pops = 0;
    S.lastThr = input.throttle; S.lastGear = s.gear;
    const fl = flames.current;
    if (S.pops > 0 && S.clock >= S.nextPop && fl) {
      S.pops--; S.nextPop = S.clock + 0.06 + Math.random() * 0.17;
      S.flame = 1; pop(0.6 + Math.random() * 0.5);
      for (const f of fl.children) { f.visible = Math.random() < 0.75; f.scale.set(0.8 + Math.random() * 0.5, 0.8 + Math.random() * 0.5, 0.6 + Math.random() * 0.9); }
    }
    S.flame = Math.max(0, S.flame - rawDt / 0.09);
    if (fl) { fl.visible = S.flame > 0; FLAME.outer.opacity = S.flame; FLAME.core.opacity = S.flame * 0.9; }
    const braking = (s.gear > 0 ? input.brake : input.throttle) > 0.05 || input.handbrake;
    if (model.brake) model.brake.emissiveIntensity = braking ? 6 : 1.2;
    if (model.head) model.head.emissiveIntensity = runtime.driving ? 2.5 : 0.6;

    runtime.carNear = !runtime.driving && Math.hypot(runtime.position.x - nx, runtime.position.z - nz) < 3.6;
  });

  return (
    <>
      <RigidBody ref={rb} type="kinematicPosition" colliders={false} position={[runtime.car.position.x, HALF.y + 0.25, runtime.car.position.z]} rotation={[0, runtime.car.yaw, 0]}>
        <CuboidCollider ref={(c) => { col.current = (c as unknown as Collider) ?? null; }} args={[HALF.x, HALF.y, HALF.z]} />
      </RigidBody>
      <group ref={visual} position={[runtime.car.position.x, 0.25, runtime.car.position.z]} rotation={[0, runtime.car.yaw, 0]}>
        <primitive object={scene} />
        <group ref={flames} visible={false}>
          {model.exhausts.map((p, i) => (
            <group key={i} position={p}>
              <mesh geometry={FLAME_GEO} material={FLAME.outer} />
              <mesh geometry={CORE_GEO} material={FLAME.core} />
              <mesh geometry={GLOW_GEO} material={FLAME.outer} position={[0, 0, -0.06]} />
            </group>
          ))}
        </group>
      </group>
    </>
  );
}
