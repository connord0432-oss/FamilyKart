import * as THREE from 'three';

/**
 * Track centre-line builder.
 *
 * A course is a list of pieces laid end to end:
 *   line  { len, y }           straight; `y` is the height reached at the far end
 *   arc   { deg, r, y }        bend; positive degrees turn right
 *   loop  { r, shift }         full vertical loop that drifts `shift` units to the right
 *   twist { len, turns, y }    straight that barrel-rolls about its own axis
 * Any piece can carry `mark` (name for where it starts) and `bank` (radians, right side down).
 * Exactly two straights carry `free: true`; their lengths are solved so the course closes.
 */
export const SAMPLE_COUNT = 900;
const STEP = 2;

const headingAt = (cmds, idx) =>
  cmds.slice(0, idx).reduce((a, c) => a + (c.type === 'arc' ? (c.deg * Math.PI) / 180 : 0), 0);

function layOut(cmds, startY) {
  let x = 0;
  let z = 0;
  let y = startY;
  let yaw = 0;
  let dist = 0;
  const pts = [];
  const marks = {};
  for (const c of cmds) {
    if (c.mark) marks[c.mark] = pts.length;
    const y1 = c.y ?? y;
    if (c.type === 'loop') {
      const len = Math.PI * 2 * c.r;
      const n = Math.round(len / STEP);
      for (let i = 0; i < n; i++) {
        const u = i / n;
        const a = u * Math.PI * 2;
        const s = u * u * (3 - 2 * u) * c.shift;
        pts.push({
          x: x + Math.cos(yaw) * s, y, z: z + Math.sin(yaw) * s, yaw, roll: 0, bank: 0, free: 1,
          fwd: Math.sin(a) * c.r, lift: (1 - Math.cos(a)) * c.r,
        });
      }
      x += Math.cos(yaw) * c.shift;
      z += Math.sin(yaw) * c.shift;
      dist += len;
      continue;
    }
    const rad = c.type === 'arc' ? (c.deg * Math.PI) / 180 : 0;
    const len = c.type === 'arc' ? Math.abs(rad) * c.r : c.len;
    if (!(len > 4)) throw new Error(`Track piece ${c.mark || c.type} has length ${len}`);
    const n = Math.max(2, Math.round(len / STEP));
    const d = len / n;
    const autoBank = c.type === 'arc' ? Math.sign(rad) * Math.min(0.2, 9 / c.r) : 0;
    for (let i = 0; i < n; i++) {
      const u = i / n;
      pts.push({
        x, z, y: y + (y1 - y) * u, yaw,
        roll: c.type === 'twist' ? Math.PI * 2 * c.turns * u * u * (3 - 2 * u) : 0,
        bank: c.bank ?? autoBank, free: c.type === 'twist' ? 1 : 0, fwd: 0, lift: 0,
      });
      const mid = yaw + (rad / n) * 0.5;
      x += Math.sin(mid) * d;
      z -= Math.cos(mid) * d;
      yaw += rad / n;
    }
    y = y1;
    dist += len;
  }
  return { pts, marks, end: { x, y, z, yaw }, dist };
}

function smoothClosed(values, radius, passes = 2) {
  const n = values.length;
  let a = values;
  for (let p = 0; p < passes; p++) {
    const out = new Array(n);
    let sum = 0;
    for (let k = -radius; k <= radius; k++) sum += a[(k + n) % n];
    for (let i = 0; i < n; i++) {
      out[i] = sum / (radius * 2 + 1);
      sum += a[(i + radius + 1) % n] - a[(i - radius + n) % n];
    }
    a = out;
  }
  return a;
}

export function buildPath(cmds, startY) {
  const free = cmds.map((c, i) => (c.free ? i : -1)).filter((i) => i >= 0);
  if (free.length !== 2) throw new Error('A course needs exactly two free straights');
  const [ia, ib] = free;
  // Lay the course out with nominal free lengths, then add what is needed to close it.
  const end = layOut(cmds.map((c) => (c.free ? { ...c, len: 100 } : c)), startY).end;
  const ya = headingAt(cmds, ia);
  const yb = headingAt(cmds, ib);
  const a11 = Math.sin(ya);
  const a12 = Math.sin(yb);
  const a21 = -Math.cos(ya);
  const a22 = -Math.cos(yb);
  const det = a11 * a22 - a12 * a21;
  const dA = (-end.x * a22 + end.z * a12) / det;
  const dB = (-a11 * end.z + a21 * end.x) / det;
  const solved = cmds.map((c, i) => (i === ia ? { ...c, len: 100 + dA } : i === ib ? { ...c, len: 100 + dB } : c));
  const { pts, marks, end: fin } = layOut(solved, startY);
  const turn = Math.round(fin.yaw / (Math.PI * 2)) * Math.PI * 2;
  if (Math.abs(fin.yaw - turn) > 0.01 || Math.abs(fin.y - startY) > 0.01) {
    throw new Error(`Course does not close: yaw ${((fin.yaw * 180) / Math.PI).toFixed(1)}, y ${fin.y}`);
  }

  // Ease every join so slopes, bends and banking blend instead of snapping.
  const n = pts.length;
  const xs = smoothClosed(pts.map((p) => p.x), 4);
  const zs = smoothClosed(pts.map((p) => p.z), 4);
  const ys = smoothClosed(pts.map((p) => p.y), 8);
  const bank = smoothClosed(pts.map((p) => p.bank), 10);
  const freeRoll = smoothClosed(pts.map((p) => p.free), 6);
  const yawRaw = pts.map((p, i) => p.yaw - (turn * i) / n);
  const yaw = smoothClosed(yawRaw, 4).map((v, i) => v + (turn * i) / n);

  const dense = pts.map((p, i) => ({
    pos: new THREE.Vector3(xs[i] + Math.sin(yaw[i]) * p.fwd, ys[i] + p.lift, zs[i] - Math.cos(yaw[i]) * p.fwd),
    yaw: yaw[i],
    roll: p.roll + bank[i],
    free: freeRoll[i],
  }));

  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const d of dense) {
    minX = Math.min(minX, d.pos.x); maxX = Math.max(maxX, d.pos.x);
    minZ = Math.min(minZ, d.pos.z); maxZ = Math.max(maxZ, d.pos.z);
  }
  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;
  dense.forEach((d) => { d.pos.x -= cx; d.pos.z -= cz; });

  const cum = [0];
  for (let i = 1; i <= n; i++) cum.push(cum[i - 1] + dense[i % n].pos.distanceTo(dense[i - 1].pos));
  const total = cum[n];
  const m = {};
  for (const [k, i] of Object.entries(marks)) m[k] = cum[i] / total;

  const samples = [];
  let j = 0;
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const s = (i / SAMPLE_COUNT) * total;
    while (cum[j + 1] < s) j++;
    const u = (s - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]);
    const a = dense[j];
    const b = dense[(j + 1) % n];
    let byaw = b.yaw;
    if (j + 1 === n) byaw += turn;
    let broll = b.roll;
    if (broll - a.roll < -4) broll += Math.PI * 2; // a finished barrel roll starts again from zero
    samples.push({
      t: i / SAMPLE_COUNT,
      pos: a.pos.clone().lerp(b.pos, u),
      yaw: a.yaw + (byaw - a.yaw) * u,
      roll: a.roll + (broll - a.roll) * u,
      free: a.free + (b.free - a.free) * u,
    });
  }
  const q = new THREE.Quaternion();
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const s = samples[i];
    const prev = samples[(i - 1 + SAMPLE_COUNT) % SAMPLE_COUNT].pos;
    const next = samples[(i + 1) % SAMPLE_COUNT].pos;
    s.tangent = next.clone().sub(prev).normalize();
    s.right = new THREE.Vector3(Math.cos(s.yaw), 0, Math.sin(s.yaw));
    s.right.addScaledVector(s.tangent, -s.right.dot(s.tangent)).normalize();
    s.up = new THREE.Vector3().crossVectors(s.right, s.tangent).normalize();
    s.flatRight = s.right.clone();
    if (Math.abs(s.roll) > 1e-4) {
      q.setFromAxisAngle(s.tangent, s.roll);
      s.right.applyQuaternion(q);
      s.up.applyQuaternion(q);
    }
    s.bank = s.roll;
  }
  const ds = total / SAMPLE_COUNT;
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const s = samples[i];
    const prev = samples[(i - 1 + SAMPLE_COUNT) % SAMPLE_COUNT];
    const next = samples[(i + 1) % SAMPLE_COUNT];
    s.curvature = (next.tangent.dot(s.flatRight) - prev.tangent.dot(s.flatRight)) / (2 * ds);
  }
  return { samples, m, total, size: { x: maxX - minX, z: maxZ - minZ }, lens: solved.filter((c) => c.free).map((c) => c.len) };
}
