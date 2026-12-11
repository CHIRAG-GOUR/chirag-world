'use client';
// Contact + résumé buttons shared by the HUD panel, the recruiter tour, the intro finale and the mailbox.
import { Mail, UserRound, FileDown, FolderGit2, ArrowUpRight } from 'lucide-react';
import { profile, type Impact } from '../data/portfolio';

export function ContactLinks({ primary = true }: { primary?: boolean }) {
  return (
    <div className="flex flex-wrap gap-2">
      <a className={`btn ${primary ? 'btn-primary' : ''}`} href={`mailto:${profile.email}?subject=${encodeURIComponent('Hello Chirag')}`}><Mail size={16} /> Email me</a>
      <a className="btn" href={profile.linkedin} target="_blank" rel="noopener noreferrer"><UserRound size={16} /> LinkedIn <ArrowUpRight size={13} /></a>
      <a className="btn" href={profile.resume} download="Chirag-Gour-Resume.pdf"><FileDown size={16} /> Résumé (PDF)</a>
      <a className="btn" href={profile.github} target="_blank" rel="noopener noreferrer"><FolderGit2 size={16} /> GitHub <ArrowUpRight size={13} /></a>
    </div>
  );
}

export function ContactContent() {
  return (
    <div className="space-y-4">
      <div>
        <h3 className="font-serif text-4xl leading-tight">Let&apos;s build something.</h3>
        <p className="mt-2 text-[15px] leading-relaxed text-ink-2">Open to full-stack, product engineering and 3D / interactive web roles. The fastest way to reach me is email.</p>
      </div>
      <p className="select-all rounded-xl bg-paper-2 px-3 py-2 font-mono text-sm">{profile.email}</p>
      <ContactLinks />
    </div>
  );
}

/** Résumé-backed results as large numbers. */
export function ImpactRow({ items }: { items?: Impact[] }) {
  if (!items?.length) return null;
  return (
    <dl className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:gap-6">
      {items.map(i => (
        <div key={i.label}><dt className="font-serif text-3xl leading-none text-accent">{i.value}</dt><dd className="mt-1 max-w-48 text-xs text-ink-2">{i.label}</dd></div>
      ))}
    </dl>
  );
}
