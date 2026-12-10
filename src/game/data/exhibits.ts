// Where every district landmark stands. Landmarks.tsx draws them; interactables.ts turns each into an
// E-prompt at its front. All content comes from portfolio.ts (nothing here is invented).
import { career, projects, skills } from './portfolio';
import type { DistrictId } from './world';

export type ExhibitKind = 'project' | 'skill' | 'career' | 'link' | 'profile' | 'case' | 'lab';
/** ry: the way the exhibit faces; its front is (sin ry, cos ry). */
export type Exhibit = { id: string; kind: ExhibitKind; ref: string; district: DistrictId; x: number; z: number; ry: number; title: string; front: number };

const D = Math.SQRT1_2;

// Project Museum: twelve exhibits lining both sides of the east boulevard (z = 0), the rest facing the
// cross street (x = 120). Featured work first, so it gets the boulevard.
const FEATURED = ['skillizee', 'eat-better', 'salty', 'olympiad', 'lessonforge', 'chronos', 'zeeprep', 'voice-bridge', 'gemini-sentinel', 'podcast', 'architecture', 'student-dashboard'];
const museumOrder = [...FEATURED.filter(id => projects.some(p => p.id === id)), ...projects.map(p => p.id).filter(id => !FEATURED.includes(id))];
const CROSS: [number, number, number][] = [[101, -32, Math.PI / 2], [101, -46, Math.PI / 2], [139, -32, -Math.PI / 2], [139, -46, -Math.PI / 2], [101, 32, Math.PI / 2], [101, 46, Math.PI / 2], [139, 32, -Math.PI / 2], [139, 46, -Math.PI / 2]];
const museum: Exhibit[] = museumOrder.map((id, i) => {
  const p = projects.find(q => q.id === id)!;
  const base = { id: `exhibit-${id}`, kind: 'project' as const, ref: id, district: 'museum' as const, title: p.name, front: 4 };
  if (i < 12) { const side = i < 6 ? -1 : 1; return { ...base, x: [75, 90, 105, 135, 150, 165][i % 6], z: side * 18, ry: side < 0 ? 0 : Math.PI }; }
  const [x, z, ry] = CROSS[(i - 12) % CROSS.length];
  return { ...base, x, z, ry };
});

// Developer District: one tower per skill group along the west boulevard
const developer: Exhibit[] = skills.map((g, i) => {
  const side = i < 4 ? -1 : 1;
  return { id: `tower-${g.id}`, kind: 'skill', ref: g.id, district: 'developer', x: [-160, -140, -100, -80][i % 4], z: side * 24, ry: side < 0 ? 0 : Math.PI, title: g.name, front: 11 };
});

// Career District: a walk of rising steles heading away from the crossroads, oldest first
const careerWalk: Exhibit[] = career.map((c, i) => {
  const along = 8 + i * 9, off = i % 2 ? 4 : -4;
  return {
    id: `stele-${c.id}`, kind: 'career', ref: c.id, district: 'career',
    x: 128 + along * D + off * D, z: -128 - along * D + off * D, ry: -Math.PI / 4, title: c.title, front: 2.6,
  };
});

// Product District: two case studies told as problem → solution → shipped → stack
const product: Exhibit[] = [
  { id: 'case-podcast', kind: 'case', ref: 'podcast', district: 'product', x: -150, z: 80, ry: Math.PI, title: 'Case study · Podcast AI Studio', front: 4 },
  { id: 'case-gemini-sentinel', kind: 'case', ref: 'gemini-sentinel', district: 'product', x: -78, z: 150, ry: Math.PI / 2, title: 'Case study · Gemini Sentinel', front: 4 },
];

// Innovation Lab: a glass dome per AI, automation and 3D project
const LAB = ['podcast', 'mood-mirror', 'ar-gesture', 'eat-better', 'physics', 'celestial'];
const domeAt: [number, number][] = [[-161, -90], [-139, -90], [-161, -150], [-139, -150], [-90, -161], [-90, -139]];
const lab: Exhibit[] = LAB.map((id, i) => {
  const [x, z] = domeAt[i];
  return { id: `dome-${id}`, kind: 'lab', ref: id, district: 'innovation', x, z, ry: Math.atan2(-120 - x, -120 - z), title: projects.find(p => p.id === id)!.name, front: 0 };
});

// The Skyline: the tower, and three boards at its foot
const skyline: Exhibit[] = [
  { id: 'sky-resume', kind: 'profile', ref: 'profile', district: 'skyline', x: -14, z: -138, ry: Math.PI / 2, title: 'Résumé', front: 3 },
  { id: 'sky-github', kind: 'link', ref: 'github', district: 'skyline', x: -14, z: -150, ry: Math.PI / 2, title: 'GitHub', front: 3 },
  { id: 'sky-now', kind: 'career', ref: 'skillizee-associate', district: 'skyline', x: -14, z: -162, ry: Math.PI / 2, title: 'Right now', front: 3 },
];

export const exhibits: Exhibit[] = [...museum, ...developer, ...careerWalk, ...product, ...lab, ...skyline];
export const frontOf = (e: Exhibit): [number, number, number] => [e.x + Math.sin(e.ry) * e.front, 0, e.z + Math.cos(e.ry) * e.front];
