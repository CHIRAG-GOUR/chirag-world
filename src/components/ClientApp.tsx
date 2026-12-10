'use client';
import dynamic from 'next/dynamic';
import LoadingScreen from './LoadingScreen';

const Game = dynamic(() => import('@/game/Game'), {
  ssr: false,
  loading: () => <LoadingScreen progress={null} label="Loading the engine…" />,
});

export default function ClientApp() {
  return <Game />;
}
