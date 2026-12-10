'use client';
// Analog speedometer + rev arc + digital km/h and gear. Updated straight from the runtime every frame via refs.
import { useEffect, useRef } from 'react';
import { runtime } from '../player/runtime';
import { REDLINE } from '../vehicle/drive';

const MAX_KMH = 320, MAX_RPM = 9000;
const A0 = 135, SWEEP = 270; // dial starts bottom-left, sweeps clockwise
const R = 86, RR = 54; // speed ticks / rev arc radii
const polar = (deg: number, r: number) => [100 + r * Math.cos((deg * Math.PI) / 180), 100 + r * Math.sin((deg * Math.PI) / 180)];
const arc = (r: number, from: number, to: number) => {
  const [x0, y0] = polar(from, r), [x1, y1] = polar(to, r);
  return `M${x0} ${y0} A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${x1} ${y1}`;
};
const REV_LEN = (Math.PI * RR * SWEEP) / 180;

export default function Speedometer({ className = '' }: { className?: string }) {
  const needle = useRef<SVGGElement>(null), rev = useRef<SVGPathElement>(null);
  const kmh = useRef<SVGTextElement>(null), gear = useRef<SVGTextElement>(null);

  useEffect(() => {
    let raf = 0, shown = 0;
    const tick = () => {
      const c = runtime.car, v = Math.abs(c.speed) * 3.6;
      shown += (v - shown) * 0.25;
      needle.current?.setAttribute('transform', `rotate(${A0 + (Math.min(shown, MAX_KMH) / MAX_KMH) * SWEEP} 100 100)`);
      rev.current?.setAttribute('stroke-dashoffset', String(REV_LEN * (1 - Math.min(1, c.rpm / MAX_RPM))));
      rev.current?.setAttribute('stroke', c.rpm > REDLINE * 0.92 ? '#ef4444' : '#f6c400');
      if (kmh.current) kmh.current.textContent = String(Math.round(v));
      if (gear.current) gear.current.textContent = c.gear < 0 ? 'R' : Math.abs(c.speed) < 0.3 && c.throttle < 0.05 ? 'N' : String(c.gear);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const ticks = [];
  for (let k = 0; k <= MAX_KMH; k += 20) {
    const a = A0 + (k / MAX_KMH) * SWEEP, major = k % 40 === 0;
    const [x0, y0] = polar(a, R), [x1, y1] = polar(a, major ? R - 9 : R - 5);
    ticks.push(<line key={k} x1={x0} y1={y0} x2={x1} y2={y1} stroke="#e8e4da" strokeWidth={major ? 2 : 1} opacity={major ? 0.9 : 0.5} />);
    if (major) { const [tx, ty] = polar(a, R - 17); ticks.push(<text key={`t${k}`} x={tx} y={ty + 3} fontSize={9} textAnchor="middle" fill="#cfcabd">{k}</text>); }
  }
  const redFrom = A0 + (REDLINE / MAX_RPM) * SWEEP;

  return (
    <div className={`pointer-events-none select-none ${className}`} role="img" aria-label="Speedometer">
      <svg viewBox="0 0 200 200" className="h-full w-full drop-shadow-lg">
        <circle cx={100} cy={100} r={97} fill="#121315" fillOpacity={0.82} stroke="#2a2b2e" strokeWidth={3} />
        {ticks}
        <path d={arc(RR, A0, A0 + SWEEP)} stroke="#2e3034" strokeWidth={6} fill="none" strokeLinecap="round" />
        <path d={arc(RR, redFrom, A0 + SWEEP)} stroke="#7f1d1d" strokeWidth={6} fill="none" />
        <path ref={rev} d={arc(RR, A0, A0 + SWEEP)} stroke="#f6c400" strokeWidth={6} fill="none" strokeLinecap="round" strokeDasharray={REV_LEN} strokeDashoffset={REV_LEN} />
        <text x={100} y={140} fontSize={7} textAnchor="middle" fill="#8f8a7f" letterSpacing={1}>RPM ×1000</text>
        <g ref={needle} transform={`rotate(${A0} 100 100)`}>
          <path d="M100 97 L180 100 L100 103 Z" fill="#f97316" />
        </g>
        <circle cx={100} cy={100} r={27} fill="#0b0c0d" stroke="#2a2b2e" strokeWidth={2} />
        <text ref={kmh} x={100} y={104} fontSize={22} fontWeight={700} textAnchor="middle" fill="#f7f5f0" style={{ fontVariantNumeric: 'tabular-nums' }}>0</text>
        <text x={100} y={117} fontSize={7} textAnchor="middle" fill="#8f8a7f" letterSpacing={1}>KM/H</text>
        <text ref={gear} x={100} y={172} fontSize={20} fontWeight={700} textAnchor="middle" fill="#f6c400">N</text>
      </svg>
    </div>
  );
}
