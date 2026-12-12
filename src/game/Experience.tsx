'use client';
// The 3D scene: renderer, physics world, city, player, camera and frame systems.
import './draco'; // must run before the model modules below start their preloads
import { Suspense, useEffect, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { KeyboardControls, PerformanceMonitor } from '@react-three/drei';
import { Physics } from '@react-three/rapier';
import City from './world/City';
import Plaza from './world/Plaza';
import Districts from './world/Districts';
import Landmarks from './world/Landmarks';
import Home from './world/Home';
import Car from './vehicle/Car';
import Bike from './vehicle/Bike';
import Waypoint from './systems/Waypoint';
import { Lighting, PostFX } from './world/Atmosphere';
import Player from './player/Player';
import CameraRig from './camera/CameraRig';
import { InteractionSystem, IntroCamera } from './systems/Systems';
import { useSession, useSettings } from './state/stores';
import { qualities, QUALITY_ORDER } from './data/world';
import { runtime } from './player/runtime';

const keyMap = [
  { name: 'forward', keys: ['KeyW', 'ArrowUp'] },
  { name: 'back', keys: ['KeyS', 'ArrowDown'] },
  { name: 'left', keys: ['KeyA', 'ArrowLeft'] },
  { name: 'right', keys: ['KeyD', 'ArrowRight'] },
  { name: 'sprint', keys: ['ShiftLeft', 'ShiftRight'] },
  { name: 'jump', keys: ['Space'] },
];

/** Low quality skips the composer, so the renderer does the tone mapping itself. */
function RendererSettings() {
  const get = useThree(s => s.get);
  const q = useSettings(s => s.quality);
  useEffect(() => {
    const { gl } = get();
    gl.toneMapping = q === 'low' ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
    gl.toneMappingExposure = 1;
    if (process.env.NODE_ENV !== 'production') Object.assign(window, { __r3f: get, __runtime: runtime }); // dev-only inspection
  }, [get, q]);
  return null;
}

/** Compile every shader before the intro starts, so the first seconds of play don't hitch. */
/** Vehicle cameras sit metres from any surface: a farther near plane there buys depth precision (no distant z-fighting). */
function DepthRange() {
  useFrame(({ camera }) => {
    const near = runtime.driving ? 0.5 : 0.25;
    if (camera.near !== near) { camera.near = near; camera.updateProjectionMatrix(); }
  });
  return null;
}

function Ready() {
  const get = useThree(s => s.get);
  useEffect(() => {
    const { gl, scene, camera } = get();
    const go = () => { if (useSession.getState().phase === 'loading') useSession.getState().setPhase('intro'); };
    gl.compileAsync(scene, camera).then(go, go);
  }, [get]);
  return null;
}

/**
 * Steps quality down one level when the frame rate stays low (unless the player chose a level by hand).
 * Only during the first seconds of play: a later switch recompiles every shader and would stall a drive.
 */
const CALIBRATE_MS = 25000;
function AutoQuality() {
  const calm = useRef(0); // ignore readings until this time: just after a change or a hidden tab
  const until = useRef(0);
  useEffect(() => {
    const onVis = () => { calm.current = performance.now() + 4000; };
    until.current = performance.now() + CALIBRATE_MS;
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);
  return (
    <PerformanceMonitor
      bounds={() => [34, 1000]}
      flipflops={Infinity}
      onDecline={() => {
        const s = useSettings.getState();
        const i = QUALITY_ORDER.indexOf(s.quality);
        const now = performance.now();
        if (!s.autoQuality || i <= 0 || document.hidden || now < calm.current || now > until.current) return;
        calm.current = performance.now() + 6000;
        s.set({ quality: QUALITY_ORDER[i - 1] });
      }}
    />
  );
}

export default function Experience() {
  const q = qualities[useSettings(s => s.quality)];
  const phase = useSession(st => st.phase);
  return (
    <KeyboardControls map={keyMap}>
      <Canvas
        shadows={q.shadows > 0}
        dpr={[Math.min(0.75, q.dpr), q.dpr]}
        camera={{ fov: 55, near: 0.25, far: q.drawDistance + 200, position: [0, 80, 200] }}
        gl={{ antialias: q.id === 'low', powerPreference: 'high-performance', stencil: false }}
        style={{ position: 'fixed', inset: 0 }}
      >
        <RendererSettings />
        {phase === 'playing' && <AutoQuality />}
        <DepthRange />
        <Lighting />
        <Suspense fallback={null}>
          {/* one physics step per rendered frame: kinematic car/player and the camera always agree (no judder) */}
          <Physics gravity={[0, -24, 0]} timeStep="vary" interpolate={false}>
            <City />
            <Plaza />
            <Districts />
            <Landmarks />
            <Home />
            <Car />
            <Bike />
            <Player />
            <CameraRig />
          </Physics>
          <Ready />
        </Suspense>
        <Waypoint />
        <InteractionSystem />
        <IntroCamera />
        <PostFX />
      </Canvas>
    </KeyboardControls>
  );
}
