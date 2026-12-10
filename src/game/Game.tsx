'use client';
// Root of the client app: 3D experience + UI overlay.
import Experience from './Experience';
import Hud from './ui/Hud';
import Panels from './ui/Panels';
import TouchControls from './ui/TouchControls';
import GameAudio from './audio/GameAudio';
import { RecruiterTour } from './ui/Screens';
import Intro from './ui/Intro';
import LoadingScreen from '@/components/LoadingScreen';
import { useProgress as useLoadProgress } from '@react-three/drei';
import { useHotkeys } from './ui/useHotkeys';
import { useSession } from './state/stores';

export default function Game() {
  useHotkeys();
  const phase = useSession(s => s.phase);
  const mode = useSession(s => s.mode);
  return (
    <main className="fixed inset-0">
      <Experience />
      <GameAudio />
      {phase === 'loading' ? <Loading /> : null}
      <Intro />
      {phase === 'playing' && mode === 'explorer' ? <><Hud /><TouchControls /></> : null}
      <RecruiterTour />
      <Panels />
    </main>
  );
}

/** Real asset progress from three's loading manager, with a label for what is arriving right now. */
function Loading() {
  const { progress, item } = useLoadProgress();
  const label = /chirag\.glb/.test(item) ? 'Waking Chirag up…' : /posters|\.mp4/.test(item) ? 'Hanging the posters…'
    : /projects\//.test(item) ? 'Setting up the museum…' : /font|\.woff|\.ttf/.test(item) ? 'Painting the signs…' : 'Building the city…';
  return <LoadingScreen progress={progress} label={label} />;
}
