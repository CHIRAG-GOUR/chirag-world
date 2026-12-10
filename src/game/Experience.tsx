'use client';
// The 3D scene: renderer, physics world, city, player, camera and frame systems.
import { Suspense, useEffect, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { KeyboardControls } from '@react-three/drei';
import { Physics } from '@react-three/rapier';
import City from './world/City';
import Plaza from './world/Plaza';
import Districts from './world/Districts';
import Home from './world/Home';
import Car from './vehicle/Car';
import Waypoint from './systems/Waypoint';
import { Lighting, PostFX } from './world/Atmosphere';
import Player from './player/Player';
import CameraRig from './camera/CameraRig';
import { InteractionSystem, IntroCamera } from './systems/Systems';
import { useSession, useSettings } from './state/stores';
import { qualities } from './data/world';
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

/** Dynamic resolution: lowers the render scale when the frame rate sags, restores it when there is headroom. */
function AdaptiveResolution({ quality }: { quality: number }) {
  const setDpr = useThree(s => s.setDpr);
  const st = useRef({ t: 0, n: 0, dpr: 1, max: 1, up: 0, warm: 2, cap: 9, capT: 0 });
  useEffect(() => {
    const max = Math.min(quality, window.devicePixelRatio || 1); // never supersample past the screen
    Object.assign(st.current, { dpr: max, max, t: 0, n: 0, up: 0, warm: 2, cap: 9, capT: 0 });
    setDpr(max);
  }, [quality, setDpr]);
  useFrame((_, dt) => {
    const s = st.current;
    s.t += dt; s.n++;
    if (s.t < 1.5) return;
    const fps = s.n / s.t;
    s.t = 0; s.n = 0;
    if (s.warm > 0) { s.warm--; return; } // shader compiles / loading
    const min = Math.min(0.6, s.max);
    let next = s.dpr;
    if ((s.capT -= 1.5) <= 0) s.cap = 9; // retry a scale that failed only after ~30 s
    if (fps < 50) { next = Math.max(min, s.dpr - 0.15); s.up = 0; s.cap = s.dpr - 0.01; s.capT = 30; }
    else if (fps > 57 && s.dpr < Math.min(s.max, s.cap) && ++s.up >= 2) { next = Math.min(s.max, s.cap, s.dpr + 0.05); s.up = 0; }
    if (next !== s.dpr) { s.dpr = next; setDpr(next); }
  });
  return null;
}

function Ready() {
  useEffect(() => {
    if (useSession.getState().phase === 'loading') useSession.getState().setPhase('intro');
  }, []);
  return null;
}

export default function Experience() {
  const q = qualities[useSettings(s => s.quality)];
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
        <AdaptiveResolution quality={q.dpr} />
        <Lighting />
        <Suspense fallback={null}>
          {/* one physics step per rendered frame: kinematic car/player and the camera always agree (no judder) */}
          <Physics gravity={[0, -24, 0]} timeStep="vary" interpolate={false}>
            <City />
            <Plaza />
            <Districts />
            <Home />
            <Car />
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
