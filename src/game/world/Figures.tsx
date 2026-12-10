'use client';
// Chibi anime figurines on black disc bases for the lit display shelves (fan-made styling, no logos).
// Each figure is a big head, a small body and a few signature details: hair, headband, cloak, mask, gourd.
import * as THREE from 'three';

type Look = {
  hair: string; spikes: 'wild' | 'swept' | 'long' | 'up' | 'tidy'; skin?: string;
  top: string; legs: string; eyes?: string;
  band?: 'front' | 'tilt' | 'none'; cloak?: 'akatsuki' | 'hokage' | 'sage'; mask?: boolean; gourd?: boolean; tail?: boolean; vest?: string;
};

export const FIGURES: Record<string, Look> = {
  naruto: { hair: '#f6c915', spikes: 'wild', top: '#f07c12', legs: '#f07c12', eyes: '#2b6cd6', band: 'front' },
  sasuke: { hair: '#1b1f33', spikes: 'swept', top: '#eceae4', legs: '#3b3f63', eyes: '#c81d25', band: 'front' },
  itachi: { hair: '#14151b', spikes: 'tidy', top: '#121214', legs: '#121214', eyes: '#c81d25', band: 'front', cloak: 'akatsuki', tail: true },
  kakashi: { hair: '#d9dde3', spikes: 'up', top: '#1f2a44', legs: '#1f2a44', eyes: '#1b1b1b', band: 'tilt', mask: true, vest: '#4d6b3c' },
  minato: { hair: '#f2d24b', spikes: 'long', top: '#1f2a44', legs: '#1f2a44', eyes: '#2b6cd6', band: 'front', cloak: 'hokage', vest: '#4d6b3c' },
  gaara: { hair: '#b3261e', spikes: 'tidy', top: '#7a2a2a', legs: '#7a2a2a', eyes: '#5fbf9a', band: 'none', gourd: true },
  deidara: { hair: '#f2d24b', spikes: 'long', top: '#121214', legs: '#121214', eyes: '#2b6cd6', band: 'front', cloak: 'akatsuki', tail: true },
  sage: { hair: '#f6c915', spikes: 'wild', top: '#f07c12', legs: '#1b1b1b', eyes: '#f0a020', band: 'front', cloak: 'sage' },
};

const mats = new Map<string, THREE.MeshStandardMaterial>();
const mat = (c: string, rough = 0.45) => {
  const k = c + rough;
  if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: rough }));
  return mats.get(k)!;
};
const METAL = new THREE.MeshStandardMaterial({ color: '#c9ccd2', metalness: 0.9, roughness: 0.25 });
const CONE = new THREE.ConeGeometry(0.024, 0.07, 5);
const HEAD = new THREE.SphereGeometry(0.062, 22, 16);

// spike layouts on the head: [x, y, z, tiltX, tiltZ]
const SPIKES: Record<Look['spikes'], [number, number, number, number, number][]> = {
  wild: [[0, 0.06, -0.01, -0.3, 0], [0.04, 0.05, 0, -0.2, -0.7], [-0.04, 0.05, 0, -0.2, 0.7], [0.03, 0.04, -0.04, -0.9, -0.4], [-0.03, 0.04, -0.04, -0.9, 0.4], [0, 0.03, -0.055, -1.3, 0], [0.055, 0.02, -0.01, 0, -1.2], [-0.055, 0.02, -0.01, 0, 1.2]],
  swept: [[0, 0.05, -0.03, -1.0, 0], [0.03, 0.04, -0.045, -1.3, -0.3], [-0.03, 0.04, -0.045, -1.3, 0.3], [0, 0.02, -0.06, -1.7, 0], [0.045, 0.0, 0.03, 0.6, -0.4], [-0.045, 0.0, 0.03, 0.6, 0.4]],
  long: [[0.05, -0.0, 0.025, 0.4, -2.6], [-0.05, -0.0, 0.025, 0.4, 2.6], [0, 0.06, -0.01, -0.3, 0], [0.035, 0.05, -0.02, -0.4, -0.6], [-0.035, 0.05, -0.02, -0.4, 0.6], [0, 0.03, -0.05, -1.4, 0]],
  up: [[0.01, 0.065, -0.01, -0.2, -0.5], [0.04, 0.06, -0.02, -0.3, -0.9], [-0.02, 0.06, -0.02, -0.4, -0.2], [0.05, 0.04, -0.03, -0.6, -1.2]],
  tidy: [[0, 0.055, -0.02, -0.6, 0], [0.04, 0.04, -0.03, -0.8, -0.6], [-0.04, 0.04, -0.03, -0.8, 0.6]],
};

/** A cloud motif for the black cloak: red blob with a white rim. */
function Cloud({ position, ry }: { position: [number, number, number]; ry: number }) {
  return (
    <group position={position} rotation-y={ry}>
      <mesh position={[0, 0, 0]} scale={[1.3, 0.8, 0.3]} material={mat('#f4f4f4')}><sphereGeometry args={[0.012, 10, 8]} /></mesh>
      <mesh position={[0, 0, 0.002]} scale={[1.1, 0.65, 0.3]} material={mat('#c81d25')}><sphereGeometry args={[0.012, 10, 8]} /></mesh>
    </group>
  );
}

export function Figure({ position, who, ry = 0 }: { position: [number, number, number]; who: keyof typeof FIGURES; ry?: number }) {
  const l = FIGURES[who];
  const skin = l.skin ?? '#f1c9a5';
  return (
    <group position={position} rotation-y={ry}>
      {/* black display base */}
      <mesh position={[0, 0.008, 0]} material={mat('#0d0d0f', 0.3)} castShadow><cylinderGeometry args={[0.06, 0.064, 0.016, 28]} /></mesh>
      {/* legs + body */}
      {[-1, 1].map(s => <mesh key={s} position={[0.016 * s, 0.045, 0]} material={mat(l.legs)}><capsuleGeometry args={[0.013, 0.03, 4, 8]} /></mesh>)}
      {[-1, 1].map(s => <mesh key={`f${s}`} position={[0.016 * s, 0.02, 0.006]} material={mat('#1d2340')}><boxGeometry args={[0.02, 0.012, 0.03]} /></mesh>)}
      <mesh position={[0, 0.095, 0]} material={mat(l.top)}><capsuleGeometry args={[0.03, 0.035, 4, 12]} /></mesh>
      {l.vest ? <mesh position={[0, 0.098, 0.002]} scale={[1, 1, 1.05]} material={mat(l.vest)}><cylinderGeometry args={[0.033, 0.034, 0.05, 14]} /></mesh> : null}
      {[-1, 1].map(s => <mesh key={`a${s}`} position={[0.04 * s, 0.095, 0.004]} rotation-z={s * 0.35} material={mat(l.cloak ? (l.cloak === 'sage' ? '#c8341c' : l.cloak === 'hokage' ? '#f4f2ec' : '#121214') : l.top)}><capsuleGeometry args={[0.011, 0.04, 4, 8]} /></mesh>)}
      {/* cloaks */}
      {l.cloak ? (
        <group>
          <mesh position={[0, 0.08, -0.002]} material={mat(l.cloak === 'akatsuki' ? '#121214' : l.cloak === 'hokage' ? '#f4f2ec' : '#c8341c', 0.55)}><cylinderGeometry args={[0.036, 0.05, 0.1, 18, 1, true]} /></mesh>
          {l.cloak === 'akatsuki' ? <>
            <Cloud position={[0.02, 0.07, 0.04]} ry={0.4} /><Cloud position={[-0.028, 0.1, 0.03]} ry={-0.6} /><Cloud position={[0, 0.08, -0.047]} ry={Math.PI} />
            <mesh position={[0, 0.128, 0]} material={mat('#121214', 0.55)}><cylinderGeometry args={[0.036, 0.034, 0.03, 16]} /></mesh>
          </> : null}
          {l.cloak !== 'akatsuki' ? [0, 1, 2, 3, 4, 5, 6, 7].map(i => (
            // flame hem
            <mesh key={i} position={[Math.sin(i * 0.785) * 0.049, 0.038, Math.cos(i * 0.785) * 0.049]} material={mat(l.cloak === 'sage' ? '#14151b' : '#c81d25')}><coneGeometry args={[0.011, 0.03, 4]} /></mesh>
          )) : null}
        </group>
      ) : null}
      {l.gourd ? <group position={[0, 0.1, -0.04]} rotation-z={0.3}>
        <mesh position={[0, -0.01, 0]} material={mat('#b98a52')}><sphereGeometry args={[0.03, 14, 10]} /></mesh>
        <mesh position={[0, 0.035, 0]} material={mat('#b98a52')}><sphereGeometry args={[0.02, 12, 10]} /></mesh>
      </group> : null}
      {/* head */}
      <group position={[0, 0.19, 0]}>
        <mesh geometry={HEAD} material={mat(skin, 0.5)} castShadow />
        {/* eyes */}
        {[-1, 1].map(s => <group key={s} position={[0.022 * s, -0.002, 0.056]}>
          <mesh scale={[0.9, 1.25, 0.4]} material={mat('#ffffff', 0.3)}><sphereGeometry args={[0.012, 10, 8]} /></mesh>
          <mesh position={[0, -0.002, 0.004]} scale={[0.75, 1.05, 0.4]} material={mat(l.eyes ?? '#222', 0.2)}><sphereGeometry args={[0.009, 10, 8]} /></mesh>
        </group>)}
        {who === 'naruto' || who === 'sage' ? [-1, 1].map(s => [0, 1, 2].map(k => <mesh key={`${s}${k}`} position={[0.04 * s, -0.022 + k * 0.007, 0.045]} rotation-z={0.15 * s} material={mat('#5a3a2a')}><boxGeometry args={[0.018, 0.0018, 0.002]} /></mesh>)) : null}
        {l.mask ? <mesh position={[0, -0.03, 0.01]} scale={[1.02, 0.55, 1.02]} material={mat('#1f2a44', 0.6)}><sphereGeometry args={[0.062, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} /></mesh> : null}
        {/* hair cap + spikes */}
        <mesh position={[0, 0.012, -0.006]} scale={[1.06, 1.0, 1.06]} material={mat(l.hair, 0.4)}><sphereGeometry args={[0.062, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2.1]} /></mesh>
        {SPIKES[l.spikes].map(([x, y, z, tx, tz], i) => <mesh key={i} geometry={CONE} position={[x, y, z]} rotation={[tx, 0, tz]} material={mat(l.hair, 0.4)} />)}
        {l.tail ? <mesh position={[0, -0.01, -0.07]} rotation-x={0.4} material={mat(l.hair, 0.4)}><capsuleGeometry args={[0.012, 0.05, 4, 8]} /></mesh> : null}
        {/* forehead protector */}
        {l.band && l.band !== 'none' ? (
          <group rotation-z={l.band === 'tilt' ? -0.35 : 0} position={[0, l.band === 'tilt' ? 0.012 : 0.022, 0]}>
            <mesh scale={[1.04, 1, 1.04]} material={mat('#1e2b52', 0.5)}><cylinderGeometry args={[0.062, 0.062, 0.014, 24, 1, true]} /></mesh>
            <mesh position={[0, 0, 0.062]} material={METAL}><boxGeometry args={[0.04, 0.016, 0.004]} /></mesh>
          </group>
        ) : null}
        {who === 'gaara' ? <mesh position={[-0.025, 0.035, 0.05]} material={mat('#b3261e')}><boxGeometry args={[0.012, 0.012, 0.002]} /></mesh> : null}
      </group>
    </group>
  );
}
