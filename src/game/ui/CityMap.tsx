'use client';
// SVG city map generated from the same layout data as the 3D world (minimap + full map):
// blocks, parks, building footprints, cased streets with centre lines, districts, landmarks, the car and you.
// Moving markers are updated through refs every frame; the map itself only re-renders when progress changes,
// and the minimap slides a pre-drawn layer with a GPU transform (no re-rasterising while you drive).
import { memo, useEffect, useRef } from 'react';
import { Car, MapPin, Navigation } from 'lucide-react';
import { districts, type DistrictId } from '../data/world';
import { interactables, EXHIBIT_KINDS } from '../data/interactables';
import { streetLines, city, CITY_HALF, PLAZA_R, STREET_W } from '../world/layout';
import { runtime, ride } from '../player/runtime';
import { useProgress } from '../state/stores';

const EXTENT = CITY_HALF + 20;
const VIEW = `${-EXTENT} ${-EXTENT} ${EXTENT * 2} ${EXTENT * 2}`;
const ZOOM = 3.6; // minimap magnification
const C = {
  land: '#dfe5d3', ground: '#ebe6da', block: '#e3dccb', building: '#cdc3ae', buildingEdge: '#b9ae97',
  park: '#c5d8a8', plaza: '#e8d9b8', casing: '#c9c1af', road: '#fbfaf6', line: '#e3b74a', ink: '#1c1b19',
};
const deg = (yaw: number) => (-yaw * 180) / Math.PI + 180;
const youYaw = () => (runtime.driving ? ride().yaw : runtime.facing);

/** Streets, blocks and buildings: never change. */
const Ground = memo(function Ground() {
  const lo = -CITY_HALF, len = CITY_HALF * 2;
  return (
    <g>
      <rect x={-EXTENT} y={-EXTENT} width={EXTENT * 2} height={EXTENT * 2} fill={C.land} />
      <rect x={lo} y={lo} width={len} height={len} fill={C.ground} rx={6} />
      {city.blocks.map((b, i) => (
        <rect key={i} x={b.x0 + 1} y={b.z0 + 1} width={b.x1 - b.x0 - 2} height={b.z1 - b.z0 - 2} rx={2}
          fill={b.kind === 'park' ? C.park : b.kind === 'plaza' ? C.plaza : C.block} />
      ))}
      {city.buildings.map((b, i) => (
        <rect key={i} x={b.x - b.w / 2} y={b.z - b.d / 2} width={b.w} height={b.d} fill={C.building} stroke={C.buildingEdge} strokeWidth={0.6} />
      ))}
      {streetLines.map(l => <g key={`c${l}`} fill={C.casing}>
        <rect x={l - STREET_W / 2 - 0.8} y={lo} width={STREET_W + 1.6} height={len} />
        <rect x={lo} y={l - STREET_W / 2 - 0.8} width={len} height={STREET_W + 1.6} />
      </g>)}
      {streetLines.map(l => <g key={`r${l}`} fill={C.road}>
        <rect x={l - STREET_W / 2} y={lo} width={STREET_W} height={len} />
        <rect x={lo} y={l - STREET_W / 2} width={len} height={STREET_W} />
      </g>)}
      {streetLines.map(l => (
        <g key={`l${l}`} stroke={C.line} strokeWidth={0.5} strokeDasharray="4 4">
          <line x1={l} y1={lo} x2={l} y2={lo + len} />
          <line x1={lo} y1={l} x2={lo + len} y2={l} />
        </g>
      ))}
      <circle cx={0} cy={0} r={PLAZA_R} fill={C.plaza} stroke={C.casing} strokeWidth={1.5} />
      <circle cx={0} cy={0} r={8} fill={C.park} />
    </g>
  );
});

/** Districts + landmark pins: change only with progress. */
function Places({ label, onSelect, selected }: { label: number; onSelect?: (id: DistrictId) => void; selected?: DistrictId | null }) {
  const found = useProgress(s => s.districts);
  const visited = useProgress(s => s.interacted);
  return (
    <g>
      {districts.map(d => {
        const known = found.includes(d.id);
        return (
          <g key={d.id} onClick={() => onSelect?.(d.id)} style={{ cursor: onSelect ? 'pointer' : 'default' }}>
            <circle cx={d.center[0]} cy={d.center[1]} r={d.radius} fill={d.color} fillOpacity={known ? 0.38 : 0.12}
              stroke={selected === d.id ? '#c2410c' : d.color} strokeWidth={selected === d.id ? 4 : 2} strokeDasharray={known ? undefined : '6 5'} />
            <text x={d.center[0]} y={d.center[1] + label / 3} textAnchor="middle" fontSize={label} fontWeight={700} fill={C.ink}
              stroke="#fbfaf6" strokeWidth={label / 4} paintOrder="stroke">{d.short}</text>
          </g>
        );
      })}
      {interactables.filter(it => !EXHIBIT_KINDS.includes(it.kind)).map(it => (
        <g key={it.id} transform={`translate(${it.position[0]} ${it.position[2]}) scale(1.3)`}>
          <path d="M0 0 C-2 -4 -5 -6 -5 -9 A5 5 0 0 1 5 -9 C5 -6 2 -4 0 0 Z" fill={visited.includes(it.id) ? '#6b7a2e' : '#c2410c'} stroke="#fbfaf6" strokeWidth={1.2} />
          <circle cy={-9} r={1.8} fill="#fbfaf6" />
        </g>
      ))}
    </g>
  );
}

const CarMark = () => (
  <g>
    <rect x={-3.2} y={-6} width={6.4} height={12} rx={2.2} fill="#f6c400" stroke={C.ink} strokeWidth={1} />
    <rect x={-2.4} y={-3.2} width={4.8} height={3} rx={0.8} fill={C.ink} opacity={0.7} />
  </g>
);
const YouMark = ({ driving = false }: { driving?: boolean }) => (
  <g>
    <circle r={9} fill="#2563eb" opacity={0.15} />
    <path d="M0 -8 L6 6 L0 3 L-6 6 Z" fill={driving ? '#f6c400' : '#2563eb'} stroke="#fbfaf6" strokeWidth={1.6} strokeLinejoin="round" />
  </g>
);

/** Full city map (map panel). Markers move via refs at ~15 Hz. */
export function MapSvg({ onSelect, selected }: { onSelect?: (id: DistrictId) => void; selected?: DistrictId | null }) {
  const you = useRef<SVGGElement>(null), car = useRef<SVGGElement>(null);
  useEffect(() => {
    let raf = 0, last = 0;
    const tick = (t: number) => {
      if (t - last > 66) {
        last = t;
        you.current?.setAttribute('transform', `translate(${runtime.position.x} ${runtime.position.z}) rotate(${deg(youYaw())}) scale(1.4)`);
        const c = runtime.car;
        car.current?.setAttribute('transform', `translate(${c.position.x} ${c.position.z}) rotate(${deg(c.yaw)}) scale(1.2)`);
        car.current?.setAttribute('visibility', runtime.driving ? 'hidden' : 'visible');
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <svg viewBox={VIEW} className="h-full w-full" role="img" aria-label="City map">
      <Ground />
      <Places label={15} onSelect={onSelect} selected={selected} />
      <g ref={car}><CarMark /></g>
      <g ref={you}><YouMark /></g>
    </svg>
  );
}

/** Round minimap, north up, centred on you. */
export function Minimap() {
  const layer = useRef<HTMLDivElement>(null), car = useRef<HTMLDivElement>(null), you = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    const u = (v: number) => (v + EXTENT) / (EXTENT * 2); // world -> 0..1 across the layer
    const tick = () => {
      const c = runtime.car;
      // layer is ZOOM× the box: put the player's point at the box centre
      if (layer.current) layer.current.style.transform = `translate3d(${(0.5 / ZOOM - u(runtime.position.x)) * 100}%, ${(0.5 / ZOOM - u(runtime.position.z)) * 100}%, 0)`;
      if (you.current) you.current.style.transform = `translate(-50%, -50%) rotate(${deg(youYaw())}deg)`;
      if (car.current) {
        car.current.style.display = runtime.driving ? 'none' : 'block';
        car.current.style.left = `${u(c.position.x) * 100}%`;
        car.current.style.top = `${u(c.position.z) * 100}%`;
        car.current.style.transform = `translate(-50%, -50%) rotate(${deg(c.yaw)}deg)`;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <div className="relative h-28 w-28 overflow-hidden rounded-full border-2 border-[#fbfaf6] bg-[#dfe5d3] shadow-lg ring-1 ring-black/15 sm:h-40 sm:w-40 [@media(max-height:500px)]:h-28! [@media(max-height:500px)]:w-28!" aria-label="Minimap">
      <div ref={layer} className="absolute left-0 top-0" style={{ width: `${ZOOM * 100}%`, height: `${ZOOM * 100}%`, willChange: 'transform' }}>
        <svg viewBox={VIEW} className="h-full w-full">
          <Ground />
          <Places label={11} />
        </svg>
        <div ref={car} className="absolute h-4 w-4" style={{ willChange: 'transform' }}>
          <svg viewBox="-8 -8 16 16" className="h-full w-full"><CarMark /></svg>
        </div>
      </div>
      <div ref={you} className="absolute left-1/2 top-1/2 h-6 w-6">
        <svg viewBox="-10 -10 20 20" className="h-full w-full"><YouMark /></svg>
      </div>
      <span className="absolute left-1/2 top-0.5 -translate-x-1/2 rounded-full bg-[#1c1b19]/80 px-1.5 text-[9px] font-bold leading-4 text-white">N</span>
    </div>
  );
}

export function MapLegend() {
  return (
    <ul className="flex flex-wrap gap-3 text-xs text-ink-2">
      <li className="flex items-center gap-1"><Navigation size={12} className="text-blue-600" /> You</li>
      <li className="flex items-center gap-1"><Car size={12} className="text-amber-500" /> Your car</li>
      <li className="flex items-center gap-1"><MapPin size={12} className="text-accent" /> Not visited</li>
      <li className="flex items-center gap-1"><MapPin size={12} className="text-olive" /> Visited</li>
      <li className="flex items-center gap-1"><span className="inline-block h-3 w-3 rounded-full border border-dashed border-ink-2" /> Undiscovered district</li>
    </ul>
  );
}
