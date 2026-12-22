import * as THREE from 'three';
import { Kit, mat, model, board, canvasTexture, fitText, skyDome, rgb } from './kit.js';
import { makeRng, fbm2D } from './parts.js';
import { shell, terrain } from './build.js';
import { cartFront, gripAt, hairdo, handOnTheWall, hillClimb, sprouts, teaBreak } from './bingprops.js';

/**
 * The Five Sisters: West Calder's shale bings turn out to be five enormous women who have been
 * asleep since the oil works shut. You drive up one, get swallowed by the next, ride the mine
 * inside her and are sneezed out of the third. Each lap they wake up a bit more.
 */
const LAVA = 0xff6a1a;
const SHALE = [0xc4552f, 0xb04526, 0xd06a3c, 0x9c3a24];

const def = {
  id: 'sisters',
  name: 'The Five Sisters',
  shortName: 'Five Sisters',
  subtitle: 'The West Calder bings have faces. They have been asleep for years. Try not to wake them.',
  difficulty: '★★☆',
  laps: 3,
  accent: '#ff7a1a',
  roadHalfWidth: 10.4,
  rim: 0xffa45c,
  fogColor: 0xf08a5c, fogNear: 260, fogFar: 1150,
  light: { sky: 0xffd9c2, ground: 0x7a3b52, ambient: 1.05, sun: 0xffc27a, sunPower: 2.3 },
  sunPos: [-160, 90, 60],
  air: { count: 150, color: 0xffb070, size: 0.5, fall: -3, sway: 2.4, opacity: 0.9 },
  gateColors: { post: 0x3a2a26, trim: 0xd9a441, on: 0xfff08a, off: 0x6b3a1c },
};

// --- Floors ----------------------------------------------------------------------
const lambert = (map, extra = {}) => new THREE.MeshLambertMaterial({ map, ...extra });
const speckle = (c, w, h, n, tones) => {
  for (let i = 0; i < n; i++) { c.fillStyle = tones[i % tones.length]; c.fillRect((i * 97 + (i % 13) * 31) % w, (i * 193 + (i % 7) * 57) % h, 3 + (i % 4) * 2, 3 + (i % 3) * 2); }
};
function shaleRoad() {
  return lambert(canvasTexture(256, 512, (c, w, h) => {
    // Cool against the red hills, so the way ahead is never in doubt
    c.fillStyle = '#8c86ab'; c.fillRect(0, 0, w, h);
    speckle(c, w, h, 1500, ['rgba(40,28,66,0.3)', 'rgba(190,150,170,0.26)', 'rgba(222,214,255,0.14)']);
    c.fillStyle = 'rgba(40,28,66,0.3)'; c.fillRect(54, 0, 26, h); c.fillRect(w - 80, 0, 26, h);
    c.fillStyle = 'rgba(255,240,232,0.85)'; c.fillRect(0, 0, 9, h); c.fillRect(w - 9, 0, 9, h);
    for (let y = 0; y < h; y += 128) c.fillRect(w / 2 - 4, y + 18, 8, 58);
  }));
}
function tongue() {
  return lambert(canvasTexture(256, 256, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, '#c2385a'); g.addColorStop(0.46, '#f2708c'); g.addColorStop(0.5, '#a82a4c'); g.addColorStop(0.54, '#f2708c'); g.addColorStop(1, '#c2385a');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { c.fillStyle = 'rgba(255,190,205,0.4)'; c.beginPath(); c.arc((i * 71) % w, (i * 113) % h, 3, 0, 7); c.fill(); }
  }));
}
function planks(rails) {
  return () => lambert(canvasTexture(256, 256, (c, w, h) => {
    for (let i = 0; i < 8; i++) {
      c.fillStyle = ['#8a5a36', '#7a4c2c', '#96653f', '#805230'][i % 4]; c.fillRect(0, i * 32, w, 31);
      c.fillStyle = 'rgba(30,14,6,0.8)'; c.fillRect(0, i * 32 + 29, w, 3); c.fillRect(20, i * 32 + 13, 5, 5); c.fillRect(w - 25, i * 32 + 13, 5, 5);
    }
    if (rails) [70, 100, 156, 186].forEach((x) => { c.fillStyle = '#3a3f4a'; c.fillRect(x - 4, 0, 8, h); c.fillStyle = '#cfd6e2'; c.fillRect(x - 1, 0, 3, h); });
  }));
}
const lavaTexture = () => canvasTexture(256, 256, (c, w, h) => {
  c.fillStyle = '#ff7a18'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 60; i++) {
    c.fillStyle = ['rgba(255,214,90,0.7)', 'rgba(190,34,6,0.55)', 'rgba(90,10,6,0.5)'][i % 3];
    c.beginPath(); c.ellipse((i * 83) % w, (i * 137) % h, 10 + (i % 5) * 7, 6 + (i % 4) * 5, i, 0, 7); c.fill();
  }
});

// --- Layout ------------------------------------------------------------------------
function layout({ m, u }) {
  const mid = (a, b, k = 0.5) => a + (b - a) * k;
  const under = [m.mouth - u(6), m.erupt + u(70)];
  const jet = (t, lat, ph) => ({
    type: 'jet', t, radius: 2.5, model: flameJet,
    at: (time) => { const p = (time * 0.5 + ph) % 1; return { lat, y: -0.2, active: p > 0.5, heat: p > 0.5 ? Math.sin((p - 0.5) * 2 * Math.PI) : 0, warn: p > 0.28 && p <= 0.5 }; },
    animate: (mesh, time, st) => {
      const s = Math.max(st.warn ? 0.1 + Math.random() * 0.05 : 0.02, st.heat || 0);
      mesh.children.forEach((c) => c.scale.set(0.5 + s * 0.6, s * (1 + Math.sin(time * 31) * 0.07), 0.5 + s * 0.6));
    },
  });
  const boulder = (t, ph, r) => ({
    type: 'boulder', t, radius: r, model: () => model((k) => k.rock(r, 0x2b2430, null, { detail: 1, ao: 0.3, tint: (x, y, z, b) => (fbm2D(x * 0.9 + 5, z * 0.9 + y, 2) > 0.6 ? rgb(0xffa02e) : b) })),
    at: (time) => ({ lat: Math.sin(time * 0.85 + ph) * 9, y: r + Math.abs(Math.sin(time * 3.4 + ph)) * 0.7 }),
    animate: (mesh, time) => mesh.rotateZ((-Math.sin(time * 0.85 + ph) * 9) / r),
  });
  const cart = (lat, ph) => ({
    type: 'cart', t: m.cavern, radius: 2.3, model: mineCart,
    at: (time) => {
      const p = ((time + ph) % 7.5) / 5;
      return { t: m.cavernTurn - u(6) - p * u(150), lat, y: 0, active: p < 1, hidden: p >= 1 };
    },
    animate: (mesh, time) => mesh.rotateZ(Math.sin(time * 23) * 0.03),
  });
  return {
    shoulder: 5,
    widths: [
      { tStart: 0, tEnd: m.s1, width: 12, fade: 0.012 },
      { tStart: m.mouth - u(6), tEnd: m.throat, width: 12, fade: 0.01 },
      { tStart: m.cavern, tEnd: m.vent, width: 13, fade: 0.012 },
      { tStart: m.trestle, tEnd: m.ridge, width: 9.6, fade: 0.012 },
    ],
    shoulders: [[m.mouth - u(8), m.crown, 1.6], [m.trestle - u(8), m.ridge, 1.4], [m.climb, m.leap, 3.4]],
    roadGaps: [
      { tStart: m.leap + u(14), tEnd: m.mouth - u(4), sideSafeMin: null, sideSafeMax: null },
      { tStart: m.erupt + u(14), tEnd: m.crown - u(4), sideSafeMin: null, sideSafeMax: null },
    ],
    abyssZones: [{ tStart: m.cavernTurn + u(16), tEnd: m.vent - u(12), side: -1 }, { tStart: m.climb2 + u(10), tEnd: m.summit, side: 1 }],
    tunnels: [under],
    under,
    surfaces: [
      { from: 0, to: m.leap + u(14), material: shaleRoad, tile: 24 },
      { from: m.mouth - u(4), to: m.throat + u(20), material: tongue, tile: 20 },
      { from: m.throat + u(20), to: m.erupt + u(14), material: planks(true), tile: 13 },
      { from: m.crown - u(4), to: m.trestle, material: shaleRoad, tile: 24 },
      { from: m.trestle, to: m.ridge, material: planks(false), tile: 13 },
      { from: m.ridge, to: 1, material: shaleRoad, tile: 24 },
    ],
    edge(t, k) {
      const snowWall = { kerb: k % 6 < 3 ? 0xfff1e8 : 0xe0522a, verge: 0xe9c3b8, wall: { h: 1.9, thick: 1.6, color: k % 9 < 2 ? 0x7a4438 : 0x93564a, top: 0xfff4ee }, deck: { depth: 3, color: 0x7a3524 } };
      if (t > m.mouth - u(8) && t < m.throat + u(20)) return { kerb: 0xa82a4c, wall: { h: 1.6, thick: 1.4, color: 0xfff3dc }, deck: { depth: 4, color: 0x7a1c30 } };
      if (t > m.throat && t < m.crown - u(6)) return { kerb: 0x4a2c1a, verge: 0x3a2116, wall: { lo: 0.9, h: 1.5, thick: 0.4, color: 0xa8744a }, deck: { depth: 1.6, color: 0x5a361e } };
      if (t > m.trestle && t < m.ridge) return { kerb: 0x6b4428, wall: { lo: 0.8, h: 1.5, thick: 0.5, color: 0xa8744a, top: 0xfff4ee }, deck: { depth: 1.8, color: 0x6b4428 } };
      return snowWall;
    },
    moods: [
      { from: m.mouth, to: m.throat, fog: 0x4a1018, near: 50, far: 460, ambient: 1.6, sun: 0.5, sky: 0xffb09a },
      { from: m.throat, to: m.erupt + u(60), fog: 0x35100c, near: 90, far: 560, ambient: 2.1, sun: 0.7, sky: 0xffa070 },
    ],
    cannons: [
      { shout: '👄 DOWN THE HATCH!', t: m.leap + u(6), targetT: m.mouth + u(8), duration: 1.75, peakHeight: 20, halfW: 16 },
      { shout: '🌋 AAA-CHOO!', t: m.erupt + u(6), targetT: m.crown + u(8), duration: 1.8, peakHeight: 16, halfW: 17 },
    ],
    pillars: [{ t: mid(m.cavern, m.cavernTurn, 0.28), lat: 0, radius: 3.2 }],
    boostPads: [
      { t: m.summit + u(6), lat: -4 }, { t: m.summit + u(6), lat: 4 }, { t: m.throat + u(60), lat: 5 },
      { t: m.vent + u(20), lat: 0 }, { t: m.hair + u(70), lat: -6 }, { t: m.approach + u(20), lat: 0 }, { t: m.home + u(10), lat: 0 },
    ],
    ramps: [
      { t: m.v2 - u(4), lat: 0, launchVel: 15.5, halfW: 4.4 },
      { t: m.trestle + u(60), lat: 0, launchVel: 17, halfW: 6 },
      { t: m.climb + u(110), lat: -6, launchVel: 14 },
    ],
    gates: [{ t: m.s2 + u(20), lat: -4 }, { t: m.s2 + u(66), lat: 4.5 }, { t: m.s2 + u(112), lat: 5 }],
    itemBoxRows: [
      { t: u(86), lats: [-7.5, -2.5, 2.5, 7.5] },
      { t: m.v1 + u(50), lats: [-6, -2, 2, 6] },
      { t: m.climb2 + u(20), lats: [-6.5, { lat: -2, isDouble: true }, 3] },
      { t: m.cavernTurn + u(12), lats: [{ lat: -8.5, isDouble: true }, -2, 3, 8] },
      { t: m.hair + u(30), lats: [-6, -2, 2, 6] },
      { t: m.ridge + u(50), lats: [-6, -2, 2, 6] },
    ],
    hazards: [
      boulder(m.s2 + u(40), 0, 2.4), boulder(m.s3 + u(30), 2, 2.8), boulder(m.v3 + u(4), 4, 2.6),
      cart(-4.6, 0), cart(4.6, 3.8),
      jet(m.hair + u(56), 5.5, 0), jet(m.hair + u(84), -5, 0.5), jet(m.climb2 + u(70), -5, 0.25),
    ],
  };
}

// --- Models ---------------------------------------------------------------------------
function flameJet() {
  const g = model((k) => {
    k.cone(2.3, 13, 0xff5a10, null, { glow: true, seg: 9 }).cone(1.6, 9.5, 0xffb020, mat(0, 0, 0.7), { glow: true, seg: 9 }).cone(0.9, 6, 0xfff3b0, mat(0, 0, 1.3), { glow: true, seg: 9 });
  });
  return g;
}
function mineCart() {
  return model((k) => {
    k.at(mat(0, 0.9, 0), () => k.geo(new THREE.CylinderGeometry(2.9, 2.1, 2.8, 4, 1).rotateY(Math.PI / 4).translate(0, 1.6, 0), 0x6b7280, null, { ao: 0.4 }));
    k.box(4.5, 0.4, 4.5, 0x9aa3b2, mat(0, 3.6, 0));
    [-1.4, 1.4].forEach((x) => [-1.3, 1.3].forEach((z) => k.cyl(0.75, 0.75, 0.4, 0x2b2f3a, mat(x, 0.75, z, Math.PI / 2, Math.PI / 2), { mid: true })));
    for (let i = 0; i < 7; i++) k.rock(0.95, i % 3 ? 0x3a2a26 : LAVA, mat(Math.cos(i * 2.4) * 1.1, 4.1 + (i % 3) * 0.35, Math.sin(i * 2.4) * 1.1, i), { glow: i % 3 === 0 });
    cartFront(k);
  });
}
function miner(k, coat) {
  [-0.55, 0.55].forEach((x) => k.cyl(0.5, 0.45, 2.2, 0x2b2f3a, mat(x, 0, 0)));
  k.cyl(1.25, 1.05, 2.8, coat, mat(0, 2, 0)).ball(1, 0xfbd3b6, mat(0, 5.7, 0), { ao: 0.1 }).dome(1.25, 0xffc91f, mat(0, 5.9, 0), k.far ? { seg: 8, rows: 3 } : {}).cyl(1.6, 1.6, 0.18, 0xffc91f, mat(0, 5.85, 0)).ball(0.32, 0xffffff, mat(0, 6.4, 1.15), { glow: true, seg: 8 });
  [-1, 1].forEach((s) => k.cyl(0.36, 0.36, 2.6, coat, mat(s * 1.3, 4.4, 0, 0, 0, -s * 2.6 + (s > 0 ? 0 : 0)), { mid: false }));
}
function cottage(k, i) {
  const c = [0xd9b48f, 0xc79a78, 0xb98a72][i % 3];
  k.box(20, 9, 13, c).box(20.4, 1, 13.4, 0x7a5548);
  const roof = new THREE.Shape([new THREE.Vector2(-8, 0), new THREE.Vector2(8, 0), new THREE.Vector2(0, 7)]);
  k.at(mat(0, 9, 0, Math.PI / 2), () => k.geo(new THREE.ExtrudeGeometry(roof, { depth: 22, bevelEnabled: false }).translate(0, 0, -11), 0xfff4ee, null, { ao: 0.25 }));
  k.box(2.6, 7, 2.6, 0x8a5548, mat(7, 12, 0)).box(3, 0.7, 3, 0xfff4ee, mat(7, 19, 0));
  k.box(3, 6, 0.5, [0xd3222a, 0x137a4b, 0x1f4f9e][i % 3], mat(0, 0, 6.5)).ring(0.9, 0.3, 0x22a84a, mat(0, 4.4, 6.9), { ao: 0, seg: 12 });
  [-6, 6].forEach((x) => k.box(3.6, 3.4, 0.4, 0xffd67a, mat(x, 3.4, 6.5), { glow: true }).box(4.4, 0.6, 0.9, 0xfff4ee, mat(x, 2.9, 6.6)));
}
/** One sister's eye: lid, eyeball and a pupil that follows you. */
function eye(r, iris) {
  const g = new THREE.Group();
  const ball = model((k) => k.ball(r, 0xfff3dc, null, { seg: 22, rows: 16, ao: 0 }), { emissive: 0x4a3a30 });
  const pupil = model((k) => k.ball(r * 0.52, iris, mat(0, 0, r * 0.62, 0, 0, 0, 1, 1, 0.8), { ao: 0 }).ball(r * 0.3, 0x140808, mat(0, 0, r * 0.88), { ao: 0 }).ball(r * 0.1, 0xffffff, mat(r * 0.16, r * 0.2, r * 1.1), { glow: true, seg: 8 }));
  const lid = model((k) => k.dome(r * 1.13, 0xa8482c, null, { seg: 22, rows: 12, ao: 0 }), { side: THREE.DoubleSide });
  g.add(ball, pupil, lid);
  g.userData = { pupil, lid };
  return g;
}

// --- The bings -----------------------------------------------------------------------------
function decorate(ctx) {
  const { kit: k, m, u, on, upright, point, add, glow, samples, onUpdate, onLap, track, spec } = ctx;
  const rng = makeRng(1866);

  add(skyDome((c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h * 0.56);
    [[0, '#2a1450'], [0.35, '#7a2a72'], [0.62, '#e2566a'], [0.85, '#ff9a4f'], [1, '#ffd58a']].forEach(([p, q]) => g.addColorStop(p, q));
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 140; i++) { c.fillStyle = `rgba(255,240,220,${0.2 + (i % 5) * 0.14})`; c.fillRect((i * 379) % w, (i * 83) % (h * 0.24), 2.4, 2.4); }
    const sg = c.createRadialGradient(w * 0.3, h * 0.47, 8, w * 0.3, h * 0.47, 260);
    sg.addColorStop(0, 'rgba(255,250,215,1)'); sg.addColorStop(0.15, 'rgba(255,225,140,0.95)'); sg.addColorStop(1, 'rgba(255,170,80,0)');
    c.fillStyle = sg; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 34; i++) {
      const y = h * (0.2 + ((i * 29) % 100) / 400), x = (i * 311) % w;
      c.fillStyle = i % 2 ? 'rgba(255,150,120,0.35)' : 'rgba(120,40,100,0.32)';
      [-w, 0, w].forEach((o) => { c.beginPath(); c.ellipse(x + o, y, 150 + (i % 5) * 50, 7 + (i % 4) * 5, 0, 0, 7); c.fill(); });
    }
  })).name = 'sky';
  const sky = ctx.group.children[ctx.group.children.length - 1];
  onUpdate((_, __, f) => { if (f) sky.position.set(f.x, 0, f.z); });

  // Where each sister sits: centre, flat-top radius, foot radius, height
  const c1 = point(m.climb, -108);
  const c2 = point(m.mouth + u(98), 0);
  const c3 = point(m.crown + u(26), 4);
  const c4 = point(m.s2 + u(60), -150);
  const c5 = point(m.v2 + u(50), 175);
  const S = [
    { p: c1, r0: 44, r1: 215, h: 88 }, { p: c2, r0: 52, r1: 150, h: 112 }, { p: c3, r0: 46, r1: 176, h: 63 },
    { p: c4, r0: 30, r1: 120, h: 104 }, { p: c5, r0: 26, r1: 128, h: 118 },
  ];
  const bing = (x, z) => {
    let h = 0;
    for (const s of S) {
      const d = Math.hypot(x - s.p.x, z - s.p.z);
      const v = 1 - Math.max(0, Math.min(1, (d - s.r0) / (s.r1 - s.r0)));
      h = Math.max(h, v * s.h);
    }
    return h;
  };
  const far = (x, z) => Math.max(0, Math.hypot(x, z) - 620) * 0.32;
  const holes = [];
  for (const s of samples) {
    if (s.t > m.mouth - u(46) && s.t < m.throat) holes.push({ pos: s.pos.clone().addScaledVector(s.up, 12), r: 30 });
    if (s.t > m.erupt + u(40) && s.t < m.crown - u(16)) holes.push({ pos: s.pos.clone().addScaledVector(s.up, 8), r: 25 });
  }
  const strata = SHALE.map(rgb);
  const snow = rgb(0xffeee6), moor = rgb(0xcfa0a0);
  const land = terrain(track, {
    size: 1900, seg: 170, holes, clear: 7, fall: 40,
    lift: (t) => (t > m.leap + u(4) && t < m.leap + u(70) ? 13 : 1.5),
    ignore: (t) => (t > m.leap + u(70) && t < m.crown - u(8)) || (t > m.trestle + u(14) && t < m.ridge - u(14)),
    base: (x, z) => 7 + fbm2D(x * 0.008 + 9, z * 0.008 + 4, 3) * 9 + bing(x, z) + far(x, z) * (0.6 + fbm2D(x * 0.006, z * 0.006, 2)),
    color: (p, ny) => {
      const b = bing(p.x, p.z);
      const n = fbm2D(p.x * 0.05, p.z * 0.05, 2);
      if (ny > 0.9 && b < 12) return snow.clone().lerp(moor, Math.max(0, n - 0.35) * 1.3);
      if (ny > 0.965) return snow;
      return strata[Math.abs(Math.floor(p.y / 7 + n * 2)) % 4].clone().lerp(snow, ny > 0.86 ? 0.35 : 0);
    },
  });
  add(land.mesh);
  const ground = (x, z, sink = 0.6) => land.height(x, z) - sink;

  // Faces. Lap one they sleep, lap two they squint, and on the last lap they are livid.
  const eyes = [];
  const face = (pos, yaw, s, iris, { mouth = true, tilt = -0.1 } = {}) => {
    const base = mat(pos.x, pos.y, pos.z, yaw, tilt, 0, s);
    k.at(base, () => {
      [-1, 1].forEach((d) => {
        k.rock(9, SHALE[2], mat(d * 13, 21, 1, 0, 0, d * 0.28, 1.35, 0.42, 0.8), { detail: 1 });
        k.rock(10, SHALE[0], mat(d * 17, 0, 0, 0, 0, 0, 1, 0.9, 0.7), { detail: 1 }).ball(3.6, 0xf07a5a, mat(d * 17, 1, 6.2, 0, 0, 0, 1, 0.8, 0.4), { ao: 0 });
      });
      k.rock(6.5, SHALE[2], mat(0, 5, 6, 0, 0, 0, 0.8, 1.35, 1.2), { detail: 1 });
      if (mouth) {
        k.rock(11, SHALE[1], mat(0, -19, 0, 0, 0, 0, 1.5, 0.6, 0.8), { detail: 1 });
        k.ball(8.4, 0x2a0808, mat(0, -10.5, 5, 0, 0, 0, 1.4, 0.55, 0.5), { ao: 0 }).ball(6, LAVA, mat(0, -11.5, 6.6, 0, 0, 0, 1.4, 0.4, 0.5), { glow: true });
        [-6, -2, 2, 6].forEach((x) => k.box(3, 3.4, 1.6, 0xfff3dc, mat(x, -9.6, 8.8 - Math.abs(x) * 0.2)));
      }
    });
    [-1, 1].forEach((d) => {
      const e = add(eye(7.4, iris), base.clone().multiply(mat(d * 12, 11.5, 3)));
      eyes.push({ e, open: 0, ph: pos.x + d * 0.02 });
    });
    if (mouth) glow(new THREE.Vector3(0, -11, 12).applyMatrix4(base), 0xff5a10, 46 * s);
  };
  const hat = (x, y, z, s, lean) => k.at(mat(x, y, z, lean, 0, 0.12, s), () => {
    k.ring(30, 7.5, 0xfff6f0, mat(0, 2, 0, 0, Math.PI / 2), { seg: 30, ao: 0 }).geo(new THREE.CylinderGeometry(16, 30, 30, 28).translate(0, 17, 0), 0xd3222a, null, { ao: 0.2 });
    k.at(mat(6, 31, 0, 0, 0, -0.55), () => k.geo(new THREE.CylinderGeometry(5, 16.5, 28, 24).translate(0, 12, 0), 0xc01c24, null, { ao: 0 })).ball(9, 0xfff6f0, mat(26, 53, 0), { ao: 0.1 });
  });
  const lookFrom = (s, t, r, y) => { const q = point(t); const yaw = Math.atan2(q.x - s.p.x, q.z - s.p.z); return [new THREE.Vector3(s.p.x + Math.sin(yaw) * r, y, s.p.z + Math.cos(yaw) * r), yaw]; };
  {
    const [p4, y4] = lookFrom(S[3], m.s1, 56, 74); face(p4, y4, 1.15, 0x2f9e6a); hat(c4.x, 102, c4.z, 0.95, 2);
    const [p5, y5] = lookFrom(S[4], m.approach, 54, 84); face(p5, y5, 1.25, 0x3b7fd9); hat(c5.x, 116, c5.z, 0.85, 1);
    const [p1, y1] = lookFrom(S[0], m.v2 + u(60), 74, 66); face(p1, y1, 1.35, 0xb06a1f, { tilt: -0.3 }); hat(c1.x, 88, c1.z, 1.05, 0.4);
    // The third is down inside her own hair bend, watching you fly over. Curlers instead of a hat.
    const p3 = point(m.hair + u(62), -54, -4), q3 = point(m.crown + u(20));
    const y3 = Math.atan2(q3.x - p3.x, q3.z - p3.z);
    face(p3, y3, 0.8, 0x8a4fd0, { tilt: -0.05 });
    k.at(mat(p3.x, p3.y, p3.z, y3), () => {
      k.rock(27, SHALE[1], mat(0, -10, -17, 0, 0, 0, 1.12, 1.02, 0.8), { detail: 1, tint: (x, y, z, b) => (y > 21 ? snow : b) });
      [-1, 1].forEach((d) => k.rock(16, SHALE[0], mat(d * 17, -23, -7, d, 0, 0, 1.2, 1, 0.9), { detail: 1 }));
      [-13, 0, 13].forEach((x, i) => k.at(mat(x, 17 - Math.abs(x) * 0.25, -11, 0, 0, -x * 0.03), () => k.cyl(5, 5, 7.5, 0xa384d8, mat(0, 0, 0, Math.PI / 2, 0, Math.PI / 2), { mid: true, seg: 12, ao: 0 }).cyl(3.7, 3.7, 11.5, [0xff6ab0, 0x3fd0e6, 0xffd34d][i], mat(0, 0, 0, Math.PI / 2, 0, Math.PI / 2), { mid: true, seg: 12, ao: 0 })));
    });
  }
  // The second sister has her mouth open. That is where you are going.
  const mouthT = m.mouth - u(3);
  const mm = upright(mouthT, 0, 0);
  k.at(mm, () => {
    const lip = 0x8c2436;
    k.geo(new THREE.TorusGeometry(25, 6, 12, 40).scale(1.12, 1, 0.9), lip, mat(0, 13, 0), { ao: 0.1 });
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      if (Math.sin(a) < -0.55) continue;
      k.rock(13 + rng() * 6, SHALE[i % 4], mat(Math.cos(a) * 43, 14 + Math.sin(a) * 38, -9, i, i * 2, 0), { detail: 1 });
    }
    for (let i = -4; i <= 4; i++) {
      const x = i * 5.1;
      k.geo(new THREE.CylinderGeometry(2.7, 2, 8.6 - Math.abs(i) * 0.5, 4).rotateY(Math.PI / 4), 0xfff3dc, mat(x, 32.6 - i * i * 0.62, 2.5), { ao: 0.1 });
    }
    [-1, 1].forEach((d) => k.geo(new THREE.CylinderGeometry(2.4, 3, 7, 4).rotateY(Math.PI / 4), 0xfff3dc, mat(d * 18.5, 1.5, 2.5), { ao: 0 }));
    k.rock(12, SHALE[2], mat(0, 54, 2, 0, 0, 0, 0.9, 1.1, 1), { detail: 1 });
    [-1, 1].forEach((d) => k.rock(14, SHALE[0], mat(d * 24, 82, 1, 0, 0, d * 0.3, 1.5, 0.4, 0.8), { detail: 1 }));
  });
  [-1, 1].forEach((d) => { const e = add(eye(13, 0xd0351f), mm.clone().multiply(mat(d * 22, 66, 4))); eyes.push({ e, open: 0.4, big: true, ph: d }); });
  hat(c2.x, 112, c2.z, 1.5, 0.9);
  let stage = 1;
  onLap((lap) => { stage = lap; });
  const local = new THREE.Vector3();
  onUpdate((dt, time, focus) => {
    for (const o of eyes) {
      const blink = Math.sin(time * 0.7 + o.ph) > 0.985 ? 0 : 1;
      const want = (o.big ? Math.max(0.55, [0, 0.55, 0.7, 1][Math.min(3, stage)]) : [0, 0.08, 0.5, 1][Math.min(3, stage)]) * blink;
      o.open += (want - o.open) * Math.min(1, dt * 5);
      const { lid, pupil } = o.e.userData;
      lid.rotation.x = Math.PI / 2 - o.open * 1.5;
      if (focus) {
        local.copy(focus);
        o.e.worldToLocal(local).normalize();
        pupil.rotation.set(Math.max(-0.5, Math.min(0.5, -local.y)), Math.max(-0.6, Math.min(0.6, local.x)), 0);
      }
    }
  });

  // Inside her: throat, then the old shale mine flooded with something hotter than oil
  const tShape = (t) => {
    const a = Math.min(1, Math.max(0, (t - m.throat) / u(60)));
    const b = Math.min(1, Math.max(0, (t - m.cavern + u(20)) / u(50)));
    const c = Math.min(1, Math.max(0, (t - m.vent - u(10)) / u(40)));
    const rough = Math.sin(t * 900) * 0.6 + Math.sin(t * 2300) * 0.8;
    const lips = Math.max(0, 1 - (t - m.mouth + u(3)) / u(22)); // flare out to meet the lips
    return { w: 23 - a * 2 + b * 34 - c * 32 + rough + lips * 12, h: 30 - a * 3 + b * 10 - c * 5 + rough + lips * 10, floor: 3 + b * 15 - c * 12 + lips * 12 };
  };
  const flesh = [0xc03a50, 0xd8506a, 0xa42c44].map(rgb);
  const rockC = [0xb0583e, 0xc87050, 0x98493a, 0xd98a62].map(rgb);
  shell(k, samples, m.mouth - u(3), m.erupt + u(20), tShape, (i, j, t) => (t < m.throat + u(20) ? flesh[(i + (j % 2)) % 3] : rockC[(i * 7 + j * 5 + ((i * j) % 3)) % 4]), { seg: 16, base: rgb(0x4a1c18) });
  shell(k, samples, m.erupt + u(20), m.crown - u(40), () => ({ w: 27, h: 40, floor: 12 }), (i, j) => rockC[(i * 5 + j * 3) % 4], { seg: 14, full: true });
  { const q = point(m.mouth - u(56)), y = point(m.mouth).y; k.cyl(78, 78, 2, 0x8a3a30, mat(q.x, y - 16, q.z)); }
  k.at(on(m.mouth + u(6), 0, 0), () => [-1, 1].forEach((d) => { k.rock(27, SHALE[0], mat(d * 56, 4, 0, d), { detail: 1 }).rock(24, SHALE[1], mat(d * 84, 2, 6, d * 2), { detail: 1 }); }));
  // Lava lake
  const lavaTex = lavaTexture();
  lavaTex.repeat.set(5, 3);
  const lavaMat = new THREE.MeshBasicMaterial({ map: lavaTex });
  const lakePts = samples.filter((s) => s.t > m.cavern - u(24) && s.t < m.vent + u(34));
  const lpos = [], luv = [];
  for (let i = 0; i + 3 < lakePts.length; i += 3) {
    const a = lakePts[i], b = lakePts[i + 3];
    const y = -11.5;
    const q = [[a, -60], [a, 60], [b, -60], [b, 60]].map(([s, l]) => s.pos.clone().addScaledVector(s.flatRight, l).add(new THREE.Vector3(0, y, 0)));
    [0, 1, 2, 1, 3, 2].forEach((n) => { lpos.push(q[n].x, q[n].y, q[n].z); luv.push(q[n].x / 120, q[n].z / 120); });
  }
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute(lpos, 3));
  lg.setAttribute('uv', new THREE.Float32BufferAttribute(luv, 2));
  add(new THREE.Mesh(lg, lavaMat));
  onUpdate((dt, time) => { lavaTex.offset.set(Math.sin(time * 0.2) * 0.2, time * 0.05); });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.4, 60, 16, 1, true), lavaMat);
  add(shaft, on(track.pillars[0].t, 0, 14));
  k.at(on(track.pillars[0].t), () => k.cyl(4.6, 3.6, 2.4, 0x3a2116, mat(0, -0.4, 0)));
  for (let i = 0; i < 26; i++) {
    const t = m.cavern - u(6) + rng() * (m.vent - m.cavern + u(6));
    const side = i % 2 ? 1 : -1;
    const lat = side * (25 + rng() * 22);
    k.at(on(t, lat, 0), () => {
      if (i % 3 === 0) { // crystals
        for (let q = 0; q < 5; q++) k.at(mat(q * 1.6 - 3, -11, (q % 2) * 2, q, (q - 2) * 0.16, (q - 2) * 0.22), () => k.cone(1.3, 8 + (q % 3) * 4, [0x38e0ff, 0xb06cff, 0xffd34d][i % 9 / 3 | 0], null, { seg: 6, glow: true }));
      } else k.cone(3 + rng() * 3, 14 + rng() * 14, rockC[i % 4], mat(0, 30, 0, 0, Math.PI), { seg: 7 }).cone(3.4, 8, rockC[(i + 1) % 4], mat(4, -13, 3), { seg: 7 });
    });
    if (i % 3 === 0) glow(point(t, lat, -3), [0x38e0ff, 0xb06cff, 0xffd34d][i % 9 / 3 | 0], 30);
    else if (i % 2) glow(point(t, lat, -10), 0xff5a10, 60);
  }
  // Pit props with lamps
  for (let i = 0; i < 9; i++) {
    const t = m.throat + u(28 + i * 11);
    const wide = 15.4;
    k.at(on(t), () => {
      [-1, 1].forEach((s) => k.cyl(1, 0.9, 17, 0x7a4c2c, mat(s * wide, -1, 0), { seg: 7 }));
      k.box(wide * 2 + 4, 1.8, 2, 0x8a5a36, mat(0, 15.4, 0));
      k.ball(0.9, 0xffe08a, mat(i % 2 ? 6 : -6, 13.6, 0), { glow: true, seg: 8 });
    });
    glow(point(t, i % 2 ? 6 : -6, 13.6), 0xffb040, 20);
  }
  for (let i = 0; i < 16; i++) k.at(on(m.cavern + u(i * 17), 0, 0), () => [-10, 10].forEach((x) => k.cyl(0.9, 0.9, 14, 0x5a361e, mat(x, -14, 0), { seg: 6 })));
  const mine = board(26, 9, (c, w, h) => { c.fillStyle = '#ffc91f'; c.fillRect(0, 0, w, h); c.fillStyle = '#15151c'; for (let i = -2; i < 14; i++) { c.beginPath(); c.moveTo(i * 60, 0); c.lineTo(i * 60 + 30, 0); c.lineTo(i * 60 + 10, 26); c.lineTo(i * 60 - 20, 26); c.fill(); } fitText(c, 'MIND THE CARTS', w / 2, h / 2 + 16, w - 40, 120); }, { px: 24 });
  add(mine, on(m.throat + u(94), 0, 19));

  // Two craters: the one you fly out of, and steam
  const lipT = m.crown - u(14);
  k.at(on(lipT, 0, 0), () => { for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; if (Math.sin(a) < -0.2) continue; k.rock(7 + rng() * 3, i % 3 ? SHALE[i % 4] : LAVA, mat(Math.cos(a) * 32, -4 + Math.sin(a) * 28, 4, i, i), { detail: 1, glow: i % 3 === 0 }); } });
  glow(point(m.erupt + u(26), 0, 8), 0xff6a10, 120);
  const puffs = [];
  const puffMat = new THREE.MeshLambertMaterial({ color: 0xffd9cc, transparent: true, opacity: 0.6, emissive: 0x7a2a1a });
  const puffGeo = new THREE.IcosahedronGeometry(9, 1);
  [[c1, 128], [c4, 156], [c5, 160]].forEach(([p, y], a) => { for (let i = 0; i < 6; i++) { const q = add(new THREE.Mesh(puffGeo, puffMat)); puffs.push({ q, p, y, ph: i / 6 + a * 0.13 }); } });
  onUpdate((_, time) => puffs.forEach(({ q, p, y, ph }) => { const v = (time * 0.09 * (stage >= 3 ? 2.2 : 1) + ph) % 1; q.position.set(p.x + 20 + v * 46, y + v * 90, p.z + Math.sin(v * 6) * 8); q.scale.setScalar(0.35 + v * 1.7); q.visible = v < 0.93; }));
  // Lava bombs once she is properly awake
  const bombs = Array.from({ length: 12 }, (_, i) => ({ q: add(model((b) => b.rock(2.4, LAVA, null, { glow: true }).rock(1.6, 0xffe08a, mat(0.8, 0.8, 0), { glow: true }))), a: i * 2.4, ph: i / 12, src: [c1, c5, c4][i % 3], y: [90, 118, 104][i % 3] }));
  onUpdate((_, time) => bombs.forEach((b) => {
    b.q.visible = stage >= 2;
    const v = (time * 0.24 + b.ph) % 1;
    const r = v * 110;
    b.q.position.set(b.src.x + Math.cos(b.a) * r, b.y + v * 130 - v * v * 220, b.src.z + Math.sin(b.a) * r);
  }));
  // Lava runs that open up on lap two
  const runs = add(model((q) => {
    [[c1, 88, 215], [c4, 104, 120], [c5, 118, 128], [c3, 62, 170]].forEach(([p, , r1], a) => { for (let n = 0; n < 4; n++) {
      const ang = a * 1.3 + n * 1.57 + 0.5;
      const pts = [];
      for (let i = 0; i <= 14; i++) { const r = 30 + (i / 14) * (r1 - 36); const x = p.x + Math.cos(ang + Math.sin(i * 0.8) * 0.06) * r, z = p.z + Math.sin(ang + Math.sin(i * 0.8) * 0.06) * r; pts.push([x, land.height(x, z) + 1.1, z]); }
      const near = pts.some(([x, , z]) => samples.some((s, i) => i % 4 === 0 && Math.hypot(s.pos.x - x, s.pos.z - z) < 24));
      if (near) continue;
      for (let i = 0; i < 14; i++) q.rod(new THREE.Vector3(...pts[i]), new THREE.Vector3(...pts[i + 1]), 2.2 - i * 0.06, i % 2 ? LAVA : 0xff8a2a, { glow: true, seg: 5 });
    } });
  }));
  onUpdate(() => { runs.visible = stage >= 2; });

  // Start: the pit head, with its winding wheels turning
  k.at(on(0), () => {
    [-20, 20].forEach((x) => { [-5, 5].forEach((z) => k.rod(new THREE.Vector3(x, -2, z), new THREE.Vector3(x * 0.92, 27, z * 0.5), 0.8, 0x6b2c22)); for (let y = 3; y < 24; y += 6) k.rod(new THREE.Vector3(x, y, -4.4), new THREE.Vector3(x * 0.96, y + 6, 3.6), 0.4, 0x8a3b2c); });
    k.box(46, 5, 3, 0x6b2c22, mat(0, 15.6, 0)).box(44, 1, 10, 0x8a3b2c, mat(0, 26, 0)).box(48, 0.8, 11, 0xfff4ee, mat(0, 27, 0));
  });
  add(board(42, 4.4, (c, w, h) => { c.fillStyle = '#2a1210'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffd58a'; fitText(c, 'THE FIVE SISTERS · WEST CALDER', w / 2, h / 2 + 3, w - 40, 84); }, { px: 24 }), on(0, 0, 18).multiply(mat(0, 0, 1.6)));
  const wheels = [-10, 10].map((x) => add(model((q) => { q.ring(6, 0.6, 0x2b2f3a, null, { ao: 0, seg: 26 }); for (let i = 0; i < 6; i++) q.box(11.6, 0.4, 0.4, 0x2b2f3a, mat(0, 0, 0, 0, 0, (i * Math.PI) / 6), { mid: true, ao: 0 }); }), on(0, x, 33)));
  const wq = wheels.map((w) => w.quaternion.clone());
  const spin = new THREE.Quaternion();
  onUpdate((_, time) => wheels.forEach((w, i) => w.quaternion.copy(wq[i]).multiply(spin.setFromAxisAngle(new THREE.Vector3(0, 0, 1), time * (i ? 1.6 : -1.6)))));

  // The sisters' washing, pegged out across the road
  const washing = (t, y, span) => {
    k.at(on(t), () => {
      [-1, 1].forEach((s) => k.cyl(1.1, 0.9, y + 13, 0x7a4c2c, mat(s * span, -9, 0), { seg: 8 }).box(9, 1, 1, 0x7a4c2c, mat(s * span, y + 1, 0)));
      k.box(span * 2, 0.3, 0.3, 0xfff6f0, mat(0, y + 1.6, 0), { ao: 0 });
    });
    const line = add(model((q) => {
      // Bloomers
      q.at(mat(-span * 0.62, 0, 0), () => { q.box(12, 3, 1, 0xffd9e6, mat(0, -3, 0)); [-1, 1].forEach((s) => q.cyl(2.7, 3.6, 7, 0xffd9e6, mat(s * 3.2, -9.6, 0), { seg: 10 }).cyl(3.1, 3.1, 1, 0xffffff, mat(s * 3.2, -10.2, 0), { seg: 10 })); });
      // A stocking, a Santa coat, another stocking
      [[-span * 0.2, 0xd3222a], [span * 0.72, 0x137a4b]].forEach(([x, c]) => q.at(mat(x, 0, 0), () => { for (let i = 0; i < 4; i++) q.cyl(2.1, 2.1, 2.2, i % 2 ? 0xfff6f0 : c, mat(0, -2.4 - i * 2.2, 0), { seg: 10, ao: 0 }); q.ball(2.4, c, mat(1.6, -9.6, 0, 0, 0, 0, 1.7, 1, 0.9)).cyl(2.7, 2.7, 1.8, 0xffffff, mat(0, -1.2, 0), { seg: 10 }); }));
      q.at(mat(span * 0.28, 0, 0), () => { q.box(11, 11, 2.2, 0xd3222a, mat(0, -11, 0)).box(11.4, 1.8, 2.6, 0xffffff, mat(0, -11.4, 0)).box(1.8, 11, 2.7, 0xffffff, mat(0, -11, 0)).box(11.4, 1.5, 2.7, 0x15151c, mat(0, -6.6, 0)); [-1, 1].forEach((s) => q.box(3, 9, 2.2, 0xd3222a, mat(s * 7, -9, 0, 0, 0, s * 0.35)).box(3.4, 1.6, 2.6, 0xffffff, mat(s * 8.6, -9.4, 0, 0, 0, s * 0.35))); });
    }), on(t, 0, y + 1.6));
    const rest = line.quaternion.clone();
    onUpdate((_, time) => line.quaternion.copy(rest).multiply(spin.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.sin(time * 2.1 + t * 90) * 0.3)));
  };
  washing(m.trestle - u(8), 19, 22);
  washing(m.ridge + u(70), 19, 24);
  washing(m.v1 + u(10), 19, 24);

  // Bunting and bulbs up the climb: the whole village turned out to decorate her
  {
    const FLAGS = [0xffc91f, 0x1fa7a0, 0xfff6f0, 0x9b4de0, 0x2f7fe0];
    const posts = [];
    const [g0, g1] = gripAt(ctx);
    for (let i = 0; i <= 26; i++) {
      const t = m.climb + (m.summit - m.climb) * (i / 26);
      posts.push(t > g0 && t < g1 ? null : point(t, 16.5, 0));
    }
    posts.forEach((p, i) => {
      if (!p) return;
      k.cyl(0.6, 0.5, 13, i % 2 ? 0xfff6f0 : 0xd3222a, mat(p.x, p.y - 2, p.z), { seg: 7 }).ball(1.1, 0xffe08a, mat(p.x, p.y + 11.4, p.z), { glow: true, seg: 8 });
      glow(new THREE.Vector3(p.x, p.y + 11.4, p.z), 0xffc060, 12);
      const n = posts[i + 1];
      if (!n) return;
      for (let q = 0; q < 7; q++) {
        const f = (q + 0.5) / 7, y = 10.6 - Math.sin(f * Math.PI) * 2.6;
        const x = p.x + (n.x - p.x) * f, z = p.z + (n.z - p.z) * f, by = p.y + (n.y - p.y) * f + y;
        k.cone(1.15, 2.6, FLAGS[(i + q) % 5], mat(x, by, z, Math.atan2(n.x - p.x, n.z - p.z) + Math.PI / 2, Math.PI, 0, 1, 1, 0.25), { seg: 4, ao: 0 });
      }
    });
  }

  // Someone has been knitting
  const wool = (t, lat, s, c) => {
    const p = point(t, lat);
    k.at(mat(p.x, ground(p.x, p.z) + 6 * s, p.z, t * 90, 0, 0, s), () => {
      k.ball(9, c, mat(0, 0, 0), { ao: 0.25 });
      for (let i = 0; i < 9; i++) k.ring(9.1, 0.55, i % 2 ? 0xfff6f0 : c, mat(0, 0, 0, i * 0.7, i * 0.45, 0), { ao: 0, seg: 22 });
      k.rod(new THREE.Vector3(-13, -4, 2), new THREE.Vector3(9, 21, -3), 0.8, 0xe6c07a).rod(new THREE.Vector3(12, -4, 3), new THREE.Vector3(-9, 21, 0), 0.8, 0xe6c07a);
      k.ball(1.7, 0xffc91f, mat(9, 21, -3)).ball(1.7, 0xffc91f, mat(-9, 21, 0));
    });
  };
  wool(m.climb + u(20), 32, 1.2, 0x1fa7a0);
  wool(m.ridge + u(30), -36, 1.5, 0x9b4de0);
  wool(m.v2 + u(20), 34, 1.1, 0xffc91f);

  // Miners' rows, with the whole village out to watch
  for (let i = 0; i < 16; i++) {
    const t = ((i >> 1) * 0.0125 + 0.972) % 1;
    const s = i % 2 ? 1 : -1;
    if (t > m.s1 && t < 0.9) continue;
    const p = point(t, s * 37);
    k.at(upright(t, s * 37, 0).setPosition(p.x, Math.min(p.y, ground(p.x, p.z, 0.4)), p.z).multiply(mat(0, 0, 0, -s * Math.PI / 2)), () => cottage(k, i));
    glow(point(t, s * 28, 5), 0xffb860, 16);
  }
  const crowd = [new Kit(Infinity), new Kit(Infinity)];
  crowd.forEach((c) => { c.far = true; });
  for (let i = 0; i < 40; i++) {
    const s = i % 2 ? 1 : -1;
    const t = (0.978 + (i >> 1) * 0.0034) % 1;
    crowd[i % 4 < 2 ? 0 : 1].at(on(t, s * (20 + (i % 3) * 2), 0).multiply(mat(0, 0, 0, -s * Math.PI / 2, 0, 0, 0.95)), (c) => miner(c, [0xd3222a, 0x1f7ae0, 0x137a4b, 0x9b4de0][i % 4]));
  }
  const fans = crowd.map((c) => add(c.build()));
  onUpdate((_, time) => fans.forEach((f, i) => { f.position.y = Math.abs(Math.sin(time * 5 + i * 1.6)) * 1.2; }));

  // Oil works: retorts and a flare on the run-in
  [[m.approach + u(20), -46], [m.approach + u(50), -52], [m.v1 + u(40), -54]].forEach(([t, lat], i) => {
    const p = point(t, lat);
    k.at(mat(p.x, ground(p.x, p.z), p.z), () => {
      k.cyl(6, 3.6, 54 + i * 8, 0x9c5238, null, { seg: 16 }).cyl(4.4, 4.4, 2, 0xfff4ee, mat(0, 52 + i * 8, 0));
      for (let y = 10; y < 50; y += 12) k.cyl(5.8 - y * 0.042, 5.6 - y * 0.042, 1.2, 0x6a2c22, mat(0, y, 0), { seg: 16 });
      k.cone(3, 12, 0xff7a1a, mat(0, 54 + i * 8, 0), { glow: true }).cone(1.8, 8, 0xffe08a, mat(0, 54 + i * 8, 1), { glow: true });
      k.box(26, 12, 16, 0x8a4a3a, mat(-20, 0, 0)).box(27, 1.4, 17, 0xfff4ee, mat(-20, 12, 0));
    });
    glow(new THREE.Vector3(p.x, ground(p.x, p.z) + 60 + i * 8, p.z), 0xff7a1a, 60);
  });

  // Trestle legs down to the valley, and a burn of lava under it
  for (let i = 0; i <= 12; i++) {
    const t = m.trestle + (m.ridge - m.trestle) * (i / 12);
    [-9.4, 9.4].forEach((lat) => { const p = point(t, lat, -1); const q = point(t, lat * 1.5, -1); q.y = ground(q.x, q.z, 2); if (p.y - q.y > 2) k.rod(p, q, 1, 0x7a4c2c); });
    const a = point(t, -9.4, -4), b = point(t, 9.4, -12);
    if (b.y > ground(b.x, b.z, 0)) k.rod(a, b, 0.6, 0x8a5a36);
  }

  // Gorse, boulders and pines on the moor
  const spots = samples.filter((_, i) => i % 8 === 0);
  for (let i = 0; i < 520; i++) {
    const a = rng() * Math.PI * 2, r = 60 + Math.sqrt(rng()) * 620;
    const x = Math.cos(a) * r * 0.75, z = Math.sin(a) * r;
    if (bing(x, z) > 20 || spots.some((s) => s.pos.y > -4 && Math.hypot(s.pos.x - x, s.pos.z - z) < s.wallHW + 9)) continue;
    const y = ground(x, z);
    const s = 0.8 + rng() * 0.9;
    k.at(mat(x, y, z, rng() * 6, 0, 0, s), () => {
      if (i % 5 < 3) { k.cyl(0.8, 0.6, 4, 0x5a361e, null, { seg: 5 }); [0, 1, 2].forEach((q) => k.cone(5 - q * 1.3, 6, q === 2 ? 0xffeee6 : [0x2f5a4a, 0x3a6a55][q], mat(0, 3 + q * 3.6, 0), { seg: 7 })); }
      else if (i % 5 === 3) k.rock(3.2, 0x7a4a48, mat(0, 1, 0, 0, 0, 0, 1.3, 0.8, 1)).rock(2.6, 0xffeee6, mat(0, 2.2, 0, 0, 0, 0, 1.2, 0.5, 1));
      else k.rock(2.4, 0xd9a52a, mat(0, 1.4, 0, 0, 0, 0, 1.4, 0.8, 1.2)).rock(1.6, 0x4a6a3a, mat(2, 1, 0));
    });
  }

  // Road signs with the right amount of sympathy
  const roadSign = (t, lat, lines, bg = '#137a4b') => {
    add(board(19, 9.5, (c, w, h) => { c.fillStyle = bg; c.fillRect(0, 0, w, h); c.strokeStyle = '#fff'; c.lineWidth = 9; c.strokeRect(9, 9, w - 18, h - 18); c.fillStyle = '#fff'; lines.forEach((l, i) => fitText(c, l, w / 2, (h * (i + 0.75)) / (lines.length + 0.5) + 6, w - 50, 92)); }, { px: 26 }), on(t, lat, 9.5));
    k.at(on(t, lat, 0), () => [-7, 7].forEach((x) => k.cyl(0.4, 0.4, 8, 0x9aa3b2, mat(x, -2, -0.3))));
  };
  roadSign(m.s1 - u(16), 26, ['WHEESHT!', 'SISTERS SLEEPING'], '#1f4f9e');
  roadSign(m.climb - u(8), 25, ['BING AHEAD', 'ENGAGE BRAVERY']);
  roadSign(m.summit + u(6), -25, ['MOUTH', '100 YARDS']);
  roadSign(m.trestle - u(24), 24, ['HASTE YE BACK'], '#7a2a72');

  handOnTheWall(ctx);
  hillClimb(ctx, { ground, miner });
  hairdo(ctx);
  sprouts(ctx, { roadSign });
  teaBreak(ctx, { ground, miner, steam: ([p, y]) => { for (let i = 0; i < 3; i++) puffs.push({ q: add(new THREE.Mesh(puffGeo, puffMat)), p: { x: p.x - 20, z: p.z }, y, ph: i / 3 + 0.05 }); } });
}

export default { def, layout, decorate };
