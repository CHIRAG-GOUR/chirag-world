'use client';
// Chirag's home: a modern house on the block south of the plaza, with his developer room inside.
// The posters are Chirag's own wallpaper picks (public/posters); the figures are original.
import { Suspense, useMemo } from 'react';
import * as THREE from 'three';
import { useSettings } from '../state/stores';
import { useFrame } from '@react-three/fiber';
import { RoundedBox, Text, useTexture } from '@react-three/drei';
import { RigidBody, CuboidCollider } from '@react-three/rapier';
import { useMaterials } from './materials';
import { FONT_UI } from './Plaza';
import DeskSetup from './DeskSetup';
import RoomProps from './RoomProps';
import { Figure } from './Figures';
import GameCorner from './GameCorner';
import Backyard from './Backyard';

// house shell (world coords)
const X0 = 23, X1 = 37, Z0 = 80, Z1 = 92, H = 3.6, T = 0.3;
const DOOR = { x0: 29, x1: 31.2, h: 2.5 };
// exterior window frames: [x, y, z, rotation-y (faces outward), width, height]
const FRAMES: [number, number, number, number, number, number][] = [
  [X0 - 0.16, 1.8, 84, -Math.PI / 2, 3.2, 1.6], [X1 + 0.16, 1.8, 82.9, Math.PI / 2, 3.2, 1.6],
  [26, 1.8, Z0 - 0.16, Math.PI, 2.6, 1.6], [34, 1.8, Z0 - 0.16, Math.PI, 2.6, 1.6],
];

// [file, position, rotation-y, width]; every image is 16:9. Walls: west faces +x, east -x, north +z, south -z.
const N = Z0 + 0.17, S = Z1 - 0.17, W = X0 + 0.17, E = X1 - 0.17;
const POSTERS: [string, [number, number, number], number, number][] = [
  ['rdr2-logo', [26, 1.8, N], 0, 2.4], ['eminem-show', [34, 1.8, N], 0, 2.4],
  ['github-profile', [E, 1.85, 82.7], -Math.PI / 2, 3.0], // real capture of github.com/CHIRAG-GOUR
  ['naruto-sasuke', [25.6, 1.85, S], Math.PI, 1.8], ['rdr2-sunset', [34.4, 1.85, S], Math.PI, 1.8],
  ['eminem-mtbmb', [W, 1.9, 87.3], Math.PI / 2, 1.5], ['rdr2-arthur', [W, 1.9, 89.05], Math.PI / 2, 1.5], ['team-7', [W, 1.9, 90.8], Math.PI / 2, 1.5],
  ['fight-club', [E, 2.72, 86.95], -Math.PI / 2, 1.2], ['john-wick', [E, 2.72, 88.25], -Math.PI / 2, 1.2],
];

function Posters() {
  const maps = useTexture(POSTERS.map(([f]) => `/posters/${f}.jpg`), (ts) => {
    for (const t of ts) { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; }
  });
  const frame = useMemo(() => new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.4, metalness: 0.3 }), []);
  return (
    <>
      {POSTERS.map(([f, pos, r, w], i) => (
        <group key={f} position={pos} rotation-y={r}>
          <mesh position={[0, 0, -0.01]} material={frame}><boxGeometry args={[w + 0.07, w * 0.5625 + 0.07, 0.03]} /></mesh>
          <mesh position={[0, 0, 0.007]}>
            <planeGeometry args={[w, w * 0.5625]} />
            <meshStandardMaterial map={maps[i]} emissiveMap={maps[i]} emissive="#ffffff" emissiveIntensity={0.18} roughness={0.55} />
          </mesh>
        </group>
      ))}
    </>
  );
}

/** Wall TV running Chirag: The Game (his GitHub arcade); the 'arcade' interactable opens it playable. */
/** Three-seat sofa facing +z in its own frame, plus pillows. */
function Sofa({ fabric, cushion }: { fabric: THREE.Material; cushion: THREE.Material }) {
  const leg = <meshStandardMaterial color="#2a1d14" roughness={0.6} />;
  return (
    <group>
      <RoundedBox args={[2.3, 0.26, 0.86]} radius={0.05} position={[0, 0.21, 0]} material={fabric} castShadow receiveShadow />
      {[-0.56, 0.56].map(x => <RoundedBox key={x} args={[1.08, 0.16, 0.64]} radius={0.06} smoothness={3} position={[x, 0.41, 0.09]} material={cushion} castShadow />)}
      <RoundedBox args={[2.3, 0.56, 0.22]} radius={0.06} position={[0, 0.58, -0.32]} material={fabric} castShadow />
      {[-0.56, 0.56].map(x => <RoundedBox key={x} args={[1.05, 0.44, 0.16]} radius={0.07} smoothness={3} position={[x, 0.68, -0.16]} rotation-x={-0.12} material={cushion} castShadow />)}
      {[-1.21, 1.21].map(x => <RoundedBox key={x} args={[0.2, 0.56, 0.86]} radius={0.06} position={[x, 0.36, 0]} material={fabric} castShadow />)}
      {[[-1.2, -0.36], [1.2, -0.36], [-1.2, 0.36], [1.2, 0.36]].map(([x, z]) => <mesh key={`${x}${z}`} position={[x, 0.04, z]}><cylinderGeometry args={[0.03, 0.02, 0.08, 8]} />{leg}</mesh>)}
      {([[-0.82, '#c9a227', 0.18], [0.82, '#b4532a', -0.18]] as const).map(([x, c, rz]) => (
        <RoundedBox key={x} args={[0.42, 0.38, 0.13]} radius={0.06} smoothness={3} position={[x, 0.68, -0.02]} rotation={[-0.15, 0, rz]} castShadow><meshStandardMaterial color={c} roughness={0.9} /></RoundedBox>
      ))}
    </group>
  );
}

// Laptop: VS Code (Dark Modern) with drive.ts typing itself out line by line, then starting over.
const CODE = [
  "import { TUNE, GEARS, curve, aero } from './tune';",
  '',
  '// handling model, fixed 120 Hz step',
  'export function step(s: Drive, input: Input, dt: number) {',
  '  const lock = TUNE.maxLock / (1 + s.fwd / TUNE.lockFalloff);',
  '  s.steer += (input.steer * lock - s.steer) * TUNE.steerRate * dt;',
  '  const torque = curve(s.rpm) * TUNE.power * input.throttle;',
  '  s.fwd += (torque * GEARS[s.gear] - aero(s.fwd)) * dt;',
  '  s.yawRate = (s.fwd / TUNE.wheelBase) * Math.tan(s.steer);',
  '  s.yaw += s.yawRate * dt;',
  '  if (s.rpm > 7800) shift(s, +1); // 6-speed auto',
  '  return s;',
  '}',
];
const KW = /\b(import|from|export|function|const|return|if|await|number)\b/;
const SW = 1024, SH = 640;
const screen = (() => {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = SW; c.height = SH;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return { c, g: c.getContext('2d')!, t, chars: 0, acc: 0, drawn: -1 };
})();
const TOTAL = CODE.reduce((n, l) => n + l.length + 1, 0);
const MONO = '"Cascadia Code", Consolas, "Courier New", monospace';
const UI = '"Segoe UI", system-ui, sans-serif';

function vsChrome(g: CanvasRenderingContext2D) {
  // title bar, activity bar, tabs, breadcrumbs, status bar
  g.fillStyle = '#1f1f1f'; g.fillRect(0, 0, SW, SH);
  g.fillStyle = '#181818'; g.fillRect(0, 0, SW, 34);
  g.font = `13px ${UI}`; g.fillStyle = '#cccccc'; g.textAlign = 'center';
  g.fillText('drive.ts — chirag-world — Visual Studio Code', SW / 2, 22); g.textAlign = 'left';
  ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(SW - 70 + i * 22, 17, 6, 0, 7); g.fill(); });
  g.fillStyle = '#181818'; g.fillRect(0, 34, 48, SH - 60);
  g.fillStyle = '#0078d4'; g.fillRect(0, 44, 2, 40);
  g.strokeStyle = '#d7d7d7'; g.lineWidth = 2; g.strokeRect(14, 52, 18, 22);           // explorer
  g.strokeStyle = '#868686'; g.beginPath(); g.arc(22, 112, 8, 0, 7); g.moveTo(28, 118); g.lineTo(34, 124); g.stroke(); // search
  g.beginPath(); g.arc(18, 160, 4, 0, 7); g.arc(28, 150, 4, 0, 7); g.moveTo(18, 156); g.lineTo(18, 146); g.stroke(); // git
  g.strokeRect(14, 192, 18, 18);                                                          // extensions
  g.fillStyle = '#181818'; g.fillRect(48, 34, SW - 48, 36);
  g.fillStyle = '#1f1f1f'; g.fillRect(48, 34, 130, 36); g.fillStyle = '#0078d4'; g.fillRect(48, 34, 130, 2);
  g.font = `13px ${UI}`; g.fillStyle = '#3178c6'; g.fillText('TS', 62, 57); g.fillStyle = '#ffffff'; g.fillText('drive.ts', 86, 57);
  g.fillStyle = '#9d9d9d'; g.fillText('×', 158, 57);
  g.fillStyle = '#3178c6'; g.fillText('TS', 194, 57); g.fillStyle = '#9d9d9d'; g.fillText('Car.tsx', 218, 57);
  g.font = `12px ${UI}`; g.fillStyle = '#a9a9a9'; g.fillText('src › game › vehicle › drive.ts › step', 62, 88);
  g.fillStyle = '#0078d4'; g.fillRect(0, SH - 26, SW, 26);
  g.fillStyle = '#ffffff'; g.font = `12px ${UI}`;
  g.fillText('⎇ main', 12, SH - 8); g.fillText('⊗ 0  ⚠ 0', 90, SH - 8);
  g.fillText('Ln 12, Col 4    Spaces: 2    UTF-8    LF    { } TypeScript    Prettier', SW - 470, SH - 8);
}

function drawCode(chars: number, cursorOn: boolean) {
  const { g } = screen!;
  vsChrome(g);
  g.font = `21px ${MONO}`; // large enough to read on the laptop from behind the chair
  let left = chars, y = 128;
  for (let i = 0; i < CODE.length && left >= 0; i++, y += 34) {
    const line = CODE[i].slice(0, Math.max(0, left)); left -= CODE[i].length + 1;
    if (left < 0) { g.fillStyle = '#2a2d2e'; g.fillRect(48, y - 24, SW - 48, 34); }
    g.fillStyle = left < 0 ? '#cccccc' : '#6e7681'; g.textAlign = 'right'; g.fillText(String(i + 1), 92, y); g.textAlign = 'left';
    let x = 110;
    const comment = line.indexOf('//');
    const code = comment >= 0 ? line.slice(0, comment) : line;
    for (const part of code.split(/('[^']*'?)/)) {
      if (!part) continue;
      if (part.startsWith("'")) { g.fillStyle = '#ce9178'; g.fillText(part, x, y); x += g.measureText(part).width; continue; }
      for (const word of part.split(/(\b\w+\b)/)) {
        if (!word) continue;
        g.fillStyle = KW.test(word) && /^\w+$/.test(word) ? (word === 'number' ? '#4ec9b0' : /^(import|from|export|return|if|await)$/.test(word) ? '#c586c0' : '#569cd6')
          : /^[A-Z][A-Z_]+$/.test(word) ? '#4fc1ff' : /^[A-Z]/.test(word) ? '#4ec9b0' : /^\d/.test(word) ? '#b5cea8'
          : /^\w+$/.test(word) ? '#9cdcfe' : '#d4d4d4';
        g.fillText(word, x, y); x += g.measureText(word).width;
      }
    }
    if (comment >= 0) { g.fillStyle = '#6a9955'; const c = line.slice(comment); g.fillText(c, x, y); x += g.measureText(c).width; }
    if (left < 0 && cursorOn) { g.fillStyle = '#aeafad'; g.fillRect(x + 1, y - 21, 2, 26); }
  }
  screen!.t.needsUpdate = true;
}

function CodeTyping() {
  useFrame((st, dt) => {
    if (!screen) return;
    screen.acc += dt;
    if (screen.acc < 0.06) return;
    screen.acc = 0;
    screen.chars = screen.chars > TOTAL + 80 ? 0 : screen.chars + 1 + Math.floor(Math.random() * 3); // ~2 s pause on the finished file
    const key = Math.min(screen.chars, TOTAL) * 2 + (Math.floor(st.clock.elapsedTime * 2) % 2);
    if (key !== screen.drawn) { screen.drawn = key; drawCode(Math.min(screen.chars, TOTAL), key % 2 === 0); }
  });
  return null;
}



function plasterWall() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d')!; g.fillStyle = '#d8c2a3'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 7000; i++) { const v = 150 + Math.random() * 90; g.fillStyle = `rgba(${v},${v * 0.85},${v * 0.68},0.35)`; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 3);
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 });
}

function plankFloor() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const g = c.getContext('2d')!;
  for (let r = 0; r < 8; r++) for (let k = 0; k < 4; k++) {
    const x = k * 170 - (r % 2) * 85;
    g.fillStyle = `hsl(${18 + Math.random() * 6}, ${38 + Math.random() * 10}%, ${22 + Math.random() * 7}%)`; g.fillRect(x, r * 64, 170, 64);
    g.strokeStyle = 'rgba(0,0,0,0.45)'; g.strokeRect(x + 0.5, r * 64 + 0.5, 170, 64);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 4);
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 });
}

export default function Home() {
  const M = useMaterials();
  const rich = useSettings(st => st.quality === 'high' || st.quality === 'ultra');
  const fabric = useMemo(() => new THREE.MeshStandardMaterial({ color: '#4a5563', roughness: 0.95 }), []);
  const cushion = useMemo(() => new THREE.MeshStandardMaterial({ color: '#566273', roughness: 0.95 }), []);
  const cladding = useMemo(() => new THREE.MeshStandardMaterial({ color: '#efe8da', roughness: 0.85 }), []);
  const timber = useMemo(() => new THREE.MeshStandardMaterial({ color: '#9a6b45', roughness: 0.7 }), []);
  const interiorWall = useMemo(() => plasterWall(), []);
  const floorMat = useMemo(() => plankFloor(), []);
  const windowMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#cfe3ee', emissive: '#bcd7e6', emissiveIntensity: 0.55, roughness: 0.1, metalness: 0.2 }), []);
  const ledMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#7fb7ff', emissiveIntensity: 2.2 }), []);
  const cx = (X0 + X1) / 2, cz = (Z0 + Z1) / 2;
  const stone = useMemo(() => new THREE.MeshStandardMaterial({ color: '#6f6a63', roughness: 0.9 }), []);
  const frame = useMemo(() => new THREE.MeshStandardMaterial({ color: '#26282c', roughness: 0.5, metalness: 0.3 }), []);
  const P = 0.08; // plinth stands proud of the wall
  const plinth = [
    [X1 - X0 + T + 2 * P, T + 2 * P, cx, Z1], [T + 2 * P, Z1 - Z0, X0, cz], [T + 2 * P, Z1 - Z0, X1, cz],
    [DOOR.x0 - X0 + T / 2 + P, T + 2 * P, (X0 - T / 2 - P + DOOR.x0) / 2, Z0], [X1 - DOOR.x1 + T / 2 + P, T + 2 * P, (DOOR.x1 + X1 + T / 2 + P) / 2, Z0],
  ] as const;

  const walls = [
    // [w, h, d, x, y, z]
    [X1 - X0, H, T, cx, H / 2, Z1], // south
    [T, H, Z1 - Z0, X0, H / 2, cz], // west
    [T, H, Z1 - Z0, X1, H / 2, cz], // east
    [DOOR.x0 - X0, H, T, (X0 + DOOR.x0) / 2, H / 2, Z0], // north, left of door
    [X1 - DOOR.x1, H, T, (DOOR.x1 + X1) / 2, H / 2, Z0], // north, right of door
    [DOOR.x1 - DOOR.x0, H - DOOR.h, T, (DOOR.x0 + DOOR.x1) / 2, DOOR.h + (H - DOOR.h) / 2, Z0], // lintel
  ] as const;

  return (
    <group>
      {/* ---------- exterior shell */}
      {walls.map(([w, h, d, x, y, z], i) => (
        <group key={i}>
          <mesh position={[x, y, z]} material={cladding} castShadow receiveShadow><boxGeometry args={[w, h, d]} /></mesh>
        </group>
      ))}
      {/* interior faces in a darker, cosy tone */}
      <mesh position={[cx, H / 2, Z1 - T / 2 - 0.01]} rotation-y={Math.PI} material={interiorWall}><planeGeometry args={[X1 - X0 - T, H]} /></mesh>
      <mesh position={[X0 + T / 2 + 0.01, H / 2, cz]} rotation-y={Math.PI / 2} material={interiorWall}><planeGeometry args={[Z1 - Z0 - T, H]} /></mesh>
      <mesh position={[X1 - T / 2 - 0.01, H / 2, cz]} rotation-y={-Math.PI / 2} material={interiorWall}><planeGeometry args={[Z1 - Z0 - T, H]} /></mesh>
      <mesh position={[(X0 + T / 2 + DOOR.x0) / 2, H / 2, Z0 + T / 2 + 0.01]} material={interiorWall}><planeGeometry args={[DOOR.x0 - X0 - T / 2, H]} /></mesh>
      <mesh position={[(DOOR.x1 + X1 - T / 2) / 2, H / 2, Z0 + T / 2 + 0.01]} material={interiorWall}><planeGeometry args={[X1 - T / 2 - DOOR.x1, H]} /></mesh>
      <mesh position={[(DOOR.x0 + DOOR.x1) / 2, (DOOR.h + H) / 2, Z0 + T / 2 + 0.01]} material={interiorWall}><planeGeometry args={[DOOR.x1 - DOOR.x0, H - DOOR.h]} /></mesh>
      {/* roof with timber fascia */}
      <mesh position={[cx, H + 0.15, cz]} material={M.concrete} castShadow receiveShadow><boxGeometry args={[X1 - X0 + 1.2, 0.3, Z1 - Z0 + 1.2]} /></mesh>
      <mesh position={[cx, H + 0.42, cz]} material={timber} castShadow><boxGeometry args={[X1 - X0 + 1.3, 0.25, Z1 - Z0 + 1.3]} /></mesh>
      <mesh position={[cx, H - 0.01, cz]} rotation-x={Math.PI / 2} material={interiorWall}><planeGeometry args={[X1 - X0, Z1 - Z0]} /></mesh>
      {/* windows (glazing panels on both faces) */}
      {[[X0 - 0.16, 1.8, 84, -Math.PI / 2], [X0 + 0.175, 1.8, 84, Math.PI / 2], [X1 + 0.16, 1.8, 82.9, Math.PI / 2]].map(([x, y, z, r], i) => (
        <mesh key={i} position={[x, y, z]} rotation-y={r} material={windowMat}><planeGeometry args={[3.2, 1.6]} /></mesh>
      ))}
      {[[26, 1.8], [34, 1.8]].map(([x, y], i) => (
        <group key={i}>
          <mesh position={[x, y, Z0 - 0.16]} rotation-y={Math.PI} material={windowMat}><planeGeometry args={[2.6, 1.6]} /></mesh>
        </group>
      ))}
      {/* house number + name plate by the door */}
      <mesh position={[32.1, 2.1, Z0 - 0.17]} material={timber}><boxGeometry args={[1.0, 0.36, 0.04]} /></mesh>
      <Text font={FONT_UI} fontSize={0.16} color="#f7f5f0" position={[32.1, 2.1, Z0 - 0.2]} rotation-y={Math.PI} anchorX="center" anchorY="middle" letterSpacing={0.1}>CHIRAG</Text>

      {/* ---------- interior */}
      <mesh position={[cx, 0.24, cz]} rotation-x={-Math.PI / 2} material={floorMat} receiveShadow><planeGeometry args={[X1 - X0 - T, Z1 - Z0 - T]} /></mesh>
      {/* LED strip along the ceiling edge */}
      {[[cx, H - 0.08, Z1 - 0.2, X1 - X0 - 0.8, 0], [X0 + 0.2, H - 0.08, cz, Z1 - Z0 - 0.8, Math.PI / 2], [X1 - 0.2, H - 0.08, cz, Z1 - Z0 - 0.8, Math.PI / 2]].map(([x, y, z, len, r], i) => (
        <mesh key={i} position={[x, y, z]} rotation-y={r} material={ledMat}><boxGeometry args={[len, 0.04, 0.04]} /></mesh>
      ))}
      <pointLight position={[29.5, 3.0, 88.6]} intensity={7} distance={10} decay={2} color="#ffcf9a" castShadow={false} />
      {/* every point light is paid for by every lit pixel in the city, so the fill light is High/Ultra only */}
      {rich && <pointLight position={[26, 2.6, 84]} intensity={4} distance={9} decay={2} color="#8fb4ff" />}

      {screen ? <DeskSetup screen={screen.t} /> : null}
      <CodeTyping />
      <RoomProps />

      {/* posters: own Suspense so the city never waits on them */}
      <Suspense fallback={null}><Posters /><GameCorner /></Suspense>

      {/* lit display shelves with anime figurines on the east wall */}
      <mesh position={[E - 0.012, 1.5, 87.6]} rotation-y={-Math.PI / 2}><planeGeometry args={[2.6, 1.25]} /><meshStandardMaterial color="#141416" roughness={0.8} /></mesh>
      {[1.2, 1.75].map((y, row) => (
        <group key={y} position={[X1 - 0.35, y, 87.6]}>
          <mesh material={timber} castShadow><boxGeometry args={[0.36, 0.04, 2.4]} /></mesh>
          <mesh position={[-0.17, -0.022, 0]}><boxGeometry args={[0.012, 0.004, 2.36]} /><meshStandardMaterial color="#fff1cf" emissive="#ffd890" emissiveIntensity={2.2} toneMapped={false} /></mesh>
          {[-0.9, -0.3, 0.3, 0.9].map((z, i) => (
            <group key={z} scale={1.15}><Figure position={[0, 0.02 / 1.15, z / 1.15]} ry={-Math.PI / 2} who={(['naruto', 'sasuke', 'kakashi', 'gaara', 'minato', 'itachi', 'deidara', 'sage'] as const)[row * 4 + i]} /></group>
          ))}
        </group>
      ))}

      {/* lounge under the west window: sofa, rug, coffee table, side table + lamp */}
      <group position={[23.62, 0.24, 84]} rotation-y={Math.PI / 2}><Sofa fabric={fabric} cushion={cushion} /></group>
      <mesh position={[25.0, 0.245, 84]} receiveShadow><boxGeometry args={[2.7, 0.01, 3.3]} /><meshStandardMaterial color="#7d3a2c" roughness={1} /></mesh>
      <mesh position={[25.0, 0.252, 84]} receiveShadow><boxGeometry args={[2.4, 0.01, 3.0]} /><meshStandardMaterial color="#d8c7a6" roughness={1} /></mesh>
      <group position={[25.3, 0.24, 84]}>
        <RoundedBox args={[0.7, 0.05, 1.25]} radius={0.02} position={[0, 0.42, 0]} material={timber} castShadow receiveShadow />
        <mesh position={[0, 0.14, 0]} material={timber}><boxGeometry args={[0.6, 0.03, 1.12]} /></mesh>
        {[[-0.3, -0.56], [0.3, -0.56], [-0.3, 0.56], [0.3, 0.56]].map(([x, z]) => <mesh key={`${x}${z}`} position={[x, 0.2, z]}><boxGeometry args={[0.035, 0.4, 0.035]} /><meshStandardMaterial color="#1d1d1f" metalness={0.6} roughness={0.4} /></mesh>)}
        {([['#1f3a5f', 0.05], ['#e7dfd2', 0.1], ['#9b2c2c', 0.14]] as const).map(([c, y], i) => <mesh key={c} position={[0.05, 0.42 + y - 0.02, -0.3]} rotation-y={i * 0.25}><boxGeometry args={[0.3, 0.04, 0.22]} /><meshStandardMaterial color={c} roughness={0.8} /></mesh>)}
        <mesh position={[-0.12, 0.5, 0.3]}><cylinderGeometry args={[0.045, 0.04, 0.1, 16]} /><meshStandardMaterial color="#f4f2ee" roughness={0.3} /></mesh>
        <mesh position={[0.15, 0.46, 0.25]} scale={[1, 0.35, 0.7]}><sphereGeometry args={[0.09, 14, 10]} /><meshStandardMaterial color="#2b2d31" roughness={0.5} /></mesh>
      </group>
      <group position={[23.72, 0.24, 85.85]}>
        <RoundedBox args={[0.46, 0.5, 0.46]} radius={0.03} position={[0, 0.25, 0]} material={timber} castShadow />
        <mesh position={[0, 0.62, 0]}><cylinderGeometry args={[0.02, 0.06, 0.24, 10]} /><meshStandardMaterial color="#c9a227" metalness={0.7} roughness={0.3} /></mesh>
        <mesh position={[0, 0.84, 0]}><cylinderGeometry args={[0.11, 0.17, 0.22, 20, 1, true]} /><meshStandardMaterial color="#fff3d6" emissive="#ffd9a0" emissiveIntensity={1.2} side={THREE.DoubleSide} /></mesh>
      </group>
      <group position={[36.4, 0.24, 91.55]}>
        <mesh position={[0, 0.25, 0]}><cylinderGeometry args={[0.22, 0.18, 0.5, 16]} /><meshStandardMaterial color="#e7dfd2" /></mesh>
        {Array.from({ length: 7 }, (_, i) => (
          <mesh key={i} position={[Math.cos(i) * 0.12, 0.85, Math.sin(i) * 0.12]} rotation={[Math.cos(i) * 0.5, 0, Math.sin(i) * 0.5]}>
            <coneGeometry args={[0.07, 0.8, 6]} /><meshStandardMaterial color="#3f6b35" roughness={0.9} />
          </mesh>
        ))}
      </group>

      {/* ---------- front path up to the gate, and the garden all round the house */}
      <mesh position={[30.1, 0.21, 73.5]} material={M.paving} receiveShadow><boxGeometry args={[2.2, 0.06, 13]} /></mesh>
      <Backyard />

      {/* ---------- facade: stone plinth, framed windows with sills, timber slat feature, entrance canopy + lamps, step */}
      {plinth.map(([w, d, x, z], i) => <mesh key={i} position={[x, 0.24 + 0.22, z]} material={stone} castShadow receiveShadow><boxGeometry args={[w, 0.44, d]} /></mesh>)}
      {FRAMES.map(([x, y, z, r, w, h], i) => (
        <group key={i} position={[x, y, z]} rotation-y={r}>
          {[[0, h / 2 + 0.04, w + 0.16, 0.08], [0, -h / 2 - 0.04, w + 0.16, 0.08]].map(([fy, , fw, fh], k) => <mesh key={k} position={[0, fy, 0.03]} material={frame}><boxGeometry args={[fw, fh, 0.06]} /></mesh>)}
          {[-1, 1].map(sx => <mesh key={sx} position={[sx * (w / 2 + 0.04), 0, 0.03]} material={frame}><boxGeometry args={[0.08, h, 0.06]} /></mesh>)}
          <mesh position={[0, 0, 0.02]} material={frame}><boxGeometry args={[0.04, h, 0.03]} /></mesh>
          <mesh position={[0, -h / 2 - 0.1, 0.1]} material={stone} castShadow><boxGeometry args={[w + 0.3, 0.05, 0.2]} /></mesh>
          {/* window box of flowers under the sill */}
          <mesh position={[0, -h / 2 - 0.24, 0.12]} material={timber}><boxGeometry args={[w * 0.8, 0.18, 0.18]} /></mesh>
          {Array.from({ length: 9 }, (_, j) => (
            <mesh key={j} position={[(j / 8 - 0.5) * w * 0.72, -h / 2 - 0.12, 0.12 + (j % 2) * 0.04]}><icosahedronGeometry args={[0.05, 0]} /><meshStandardMaterial color={['#e63946', '#ffb703', '#ff6fae'][j % 3]} roughness={0.7} /></mesh>
          ))}
        </group>
      ))}
      {Array.from({ length: 8 }, (_, i) => <mesh key={i} position={[27.55 + i * 0.15, 1.9, Z0 - 0.17]} material={timber} castShadow><boxGeometry args={[0.08, 3.1, 0.05]} /></mesh>)}
      <group position={[(DOOR.x0 + DOOR.x1) / 2, 2.78, Z0 - 0.6]}>
        <mesh material={M.concrete} castShadow receiveShadow><boxGeometry args={[3.4, 0.1, 1.2]} /></mesh>
        <mesh position={[0, -0.055, 0]}><boxGeometry args={[3.2, 0.01, 1.0]} /><meshStandardMaterial color="#fff3d6" emissive="#ffd9a0" emissiveIntensity={0.6} /></mesh>
      </group>
      {[DOOR.x0 - 0.25, DOOR.x1 + 0.25].map(x => (
        <group key={x} position={[x, 2.05, Z0 - 0.2]}>
          <mesh><boxGeometry args={[0.14, 0.3, 0.1]} /><meshStandardMaterial color="#1b1c20" metalness={0.5} roughness={0.4} /></mesh>
          <mesh position={[0, 0, -0.051]}><planeGeometry args={[0.09, 0.22]} /><meshStandardMaterial color="#fff3d6" emissive="#ffc978" emissiveIntensity={2.4} toneMapped={false} side={THREE.DoubleSide} /></mesh>
        </group>
      ))}
      <mesh position={[(DOOR.x0 + DOOR.x1) / 2, 0.27, Z0 - 0.45]} material={stone} receiveShadow><boxGeometry args={[2.8, 0.06, 0.9]} /></mesh>
      <mesh position={[(DOOR.x0 + DOOR.x1) / 2, 0.305, Z0 - 0.45]}><boxGeometry args={[1.2, 0.012, 0.6]} /><meshStandardMaterial color="#3a2a20" roughness={1} /></mesh>

      {/* ---------- colliders */}
      <RigidBody type="fixed" colliders={false}>
        {walls.map(([w, h, d, x, y, z], i) => <CuboidCollider key={i} args={[w / 2, h / 2, d / 2]} position={[x, y, z]} />)}
        <CuboidCollider args={[(X1 - X0) / 2 + 0.6, 0.2, (Z1 - Z0) / 2 + 0.6]} position={[cx, H + 0.2, cz]} />
        <CuboidCollider args={[(X1 - X0) / 2, 0.12, (Z1 - Z0) / 2]} position={[cx, 0.12, cz]} />
        <CuboidCollider args={[1.05, 0.42, 0.46]} position={[30, 0.66, 91.28]} />
        <CuboidCollider args={[0.2, 0.6, 1.2]} position={[X1 - 0.35, 1.5, 87.6]} />
        <CuboidCollider args={[0.45, 0.4, 1.3]} position={[23.62, 0.64, 84]} />
        <CuboidCollider args={[0.35, 0.22, 0.63]} position={[25.3, 0.46, 84]} />
        <CuboidCollider args={[0.23, 0.25, 0.23]} position={[23.72, 0.49, 85.85]} />
      </RigidBody>
    </group>
  );
}
