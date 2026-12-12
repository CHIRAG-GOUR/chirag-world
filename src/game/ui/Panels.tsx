'use client';
/* eslint-disable @next/next/no-img-element -- in-game panels show fixed captures; next/image adds nothing here */
// Modal panels: interactable content, full map, pause + settings.
import { lockPointer } from '../camera/pointerLock';
import { useEffect, useRef, useState } from 'react';
import { X, FolderGit2, GraduationCap, Briefcase, MapPinned, Flag, Info, Settings2, Play, RotateCcw, Compass, CheckCircle2, Circle, ArrowUpRight, Mail } from 'lucide-react';
import { ContactContent, ContactLinks, ImpactRow } from './Contact';
import { useProgress, useSession, useSettings, type CameraMode } from '../state/stores';
import { interactableById, GAME_URL } from '../data/interactables';
import { districtById, districts, missions, qualities, type DistrictId, type QualityId } from '../data/world';
import { career, profile, projects, skills } from '../data/portfolio';
import { MapSvg, MapLegend } from './CityMap';
import { runtime, SPAWN } from '../player/runtime';

function Shell({ title, icon, children, wide = false }: { title: string; icon: React.ReactNode; children: React.ReactNode; wide?: boolean | 'xl' }) {
  const close = useSession(s => s.closePanel);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return (
    <div className={`fixed inset-0 z-30 grid place-items-center bg-ink/20 p-4 ${wide ? 'max-sm:p-0 [@media(max-height:500px)]:p-0' : ''}`} onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title}
        className={`panel flex max-h-[92vh] w-full flex-col overflow-hidden ${wide ? 'max-sm:h-dvh max-sm:max-h-dvh max-sm:rounded-none! [@media(max-height:500px)]:h-dvh [@media(max-height:500px)]:max-h-dvh [@media(max-height:500px)]:rounded-none! [@media(max-height:500px)]:bg-paper! [@media(max-height:500px)]:border-0! max-sm:border-0! max-sm:bg-paper! max-sm:shadow-none!' : ''} ${wide === 'xl' ? 'max-w-6xl' : wide ? 'max-w-4xl' : 'max-w-xl'}`}>
        <header className="flex items-center justify-between border-b border-line px-5 py-3 [@media(max-height:500px)]:py-1.5 max-sm:px-4 max-sm:pt-[max(0.75rem,env(safe-area-inset-top))]">
          <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.14em] text-ink-2">{icon}{title}</h2>
          <button className="rounded-md p-1 text-ink-2 hover:bg-paper-2 pointer-coarse:p-2.5" onClick={close} aria-label="Close (Esc)"><X size={18} /></button>
        </header>
        <div className="overflow-y-auto px-5 py-4 max-sm:px-4 max-sm:pb-[max(1rem,env(safe-area-inset-bottom))]">{children}</div>
      </div>
    </div>
  );
}


function GameContent() {
  return (
    <div className="space-y-3">
      <div className="aspect-video w-full overflow-hidden rounded-xl border border-line bg-black">
        <iframe src={GAME_URL} title="Chirag: The Game" className="h-full w-full" allow="autoplay; fullscreen; gamepad" allowFullScreen
          onLoad={e => e.currentTarget.focus()} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-ink-2">
        <span>Click the screen, then arrows / WASD. Snake Ride, Space Defender and Snakes &amp; Ladders.</span>
        <a className="inline-flex items-center gap-1 text-accent hover:underline" href={GAME_URL} target="_blank" rel="noopener noreferrer">Open full screen <ArrowUpRight size={13} /></a>
      </div>
    </div>
  );
}

function ProfileContent() {
  return (
    <div className="space-y-5">
      <div>
        <h3 className="font-serif text-4xl leading-tight">{profile.name}</h3>
        <p className="mt-1 text-sm text-ink-2">{profile.roles.join(' · ')}</p>
        <p className="mt-3 text-[15px] leading-relaxed">{profile.headline}</p>
        <div className="mt-4"><ContactLinks /></div>
      </div>
      <div className="flex items-start gap-3 rounded-xl bg-paper-2 p-3">
        <GraduationCap size={18} className="mt-0.5 text-olive" />
        <div className="text-sm"><b>{profile.education.degree}</b><div className="text-ink-2">{profile.education.school} · {profile.education.years}</div></div>
      </div>
      <div>
        <h4 className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-ink-2"><Briefcase size={14} /> Experience</h4>
        <ol className="space-y-2">
          {career.filter(c => c.id !== 'btech').reverse().map(c => (
            <li key={c.id} className="rounded-xl border border-line p-3 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2"><b>{c.title}</b><span className="text-xs text-ink-2">{c.dates ?? 'dates not listed'}</span></div>
              <div className="text-ink-2">{c.org}</div>
              <p className="mt-1">{c.summary}</p>
            </li>
          ))}
        </ol>
      </div>
      <a className="btn" href={profile.github} target="_blank" rel="noopener noreferrer"><FolderGit2 size={16} /> GitHub profile <ArrowUpRight size={14} /></a>
    </div>
  );
}

function ProjectContent({ id }: { id: string }) {
  const p = projects.find(x => x.id === id);
  const usable = !!p?.live && p.embed !== false;
  const [use, setUse] = useState(usable);
  if (!p) return null;
  return (
    <div className="space-y-4">
      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="font-serif text-3xl leading-tight">{p.name}</h3><span className="chip capitalize">{p.kind}</span></div>
        <p className="mt-1 text-ink-2">{p.tagline}</p>
        {p.impact ? <div className="mt-3"><ImpactRow items={p.impact} /></div> : null}
      </div>
      {usable ? (
        <div className="flex gap-2" role="tablist" aria-label="Project view">
          <button role="tab" aria-selected={use} className={`btn ${use ? 'btn-primary' : ''}`} onClick={() => setUse(true)}><Play size={14} /> Use it</button>
          <button role="tab" aria-selected={!use} className={`btn ${!use ? 'btn-primary' : ''}`} onClick={() => setUse(false)}><Info size={14} /> About</button>
        </div>
      ) : null}
      {usable && use ? (
        <div className="space-y-2">
          <iframe src={p.live} title={`${p.name}, live`} className="h-[62vh] w-full rounded-xl border border-line bg-white max-sm:h-[68dvh] [@media(max-height:500px)]:h-[78dvh]" allow="camera; microphone; fullscreen; autoplay; clipboard-write; accelerometer; gyroscope" referrerPolicy="no-referrer" loading="lazy" />
          <p className="text-xs text-ink-2">The live site, running inside the city. If it asks for the camera, allow it in the browser prompt. <a className="underline" href={p.live} target="_blank" rel="noopener noreferrer">Open in a new tab</a></p>
        </div>
      ) : <>
      {p.media?.length ? (
        <div className="flex snap-x gap-3 overflow-x-auto pb-1">
          {p.media.map(m => m.kind === 'video'
            ? <video key={m.src} src={m.src} poster={m.poster} controls preload="none" className="h-56 shrink-0 snap-start rounded-xl border border-line bg-black" />
            : <figure key={m.src} className="shrink-0 snap-start"><img src={m.src} alt={m.caption} loading="lazy" className={`h-56 rounded-xl border border-line object-cover ${m.portrait ? 'w-40' : ''}`} /><figcaption className="mt-1 max-w-80 text-xs text-ink-2">{m.caption}</figcaption></figure>)}
        </div>
      ) : null}
      <p className="text-[15px] leading-relaxed">{p.overview}</p>
      {p.problem ? <div className="grid gap-2 sm:grid-cols-2"><div className="rounded-xl bg-paper-2 p-3 text-sm"><b>Problem</b><p className="mt-1">{p.problem}</p></div><div className="rounded-xl bg-paper-2 p-3 text-sm"><b>Solution</b><p className="mt-1">{p.solution}</p></div></div> : null}
      <ul className="list-disc space-y-1 pl-5 text-sm">{p.features.map(f => <li key={f}>{f}</li>)}</ul>
      <div className="flex flex-wrap gap-1.5">{p.stack.map(t => <span key={t} className="chip">{t}</span>)}</div>
      <p className="text-xs text-ink-2">{p.role}{p.notes ? ` · ${p.notes}` : ''}</p>
      <div className="flex flex-wrap gap-2">
        {p.live ? <a className="btn btn-primary" href={p.live} target="_blank" rel="noopener noreferrer">Open live <ArrowUpRight size={14} /></a> : null}
        {p.store ? <a className="btn" href={p.store} target="_blank" rel="noopener noreferrer">Google Play <ArrowUpRight size={14} /></a> : null}
        {p.repo ? <a className="btn" href={p.repo} target="_blank" rel="noopener noreferrer"><FolderGit2 size={16} /> Code <ArrowUpRight size={14} /></a> : null}
      </div>
      </>}
    </div>
  );
}

function SkillContent({ id }: { id: string }) {
  const g = skills.find(x => x.id === id);
  if (!g) return null;
  const used = projects.filter(p => p.stack.some(t => g.items.includes(t)));
  return (
    <div className="space-y-4">
      <h3 className="font-serif text-3xl">{g.name}</h3>
      <div className="flex flex-wrap gap-1.5">{g.items.map(t => <span key={t} className="chip">{t}</span>)}</div>
      {used.length ? <div><h4 className="mb-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-ink-2">Used in</h4><p className="text-sm">{used.map(p => p.name).join(' · ')}</p></div> : null}
      <p className="text-xs text-ink-2">Every entry appears in the dependencies of Chirag&apos;s own repositories or on his résumé.</p>
    </div>
  );
}

function CareerContent({ id }: { id: string }) {
  const i = career.findIndex(x => x.id === id), c = career[i];
  if (!c) return null;
  return (
    <div className="space-y-3">
      <div className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-2">Chapter {i + 1} of {career.length} · {c.dates ?? 'dates not listed'}</div>
      <h3 className="font-serif text-3xl leading-tight">{c.title}</h3>
      <p className="text-ink-2">{c.org}</p>
      <p className="text-[15px] leading-relaxed">{c.summary}</p>
      <ul className="list-disc space-y-1 pl-5 text-sm">{c.points.map(x => <li key={x}>{x}</li>)}</ul>
    </div>
  );
}

function LinkContent() {
  return (
    <div className="space-y-3">
      <img src="/posters/github-profile.jpg" alt="Chirag Gour's GitHub profile" className="w-full rounded-xl border border-line" />
      <p className="text-sm text-ink-2">Every project in this city lives here, with its source.</p>
      <a className="btn btn-primary" href={profile.github} target="_blank" rel="noopener noreferrer"><FolderGit2 size={16} /> github.com/CHIRAG-GOUR <ArrowUpRight size={14} /></a>
    </div>
  );
}

function MissionsContent() {
  const done = useProgress(s => s.missionsDone);
  return (
    <ul className="space-y-2">
      {missions.map(m => {
        const ok = done.includes(m.id);
        return (
          <li key={m.id} className="flex items-start gap-3 rounded-xl border border-line p-3">
            {ok ? <CheckCircle2 size={18} className="mt-0.5 text-olive" /> : <Circle size={18} className="mt-0.5 text-ink-2" />}
            <div><div className={`text-sm font-semibold ${ok ? 'text-ink-2 line-through' : ''}`}>{m.title}</div><div className="text-sm text-ink-2">{m.hint}</div></div>
          </li>
        );
      })}
    </ul>
  );
}

function AboutContent() {
  return (
    <div className="space-y-4 text-[15px] leading-relaxed">
      <p>This city is Chirag Gour&apos;s portfolio. Each district stands for a real part of his work, and every fact in it comes from his repositories and résumé.</p>
      <ul className="grid grid-cols-2 gap-2 text-sm pointer-coarse:hidden">
        {[['W A S D', 'Move'], ['Mouse', 'Look (click to lock)'], ['Shift', 'Sprint'], ['Space', 'Jump'], ['E', 'Interact'], ['Tab', 'City map'], ['M', 'Minimap'], ['C', 'Camera mode'], ['Esc', 'Pause']].map(([k, v]) => (
          <li key={k} className="flex items-center gap-2"><span className="kbd">{k}</span>{v}</li>
        ))}
      </ul>
      <ul className="hidden gap-2 text-sm pointer-coarse:grid">
        {[['Left stick', 'Move (push fully to run)'], ['Drag right side', 'Look around'], ['Hand button', 'Interact'], ['Arrow button', 'Jump'], ['Map icon', 'City map']].map(([k, v]) => (
          <li key={k} className="flex items-center gap-2"><span className="chip">{k}</span>{v}</li>
        ))}
      </ul>
      <p className="text-sm text-ink-2">Progress is saved in this browser only. Districts marked &ldquo;under construction&rdquo; are being built; their information is already readable from the map and gateways.</p>
    </div>
  );
}

function DistrictContent({ id }: { id: DistrictId }) {
  const d = districtById[id];
  const found = useProgress(s => s.districts.includes(id));
  return (
    <div className="space-y-3">
      <div className="h-1.5 w-16 rounded-full" style={{ background: d.color }} />
      <h3 className="font-serif text-3xl">{d.name}</h3>
      <p className="text-[15px] leading-relaxed">{d.blurb}</p>
      <div className="flex gap-2"><span className="chip">{d.built ? 'Open' : 'Under construction'}</span><span className="chip">{found ? 'Discovered' : 'Not yet discovered'}</span></div>
    </div>
  );
}

function MapContent() {
  const found = useProgress(s => s.districts);
  const [sel, setSel] = useState<DistrictId | null>(null);
  const close = useSession(s => s.closePanel);
  const travel = (id: DistrictId) => {
    const d = districtById[id];
    if (id === 'plaza') runtime.teleport = SPAWN.clone();
    else {
      const len = Math.hypot(...d.center);
      const k = (len - d.radius + 18) / len;
      runtime.teleport = SPAWN.clone().set(d.center[0] * k, 1.5, d.center[1] * k);
    }
    close();
  };
  const d = sel ? districtById[sel] : null;
  return (
    <div className="grid gap-4 md:grid-cols-[1fr_240px]">
      <div className="aspect-square overflow-hidden rounded-xl border border-line"><MapSvg onSelect={setSel} selected={sel} /></div>
      <div className="space-y-3">
        <MapLegend />
        <ul className="space-y-1">
          {districts.map(x => (
            <li key={x.id}>
              <button onClick={() => setSel(x.id)} className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-paper-2 ${sel === x.id ? 'bg-paper-2 font-semibold' : ''}`}>
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: x.color }} />{x.name}
                {found.includes(x.id) ? <CheckCircle2 size={14} className="ml-auto text-olive" /> : null}
              </button>
            </li>
          ))}
        </ul>
        {d ? (
          <div className="rounded-xl border border-line p-3 text-sm">
            <b>{d.name}</b><p className="mt-1 text-ink-2">{d.blurb}</p>
            {found.includes(d.id) ? (
              <button className="btn btn-primary mt-3 w-full justify-center" onClick={() => travel(d.id)}><Compass size={16} /> Fast travel</button>
            ) : <p className="mt-2 text-xs text-ink-2">Walk there once to unlock fast travel.</p>}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function SettingsContent() {
  const s = useSettings();
  const reset = useProgress(st => st.reset);
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="space-y-5 text-sm">
      <fieldset>
        <legend className="mb-2 font-semibold">Graphics quality</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(Object.keys(qualities) as QualityId[]).map(q => (
            <button key={q} onClick={() => s.set({ quality: q, autoQuality: false })} className={`btn justify-center ${s.quality === q ? 'btn-primary' : ''}`}>{qualities[q].label}</button>
          ))}
        </div>
        <p className="mt-1 text-xs text-ink-2">Changes resolution, shadows, ambient occlusion, bloom, draw distance and tree density. Picking one turns off automatic quality.</p>
      </fieldset>
      <label className="flex items-center justify-between gap-4">Volume
        <input type="range" min={0} max={1} step={0.05} value={s.volume} onChange={e => s.set({ volume: +e.target.value })} className="w-48 accent-[#c2410c]" />
      </label>
      <label className="flex items-center justify-between">Mute all sound<input type="checkbox" checked={s.muted} onChange={e => s.set({ muted: e.target.checked })} className="h-4 w-4 accent-[#c2410c]" /></label>
      <label className="flex items-center justify-between">City music<input type="checkbox" checked={s.music} onChange={e => s.set({ music: e.target.checked })} className="h-4 w-4 accent-[#c2410c]" /></label>
      <label className="flex items-center justify-between gap-4">Mouse sensitivity
        <input type="range" min={0.2} max={2} step={0.05} value={s.sensitivity} onChange={e => s.set({ sensitivity: +e.target.value })} className="w-48 accent-[#c2410c]" />
      </label>
      <label className="flex items-center justify-between">Invert Y<input type="checkbox" checked={s.invertY} onChange={e => s.set({ invertY: e.target.checked })} className="h-4 w-4 accent-[#c2410c]" /></label>
      <label className="flex items-center justify-between">Reduce motion (shortens the intro, calmer camera)<input type="checkbox" checked={s.reducedMotion} onChange={e => s.set({ reducedMotion: e.target.checked })} className="h-4 w-4 accent-[#c2410c]" /></label>
      <label className="flex items-center justify-between">Skip intro next time<input type="checkbox" checked={s.skipIntro} onChange={e => s.set({ skipIntro: e.target.checked })} className="h-4 w-4 accent-[#c2410c]" /></label>
      <label className="flex items-center justify-between">AutoWalker gait (trial: walk/run speed from the planted foot)<input type="checkbox" checked={s.autoWalker} onChange={e => s.set({ autoWalker: e.target.checked })} className="h-4 w-4 accent-[#c2410c]" /></label>
      <label className="flex items-center justify-between">Show minimap<input type="checkbox" checked={s.minimap} onChange={e => s.set({ minimap: e.target.checked })} className="h-4 w-4 accent-[#c2410c]" /></label>
      <fieldset>
        <legend className="mb-2 font-semibold">Camera</legend>
        <div className="grid grid-cols-2 gap-2">
          {(['third', 'cinematic'] as CameraMode[]).map(m => (
            <button key={m} onClick={() => s.set({ cameraMode: m })} className={`btn justify-center capitalize ${s.cameraMode === m ? 'btn-primary' : ''}`}>{m === 'third' ? 'Third person' : 'Cinematic'}</button>
          ))}
        </div>
      </fieldset>
      <div className="border-t border-line pt-4">
        {confirm ? (
          <div className="flex items-center gap-2"><span>Erase all exploration progress?</span>
            <button className="btn" onClick={() => setConfirm(false)}>Keep</button>
            <button className="btn btn-primary" onClick={() => { reset(); runtime.teleport = SPAWN.clone(); setConfirm(false); }}>Erase</button></div>
        ) : <button className="btn" onClick={() => setConfirm(true)}><RotateCcw size={16} /> Reset progress</button>}
      </div>
    </div>
  );
}

export default function Panels() {
  const panel = useSession(s => s.panel);
  const open = useSession(s => s.openPanel);
  if (!panel) return null;
  if (panel.type === 'map') return <Shell title="City map" icon={<MapPinned size={16} />} wide><MapContent /></Shell>;
  if (panel.type === 'settings') return <Shell title="Settings" icon={<Settings2 size={16} />}><SettingsContent /></Shell>;
  if (panel.type === 'pause') {
    return (
      <Shell title="Paused" icon={<Play size={16} />}>
        <div className="grid gap-2">
          <button className="btn btn-primary justify-center" onClick={() => { useSession.getState().closePanel(); lockPointer(); }}><Play size={16} /> Resume</button>
          <button className="btn justify-center" onClick={() => open({ type: 'map' })}><MapPinned size={16} /> City map</button>
          <button className="btn justify-center" onClick={() => open({ type: 'settings' })}><Settings2 size={16} /> Settings</button>
          <button className="btn justify-center" onClick={() => { useSession.getState().setMode('recruiter'); useSession.getState().closePanel(); }}><Briefcase size={16} /> Recruiter tour</button>
        </div>
      </Shell>
    );
  }
  const it = interactableById[panel.id];
  if (!it) return null;
  const body = it.kind === 'project' ? <ProjectContent id={it.ref!} /> : it.kind === 'skill' ? <SkillContent id={it.ref!} /> : it.kind === 'career' ? <CareerContent id={it.ref!} /> : it.kind === 'link' ? <LinkContent /> : it.kind === 'game' ? <GameContent /> : it.kind === 'contact' ? <ContactContent /> : it.kind === 'profile' ? <ProfileContent /> : it.kind === 'missions' ? <MissionsContent /> : it.kind === 'about' ? <AboutContent /> : it.kind === 'map' ? <MapContent /> : <DistrictContent id={it.ref as DistrictId} />;
  const icon = it.kind === 'game' ? <Play size={16} /> : it.kind === 'contact' ? <Mail size={16} /> : it.kind === 'profile' ? <Briefcase size={16} /> : it.kind === 'missions' ? <Flag size={16} /> : it.kind === 'map' ? <MapPinned size={16} /> : <Info size={16} />;
  return <Shell title={it.title} icon={icon} wide={it.kind === 'game' || it.kind === 'project' ? 'xl' : it.kind === 'map'}>{body}</Shell>;
}
