import * as THREE from 'three';
import { Kit, mat, board, fitText, rgb } from './kit.js';
import { makeStarShape } from './parts.js';

/**
 * Who is still up in Livi Toys on Christmas Eve: a nosy reindeer at the window, rubber ducks on the
 * helter-skelter, and the shop mice, who sing at the piano, hold the staff party under the craft
 * table and would like you not to wake the cat. All of it stands clear of the road.
 */
const HAT = 0xd3222a, CREAM = 0xfff1dc, PINK = 0xf5a7b8, INK = 0x1a1210;

/** Like the kit's model(), but one mesh each of matte and glow instead of up to eight. */
export function toy(sculpt) {
  const k = new Kit(1e5);
  k.at(mat(500, 0, 500), () => sculpt(k)); // the kit splits whatever straddles the origin, so stay clear of it
  const group = k.build();
  group.children.forEach((o) => o.geometry.translate(-500, 0, -500));
  return group;
}
const shape = (sculpt) => toy(sculpt).children[0];

/** One small shape, moved many times over: a single draw however many there are. */
function crowd(sculpt, count, tints) {
  const source = shape(sculpt);
  const mesh = new THREE.InstancedMesh(source.geometry, source.material, count);
  for (let i = 0; i < count; i++) mesh.setColorAt(i, rgb(tints[i % tints.length]));
  return mesh;
}
/** Fix the bounds up front: they are used to skip drawing, and the crowd moves about inside them. */
const bound = (mesh, centre, r) => { mesh.boundingSphere = new THREE.Sphere(centre.clone(), r); return mesh; };

function mouse(k, { fur = 0xb9b4c4, scarf = 0x22a84a, song = false, hush = false, back = true } = {}) {
  const small = { seg: 8, rows: 6, ao: 0 };
  k.ball(2.1, fur, mat(0, 2.5, 0, 0, 0, 0, 1, 1.25, 0.95), { seg: 10, rows: 8 }).ball(1.6, CREAM, mat(0, 2.4, 0.75, 0, 0, 0, 0.95, 1.2, 0.9), { ...small, seg: 10 });
  k.ball(1.75, fur, mat(0, 6.1, 0.2), { seg: 12, rows: 8, ao: 0 }).ball(1, CREAM, mat(0, 5.65, 1.55, 0, 0, 0, 1.05, 0.8, 1.05), small).ball(0.36, 0xe2557a, mat(0, 5.95, 2.6), small);
  k.ring(1.45, 0.42, scarf, mat(0, 4.6, 0.1, 0, Math.PI / 2), { ao: 0, seg: 12, tubeSeg: 5 });
  [-1, 1].forEach((s) => {
    k.ball(1.35, fur, mat(s * 1.75, 7.9, -0.1, 0, 0, 0, 1, 1, 0.3), small).ball(0.95, PINK, mat(s * 1.75, 7.9, 0.2, 0, 0, 0, 1, 1, 0.25), small);
    k.ball(0.3, INK, mat(s * 0.72, 6.6, 1.72), { seg: 6, rows: 5, ao: 0 }).ball(0.8, fur, mat(s * 0.95, 0.5, 0.9, 0, 0, 0, 1, 0.65, 1.6), small);
  });
  if (song) k.ball(0.45, 0x7a1f33, mat(0, 5.05, 2.05, 0, 0, 0, 1, 1.2, 0.8), small).box(2.6, 1.7, 0.25, HAT, mat(0, 2.9, 2.5, 0, -0.5), { ao: 0 }).box(2.2, 1.4, 0.1, 0xfffbea, mat(0, 3, 2.35, 0, -0.5), { ao: 0 });
  const arm = (a, b) => k.rod(new THREE.Vector3(...a), new THREE.Vector3(...b), 0.42, fur).ball(0.5, PINK, mat(...b), { seg: 6, rows: 5, ao: 0 });
  if (hush) { arm([-1.6, 3.9, 0.6], [-0.1, 4.9, 2.9]); arm([1.6, 3.9, 0.4], [3.2, 3.2, 1.6]); }
  else [-1, 1].forEach((s) => (song ? arm([s * 1.7, 3.8, 0.4], [s * 1.35, 3.4, 2.4]) : arm([s * 1.7, 3.8, 0.3], [s * 3.1, 6.2 - (s > 0 ? 0 : 1.6), 0.8])));
  if (back) for (let i = 0; i < 4; i++) k.rod(new THREE.Vector3(Math.sin(i * 0.9) * 1.1, 0.5 + i * 0.35, -1.7 - i), new THREE.Vector3(Math.sin((i + 1) * 0.9) * 1.1, 0.85 + i * 0.35, -2.7 - i), 0.2, PINK, { seg: 5 });
  k.at(mat(0, 7.4, 0.1, 0, -0.1, -0.22), () => k.cyl(1.25, 1.2, 0.6, 0xffffff, null, { seg: 10, ao: 0 }).cone(1.1, 2.6, HAT, mat(0, 0.5, 0), { seg: 8, ao: 0 }).ball(0.45, 0xffffff, mat(0, 3.1, 0), { seg: 6, rows: 5, ao: 0 }));
}

function duck(k) {
  const yolk = 0xffd21f, small = { seg: 8, rows: 6, ao: 0 };
  k.ball(2, yolk, mat(0, 1.5, 0, 0, 0, 0, 1, 0.78, 1.25), { seg: 12, rows: 8 }).cone(0.9, 1.8, yolk, mat(0, 1.9, -2, 0, -0.9), { seg: 6, ao: 0 });
  k.ball(1.3, yolk, mat(0, 3.7, 0.9), { seg: 12, rows: 8, ao: 0 }).ball(0.75, 0xff7a1a, mat(0, 3.5, 2.2, 0, 0, 0, 1.1, 0.4, 1), small);
  [-1, 1].forEach((s) => k.ball(0.42, 0xffffff, mat(s * 0.55, 4.15, 1.85), small).ball(0.22, INK, mat(s * 0.55, 4.15, 2.2), { seg: 6, rows: 5, ao: 0 }).ball(0.9, 0xf5b800, mat(s * 1.8, 1.8, -0.2, 0, 0, 0, 0.4, 0.8, 1.4), small));
  k.at(mat(0, 4.7, 0.8, 0, -0.1, 0.25), () => k.cyl(0.95, 0.9, 0.45, 0xffffff, null, { seg: 9, ao: 0 }).cone(0.85, 1.9, HAT, mat(0, 0.3, 0), { seg: 8, ao: 0 }).ball(0.36, 0xffffff, mat(0, 2.3, 0), { seg: 6, rows: 5, ao: 0 }));
}

function paintReindeer(c, w, h) {
  const u = w / 100; // drawn in the same units as the shop
  c.scale(u, u);
  const H = h / u;
  const blob = (x, y, rx, ry, fill, a = 0) => { c.fillStyle = fill; c.beginPath(); c.ellipse(x, y, rx, ry, a, 0, 7); c.fill(); };
  c.lineCap = 'round'; c.lineJoin = 'round';
  // Antlers, with next door's fairy lights caught in them
  for (const s of [-1, 1]) {
    c.strokeStyle = '#d9b27c'; c.lineWidth = 5.5;
    c.beginPath(); c.moveTo(50 + s * 10, 42); c.quadraticCurveTo(50 + s * 17, 24, 50 + s * 37, 7);
    c.moveTo(50 + s * 16, 28); c.lineTo(50 + s * 12, 10); c.moveTo(50 + s * 24, 18); c.lineTo(50 + s * 43, 23); c.stroke();
  }
  c.strokeStyle = '#1f5c36'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(12, 9); c.quadraticCurveTo(28, 38, 50, 27); c.quadraticCurveTo(72, 38, 88, 9); c.stroke();
  ['#ff4d4d', '#ffd34d', '#4da3ff', '#5dffa0', '#ff8bd0', '#ffd34d', '#ff4d4d', '#5dffa0'].forEach((q, i) => {
    const x = 16 + i * 9.7; blob(x, 14 + 17 * Math.sin((i + 0.6) / 8.2 * Math.PI) ** 0.6 + 1.5, 2.2, 2.9, q);
  });
  // Tartan scarf, neck, ears and a big daft face
  c.fillStyle = '#7a4a28'; c.fillRect(33, 84, 34, H - 84);
  c.fillStyle = '#b01f2e'; c.fillRect(27, 97, 46, 9);
  for (let i = 0; i < 6; i++) { c.fillStyle = i % 2 ? '#ffd34d' : '#1c5a3a'; c.fillRect(30 + i * 7.6, 97, i % 2 ? 1.1 : 3, 9); }
  c.fillStyle = '#1c5a3a'; c.fillRect(27, 100.5, 46, 2);
  for (const s of [-1, 1]) { blob(50 + s * 30, 47, 11, 5.4, '#7a4a28', s * -0.35); blob(50 + s * 30, 47.4, 7.4, 3, '#f0b7a4', s * -0.35); }
  blob(50, 60, 23, 27, '#8f5a32'); blob(50, 41, 9, 6, '#a86f40');
  for (const s of [-1, 1]) { blob(50 + s * 10.5, 53, 8.4, 9.6, '#ffffff'); c.strokeStyle = '#5b3419'; c.lineWidth = 1.8; c.beginPath(); c.moveTo(50 + s * 5, 40 - 1); c.quadraticCurveTo(50 + s * 12, 36, 50 + s * 18, 41); c.stroke(); }
  // Muzzle and nose squashed flat on the glass
  blob(50, 80, 24, 15, '#d9a873'); blob(50, 81, 20, 11.5, '#e8bf8f');
  c.strokeStyle = '#5b3419'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(38, 86); c.quadraticCurveTo(50, 95, 62, 86); c.stroke();
  blob(54, 91.4, 4.6, 3.8, '#ee7d92');
  blob(50, 74, 12.5, 9, '#e01e2b'); blob(50, 74.5, 9, 6, '#ff5a55'); blob(45.5, 70, 3.2, 1.9, '#ffe0dc', -0.4);
  // Two hooves up on the window
  for (const s of [-1, 1]) { c.strokeStyle = '#7a4a28'; c.lineWidth = 11; c.beginPath(); c.moveTo(50 + s * 33, H); c.lineTo(50 + s * 35, 92); c.stroke(); blob(50 + s * 32, 87, 4.4, 8, '#33231a'); blob(50 + s * 39, 87, 4.4, 8, '#33231a'); }
}

export function lateNight(ctx) {
  const { kit: k, m, u, on, point, add, glow, onUpdate, onLocal, track, spec, total } = ctx;
  let lively = 1;
  ctx.onLap((lap) => { lively = lap >= 3 ? 1.7 : 1; });
  const M = new THREE.Matrix4(), T = new THREE.Matrix4();
  const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler();
  /** Place instance `i` relative to `home` with a hop, a turn and a squash. */
  const pose = (mesh, i, home, y, turn, size, squash = 1) => {
    T.compose(_p.set(0, y, 0), _q.setFromEuler(_e.set(0, turn, 0)), _s.set(size, size * squash, size));
    mesh.setMatrixAt(i, M.multiplyMatrices(home, T));
  };
  const near = (from, to) => { const t = track.focusT; return from <= to ? t >= from && t <= to : t >= from || t <= to; };

  // --- Reindeer at the shop window, nose on the glass, watching you go by ---
  const Z = 285;
  const deerAt = new THREE.Vector3(-40, 87, Z - 4.4);
  const deer = add(board(100, 116, paintReindeer, { px: 6 }), mat(deerAt.x, deerAt.y, deerAt.z, Math.PI, 0, 0, 0.88));
  const eyes = new THREE.Group();
  const dot = (q, x, y, z, rx, ry, c) => q.geo(new THREE.CircleGeometry(1, 16).scale(rx, ry, 1), c, mat(x, y, z), { glow: true });
  const pupils = shape((q) => [-1, 1].forEach((s) => { dot(q, s * 10.5, 0, 0, 4.4, 5.2, INK); dot(q, s * 10.5 + 1.5, 2, 0.12, 1.4, 1.6, 0xffffff); }));
  const lids = shape((q) => [-1, 1].forEach((s) => { dot(q, s * 10.5, 0, 0, 9, 10, 0x8f5a32); dot(q, s * 10.5, -5, 0.12, 7, 0.8, 0x5b3419); }));
  lids.position.z = 0.8;
  pupils.position.z = 0.5;
  eyes.add(pupils, lids);
  eyes.position.set(0, 5, 0); // the painted eyes sit 5 above the middle of the board
  deer.add(eyes);
  glow(new THREE.Vector3(deerAt.x, deerAt.y - 16, deerAt.z - 2), 0xff3a30, 46);
  onUpdate((_, time) => {
    deer.position.y = deerAt.y + Math.sin(time * 1.7) * 1.4;
    deer.rotation.set(0, Math.PI, Math.sin(time * 0.8) * 0.035);
    const f = track.focus;
    if (f) {
      // The board faces into the shop, so its left is the shop's right
      pupils.position.x = Math.max(-3.4, Math.min(3.4, (deerAt.x - f.x) * 0.04));
      pupils.position.y = Math.max(-3.4, Math.min(3, (f.y - deerAt.y) * 0.035));
    }
    lids.visible = time % 3.7 < 0.14;
  });

  // --- Rubber ducks riding down the wall of the helter-skelter ---
  const d0 = m.slide + u(14), d1 = m.house - u(16);
  const STOPS = 96, run = (d1 - d0) * total;
  const stops = Array.from({ length: STOPS + 1 }, (_, i) => on(d0 + ((d1 - d0) * i) / STOPS, 14.2, 2));
  // Their own gutter, outside the wall, so nobody's camera ends up in a duck
  for (let i = 0; i < STOPS; i += 2) k.at(on(d0 + ((d1 - d0) * (i + 1)) / STOPS, 14.2, 2), () => k.box(3.6, 0.7, (run / STOPS) * 2.3, 0xffc91f, mat(0, -0.7, 0), { ao: 0 }));
  const flock = crowd(duck, 12, [0xffffff]);
  bound(flock, point((d0 + d1) / 2, -66), 92);
  add(flock);
  const slideDucks = (time) => {
    for (let i = 0; i < 12; i++) {
      // Three families: a big one with three wee ones close behind
      const mum = i % 4 === 0;
      const d = (((i >> 2) * (run / 3) - (i % 4) * 9 - (mum ? 0 : 2) + time * 22) % run + run) % run;
      const f = (d / run) * STOPS, n = Math.min(STOPS - 1, Math.floor(f));
      M.copy(stops[n]);
      const a = stops[n].elements, b = stops[n + 1].elements;
      for (let q = 0; q < 16; q++) M.elements[q] = a[q] + (b[q] - a[q]) * (f - n);
      const size = (mum ? 1.5 : 0.9) * Math.min(1, d / 8, (run - d) / 8);
      T.compose(_p.set(0, 0, 0), _q.setFromEuler(_e.set(0, -0.45 + Math.sin(time * 2.6 + i) * 0.3, Math.sin(time * 5 + i * 1.3) * 0.12)), _s.setScalar(Math.max(0.01, size)));
      flock.setMatrixAt(i, M.multiply(T));
    }
    flock.instanceMatrix.needsUpdate = true;
  };
  slideDucks(0);
  onUpdate((_, time) => { if (near(0.32, m.house)) slideDucks(time); });

  // --- Mouse choir along the piano: whoever is nearest leaps when you play a key ---
  const N = 8;
  const c0 = m.piano + u(26), cStep = u(15);
  const choir = crowd((q) => mouse(q, { song: true, scarf: 0xffc91f, back: false }), N, [0xffffff, 0xffe2c4, 0xd8dcff]);
  const seats = Array.from({ length: N }, (_, i) => on(c0 + cStep * i, -16.4, 3.2).multiply(mat(0, 0, 0, 0.75)));
  bound(choir, point(c0 + cStep * (N - 1) / 2, -16, 5), 66);
  add(choir);
  k.at(on(c0 + cStep * (N - 1) / 2, -16.6), () => k.box(4.2, 1, 15 * N, 0xd9a441, mat(0, 2.2, 0), { ao: 0 }));
  const hop = new Float32Array(N);
  let lastKey = -1;
  onLocal((r) => {
    if (r.airborne || r.t < m.piano || r.t >= m.drumIn) return;
    const key = Math.floor((r.t * total) / 6.4);
    if (key === lastKey) return;
    lastKey = key;
    // A little ahead of the kart, where the driver is looking
    const i = Math.round((r.t + u(26) - c0) / cStep);
    if (i >= 0 && i < N) hop[i] = 1;
  });
  const sing = (dt, time) => {
    for (let i = 0; i < N; i++) {
      hop[i] = Math.max(0, hop[i] - dt * 1.8);
      pose(choir, i, seats[i], Math.sin(hop[i] * Math.PI) * 5 + Math.abs(Math.sin(time * 3 + i * 0.8)) * 0.35, Math.sin(time * 1.5 + i) * 0.15, 1.25, 1 + Math.sin(hop[i] * Math.PI * 2) * 0.12);
    }
    choir.instanceMatrix.needsUpdate = true;
  };
  sing(0, 0);
  onUpdate((dt, time) => { if (near(m.pianoTurn, m.drumIn)) sing(dt, time); });

  // --- Staff party under the craft table ---
  const pt = spec.gap1 - u(34);
  const spot = point(pt, -47);
  const s0 = on(pt).elements;
  const partyYaw = Math.atan2(s0[8], s0[10]) + 0.35; // towards the karts coming over the ball pit
  const top = 11.5; // high enough to see over the side of the ball pit
  const stage = mat(spot.x, 0, spot.z, partyYaw);
  k.at(stage, () => {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
      const c = [0xe8312f, 0xffc91f, 0x1f7ae0, 0x22a84a][(i + j) % 4];
      k.box(9.8, top, 9.8, c, mat(-15 + i * 10, 0, -5 + j * 10));
      [-2.4, 2.4].forEach((x) => k.cyl(1.4, 1.4, 0.5, c, mat(-15 + i * 10 + x, top, 9.2 - j * 2), { seg: 10, ao: 0 }));
    }
    // Speakers, and a string for the mirrorball
    [-1, 1].forEach((s) => {
      k.box(6, 10, 6, 0x2b2f3a, mat(s * 24, 0, 2)).box(5, 7, 5, 0x3d4350, mat(s * 24, 9, 2));
      k.cyl(2.1, 2.1, 0.4, 0xffc91f, mat(s * 24, 6, 5, 0, Math.PI / 2), { ao: 0 }).cyl(1.5, 1.5, 0.4, 0xff8bd0, mat(s * 24, 13, 4.5, 0, Math.PI / 2), { ao: 0 });
    });
    k.box(42, 13.5, 0.4, 0x2a1050, mat(0, 11.95, -10.8), { ao: 0 });
    k.rod(new THREE.Vector3(25, 23, 5), new THREE.Vector3(25, 26, 5), 0.25, 0xc7ced9);
  });
  add(board(42, 13.5, (c, w, h) => {
    c.fillStyle = '#4a1a86'; c.fillRect(0, 0, w, h); c.strokeStyle = '#ff8bd0'; c.lineWidth = 12; c.strokeRect(8, 8, w - 16, h - 16);
    for (let i = 0; i < 26; i++) { c.fillStyle = ['#ff5fb0', '#5fc8ff', '#fff08a'][i % 3]; c.beginPath(); c.arc(((i * 0.618) % 1) * w, h * (0.62 + 0.3 * ((i * 0.37) % 1)), 7, 0, 7); c.fill(); }
    c.fillStyle = '#fff08a'; fitText(c, 'STAFF PARTY', w / 2, h * 0.33, w - 90, 150);
  }, { px: 20 }), stage.clone().multiply(mat(0, 18.7, -10.5)));
  const dancers = crowd((q) => mouse(q, { scarf: 0xff5fb0 }), 6, [0xffffff, 0xffd9b8, 0xcfd6ff]);
  const floor = Array.from({ length: 6 }, (_, i) => stage.clone().multiply(mat(-15 + i * 6, top + 0.3, i % 2 ? -4 : 5)));
  bound(dancers, new THREE.Vector3(spot.x, 14, spot.z), 26);
  add(dancers);
  const ball = add(shape((q) => q.geo(new THREE.IcosahedronGeometry(2.7, 1), 0xffffff, null, { glow: true, tint: (x, y, z) => rgb([0xffffff, 0xbfd8ff, 0xff9ad5, 0x9fb4d8][Math.abs(Math.round(x * 1.7 + y * 2.3 + z * 3.1)) % 4]) })));
  ball.position.set(25, 21.4, 5).applyMatrix4(stage);
  glow(ball.position.clone(), 0xd9c8ff, 26);
  // Its spots wheel round the underside of the table
  const spots = add(shape((q) => {
    for (let i = 0; i < 46; i++) {
      const a = i * 2.39996, r = 9 + Math.sqrt(i / 46) * 44;
      q.geo(new THREE.CircleGeometry(1, 10).scale(1 + r * 0.045, 1.2, 1).rotateX(Math.PI / 2), [0xff5fb0, 0x5fc8ff, 0xfff08a, 0x8dff9a][i % 4], mat(Math.cos(a) * r, 0, Math.sin(a) * r, -a), { glow: true });
    }
  }));
  spots.position.set(spot.x, 25.5, spot.z);
  const dance = (time) => {
    ball.rotation.y = time * 1.3;
    spots.rotation.y = time * 0.35 * lively;
    for (let i = 0; i < 6; i++) {
      const b = time * 5.2 * lively + i * 1.9;
      pose(dancers, i, floor[i], Math.abs(Math.sin(b)) * 1.7, Math.sin(b * 0.5) * 0.9, 0.82, 0.94 + Math.abs(Math.sin(b)) * 0.12);
    }
    dancers.instanceMatrix.needsUpdate = true;
  };
  dance(0);
  onUpdate((_, time) => { if (near(m.piano, m.trainB)) dance(time); });

  // --- Glow-in-the-dark stars stuck up under there years ago ---
  const box = spec.tableBox;
  for (let i = 0; i < 46; i++) {
    const x = box.x0 + (((i * 0.618) % 1) * 0.94 + 0.03) * (box.x1 - box.x0), z = box.z0 + ((((i + 0.5) / 46)) * 0.94 + 0.03) * (box.z1 - box.z0);
    if (box.cut(x, z)) continue;
    const r = i % 5 ? 1.5 : 2.8;
    k.at(mat(x, 25.6, z, i), () => k.geo(new THREE.ShapeGeometry(makeStarShape(r, r * 0.42)).rotateX(Math.PI / 2), i % 3 ? 0xb9ff9e : 0xfff3a0, null, { glow: true }));
  }

  // --- Moose Hoose: the mousehole in the far wall, and a word about the cat ---
  // Low enough to fit a phone held sideways on the way up to the crossing
  k.at(mat(-300, 0, Z - 0.5, Math.PI, 0, 0, 0.72), () => {
    const arch = (w, h, z, c, o) => k.box(w, h - w / 2, 2, c, mat(0, 0, z), o).geo(new THREE.CylinderGeometry(w / 2, w / 2, 2, 24, 1, false, Math.PI / 2, Math.PI).rotateX(-Math.PI / 2), c, mat(0, h - w / 2, z), { ao: 0, ...o });
    arch(66, 84, 1, 0xf3cf9c, {});
    arch(54, 76, 2.4, 0xffb84d, { glow: true });
    // Inside: a tree, a fire and someone's stockings
    [0, 1, 2].forEach((q) => k.cone(11 - q * 2.8, 13, [0x137a4b, 0x1c9a5c, 0x22a84a][q], mat(-12, 5 + q * 8, 5), { seg: 10 }));
    k.rock(2.6, 0xfff08a, mat(-12, 36, 5), { glow: true });
    for (let i = 0; i < 9; i++) k.ball(1, [0xff4d4d, 0xffd34d, 0x4da3ff][i % 3], mat(-12 + Math.sin(i * 2.1) * (9 - i * 0.7), 9 + i * 2.7, 5 + 6 - i * 0.5), { glow: true, seg: 6, rows: 5 });
    k.box(19, 17, 5, 0x9c4f33, mat(13, 0, 4)).box(11, 10, 1, 0x2a1210, mat(13, 1, 6.6), { ao: 0 }).cone(3.4, 8, 0xff8a1f, mat(13, 1, 7.4), { glow: true, seg: 6 }).box(23, 2, 7, 0x6b3f24, mat(13, 17, 4), { ao: 0 });
    [-1, 0, 1].forEach((s) => k.box(2.4, 5, 1.2, [0xe8312f, 0x22a84a, 0x1f7ae0][s + 1], mat(13 + s * 6, 11.6, 7.8), { ao: 0 }).box(2.8, 1.4, 1.6, 0xffffff, mat(13 + s * 6, 16, 7.8), { ao: 0 }));
    // Wreath of bulbs round the doorway
    for (let i = 0; i <= 18; i++) { const a = (i / 18) * Math.PI; k.ball(2.2, [0xff4d4d, 0xffd34d, 0x4da3ff, 0x5dffa0][i % 4], mat(Math.cos(a) * 30, 51 + Math.sin(a) * 30, 4), { glow: true, seg: 7, rows: 5 }); }
    k.at(mat(-46, 0, 14, 0.2, 0, 0, 3), () => mouse(k, { scarf: 0x1f7ae0 }));
    k.at(mat(45, 0, 12, -0.2, 0, 0, 2.3), () => mouse(k, { scarf: 0xffc91f, fur: 0xd8b08c }));
  });
  glow(new THREE.Vector3(-300, 30, Z - 14), 0xffa64d, 70);
  add(board(70, 14, (c, w, h) => {
    c.fillStyle = '#6b3f24'; c.fillRect(0, 0, w, h); c.strokeStyle = '#ffd86b'; c.lineWidth = 14; c.strokeRect(10, 10, w - 20, h - 20);
    c.fillStyle = '#fff6df'; fitText(c, 'THE MOOSE HOOSE', w / 2, h / 2 + 4, w - 70, 130);
  }, { px: 12 }), mat(-300, 69, Z - 5, Math.PI));

  // On tiptoe at the outside of the bend, past the railway so the train is never behind it
  const wt = m.trainB + u(26);
  const warden = on(wt, -23.5, 0).multiply(mat(0, -1, 0, 0.35, 0, 0, 1.7));
  k.at(warden, () => {
    k.box(9, 2, 7, 0x1f7ae0, mat(0, -4, 0)).box(7, 2, 5.6, 0xffc91f, mat(0, -2, 0));
    mouse(k, { hush: true, scarf: 0xe8312f });
    k.rod(new THREE.Vector3(3.2, -2, 1.6), new THREE.Vector3(5.2, 5, 1.6), 0.22, 0xf3cf9c);
    k.box(8.5, 4.9, 0.2, 0xf3cf9c, mat(6.8, 4.15, 1.65), { ao: 0 }); // a back to the sign, or it reads backwards from behind
  });
  add(board(9, 5.4, (c, w, h) => {
    c.fillStyle = '#fff6df'; c.beginPath(); c.roundRect(4, 4, w - 8, h - 8, 34); c.fill(); c.strokeStyle = '#e8312f'; c.lineWidth = 12; c.stroke();
    c.fillStyle = '#e8312f'; fitText(c, 'SHHH!', w / 2, h * 0.37, w - 50, 130);
    c.fillStyle = '#2a1a14'; fitText(c, "CAT'S ASLEEP", w / 2, h * 0.76, w - 50, 60);
  }, { px: 44 }), warden.clone().multiply(mat(6.8, 6.6, 1.8)));
}
