import * as THREE from 'three';
import { shiny } from './quality.js';
import toyshop from './worlds/toyshop.js';
import sisters from './worlds/sisters.js';
import dechmont from './worlds/dechmont.js';
import { buildWorld } from './worlds/build.js';
import { skyDome } from './worlds/kit.js';
import {
  wrapT, makeRng, paintGeoColor, mergeGeoList, makeTransformMatrix, makeInstancedFromMatrices, makeCanvas, finalizeTexture,
  makeRainbowArchTexture, makePedestalPlaqueTexture, makeSnowflakeTexture, buildAuroraRibbons,
} from './worlds/parts.js';

export { wrapT, getSplitHalfWidthAt, sampleTrack, placeOnTrack } from './worlds/parts.js';
export { stepLanternRun } from './worlds/stars.js';

/** Changes whenever the courses do, so old records and ghosts are not compared with new roads. */
export const LAYOUT_VERSION = 'v3';

const WORLDS = [toyshop, sisters, dechmont];
export const TRACK_DEFINITIONS = WORLDS.map((w) => w.def);

const worldFor = (id) => WORLDS.find((w) => w.def.id === id) || WORLDS[0];

export function getTrackDef(trackId) {
  return worldFor(trackId).def;
}

export function buildTrack(trackId) {
  return buildWorld(worldFor(trackId));
}

/** Reflections for the karts, tinted to match the world they are in. */
export function buildTrackEnvironment(renderer, trackDef) {
  const def = trackDef || TRACK_DEFINITIONS[0];
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const canvas = makeCanvas(256, 128);
  const ctx = canvas.getContext('2d');
  const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, hex(def.light.sky));
  grad.addColorStop(0.5, hex(def.fogColor));
  grad.addColorStop(1, hex(def.light.ground));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);
  const tex = finalizeTexture(canvas);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(36, 16, 12), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide }));
  const sun = new THREE.Mesh(new THREE.SphereGeometry(4.6, 12, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.8, 2.5) }));
  sun.position.set(...def.sunPos).normalize().multiplyScalar(28);
  envScene.add(dome, sun);
  const envMap = pmrem.fromScene(envScene, 0.04).texture;
  [tex, dome.geometry, dome.material, sun.geometry, sun.material].forEach((o) => o.dispose());
  pmrem.dispose();
  return envMap;
}

function makeSnowSystem(intensity = 0.6) {
  const count = Math.round(320 * intensity);
  const pos = new Float32Array(count * 3);
  const rng = makeRng(5555);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (rng() - 0.5) * 140;
    pos[i * 3 + 1] = rng() * 64;
    pos[i * 3 + 2] = (rng() - 0.5) * 140;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    map: makeSnowflakeTexture(),
    color: 0xffffff,
    size: 0.9,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const mesh = new THREE.Points(geo, mat);
  mesh.frustumCulled = false;
  const update = (dt, time, focusPos) => {
    const arr = geo.attributes.position.array;
    const fx = focusPos ? focusPos.x : 0;
    const fy = focusPos ? focusPos.y : 0;
    const fz = focusPos ? focusPos.z : 0;
    for (let i = 0; i < count; i++) {
      const idx = i * 3;
      arr[idx + 1] -= dt * (6.2 + (i % 5) * 0.9);
      arr[idx] += Math.sin(time * 1.4 + i) * dt * 1.8;
      if (arr[idx + 1] < fy - 8) arr[idx + 1] = fy + 56;
      if (arr[idx] < fx - 70) arr[idx] += 140;
      else if (arr[idx] > fx + 70) arr[idx] -= 140;
      if (arr[idx + 2] < fz - 70) arr[idx + 2] += 140;
      else if (arr[idx + 2] > fz + 70) arr[idx + 2] -= 140;
    }
    geo.attributes.position.needsUpdate = true;
  };
  return { mesh, update };
}

export function buildPodiumScene(topRacers, createKartVisualFn) {
  const group = new THREE.Group();

  const sky = skyDome((ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h * 0.6);
    g.addColorStop(0, '#040a24');
    g.addColorStop(0.7, '#142a6b');
    g.addColorStop(1, '#3a4fa8');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 500; i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.3 + (i % 6) * 0.11})`;
      ctx.fillRect((i * 379) % w, (i * 83) % (h * 0.5), 2.5, 2.5);
    }
  });
  sky.scale.setScalar(0.24);
  group.add(sky);

  const aurora = buildAuroraRibbons(0, -10, 145, 54);
  group.add(aurora.group);

  group.add(new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 1.05));
  const key = new THREE.DirectionalLight(0xfff4d6, 1.65);
  key.position.set(14, 28, 22);
  group.add(key);

  const stage = new THREE.Mesh(
    new THREE.CylinderGeometry(24, 26, 2.0, 28),
    new THREE.MeshLambertMaterial({ color: 0xeef6ff })
  );
  stage.position.y = -1.0;
  group.add(stage);

  const arch = new THREE.Mesh(
    new THREE.TorusGeometry(12.5, 1.05, 8, 28, Math.PI),
    new THREE.MeshBasicMaterial({ map: makeRainbowArchTexture() })
  );
  arch.position.set(0, 0, -6.5);
  group.add(arch);

  const specs = [
    { rank: 1, x: 0, h: 3.6, color: 0xfacc15, bg: '#ca8a04', border: '#fef08a', label: '1ST' },
    { rank: 2, x: -5.5, h: 2.4, color: 0xcbd5e1, bg: '#64748b', border: '#f8fafc', label: '2ND' },
    { rank: 3, x: 5.5, h: 1.6, color: 0xd97706, bg: '#9a3412', border: '#fdba74', label: '3RD' },
  ];

  const karts = [];
  const stars = {}; // the top three, once they have dropped in
  specs.forEach((sp, i) => {
    const baseMat = new THREE.MeshLambertMaterial({ color: sp.color });
    const frontMat = new THREE.MeshBasicMaterial({
      map: makePedestalPlaqueTexture(sp.label, sp.bg, sp.border, sp.rank === 1),
    });
    const ped = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, sp.h, 4.4),
      [baseMat, baseMat, baseMat, baseMat, frontMat, baseMat]
    );
    ped.position.set(sp.x, sp.h * 0.5, 0);
    group.add(ped);

    const racer = topRacers && topRacers[i];
    if (racer && createKartVisualFn) {
      const kv = createKartVisualFn(racer, false);
      kv.root.position.set(sp.x, sp.h + 0.25, 0);
      kv.root.rotation.y = Math.PI;
      kv.root.visible = false;
      group.add(kv.root);
      karts.push(kv);
      stars[sp.rank] = { root: kv.root, y: sp.h + 0.25, x: sp.x, h: 0, v: 0 };
    }
  });

  // Everyone else gets to watch, and does not take it well
  (topRacers || []).slice(3, 8).forEach((racer, i, rest) => {
    const kv = createKartVisualFn(racer, false);
    const u = rest.length > 1 ? i / (rest.length - 1) - 0.5 : 0;
    const side = u < 0 || (u === 0 && i % 2) ? -1 : 1;
    kv.root.position.set(side * (9.6 + Math.abs(u) * 2.4), 0.05, 1.2 + (0.5 - Math.abs(u)) * 9);
    kv.root.rotation.y = Math.PI + side * 0.35;
    kv.root.scale.setScalar(0.85);
    group.add(kv.root);
    karts.push(kv);
  });

  const trunkM = [], t1M = [], t2M = [], starM = [];
  for (let i = 0; i < 9; i++) {
    const a = Math.PI + ((i - 4) / 8) * Math.PI * 0.92;
    const x = Math.sin(a) * 16.5;
    const z = Math.cos(a) * 14 - 2.5;
    const sc = i === 0 || i === 4 || i === 8 ? 1.55 : 1.25;
    trunkM.push(makeTransformMatrix(x, 1.4 * sc, z, 0, 0, 0, sc, sc, sc));
    t1M.push(makeTransformMatrix(x, 4.2 * sc, z, 0, 0, 0, sc, sc, sc));
    t2M.push(makeTransformMatrix(x, 6.8 * sc, z, 0, 0, 0, sc, sc, sc));
    starM.push(makeTransformMatrix(x, 9.2 * sc, z, 0, 0, 0, sc, sc, sc));
  }
  group.add(makeInstancedFromMatrices(new THREE.CylinderGeometry(0.35, 0.5, 3.0, 6), new THREE.MeshLambertMaterial({ color: 0x7c4a1d }), trunkM));
  const pineMat = new THREE.MeshLambertMaterial({ color: 0x16a34a });
  group.add(makeInstancedFromMatrices(new THREE.ConeGeometry(2.8, 4.6, 7), pineMat, t1M));
  group.add(makeInstancedFromMatrices(new THREE.ConeGeometry(1.9, 3.8, 7), pineMat, t2M));
  group.add(makeInstancedFromMatrices(new THREE.OctahedronGeometry(0.6, 0), new THREE.MeshBasicMaterial({ color: 0xfef08a }), starM));

  const confettiCount = 120;
  const rng = makeRng(7777);
  const confettiData = [];
  const confettiCols = [];
  const palette = [0xff2e63, 0xfacc15, 0x22c55e, 0x00e5ff, 0xe879f9, 0xffffff];
  for (let i = 0; i < confettiCount; i++) {
    confettiData.push({
      x: (rng() - 0.5) * 32,
      y: 2 + rng() * 18,
      z: (rng() - 0.5) * 20,
      speedY: 1.8 + rng() * 2.4,
      sway: 0.7 + rng() * 1.4,
      phase: rng() * Math.PI * 2,
    });
    confettiCols.push(new THREE.Color(palette[i % palette.length]));
  }
  const confettiMesh = makeInstancedFromMatrices(
    new THREE.OctahedronGeometry(0.24, 0),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
    confettiData.map((c) => makeTransformMatrix(c.x, c.y, c.z, 0, 0, 0, 1, 0.35, 1)),
    confettiCols
  );
  group.add(confettiMesh);

  // The West Lothian Cup is, of course, a cup of tea
  const gold = (geo, c = 0xfacc15) => paintGeoColor(geo, c);
  const lathe = (pts) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 26);
  const trophyMesh = new THREE.Mesh(
    mergeGeoList([
      gold(lathe([[0, 0], [1.5, 0.1], [1.75, 0.3], [1.68, 0.34], [1.4, 0.2], [0, 0.16]]), 0xfde68a),
      gold(lathe([[0, 0.18], [0.5, 0.2], [0.55, 0.36], [0.95, 0.7], [1.16, 1.25], [1.22, 1.75], [1.14, 1.75], [1.05, 1.25], [0.8, 0.78], [0, 0.6]])),
      gold(new THREE.TorusGeometry(0.44, 0.12, 8, 16).translate(1.42, 1.18, 0)),
      gold(new THREE.CylinderGeometry(1.1, 1.1, 0.06, 22).translate(0, 1.5, 0), 0x7c3f14),
      gold(new THREE.OctahedronGeometry(0.34, 0).scale(1, 1, 0.4).translate(0, 1.05, 1.16), 0xff2e63),
    ]),
    shiny({ vertexColors: true, emissive: 0x9a5b06, emissiveIntensity: 0.45, metalness: 0.7, roughness: 0.22, side: THREE.DoubleSide })
  );
  trophyMesh.visible = false;
  group.add(trophyMesh);
  const steam = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.2, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false }), 6);
  steam.frustumCulled = false;
  steam.visible = false;
  group.add(steam);
  let trophyDrop = 0;

  // Animated Festive Sky Fireworks (1 InstancedMesh, 2 alternating radial bursts behind rainbow arch!)
  const fwCount = 60;
  const fwPerBurst = 30;
  const fwGeo = new THREE.OctahedronGeometry(0.34, 0);
  const fwMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const fwMesh = new THREE.InstancedMesh(fwGeo, fwMat, fwCount);
  fwMesh.frustumCulled = false;
  const fwPalette = [0xfacc15, 0xff2e63, 0x00e5ff, 0x22c55e, 0xe879f9];
  const fwDirs = [];
  for (let i = 0; i < fwCount; i++) {
    const burstIdx = Math.floor(i / fwPerBurst);
    const localIdx = i % fwPerBurst;
    const phi = Math.acos(1 - (2 * (localIdx + 0.5)) / fwPerBurst);
    const theta = Math.PI * (1 + Math.sqrt(5)) * localIdx;
    const spd = 7.5 + (localIdx % 3) * 2.8;
    fwDirs.push({
      burstIdx,
      vx: Math.sin(phi) * Math.cos(theta) * spd,
      vy: Math.cos(phi) * spd,
      vz: Math.sin(phi) * Math.sin(theta) * spd,
    });
    fwMesh.setColorAt(i, new THREE.Color(fwPalette[(localIdx + burstIdx * 2) % fwPalette.length]));
  }
  if (fwMesh.instanceColor) fwMesh.instanceColor.needsUpdate = true;
  group.add(fwMesh);

  const snow = makeSnowSystem(0.75);
  group.add(snow.mesh);

  const dummy = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const scV = new THREE.Vector3(1, 0.35, 1);
  const tmpPos = new THREE.Vector3();
  const tmpFwScale = new THREE.Vector3();
  const center = new THREE.Vector3(0, 4, 0);

  const update = (dt, time) => {
    snow.update(dt, time, center);
    aurora.update(dt, time);

    // New arrivals drop out of the sky and bounce
    for (const s of Object.values(stars)) {
      if (!s.root.visible) continue;
      s.v -= 42 * dt;
      s.h += s.v * dt;
      if (s.h < 0) {
        s.h = 0;
        s.v = s.v < -3 ? -s.v * 0.38 : 0;
      }
      s.root.position.y = s.y + s.h;
    }

    // Trophy comes down last, still steaming
    if (trophyMesh.visible) {
      trophyDrop += (1 - trophyDrop) * Math.min(1, dt * 1.6);
      const y = specs[0].h + 3.55 + (1 - trophyDrop) * 13 + Math.sin(time * 2.2) * 0.16;
      trophyMesh.position.set(0, y, 0);
      trophyMesh.rotation.y = time * 1.1;
      for (let i = 0; i < 6; i++) {
        const u = (time * 0.45 + i / 6) % 1;
        const s = 0.5 + u * 1.6;
        dummy.makeScale(s, s, s).setPosition(Math.sin(u * 5 + i) * 0.4, y + 1.7 + u * 2.1, Math.cos(u * 4 + i) * 0.25);
        steam.setMatrixAt(i, dummy);
      }
      steam.instanceMatrix.needsUpdate = true;
    }

    // Zero-GC confetti
    for (let i = 0; i < confettiCount; i++) {
      const c = confettiData[i];
      c.y -= c.speedY * dt;
      if (c.y < 0.2) c.y = 19.0;
      e.set(time * 2.2 + c.phase, time * 1.8, c.phase);
      q.setFromEuler(e);
      tmpPos.set(c.x + Math.sin(time * c.sway + c.phase) * 1.1, c.y, c.z);
      dummy.compose(tmpPos, q, scV);
      confettiMesh.setMatrixAt(i, dummy);
    }
    confettiMesh.instanceMatrix.needsUpdate = true;

    // Alternating sky fireworks behind the rainbow arch
    for (let i = 0; i < fwCount; i++) {
      const fd = fwDirs[i];
      const period = 2.8;
      const localT = ((time + fd.burstIdx * 1.4) % period);
      const cx = fd.burstIdx === 0 ? -12 : 12;
      const cy = fd.burstIdx === 0 ? 15.5 : 17.5;
      const cz = -18;
      if (localT < 0.55) {
        // Rising spark trail
        const u = localT / 0.55;
        tmpPos.set(cx, 2 + u * (cy - 2), cz);
        const s = 0.45 * (1 - u * 0.3);
        tmpFwScale.set(s, s, s);
      } else {
        // Radial bloom burst
        const u = (localT - 0.55) / (period - 0.55);
        const ease = 1 - Math.pow(1 - u, 2.2);
        tmpPos.set(
          cx + fd.vx * ease,
          cy + fd.vy * ease - u * u * 3.8,
          cz + fd.vz * ease * 0.65
        );
        const s = Math.max(0.001, (1 - u) * 1.35);
        tmpFwScale.set(s, s, s);
      }
      e.set(time * 3 + i, time * 2, i);
      q.setFromEuler(e);
      dummy.compose(tmpPos, q, tmpFwScale);
      fwMesh.setMatrixAt(i, dummy);
    }
    fwMesh.instanceMatrix.needsUpdate = true;

    karts.forEach((kv, idx) => {
      if (kv && typeof kv.celebrate === 'function') kv.celebrate(time, idx, idx > 2);
    });
  };

  const scene = {
    group,
    update,
    focus: null,
    /** Bring on whoever came `rank`; `quietly` skips the drop. */
    land(rank, quietly = false) {
      const s = stars[rank];
      scene.focus = s?.x ?? 0;
      if (!s) return;
      s.root.visible = true;
      s.h = quietly ? 0 : 16;
      s.v = 0;
      if (rank === 1) {
        trophyMesh.visible = true;
        steam.visible = true;
      }
    },
    spot: (rank) => new THREE.Vector3(stars[rank]?.x ?? 0, (stars[rank]?.y ?? 2) + 2, 1),
  };
  return scene;
}
