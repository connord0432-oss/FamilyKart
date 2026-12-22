import * as THREE from 'three';
import { Kit, mat } from './worlds/kit.js';

/**
 * What each item does to its victim. One prop per cause, modelled over the kart and shared by
 * everyone; kart.js pops it on when a racer is hit and drops it again shortly after.
 * Karts face -z, the road is y = 0 and the driver's head is around y = 1.9.
 */
const PI = Math.PI;
const flat = { ao: 0 };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

const PROPS = {
  // Buried up to the neck: a very surprised snowman
  snow(k) {
    k.ball(1.5, 0xf4f9ff, mat(0, 0.95, 0.1, 0, 0, 0, 1, 0.82, 1.15), { seg: 14, rows: 10, ao: 0.2 });
    k.ball(0.86, 0xffffff, mat(0, 2.35, 0), { seg: 12, rows: 9, ao: 0.15 });
    for (const y of [1.0, 1.45]) {
      k.ball(0.13, 0x1e293b, mat(0, y, -1.62 + (y - 1) * 0.4), { seg: 7, rows: 5, ao: 0 });
      k.ball(0.13, 0x1e293b, mat(0, y, 1.8 - (y - 1) * 0.4), { seg: 7, rows: 5, ao: 0 });
    }
    // A face on both sides, because the player only ever sees the back
    for (const s of [-1, 1]) {
      k.cone(0.15, 0.85, 0xf97316, mat(0, 2.35, s * 1.15, 0, (s * PI) / 2), { seg: 7, ao: 0 });
      for (const x of [-0.3, 0.3]) k.ball(0.12, 0x0f172a, mat(x, 2.62, s * 0.76), { seg: 7, rows: 5, ao: 0 });
      for (let i = -2; i <= 2; i++) k.ball(0.06, 0x0f172a, mat(i * 0.14, 2.02 + i * i * 0.025, s * 0.8), { seg: 5, rows: 4, ao: 0 });
      k.rod(V(s * 1.2, 1.4, 0), V(s * 2.1, 2.2, 0), 0.07, 0x7c4a21);
      k.rod(V(s * 1.85, 1.95, 0), V(s * 2.2, 1.95, 0.1), 0.05, 0x7c4a21);
    }
    k.cyl(0.95, 0.95, 0.1, 0x111827, mat(0, 3.02, 0), { seg: 14, ao: 0 });
    k.cyl(0.58, 0.6, 0.75, 0x111827, mat(0, 3.4, 0), { seg: 14, ao: 0 });
    k.cyl(0.615, 0.615, 0.18, 0xdc2626, mat(0, 3.14, 0), { seg: 14, ao: 0 });
  },
  // Gift-wrapped, bow and all
  gift(k) {
    k.box(2.7, 1.9, 3.5, 0xdc2626, mat(0, 1.1, 0.1), { ao: 0.2 });
    k.box(2.95, 0.42, 3.75, 0xef4444, mat(0, 2.15, 0.1), flat);
    k.box(0.5, 2.38, 3.82, 0xfde047, mat(0, 1.2, 0.1), flat);
    k.box(3.02, 2.38, 0.5, 0xfde047, mat(0, 1.2, 0.1), flat);
    for (const s of [-1, 1]) {
      k.ring(0.52, 0.17, 0xfacc15, mat(s * 0.55, 2.82, 0.1, 0, 0, s * 0.5, 1.15, 0.85, 1.6), { seg: 12, tubeSeg: 6, ao: 0 });
      k.box(0.36, 0.08, 1.1, 0xfacc15, mat(s * 0.45, 2.44, 0.8, s * 0.5, 0.12), flat);
    }
    k.ball(0.3, 0xfff3b0, mat(0, 2.62, 0.1), { seg: 8, rows: 6, ao: 0 });
    k.box(0.75, 0.5, 0.06, 0xffffff, mat(0.95, 1.62, 2.02, 0, 0, -0.18), flat);
  },
  // Sprout fumes, with regrets
  sprout(k) {
    const puffs = [[0, 0.7, 1.7, 0.8], [1.3, 0.8, 0.9, 0.7], [-1.35, 0.9, 0.7, 0.75], [1.1, 0.7, -1.1, 0.62], [-1.1, 0.75, -1.2, 0.66], [0.95, 2.7, 0.5, 0.42], [-0.95, 2.95, 0.3, 0.36], [0.1, 3.35, 0.1, 0.46]];
    for (const [x, y, z, r] of puffs) k.ball(r, y > 2 ? 0xc3ee5f : 0x8fce30, mat(x, y, z), { seg: 8, rows: 6, ao: 0.25 });
  },
  // Rung like a bell: a ring of stars and one very big lump
  bell(k) {
    k.ball(0.42, 0xf9a8b4, mat(0, 2.75, 0, 0, 0, 0, 0.8, 1.35, 0.8), { seg: 9, rows: 7, ao: 0 });
    for (const a of [0, PI / 2]) k.box(0.7, 0.18, 0.05, 0xfff1d6, mat(0, 3.0, 0.36, 0, 0, a + 0.7), flat);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * PI * 2;
      k.ball(0.2, 0xfacc15, mat(Math.sin(a) * 1.35, 2.7, Math.cos(a) * 1.35, 0, 0, 0, 1, 1, 0.5), { seg: 5, rows: 3, ao: 0 });
    }
  },
  // Frozen solid
  ice(k) {
    for (const [x, z, h, r, t] of [[-1.35, 1.2, 2.2, 0.5, 0.16], [1.35, 1.0, 1.8, 0.46, -0.2], [-1.3, -1.1, 1.5, 0.42, 0.24], [1.3, -1.2, 2.0, 0.44, -0.18], [0.3, 1.9, 1.5, 0.5, 0], [-0.4, -1.8, 1.2, 0.4, 0.05]]) {
      k.cone(r, h, 0x9fe3ff, mat(x, h / 2, z, 0, 0, t), { seg: 5, ao: 0.3 });
    }
    k.box(2.5, 0.5, 3.4, 0xcdf1ff, mat(0, 0.3, 0), { ao: 0.2 });
  },
};

const PROP_FOR = { snow: 'snow', gift: 'gift', sprout: 'sprout', bell: 'bell', blizzard: 'ice' };

let _geos = null;

/** Build them all up front, so the first hit of a race doesn't stutter. */
export function warmGags() {
  Object.keys(PROP_FOR).forEach(gagGeometry);
}

/** @returns {THREE.BufferGeometry | null} the prop for this cause; a plain bump has none */
export function gagGeometry(cause) {
  const name = PROP_FOR[cause];
  if (!name) return null;
  _geos ||= {};
  if (!_geos[name]) {
    const k = new Kit(Infinity);
    PROPS[name](k);
    let mesh = null;
    k.build().traverse((o) => {
      if (o.isMesh) mesh ||= o;
    });
    _geos[name] = mesh.geometry;
    mesh.material.dispose?.();
  }
  return _geos[name];
}

/** On-screen words: `you` when it happens to the player, `them` when the player did it. */
export const GAG_WORDS = {
  snow: { you: '⛄ SNOWMANNED', them: '⛄ SNOWMANNED' },
  gift: { you: '🎁 GIFT-WRAPPED', them: '🎁 GIFT-WRAPPED' },
  sprout: { you: '🥬 SPROUTED', them: '🥬 SPROUTED' },
  bell: { you: '🔔 RUNG LIKE A BELL', them: '🔔 RANG' },
  blizzard: { you: '🧊 FROZEN', them: '' },
  star: { you: '💥 FLATTENED', them: '💥 FLATTENED' },
};
