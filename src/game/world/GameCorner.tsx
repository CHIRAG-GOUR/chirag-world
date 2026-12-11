'use client';
// East-wall game corner: wall TV over a media console with a PS5-style console, and a bean bag in front.
// Sitting on the bean bag (E) plays Chirag's arcade live on the TV: the page is an iframe placed on the screen.
import { useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Html, RoundedBox, Text, useTexture } from '@react-three/drei';
import { RigidBody, CuboidCollider, CylinderCollider } from '@react-three/rapier';
import { FONT_UI } from './Plaza';
import { runtime, HOME } from '../player/runtime';
import { GAME_URL } from '../data/interactables';

const FLOOR = 0.24;
export const TV = { x: 36.8, y: 1.66, z: 90.0, w: 1.76, h: 0.99 }; // screen centre on the east wall, facing -x

const white = new THREE.MeshStandardMaterial({ color: '#f4f5f7', roughness: 0.35 });
const black = new THREE.MeshStandardMaterial({ color: '#141518', roughness: 0.4, metalness: 0.2 });
const glow = new THREE.MeshStandardMaterial({ color: '#7fb4ff', emissive: '#3f8cff', emissiveIntensity: 2.4, toneMapped: false });

/** True while the player sits on the bean bag (polled; the flag lives in runtime). */
function useGaming() {
  const [on, setOn] = useState(false);
  useFrame(() => { if (runtime.gaming !== on) setOn(runtime.gaming); });
  return on;
}

function Controller() {
  return (
    <group>
      <RoundedBox args={[0.15, 0.032, 0.07]} radius={0.014} material={white} castShadow />
      {[-0.055, 0.055].map(x => <mesh key={x} position={[x, -0.008, 0.045]} rotation-x={Math.PI / 2 - 0.35} material={white}><capsuleGeometry args={[0.02, 0.05, 4, 10]} /></mesh>)}
      <RoundedBox args={[0.06, 0.006, 0.036]} radius={0.003} position={[0, 0.017, -0.006]} material={black} />
      {[-0.03, 0.03].map(x => <mesh key={x} position={[x, 0.018, 0.022]} material={black}><cylinderGeometry args={[0.009, 0.009, 0.01, 12]} /></mesh>)}
      <mesh position={[0, 0.017, -0.026]} material={glow}><boxGeometry args={[0.05, 0.003, 0.004]} /></mesh>
    </group>
  );
}

/** Rests on the bean bag; while playing it sits between Chirag's hands (follows the authored sit clip). */
function HeldController() {
  const g = useRef<THREE.Group>(null);
  const a = useRef(new THREE.Vector3()), b = useRef(new THREE.Vector3());
  useFrame(() => {
    const o = g.current, [l, r] = runtime.hands;
    if (!o) return;
    if (runtime.gaming && l && r) {
      l.getWorldPosition(a.current); r.getWorldPosition(b.current);
      o.position.copy(a.current).add(b.current).multiplyScalar(0.5);
      o.position.y += 0.02;
      o.rotation.set(0.35, runtime.facing + Math.PI, 0, 'YXZ'); // grips toward Chirag, top tilted up
    } else {
      o.position.set(HOME.bean.x + 0.25, FLOOR + 0.6, HOME.bean.z + 0.3);
      o.rotation.set(0, 0.6, 0);
    }
  });
  return <group ref={g}><Controller /></group>;
}

export default function GameCorner() {
  const poster = useTexture('/posters/chirag-the-game.jpg', (t) => { t.colorSpace = THREE.SRGBColorSpace; });
  const gaming = useGaming();
  const fabric = <meshStandardMaterial color="#2b4c9b" roughness={0.95} />;
  return (
    <group>
      {/* wall TV */}
      <group position={[TV.x, TV.y, TV.z]} rotation-y={-Math.PI / 2}>
        <RoundedBox args={[TV.w + 0.1, TV.h + 0.09, 0.06]} radius={0.015} position={[0, 0, -0.02]} material={black} />
        <mesh position={[0, 0, 0.012]}><planeGeometry args={[TV.w, TV.h]} /><meshBasicMaterial map={poster} toneMapped={false} color={gaming ? '#000000' : '#ffffff'} /></mesh>
        {gaming ? (
          // 1280×720 CSS px mapped onto the 1.76 m screen (1 px = distanceFactor / 400 m)
          <Html transform position={[0, 0, 0.016]} distanceFactor={(TV.w / 1280) * 400} zIndexRange={[10, 0]}>
            <iframe src={GAME_URL} title="Chirag: The Game" style={{ width: 1280, height: 720, border: 0, background: '#000' }}
              allow="autoplay; fullscreen; gamepad" onLoad={e => e.currentTarget.focus()} />
          </Html>
        ) : (
          <Text font={FONT_UI} fontSize={0.06} color="#e8d98a" position={[0, -TV.h / 2 - 0.09, 0.02]} anchorX="center" letterSpacing={0.16}>SIT ON THE BEAN BAG · PRESS E TO PLAY</Text>
        )}
      </group>

      {/* media console: soundbar on top, PS5-style console standing at its right end */}
      <group position={[36.56, FLOOR, 90]}>
        <RoundedBox args={[0.42, 0.45, 1.7]} radius={0.02} position={[0, 0.225, 0]} castShadow receiveShadow><meshStandardMaterial color="#2a2522" roughness={0.6} /></RoundedBox>
        {[-0.42, 0.42].map(z => <mesh key={z} position={[-0.212, 0.24, z]}><boxGeometry args={[0.004, 0.36, 0.8]} /><meshStandardMaterial color="#3a332e" roughness={0.5} /></mesh>)}
        <RoundedBox args={[0.09, 0.07, 0.9]} radius={0.02} position={[0.05, 0.49, -0.1]} material={black} />
        <group position={[0.02, 0.45, 0.66]}>
          {[-0.042, 0.042].map(z => <RoundedBox key={z} args={[0.27, 0.4, 0.022]} radius={0.01} position={[0, 0.2, z]} material={white} castShadow />)}
          <mesh position={[0, 0.195, 0]} material={black}><boxGeometry args={[0.24, 0.38, 0.062]} /></mesh>
          <mesh position={[-0.122, 0.195, 0]} material={glow}><boxGeometry args={[0.004, 0.34, 0.006]} /></mesh>
        </group>
      </group>

      {/* bean bag facing the TV (+x); Chirag sinks into it when he sits */}
      <group position={[HOME.bean.x, FLOOR, HOME.bean.z]}>
        <mesh position={[0, 0.27, 0]} scale={[1, 0.5, 1]} castShadow receiveShadow><sphereGeometry args={[0.56, 28, 18]} />{fabric}</mesh>
        <mesh position={[-0.36, 0.5, 0]} scale={[0.55, 0.95, 1]} rotation-z={-0.25} castShadow><sphereGeometry args={[0.48, 24, 16]} />{fabric}</mesh>
      </group>
      <HeldController />

      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[0.21, 0.4, 0.85]} position={[36.56, FLOOR + 0.4, 90]} />
        <CylinderCollider args={[0.35, 0.42]} position={[HOME.bean.x - 0.1, FLOOR + 0.35, HOME.bean.z]} />
      </RigidBody>
    </group>
  );
}
