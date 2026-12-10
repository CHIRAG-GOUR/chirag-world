'use client';
// Touch screens (any width, portrait or landscape): on foot a virtual joystick, drag-to-look and jump/interact;
// in the car steering buttons on the left and throttle / brake / handbrake pedals on the right.
import { useEffect, useRef, useState } from 'react';
import { ArrowUp, ChevronLeft, ChevronRight, Hand } from 'lucide-react';
import { touch } from '../player/touch';
import { runtime } from '../player/runtime';
import { useSession } from '../state/stores';
import { cycleCamera, openInteractable } from './useHotkeys';

/** Hold-to-press button: on while a pointer is down on it; works with multi-touch. */
function Hold({ onChange, className, label, children }: { onChange: (down: boolean) => void; className: string; label: string; children: React.ReactNode }) {
  const [down, setDown] = useState(false);
  const set = (v: boolean) => { setDown(v); onChange(v); };
  return (
    <button aria-label={label} className={`${className} grid select-none place-items-center rounded-2xl border border-white/15 text-white shadow-lg transition-transform ${down ? 'scale-95 brightness-125' : ''}`}
      style={{ touchAction: 'none', WebkitUserSelect: 'none' }}
      onPointerDown={e => { (e.target as HTMLElement).setPointerCapture(e.pointerId); set(true); }}
      onPointerUp={() => set(false)} onPointerCancel={() => set(false)} onContextMenu={e => e.preventDefault()}>
      {children}
    </button>
  );
}

function DriveControls() {
  const steer = useRef({ l: false, r: false });
  const apply = () => { touch.drive.steer = (steer.current.l ? 1 : 0) - (steer.current.r ? 1 : 0); };
  useEffect(() => () => { Object.assign(touch.drive, { throttle: 0, brake: 0, steer: 0, handbrake: false }); }, []);
  return (
    <>
      <div className="absolute bottom-6 left-4 flex gap-3" style={{ pointerEvents: 'auto' }}>
        <Hold label="Steer left" className="h-24 w-20 bg-black/45" onChange={v => { steer.current.l = v; apply(); }}><ChevronLeft size={40} /></Hold>
        <Hold label="Steer right" className="h-24 w-20 bg-black/45" onChange={v => { steer.current.r = v; apply(); }}><ChevronRight size={40} /></Hold>
      </div>
      <div className="absolute bottom-6 right-4 flex items-end gap-3" style={{ pointerEvents: 'auto' }}>
        <div className="flex flex-col gap-3">
          <button aria-label="Switch view" onClick={cycleCamera} className="h-11 w-20 rounded-2xl border border-white/15 bg-black/45 text-xs font-bold tracking-wider text-white shadow-lg">VIEW</button>
          <Hold label="Handbrake" className="h-14 w-20 bg-black/45 text-xs font-bold tracking-wider" onChange={v => { touch.drive.handbrake = v; }}>DRIFT</Hold>
          <Hold label="Brake and reverse" className="h-20 w-20 bg-red-900/60 text-sm font-bold" onChange={v => { touch.drive.brake = v ? 1 : 0; }}>BRAKE</Hold>
        </div>
        <Hold label="Throttle" className="h-36 w-20 bg-emerald-800/60 text-sm font-bold" onChange={v => { touch.drive.throttle = v ? 1 : 0; }}>GAS</Hold>
      </div>
    </>
  );
}

export default function TouchControls() {
  const nearest = useSession(s => s.nearest);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [driving, setDriving] = useState(runtime.driving);
  const origin = useRef<{ x: number; y: number; id: number } | null>(null);
  const look = useRef<{ x: number; y: number; id: number } | null>(null);
  const R = 46;

  useEffect(() => {
    const t = window.setInterval(() => {
      if (runtime.driving !== driving) { touch.move.x = touch.move.y = 0; touch.sprint = false; setKnob({ x: 0, y: 0 }); setDriving(runtime.driving); }
    }, 150);
    return () => window.clearInterval(t);
  }, [driving]);

  return (
    <div className="fixed inset-0 z-10 hidden pointer-coarse:block" style={{ pointerEvents: 'none' }}>
      {/* look area: right 60% of the screen */}
      <div className="absolute inset-y-0 right-0 w-3/5" style={{ pointerEvents: 'auto', touchAction: 'none' }}
        onPointerDown={e => { look.current = { x: e.clientX, y: e.clientY, id: e.pointerId }; (e.target as HTMLElement).setPointerCapture(e.pointerId); }}
        onPointerMove={e => { const l = look.current; if (!l || l.id !== e.pointerId) return; touch.look.dx += e.clientX - l.x; touch.look.dy += e.clientY - l.y; l.x = e.clientX; l.y = e.clientY; }}
        onPointerUp={() => { look.current = null; }} />
      {driving ? <DriveControls /> : (
        <>
          <div className="absolute bottom-8 left-6 h-32 w-32 rounded-full border border-line bg-paper/60" style={{ pointerEvents: 'auto', touchAction: 'none' }}
            onPointerDown={e => { const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); origin.current = { x: r.left + r.width / 2, y: r.top + r.height / 2, id: e.pointerId }; (e.target as HTMLElement).setPointerCapture(e.pointerId); }}
            onPointerMove={e => {
              const o = origin.current; if (!o || o.id !== e.pointerId) return;
              let dx = e.clientX - o.x, dy = e.clientY - o.y; const d = Math.hypot(dx, dy);
              if (d > R) { dx = (dx / d) * R; dy = (dy / d) * R; }
              setKnob({ x: dx, y: dy }); touch.move.x = dx / R; touch.move.y = dy / R; touch.sprint = d > R * 0.95;
            }}
            onPointerUp={() => { origin.current = null; setKnob({ x: 0, y: 0 }); touch.move.x = touch.move.y = 0; touch.sprint = false; }}>
            <div className="absolute left-1/2 top-1/2 h-12 w-12 rounded-full bg-ink/70" style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }} />
          </div>
          <div className="absolute bottom-10 right-6 flex gap-3" style={{ pointerEvents: 'auto' }}>
            {nearest ? <button className="panel grid h-14 w-14 place-items-center" onClick={() => openInteractable(nearest)} aria-label="Interact"><Hand size={22} /></button> : null}
            <button className="panel grid h-14 w-14 place-items-center" onPointerDown={() => { touch.jump = true; }} aria-label="Jump"><ArrowUp size={22} /></button>
          </div>
        </>
      )}
    </div>
  );
}
