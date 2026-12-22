import * as THREE from 'three';

/** Shared geometry, texture and track-sampling helpers used by every world. */
const WORLD_UP = new THREE.Vector3(0, 1, 0);
const SKID_POOL_SIZE = 240;

export function wrapT(t) {
  let w = t % 1;
  if (w < 0) w += 1;
  return w;
}

export function makeRng(seedStart) {
  let seed = seedStart >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function hash2D(ix, iz, seed = 1337) {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export function smoothstep(edge0, edge1, x) {
  if (edge1 === edge0) return x >= edge1 ? 1 : 0;
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function noise2D(x, z, seed = 1337) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2D(ix, iz, seed);
  const b = hash2D(ix + 1, iz, seed);
  const c = hash2D(ix, iz + 1, seed);
  const d = hash2D(ix + 1, iz + 1, seed);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

export function fbm2D(x, z, octaves = 3, seed = 1337) {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    value += amp * noise2D(x * freq, z * freq, seed + i * 97);
    norm += amp;
    freq *= 2.04;
    amp *= 0.5;
  }
  return value / norm;
}

export function paintGeoColor(geo, colorHex) {
  const c = new THREE.Color(colorHex);
  const count = geo.attributes.position.count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

export function mergeGeoList(geos) {
  const valid = geos.filter(Boolean);
  if (valid.length === 0) return new THREE.BufferGeometry();

  const nonIndexed = valid.map((g) => (g.index ? g.toNonIndexed() : g));
  let hasColor = false;
  let hasUV = false;
  let totalVerts = 0;

  for (let i = 0; i < nonIndexed.length; i++) {
    const g = nonIndexed[i];
    if (!g.attributes.normal) g.computeVertexNormals();
    if (g.attributes.color) hasColor = true;
    if (g.attributes.uv) hasUV = true;
    totalVerts += g.attributes.position.count;
  }

  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  const uv = hasUV ? new Float32Array(totalVerts * 2) : null;
  const col = hasColor ? new Float32Array(totalVerts * 3) : null;

  let vOffset = 0;
  for (let i = 0; i < nonIndexed.length; i++) {
    const g = nonIndexed[i];
    const pAttr = g.attributes.position;
    const nAttr = g.attributes.normal;
    const uAttr = g.attributes.uv;
    const cAttr = g.attributes.color;
    const cnt = pAttr.count;

    pos.set(pAttr.array, vOffset * 3);
    norm.set(nAttr.array, vOffset * 3);

    if (uv && uAttr) {
      uv.set(uAttr.array, vOffset * 2);
    }
    if (col) {
      if (cAttr) {
        col.set(cAttr.array, vOffset * 3);
      } else {
        for (let k = 0; k < cnt; k++) {
          const idx = (vOffset + k) * 3;
          col[idx] = 1;
          col[idx + 1] = 1;
          col[idx + 2] = 1;
        }
      }
    }

    vOffset += cnt;
    if (g !== valid[i]) g.dispose();
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  if (uv) out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (col) out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return out;
}

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function finalizeTexture(canvas, { repeatX = 1, repeatY = 1, wrapS = THREE.RepeatWrapping, wrapT = THREE.RepeatWrapping } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = wrapS;
  tex.wrapT = wrapT;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

export function buildMatrixForTrack(sample, lat = 0, yOffset = 0, scaleX = 1, scaleY = 1, scaleZ = 1, extraYaw = 0) {
  const pos = sample.pos.clone().addScaledVector(sample.right, lat).addScaledVector(sample.up, yOffset);
  const basis = new THREE.Matrix4().makeBasis(sample.right, sample.up, sample.tangent.clone().negate());
  const q = new THREE.Quaternion().setFromRotationMatrix(basis);
  if (extraYaw !== 0) {
    const qYaw = new THREE.Quaternion().setFromAxisAngle(WORLD_UP, extraYaw);
    q.multiply(qYaw);
  }
  const m = new THREE.Matrix4();
  m.compose(pos, q, new THREE.Vector3(scaleX, scaleY, scaleZ));
  return m;
}

export function makeTransformMatrix(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  const e = new THREE.Euler(rx, ry, rz, 'YXZ');
  const q = new THREE.Quaternion().setFromEuler(e);
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz));
}

export function makeInstancedFromMatrices(geo, mat, matrices, colors = null) {
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, matrices.length));
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  if (matrices.length === 0) {
    mesh.setMatrixAt(0, zero);
  } else {
    for (let i = 0; i < matrices.length; i++) {
      mesh.setMatrixAt(i, matrices[i]);
      if (colors && colors[i] != null) {
        mesh.setColorAt(i, colors[i] instanceof THREE.Color ? colors[i] : new THREE.Color(colors[i]));
      }
    }
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (colors && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.frustumCulled = false;
  return mesh;
}

export function makeBasisMatrix(sample, lat = 0, yOffset = 0) {
  const m = new THREE.Matrix4().makeBasis(sample.right, sample.up, sample.tangent.clone().negate());
  const p = sample.pos.clone().addScaledVector(sample.right, lat).addScaledVector(sample.up, yOffset);
  m.setPosition(p);
  return m;
}

export function isInTRange(t, tStart, tEnd) {
  const wt = wrapT(t);
  if (tStart <= tEnd) return wt >= tStart && wt <= tEnd;
  return wt >= tStart || wt <= tEnd;
}

export function getGapAt(roadGaps, t) {
  if (!roadGaps) return null;
  const wt = wrapT(t);
  for (let i = 0; i < roadGaps.length; i++) {
    const g = roadGaps[i];
    if (isInTRange(wt, g.tStart, g.tEnd)) return g;
  }
  return null;
}

export function getSplitHalfWidthAt(splitZones, t) {
  if (!splitZones) return 0;
  const wt = wrapT(t);
  for (let i = 0; i < splitZones.length; i++) {
    const sz = splitZones[i];
    if (isInTRange(wt, sz.tStart, sz.tEnd)) {
      const fade = sz.fade || 0.018;
      const inB = smoothstep(sz.tStart, sz.tStart + fade, wt);
      const outB = 1 - smoothstep(sz.tEnd - fade, sz.tEnd, wt);
      return sz.gapHW * inB * outB;
    }
  }
  return 0;
}

export function evaluateDynamicWidth(t, baseW, zones) {
  let w = baseW;
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i];
    const fade = z.fade || 0.025;
    const u = smoothstep(z.tStart - fade, z.tStart + fade * 0.6, t) *
              (1 - smoothstep(z.tEnd - fade * 0.6, z.tEnd + fade, t));
    if (u > 0.0001) {
      w = w * (1 - u) + z.width * u;
    }
  }
  return w;
}

export function isWallOpen(abyssZones, t, side) {
  if (!abyssZones) return false;
  for (let i = 0; i < abyssZones.length; i++) {
    const z = abyssZones[i];
    if (isInTRange(t, z.tStart, z.tEnd) && (z.side === 0 || z.side === side)) {
      return true;
    }
  }
  return false;
}

export function makeStarShape(outerR, innerR, points = 5) {
  const shape = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const a = (i * Math.PI) / points + Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

/** Hot arrows on near black, with a bright rim: it has to stand out on every colour of road. */
export function makeBoostPadTexture() {
  const c = makeCanvas(128, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0b1036';
  ctx.fillRect(0, 0, 128, 256);
  const arrow = (y, grow) => {
    ctx.beginPath();
    ctx.moveTo(20 - grow, y + 50 + grow);
    ctx.lineTo(64, y + 6 - grow);
    ctx.lineTo(108 + grow, y + 50 + grow);
    ctx.lineTo(108 + grow, y + 80 + grow);
    ctx.lineTo(64, y + 36 + grow);
    ctx.lineTo(20 - grow, y + 80 + grow);
    ctx.closePath();
    ctx.fill();
  };
  // Three to a repeat, wrapping round the join
  for (let y = -256 / 3; y < 256; y += 256 / 3) {
    ctx.fillStyle = '#ff3d00';
    arrow(y, 4);
    ctx.fillStyle = '#ffd400';
    arrow(y, -2);
  }
  ctx.fillStyle = '#00c8ff';
  ctx.fillRect(0, 0, 11, 256);
  ctx.fillRect(117, 0, 11, 256);
  ctx.fillStyle = '#e6fbff';
  ctx.fillRect(2, 0, 4, 256);
  ctx.fillRect(122, 0, 4, 256);
  return finalizeTexture(c);
}

export function makeRampTexture() {
  const c = makeCanvas(128, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ff6b00';
  ctx.fillRect(0, 0, 128, 256);
  for (let y = 0; y < 256; y += 64) {
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.moveTo(10, y + 46);
    ctx.lineTo(64, y + 6);
    ctx.lineTo(118, y + 46);
    ctx.lineTo(118, y + 62);
    ctx.lineTo(64, y + 24);
    ctx.lineTo(10, y + 62);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#00e5ff';
  ctx.fillRect(0, 0, 12, 256);
  ctx.fillRect(116, 0, 12, 256);
  return finalizeTexture(c);
}

export function makeRainbowArchTexture() {
  const c = makeCanvas(512, 128);
  const ctx = c.getContext('2d');
  const cols = ['#ff2e63', '#ff8c1a', '#ffe629', '#20e373', '#00c6ff', '#6c5ce7', '#d946ef'];
  const bh = 128 / cols.length;
  cols.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.fillRect(0, i * bh, 512, bh + 1);
  });
  return finalizeTexture(c, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
}

export function makeCheckeredTexture() {
  const c = makeCanvas(256, 128);
  const ctx = c.getContext('2d');
  const sq = 32;
  for (let y = 0; y < 128; y += sq) {
    for (let x = 0; x < 256; x += sq) {
      ctx.fillStyle = ((x / sq + y / sq) % 2 === 0) ? '#ffffff' : '#0f172a';
      ctx.fillRect(x, y, sq, sq);
    }
  }
  return finalizeTexture(c);
}

export function makeSkidMarkTexture() {
  const c = makeCanvas(64, 128);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.2, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.8, 'rgba(255,255,255,0.9)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(10, 0, 44, 128);
  return finalizeTexture(c, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
}

export function makeSnowflakeTexture() {
  const c = makeCanvas(32, 32);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.55, 'rgba(235,248,255,0.8)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  return finalizeTexture(c, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
}

export function makePedestalPlaqueTexture(rankLabel, bg, border, isGold) {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = border;
  ctx.lineWidth = 18;
  ctx.strokeRect(12, 12, 232, 232);
  ctx.fillStyle = isGold ? '#fef9c3' : '#ffffff';
  ctx.font = '900 84px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(rankLabel, 128, 128);
  return finalizeTexture(c, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
}

export function sampleTrack(track, t, out = null) {
  const res = out || {
    pos: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
    bank: 0,
    curvature: 0,
    surface: 'road',
    roadHW: track.roadHalfWidth || 10,
    wallHW: track.wallHalfWidth || 15.6,
    inTunnel: false,
    inGap: false,
  };

  const wt = wrapT(t);
  const n = track.samples.length;
  const f = wt * n;
  const i0 = Math.floor(f) % n;
  const i1 = (i0 + 1) % n;
  const alpha = f - Math.floor(f);

  const s0 = track.samples[i0];
  const s1 = track.samples[i1];

  res.pos.lerpVectors(s0.pos, s1.pos, alpha);
  res.tangent.lerpVectors(s0.tangent, s1.tangent, alpha).normalize();
  res.right.lerpVectors(s0.right, s1.right, alpha).normalize();
  res.up.lerpVectors(s0.up, s1.up, alpha).normalize();
  res.bank = s0.bank + (s1.bank - s0.bank) * alpha;
  res.curvature = s0.curvature + (s1.curvature - s0.curvature) * alpha;
  res.surface = alpha < 0.5 ? s0.surface : s1.surface;
  res.roadHW = s0.roadHW + (s1.roadHW - s0.roadHW) * alpha;
  res.wallHW = s0.wallHW + (s1.wallHW - s0.wallHW) * alpha;
  res.inTunnel = alpha < 0.5 ? s0.inTunnel : s1.inTunnel;
  res.inGap = alpha < 0.5 ? s0.inGap : s1.inGap;

  return res;
}

export function placeOnTrack(obj, sample, lat = 0, yOffset = 0) {
  obj.position
    .copy(sample.pos)
    .addScaledVector(sample.right, lat)
    .addScaledVector(sample.up, yOffset);

  const m = new THREE.Matrix4().makeBasis(
    sample.right,
    sample.up,
    sample.tangent.clone().negate()
  );
  obj.quaternion.setFromRotationMatrix(m);
}

export function buildBoostRingMesh(ringSpec, track) {
  const torus = new THREE.TorusGeometry(ringSpec.radius, 0.54, 8, 24);
  const p = torus.attributes.position;
  const cArr = new Float32Array(p.count * 3);
  const cols = [0xff2e63, 0xff9f1c, 0xffe629, 0x20e373, 0x00e5ff, 0xe879f9];
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const ang = (Math.atan2(p.getY(i), p.getX(i)) + Math.PI) / (Math.PI * 2);
    c.setHex(cols[Math.floor(ang * cols.length) % cols.length]);
    cArr[i * 3] = c.r; cArr[i * 3 + 1] = c.g; cArr[i * 3 + 2] = c.b;
  }
  torus.setAttribute('color', new THREE.BufferAttribute(cArr, 3));

  const geos = [torus];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const star = new THREE.OctahedronGeometry(0.95, 0);
    star.translate(Math.cos(a) * (ringSpec.radius + 0.45), Math.sin(a) * (ringSpec.radius + 0.45), 0);
    geos.push(paintGeoColor(star, 0xfef08a));
  }
  const mesh = new THREE.Mesh(mergeGeoList(geos), new THREE.MeshBasicMaterial({ vertexColors: true }));
  placeOnTrack(mesh, sampleTrack(track, ringSpec.t), ringSpec.lat, ringSpec.y);
  return mesh;
}

export function makeJumpRampMesh(rampSpec, track, rampMat) {
  const g = new THREE.Group();
  const deckGeo = new THREE.BoxGeometry(5.6, 0.6, 7.6);
  deckGeo.rotateX(0.24);
  const mesh = new THREE.Mesh(deckGeo, rampMat);
  mesh.position.y = 0.9;
  g.add(mesh);
  placeOnTrack(g, sampleTrack(track, rampSpec.t), rampSpec.lat, 0);
  return g;
}

export function buildBoostPadsMerged(track, boostMat) {
  const geos = [];
  const sample = sampleTrack(track, 0);
  track.boostPads.forEach((pad) => {
    sampleTrack(track, pad.t, sample);
    const g = new THREE.PlaneGeometry(pad.halfW * 2, pad.halfT * 2 * track.totalLength);
    g.rotateX(-Math.PI / 2);
    g.applyMatrix4(makeBasisMatrix(sample, pad.lat, 0.11));
    geos.push(g);
  });
  return new THREE.Mesh(mergeGeoList(geos), boostMat);
}

export function buildAuroraRibbons(centerX, centerZ, radius = 440, baseY = 145) {
  const configs = [
    { colA: 0x00ffaa, colB: 0x00c6ff, h: 92, yOff: 0, speed: 0.65 },
    { colA: 0xc026d3, colB: 0x38bdf8, h: 74, yOff: 38, speed: -0.52 },
  ];
  const uniformsList = [];
  const g = new THREE.Group();
  configs.forEach((cfg, idx) => {
    const geo = new THREE.CylinderGeometry(radius + idx * 35, radius + idx * 35, cfg.h, 48, 1, true);
    const u = {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color(cfg.colA) },
      uColorB: { value: new THREE.Color(cfg.colB) },
      uSpeed: { value: cfg.speed },
    };
    uniformsList.push(u);
    const mat = new THREE.ShaderMaterial({
      uniforms: u,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
      vertexShader: `
        varying vec2 vUv;
        uniform float uTime;
        uniform float uSpeed;
        void main() {
          vUv = uv;
          vec3 p = position;
          float wave = sin(uv.x * 18.84 + uTime * uSpeed) * 26.0 + cos(uv.x * 31.4 - uTime * 0.45) * 14.0;
          p.x += normal.x * wave;
          p.z += normal.z * wave;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform float uTime;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform float uSpeed;
        void main() {
          float curtain = pow(max(0.0, sin(vUv.x * 37.68 + uTime * uSpeed * 1.4)), 2.0) * 0.65 + 0.35;
          float vFade = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.28, vUv.y);
          vec3 col = mix(uColorA, uColorB, vUv.y * 0.85 + 0.15 * sin(uTime + vUv.x * 12.0));
          gl_FragColor = vec4(col, vFade * curtain * 0.48);
        }
      `,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(centerX, baseY + cfg.yOff, centerZ);
    g.add(m);
  });
  return {
    group: g,
    update: (_dt, time) => {
      for (let i = 0; i < uniformsList.length; i++) uniformsList[i].uTime.value = time;
    },
  };
}

export function createSkidMarkPool() {
  const geo = new THREE.PlaneGeometry(0.42, 1.48).rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: makeSkidMarkTexture(),
    color: 0xffffff,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, SKID_POOL_SIZE);
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const initCol = new THREE.Color(0x1e293b);
  for (let i = 0; i < SKID_POOL_SIZE; i++) {
    mesh.setMatrixAt(i, zero);
    mesh.setColorAt(i, initCol);
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

  let cursor = 0;
  const vR = new THREE.Vector3();
  const vU = new THREE.Vector3();
  const vT = new THREE.Vector3();
  const vNegT = new THREE.Vector3();
  const vPos = new THREE.Vector3();
  const mBasis = new THREE.Matrix4();
  const col = new THREE.Color();

  const addSkidMark = (worldPos, rightVec, upVec, tangentVec, colorHex = 0x243042) => {
    if (!worldPos || !rightVec || !upVec || !tangentVec) return;
    vU.copy(upVec).normalize();
    vT.copy(tangentVec).normalize();
    vR.crossVectors(vT, vU);
    if (vR.lengthSq() < 0.0001) vR.copy(rightVec).normalize();
    else vR.normalize();
    vNegT.copy(vT).negate();
    mBasis.makeBasis(vR, vU, vNegT);
    col.set(colorHex != null ? colorHex : 0x243042);

    for (let side = -1; side <= 1; side += 2) {
      vPos.copy(worldPos).addScaledVector(vR, side * 0.95).addScaledVector(vT, -0.78).addScaledVector(vU, 0.08);
      mBasis.setPosition(vPos);
      mesh.setMatrixAt(cursor, mBasis);
      mesh.setColorAt(cursor, col);
      cursor = (cursor + 1) % SKID_POOL_SIZE;
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  };
  return { mesh, addSkidMark };
}

