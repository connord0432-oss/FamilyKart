import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Kit, mat } from './worlds/kit.js';

/**
 * The eight one-off karts. Each builder sculpts into a Kit and hands back moving parts.
 *   k        fixed bodywork; anything drawn with { glow: true } becomes a brake light
 *   paint    the colour the player picked
 *   part()   a moving piece: part([x, y, z], sculpt, (mesh, s) => ...)
 *            (an optional last [x, y, z] stretches the piece after it has turned)
 *            s = { time, dt, speed (0..1+), steer (-1..1), boost, shock, happy, seed }
 * Forward is -z, the road is y = 0, the driver sits at (0, 0.8, 0.04), exhaust flames come out
 * at (+-0.42, 0.91, 1.56).
 */
const PI = Math.PI;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const LAMP = 0xff2a38;
const WHITE = 0xf8fafc;
const GOLD = 0xfbbf24;
const CHROME = 0xb8c4d6;
const DARK = 0x273449;
const flat = { ao: 0 };

function tube(k, pts, r, color, o = {}) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => V(...p)));
  return k.geo(new THREE.TubeGeometry(curve, o.steps || 10, r, o.seg || 7, false), color, null, { ao: 0, ...o });
}

function lamps(k, y, z, x = 0.72, r = 0.13) {
  for (const s of [-1, 1]) k.ball(r, LAMP, mat(s * x, y, z, 0, 0, 0, 1, 1, 0.5), { glow: true, seg: 8, rows: 6 });
}

function pipes(k, color = CHROME, r = 0.14) {
  for (const s of [-1, 1]) {
    k.cyl(r * 0.8, r, 0.6, color, mat(s * 0.42, 0.88, 0.98, 0, PI / 2 - 0.05), { seg: 9, ao: 0 });
    k.cyl(r * 0.72, r * 0.72, 0.02, 0x0b1020, mat(s * 0.42, 0.85, 1.58, 0, PI / 2 - 0.05), { seg: 9, ao: 0 });
  }
}

function axles(k, color = DARK) {
  k.box(1.7, 0.14, 0.18, color, mat(0, 0.3, -0.96), flat);
  k.box(1.8, 0.16, 0.2, color, mat(0, 0.36, 0.82), flat);
}

const BODIES = {
  teapot(k, paint, part) {
    axles(k);
    // Pot: up the outside, over the rim, down the inside
    k.lathe([[0, 0.24], [0.62, 0.24], [0.92, 0.42], [1.1, 0.72], [1.08, 0.98], [0.9, 1.2], [0.82, 1.27], [0.76, 1.22], [0.74, 0.8]], paint, mat(0, 0, 0, 0, 0, 0, 1, 1, 1.24), { seg: 20 });
    k.cyl(0.8, 0.8, 0.04, 0x7c3f14, mat(0, 0.82, 0, 0, 0, 0, 1, 1, 1.24), { seg: 18, ao: 0 });
    k.ring(0.83, 0.075, WHITE, mat(0, 1.24, 0, 0, PI / 2, 0, 1, 1.24, 1), { seg: 20, tubeSeg: 6, ao: 0 });
    k.lathe([[0.66, 0.2], [0.86, 0.22], [0.86, 0.3], [0.7, 0.34]], WHITE, mat(0, 0, 0, 0, 0, 0, 1, 1, 1.24), { seg: 18, ao: 0 });
    // Polka dots
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * PI * 2 + 0.35;
      const y = i % 2 ? 0.66 : 0.92;
      k.ball(0.15, WHITE, mat(Math.sin(a) * 1.05, y, Math.cos(a) * 1.3, a, 0, 0, 1, 1, 0.35), { seg: 8, rows: 6, ao: 0 });
    }
    // Spout and handle
    tube(k, [[0, 0.62, -1.15], [0, 0.72, -1.55], [0, 1.02, -1.78], [0, 1.3, -2.02]], 0.17, paint, { seg: 9 });
    k.ring(0.17, 0.05, WHITE, mat(0, 1.31, -2.03, 0, 0.75 - PI / 2), { seg: 10, tubeSeg: 5, ao: 0 });
    tube(k, [[0, 1.12, 1.1], [0, 1.4, 1.5], [0, 1.22, 1.92], [0, 0.78, 1.88], [0, 0.52, 1.3]], 0.12, WHITE, { steps: 14, seg: 8 });
    pipes(k, GOLD);
    lamps(k, 0.62, 1.22, 0.66);
    // Steam
    for (let i = 0; i < 3; i++) {
      part([0, 1.4, -2.1], (q) => q.ball(0.2, 0xffffff, null, { seg: 8, rows: 6, ao: 0 }), (m, s) => {
        const u = (s.time * (1.1 + s.boost * 1.6) + i / 3) % 1;
        m.position.set(Math.sin(u * 5 + i) * 0.12, 1.42 + u * 0.85, -2.1 + u * (0.4 + s.speed * 1.1));
        m.scale.setScalar(Math.sin(u * PI) * (0.55 + u * 0.6 + s.boost * 0.5) + 0.001);
      });
    }
    // Teabag on a string
    part([0.72, 1.24, 0.72], (q) => {
      q.rod(V(0, 0, 0), V(0.3, -0.45, 0.2), 0.018, WHITE);
      q.box(0.3, 0.34, 0.07, 0xd9b382, mat(0.32, -0.78, 0.22, 0.5), flat);
      q.box(0.17, 0.17, 0.09, 0xdc2626, mat(0.32, -0.69, 0.22, 0.5), flat);
    }, (m, s) => {
      m.rotation.x = -0.15 - s.speed * 0.5 + Math.sin(s.time * 8 + s.seed) * 0.22;
      m.rotation.z = s.steer * 0.5 + Math.sin(s.time * 6) * 0.12;
    });
  },

  bathtub(k, paint, part) {
    const L = mat(0, 0, 0.05, 0, 0, 0, 1, 1, 1.72);
    k.lathe([[0, 0.3], [0.66, 0.3], [0.88, 0.5], [0.98, 0.86], [1.02, 1.08]], paint, L, { seg: 22 });
    k.lathe([[1.0, 1.06], [1.13, 1.08], [1.15, 1.16], [1.06, 1.21], [0.92, 1.16], [0.84, 0.86], [0.7, 0.6]], WHITE, L, { seg: 22, ao: 0 });
    k.cyl(0.88, 0.88, 0.03, 0x9be7ff, mat(0, 0.98, 0.05, 0, 0, 0, 1, 1, 1.7), { seg: 20, ao: 0 });
    for (const x of [-1, 1]) for (const z of [-1.0, 0.95]) {
      k.cone(0.16, 0.42, GOLD, mat(x * 0.6, 0.5, z, 0, PI), { seg: 7, ao: 0 });
    }
    // Foam
    const foam = [[-0.72, 0.62, 0.3], [-0.84, 0.1, 0.24], [0.74, 0.7, 0.32], [0.82, 0.0, 0.26], [-0.5, 1.18, 0.34], [0.46, 1.2, 0.3], [0.02, 1.36, 0.27], [-0.62, -0.7, 0.26], [0.62, -0.62, 0.3], [0.34, -1.12, 0.26], [-0.32, -1.02, 0.22]];
    foam.forEach(([x, z, r], i) => k.ball(r, i % 3 === 1 ? 0xdff6ff : 0xffffff, mat(x, 1.16, z), { seg: 9, rows: 7, ao: 0.12 }));
    // Taps
    for (const s of [-1, 1]) {
      k.cyl(0.06, 0.06, 0.3, GOLD, mat(s * 0.26, 1.14, -1.72), { seg: 7, ao: 0 });
      k.box(0.3, 0.08, 0.08, s < 0 ? 0xdc2626 : 0x2563eb, mat(s * 0.26, 1.44, -1.72), flat);
    }
    tube(k, [[0, 1.12, -1.74], [0, 1.52, -1.7], [0, 1.52, -1.4], [0, 1.36, -1.34]], 0.075, GOLD);
    // Back scrubber sticking out like a tail fin
    k.rod(V(0.74, 1.05, 1.36), V(1.08, 2.15, 1.72), 0.05, 0xb45309);
    k.ball(0.24, 0xc98a4b, mat(1.12, 2.28, 1.76, 0, 0, -0.3, 0.75, 1.35, 0.6), { seg: 9, rows: 6, ao: 0 });
    k.ball(0.2, 0xfff3c4, mat(1.22, 2.28, 1.84, 0, 0, -0.3, 0.7, 1.4, 0.6), { seg: 8, rows: 6, ao: 0 });
    pipes(k, WHITE, 0.15);
    lamps(k, 0.72, 1.62, 0.44);
    // The navigator
    part([0, 1.3, -1.02], (q) => {
      q.ball(0.4, 0xfde047, mat(0, 0.12, 0, 0, 0, 0, 0.95, 0.72, 1.2), { seg: 12, rows: 8, ao: 0.15 });
      q.ball(0.27, 0xfde047, mat(0, 0.56, -0.2), { seg: 11, rows: 8, ao: 0 });
      q.cone(0.14, 0.26, 0xf97316, mat(0, 0.52, -0.42, 0, -PI / 2, 0, 1.3, 1, 0.5), { seg: 8, ao: 0 });
      q.cone(0.16, 0.34, 0xfde047, mat(0, 0.2, 0.42, 0, 0.7), { seg: 7, ao: 0 });
      for (const s of [-1, 1]) {
        q.ball(0.065, 0x111827, mat(s * 0.16, 0.64, -0.39), { seg: 7, rows: 5, ao: 0 });
        q.ball(0.2, 0xfacc15, mat(s * 0.36, 0.2, 0.05, 0, 0, 0, 0.4, 0.8, 1.3), { seg: 8, rows: 6, ao: 0 });
      }
    }, (m, s) => {
      m.position.y = 1.0 + Math.sin(s.time * 7 + s.seed) * 0.07 + s.boost * 0.14;
      m.rotation.set(Math.sin(s.time * 5) * 0.12 - s.boost * 0.2, -s.steer * 0.55 + (s.shock ? s.time * 20 : 0), Math.sin(s.time * 6.2) * 0.16);
    });
    // Escaping bubbles
    for (let i = 0; i < 3; i++) {
      part([0, 1.3, 1], (q) => q.ball(0.13, 0xe0f7ff, null, { seg: 8, rows: 6, ao: 0 }), (m, s) => {
        const u = (s.time * 0.9 + i * 0.37) % 1;
        m.position.set((i - 1) * 0.7 + Math.sin(s.time * 3 + i * 2) * 0.15, 1.35 + u * 1.1, 0.8 + u * s.speed * 2.2);
        m.scale.setScalar(u < 0.92 ? 0.5 + u : 0.001);
      });
    }
  },

  trolley(k, paint, part) {
    axles(k, CHROME);
    const y0 = 0.52, y1 = 1.24;
    const lo = [[-0.62, -1.42], [0.62, -1.42], [0.78, 1.2], [-0.78, 1.2]];
    const hi = [[-0.86, -1.72], [0.86, -1.72], [1.0, 1.3], [-1.0, 1.3]];
    // Wire cage
    for (let i = 0; i < 4; i++) {
      const a = lo[i], b = lo[(i + 1) % 4], c = hi[i], d = hi[(i + 1) % 4];
      const P = (u, v) => {
        const x0 = a[0] + (b[0] - a[0]) * u, z0 = a[1] + (b[1] - a[1]) * u;
        const x1 = c[0] + (d[0] - c[0]) * u, z1 = c[1] + (d[1] - c[1]) * u;
        return V(x0 + (x1 - x0) * v, y0 + (y1 - y0) * v, z0 + (z1 - z0) * v);
      };
      for (const v of [0, 0.34, 0.67]) k.rod(P(0, v), P(1, v), 0.028, CHROME, { seg: 4 });
      k.rod(P(0, 1), P(1, 1), 0.065, paint, { seg: 6 });
      const n = i % 2 ? 9 : 6;
      for (let j = 0; j <= n; j++) k.rod(P(j / n, 0), P(j / n, 1), j % n ? 0.024 : 0.05, CHROME, { seg: 4 });
    }
    k.box(1.4, 0.06, 2.6, 0x64748b, mat(0, y0 - 0.03, -0.1), flat);
    // Push handle at the back
    for (const s of [-1, 1]) k.rod(V(s * 0.96, 1.2, 1.25), V(s * 0.9, 1.62, 1.72), 0.055, CHROME);
    k.rod(V(-1.02, 1.62, 1.72), V(1.02, 1.62, 1.72), 0.095, paint, { seg: 8 });
    // Shopping: far too many sprouts
    const green = [0x4d9b2f, 0x6cbf3f, 0x86d352];
    for (let i = 0; i < 22; i++) {
      const row = Math.floor(i / 5);
      k.ball(0.23, green[i % 3], mat(-0.6 + (i % 5) * 0.3 + (row % 2) * 0.06, 0.82 + (row > 1 ? 0.34 : 0.05) + (i % 3) * 0.05, -1.5 + (row % 3) * 0.3, i), { seg: 7, rows: 5, ao: 0.45 });
    }
    k.box(0.34, 0.62, 0.3, 0xf1f5f9, mat(-0.66, 0.8, -0.62, 0.3, 0, 0.12), flat); // milk
    k.box(0.36, 0.16, 0.31, 0x2563eb, mat(-0.68, 1.1, -0.62, 0.3, 0, 0.12), flat);
    tube(k, [[0.62, 0.9, -0.75], [0.7, 1.4, -0.72], [0.8, 1.72, -0.66]], 0.09, 0xd99a4e, { seg: 7 }); // baguette
    // Two rockets, badly taped on
    for (const s of [-1, 1]) {
      k.cyl(0.2, 0.2, 1.5, 0xdc2626, mat(s * 0.42, 0.9, 0.05, 0, PI / 2), { seg: 11, ao: 0 });
      k.cyl(0.215, 0.215, 0.18, WHITE, mat(s * 0.42, 0.9, 0.7, 0, PI / 2), { seg: 11, ao: 0 });
      k.cyl(0.215, 0.215, 0.1, 0x94a3b8, mat(s * 0.42, 0.9, 1.15, 0, PI / 2), { seg: 11, ao: 0 });
      k.cyl(0.13, 0.22, 0.24, DARK, mat(s * 0.42, 0.9, 1.5, 0, PI / 2), { seg: 11, ao: 0 });
      k.box(0.05, 0.4, 0.36, GOLD, mat(s * 0.66, 0.72, 1.25, 0, 0, -s * 0.5), flat);
    }
    lamps(k, 1.42, 1.42, 0.92, 0.12);
    // Sprouts making a run for it
    for (let i = 0; i < 4; i++) {
      part([0, 1.3, -1.2], (q) => q.ball(0.21, green[i % 3], null, { seg: 7, rows: 5, ao: 0.4 }), (m, s) => {
        const u = Math.abs(Math.sin(s.time * (4 + i * 0.6) + i * 1.7));
        m.position.set(-0.5 + i * 0.33, 1.22 + u * (0.1 + s.speed * 0.32 + s.boost * 0.5), -1.35 + (i % 2) * 0.35);
        m.rotation.x = s.time * 5 + i;
      });
    }
    // SALE flag
    part([0.94, 1.28, 1.2], (q) => {
      q.rod(V(0, 0, 0), V(0, 1.35, 0), 0.025, CHROME);
      q.box(0.04, 0.36, 0.62, 0xfacc15, mat(0, 0.98, 0.32), flat);
      q.box(0.05, 0.08, 0.44, 0xdc2626, mat(0, 1.12, 0.32), flat);
    }, (m, s) => m.rotation.set(0.1 + s.speed * 0.35 + Math.sin(s.time * 13) * 0.06, Math.sin(s.time * 9) * 0.35, -s.steer * 0.2));
  },

  coo(k, paint, part) {
    const c = new THREE.Color(paint);
    const dark = c.clone().multiplyScalar(0.62);
    const lite = c.clone().lerp(new THREE.Color(0xfff1c9), 0.3);
    axles(k);
    k.ball(1, paint, mat(0, 0.86, 0.02, 0, 0, 0, 0.9, 0.56, 1.42), { seg: 16, rows: 10, ao: 0.3 });
    // Shaggy coat: rows of locks hanging down each side
    const tones = [paint, lite, dark];
    for (const s of [-1, 1]) for (let row = 0; row < 2; row++) for (let i = 0; i < 9; i++) {
      const z = -1.1 + i * 0.28 + row * 0.13;
      const bulge = Math.sqrt(Math.max(0.05, 1 - (z / 1.5) ** 2));
      k.cone(0.19, 0.74 - row * 0.16, tones[(i + row) % 3], mat(s * bulge * (0.9 - row * 0.1), 0.98 + row * 0.22, z, 0, PI, -s * (0.1 + row * 0.5)), { seg: 5, ao: 0 });
    }
    for (let i = -2; i <= 2; i++) k.cone(0.2, 0.7, tones[(i + 3) % 3], mat(i * 0.27, 1.12, 1.24 - Math.abs(i) * 0.08, 0, PI - 0.3), { seg: 5, ao: 0 });
    // Tartan saddle blanket
    k.ball(1, 0xb91c1c, mat(0, 0.93, 0.12, 0, 0, 0, 0.88, 0.56, 0.62), { seg: 14, rows: 8, ao: 0 });
    for (const z of [-0.16, 0.12, 0.4]) k.ring(0.89, 0.03, z === 0.12 ? GOLD : 0x14532d, mat(0, 0.93, z, 0, 0, 0, 1 - Math.abs(z - 0.12) * 0.35, 0.645 - Math.abs(z - 0.12) * 0.2, 1), { seg: 18, tubeSeg: 4, ao: 0 });
    pipes(k, GOLD, 0.15);
    lamps(k, 0.84, 1.32, 0.74, 0.14);
    // Head: horns, fringe, enormous nose
    part([0, 1.12, -1.3], (q) => {
      q.ball(0.5, paint, mat(0, 0.18, -0.3, 0, 0, 0, 0.92, 0.95, 1), { seg: 12, rows: 9, ao: 0.2 });
      q.ball(0.36, 0xf4a6a0, mat(0, -0.06, -0.72, 0, 0, 0, 1.15, 0.78, 0.8), { seg: 12, rows: 8, ao: 0.1 });
      for (const s of [-1, 1]) {
        q.ball(0.07, 0x7f1d1d, mat(s * 0.17, -0.02, -0.98), { seg: 6, rows: 5, ao: 0 });
        tube(q, [[s * 0.36, 0.42, -0.25], [s * 0.85, 0.44, -0.28], [s * 1.18, 0.62, -0.34], [s * 1.3, 0.98, -0.42]], 0.085, 0xfff3d0, { seg: 7, tint: null });
        q.ball(0.1, 0x57412b, mat(s * 1.31, 1.02, -0.43), { seg: 7, rows: 5, ao: 0 });
        q.cone(0.17, 0.5, dark, mat(s * 0.42, 0.26, -0.12, 0, 0, -s * 1.9), { seg: 6, ao: 0 });
      }
      for (let i = -3; i <= 3; i++) q.cone(0.15, 0.62, tones[(i + 3) % 3], mat(i * 0.125, 0.66, -0.52 + Math.abs(i) * 0.05, 0, PI + 0.32, i * 0.09), { seg: 5, ao: 0 });
      q.ring(0.13, 0.03, GOLD, mat(0, -0.22, -0.98), { seg: 12, tubeSeg: 5, ao: 0 });
      q.ball(0.09, 0xf87171, mat(0.14, -0.3, -0.86, 0, 0.5, 0, 0.9, 1.7, 0.4), { seg: 7, rows: 5, ao: 0 });
    }, (m, s) => {
      m.rotation.set(Math.sin(s.time * (4 + s.speed * 8) + s.seed) * (0.07 + s.speed * 0.05) + s.boost * 0.22, -s.steer * 0.4 + (s.shock ? Math.sin(s.time * 25) * 0.5 : 0), Math.sin(s.time * 3.1) * 0.06 - s.steer * 0.12);
    });
    // Tail
    part([0, 1.2, 1.3], (q) => {
      tube(q, [[0, 0, 0], [0, 0.34, 0.26], [0, 0.26, 0.6]], 0.055, paint);
      for (let i = 0; i < 4; i++) q.cone(0.13, 0.56, tones[i % 3], mat((i - 1.5) * 0.07, 0.32, 0.6 + (i % 2) * 0.07, 0, PI - 0.25, (i - 1.5) * 0.2), { seg: 5, ao: 0 });
    }, (m, s) => m.rotation.set(-s.speed * 0.2 - s.boost * 0.5, Math.sin(s.time * (3 + s.speed * 7)) * 0.7, Math.sin(s.time * 4.4) * 0.25));
  },

  flamingo(k, paint, part) {
    const c = new THREE.Color(paint);
    const lite = c.clone().lerp(new THREE.Color(0xffffff), 0.45);
    axles(k);
    // Inflatable ring
    k.ring(0.84, 0.36, paint, mat(0, 0.78, 0.02, 0, PI / 2, 0, 1, 1.42, 1), { seg: 26, tubeSeg: 11, ao: 0.25 });
    k.ring(0.84, 0.05, lite, mat(0, 1.13, 0.02, 0, PI / 2, 0, 1, 1.42, 1), { seg: 26, tubeSeg: 5, ao: 0 });
    k.box(1.3, 0.1, 2.0, 0x22b8d8, mat(0, 0.62, 0.02), flat);
    // Wings
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
      k.ball(0.4, i % 2 ? lite : paint, mat(s * (1.12 + i * 0.03), 1.02 + i * 0.1, 0.1 + i * 0.3, 0, -0.35, s * 0.2, 0.32, 0.62, 1.25), { seg: 9, rows: 7, ao: 0.15 });
    }
    // Tail feathers
    for (let i = -2; i <= 2; i++) k.cone(0.2, 0.85, i % 2 ? lite : paint, mat(i * 0.2, 1.0, 1.25, 0, 0.75, -i * 0.3, 1, 1, 0.45), { seg: 6, ao: 0 });
    // Air valve, because of course
    k.cyl(0.09, 0.09, 0.16, WHITE, mat(-0.66, 1.05, 0.95, 0, 0.3, 0.3), { seg: 8, ao: 0 });
    pipes(k, 0x67e8f9, 0.15);
    lamps(k, 0.82, 1.52, 0.6);
    // Neck, head and sunglasses
    part([0, 0.95, -1.2], (q) => {
      tube(q, [[0, 0, 0], [0, 0.42, -0.46], [0, 0.95, -0.34], [0, 1.32, -0.12], [0, 1.6, -0.34]], 0.19, paint, { steps: 14, seg: 9 });
      q.ball(0.31, paint, mat(0, 1.6, -0.42), { seg: 11, rows: 8, ao: 0 });
      q.cone(0.17, 0.46, 0xfef3c7, mat(0, 1.54, -0.62, 0, -PI / 2 - 0.45), { seg: 8, ao: 0 });
      q.cone(0.12, 0.26, 0x1f2937, mat(0, 1.36, -0.96, 0, -PI / 2 - 0.95), { seg: 8, ao: 0 });
      for (const s of [-1, 1]) {
        // heart lenses
        for (const h of [-1, 1]) q.ball(0.12, 0x111827, mat(s * 0.2 + h * 0.065, 1.73, -0.66, 0, 0, 0, 1, 1, 0.45), { seg: 8, rows: 6, ao: 0 });
        q.cone(0.17, 0.24, 0x111827, mat(s * 0.2, 1.71, -0.66, 0, PI, 0, 1, 1, 0.4), { seg: 8, ao: 0 });
        q.ball(0.035, 0xffffff, mat(s * 0.2 - 0.06, 1.77, -0.72), { seg: 5, rows: 4, ao: 0 });
      }
      q.rod(V(-0.3, 1.75, -0.6), V(0.3, 1.75, -0.6), 0.025, GOLD);
    }, (m, s) => {
      m.rotation.set(Math.sin(s.time * (5 + s.speed * 6) + s.seed) * 0.1 + s.speed * 0.12 + s.boost * 0.22, -s.steer * 0.2, s.steer * 0.28 + Math.sin(s.time * 4.1) * 0.08 + (s.shock ? Math.sin(s.time * 24) * 0.35 : 0));
    });
    // Drinks umbrella
    part([0.62, 1.1, 1.0], (q) => {
      q.rod(V(0, 0, 0), V(0.18, 0.92, 0.12), 0.03, 0xfde68a);
      const wedge = [0xfacc15, 0xffffff];
      for (let i = 0; i < 8; i++) q.geo(new THREE.ConeGeometry(0.52, 0.28, 2, 1, true, (i / 8) * PI * 2, PI / 4).translate(0, 0.12, 0), wedge[i % 2], mat(0.18, 0.88, 0.12, 0, 0.15, -0.2), flat);
      q.ball(0.05, 0xdc2626, mat(0.2, 1.16, 0.15), { seg: 6, rows: 5, ao: 0 });
    }, (m, s) => (m.rotation.y = s.time * (0.8 + s.speed * 6)));
  },

  haggis(k, paint, part) {
    const c = new THREE.Color(paint);
    const lite = c.clone().lerp(new THREE.Color(0xffffff), 0.3);
    const dark = c.clone().multiplyScalar(0.6);
    axles(k);
    k.ball(1, paint, mat(0, 0.84, 0, 0, 0, 0, 1.0, 0.6, 1.42), { seg: 16, rows: 10, ao: 0.35 });
    // Spiky fur, swept back
    const tones = [paint, dark, lite];
    for (let ring = 0; ring < 5; ring++) for (let i = 0; i < 9; i++) {
      const z = -0.75 + ring * 0.46;
      const a = -1.65 + (i / 8) * 3.3 + (ring % 2) * 0.18;
      const w = Math.sqrt(Math.max(0.08, 1 - (z / 1.46) ** 2));
      if (Math.abs(a) < 0.75 && ring > 0 && ring < 4) continue; // leave a seat
      k.cone(0.15, 0.46, tones[(i + ring) % 3], mat(Math.sin(a) * w * 0.94, 0.84 + Math.cos(a) * w * 0.55, z, 0, 0, 0).multiply(mat(0, 0, 0, 0, 1.0, -a * 0.9)), { seg: 5, ao: 0 });
    }
    // Tartan sash
    k.ring(1.0, 0.09, 0xb91c1c, mat(0, 0.84, 0.72, 0, 0, 0, 0.9, 0.55, 1.7), { seg: 20, tubeSeg: 5, ao: 0 });
    k.ring(1.03, 0.035, GOLD, mat(0, 0.84, 0.72, 0, 0, 0, 0.92, 0.57, 1), { seg: 20, tubeSeg: 4, ao: 0 });
    // Bagpipe drones
    [[-0.52, -0.32], [0, 0], [0.52, 0.32]].forEach(([x, lean], i) => {
      const top = V(x + lean * 0.8, 2.1 + (i === 1 ? 0.35 : 0), 1.55);
      k.rod(V(x * 0.7, 1.05, 1.0), top, 0.055, 0x1c1917, { seg: 7 });
      for (const u of [0.35, 0.7, 0.98]) k.ball(0.1, u > 0.9 ? 0xfff7e0 : GOLD, mat(x * 0.7 + (top.x - x * 0.7) * u, 1.05 + (top.y - 1.05) * u, 1.0 + 0.55 * u), { seg: 7, rows: 5, ao: 0 });
    });
    pipes(k, 0x57534e, 0.15);
    lamps(k, 0.84, 1.28, 0.74, 0.14);
    // Top jaw and eyes
    k.ball(0.76, dark, mat(0, 0.92, -1.14, 0, 0, 0, 1.12, 0.58, 0.72), { seg: 14, rows: 9, ao: 0 });
    for (let i = -3; i <= 3; i++) k.cone(0.095, i % 2 ? 0.22 : 0.32, WHITE, mat(i * 0.2, 0.86, -1.62 + i * i * 0.032, 0, PI), { seg: 5, ao: 0 });
    // Bottom jaw
    part([0, 0.62, -0.9], (q) => {
      q.ball(0.72, paint, mat(0, -0.05, -0.28, 0, 0, 0, 1.12, 0.3, 0.8), { seg: 14, rows: 7, ao: 0 });
      q.ball(0.4, 0xfb7185, mat(0, 0.12, -0.42, 0, 0.1, 0, 0.9, 0.28, 1.1), { seg: 10, rows: 6, ao: 0 });
      for (let i = -2; i <= 2; i++) q.cone(0.1, i % 2 ? 0.34 : 0.24, WHITE, mat(i * 0.25, 0.08, -0.74 + i * i * 0.04), { seg: 5, ao: 0 });
    }, (m, s) => {
      const chew = 0.5 + 0.5 * Math.sin(s.time * (4 + s.speed * 9) + s.seed);
      m.rotation.x = -0.06 - chew * (0.16 + s.speed * 0.16) - s.boost * 0.35 - (s.shock ? 0.5 : 0);
    });
    // Eyes on stalks, not in agreement with one another
    for (const e of [-1, 1]) {
      part([e * 0.4, 1.2, -1.12], (q) => {
        q.cyl(0.1, 0.08, 0.3, paint, null, { seg: 7, ao: 0 });
        q.ball(e < 0 ? 0.3 : 0.24, WHITE, mat(0, 0.44, 0), { seg: 11, rows: 8, ao: 0 });
        q.ball(e < 0 ? 0.13 : 0.12, 0x0f172a, mat(e * -0.04, 0.46, e < 0 ? -0.21 : -0.16), { seg: 8, rows: 6, ao: 0 });
      }, (m, s) => m.rotation.set(Math.sin(s.time * 9 + e) * 0.18 - s.speed * 0.15, Math.sin(s.time * (2.1 + e * 0.7)) * 0.6, e * -0.2 + Math.sin(s.time * 11 + e * 2) * 0.16));
    }
  },

  seagull(k, paint, part) {
    axles(k, 0xf97316);
    k.ball(1, WHITE, mat(0, 0.84, 0, 0, 0, 0, 0.92, 0.56, 1.46), { seg: 18, rows: 11, ao: 0.3 });
    k.ball(1, 0x9aa8b8, mat(0, 0.94, 0.28, 0, 0, 0, 0.9, 0.55, 1.28), { seg: 16, rows: 9, ao: 0 });
    // Tail
    for (let i = -2; i <= 2; i++) k.box(0.28, 0.07, 0.8, i % 2 ? 0x1f2937 : WHITE, mat(i * 0.21, 0.92 - Math.abs(i) * 0.03, 1.55, i * 0.2, -0.12), flat);
    // Feet that never quite touch the ground
    for (const s of [-1, 1]) k.box(0.36, 0.07, 0.42, 0xf97316, mat(s * 0.4, 0.22, 0.1), flat);
    // Stolen chips, used as an engine
    for (let i = 0; i < 6; i++) k.box(0.17, 0.62, 0.05, i % 2 ? WHITE : 0xdc2626, mat(-0.425 + i * 0.17, 1.14, 1.27, 0, 0.14), flat);
    k.box(1.0, 0.56, 0.46, 0xdc2626, mat(0, 1.14, 1.0, 0, 0.05), flat);
    for (let i = 0; i < 13; i++) k.box(0.115, 0.62, 0.115, i % 3 ? 0xfcd34d : 0xf5b82e, mat(-0.42 + (i % 7) * 0.14, 1.42 + ((i * 7) % 5) * 0.06, 0.92 + (i > 6 ? 0.22 : 0), i, ((i * 5) % 3 - 1) * 0.14, ((i * 3) % 5 - 2) * 0.1), flat);
    pipes(k, 0xf97316, 0.15);
    lamps(k, 0.8, 1.3, 0.76);
    // Head
    part([0, 1.04, -1.02], (q) => {
      q.ball(0.5, WHITE, mat(0, 0.36, -0.36, 0, 0, 0, 0.95, 1, 1), { seg: 13, rows: 10, ao: 0 });
      q.ball(0.44, WHITE, mat(0, 0.02, -0.12), { seg: 11, rows: 8, ao: 0 });
      q.ring(0.42, 0.1, paint, mat(0, -0.02, -0.18, 0, PI / 2 - 0.35), { seg: 16, tubeSeg: 6, ao: 0 }); // neckerchief
      q.cone(0.19, 0.72, 0xfbbf24, mat(0, 0.36, -0.76, 0, -PI / 2 - 0.12), { seg: 8, ao: 0 });
      q.cone(0.14, 0.52, 0xf59e0b, mat(0, 0.2, -0.74, 0, -PI / 2 - 0.42), { seg: 8, ao: 0 });
      for (const [i, x] of [-0.05, 0.12].entries()) q.box(0.62, 0.1, 0.1, 0xfcd34d, mat(x, 0.2 + i * 0.05, -1.06 + i * 0.1, i * 0.4 - 0.1, 0, 0.15), flat);
      for (const s of [-1, 1]) {
        q.ball(0.15, 0xfde047, mat(s * 0.33, 0.5, -0.64), { seg: 9, rows: 7, ao: 0 });
        q.ball(0.07, 0x0b1020, mat(s * 0.37, 0.5, -0.76), { seg: 7, rows: 5, ao: 0 });
        q.box(0.34, 0.075, 0.12, 0x334155, mat(s * 0.3, 0.63, -0.7, 0, 0, s * 0.42), flat); // scowl
      }
    }, (m, s) => {
      const peck = Math.max(0, Math.sin(s.time * (4 + s.speed * 5) + s.seed));
      m.rotation.set(-peck * 0.1 - s.boost * 0.12, -s.steer * 0.45 + (s.shock ? s.time * 14 : Math.round(Math.sin(s.time * 1.3)) * 0.2), 0);
      m.position.z = -1.02 - peck * 0.12;
    });
    for (const w of [-1, 1]) {
      part([w * 0.78, 1.12, 0], (q) => {
        q.box(0.95, 0.09, 1.02, 0x9aa8b8, mat(w * 0.45, 0, 0.12, w * -0.12), flat);
        q.box(0.5, 0.1, 1.04, paint, mat(w * 0.3, 0.02, 0.12, w * -0.12), flat);
        for (let i = 0; i < 3; i++) q.box(0.62, 0.07, 0.28, i ? 0x1f2937 : 0x64748b, mat(w * (1.02 - i * 0.1), 0, -0.12 + i * 0.3, w * -0.3), flat);
      }, (m, s) => {
        const flap = Math.sin(s.time * (s.boost || s.shock || s.happy ? 24 : 5 + s.speed * 5));
        m.rotation.z = w * (0.42 + flap * (0.16 + s.boost * 0.4 + s.shock * 0.5 + s.happy * 0.4));
        m.rotation.y = -w * s.speed * 0.25;
      });
    }
  },

  roundabout(k, paint, part) {
    axles(k);
    k.cyl(1.16, 1.2, 0.34, 0x64748b, mat(0, 0.42, 0, 0, 0, 0, 1, 1, 1.28), { seg: 24, ao: 0.3 });
    // Chevron kerb
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * PI * 2;
      k.box(0.4, 0.26, 0.09, i % 2 ? 0x111827 : WHITE, mat(Math.sin(a) * 1.2, 0.5, Math.cos(a) * 1.53, Math.atan2(Math.sin(a) * 1.28, Math.cos(a))), flat);
    }
    k.dome(1.0, 0x4caf50, mat(0, 0.74, 0, 0, 0, 0, 1, 0.24, 1.28), { seg: 20, rows: 5, ao: 0.25 });
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4;
      k.ball(0.08, [0xfacc15, 0xf472b6, 0xffffff][i % 3], mat(Math.sin(a) * 0.72, 0.92, Math.cos(a) * 0.94), { seg: 6, rows: 4, ao: 0 });
    }
    // The all-important blue sign
    k.cyl(0.4, 0.4, 0.07, WHITE, mat(0, 0.98, -1.44, 0, -PI / 2 + 0.15), { seg: 18, ao: 0 });
    k.cyl(0.35, 0.35, 0.09, 0x1d4ed8, mat(0, 0.98, -1.44, 0, -PI / 2 + 0.15), { seg: 18, ao: 0 });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * PI * 2;
      k.at(mat(0, 0.98, -1.55, 0, 0.15, a), () => {
        k.box(0.2, 0.06, 0.03, WHITE, mat(0, 0.16, 0, 0, 0, -0.3), flat);
        k.cone(0.075, 0.13, WHITE, mat(0.1, 0.16, 0.015, 0, 0, -PI / 2 - 0.3), { seg: 3, ao: 0 });
      });
    }
    // Direction signs, all wrong
    k.rod(V(-0.62, 0.8, 1.12), V(-0.66, 2.35, 1.2), 0.05, 0x94a3b8);
    [[2.05, 0.3, 0x15803d], [1.72, -0.35, 0x1d4ed8], [1.4, 0.15, 0xffffff]].forEach(([y, ry, col]) => {
      k.box(0.78, 0.24, 0.06, col, mat(-0.65, y, 1.24, ry), flat);
      k.cone(0.17, 0.2, col, mat(-0.65 + Math.cos(ry) * 0.39, y + 0.12, 1.24 - Math.sin(ry) * 0.39, ry, 0, -PI / 2, 1, 1, 0.25), { seg: 4, ao: 0 });
      k.box(0.5, 0.05, 0.075, col === 0xffffff ? 0x111827 : 0xffffff, mat(-0.68, y + 0.1, 1.24, ry), flat);
    });
    pipes(k, 0xf97316, 0.15);
    lamps(k, 0.6, 1.5, 0.52);
    // Ring road: cones and one lost caravan, forever going round
    part([0, 0.79, 0], (q) => {
      for (let i = 0; i < 6; i++) {
        const a = (i / 7) * PI * 2 + 0.9;
        q.at(mat(Math.sin(a) * 1.02, 0, Math.cos(a) * 1.02), () => {
          q.box(0.3, 0.05, 0.3, 0xea580c, null, flat);
          q.cone(0.13, 0.46, 0xf97316, mat(0, 0.04, 0), { seg: 9, ao: 0 });
          q.cyl(0.095, 0.068, 0.11, WHITE, mat(0, 0.18, 0), { seg: 9, ao: 0 });
        });
      }
      q.at(mat(0, 0.02, 1.02, PI / 2), () => {
        q.box(0.26, 0.28, 0.46, WHITE, mat(0, 0.05, 0.1), flat);
        q.box(0.27, 0.1, 0.3, 0x38bdf8, mat(0, 0.18, 0.1), flat);
        q.box(0.24, 0.18, 0.36, paint, mat(0, 0.05, -0.42), flat);
        q.box(0.2, 0.12, 0.2, 0x1f2937, mat(0, 0.2, -0.4), flat);
      });
    }, (m, s) => {
      m.rotation.y += s.dt * (0.9 + s.speed * 3 + s.boost * 9 + s.shock * 14);
    }, [1, 1, 1.28]);
    // Flashing beacon
    k.rod(V(0.66, 0.8, 1.1), V(0.7, 2.0, 1.18), 0.055, 0x111827);
    for (const y of [1.05, 1.45]) k.cyl(0.07, 0.07, 0.2, WHITE, mat(0.675 + (y - 1) * 0.02, y, 1.13), { seg: 7, ao: 0 });
    part([0.7, 2.14, 1.18], (q) => q.ball(0.2, 0xffa41b, null, { seg: 10, rows: 8, ao: 0 }), (m, s) => m.scale.setScalar(Math.sin(s.time * 7) > 0 ? 1.18 : 0.86));
  },
};

// ---------------------------------------------------------------------------
// Wheels: tyre colour, tread colour and a face to match the kart
// ---------------------------------------------------------------------------
const WHEELS = {
  teapot: { tyre: 0xc98a4b, face: 0xe0a868, dots: 0x8a5526, n: 8 }, // digestives
  bathtub: { tyre: 0xf8fafc, face: 0x38bdf8, dots: 0xdc2626, n: 4, band: 0xdc2626 }, // rubber rings
  trolley: { tyre: 0x1f2937, face: 0xb8c4d6, dots: 0x475569, n: 5 },
  coo: { tyre: 0xe3b341, face: 0xf3d67a, dots: 0xb7852a, n: 9 }, // hay bales
  flamingo: { tyre: 0xd9a05b, face: 0xff7ab8, dots: 0xffffff, n: 9, hole: true }, // doughnuts
  haggis: { tyre: 0x7c3aa3, face: 0xfff1c9, dots: 0xf2c879, n: 3 }, // neeps
  seagull: { tyre: 0x3f6212, face: 0xc5d86d, dots: 0x84a33a, n: 6 }, // pickles
  roundabout: { tyre: 0x1f2937, face: 0xf8fafc, dots: 0xdc2626, n: 6 },
};

const wheelCache = new Map();
/** Tyre and hub in one mesh, turning about the x axis; `side` is which way the hub faces. */
export function wheelGeometry(kart, r, w, side) {
  const key = `${kart}|${r}|${side}`;
  if (wheelCache.has(key)) return wheelCache.get(key);
  const d = WHEELS[kart];
  const k = new Kit(Infinity);
  k.at(mat(0, 0, 0, 0, 0, -side * PI / 2), () => {
    const h = w / 2;
    k.lathe([[r * 0.62, -h], [r * 0.9, -h], [r, -h * 0.6], [r, h * 0.6], [r * 0.9, h], [r * 0.62, h]], d.tyre, null, { seg: 16, ao: 0 });
    // Tread blocks so you can see them turn
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * PI * 2;
      k.box(r * 0.3, w * 0.72, 0.035, d.band && i % 2 ? d.band : new THREE.Color(d.tyre).multiplyScalar(0.72), mat(Math.sin(a) * r, 0, Math.cos(a) * r, a), { mid: true, ao: 0 });
    }
    k.cyl(r * 0.66, r * 0.66, 0.05, new THREE.Color(d.face).multiplyScalar(0.5), mat(0, -h + 0.02, 0), { seg: 14, ao: 0 });
    k.cyl(r * 0.78, r * 0.7, 0.07, d.face, mat(0, h - 0.03, 0), { seg: 14, ao: 0 });
    for (let i = 0; i < d.n; i++) {
      const a = (i / d.n) * PI * 2;
      k.box(0.07, 0.03, r * 0.24, d.dots, mat(Math.sin(a) * r * 0.45, h + 0.035, Math.cos(a) * r * 0.45, a + (d.hole ? i : 0)), { ao: 0 });
    }
    k.cyl(r * 0.2, r * 0.16, 0.06, d.hole ? 0x5b3412 : GOLD, mat(0, h + 0.03, 0), { seg: 9, ao: 0 });
  });
  const g = bake(k).body;
  wheelCache.set(key, g);
  return g;
}

/** Both back wheels in one mesh; they always turn together. */
export function rearAxleGeometry(kart, r, w, x) {
  const key = `${kart}|axle`;
  if (!wheelCache.has(key)) {
    const pair = [-1, 1].map((side) => wheelGeometry(kart, r, w, side).clone().translate(side * x, 0, 0));
    wheelCache.set(key, mergeGeometries(pair));
  }
  return wheelCache.get(key);
}

/** Empty a Kit into plain geometries: lit bodywork and glowing lamps. */
function bake(k) {
  const out = { body: null, lamps: null };
  for (const cell of k.cells.values()) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(cell.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(cell.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(cell.col, 3));
    g.computeBoundingSphere();
    out[cell.glow ? 'lamps' : 'body'] = g;
  }
  k.cells.clear();
  return out;
}

const bodyCache = new Map();
/** Geometry for one kart in one colour; shared between every copy of it. */
export function kartGeometry(kart, paint) {
  const id = BODIES[kart] ? kart : 'teapot';
  const key = `${id}|${paint}`;
  let hit = bodyCache.get(key);
  if (!hit) {
    const k = new Kit(Infinity);
    const parts = [];
    BODIES[id](k, paint, (at, sculpt, move, stretch) => {
      const q = new Kit(Infinity);
      sculpt(q);
      parts.push({ at, geo: bake(q).body, move, stretch });
    });
    hit = { id, ...bake(k), parts };
    bodyCache.set(key, hit);
    // Trying on every colour should not pile up memory
    if (bodyCache.size > 20) {
      const [oldKey, old] = bodyCache.entries().next().value;
      bodyCache.delete(oldKey);
      old.body?.dispose();
      old.lamps?.dispose();
      old.parts.forEach((p) => p.geo.dispose());
    }
  }
  return hit;
}

// ---------------------------------------------------------------------------
// Signature hats, worn on a head of radius ~0.42 centred on the origin
// ---------------------------------------------------------------------------
const HATS = {
  teapot(k, paint) {
    // The lid
    k.dome(0.56, paint, mat(0, 0.2, 0.02, 0, -0.08, 0.1, 1, 0.72, 1), { seg: 16, rows: 6, ao: 0 });
    k.ring(0.54, 0.07, WHITE, mat(0, 0.21, 0.02, 0, PI / 2 - 0.08, 0.1), { seg: 18, tubeSeg: 6, ao: 0 });
    k.cyl(0.07, 0.09, 0.12, GOLD, mat(-0.05, 0.57, 0.05), { seg: 8, ao: 0 });
    k.ball(0.15, GOLD, mat(-0.06, 0.78, 0.06), { seg: 9, rows: 7, ao: 0 });
  },
  bathtub(k) {
    // Shower cap and snorkel
    k.ball(0.52, 0xff9ecb, mat(0, 0.36, 0.04, 0, 0, 0, 1, 0.78, 1), { seg: 14, rows: 9, ao: 0 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * PI * 2;
      k.ball(0.115, 0xffc7e2, mat(Math.sin(a) * 0.46, 0.17, Math.cos(a) * 0.46), { seg: 6, rows: 5, ao: 0 });
      if (i % 2) k.ball(0.075, WHITE, mat(Math.sin(a) * 0.4, 0.52, 0.04 + Math.cos(a) * 0.4), { seg: 6, rows: 5, ao: 0 });
    }
    k.rod(V(0.5, -0.12, -0.1), V(0.56, 0.95, 0.02), 0.055, 0xf97316, { seg: 7 });
    k.rod(V(0.56, 0.95, 0.02), V(0.56, 1.02, 0.02), 0.075, 0xfde047, { seg: 7 });
  },
  trolley(k) {
    // Colander, worn with pride
    k.dome(0.54, 0xb8c4d6, mat(0, 0.18, 0.02, 0, 0, -0.08, 1, 0.92, 1), { seg: 16, rows: 7, ao: 0.1 });
    k.ring(0.55, 0.05, 0x8593a8, mat(0, 0.18, 0.02, 0, PI / 2, 0), { seg: 18, tubeSeg: 5, ao: 0 });
    for (let r = 0; r < 2; r++) for (let i = 0; i < 9; i++) {
      const a = (i / 9) * PI * 2 + r * 0.35;
      const e = 0.35 + r * 0.5;
      k.ball(0.05, 0x1f2937, mat(Math.sin(a) * Math.cos(e) * 0.53, 0.18 + Math.sin(e) * 0.5, 0.02 + Math.cos(a) * Math.cos(e) * 0.53), { seg: 5, rows: 4, ao: 0 });
    }
    for (const s of [-1, 1]) k.ring(0.13, 0.035, 0xdc2626, mat(s * 0.64, 0.18, 0.02, 0, PI / 2), { seg: 9, tubeSeg: 5, ao: 0 });
    k.ball(0.18, 0x6cbf3f, mat(-0.04, 0.78, 0.02), { seg: 8, rows: 6, ao: 0.3 });
  },
  coo(k, paint) {
    // Matching fringe and horns
    const c = new THREE.Color(paint);
    const tones = [paint, c.clone().multiplyScalar(0.66), c.clone().lerp(new THREE.Color(0xfff1c9), 0.3)];
    k.ball(0.47, paint, mat(0, 0.2, 0.08, 0, 0, 0, 1, 0.85, 1), { seg: 12, rows: 8, ao: 0 });
    for (let i = 0; i < 13; i++) {
      const a = -2.4 + i * 0.4;
      const front = Math.abs(a) < 0.7;
      k.cone(0.15, front ? 0.34 : 0.62, tones[i % 3], mat(-Math.sin(a) * 0.36, 0.44, -Math.cos(a) * 0.4, 0, PI, 0).multiply(mat(0, 0, 0, a, 0.22, 0)), { seg: 5, ao: 0 });
    }
    for (const s of [-1, 1]) {
      tube(k, [[s * 0.34, 0.42, 0.05], [s * 0.66, 0.48, 0.03], [s * 0.86, 0.66, 0], [s * 0.9, 0.92, -0.04]], 0.07, 0xfff3d0, { seg: 7 });
      k.ball(0.08, 0x57412b, mat(s * 0.9, 0.94, -0.04), { seg: 6, rows: 5, ao: 0 });
    }
  },
  flamingo(k) {
    // A pineapple. No further questions.
    k.ball(0.45, 0xfbbf24, mat(0, 0.56, 0.02, 0, 0, 0, 0.92, 1.05, 0.92), { seg: 12, rows: 9, ao: 0.2 });
    for (let r = 0; r < 4; r++) for (let i = 0; i < 8; i++) {
      const a = (i / 8) * PI * 2 + (r % 2) * 0.39;
      const e = -0.45 + r * 0.42;
      k.cone(0.06, 0.08, 0xb45309, mat(Math.sin(a) * Math.cos(e) * 0.41, 0.56 + Math.sin(e) * 0.46, 0.02 + Math.cos(a) * Math.cos(e) * 0.41, a, PI / 2 - e), { seg: 4, ao: 0 });
    }
    for (let i = 0; i < 9; i++) k.cone(0.1, 0.55 + (i % 3) * 0.12, i % 2 ? 0x16a34a : 0x4ade80, mat(0, 0.94, 0.02, (i / 9) * PI * 2, 0.24 + (i % 3) * 0.24, 0, 1, 1, 0.45), { seg: 5, ao: 0 });
  },
  haggis(k) {
    // Tammy with ginger hair
    for (let i = 0; i < 15; i++) {
      const a = -2.35 + i * 0.336;
      k.ball(0.17, i % 2 ? 0xf97316 : 0xea580c, mat(Math.sin(a) * 0.42, 0.06 - (i % 3) * 0.1, Math.cos(a) * 0.4), { seg: 6, rows: 5, ao: 0 });
    }
    k.ball(0.62, 0xb91c1c, mat(0.04, 0.42, 0.03, 0, 0, -0.14, 1, 0.34, 1), { seg: 16, rows: 7, ao: 0 });
    for (let i = 0; i < 4; i++) k.box(1.2, 0.03, 0.06, i % 2 ? GOLD : 0x14532d, mat(0.045, 0.6, 0.03, i * PI / 4, 0, 0, 0.62, 1, 1), flat);
    k.ring(0.45, 0.075, 0x14532d, mat(0, 0.25, 0.02, 0, PI / 2), { seg: 16, tubeSeg: 6, ao: 0 });
    k.ball(0.17, GOLD, mat(0.08, 0.72, 0.03), { seg: 8, rows: 6, ao: 0 });
  },
  seagull(k) {
    // Chip-poke hat
    k.cyl(0.34, 0.5, 0.52, WHITE, mat(0, 0.22, 0.03), { seg: 10, ao: 0 });
    for (let i = 0; i < 5; i++) k.box(0.14, 0.53, 0.05, 0xdc2626, mat(Math.sin((i / 5) * PI * 2) * 0.41, 0.22, 0.03 + Math.cos((i / 5) * PI * 2) * 0.41, (i / 5) * PI * 2, 0.29), flat);
    for (let i = 0; i < 12; i++) k.box(0.11, 0.52, 0.11, i % 3 ? 0xfcd34d : 0xf5b82e, mat(((i % 4) - 1.5) * 0.18, 0.5 + (i % 5) * 0.05, 0.03 + (Math.floor(i / 4) - 1) * 0.2, i, ((i % 3) - 1) * 0.2, ((i % 5) - 2) * 0.12), flat);
    k.ball(0.17, 0xdc2626, mat(0.12, 0.98, -0.1, 0, 0, 0, 1.3, 0.55, 1.1), { seg: 8, rows: 6, ao: 0 });
  },
  roundabout(k) {
    // Traffic cone, slightly borrowed
    k.box(1.02, 0.09, 1.02, 0xea580c, mat(0, 0.24, 0.02, 0.4, 0, 0.06), flat);
    k.cone(0.42, 1.15, 0xf97316, mat(0, 0.3, 0.02, 0, 0, 0.06), { seg: 14, ao: 0 });
    k.cyl(0.335, 0.24, 0.27, WHITE, mat(-0.012, 0.56, 0.02, 0, 0, 0.06), { seg: 14, ao: 0 });
    k.cyl(0.175, 0.11, 0.18, WHITE, mat(-0.04, 0.98, 0.02, 0, 0, 0.06), { seg: 14, ao: 0 });
  },
};

/** The signature hat for a kart as a coloured geometry without texture coordinates. */
export function signatureHat(kart, paint) {
  const k = new Kit(Infinity);
  (HATS[kart] || HATS.teapot)(k, paint);
  return bake(k).body;
}
