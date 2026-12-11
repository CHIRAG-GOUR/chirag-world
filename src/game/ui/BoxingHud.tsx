'use client';
// Boxing overlay: catches punches (click / tap / Space / J / K), counts hits and reveals the two careers
// that came before code. Facts are from the owner's résumé only.
import { useEffect, useState } from 'react';
import { boxing, punch, toggleBoxing, GOALS } from '../systems/boxing';

const CARDS = [
  { n: '01', title: 'Boxing Team Lead', line: 'Inter-School Boxing Medalist · Chittorgarh Athletics' },
  { n: '02', title: 'State Cricket Captain', line: 'Chittorgarh Athletics · the bat, ball and kit by the desk' },
];

export default function BoxingHud() {
  const [hits, setHits] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setHits(boxing.hits), 60);
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'KeyJ' || e.code === 'KeyK' || e.code === 'Enter') { e.preventDefault(); punch(); }
    };
    window.addEventListener('keydown', onKey);
    return () => { window.clearInterval(t); window.removeEventListener('keydown', onKey); };
  }, []);
  const goal = GOALS[GOALS.length - 1], unlocked = GOALS.filter(g => hits >= g).length;
  return (
    <>
      {/* full-screen punch pad under the HUD buttons, so clicks never reach the canvas (no pointer lock) */}
      <div className="pointer-events-auto fixed inset-0 -z-10 cursor-crosshair touch-manipulation" onPointerDown={punch} aria-hidden />

      <div className="panel absolute left-1/2 top-4 w-[min(92vw,26rem)] -translate-x-1/2 px-4 py-3 text-center">
        <p className="text-[11px] font-semibold uppercase tracking-[0.25em] text-ink-2">Careers before code</p>
        <p className="mt-1 font-serif text-4xl tabular-nums leading-none">{Math.min(hits, goal)} <span className="text-xl text-ink-2">/ {goal} punches</span></p>
        <div className="relative mt-3 h-1.5 overflow-hidden rounded-full bg-ink/10">
          <div className="absolute inset-y-0 left-0 bg-accent transition-[width] duration-100" style={{ width: `${(Math.min(hits, goal) / goal) * 100}%` }} />
          {GOALS.slice(0, -1).map(g => <span key={g} className="absolute inset-y-0 w-0.5 bg-ink/40" style={{ left: `${(g / goal) * 100}%` }} />)}
        </div>
      </div>

      <div className="absolute bottom-16 left-1/2 flex w-[min(94vw,40rem)] -translate-x-1/2 flex-col gap-2">
        {CARDS.slice(0, unlocked).map(c => (
          <div key={c.n} className="panel animate-[card-in_0.45s_ease-out] px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.25em] text-accent">Career {c.n} · unlocked</p>
            <p className="font-serif text-3xl leading-tight">{c.title}</p>
            <p className="text-sm text-ink-2">{c.line}</p>
          </div>
        ))}
        <div className="panel pointer-events-auto flex items-center justify-between gap-3 px-4 py-2 text-sm">
          <span className="text-ink-2">
            {unlocked === CARDS.length ? 'Round complete. Two careers before code.' : <><span className="pointer-coarse:hidden">WASD footwork · click or Space / J / K to punch</span><span className="hidden pointer-coarse:inline">Stick to move · tap to punch</span></>}
          </span>
          <button className="btn btn-primary" onClick={toggleBoxing}>Done (Esc)</button>
        </div>
      </div>
    </>
  );
}
