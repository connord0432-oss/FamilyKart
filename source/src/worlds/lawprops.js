import * as THREE from 'three';
import { Kit, mat, model, board, fitText, lightCone } from './kit.js';

/**
 * Daft things that belong to Dechmont Law: the naughty-or-nice scanner, the tug of war over a
 * famous pair of trousers, the mothership's gift shop, and the visitors' Christmas tree.
 */
const GREEN = 0x5dffb0, CYAN = 0x4de1ff, GOLD = 0xffd34d;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const _q = new THREE.Quaternion();
const Y = V(0, 1, 0), Z = V(0, 0, 1);

// --- Naughty-or-nice scanner ------------------------------------------------------
// Two beams slide left and right together, a fixed distance apart, so the clear way between
// them is always there and always the same width. Only race time decides where it is.
const SPREAD = 7.6; // from the middle of the gap to the middle of each beam
export const gapAt = (time) => Math.sin(time * 0.95) * 2.2;

export const scanner = (t) => [-1, 1].map((side) => ({
  type: 'laser', t, radius: 2.2, model: beamModel,
  at: (time) => ({ lat: gapAt(time) + side * SPREAD, y: 0 }),
  animate: (mesh, time) => { mesh.children[1].position.y = Math.sin(time * 5 + side) * 0.14; },
}));

let tagMap = null;
function beamModel() {
  const g = new THREE.Group();
  g.add(model((k) => [-2.5, 2.5].forEach((x) => {
    k.cyl(0.9, 0.55, 0.7, 0x2a3350, mat(x, 0, 0), { seg: 10 }).cyl(0.34, 0.34, 4.6, 0x8f9cc0, mat(x, 0.6, 0), { seg: 8 });
    k.ball(0.75, 0xff3355, mat(x, 5.4, 0), { glow: true, seg: 10, rows: 8 });
  })));
  g.add(model((k) => {
    for (const z of [-1.1, 1.1]) [0.9, 2.1, 3.3].forEach((y) => k.box(4.8, 0.32, 0.32, 0xff3355, mat(0, y, z), { glow: true, mid: true }));
    k.box(4.8, 0.05, 2.6, 0x8a1530, mat(0, 0.1, 0), { glow: true });
  }));
  const tag = board(5.4, 1.7, (c, w, h) => { c.fillStyle = '#ff3355'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; fitText(c, 'NAUGHTY', w / 2, h / 2 + 3, w - 16, 60); }, { px: 40 });
  tag.position.y = 7;
  g.add(tag);
  return g;
}

export function scannerSigns({ kit: k, m, u, on, point, glow, add, onUpdate }, t) {
  const lane = add(board(9.4, 17, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(93,255,176,0.75)'); g.addColorStop(1, 'rgba(93,255,176,0.12)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = '#eafff4';
    for (let i = 0; i < 3; i++) { const y = h * (0.08 + i * 0.3); c.beginPath(); c.moveTo(w * 0.2, y + h * 0.16); c.lineTo(w / 2, y); c.lineTo(w * 0.8, y + h * 0.16); c.lineTo(w * 0.8, y + h * 0.24); c.lineTo(w / 2, y + h * 0.08); c.lineTo(w * 0.2, y + h * 0.24); c.fill(); }
  }, { px: 20 }), on(t, 0, 0.14).multiply(mat(0, 0, 5, 0, -Math.PI / 2)));
  Object.assign(lane.material, { depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const nice = add(board(6.4, 2.1, (c, w, h) => { c.fillStyle = '#5dffb0'; c.fillRect(0, 0, w, h); c.fillStyle = '#0c3a2a'; fitText(c, 'NICE', w / 2, h / 2 + 3, w - 16, 74); }, { px: 40 }), on(t, 0, 8.4));
  const across = point(t, 1).sub(point(t, 0));
  const slide = [lane, nice].map((q) => [q, q.position.clone()]);
  onUpdate((_, __, ___, sim) => slide.forEach(([q, p]) => q.position.copy(p).addScaledVector(across, gapAt(sim))));
  const at = t - u(3);
  k.at(on(at), () => { [-14.6, 14.6].forEach((x) => k.box(1.6, 19, 1.6, 0x3a4460, mat(x, -1, 0)).ball(1.3, GREEN, mat(x, 18.6, 0), { glow: true, seg: 10, rows: 8 })); k.box(29, 5, 0.8, 0x3a4460, mat(0, 12.6, -0.6)); });
  add(board(28, 4.4, (c, w, h) => {
    c.fillStyle = '#0c1a2a'; c.fillRect(0, 0, w, h); c.fillStyle = '#5dffb0'; c.fillRect(0, 0, w, 7); c.fillRect(0, h - 7, w, 7);
    fitText(c, 'NAUGHTY OR NICE SCANNER', w / 2, h / 2 + 3, w - 40, 80, 'monospace');
  }, { px: 24 }), on(at, 0, 15.1));
  glow(point(at, 0, 15), GREEN, 34);
}

// --- The trousers ------------------------------------------------------------------
/** In 1979 something on the Law took a tug at somebody's trousers. The match is still going. */
export function trousers({ kit: k, m, u, upright, point, add, glow, onUpdate }, { h, sheep, alien }) {
  const t = m.circle + u(168);
  const p = point(t, -52);
  const y = h(p.x, p.z) + 3;
  // Square on to karts coming round the bend, not to the road beside it
  const from = point(m.circle + u(92));
  const at = mat(p.x, y, p.z, Math.atan2(from.x - p.x, from.z - p.z), 0, 0, 1.25);
  const CLOTH = 0xff6a4a, SEAM = 0xffd34d;
  const breeks = add(model((q) => {
    q.cyl(5.6, 5, 6, CLOTH, mat(0, 20, 0, 0, 0, 0, 1, 1, 0.62), { seg: 16, ao: 0 }).cyl(5.35, 5.35, 1.6, 0x6b3f1f, mat(0, 24.7, 0, 0, 0, 0, 1, 1, 0.66), { seg: 16, ao: 0 }).box(2, 1.9, 0.5, SEAM, mat(0, 24.5, 3.5), { ao: 0 });
    [-1, 1].forEach((s) => {
      const hip = V(s * 2.6, 21.5, 0), knee = V(s * 9.6, 14.6, 0), hem = V(s * 18, 8, 0);
      q.rod(hip, knee, 3.3, CLOTH, { seg: 12 }).ball(3.4, CLOTH, mat(knee.x, knee.y, 0), { ao: 0, seg: 12, rows: 8 }).rod(knee, hem, 3.1, CLOTH, { seg: 12 });
      q.rod(knee.clone().lerp(hem, 0.86), hem.clone().lerp(knee, -0.05), 3.5, 0xdfe8ff, { seg: 12 });
      q.box(3.4, 3.4, 0.5, s > 0 ? 0x4de1ff : 0xffd34d, mat(knee.x - s, knee.y + 0.6, 3.1, 0, 0, s * 0.3), { ao: 0 });
      q.rod(V(s * 21, 6.8, 0), V(s * 27, 5.4, 0), 0.4, 0xf3e6c8); // rope to each team
    });
    // A patch with a heart on, because somebody's gran got to them first
    q.box(4.4, 4, 0.4, 0xffffff, mat(0, 20.6, 3.4, 0, 0, 0.12), { ao: 0 }).ball(0.95, 0xff3355, mat(-0.7, 23, 3.6, 0, 0, 0, 1, 1, 0.4), { ao: 0, seg: 8, rows: 6 }).ball(0.95, 0xff3355, mat(0.7, 23.1, 3.6, 0, 0, 0, 1, 1, 0.4), { ao: 0, seg: 8, rows: 6 }).cone(1.45, 1.9, 0xff3355, mat(0, 22.8, 3.6, 0, Math.PI, 0, 1, 1, 0.3), { ao: 0, seg: 8 });
  }), at);
  const teams = [add(model((q) => {
    // The other lot: round, spiky, and very keen
    [[-27.5, 6, 0, 4.6], [-38, 7, -3, 5.4]].forEach(([x, yy, z, r]) => {
      q.ball(r, 0x9fb0d6, mat(x, yy, z), { ao: 0.3, seg: 16, rows: 11 });
      for (let i = 0; i < 14; i++) { const a = i * 2.4, b = Math.acos(1 - (2 * (i + 0.5)) / 14); const d = V(Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)); q.rod(V(x, yy, z).addScaledVector(d, r * 0.9), V(x, yy, z).addScaledVector(d, r * 1.5), 0.32, 0xdfe8ff, { seg: 5 }).ball(0.6, GOLD, new THREE.Matrix4().setPosition(V(x, yy, z).addScaledVector(d, r * 1.55)), { glow: true, seg: 6, rows: 4 }); }
      [-1, 1].forEach((s) => q.ball(0.85, 0xffffff, mat(x + s * 1.2 + 0.5, yy + 0.7, z + r * 0.9), { ao: 0, seg: 8, rows: 6 }).ball(0.42, 0x101018, mat(x + s * 1.2 + 0.8, yy + 0.7, z + r * 0.9 + 0.65), { ao: 0, seg: 6, rows: 4 }));
    });
  }), at), add(model((q) => [0, 1, 2].forEach((i) => q.at(mat(28.5 + i * 7.5, 0, (i % 2) * 3 - 1, -Math.PI / 2 + 0.45, -0.22, 0, 2.3), () => sheep(q, i !== 1)))), at)];
  const rest = breeks.position.clone(), quat = breeks.quaternion.clone();
  const along = V(1, 0, 0).applyQuaternion(quat);
  onUpdate((_, time) => {
    const heave = Math.sin(time * 1.1) * 3.4 + Math.sin(time * 6.3) * 0.7;
    breeks.position.copy(rest).addScaledVector(along, heave);
    breeks.quaternion.copy(quat).multiply(_q.setFromAxisAngle(Z, Math.sin(time * 6.3) * 0.035));
    teams.forEach((q, i) => { q.position.copy(rest).addScaledVector(along, heave); q.position.y += Math.abs(Math.sin(time * 6.3 + i * 1.57)) * 0.9; });
  });
  k.at(at, () => {
    k.cyl(50, 44, 9, 0xaebfe0, mat(0, -9.2, -2, 0, 0, 0, 1, 1, 0.34), { seg: 26 }); // trampled snow to stand on
    k.cyl(3.4, 3, 7, 0xffffff, mat(0, -0.4, -4), { seg: 14 }).at(mat(0, 6.6, -4, 0, 0, 0, 1.6), () => alien(k, 0)); // the referee
    k.box(0.5, 0.2, 9, 0xff3355, mat(0, 0.4, 2), { glow: true });
  });
  add(board(20, 5.6, (c, w, hh) => { c.fillStyle = '#1f3a8a'; c.fillRect(0, 0, w, hh); c.fillStyle = '#ffe45a'; c.fillRect(0, 0, w, 10); c.fillRect(0, hh - 10, w, 10); c.fillStyle = '#ffffff'; fitText(c, 'POLICE EVIDENCE, 1979', w / 2, hh * 0.32, w - 30, 60); fitText(c, 'DO NOT TUG', w / 2, hh * 0.7, w - 30, 80); }, { px: 28 }), at.clone().multiply(mat(0, 4, 5)));
  k.at(at, () => [-7, 7].forEach((x) => k.cyl(0.4, 0.4, 3, 0x9aa3b2, mat(x, -1, 4.6), { seg: 6 })));
  glow(V(p.x, y + 26, p.z), 0x8fb0ff, 90);
}

// --- Gift shop ---------------------------------------------------------------------
export function giftShop({ kit: k, m, u, on, point, add, glow, samples }, { alien, sheep }) {
  const stall = (t, s, i) => {
    const wall = samples[Math.floor(t * samples.length)].wallHW;
    k.at(on(t, s * (wall + 7), 0).multiply(mat(0, 0, 0, -s * 1.05)), () => {
      k.box(17, 4, 4, 0x3a4460, mat(0, 0, 2)).box(17.6, 0.6, 5, 0xeaf2ff, mat(0, 4, 2));
      k.box(17, 13, 1, 0x26365e, mat(0, 0, -5)).box(16, 0.5, 2.4, 0xeaf2ff, mat(0, 7.4, -3.8));
      [-8.4, 8.4].forEach((x) => k.cyl(0.35, 0.35, 13, 0xeaf2ff, mat(x, 0, 4), { seg: 6 }));
      for (let q = 0; q < 7; q++) k.box(2.55, 0.5, 9.6, q % 2 ? 0xfff6f0 : [0xd3222a, 0x22a06a][i % 2], mat(-7.6 + q * 2.55, 13, 0.4, 0, 0.18), { ao: 0 });
      k.at(mat(-2, 0, -1.4, 0, 0, 0, 1.45), () => alien(k, i));
      // The stock: toy saucers, toy sheep and snow globes with a wee kart person's tree in
      [-6, 4.6].forEach((x) => k.at(mat(x, 5.5, 2, 0, 0.3), () => k.ball(2, 0xd6e0f6, mat(0, 0, 0, 0, 0, 0, 1, 0.26, 1), { ao: 0.2, seg: 12, rows: 6 }).ball(0.9, CYAN, mat(0, 0.4, 0), { ao: 0, seg: 8, rows: 6 }).ring(1.6, 0.16, GREEN, mat(0, -0.1, 0, 0, Math.PI / 2), { glow: true, seg: 12, tubeSeg: 4 })));
      [-5.4, 0, 5.4].forEach((x, q) => k.at(mat(x, 7.9, -3.7, 0, 0, 0, 0.85), () => (q === 1 ? sheep(k, true) : k.cyl(1.4, 1.2, 1, 0x6b3f1f, null, { seg: 10 }).cone(1, 2.2, 0x22a06a, mat(0, 1, 0), { seg: 7 }).ring(1.9, 0.22, 0xcfeaff, mat(0, 2.2, 0), { glow: true, seg: 14, tubeSeg: 4 }))));
      k.box(4.6, 2.4, 0.2, GOLD, mat(3.6, 1, 4.15), { glow: true });
    });
    glow(point(t, s * (wall + 5), 8), GOLD, 30);
  };
  stall(m.shipTurn + u(128), -1, 1);
  stall(m.shipTurn + u(146), 1, 2);
  stall(m.shipTurn + u(158), -1, 0);
  add(board(33, 5.2, (c, w, h) => {
    c.fillStyle = '#0c1a2a'; c.fillRect(0, 0, w, h); c.strokeStyle = '#ffd34d'; c.lineWidth = 9; c.strokeRect(6, 6, w - 12, h - 12);
    c.fillStyle = '#ffd34d'; fitText(c, 'EXIT THROUGH THE GIFT SHOP', w / 2, h / 2 + 3, w - 50, 84);
  }, { px: 24 }), on(m.shipTurn + u(150), 0, 19));
}

// --- The visitors' tree --------------------------------------------------------------
/** Where it stands: outside the last bend, straight ahead of karts coming round. */
export const treeSpot = ({ m, u, point }) => point(m.lawTurn + u(98), -36);

export function visitorsTree(ctx, { h, alien, saucer }) {
  const { kit: k, m, u, point, add, glow, onUpdate } = ctx;
  const p = treeSpot(ctx);
  const y = h(p.x, p.z);
  const S = 1.4;
  k.at(mat(p.x, y - 1, p.z), () => {
    k.cyl(19, 17.4, 2.4, 0xc3d3f4, null, { seg: 24, ao: 0.1 });
    k.ring(17.8, 0.5, GREEN, mat(0, 2.4, 0, 0, Math.PI / 2), { glow: true, seg: 36, tubeSeg: 5 });
    k.at(mat(0, 2, 0, 0, 0, 0, S), () => {
      k.cyl(1.3, 1.1, 5, 0x5a3a28);
      for (let q = 0; q < 5; q++) k.cone(8.4 - q * 1.5, 6.6, 0x1f8a4a, mat(0, 3 + q * 4, 0, q), { seg: 10 });
      for (let i = 0; i < 44; i++) { const yy = 4 + i * 0.44, r = 7.6 - i * 0.165; k.rock(0.62, [0xff3355, 0xffd34d, CYAN, 0xff6ad5][i % 4], mat(Math.cos(i * 1.9) * r, yy, Math.sin(i * 1.9) * r), { glow: true, detail: 1 }); }
      // Tinsel: garlands of their own dropped hoops
      [[5, 7.1], [9, 5.7], [13, 4.2], [17, 2.8]].forEach(([yy, r], i) => k.ring(r, 0.2, i % 2 ? GOLD : CYAN, mat(0, yy, 0, 0, Math.PI / 2 + 0.16), { glow: true, seg: 26, tubeSeg: 4 }));
    });
  });
  glow(V(p.x, y + 26, p.z), 0xffd34d, 110);
  const tip = y + 1 + 26 * S;
  // One saucer is trying to get the star on straight
  const ship = add(model((q) => { saucer(q, 11); q.at(mat(0, 2, 0, 0, 0, 0, 1.3), () => alien(q, 1)); }), mat(p.x, tip + 15, p.z));
  const beam = add(lightCone(2, 6, 13, GREEN, 0.34), mat(p.x, tip + 13, p.z));
  const star = add(model((q) => { q.rock(3, 0xfff08a, null, { glow: true }); for (let i = 0; i < 5; i++) q.cone(1.5, 5, 0xffd34d, mat(Math.sin(i * 1.2566) * 2, Math.cos(i * 1.2566) * 2, 0, 0, 0, -i * 1.2566), { glow: true, seg: 5 }); }), mat(p.x, tip + 4, p.z));
  // and the rest of them have started a ceilidh
  const ring = new Kit(Infinity); ring.far = true;
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; ring.at(mat(Math.sin(a) * 15.6, 0, Math.cos(a) * 15.6, a, 0, 0, 1.35), () => alien(ring, i)); }
  const dance = add(ring.build(), mat(p.x, y + 1.2, p.z));
  onUpdate((_, time) => {
    const sway = Math.sin(time * 0.9) * 3.2;
    ship.position.set(p.x + sway, tip + 15 + Math.sin(time * 1.7), p.z + Math.cos(time * 0.7) * 2);
    ship.rotation.set(0, time * 0.9, Math.sin(time * 1.3) * 0.12);
    beam.position.set(ship.position.x, ship.position.y - 1.5, ship.position.z);
    star.position.set(p.x + sway * 0.8, tip + 4 + Math.sin(time * 2.1) * 1.5, ship.position.z);
    star.rotation.y = time * 1.6;
    // Four beats one way, four beats back, the way a ceilidh goes
    dance.rotation.y = Math.sin(time * 0.8) * 1.5;
    dance.position.y = y + 1.2 + Math.abs(Math.sin(time * 5.2)) * 1.3;
  });
}

/** Further round, a learner has found the only snowman on the Law. */
export const learnerSpot = ({ m, u, point }) => point(m.lawTurn + u(176), -32);

/** Ground the wood keeps off, as [centre, radius]: round each of them, and the line of sight from the road. */
export const clearings = (ctx) => {
  const { m, u, point } = ctx;
  return [[treeSpot(ctx), 30], [learnerSpot(ctx), 27], ...[30, 48, 66].map((d) => [point(m.lawTurn + u(d), -30), 19]), ...[132, 150].map((d) => [point(m.lawTurn + u(d), -28), 17])];
};

export function learner(ctx, { h, alien, saucer }) {
  const { kit: k, m, u, point, add, glow, onUpdate } = ctx;
  const p = learnerSpot(ctx);
  const y = h(p.x, p.z);
  const from = point(m.lawTurn + u(104));
  const at = mat(p.x, y, p.z, Math.atan2(from.x - p.x, from.z - p.z), 0, 0, 0.95);
  k.at(at, () => {
    k.ball(8, 0xeaf1ff, mat(3, 5, -2), { ao: 0.25 }).ball(5.6, 0xf4f8ff, mat(3, 15.5, -2), { ao: 0.2 });
    [-1, 1].forEach((s) => k.rod(V(3 + s * 5, 17, -2), V(3 + s * 13, 23, -1), 0.5, 0x5a3a28, { seg: 5 }));
    for (let i = 0; i < 3; i++) k.ball(0.75, 0x15151c, mat(3, 13 + i * 2.4, 3.2), { ao: 0, seg: 7, rows: 5 });
    // Where its head should be
    k.at(mat(1, 22.4, -1, 0.3, 0.32, 0.4), () => {
      saucer(k, 11);
      [-6.6, 6.6].forEach((x) => k.box(4.6, 4.6, 0.5, 0xffffff, mat(x, 1.6, 7.6, x * 0.03, -0.35), { ao: 0 }).box(1, 3.2, 0.2, 0xe0122f, mat(x - 0.9, 2.2, 7.98, x * 0.03, -0.35), { ao: 0 }).box(2.6, 0.9, 0.2, 0xe0122f, mat(x, 2.2, 8, x * 0.03, -0.35), { ao: 0 }));
    });
    // and where its head went
    k.ball(4, 0xf4f8ff, mat(-13, 3.4, 5, 0, 0, 0.5), { ao: 0.2 }).cone(0.8, 4.4, 0xff8a2a, mat(-13, 3.6, 8.4, 0, Math.PI / 2), { seg: 7 });
    [-1, 1].forEach((s) => k.ball(0.62, 0x15151c, mat(-13 + s * 1.5, 5, 8.2), { ao: 0, seg: 7, rows: 5 }));
  });
  const pilot = add(model((q) => alien(q, 2)), at.clone().multiply(mat(13, 0, 6, -0.3, 0, 0, 1.7)));
  const top = pilot.position.y;
  onUpdate((_, time) => { pilot.position.y = top + Math.abs(Math.sin(time * 6)) * 1.4; pilot.rotation.z = Math.sin(time * 6) * 0.16; });
  add(board(16, 6.5, (c, w, hh) => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, hh); c.fillStyle = '#15151c'; ['LEARNER', 'PLEASE BE PATIENT'].forEach((l, i) => fitText(c, l, w / 2, hh * (0.32 + i * 0.4), w - 30, i ? 60 : 84)); }, { px: 24 }), at.clone().multiply(mat(17, 14, 0)));
  k.at(at, () => k.cyl(0.45, 0.45, 12, 0x9aa3b2, mat(17, 0, -0.4), { seg: 6 }));
  glow(V(p.x, y + 20, p.z), CYAN, 60);
}
