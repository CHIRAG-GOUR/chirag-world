'use client';
// District landmarks: Project Museum, Developer towers, Career walk, Product case studies, Innovation Lab
// domes and the Skyline tower. Positions come from data/exhibits.ts, words from data/portfolio.ts.
// Each district mounts only once the player (or car) gets within ~190 m, so its textures load on approach.
import { Suspense, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { Text, useTexture, useVideoTexture } from '@react-three/drei';
import { RigidBody, CuboidCollider } from '@react-three/rapier';
import { useMaterials } from './materials';
import { FONT_UI } from './Plaza';
import { facadeWalls } from './geometry';
import { exhibits, type Exhibit } from '../data/exhibits';
import { career, projects, skills, type Project } from '../data/portfolio';
import { districts, type DistrictId } from '../data/world';
import { runtime, ride } from '../player/runtime';
import { useSession } from '../state/stores';

const KIND_COLOR: Record<Project['kind'], string> = {
  dashboard: '#30507a', learning: '#2f5d3a', mobile: '#7a3e6b', ai: '#c75b2a', automation: '#d9a62e', '3d': '#1f4e5f', web: '#6b7a2e',
};
const SKILL_COLOR = ['#c2410c', '#1f4e5f', '#2f5d3a', '#30507a', '#7a3e6b', '#c75b2a', '#6b7a2e'];
const project = (id: string) => projects.find(p => p.id === id)!;
/** The project's best still: a landscape capture, else any image, else a video poster. */
function heroImage(p: Project) {
  const imgs = p.media?.filter(m => m.kind === 'image') ?? [];
  return (imgs.find(m => !m.portrait && !m.src.includes('icon')) ?? imgs[0])?.src ?? p.media?.find(m => m.poster)?.poster;
}
const of = (d: DistrictId) => exhibits.filter(e => e.district === d);

/** Mount children once the player or the car comes within r of (x, z), then keep them. */
/**
 * District content mounts early, one district at a time after play starts (or at once when you get close),
 * and has its shaders and textures prepared while hidden, so nothing compiles mid-drive. Shown within r.
 */
function Near({ x, z, r = 190, delay, children }: { x: number; z: number; r?: number; delay: number; children: React.ReactNode }) {
  const [on, setOn] = useState(false);
  const t = useRef(1), clock = useRef(0), group = useRef<THREE.Group>(null);
  const playing = useSession(s => s.phase === 'playing');
  useFrame((_, dt) => {
    if (playing) clock.current += dt;
    if ((t.current += dt) < 0.5) return;
    t.current = 0;
    const p = runtime.viewer ?? (runtime.driving ? ride().position : runtime.position);
    const close = Math.hypot(p.x - x, p.z - z) < r;
    if (!on && (close || clock.current > delay)) setOn(true);
    if (group.current) group.current.visible = close;
  });
  return on ? <Suspense fallback={null}><group ref={group} visible={false}>{children}<Prewarm targetRef={group} /></group></Suspense> : null;
}

/** Runs once the (possibly suspended) content has committed: upload its textures and compile its shaders now. */
function Prewarm({ targetRef }: { targetRef: RefObject<THREE.Group | null> }) {
  const { gl, camera } = useThree();
  useEffect(() => {
    const g = targetRef.current;
    if (!g) return;
    g.traverse(o => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (m?.map && !(m.map.image instanceof HTMLVideoElement)) gl.initTexture(m.map);
    });
    const shown = g.visible;
    g.visible = true; // compile() gathers visible objects synchronously, then finishes off the main thread
    gl.compileAsync(g, camera).catch(() => {});
    g.visible = shown;
  }, [targetRef, gl, camera]);
  return null;
}

/** An image fitted inside w × h, drawn unlit so it reads like a screen. */
function Picture({ src, w, h }: { src: string; w: number; h: number }) {
  const tex = useTexture(src, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; });
  const img = tex.image as { width: number; height: number };
  const a = img.width / img.height;
  const [pw, ph] = a > w / h ? [w, w / a] : [h * a, h];
  return <mesh><planeGeometry args={[pw, ph]} /><meshBasicMaterial map={tex} toneMapped={false} /></mesh>;
}

/** A muted looping screen recording; plays only while mounted (the exhibit mounts it when you are close). */
function VideoPicture({ src, w, h }: { src: string; w: number; h: number }) {
  const tex = useVideoTexture(src, { muted: true, loop: true, start: false, playsInline: true, crossOrigin: 'anonymous' });
  useEffect(() => {
    const v = tex.image as HTMLVideoElement;
    v.play().catch(() => {});
    return () => v.pause(); // the texture is cached: pause it when the player walks away
  }, [tex]);
  return <mesh><planeGeometry args={[Math.min(w, h * 16 / 9), Math.min(h, w * 9 / 16)]} /><meshBasicMaterial map={tex} toneMapped={false} /></mesh>;
}

/** True while the player (or car) is within r of (x, z); checked twice a second. */
function useClose(x: number, z: number, r: number) {
  const [close, setClose] = useState(false);
  const t = useRef(1);
  useFrame((_, dt) => {
    if ((t.current += dt) < 0.5) return;
    t.current = 0;
    const p = runtime.viewer ?? (runtime.driving ? ride().position : runtime.position);
    const c = Math.hypot(p.x - x, p.z - z) < r;
    if (c !== close) setClose(c);
  });
  return close;
}

function Place({ e, children }: { e: Exhibit; children: React.ReactNode }) {
  return <group position={[e.x, 0, e.z]} rotation-y={e.ry}>{children}</group>;
}

/** Glass facade box built like the city's buildings (shared window texture, tinted per tower). */
function useTower(w: number, h: number, d: number, color: string) {
  return useMemo(() => {
    const g = facadeWalls(w, h, d, 0, 0, 0), n = g.attributes.position.count, c = new THREE.Color(color), a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return g;
  }, [w, h, d, color]);
}

// ------------------------------------------------------------------ Project Museum
function MuseumExhibit({ e }: { e: Exhibit }) {
  const M = useMaterials();
  const p = project(e.ref), demo = p.media?.find(m => m.kind === 'video' && m.src.endsWith('/demo.mp4'));
  const src = demo?.poster ?? heroImage(p), close = useClose(e.x, e.z, 35);
  const still = src ? <Picture src={src} w={8.5} h={4.6} /> : null;
  return (
    <Place e={e}>
      <mesh position={[0, 0.25, 0]} material={M.limestone} receiveShadow><boxGeometry args={[9.4, 0.5, 3.2]} /></mesh>
      <mesh position={[0, 3.7, -0.5]} material={M.metal}><boxGeometry args={[9, 6.4, 0.3]} /></mesh>
      <mesh position={[0, 1.95, -0.34]}><boxGeometry args={[8.6, 0.1, 0.02]} /><meshStandardMaterial color={KIND_COLOR[p.kind]} /></mesh>
      <Suspense fallback={null}>
        <group position={[0, 4.35, -0.33]}>
          {demo && close ? <Suspense fallback={still}><VideoPicture src={demo.src} w={8.5} h={4.6} /></Suspense> : still}
          {!src ? <Text font={FONT_UI} fontSize={0.3} lineHeight={1.5} color="#f6f3ec" anchorX="center" anchorY="middle" maxWidth={7.6} textAlign="center">{p.features.slice(0, 4).join('\n')}</Text> : null}
        </group>
      </Suspense>
      {p.live && p.embed !== false ? <Text font={FONT_UI} fontSize={0.2} color="#f2c14e" position={[0, 0.72, -0.33]} anchorX="center" anchorY="middle" letterSpacing={0.08}>PRESS E TO USE IT</Text> : null}
      {p.impact ? <Text font={FONT_UI} fontSize={0.34} color="#f2c14e" position={[0, 7.25, -0.5]} anchorX="center" anchorY="middle" maxWidth={9} outlineWidth={0.02} outlineColor="#1c1d20">{p.impact.map(i => `${i.value} ${i.label}`).join('   ·   ')}</Text> : null}
      <Text font={FONT_UI} fontSize={0.42} color="#f6f3ec" position={[0, 1.55, -0.33]} anchorX="center" anchorY="middle" maxWidth={8.4}>{p.name}</Text>
      <Text font={FONT_UI} fontSize={0.2} color="#cfc8ba" position={[0, 1.05, -0.33]} anchorX="center" anchorY="middle" maxWidth={8.4}>{p.tagline}</Text>
      <RigidBody type="fixed" colliders={false}><CuboidCollider args={[4.7, 3.4, 1.6]} position={[0, 3.4, -0.2]} /></RigidBody>
    </Place>
  );
}

function Museum() {
  const M = useMaterials();
  // a gallery canopy over each row of three exhibits
  const rows: [number, number][] = [[90, -1], [150, -1], [90, 1], [150, 1]];
  return (
    <group>
      {of('museum').map(e => <MuseumExhibit key={e.id} e={e} />)}
      {rows.map(([x, s]) => (
        <group key={`${x}${s}`} position={[x, 0, s * 19]}>
          <mesh position={[0, 8.4, 0]} material={M.concrete} castShadow receiveShadow><boxGeometry args={[44, 0.4, 7.5]} /></mesh>
          {[-21, -7, 7, 21].map(px => <mesh key={px} position={[px, 4.2, s * 3.2]} material={M.metal} castShadow><boxGeometry args={[0.35, 8.4, 0.35]} /></mesh>)}
        </group>
      ))}
    </group>
  );
}

// ------------------------------------------------------------------ Developer District
function SkillTower({ e, i }: { e: Exhibit; i: number }) {
  const M = useMaterials();
  const g = skills.find(s => s.id === e.ref)!, color = SKILL_COLOR[i % SKILL_COLOR.length];
  const w = 12, d = 12, h = 16 + g.items.length * 2.6;
  const walls = useTower(w, h, d, '#e9eef2');
  return (
    <Place e={e}>
      <mesh geometry={walls} material={M.facade.glass} castShadow receiveShadow />
      <mesh position={[0, h + 0.3, 0]} material={M.concrete} castShadow><boxGeometry args={[w + 0.4, 0.6, d + 0.4]} /></mesh>
      <mesh position={[0, h - 0.7, 0]}><boxGeometry args={[w + 0.5, 1.2, d + 0.5]} /><meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.5} /></mesh>
      <mesh position={[0, 6.2, d / 2 + 0.12]}><boxGeometry args={[10, 1.8, 0.2]} /><meshStandardMaterial color="#1c1d20" roughness={0.5} /></mesh>
      <Text font={FONT_UI} fontSize={0.95} color="#f6f3ec" position={[0, 6.2, d / 2 + 0.25]} anchorX="center" anchorY="middle" letterSpacing={0.06}>{g.name.toUpperCase()}</Text>
      <mesh position={[0, 3.2, d / 2 + 1.3]} material={M.metal} castShadow><boxGeometry args={[6, 0.25, 2.6]} /></mesh>
      <mesh position={[0, 0.65, d / 2 + 2]} material={M.limestone} castShadow receiveShadow><boxGeometry args={[10.4, 1.3, 0.6]} /></mesh>
      <mesh position={[0, 1.28, d / 2 + 2]}><boxGeometry args={[10.4, 0.06, 0.62]} /><meshStandardMaterial color={color} /></mesh>
      <Text font={FONT_UI} fontSize={0.3} color="#2d2822" position={[0, 0.7, d / 2 + 2.31]} anchorX="center" anchorY="middle" maxWidth={9.8} textAlign="center">{g.items.join('  ·  ')}</Text>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[w / 2, h / 2, d / 2]} position={[0, h / 2, 0]} />
        <CuboidCollider args={[5.2, 0.65, 0.3]} position={[0, 0.65, d / 2 + 2]} />
      </RigidBody>
    </Place>
  );
}

// ------------------------------------------------------------------ Career District
function Stele({ e, i }: { e: Exhibit; i: number }) {
  const M = useMaterials();
  const c = career.find(x => x.id === e.ref)!, h = 3 + i * 1.5;
  return (
    <Place e={e}>
      <mesh position={[0, 0.1, 0.3]} material={M.paving} receiveShadow><boxGeometry args={[4.6, 0.2, 2.2]} /></mesh>
      <mesh position={[0, h / 2, 0]} material={M.limestone} receiveShadow><boxGeometry args={[3.6, h, 0.9]} /></mesh>
      <mesh position={[0, h + 0.12, 0]}><boxGeometry args={[3.8, 0.25, 1.0]} /><meshStandardMaterial color="#6b7a2e" roughness={0.6} /></mesh>
      <Text font={FONT_UI} fontSize={0.2} color="#6b7a2e" position={[0, 2.45, 0.46]} anchorX="center" anchorY="top" letterSpacing={0.1}>{`${String(i + 1).padStart(2, '0')} · ${(c.dates ?? 'DATES NOT LISTED').toUpperCase()}`}</Text>
      <Text font={FONT_UI} fontSize={0.3} color="#2d2822" position={[0, 2.12, 0.46]} anchorX="center" anchorY="top" maxWidth={3.2} textAlign="center">{c.title}</Text>
      <Text font={FONT_UI} fontSize={0.19} color="#5b544a" position={[0, 1.2, 0.46]} anchorX="center" anchorY="top" maxWidth={3.2} textAlign="center">{c.org}</Text>
      <RigidBody type="fixed" colliders={false}><CuboidCollider args={[1.8, h / 2, 0.45]} position={[0, h / 2, 0]} /></RigidBody>
    </Place>
  );
}

function Career() {
  const M = useMaterials();
  return (
    <group>
      <mesh position={[146, 0.24, -146]} rotation-y={Math.PI / 4} material={M.paving} receiveShadow><boxGeometry args={[58, 0.04, 3.4]} /></mesh>
      {of('career').map((e, i) => <Stele key={e.id} e={e} i={i} />)}
    </group>
  );
}

// ------------------------------------------------------------------ Product District
function CaseStudy({ e }: { e: Exhibit }) {
  const M = useMaterials();
  const p = project(e.ref), color = KIND_COLOR[p.kind];
  const boards: [string, string][] = [
    ['PROBLEM', p.problem ?? ''], ['SOLUTION', p.solution ?? ''],
    ['WHAT SHIPPED', p.features.slice(0, 4).map(f => `• ${f}`).join('\n')], ['STACK', p.stack.join('  ·  ')],
  ];
  return (
    <Place e={e}>
      {[-19.5, 19.5].map(x => <mesh key={x} position={[x, 3.4, -0.3]} material={M.metal}><boxGeometry args={[0.3, 6.8, 0.3]} /></mesh>)}
      <mesh position={[0, 6.5, -0.3]}><boxGeometry args={[39.6, 0.9, 0.3]} /><meshStandardMaterial color="#1c1d20" roughness={0.5} /></mesh>
      <Text font={FONT_UI} fontSize={0.5} color="#f6f3ec" position={[0, 6.5, -0.13]} anchorX="center" anchorY="middle" letterSpacing={0.08}>{e.title.toUpperCase()}</Text>
      {boards.map(([head, body], i) => {
        const x = -15 + i * 10;
        return (
          <group key={head} position={[x, 0, 0]}>
            <mesh position={[0, 3, 0]} material={M.paint} receiveShadow><boxGeometry args={[8, 4.6, 0.25]} /></mesh>
            <mesh position={[0, 4.95, 0.13]}><boxGeometry args={[8, 0.7, 0.02]} /><meshStandardMaterial color={color} /></mesh>
            <Text font={FONT_UI} fontSize={0.36} color="#ffffff" position={[0, 4.95, 0.15]} anchorX="center" anchorY="middle" letterSpacing={0.12}>{head}</Text>
            <Text font={FONT_UI} fontSize={0.3} lineHeight={1.35} color="#2d2822" position={[-3.6, 4.3, 0.14]} anchorX="left" anchorY="top" maxWidth={7.2}>{body}</Text>
            {[-3.4, 3.4].map(lx => <mesh key={lx} position={[lx, 0.35, 0]} material={M.metal}><boxGeometry args={[0.2, 0.7, 0.2]} /></mesh>)}
            {i < 3 ? <Text font={FONT_UI} fontSize={1.1} color={color} position={[5, 3, 0.1]} anchorX="center" anchorY="middle">→</Text> : null}
          </group>
        );
      })}
      <RigidBody type="fixed" colliders={false}><CuboidCollider args={[19.8, 3.4, 0.3]} position={[0, 3.4, -0.1]} /></RigidBody>
    </Place>
  );
}

// ------------------------------------------------------------------ Innovation Lab
function Lab() {
  const M = useMaterials();
  const domes = of('innovation');
  const holo = useRef<(THREE.Group | null)[]>([]);
  const glass = useMemo(() => new THREE.MeshStandardMaterial({ color: '#d6eef2', transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.2, depthWrite: false, side: THREE.DoubleSide }), []);
  useFrame((_, dt) => { for (const g of holo.current) if (g) { g.rotation.y += dt * 0.6; g.rotation.x += dt * 0.25; } });
  return (
    <group>
      {domes.map((e, i) => {
        const p = project(e.ref), color = KIND_COLOR[p.kind];
        return (
          <group key={e.id} position={[e.x, 0, e.z]}>
            <mesh position={[0, 0.15, 0]} material={M.limestone} receiveShadow><cylinderGeometry args={[7.3, 7.5, 0.3, 48]} /></mesh>
            <mesh position={[0, 0.3, 0]} material={glass}><sphereGeometry args={[7, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
            <mesh position={[0, 0.3, 0]} rotation-x={Math.PI / 2}><torusGeometry args={[7, 0.12, 8, 48]} /><meshStandardMaterial color="#3d4144" metalness={0.8} roughness={0.4} /></mesh>
            <mesh position={[0, 0.9, 0]} material={M.metal}><cylinderGeometry args={[1, 1.2, 1.2, 24]} /></mesh>
            <group position={[0, 3.4, 0]} ref={g => { holo.current[i] = g; }}>
              <mesh><icosahedronGeometry args={[1.5, 1]} /><meshBasicMaterial color={color} wireframe toneMapped={false} /></mesh>
              <mesh><icosahedronGeometry args={[0.8, 0]} /><meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.6} /></mesh>
            </group>
            <group rotation-y={e.ry}>
              <mesh position={[0, 0.8, 8.2]} material={M.stoneDark}><boxGeometry args={[4.4, 1.6, 0.4]} /></mesh>
              <Text font={FONT_UI} fontSize={0.34} color="#f6f3ec" position={[0, 1.05, 8.42]} anchorX="center" anchorY="middle" maxWidth={4.1} textAlign="center">{p.name}</Text>
              <Text font={FONT_UI} fontSize={0.16} color="#e0d8c8" position={[0, 0.45, 8.42]} anchorX="center" anchorY="middle" letterSpacing={0.14}>{p.kind.toUpperCase()} LAB</Text>
            </group>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[1.1, 0.6, 1.1]} position={[0, 0.9, 0]} />
              <CuboidCollider args={[2.2, 0.8, 0.2]} position={[Math.sin(e.ry) * 8.2, 0.8, Math.cos(e.ry) * 8.2]} rotation={[0, e.ry, 0]} />
            </RigidBody>
          </group>
        );
      })}
    </group>
  );
}

// ------------------------------------------------------------------ The Skyline
function SkyBoard({ e }: { e: Exhibit }) {
  const M = useMaterials();
  const now = career.find(c => c.id === e.ref);
  return (
    <Place e={e}>
      {[-2.1, 2.1].map(x => <mesh key={x} position={[x, 1.2, -0.1]} material={M.metal}><boxGeometry args={[0.18, 2.4, 0.18]} /></mesh>)}
      <mesh position={[0, 3, 0]} material={M.paint}><boxGeometry args={[4.8, 3.2, 0.2]} /></mesh>
      <mesh position={[0, 4.4, 0.11]}><boxGeometry args={[4.8, 0.45, 0.02]} /><meshStandardMaterial color="#9c8f80" /></mesh>
      <Text font={FONT_UI} fontSize={0.26} color="#ffffff" position={[0, 4.4, 0.13]} anchorX="center" anchorY="middle" letterSpacing={0.14}>{e.title.toUpperCase()}</Text>
      {e.kind === 'link'
        ? <Suspense fallback={null}><group position={[0, 2.85, 0.12]}><Picture src="/posters/github-profile.jpg" w={4.4} h={2.5} /></group></Suspense>
        : <Text font={FONT_UI} fontSize={0.26} lineHeight={1.4} color="#2d2822" position={[0, 3.8, 0.12]} anchorX="center" anchorY="top" maxWidth={4.2} textAlign="center">
          {e.kind === 'profile' ? 'B.Tech CSE, five roles and twelve shipped projects, on one page.' : now ? `${now.title}\n${now.org}\n\n${now.summary}` : ''}
        </Text>}
      <RigidBody type="fixed" colliders={false}><CuboidCollider args={[2.4, 2.2, 0.2]} position={[0, 2.2, 0]} /></RigidBody>
    </Place>
  );
}

function Skyline() {
  const M = useMaterials();
  const base = useTower(18, 58, 18, '#dfe8f0'), mid = useTower(13, 20, 13, '#dfe8f0'), top = useTower(8, 12, 8, '#dfe8f0');
  const glow = useMemo(() => new THREE.MeshStandardMaterial({ color: '#fff1d0', emissive: '#ffcf87', emissiveIntensity: 1.4 }), []);
  return (
    <group>
      <group position={[30, 0, -150]}>
        <mesh geometry={base} material={M.facade.glass} castShadow receiveShadow />
        <mesh position={[0, 58.3, 0]} material={glow}><boxGeometry args={[18.6, 0.6, 18.6]} /></mesh>
        <mesh geometry={mid} position={[0, 58.6, 0]} material={M.facade.glass} castShadow />
        <mesh position={[0, 78.9, 0]} material={glow}><boxGeometry args={[13.6, 0.6, 13.6]} /></mesh>
        <mesh geometry={top} position={[0, 79.2, 0]} material={M.facade.glass} castShadow />
        <mesh position={[0, 91.5, 0]} material={M.concrete}><boxGeometry args={[8.4, 0.6, 8.4]} /></mesh>
        <mesh position={[0, 98, 0]} material={M.metal}><cylinderGeometry args={[0.15, 0.35, 13, 8]} /></mesh>
        <mesh position={[0, 104.7, 0]}><sphereGeometry args={[0.5, 12, 8]} /><meshStandardMaterial color="#ff4d4d" emissive="#ff2a2a" emissiveIntensity={3} /></mesh>
        <Text font={FONT_UI} fontSize={4.2} lineHeight={1.05} color="#f7f5f0" position={[-9.15, 33, 0]} rotation-y={-Math.PI / 2} anchorX="center" anchorY="middle" textAlign="center">{'C\nH\nI\nR\nA\nG'}</Text>
        <RigidBody type="fixed" colliders={false}><CuboidCollider args={[9, 46, 9]} position={[0, 46, 0]} /></RigidBody>
      </group>
      {of('skyline').map(e => <SkyBoard key={e.id} e={e} />)}
    </group>
  );
}

export default function Landmarks() {
  const center = (id: DistrictId) => districts.find(d => d.id === id)!.center;
  let n = 0; // stagger the early mounts ~1.5 s apart
  const at = (id: DistrictId, node: React.ReactNode, r?: number) => { const [x, z] = center(id); return <Near key={id} x={x} z={z} r={r} delay={4 + 1.5 * n++}>{node}</Near>; };
  return (
    <group>
      {at('museum', <Museum />)}
      {at('developer', of('developer').map((e, i) => <SkillTower key={e.id} e={e} i={i} />))}
      {at('career', <Career />)}
      {at('product', of('product').map(e => <CaseStudy key={e.id} e={e} />))}
      {at('innovation', <Lab />)}
      {at('skyline', <Skyline />, 320)}
    </group>
  );
}
