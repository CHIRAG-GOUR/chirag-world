'use client';
// Chirag's car: an original yellow mid-engine wedge modelled in Blender (assets/blender/scripts/build_car.py),
// no manufacturer names or badges. Kinematic body + Rapier character controller for solid collisions;
// handling lives in drive.ts.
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
const UP = new THREE.Vector3(0, 1, 0);

export default function Car() {
  const rb = useRef<RapierRigidBody>(null);
  const col = useRef<Collider | null>(null);
  const { scene } = useGLTF(CAR_URL);
  const { world, rapier } = useRapier();
  const [, getKeys] = useKeyboardControls<Controls>();
  const ctrl = useRef<KinematicCharacterController | null>(null);
  const sim = useRef(newDrive(runtime.car.yaw));
  const spin = useRef(0);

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
    const body = rb.current, collider = col.current, c = ctrl.current;
    if (!body || !collider || !c) return;
    const dt = Math.min(rawDt, 1 / 30);
    const s = sim.current, car = runtime.car;
    const session = useSession.getState();
    const active = runtime.driving && session.phase === 'playing' && !session.panel;
    const k = active ? getKeys() : null;
    const td = touch.drive;
    const input = {
      throttle: k ? Math.max(k.forward ? 1 : 0, td.throttle, -touch.move.y) : 0,
      brake: k ? Math.max(k.back ? 1 : 0, td.brake, touch.move.y) : 0,
      steer: k ? THREE.MathUtils.clamp((k.left ? 1 : 0) - (k.right ? 1 : 0) + td.steer - touch.move.x, -1, 1) : 0,
      handbrake: !!(k && (k.jump || td.handbrake)),
    };
    if (!active && Math.abs(s.fwd) > 0.1) input.brake = 0.6; // parked or abandoned: roll to a stop
    step(s, input, dt);

    // move through the world; hitting something bleeds speed instead of sliding along at full pace
    const move = { x: s.vx * dt, z: s.vz * dt };
    c.computeColliderMovement(collider, { x: move.x, y: -0.02, z: move.z }, rapier.QueryFilterFlags.EXCLUDE_SENSORS);
    const m = c.computedMovement();
    const wanted = Math.hypot(move.x, move.z), got = Math.hypot(m.x, m.z);
    if (wanted > 0.001 && got < wanted * 0.6) { s.vx *= 0.5; s.vz *= 0.5; s.yawRate *= 0.5; }
    const p = body.translation();
    const next = { x: p.x + m.x, y: p.y + m.y, z: p.z + m.z };
    // ground guard (same as the player): the tyres always sit on the real road surface
    const hit = world.castRay(new rapier.Ray(next, { x: 0, y: -1, z: 0 }), HALF.y + 1, true, rapier.QueryFilterFlags.EXCLUDE_SENSORS, undefined, collider, body);
    if (hit) next.y = next.y - hit.timeOfImpact + HALF.y + 0.02;
    body.setNextKinematicTranslation(next);
    body.setNextKinematicRotation(new THREE.Quaternion().setFromAxisAngle(UP, s.yaw));

    car.position.set(next.x, next.y - HALF.y, next.z);
    car.yaw = s.yaw; car.speed = s.fwd; car.steer = s.steer;
    car.rpm = s.rpm; car.gear = s.gear; car.throttle = input.throttle; car.brake = input.brake; car.handbrake = input.handbrake;
    car.slip = Math.abs(s.lat) + (input.brake > 0.6 && Math.abs(s.fwd) > 12 && s.gear > 0 ? 2 : 0);

    // visuals: rolling + steered wheels, weight transfer on the body, brake lights
    spin.current += (s.fwd / WHEEL_R) * dt;
    const model = parts.current;
    model.wheels.forEach((w, i) => { w.rotation.x = spin.current; if (i < 2) w.rotation.y = s.steer; });
    model.body.rotation.x = THREE.MathUtils.clamp(-s.longAcc * 0.0035, -0.03, 0.03); // nose dips braking, squats accelerating
    model.body.rotation.z = THREE.MathUtils.clamp(s.latAcc * 0.0035, -0.04, 0.04); // leans to the outside of the turn
    const braking = (s.gear > 0 ? input.brake : input.throttle) > 0.05 || input.handbrake;
    if (model.brake) model.brake.emissiveIntensity = braking ? 6 : 1.2;
    if (model.head) model.head.emissiveIntensity = runtime.driving ? 2.5 : 0.6;

    runtime.carNear = !runtime.driving && Math.hypot(runtime.position.x - next.x, runtime.position.z - next.z) < 3.6;
  });

  return (
    <RigidBody ref={rb} type="kinematicPosition" colliders={false} position={[runtime.car.position.x, HALF.y + 0.25, runtime.car.position.z]} rotation={[0, runtime.car.yaw, 0]}>
      <CuboidCollider ref={(c) => { col.current = (c as unknown as Collider) ?? null; }} args={[HALF.x, HALF.y, HALF.z]} />
      <primitive object={scene} position={[0, -HALF.y, 0]} />
    </RigidBody>
  );
}
