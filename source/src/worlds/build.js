import * as THREE from 'three';
import { buildPath, SAMPLE_COUNT } from './path.js';
import { COURSES } from './courses.js';
import { Kit, halos } from './kit.js';
import { rimColor } from '../quality.js';
import {
  wrapT, makeRng, makeBasisMatrix, isInTRange, getGapAt, getSplitHalfWidthAt, evaluateDynamicWidth, isWallOpen,
  makeStarShape, makeBoostPadTexture, makeRampTexture, makeCheckeredTexture, makeSnowflakeTexture,
  sampleTrack, placeOnTrack, buildBoostRingMesh, makeJumpRampMesh, buildBoostPadsMerged, createSkidMarkPool,
} from './parts.js';

const paths = new Map();
function getPath(id) {
  if (!paths.has(id)) paths.set(id, buildPath(COURSES[id].cmds, COURSES[id].startY));
  return paths.get(id);
}

/** Ribbon of road between two lateral edges, with UVs in road lengths. */
function ribbon(samples, i0, i1, left, right, lift, tile, total, skip) {
  const n = samples.length;
  const pos = [];
  const nor = [];
  const uv = [];
  const p = (s, lat) => s.pos.clone().addScaledVector(s.right, lat).addScaledVector(s.up, lift);
  for (let k = i0; k < i1; k++) {
    const a = samples[k % n];
    const b = samples[(k + 1) % n];
    if (skip && skip((k + 0.5) / n)) continue;
    const la = left(a), ra = right(a), lb = left(b), rb = right(b);
    if (ra - la < 0.05 || rb - lb < 0.05) continue;
    const q = [p(a, la), p(a, ra), p(b, lb), p(b, rb)];
    const v0 = (k / n) * total / tile;
    const v1 = ((k + 1) / n) * total / tile;
    for (const [i, u, v, s] of [[0, 0, v0, a], [1, 1, v0, a], [2, 0, v1, b], [1, 1, v0, a], [3, 1, v1, b], [2, 0, v1, b]]) {
      pos.push(q[i].x, q[i].y, q[i].z);
      nor.push(s.up.x, s.up.y, s.up.z);
      uv.push(u, v);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

/**
 * Tube, hall or cave wrapped around the road and seen from the inside.
 * `shape(t)` gives { w, h, floor } half-width, height and how far the walls reach below the road.
 */
const LENS_ROOM = 4;

export function shell(kit, samples, t0, t1, shape, color, { seg = 14, step = 3, glow = false, full = false, base = null } = {}) {
  const i0 = Math.floor(t0 * SAMPLE_COUNT);
  const i1 = Math.ceil(t1 * SAMPLE_COUNT);
  const ringAt = (i) => {
    const s = samples[((i % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT];
    const { w, h, floor = 0 } = shape(s.t, i);
    const out = [];
    for (let j = 0; j <= seg; j++) {
      const u = j / seg;
      const a = full ? -Math.PI / 2 - u * Math.PI * 2 : Math.PI - u * Math.PI;
      const x = Math.cos(a) * w;
      const y = full ? Math.sin(a) * h + h - floor : -floor + Math.sin(a) * (h + floor);
      out.push(s.pos.clone().addScaledVector(s.right, x).addScaledVector(s.up, y));
    }
    return out;
  };
  let prev = ringAt(i0);
  for (let i = i0; i < i1; i += step) {
    const next = ringAt(Math.min(i1, i + step));
    const tris = [];
    const cols = [];
    for (let j = 0; j < seg; j++) {
      const c = color((i - i0) / step, j, i / SAMPLE_COUNT);
      if (!c) continue;
      tris.push(prev[j], next[j], prev[j + 1], prev[j + 1], next[j], next[j + 1]);
      cols.push(c, c, c, c, c, c);
    }
    if (base) {
      tris.push(prev[0], prev[seg], next[0], prev[seg], next[seg], next[0]);
      for (let q = 0; q < 6; q++) cols.push(base);
    }
    if (tris.length) kit.tris(tris, cols, { glow });
    prev = next;
  }
}

/** Height field carved so it always sits under grounded road and rises away from it. */
export function terrain(track, { size, seg, base, color, holes = [], ignore = () => false, clear = 9, fall = 46, lift = 1.5 }) {
  const pts = track.samples.filter((s, i) => i % 3 === 0 && !ignore(s.t));
  const height = (x, z) => {
    const h = base(x, z);
    let w = 0;
    let sum = 0;
    let near = Infinity;
    for (const s of pts) {
      const dx = x - s.pos.x;
      const dz = z - s.pos.z;
      const d = Math.sqrt(dx * dx + dz * dz) - s.wallHW - clear;
      if (d > fall) continue;
      const k = 1 / Math.max(1, d + 14) ** 4;
      w += k;
      sum += k * (s.pos.y - (typeof lift === 'function' ? lift(s.t) : lift));
      near = Math.min(near, d);
    }
    if (near === Infinity) return h;
    const u = Math.max(0, Math.min(1, near / fall));
    const e = u * u * (3 - 2 * u);
    return (sum / w) * (1 - e) + h * e;
  };
  const g = new THREE.PlaneGeometry(size, size, seg, seg).rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i)));
  const flat = g.toNonIndexed();
  g.dispose();
  const fp = flat.attributes.position;
  const pos = [];
  const col = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const nrm = new THREE.Vector3(), mid = new THREE.Vector3();
  for (let i = 0; i < fp.count; i += 3) {
    a.fromBufferAttribute(fp, i); b.fromBufferAttribute(fp, i + 1); c.fromBufferAttribute(fp, i + 2);
    mid.copy(a).add(b).add(c).divideScalar(3);
    if (holes.some((h) => mid.distanceToSquared(h.pos) < h.r * h.r)) continue;
    nrm.subVectors(b, a).cross(mid.clone().sub(a)).normalize();
    const k = color(mid, nrm.y);
    for (const v of [a, b, c]) {
      pos.push(v.x, v.y, v.z);
      col.push(k.r, k.g, k.b);
    }
  }
  flat.dispose();
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.computeVertexNormals();
  const mesh = new THREE.Mesh(out, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  return { mesh, height };
}

/** Coins trace the racing line, plus any trails the world lays down itself. */
function layCoins(track, spec) {
  const coins = (spec.extraCoins || []).map((c) => ({ ...c }));
  const quiet = spec.noCoins || [];
  for (let i = 0; i < 44; i++) {
    const t = wrapT(0.03 + (i / 44) * 0.94);
    if (getGapAt(track.roadGaps, t) || quiet.some(([a, b]) => isInTRange(t, a, b))) continue;
    const s = sampleTrack(track, t);
    let lat = Math.sign(s.curvature) * Math.min(s.roadHW * 0.5, Math.abs(s.curvature) * 420);
    const split = track.getSplitHalfWidthAt(t);
    if (split > 0.2) lat = (i % 2 ? 1 : -1) * (split + s.roadHW) * 0.5;
    for (const p of track.pillars) {
      if (Math.abs(t - p.t) * track.totalLength < p.radius + 14 && Math.abs(lat - p.lat) < p.radius + 2.5) {
        lat = p.lat + (i % 2 ? 1 : -1) * (p.radius + 4);
      }
    }
    coins.push({ t, lat });
  }
  return coins;
}

/** Three star gates; drive through all of them in one lap for a boost. */
function starGates(track, gates, colors) {
  const group = new THREE.Group();
  const lamps = [];
  gates.forEach((spec, idx) => {
    const halfW = spec.halfW ?? 3;
    const k = new Kit();
    [-1, 1].forEach((s) => {
      k.cyl(0.34, 0.24, 6.2, colors.post, new THREE.Matrix4().makeTranslation(s * (halfW + 0.9), 0, 0));
      k.ball(0.55, colors.trim, new THREE.Matrix4().makeTranslation(s * (halfW + 0.9), 6.4, 0));
    });
    k.box(halfW * 2 + 2.7, 0.8, 0.8, colors.trim, new THREE.Matrix4().makeTranslation(0, 6, 0));
    const arch = k.build();
    const lamp = new THREE.MeshBasicMaterial({ color: colors.off });
    lamps.push(lamp);
    for (let i = 0; i <= idx; i++) {
      const star = new THREE.ExtrudeGeometry(makeStarShape(0.85, 0.36, 5), { depth: 0.3, bevelEnabled: false });
      star.translate((i - idx / 2) * 1.8, 7.8, -0.15);
      arch.add(new THREE.Mesh(star, lamp));
    }
    const patch = new THREE.Mesh(
      new THREE.PlaneGeometry(halfW * 2, 3.6).rotateX(-Math.PI / 2).translate(0, 0.1, 0),
      new THREE.MeshBasicMaterial({ color: colors.on, transparent: true, opacity: 0.55, depthWrite: false })
    );
    arch.add(patch);
    placeOnTrack(arch, sampleTrack(track, spec.t), spec.lat, 0);
    group.add(arch);
  });
  const light = (n) => lamps.forEach((l, i) => l.color.setHex(i < Math.max(1, n) ? colors.on : colors.off));
  light(0);
  return { group, light };
}

/** Falling snow, drifting dust or rising embers around the camera. */
function drift({ count = 260, color = 0xffffff, size = 0.9, fall = 7, sway = 1.8, opacity = 0.8 } = {}) {
  const pos = new Float32Array(count * 3);
  const rng = makeRng(5555);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (rng() - 0.5) * 140;
    pos[i * 3 + 1] = rng() * 64;
    pos[i * 3 + 2] = (rng() - 0.5) * 140;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mesh = new THREE.Points(geo, new THREE.PointsMaterial({
    map: makeSnowflakeTexture(), color, size, transparent: true, opacity, depthWrite: false,
    blending: fall < 0 ? THREE.AdditiveBlending : THREE.NormalBlending,
  }));
  mesh.frustumCulled = false;
  const wrap = (v, c, half) => {
    let d = v - c;
    while (d < -half) d += half * 2;
    while (d > half) d -= half * 2;
    return c + d;
  };
  return {
    mesh,
    update(dt, time, f) {
      if (!f) return;
      for (let i = 0; i < count; i++) {
        const j = i * 3;
        pos[j] = wrap(pos[j] + Math.sin(time * 1.4 + i) * dt * sway, f.x, 70);
        pos[j + 1] = wrap(pos[j + 1] - dt * fall * (0.8 + (i % 5) * 0.1), f.y + 24, 32);
        pos[j + 2] = wrap(pos[j + 2], f.z, 70);
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}

export function buildWorld(world) {
  const { def } = world;
  const path = getPath(def.id);
  const m = path.m;
  const total = path.total;
  const spec = world.layout({ m, total, u: (units) => units / total });

  const base = def.roadHalfWidth;
  const roadHWAt = (t) => evaluateDynamicWidth(t, base, spec.widths || []);
  const shoulderAt = (t) => {
    const z = (spec.shoulders || []).find(([a, b]) => isInTRange(t, a, b));
    return z ? z[2] : spec.shoulder;
  };
  const samples = path.samples.map((s) => ({
    ...s,
    surface: spec.surfaceAt?.(s.t) || 'road',
    roadHW: roadHWAt(s.t),
    wallHW: roadHWAt(s.t) + shoulderAt(s.t),
    inTunnel: (spec.tunnels || []).some(([a, b]) => isInTRange(s.t, a, b)),
    inGap: Boolean(getGapAt(spec.roadGaps, s.t)),
  }));

  const group = new THREE.Group();
  const roadGaps = spec.roadGaps || [];
  const splitZones = spec.splitZones || [];
  const abyssZones = spec.abyssZones || [];
  const skid = createSkidMarkPool();
  group.add(skid.mesh);

  const track = {
    id: def.id, name: def.name, shortName: def.shortName, def, laps: def.laps, totalLength: total,
    roadHalfWidth: base, wallHalfWidth: base + spec.shoulder, samples, group,
    boostPads: [], ramps: [], coinSpawns: [], itemBoxSpawns: [], hazards: [], mushrooms: [], cannons: [], boostRings: [],
    abyssZones, roadGaps, splitZones,
    pillars: (spec.pillars || []).map((p) => ({ t: p.t, lat: p.lat, radius: p.radius })),
    waterZones: [],
    lanternGates: (spec.gates || []).map((g) => ({ ...g })),
    lanternLayersLit: 0, lanternLapLayers: {},
    focusT: 0.028,
    fog: null,
    isWallPresent: (t, side) => !isWallOpen(abyssZones, t, side),
    getGapAt: (t) => getGapAt(roadGaps, t),
    getSplitHalfWidthAt: (t) => getSplitHalfWidthAt(splitZones, t),
    isPointInGap: (t, lat) => {
      const g = getGapAt(roadGaps, wrapT(t));
      if (g) return !(g.sideSafeMin != null && lat >= g.sideSafeMin && lat <= g.sideSafeMax);
      const sp = getSplitHalfWidthAt(splitZones, wrapT(t));
      return sp > 0.25 && Math.abs(lat) < sp;
    },
    addSkidMark: skid.addSkidMark,
    animateMushroomBounce: (i) => { if (track.mushrooms[i]) track.mushrooms[i].wobble = 1; },
    setStartLights: () => {},
  };

  // --- Lighting -----------------------------------------------------------
  const hemi = new THREE.HemisphereLight(def.light.sky, def.light.ground, def.light.ambient);
  const sun = new THREE.DirectionalLight(def.light.sun, def.light.sunPower);
  const sunOffset = new THREE.Vector3(...def.sunPos);
  sun.position.copy(sunOffset);
  group.add(hemi, sun, sun.target);
  track.updateSunTarget = (p) => {
    if (!p) return;
    sun.target.position.copy(p);
    sun.position.copy(p).add(sunOffset);
    sun.target.updateMatrixWorld();
  };

  // --- Road surface ---------------------------------------------------------
  const kit = new Kit();
  const scrolling = [];
  const hidden = (t) => Boolean(getGapAt(roadGaps, t)) || (spec.noRoad || []).some(([a, b]) => isInTRange(t, a, b));
  const surfaces = spec.surfaces.map((s) => ({ ...s }));
  surfaces.forEach((s) => {
    const mats = s.material();
    if (s.scroll) scrolling.push([mats.map, s.scroll]);
    const i0 = Math.round(s.from * SAMPLE_COUNT);
    const i1 = Math.round((s.to <= s.from ? s.to + 1 : s.to) * SAMPLE_COUNT);
    const tile = s.tile || 18;
    if (splitZones.some((z) => z.tStart < i1 / SAMPLE_COUNT && z.tEnd > i0 / SAMPLE_COUNT)) {
      const sp = (q) => getSplitHalfWidthAt(splitZones, q.t);
      group.add(new THREE.Mesh(ribbon(samples, i0, i1, (q) => -q.roadHW, (q) => -sp(q), 0, tile, total, hidden), mats));
      group.add(new THREE.Mesh(ribbon(samples, i0, i1, sp, (q) => q.roadHW, 0, tile, total, hidden), mats));
    } else {
      group.add(new THREE.Mesh(ribbon(samples, i0, i1, (q) => -q.roadHW, (q) => q.roadHW, 0, tile, total, hidden), mats));
    }
  });

  // --- Kerbs, verges, barriers and deck sides, all styled by the world --------
  const white = new THREE.Color();
  for (let k = 0; k < SAMPLE_COUNT; k++) {
    const a = samples[k];
    const b = samples[(k + 1) % SAMPLE_COUNT];
    const mt = (k + 0.5) / SAMPLE_COUNT;
    if (hidden(mt)) continue;
    const st = spec.edge(mt, k);
    const quad = (la, ya, lb, yb, lc, yc, ld, yd, color, glow) => {
      const p = [[a, la, ya], [a, lb, yb], [b, lc, yc], [b, ld, yd]].map(([s, l, y]) =>
        s.pos.clone().addScaledVector(s.right, l).addScaledVector(s.up, y));
      white.set(color);
      const c = white.clone();
      kit.tris([p[0], p[1], p[2], p[1], p[3], p[2]], [c, c, c, c, c, c], { glow });
    };
    for (const side of [-1, 1]) {
      const strip = (o0, y0, o1, y1, from, color, glow) => {
        const A0 = side * (a[from] + o0), A1 = side * (a[from] + o1);
        const B0 = side * (b[from] + o0), B1 = side * (b[from] + o1);
        if (side > 0) quad(A0, y0, A1, y1, B0, y0, B1, y1, color, glow);
        else quad(A1, y1, A0, y0, B1, y1, B0, y0, color, glow);
      };
      if (st.kerb != null) {
        strip(-0.35, 0.03, 0.05, 0.2, 'roadHW', st.kerb, st.kerbGlow);
        strip(0.05, 0.2, 0.95, 0.2, 'roadHW', st.kerb, st.kerbGlow);
        strip(0.95, 0.2, 1.2, -0.02, 'roadHW', st.kerb, st.kerbGlow);
      }
      const open = isWallOpen(abyssZones, a.t, side) || st.open;
      const sh = shoulderAt(mt);
      if (!open && st.verge != null && sh > 1.3) {
        const A0 = side * (a.roadHW + 1.1), A1 = side * (a.wallHW + 0.6), B0 = side * (b.roadHW + 1.1), B1 = side * (b.wallHW + 0.6);
        if (side > 0) quad(A0, -0.02, A1, -0.02, B0, -0.02, B1, -0.02, st.verge);
        else quad(A1, -0.02, A0, -0.02, B1, -0.02, B0, -0.02, st.verge);
      }
      if (!open && st.wall) {
        const { h, lo = 0, thick = 0.8, color, glow } = st.wall;
        strip(-0.1, lo, -0.1, h, 'wallHW', color, glow);
        strip(-0.1, h, thick, h, 'wallHW', st.wall.top ?? color, glow);
        strip(thick, h, thick, lo, 'wallHW', color, glow);
      }
      if (st.deck) {
        const from = open ? 'roadHW' : 'wallHW';
        const o = open ? 1.2 : 0.7;
        strip(o, -0.02, o, -st.deck.depth, from, st.deck.color);
      }
    }
    if (st.deck) {
      const w0 = a.wallHW + 0.7, w1 = b.wallHW + 0.7, d = -st.deck.depth;
      quad(w0, d, -w0, d, w1, d, -w1, d, st.deck.under ?? st.deck.color);
    }
    // Lips down the middle of a split road
    const sp0 = getSplitHalfWidthAt(splitZones, a.t);
    const sp1 = getSplitHalfWidthAt(splitZones, b.t);
    if (sp0 > 0.2 && sp1 > 0.2) {
      quad(-sp0 - 0.6, 0.16, -sp0, 0.16, -sp1 - 0.6, 0.16, -sp1, 0.16, st.lip ?? st.kerb, true);
      quad(sp0, 0.16, sp0 + 0.6, 0.16, sp1, 0.16, sp1 + 0.6, 0.16, st.lip ?? st.kerb, true);
    }
  }

  // --- Gameplay furniture ----------------------------------------------------
  const padTex = makeBoostPadTexture();
  (spec.boostPads || []).forEach((p) => track.boostPads.push({ t: p.t, lat: p.lat, halfT: 8.5 / total, halfW: p.halfW || 3.1 }));
  if (track.boostPads.length) {
    group.add(buildBoostPadsMerged(track, new THREE.MeshBasicMaterial({ map: padTex, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })));
  }
  const rampTex = makeRampTexture();
  const rampMat = new THREE.MeshBasicMaterial({ map: rampTex });
  (spec.ramps || []).forEach((r) => {
    const halfW = r.halfW || 3.2;
    track.ramps.push({ t: r.t, lat: r.lat, halfT: 9 / total, halfW, launchVel: r.launchVel || 16.5 });
    const mesh = makeJumpRampMesh(r, track, rampMat);
    mesh.scale.x = halfW / 3.2;
    group.add(mesh);
  });
  (spec.boostRings || []).forEach((r) => {
    const mesh = buildBoostRingMesh(r, track);
    group.add(mesh);
    track.boostRings.push({ ...r, mesh });
  });
  (spec.cannons || []).forEach((c, id) => track.cannons.push({ id, lat: 0, halfW: 14, halfT: 9 / total, targetLat: 0, ...c }));
  (spec.itemBoxRows || []).forEach((row) => row.lats.forEach((e) => {
    track.itemBoxSpawns.push(typeof e === 'object' ? { t: row.t, lat: e.lat, isDouble: Boolean(e.isDouble) } : { t: row.t, lat: e, isDouble: false });
  }));
  track.coinSpawns = layCoins(track, spec);

  const gates = starGates(track, track.lanternGates, def.gateColors);
  group.add(gates.group);
  track.setLanternVisuals = gates.light;

  (spec.mushrooms || []).forEach((p, id) => {
    const mesh = p.model();
    placeOnTrack(mesh, sampleTrack(track, p.t), p.lat, p.capHeight);
    group.add(mesh);
    track.mushrooms.push({ id, ...p, mesh, wobble: 0 });
  });

  // Hazards follow a script of race time, so every player online sees the same thing.
  (spec.hazards || []).forEach((h, id) => {
    const mesh = h.model();
    group.add(mesh);
    track.hazards.push({
      id, type: h.type, t: h.t, lat: 0, baseLat: 0, radius: h.radius, script: h.at, animate: h.animate, tall: h.tall,
      active: true, hitCooldown: 0, knockedTimer: 0, perRacerCooldowns: new Map(), worldPos: new THREE.Vector3(), mesh,
      forecast: (eta) => h.at((track.simTime || 0) + eta),
    });
  });

  // --- Start line --------------------------------------------------------------
  const s0 = samples[0];
  const line = new THREE.Mesh(
    new THREE.PlaneGeometry(s0.roadHW * 1.98, 4.4).rotateX(-Math.PI / 2).translate(0, 0.08, 0),
    new THREE.MeshBasicMaterial({ map: makeCheckeredTexture(), polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })
  );
  placeOnTrack(line, s0);
  group.add(line);
  const bulbs = [-3.4, 0, 3.4].map((x) => {
    const b = new THREE.Mesh(new THREE.SphereGeometry(1.05, 14, 10), new THREE.MeshBasicMaterial({ color: 0x334155 }));
    placeOnTrack(b, s0, x, 11.4);
    b.position.addScaledVector(s0.tangent, -1.6);
    group.add(b);
    return b;
  });
  kit.at(makeBasisMatrix(s0, 0, 0), (k) => k.box(11.6, 3.2, 1.6, 0x151a26, new THREE.Matrix4().makeTranslation(0, 9.8, 0.6)));
  track.marks = m;
  track.setStartLights = (lit, go) =>
    bulbs.forEach((b, i) => b.material.color.setHex(go ? 0x22c55e : i < lit ? 0xff2e44 : 0x334155));

  // --- Everything that makes the place what it is --------------------------------
  const updates = [];
  const lapHooks = [];
  const localHooks = [];
  const glowList = [];
  world.decorate({
    kit, track, samples, spec, m, total, group, def,
    u: (units) => units / total,
    /** Matrix standing on the road surface at (t, lat), facing back towards oncoming karts. */
    on: (t, lat = 0, y = 0) => makeBasisMatrix(sampleTrack(track, t), lat, y),
    /** Same spot, but upright regardless of slope or banking. */
    upright: (t, lat = 0, y = 0) => {
      const s = sampleTrack(track, t);
      const p = s.pos.clone().addScaledVector(s.right, lat);
      return new THREE.Matrix4().makeRotationY(Math.atan2(-s.tangent.x, -s.tangent.z)).setPosition(p.x, p.y + y, p.z);
    },
    point: (t, lat = 0, y = 0) => {
      const s = sampleTrack(track, t);
      return s.pos.clone().addScaledVector(s.right, lat).addScaledVector(s.up, y);
    },
    add: (mesh, matrix) => {
      if (matrix) matrix.decompose(mesh.position, mesh.quaternion, mesh.scale);
      group.add(mesh);
      return mesh;
    },
    glow: (p, color, size) => glowList.push([p, color, size]),
    onUpdate: (fn) => updates.push(fn),
    onLap: (fn) => lapHooks.push(fn),
    onLocal: (fn) => localHooks.push(fn),
  });
  group.add(kit.build());
  // A light at each corner of a boost pad picks it out long before the arrows can be read
  for (const pad of track.boostPads) {
    for (const [end, side] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
      const s = sampleTrack(track, pad.t + end * pad.halfT);
      glowList.push([s.pos.clone().addScaledVector(s.right, pad.lat + side * pad.halfW).addScaledVector(s.up, 0.5), 0x38d0ff, 4.2]);
    }
  }
  rimColor.value.setHex(def.rim);
  let haloMesh = null;
  if (glowList.length) {
    haloMesh = halos(glowList);
    haloMesh.frustumCulled = false;
    group.add(haloMesh);
  }
  const air = drift(def.air);
  group.add(air.mesh);

  /** Tell the world which lap the leader is on, so it can escalate. */
  track.setLap = (lap) => {
    if (lap === track.lapStage) return;
    track.lapStage = lap;
    lapHooks.forEach((fn) => fn(lap));
  };
  /** Per-frame look at the local kart, for floors and props that react to it. */
  track.watchLocal = (racer, audio) => localHooks.forEach((fn) => fn(racer, audio));

  // --- Minimap -----------------------------------------------------------------
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const s of samples) {
    minX = Math.min(minX, s.pos.x); maxX = Math.max(maxX, s.pos.x);
    minZ = Math.min(minZ, s.pos.z); maxZ = Math.max(maxZ, s.pos.z);
  }
  const span = Math.max(maxX - minX, maxZ - minZ);
  const toMap = (p) => ({ x: (p.x - minX + (span - maxX + minX) / 2) / span, y: (p.z - minZ + (span - maxZ + minZ) / 2) / span });
  const spot = (o) => {
    const s = sampleTrack(track, o.t);
    return toMap(s.pos.addScaledVector(s.right, o.lat || 0));
  };
  track.worldToMinimap = toMap;
  track.minimapPoints = samples.filter((_, i) => i % 6 === 0).map((s) => toMap(s.pos));
  track.minimapMeta = {
    samples: samples.filter((_, i) => i % 5 === 0).map((s) => ({ ...toMap(s.pos), surface: s.surface, inTunnel: s.inTunnel, inGap: s.inGap, roadHW: s.roadHW })),
    shortcuts: [],
    boostPads: track.boostPads.map(spot),
    ramps: track.ramps.map(spot),
    cannons: track.cannons.map(spot),
  };

  // --- Per-frame update ----------------------------------------------------------
  const moodColor = new THREE.Color(def.fogColor);
  const target = new THREE.Color();
  let mood = null;
  const applyMood = (dt, snap) => {
    const z = (spec.moods || []).find((q) => isInTRange(track.focusT, q.from, q.to)) || null;
    const want = z || { fog: def.fogColor, near: def.fogNear, far: def.fogFar, ambient: def.light.ambient, sun: def.light.sunPower };
    const k = snap || !mood ? 1 : 1 - Math.exp(-dt * 3.2);
    if (!mood) mood = { near: want.near, far: want.far, ambient: want.ambient, sun: want.sun };
    moodColor.lerp(target.set(want.fog), k);
    for (const key of ['near', 'far', 'ambient', 'sun']) mood[key] += (want[key] - mood[key]) * k;
    hemi.intensity = mood.ambient;
    hemi.color.lerp(target.set(want.sky ?? def.light.sky), k);
    sun.intensity = mood.sun;
    if (track.fog) {
      track.fog.color.copy(moodColor);
      track.fog.near = mood.near;
      track.fog.far = mood.far;
    }
  };

  const hs = sampleTrack(track, 0);
  track.update = (dt, time, focusPos, simTime = time, simDt = dt) => {
    track.simTime = simTime;
    padTex.offset.y -= dt * 2.5;
    rampTex.offset.y -= dt * 2.8;
    scrolling.forEach(([tex, v]) => { tex.offset.y -= dt * v; });
    track.updateSunTarget(focusPos);
    applyMood(dt, false);
    if (haloMesh) haloMesh.material.uniforms.power.value = 0.88 + Math.sin(time * 7) * 0.05 + Math.sin(time * 3.1) * 0.07;
    track.boostRings.forEach((r, i) => { r.mesh.rotation.z = time * 2.2 + i; });
    track.mushrooms.forEach((p) => {
      if (p.wobble <= 0) return;
      p.wobble = Math.max(0, p.wobble - dt * 1.9);
      const w = Math.sin((1 - p.wobble) * 19) * p.wobble * 0.3;
      p.mesh.scale.set(1 + w * 0.5, 1 - w, 1 + w * 0.5);
    });
    track.hazards.forEach((h) => {
      if (simDt > 0) {
        h.knockedTimer = Math.max(0, h.knockedTimer - simDt);
        h.hitCooldown = h.knockedTimer;
        for (const [id, left] of h.perRacerCooldowns) {
          if (left - simDt <= 0) h.perRacerCooldowns.delete(id);
          else h.perRacerCooldowns.set(id, left - simDt);
        }
      }
      const st = h.script(simTime);
      if (st.t != null) h.t = wrapT(st.t);
      h.lat = st.lat;
      h.active = st.active !== false;
      sampleTrack(track, h.t, hs);
      const hop = h.knockedTimer > 0 ? Math.sin(Math.min(1, h.knockedTimer / 1.5) * Math.PI) * 4 : 0;
      placeOnTrack(h.mesh, hs, st.lat, (st.y || 0) + hop);
      // Once the player is past it, nothing may roll by the lens and fill the whole screen
      let ahead = h.t - (track.focusT ?? h.t);
      ahead -= Math.round(ahead);
      const room = LENS_ROOM + (h.radius || 0);
      const near = track.focus && ahead * track.totalLength < 1 && h.mesh.position.distanceToSquared(track.focus) < room * room;
      h.mesh.visible = st.hidden !== true && !near;
      h.worldPos.copy(h.mesh.position);
      h.animate?.(h.mesh, simTime, st, h);
    });
    updates.forEach((fn) => fn(dt, time, focusPos, simTime));
    air.update(dt, time, focusPos);
  };
  return track;
}
