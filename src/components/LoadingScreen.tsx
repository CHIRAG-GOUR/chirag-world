'use client';
// Loading screen shared by the JS-chunk fallback (no progress yet) and the in-game asset loader (real progress).
// No three.js imports here, so it can show before the game bundle arrives.
import { useEffect, useRef, useState } from 'react';

export default function LoadingScreen({ progress, label }: { progress: number | null; label: string }) {
  // ease the bar toward the real value so item-count jumps read as motion, never moving backwards
  const [shown, setShown] = useState(0);
  const target = useRef(0);
  useEffect(() => { target.current = Math.max(target.current, progress ?? 0); }, [progress]);
  useEffect(() => {
    let raf = 0;
    const tick = () => { setShown(s => (Math.abs(target.current - s) < 0.2 ? target.current : s + (target.current - s) * 0.12)); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  const done = shown >= 99.5;
  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-[#d9d3c7] px-8 text-ink" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(shown)}>
      <div className="w-full max-w-md">
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-ink-2">Welcome to the city of</p>
        <h1 className="mt-2 font-serif text-5xl leading-none md:text-7xl">Chirag Gour</h1>
        <div className="relative mt-8 h-[2px] overflow-hidden rounded-full bg-ink/15">
          <div className="absolute inset-y-0 left-0 bg-accent" style={{ width: `${shown}%` }} />
          {/* a light sweep keeps the bar visibly alive while a big file or the shader compile has no new numbers */}
          <div className="absolute inset-y-0 w-1/4 animate-[loader-sweep_1.6s_ease-in-out_infinite] bg-gradient-to-r from-transparent via-white/80 to-transparent motion-reduce:hidden" />
        </div>
        <div className="mt-3 flex items-baseline justify-between gap-4 text-sm text-ink-2">
          <span>{done ? 'Lighting the streets…' : label}</span>
          <span className="tabular-nums">{progress === null ? '' : `${Math.round(shown)}%`}</span>
        </div>
      </div>
    </div>
  );
}
