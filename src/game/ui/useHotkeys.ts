'use client';
// Global hotkeys: E interact · Tab map · M minimap · C camera mode · Esc pause/close.
import { lockPointer } from '../camera/pointerLock';
import { useEffect } from 'react';
import { useProgress, useSession, useSettings, type CameraMode } from '../state/stores';
import { interactableById } from '../data/interactables';
import { runtime, HOME, ride } from '../player/runtime';
import { boxing, toggleBoxing } from '../systems/boxing';
import { notify } from '../systems/notify';
import * as THREE from 'three';

export function openInteractable(id: string) {
  const it = interactableById[id];
  if (!it || it.kind === 'zone') return;
  if (id === 'arcade') { toggleGaming(); return; }
  if (id === 'boxing') { if (!boxing.active) useProgress.getState().markInteracted(id); toggleBoxing(); return; }
  if (it.kind === 'action') {
    if (id === 'desk' && runtime.seated) { runtime.seated = false; runtime.standT = 0; runtime.cameraDistance = 4.2; }
    useProgress.getState().markInteracted(id);
    return;
  }
  useSession.getState().openPanel({ type: 'interactable', id });
  useProgress.getState().markInteracted(id);
}

/** Sit on the bean bag and play on the TV, or stand back up. Touch screens get the full-screen panel instead. */
export function toggleGaming() {
  if (runtime.gaming) { runtime.gaming = false; runtime.teleport = HOME.beanStand.clone(); return; }
  useProgress.getState().markInteracted('arcade');
  if (matchMedia('(pointer: coarse)').matches) { useSession.getState().openPanel({ type: 'interactable', id: 'arcade' }); return; }
  if (document.pointerLockElement) document.exitPointerLock();
  runtime.gaming = true;
}

const CAMERA_CYCLE: CameraMode[] = ['third', 'cinematic'];

/** F: get on the nearby bike or into the car, or step off / out on the left. */
export function toggleCar() {
  if (useSession.getState().panel) return;
  if (runtime.driving) {
    const v = ride(), bike = runtime.vehicle === 'bike';
    if (Math.abs(v.speed) > (bike ? 2 : 6)) { notify(bike ? 'Stop to get off' : 'Slow down to get out'); return; }
    runtime.driving = false;
    const side = new THREE.Vector3(Math.cos(v.yaw), 0, -Math.sin(v.yaw)).multiplyScalar(bike ? 0.9 : 2.4);
    runtime.teleport = v.position.clone().add(side).setY(v.position.y + 1.3);
    runtime.facing = v.yaw;
    return;
  }
  if (runtime.seated || runtime.standT >= 0) return;
  if (runtime.bikeNear) { runtime.vehicle = 'bike'; runtime.driving = true; return; }
  if (runtime.carNear) {
    runtime.vehicle = 'car';
    runtime.driving = true;
    useProgress.getState().markInteracted('car');
  }
}

export function useHotkeys() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useSession.getState();
      if (s.phase !== 'playing') return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')) return;
      // any key while playing re-engages mouse-look (Esc is the way out, so it never re-locks)
      if (e.code !== 'Escape' && !s.panel && !boxing.active && !runtime.gaming) lockPointer();
      switch (e.code) {
        case 'KeyE':
          if (!s.panel && s.nearest) openInteractable(s.nearest);
          break;
        case 'KeyF':
          toggleCar();
          break;
        case 'Tab':
          e.preventDefault();
          if (s.panel?.type === 'map') s.closePanel();
          else if (!s.panel || s.panel.type !== 'pause') s.openPanel({ type: 'map' });
          break;
        case 'KeyM':
          useSettings.getState().set({ minimap: !useSettings.getState().minimap });
          break;
        case 'KeyC': {
          const cur = useSettings.getState().cameraMode;
          useSettings.getState().set({ cameraMode: CAMERA_CYCLE[(CAMERA_CYCLE.indexOf(cur) + 1) % CAMERA_CYCLE.length] });
          break;
        }
        case 'Escape':
          if (boxing.active && !s.panel) toggleBoxing();
          else if (runtime.gaming && !s.panel) toggleGaming();
          else if (s.panel) s.closePanel();
          else s.openPanel({ type: 'pause' });
          break;
      }
    };
    // Browsers swallow Esc while the pointer is locked; losing the lock unexpectedly = pause.
    let wasLocked = false;
    const onLock = () => {
      const locked = !!document.pointerLockElement;
      const s = useSession.getState();
      // boxing and the arcade release the lock on purpose: that is not a pause
      if (wasLocked && !locked && s.phase === 'playing' && !s.panel && !boxing.active && !runtime.gaming) s.openPanel({ type: 'pause' });
      wasLocked = locked;
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('pointerlockchange', onLock);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerlockchange', onLock);
    };
  }, []);
}
