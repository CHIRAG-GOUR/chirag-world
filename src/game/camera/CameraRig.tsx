'use client';
// Third-person / first-person / cinematic camera with obstruction handling; in the car, chase or cockpit.
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { useRapier } from '@react-three/rapier';
import { runtime } from '../player/runtime';
import { touch } from '../player/touch';
import { useSession, useSettings } from '../state/stores';

const PITCH_MIN = -0.35, PITCH_MAX = 1.25;
const HEAD = 1.62;
const EYE = { x: 0.33, y: 1.05, z: -0.3 }; // driver's eye in the car frame (+x left, +z forward), over the left seat

export default function CameraRig() {
  const { camera, gl } = useThree();
  const { world, rapier } = useRapier();
  const smoothPos = useRef(new THREE.Vector3(0, 6, 42));
  const smoothTarget = useRef(new THREE.Vector3(0, 2, 33));
  const dragging = useRef(false);
  const zoomTarget = useRef(runtime.cameraDistance);
  const chaseRef = useRef({ dir: new THREE.Vector3(), target: new THREE.Vector3(), dist: 8, fov: 55, ray: null as null | InstanceType<typeof rapier.Ray>,
    yaw: 0, look: 0, lookSmooth: 0, lookT: 0, dt: 1 / 60, active: false, block: 0, blockT: 0 });

  // ---- input: pointer lock + mouse look, drag fallback, wheel zoom
  useEffect(() => {
    const el = gl.domElement;
    const look = (dx: number, dy: number) => {
      const { sensitivity, invertY } = useSettings.getState();
      const k = 0.0022 * sensitivity;
      if (runtime.driving) { // look around the car; hand tremor is filtered and the view springs back behind it
        const c = chaseRef.current;
        c.look = THREE.MathUtils.clamp(c.look - dx * k, -2.6, 2.6);
        c.lookT = performance.now();
        return;
      }
      runtime.cameraYaw -= dx * k;
      runtime.cameraPitch = THREE.MathUtils.clamp(runtime.cameraPitch + dy * k * (invertY ? -1 : 1), PITCH_MIN, PITCH_MAX);
    };
    const onMove = (e: MouseEvent) => {
      const s = useSession.getState();
      if (s.phase !== 'playing' || s.panel) return;
      if (document.pointerLockElement === el || dragging.current) look(e.movementX, e.movementY);
    };
    const onDown = (e: MouseEvent) => {
      const s = useSession.getState();
      if (s.phase !== 'playing' || s.panel) return;
      if (e.button === 0 && document.pointerLockElement !== el) {
        // request pointer lock; if the browser refuses (iframes, etc.) dragging still works
        try { const r = el.requestPointerLock?.() as unknown; if (r instanceof Promise) r.catch(() => {}); } catch { /* ignore */ }
      }
      dragging.current = true;
    };
    const onUp = () => { dragging.current = false; };
    const onWheel = (e: WheelEvent) => {
      if (useSession.getState().panel) return;
      zoomTarget.current = THREE.MathUtils.clamp(zoomTarget.current + e.deltaY * 0.01, 3, 13);
    };
    const onLock = () => useSession.getState().setPointerLocked(document.pointerLockElement === el);
    el.addEventListener('mousedown', onDown);
    window.addEventListener('mouseup', onUp);
    window.addEventListener('mousemove', onMove);
    el.addEventListener('wheel', onWheel, { passive: true });
    document.addEventListener('pointerlockchange', onLock);
    return () => {
      el.removeEventListener('mousedown', onDown);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('mousemove', onMove);
      el.removeEventListener('wheel', onWheel);
      document.removeEventListener('pointerlockchange', onLock);
    };
  }, [gl]);

  // release pointer lock whenever a panel opens
  useEffect(() => useSession.subscribe((s, prev) => {
    if (s.panel && !prev.panel && document.pointerLockElement) document.exitPointerLock();
  }), []);

  useFrame((frame, rawDt) => {
    const dt = Math.min(rawDt, 1 / 20);
    const session = useSession.getState();
    if (session.phase === 'intro' || session.phase === 'loading') return; // intro owns the camera
    const mode = useSettings.getState().cameraMode;

    // touch look
    if (touch.look.dx || touch.look.dy) {
      const k = 0.005 * useSettings.getState().sensitivity;
      if (runtime.driving) { chaseRef.current.look = THREE.MathUtils.clamp(chaseRef.current.look - touch.look.dx * k, -2.6, 2.6); chaseRef.current.lookT = performance.now(); }
      else runtime.cameraYaw -= touch.look.dx * k;
      runtime.cameraPitch = THREE.MathUtils.clamp(runtime.cameraPitch + touch.look.dy * k, PITCH_MIN, PITCH_MAX);
      touch.look.dx = touch.look.dy = 0;
    }

    // driving: game chase camera. Position is rigidly tied to the car's drawn pose (no positional lag, so the
    // car never shakes on screen); only the orbit angle, distance and FOV ease, frame-rate independently.
    const cam = frame.camera as THREE.PerspectiveCamera;
    const chase = chaseRef.current;
    if (runtime.driving) {
      const cp = runtime.car.position, v = Math.abs(runtime.car.speed);
      // smoothed frame time: measured deltas jitter by a few ms even at a steady refresh rate
      chase.dt += (Math.min(rawDt, 0.05) - chase.dt) * 0.15;
      const sdt = chase.dt;
      if (!chase.active) { chase.active = true; chase.yaw = runtime.cameraYaw; chase.look = chase.lookSmooth = 0; }
      const behind = runtime.car.yaw + Math.PI;
      const d = Math.atan2(Math.sin(behind - chase.yaw), Math.cos(behind - chase.yaw));
      chase.yaw += d * (1 - Math.exp(-(v > 1.5 ? 2.5 + v * 0.06 : 0.6) * sdt));
      if (performance.now() - chase.lookT > 900) chase.look *= Math.exp(-2.5 * sdt); // spring back behind the car
      chase.lookSmooth += (chase.look - chase.lookSmooth) * (1 - Math.exp(-10 * sdt));
      runtime.cameraYaw = chase.yaw + chase.lookSmooth;
      if (mode === 'first') { // cockpit: eye fixed in the car; mouse look turns the head and springs back
        const cy = runtime.car.yaw, s = Math.sin(cy), c = Math.cos(cy), h = cy + chase.lookSmooth;
        camera.position.set(cp.x + c * EYE.x + s * EYE.z, cp.y + EYE.y, cp.z - s * EYE.x + c * EYE.z);
        chase.target.set(camera.position.x + Math.sin(h), camera.position.y - 0.08, camera.position.z + Math.cos(h));
        camera.lookAt(chase.target);
        chase.fov += (68 + Math.min(12, v * 0.18) - chase.fov) * (1 - Math.exp(-3 * sdt));
        if (Math.abs(cam.fov - chase.fov) > 0.02) { cam.fov = chase.fov; cam.updateProjectionMatrix(); }
        smoothPos.current.copy(camera.position);
        smoothTarget.current.copy(chase.target);
        return;
      }
      const pitch = 0.2;
      chase.dir.set(Math.sin(runtime.cameraYaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(runtime.cameraYaw) * Math.cos(pitch));
      chase.target.set(cp.x, cp.y + 1.25, cp.z);
      let want = 6.6 + Math.min(2.4, v * 0.045);
      if (!chase.ray) chase.ray = new rapier.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 });
      chase.ray.origin = chase.target; chase.ray.dir = chase.dir;
      const hitC = world.castRay(chase.ray, want, true, rapier.QueryFilterFlags.EXCLUDE_KINEMATIC | rapier.QueryFilterFlags.EXCLUDE_SENSORS);
      // a ray grazing posts and trees flickers hit/miss frame to frame: hold an obstruction briefly
      if (hitC) { want = Math.max(2.2, hitC.timeOfImpact - 0.4); chase.block = want; chase.blockT = 0.35; }
      else if (chase.blockT > 0) { chase.blockT -= sdt; want = Math.min(want, chase.block); }
      chase.dist += (want - chase.dist) * (1 - Math.exp(-(want < chase.dist ? 25 : 3) * sdt)); // pull in fast, ease out
      camera.position.copy(chase.target).addScaledVector(chase.dir, chase.dist);
      camera.lookAt(chase.target);
      chase.fov += (55 + Math.min(14, v * 0.22) - chase.fov) * (1 - Math.exp(-3 * sdt)); // sense of speed
      if (Math.abs(cam.fov - chase.fov) > 0.02) { cam.fov = chase.fov; cam.updateProjectionMatrix(); }
      smoothPos.current.copy(camera.position);
      smoothTarget.current.copy(chase.target);
      return;
    }
    if (cam.fov !== 55) { chase.fov = 55; cam.fov = 55; cam.updateProjectionMatrix(); }
    chase.dist = 8;
    chase.active = false;

    const head = new THREE.Vector3(runtime.position.x, runtime.position.y + HEAD, runtime.position.z);

    if (mode === 'first') {
      const dir = new THREE.Vector3(-Math.sin(runtime.cameraYaw) * Math.cos(runtime.cameraPitch), -Math.sin(runtime.cameraPitch) + 0.15, -Math.cos(runtime.cameraYaw) * Math.cos(runtime.cameraPitch));
      camera.position.lerp(head.clone().add(new THREE.Vector3(0, 0.2, 0)), 1 - Math.exp(-25 * dt));
      camera.lookAt(camera.position.clone().add(dir));
      return;
    }
    if (mode === 'cinematic') runtime.cameraYaw += dt * 0.12;

    runtime.cameraDistance += (zoomTarget.current - runtime.cameraDistance) * (1 - Math.exp(-10 * dt));
    const pitch = runtime.cameraPitch, yaw = runtime.cameraYaw;
    let dist = mode === 'cinematic' ? Math.max(runtime.cameraDistance, 9) : runtime.cameraDistance;
    const offset = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));

    // obstruction: cast from the head toward the camera; pull in front of the first hit
    const ray = new rapier.Ray(head, offset);
    const hit = world.castRay(ray, dist, true, rapier.QueryFilterFlags.EXCLUDE_KINEMATIC | rapier.QueryFilterFlags.EXCLUDE_SENSORS);
    if (hit) dist = Math.max(1.2, hit.timeOfImpact - 0.35);

    const desired = head.clone().addScaledVector(offset, dist);
    desired.y = Math.max(desired.y, runtime.position.y + 0.4);
    const posK = 1 - Math.exp(-(hit ? 30 : 12) * dt); // snap in fast when blocked, ease out slowly
    smoothPos.current.lerp(desired, posK);
    smoothTarget.current.lerp(head, 1 - Math.exp(-16 * dt));
    camera.position.copy(smoothPos.current);
    camera.lookAt(smoothTarget.current);
  });

  return null;
}
