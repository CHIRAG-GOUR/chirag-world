'use client';
// Scroll-driven intro story. A tall invisible scroller sets runtime.intro.target; IntroCamera smooths it into
// runtime.intro.p and flies the camera along introPath; this overlay reads the same smoothed value every frame
// and writes CSS variables (--v visibility, --l progress), so text, camera and the iris wipe never drift apart.
import { lockPointer } from '../camera/pointerLock';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Compass, Briefcase, ChevronDown, ArrowRight, Volume2, VolumeX } from 'lucide-react';
import { setIntro, unlockAudio, audioRunning } from '../audio/soundscape';
import { useSession, useSettings } from '../state/stores';
import { profile, projects, career } from '../data/portfolio';
import { districts } from '../data/world';
import { runtime } from '../player/runtime';
import { ContactLinks, ImpactRow } from './Contact';
import { CHAPTERS, STARTS, TOTAL, FEATURED, irisAt, locate } from '../systems/introPath';

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const FADE = 0.22; // chapter text fades over this much scroll (introPath units)
const RAIL = [...new Set(CHAPTERS.map(c => c.rail))];
const CARD: Record<string, string> = { city: '02 · The city', [CHAPTERS.find(c => c.ref)!.id]: '04 · The work', start: '05 · Your turn' };

/** Staggered rise driven by the chapter's --v: item i starts a little after item i-1. */
const rise = (i: number, px = 26): CSSProperties => {
  const t = `clamp(0, calc(var(--v) * 1.7 - ${(i * 0.13).toFixed(2)}), 1)`;
  return { opacity: t, transform: `translate3d(0, calc((1 - ${t}) * ${px}px), 0)` };
};
/** Letters slide up out of a clipped line. */
function Kinetic({ text, className }: { text: string; className?: string }) {
  const words = text.split(' ');
  let n = 0; // letter index across words, for the stagger
  const step = Math.min(0.06, 1 / text.length); // long titles stagger tighter so every letter lands by --v = 1
  return (
    <span className={className} aria-label={text}>
      {words.map((word, w) => (
        // words never break mid-letter; the clip box is padded so descenders are not cut
        <span key={w} aria-hidden className="inline-block whitespace-nowrap">
          {[...word].map((ch, i) => {
            const t = `clamp(0, calc(var(--v) * 2.2 - ${(n++ * step).toFixed(3)}), 1)`;
            return <span key={i} className="-my-[0.15em] inline-block overflow-hidden py-[0.15em] align-bottom"><span className="inline-block" style={{ transform: `translate3d(0, calc((1 - ${t}) * 125%), 0)` }}>{ch}</span></span>;
          })}
          {w < words.length - 1 ? '\u00a0' : null}
        </span>
      ))}
    </span>
  );
}
const Kicker = ({ n, children }: { n: string; children: React.ReactNode }) => (
  <p className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.3em] text-ink-2" style={rise(0)}>
    <span className="h-px w-8 bg-accent" style={{ transform: 'scaleX(var(--v))', transformOrigin: 'left' }} />{n} · {children}
  </p>
);
const H2 = ({ children, i = 1 }: { children: React.ReactNode; i?: number }) => (
  <h2 className="mt-3 font-serif text-[2.6rem] leading-[1.02] text-ink md:text-7xl [@media(max-height:500px)]:text-4xl" style={rise(i, 40)}>{children}</h2>
);

function begin(mode: 'explorer' | 'recruiter') {
  const s = useSession.getState();
  s.setMode(mode);
  s.setPhase('playing');
  if (mode === 'explorer') lockPointer(); // mouse-look straight away, cursor hidden until Esc
  // explorer: fly down to the player (skippable via settings); recruiter: stay cinematic
  runtime.inputEnabled = mode === 'recruiter' || useSettings.getState().skipIntro;
  if (mode === 'recruiter') useSettings.getState().set({ cameraMode: 'cinematic' });
}

export default function Intro() {
  const phase = useSession(s => s.phase);
  return phase === 'intro' ? <Story /> : null;
}

function Story() {
  const scroller = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const iris = useRef<HTMLDivElement>(null);
  const irisCard = useRef<HTMLParagraphElement>(null);
  const skip = useRef<HTMLButtonElement>(null);
  const reduced = useSettings(s => s.reducedMotion);
  const skipNext = useSettings(s => s.skipIntro);
  const muted = useSettings(s => s.muted);
  const [, rerender] = useState(0);
  const soundOn = !muted && audioRunning();
  const toggleSound = () => {
    if (!soundOn) { unlockAudio(); useSettings.getState().set({ muted: false }); } else useSettings.getState().set({ muted: true });
    window.setTimeout(() => rerender(n => n + 1), 80); // the audio context resumes asynchronously
  };

  // the intro's own theme plays while the story is on screen
  useEffect(() => { setIntro(true); return () => setIntro(false); }, []);

  const goto = (u: number) => {
    const sc = scroller.current;
    if (sc) sc.scrollTop = (u / TOTAL) * (sc.scrollHeight - sc.clientHeight);
  };

  useEffect(() => {
    const sc = scroller.current!;
    const start = useSettings.getState().skipIntro ? TOTAL : 0;
    runtime.intro.target = runtime.intro.p = start;
    goto(start);
    sc.focus({ preventScroll: true });
    const born = performance.now();
    let raf = 0, card = '';
    const sections = [...stage.current!.querySelectorAll<HTMLElement>('[data-ch]')].sort((a, b) => +a.dataset.ch! - +b.dataset.ch!);
    const rail = [...stage.current!.querySelectorAll<HTMLElement>('[data-rail]')];
    const tick = () => {
      const u = runtime.intro.p, last = CHAPTERS.length - 1;
      stage.current?.style.setProperty('--u', (u / TOTAL).toFixed(4));
      CHAPTERS.forEach((c, i) => {
        const el = sections[i];
        if (!el) return;
        const s = STARTS[i], e = s + c.len;
        const vin = i === 0 ? Math.min(1, (performance.now() - born) / 1400) : clamp01((u - s + FADE) / FADE);
        const v = Math.min(vin, i === last ? 1 : clamp01((e + FADE - u) / FADE));
        el.style.setProperty('--v', v.toFixed(3));
        el.style.setProperty('--l', clamp01((u - s) / c.len).toFixed(3));
        el.style.visibility = v > 0.01 ? 'visible' : 'hidden';
      });
      // iris wipe on cuts, with the next chapter's title card inside it
      const o = irisAt(u), ir = iris.current;
      if (ir) {
        ir.style.visibility = o < 1 ? 'visible' : 'hidden';
        const R = o * Math.hypot(innerWidth, innerHeight) * 0.55;
        ir.style.maskImage = ir.style.webkitMaskImage = `radial-gradient(circle at 50% 50%, transparent ${R}px, #000 ${R + 1}px)`;
        const { i, gap } = locate(u);
        const next = gap !== null ? CARD[CHAPTERS[i + 1]?.id] ?? '' : '';
        if (next && next !== card && irisCard.current) irisCard.current.textContent = card = next;
        if (irisCard.current) irisCard.current.style.opacity = String(clamp01(1 - o * 2.2));
      }
      const active = CHAPTERS[locate(u + FADE).i].rail;
      rail.forEach(b => b.setAttribute('data-active', String(b.dataset.rail === active)));
      if (skip.current) skip.current.style.visibility = u > STARTS[last] - 0.3 ? 'hidden' : 'visible';
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const onScroll = () => {
    const sc = scroller.current!;
    runtime.intro.target = (sc.scrollTop / Math.max(1, sc.scrollHeight - sc.clientHeight)) * TOTAL;
  };
  const box = 'absolute inset-0 flex items-end px-6 pb-[max(2.5rem,env(safe-area-inset-bottom))] md:items-center md:px-14 md:pb-0 [@media(max-height:500px)]:items-center [@media(max-height:500px)]:pb-0';
  const work = CHAPTERS.map((c, i) => [c, i] as const).filter(([c]) => c.ref);

  return (
    <>
      {/* the scroll track: ~0.6 screen per timeline unit */}
      <div ref={scroller} tabIndex={0} aria-label="Intro story. Scroll to continue." onScroll={onScroll}
        className="fixed inset-0 z-30 overflow-y-auto overscroll-none outline-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div style={{ height: `${TOTAL * 60 + 100}dvh` }} />
      </div>

      <div ref={stage} className="pointer-events-none fixed inset-0 z-30 text-ink">
        {/* scrims keep text legible over the 3D scene */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#f7f5f0]/95 via-[#f7f5f0]/55 via-45% to-transparent to-75% md:bg-gradient-to-r md:from-[#f7f5f0]/90 md:via-[#f7f5f0]/40 md:to-transparent md:to-60% [@media(max-height:500px)]:bg-gradient-to-r" />

        {/* 00 hello */}
        <section data-ch={0} className={box}>
          <div className="relative max-w-xl">
            <p className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.3em] text-ink-2" style={rise(0)}>
              <span className="h-px w-8 bg-accent" style={{ transform: 'scaleX(var(--v))', transformOrigin: 'left' }} />A portfolio you can walk through
            </p>
            <h1 className="mt-3 font-serif text-6xl leading-none md:text-8xl [@media(max-height:500px)]:text-5xl"><Kinetic text={profile.name} /></h1>
            <p className="mt-4 text-lg text-ink-2 [@media(max-height:500px)]:mt-2 [@media(max-height:500px)]:text-base" style={rise(3)}>{profile.roles.slice(0, 3).join(' · ')}</p>
            <p className="mt-3 max-w-md text-[15px] leading-relaxed [@media(max-height:500px)]:hidden" style={rise(4)}>{profile.headline} This is the story of how that work turned into a city.</p>
          </div>
        </section>
        <div className="absolute bottom-6 left-1/2 flex -translate-x-1/2 flex-col items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.3em] text-ink-2 max-md:hidden"
          style={{ opacity: 'clamp(0, calc(1 - var(--u) * 40), 1)' }}>
          Scroll<ChevronDown size={16} className={reduced ? '' : 'animate-bounce'} />
        </div>

        {/* 01 desk */}
        <section data-ch={1} className={box}>
          <div className="max-w-xl">
            <Kicker n="01">The desk</Kicker>
            <H2>Every product starts as a blank file.</H2>
            <p className="mt-4 max-w-md text-[15px] leading-relaxed text-ink [@media(max-height:500px)]:mt-2" style={rise(2)}>A laptop, VS Code and a problem worth solving. That is where each of these projects began.</p>
            <p className="mt-4 text-sm text-ink-2 [@media(max-height:500px)]:hidden" style={rise(3)}><b className="text-ink">{profile.education.degree}</b> · {profile.education.school} · {profile.education.years}</p>
          </div>
        </section>

        {/* 02 city */}
        <section data-ch={2} className={box}>
          <div className="max-w-xl">
            <Kicker n="02">The city</Kicker>
            <H2>So I turned the work into a city.</H2>
            <p className="mt-4 max-w-md text-[15px] leading-relaxed [@media(max-height:500px)]:mt-2" style={rise(2)}>
              <b>{projects.length} projects</b> across <b>{districts.length} districts</b>. Every building stands for something real.
            </p>
            <div className="mt-5 flex max-w-md flex-wrap gap-2 [@media(max-height:500px)]:hidden">
              {districts.filter(d => d.id !== 'home').map((d, i) => (
                <span key={d.id} className="chip gap-1.5 bg-paper/80" style={rise(3 + i * 0.5, 14)}>
                  <span className="h-2 w-2 rounded-full" style={{ background: d.color }} />{d.short}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* 03 career */}
        <section data-ch={3} className={box}>
          <div className="max-w-xl">
            <Kicker n="03">The road so far</Kicker>
            <H2>B.Tech to Product Associate.</H2>
            <ol className="relative mt-5 space-y-3 pl-6 [@media(max-height:500px)]:mt-3 [@media(max-height:500px)]:space-y-1">
              <span className="absolute left-[5px] top-1 bottom-1 w-px origin-top bg-ink/20" />
              <span className="absolute left-[5px] top-1 bottom-1 w-px origin-top bg-accent" style={{ transform: 'scaleY(clamp(0, calc(var(--l) * 1.3 + 0.1), 1))' }} />
              {career.map((c, i) => {
                const t = `clamp(0, calc((var(--l) * 1.3 + 0.12 - ${(i / career.length).toFixed(3)}) * 7), 1)`;
                return (
                  <li key={c.id} className="relative" style={{ opacity: `min(${t}, var(--v))`, transform: `translate3d(calc((1 - ${t}) * 16px), 0, 0)` }}>
                    <span className="absolute -left-6 top-1.5 h-[11px] w-[11px] rounded-full border-2 border-accent bg-paper" style={{ background: `color-mix(in srgb, #c2410c calc(${t} * 100%), #f7f5f0)` }} />
                    <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-2">{c.dates ?? c.org}</div>
                    <div className="text-[15px] leading-snug"><b>{c.title}</b>{c.dates ? <span className="text-ink-2 [@media(max-height:500px)]:hidden"> · {c.org}</span> : null}</div>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        {/* 04 work: one chapter per boulevard exhibit; its demo plays on the screen behind */}
        {work.map(([c, ci], k) => {
          const p = projects.find(q => q.id === c.ref)!;
          return (
            <section key={c.id} data-ch={ci} className={box}>
              <span aria-hidden className="pointer-events-none absolute right-[4vw] top-[8vh] font-serif text-[28vw] leading-none text-ink/[0.07] md:right-auto md:left-[30vw] md:text-[22vw]"
                style={{ transform: 'translate3d(0, calc((0.5 - var(--l)) * 60px), 0)', opacity: 'var(--v)' }}>{String(k + 1).padStart(2, '0')}</span>
              <div className="relative max-w-md">
                <Kicker n="04">The work · {k + 1} / {FEATURED.length}</Kicker>
                <h2 className="mt-3 font-serif text-[2.6rem] leading-[1.02] md:text-6xl [@media(max-height:500px)]:text-4xl"><Kinetic text={p.name} /></h2>
                <p className="mt-3 text-lg leading-snug text-ink-2 [@media(max-height:500px)]:mt-1 [@media(max-height:500px)]:text-base" style={rise(2)}>{p.tagline}</p>
                {p.impact ? <div className="mt-4 [@media(max-height:500px)]:hidden" style={rise(2.6)}><ImpactRow items={p.impact} /></div> : null}
                <ul className="mt-4 space-y-1 text-[15px] max-md:hidden [@media(max-height:500px)]:hidden">
                  {p.features.slice(0, 2).map((f, i) => <li key={f} className="flex gap-2" style={rise(3 + i * 0.6)}><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />{f}</li>)}
                </ul>
                <div className="mt-4 flex flex-wrap gap-1.5 [@media(max-height:500px)]:mt-2">
                  {p.stack.slice(0, 5).map((s, i) => <span key={s} className="chip bg-paper/80" style={rise(4 + i * 0.4, 12)}>{s}</span>)}
                </div>
                <p className="mt-4 text-xs text-ink-2 [@media(max-height:500px)]:hidden" style={rise(6)}>
                  Its demo is playing on the exhibit.{p.live && p.embed !== false ? <> In the city, walk up and <span className="pointer-coarse:hidden">press E</span><span className="hidden pointer-coarse:inline">tap the hand button</span> to use it live.</> : null}
                </p>
              </div>
            </section>
          );
        })}

        {/* 05 start */}
        <section data-ch={CHAPTERS.length - 1} className={box}>
          <div className="max-w-xl">
            <Kicker n="05">Your turn</Kicker>
            <H2>Now walk it yourself.</H2>
            <p className="mt-4 max-w-md text-[15px] leading-relaxed [@media(max-height:500px)]:mt-2" style={rise(2)}>Drive between districts, open every exhibit and use the projects live. Or take the two-minute recruiter tour.</p>
            <div className="pointer-events-auto mt-6 flex flex-wrap gap-3 [@media(max-height:500px)]:mt-3" style={rise(3)}>
              <button className="btn btn-primary px-5 py-3 text-base" onClick={() => begin('explorer')}><Compass size={18} /> Explore the city</button>
              <button className="btn px-5 py-3 text-base" onClick={() => begin('recruiter')}><Briefcase size={18} /> Recruiter tour (2 min)</button>
            </div>
            <div className="pointer-events-auto mt-4 [@media(max-height:500px)]:hidden" style={rise(4)}><ContactLinks primary={false} /></div>
            <div className="pointer-events-auto mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-ink-2" style={rise(5)}>
              <label className="flex items-center gap-2">
                <input type="checkbox" className="h-4 w-4 accent-[#c2410c]" checked={reduced} onChange={e => useSettings.getState().set({ reducedMotion: e.target.checked })} /> Reduce motion
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" className="h-4 w-4 accent-[#c2410c]" checked={skipNext} onChange={e => useSettings.getState().set({ skipIntro: e.target.checked })} /> Skip the story next time
              </label>
            </div>
          </div>
        </section>

        {/* iris wipe between shots */}
        <div ref={iris} className="absolute inset-0 grid place-items-center bg-[#1b1a17]" style={{ visibility: 'hidden' }}>
          <p ref={irisCard} className="font-serif text-4xl text-[#f6f3ec] md:text-6xl" />
        </div>

        {/* progress: chapter rail on wide screens, a hairline on phones */}
        <div className="absolute inset-x-0 top-0 h-[3px] origin-left bg-accent md:hidden" style={{ transform: 'scaleX(var(--u))' }} />
        <nav className="pointer-events-auto absolute right-6 top-1/2 hidden -translate-y-1/2 md:block [@media(max-height:500px)]:hidden!" aria-label="Story chapters">
          <span className="absolute right-[4px] top-2 bottom-2 w-px bg-ink/15" />
          <span className="absolute right-[4px] top-2 bottom-2 w-px origin-top bg-accent" style={{ transform: 'scaleY(var(--u))' }} />
          <ol className="relative space-y-5">
            {RAIL.map(r => (
              <li key={r} className="flex justify-end">
                <button data-rail={r} onClick={() => goto(STARTS[CHAPTERS.findIndex(c => c.rail === r)])}
                  className="group flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.2em] text-ink-2/70 transition-colors data-[active=true]:text-ink">
                  <span className="rounded bg-paper/75 px-1.5 py-0.5 transition-opacity group-data-[active=false]:opacity-0 group-hover:opacity-100!">{r}</span>
                  <span className="h-[9px] w-[9px] rounded-full border border-ink/40 bg-paper transition-transform group-data-[active=true]:scale-125 group-data-[active=true]:border-accent group-data-[active=true]:bg-accent" />
                </button>
              </li>
            ))}
          </ol>
        </nav>
        <div className="pointer-events-auto absolute right-4 top-4 flex items-center gap-2">
          <button className="flex items-center gap-1.5 rounded-full bg-paper/80 px-3.5 py-2 text-sm font-medium text-ink shadow-sm backdrop-blur hover:bg-paper pointer-coarse:px-4 pointer-coarse:py-2.5"
            onClick={toggleSound} aria-pressed={soundOn} aria-label={soundOn ? 'Mute intro music' : 'Play intro music'}>
            {soundOn ? <Volume2 size={15} /> : <VolumeX size={15} />}<span className="max-sm:hidden">{soundOn ? 'Sound on' : 'Sound off'}</span>
          </button>
          <button ref={skip} className="flex items-center gap-1.5 rounded-full bg-paper/80 px-3.5 py-2 text-sm font-medium text-ink shadow-sm backdrop-blur hover:bg-paper pointer-coarse:px-4 pointer-coarse:py-2.5"
            onClick={() => { goto(TOTAL); runtime.intro.p = TOTAL; }}>Skip intro <ArrowRight size={15} /></button>
        </div>
      </div>
    </>
  );
}
