'use client';
// Starts the synthesised soundscape on the first gesture and feeds it the car + settings every frame.
import { useEffect } from 'react';
import { runtime, ride } from '../player/runtime';
import { useSettings } from '../state/stores';
import { setMix, stopAudio, unlockAudio, updateCar } from './soundscape';

export default function GameAudio() {
  useEffect(() => {
    const mix = () => { const s = useSettings.getState(); setMix(s.volume, s.muted, s.music, document.hidden); };
    const unlock = () => { unlockAudio(); mix(); };
    const events = ['pointerdown', 'keydown', 'touchstart'] as const;
    for (const e of events) window.addEventListener(e, unlock, { passive: true });
    document.addEventListener('visibilitychange', mix);
    const unsub = useSettings.subscribe(mix);
    let raf = 0;
    const tick = () => {
      const c = ride();
      updateCar({ rpm: c.rpm, throttle: c.throttle, speed: c.speed, slip: c.slip, driving: runtime.driving, bike: runtime.vehicle === 'bike' });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      for (const e of events) window.removeEventListener(e, unlock);
      document.removeEventListener('visibilitychange', mix);
      unsub();
      cancelAnimationFrame(raf);
      stopAudio();
    };
  }, []);
  return null;
}
