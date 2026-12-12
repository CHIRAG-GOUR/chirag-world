'use client';
// Chirag's motorcycle: an original retro roadster (parallel twin, wire wheels, peashooter pipes) in orange
// with a light-blue tank top, modelled in Blender (assets/blender/scripts/build_bike.py), no maker names or
// badges. Handling is bikeDrive.ts at a fixed 120 Hz, interpolated for display like the car; a kinematic
// collider follows it, and while he rides, Chirag's own body is seated on the saddle and leans with the bike.
import { Suspense, useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useFrame } from '@react-three/fiber';
import { useGLTF, useKeyboardControls } from '@react-three/drei';
import { RigidBody, CuboidCollider, useRapier, type RapierRigidBody } from '@react-three/rapier';
import type { Collider, KinematicCharacterController } from '@dimforge/rapier3d-compat';
import { runtime, BAR_LOCK } from '../player/runtime';
import { touch } from '../player/touch';
import { useSession } from '../state/stores';
import type { Controls } from '../player/Player';
import { newBike, step } from './bikeDrive';
import { pop } from '../audio/soundscape';

const BIKE_URL = '/models/bike.glb?v=2'; // bump ?v= whenever bike.glb changes: /models is browser-cached
const HALF = { x: 0.32, y: 0.55, z: 1.05 };
const R = 0.33; // wheel radius (m)
export const SEAT = { y: -0.005, z: -0.24 }; // rider root offset so his hips sit on the saddle
const STEP = 1 / 120;
const UP = new THREE.Vector3(0, 1, 0), FWD = new THREE.Vector3(0, 0, 1), SIDE = new THREE.Vector3(1, 0, 0);
const PARK_LEAN = 0.16; // resting on the side stand (left)
const LEAN_DRAW = 0.45; // GTA-style: the drawn bike leans under half as far as the handling model, so turns stay readable
const lerpAngle = (a: number, b: number, t: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

const FLAME = new THREE.MeshBasicMaterial({ color: '#ff6a10', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
const FLAME_GEO = new THREE.ConeGeometry(0.05, 0.35, 10, 1, true).translate(0, 0.175, 0).rotateX(-Math.PI / 2);

type Parts = {
  steer: THREE.Object3D; steerBase: THREE.Quaternion;
  front: THREE.Object3D; frontBase: number; rear: THREE.Object3D; stand: THREE.Object3D;
  lamp?: THREE.MeshStandardMaterial; tail?: THREE.MeshStandardMaterial;
};

const PIVOTS = ['Bike', 'Steer', 'Wheel_F', 'Wheel_R', 'Stand'];
/** The GLB has ~180 small meshes: merge them per moving part and material so the bike costs a few dozen draw calls. */
const merged = new WeakSet<THREE.Object3D>();
function mergeByPivot(root: THREE.Object3D) {
  if (merged.has(root)) return; // the cached GLB scene survives remounts
  merged.add(root);
  root.updateMatrixWorld(true);
  const groups = new Map<string, { pivot: THREE.Object3D; mat: THREE.Material; geos: THREE.BufferGeometry[] }>();
  const meshes: THREE.Mesh[] = [];
  root.traverse(o => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
  const inv = new THREE.Matrix4();
  for (const m of meshes) {
    let pivot = m.parent!;
    while (!PIVOTS.includes(pivot.name) && pivot.parent) pivot = pivot.parent;
    const mat = m.material as THREE.Material;
    const g = m.geometry.clone().applyMatrix4(inv.copy(pivot.matrixWorld).invert().multiply(m.matrixWorld));
    const key = `${pivot.name}|${mat.uuid}|${Object.keys(g.attributes).sort().join()}|${!!g.index}`;
    if (!groups.has(key)) groups.set(key, { pivot, mat, geos: [] });
    groups.get(key)!.geos.push(g);
    m.removeFromParent();
  }
  for (const { pivot, mat, geos } of groups.values()) {
    const merged = new THREE.Mesh(mergeGeometries(geos) ?? geos[0], mat);
    merged.castShadow = true;
    pivot.add(merged);
  }
}

function BikeModel({ partsRef }: { partsRef: RefObject<Parts | null> }) {
  const { scene } = useGLTF(BIKE_URL);
  useLayoutEffect(() => {
    mergeByPivot(scene);
    const get = (n: string) => scene.getObjectByName(n)!;
    let lamp: THREE.MeshStandardMaterial | undefined, tail: THREE.MeshStandardMaterial | undefined;
    scene.traverse(o => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (m?.name === 'M_Lamp') lamp = m;
      if (m?.name === 'M_Tail') tail = m;
    });
    const steer = get('Steer'), front = get('Wheel_F');
    partsRef.current = { steer, steerBase: steer.quaternion.clone(), front, frontBase: front.rotation.x, rear: get('Wheel_R'), stand: get('Stand'), lamp, tail };
    return () => { partsRef.current = null; };
  }, [scene, partsRef]);
  return <primitive object={scene} />;
}

export default function Bike() {
  const rb = useRef<RapierRigidBody>(null);
  const col = useRef<Collider | null>(null);
  const visual = useRef<THREE.Group>(null);
  const parts = useRef<Parts | null>(null), flames = useRef<THREE.Group>(null);
  const { world, rapier } = useRapier();
  const [, getKeys] = useKeyboardControls<Controls>();
  const ctrl = useRef<KinematicCharacterController | null>(null);
  const b0 = runtime.bike;
  const st = useRef({
    s: newBike(b0.yaw), acc: 0, spin: 0, dt: 1 / 60,
    x: b0.position.x, z: b0.position.z, px: b0.position.x, pz: b0.position.z, pyaw: b0.yaw, y: HALF.y + 0.25,
    input: { throttle: 0, brake: 0, steer: 0, rear: false },
    q: new THREE.Quaternion(), qr: new THREE.Quaternion(), qs: new THREE.Quaternion(), qp: new THREE.Quaternion(), off: new THREE.Vector3(),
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
    const drawn = s.lean * LEAN_DRAW;
    const leanWant = v < 1.2 ? restLean + (drawn - restLean) * (v / 1.2) : drawn;
    S.lean += (leanWant - S.lean) * Math.min(1, 6 * S.dt);
    S.pitch += (THREE.MathUtils.clamp(-s.longAcc * 0.004, -0.03, 0.02) - S.pitch) * Math.min(1, 5 * S.dt);
    S.qr.setFromAxisAngle(FWD, -S.lean); // lean left = top towards +x
    S.qp.setFromAxisAngle(SIDE, S.pitch);
    g.position.set(nx, S.y - HALF.y, nz);
    g.quaternion.copy(S.q).multiply(S.qr).multiply(S.qp);
    bike.position.set(nx, S.y - HALF.y, nz);
    // GTA-style bars: full lock at walking pace, still a clear turn at speed (s.steer already ramps smoothly)
    bike.bar = s.steer * BAR_LOCK / (1 + v * 0.06);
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
    const P = parts.current;
    if (P) {
      P.front.rotation.x = P.frontBase + S.spin;
      P.rear.rotation.x = S.spin;
      P.steer.quaternion.copy(P.steerBase).multiply(S.qs.setFromAxisAngle(UP, bike.bar)); // Steer's local y is the raked steering axis
      P.stand.visible = !riding && v < 0.2;
      if (P.lamp) P.lamp.emissiveIntensity = riding ? 3 : 0.6;
      if (P.tail) P.tail.emissiveIntensity = riding ? (input.brake > 0.05 || input.rear ? 5 : 1.6) : 0.4;
    }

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
    if (flames.current) { flames.current.visible = S.flame > 0; FLAME.opacity = S.flame; }

    runtime.bikeNear = !runtime.driving && Math.hypot(runtime.position.x - nx, runtime.position.z - nz) < 2.6;
  });

  return (
    <>
      <RigidBody ref={rb} type="kinematicPosition" colliders={false} position={[b0.position.x, HALF.y + 0.25, b0.position.z]} rotation={[0, b0.yaw, 0]}>
        <CuboidCollider ref={(c) => { col.current = (c as unknown as Collider) ?? null; }} args={[HALF.x, HALF.y, HALF.z]} />
      </RigidBody>
      <group ref={visual} position={[b0.position.x, 0.25, b0.position.z]} rotation={[0, b0.yaw, 0]}>
        {/* own Suspense: the game starts without waiting for the bike model */}
        <Suspense fallback={null}><BikeModel partsRef={parts} /></Suspense>
        <group ref={flames} visible={false}>{[-1, 1].map(s => <mesh key={s} geometry={FLAME_GEO} material={FLAME} position={[s * 0.205, 0.361, -0.89]} />)}</group>
      </group>
    </>
  );
}
