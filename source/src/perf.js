import * as THREE from 'three';

/**
 * Keeps the race smooth on slower phones. Watches real frame times while racing and steps the
 * picture down when they are too long: first sharpness, then small scenery in the distance.
 * If a step makes no difference (a phone capped at 30 fps to save battery, say) it is undone.
 */
const LEVELS = [
  { ratio: 1, reach: Infinity },
  { ratio: 0.82, reach: Infinity },
  { ratio: 0.82, reach: 320 },
  { ratio: 0.62, reach: 230 },
];
const SLOW = 1 / 47; // seconds per frame that counts as struggling
const WINDOW = 90; // frames per judgement
const KEY = 'wlc_quality_v1';

export function createPerfGovernor(renderer, baseRatio) {
  let level = 0;
  let settled = false;
  let before = 0; // frame time that made us step down
  let from = 0; // and the level it happened at
  let sum = 0;
  let frames = 0;
  let sweep = 0;
  let scenery = null;
  let world = null;
  const sphere = new THREE.Sphere();

  try {
    level = Math.min(LEVELS.length - 1, Math.max(0, Number(localStorage.getItem(KEY)) || 0));
  } catch (_) {}
  renderer.setPixelRatio(baseRatio * LEVELS[level].ratio);

  function apply(next) {
    level = next;
    renderer.setPixelRatio(baseRatio * LEVELS[level].ratio);
    if (scenery) cull(null);
    try {
      localStorage.setItem(KEY, String(level));
    } catch (_) {}
  }

  /** Everything small enough to leave out when it is far away. */
  function collect(group) {
    world = group;
    scenery = [];
    group.traverse((o) => {
      if (!o.isMesh) return;
      const holder = o.isInstancedMesh ? o : o.geometry;
      if (!holder.boundingSphere) holder.computeBoundingSphere();
      const r = holder.boundingSphere.radius;
      if (r > 1 && r < 210) scenery.push(o);
    });
  }

  // Layers rather than `visible`, which the worlds use for their own tricks
  function cull(eye) {
    const { reach } = LEVELS[level];
    for (const o of scenery) {
      let show = true;
      if (eye && reach < Infinity) {
        sphere.copy((o.isInstancedMesh ? o : o.geometry).boundingSphere).applyMatrix4(o.matrixWorld);
        show = sphere.center.distanceTo(eye) - sphere.radius < reach;
      }
      if (show) o.layers.enable(0);
      else o.layers.disable(0);
    }
  }

  return {
    /** Call once per racing frame with the unclamped frame time. */
    frame(dt, track, eye) {
      if (track?.group && track.group !== world) {
        collect(track.group);
        frames = -60; // let shaders compile before judging
        sum = 0;
      }
      if (scenery && LEVELS[level].reach < Infinity && sweep++ % 12 === 0) cull(eye);
      if (settled || dt > 0.25) return; // a pause or a phone call is not a slow frame
      if (++frames <= 0) return;
      sum += dt;
      if (frames < WINDOW) return;
      const avg = sum / frames;
      frames = 0;
      sum = 0;
      if (before && avg > before * 0.93) {
        // No better for it. Try the biggest cut once, and if that fails too put it all back.
        if (level < LEVELS.length - 1) apply(LEVELS.length - 1);
        else {
          apply(from);
          settled = true;
        }
        return;
      }
      before = 0;
      if (avg > SLOW && level < LEVELS.length - 1) {
        before = avg;
        from = level;
        apply(level + 1);
      }
    },
    getLevel: () => level,
  };
}
