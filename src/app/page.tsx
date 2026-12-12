import { preload } from 'react-dom';
import ClientApp from '@/components/ClientApp';

// Server component shell; the WebGL experience is client-only (see ClientApp). The models and the Draco
// decoder are preloaded here so they download alongside the game's JavaScript instead of after it.
export default function Home() {
  for (const href of ['/models/chirag.glb', '/models/car.glb', '/draco/draco_wasm_wrapper.js', '/draco/draco_decoder.wasm']) {
    preload(href, { as: 'fetch', crossOrigin: 'anonymous' });
  }
  return <ClientApp />;
}
