import * as THREE from 'three';
import { Kit, mat, board, canvasTexture, fitText, lightCone, rgb } from './kit.js';
import { makeRng } from './parts.js';
import { lateNight, toy } from './toynight.js';

/**
 * Livi Toy Night: the karts are toys, and the shop has just closed on Christmas Eve.
 * Play-mat streets, a checkout belt, an orange stunt loop, a jack-in-the-box launch onto the top
 * shelf, a helter-skelter, a doll's house, a piano that plays, and the shop cat asleep by the train set.
 */
const BRICKS = [0xe8312f, 0xffc91f, 0x1f7ae0, 0x22a84a, 0xf97316, 0x9b4de0];
const def = {
  id: 'toyshop',
  name: 'Livi Toy Night',
  shortName: 'Toy Night',
  subtitle: "You're toy-sized, the shop is shut and it's Christmas Eve. Mind the cat.",
  difficulty: '★☆☆',
  laps: 3,
  accent: '#ff5a36',
  roadHalfWidth: 10,
  rim: 0xffc98a,
  fogColor: 0x43285c, fogNear: 320, fogFar: 1150,
  light: { sky: 0xffe9c7, ground: 0x7a4f86, ambient: 1.35, sun: 0xfff0cf, sunPower: 1.75 },
  sunPos: [90, 190, 70],
  air: { count: 120, color: 0xffe6a8, size: 0.4, fall: 0.8, sway: 0.7, opacity: 0.55 },
  gateColors: { post: 0xe8312f, trim: 0xffc91f, on: 0xfff08a, off: 0x7c5a18 },
};

// --- Floors -----------------------------------------------------------------
const lambert = (map) => new THREE.MeshLambertMaterial({ map });
function playMat() {
  return lambert(canvasTexture(256, 512, (c, w, h) => {
    c.fillStyle = '#565f73'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)';
      c.fillRect((i * 97) % w, (i * 193) % h, 2, 5);
    }
    c.fillStyle = '#fff6df'; c.fillRect(8, 0, 7, h); c.fillRect(w - 15, 0, 7, h);
    for (let y = 0; y < h; y += 128) c.fillRect(w / 2 - 5, y + 20, 10, 70);
  }));
}
function conveyor() {
  return lambert(canvasTexture(256, 256, (c, w, h) => {
    c.fillStyle = '#2b2f3a'; c.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) {
      c.fillStyle = '#3d4350'; c.fillRect(0, y, w, 14);
      c.fillStyle = '#171a21'; c.fillRect(0, y + 28, w, 4);
    }
    c.fillStyle = '#ffc91f';
    c.beginPath(); c.moveTo(68, 190); c.lineTo(128, 120); c.lineTo(188, 190); c.lineTo(188, 224); c.lineTo(128, 154); c.lineTo(68, 224); c.fill();
  }));
}
function stuntTrack() {
  return lambert(canvasTexture(256, 256, (c, w, h) => {
    c.fillStyle = '#ff6a13'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#ff8b3d'; c.fillRect(24, 0, 60, h); c.fillRect(w - 84, 0, 60, h);
    c.fillStyle = '#d94f05'; c.fillRect(0, 0, 14, h); c.fillRect(w - 14, 0, 14, h); c.fillRect(w / 2 - 4, 0, 8, h);
    c.fillStyle = 'rgba(120,36,0,0.5)'; c.fillRect(0, 0, w, 6);
  }));
}
function shelfWood() {
  return lambert(canvasTexture(256, 512, (c, w, h) => {
    for (let i = 0; i < 4; i++) {
      c.fillStyle = ['#c98b4f', '#bd7f45', '#d0945a', '#c48549'][i]; c.fillRect(i * 64, 0, 64, h);
      c.strokeStyle = 'rgba(92,50,18,0.35)'; c.lineWidth = 2;
      for (let k = 0; k < 5; k++) {
        c.beginPath(); c.moveTo(i * 64 + 8 + k * 11, 0);
        c.bezierCurveTo(i * 64 + 16 + k * 10, h * 0.3, i * 64 + 2 + k * 12, h * 0.7, i * 64 + 8 + k * 11, h); c.stroke();
      }
      c.fillStyle = 'rgba(70,34,10,0.6)'; c.fillRect(i * 64, 0, 3, h);
    }
  }));
}
function slideSwirl(ground = '#e8312f', stripe = '#fff3d6') {
  return lambert(canvasTexture(256, 256, (c, w, h) => {
    c.fillStyle = ground; c.fillRect(0, 0, w, h);
    c.fillStyle = stripe;
    for (let k = -2; k < 4; k++) {
      c.beginPath(); c.moveTo(0, k * 128); c.lineTo(w, k * 128 + 90); c.lineTo(w, k * 128 + 150); c.lineTo(0, k * 128 + 60); c.fill();
    }
  }));
}
function carpet() {
  return lambert(canvasTexture(256, 256, (c, w, h) => {
    c.fillStyle = '#b0305c'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#f7c6d5'; c.fillRect(14, 0, 8, h); c.fillRect(w - 22, 0, 8, h);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 3; x++) {
      c.fillStyle = (x + y) % 2 ? '#ffd86b' : '#f7c6d5';
      c.beginPath(); c.arc(64 + x * 64, 32 + y * 64, 11, 0, 7); c.fill();
    }
  }));
}
function wrappingPaper() {
  return lambert(canvasTexture(256, 256, (c, w, h) => {
    c.fillStyle = '#137a4b'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#f8f4e3';
    for (let i = 0; i < 9; i++) {
      const x = 44 + (i % 3) * 84, y = 42 + Math.floor(i / 3) * 86;
      for (let a = 0; a < 6; a++) {
        c.save(); c.translate(x, y); c.rotate((a * Math.PI) / 3); c.fillRect(-2, 0, 4, 20); c.fillRect(-7, 12, 14, 3); c.restore();
      }
    }
    c.fillStyle = '#ffc91f'; c.fillRect(w / 2 - 9, 0, 18, h);
  }));
}
const KEY = 6.4;
function pianoKeys() {
  return lambert(canvasTexture(512, 896, (c, w, h) => {
    const kh = h / 7;
    for (let i = 0; i < 7; i++) {
      const y = h - (i + 1) * kh;
      c.fillStyle = '#fffdf4'; c.fillRect(0, y, w, kh);
      c.fillStyle = '#b9b3a4'; c.fillRect(0, y, w, 7);
      c.fillStyle = 'rgba(0,0,0,0.06)'; c.fillRect(0, y + kh - 14, w, 14);
    }
    [1, 2, 4, 5, 6].forEach((i) => {
      const y = h - i * kh - kh * 0.3;
      c.fillStyle = '#15151c'; c.fillRect(0, y, w * 0.42, kh * 0.6);
      c.fillStyle = '#3a3a48'; c.fillRect(0, y + 6, w * 0.4, kh * 0.2);
    });
  }));
}

// --- Layout -------------------------------------------------------------------
function layout({ m, total, u }) {
  const gap0 = m.drums + u(74);
  const gap1 = gap0 + u(132);
  const drums = [];
  for (let i = 0; i < 5; i++) {
    const t = gap0 + u(14 + i * 26);
    const last = i === 4;
    drums.push({
      t, lat: i % 2 ? -5.2 : -2.6, radius: 5, capHeight: 0.1, bounceVel: 23, style: 'drum',
      nextT: last ? gap1 + u(12) : t + u(26), nextLat: last ? -2 : i % 2 ? -2.6 : -5.2, nextCapHeight: last ? 0 : 0.1,
      targetFlightTime: 0.66,
      model: () => toyDrum(BRICKS[(i * 2) % 6], BRICKS[(i * 2 + 1) % 6]),
    });
  }
  const mid = (a, b, k = 0.5) => a + (b - a) * k;
  const halfSlide = mid(m.slide, m.house); // the helter-skelter changes colour halfway down
  const loopWall = [m.loopIn + u(10), m.loopOut + u(40)];
  const cross = m.trainA + u(34);
  const train = (time, back) => {
    const p = ((time + 4 - back * 0.42) % 11) / 5.2; // crosses for 5.2s of every 11
    const lat = -84 + p * 168;
    return { lat, y: 0, active: Math.abs(lat) < 14, hidden: p > 1 || p < 0 };
  };
  return {
    shoulder: 4.4,
    widths: [
      { tStart: 0, tEnd: m.till, width: 12, fade: 0.012 },
      { tStart: loopWall[0], tEnd: loopWall[1], width: 9, fade: 0.012 },
      { tStart: m.shelf, tEnd: m.slide, width: 12.5, fade: 0.01 },
      { tStart: gap0 - u(20), tEnd: gap1 + u(16), width: 12.6, fade: 0.01 },
    ],
    shoulders: [
      [m.belt, m.table, 1.4], [...loopWall, 1.2], [m.shelfEnd, m.piano, 1.6], [gap0 - u(20), gap1 + u(16), 1.4],
    ],
    roadGaps: [
      { tStart: m.spring + u(16), tEnd: m.shelf - u(4), sideSafeMin: null, sideSafeMax: null },
      { tStart: gap0, tEnd: gap1, sideSafeMin: 4.6, sideSafeMax: 12.4 },
    ],
    tunnels: [[m.house - u(2), m.house + u(66)], [m.piano - u(70), m.piano - u(10)]],
    surfaces: [
      { from: 0, to: m.belt, material: playMat, tile: 26 },
      { from: m.belt, to: m.table, material: conveyor, tile: 14, scroll: 1.2 },
      { from: m.table, to: m.shelf - u(4), material: stuntTrack, tile: 13 },
      { from: m.shelf - u(4), to: m.shelfEnd, material: shelfWood, tile: 40 },
      { from: m.shelfEnd, to: halfSlide, material: () => slideSwirl(), tile: 22 },
      { from: halfSlide, to: m.house, material: () => slideSwirl('#1f7ae0', '#ffd23f'), tile: 22 },
      { from: m.house, to: m.pianoTurn, material: carpet, tile: 16 },
      { from: m.pianoTurn, to: m.piano, material: wrappingPaper, tile: 18 },
      { from: m.piano, to: m.drumIn, material: pianoKeys, tile: KEY * 7 },
      { from: m.drumIn, to: m.drums, material: wrappingPaper, tile: 18 },
      { from: m.drums, to: 1, material: playMat, tile: 26 },
    ],
    edge(t, k) {
      const c = BRICKS[Math.floor(k / 3) % 6];
      const brick = { kerb: k % 4 < 2 ? 0xfff6df : 0xe8312f, verge: 0x57b56b, wall: { h: 2.2, thick: 1.3, color: c }, deck: { depth: 2.2, color: 0x8a5a33 } };
      if (t < m.belt || t > gap1) return brick;
      if (t < m.table) return { kerb: 0x9aa3b2, wall: { h: 1.6, color: 0xc7ced9, top: 0xffc91f }, deck: { depth: 7, color: 0x5b6475, under: 0x2b2f3a } };
      if (t < m.shelf - u(4)) {
        const inLoop = t > loopWall[0] && t < loopWall[1];
        return { kerb: 0xd94f05, verge: 0xe9c48f, wall: { h: inLoop ? 1.5 : 2.2, thick: inLoop ? 0.6 : 1.3, color: inLoop ? 0x1f7ae0 : c }, deck: inLoop ? { depth: 0.8, color: 0xff8b3d, under: 0xffa257 } : null };
      }
      if (t < m.shelfEnd) return { kerb: 0xfff6df, verge: 0xb87a40, wall: { h: 1.3, color: 0x8b5426 } };
      if (t > halfSlide && t < m.house) return { kerb: 0xfff6df, wall: { h: 2.6, thick: 1, color: 0xe8312f, top: 0xfff6df }, deck: { depth: 1.8, color: 0xe8312f, under: 0xa31f1e } };
      if (t < m.house) return { kerb: 0xffc91f, wall: { h: 2.6, thick: 1, color: 0x1f7ae0, top: 0xffc91f }, deck: { depth: 1.8, color: 0x1f7ae0, under: 0x1558a8 } };
      if (t < m.pianoTurn) return { kerb: 0xffc91f, wall: { h: 0.9, color: 0xf7c6d5 }, deck: { depth: 3, color: 0x8a5a33 } };
      if (t < m.piano) return { kerb: 0xf8f4e3, wall: { h: 1.6, color: 0xe8312f }, deck: { depth: 3, color: 0xe8312f } };
      if (t < m.drumIn) return { kerb: 0xd9a441, wall: { h: 1.4, color: 0x5a1f16, top: 0xd9a441 }, verge: 0x3a120c, deck: { depth: 10, color: 0x5a1f16 } };
      return { kerb: 0xf8f4e3, wall: { h: 1.8, color: c }, verge: 0x57b56b, deck: { depth: 9, color: 0xb87a40 } };
    },
    cannons: [{ shout: '🤡 BOING!', t: m.spring + u(6), targetT: m.shelf + u(10), duration: 1.7, peakHeight: 26, halfW: 16 }],
    boostPads: [
      { t: mid(m.belt, m.table, 0.25), lat: 0 }, { t: mid(m.belt, m.table, 0.7), lat: 0 },
      { t: m.loop - u(16), lat: -4 }, { t: m.loop - u(16), lat: 4 },
      { t: mid(m.slide, m.house, 0.4), lat: -5 }, { t: m.piano + u(120), lat: 5 }, { t: m.trainB + u(60), lat: 6 },
    ],
    ramps: [
      { t: gap0 - u(9), lat: -3, launchVel: 15, halfW: 5 },
      { t: m.shelfTurn - u(20), lat: 5.5, launchVel: 15.5 },
      { t: m.till - u(26), lat: 6, launchVel: 14.5 },
    ],
    mushrooms: drums,
    gates: [
      { t: mid(m.slide, m.house, 0.25), lat: -4 }, { t: mid(m.slide, m.house, 0.55), lat: 4 }, { t: mid(m.slide, m.house, 0.85), lat: -4 },
    ],
    itemBoxRows: [
      { t: u(80), lats: [-7.5, -2.5, 2.5, 7.5] },
      { t: m.table + u(50), lats: [-6, -2, 2, 6] },
      { t: m.shelfTurn + u(30), lats: [-7.5, { lat: -2.5, isDouble: true }, 2.5, 7.5] },
      { t: m.pianoTurn + u(50), lats: [-6, -2, 2, 6] },
      { t: drums[2].t, lats: [{ lat: drums[2].lat, isDouble: true }, 8.5] },
      { t: m.trainB + u(30), lats: [-6, -2, 2, 6] },
    ],
    noCoins: [[m.loop, m.loopOut]],
    extraCoins: Array.from({ length: 8 }, (_, i) => ({ t: m.loop + u(12 + i * 20), lat: 0 })),
    cross, gap0, gap1,
    hazards: [
      ...[0, 1, 2, 3].map((i) => ({ type: 'train', t: cross, radius: i ? 3.4 : 4, at: (time) => train(time, i), model: () => trainCar(i) })),
      { type: 'tail', t: m.trainB + u(48), radius: 1.8, at: (time) => ({ lat: 13.5 - 11 * Math.max(0, Math.sin(time * 0.9)) ** 0.7, y: 1.4 }), model: () => new THREE.Group() },
      ...[[m.table + u(24), 0], [m.boxTurn + u(50), 2.4]].map(([t, ph], i) => ({
        type: 'robot', t, radius: 1.7, model: () => windUpRobot(i ? 0x22a84a : 0x1f7ae0),
        at: (time) => ({ lat: Math.sin(time * 0.95 + ph) * 6 }),
        animate: (mesh, time) => { mesh.rotateY(Math.cos(time * 0.95 + ph) > 0 ? Math.PI / 2 : -Math.PI / 2); mesh.rotateZ(Math.sin(time * 11) * 0.09); },
      })),
      { type: 'ball', t: m.shelf + u(48), radius: 2.6, at: (time) => ({ lat: Math.sin(time * 1.1) * 8, y: 2.6 + Math.abs(Math.sin(time * 3.3)) * 2 }), model: () => beachBall(2.6), animate: (mesh, time) => mesh.rotateZ(-Math.sin(time * 1.1) * 3.4) },
    ],
  };
}

// --- Toys ---------------------------------------------------------------------
function toyDrum(a, b) {
  return toy((k) => {
    k.cyl(5, 5, 5.4, a, mat(0, -5.6, 0), { seg: 24 });
    k.cyl(5.3, 5.3, 0.8, b, mat(0, -5.8, 0), { seg: 24 }).cyl(5.3, 5.3, 0.8, b, mat(0, -0.8, 0), { seg: 24 });
    k.cyl(4.7, 4.7, 0.3, 0xfff6df, mat(0, -0.15, 0), { seg: 24, ao: 0 });
    for (let i = 0; i < 12; i++) {
      const p = (n, y) => new THREE.Vector3(Math.cos(n * 0.5236) * 5.1, y, Math.sin(n * 0.5236) * 5.1);
      k.rod(p(i, -5), p(i + 0.5, -0.8), 0.13, 0xfff6df).rod(p(i + 0.5, -0.8), p(i + 1, -5), 0.13, 0xfff6df);
    }
    k.at(mat(0, 0.18, 0), () => k.geo(new THREE.CircleGeometry(1.6, 5).rotateX(-Math.PI / 2), b, null, { ao: 0 }));
  });
}
function trainCar(i) {
  // Built to run sideways across the road, nose towards +x.
  return toy((k) => {
    const c = [0xd3222a, 0x1f7ae0, 0x22a84a, 0xffc91f][i];
    k.box(7.4, 1, 4.6, 0x2b2f3a, mat(0, 1, 0));
    [-2.5, 0, 2.5].forEach((x) => [-2.2, 2.2].forEach((z) => k.cyl(1.05, 1.05, 0.5, 0xffc91f, mat(x, 1.05, z, 0, Math.PI / 2, 0), { mid: true, seg: 14 })));
    if (i === 0) {
      k.cyl(1.8, 1.8, 4.8, c, mat(-0.6, 3.6, 0, 0, 0, -Math.PI / 2), { seg: 18, ao: 0 });
      k.cyl(1.95, 1.95, 0.6, 0xffc91f, mat(3.9, 3.6, 0, 0, 0, -Math.PI / 2), { seg: 18, ao: 0 });
      k.box(2.9, 4.6, 4.4, c, mat(-2.3, 2, 0)).box(3.6, 0.5, 5.2, 0x137a4b, mat(-2.3, 6.6, 0));
      k.cyl(0.5, 0.9, 2, 0x2b2f3a, mat(2.4, 5.2, 0)).ball(0.7, 0xffc91f, mat(0.6, 5.5, 0));
      k.ball(0.55, 0xfff6c0, mat(4.6, 3.7, 0), { glow: true });
    } else {
      k.box(6.8, 2.4, 4.4, c, mat(0, 2, 0)).box(7, 0.4, 4.7, 0xfff6df, mat(0, 4.3, 0));
      [-1.9, 0.2, 2].forEach((x, j) => k.box(1.8, 1.8 + j * 0.4, 2, BRICKS[(i + j * 2) % 6], mat(x, 4.4, (j - 1) * 0.7, j)).box(0.35, 1.9 + j * 0.4, 2.1, 0xfff6df, mat(x, 4.4, (j - 1) * 0.7, j)));
    }
  });
}
function windUpRobot(c) {
  return toy((k) => {
    [-0.8, 0.8].forEach((x) => k.box(0.9, 1.6, 1.3, 0x5b6475, mat(x, 0, 0)));
    k.box(3.2, 2.8, 2.2, c, mat(0, 1.6, 0)).box(2.2, 1.3, 0.2, 0xfff6df, mat(0, 2.4, 1.1), { ao: 0 });
    [0xe8312f, 0xffc91f, 0x22a84a].forEach((q, i) => k.ball(0.24, q, mat(-0.6 + i * 0.6, 3, 1.25), { glow: true, seg: 8 }));
    k.box(2.4, 1.9, 2, 0xc7ced9, mat(0, 4.6, 0));
    [-0.6, 0.6].forEach((x) => k.ball(0.42, 0xfff08a, mat(x, 5.7, 1), { glow: true, seg: 10 }));
    k.box(1.3, 0.24, 0.1, 0x2b2f3a, mat(0, 4.95, 1.02), { ao: 0 });
    k.cyl(0.1, 0.1, 1, 0x2b2f3a, mat(0, 6.5, 0)).ball(0.32, 0xe8312f, mat(0, 7.6, 0), { glow: true, seg: 8 });
    [-2, 2].forEach((x) => k.cyl(0.35, 0.35, 2.2, 0x5b6475, mat(x, 1.8, 0)));
    k.ring(0.7, 0.2, 0xffc91f, mat(0, 3, -1.9)).ring(0.7, 0.2, 0xffc91f, mat(0, 4.1, -1.9));
  });
}
function beachBall(r) {
  return toy((k) => k.geo(new THREE.SphereGeometry(r, 24, 14), 0xffffff, null, {
    ao: 0, tint: (x, y, z) => rgb(Math.abs(y) > r * 0.93 ? 0xffffff : [0xe8312f, 0xffffff, 0x1f7ae0, 0xffc91f, 0x22a84a, 0xffffff][Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * 6) % 6]),
  }));
}
function teddy(k, fur, bow) {
  const wee = { ao: 0, seg: 8, rows: 6 }; // a button nose needs no more, and there are dozens of bears
  k.ball(4.6, fur, mat(0, 4.6, 0, 0, 0, 0, 1, 1.08, 0.9)).ball(3, 0xf6dcb0, mat(0, 4.4, 2, 0, 0, 0, 1, 1.05, 0.75), { ao: 0 });
  k.ball(3.7, fur, mat(0, 11.4, 0.2), { ao: 0.15 }).ball(1.7, 0xf6dcb0, mat(0, 10.5, 3.1), { ao: 0 }).ball(0.65, 0x2a1a14, mat(0, 11.2, 4.6), wee);
  [-1, 1].forEach((s) => {
    k.ball(1.5, fur, mat(s * 2.9, 14.4, 0), { ao: 0 }).ball(0.85, 0xf6dcb0, mat(s * 2.9, 14.4, 1), wee);
    k.ball(0.5, 0x1a1210, mat(s * 1.35, 12.2, 3.4), wee).ball(0.16, 0xffffff, mat(s * 1.35 + 0.15, 12.4, 3.85), { glow: true, seg: 6 });
    k.ball(1.7, fur, mat(s * 4.6, 6.8, 1.2, 0, 0, s * 0.7, 1, 1.9, 1)).ball(2, fur, mat(s * 3, 1.7, 3.6, 0, 0, 0, 1, 1, 1.5));
    k.ball(1.2, 0xf6dcb0, mat(s * 3, 1.8, 6.1, 0, 0, 0, 1, 1, 0.4), wee);
    k.cone(1.1, 2.2, bow, mat(s * 1.9, 8.3, 3.4, 0, 0, s * Math.PI / 2), { mid: true, ao: 0 });
  });
  k.ball(0.7, bow, mat(0, 8.3, 3.7), wee);
}
function nutcracker(k, coat) {
  [-1.1, 1.1].forEach((x) => k.cyl(0.9, 0.8, 4.6, 0xfff6df, mat(x, 0, 0)).cyl(1, 1, 1.8, 0x15151c, mat(x, 0, 0)));
  k.cyl(2, 2.3, 5.4, coat, mat(0, 4.4, 0), { seg: 16 }).cyl(2.35, 2.35, 0.7, 0x15151c, mat(0, 5.4, 0), { seg: 16 });
  [-1, 0, 1].forEach((i) => k.ball(0.28, 0xffc91f, mat(0, 7.6 + i, 2.25), { seg: 8, ao: 0 }));
  k.cyl(1.7, 1.7, 3, 0xfbd3b6, mat(0, 9.8, 0), { seg: 16, ao: 0.1 }).box(1.7, 1, 0.3, 0xffffff, mat(0, 10, 1.6), { ao: 0 });
  k.cyl(1.9, 2, 3.4, 0x15151c, mat(0, 12.4, 0), { seg: 16 }).cyl(2.05, 2.05, 0.5, 0xffc91f, mat(0, 12.6, 0), { seg: 16 });
  k.ball(0.6, 0xe8312f, mat(0, 16, 0));
  [-1, 1].forEach((s) => {
    k.ball(0.28, 0x15151c, mat(s * 0.65, 11.7, 1.6), { seg: 8, ao: 0 });
    k.cyl(0.65, 0.75, 4.6, coat, mat(s * 2.9, 5, 0, 0, 0, -s * 0.12)).ball(1, 0xffc91f, mat(s * 2.6, 9.6, 0));
  });
}
function gift(k, w, h, d, paper, ribbon) {
  k.box(w, h, d, paper).box(w * 0.16, h * 1.01, d * 1.02, ribbon).box(w * 1.02, h * 1.01, d * 0.16, ribbon);
  [-1, 1].forEach((s) => k.ring(w * 0.13, w * 0.045, ribbon, mat(s * w * 0.12, h + w * 0.09, 0, 0, 0, s * 0.6), { ao: 0, seg: 14 }));
}
function catBody(k) {
  const fur = 0xe58a35, dark = 0xb65f1c, cream = 0xffe7c4;
  const stripes = (x, y, z, b) => (Math.sin(x * 0.55 + Math.sin(z * 0.2) * 0.8) > 0.55 && y > -6 ? rgb(dark) : b);
  // Curled up asleep, head towards the road.
  k.geo(new THREE.SphereGeometry(20, 32, 20), fur, mat(0, 13, 0, 0, 0, 0, 1.35, 0.82, 1), { tint: stripes, ao: 0.4 });
  k.geo(new THREE.SphereGeometry(12, 24, 16), fur, mat(-19, 14, 9, 0, 0, 0, 1, 0.86, 1), { tint: stripes, ao: 0.3 });
  k.ball(4.2, cream, mat(-24, 10.5, 18, 0, 0, 0, 1.1, 0.75, 0.8), { ao: 0 }).ball(4.2, cream, mat(-17.5, 10.5, 19, 0, 0, 0, 1.1, 0.75, 0.8), { ao: 0 });
  k.ball(1.2, 0xe2557a, mat(-21, 13.4, 21.3), { ao: 0 });
  [[-27.5, 8], [-12.5, 11]].forEach(([x, z]) => {
    k.cone(4.4, 9, fur, mat(x, 20.5, z, 0, 0, x < -20 ? 0.3 : -0.3), { seg: 4 }).cone(2.6, 6, 0xf5a7b8, mat(x, 21, z + 1.6, 0, 0, x < -20 ? 0.3 : -0.3), { seg: 4, ao: 0 });
  });
  [-25.5, -15.5].forEach((x) => k.ring(2.1, 0.32, 0x3a1c0a, mat(x, 16.8, 19.6 + (x > -20 ? 0.6 : 0), 0, 0.1, Math.PI), { arc: Math.PI, ao: 0, seg: 12 }));
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    k.rod(new THREE.Vector3(-21 + s * 5, 10.5 - i, 20), new THREE.Vector3(-21 + s * 15, 12 - i * 2.4, 23), 0.12, 0xffffff);
  }
  k.ball(5, cream, mat(-10, 3.4, 20, 0, 0, 0, 1.7, 0.7, 0.8)).ball(5, cream, mat(-27, 3.4, 18, 0, 0, 0, 1.5, 0.7, 0.8));
  // Santa hat, not optional.
  k.at(mat(-17, 24, 7, 0.4, 0.12, -0.3), () => {
    k.cyl(6, 5.6, 2.6, 0xffffff, null, { seg: 18, ao: 0 }).cone(5.4, 11, 0xd3222a, mat(0, 2, 0, 0, 0, -0.35), { seg: 16, ao: 0.1 }).ball(2.1, 0xffffff, mat(4.6, 12, 0), { ao: 0 });
  });
}

// --- The shop -------------------------------------------------------------------
/** A table top or shelf with holes cut wherever the road needs to pass through it. */
function slab(k, samples, { x0, x1, z0, z1, y, h, color, under }) {
  const N = 4;
  const cuts = samples.filter((s) => s.pos.y < y + h + 0.6 && s.pos.y > y - 14);
  const cols = Math.ceil((x1 - x0) / N), rows = Math.ceil((z1 - z0) / N);
  const w = (x1 - x0) / cols, d = (z1 - z0) / rows;
  for (let r = 0; r < rows; r++) {
    const z = z0 + (r + 0.5) * d;
    let from = -1;
    for (let c = 0; c <= cols; c++) {
      const x = x0 + (c + 0.5) * w;
      const solid = c < cols && !cuts.some((s) => Math.hypot(s.pos.x - x, s.pos.z - z) < s.wallHW + 6);
      if (solid && from < 0) from = c;
      if (!solid && from >= 0) {
        const len = (c - from) * w, mx = x0 + from * w + len / 2;
        k.box(len, h, d, color, mat(mx, y, z), { ao: 0 }).box(len, 0.2, d, under, mat(mx, y - 0.25, z), { glow: true });
        from = -1;
      }
    }
  }
}

function decorate(ctx) {
  const { kit: k, m, u, on, upright, point, add, glow, samples, onUpdate, onLap, onLocal, track, spec } = ctx;
  const rng = makeRng(2412);
  const pick = (a) => a[Math.floor(rng() * a.length)];
  const X = 420, Z = 285, H = 232;

  // Floorboards
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(X * 2, Z * 2).rotateX(-Math.PI / 2).translate(0, -0.4, 0),
    lambert(canvasTexture(512, 512, (c, w, h) => {
      for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) {
        c.fillStyle = ['#a8683c', '#9c5f35', '#b27344', '#a2643a'][(i * 3 + j) % 4];
        c.fillRect(i * 64, j * 256 + (i % 2) * 90 - 90, 64, 256); c.fillRect(i * 64, j * 256 + (i % 2) * 90 + 166, 64, 256);
        c.strokeStyle = 'rgba(60,28,10,0.45)'; c.lineWidth = 3; c.strokeRect(i * 64, j * 256 + (i % 2) * 90 - 90, 64, 256);
      }
    }))
  );
  floor.material.map.repeat.set(9, 6);
  add(floor);

  // Walls, ceiling and four storeys of stock
  const wall = 0x3f6f8f;
  k.far = true; // coarser balls and cylinders for stock nobody gets close to
  [[0, -Z, 0, X], [0, Z, Math.PI, X], [-X, 0, Math.PI / 2, Z], [X, 0, -Math.PI / 2, Z]].forEach(([x, z, ry, half], side) => {
    k.at(mat(x, 0, z, ry), () => {
      for (let i = -half; i < half; i += 60) k.box(60, H, 2, (i / 60) & 1 ? wall : 0x47799b, mat(i + 30, 0, -2), { ao: 0.2 });
      k.box(half * 2, 5, 3, 0xfff6df, mat(0, 0, 0));
      if (side === 1) return; // the shop window side is dressed separately
      [28, 70, 114, 160].forEach((y, row) => {
        k.box(half * 2, 3, 40, 0xe9c48f, mat(0, y, 20));
        for (let i = -half; i <= half; i += 105) k.box(4, 44, 40, 0xd8ae74, mat(i, y - 41, 20));
        for (let p = -half + 14; p < half - 14;) {
          const w = 13 + rng() * 15;
          const h = 14 + rng() * 20;
          const kind = rng();
          k.at(mat(p + w / 2, y + 3, 24 + rng() * 6, (rng() - 0.5) * 0.24), () => {
            if (kind < 0.16) k.at(mat(0, 0, 4, 0, 0, 0, 1.5), () => teddy(k, pick([0xb9713a, 0xe6b980, 0x8a5a33, 0xf3f0ea]), pick(BRICKS)));
            else if (kind < 0.24) k.at(mat(0, 0, 0, 0, 0, 0, 1.7), () => nutcracker(k, pick([0xd3222a, 0x1f7ae0, 0x137a4b])));
            else if (kind < 0.34) gift(k, w, h * 0.8, 16, pick(BRICKS), pick([0xfff6df, 0xffc91f]));
            else if (kind < 0.42) k.ball(w * 0.42, pick(BRICKS), mat(0, w * 0.42, 0)).ring(w * 0.42, 0.8, 0xfff6df, mat(0, w * 0.42, 0));
            else {
              const c = pick(BRICKS), c2 = pick(BRICKS);
              k.box(w, h, 16, c);
              k.box(w * 0.82, h * 0.5, 0.5, 0xfff6df, mat(0, h * 0.36, 8), { ao: 0 });
              k.cyl(w * 0.2, w * 0.2, 0.7, c2, mat(-w * 0.12, h * 0.6, 8.4, 0, Math.PI / 2), { ao: 0 }).box(w * 0.3, h * 0.18, 0.8, 0x15151c, mat(w * 0.18, h * 0.46, 8.3), { ao: 0 });
              k.box(w * 0.7, h * 0.14, 0.6, 0xffc91f, mat(0, h * 0.12, 8), { ao: 0 });
            }
          });
          p += w + 3 + rng() * 5;
        }
      });
    });
  });
  k.far = false;
  k.box(X * 2, 3, Z * 2, 0x2f2145, mat(0, H, 0), { ao: 0 });

  // Shop window onto a snowy street, with someone passing over the rooftops
  const street = board(330, 150, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0a1440'); g.addColorStop(0.7, '#2c4f9e'); g.addColorStop(1, '#7ea6e0');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = '#fff9dc'; c.beginPath(); c.arc(w * 0.76, h * 0.24, h * 0.13, 0, 7); c.fill();
    for (let i = 0; i < 120; i++) { c.fillStyle = `rgba(255,255,255,${0.3 + (i % 5) * 0.14})`; const v = Math.sin(i * 12.9898) * 43758.5453; c.fillRect((v - Math.floor(v)) * w, ((i * 0.618) % 1) * h * 0.6, 3, 3); }
    for (let i = 0; i < 9; i++) {
      const x = i * (w / 9), hh = h * (0.28 + ((i * 7) % 4) * 0.05), bw = w / 9 - 5;
      c.fillStyle = ['#3b2f55', '#4a3a5e', '#33405f'][i % 3]; c.fillRect(x, h - hh, bw, hh);
      c.fillStyle = '#eef5ff'; c.beginPath(); c.moveTo(x - 6, h - hh); c.lineTo(x + bw / 2, h - hh - 46); c.lineTo(x + bw + 6, h - hh); c.fill();
      for (let q = 0; q < 4; q++) { c.fillStyle = (i + q) % 3 ? '#ffd67a' : '#26304f'; c.fillRect(x + 16 + (q % 2) * (bw * 0.45), h - hh + 20 + (q >> 1) * 46, bw * 0.26, 30); }
    }
    c.fillStyle = '#eef5ff'; c.fillRect(0, h - 26, w, 26);
    // Sleigh across the moon
    c.fillStyle = '#0b1230';
    const sx = w * 0.7, sy = h * 0.22;
    for (let i = 0; i < 4; i++) { c.fillRect(sx + i * 34, sy - i * 5, 20, 8); c.fillRect(sx + 17 + i * 34, sy - 9 - i * 5, 7, 9); c.fillRect(sx + 2 + i * 34, sy + 7 - i * 5, 3, 9); c.fillRect(sx + 15 + i * 34, sy + 7 - i * 5, 3, 9); }
    c.fillRect(sx - 62, sy - 2, 44, 16); c.fillRect(sx - 52, sy - 16, 16, 16); c.fillRect(sx - 18, sy + 4, 24, 2);
  }, { px: 3.1 });
  street.material.transparent = false; // drawn first, so the visitor at the glass always lands on top
  add(street, mat(-40, 112, Z - 3, Math.PI));
  k.at(mat(-40, 34, Z - 6, Math.PI), () => {
    k.box(346, 8, 14, 0xe8312f).box(346, 8, 10, 0xe8312f, mat(0, 152, 0));
    [-169, -56, 56, 169].forEach((x) => k.box(7, 158, 8, 0xe8312f, mat(x, 0, 0)));
  });
  const sign = board(210, 34, (c, w, h) => {
    c.fillStyle = '#d3222a'; c.fillRect(0, 0, w, h); c.strokeStyle = '#ffd86b'; c.lineWidth = 12; c.strokeRect(10, 10, w - 20, h - 20);
    c.fillStyle = '#fff6df'; fitText(c, 'LIVI TOYS · CLOSED · SEE YOU BOXING DAY', w / 2, h / 2 + 3, w - 70, 90);
  }, { px: 5 });
  add(sign, mat(-40, 210, Z - 14, Math.PI));

  // Pendant lamps and swags of fairy lights
  for (let x = -300; x <= 300; x += 150) for (let z = -170; z <= 170; z += 170) {
    k.cyl(0.6, 0.6, 26, 0x2b2f3a, mat(x, H - 26, z)).cone(15, 13, 0x137a4b, mat(x, H - 38, z), { seg: 20 }).ball(6, 0xfff0b8, mat(x, H - 38, z), { glow: true });
    glow(new THREE.Vector3(x, H - 41, z), 0xffc978, 90);
  }
  const bulbs = [];
  for (let s = 0; s < 6; s++) {
    const z = -230 + s * 92;
    for (let i = 0; i < 44; i++) {
      const x = -X + (i / 43) * X * 2;
      const y = 196 - Math.abs(Math.sin((i / 43) * Math.PI * 4)) * 26;
      bulbs.push(new THREE.Vector3(x, y, z + Math.sin(i) * 3));
    }
  }
  const bulbGeo = new THREE.SphereGeometry(1.9, 8, 6);
  const bulbMesh = new THREE.InstancedMesh(bulbGeo, new THREE.MeshBasicMaterial(), bulbs.length);
  bulbs.forEach((p, i) => { bulbMesh.setMatrixAt(i, new THREE.Matrix4().setPosition(p)); bulbMesh.setColorAt(i, rgb(BRICKS[i % 6])); });
  bulbMesh.frustumCulled = false;
  add(bulbMesh);
  let party = 1;
  let tick = -1;
  const lit = BRICKS.map((c) => rgb(c).multiplyScalar(1.5));
  const dim = BRICKS.map((c) => rgb(c).multiplyScalar(0.25));
  onLap((lap) => { party = lap; });
  onUpdate((_, time) => {
    const n = Math.floor(time * (party >= 3 ? 9 : 2.5));
    if (n === tick) return;
    tick = n;
    for (let i = 0; i < bulbs.length; i++) bulbMesh.setColorAt(i, ((i + n) % 3 ? lit : dim)[i % 6]);
    bulbMesh.instanceColor.needsUpdate = true;
  });

  // Start: pencil gantry, building-brick banner, and a crowd of toys
  k.at(on(0), () => {
    [-19, 19].forEach((x, i) => {
      k.cyl(1.9, 1.9, 21, i ? 0x1f7ae0 : 0xffc91f, mat(x, -1, 0), { seg: 6 }).cone(1.9, 4.4, 0xf3cf9c, mat(x, 20, 0), { seg: 6, ao: 0 }).cone(0.7, 1.7, 0x15151c, mat(x, 22.8, 0), { seg: 6, ao: 0 });
    });
    k.box(46, 3.4, 1.4, 0xf3cf6a, mat(0, 14.6, 0));
    for (let i = 0; i <= 44; i++) k.box(0.14, i % 5 ? 1 : 1.9, 0.1, 0x3a2410, mat(-22 + i, 14.7, 0.75), { ao: 0 });
    'TOYNIGHT'.split('').forEach((_, i) => k.box(4.4, 4.4, 4, BRICKS[i % 6], mat(-15.8 + i * 4.5, 18, 0, 0, 0, (i % 3 - 1) * 0.05)));
  });
  const letters = board(36.4, 4.2, (c, w, h) => {
    'TOYNIGHT'.split('').forEach((ch, i) => { c.fillStyle = '#ffffff'; fitText(c, ch, (i + 0.5) * (w / 8), h / 2 + 4, w / 9, h * 0.9); });
  }, { px: 26 });
  add(letters, on(0).multiply(mat(0, 20.2, 2.12)));

  const crowd = [new Kit(), new Kit()];
  for (let i = 0; i < 26; i++) {
    const side = i % 2 ? 1 : -1;
    const t = -0.022 + (i >> 1) * 0.0052;
    crowd[i % 4 < 2 ? 0 : 1].at(on((t + 1) % 1, side * (22 + (i % 3) * 3), -2).multiply(mat(0, 0, 0, -side * Math.PI / 2, 0, 0, 0.62 + (i % 4) * 0.08)), (c) => {
      if (i % 5 === 2) nutcracker(c, i % 2 ? 0xd3222a : 0x1f7ae0);
      else teddy(c, [0xb9713a, 0xe6b980, 0x8a5a33, 0xf3f0ea][i % 4], BRICKS[i % 6]);
    });
  }
  const fans = crowd.map((c) => add(c.build()));
  onUpdate((_, time) => fans.forEach((f, i) => { f.position.y = Math.abs(Math.sin(time * (party >= 3 ? 7 : 4.4) + i * 1.6)) * (party >= 3 ? 2.6 : 1.4); }));

  // Play-mat town: brick houses and trees inside the first bend
  for (let i = 0; i < 46; i++) {
    const t = i < 20 ? i * 0.006 : 0.905 + (i - 20) * 0.0036;
    const side = i % 2 ? 1 : -1;
    const d = 38 + rng() * 34;
    if (Math.min(...samples.filter((_, q) => q % 6 === 0).map((s) => s.pos.distanceTo(point(t % 1, side * d)))) < 28) continue;
    const p = point(t % 1, side * d);
    k.at(mat(p.x, 0, p.z, Math.floor(rng() * 4) * Math.PI / 2 + 0.2), () => {
      if (rng() < 0.45) {
        k.cyl(1.2, 1.2, 5, 0x8a5a33);
        [0, 1, 2].forEach((q) => k.cone(6 - q * 1.5, 7, [0x22a84a, 0x2ebd58, 0x3ad068][q], mat(0, 4 + q * 4.2, 0), { seg: 8 }));
        return;
      }
      const c = pick(BRICKS), floors = 2 + Math.floor(rng() * 3);
      for (let f = 0; f < floors; f++) {
        k.box(16, 5.6, 12, f % 2 ? 0xfff6df : c, mat(0, f * 5.6, 0));
        [-4.5, 0, 4.5].forEach((x) => k.box(2.6, 3, 0.4, 0xffe48a, mat(x, f * 5.6 + 1.4, 6), { glow: true }));
      }
      for (let q = 0; q < 6; q++) k.cyl(1.5, 1.5, 1.1, c, mat(-5 + (q % 3) * 5, floors * 5.6, q < 3 ? -3 : 3));
    });
  }

  // Checkout: till, scanner arch and belt frame
  k.at(upright((m.belt + m.till) / 2 + u(8), 38, 0), () => {
    k.box(34, 26, 26, 0xc7ced9).box(30, 14, 3, 0x1a2130, mat(0, 28, 6, 0, -0.3)).box(40, 3, 30, 0xe8312f, mat(0, 25, 0));
    for (let i = 0; i < 12; i++) k.box(3.4, 1.2, 3.4, i % 5 ? 0xfff6df : 0x22a84a, mat(-9 + (i % 4) * 5, 28, 14 - Math.floor(i / 4) * 0.1 - 8 + Math.floor(i / 4) * 5));
  });
  const till = board(27, 11, (c, w, h) => { c.fillStyle = '#062b18'; c.fillRect(0, 0, w, h); c.fillStyle = '#5dffa0'; fitText(c, 'TOTAL £12.24', w / 2, h / 2, w - 30, 120, 'monospace'); }, { px: 24 });
  add(till, upright((m.belt + m.till) / 2 + u(8), 38, 35).multiply(mat(0, 0, 8.6, 0, -0.3)));
  k.at(on(m.belt + u(34)), () => {
    [-15, 15].forEach((x) => k.box(3, 17, 5, 0x5b6475, mat(x, -3, 0)));
    k.box(33, 3.4, 5, 0x5b6475, mat(0, 13, 0)).box(26, 0.5, 0.5, 0xff2020, mat(0, 12.6, 2), { glow: true });
  });
  glow(point(m.belt + u(34), 0, 12), 0xff3030, 26);
  for (let i = 0; i < 3; i++) k.at(on(m.belt + u(18 + i * 34), i % 2 ? 9 : -9, -7), () => k.box(3, 60, 3, 0x5b6475, mat(0, -52, 0)));

  // Craft table: the stunt track is taped down across it
  const tb = new THREE.Box3();
  samples.forEach((s) => { if (s.t > m.table && s.t < m.spring) tb.expandByPoint(s.pos); });
  const tc = tb.getCenter(new THREE.Vector3());
  const tw = tb.max.x - tb.min.x + 62, td = tb.max.z - tb.min.z + 62;
  slab(k, samples, { x0: tc.x - tw / 2, x1: tc.x + tw / 2, z0: tc.z - td / 2, z1: tc.z + td / 2, y: 26, h: 4, color: 0xe9c48f, under: 0x241c4a });
  // Fairy lights strung underneath, for the run back below
  for (let i = 0; i < 90; i++) {
    const x = tc.x + ((i % 15) / 14 - 0.5) * (tw - 16), z = tc.z + (Math.floor(i / 15) / 5 - 0.5) * (td - 20);
    if (samples.some((s) => Math.abs(s.pos.y - 24) < 14 && Math.hypot(s.pos.x - x, s.pos.z - z) < s.wallHW + 5)) continue;
    const y = 20 - Math.abs(Math.sin(i * 0.9)) * 2;
    k.ball(0.9, BRICKS[i % 6], mat(x, y, z), { glow: true, seg: 7 });
    if (i % 2) glow(new THREE.Vector3(x, y, z), BRICKS[i % 6], 7);
  }
  spec.tableBox = {
    x0: tc.x - tw / 2, x1: tc.x + tw / 2, z0: tc.z - td / 2, z1: tc.z + td / 2,
    cut: (x, z) => samples.some((s) => Math.abs(s.pos.y - 24) < 14 && Math.hypot(s.pos.x - x, s.pos.z - z) < s.wallHW + 9),
  };
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => k.cyl(5, 6, 26, 0xc99a5e, mat(tc.x + a * (tw / 2 - 10), 0, tc.z + b * (td / 2 - 10))));
  const onTable = (t, lat) => { const p = point(t, lat); return mat(p.x, 30, p.z, rng() * 6); };
  [[0.137, -30], [0.15, -34], [0.29, 34], [0.3, 30], [0.31, 32], [0.17, 30]].forEach(([t, lat], i) => k.at(onTable(t, lat), () => {
    if (i % 3 === 0) { k.cyl(5, 5, 13, BRICKS[i % 6]); for (let q = 0; q < 7; q++) k.cyl(0.8, 0.8, 16 + (q % 3) * 3, BRICKS[(q + 1) % 6], mat(Math.cos(q) * 2.8, 2, Math.sin(q) * 2.8, 0, 0.12, 0.1), { seg: 6 }); }
    else if (i % 3 === 1) k.at(mat(0, 0, 0, 0, 0, 0, 1.3), () => teddy(k, 0xe6b980, 0x1f7ae0));
    else gift(k, 14, 10, 12, 0x9b4de0, 0xffc91f);
  }));
  // Loop scaffolding and a proper stunt sign
  const top = point(m.loop + (m.loopOut - m.loop) / 2, 0);
  k.at(upright(m.loop, 0, 0), () => {
    [[-15, -30], [-15, 30], [49, -30], [49, 30]].forEach(([x, z]) => k.rod(new THREE.Vector3(x, 0, z), new THREE.Vector3(x < 0 ? 1 : 33, 40, z * 0.5), 1.1, 0x1f7ae0));
  });
  const loopSign = board(34, 12, (c, w, h) => { c.fillStyle = '#1f7ae0'; c.fillRect(0, 0, w, h); c.strokeStyle = '#ffc91f'; c.lineWidth = 18; c.strokeRect(9, 9, w - 18, h - 18); c.fillStyle = '#fff'; fitText(c, 'LOOP THE LOOP!', w / 2, h / 2 + 4, w - 60, 150); }, { px: 22 });
  add(loopSign, mat(top.x, top.y + 12, top.z, Math.atan2(-samples[Math.floor(m.loop * 900)].tangent.x, -samples[Math.floor(m.loop * 900)].tangent.z)));

  // Jack-in-the-box: the snowman on the spring kicks you up to the top shelf
  k.at(on(m.spring + u(10)), () => {
    k.box(44, 3, 20, 0xe8312f, mat(0, -3.4, 0));
    [-1, 1].forEach((s) => {
      k.box(4, 20, 24, 0x9b4de0, mat(s * 19, -4, 0)).box(4.4, 3, 24.4, 0xffc91f, mat(s * 19, 15, 0));
      for (let i = 0; i < 3; i++) k.ball(1.4, 0xffc91f, mat(s * 16.9, 3 + i * 4.6, 0), { ao: 0 });
    });
  });
  const jack = toy((q) => {
    for (let i = 0; i < 9; i++) q.ring(4.4, 0.6, i % 2 ? 0xe8312f : 0xfff6df, mat(0, i * 2.2, 0, 0, Math.PI / 2 + 0.1), { ao: 0, seg: 20 });
    q.ball(8, 0xffffff, mat(0, 26, 0)).cone(1.3, 7, 0xf97316, mat(0, 25.5, 10, 0, Math.PI / 2), { mid: true, ao: 0 });
    [-1, 1].forEach((s) => q.ball(1.2, 0x15151c, mat(s * 2.7, 28.4, 7), { ao: 0 }).ball(1.3, 0xf5a7b8, mat(s * 4.6, 24.5, 6.2), { ao: 0 }));
    for (let i = -2; i <= 2; i++) q.ball(0.6, 0x15151c, mat(i * 1.4, 21.6 + i * i * 0.35, 6.6), { ao: 0, seg: 8 });
    q.cyl(9, 9, 1.6, 0x15151c, mat(0, 32, 0), { seg: 20 }).cyl(5.6, 5.6, 9, 0x15151c, mat(0, 33, 0), { seg: 20 }).cyl(5.8, 5.8, 1.8, 0xd3222a, mat(0, 33.6, 0), { seg: 20 });
  });
  add(jack, on(m.spring + u(12), -31, -3));
  onUpdate((_, time) => { jack.scale.y = 1 + Math.sin(time * 3.4) * 0.16; jack.rotation.z = Math.sin(time * 1.9) * 0.1; });
  // Stars tracing the flight up to the shelf
  for (let i = 1; i < 8; i++) {
    const f = i / 8;
    const p = point(m.spring + u(8) + (m.shelf - m.spring) * f, 0, Math.sin(f * Math.PI) * 26 + 2);
    [-9, 9].forEach((x) => { const q = p.clone().addScaledVector(samples[Math.floor((m.spring + 0.01) * 900)].right, x); k.rock(1.5, 0xfff08a, mat(q.x, q.y, q.z), { glow: true }); glow(q, 0xffd34d, 9); });
  }

  // Top shelf: a freestanding bookcase, with giant toys watching the race go by
  const sb = new THREE.Box3();
  samples.forEach((s) => { if (s.t > m.shelf - u(4) && s.t < m.slide) sb.expandByPoint(s.pos); });
  const sc = sb.getCenter(new THREE.Vector3());
  const sw = sb.max.x - sb.min.x + 56, sd = sb.max.z - sb.min.z + 56;
  [77, 37].forEach((y) => slab(k, samples, { x0: sc.x - sw / 2, x1: sc.x + sw / 2, z0: sc.z - sd / 2, z1: sc.z + sd / 2, y, h: 3, color: 0xc48549, under: 0x6b3f24 }));
  [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1], [0, -1]].forEach(([a, b]) => k.box(6, 80, 6, 0xa96c35, mat(sc.x + a * (sw / 2 - 4), 0, sc.z + b * (sd / 2 - 4))));
  for (let i = 0; i < 12; i++) k.at(mat(sc.x - sw / 2 + 16 + i * (sw - 30) / 11, 40, sc.z + sd / 2 - 18, Math.PI + (rng() - 0.5) * 0.4), () => {
    if (i % 2) k.box(11 + rng() * 5, 20 + rng() * 12, 14, pick(BRICKS)).box(9, 9, 0.6, 0xfff6df, mat(0, 6, 7.2)); else k.at(mat(0, 0, 0, 0, 0, 0, 1.4), () => teddy(k, pick([0xb9713a, 0x8a5a33]), pick(BRICKS)));
  });
  [[m.shelf + u(18), 29, 1.9], [m.shelf + u(66), 31, 1.6], [m.shelfTurn + u(34), 32, 2.1], [m.shelfTurn + u(78), 31, 1.7]].forEach(([t, lat, s], i) => k.at(upright(t, lat, -0.8).multiply(mat(0, 0, 0, -Math.PI / 2, 0, 0, s)), () => (i % 2 ? nutcracker(k, 0xd3222a) : teddy(k, [0xf3f0ea, 0, 0xb9713a][i], 0xe8312f))));
  [[m.shelf + u(40), -30], [m.shelfTurn + u(10), -34]].forEach(([t, lat], i) => k.at(upright(t, lat, -0.8), () => gift(k, 20, 17, 18, i ? 0x1f7ae0 : 0x22a84a, 0xfff6df)));

  // Helter-skelter
  const h0 = point(m.slide, -66);
  k.at(mat(h0.x, 0, h0.z), () => {
    for (let i = 0; i < 12; i++) k.cyl(44 - i * 0.7, 43.4 - i * 0.7, 9, i % 2 ? 0xfff6df : 0x1f7ae0, mat(0, i * 9, 0), { seg: 28, ao: 0.1 });
    k.cyl(47, 47, 4, 0xffc91f, mat(0, 108, 0), { seg: 28 }).cone(48, 34, 0xe8312f, mat(0, 112, 0), { seg: 28, ao: 0.15 }).ball(4, 0xffc91f, mat(0, 148, 0));
    for (let i = 0; i < 28; i++) k.ball(1.3, i % 2 ? 0xfff08a : 0xff8bd0, mat(Math.cos(i * 0.2244) * 48, 110, Math.sin(i * 0.2244) * 48), { glow: true, seg: 6 });
  });
  for (let i = 0; i < 9; i++) {
    const t = m.slide + (m.house - m.slide) * (0.06 + i * 0.1);
    const p = point(t, 17.6); // outside the gutter the ducks ride in
    k.cyl(1.3, 1.3, p.y + 8, 0xffc91f, mat(p.x, 0, p.z));
    k.ball(1.7, BRICKS[i % 6], mat(p.x, p.y + 9, p.z), { glow: true, seg: 8 });
    glow(new THREE.Vector3(p.x, p.y + 9, p.z), BRICKS[i % 6], 14);
  }

  // Doll's house: in through the front door, out through the back
  const dh = upright(m.house + u(33), 0, -21);
  k.at(dh, () => {
    const pink = 0xf59ac1, cream = 0xfff0dc;
    [31, -31].forEach((z) => {
      [-1, 1].forEach((s) => {
        k.box(30, 58, 2.4, pink, mat(s * 30, 0, z), { ao: 0.2 });
        [[24, 36], [36, 36], [36, 14], [24, 14]].forEach(([x, y]) => k.box(8, 11, 3, cream, mat(s * x, y, z)).box(6.4, 9.4, 3.4, 0xffd67a, mat(s * x, y + 0.8, z), { glow: true }));
      });
      k.box(30, 20, 2.4, pink, mat(0, 40, z), { ao: 0 }).box(33, 3, 4, cream, mat(0, 38, z));
      const gable = new THREE.Shape([new THREE.Vector2(-45, 0), new THREE.Vector2(45, 0), new THREE.Vector2(0, 17)]);
      k.geo(new THREE.ExtrudeGeometry(gable, { depth: 2.4, bevelEnabled: false }).translate(0, 58, z - 1.2), pink, null, { ao: 0 });
    });
    [-1, 1].forEach((s) => k.box(2.4, 58, 62, 0xf7c6d5, mat(s * 45, 0, 0)).box(50, 2.4, 70, 0x7c4fc4, mat(s * 23, 65.8, 0, 0, 0, -s * 0.36), { mid: true, ao: 0 }));
    [-1, 1].forEach((s) => k.box(24, 1.6, 60, cream, mat(s * 32, 39, 0)));
    // Rooms either side of the hall
    k.box(16, 5, 12, 0x1f7ae0, mat(-32, 21, -12)).box(16, 8, 3, 0x1558a8, mat(-32, 21, -18)).box(9, 1, 9, 0x8a5a33, mat(-28, 26, 8)).cyl(0.8, 0.8, 5, 0x8a5a33, mat(-28, 21, 8));
    k.box(12, 5, 20, 0xffc91f, mat(33, 21, -8)).box(12, 2, 6, 0xffffff, mat(33, 26, -15)).box(12, 11, 2, 0x8a5a33, mat(33, 21, -18));
    k.box(10, 14, 6, 0x137a4b, mat(33, 21, 16));
    k.cyl(0.5, 0.5, 9, 0xd9a441, mat(0, 49, 0)).ball(3, 0xfff0b8, mat(0, 48, 0), { glow: true });
  });
  glow(new THREE.Vector3(0, 48, 0).applyMatrix4(dh), 0xffc978, 46);

  // Present-box tunnel on the bend after it
  for (let i = 0; i < 5; i++) {
    const t = m.piano - u(66 - i * 13);
    k.at(on(t), () => {
      const c = BRICKS[(i * 2 + 1) % 6];
      [-1, 1].forEach((s) => k.box(4, 20, 12.4, c, mat(s * 15.5, -3, 0)));
      k.box(35, 4, 12.4, c, mat(0, 17, 0)).box(5, 4.4, 12.8, 0xfff6df, mat(0, 17, 0));
      [-1, 1].forEach((s) => k.box(4.4, 20.4, 3, 0xfff6df, mat(s * 15.5, -3, 0)));
    });
  }

  // Upright piano: the road is its keyboard
  const keyT0 = m.piano, keyT1 = m.drumIn;
  k.at(on((keyT0 + keyT1) / 2, -30, -10), () => {
    const L = (keyT1 - keyT0) * ctx.total * 0.92;
    k.box(24, 62, L, 0x5a1f16, null, { ao: 0.2 }).box(27, 3, L + 4, 0xd9a441, mat(0, 62, 0)).box(1, 26, L * 0.8, 0x7a2d20, mat(12.2, 28, 0), { ao: 0 });
    [-1, 1].forEach((s) => k.box(15, 22, 7, 0x5a1f16, mat(4, 0, s * (L / 2 + 5))).cyl(1.4, 1.4, 10, 0xd9a441, mat(14, 62, s * L * 0.34)).ball(2.4, 0xffb04a, mat(14, 74, s * L * 0.34, 0, 0, 0, 0.6, 1.5, 0.6), { glow: true }));
  });
  const sheet = board(56, 24, (c, w, h) => {
    c.fillStyle = '#fffbea'; c.fillRect(0, 0, w, h); c.fillStyle = '#2a1a14'; fitText(c, 'JINGLE BELLS', w / 2, 44, w * 0.7, 56, 'Georgia, serif');
    c.strokeStyle = '#2a1a14'; c.lineWidth = 3;
    [110, 220].forEach((y) => { for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(30, y + i * 16); c.lineTo(w - 30, y + i * 16); c.stroke(); } });
    [4, 4, 4, 4, 4, 4, 4, 2, 6, 5, 4].forEach((n, i) => [110, 220].forEach((y) => { const nx = 70 + i * ((w - 130) / 10), ny = y + 66 - n * 8; c.beginPath(); c.ellipse(nx, ny, 12, 9, -0.3, 0, 7); c.fill(); c.fillRect(nx + 9, ny - 44, 4, 44); }));
  }, { px: 14 });
  add(sheet, on((keyT0 + keyT1) / 2, -30, 34).multiply(mat(13.2, 0, 0, Math.PI / 2)));
  const pressed = new THREE.Mesh(new THREE.PlaneGeometry(20, KEY * 0.92).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0, depthWrite: false }));
  add(pressed);
  // Play along: each key you roll over sounds the next note of the carol.
  const JINGLE = [659, 659, 659, 659, 659, 659, 659, 784, 523, 587, 659, 698, 698, 698, 698, 698, 659, 659, 659, 659, 587, 587, 659, 587, 784];
  let lastKey = -1, note = 0;
  onLocal((r, audio) => {
    pressed.material.opacity *= 0.93;
    if (r.t < keyT0 || r.t >= keyT1) { lastKey = -1; return; }
    const key = Math.floor((r.t * ctx.total) / KEY);
    if (key === lastKey || r.airborne) return;
    if (key < lastKey) return;
    lastKey = key;
    audio?.playPianoKey?.(JINGLE[note++ % JINGLE.length]);
    const mm = on(((key + 0.5) * KEY) / ctx.total, 0, 0.12);
    mm.decompose(pressed.position, pressed.quaternion, pressed.scale);
    pressed.material.color.set(BRICKS[note % 6]);
    pressed.material.opacity = 0.85;
  });

  // Ball pit, drums and the ruler bridge
  const pit = on((spec.gap0 + spec.gap1) / 2, 0, 0);
  const pitL = (spec.gap1 - spec.gap0) * ctx.total;
  k.at(pit, () => {
    [-1, 1].forEach((s) => k.box(5, 9, pitL + 6, 0x19b5c9, mat(s * 24, -9, 0)).box(5.6, 1.4, pitL + 7, 0xfff6df, mat(s * 24, 0, 0)));
    k.box(7.8, 0.7, pitL + 8, 0xf3cf6a, mat(8.5, -0.72, 0), { ao: 0 });
    for (let i = 0; i <= pitL; i += 2) k.box(i % 10 ? 1.4 : 3, 0.06, 0.24, 0x3a2410, mat(i % 10 ? 11.6 : 10.8, 0, pitL / 2 - i), { ao: 0 });
    for (let i = 0; i < 360; i++) k.ball(2.1, BRICKS[i % 6], mat((rng() - 0.5) * 43, -7.6 + rng() * 1.8, (rng() - 0.5) * pitL), { seg: 8, rows: 6, ao: 0.2 });
  });
  add(board(26, 9, (c, w, h) => { c.fillStyle = '#ffc91f'; c.fillRect(0, 0, w, h); c.fillStyle = '#15151c'; fitText(c, '← DRUMS   RULER →', w / 2, h / 2 + 4, w - 30, 120); }, { px: 26 }), on(spec.gap0 - u(110), 0, 13));
  k.at(on(spec.gap0 - u(110)), () => [-14.4, 14.4].forEach((x) => k.cyl(0.7, 0.7, 19, 0xe8312f, mat(x, -2, 0))));

  // Train set: level crossing and two present-box tunnels
  k.at(on(spec.cross), () => {
    [-1.7, 1.7].forEach((z) => k.box(168, 0.35, 0.5, 0xc7ced9, mat(0, 0.05, z), { ao: 0 }));
    for (let x = -82; x <= 82; x += 4) k.box(1.6, 0.2, 5.4, 0x8a5a33, mat(x, Math.abs(x) < 15 ? -0.05 : -0.2, 0), { ao: 0 });
    [-1, 1].forEach((s) => {
      k.box(150 - 80, 2, 8, 0x57b56b, mat(s * 50, -2.2, 0));
      k.at(mat(s * 88, -2, 0), () => { k.box(18, 26, 24, s > 0 ? 0x22a84a : 0x9b4de0).box(18.4, 26.4, 4, 0xffc91f).box(1, 11, 8.6, 0x15101f, mat(-s * 9.1, 1.6, 0), { ao: 0 }); });
      k.cyl(0.5, 0.5, 12, 0xfff6df, mat(s * 15.5, 0, 7)).box(8, 1.3, 0.5, 0xe8312f, mat(s * 15.5, 10, 7, 0, 0, 0.7), { mid: true }).box(8, 1.3, 0.5, 0xfff6df, mat(s * 15.5, 10, 7.1, 0, 0, -0.7), { mid: true });
    });
  });
  const lamps = [-1, 1].map((s) => add(new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: 0x400808 })), on(spec.cross, s * 15.5, 7).multiply(mat(0, 0, 7.4))));
  onUpdate((_, time, __, sim) => {
    const near = track.hazards.slice(0, 4).some((h) => Math.abs(h.lat) < 60);
    lamps.forEach((l, i) => l.material.color.setHex(near && Math.floor(sim * 4) % 2 === i ? 0xff2020 : 0x400808));
  });

  // The cat. Its tail has a mind of its own.
  const ct = point(m.trainB + u(48), 50);
  const face = Math.atan2(point(m.trainB + u(48), 0).x - ct.x, point(m.trainB + u(48), 0).z - ct.z);
  const cat = add(toy(catBody), mat(ct.x, 0, ct.z, face + 0.35, 0, 0, 0.94));
  onUpdate((_, time) => { cat.scale.y = 0.94 * (1 + Math.sin(time * 1.3) * 0.025); });
  const tail = add(toy((q) => {
    for (let i = 0; i < 10; i++) q.ball(2.7 - i * 0.07, i % 3 === 2 || i === 9 ? (i === 9 ? 0xffe7c4 : 0xb65f1c) : 0xe58a35, mat(Math.sin(i * 0.5) * 1.6, 0, i / 9, 0, 0, 0, 1, 1, 0.055), { ao: 0.15 });
  }));
  const root = new THREE.Vector3(25, 5, 14).multiplyScalar(0.94).applyAxisAngle(new THREE.Vector3(0, 1, 0), face + 0.35).add(new THREE.Vector3(ct.x, 0, ct.z));
  const tailHaz = track.hazards.find((h) => h.type === 'tail');
  tail.position.copy(root);
  onUpdate(() => {
    tail.lookAt(tailHaz.worldPos);
    tail.scale.z = root.distanceTo(tailHaz.worldPos);
  });
  const zzz = add(board(16, 16, (c, w, h) => { c.fillStyle = '#ffffff'; c.strokeStyle = '#3b2450'; c.lineWidth = 12; [[0.25, 0.75, 70], [0.5, 0.48, 100], [0.76, 0.2, 130]].forEach(([x, y, s]) => { c.font = `900 ${s}px system-ui`; c.textAlign = 'center'; c.strokeText('Z', x * w, y * h + 30); c.fillText('Z', x * w, y * h + 30); }); }, { px: 24 }));
  onUpdate((_, time) => { zzz.position.set(ct.x, 40 + Math.sin(time * 1.3) * 2, ct.z); zzz.lookAt(track.focus || root); });

  lateNight(ctx);

  // Lamplight pools over the start and the shelf
  [[0.012, 0], [m.shelfTurn, 0]].forEach(([t]) => { const p = point(t); const cone = add(lightCone(10, 46, 120, 0xffd9a0, 0.09)); cone.position.set(p.x, p.y + 118, p.z); });
}

export default { def, layout, decorate };
