import * as THREE from 'three';
import { Kit, mat, model, board, canvasTexture, fitText, lightCone, skyDome, rgb } from './kit.js';
import { makeRng, fbm2D, buildAuroraRibbons } from './parts.js';
import { shell, terrain } from './build.js';

/**
 * The Dechmont Incident: Livingston's most famous UFO sighting was on Dechmont Law in 1979.
 * Tonight they are back, and they have discovered Christmas. A dark forest road, a crop circle, a
 * tractor beam into the sky, a barrel-rolling light bridge, a lap of the mothership and a long fall home.
 */
const GREEN = 0x5dffb0, VIOLET = 0xb06cff, CYAN = 0x4de1ff;

const def = {
  id: 'dechmont',
  name: 'The Dechmont Incident',
  shortName: 'Dechmont',
  subtitle: 'They came to Dechmont Law in 1979. Tonight they are back, and they have found the Santa hats.',
  difficulty: '★★★',
  laps: 3,
  accent: '#5dffb0',
  roadHalfWidth: 10.2,
  rim: 0x59e6d8,
  fogColor: 0x12264a, fogNear: 200, fogFar: 1200,
  light: { sky: 0xb9d4ff, ground: 0x4f86a0, ambient: 1.45, sun: 0xcfe0ff, sunPower: 1.5 },
  sunPos: [120, 170, -90],
  air: { count: 320, color: 0xffffff, size: 0.75, fall: 6, sway: 1.8, opacity: 0.85 },
  gateColors: { post: 0x28324a, trim: 0xc7d6ee, on: 0x9dffd0, off: 0x2a5a4a },
};

// --- Floors ---------------------------------------------------------------------
const lambert = (map, o = {}) => new THREE.MeshLambertMaterial({ map, ...o });
const lit = (map, power = 0.75) => new THREE.MeshLambertMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: power });
function forestRoad() {
  return lambert(canvasTexture(256, 512, (c, w, h) => {
    c.fillStyle = '#46536f'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 1500; i++) { c.fillStyle = i % 3 ? 'rgba(20,28,48,0.3)' : 'rgba(210,226,255,0.2)'; c.fillRect((i * 97) % w, (i * 193) % h, 3, 5); }
    c.fillStyle = 'rgba(222,234,255,0.92)';
    for (let y = 0; y < h; y += 2) { const v = (y / h) * Math.PI * 2; const a = 13 + Math.sin(v * 3) * 4 + Math.sin(v * 7) * 2.5; c.fillRect(0, y, a, 2); c.fillRect(w - a, y, a, 2); const b = 4 + Math.sin(v * 2) * 1.6; c.fillRect(w / 2 - 46 - b, y, b, 2); c.fillRect(w / 2 + 46, y, b, 2); }
    c.fillStyle = 'rgba(255,255,255,0.75)'; for (let y = 0; y < h; y += 128) c.fillRect(w / 2 - 4, y + 18, 8, 62);
  }));
}
function cropRoad() {
  return lit(canvasTexture(256, 256, (c, w, h) => {
    c.fillStyle = '#1c4a4e'; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#5dffb0'; c.lineWidth = 7;
    c.beginPath(); c.arc(w / 2, h / 2, 74, 0, 7); c.stroke(); c.beginPath(); c.arc(w / 2, h / 2, 34, 0, 7); c.stroke();
    c.fillStyle = '#5dffb0'; [[0, -74], [74, 0], [0, 74], [-74, 0]].forEach(([x, y]) => { c.beginPath(); c.arc(w / 2 + x, h / 2 + y, 14, 0, 7); c.fill(); });
    c.fillRect(6, 0, 8, h); c.fillRect(w - 14, 0, 8, h);
  }), 0.6);
}
function lightBridge(a, b) {
  return () => {
    const mm = lit(canvasTexture(256, 256, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, a); g.addColorStop(0.5, b); g.addColorStop(1, a);
      c.fillStyle = '#0c1238'; c.fillRect(0, 0, w, h); c.globalAlpha = 0.55; c.fillStyle = g; c.fillRect(0, 0, w, h); c.globalAlpha = 1;
      c.strokeStyle = g; c.lineWidth = 7;
      for (let y = 0; y < 4; y++) for (let x = 0; x < 5; x++) {
        const cx = x * 58 + (y % 2) * 29, cy = y * 64 + 20;
        c.beginPath(); for (let i = 0; i < 7; i++) { const q = (i * Math.PI) / 3 + Math.PI / 6; c[i ? 'lineTo' : 'moveTo'](cx + Math.cos(q) * 30, cy + Math.sin(q) * 30); } c.stroke();
      }
      c.fillStyle = '#ffffff'; c.fillRect(0, 0, 8, h); c.fillRect(w - 8, 0, 8, h);
    }), 0.9);
    mm.side = THREE.DoubleSide;
    return mm;
  };
}
function deckPlates() {
  return lit(canvasTexture(256, 256, (c, w, h) => {
    c.fillStyle = '#5a6684'; c.fillRect(0, 0, w, h);
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
      c.fillStyle = (x + y) % 2 ? '#66739a' : '#4e5a78'; c.fillRect(x * 128 + 5, y * 128 + 5, 118, 118);
      c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(x * 128 + 5, y * 128 + 5, 118, 9);
      c.fillStyle = '#2a3350'; [[16, 16], [112, 16], [16, 112], [112, 112]].forEach(([a, b]) => c.fillRect(x * 128 + a - 3, y * 128 + b - 3, 7, 7));
    }
    c.fillStyle = '#5dffb0'; c.fillRect(20, 0, 9, h); c.fillRect(w - 29, 0, 9, h);
    c.beginPath(); c.moveTo(98, 150); c.lineTo(128, 112); c.lineTo(158, 150); c.lineTo(158, 170); c.lineTo(128, 132); c.lineTo(98, 170); c.fill();
  }), 0.5);
}

// --- Layout ------------------------------------------------------------------------
function layout({ m, u }) {
  const hull = [m.shipIn - u(8), m.drop + u(8)];
  const sheepHop = (t, ph) => ({
    type: 'sheep', t, radius: 1.7, model: () => model((k) => sheep(k, ph > 1)),
    at: (time) => ({ lat: Math.sin(time * 0.7 + ph) * 8, y: Math.abs(Math.sin(time * 5 + ph)) * 0.8 }),
    animate: (mesh, time) => mesh.rotateY(Math.cos(time * 0.7 + ph) > 0 ? Math.PI / 2 : -Math.PI / 2),
  });
  const scout = (t, ph, amp = 8) => ({
    type: 'scout', t, radius: 2.3, model: () => scoutShip(true),
    at: (time) => ({ lat: Math.sin(time * 0.8 + ph) * amp, y: 0 }),
    animate: (mesh, time) => { mesh.children[0].rotation.y = time * 2; mesh.children[0].position.y = 13 + Math.sin(time * 2.2 + ph) * 0.8; },
  });
  const laser = (t, side, ph) => [0, 1, 2].map((i) => ({
    type: 'laser', t, radius: 1.5, model: laserPost(i, side),
    at: (time) => ({ lat: side * (5.6 + i * 3.6), y: 0, active: (time * 0.42 + ph) % 1 < 0.45 }),
    animate: (mesh, time, st) => { mesh.children[1].visible = st.active || (time * 0.42 + ph) % 1 > 0.92; },
  }));
  return {
    shoulder: 5,
    widths: [
      { tStart: 0, tEnd: m.pines1, width: 12, fade: 0.012 },
      { tStart: m.circle, tEnd: m.beamIn, width: 13.5, fade: 0.014 },
      { tStart: m.tube, tEnd: m.shipIn - u(10), width: 9.4, fade: 0.008 },
      { tStart: m.ship - u(20), tEnd: m.shipTurn + u(20), width: 16, fade: 0.018 },
      { tStart: m.drop, tEnd: m.law, width: 10.5, fade: 0.01 },
    ],
    shoulders: [[m.beamIn, m.shipIn - u(8), 1.3], [...hull, 1.6], [m.drop, m.law - u(6), 1.3]],
    roadGaps: [{ tStart: m.beam + u(16), tEnd: m.tube - u(4), sideSafeMin: null, sideSafeMax: null }],
    splitZones: [{ tStart: m.ship - u(14), tEnd: m.shipTurn + u(14), gapHW: 3, fade: 0.018 }],
    tunnels: [hull],
    hull,
    surfaces: [
      { from: 0, to: m.circle - u(6), material: forestRoad, tile: 26 },
      { from: m.circle - u(6), to: m.beam + u(16), material: cropRoad, tile: 27 },
      { from: m.tube - u(4), to: hull[0], material: lightBridge('#4de1ff', '#b06cff'), tile: 19, scroll: 0.35 },
      { from: hull[0], to: hull[1], material: deckPlates, tile: 24 },
      { from: hull[1], to: m.law - u(4), material: lightBridge('#5dffb0', '#ffd34d'), tile: 19, scroll: 0.5 },
      { from: m.law - u(4), to: 1, material: forestRoad, tile: 26 },
    ],
    edge(t, k) {
      if (t > m.beam && t < hull[0]) return { kerb: k % 8 < 4 ? CYAN : VIOLET, kerbGlow: true, wall: { lo: 0.7, h: 1.2, thick: 0.4, color: k % 8 < 4 ? CYAN : VIOLET, glow: true }, deck: { depth: 0.8, color: 0x2a3a9a, under: 0x3d4fd0 } };
      if (t >= hull[0] && t <= hull[1]) return { kerb: 0x8f9cc0, wall: { h: 1.7, thick: 0.9, color: k % 6 < 1 ? 0xffd34d : 0x74809f, top: 0xaeb9d6 }, deck: { depth: 2.4, color: 0x3a4460 }, lip: GREEN };
      if (t > hull[1] && t < m.law - u(4)) return { kerb: k % 8 < 4 ? GREEN : 0xffd34d, kerbGlow: true, wall: { lo: 0.7, h: 1.2, thick: 0.4, color: k % 8 < 4 ? GREEN : 0xffd34d, glow: true }, deck: { depth: 0.8, color: 0x1f6a5a, under: 0x2f9a80 } };
      const post = k % 8 < 2;
      if (t > m.circle - u(6) && t < m.beam) return { kerb: GREEN, kerbGlow: true, verge: 0xaebfe0, wall: { h: 1.4, thick: 1.4, color: 0x8ea4cf, top: 0xe6efff }, deck: { depth: 3, color: 0x5a6a90 } };
      return { kerb: k % 6 < 3 ? 0xe6efff : 0xe0394a, verge: 0xb4c6ea, wall: { lo: post ? 0 : 0.7, h: 1.7, thick: 0.6, color: post ? 0x5a3a28 : 0x7a5236, top: 0xf2f7ff }, deck: { depth: 3, color: 0x5a6a90 } };
    },
    moods: [
      { from: m.pines1, to: m.field, fog: 0x0c1c38, near: 60, far: 620, ambient: 1.0, sun: 1.2 },
      { from: hull[0], to: hull[1], fog: 0x1a4a44, near: 80, far: 700, ambient: 1.55, sun: 0.7, sky: 0xc9ffe6 },
    ],
    cannons: [{ shout: '🛸 BEAMED UP!', t: m.beam + u(7), targetT: m.tube + u(8), duration: 2.3, peakHeight: 6, halfW: 16 }],
    pillars: [],
    boostPads: [
      { t: m.pines2 + u(80), lat: 5 }, { t: m.beamIn + u(14), lat: 0 }, { t: m.twist + u(20), lat: 0 }, { t: m.twist + u(150), lat: 0 },
      { t: m.ship + u(80), lat: -10 }, { t: m.drop + u(14), lat: -4 }, { t: m.drop + u(14), lat: 4 }, { t: m.coil + u(150), lat: 6 }, { t: m.home + u(20), lat: 0 },
    ],
    ramps: [
      { t: m.pines1 + u(10), lat: 5.5, launchVel: 14.5 },
      { t: m.ship + u(40), lat: 10.5, launchVel: 15 },
      { t: m.drop + u(48), lat: 0, launchVel: 18, halfW: 7 },
      { t: m.lawTurn + u(90), lat: 5, launchVel: 15 },
    ],
    boostRings: [{ t: m.ship + u(66), lat: 10.5, y: 3.6, radius: 4 }, { t: m.drop + u(78), lat: 0, y: 5, radius: 5.4 }],
    gates: [{ t: m.circle + u(60), lat: 6 }, { t: m.circle + u(145), lat: -5 }, { t: m.circle + u(230), lat: 6.5 }],
    itemBoxRows: [
      { t: u(80), lats: [-7.5, -2.5, 2.5, 7.5] },
      { t: m.field + u(30), lats: [-6, -2, 2, 6] },
      { t: m.twist + u(98), lats: [-5.5, { lat: 0, isDouble: true }, 5.5] },
      { t: m.shipTurn + u(40), lats: [-8, -3, 3, 8] },
      { t: m.coil + u(90), lats: [-6, -2, 2, 6] },
      { t: m.lawTurn + u(170), lats: [-6, { lat: -2, isDouble: true }, 2, 6] },
    ],
    noCoins: [],
    hazards: [
      sheepHop(m.pines1 + u(44), 0), sheepHop(m.pines2 + u(110), 2), sheepHop(m.lawTurn + u(130), 3.4),
      scout(m.circle + u(100), 0, 9), scout(m.circle + u(190), 2.4, 9), scout(m.lawTurn + u(210), 1),
      ...laser(m.shipTurn + u(66), -1, 0), ...laser(m.shipTurn + u(66), 1, 0.5),
    ],
  };
}

// --- Models ------------------------------------------------------------------------
function santaHat(k, s, y, z = 0) {
  k.at(mat(0, y, z, 0, -0.1, 0.12, s), () => k.ring(1, 0.3, 0xffffff, mat(0, 0, 0, 0, Math.PI / 2), { ao: 0, seg: 14 }).cone(0.95, 1.9, 0xd3222a, null, { ao: 0.1 }).ball(0.36, 0xffffff, mat(0, 2, 0), { ao: 0, seg: 8 }));
}
function sheep(k, hat) {
  [[-0.7, -0.9], [0.7, -0.9], [-0.7, 0.9], [0.7, 0.9]].forEach(([x, z]) => k.cyl(0.2, 0.2, 1.1, 0x20222e, mat(x, 0, z), { seg: 6 }));
  k.rock(1.55, 0xf2f5ff, mat(0, 2, 0, 0, 0, 0, 0.95, 0.85, 1.25), { detail: 1, ao: 0.3 });
  [[-0.8, 2.6, 0.7], [0.8, 2.6, 0.6], [0, 2.9, -0.6], [-0.9, 2, -0.9], [0.9, 2, -0.9]].forEach(([x, y, z]) => k.rock(0.85, 0xffffff, mat(x, y, z), { detail: 1, ao: 0.1 }));
  k.ball(0.72, 0x20222e, mat(0, 2.5, 2, 0, 0.2, 0, 0.85, 1.1, 1), { ao: 0 });
  [-1, 1].forEach((s) => k.ball(0.2, 0xffffff, mat(s * 0.36, 2.75, 2.6), { ao: 0, seg: 8 }).ball(0.1, 0x101018, mat(s * 0.36, 2.75, 2.78), { ao: 0, seg: 6 }).ball(0.3, 0x20222e, mat(s * 0.8, 2.75, 1.9, 0, 0, s * 0.5, 1.5, 0.6, 0.6), { ao: 0, seg: 8 }));
  if (hat) santaHat(k, 0.62, 3.2, 1.8);
}
function alien(k, i) {
  const skin = [0x6fe08a, 0x7fe0c8, 0xa6e06a][i % 3];
  [-0.45, 0.45].forEach((x) => k.cyl(0.26, 0.22, 1.2, skin, mat(x, 0, 0), { seg: 6 }));
  k.cyl(0.75, 0.5, 2, [0xd3222a, 0x3b4fd0, 0x137a4b][i % 3], mat(0, 1.1, 0)).cyl(0.8, 0.8, 0.3, 0x15151c, mat(0, 1.7, 0)).box(0.4, 0.4, 0.2, 0xffd34d, mat(0, 1.65, 0.75));
  k.ball(1.3, skin, mat(0, 4.1, 0, 0, 0, 0, 1.05, 1.1, 0.9), { ao: 0.2 });
  [-1, 1].forEach((s) => {
    k.ball(0.5, 0x0c0c18, mat(s * 0.52, 4.2, 0.92, 0, 0, s * -0.4, 0.75, 1.15, 0.5), { ao: 0 }).ball(0.13, 0xffffff, mat(s * 0.45, 4.5, 1.2), { glow: true, seg: 6 });
    k.cyl(0.18, 0.16, 1.9, skin, mat(s * 0.75, 2.7, 0, 0, 0, -s * 0.7), { seg: 6 }).ball(0.3, skin, mat(s * 2, 4.2, 0), { ao: 0, seg: 6 });
  });
  k.box(0.7, 0.12, 0.1, 0x0c0c18, mat(0, 3.4, 1.12), { ao: 0 });
  santaHat(k, 0.95, 5.1);
}
function saucer(k, r, body = 0xd6e0f6) {
  k.lathe([[0.01, -r * 0.16], [r * 0.45, -r * 0.15], [r * 0.95, -r * 0.03], [r, 0.01], [r * 0.95, r * 0.05], [r * 0.5, r * 0.18], [0.01, r * 0.2]], body, null, { seg: 36, ao: 0.25 });
  k.ring(r * 0.99, r * 0.035, 0x5a6684, mat(0, r * 0.01, 0, 0, Math.PI / 2), { ao: 0, seg: 40 });
  k.dome(r * 0.42, CYAN, mat(0, r * 0.17, 0), { glow: false, ao: 0.1 });
  for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; k.ball(r * 0.05, [GREEN, 0xffd34d, 0xff5a7a][i % 3], mat(Math.cos(a) * r * 0.82, -r * 0.075, Math.sin(a) * r * 0.82), { glow: true, seg: 8 }); }
}
function scoutShip(beam) {
  const g = new THREE.Group();
  const s = model((k) => { saucer(k, 5.2); k.at(mat(0, 0.6, 0, 0, 0, 0, 0.55), () => alien(k, 0)); });
  s.position.y = 13;
  g.add(s);
  if (beam) {
    const c = lightCone(1.8, 3.6, 13, GREEN, 0.42);
    c.position.y = 13;
    const pool = new THREE.Mesh(new THREE.RingGeometry(2.6, 3.6, 28).rotateX(-Math.PI / 2).translate(0, 0.16, 0), new THREE.MeshBasicMaterial({ color: GREEN, transparent: true, opacity: 0.85, depthWrite: false }));
    g.add(c, pool);
  }
  return g;
}
const laserPost = (i, side) => () => {
  const g = new THREE.Group();
  g.add(model((k) => { if (i === 2) k.box(1.4, 4.4, 1.6, 0x2a3350, mat(side * 2.9, 0, 0)).ball(0.6, 0xff3355, mat(side * 2.9, 4.8, 0), { glow: true }); else k.box(0.1, 0.05, 0.1, 0x2a3350); }));
  g.add(model((k) => [0.8, 2, 3.2].forEach((y) => k.box(4, 0.24, 0.24, 0xff3355, mat(0, y, 0), { glow: true, mid: true }))));
  return g;
};
/** What they have collected from West Lothian so far. */
const EXHIBITS = [
  (k) => { k.box(3.4, 8, 3.4, 0xd3222a); [0, Math.PI / 2, Math.PI, -Math.PI / 2].forEach((r) => k.at(mat(0, 0, 0, r), () => k.box(2.3, 5, 0.1, 0xcfeaff, mat(0, 1.4, 1.71), { glow: true }).box(2.8, 0.8, 0.1, 0xffffff, mat(0, 6.8, 1.72), { glow: true }))); k.dome(2.3, 0xd3222a, mat(0, 8, 0, 0, 0, 0, 1, 0.4, 1)); },
  (k) => { // Highland coo
    k.ball(2.6, 0xb8602a, mat(0, 3.6, 0, 0, 0, 0, 1, 0.95, 1.5)); [[-1.3, -2], [1.3, -2], [-1.3, 2], [1.3, 2]].forEach(([x, z]) => k.cyl(0.55, 0.5, 2.4, 0x8a4418, mat(x, 0, z)));
    k.ball(1.6, 0xb8602a, mat(0, 5.2, 4)); [-1, 1].forEach((s) => k.cyl(0.28, 0.1, 2.6, 0xf3e6c8, mat(s * 1.3, 6.2, 4, 0, 0, -s * 1.1), { seg: 7 }));
    for (let i = 0; i < 7; i++) k.cone(0.45, 2, 0xd97a34, mat(-1.2 + i * 0.4, 6.7, 5, 0, Math.PI - 0.3), { seg: 5 }); k.ball(0.8, 0xf0b89a, mat(0, 4.4, 5.3), { ao: 0 });
  },
  (k) => { k.cyl(0.35, 0.35, 5, 0x9aa3b2); k.cyl(3, 3, 0.3, 0x1f6fe0, mat(0, 7.4, 0, 0, Math.PI / 2), { mid: true, seg: 26, ao: 0 }); for (let i = 0; i < 3; i++) k.at(mat(0, 7.4, 0.25, 0, 0, (i * Math.PI * 2) / 3), () => k.ring(1.7, 0.28, 0xffffff, null, { arc: 1.5, ao: 0 }).cone(0.7, 1.3, 0xffffff, mat(1.7, -0.6, 0, 0, 0, Math.PI), { seg: 3, ao: 0 })); },
  (k) => { k.cyl(0.7, 0.7, 1.6, 0x5a3a28); [0, 1, 2].forEach((q) => k.cone(3.2 - q * 0.8, 3.6, 0x1f8a4a, mat(0, 1.4 + q * 2.2, 0), { seg: 9 })); for (let i = 0; i < 14; i++) k.ball(0.3, [0xff3355, 0xffd34d, 0x4de1ff][i % 3], mat(Math.cos(i * 2.4) * (2.9 - i * 0.17), 1.9 + i * 0.45, Math.sin(i * 2.4) * (2.9 - i * 0.17)), { glow: true, seg: 6 }); k.rock(0.7, 0xfff08a, mat(0, 9.6, 0), { glow: true }); },
  (k) => { k.box(4.2, 4.4, 8, 0xffffff, mat(0, 0.9, 0)).box(4.3, 1.3, 8.1, 0xff8bb0, mat(0, 0.9, 0)).box(0.1, 1.9, 3.6, 0x4a3050, mat(2.12, 3, 0.4)); [[-1.9, -2.6], [1.9, -2.6], [-1.9, 2.6], [1.9, 2.6]].forEach(([x, z]) => k.cyl(0.8, 0.8, 0.5, 0x20222e, mat(x, 0.8, z, 0, 0, Math.PI / 2), { mid: true })); k.cone(1.2, 2.6, 0xe0a860, mat(0, 8, 0, 0, Math.PI), { mid: true }).ball(1.3, 0xfff3dc, mat(0, 9.6, 0), { ao: 0 }).box(3.8, 1.8, 0.2, 0xcfeaff, mat(0, 3.2, 4.02)); },
  (k) => sheepPile(k),
];
function sheepPile(k) { [[-1.8, 0, 0], [1.8, 0, 0], [0, 3.6, 0]].forEach(([x, y, z], i) => k.at(mat(x, y, z, i), () => sheep(k, i === 2))); }

function pine(k, tone, lights) {
  k.cyl(0.9, 0.7, 5, 0x3a2a30, null, { seg: 5 });
  const green = [0x2f8a70, 0x3a9c78, 0x2a7a72][tone];
  for (let q = 0; q < 4; q++) {
    k.cone(6.4 - q * 1.3, 7, green, mat(0, 3 + q * 4.2, 0, q), { seg: 7, ao: 0.5 });
    k.cone(4.4 - q * 0.95, 3.6, 0xdbe7ff, mat(0, 6.5 + q * 4.2, 0, q + 0.4), { seg: 7, ao: 0.2 });
  }
  if (!lights) return;
  for (let i = 0; i < 22; i++) { const y = 3.6 + i * 0.68, r = 6 - i * 0.24; k.ball(0.42, [0xff3355, 0xffd34d, GREEN, 0xff6ad5, CYAN][i % 5], mat(Math.cos(i * 1.3) * r, y, Math.sin(i * 1.3) * r), { glow: true, seg: 6, rows: 4 }); }
  k.rock(1.3, 0xfff08a, mat(0, 20.6, 0), { glow: true });
}

// --- Dechmont Law ----------------------------------------------------------------------
function decorate(ctx) {
  const { kit: k, m, u, on, upright, point, add, glow, samples, onUpdate, onLap, track, spec, group } = ctx;
  const rng = makeRng(1979);
  let stage = 1;
  onLap((lap) => { stage = lap; });

  const sky = add(skyDome((c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h * 0.58);
    [[0, '#030818'], [0.45, '#0a1c44'], [0.8, '#1a4470'], [1, '#2f6f8a']].forEach(([p, q]) => g.addColorStop(p, q));
    c.fillStyle = g; c.fillRect(0, 0, w, h * 0.58); c.fillStyle = '#12264a'; c.fillRect(0, h * 0.58, w, h);
    for (let i = 0; i < 900; i++) { const s = i % 17 === 0 ? 3.4 : 1.6; c.fillStyle = `rgba(${i % 5 ? '235,242,255' : '255,232,190'},${0.35 + (i % 6) * 0.1})`; c.beginPath(); c.arc(rng() * w, rng() * h * 0.52, s, 0, 7); c.fill(); }
    const mx = w * 0.62, my = h * 0.2;
    const mg = c.createRadialGradient(mx, my, 20, mx, my, 210); mg.addColorStop(0, 'rgba(220,235,255,0.55)'); mg.addColorStop(1, 'rgba(220,235,255,0)'); c.fillStyle = mg; c.fillRect(0, 0, w, h);
    c.fillStyle = '#f4f7ff'; c.beginPath(); c.arc(mx, my, 48, 0, 7); c.fill(); c.fillStyle = 'rgba(170,190,225,0.6)'; [[-14, -10, 11], [16, 8, 14], [-8, 20, 8], [18, -20, 6]].forEach(([x, y, r]) => { c.beginPath(); c.arc(mx + x, my + y, r, 0, 7); c.fill(); });
  }));
  onUpdate((_, __, f) => { if (f) sky.position.set(f.x, 0, f.z); });
  const aurora = buildAuroraRibbons(0, 0, 720, 210);
  group.add(aurora.group);
  onUpdate(aurora.update);

  // Ground: the wooded slopes of the Law, and Livingston twinkling below
  const lawC = point(m.lawTurn + u(120), 78);
  const law = (x, z) => { const d = Math.hypot(x - lawC.x, z - lawC.z); const v = 1 - Math.min(1, Math.max(0, (d - 26) / 170)); return v * v * (3 - 2 * v) * 56; };
  const snow = rgb(0xc3d3f4), shade = rgb(0x7f98c8), dark = rgb(0x4a6494);
  const land = terrain(track, {
    size: 2100, seg: 150, clear: 6, fall: 54,
    ignore: (t) => t > m.beam && t < m.law - u(2),
    base: (x, z) => 4 + fbm2D(x * 0.007 + 3, z * 0.007 + 8, 3) * 16 + law(x, z) + Math.max(0, Math.hypot(x, z) - 780) * 0.2,
    color: (p, ny) => { const n = fbm2D(p.x * 0.03, p.z * 0.03, 2); return ny > 0.95 ? snow.clone().lerp(shade, n * 0.7) : shade.clone().lerp(dark, 1 - ny); },
  });
  add(land.mesh);
  const h = (x, z) => land.height(x, z) - 0.6;

  // Livingston: roundabouts, all the way to the horizon
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4 + 0.3, r = 430 + (i % 5) * 75;
    const cx = Math.cos(a) * r, cz = Math.sin(a) * r;
    for (let q = 0; q < 12; q++) { const b = (q / 12) * Math.PI * 2; glow(new THREE.Vector3(cx + Math.cos(b) * 26, land.height(cx, cz) + 7, cz + Math.sin(b) * 26), 0xffa640, 13); }
    for (let q = 0; q < 4; q++) for (let s = 1; s < 6; s++) { const b = q * Math.PI / 2 + a; const x = cx + Math.cos(b) * (26 + s * 16), z = cz + Math.sin(b) * (26 + s * 16); glow(new THREE.Vector3(x, land.height(x, z) + 7, z), s % 3 ? 0xffc070 : 0xe6f0ff, 9); }
    k.at(mat(cx, land.height(cx, cz) - 1, cz), () => k.cyl(15, 13, 3, 0x4d8a6a, null, { seg: 20 }).cone(5, 14, 0x24565a, mat(0, 3, 0)));
  }

  // The wood
  const near = samples.filter((s, i) => i % 6 === 0 && (s.t < m.beam + u(60) || s.t > m.coil + u(60)));
  const clear = (x, z, d) => near.every((s) => Math.hypot(s.pos.x - x, s.pos.z - z) > s.wallHW + d);
  let made = 0;
  for (let i = 0; i < 2600 && made < 620; i++) {
    const s = samples[Math.floor(rng() * samples.length)];
    if (s.t > m.beam && s.t < m.law) continue;
    const d = (rng() < 0.5 ? -1 : 1) * (22 + rng() * rng() * 120);
    const x = s.pos.x + s.flatRight.x * d, z = s.pos.z + s.flatRight.z * d;
    if (!clear(x, z, s.t < 0.03 || s.t > 0.96 ? 16 : 8)) continue;
    const inField = s.t > m.field && s.t < m.beam;
    if (inField && Math.abs(d) < 60) continue;
    const sc = 0.85 + rng() * 1.1;
    k.at(mat(x, h(x, z), z, rng() * 6, 0, 0, sc), () => pine(k, i % 3, made % 6 === 0 && Math.abs(d) < 60));
    if (made % 6 === 0 && Math.abs(d) < 60) glow(new THREE.Vector3(x, h(x, z) + 10 * sc, z), [0xff6ad5, GREEN, 0xffd34d][made % 3], 34);
    made++;
  }
  // Eyes in the trees
  for (let i = 0; i < 26; i++) { const t = m.pines1 + rng() * (m.field - m.pines1); const s = i % 2 ? 1 : -1; const p = point(t, s * (20 + rng() * 9), 2 + rng() * 5); [-0.5, 0.5].forEach((q) => k.ball(0.32, i % 3 ? 0xffe45a : GREEN, mat(p.x + q, p.y, p.z + q * 0.3), { glow: true, seg: 6 })); }

  // Start: a police cordon that nobody is taking seriously
  k.at(on(0), () => {
    [-20, 20].forEach((x) => {
      k.box(3, 21, 3, 0x2a3a6a, mat(x, -2, 0)).box(4.4, 3, 4.4, 0xf2f7ff, mat(x, 19, 0));
      for (let y = 0; y < 5; y++) for (let q = 0; q < 2; q++) k.box(1.5, 1.6, 0.1, (y + q) % 2 ? 0xffe45a : 0x1f4fd0, mat(x - 0.75 + q * 1.5, 2 + y * 1.6, 1.52), { ao: 0 });
    });
    k.box(42, 5.4, 1.8, 0x1f3a8a, mat(0, 14.8, 0));
    for (let i = 0; i < 26; i++) k.box(1.62, 0.8, 0.1, i % 2 ? 0xffe45a : 0x15151c, mat(-20.3 + i * 1.62, 14.2, 1), { ao: 0 });
  });
  add(board(38, 4.6, (c, w, hh) => { c.fillStyle = '#1f3a8a'; c.fillRect(0, 0, w, hh); c.fillStyle = '#ffffff'; fitText(c, 'POLICE · ROAD CLOSED · ALIENS', w / 2, hh / 2 + 3, w - 30, 86); }, { px: 26 }), on(0, 0, 17.8).multiply(mat(0, 0, 1)));
  const blues = [-20, 20].map((x) => add(new THREE.Mesh(new THREE.SphereGeometry(1.7, 14, 10), new THREE.MeshBasicMaterial()), on(0, x, 24)));
  onUpdate((_, time) => blues.forEach((b, i) => b.material.color.setHex((Math.floor(time * 5) + i) % 2 ? 0x3b7bff : 0x0a1a50)));
  [[0.985, 22], [0.012, -23]].forEach(([t, lat], i) => k.at(upright(t, lat, -0.2).multiply(mat(0, 0, 0, i ? 0.7 : -0.5, 0, 0, 1.15)), () => {
    k.box(5, 2.2, 10.4, 0xffffff, mat(0, 1, 0)).box(5.1, 0.9, 10.5, 0xffe45a, mat(0, 1.7, 0));
    for (let q = 0; q < 6; q++) k.box(5.2, 0.45, 0.85, q % 2 ? 0x1f4fd0 : 0xffe45a, mat(0, 1.75, -4.2 + q * 1.7));
    k.box(4.4, 1.9, 5.6, 0x26365e, mat(0, 3.2, -0.4)).box(4.5, 0.3, 5.6, 0xffffff, mat(0, 5.1, -0.4)).box(3.6, 0.8, 1, 0x3b7bff, mat(0, 5.4, 0), { glow: true });
    [[-2.4, -3.2], [2.4, -3.2], [-2.4, 3.2], [2.4, 3.2]].forEach(([x, z]) => k.cyl(1, 1, 0.7, 0x15151c, mat(x, 1, z, 0, 0, Math.PI / 2), { mid: true }));
  }));
  const crowd = [new Kit(), new Kit()];
  for (let i = 0; i < 44; i++) {
    const s = i % 2 ? 1 : -1, t = (0.972 + (i >> 1) * 0.0032) % 1;
    crowd[i % 4 < 2 ? 0 : 1].at(on(t, s * (19.5 + (i % 3) * 1.8), -0.2).multiply(mat(0, 0, 0, -s * Math.PI / 2, 0, 0, 1.05)), (c) => (i % 5 === 4 ? sheep(c, true) : alien(c, i)));
  }
  const fans = crowd.map((c) => add(c.build()));
  onUpdate((_, time) => fans.forEach((f, i) => { f.position.y = Math.abs(Math.sin(time * 5.4 + i * 1.6)) * 1.1; }));

  const sign = (t, lat, lines, bg) => {
    add(board(19, 9.5, (c, w, hh) => { c.fillStyle = bg; c.fillRect(0, 0, w, hh); c.strokeStyle = '#fff'; c.lineWidth = 9; c.strokeRect(9, 9, w - 18, hh - 18); c.fillStyle = '#fff'; lines.forEach((l, i) => fitText(c, l, w / 2, (hh * (i + 0.75)) / (lines.length + 0.5) + 6, w - 50, 92)); }, { px: 26 }), on(t, lat, 9.5));
    k.at(on(t, lat, 0), () => [-7, 7].forEach((x) => k.cyl(0.4, 0.4, 8, 0x9aa3b2, mat(x, -2, -0.3))));
  };
  sign(m.pines1 - u(18), -26, ['DECHMONT LAW', 'UFO TRAIL ↑'], '#6b3f1f');
  sign(m.beamIn - u(12), -25, ['LONG STAY', 'PARKING (∞)'], '#1f4fd0');
  sign(m.lawTurn + u(20), -25, ['HASTE YE BACK', 'EARTHLINGS'], '#137a4b');

  // Crop circle in the snowfield inside the long bend
  const cc = point(m.circle + u(150), 82);
  const cy = land.height(cc.x, cc.z);
  const crop = add(board(128, 128, (c, w) => {
    c.clearRect(0, 0, w, w); c.translate(w / 2, w / 2); c.strokeStyle = '#5dffb0'; c.fillStyle = '#5dffb0';
    [[0.46, 16], [0.36, 7], [0.2, 12]].forEach(([r, l]) => { c.lineWidth = l; c.beginPath(); c.arc(0, 0, w * r, 0, 7); c.stroke(); });
    for (let i = 0; i < 6; i++) { c.save(); c.rotate((i * Math.PI) / 3); c.fillRect(-5, -w * 0.36, 10, w * 0.36); c.beginPath(); c.arc(0, -w * 0.41, w * 0.05, 0, 7); c.fill(); for (let q = 0; q < 3; q++) { c.beginPath(); c.arc(w * (0.1 + q * 0.035), -w * 0.28, w * (0.022 - q * 0.005), 0, 7); c.fill(); } c.restore(); }
  }, { px: 7 }), mat(cc.x, cy + 3.4, cc.z, 0, -Math.PI / 2));
  crop.material.depthWrite = false;
  onUpdate((_, time) => { crop.rotation.z = time * 0.12; crop.material.opacity = 0.6 + Math.sin(time * 2.2) * 0.3; });
  // Sheep going up in the world
  const herd = [0, 1, 2, 3, 4].map((i) => ({ q: add(model((q) => sheep(q, i % 2))), a: i * 1.26, ph: i / 5 }));
  const lifter = add(scoutShip(false), mat(cc.x, cy + 46, cc.z, 0, 0, 0, 3.2));
  const lift = add(lightCone(7, 24, 86, GREEN, 0.26)); lift.position.set(cc.x, cy + 88, cc.z);
  onUpdate((_, time) => { lifter.rotation.y = time * 0.6; herd.forEach(({ q, a, ph }) => { const v = (time * 0.1 + ph) % 1; q.position.set(cc.x + Math.cos(a + time * 0.5) * (14 - v * 9), cy + 3 + v * 72, cc.z + Math.sin(a + time * 0.5) * (14 - v * 9)); q.rotation.set(time + a, time * 0.7, 0); q.scale.setScalar(1.7 * (1 - Math.max(0, v - 0.8) * 4)); }); });

  // Tractor beam: a bigger ship parks over the road and pulls you up
  const pad = point(m.beam + u(8));
  const tubeP = point(m.tube);
  const parent = add(model((q) => saucer(q, 44)), mat(tubeP.x + 0, tubeP.y + 46, tubeP.z));
  const beamDir = tubeP.clone().sub(pad);
  const beam = add(lightCone(17, 21, beamDir.length() + 26, GREEN, 0.3));
  beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), beamDir.clone().normalize());
  beam.position.copy(tubeP).addScaledVector(beamDir.clone().normalize(), 22);
  onUpdate((_, time) => { parent.rotation.y = time * 0.25; beam.material.uniforms.o.value = 0.26 + Math.sin(time * 9) * 0.05; });
  const hoops = [];
  const hoopGeo = new THREE.TorusGeometry(17, 0.5, 6, 36);
  const hoopMat = new THREE.MeshBasicMaterial({ color: 0xc8ffe6, transparent: true, opacity: 0.75 });
  for (let i = 0; i < 7; i++) { const q = add(new THREE.Mesh(hoopGeo, hoopMat)); q.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), beamDir.clone().normalize()); hoops.push(q); }
  onUpdate((_, time) => hoops.forEach((q, i) => { const v = (time * 0.4 + i / 7) % 1; q.position.copy(pad).addScaledVector(beamDir, v); q.scale.setScalar(1.12 - v * 0.2); }));
  for (let i = 0; i < 4; i++) k.at(on(m.beam + u(4), 0, 0.15 + i * 0.01), () => k.ring(5 + i * 3.4, 0.4, i % 2 ? CYAN : GREEN, mat(0, 0, 0, 0, Math.PI / 2, 0, 1, 1, 0.3), { glow: true, seg: 36 }));

  // The rolling light bridge, threaded through rings
  for (let i = 0; i < 17; i++) {
    const t = m.tube + (spec.hull[0] - m.tube) * ((i + 0.4) / 17);
    k.at(on(t, 0, 7), () => {
      k.ring(17.5, 0.5, [CYAN, VIOLET, 0xff6ad5][i % 3], null, { glow: true, seg: 40 });
      if (i % 2 === 0) [0, 1, 2].forEach((q) => { const a = q * 2.094 + i; k.rock(1.5, 0xffffff, mat(Math.cos(a) * 17.5, Math.sin(a) * 17.5, 0), { glow: true }); });
    });
  }

  // Mothership. From outside a hull the size of a village; inside, a trophy hall.
  const inside = samples.filter((s) => s.t > spec.hull[0] && s.t < spec.hull[1]);
  const box = new THREE.Box3(); inside.forEach((s) => box.expandByPoint(s.pos));
  const hc = box.getCenter(new THREE.Vector3());
  const R = Math.max(...inside.map((s) => Math.hypot(s.pos.x - hc.x, s.pos.z - hc.z))) + 46;
  const hullTop = new Kit();
  hullTop.at(mat(hc.x, 126, hc.z), () => {
    hullTop.lathe([[0.01, -34], [R * 0.4, -33], [R * 0.7, -26], [R * 0.97, -6], [R, 8], [R * 0.96, 20], [R * 0.7, 44], [R * 0.42, 56], [0.01, 60]], 0xb4c2e8, null, { seg: 64, ao: 0, tint: (x, y, z, b) => (Math.floor(((Math.atan2(z, x) + 4) * 64) / 6.283) % 4 === 0 ? rgb(0x8c9cd0) : b) });
    hullTop.dome(R * 0.34, 0x59c8e8, mat(0, 56, 0), { seg: 32, ao: 0.1 });
    for (let i = 0; i < 48; i++) { const a = (i / 48) * Math.PI * 2; hullTop.ball(4, [GREEN, 0xffd34d, 0xff5a7a, CYAN][i % 4], mat(Math.cos(a) * (R + 0.5), 7, Math.sin(a) * (R + 0.5)), { glow: true, seg: 8 }); hullTop.box(5, 5, 1, 0xfff0b8, mat(Math.cos(a) * R * 0.835, 31.5, Math.sin(a) * R * 0.835, Math.PI / 2 - a, -0.75), { glow: true }); }
    for (let r = 1; r < 5; r++) hullTop.ring(R * r * 0.13, 1.2, r % 2 ? GREEN : CYAN, mat(0, -34 + r * 0.2, 0, 0, Math.PI / 2), { glow: true, seg: 48 });
  });
  const outer = add(hullTop.build());
  // Cut doors in the hull where the road goes through, or its skin slices across the bridge
  const doors = samples.filter((s) => s.t > spec.hull[0] - u(90) && s.t < spec.hull[1] + u(60)).map((s) => s.pos);
  outer.updateMatrixWorld(true);
  const tri = new THREE.Triangle(), closest = new THREE.Vector3();
  outer.traverse((q) => {
    if (!q.isMesh) return;
    const pos = q.geometry.attributes.position, idx = q.geometry.index, keep = [];
    const n = idx ? idx.count : pos.count;
    for (let i = 0; i < n; i += 3) {
      const at = [0, 1, 2].map((j) => (idx ? idx.getX(i + j) : i + j));
      ['a', 'b', 'c'].forEach((c, j) => tri[c].fromBufferAttribute(pos, at[j]).applyMatrix4(q.matrixWorld));
      if (!doors.some((d) => tri.closestPointToPoint(d, closest).distanceToSquared(d) < 20 * 20)) keep.push(...at);
    }
    q.geometry.setIndex(keep);
  });
  // The hull only draws from outside, so the bridge flies straight in through it.
  const panel = [0x4e5f8c, 0x5d70a0, 0x445380].map(rgb), strip = rgb(0x8ff5cf), win = rgb(0x10305c);
  shell(k, samples, ...spec.hull, (t) => {
    const mid = Math.min(1, Math.max(0, (t - spec.hull[0]) / u(40))) * Math.min(1, Math.max(0, (spec.hull[1] - t) / u(40)));
    return { w: 21 + mid * 16, h: 23 + mid * 11, floor: 3 };
  }, (i, j) => (i % 5 === 4 ? panel[2] : j === 3 || j === 12 ? win : panel[(i + j) % 2]), { seg: 16, step: 4 });
  const ribKit = new Kit();
  for (let t = spec.hull[0] + u(6); t < spec.hull[1]; t += u(19)) {
    const mid = Math.min(1, (t - spec.hull[0]) / u(40)) * Math.min(1, (spec.hull[1] - t) / u(40));
    ribKit.at(on(t, 0, -1), () => ribKit.geo(new THREE.TorusGeometry(1, 0.026, 6, 30, Math.PI).scale(20.4 + mid * 16, 23.4 + mid * 11, 26), 0xffffff, null, { glow: true }));
  }
  const ribs = add(ribKit.build());
  const ribMat = ribs.children[0].material;
  onUpdate((_, time) => { if (stage >= 3) ribMat.color.setRGB(1, 0.12 + 0.12 * Math.sin(time * 9), 0.25); else ribMat.color.setHex(strip.getHex()); });
  for (const [t0, t1] of [[m.shipIn + u(30), m.shipTurn + u(120)]]) for (let i = 0, t = t0; t < t1; i++, t += u(23)) {
    const s = i % 2 ? 1 : -1;
    const lat = s * (samples[Math.floor(t * 900)].wallHW + 7.5);
    k.at(on(t, lat, 0).multiply(mat(0, 0, 0, -s * 0.9)), () => {
      if (i % 3 === 2) { // cheering gallery
        k.box(20, 3, 8, 0x3a4460);
        [-7, -3.5, 0, 3.5, 7].forEach((x, q) => k.at(mat(x, 3, (q % 2) * 1.5, 0, 0, 0, 1.3), () => alien(k, q + i)));
        return;
      }
      k.cyl(6.4, 6, 1.6, 0x3a4460, null, { seg: 20 }).ring(5.7, 0.35, GREEN, mat(0, 1.7, 0, 0, Math.PI / 2), { glow: true }).cyl(6, 6.4, 2, 0x3a4460, mat(0, 14.4, 0), { seg: 20 });
      k.at(mat(0, 2.6, 0, i, 0.06, 0.08), () => EXHIBITS[i % EXHIBITS.length](k));
    });
    if (i % 3 !== 2) { const jar = add(new THREE.Mesh(new THREE.CylinderGeometry(5.8, 5.8, 12.8, 20, 1, true).translate(0, 8, 0), new THREE.MeshBasicMaterial({ color: 0x9dffd0, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide })), on(t, lat, 0)); jar.renderOrder = 2; glow(point(t, lat, 3), GREEN, 26); }
  }
  // Reactor between the two lanes, wrapped like a present because they are trying
  const rt = (m.ship + m.shipTurn) / 2;
  k.at(on(rt), () => { k.cyl(3, 3.6, 5, 0x3a4460, mat(0, -4, 0)).cyl(3.4, 3.4, 11, 0xd3222a, mat(0, 1, 0), { seg: 16 }).box(1.4, 11.2, 7, 0xffd34d, mat(0, 1, 0)).box(7, 11.2, 1.4, 0xffd34d, mat(0, 1, 0)); [-1, 1].forEach((s) => k.ring(2, 0.6, 0xffd34d, mat(s * 1.8, 13.6, 0, 0, 0, s * 0.6))); });
  glow(point(rt, 0, 14), 0xffd34d, 50);
  add(board(30, 7, (c, w, hh) => { c.fillStyle = '#0c1a2a'; c.fillRect(0, 0, w, hh); c.fillStyle = '#5dffb0'; fitText(c, 'WELCOME, KART PEOPLE', w / 2, hh / 2 + 3, w - 40, 110, 'monospace'); }, { px: 24 }), on(m.shipIn + u(22), 0, 20));

  // The way down
  for (let i = 0; i < 20; i++) {
    const t = m.drop + u(20) + (m.law - m.drop - u(40)) * (i / 20);
    k.at(on(t, 0, 6), () => k.ring(18, 0.42, i % 2 ? GREEN : 0xffd34d, null, { glow: true, seg: 6, tubeSeg: 5 }));
  }

  // Top of the Law: trig point, a tree they decorated themselves, and a parked saucer
  const ty = land.height(lawC.x, lawC.z);
  k.at(mat(lawC.x, ty - 1, lawC.z), () => {
    k.cyl(17, 13, 5, 0x8ea4cf, null, { seg: 9 });
    k.at(mat(0, 4, 0, 0, 0, 0, 2.6), () => { k.cyl(1.3, 1.1, 5, 0x5a3a28); for (let q = 0; q < 5; q++) k.cone(8.4 - q * 1.5, 6.6, 0x1f8a4a, mat(0, 3 + q * 4, 0, q), { seg: 10 }); for (let i = 0; i < 44; i++) { const y = 4 + i * 0.44, r = 7.6 - i * 0.165; k.ball(0.55, [0xff3355, 0xffd34d, CYAN, 0xff6ad5][i % 4], mat(Math.cos(i * 1.9) * r, y, Math.sin(i * 1.9) * r), { glow: true, seg: 7 }); } });
    k.at(mat(0, 75, 0, 0, 0, 0, 1.6), () => saucer(k, 6));
  });
  glow(new THREE.Vector3(lawC.x, ty + 40, lawC.z), 0xffd34d, 170);
  // Patrol lights overhead
  const wing = [0, 1, 2].map((i) => ({ q: add(scoutShip(false), mat(0, 0, 0, 0, 0, 0, 2.4)), i }));
  onUpdate((_, time) => wing.forEach(({ q, i }) => { const a = time * 0.16 * (stage >= 3 ? 2.4 : 1) + i * 2.1; q.position.set(Math.cos(a) * 230, 96 + i * 26 + Math.sin(time + i) * 6, Math.sin(a * 1.3) * 330); q.rotation.set(Math.sin(a) * 0.3, time, Math.cos(a) * 0.3); }));
  outer.name = 'mothership';
}

export default { def, layout, decorate };
