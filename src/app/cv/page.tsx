// Plain, fast, indexable version of the portfolio: no 3D, readable in 30 seconds.
import type { Metadata } from 'next';
import Link from 'next/link';
import { profile, projects, career, skills } from '@/game/data/portfolio';

export const metadata: Metadata = {
  title: 'Chirag Gour — CV',
  description: `${profile.roles[0]}. ${profile.headline}`,
};

const linkCls = 'underline decoration-ink/30 underline-offset-4 hover:decoration-accent';

export default function CV() {
  const work = [...projects].sort((a, b) => (b.impact?.length ?? 0) - (a.impact?.length ?? 0));
  return (
    // the game locks body scrolling, so this page scrolls its own container
    <div className="h-full overflow-y-auto bg-paper">
    <main className="mx-auto max-w-3xl px-6 py-14 text-ink">
      <header>
        <h1 className="font-serif text-6xl leading-none">{profile.name}</h1>
        <p className="mt-3 text-lg text-ink-2">{profile.roles.slice(0, 3).join(' · ')}</p>
        <p className="mt-4 text-[15px] leading-relaxed">{profile.headline}</p>
        <nav className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm">
          <a className={linkCls} href={`mailto:${profile.email}`}>{profile.email}</a>
          <a className={linkCls} href={profile.linkedin}>LinkedIn</a>
          <a className={linkCls} href={profile.github}>GitHub</a>
          <a className={linkCls} href={profile.resume} download="Chirag-Gour-Resume.pdf">Résumé (PDF)</a>
          <Link className={`${linkCls} font-semibold text-accent`} href="/">Walk the 3D city →</Link>
        </nav>
      </header>

      <section className="mt-12">
        <h2 className="text-xs font-semibold uppercase tracking-[0.25em] text-ink-2">Experience</h2>
        <ol className="mt-4 space-y-5">
          {[...career].reverse().map(c => (
            <li key={c.id}>
              <div className="text-xs uppercase tracking-[0.14em] text-ink-2">{c.dates ?? ''}</div>
              <h3 className="font-semibold">{c.title} <span className="font-normal text-ink-2">· {c.org}</span></h3>
              <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm leading-relaxed">{c.points.map(p => <li key={p}>{p}</li>)}</ul>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-12">
        <h2 className="text-xs font-semibold uppercase tracking-[0.25em] text-ink-2">Projects</h2>
        <ul className="mt-4 space-y-5">
          {work.map(p => (
            <li key={p.id}>
              <h3 className="font-semibold">{p.live ? <a className={linkCls} href={p.live}>{p.name}</a> : p.name} <span className="font-normal text-ink-2">· {p.tagline}</span></h3>
              {p.impact ? <p className="mt-0.5 text-sm font-medium text-accent">{p.impact.map(i => `${i.value} ${i.label}`).join(' · ')}</p> : null}
              <p className="mt-0.5 text-xs text-ink-2">{p.stack.join(' · ')}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-12">
        <h2 className="text-xs font-semibold uppercase tracking-[0.25em] text-ink-2">Skills</h2>
        <dl className="mt-4 space-y-2 text-sm">
          {skills.map(g => <div key={g.id}><dt className="inline font-semibold">{g.name}: </dt><dd className="inline">{g.items.join(', ')}</dd></div>)}
        </dl>
      </section>

      <section className="mt-12 text-sm">
        <h2 className="text-xs font-semibold uppercase tracking-[0.25em] text-ink-2">Education</h2>
        <p className="mt-3"><b>{profile.education.degree}</b> · {profile.education.school} · {profile.education.years}</p>
      </section>
    </main>
    </div>
  );
}
