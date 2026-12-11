'use client';
// Minimal HUD: to-do list (top-left), compass to the next goal (top-centre),
// progress + minimap (top-right), prompts + speedometer (bottom), toasts.
import { useEffect, useRef, useState } from 'react';
import { MapPin, Compass, Landmark, Flag, Map as MapIcon, Pause, CheckCircle2, Circle, Navigation, Car, Bike, Mail, FileDown } from 'lucide-react';
import { profile } from '../data/portfolio';
import { boxing } from '../systems/boxing';
import BoxingHud from './BoxingHud';
import { useProgress, useSession, useSettings } from '../state/stores';
import { districtById, districts, missions } from '../data/world';
import { interactableById, interactables } from '../data/interactables';
import { Minimap } from './CityMap';
import { useToasts } from '../systems/notify';
import { openInteractable, toggleCar, toggleGaming } from './useHotkeys';
import { currentObjective } from '../systems/objective';
import { runtime } from '../player/runtime';
import Speedometer from './Speedometer';

function Stat({ icon, label, value, total }: { icon: React.ReactNode; label: string; value: number; total: number }) {
  return (
    <div className="flex items-center gap-2 text-xs" title={label}>
      <span className="text-ink-2">{icon}</span>
      <span className="w-20 text-ink-2">{label}</span>
      <span className="font-semibold tabular-nums">{value}/{total}</span>
    </div>
  );
}

/** Discrete HUD state (label, in car, near car, seated): re-renders only when one of them changes. */
function useLive() {
  const [v, setV] = useState({ label: '', driving: false, carNear: false, bikeNear: false, bike: false, seated: true, gaming: false, boxing: false });
  useEffect(() => {
    const t = window.setInterval(() => {
      const label = currentObjective(useProgress.getState().missionsDone)?.label ?? '';
      const bike = runtime.vehicle === 'bike';
      setV(p => (p.label === label && p.driving === runtime.driving && p.carNear === runtime.carNear && p.bikeNear === runtime.bikeNear && p.bike === bike && p.seated === runtime.seated && p.gaming === runtime.gaming && p.boxing === boxing.active
        ? p : { label, driving: runtime.driving, carNear: runtime.carNear, bikeNear: runtime.bikeNear, bike, seated: runtime.seated, gaming: runtime.gaming, boxing: boxing.active }));
    }, 120);
    return () => window.clearInterval(t);
  }, []);
  return v;
}

/** Arrow + distance to the next goal, updated per frame through refs (no React renders). */
function GoalCompass({ label, className, size }: { label: string; className: string; size: number }) {
  const arrow = useRef<HTMLSpanElement>(null), dist = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let raf = 0, lastText = '';
    const tick = () => {
      const obj = currentObjective(useProgress.getState().missionsDone);
      if (obj) {
        const dx = obj.position.x - runtime.position.x, dz = obj.position.z - runtime.position.z;
        // camera looks along (-sin yaw, -cos yaw); the arrow is the goal's bearing relative to that
        const camAng = Math.atan2(-Math.sin(runtime.cameraYaw), -Math.cos(runtime.cameraYaw));
        if (arrow.current) arrow.current.style.transform = `rotate(${(-(Math.atan2(dx, dz) - camAng) * 180) / Math.PI}deg)`;
        const text = `· ${Math.round(Math.hypot(dx, dz))} m`;
        if (dist.current && text !== lastText) { dist.current.textContent = text; lastText = text; }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <div className={className}>
      <span ref={arrow} className="inline-flex shrink-0 text-accent"><Navigation size={size} /></span>
      <div className="truncate"><b>{label}</b> <span ref={dist} className="tabular-nums text-ink-2" /></div>
    </div>
  );
}

export default function Hud() {
  const district = useSession(s => s.district);
  const nearest = useSession(s => s.nearest);
  const panel = useSession(s => s.panel);
  const open = useSession(s => s.openPanel);
  const minimap = useSettings(s => s.minimap);
  const found = useProgress(s => s.districts);
  const visited = useProgress(s => s.interacted);
  const done = useProgress(s => s.missionsDone);
  const toasts = useToasts(s => s.items);
  const live = useLive();
  const it = nearest && !live.gaming && !live.boxing ? interactableById[nearest] : null;
  const nextIdx = missions.findIndex(m => !done.includes(m.id));
  const shown = missions.slice(Math.max(0, nextIdx - 1), Math.max(0, nextIdx - 1) + 5);

  const [hint, setHint] = useState(true);
  useEffect(() => { const t = setTimeout(() => setHint(false), 15000); return () => clearTimeout(t); }, []);

  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none">
      {/* top-left: to-do list */}
      <div className={`absolute left-3 top-3 w-[min(18rem,52vw)] sm:left-4 sm:top-4 [@media(max-height:500px)]:w-60 ${live.driving ? 'pointer-coarse:hidden' : ''}`}>
        <div className="panel pointer-events-auto px-3 py-2.5 sm:px-4 sm:py-3">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-2"><MapPin size={13} />{district ? districtById[district].name : 'City streets'}</div>
          <div className="mt-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-2 max-sm:hidden [@media(max-height:500px)]:hidden">To do</div>
          <ul className="mt-1 space-y-1.5 max-sm:mt-1.5">
            {shown.map(m => {
              const ok = done.includes(m.id), active = missions[nextIdx]?.id === m.id;
              return (
                <li key={m.id} className={`items-start gap-2 text-sm ${ok ? 'text-ink-2' : ''} ${active ? 'flex' : 'hidden sm:flex [@media(max-height:500px)]:hidden'}`}>
                  {ok ? <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-olive" /> : <Circle size={15} className={`mt-0.5 shrink-0 ${active ? 'text-accent' : 'text-ink-2'}`} />}
                  <div>
                    <div className={ok ? 'line-through' : active ? 'font-semibold' : ''}>{m.title}</div>
                    {active ? <div className="text-xs text-ink-2 max-sm:hidden [@media(max-height:500px)]:hidden">{m.hint}</div> : null}
                  </div>
                </li>
              );
            })}
            {nextIdx === -1 ? <li className="text-sm font-semibold">Every task complete.</li> : null}
          </ul>
          <div className="mt-2 text-[11px] text-ink-2 max-sm:mt-1">{done.length} of {missions.length} done</div>
        </div>
        {live.label && !live.seated ? (
          <GoalCompass label={live.label} size={16} className="panel mt-2 flex items-center gap-2 px-3 py-1.5 text-xs sm:hidden" />
        ) : null}
      </div>

      {live.boxing ? <BoxingHud /> : null}

      {live.gaming ? (
        <div className="panel pointer-events-auto absolute bottom-5 left-1/2 flex -translate-x-1/2 items-center gap-3 px-4 py-2 text-sm">
          <span className="text-ink-2">Playing on the TV · click the screen, then arrows / WASD</span>
          <button className="btn" onClick={() => open({ type: 'interactable', id: 'arcade' })}>Full screen</button>
          <button className="btn btn-primary" onClick={toggleGaming}>Stand up (Esc)</button>
        </div>
      ) : null}

      {/* top-centre: compass to the next goal */}
      {live.label && !live.seated ? (
        <GoalCompass label={live.label} size={20} className="panel absolute left-1/2 top-4 hidden -translate-x-1/2 items-center gap-3 px-4 py-2 text-sm sm:flex" />
      ) : null}

      {/* top-right: real progress + minimap */}
      <div className="absolute right-3 top-3 flex flex-col items-end gap-2 sm:right-4 sm:top-4">
        <div className="panel pointer-events-auto flex items-center gap-1 p-1">
          <button className="flex items-center gap-1.5 rounded-lg bg-ink px-2.5 py-2 text-xs font-semibold text-paper hover:bg-ink/85" onClick={() => open({ type: 'interactable', id: 'mailbox' })} aria-label="Contact Chirag"><Mail size={16} /><span className="max-sm:hidden">Contact</span></button>
          <a className="rounded-lg p-2 hover:bg-paper-2" href={profile.resume} download="Chirag-Gour-Resume.pdf" aria-label="Download résumé (PDF)" title="Download résumé (PDF)"><FileDown size={18} /></a>
          <button className="rounded-lg p-2 hover:bg-paper-2" onClick={() => open({ type: 'map' })} aria-label="City map (Tab)"><MapIcon size={18} /></button>
          <button className="rounded-lg p-2 hover:bg-paper-2" onClick={() => open({ type: 'pause' })} aria-label="Pause (Esc)"><Pause size={18} /></button>
        </div>
        <div className="panel hidden space-y-1 px-3 py-2.5 sm:block [@media(max-height:500px)]:hidden">
          <Stat icon={<Compass size={13} />} label="Districts" value={found.length} total={districts.length} />
          <Stat icon={<Landmark size={13} />} label="Landmarks" value={visited.filter(v => interactableById[v]).length} total={interactables.length} />
          <Stat icon={<Flag size={13} />} label="Tasks" value={done.length} total={missions.length} />
        </div>
        {minimap ? <Minimap /> : null}
      </div>

      {/* bottom: prompts */}
      <div className="absolute bottom-10 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2 pointer-coarse:bottom-44 [@media(max-height:500px)]:bottom-5!">
        {it && !panel && !live.driving ? (
          <button className="panel pointer-events-auto flex items-center gap-3 px-4 py-2.5 text-sm" onClick={() => openInteractable(it.id)}>
            <span className="kbd pointer-coarse:hidden!">E</span><span className="max-w-[70vw] truncate">{it.label[0].toUpperCase() + it.label.slice(1)}</span>
          </button>
        ) : null}
        {(live.carNear || live.bikeNear || live.driving) && !panel ? (
          <button className="panel pointer-events-auto flex items-center gap-3 px-4 py-2.5 text-sm" onClick={toggleCar}>
            <span className="kbd pointer-coarse:hidden!">F</span>{(live.driving ? live.bike : live.bikeNear) ? <Bike size={16} /> : <Car size={16} />}
            <span>{live.driving ? (live.bike ? 'Get off' : 'Get out') : live.bikeNear ? 'Ride the motorcycle' : 'Drive the supercar'}</span>
          </button>
        ) : null}
        {live.driving ? (
          <div className="panel px-3 py-1.5 text-xs text-ink-2 pointer-coarse:hidden">
            {live.bike ? 'W throttle · S brake / paddle back · A/D lean · Space rear brake · F get off' : 'W throttle · S brake / reverse · A/D steer · Space handbrake · F get out'}
          </div>
        ) : null}
      </div>
      {live.driving && !panel ? (
        <Speedometer className="absolute bottom-4 right-4 h-44 w-44 pointer-coarse:bottom-auto pointer-coarse:right-auto pointer-coarse:left-3 pointer-coarse:top-3 pointer-coarse:h-28 pointer-coarse:w-28" />
      ) : null}

      {/* bottom-left: controls hint */}
      {hint && !live.driving ? (
        <div className="panel absolute bottom-4 left-4 hidden gap-3 px-3 py-2 text-xs text-ink-2 md:flex pointer-coarse:hidden">
          {[['WASD', 'move'], ['Shift', 'jog (hold: run, sprint)'], ['Caps', 'always jog'], ['Space', 'jump'], ['E', 'interact'], ['F', 'car / bike'], ['Tab', 'map'], ['C', 'camera']].map(([k, v]) => (
            <span key={k} className="flex items-center gap-1.5"><span className="kbd">{k}</span>{v}</span>
          ))}
        </div>
      ) : null}

      {/* toasts */}
      <div className="absolute left-1/2 top-20 flex -translate-x-1/2 flex-col items-center gap-2">
        {toasts.map(t => <div key={t.id} className="panel px-4 py-2 text-sm font-medium">{t.text}</div>)}
      </div>
    </div>
  );
}
