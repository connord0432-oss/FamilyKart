import * as THREE from 'three';
import { Kit, mat, model, board, fitText } from './kit.js';

/**
 * Daft things that belong to the sisters: the hand that has hold of the climb, the hill-climb
 * crowd, curlers round the hair bend, the sprouts she never eats, and somebody's cup of tea.
 */
const SHALE = [0xc4552f, 0xb04526, 0xd06a3c, 0x9c3a24];
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const Z = V(0, 0, 1);
const _q = new THREE.Quaternion();
/** One tap of something: 0, up to 1 and back over `len` seconds. */
const tap = (x, len) => (x > 0 && x < len ? Math.sin((x / len) * Math.PI) : 0);

/** Where the hand holds the outside wall of the climb, as [from, to]; the bunting leaves room for it. */
export const gripAt = ({ m, u }) => [m.climb + u(146), m.climb + u(187)];

/** She has a grip on the road you are driving up, and is drumming her fingers. */
export function handOnTheWall({ kit: k, m, u, on, add, onUpdate }) {
  const fingers = [];
  for (let i = 0; i < 4; i++) {
    const r = [2.3, 2.6, 2.5, 2.1][i];
    const long = [0.9, 1.05, 1, 0.8][i];
    const c = [0xd97a48, 0xcf6c3c, 0xdd8250, 0xc9643a][i];
    const at = on(m.climb + u(152 + i * 8.6), 27.5, 8);
    const f = add(model((q) => {
      const bend = V(-6, 6.5 * long, 0), tip = V(-10.6, -3.6, 0);
      q.rod(V(5, -17, 0), V(0, 0, 0), r * 1.12, c, { seg: 10 }).rod(V(0, 0, 0), bend, r, c, { seg: 10 }).rod(bend, tip, r * 0.94, c, { seg: 10 });
      q.ball(r * 1.16, 0xb8532c, null, { ao: 0, seg: 10, rows: 8 }).ball(r * 1.08, 0xe89060, mat(bend.x, bend.y, 0), { ao: 0, seg: 10, rows: 8 }).ball(r * 0.94, c, mat(tip.x, tip.y, 0), { ao: 0, seg: 10, rows: 8 });
      // Festive varnish, and creases at the joint
      q.ball(r * 0.8, 0xe0122f, mat(tip.x - r * 0.66, tip.y + r * 0.75, 0, 0, 0, -0.46, 0.42, 1.35, 0.9), { ao: 0, seg: 10, rows: 8 });
      [0.3, 0.42].forEach((f) => q.ring(r * 0.99, 0.2, 0x8a3a1c, mat(bend.x + (tip.x - bend.x) * f, bend.y + (tip.y - bend.y) * f, 0, 0, Math.PI / 2), { ao: 0, seg: 12, tubeSeg: 4 }));
      if (i === 2) q.ring(r * 1.12, 0.55, 0xffc91f, mat(-3, 3.2, 0, Math.PI / 2, 0, 0.82), { ao: 0, seg: 16, tubeSeg: 6 }).rock(1.7, 0x3dffb0, mat(-4.6, 6.4, 0), { glow: true });
    }), at);
    fingers.push({ f, rest: f.quaternion.clone(), i });
  }
  k.at(on(m.climb + u(166), 0, 0), () => {
    k.rock(13, 0xc9643a, mat(35, -4, 0, 0, 0, -0.5, 1, 0.7, 1.45), { detail: 1 });
    for (let i = 0; i < 4; i++) k.cyl(12.5, 12.5, 5, i % 2 ? 0xd3222a : 0xfff6f0, mat(40 + i * 3, -11 - i * 4, 0, 0, 0, 0.65), { mid: true, seg: 16, ao: 0.1 });
  });
  onUpdate((_, time) => fingers.forEach(({ f, rest, i }) => {
    const x = (time % 4.2) - (3 - i) * 0.13;
    f.quaternion.copy(rest).multiply(_q.setFromAxisAngle(Z, -0.42 * (tap(x, 0.34) + tap(x - 0.62, 0.34) + tap(x - 1.24, 0.34))));
  }));
}

/** The village lines the top of the climb as if it were the Tour de France. */
export function hillClimb({ kit: k, m, u, on, point, add, glow, onUpdate }, { ground, miner }) {
  const crowd = [new Kit(Infinity), new Kit(Infinity)];
  crowd.forEach((c) => { c.far = true; });
  const coats = [0xffc91f, 0x1f7ae0, 0xd3222a, 0x22a06a, 0x9b4de0];
  for (let i = 0; i < 38; i++) {
    const side = i % 3 === 2 ? 1 : -1; // the far side falls away further up, so most stand on the hill
    const t = side > 0 ? m.climb + u(196 + (i / 3) * 4.4) : m.climb + u(188 + i * 3.6);
    const lat = side * (17.4 + (i % 4) * 1.5);
    const p = point(t, lat);
    crowd[i % 2].at(on(t, lat, side > 0 ? -0.6 : ground(p.x, p.z, 0.2) - p.y).multiply(mat(0, 0, 0, -side * (Math.PI / 2 - 0.6), 0, 0, 0.95 + (i % 3) * 0.08)), (c) => miner(c, coats[i % 5]));
  }
  const fans = crowd.map((c) => add(c.build()));
  onUpdate((_, time) => fans.forEach((f, i) => { f.position.y = Math.abs(Math.sin(time * 6 + i * 1.6)) * 1.5; }));

  // Chalked on the road, the way they do it in the Alps
  const chalk = (t, ...lines) => {
    const b = add(board(17, 17, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = 'rgba(255,252,240,0.92)'; c.scale(1, 2.6 / lines.length); lines.forEach((l, i) => fitText(c, l, w / 2, ((i + 0.5) * h) / 2.6, w - 16, 150)); }, { px: 16 }), on(t, 0, 0.13).multiply(mat(0, 0, 0, 0, -Math.PI / 2)));
    Object.assign(b.material, { depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  };
  chalk(m.climb + u(84), 'HUP!');
  chalk(m.climb + u(126), 'HUP! HUP!');
  chalk(m.climb + u(204), 'NEARLY', 'THERE');
  chalk(m.climb2 + u(44), 'NAW');

  const t = m.climb2 + u(92);
  k.at(on(t), () => {
    [-19, 19].forEach((x) => { for (let i = 0; i < 6; i++) k.cyl(1.2, 1.2, 4.8, i % 2 ? 0xfff6f0 : 0xd3222a, mat(x, -8 + i * 4.8, 0), { seg: 8, ao: 0 }); k.ball(1.9, 0xffe08a, mat(x, 22.4, 0), { glow: true, seg: 8, rows: 6 }); });
    k.box(39, 6.4, 0.8, 0x9c2030, mat(0, 13.6, -0.5));
  });
  [-19, 19].forEach((x) => glow(point(t, x, 22.4), 0xffc060, 22));
  add(board(37, 5, (c, w, h) => { c.fillStyle = '#fff6f0'; c.fillRect(0, 0, w, h); c.fillStyle = '#d3222a'; for (let i = 0; i < 16; i++) for (const y of [4, h - 4]) { c.beginPath(); c.arc((i + 0.5) * (w / 16), y, 15, 0, 7); c.fill(); } c.fillStyle = '#2a1210'; fitText(c, 'MONARCH OF THE BING', w / 2, h / 2 + 3, w - 50, 84); }, { px: 24 }), on(t, 0, 16.8));
}

/** A hanky for the sneeze, and the rollers she has had in since 1866. */
export function hairdo({ kit: k, m, u, on, add, onUpdate }) {
  const t = m.crown + u(58);
  k.at(on(t), () => {
    [-19, 19].forEach((x) => k.cyl(1.1, 0.9, 30, 0x7a4c2c, mat(x, -8, 0), { seg: 8 }));
    k.box(38, 0.3, 0.3, 0xfff6f0, mat(0, 21.4, 0), { ao: 0 });
    [-14.5, 0, 14.5].forEach((x) => k.box(0.7, 2.4, 0.9, 0xffc91f, mat(x, 20, 0), { ao: 0 }));
  });
  const hanky = add(board(31, 11.5, (c, w, h) => {
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#ff8fb0'; for (let y = 0; y < 5; y++) for (let x = 0; x < 13; x++) { c.beginPath(); c.arc((x + (y % 2) * 0.5) * (w / 12), (y + 0.5) * (h / 5), 13, 0, 7); c.fill(); }
    c.strokeStyle = '#d3222a'; c.lineWidth = 14; c.strokeRect(7, 7, w - 14, h - 14);
    c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(w / 2, h / 2, w * 0.43, h * 0.33, 0, 0, 7); c.fill();
    c.fillStyle = '#d3222a'; fitText(c, 'BLESS YOU!', w / 2, h / 2 + 5, w * 0.76, 130);
  }, { px: 20 }), on(t, 0, 21));
  hanky.geometry.translate(0, -5.8, 0); // hangs from its top edge
  const rest = hanky.quaternion.clone(), X = V(1, 0, 0);
  onUpdate((_, time) => hanky.quaternion.copy(rest).multiply(_q.setFromAxisAngle(X, 0.12 + Math.sin(time * 2.4) * 0.22)));

  const tubes = [0xff6ab0, 0x3fd0e6, 0xffd34d, 0x8be06a];
  for (let i = 0; i < 9; i++) {
    const along = 4 + i * 12.6;
    const big = i % 2 ? 0.86 : 1;
    k.at(on(m.hair + u(along), 24, 4.4 * big).multiply(mat(0, 0, 0, -0.75, 0, 0, big)), () => {
      const flat = (r, len, c) => k.cyl(r, r, len, c, mat(0, 0, 0, 0, Math.PI / 2), { mid: true, seg: 14, ao: 0 });
      flat(5.7, 6.6, i % 2 ? 0xb79ae6 : 0xa384d8); // a purple rinse, wound on tight
      for (const z of [-2.4, 0, 2.4]) k.ring(5.7, 0.4, 0x7f62b8, mat(0, 0, z), { ao: 0, seg: 16, tubeSeg: 4 });
      flat(4.6, 12.4, tubes[i % 4]);
      flat(3, 12.6, 0x3a1238);
      for (let q = 0; q < 7; q++) k.ball(0.55, 0xffffff, mat(Math.cos(q * 0.898) * 3.8, Math.sin(q * 0.898) * 3.8, 6.2), { ao: 0, seg: 6, rows: 4 });
      k.rod(V(-7.4, 1.2, 6.7), V(7.4, -1.2, 6.7), 0.35, 0xe8edf6).ball(0.9, 0xffffff, mat(7.4, -1.2, 6.7), { ao: 0, seg: 8, rows: 6 });
    });
    // Loose waves under the rollers
    k.at(on(m.hair + u(along + 6), 28, -2), () => k.rock(8.5, i % 2 ? 0x9676cc : 0x8a6abf, mat(0, 0, 0, 0, 0, 0, 1, 0.7, 1.2), { detail: 1 }));
  }
}

/** What she leaves on the side of her plate has to go somewhere. */
export function sprouts({ m, u, on, add, onUpdate }, { roadSign }) {
  const sprout = (q, crown) => {
    q.ball(7.4, 0x5aa838, null, { ao: 0.3, seg: 12, rows: 9 });
    for (let i = 0; i < 6; i++) q.ball(6.6, i % 2 ? 0x8fd05a : 0x74bd48, mat(Math.cos(i * 1.047) * 2.2, -0.6, Math.sin(i * 1.047) * 2.2, -i * 1.047, 0, 0.12, 0.92, 1.05, 0.66), { ao: 0.35, seg: 9, rows: 7 });
    [-1, 1].forEach((s) => q.ball(1.7, 0xffffff, mat(s * 2.3, 3.4, 7), { ao: 0, seg: 9, rows: 7 }).ball(0.85, 0x141018, mat(s * 2.1, 3.1, 8.4), { ao: 0, seg: 7, rows: 5 }));
    q.ball(1, 0x20300e, mat(0, 0.4, 8.1, 0, 0, 0, 1.2, 0.9, 0.5), { ao: 0, seg: 8, rows: 5 });
    if (crown) q.geo(new THREE.CylinderGeometry(4.6, 4.2, 2.6, 10, 1, true), crown, mat(0, 8, 0), { ao: 0 }).geo(new THREE.CylinderGeometry(4.2, 4.6, 2.6, 10, 1, true).scale(-1, 1, 1), crown, mat(0, 8, 0), { ao: 0 });
    if (crown) for (let i = 0; i < 6; i++) q.cone(1.5, 2.6, crown, mat(Math.cos(i * 1.047) * 4.3, 9.2, Math.sin(i * 1.047) * 4.3), { seg: 4, ao: 0 });
  };
  const bob = [[58, -27, 1, 0xff4d7a], [84, -37, 1.35, 0], [96, -24, 0.8, 0x4de1ff], [122, -32, 1.15, 0xffd34d]].map(([d, lat, s, c], i) => {
    const o = add(model((q) => sprout(q, c)), on(m.cavernTurn + u(d), lat, -6).multiply(mat(0, 0, 0, 0.55, 0, 0, s)));
    return { o, y: o.position.y, rest: o.quaternion.clone(), i };
  });
  onUpdate((_, time) => bob.forEach(({ o, y, rest, i }) => {
    o.position.y = y + Math.sin(time * 1.7 + i * 1.9) * 1.8;
    o.quaternion.copy(rest).multiply(_q.setFromAxisAngle(Z, Math.sin(time * 1.2 + i * 2.3) * 0.28));
  }));
  roadSign(m.cavernTurn + u(30), 27, ['SHE NEVER EATS', 'HER SPROUTS'], '#2f7a2a');
}

/** Tea break beside the ridge: a mug the size of a gasometer, miners having a dip, and dunking. */
export function teaBreak({ kit: k, m, u, point, add, glow, onUpdate }, { ground, miner, steam }) {
  const p = point(m.ridge + u(34), 62);
  const y = ground(p.x, p.z, 1.5);
  const from = point(m.trestle + u(60));
  const yaw = Math.atan2(from.x - p.x, from.z - p.z);
  const at = mat(p.x, y, p.z, yaw);
  const tea = new THREE.Color(0x9a4f22), trim = new THREE.Color(0xd3222a);
  k.at(at, () => {
    k.lathe([[0.01, 0], [17, 0], [18.5, 1.5], [19, 31], [19, 31.1], [19, 34], [18.2, 35], [17.2, 34], [17, 29.1], [17, 29], [0.01, 29]], 0xf4efe6, null, { seg: 28, ao: 0.15, tint: (x, h, z, b) => (h > 28.9 && h < 29.05 ? tea : h > 31.05 ? trim : b) });
    k.ring(9.5, 2.3, 0xd3222a, mat(23, 17, 0), { ao: 0.1, seg: 20 });
    k.cyl(27, 29, 1.4, 0xffffff, mat(0, 0, 0), { seg: 28 });
    k.rock(6, 0xe0a860, mat(-24, 2.4, 9, 0.4, 0, 0, 1.5, 0.4, 1), { detail: 1 });
  });
  const slogan = add(board(27, 17, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = '#1f4f9e'; ['Nº 1 SISTER', '(OF FIVE)'].forEach((s, i) => fitText(c, s, w / 2, h * (0.32 + i * 0.4), w - 30, i ? 80 : 120)); }, { px: 18 }), at.clone().multiply(mat(0, 17, 0)));
  // Wrap it round the mug
  const g = slogan.geometry = new THREE.PlaneGeometry(27, 17, 10, 1);
  for (let i = 0; i < g.attributes.position.count; i++) { const a = g.attributes.position.getX(i) / 19.2; g.attributes.position.setX(i, Math.sin(a) * 19.3); g.attributes.position.setZ(i, Math.cos(a) * 19.3); }

  const dip = new Kit(Infinity); dip.far = true;
  for (let i = 0; i < 4; i++) {
    const a = i * 1.57 + 0.4;
    dip.at(mat(Math.sin(a) * 10.5, 28.6, Math.cos(a) * 10.5, a, 0, 0, 1.25), () => { miner(dip, [0x1f7ae0, 0xffc91f, 0x22a06a, 0x9b4de0][i]); dip.ring(2.5, 0.95, i % 2 ? 0xffffff : 0xff4d7a, mat(0, 2.2, 0, 0, Math.PI / 2), { ao: 0, seg: 14, tubeSeg: 6 }); });
  }
  const swim = add(dip.build(), at);
  const spin = swim.quaternion.clone(), Y = V(0, 1, 0);

  const hand = add(model((q) => {
    q.rod(V(30, -30, -24), V(24, 48, -14), 6, SHALE[1], { seg: 10 }).ball(7, SHALE[0], mat(24, 49, -14), { ao: 0, seg: 12, rows: 8 });
    q.rod(V(24, 49, -14), V(7, 58, -5), 5, SHALE[2], { seg: 10 }).cyl(6.4, 6.4, 4, 0xfff6f0, mat(13, 55, -8, 0.5, 0, 1.1), { mid: true, seg: 12, ao: 0 }).ball(6, SHALE[0], mat(5, 57, -4), { ao: 0, seg: 12, rows: 8 });
    [-1, 0, 1].forEach((x) => q.rod(V(4 + x * 3, 57, -1), V(x * 3, 47, 3.4), 1.7, SHALE[2], { seg: 8 }).ball(1.3, 0xe0122f, mat(x * 3, 47.4, 4.6), { ao: 0, seg: 8, rows: 6 }));
    // Shortbread: a finger for a finger
    q.box(9, 24, 3.6, 0xf0c878, mat(0, 27, 0.4), { ao: 0.2 });
    for (let i = 0; i < 10; i++) q.ball(0.65, 0xa8743a, mat((i % 2 ? 1 : -1) * 2.2, 30 + (i >> 1) * 4, 2.2), { ao: 0, seg: 6, rows: 4 });
  }), at);
  const top = hand.position.y;
  onUpdate((_, time) => {
    swim.quaternion.copy(spin).multiply(_q.setFromAxisAngle(Y, time * 0.5));
    swim.position.y = y + Math.sin(time * 2.2) * 0.5;
    hand.position.y = top + 4 + Math.sin(time * 1.5) * 7;
  });
  glow(V(p.x, y + 34, p.z), 0xffc890, 40);
  steam([p, y + 34]);
}

/** Front of a mine cart: hazard stripes and a lamp you can see from the far end of the cavern. */
export function cartFront(k) {
  k.box(5.4, 3.3, 0.35, 0xffd21a, mat(0, 1.3, 2.55), { glow: true });
  for (let i = 0; i < 4; i++) k.box(0.62, 3.6, 0.1, 0x14100c, mat(-2.05 + i * 1.35, 2.95, 2.76, 0, 0, -0.5), { mid: true, glow: true, ao: 0 });
  k.box(5.8, 0.35, 0.5, 0x2b2f3a, mat(0, 1, 2.6)).box(5.8, 0.35, 0.5, 0x2b2f3a, mat(0, 4.6, 2.6));
  k.cyl(1.75, 1.75, 0.8, 0x2b2f3a, mat(0, 6.3, 2.2, 0, Math.PI / 2), { mid: true, seg: 14 });
  k.ball(1.4, 0xfffbe0, mat(0, 6.3, 2.5, 0, 0, 0, 1, 1, 0.7), { glow: true });
  k.cyl(0.35, 0.35, 2, 0x2b2f3a, mat(0, 4.6, 2.2), { seg: 6 });
}
