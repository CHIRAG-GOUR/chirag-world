'use client';
// SVG city map generated from the same layout data as the 3D world (minimap + full map):
// blocks, parks, building footprints, cased streets with centre lines, districts, landmarks, the car and you.
import { memo, useEffect, useState } from 'react';
import { Car, MapPin, Navigation } from 'lucide-react';
import { districts, type DistrictId } from '../data/world';
import { interactables } from '../data/interactables';
import { streetLines, city, CITY_HALF, PLAZA_R, STREET_W } from '../world/layout';
import { runtime } from '../player/runtime';
import { useProgress } from '../state/stores';

const EXTENT = CITY_HALF + 20;
const C = {
  land: '#dfe5d3', ground: '#ebe6da', block: '#e3dccb', building: '#cdc3ae', buildingEdge: '#b9ae97',
  park: '#c5d8a8', plaza: '#e8d9b8', casing: '#c9c1af', road: '#fbfaf6', line: '#e3b74a', ink: '#1c1b19',
};

function useMarkers() {
  const read = () => ({
    x: runtime.position.x, z: runtime.position.z, yaw: runtime.driving ? runtime.car.yaw : runtime.facing,
    cx: runtime.car.position.x, cz: runtime.car.position.z, cyaw: runtime.car.yaw, driving: runtime.driving,
  });
  const [p, setP] = useState(read);
  useEffect(() => {
    let raf = 0, last = 0;
    const tick = (t: number) => {
      if (t - last > 80) { last = t; setP(read()); }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return p;
}

/** Everything that does not move: drawn once, not on every marker update. */
const StaticLayer = memo(function StaticLayer({ detail }: { detail: boolean }) {
  const lo = -CITY_HALF, len = CITY_HALF * 2;
  return (
    <g>
      <rect x={-EXTENT * 2} y={-EXTENT * 2} width={EXTENT * 4} height={EXTENT * 4} fill={C.land} />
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
      {detail ? streetLines.map(l => (
        <g key={`l${l}`} stroke={C.line} strokeWidth={0.5} strokeDasharray="4 4">
          <line x1={l} y1={lo} x2={l} y2={lo + len} />
          <line x1={lo} y1={l} x2={lo + len} y2={l} />
        </g>
      )) : null}
      <circle cx={0} cy={0} r={PLAZA_R} fill={C.plaza} stroke={C.casing} strokeWidth={1.5} />
      <circle cx={0} cy={0} r={8} fill={C.park} />
    </g>
  );
});

export function MapSvg({ zoom = 1, centerOnPlayer = false, onSelect, selected }: {
  zoom?: number; centerOnPlayer?: boolean; onSelect?: (id: DistrictId) => void; selected?: DistrictId | null;
}) {
  const p = useMarkers();
  const found = useProgress(s => s.districts);
  const visited = useProgress(s => s.interacted);
  const span = (EXTENT * 2) / zoom;
  const cx = centerOnPlayer ? p.x : 0, cz = centerOnPlayer ? p.z : 0;
  const view = `${cx - span / 2} ${cz - span / 2} ${span} ${span}`;
  const k = 1 / Math.max(1, zoom / 1.6); // keep labels and markers a readable size when zoomed in
  const rot = (yaw: number) => (-yaw * 180) / Math.PI + 180;
  return (
    <svg viewBox={view} className="h-full w-full" role="img" aria-label="City map">
      <StaticLayer detail={zoom > 2} />
      {districts.map(d => {
        const known = found.includes(d.id);
        return (
          <g key={d.id} onClick={() => onSelect?.(d.id)} style={{ cursor: onSelect ? 'pointer' : 'default' }}>
            <circle cx={d.center[0]} cy={d.center[1]} r={d.radius} fill={d.color} fillOpacity={known ? 0.38 : 0.12}
              stroke={selected === d.id ? '#c2410c' : d.color} strokeWidth={(selected === d.id ? 4 : 2) * k} strokeDasharray={known ? undefined : `${6 * k} ${5 * k}`} />
            <text x={d.center[0]} y={d.center[1] + 5 * k} textAnchor="middle" fontSize={15 * k} fontWeight={700} fill={C.ink}
              stroke="#fbfaf6" strokeWidth={3.5 * k} paintOrder="stroke" style={{ letterSpacing: '0.02em' }}>{d.short}</text>
          </g>
        );
      })}
      {interactables.map(it => {
        const s = 1.3 * k, done = visited.includes(it.id);
        return (
          <g key={it.id} transform={`translate(${it.position[0]} ${it.position[2]}) scale(${s})`}>
            <path d="M0 0 C-2 -4 -5 -6 -5 -9 A5 5 0 0 1 5 -9 C5 -6 2 -4 0 0 Z" fill={done ? '#6b7a2e' : '#c2410c'} stroke="#fbfaf6" strokeWidth={1.2} />
            <circle cy={-9} r={1.8} fill="#fbfaf6" />
          </g>
        );
      })}
      {!p.driving ? (
        <g transform={`translate(${p.cx} ${p.cz}) rotate(${rot(p.cyaw)}) scale(${k * 1.2})`}>
          <rect x={-3.2} y={-6} width={6.4} height={12} rx={2.2} fill="#f6c400" stroke={C.ink} strokeWidth={1} />
          <rect x={-2.4} y={-3.2} width={4.8} height={3} rx={0.8} fill={C.ink} opacity={0.7} />
        </g>
      ) : null}
      <g transform={`translate(${p.x} ${p.z}) rotate(${rot(p.yaw)}) scale(${k * 1.4})`}>
        <circle r={9} fill="#2563eb" opacity={0.15} />
        <path d="M0 -8 L6 6 L0 3 L-6 6 Z" fill={p.driving ? '#f6c400' : '#2563eb'} stroke="#fbfaf6" strokeWidth={1.6} strokeLinejoin="round" />
      </g>
    </svg>
  );
}

export function Minimap() {
  return (
    <div className="relative h-28 w-28 overflow-hidden rounded-full border-2 border-[#fbfaf6] shadow-lg ring-1 ring-black/15 sm:h-40 sm:w-40" aria-label="Minimap">
      <MapSvg zoom={3.6} centerOnPlayer />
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
