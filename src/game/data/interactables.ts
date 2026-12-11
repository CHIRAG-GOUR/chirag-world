// Data-driven interactables. The interaction system, prompts, panels and progress all read this table;
// no building has hand-written interaction logic.
import { districts, type DistrictId } from './world';
import { exhibits, frontOf, type Exhibit } from './exhibits';
import { projects } from './portfolio';

export const GAME_URL = 'https://chirag-gour.github.io/CHIRAG-GOUR/'; // Chirag's GitHub arcade (GitHub Pages allows embedding)

export type PanelKind = 'profile' | 'map' | 'missions' | 'about' | 'district' | 'action' | 'zone' | 'game' | 'contact' | 'project' | 'skill' | 'career' | 'link';

export type Interactable = {
  id: string;
  label: string; // prompt text: "Press E to <label>"
  title: string;
  kind: PanelKind;
  position: [number, number, number];
  radius: number;
  district: DistrictId;
  ref?: string; // content id for the panel (district id, project id, …)
};

const EXHIBIT: Record<Exhibit['kind'], (e: Exhibit) => Pick<Interactable, 'kind' | 'label'>> = {
  project: e => { const p = projects.find(q => q.id === e.ref); return { kind: 'project', label: `${p?.live && p.embed !== false ? 'use' : 'see'} ${e.title}` }; },
  case: () => ({ kind: 'project', label: 'read the case study' }),
  lab: e => ({ kind: 'project', label: `step into the ${e.title} lab` }),
  skill: e => ({ kind: 'skill', label: `read the ${e.title} stack` }),
  career: () => ({ kind: 'career', label: 'read this chapter' }),
  link: () => ({ kind: 'link', label: 'open GitHub' }),
  profile: () => ({ kind: 'profile', label: 'read the résumé' }),
};

/** Landmark prompts that should not each get a pin on the city map. */
export const EXHIBIT_KINDS: PanelKind[] = ['project', 'skill', 'career', 'link'];

export const interactables: Interactable[] = [
  // home: the desk is an action (stand up), the yard is a walk-in zone (no key press)
  { id: 'desk', label: 'get up from the desk', title: 'Desk', kind: 'action', position: [30, 0, 90.6], radius: 1.6, district: 'home' },
  { id: 'yard', label: '', title: 'Front yard', kind: 'zone', position: [30, 0, 74], radius: 4.5, district: 'home' },
  { id: 'mailbox', label: 'contact Chirag', title: 'Contact', kind: 'contact', position: [31.6, 0, 78.4], radius: 1.8, district: 'home' },
  { id: 'boxing', label: 'box the bag', title: 'Boxing', kind: 'action', position: [33.8, 0, 85.7], radius: 1.2, district: 'home' },
  { id: 'arcade', label: 'play Chirag: The Game', title: 'Chirag: The Game', kind: 'game', position: [33.7, 0, 90.0], radius: 1.4, district: 'home' },
  { id: 'monument', label: 'meet the developer', title: 'Chirag Gour', kind: 'profile', position: [0, 0, -21], radius: 6, district: 'plaza' },
  { id: 'map-table', label: 'read the city map', title: 'City Map', kind: 'map', position: [17, 0, 8], radius: 4, district: 'plaza' },
  { id: 'mission-board', label: 'view missions', title: 'Mission Board', kind: 'missions', position: [-17, 0, 8], radius: 4, district: 'plaza' },
  { id: 'kiosk', label: 'learn how this city works', title: 'Visitor Information', kind: 'about', position: [7, 0, 25], radius: 3.5, district: 'plaza' },
  // district gateways: a signed arch where each boulevard meets the district
  ...districts.filter(d => d.id !== 'plaza' && d.id !== 'home').map((d): Interactable => {
    const [cx, cz] = d.center;
    const len = Math.hypot(cx, cz);
    // inside the district's reserved land, on the side facing the plaza
    const k = (len - (d.radius - 14)) / len;
    return { id: `gate-${d.id}`, label: `read about the ${d.name}`, title: d.name, kind: 'district', position: [cx * k, 0, cz * k], radius: 5, district: d.id, ref: d.id };
  }),
  // district landmarks (data/exhibits.ts)
  ...exhibits.map((e): Interactable => ({ id: e.id, ...EXHIBIT[e.kind](e), title: e.title, position: frontOf(e), radius: e.kind === 'lab' ? 6.5 : 4, district: e.district, ref: e.ref })),
];

export const interactableById = Object.fromEntries(interactables.map(i => [i.id, i])) as Record<string, Interactable>;
