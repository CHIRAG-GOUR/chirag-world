// Self-hosted Draco decoder (public/draco, copied from three/examples/jsm/libs/draco/gltf): no third-party
// connection on the critical path, and it is cached with our own assets. Imported first so it is set before
// any model module starts a preload.
import { useGLTF } from '@react-three/drei';

export const DRACO_PATH = '/draco/';
useGLTF.setDecoderPath(DRACO_PATH);
