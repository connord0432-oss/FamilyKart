import * as THREE from 'three';
import { Kit, mat, rgb } from './worlds/kit.js';
import { makeStarShape } from './worlds/parts.js';

/**
 * The models for the prize-giving: guests from all three maps, the trees and stage around them,
 * and the makings of a very large cup of tea.
 */
const FAR = 100;

/** A model as two shapes, lit and glowing, ready to be drawn many times over. */
function bake(fn, look) {
  const k = new Kit(FAR * 4);
  k.far = true;
  k.at(mat(FAR, 0, FAR), fn); // well inside one cell, so it comes out in one piece
  return k.build(look).children.map((mesh) => {
    mesh.geometry.translate(-FAR, 0, -FAR);
    return mesh;
  });
}

/** One draw call per shape however many there are. `list` holds a matrix for each. */
export function many(fn, list) {
  const group = new THREE.Group();
  for (const { geometry, material } of bake(fn)) {
    const mesh = new THREE.InstancedMesh(geometry, material, list.length);
    list.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  return group;
}

/** One of something, for things that move about. */
export function single(fn, look) {
  const group = new THREE.Group();
  group.add(...bake(fn, look));
  return group;
}

// --- Guests ------------------------------------------------------------------------
function santaHat(k, s, y, z = 0) {
  k.at(mat(0, y, z, 0, -0.1, 0.12, s), () => k.ring(1, 0.3, 0xffffff, mat(0, 0, 0, 0, Math.PI / 2), { ao: 0, seg: 10, tubeSeg: 5 }).cone(0.95, 1.9, 0xd3222a, null, { ao: 0.1, seg: 8 }).ball(0.36, 0xffffff, mat(0, 2, 0), { ao: 0, seg: 6 }));
}
export const teddy = (fur, bow) => (k) => k.at(mat(0, 0, 0, 0, 0, 0, 0.2), () => {
  const small = { ao: 0, seg: 7, rows: 5 };
  k.ball(4.6, fur, mat(0, 4.6, 0, 0, 0, 0, 1, 1.08, 0.9)).ball(3, 0xf6dcb0, mat(0, 4.4, 2, 0, 0, 0, 1, 1.05, 0.75), { ao: 0 });
  k.ball(3.7, fur, mat(0, 11.4, 0.2), { ao: 0.15, seg: 10, rows: 7 }).ball(1.7, 0xf6dcb0, mat(0, 10.5, 3.1), { ao: 0 }).ball(0.7, 0x2a1a14, mat(0, 11.2, 4.6), small);
  [-1, 1].forEach((s) => {
    k.ball(1.5, fur, mat(s * 2.9, 14.4, 0), small).ball(0.6, 0x1a1210, mat(s * 1.35, 12.2, 3.4), small);
    k.ball(1.5, fur, mat(s * 5, 9.6, 0.6, 0, 0, s * -0.7, 1, 2, 1), small); // paws in the air
    k.ball(2, fur, mat(s * 3, 1.7, 3.6, 0, 0, 0, 1, 1, 1.5), small).cone(1.1, 2.2, bow, mat(s * 1.9, 8.3, 3.4, 0, 0, (s * Math.PI) / 2), { mid: true, ao: 0, seg: 6 });
  });
});
export const miner = (coat) => (k) => k.at(mat(0, 0, 0, 0, 0, 0, 0.46), () => {
  [-0.55, 0.55].forEach((x) => k.cyl(0.5, 0.45, 2.2, 0x2b2f3a, mat(x, 0, 0)));
  k.cyl(1.25, 1.05, 2.8, coat, mat(0, 2, 0)).ball(1, 0xfbd3b6, mat(0, 5.7, 0), { ao: 0.1 });
  k.dome(1.25, 0xffc91f, mat(0, 5.9, 0), { seg: 10, rows: 5 }).cyl(1.6, 1.6, 0.18, 0xffc91f, mat(0, 5.85, 0)).ball(0.36, 0xffffff, mat(0, 6.4, 1.15), { glow: true, seg: 6 });
  [-1, 1].forEach((s) => k.cyl(0.36, 0.36, 2.6, coat, mat(s * 1.1, 4.2, 0, 0, 0, -s * 0.5), { seg: 6 }).ball(0.42, 0xfbd3b6, mat(s * 2.35, 6.5, 0), { ao: 0, seg: 6 }).ball(0.17, 0x15151c, mat(s * 0.36, 5.75, 0.92), { ao: 0, seg: 6 }));
  k.box(0.7, 0.16, 0.1, 0x8a2a2a, mat(0, 5.2, 0.92), { ao: 0 });
});
export const alien = (skin, coat) => (k) => k.at(mat(0, 0, 0, 0, 0, 0, 0.5), () => {
  [-0.45, 0.45].forEach((x) => k.cyl(0.26, 0.22, 1.2, skin, mat(x, 0, 0), { seg: 6 }));
  k.cyl(0.75, 0.5, 2, coat, mat(0, 1.1, 0)).cyl(0.8, 0.8, 0.3, 0x15151c, mat(0, 1.7, 0));
  k.ball(1.3, skin, mat(0, 4.1, 0, 0, 0, 0, 1.05, 1.1, 0.9), { ao: 0.2, seg: 10, rows: 7 });
  [-1, 1].forEach((s) => {
    k.ball(0.5, 0x0c0c18, mat(s * 0.52, 4.2, 0.92, 0, 0, s * -0.4, 0.75, 1.15, 0.5), { ao: 0 }).ball(0.14, 0xffffff, mat(s * 0.45, 4.5, 1.2), { glow: true, seg: 5 });
    k.cyl(0.18, 0.16, 1.9, skin, mat(s * 0.75, 2.7, 0, 0, 0, -s * 0.7), { seg: 6 }).ball(0.3, skin, mat(s * 2, 4.2, 0), { ao: 0, seg: 6 });
  });
  k.box(0.7, 0.12, 0.1, 0x0c0c18, mat(0, 3.4, 1.12), { ao: 0 });
  santaHat(k, 0.95, 5.1);
});

// --- Scenery -----------------------------------------------------------------------
export const pine = (green) => (k) => {
  k.cyl(0.9, 0.7, 4, 0x4a332c, null, { seg: 5 });
  for (let q = 0; q < 4; q++) {
    k.cone(5.6 - q * 1.15, 5.4, green, mat(0, 2.4 + q * 3.2, 0, q), { seg: 8, ao: 0.5 });
    k.cone(4.1 - q * 0.86, 3.1, 0xf1f6ff, mat(0, 4.75 + q * 3.2, 0, q + 0.4), { seg: 8, ao: 0.2 });
  }
  for (let i = 0; i < 20; i++) {
    const r = 5.3 - i * 0.24;
    k.ball(0.34, [0xff3355, 0xffd34d, 0x4de1ff, 0xff6ad5][i % 4], mat(Math.cos(i * 1.3) * r, 2.9 + i * 0.56, Math.sin(i * 1.3) * r), { glow: true, seg: 5, rows: 4 });
  }
  k.rock(1.1, 0xfff08a, mat(0, 18, 0), { glow: true });
};

export const POLES = 9;
const polePlace = (i) => {
  const a = Math.PI + (i / (POLES - 1) - 0.5) * Math.PI * 1.12;
  return new THREE.Vector3(Math.sin(a) * 17.4, 9.6, Math.cos(a) * 14.5);
};
/** Where the bulbs hang: strung between the poles round the back, and dotted round the stage. */
export function bulbPlaces() {
  const out = [];
  for (let i = 0; i < POLES - 1; i++) {
    const a = polePlace(i);
    const b = polePlace(i + 1);
    for (let q = 0; q < 8; q++) {
      const p = a.clone().lerp(b, q / 8);
      p.y -= Math.sin((q / 8) * Math.PI) * 1.7;
      out.push(p);
    }
  }
  for (let i = 0; i < 56; i++) {
    const a = (i / 56) * Math.PI * 2;
    out.push(new THREE.Vector3(Math.sin(a) * 14.35, -0.42, Math.cos(a) * 14.35));
  }
  return out;
}

const BLOCKS = [
  { x: 0, h: 3.6, color: 0xf5b81c, ribbon: 0xe0243a },
  { x: -4.7, h: 2.4, color: 0xc4d0e2, ribbon: 0x2a7de1 },
  { x: 4.7, h: 1.6, color: 0xd9853b, ribbon: 0x137a4b },
];

/** Everything that stays put, in two draw calls. */
export function scenery() {
  const k = new Kit(4000);
  // Snow all round, then a stage of three rings, like a very expensive cake
  k.cyl(70, 70, 1, 0xe9f1ff, mat(0, -3.4, 0), { seg: 40, ao: 0 });
  k.cyl(17, 16.4, 1.2, 0xe0243a, mat(0, -2.5, 0), { seg: 48, ao: 0.2 }).cyl(16.4, 16.4, 0.2, 0xfff6e0, mat(0, -1.4, 0), { seg: 48, ao: 0 });
  k.cyl(14.6, 14.2, 1.15, 0x1d3a8c, mat(0, -1.3, 0), { seg: 48, ao: 0.2 });
  const ring = (r0, r1, y, c) => k.geo(new THREE.RingGeometry(r0, r1, 48).rotateX(-Math.PI / 2), c, mat(0, y, 0), { ao: 0 });
  // Far enough apart that a phone can tell which is on top
  ring(0, 14.2, -0.14, 0xf3e6cf);
  ring(12.6, 13.6, -0.08, 0xf5b81c);
  for (let i = 0; i < 12; i++) k.geo(new THREE.RingGeometry(9.2, 12.2, 4, 1, (i / 12) * Math.PI * 2, Math.PI / 12).rotateX(-Math.PI / 2), 0xe0243a, mat(0, -0.08, 0), { ao: 0 });
  // The mark everyone is called out to
  k.geo(new THREE.ShapeGeometry(makeStarShape(3.3, 1.6)).rotateX(-Math.PI / 2), 0xf5b81c, mat(0, -0.02, 9.4), { ao: 0 });

  // The blocks are presents, naturally
  BLOCKS.forEach((b) => k.at(mat(b.x, 0, 0), () => {
    k.box(4.5, b.h - 0.1, 4.5, b.color, null, { ao: 0.45 }).box(4.68, 0.36, 4.68, 0xfff6e0, mat(0, b.h - 0.36, 0), { ao: 0 });
    [-1.72, 1.72].forEach((x) => k.box(0.4, b.h - 0.1, 4.62, b.ribbon, mat(x, 0, 0), { ao: 0.2 }).box(0.4, 0.42, 4.76, b.ribbon, mat(x, b.h - 0.38, 0), { ao: 0 }));
  }));

  for (let i = 0; i < POLES; i++) {
    const p = polePlace(i);
    k.cyl(0.32, 0.26, 12.4, 0xfff6e0, mat(p.x, -2.6, p.z), { seg: 7 }).ball(0.62, 0xffe08a, mat(p.x, 9.9, p.z), { glow: true, seg: 8 });
    for (let q = 0; q < 6; q++) k.cyl(0.35, 0.35, 0.9, 0xe0243a, mat(p.x, -2 + q * 2, p.z, 0, 0, 0.14), { seg: 7, ao: 0 });
  }

  // A candy-cane arch to hold the sign up
  const arc = 15;
  for (let i = 0; i < arc; i++) {
    const a = (i / arc) * Math.PI;
    k.geo(new THREE.TorusGeometry(10.6, 0.62, 7, 3, Math.PI / arc), i % 2 ? 0xfff6e0 : 0xe0243a, mat(0, 0, -7.4, 0, 0, a, 1, 1.12, 1), { ao: 0 });
  }

  // The Five Sisters came too, in their good hats
  [[-60, 11], [-40, 14], [-17, 12], [11, 15], [36, 12], [60, 13]].slice(0, 5).forEach(([x, h], i) => k.at(mat(x + 5, -4, -66 + Math.abs(x) * 0.25), () => {
    k.cone(h * 1.05, h, 0x8a4a3a, null, { seg: 9, ao: 0.4 }).cone(h * 0.5, h * 0.48, 0xf1f6ff, mat(0, h * 0.54, 0), { seg: 9, ao: 0.1 });
    santaHat(k, 1.9, h * 0.97);
    [-1, 1].forEach((s) => k.ball(1.25, 0xffffff, mat(s * 1.6, h * 0.5, h * 0.56), { glow: true, seg: 9 }).ball(0.6, 0x140808, mat(s * 1.6 + (i - 2) * -0.12, h * 0.5, h * 0.56 + 1), { ao: 0, seg: 7 }));
    k.geo(new THREE.TorusGeometry(1.5, 0.3, 5, 10, Math.PI), 0x3a1414, mat(0, h * 0.34, h * 0.74, 0, 0, Math.PI), { ao: 0 });
  }));
  return k.build();
}

export function saucer(k) {
  const r = 5;
  k.lathe([[0.01, -r * 0.16], [r * 0.45, -r * 0.15], [r * 0.95, -r * 0.03], [r, 0.01], [r * 0.95, r * 0.05], [r * 0.5, r * 0.18], [0.01, r * 0.2]], 0xd6e0f6, null, { seg: 28, ao: 0.25 });
  k.dome(r * 0.42, 0x4de1ff, mat(0, r * 0.17, 0), { ao: 0.1, seg: 12, rows: 6 });
  santaHat(k, 1.3, r * 0.58);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    k.ball(r * 0.06, [0x4dffa0, 0xffd34d, 0xff5a7a][i % 3], mat(Math.cos(a) * r * 0.82, -r * 0.075, Math.sin(a) * r * 0.82), { glow: true, seg: 6 });
  }
}

// --- What goes in the tea -------------------------------------------------------------
export function sugarLump(k) {
  k.box(1.25, 1.25, 1.25, 0xffffff, null, { mid: true, ao: 0.16 });
  for (let i = 0; i < 16; i++) k.rock(0.14, i % 2 ? 0xffffff : 0xdfeaff, mat(Math.sin(i * 9.1) * 0.6, Math.sin(i * 5.3) * 0.6, 0.62 * (i % 4 < 2 ? 1 : -1)), { ao: 0 });
}
/** A digestive, standing on its edge. `half` 1 is the top, -1 the soggy bit, 0 all of it. */
export const biscuit = (half) => (k) => {
  const start = half < 0 ? Math.PI : 0;
  const arc = half ? Math.PI : Math.PI * 2;
  const soggy = half < 0 ? 0x9a6428 : 0xd9a04e;
  // Cylinders start their sweep at +z and go towards +x; stood up, that puts the top half first
  k.geo(new THREE.CylinderGeometry(1.3, 1.3, 0.34, 22, 1, false, start - Math.PI / 2 + (half ? Math.PI : 0), arc).rotateX(Math.PI / 2), soggy, null, { ao: 0.1 });
  for (let i = 0; i < 12; i++) {
    const a = half ? start + ((i + 0.5) / 12) * Math.PI : (i / 12) * Math.PI * 2;
    const r = i % 3 ? 0.95 : 0.45;
    [-1, 1].forEach((s) => k.ball(0.09, 0x7a4a18, mat(Math.cos(a) * r, Math.sin(a) * r, s * 0.17), { ao: 0, seg: 5, rows: 4 }));
  }
  if (half) for (let i = 0; i < 7; i++) k.rock(0.17, soggy, mat(-1.05 + i * 0.35, 0, 0), { ao: 0 });
};
/** Bowl at the bottom, handle up. */
export function spoon(k) {
  const wood = 0xe0a860;
  k.ball(0.95, wood, mat(0, 0.95, 0, 0, 0, 0, 0.78, 1.05, 0.3), { seg: 12, ao: 0.2 }).ball(0.7, 0xb87a38, mat(0, 0.98, 0.2, 0, 0, 0, 0.72, 1, 0.2), { ao: 0 });
  k.cyl(0.2, 0.27, 3.9, wood, mat(0, 1.7, 0), { seg: 8, ao: 0.1 });
  k.cone(0.45, 0.8, 0xe0243a, mat(-0.42, 4.6, 0.1, 0, 0, -Math.PI / 2), { mid: true, ao: 0, seg: 6 }).cone(0.45, 0.8, 0xe0243a, mat(0.42, 4.6, 0.1, 0, 0, Math.PI / 2), { mid: true, ao: 0, seg: 6 }).ball(0.26, 0xffc91f, mat(0, 4.6, 0.2), { ao: 0, seg: 6 });
}
export function coil() {
  class Helix extends THREE.Curve {
    getPoint(t, out = new THREE.Vector3()) {
      return out.set(Math.cos(t * 34) * 0.85, t, Math.sin(t * 34) * 0.85);
    }
  }
  return new THREE.Mesh(new THREE.TubeGeometry(new Helix(), 70, 0.12, 5), new THREE.MeshLambertMaterial({ color: 0xcfd8e6, emissive: 0x333a48 }));
}
export const BLOCK_SIZES = BLOCKS;
export const BULB_COLORS = [0xff2e63, 0xfacc15, 0x22c55e, 0x38bdf8, 0xe879f9, 0xfff6e0].map(rgb);
