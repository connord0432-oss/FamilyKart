import * as THREE from 'three';
import { createKartVisual } from './kart.js';
import { castOf } from './cast.js';

/**
 * Pictures of the racers for the menus, photographed from the real 3D models so a new colour
 * or hat always shows. Each look is shot once and kept.
 */
const SHOTS = {
  face: { w: 160, h: 160, fov: 23, eye: [-0.9, 1.95, -4.9], look: [0.02, 2.02, 0], yaw: 0 },
  kart: { w: 300, h: 210, fov: 22, eye: [-5.0, 3.3, -7.8], look: [0, 1.28, -0.2], yaw: 0 },
};

let renderer = null;
let scene = null;
const camera = new THREE.PerspectiveCamera();
const shots = new Map();
const toSrgb = new Uint8Array(256);
for (let i = 0; i < 256; i++) {
  const v = i / 255;
  toSrgb[i] = Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
}

export function setPortraitRenderer(r) {
  renderer = r;
}

/** Data URL of a racer: 'face' for small round badges, 'kart' for the whole machine. */
export function portrait(racer, kind = 'face') {
  const cast = castOf(racer);
  const look = { ...racer, cast: cast.id, skin: racer?.skin || cast.skin, scarf: racer?.scarf || cast.scarf };
  const key = [kind, cast.id, look.color, look.hat || 'own'].join('|');
  if (!shots.has(key)) {
    if (!renderer) return '';
    if (shots.size > 80) shots.delete(shots.keys().next().value);
    shots.set(key, shoot(look, SHOTS[kind]));
  }
  return shots.get(key);
}

function shoot(look, shot) {
  if (!scene) {
    scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8f9bc4, 2.1));
    const key = new THREE.DirectionalLight(0xfff1d6, 2.4);
    key.position.set(-4, 7, -6);
    scene.add(key);
  }
  const kv = createKartVisual(look, false);
  kv.updateVisual({ steerInput: -0.25, speed: 0 }, 0.05, 1.15);
  kv.root.rotation.y = shot.yaw;
  scene.add(kv.root);

  camera.fov = shot.fov;
  camera.aspect = shot.w / shot.h;
  camera.position.set(...shot.eye);
  camera.lookAt(...shot.look);
  camera.updateProjectionMatrix();

  const target = new THREE.WebGLRenderTarget(shot.w, shot.h, { samples: 4 });
  const before = {
    target: renderer.getRenderTarget(),
    alpha: renderer.getClearAlpha(),
    color: renderer.getClearColor(new THREE.Color()),
    tone: renderer.toneMapping,
  };
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setRenderTarget(target);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(scene, camera);
  const px = new Uint8Array(shot.w * shot.h * 4);
  renderer.readRenderTargetPixels(target, 0, 0, shot.w, shot.h, px);
  renderer.setRenderTarget(before.target);
  renderer.setClearColor(before.color, before.alpha);
  renderer.toneMapping = before.tone;
  target.dispose();

  scene.remove(kv.root);
  kv.root.traverse((o) => {
    if (o.isInstancedMesh) o.dispose();
    o.material?.dispose?.();
  });

  const canvas = document.createElement('canvas');
  canvas.width = shot.w;
  canvas.height = shot.h;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(shot.w, shot.h);
  for (let y = 0; y < shot.h; y++) {
    for (let x = 0; x < shot.w; x++) {
      const s = ((shot.h - 1 - y) * shot.w + x) * 4;
      const d = (y * shot.w + x) * 4;
      const a = px[s + 3];
      for (let c = 0; c < 3; c++) img.data[d + c] = a ? toSrgb[Math.min(255, Math.round((px[s + c] * 255) / a))] : 0;
      img.data[d + 3] = a;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL('image/png');
}
