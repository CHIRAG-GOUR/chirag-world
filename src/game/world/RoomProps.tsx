'use client';
// Bedroom sports corner: a cricket bat leaning on the desk with a ball and an open kit bag beside it,
// a red heavy bag hanging from the ceiling with red gloves hung beside it (boxing activity comes later).
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { boxing, land, stepBag, PUNCH_HIT, PUNCH_LEN } from '../systems/boxing';
import * as THREE from 'three';
import { RoundedBox, Text } from '@react-three/drei';
import { FONT_UI } from './Plaza';
import { CuboidCollider, RigidBody } from '@react-three/rapier';

const FLOOR = 0.24, CEILING = 3.6;
const RED = '#c4161c';

/** Grained English-willow blade face with a black / red / gold sticker band (no brand wordmark). */
function bladeTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = '#e9cf98'; g.fillRect(0, 0, 128, 512);
  for (let x = 6; x < 128; x += 9 + Math.random() * 5) { g.fillStyle = 'rgba(150,105,50,0.22)'; g.fillRect(x, 0, 1.5, 512); }
  g.fillStyle = '#0c0c0c'; g.fillRect(0, 70, 128, 250);
  g.fillStyle = RED; g.beginPath(); g.moveTo(0, 120); g.lineTo(128, 80); g.lineTo(128, 140); g.lineTo(0, 200); g.fill();
  g.fillStyle = '#d4a63a'; g.fillRect(0, 214, 128, 6); g.fillRect(0, 300, 128, 4);
  g.fillStyle = RED; g.fillRect(14, 240, 100, 40);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function CricketBat() {
  const face = useMemo(() => (typeof document === 'undefined' ? null : bladeTexture()), []);
  const willow = useMemo(() => new THREE.MeshStandardMaterial({ color: '#e9cf98', roughness: 0.6 }), []);
  return (
    // standing on its toe beside the desk, face out, handle leaning back onto the desk top edge
    <group position={[31.22, FLOOR, 91.1]} rotation-y={Math.PI / 2}>
      <group rotation-x={-0.15}>
        <RoundedBox args={[0.108, 0.56, 0.05]} radius={0.015} position={[0, 0.28, 0]} material={willow} castShadow />
        <mesh position={[0, 0.28, 0.0255]}><planeGeometry args={[0.1, 0.55]} /><meshStandardMaterial map={face} roughness={0.6} /></mesh>
        <mesh position={[0, 0.6, 0]}><cylinderGeometry args={[0.02, 0.04, 0.08, 12]} /><meshStandardMaterial color="#e9cf98" roughness={0.6} /></mesh>
        <mesh position={[0, 0.79, 0]} castShadow><cylinderGeometry args={[0.018, 0.018, 0.3, 14]} /><meshStandardMaterial color="#111111" roughness={0.9} /></mesh>
        {[0.69, 0.75, 0.81, 0.87].map(y => <mesh key={y} position={[0, y, 0]}><torusGeometry args={[0.0185, 0.003, 6, 16]} /><meshStandardMaterial color={RED} roughness={0.8} /></mesh>)}
      </group>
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

/** First-person gloves while boxing: guard up at the bottom of the view, jab out to the bag and back. */
function FirstPersonGloves() {
  const g = useRef<(THREE.Group | null)[]>([]);
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera }, dt) => {
    for (const side of [0, 1]) {
      const o = g.current[side];
      if (!o) continue;
      o.visible = boxing.active;
      if (!boxing.active) continue;
      const before = boxing.punchT[side];
      const t = (boxing.punchT[side] = before + dt);
      if (before < PUNCH_HIT && t >= PUNCH_HIT) land(side);
      // out fast, back slower
      const k = t < PUNCH_HIT ? t / PUNCH_HIT : t < PUNCH_LEN ? 1 - (t - PUNCH_HIT) / (PUNCH_LEN - PUNCH_HIT) : 0;
      const e = k * k * (3 - 2 * k), sx = side ? 1 : -1;
      const bob = Math.sin(performance.now() / 260 + side * 1.7) * 0.012 * (1 - e);
      v.set(sx * (0.19 - 0.12 * e), -0.17 + 0.07 * e + bob, -0.5 - 0.55 * e);
      o.position.copy(camera.position).add(v.applyQuaternion(camera.quaternion));
      o.quaternion.copy(camera.quaternion);
      o.rotateY(Math.PI); o.rotateZ(sx * (0.35 - 0.3 * e)); o.rotateX(-0.25 + 0.2 * e);
    }
  });
  return <>{[0, 1].map(s => <group key={s} ref={el => { g.current[s] = el; }} visible={false}><BoxingGlove position={[0, -0.05, 0]} ry={0} flip={s ? 1 : -1} /></group>)}</>;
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
      <FirstPersonGloves />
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
