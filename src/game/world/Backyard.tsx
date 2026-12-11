'use client';
// Chirag's garden: white picket fence round the lot, flower beds, trees, a backyard cricket pitch with
// wickets, a deck behind the house, and a dog house with a small dog that watches the player.
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { RigidBody, CuboidCollider } from '@react-three/rapier';
import { Trees } from './City';
import { runtime } from '../player/runtime';

const LOT = { x0: 9, x1: 51, z0: 68.6, z1: 111 };
const GATE = { x0: 28.7, x1: 31.5 };
const G = 0.24; // garden ground top

const white = new THREE.MeshStandardMaterial({ color: '#f7f5ef', roughness: 0.6 });
const wood = new THREE.MeshStandardMaterial({ color: '#9a6b45', roughness: 0.7 });
const soil = new THREE.MeshStandardMaterial({ color: '#5a3d28', roughness: 1 });

type Seg = [number, number, number, number]; // x0 z0 x1 z1
const SEGS: Seg[] = [
  [LOT.x0, LOT.z0, GATE.x0, LOT.z0], [GATE.x1, LOT.z0, LOT.x1, LOT.z0],
  [LOT.x0, LOT.z1, LOT.x1, LOT.z1], [LOT.x0, LOT.z0, LOT.x0, LOT.z1], [LOT.x1, LOT.z0, LOT.x1, LOT.z1],
];

/** Instanced white picket fence: pickets every 15 cm, two rails, posts every 2.4 m. */
function Fence() {
  const pickets = useRef<THREE.InstancedMesh>(null), posts = useRef<THREE.InstancedMesh>(null);
  const { pk, ps } = useMemo(() => {
    const pk: THREE.Matrix4[] = [], ps: THREE.Matrix4[] = [];
    const q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1);
    for (const [x0, z0, x1, z1] of SEGS) {
      const len = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(x1 - x0, z1 - z0);
      q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, ry);
      for (let d = 0.08; d < len; d += 0.15) pk.push(new THREE.Matrix4().compose(new THREE.Vector3(x0 + (x1 - x0) * d / len, G + 0.5, z0 + (z1 - z0) * d / len), q, s));
      for (let d = 0; d <= len + 0.01; d += 2.4) ps.push(new THREE.Matrix4().compose(new THREE.Vector3(x0 + (x1 - x0) * Math.min(d, len) / len, G + 0.55, z0 + (z1 - z0) * Math.min(d, len) / len), q, s));
    }
    return { pk, ps };
  }, []);
  useLayoutEffect(() => {
    pk.forEach((m, i) => pickets.current!.setMatrixAt(i, m)); pickets.current!.instanceMatrix.needsUpdate = true;
    ps.forEach((m, i) => posts.current!.setMatrixAt(i, m)); posts.current!.instanceMatrix.needsUpdate = true;
  }, [pk, ps]);
  return (
    <group>
      <instancedMesh ref={pickets} args={[undefined, undefined, pk.length]} material={white} castShadow receiveShadow><boxGeometry args={[0.025, 1, 0.08]} /></instancedMesh>
      <instancedMesh ref={posts} args={[undefined, undefined, ps.length]} material={white} castShadow><boxGeometry args={[0.1, 1.1, 0.1]} /></instancedMesh>
      {SEGS.map(([x0, z0, x1, z1], i) => {
        const len = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(x1 - x0, z1 - z0);
        return [0.3, 0.78].map(y => (
          <mesh key={`${i}${y}`} position={[(x0 + x1) / 2, G + y, (z0 + z1) / 2]} rotation-y={ry} material={white}><boxGeometry args={[0.04, 0.07, len]} /></mesh>
        ));
      })}
      {/* gate: arch over the path */}
      {[GATE.x0, GATE.x1].map(x => <mesh key={x} position={[x, G + 1.1, LOT.z0]} material={white} castShadow><boxGeometry args={[0.14, 2.2, 0.14]} /></mesh>)}
      <mesh position={[(GATE.x0 + GATE.x1) / 2, G + 2.2, LOT.z0]} material={white}><boxGeometry args={[GATE.x1 - GATE.x0 + 0.3, 0.12, 0.2]} /></mesh>
      <RigidBody type="fixed" colliders={false}>
        {SEGS.map(([x0, z0, x1, z1], i) => (
          <CuboidCollider key={i} args={[Math.abs(x1 - x0) / 2 + 0.05, 0.6, Math.abs(z1 - z0) / 2 + 0.05]} position={[(x0 + x1) / 2, G + 0.6, (z0 + z1) / 2]} />
        ))}
      </RigidBody>
    </group>
  );
}

const FLOWER_COLORS = ['#e63946', '#ffb703', '#ff6fae', '#9b5de5', '#ffffff', '#ff7b00', '#f15bb5'];
const BEDS: [number, number, number, number][] = [ // x0 z0 x1 z1
  [23.4, 78.7, 28.5, 79.6], [32.2, 78.7, 36.8, 79.6], // in front of the house
  [11, 109.3, 49, 110.4], [9.6, 72, 10.7, 106], [49.3, 72, 50.4, 92], // along the fence
  [10.5, 69.4, 27.5, 70.3], [32.6, 69.4, 49.5, 70.3],
];

/** Soil beds full of flowers (instanced heads, one colour per instance). */
function Flowers() {
  const heads = useRef<THREE.InstancedMesh>(null), leaves = useRef<THREE.InstancedMesh>(null);
  const pts = useMemo(() => {
    let seed = 7; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const out: { x: number; z: number; y: number; c: string; s: number }[] = [];
    for (const [x0, z0, x1, z1] of BEDS) {
      const n = Math.round((x1 - x0) * (z1 - z0) * 9);
      for (let i = 0; i < n; i++) out.push({ x: x0 + r() * (x1 - x0), z: z0 + r() * (z1 - z0), y: 0.22 + r() * 0.25, c: FLOWER_COLORS[Math.floor(r() * FLOWER_COLORS.length)], s: 0.7 + r() * 0.6 });
    }
    return out;
  }, []);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4(), c = new THREE.Color();
    pts.forEach((p, i) => {
      m.makeScale(p.s, p.s * 0.8, p.s).setPosition(p.x, G + p.y, p.z); heads.current!.setMatrixAt(i, m); heads.current!.setColorAt(i, c.set(p.c));
      m.makeScale(p.s * 1.6, p.s * 0.9, p.s * 1.6).setPosition(p.x, G + 0.1, p.z); leaves.current!.setMatrixAt(i, m);
    });
    heads.current!.instanceMatrix.needsUpdate = true; heads.current!.instanceColor!.needsUpdate = true; leaves.current!.instanceMatrix.needsUpdate = true;
  }, [pts]);
  return (
    <group>
      {BEDS.map(([x0, z0, x1, z1], i) => <mesh key={i} position={[(x0 + x1) / 2, G + 0.02, (z0 + z1) / 2]} material={soil} receiveShadow><boxGeometry args={[x1 - x0, 0.06, z1 - z0]} /></mesh>)}
      <instancedMesh ref={leaves} args={[undefined, undefined, pts.length]} castShadow><icosahedronGeometry args={[0.09, 0]} /><meshStandardMaterial color="#3f8f3a" roughness={0.9} flatShading /></instancedMesh>
      <instancedMesh ref={heads} args={[undefined, undefined, pts.length]}><icosahedronGeometry args={[0.055, 1]} /><meshStandardMaterial roughness={0.6} /></instancedMesh>
    </group>
  );
}

/** Backyard pitch: a mown strip, creases and two sets of stumps with bails (22 yards apart). */
function CricketPitch() {
  const Z = 102, ends = [30 - 10.06, 30 + 10.06];
  return (
    <group>
      <mesh position={[30, G + 0.012, Z]} receiveShadow><boxGeometry args={[23.5, 0.02, 3.05]} /><meshStandardMaterial color="#d8cf98" roughness={0.95} /></mesh>
      {ends.map((x, k) => {
        const dir = k ? -1 : 1;
        return (
          <group key={x}>
            <mesh position={[x, G + 0.024, Z]}><boxGeometry args={[0.05, 0.005, 2.64]} /><meshStandardMaterial color="#ffffff" /></mesh>
            <mesh position={[x + dir * 1.22, G + 0.024, Z]}><boxGeometry args={[0.05, 0.005, 3.05]} /><meshStandardMaterial color="#ffffff" /></mesh>
            {[-0.115, 0, 0.115].map(dz => <mesh key={dz} position={[x, G + 0.355, Z + dz]} material={wood} castShadow><cylinderGeometry args={[0.018, 0.018, 0.71, 10]} /></mesh>)}
            {[-0.0575, 0.0575].map(dz => <mesh key={dz} position={[x, G + 0.72, Z + dz]} rotation-x={Math.PI / 2} material={wood}><cylinderGeometry args={[0.009, 0.009, 0.11, 8]} /></mesh>)}
          </group>
        );
      })}
    </group>
  );
}

/** A small golden dog by its kennel: breathes, wags (faster when Chirag is near) and turns to look at him. */
function Dog({ x, z, ry }: { x: number; z: number; ry: number }) {
  const head = useRef<THREE.Group>(null), tail = useRef<THREE.Group>(null), body = useRef<THREE.Group>(null);
  const fur = useMemo(() => new THREE.MeshStandardMaterial({ color: '#d9a05b', roughness: 0.85 }), []);
  const cream = useMemo(() => new THREE.MeshStandardMaterial({ color: '#f5e6c8', roughness: 0.85 }), []);
  const dark = useMemo(() => new THREE.MeshStandardMaterial({ color: '#1b1b1d', roughness: 0.3 }), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime, p = runtime.position;
    const d = Math.hypot(p.x - x, p.z - z), near = d < 9;
    if (tail.current) tail.current.rotation.y = Math.sin(t * (near ? 16 : 5)) * (near ? 0.7 : 0.35);
    if (body.current) body.current.scale.y = 1 + Math.sin(t * 2.4) * 0.02;
    if (head.current) {
      const want = near ? THREE.MathUtils.clamp(Math.atan2(p.x - x, p.z - z) - ry, -0.9, 0.9) : Math.sin(t * 0.4) * 0.3;
      head.current.rotation.y += (want - head.current.rotation.y) * 0.08;
      head.current.rotation.z = near ? Math.sin(t * 1.3) * 0.12 : 0; // curious head tilt
    }
  });
  return (
    <group position={[x, G, z]} rotation-y={ry} scale={0.9}>
      <group ref={body}>
        <mesh position={[0, 0.3, 0]} rotation-x={Math.PI / 2} material={fur} castShadow><capsuleGeometry args={[0.13, 0.28, 6, 14]} /></mesh>
        <mesh position={[0, 0.27, 0.12]} scale={[0.95, 0.9, 1]} material={cream}><sphereGeometry args={[0.12, 14, 10]} /></mesh>
      </group>
      {[[-0.07, 0.15], [0.07, 0.15], [-0.07, -0.15], [0.07, -0.15]].map(([lx, lz]) => (
        <mesh key={`${lx}${lz}`} position={[lx, 0.1, lz]} material={fur} castShadow><capsuleGeometry args={[0.035, 0.12, 4, 8]} /></mesh>
      ))}
      <mesh position={[0, 0.355, 0.17]} rotation-x={Math.PI / 2}><torusGeometry args={[0.1, 0.018, 8, 20]} /><meshStandardMaterial color="#d62828" /></mesh>
      <group ref={head} position={[0, 0.45, 0.24]}>
        <mesh material={fur} castShadow><sphereGeometry args={[0.13, 18, 14]} /></mesh>
        <mesh position={[0, -0.03, 0.11]} scale={[1, 0.8, 1.1]} material={cream}><sphereGeometry args={[0.07, 14, 10]} /></mesh>
        <mesh position={[0, -0.01, 0.185]} material={dark}><sphereGeometry args={[0.025, 10, 8]} /></mesh>
        {[-0.05, 0.05].map(ex => <mesh key={ex} position={[ex, 0.035, 0.115]} material={dark}><sphereGeometry args={[0.02, 10, 8]} /></mesh>)}
        {[-0.045, 0.055].map(ex => <mesh key={ex} position={[ex, 0.043, 0.132]}><sphereGeometry args={[0.006, 6, 4]} /><meshBasicMaterial color="#ffffff" /></mesh>)}
        {[-1, 1].map(s => <mesh key={s} position={[s * 0.11, 0.02, -0.01]} rotation-z={s * 0.5} scale={[0.45, 1, 0.8]} material={fur}><sphereGeometry args={[0.08, 10, 8]} /></mesh>)}
        <mesh position={[0, -0.075, 0.13]} rotation-x={0.3}><boxGeometry args={[0.035, 0.01, 0.04]} /><meshStandardMaterial color="#e76f8a" /></mesh>
      </group>
      <group ref={tail} position={[0, 0.36, -0.27]}>
        <mesh position={[0, 0.07, -0.05]} rotation-x={-0.7} material={fur}><capsuleGeometry args={[0.028, 0.14, 4, 8]} /></mesh>
      </group>
    </group>
  );
}

function DogHouse({ x, z, ry }: { x: number; z: number; ry: number }) {
  return (
    <group position={[x, G, z]} rotation-y={ry}>
      <mesh position={[0, 0.45, 0]} material={wood} castShadow receiveShadow><boxGeometry args={[1.1, 0.9, 1.2]} /></mesh>
      {[-1, 1].map(s => <mesh key={s} position={[s * 0.33, 1.1, 0]} rotation-z={s * -0.72} castShadow><boxGeometry args={[0.86, 0.06, 1.36]} /><meshStandardMaterial color="#b23a2f" roughness={0.7} /></mesh>)}
      <mesh position={[0, 0.98, 0.6]}><boxGeometry args={[0.78, 0.2, 0.02]} /><meshStandardMaterial color="#9a6b45" /></mesh>
      <mesh position={[0, 0.36, 0.605]}><boxGeometry args={[0.46, 0.6, 0.02]} /><meshStandardMaterial color="#1d140e" /></mesh>
      <mesh position={[0.75, 0.05, 0.55]}><cylinderGeometry args={[0.12, 0.1, 0.07, 18]} /><meshStandardMaterial color="#2a6fdb" roughness={0.4} /></mesh>
      <RigidBody type="fixed" colliders={false}><CuboidCollider args={[0.55, 0.6, 0.6]} position={[0, 0.6, 0]} /></RigidBody>
    </group>
  );
}

const TREE_SPOTS = [[13, 74], [47.5, 74], [12.5, 107.5], [47.5, 107], [14, 90], [46, 99.5], [20, 108], [40, 108.4], [12.4, 82]] as const;
const LAMPS = [[27.6, 72], [32.6, 72], [27.6, 76], [32.6, 76], [24, 95.5], [36, 95.5]] as const;

export default function Backyard() {
  const trees = useMemo(() => TREE_SPOTS.map(([x, z], i) => ({ x, z, r: i * 1.3, s: 1 + (i % 3) * 0.15, v: i % 3 })), []);
  return (
    <group>
      <Fence />
      <Flowers />
      <CricketPitch />
      <Trees items={trees} />
      <DogHouse x={45} z={93.5} ry={-Math.PI / 2 - 0.4} />
      <Dog x={44} z={94.2} ry={-Math.PI / 2 - 0.4} />
      {/* deck behind the house with a bench */}
      <mesh position={[30, G + 0.06, 93.6]} material={wood} receiveShadow castShadow><boxGeometry args={[10, 0.12, 3]} /></mesh>
      <group position={[30, G + 0.12, 94.6]}>
        <mesh position={[0, 0.42, 0]} material={wood} castShadow><boxGeometry args={[1.8, 0.08, 0.45]} /></mesh>
        {[-0.8, 0.8].map(bx => <mesh key={bx} position={[bx, 0.2, 0]}><boxGeometry args={[0.08, 0.4, 0.4]} /><meshStandardMaterial color="#2a2522" /></mesh>)}
      </group>
      {/* round shrubs along the house */}
      {[[23.6, 93], [36.4, 93], [22.4, 80.8], [37.6, 80.8], [22.4, 91], [37.6, 91]].map(([x, z]) => (
        <mesh key={`${x}${z}`} position={[x, G + 0.4, z]} castShadow><icosahedronGeometry args={[0.6, 1]} /><meshStandardMaterial color="#3f8f3a" roughness={0.9} flatShading /></mesh>
      ))}
      {/* garden bollard lights */}
      {LAMPS.map(([x, z]) => (
        <group key={`${x}${z}`} position={[x, G, z]}>
          <mesh position={[0, 0.3, 0]}><cylinderGeometry args={[0.06, 0.07, 0.6, 10]} /><meshStandardMaterial color="#2a2d31" metalness={0.5} roughness={0.4} /></mesh>
          <mesh position={[0, 0.63, 0]}><cylinderGeometry args={[0.07, 0.07, 0.08, 10]} /><meshStandardMaterial color="#fff3d6" emissive="#ffd28a" emissiveIntensity={1.6} /></mesh>
        </group>
      ))}
    </group>
  );
}
