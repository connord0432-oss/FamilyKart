import * as THREE from 'three';

/**
 * Phones get a lighter picture from the first frame instead of waiting until they struggle.
 * Add ?light=1 or ?light=0 to the address to force it either way.
 */
function wantsLight() {
  try {
    const forced = new URLSearchParams(window.location.search).get('light');
    if (forced !== null) return forced !== '0';
    return window.matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && Math.min(screen.width, screen.height) < 700);
  } catch (_) {
    return false;
  }
}

export const LIGHT = wantsLight();
if (LIGHT) document.documentElement.classList.add('light');

/**
 * A glossy surface. Computers get the full physical material with reflections. Phones get a
 * much cheaper one that still catches the light.
 */
export function shiny(options) {
  if (!LIGHT) return new THREE.MeshStandardMaterial(options);
  const { roughness = 0.5, metalness = 0, envMapIntensity, ...rest } = options;
  const gloss = 1 - roughness;
  return new THREE.MeshPhongMaterial({
    ...rest,
    shininess: 6 + gloss * gloss * 90,
    specular: new THREE.Color().setScalar(0.05 + gloss * 0.22 + metalness * 0.18),
  });
}
