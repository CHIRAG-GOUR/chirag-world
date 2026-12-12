'use client';
// Bedroom sports corner: a cricket bat leaning on the desk with a ball and an open kit bag beside it,
// a red heavy bag hanging from the ceiling with red gloves hung beside it (press E to box).
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { boxing, stepBag, stepPunch } from '../systems/boxing';
import { runtime } from '../player/runtime';
import * as THREE from 'three';
import { RoundedBox, Text } from '@react-three/drei';
import { FONT_UI } from './Plaza';
import { CuboidCollider, RigidBody } from '@react-three/rapier';

const FLOOR = 0.24, CEILING = 3.6;
const RED = '#c4161c';

const PURPLE = '#6d3fc0';
const BLADE = { W: 0.108, L: 0.56 }; // blade width and length (m); toe at y = 0, face towards +z

/** Willow face with grain and an original purple / black / silver sticker (CHIRAG, no maker names). */
function bladeTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 1024; // top of canvas = shoulder end
  const g = c.getContext('2d')!;
  g.fillStyle = '#ecd9b0'; g.fillRect(0, 0, 256, 1024);
  for (let x = 8; x < 256; x += 14 + Math.random() * 8) { g.fillStyle = 'rgba(160,120,70,0.18)'; g.fillRect(x, 0, 2, 1024); }
  const y0 = 110, y1 = 600; // sticker band
  g.fillStyle = '#e9eaee'; g.fillRect(0, y0, 256, y1 - y0);
  g.fillStyle = '#121214';
  g.beginPath(); g.moveTo(0, y0); g.lineTo(256, y0); g.lineTo(256, y0 + 120); g.lineTo(0, y0 + 260); g.fill();
  g.beginPath(); g.moveTo(0, y1 - 150); g.lineTo(256, y1 - 260); g.lineTo(256, y1); g.lineTo(0, y1); g.fill();
  g.fillStyle = PURPLE;
  g.beginPath(); g.moveTo(0, y0 + 230); g.lineTo(70, y0 + 190); g.lineTo(40, y1 - 90); g.lineTo(0, y1 - 60); g.fill();
  g.beginPath(); g.moveTo(256, y0 + 100); g.lineTo(200, y0 + 170); g.lineTo(230, y1 - 200); g.lineTo(256, y1 - 240); g.fill();
  // big silver block letters reading up the blade, black outline
  g.save(); g.translate(128, (y0 + y1) / 2); g.rotate(-Math.PI / 2);
  g.font = '900 118px Arial Black, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 14; g.strokeStyle = '#0b0b0c'; g.strokeText('CHIRAG', 0, 4);
  const grad = g.createLinearGradient(0, -60, 0, 60); grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.5, '#b9bcc4'); grad.addColorStop(1, '#f4f4f6');
  g.fillStyle = grad; g.fillText('CHIRAG', 0, 4);
  g.restore();
  // small label strip under the sticker
  g.fillStyle = '#121214'; g.fillRect(40, y1 + 10, 176, 40);
  g.fillStyle = PURPLE; g.fillRect(40, y1 + 10, 10, 40);
  g.fillStyle = '#e9eaee'; g.font = 'bold 22px Arial, sans-serif'; g.textAlign = 'center'; g.fillText('STRIKER', 133, y1 + 38);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** Blade lofted from cross-sections: flat face, edges, and a back spine deepest at the sweet spot; rounded toe and shoulders. */
function bladeGeometry() {
  const { W, L } = BLADE, RINGS = 28, P = 16;
  const back: number[] = [], face: number[] = [], faceUv: number[] = [], bIdx: number[] = [], fIdx: number[] = [];
  const half: number[] = [];
  for (let i = 0; i <= RINGS; i++) {
    const t = i / RINGS, y = t * L;
    const shoulder = t > 0.86 ? Math.sqrt(Math.max(0, 1 - ((t - 0.86) / 0.14) ** 2)) * 0.75 + 0.25 : 1;
    const toe = t < 0.05 ? 0.9 + 0.1 * Math.sin((t / 0.05) * Math.PI / 2) : 1;
    const w = (W / 2) * toe * (0.35 + 0.65 * shoulder); half.push(w);
    const edge = (0.037 - 0.01 * t) * toe * (0.5 + 0.5 * shoulder);
    const spine = (0.03 + 0.033 * Math.exp(-(((t - 0.3) / 0.28) ** 2))) * toe * (0.45 + 0.55 * shoulder);
    for (let k = 0; k < P; k++) {
      const a = k / (P - 1), sn = Math.sin(Math.PI * a);
      back.push(w * Math.cos(Math.PI * a), y, -(edge * 0.55 + (edge * 0.45) * Math.sqrt(sn) + (spine - edge) * sn ** 2.4));
    }
    face.push(w, y, 0, -w, y, 0);
    faceUv.push(0.5 + w / W, t, 0.5 - w / W, t);
  }
  // close the edges back onto the face corners: first/last back points share x with the face corners
  for (let i = 0; i < RINGS; i++) {
    for (let k = 0; k < P - 1; k++) { const a = i * P + k, b = a + P; bIdx.push(a, b, a + 1, a + 1, b, b + 1); }
    const a = i * 2, b = a + 2; fIdx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const join = (pts: number[], idx: number[], uv?: number[]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  };
  // side walls: face corner → first/last back point, per ring
  const side: number[] = [], sIdx: number[] = [];
  for (let i = 0; i <= RINGS; i++) {
    const w = half[i], y = (i / RINGS) * BLADE.L, r = back.slice(i * P * 3, i * P * 3 + 3), l = back.slice((i * P + P - 1) * 3, (i * P + P) * 3);
    side.push(w, y, 0, ...r, -w, y, 0, ...l);
  }
  for (let i = 0; i < RINGS; i++) { const a = i * 4, b = a + 4; sIdx.push(a, a + 1, b, a + 1, b + 1, b, a + 2, b + 2, a + 3, a + 3, b + 2, b + 3); }
  // toe and shoulder caps (fans over the last ring)
  const cap = (i: number, flip: boolean) => {
    const ring = back.slice(i * P * 3, (i + 1) * P * 3), y = (i / RINGS) * BLADE.L;
    const pts = [0, y, -0.01, half[i], y, 0, ...ring, -half[i], y, 0], idx: number[] = [];
    for (let k = 1; k < P + 2; k++) idx.push(...(flip ? [0, k + 1, k] : [0, k, k + 1]));
    return join(pts, idx);
  };
  return { back: join(back, bIdx), face: join(face, fIdx, faceUv), side: join(side, sIdx), toe: cap(0, false), top: cap(RINGS, true) };
}

/** Grip ribbing: purple with darker spiral bands. */
function gripTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = PURPLE; g.fillRect(0, 0, 64, 256);
  g.strokeStyle = 'rgba(40,10,80,0.45)'; g.lineWidth = 3;
  for (let y = -64; y < 320; y += 12) { g.beginPath(); g.moveTo(0, y); g.lineTo(64, y + 24); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 2);
  return t;
}

/** Full-size bat (blade 0.56 m + handle 0.3 m), toe at the group origin, face towards +z. */
export function CricketBatModel() {
  const parts = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const willow = new THREE.MeshStandardMaterial({ color: '#e6cf9f', roughness: 0.55 });
    return {
      geo: bladeGeometry(), willow,
      face: new THREE.MeshStandardMaterial({ map: bladeTexture(), roughness: 0.5, side: THREE.DoubleSide }),
      grip: new THREE.MeshStandardMaterial({ map: gripTexture(), roughness: 0.85 }),
    };
  }, []);
  if (!parts) return null;
  const { geo, willow, face, grip } = parts, L = BLADE.L;
  return (
    <group>
      <mesh geometry={geo.back} material={willow} castShadow />
      <mesh geometry={geo.side} material={willow} />
      <mesh geometry={geo.toe} material={willow} />
      <mesh geometry={geo.top} material={willow} />
      <mesh geometry={geo.face} material={face} />
      {/* splice tapering into the cane handle */}
      <mesh position={[0, L + 0.03, -0.014]} material={willow}><cylinderGeometry args={[0.018, 0.026, 0.08, 16]} /></mesh>
      <mesh position={[0, L + 0.075, -0.014]}><cylinderGeometry args={[0.0175, 0.0175, 0.02, 16]} /><meshStandardMaterial color="#1a1a1a" roughness={0.9} /></mesh>
      <mesh position={[0, L + 0.215, -0.014]} material={grip} castShadow><cylinderGeometry args={[0.0195, 0.019, 0.27, 20]} /></mesh>
      <mesh position={[0, L + 0.35, -0.014]} material={grip}><sphereGeometry args={[0.0195, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
    </group>
  );
}

function CricketBat() {
  return (
    // standing on its toe beside the desk, face out, handle leaning back onto the desk top edge
    <group position={[31.22, FLOOR, 91.1]} rotation-y={Math.PI / 2}>
      <group rotation-x={-0.15}><CricketBatModel /></group>
    </group>
  );
}

function CricketBall({ position }: { position: [number, number, number] }) {
  return (
    <group position={position} rotation={[0.4, 0.8, 0]}>
      <mesh castShadow><sphereGeometry args={[0.036, 20, 14]} /><meshStandardMaterial color="#8e1116" roughness={0.35} /></mesh>
      <mesh rotation-x={Math.PI / 2}><torusGeometry args={[0.0362, 0.0018, 6, 32]} /><meshStandardMaterial color="#f1e7d0" roughness={0.6} /></mesh>
    </group>
  );
}

/** Open wheelie kit bag: lid folded back on the floor, pads, gloves, helmet and a spare bat inside. */
function KitBag() {
  const navy = useMemo(() => new THREE.MeshStandardMaterial({ color: '#1b2233', roughness: 0.85 }), []);
  const pad = useMemo(() => new THREE.MeshStandardMaterial({ color: '#f3f1ea', roughness: 0.7 }), []);
  return (
    <group position={[32.05, FLOOR, 91.3]}>
      {/* tub (open top): floor + four walls */}
      <mesh position={[0, 0.02, 0]} material={navy}><boxGeometry args={[0.86, 0.04, 0.34]} /></mesh>
      {[[0, 0.15, 0.165, 0.86, 0.3, 0.02], [0, 0.15, -0.165, 0.86, 0.3, 0.02], [0.42, 0.15, 0, 0.02, 0.3, 0.34], [-0.42, 0.15, 0, 0.02, 0.3, 0.34]].map(([x, y, z, w, h, d], i) => (
        <mesh key={i} position={[x, y, z]} material={navy} castShadow><boxGeometry args={[w, h, d]} /></mesh>
      ))}
      <mesh position={[0, 0.27, 0.168]}><boxGeometry args={[0.8, 0.025, 0.005]} /><meshStandardMaterial color={RED} /></mesh>
      {/* lid flopped open toward the room */}
      <mesh position={[0, 0.012, -0.36]} material={navy}><boxGeometry args={[0.86, 0.025, 0.36]} /></mesh>
      {/* wheels */}
      {[-0.13, 0.13].map(z => <mesh key={z} position={[0.43, 0.04, z]} rotation-z={Math.PI / 2}><cylinderGeometry args={[0.04, 0.04, 0.03, 14]} /><meshStandardMaterial color="#111" /></mesh>)}
      {/* batting pads lying in the bag */}
      {[-0.07, 0.07].map(z => (
        <group key={z} position={[-0.12, 0.2, z]} rotation-z={-0.2}>
          <RoundedBox args={[0.5, 0.05, 0.13]} radius={0.02} material={pad} />
          {[-0.15, -0.05, 0.05, 0.15].map(x => <mesh key={x} position={[x, 0.028, 0]}><boxGeometry args={[0.03, 0.01, 0.12]} /><meshStandardMaterial color="#e2ddd0" /></mesh>)}
        </group>
      ))}
      {/* helmet */}
      <group position={[0.26, 0.3, 0]} rotation={[0, 0.5, -0.3]}>
        <mesh><sphereGeometry args={[0.11, 18, 12, 0, Math.PI * 2, 0, Math.PI / 1.8]} /><meshStandardMaterial color="#1e3a8a" roughness={0.4} /></mesh>
        {[0, 0.03, 0.06].map(y => <mesh key={y} position={[0, -0.02 - y, 0]} rotation-x={Math.PI / 2}><torusGeometry args={[0.105, 0.004, 4, 20, Math.PI]} /><meshStandardMaterial color="#9ca3af" metalness={0.8} roughness={0.3} /></mesh>)}
      </group>
      {/* batting gloves */}
      {[0.05, 0.13].map((x, i) => <RoundedBox key={x} args={[0.09, 0.05, 0.12]} radius={0.02} position={[x, 0.28 + i * 0.02, -0.05]} rotation-y={0.4 * i}><meshStandardMaterial color="#f3f1ea" roughness={0.7} /></RoundedBox>)}
      {/* spare bat handle poking out */}
      <mesh position={[-0.36, 0.33, 0.1]} rotation-z={-1.1}><cylinderGeometry args={[0.018, 0.018, 0.28, 10]} /><meshStandardMaterial color="#111" roughness={0.9} /></mesh>
    </group>
  );
}

/** Red heavy bag on a chain from a ceiling mount. */
function PunchingBag() {
  const leather = useMemo(() => new THREE.MeshStandardMaterial({ color: RED, roughness: 0.38, metalness: 0.05 }), []);
  const steel = useMemo(() => new THREE.MeshStandardMaterial({ color: '#9ca3af', metalness: 0.85, roughness: 0.3 }), []);
  const bagBottom = FLOOR + 0.75, bagH = 1.15, top = bagBottom + bagH;
  const swing = useRef<THREE.Group>(null), hook = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    stepBag(Math.min(dt, 0.05));
    if (swing.current) swing.current.rotation.set(boxing.swing.x, 0, boxing.swing.z);
    if (hook.current) hook.current.visible = !boxing.active; // the gloves are on Chirag's hands while boxing
  });
  return (
    <group position={[33.8, 0, 84.6]}>
      <mesh position={[0, CEILING - 0.03, 0]} material={steel}><cylinderGeometry args={[0.09, 0.09, 0.05, 16]} /></mesh>
      {/* everything below the ceiling mount swings about it */}
      <group position={[0, CEILING, 0]}><group ref={swing}><group position={[0, -CEILING, 0]}>
      <mesh position={[0, (CEILING + top + 0.28) / 2, 0]} material={steel}><cylinderGeometry args={[0.008, 0.008, CEILING - top - 0.28, 6]} /></mesh>
      {[0, 1, 2, 3].map(i => (
        <mesh key={i} position={[Math.cos(i * Math.PI / 2) * 0.08, top + 0.14, Math.sin(i * Math.PI / 2) * 0.08]} rotation={[Math.sin(i * Math.PI / 2) * 0.5, 0, -Math.cos(i * Math.PI / 2) * 0.5]} material={steel}>
          <cylinderGeometry args={[0.005, 0.005, 0.32, 5]} />
        </mesh>
      ))}
      <mesh position={[0, top - 0.02, 0]} material={leather} castShadow><cylinderGeometry args={[0.16, 0.18, 0.06, 24]} /></mesh>
      <mesh position={[0, bagBottom + bagH / 2, 0]} material={leather} castShadow><capsuleGeometry args={[0.18, bagH - 0.36, 6, 24]} /></mesh>
      {[0.25, 0.75].map(f => <mesh key={f} position={[0, bagBottom + bagH * f, 0]}><torusGeometry args={[0.182, 0.006, 6, 32]} /><meshStandardMaterial color="#111" /></mesh>)}
      <mesh position={[0, bagBottom + bagH * 0.5, 0.181]}><planeGeometry args={[0.16, 0.24]} /><meshStandardMaterial color="#111" roughness={0.5} /></mesh>
      {/* the gloves hang by their laces from a hook bar on the chain */}
      <mesh position={[0, top + 0.62, 0]} rotation-z={Math.PI / 2} material={steel}><cylinderGeometry args={[0.008, 0.008, 0.64, 6]} /></mesh>
      <group ref={hook}>
        {([-1, 1] as const).map(s => (
          <group key={s} position={[s * 0.3, top + 0.62, 0]}>
            <mesh position={[0, -0.12, 0]}><cylinderGeometry args={[0.003, 0.003, 0.24, 4]} /><meshStandardMaterial color="#f4f4f4" /></mesh>
            <group position={[0, -0.24, 0]} rotation={[Math.PI / 2, 0, s * 0.08]}><BoxingGlove position={[0, -0.05, 0.12]} ry={0} flip={s} /></group>
          </group>
        ))}
      </group>
      </group></group></group>
    </group>
  );
}

/** While boxing the gloves sit on Chirag's fists: each follows its hand bone, pointing wrist → knuckles. */
function HandGloves() {
  const g = useRef<(THREE.Group | null)[]>([]);
  const tmp = useMemo(() => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), z: new THREE.Vector3(0, 0, 1) }), []);
  useFrame((_, dt) => {
    stepPunch(Math.min(dt, 0.05));
    for (const side of [0, 1]) {
      const o = g.current[side], hand = runtime.hands[side];
      if (!o) continue;
      o.visible = boxing.active && !!hand;
      if (!o.visible || !hand) continue;
      const knuckle = hand.getObjectByName(side ? 'middle_01_r' : 'middle_01_l');
      hand.getWorldPosition(tmp.a);
      if (knuckle) knuckle.getWorldPosition(tmp.b); else tmp.b.copy(tmp.a).setY(tmp.a.y - 0.08);
      o.position.copy(tmp.a);
      o.quaternion.setFromUnitVectors(tmp.z, tmp.b.sub(tmp.a).normalize());
    }
  });
  return <>{[0, 1].map(s => <group key={s} ref={el => { g.current[s] = el; }} visible={false}><BoxingGlove position={[0, -0.055, 0.03]} ry={0} flip={s ? -1 : 1} /></group>)}</>;
}

function BoxingGlove({ position, ry, flip = 1 }: { position: [number, number, number]; ry: number; flip?: 1 | -1 }) {
  const leather = useMemo(() => new THREE.MeshStandardMaterial({ color: RED, roughness: 0.3, metalness: 0.05 }), []);
  return (
    <group position={position} rotation-y={ry}>
      <mesh position={[0, 0.055, 0.02]} scale={[0.065, 0.055, 0.085]} material={leather} castShadow><sphereGeometry args={[1, 20, 14]} /></mesh>
      <mesh position={[0.06 * flip, 0.05, 0.03]} rotation-x={Math.PI / 2} material={leather}><capsuleGeometry args={[0.022, 0.05, 4, 10]} /></mesh>
      <mesh position={[0, 0.05, -0.085]} rotation-x={Math.PI / 2} material={leather}><cylinderGeometry args={[0.05, 0.055, 0.08, 18]} /></mesh>
      <mesh position={[0, 0.05, -0.075]} rotation-x={Math.PI / 2}><cylinderGeometry args={[0.052, 0.052, 0.03, 18]} /><meshStandardMaterial color="#f4f4f4" roughness={0.6} /></mesh>
    </group>
  );
}

/** Red mailbox outside the front door: press E to get in touch. */
function Mailbox() {
  return (
    <group position={[31.6, 0, 78.9]}>
      <mesh position={[0, 0.5, 0]} castShadow><boxGeometry args={[0.08, 1, 0.08]} /><meshStandardMaterial color="#2a2522" roughness={0.6} /></mesh>
      <mesh position={[0, 1.12, 0]} rotation-z={Math.PI / 2} castShadow><cylinderGeometry args={[0.17, 0.17, 0.5, 20, 1, false, 0, Math.PI]} /><meshStandardMaterial color="#c0392b" roughness={0.45} side={THREE.DoubleSide} /></mesh>
      <mesh position={[0, 1.02, 0]} castShadow><boxGeometry args={[0.5, 0.2, 0.34]} /><meshStandardMaterial color="#c0392b" roughness={0.45} /></mesh>
      <mesh position={[0.18, 1.22, 0.18]}><boxGeometry args={[0.03, 0.22, 0.05]} /><meshStandardMaterial color="#f2c14e" metalness={0.5} roughness={0.3} /></mesh>
      <Text font={FONT_UI} fontSize={0.07} color="#f6f3ec" position={[0, 1.04, -0.172]} rotation-y={Math.PI} anchorX="center" anchorY="middle" letterSpacing={0.12}>CONTACT · PRESS E</Text>
    </group>
  );
}

export default function RoomProps() {
  return (
    <group>
      <Mailbox />
      <HandGloves />
      <CricketBat />
      <CricketBall position={[31.45, FLOOR + 0.036, 90.78]} />
      <KitBag />
      <PunchingBag />
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[0.2, 0.6, 0.2]} position={[33.8, FLOOR + 1.35, 84.6]} />
        <CuboidCollider args={[0.45, 0.17, 0.2]} position={[32.05, FLOOR + 0.17, 91.3]} />
      </RigidBody>
    </group>
  );
}
