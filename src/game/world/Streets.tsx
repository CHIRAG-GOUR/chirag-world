'use client';
// Street infrastructure and street life: zebra crossings, stop lines, lane edges, traffic lights with a real
// signal cycle, kerbside parked cars, benches, bins, hydrants and bus shelters. Everything is instanced
// (one draw call per part type for the whole city) and laid out deterministically from the street grid.
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { RigidBody, CuboidCollider } from '@react-three/rapier';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { city, CITY_HALF, streetLines, STREET_W, PLAZA_HALF } from './layout';
import { tiledBox, merge } from './geometry';
import { useMaterials } from './materials';
import { HOME } from '../player/runtime';

const HALF_ROAD = STREET_W / 2;                 // kerb line distance from a street's centre line
const inPlaza = (x: number, z: number) => Math.abs(x) < PLAZA_HALF + 1 && Math.abs(z) < PLAZA_HALF + 1;
const nearHome = (x: number, z: number) => Math.hypot(x - HOME.carSpot.x, z - HOME.carSpot.z) < 26 || Math.hypot(x - 30, z - 90) < 30;
const isBuiltBlockAt = (x: number, z: number) => city.blocks.some(b => b.kind === 'built' && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1);

function rng(seed: number) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export type Xf = { x: number; y: number; z: number; ry: number; s?: number; c?: THREE.Color };

/** Fill an InstancedMesh from transforms (+ optional per-instance colour). */
function useInstances(ref: React.RefObject<THREE.InstancedMesh | null>, items: Xf[]) {
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    items.forEach((it, i) => {
      q.setFromAxisAngle(up, it.ry);
      const s = it.s ?? 1;
      mesh.setMatrixAt(i, m.compose(p.set(it.x, it.y, it.z), q, sc.set(s, s, s)));
      if (it.c) mesh.setColorAt(i, it.c);
    });
    mesh.count = items.length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [ref, items]);
}

export function Instanced({ geometry, material, items, castShadow = true }: { geometry: THREE.BufferGeometry; material: THREE.Material; items: Xf[]; castShadow?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useInstances(ref, items);
  return <instancedMesh ref={ref} args={[geometry, material, Math.max(1, items.length)]} castShadow={castShadow} receiveShadow />;
}

// ------------------------------------------------------------------ layout
function plan() {
  const r = rng(77);
  const zebra: THREE.BufferGeometry[] = [], lines: THREE.BufferGeometry[] = [];
  const lightPoles: Xf[] = [], lightsNS: Xf[] = [], lightsEW: Xf[] = [];
  const parked: Xf[] = [], benches: Xf[] = [], bins: Xf[] = [], hydrants: Xf[] = [], shelters: Xf[] = [];
  const carColors = ['#e8e6e1', '#1f2124', '#8a8d91', '#b8bcc2', '#2c3e5c', '#7a1f1f', '#3d4a3a', '#c9b28f', '#5a5f66', '#f0f0ee'].map(c => new THREE.Color(c));
  const Y = 0.02;

  // intersections: crossings, stop lines, traffic lights
  for (const lx of streetLines) for (const lz of streetLines) {
    if (inPlaza(lx, lz)) continue;
    const approaches: Array<[number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const [dx, dz] of approaches) {
      const cx = lx + dx * (HALF_ROAD + 2.2), cz = lz + dz * (HALF_ROAD + 2.2);       // crossing centre
      if (inPlaza(lx + dx * 20, lz + dz * 20) || Math.abs(cx) > CITY_HALF || Math.abs(cz) > CITY_HALF) continue;
      const along = dx !== 0;   // crossing lies on the street that runs along x
      for (let k = -HALF_ROAD + 1.2; k <= HALF_ROAD - 1.2; k += 1.1) {
        zebra.push(along ? tiledBox(3.4, 0.02, 0.55, cx, Y, lz + k) : tiledBox(0.55, 0.02, 3.4, lx + k, Y, cz));
      }
      // stop line just before the crossing
      const sx = lx + dx * (HALF_ROAD + 4.6), sz = lz + dz * (HALF_ROAD + 4.6);
      lines.push(along ? tiledBox(0.4, 0.02, STREET_W - 1.4, sx, Y, lz) : tiledBox(STREET_W - 1.4, 0.02, 0.4, lx, Y, sz));
    }
    // traffic lights on the four corners; heads face approaching traffic
    for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
      const x = lx + sx * (HALF_ROAD + 0.9), z = lz + sz * (HALF_ROAD + 0.9);
      if (inPlaza(x, z) || Math.abs(x) > CITY_HALF - 2 || Math.abs(z) > CITY_HALF - 2) continue;
      // local frame: arm along +x over the road, lamps facing +z toward oncoming traffic.
      // Corners with sx*sz < 0 serve the north-south street, the others the east-west street.
      const servesNS = (sx * sz) < 0;
      const ry = servesNS ? (sx > 0 ? Math.PI : 0) : sz * Math.PI / 2;
      lightPoles.push({ x, y: 0, z, ry });
      (servesNS ? lightsNS : lightsEW).push({ x, y: 0, z, ry });
    }
  }

  // along every street segment: lane edges, parked cars, furniture
  for (const line of streetLines) for (const horizontal of [true, false]) {
    for (let i = 0; i < streetLines.length + 1; i++) {
      const a = i === 0 ? -CITY_HALF : streetLines[i - 1] + HALF_ROAD + 6.5;
      const b = i === streetLines.length ? CITY_HALF : streetLines[i] - HALF_ROAD - 6.5;
      if (b - a < 6) continue;
      const mid = (a + b) / 2;
      const P = (t: number, off: number) => (horizontal ? { x: t, z: line + off } : { x: line + off, z: t });
      if (inPlaza(P(mid, 0).x, P(mid, 0).z)) continue;
      for (const side of [-1, 1]) {
        // solid lane-edge line 0.5 m in from the kerb
        const e = P(mid, side * (HALF_ROAD - 0.5));
        lines.push(horizontal ? tiledBox(b - a, 0.02, 0.14, e.x, Y, e.z) : tiledBox(0.14, 0.02, b - a, e.x, Y, e.z));
        // kerbside parking
        for (let t = a + 4; t < b - 4; t += 6.4) {
          const p = P(t, side * (HALF_ROAD - 1.45));
          if (nearHome(p.x, p.z) || r() > 0.42) continue;
          const face = horizontal ? (side > 0 ? Math.PI / 2 : -Math.PI / 2) : (side > 0 ? Math.PI : 0);
          parked.push({ x: p.x, y: 0, z: p.z, ry: face + (r() - 0.5) * 0.04, c: carColors[Math.floor(r() * carColors.length)] });
        }
        // sidewalk furniture on built blocks
        const sw = P(mid, side * (HALF_ROAD + 3.2));
        if (!isBuiltBlockAt(sw.x, sw.z)) continue;
        const toRoad = horizontal ? (side > 0 ? Math.PI : 0) : (side > 0 ? -Math.PI / 2 : Math.PI / 2);
        if (r() < 0.55) benches.push({ x: sw.x, y: 0.18, z: sw.z, ry: toRoad });
        const bpos = P(a + 3, side * (HALF_ROAD + 1.1));
        bins.push({ x: bpos.x, y: 0.18, z: bpos.z, ry: 0 });
        const h = P(b - 2.5, side * (HALF_ROAD + 0.8));
        if (r() < 0.5) hydrants.push({ x: h.x, y: 0.18, z: h.z, ry: 0 });
        if (Math.abs(line) === 60 && r() < 0.5) {
          const sh = P(mid + 9, side * (HALF_ROAD + 2.4));
          shelters.push({ x: sh.x, y: 0.18, z: sh.z, ry: toRoad });
        }
      }
    }
  }
  return { zebra: merge(zebra), lines: merge(lines), lightPoles, lightsNS, lightsEW, parked, benches, bins, hydrants, shelters };
}

// ------------------------------------------------------------------ part geometries
function geos() {
  const pole = new THREE.CylinderGeometry(0.09, 0.11, 4.6, 8).translate(0, 2.3, 0);
  const arm = new THREE.BoxGeometry(4.2, 0.1, 0.1).translate(2.0, 4.5, 0);
  const head = new THREE.BoxGeometry(0.34, 1.0, 0.26).translate(3.9, 4.05, 0);
  const visor = new THREE.BoxGeometry(0.46, 1.12, 0.04).translate(3.9, 4.05, -0.15);
  const lamp = (dy: number) => new THREE.SphereGeometry(0.095, 8, 5).translate(3.9, 4.05 + dy, 0.13);
  // parked car: rounded body + cabin + wheels, ~4.4 m long
  const body = new RoundedBoxGeometry(1.8, 0.62, 4.3, 1, 0.16).translate(0, 0.62, 0);
  const cabin = merge([new RoundedBoxGeometry(1.56, 0.5, 2.1, 1, 0.14).translate(0, 1.13, -0.25)]);
  const wheels = merge([-0.82, 0.82].flatMap(x => [-1.35, 1.35].map(z =>
    new THREE.CylinderGeometry(0.33, 0.33, 0.24, 10).rotateZ(Math.PI / 2).translate(x, 0.33, z))));
  const lights = merge([-0.6, 0.6].flatMap(x => [
    new THREE.BoxGeometry(0.38, 0.1, 0.05).translate(x, 0.74, 2.16),
  ]));
  const tail = merge([-0.6, 0.6].map(x => new THREE.BoxGeometry(0.36, 0.1, 0.05).translate(x, 0.76, -2.16)));
  // bench, bin, hydrant, shelter
  const bench = merge([
    new THREE.BoxGeometry(1.8, 0.06, 0.42).translate(0, 0.45, 0),
    new THREE.BoxGeometry(1.8, 0.4, 0.06).translate(0, 0.72, -0.2),
  ]);
  const benchLegs = merge([-0.75, 0.75].map(x => new THREE.BoxGeometry(0.06, 0.45, 0.4).translate(x, 0.22, 0)));
  const bin = new THREE.CylinderGeometry(0.26, 0.23, 0.9, 14).translate(0, 0.45, 0);
  const hydrant = merge([
    new THREE.CylinderGeometry(0.13, 0.15, 0.6, 12).translate(0, 0.3, 0),
    new THREE.SphereGeometry(0.13, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.6, 0),
    new THREE.CylinderGeometry(0.05, 0.05, 0.36, 8).rotateZ(Math.PI / 2).translate(0, 0.42, 0),
  ]);
  const shelterFrame = merge([
    new THREE.BoxGeometry(4.2, 0.12, 1.8).translate(0, 2.6, 0),
    ...[-2, 2].map(x => new THREE.BoxGeometry(0.1, 2.6, 0.1).translate(x, 1.3, -0.8)),
    new THREE.BoxGeometry(3.6, 0.06, 0.4).translate(0, 0.48, -0.55),
  ]);
  const shelterPanel = merge([
    new THREE.BoxGeometry(4.0, 2.2, 0.04).translate(0, 1.4, -0.85),
    new THREE.BoxGeometry(0.04, 2.2, 1.5).translate(2.0, 1.4, -0.1),
  ]);
  const shelterAd = new THREE.BoxGeometry(0.05, 1.7, 1.2).translate(-2.02, 1.3, -0.1);
  return { pole, arm, head, visor, lampR: lamp(0.3), lampA: lamp(0), lampG: lamp(-0.3), body, cabin, wheels, lights, tail, bench, benchLegs, bin, hydrant, shelterFrame, shelterPanel, shelterAd };
}

// ------------------------------------------------------------------ component
const CYCLE = 22; // seconds: NS green 9, amber 2, all-red 0.5, EW green 9, amber 2 (approx)

export default function Streets() {
  const M = useMaterials();
  const P = useMemo(() => plan(), []);
  const G = useMemo(() => geos(), []);
  const mats = useMemo(() => {
    const lamp = (c: string) => new THREE.MeshStandardMaterial({ color: '#1a1a1a', emissive: c, emissiveIntensity: 0, roughness: 0.3 });
    return {
      housing: new THREE.MeshStandardMaterial({ color: '#2b2e31', roughness: 0.55, metalness: 0.5 }),
      ns: { r: lamp('#ff2a1a'), a: lamp('#ffae1a'), g: lamp('#38ff6a') },
      ew: { r: lamp('#ff2a1a'), a: lamp('#ffae1a'), g: lamp('#38ff6a') },
      carPaint: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3, metalness: 0.45 }), // 500+ instances: no clearcoat shader
      carGlass: new THREE.MeshStandardMaterial({ color: '#151b21', roughness: 0.08, metalness: 0.4 }),
      tyre: new THREE.MeshStandardMaterial({ color: '#151515', roughness: 0.9 }),
      headlight: new THREE.MeshStandardMaterial({ color: '#f4f1e8', roughness: 0.2, emissive: '#fff6e0', emissiveIntensity: 0.15 }),
      taillight: new THREE.MeshStandardMaterial({ color: '#6e0f0f', roughness: 0.3, emissive: '#ff2020', emissiveIntensity: 0.25 }),
      wood: new THREE.MeshStandardMaterial({ color: '#7a5233', roughness: 0.7 }),
      darkMetal: new THREE.MeshStandardMaterial({ color: '#33383d', roughness: 0.5, metalness: 0.6 }),
      hydrant: new THREE.MeshStandardMaterial({ color: '#b3261e', roughness: 0.5 }),
      panel: new THREE.MeshStandardMaterial({ color: '#c9d4d8', roughness: 0.15, metalness: 0.1 }),
      ad: new THREE.MeshStandardMaterial({ color: '#f2efe8', emissive: '#f6e7c8', emissiveIntensity: 0.6, roughness: 0.4 }),
    };
  }, []);

  // signal cycle: NS green -> amber -> red while EW green -> amber
  useFrame(({ clock }) => {
    const t = clock.elapsedTime % CYCLE;
    const set = (g: typeof mats.ns, state: 'g' | 'a' | 'r') => {
      g.g.emissiveIntensity = state === 'g' ? 3 : 0;
      g.a.emissiveIntensity = state === 'a' ? 3 : 0;
      g.r.emissiveIntensity = state === 'r' ? 2.6 : 0;
    };
    const ns = t < 9 ? 'g' : t < 11 ? 'a' : 'r';
    const ew = t >= 11.5 && t < 20.5 ? 'g' : t >= 20.5 && t < 22 ? 'a' : 'r';
    set(mats.ns, ns);
    set(mats.ew, ew);
  });

  return (
    <group>
      <mesh geometry={P.zebra} material={M.paintDecal} receiveShadow />
      <mesh geometry={P.lines} material={M.paintDecal} receiveShadow />

      {/* traffic lights */}
      <Instanced geometry={G.pole} material={mats.housing} items={P.lightPoles} />
      <Instanced geometry={G.arm} material={mats.housing} items={P.lightPoles} />
      <Instanced geometry={G.head} material={mats.housing} items={P.lightPoles} />
      <Instanced geometry={G.visor} material={mats.housing} items={P.lightPoles} castShadow={false} />
      <Instanced geometry={G.lampR} material={mats.ns.r} items={P.lightsNS} castShadow={false} />
      <Instanced geometry={G.lampA} material={mats.ns.a} items={P.lightsNS} castShadow={false} />
      <Instanced geometry={G.lampG} material={mats.ns.g} items={P.lightsNS} castShadow={false} />
      <Instanced geometry={G.lampR} material={mats.ew.r} items={P.lightsEW} castShadow={false} />
      <Instanced geometry={G.lampA} material={mats.ew.a} items={P.lightsEW} castShadow={false} />
      <Instanced geometry={G.lampG} material={mats.ew.g} items={P.lightsEW} castShadow={false} />

      {/* parked cars (per-instance paint colour) */}
      <Instanced geometry={G.body} material={mats.carPaint} items={P.parked} />
      <Instanced geometry={G.cabin} material={mats.carGlass} items={P.parked} />
      <Instanced geometry={G.wheels} material={mats.tyre} items={P.parked} castShadow={false} />
      <Instanced geometry={G.lights} material={mats.headlight} items={P.parked} castShadow={false} />
      <Instanced geometry={G.tail} material={mats.taillight} items={P.parked} castShadow={false} />

      {/* sidewalk furniture */}
      <Instanced geometry={G.bench} material={mats.wood} items={P.benches} />
      <Instanced geometry={G.benchLegs} material={mats.darkMetal} items={P.benches} />
      <Instanced geometry={G.bin} material={mats.darkMetal} items={P.bins} />
      <Instanced geometry={G.hydrant} material={mats.hydrant} items={P.hydrants} />
      <Instanced geometry={G.shelterFrame} material={mats.darkMetal} items={P.shelters} />
      <Instanced geometry={G.shelterPanel} material={mats.panel} items={P.shelters} />
      <Instanced geometry={G.shelterAd} material={mats.ad} items={P.shelters} castShadow={false} />

      {/* solid things you can bump into */}
      <RigidBody type="fixed" colliders={false}>
        {P.parked.map((c, i) => (
          <CuboidCollider key={`c${i}`} args={[0.9, 0.75, 2.15]} position={[c.x, 0.75, c.z]} rotation={[0, c.ry, 0]} />
        ))}
        {P.lightPoles.map((l, i) => <CuboidCollider key={`l${i}`} args={[0.12, 2.3, 0.12]} position={[l.x, 2.3, l.z]} />)}
        {P.shelters.map((s, i) => <CuboidCollider key={`s${i}`} args={[2.1, 1.3, 0.9]} position={[s.x, 1.3, s.z]} rotation={[0, s.ry, 0]} />)}
      </RigidBody>
    </group>
  );
}
