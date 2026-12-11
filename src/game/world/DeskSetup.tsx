'use client';
/* eslint-disable react-hooks/immutability -- the live clock texture is redrawn imperatively in useFrame */
// Cosy developer desk corner: walnut desk on a dark base, gaming laptop + mouse, riser with a TV playing a muted
// music video, speakers, headphones, coffee, phone, floating shelf with plants + clock, curtains and an ergonomic chair. Original design.
import { Suspense, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { RoundedBox, Text, useVideoTexture } from '@react-three/drei';
import { FONT_UI } from './Plaza';
import { runtime } from '../player/runtime';

const FLOOR = 0.24;
const DESK = { x: 30, z: 91.28, w: 2.1, d: 0.92, h: 0.74 };

function canvas(w: number, h: number, paint: (g: CanvasRenderingContext2D) => void, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  paint(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export const walnutTexture = () => canvas(512, 256, (g) => {
  g.fillStyle = '#6a3a20'; g.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 90; i++) {
    const y = Math.random() * 256, amp = 2 + Math.random() * 6, f = 0.005 + Math.random() * 0.02;
    g.strokeStyle = `rgba(${40 + Math.random() * 30},${18 + Math.random() * 12},${8},${0.25 + Math.random() * 0.35})`;
    g.lineWidth = 0.6 + Math.random() * 1.8;
    g.beginPath();
    for (let x = 0; x <= 512; x += 8) { const yy = y + Math.sin(x * f + i) * amp; if (x === 0) g.moveTo(x, yy); else g.lineTo(x, yy); }
    g.stroke();
  }
});

function useLiveClock(w = 512, h = 200, color = '#f2f2f2', bg = '#0c0d10') {
  const state = useRef({ last: '' });
  const tex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [w, h]);
  useFrame(() => {
    const d = new Date();
    const s = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    if (s === state.current.last) return;
    state.current.last = s;
    const c = tex.image as HTMLCanvasElement;
    const g = c.getContext('2d')!;
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = color; g.font = `800 ${Math.round(h * 0.62)}px "Arial Black", system-ui, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, w / 2, h / 2 + 4);
    tex.needsUpdate = true;
  });
  return tex;
}


function Plant({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  const leaf = useMemo(() => new THREE.MeshStandardMaterial({ color: '#4f9a3a', roughness: 0.7, flatShading: true }), []);
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.06, 0]} castShadow><cylinderGeometry args={[0.07, 0.055, 0.12, 20]} /><meshStandardMaterial color="#f4f2ee" roughness={0.4} /></mesh>
      {Array.from({ length: 9 }, (_, i) => {
        const a = (i / 9) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(a) * 0.05, 0.17, Math.sin(a) * 0.05]} rotation={[Math.sin(a) * 0.9, a, Math.cos(a) * 0.9]} material={leaf} castShadow>
            <sphereGeometry args={[0.05, 6, 4]} />
          </mesh>
        );
      })}
    </group>
  );
}

function Speaker({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      {/* glowing status ring at the base */}
      <mesh position={[0, -0.158, -0.113]}><boxGeometry args={[0.15, 0.006, 0.004]} /><meshStandardMaterial color="#111" emissive="#7c5cff" emissiveIntensity={2.5} toneMapped={false} /></mesh>
      <RoundedBox args={[0.2, 0.32, 0.22]} radius={0.035} smoothness={4} castShadow><meshStandardMaterial color="#4a4d63" roughness={0.55} /></RoundedBox>
      {[[0.07, 0.03], [-0.07, 0.05]].map(([y, r], i) => (
        <group key={i} position={[0, y, -0.112]} rotation-x={Math.PI / 2}>
          <mesh><cylinderGeometry args={[r + 0.012, r + 0.012, 0.01, 28]} /><meshStandardMaterial color="#2c2e3c" /></mesh>
          <mesh position={[0, -0.006, 0]}><cylinderGeometry args={[r, r, 0.01, 28]} /><meshStandardMaterial color="#1a1b22" roughness={0.4} /></mesh>
        </group>
      ))}
    </group>
  );
}

/** Muted music-video loop on the TV behind the laptop (the song is seen, not heard). */
function TvScreen() {
  const tex = useVideoTexture('/posters/tv-without-me.mp4', { muted: true, loop: true, start: true, playsInline: true });
  return <mesh rotation-y={Math.PI} position={[0, 0, -0.022]}><planeGeometry args={[1.08, 0.608]} /><meshBasicMaterial map={tex} toneMapped={false} /></mesh>;
}

// 16" gaming laptop in shadow black: thin-bezel 16:10 panel, per-key RGB board with numpad, diamond lid emblem.
const keyboardTex = (() => {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = 512; c.height = 176;
  const g = c.getContext('2d')!;
  g.fillStyle = '#08090b'; g.fillRect(0, 0, 512, 176);
  const grad = g.createLinearGradient(0, 0, 512, 0); // 4-zone backlight
  ['#00e5ff', '#3d7bff', '#b03dff', '#ff2d55'].forEach((col, i) => grad.addColorStop(i / 3, col));
  const rows = [14, 14, 14, 13, 12, 9];
  rows.forEach((n, r) => {
    const y = 8 + r * 27, kw = 406 / n;
    for (let i = 0; i < n; i++) {
      const w = r === 5 && i === 3 ? kw * 4 : kw; // space bar
      const x = 6 + i * kw + (r === 5 && i > 3 ? kw * 3 : 0);
      if (r === 5 && i > 6) continue;
      g.fillStyle = grad; g.fillRect(x, y, w - 3, 23);
      g.fillStyle = '#16171b'; g.fillRect(x + 1.5, y + 1.5, w - 6, 20);
    }
  });
  for (let r = 0; r < 6; r++) for (let i = 0; i < 4; i++) { g.fillStyle = grad; g.fillRect(424 + i * 21, 8 + r * 27, 18, 23); g.fillStyle = '#16171b'; g.fillRect(425.5 + i * 21, 9.5 + r * 27, 15, 20); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
})();

function OmenLaptop({ screen, position, lid = 0.3 }: { screen: THREE.Texture; position: [number, number, number]; lid?: number }) {
  const shell = useMemo(() => new THREE.MeshStandardMaterial({ color: '#141519', roughness: 0.42, metalness: 0.55 }), []);
  return (
    <group position={position}>
      <RoundedBox args={[0.369, 0.022, 0.255]} radius={0.007} material={shell} />
      <mesh position={[0, 0.0115, 0.035]} rotation-x={-Math.PI / 2}><planeGeometry args={[0.34, 0.117]} /><meshStandardMaterial map={keyboardTex} emissiveMap={keyboardTex} emissive="#ffffff" emissiveIntensity={0.9} roughness={0.6} /></mesh>
      <RoundedBox args={[0.13, 0.002, 0.075]} radius={0.001} position={[-0.03, 0.0112, -0.075]}><meshStandardMaterial color="#1c1d22" roughness={0.3} metalness={0.4} /></RoundedBox>
      <mesh position={[0, 0.006, -0.128]}><boxGeometry args={[0.3, 0.003, 0.002]} /><meshStandardMaterial color="#0b0b0d" emissive="#ff2d55" emissiveIntensity={0.25} /></mesh>
      <group position={[0, 0.011, 0.124]} rotation-x={lid}>
        <RoundedBox args={[0.369, 0.235, 0.009]} radius={0.004} position={[0, 0.1175, 0]} material={shell} />
        <mesh position={[0, 0.122, -0.0047]} rotation-y={Math.PI}><planeGeometry args={[0.352, 0.22]} /><meshBasicMaterial map={screen} toneMapped={false} /></mesh>
        <mesh position={[0, 0.12, 0.0047]} rotation-z={Math.PI / 4}><planeGeometry args={[0.03, 0.03]} /><meshStandardMaterial color="#c9ccd2" metalness={1} roughness={0.2} /></mesh>
      </group>
    </group>
  );
}

// Ergonomic right-handed gaming mouse: matte black shell, split buttons, side buttons, RGB underglow.
function GamingMouse({ position }: { position: [number, number, number] }) {
  return (
    <group position={position} rotation-y={Math.PI + 0.12}>
      <mesh position={[0, 0.016, 0.004]} scale={[0.034, 0.02, 0.064]}><sphereGeometry args={[1, 28, 18, 0, Math.PI * 2, 0, Math.PI / 2]} /><meshStandardMaterial color="#121316" roughness={0.55} metalness={0.2} /></mesh>
      <mesh position={[0.004, 0.004, 0.004]} scale={[0.035, 0.004, 0.065]}><cylinderGeometry args={[1, 1, 1, 28]} /><meshStandardMaterial color="#0c0c0f" emissive="#ff2d55" emissiveIntensity={0.8} /></mesh>
      <mesh position={[0, 0.0345, -0.03]} rotation-x={0.5}><boxGeometry args={[0.0012, 0.004, 0.045]} /><meshStandardMaterial color="#050506" /></mesh>
      <mesh position={[0, 0.0352, -0.032]} rotation-z={Math.PI / 2}><cylinderGeometry args={[0.0075, 0.0075, 0.006, 16]} /><meshStandardMaterial color="#2a2b30" emissive="#00e5ff" emissiveIntensity={0.6} /></mesh>
      {[-0.006, 0.012].map(z => <mesh key={z} position={[-0.0335, 0.018, z]}><boxGeometry args={[0.003, 0.006, 0.014]} /><meshStandardMaterial color="#2a2b30" roughness={0.3} /></mesh>)}
      <mesh position={[0, 0.03, 0.03]} rotation-x={-Math.PI / 2 + 0.4} rotation-z={Math.PI / 4}><planeGeometry args={[0.009, 0.009]} /><meshBasicMaterial color="#ff2d55" toneMapped={false} /></mesh>
    </group>
  );
}

/** Aluminium laptop stand: a tilted platform on a folding back leg with a front lip. */
function LaptopStand({ angle }: { angle: number }) {
  const alu = useMemo(() => new THREE.MeshStandardMaterial({ color: '#b9bcc2', metalness: 0.85, roughness: 0.32 }), []);
  const depth = 0.27, rise = Math.sin(angle) * depth;
  return (
    <group>
      <group position={[0, rise / 2 + 0.012, 0]} rotation-x={-angle}>
        <mesh material={alu} castShadow><boxGeometry args={[0.28, 0.008, depth]} /></mesh>
        <mesh position={[0, 0.012, -depth / 2 + 0.006]} material={alu}><boxGeometry args={[0.28, 0.02, 0.008]} /></mesh>
      </group>
      {[-0.12, 0.12].map(x => (
        <mesh key={x} position={[x, rise / 2 + 0.006, depth / 2 - 0.03]} rotation-x={0.25} material={alu} castShadow><boxGeometry args={[0.025, rise + 0.012, 0.012]} /></mesh>
      ))}
      <mesh position={[0, 0.003, 0]} material={alu}><boxGeometry args={[0.28, 0.006, depth * 0.9]} /></mesh>
    </group>
  );
}

/** Low-profile external keyboard (same RGB board as the laptop) where his hands rest while typing. */
function Keyboard({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <RoundedBox args={[0.44, 0.02, 0.15]} radius={0.006}><meshStandardMaterial color="#141519" roughness={0.5} metalness={0.4} /></RoundedBox>
      <mesh position={[0, 0.0105, 0]} rotation-x={-Math.PI / 2}><planeGeometry args={[0.42, 0.135]} /><meshStandardMaterial map={keyboardTex} emissiveMap={keyboardTex} emissive="#ffffff" emissiveIntensity={1.1} roughness={0.6} /></mesh>
    </group>
  );
}

/** Matte-black architect desk lamp, warm head angled down at the keyboard. */
function DeskLamp({ position }: { position: [number, number, number] }) {
  const black = useMemo(() => new THREE.MeshStandardMaterial({ color: '#1b1c20', roughness: 0.45, metalness: 0.5 }), []);
  return (
    <group position={position} rotation-y={2.3}>
      <mesh material={black} castShadow><cylinderGeometry args={[0.08, 0.09, 0.025, 24]} /></mesh>
      <mesh position={[0, 0.2, -0.06]} rotation-x={-0.3} material={black}><cylinderGeometry args={[0.009, 0.009, 0.42, 8]} /></mesh>
      <mesh position={[0, 0.39, -0.12]} material={black}><sphereGeometry args={[0.017, 10, 8]} /></mesh>
      <mesh position={[0, 0.43, 0.04]} rotation-x={1.2} material={black}><cylinderGeometry args={[0.008, 0.008, 0.36, 8]} /></mesh>
      <group position={[0, 0.47, 0.21]} rotation-x={0.9}>
        <mesh material={black} castShadow><cylinderGeometry args={[0.035, 0.075, 0.12, 24, 1, true]} /></mesh>
        <mesh position={[0, -0.045, 0]}><circleGeometry args={[0.06, 20]} /><meshStandardMaterial color="#fff6e0" emissive="#ffd9a0" emissiveIntensity={3} toneMapped={false} side={THREE.DoubleSide} /></mesh>
      </group>
      <pointLight position={[0, 0.38, 0.27]} intensity={1.6} distance={1.6} decay={2} color="#ffd6a0" />
    </group>
  );
}

function Chair() {
  const shell = useMemo(() => new THREE.MeshStandardMaterial({ color: '#d4d6da', roughness: 0.5 }), []);
  const mesh = useMemo(() => new THREE.MeshStandardMaterial({ color: '#b9bcc2', roughness: 0.8 }), []);
  const dark = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2b2d31', roughness: 0.5, metalness: 0.4 }), []);
  // rolls back and swivels a little as he gets up, then stays pushed out
  const g = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (!g.current) return;
    const push = runtime.seated ? 0 : 0.6, cur = 90.6 - g.current.position.z;
    const next = cur + (push - cur) * Math.min(1, 2.6 * dt);
    g.current.position.z = 90.6 - next;
    g.current.rotation.y = next * 0.35;
  });
  return (
    <group ref={g} position={[30, FLOOR, 90.6]}>
      <RoundedBox args={[0.56, 0.09, 0.54]} radius={0.04} position={[0, 0.43, 0]} material={shell} castShadow />
      <RoundedBox args={[0.5, 0.7, 0.06]} radius={0.03} position={[0, 0.91, -0.3]} rotation-x={-0.12} material={mesh} castShadow />
      <RoundedBox args={[0.3, 0.14, 0.06]} radius={0.03} position={[0, 1.35, -0.36]} rotation-x={-0.2} material={shell} castShadow />
      {[-1, 1].map(s => (
        <group key={s}>
          <mesh position={[0.3 * s, 0.55, -0.02]} material={shell}><boxGeometry args={[0.04, 0.2, 0.04]} /></mesh>
          <RoundedBox args={[0.07, 0.03, 0.26]} radius={0.012} position={[0.3 * s, 0.65, 0.02]} material={shell} />
        </group>
      ))}
      <mesh position={[0, 0.235, 0]} material={dark}><cylinderGeometry args={[0.03, 0.035, 0.35, 12]} /></mesh>
      {Array.from({ length: 5 }, (_, i) => {
        const a = (i / 5) * Math.PI * 2;
        return (
          <group key={i} rotation-y={a}>
            <mesh position={[0.15, 0.07, 0]} rotation-z={0.08} material={dark}><boxGeometry args={[0.3, 0.035, 0.045]} /></mesh>
            <mesh position={[0.29, 0.035, 0]} material={dark}><sphereGeometry args={[0.03, 10, 8]} /></mesh>
          </group>
        );
      })}
    </group>
  );
}

export default function DeskSetup({ screen }: { screen: THREE.Texture }) {
  const walnut = useMemo(() => new THREE.MeshStandardMaterial({ map: walnutTexture(), roughness: 0.42, metalness: 0.05 }), []);
  const base = useMemo(() => new THREE.MeshStandardMaterial({ color: '#3c3f45', roughness: 0.6 }), []);
  const clockSmall = useLiveClock(256, 110, '#e9e9e9', '#16171a');
  const curtainGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(1.0, 2.6, 24, 1);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 22) * 0.04);
    g.computeVertexNormals();
    return g;
  }, []);
  const top = FLOOR + DESK.h;

  return (
    <group>
      {/* desk: walnut top on a dark base with a knee space */}
      <RoundedBox args={[DESK.w, 0.07, DESK.d]} radius={0.03} smoothness={4} position={[DESK.x, top, DESK.z]} material={walnut} castShadow receiveShadow />
      {[-1, 1].map(s => (
        <RoundedBox key={s} args={[0.46, DESK.h - 0.04, DESK.d - 0.06]} radius={0.04} position={[DESK.x + s * (DESK.w / 2 - 0.28), FLOOR + (DESK.h - 0.04) / 2, DESK.z]} material={base} castShadow receiveShadow />
      ))}
      <mesh position={[DESK.x, FLOOR + 0.36, DESK.z + DESK.d / 2 - 0.05]} material={base}><boxGeometry args={[DESK.w - 0.9, 0.6, 0.03]} /></mesh>

      {/* riser + TV playing a muted music video, blue bias light on the wall */}
      <RoundedBox args={[1.15, 0.05, 0.32]} radius={0.015} position={[DESK.x, top + 0.34, DESK.z + 0.24]} material={walnut} castShadow />
      {[-0.5, 0.5].map(x => <mesh key={x} position={[DESK.x + x, top + 0.17, DESK.z + 0.24]} material={base}><boxGeometry args={[0.04, 0.3, 0.26]} /></mesh>)}
      {/* RGB strip under the riser lighting the desk */}
      <mesh position={[DESK.x, top + 0.312, DESK.z + 0.12]}><boxGeometry args={[1.05, 0.006, 0.01]} /><meshStandardMaterial color="#111" emissive="#7c5cff" emissiveIntensity={3} toneMapped={false} /></mesh>
      <pointLight position={[DESK.x, top + 0.25, DESK.z + 0.05]} intensity={0.9} distance={1.2} decay={2} color="#9b7bff" />
      <group position={[DESK.x, top + 0.705, DESK.z + 0.3]}>
        <RoundedBox args={[1.12, 0.65, 0.04]} radius={0.012}><meshStandardMaterial color="#111214" roughness={0.35} metalness={0.4} /></RoundedBox>
        <Suspense fallback={null}><TvScreen /></Suspense>
        <Text font={FONT_UI} fontSize={0.018} color="#d8d8d8" position={[0.5, -0.316, -0.022]} rotation-y={Math.PI} anchorX="left" anchorY="middle" letterSpacing={0.12}>NOW PLAYING · WITHOUT ME · MUTED</Text>
        <mesh position={[0, -0.36, 0]}><boxGeometry args={[0.06, 0.1, 0.03]} /><meshStandardMaterial color="#1a1b1e" /></mesh>
        <mesh position={[0, -0.41, 0]}><boxGeometry args={[0.34, 0.012, 0.16]} /><meshStandardMaterial color="#1a1b1e" metalness={0.5} roughness={0.4} /></mesh>
      </group>
      <mesh position={[DESK.x, top + 0.71, DESK.z + 0.55]} rotation-y={Math.PI}><planeGeometry args={[1.5, 0.9]} /><meshBasicMaterial color="#3b82f6" transparent opacity={0.3} toneMapped={false} /></mesh>
      <pointLight position={[DESK.x, top + 0.66, DESK.z + 0.42]} intensity={3} distance={2.2} color="#5b9bff" />

      {/* headphones resting on the right speaker */}
      <group position={[DESK.x + 0.88, top + 0.42, DESK.z + 0.18]}>
        <mesh rotation-x={Math.PI / 2}><torusGeometry args={[0.09, 0.012, 8, 24, Math.PI]} /><meshStandardMaterial color="#e9e9ee" roughness={0.4} /></mesh>
        {[-1, 1].map(s => <mesh key={s} position={[0.09 * s, -0.02, 0]} rotation-z={Math.PI / 2}><cylinderGeometry args={[0.045, 0.045, 0.035, 20]} /><meshStandardMaterial color="#5d6388" roughness={0.45} /></mesh>)}
      </group>

      {/* speakers */}
      <Speaker position={[DESK.x - 0.88, top + 0.2, DESK.z + 0.18]} />
      <Speaker position={[DESK.x + 0.88, top + 0.2, DESK.z + 0.18]} />

      {/* desk mat, laptop, mouse, phone, coffee */}
      <RoundedBox args={[0.9, 0.006, 0.4]} radius={0.003} position={[DESK.x + 0.05, top + 0.038, DESK.z - 0.18]}><meshStandardMaterial color="#1c1d20" roughness={0.9} /></RoundedBox>
      {/* laptop up on a stand behind an external keyboard, lid open, the code screen facing the chair */}
      <group position={[DESK.x + 0.42, top + 0.035, DESK.z - 0.1]} rotation-y={0.4}>
        <LaptopStand angle={0.32} />
        <group position={[0, Math.sin(0.32) * 0.27 / 2 + 0.03, 0]} rotation-x={-0.32}><OmenLaptop screen={screen} position={[0, 0, 0]} lid={0.5} /></group>
        <pointLight position={[0, 0.25, -0.25]} intensity={0.8} distance={1.1} decay={2} color="#9fc3ff" />
      </group>
      <Keyboard position={[DESK.x, top + 0.045, DESK.z - 0.33]} />
      <DeskLamp position={[DESK.x - 0.66, top + 0.048, DESK.z + 0.28]} />
      <GamingMouse position={[DESK.x - 0.34, top + 0.041, DESK.z - 0.24]} />
      <group position={[DESK.x - 0.55, top + 0.04, DESK.z - 0.22]} rotation-y={0.3}>
        <RoundedBox args={[0.075, 0.008, 0.16]} radius={0.003}><meshStandardMaterial color="#f4f4f2" roughness={0.25} /></RoundedBox>
        <mesh position={[0.012, 0.005, -0.045]}><torusGeometry args={[0.016, 0.0015, 6, 24]} /><meshStandardMaterial color="#ffffff" emissive="#ffffff" emissiveIntensity={1.4} /></mesh>
      </group>
      <group position={[DESK.x + 0.7, top + 0.036, DESK.z - 0.3]}>
        <mesh><cylinderGeometry args={[0.07, 0.065, 0.008, 24]} /><meshStandardMaterial color="#f4f2ee" roughness={0.3} /></mesh>
        <mesh position={[0, 0.04, 0]}><cylinderGeometry args={[0.04, 0.033, 0.07, 24]} /><meshStandardMaterial color="#f4f2ee" roughness={0.3} /></mesh>
        <mesh position={[0, 0.072, 0]} rotation-x={-Math.PI / 2}><circleGeometry args={[0.036, 20]} /><meshStandardMaterial color="#4a2a17" roughness={0.2} /></mesh>
        <mesh position={[0.045, 0.04, 0]} rotation-z={Math.PI / 2}><torusGeometry args={[0.018, 0.005, 8, 16, Math.PI]} /><meshStandardMaterial color="#f4f2ee" /></mesh>
      </group>

      {/* floating shelf: plants + live clock */}
      <RoundedBox args={[1.5, 0.05, 0.26]} radius={0.015} position={[DESK.x, FLOOR + 1.95, 91.7]} material={walnut} castShadow />
      <Plant position={[DESK.x - 0.55, FLOOR + 1.975, 91.68]} />
      <Plant position={[DESK.x + 0.5, FLOOR + 1.975, 91.68]} scale={0.9} />
      <group position={[DESK.x - 0.12, FLOOR + 2.06, 91.66]}>
        <RoundedBox args={[0.34, 0.17, 0.1]} radius={0.03}><meshStandardMaterial color="#1a1b1e" roughness={0.4} /></RoundedBox>
        <mesh position={[0, 0, -0.051]} rotation-y={Math.PI}><planeGeometry args={[0.3, 0.13]} /><meshBasicMaterial map={clockSmall} toneMapped={false} /></mesh>
      </group>


      {/* curtains framing the west window */}
      {[82.15, 85.85].map(z => (
        <mesh key={z} geometry={curtainGeo} position={[23.42, FLOOR + 1.45, z]} rotation-y={Math.PI / 2}>
          <meshStandardMaterial color="#4e6a83" roughness={0.95} side={THREE.DoubleSide} />
        </mesh>
      ))}
      <mesh position={[23.4, FLOOR + 2.8, 84]} rotation-x={Math.PI / 2}><cylinderGeometry args={[0.015, 0.015, 4.4, 8]} /><meshStandardMaterial color="#2b2d31" metalness={0.6} roughness={0.4} /></mesh>

      <Chair />
    </group>
  );
}
