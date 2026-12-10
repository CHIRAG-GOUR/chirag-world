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

export const CAR_URL = '/models/car.glb';
useGLTF.preload(CAR_URL);

const HALF = { x: 0.95, y: 0.45, z: 2.15 };
const WHEEL_R = 0.335;
const STEP = 1 / 120;
const UP = new THREE.Vector3(0, 1, 0);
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
    y: HALF.y + 0.25, input: { throttle: 0, brake: 0, steer: 0, handbrake: false },
    q: new THREE.Quaternion(), ray: null as null | InstanceType<typeof rapier.Ray>,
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
      }
    });
    const wheels = ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR'].map(n => scene.getObjectByName(n)!);
    for (const w of wheels) w.rotation.order = 'YXZ'; // spin about the axle, then steer
    return { wheels, body: scene.getObjectByName('CarBody')!, brake: brake as THREE.MeshStandardMaterial | null, head: head as THREE.MeshStandardMaterial | null };
  }, [scene]);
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
    S.acc = Math.min(S.acc + Math.min(rawDt, 0.1), 0.1);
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
    S.y += (ny - S.y) * Math.min(1, 30 * rawDt); // soften kerb steps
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
    model.body.rotation.x = THREE.MathUtils.clamp(-s.longAcc * 0.0035, -0.03, 0.03); // nose dips braking, squats accelerating
    model.body.rotation.z = THREE.MathUtils.clamp(s.latAcc * 0.0035, -0.04, 0.04); // leans to the outside of the turn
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
      </group>
    </>
  );
}
