// Link-preview card for LinkedIn / WhatsApp / Slack shares.
import { ImageResponse } from 'next/og';
import { projects } from '@/game/data/portfolio';

export const alt = 'Chirag Gour: a portfolio you can walk through';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OG() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: 90, background: 'linear-gradient(135deg, #f7f5f0 0%, #e9dfcc 60%, #cfe2f0 100%)', color: '#1b1a17' }}>
        <div style={{ fontSize: 26, letterSpacing: 8, textTransform: 'uppercase', color: '#c2410c' }}>A portfolio you can walk through</div>
        <div style={{ fontSize: 120, lineHeight: 1, marginTop: 24 }}>Chirag Gour</div>
        <div style={{ fontSize: 38, marginTop: 28, color: '#5b554c' }}>Full-Stack Product Engineer · React · Next.js · 3D web</div>
        <div style={{ fontSize: 28, marginTop: 40, color: '#5b554c' }}>{`${projects.length} projects in an explorable 3D city · chirag-world.vercel.app`}</div>
      </div>
    ),
    size,
  );
}
