'use client';
// Warm late-afternoon light: physical sky, sun with player-following shadows, matched fog,
// local reflection environment (no downloaded HDRI), and restrained post-processing.
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { Sky, Environment, Lightformer } from '@react-three/drei';
import { EffectComposer, N8AO, SMAA, Bloom, ToneMapping, Vignette, HueSaturation, BrightnessContrast } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { runtime } from '../player/runtime';
import { useSettings } from '../state/stores';
import { qualities } from '../data/world';

export const SUN_DIR = new THREE.Vector3(-0.5, 0.62, -0.6).normalize(); // bright afternoon sun from the north-west
const FOG = '#cfe2f0'; // clear sky-blue haze, far away only

export function Lighting() {
  const q = qualities[useSettings(s => s.quality)];
  const sun = useRef<THREE.DirectionalLight>(null);
  const get = useThree(s => s.get);

  useEffect(() => {
    const { scene, camera } = get();
    scene.fog = new THREE.Fog(FOG, q.drawDistance * 0.7, q.drawDistance * 1.25);
    scene.background = new THREE.Color(FOG);
    (camera as THREE.PerspectiveCamera).far = q.drawDistance + 200;
    camera.updateProjectionMatrix();
  }, [q.drawDistance, get]);

  useEffect(() => {
    const l = sun.current;
    if (!l) return;
    l.castShadow = q.shadows > 0;
    if (q.shadows) {
      l.shadow.mapSize.set(q.shadows, q.shadows);
      l.shadow.map?.dispose();
      l.shadow.map = null;
    }
  }, [q.shadows]);

  // Tight shadow frustum that follows the player. To stop shadow edges crawling, the centre is snapped to
  // whole shadow-map texels *in light space* (the light is tilted, so world-XZ snapping is not enough).
  const snap = useRef({ basis: new THREE.Matrix4(), inv: new THREE.Matrix4(), v: new THREE.Vector3() });
  useEffect(() => {
    const { basis, inv } = snap.current;
    const z = SUN_DIR.clone().negate(), x = new THREE.Vector3(0, 1, 0).cross(z).normalize(), y = z.clone().cross(x);
    basis.makeBasis(x, y, z);
    inv.copy(basis).invert();
  }, []);
  useFrame(() => {
    const l = sun.current;
    if (!l) return;
    const { basis, inv, v } = snap.current;
    const texel = 140 / (q.shadows || 1024);           // frustum is 140 m wide
    v.copy(runtime.viewer ?? runtime.position).applyMatrix4(inv);          // into light space
    v.x = Math.round(v.x / texel) * texel;
    v.y = Math.round(v.y / texel) * texel;
    v.applyMatrix4(basis);                               // back to world, now texel-aligned
    l.target.position.copy(v);
    l.position.copy(v).addScaledVector(SUN_DIR, 120);
    l.target.updateMatrixWorld();
  });

  return (
    <>
      <Sky distance={4500} sunPosition={SUN_DIR.toArray()} turbidity={2.4} rayleigh={1.9} mieCoefficient={0.004} mieDirectionalG={0.85} />
      <hemisphereLight args={['#d6ecff', '#6e5a40', 0.6]} />
      <directionalLight
        ref={sun}
        color="#fff0d6"
        intensity={4.2}
        castShadow
        shadow-bias={-0.00025}
        shadow-normalBias={0.04}
        shadow-camera-left={-70}
        shadow-camera-right={70}
        shadow-camera-top={70}
        shadow-camera-bottom={-70}
        shadow-camera-near={1}
        shadow-camera-far={320}
      />
      {/* reflection environment: soft sky dome + warm sun card, rendered once */}
      <Environment resolution={256} frames={1} environmentIntensity={0.55}>
        <mesh scale={100}>
          <sphereGeometry args={[1, 32, 16]} />
          <meshBasicMaterial side={THREE.BackSide} color="#bcd3e0" />
        </mesh>
        <Lightformer form="rect" intensity={2.2} color="#fff1dc" position={[0, 40, 0]} scale={[120, 120, 1]} rotation-x={Math.PI / 2} />
        <Lightformer form="circle" intensity={6} color="#ffd9a3" position={SUN_DIR.clone().multiplyScalar(60).toArray()} scale={18} />
        <Lightformer form="rect" intensity={0.8} color="#cdbfa8" position={[0, -10, 0]} scale={[200, 200, 1]} rotation-x={-Math.PI / 2} />
      </Environment>
    </>
  );
}

export function PostFX() {
  const q = qualities[useSettings(s => s.quality)];
  if (q.id === 'low') return null; // renderer tone mapping only
  return (
    <EffectComposer multisampling={q.id === 'ultra' ? 4 : 0} enableNormalPass={false}>
      {q.ao !== 'off' ? (
        <N8AO aoRadius={2.2} distanceFalloff={1} intensity={q.ao === 'ultra' ? 2.6 : 2.2} halfRes={q.ao === 'half'} quality={q.ao === 'ultra' ? 'high' : 'medium'} color="#2b241c" />
      ) : <></>}
      {q.bloom ? <Bloom intensity={0.22} luminanceThreshold={1.1} luminanceSmoothing={0.2} mipmapBlur /> : <></>}
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      {/* ACES flattens colour: win back a little saturation, keep contrast gentle (softer shadows, natural skin) */}
      <HueSaturation saturation={0.1} />
      <BrightnessContrast brightness={0.015} contrast={0.04} />
      <Vignette offset={0.4} darkness={0.14} />
      {q.smaa ? <SMAA /> : <></>}
    </EffectComposer>
  );
}
