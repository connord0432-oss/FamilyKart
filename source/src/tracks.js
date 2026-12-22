import * as THREE from 'three';
import toyshop from './worlds/toyshop.js';
import sisters from './worlds/sisters.js';
import dechmont from './worlds/dechmont.js';
import { buildWorld } from './worlds/build.js';
import { makeCanvas, finalizeTexture } from './worlds/parts.js';

export { wrapT, getSplitHalfWidthAt, sampleTrack, placeOnTrack } from './worlds/parts.js';
export { stepLanternRun } from './worlds/stars.js';

/** Changes whenever the courses do, so old records and ghosts are not compared with new roads. */
export const LAYOUT_VERSION = 'v3';

const WORLDS = [toyshop, sisters, dechmont];
export const TRACK_DEFINITIONS = WORLDS.map((w) => w.def);

const worldFor = (id) => WORLDS.find((w) => w.def.id === id) || WORLDS[0];

export function getTrackDef(trackId) {
  return worldFor(trackId).def;
}

export function buildTrack(trackId) {
  return buildWorld(worldFor(trackId));
}

/** Reflections for the karts, tinted to match the world they are in. */
export function buildTrackEnvironment(renderer, trackDef) {
  const def = trackDef || TRACK_DEFINITIONS[0];
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const canvas = makeCanvas(256, 128);
  const ctx = canvas.getContext('2d');
  const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, hex(def.light.sky));
  grad.addColorStop(0.5, hex(def.fogColor));
  grad.addColorStop(1, hex(def.light.ground));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);
  const tex = finalizeTexture(canvas);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(36, 16, 12), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide }));
  const sun = new THREE.Mesh(new THREE.SphereGeometry(4.6, 12, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.8, 2.5) }));
  sun.position.set(...def.sunPos).normalize().multiplyScalar(28);
  envScene.add(dome, sun);
  const envMap = pmrem.fromScene(envScene, 0.04).texture;
  [tex, dome.geometry, dome.material, sun.geometry, sun.material].forEach((o) => o.dispose());
  pmrem.dispose();
  return envMap;
}
