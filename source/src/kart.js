import * as THREE from 'three';
import { shiny } from './quality.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { castOf } from './cast.js';
import { kartGeometry, rearAxleGeometry, wheelGeometry, signatureHat } from './karts.js';
import { gagGeometry } from './gags.js';
import { faceTexture } from './faces.js';

export const KART_COLORS = [
  { id: 'crimson', name: 'Santa Red', hex: '#e63946' },
  { id: 'royal', name: 'Loch Blue', hex: '#2563eb' },
  { id: 'emerald', name: 'Pine Green', hex: '#10b981' },
  { id: 'tangerine', name: 'Clementine', hex: '#f97316' },
  { id: 'berry', name: 'Holly Pink', hex: '#ec4899' },
  { id: 'violet', name: 'Sugar Plum', hex: '#8b5cf6' },
  { id: 'ice', name: 'Frost Cyan', hex: '#06b6d4' },
  { id: 'gold', name: 'Tinsel Gold', hex: '#eab308' },
];

// Matches PHYSICS.SPIN_DURATION
const SPIN_SECONDS = 0.95;
/** How long the slapstick lasts, and how many times the kart goes round while it does. */
const GAG_SECONDS = 1.75;
const SPIN_TURNS = { snow: 1, gift: 1, bell: 0, blizzard: 0, sprout: 1, star: 2 };

// ---------------------------------------------------------------------------
// Reusable Temp Objects (Zero Per-Frame GC)
// ---------------------------------------------------------------------------
const _dummy = new THREE.Object3D();
const _tmpColor = new THREE.Color();
const _tmpMat4 = new THREE.Matrix4();
const _tmpQuat = new THREE.Quaternion();
const _tmpEuler = new THREE.Euler();
const _tmpVec = new THREE.Vector3();
const _tmpScale = new THREE.Vector3(1, 1, 1);

// ---------------------------------------------------------------------------
// Geometry Merge + Vertex-Color Baking Helpers
// ---------------------------------------------------------------------------
function prepPartGeometry(rawGeo, opts = {}) {
  const {
    pos,
    rot,
    scale,
    matrix,
    color,
    colorFn,
    stripUV = false,
  } = opts;

  let g = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();

  if (matrix) {
    g.applyMatrix4(matrix);
  } else if (pos || rot || scale) {
    _tmpVec.set(pos ? pos[0] : 0, pos ? pos[1] : 0, pos ? pos[2] : 0);
    _tmpEuler.set(rot ? rot[0] : 0, rot ? rot[1] : 0, rot ? rot[2] : 0);
    _tmpQuat.setFromEuler(_tmpEuler);
    if (typeof scale === 'number') {
      _tmpScale.setScalar(scale);
    } else if (scale) {
      _tmpScale.set(scale[0], scale[1], scale[2]);
    } else {
      _tmpScale.set(1, 1, 1);
    }
    _tmpMat4.compose(_tmpVec, _tmpQuat, _tmpScale);
    g.applyMatrix4(_tmpMat4);
  }

  // Strip unused attributes so mergeGeometries never mismatches
  for (const key of Object.keys(g.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv' && key !== 'color') {
      g.deleteAttribute(key);
    }
  }

  if (!g.attributes.normal) {
    g.computeVertexNormals();
  }

  const count = g.attributes.position.count;
  if (stripUV) {
    if (g.attributes.uv) g.deleteAttribute('uv');
  } else if (!g.attributes.uv) {
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
  }

  if (color !== undefined || colorFn) {
    const colors = new Float32Array(count * 3);
    const base = color !== undefined ? new THREE.Color(color) : null;
    const p = g.attributes.position;
    for (let i = 0; i < count; i++) {
      const c = colorFn ? colorFn(p.getX(i), p.getY(i), p.getZ(i), i) : base;
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  }

  return g;
}

function mergeBaked(parts, withColors = false, includeUV = true) {
  const prepped = parts.map((pt) => {
    const g = prepPartGeometry(pt.geo, {
      pos: pt.pos,
      rot: pt.rot,
      scale: pt.scale,
      matrix: pt.matrix,
      color: withColors ? (pt.color !== undefined ? pt.color : 0xffffff) : undefined,
      colorFn: withColors ? pt.colorFn : undefined,
      stripUV: !includeUV,
    });
    if (pt.disposeSource && pt.geo && pt.geo.dispose) pt.geo.dispose();
    return g;
  });

  const merged = mergeGeometries(prepped, false);
  for (let i = 0; i < prepped.length; i++) prepped[i].dispose();
  if (!merged) {
    throw new Error('mergeBaked: mergeGeometries returned null — attribute mismatch');
  }
  merged.computeBoundingSphere();
  return merged;
}

// ---------------------------------------------------------------------------
// Shared Procedural Canvas Textures (Shadow, Underglow)
// ---------------------------------------------------------------------------
let _contactShadowTex = null;
let _underglowTex = null;
let _underglowGeo = null;
const _nameplateTexCache = new Map();

function getUnderglowTexture() {
  if (_underglowTex) return _underglowTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.72)');
  grad.addColorStop(0.72, 'rgba(255, 255, 255, 0.22)');
  grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  _underglowTex = new THREE.CanvasTexture(canvas);
  _underglowTex.colorSpace = THREE.SRGBColorSpace;
  return _underglowTex;
}

function getUnderglowGeo() {
  if (_underglowGeo) return _underglowGeo;
  _underglowGeo = new THREE.PlaneGeometry(3.8, 4.4);
  _underglowGeo.rotateX(-Math.PI / 2);
  return _underglowGeo;
}

function getContactShadowTexture() {
  if (_contactShadowTex) return _contactShadowTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 60);
  grad.addColorStop(0.0, 'rgba(6, 12, 26, 0.72)');
  grad.addColorStop(0.45, 'rgba(8, 16, 34, 0.46)');
  grad.addColorStop(0.78, 'rgba(10, 20, 42, 0.16)');
  grad.addColorStop(1.0, 'rgba(10, 20, 42, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  _contactShadowTex = new THREE.CanvasTexture(canvas);
  _contactShadowTex.colorSpace = THREE.SRGBColorSpace;
  return _contactShadowTex;
}

function makeNameplateSprite(name, colorHex) {
  const key = `${name || 'Racer'}|${colorHex || '#38bdf8'}`;
  let tex = _nameplateTexCache.get(key);
  if (!tex) {
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 84;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
    ctx.beginPath();
    ctx.roundRect(10, 12, 300, 60, 28);
    ctx.fill();

    ctx.lineWidth = 5;
    ctx.strokeStyle = colorHex || '#38bdf8';
    ctx.stroke();

    ctx.fillStyle = colorHex || '#38bdf8';
    ctx.beginPath();
    ctx.arc(44, 42, 13, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 32px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText((name || 'Racer').slice(0, 11), 70, 44);

    tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    _nameplateTexCache.set(key, tex);
  }

  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(3.1, 0.82, 1);
  sprite.position.set(0, 3.15, 0);
  return sprite;
}

// ---------------------------------------------------------------------------
// Shared Base Geometry Builders (Sculpted MK8 Silhouette, Low Draw Calls)
// ---------------------------------------------------------------------------
function getCartoonStarGeometry() {
  const shape = new THREE.Shape();
  const spikes = 5;
  const outerR = 0.21;
  const innerR = 0.095;
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const ang = (i / (spikes * 2)) * Math.PI * 2 + Math.PI / 2;
    const px = Math.cos(ang) * r;
    const py = Math.sin(ang) * r;
    if (i === 0) shape.moveTo(px, py);
    else shape.lineTo(px, py);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.064,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.016,
    bevelSegments: 1,
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

// Curved face decal cap matching front (-Z) of driver head sphere (r=0.42 -> cap r=0.429)
function makeCurvedFacePatchGeometry() {
  const segX = 10;
  const segY = 8;
  const r = 0.429;
  const halfYaw = 0.72;
  const pitchMin = -0.58;
  const pitchMax = 0.48;

  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iy = 0; iy <= segY; iy++) {
    const v = iy / segY;
    const pitch = pitchMin + v * (pitchMax - pitchMin);
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);

    for (let ix = 0; ix <= segX; ix++) {
      const u = ix / segX;
      // Viewing from -Z looking toward +Z: +X is viewer left, -X is viewer right
      const yaw = (0.5 - u) * 2 * halfYaw;
      positions.push(
        Math.sin(yaw) * cp * r,
        sp * r,
        -Math.cos(yaw) * cp * r
      );
      uvs.push(u, v);
    }
  }

  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * (segX + 1) + ix;
      const b = a + 1;
      const c = a + (segX + 1);
      const d = c + 1;
      // Outward winding toward -Z
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// ---------------------------------------------------------------------------
// Module-Scope Shared Static Geometry Caches (Zero Redundant Builds!)
// ---------------------------------------------------------------------------
let _staticGeos = null;
const _steerWheelGeoCache = new Map();
const _torsoGeoCache = new Map();
const _scarfTailGeoCache = new Map();
const _armGeoCache = new Map();
const _headHatGeoCache = new Map();

function getSharedStaticGeometries() {
  if (_staticGeos) return _staticGeos;

  const starGeo = getCartoonStarGeometry();

  // 1. Contact Shadow Blob Plane
  const shadowPlane = new THREE.PlaneGeometry(2.85, 4.15);

  const GOLD = 0xfacc15;

  // 10. Dual Exhaust Boost Flames (additive VC — tint dynamically with boost tier!)
  const flameParts = [];
  [-0.42, 0.42].forEach((x) => {
    const pMat = new THREE.Matrix4().compose(
      new THREE.Vector3(x, 0.80, 1.24),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.34, 0, 0)),
      new THREE.Vector3(1, 1, 1)
    ).multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.34));

    const outerCone = new THREE.ConeGeometry(0.24, 1.38, 8);
    outerCone.rotateX(Math.PI / 2);
    outerCone.translate(0, 0, 0.65);

    const shockCone = new THREE.ConeGeometry(0.35, 1.75, 8, 1, true);
    shockCone.rotateX(Math.PI / 2);
    shockCone.translate(0, 0, 0.82);

    const innerCore = new THREE.ConeGeometry(0.135, 0.86, 7);
    innerCore.rotateX(Math.PI / 2);
    innerCore.translate(0, 0, 0.40);

    const shockRing = new THREE.TorusGeometry(0.23, 0.032, 5, 12);
    shockRing.translate(0, 0, 0.52);

    flameParts.push(
      { geo: outerCone, matrix: pMat, color: 0xb8b8b8, disposeSource: true },
      { geo: shockCone, matrix: pMat, colorFn: (_vx, _vy, vz) => {
        // Post-transform vz runs from ~1.56 (nozzle) to ~3.21 (tail tip)
        const f = THREE.MathUtils.clamp(1 - (vz - 1.56) / 1.65, 0.04, 0.58);
        return new THREE.Color(f, f, f);
      }, disposeSource: true },
      { geo: innerCore, matrix: pMat, color: 0xffffff, disposeSource: true },
      { geo: shockRing, matrix: pMat, color: 0x808080, disposeSource: true }
    );
  });
  // Pivot flames right at dual exhaust nozzle tips (y=0.91, z=1.56) so scaling stays pinned!
  const boostFlames = mergeBaked(flameParts, true, false);
  boostFlames.translate(0, -0.91, -1.56);

  // 11. Smart Steering Golden Antenna
  const antenna = mergeBaked([
    { geo: new THREE.CylinderGeometry(0.075, 0.095, 0.12, 8), color: GOLD, disposeSource: true },
    { geo: new THREE.CylinderGeometry(0.022, 0.042, 0.94, 7), pos: [0, 0.48, 0.08], rot: [0.16, 0, 0], color: GOLD, disposeSource: true },
    { geo: new THREE.SphereGeometry(0.12, 9, 7), pos: [0, 0.96, 0.16], color: 0x67e8f9, disposeSource: true },
  ], true, false);

  // 12. 3D Cartoon Dizzy Stars Ring
  const dizzyParts = [
    { geo: new THREE.TorusGeometry(0.84, 0.024, 5, 22), rot: [Math.PI / 2, 0, 0], color: 0xfde047, disposeSource: true },
  ];
  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * Math.PI * 2;
    dizzyParts.push({
      geo: starGeo,
      pos: [Math.cos(ang) * 0.84, (i % 2 === 0 ? 0.06 : -0.05), Math.sin(ang) * 0.84],
      rot: [0.15, -ang, 0],
      scale: 1.08,
      color: 0xfef08a,
    });
  }
  const dizzyStars = mergeBaked(dizzyParts, true, false);

  // 13. Swirling Star-Power Rainbow Aura (3 tilted rings + 6 orbiting 3D stars, subtle rainbow VC!)
  const starAuraParts = [
    { geo: new THREE.TorusGeometry(1.62, 0.052, 6, 24), rot: [0.42, 0, 0.35], color: 0xffe49e, disposeSource: true },
    { geo: new THREE.TorusGeometry(1.82, 0.044, 6, 24), rot: [-0.58, 0, 0.72], color: 0xa5f3fc, disposeSource: true },
    { geo: new THREE.TorusGeometry(1.44, 0.038, 6, 22), rot: [1.15, 0, -0.28], color: 0xf5d0fe, disposeSource: true },
  ];
  const auraPalette = [0xfef08a, 0x67e8f9, 0xf9a8d4, 0x86efac, 0xfdba74, 0xd8b4fe];
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const rad = i % 2 === 0 ? 1.66 : 1.40;
    starAuraParts.push({
      geo: starGeo,
      pos: [Math.cos(ang) * rad, Math.sin(ang * 2) * 0.56, Math.sin(ang) * rad * 1.08],
      rot: [0.4, ang, 0.3],
      scale: 0.92,
      color: auraPalette[i],
    });
  }
  const starAura = mergeBaked(starAuraParts, true, false);

  // 14. On-Kart Item-Use Pop Burst (expanding rings + 8 radiating stars/shards!)
  const popParts = [
    { geo: new THREE.TorusGeometry(0.68, 0.088, 6, 24), rot: [Math.PI / 2, 0, 0], color: 0xffffff, disposeSource: true },
    { geo: new THREE.TorusGeometry(0.62, 0.046, 5, 22), rot: [Math.PI / 2 + 0.24, 0, 0], color: 0xffffff, disposeSource: true },
    { geo: new THREE.TorusGeometry(0.65, 0.052, 5, 22), rot: [0.32, 0.25, Math.PI / 4], color: 0xdddddd, disposeSource: true },
  ];
  const popShardGeo = new THREE.OctahedronGeometry(0.115, 0);
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const isStar = i % 2 === 0;
    popParts.push({
      geo: isStar ? starGeo : popShardGeo,
      pos: [Math.cos(ang) * 0.92, (i % 2 === 0 ? 0.24 : -0.10), Math.sin(ang) * 0.92],
      rot: [ang * 0.5, ang, 0.4],
      scale: isStar ? 0.85 : 1.05,
      color: isStar ? 0xffffff : 0xe5e5e5,
    });
  }
  popShardGeo.dispose();
  const itemPop = mergeBaked(popParts, true, false);

  // 15. Trailed Shield Geometries (Bauble & Snowball — 1 mesh swaps between them!)
  const baubleShield = mergeBaked([
    { geo: new THREE.SphereGeometry(0.42, 12, 10), color: 0xdc2626, disposeSource: true },
    { geo: new THREE.TorusGeometry(0.42, 0.06, 5, 14), rot: [Math.PI / 2, 0, 0], color: GOLD, disposeSource: true },
    { geo: new THREE.CylinderGeometry(0.13, 0.15, 0.15, 8), pos: [0, 0.45, 0], color: GOLD, disposeSource: true },
    { geo: new THREE.TorusGeometry(0.08, 0.025, 5, 10), pos: [0, 0.56, 0], color: 0xfef08a, disposeSource: true },
  ], true, false);

  const snowballShield = mergeBaked([
    { geo: new THREE.SphereGeometry(0.40, 12, 10), color: 0xe0f2fe, disposeSource: true },
    { geo: new THREE.TorusGeometry(0.54, 0.055, 5, 16), rot: [Math.PI / 2, 0, 0], color: 0x7dd3fc, disposeSource: true },
  ], true, false);

  // 16. NEW: Festive Elf Rescue Drone (Lakitu!) — Cloud sleigh + Elf pilot + candy-cane rod + glowing line!
  const ELF_GREEN = 0x16a34a;
  const ELF_RED = 0xdc2626;
  const CLOUD_WHITE = 0xf8fafc;
  const CLOUD_ICE = 0xdbeafe;
  const SKIN = 0xfcd5b5;
  const LINE_CYAN = 0x67e8f9;

  const droneParts = [
    // Fluffy hovering cloud-sleigh puffs
    { geo: new THREE.SphereGeometry(0.58, 10, 8), pos: [0, 3.72, 0], scale: [1.35, 0.58, 1.08], color: CLOUD_WHITE, disposeSource: true },
    { geo: new THREE.SphereGeometry(0.38, 9, 7), pos: [-0.62, 3.68, 0.12], scale: [1.05, 0.72, 0.95], color: CLOUD_WHITE, disposeSource: true },
    { geo: new THREE.SphereGeometry(0.38, 9, 7), pos: [0.62, 3.68, 0.12], scale: [1.05, 0.72, 0.95], color: CLOUD_WHITE, disposeSource: true },
    { geo: new THREE.SphereGeometry(0.36, 8, 7), pos: [0, 3.64, -0.46], scale: [1.18, 0.65, 0.9], color: CLOUD_WHITE, disposeSource: true },
    { geo: new THREE.SphereGeometry(0.36, 8, 7), pos: [0, 3.64, 0.46], scale: [1.18, 0.65, 0.9], color: CLOUD_WHITE, disposeSource: true },
    // Cool ice-blue shaded underside cushion
    { geo: new THREE.SphereGeometry(0.52, 9, 7), pos: [0, 3.52, 0], scale: [1.28, 0.35, 1.02], color: CLOUD_ICE, disposeSource: true },
    // Festive gold hover-drone trim ring & twin side mini-thruster rings
    { geo: new THREE.TorusGeometry(0.84, 0.045, 6, 18), pos: [0, 3.68, 0], rot: [Math.PI / 2, 0, 0], color: GOLD, disposeSource: true },
    { geo: new THREE.TorusGeometry(0.26, 0.04, 5, 12), pos: [-1.06, 3.74, 0], rot: [Math.PI / 2, 0, 0], color: GOLD, disposeSource: true },
    { geo: new THREE.TorusGeometry(0.26, 0.04, 5, 12), pos: [1.06, 3.74, 0], rot: [Math.PI / 2, 0, 0], color: GOLD, disposeSource: true },
    { geo: new THREE.CylinderGeometry(0.20, 0.14, 0.04, 10), pos: [-1.06, 3.72, 0], color: LINE_CYAN, disposeSource: true },
    { geo: new THREE.CylinderGeometry(0.20, 0.14, 0.04, 10), pos: [1.06, 3.72, 0], color: LINE_CYAN, disposeSource: true },
    // Cute Elf Pilot Torso + Red Collar + Head + Rosy Cheeks + Eyes + Pointy Elf Hat + Gold Bell!
    { geo: new THREE.CylinderGeometry(0.22, 0.28, 0.42, 9), pos: [0, 4.02, 0.04], color: ELF_GREEN, disposeSource: true },
    { geo: new THREE.TorusGeometry(0.23, 0.06, 5, 12), pos: [0, 4.18, 0.04], rot: [Math.PI / 2, 0, 0], color: ELF_RED, disposeSource: true },
    { geo: new THREE.SphereGeometry(0.27, 10, 8), pos: [0, 4.42, 0.02], color: SKIN, disposeSource: true },
    { geo: new THREE.SphereGeometry(0.055, 6, 6), pos: [0, 4.40, -0.25], color: 0xfb7185, disposeSource: true },
    { geo: new THREE.SphereGeometry(0.042, 5, 5), pos: [-0.095, 4.47, -0.22], color: 0x0f172a, disposeSource: true },
    { geo: new THREE.SphereGeometry(0.042, 5, 5), pos: [0.095, 4.47, -0.22], color: 0x0f172a, disposeSource: true },
    { geo: new THREE.CylinderGeometry(0.30, 0.29, 0.11, 10), pos: [0, 4.58, 0.04], color: ELF_RED, disposeSource: true },
    { geo: new THREE.ConeGeometry(0.27, 0.62, 10), pos: [0, 4.88, 0.14], rot: [0.36, 0, 0], color: ELF_GREEN, disposeSource: true },
    { geo: new THREE.SphereGeometry(0.095, 7, 7), pos: [0, 5.14, 0.30], color: GOLD, disposeSource: true },
    // Waving right arm + left arm holding golden candy-cane rescue rod!
    { geo: new THREE.CylinderGeometry(0.058, 0.07, 0.34, 7), pos: [-0.30, 4.22, -0.02], rot: [0, 0, 0.72], color: ELF_GREEN, disposeSource: true },
    { geo: new THREE.SphereGeometry(0.08, 6, 6), pos: [-0.42, 4.35, -0.04], color: ELF_RED, disposeSource: true },
    { geo: new THREE.CylinderGeometry(0.058, 0.07, 0.34, 7), pos: [0.28, 4.10, -0.14], rot: [1.1, 0, -0.25], color: ELF_GREEN, disposeSource: true },
    { geo: new THREE.SphereGeometry(0.08, 6, 6), pos: [0.32, 4.14, -0.32], color: ELF_RED, disposeSource: true },
    // Candy-cane fishing rod & hook
    { geo: new THREE.CylinderGeometry(0.024, 0.036, 1.35, 6), pos: [0.20, 4.36, -0.45], rot: [-1.18, 0.28, 0], color: ELF_RED, disposeSource: true },
    { geo: new THREE.TorusGeometry(0.08, 0.022, 5, 10), pos: [0.0, 4.18, -0.02], color: GOLD, disposeSource: true },
    // Glowing taut cyan fishing line descending cleanly down onto the kart!
    { geo: new THREE.CylinderGeometry(0.022, 0.022, 2.75, 5), pos: [0, 2.82, 0.0], color: LINE_CYAN, disposeSource: true },
    { geo: new THREE.TorusGeometry(0.14, 0.032, 5, 12), pos: [0, 1.48, 0.0], rot: [Math.PI / 2, 0, 0], color: GOLD, disposeSource: true },
  ];
  // 6 glowing holiday fairy-light bulbs around cloud rim
  const bulbPalette = [ELF_RED, ELF_GREEN, GOLD, LINE_CYAN, 0xf472b6, GOLD];
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    droneParts.push({
      geo: new THREE.SphereGeometry(0.072, 6, 5),
      pos: [Math.sin(ang) * 0.85, 3.68, Math.cos(ang) * 0.85],
      color: bulbPalette[i],
      disposeSource: true,
    });
  }
  const rescueDrone = mergeBaked(droneParts, true, false);

  // 17. Instanced particle geometries
  const sparkShard = new THREE.OctahedronGeometry(0.17, 0);
  sparkShard.scale(0.55, 0.55, 2.0);
  const sprayParticle = new THREE.OctahedronGeometry(0.20, 0);

  starGeo.dispose();

  _staticGeos = {
    shadowPlane,
    boostFlames,
    antenna,
    dizzyStars,
    starAura,
    itemPop,
    baubleShield,
    snowballShield,
    rescueDrone,
    sparkShard,
    sprayParticle,
    headGeo: new THREE.SphereGeometry(0.42, 14, 11),
    facePatchGeo: makeCurvedFacePatchGeometry(),
  };
  return _staticGeos;
}

let _sleighGeo = null;
/** Low-poly sleigh shell round the kart with two reindeer out in front (-Z is forward). */
function getSleighGeo() {
  if (_sleighGeo) return _sleighGeo;
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const parts = [
    { geo: box(0.22, 0.95, 3.0), pos: [-1.38, 0.72, 0.1], color: 0xb91c1c },
    { geo: box(0.22, 0.95, 3.0), pos: [1.38, 0.72, 0.1], color: 0xb91c1c },
    { geo: box(2.95, 1.5, 0.22), pos: [0, 1.0, 1.65], color: 0xb91c1c },
    { geo: box(2.95, 0.7, 0.22), pos: [0, 0.6, -1.5], rot: [-0.35, 0, 0], color: 0xb91c1c },
    { geo: box(3.15, 0.16, 0.36), pos: [0, 1.8, 1.65], color: 0xfacc15 },
    { geo: box(0.34, 0.14, 3.1), pos: [-1.38, 1.24, 0.1], color: 0xfacc15 },
    { geo: box(0.34, 0.14, 3.1), pos: [1.38, 1.24, 0.1], color: 0xfacc15 },
  ];
  [-1.25, 1.25].forEach((x) => {
    parts.push({ geo: box(0.16, 0.14, 4.0), pos: [x, -0.1, -0.1], color: 0xfacc15 });
    parts.push({
      geo: new THREE.TorusGeometry(0.42, 0.08, 6, 10, Math.PI),
      pos: [x, 0.3, -2.1],
      rot: [0, Math.PI / 2, 0],
      color: 0xfacc15,
    });
  });
  [-0.75, 0.75].forEach((x, i) => {
    const z = -4.0;
    parts.push({ geo: new THREE.CapsuleGeometry(0.36, 0.95, 4, 8), pos: [x, 1.0, z], rot: [Math.PI / 2, 0, 0], color: 0x92400e });
    parts.push({ geo: new THREE.CylinderGeometry(0.17, 0.24, 0.75, 7), pos: [x, 1.45, z - 0.72], rot: [-0.55, 0, 0], color: 0x92400e });
    parts.push({ geo: new THREE.SphereGeometry(0.29, 9, 7), pos: [x, 1.82, z - 1.0], scale: [0.9, 0.9, 1.3], color: 0xa16207 });
    parts.push({ geo: new THREE.SphereGeometry(i === 0 ? 0.15 : 0.1, 8, 6), pos: [x, 1.8, z - 1.4], color: i === 0 ? 0xff1f2d : 0x1c1917 });
    [-1, 1].forEach((sd) => {
      parts.push({ geo: new THREE.CylinderGeometry(0.035, 0.05, 0.65, 5), pos: [x + sd * 0.24, 2.3, z - 0.9], rot: [0.1, 0, -sd * 0.5], color: 0xfde68a });
      parts.push({ geo: new THREE.CylinderGeometry(0.03, 0.04, 0.34, 5), pos: [x + sd * 0.4, 2.42, z - 1.02], rot: [-0.9, 0, -sd * 0.2], color: 0xfde68a });
      parts.push({ geo: box(0.1, 0.75, 0.1), pos: [x + sd * 0.2, 0.45, z - 0.5], rot: [0.7, 0, 0], color: 0x78350f });
      parts.push({ geo: box(0.1, 0.75, 0.1), pos: [x + sd * 0.2, 0.45, z + 0.5], rot: [-0.7, 0, 0], color: 0x78350f });
    });
    parts.push({ geo: box(0.78, 0.13, 0.2), pos: [x, 1.05, z - 0.1], color: 0xdc2626 });
    parts.push({ geo: box(0.05, 0.05, 2.4), pos: [x, 1.1, z + 1.5], color: 0x451a03 });
  });
  _sleighGeo = mergeBaked(parts, true, false);
  return _sleighGeo;
}

function getSteeringWheelGeo(colorHex) {
  const key = colorHex || '#e63946';
  if (_steerWheelGeoCache.has(key)) return _steerWheelGeoCache.get(key);
  const parts = [
    { geo: new THREE.TorusGeometry(0.22, 0.044, 6, 14), color: 0x1e293b, disposeSource: true },
    { geo: new THREE.CylinderGeometry(0.075, 0.075, 0.06, 8), rot: [Math.PI / 2, 0, 0], color: key, disposeSource: true },
  ];
  [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3].forEach((ang) => {
    parts.push({
      geo: new THREE.BoxGeometry(0.04, 0.21, 0.03),
      pos: [Math.sin(ang) * 0.1, Math.cos(ang) * 0.1, 0],
      rot: [0, 0, -ang],
      color: 0xf1f5f9,
      disposeSource: true,
    });
  });
  const merged = mergeBaked(parts, true, false);
  _steerWheelGeoCache.set(key, merged);
  return merged;
}

function getDriverTorsoGeo(colorHex, scarfHex) {
  const key = `${colorHex}|${scarfHex}`;
  if (_torsoGeoCache.has(key)) return _torsoGeoCache.get(key);

  const jacketColor = new THREE.Color(colorHex || '#e63946').offsetHSL(0, 0, -0.05).getHex();
  const parts = [
    { geo: new THREE.CylinderGeometry(0.32, 0.39, 0.64, 10), pos: [0, 0.32, 0], color: jacketColor, disposeSource: true },
    { geo: new THREE.TorusGeometry(0.31, 0.105, 7, 14), pos: [0, 0.64, 0], rot: [Math.PI / 2, 0, 0], color: scarfHex, disposeSource: true },
    { geo: new THREE.SphereGeometry(0.115, 7, 6), pos: [0.05, 0.61, 0.34], scale: [1.2, 0.9, 0.85], color: scarfHex, disposeSource: true },
  ];
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    parts.push({
      geo: new THREE.SphereGeometry(0.115, 7, 6),
      pos: [Math.sin(ang) * 0.33, 0.54, Math.cos(ang) * 0.33],
      scale: [1.1, 0.85, 1.1],
      color: 0xf8fafc,
      disposeSource: true,
    });
  }
  const merged = mergeBaked(parts, true, false);
  _torsoGeoCache.set(key, merged);
  return merged;
}

function getScarfTailGeo(scarfHex) {
  const key = scarfHex || '#fbbf24';
  if (_scarfTailGeoCache.has(key)) return _scarfTailGeoCache.get(key);

  const parts = [];
  const addRibbon = (ox, oy, oz, segs, w, len, drop) => {
    for (let s = 0; s < segs; s++) {
      const segW = w * (1 - s * 0.09);
      const z = oz + s * len + len * 0.5;
      const y = oy - s * drop;
      const col = s % 2 === 1 ? 0xf8fafc : key;
      parts.push({
        geo: new THREE.BoxGeometry(segW, 0.068, len + 0.02),
        pos: [ox + Math.sin(s * 0.9) * 0.03, y, z],
        rot: [s * 0.08, 0, 0],
        color: col,
        disposeSource: true,
      });
      if (s === segs - 1) {
        for (let t = -1; t <= 1; t++) {
          parts.push({
            geo: new THREE.CylinderGeometry(0.016, 0.012, 0.11, 5),
            pos: [ox + t * (segW * 0.32), y - 0.01, z + len * 0.5 + 0.05],
            rot: [Math.PI / 2, 0, 0],
            color: 0xf8fafc,
            disposeSource: true,
          });
        }
      }
    }
  };
  addRibbon(0.06, 0, 0, 3, 0.16, 0.25, 0.02);
  addRibbon(-0.09, -0.02, -0.01, 2, 0.135, 0.23, 0.04);

  const merged = mergeBaked(parts, true, false);
  _scarfTailGeoCache.set(key, merged);
  return merged;
}

function getArmGeo(sideIndex, colorHex, scarfHex) {
  const key = `${sideIndex}|${colorHex}|${scarfHex}`;
  if (_armGeoCache.has(key)) return _armGeoCache.get(key);

  const inward = sideIndex === 0 ? 1 : -1;
  const jacketColor = new THREE.Color(colorHex || '#e63946').offsetHSL(0, 0, -0.05).getHex();
  const parts = [
    { geo: new THREE.SphereGeometry(0.125, 7, 7), color: jacketColor, disposeSource: true },
    { geo: new THREE.CylinderGeometry(0.095, 0.118, 0.44, 8), pos: [inward * 0.06, -0.03, -0.20], rot: [Math.PI / 2 - 0.3, 0, 0], color: jacketColor, disposeSource: true },
    { geo: new THREE.TorusGeometry(0.095, 0.042, 6, 10), pos: [inward * 0.10, -0.08, -0.39], rot: [0.28, 0, 0], color: 0xf8fafc, disposeSource: true },
    { geo: new THREE.SphereGeometry(0.118, 8, 7), pos: [inward * 0.12, -0.10, -0.49], scale: [0.95, 0.88, 1.24], color: scarfHex, disposeSource: true },
    { geo: new THREE.SphereGeometry(0.052, 6, 5), pos: [inward * 0.205, -0.08, -0.46], rot: [0, -inward * 0.45, 0], scale: [0.85, 0.9, 1.3], color: scarfHex, disposeSource: true },
  ];
  const merged = mergeBaked(parts, true, false);
  _armGeoCache.set(key, merged);
  return merged;
}

function getDriverHeadAndHatGeo(hatType, primaryColor, skinHex, scarfHex) {
  const key = `${hatType}|${primaryColor}|${skinHex}|${scarfHex}`;
  if (_headHatGeoCache.has(key)) return _headHatGeoCache.get(key);

  const skinColor = new THREE.Color(skinHex || '#fbd3b6');
  const noseColor = skinColor.clone().lerp(new THREE.Color('#fb7185'), 0.24).getHex();
  const white = 0xf8fafc;
  const gold = 0xfacc15;
  const red = 0xdc2626;
  const green = 0x16a34a;

  const parts = [
    // Oversized cute head sphere
    { geo: getSharedStaticGeometries().headGeo, color: skinColor.getHex() },
    // Sculpted 3D button nose + bridge
    { geo: new THREE.SphereGeometry(0.088, 9, 8), pos: [0, -0.02, -0.44], scale: [1.18, 0.92, 1.08], color: noseColor, disposeSource: true },
    { geo: new THREE.SphereGeometry(0.056, 7, 6), pos: [0, 0.012, -0.402], scale: [0.95, 0.95, 0.72], color: skinColor.getHex(), disposeSource: true },
    // Cozy winter earmuffs
    { geo: new THREE.TorusGeometry(0.43, 0.036, 5, 14, Math.PI), pos: [0, 0.02, 0.02], color: scarfHex, disposeSource: true },
  ];
  [-1, 1].forEach((side) => {
    parts.push(
      { geo: new THREE.SphereGeometry(0.145, 8, 7), pos: [side * 0.43, 0.01, -0.01], scale: [0.65, 1.05, 1.05], color: white, disposeSource: true },
      { geo: new THREE.SphereGeometry(0.11, 7, 7), pos: [side * 0.475, 0.01, -0.01], scale: [0.55, 0.92, 0.92], color: scarfHex, disposeSource: true }
    );
  });

  const isSignature = !['santa', 'elf', 'antlers', 'beanie'].includes(hatType);
  // Festive Hat Geometry merged cleanly into the head!
  if (isSignature) {
    const hat = signatureHat(hatType, primaryColor);
    const cols = hat.attributes.color;
    parts.push({ geo: hat, colorFn: (_x, _y, _z, i) => _tmpColor.fromBufferAttribute(cols, i), disposeSource: true });
  } else if (hatType === 'santa') {
    parts.push(
      { geo: new THREE.TorusGeometry(0.45, 0.135, 8, 16), pos: [0, 0.27, 0], rot: [Math.PI / 2, 0, 0], color: white, disposeSource: true },
      { geo: new THREE.CylinderGeometry(0.24, 0.44, 0.56, 12), pos: [0, 0.56, 0.06], rot: [0.24, 0, 0], color: red, disposeSource: true },
      { geo: new THREE.ConeGeometry(0.25, 0.56, 10), pos: [0, 0.96, 0.30], rot: [0.86, 0, 0], color: red, disposeSource: true },
      { geo: new THREE.SphereGeometry(0.19, 8, 8), pos: [0, 1.12, 0.54], color: white, disposeSource: true }
    );
  } else if (hatType === 'elf') {
    parts.push(
      { geo: new THREE.CylinderGeometry(0.49, 0.47, 0.21, 12), pos: [0, 0.30, 0], color: red, disposeSource: true },
      { geo: new THREE.ConeGeometry(0.43, 1.08, 12), pos: [0, 0.84, 0.14], rot: [0.34, 0, 0], color: green, disposeSource: true },
      { geo: new THREE.SphereGeometry(0.155, 9, 8), pos: [0, 1.32, 0.38], color: gold, disposeSource: true }
    );
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      parts.push(
        { geo: new THREE.ConeGeometry(0.11, 0.22, 6), pos: [Math.sin(ang) * 0.45, 0.22, Math.cos(ang) * 0.45], rot: [Math.PI, 0, 0], color: red, disposeSource: true },
        { geo: new THREE.SphereGeometry(0.045, 5, 5), pos: [Math.sin(ang) * 0.45, 0.11, Math.cos(ang) * 0.45], color: gold, disposeSource: true }
      );
    }
  } else if (hatType === 'antlers') {
    parts.push(
      { geo: new THREE.TorusGeometry(0.44, 0.075, 7, 14, Math.PI), pos: [0, 0.12, 0], color: red, disposeSource: true },
      { geo: new THREE.SphereGeometry(0.085, 7, 7), pos: [0, 0.56, 0.08], color: 0xef4444, disposeSource: true }
    );
    [-1, 1].forEach((side) => {
      parts.push(
        { geo: new THREE.CylinderGeometry(0.06, 0.078, 0.82, 7), pos: [side * 0.39, 0.66, 0.02], rot: [0, 0, -side * 0.42], color: 0x78350f, disposeSource: true },
        { geo: new THREE.CylinderGeometry(0.042, 0.055, 0.44, 6), pos: [side * 0.52, 0.84, -0.04], rot: [0, 0, side * 0.36], color: 0x78350f, disposeSource: true },
        { geo: new THREE.CylinderGeometry(0.036, 0.048, 0.36, 6), pos: [side * 0.62, 0.68, 0.04], rot: [0, 0, -side * 0.85], color: 0x78350f, disposeSource: true },
        { geo: new THREE.ConeGeometry(0.11, 0.26, 6), pos: [side * 0.47, 0.36, 0.02], rot: [0, 0, -side * 1.05], color: 0xb45309, disposeSource: true }
      );
    });
  } else {
    parts.push(
      { geo: new THREE.TorusGeometry(0.45, 0.125, 8, 16), pos: [0, 0.27, 0], rot: [Math.PI / 2, 0, 0], color: white, disposeSource: true },
      { geo: new THREE.SphereGeometry(0.46, 12, 9, 0, Math.PI * 2, 0, Math.PI * 0.62), pos: [0, 0.27, 0], scale: [1, 1.15, 1], color: primaryColor || 0x2563eb, disposeSource: true },
      { geo: new THREE.TorusGeometry(0.41, 0.048, 6, 14), pos: [0, 0.48, 0], rot: [Math.PI / 2, 0, 0], color: white, disposeSource: true },
      { geo: new THREE.SphereGeometry(0.20, 8, 8), pos: [0, 0.88, 0], color: white, disposeSource: true }
    );
  }

  const merged = mergeBaked(parts, true, false);
  _headHatGeoCache.set(key, merged);
  return merged;
}

// ---------------------------------------------------------------------------
// Shared Base Materials (Zero MeshPhysicalMaterial — Crisp Glossy 60 FPS!)
// ---------------------------------------------------------------------------
let _sharedMats = null;

function getSharedMaterials() {
  if (_sharedMats) return _sharedMats;
  _sharedMats = {
    shadow: new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    rim: shiny({
      vertexColors: true,
      color: 0xffffff,
      roughness: 0.20,
      metalness: 0.72,
      envMapIntensity: 1.45,
    }),
    driverMat: shiny({
      vertexColors: true,
      color: 0xffffff,
      roughness: 0.58,
      metalness: 0.04,
    }),
    antenna: shiny({
      vertexColors: true,
      color: 0xffffff,
      emissive: 0x22d3ee,
      emissiveIntensity: 0.35,
      metalness: 0.55,
      roughness: 0.22,
    }),
    baubleShield: shiny({
      vertexColors: true,
      color: 0xffffff,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.32,
      metalness: 0.72,
      roughness: 0.18,
    }),
    snowballShield: shiny({
      vertexColors: true,
      color: 0xffffff,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.58,
      roughness: 0.28,
    }),
    dizzyStars: shiny({
      vertexColors: true,
      color: 0xffffff,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.95,
      metalness: 0.42,
      roughness: 0.18,
    }),
    rescueDrone: shiny({
      vertexColors: true,
      color: 0xffffff,
      roughness: 0.36,
      metalness: 0.14,
      emissive: 0x1e3a5f,
      emissiveIntensity: 0.16,
    }),
  };
  return _sharedMats;
}

// ---------------------------------------------------------------------------
// Main Procedural 3D Kart + Driver Factory (EXACTLY 32 Meshes / Kart!)
// ---------------------------------------------------------------------------
export function createKartVisual(profile, showNameplate = true) {
  const geos = getSharedStaticGeometries();
  const sharedMats = getSharedMaterials();
  const cast = castOf(profile);
  const faceOf = (mood) => faceTexture(cast.id, cast.face, mood);

  const colorHex = profile.color || '#e63946';
  const scarfHex = profile.scarf || '#fbbf24';
  const skinHex = profile.skin || '#fbd3b6';
  const racerNum = profile.num || 1;
  const racerSeed = racerNum * 1.37;

  const root = new THREE.Group();
  const spinPivot = new THREE.Group();
  const bodyPivot = new THREE.Group();
  const trickPivot = new THREE.Group();
  trickPivot.position.set(0, 0.75, 0);
  const kartContent = new THREE.Group();
  kartContent.position.set(0, -0.75, 0);

  root.add(spinPivot);
  spinPivot.add(bodyPivot);
  bodyPivot.add(trickPivot);
  trickPivot.add(kartContent);

  const body = kartGeometry(cast.kart, colorHex);

  const bodyMat = shiny({
    vertexColors: true,
    roughness: 0.42,
    metalness: 0.06,
    envMapIntensity: 0.9,
  });
  const brakeMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const faceMat = new THREE.MeshBasicMaterial({
    map: faceOf('smile'),
    transparent: true,
    depthWrite: false,
  });
  const boostFlameMat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const starAuraMat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    color: 0xfacc15,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const itemPopMat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    color: 0xfacc15,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sparkMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.96,
    depthWrite: false,
  });
  const sprayMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });
  const shadowMat = sharedMats.shadow.clone();
  const underglowMat = new THREE.MeshBasicMaterial({
    map: getUnderglowTexture(),
    color: 0x38bdf8,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  // [1] Grounded Contact Shadow Blob + Dynamic Road Underglow
  const shadowMesh = new THREE.Mesh(geos.shadowPlane, shadowMat);
  shadowMesh.rotation.order = 'YXZ';
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.set(0, 0.04, 0.02);
  root.add(shadowMesh);

  const underglowMesh = new THREE.Mesh(getUnderglowGeo(), underglowMat);
  underglowMesh.position.set(0, 0.055, 0.02);
  underglowMesh.visible = false;
  root.add(underglowMesh);

  // [2] One-off bodywork, brake lights and whatever is alive on it (see karts.js)
  kartContent.add(new THREE.Mesh(body.body, bodyMat));
  if (body.lamps) kartContent.add(new THREE.Mesh(body.lamps, brakeMat));
  const liveParts = body.parts.map((p) => {
    const pivot = new THREE.Group();
    const mesh = new THREE.Mesh(p.geo, bodyMat);
    if (p.stretch) {
      pivot.scale.set(...p.stretch);
      pivot.add(mesh);
      kartContent.add(pivot);
    } else {
      kartContent.add(mesh);
    }
    mesh.position.set(...p.at);
    return { mesh, move: p.move };
  });
  const mood = { time: 0, dt: 0.016, speed: 0, steer: 0, boost: 0, shock: 0, happy: 0, seed: racerSeed };
  function updateLiveParts(time, dt, speed, steer, boosting, shocked, happy) {
    const k = Math.min(1, dt * 8);
    mood.time = time;
    mood.dt = dt;
    mood.speed += (Math.min(1.3, Math.abs(speed) / 40) - mood.speed) * k;
    mood.steer = steer;
    mood.boost += ((boosting ? 1 : 0) - mood.boost) * k;
    mood.shock = shocked ? 1 : 0;
    mood.happy = happy ? 1 : 0;
    for (const p of liveParts) p.move(p.mesh, mood);
  }

  // [9] Spinning 3-Spoke Steering Wheel
  const steeringWheelPivot = new THREE.Group();
  steeringWheelPivot.position.set(0, 1.09, -0.44);
  steeringWheelPivot.rotation.x = 0.42;
  kartContent.add(steeringWheelPivot);

  const steeringWheelMesh = new THREE.Mesh(getSteeringWheelGeo(colorHex), sharedMats.rim);
  steeringWheelPivot.add(steeringWheelMesh);

  // [10-12] Themed wheels: two that steer, and a rear pair that turns as one
  const wheelMeshes = [];
  const frontSteerPivots = [];
  for (const side of [-1, 1]) {
    const steerPivot = new THREE.Group();
    steerPivot.position.set(side * 0.94, 0.36, -0.96);
    const mesh = new THREE.Mesh(wheelGeometry(cast.kart, 0.36, 0.36, side), sharedMats.driverMat);
    steerPivot.add(mesh);
    kartContent.add(steerPivot);
    wheelMeshes.push({ mesh, radius: 0.36, front: true });
    frontSteerPivots.push(steerPivot);
  }
  const rearAxle = new THREE.Mesh(rearAxleGeometry(cast.kart, 0.44, 0.48, 1.02), sharedMats.driverMat);
  rearAxle.position.set(0, 0.44, 0.82);
  kartContent.add(rearAxle);
  wheelMeshes.push({ mesh: rearAxle, radius: 0.44, front: false });

  // [18-23] Expressive Bobblehead Driver
  const driverGroup = new THREE.Group();
  driverGroup.position.set(0, 0.80, 0.04);
  kartContent.add(driverGroup);

  // [18] Torso + Fur Collar + Scarf Knot
  const driverTorsoMesh = new THREE.Mesh(getDriverTorsoGeo(colorHex, scarfHex), sharedMats.driverMat);
  driverGroup.add(driverTorsoMesh);

  // [19] Fluttering Dual Knitted Scarf Tail
  const scarfTailPivot = new THREE.Group();
  scarfTailPivot.position.set(0.04, 0.61, 0.35);
  const scarfTailMesh = new THREE.Mesh(getScarfTailGeo(scarfHex), sharedMats.driverMat);
  scarfTailPivot.add(scarfTailMesh);
  driverGroup.add(scarfTailPivot);

  // [20] Oversized Cute Head + Nose + Earmuffs + Festive Hat
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.0, 0);
  headPivot.scale.setScalar(1.2); // bobblehead
  driverGroup.add(headPivot);

  const driverHeadMesh = new THREE.Mesh(
    getDriverHeadAndHatGeo(!profile.hat || profile.hat === 'own' ? cast.kart : profile.hat, colorHex, skinHex, scarfHex),
    sharedMats.driverMat
  );
  headPivot.add(driverHeadMesh);

  // [21] Curved Swappable Expressive Face Patch (blinking eyes, rosy cheeks, smile/cheer/shock/"O"!)
  const faceMesh = new THREE.Mesh(geos.facePatchGeo, faceMat);
  headPivot.add(faceMesh);

  // [22-23] Left & Right Articulated Arm/Mitten Pivots
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.36, 0.52, -0.05);
  const leftArmMesh = new THREE.Mesh(getArmGeo(0, colorHex, scarfHex), sharedMats.driverMat);
  leftArmPivot.add(leftArmMesh);
  driverGroup.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.36, 0.52, -0.05);
  const rightArmMesh = new THREE.Mesh(getArmGeo(1, colorHex, scarfHex), sharedMats.driverMat);
  rightArmPivot.add(rightArmMesh);
  driverGroup.add(rightArmPivot);

  // [24] Dual Layered Exhaust Boost Flames
  const boostFlamesMesh = new THREE.Mesh(geos.boostFlames, boostFlameMat);
  boostFlamesMesh.position.set(0, 0.91, 1.56);
  boostFlamesMesh.visible = false;
  kartContent.add(boostFlamesMesh);

  // [25] Smart Steering Golden Antenna
  const antennaMesh = new THREE.Mesh(geos.antenna, sharedMats.antenna);
  antennaMesh.position.set(0.52, 0.88, 1.18);
  antennaMesh.visible = false;
  kartContent.add(antennaMesh);

  // [26] Trailed Bumper Shield (swaps shared bauble / snowball geo+mat!)
  const trailedShieldMesh = new THREE.Mesh(geos.baubleShield, sharedMats.baubleShield);
  trailedShieldMesh.position.set(0, 0.72, 1.85);
  trailedShieldMesh.visible = false;
  kartContent.add(trailedShieldMesh);
  let activeTrailedType = 'bauble';

  // [27] 3D Cartoon Dizzy Stars (spin-out / stall)
  const dizzyStarsMesh = new THREE.Mesh(geos.dizzyStars, sharedMats.dizzyStars);
  dizzyStarsMesh.position.set(0, 0.68, 0);
  dizzyStarsMesh.visible = false;
  headPivot.add(dizzyStarsMesh);

  // [28] Star-Power Rainbow Orbiting Glow Ring & Stars
  const starAuraMesh = new THREE.Mesh(geos.starAura, starAuraMat);
  starAuraMesh.position.set(0, 0.96, 0);
  starAuraMesh.visible = false;
  bodyPivot.add(starAuraMesh);

  // [29] On-Kart Item-Use Pop Burst
  const itemPopMesh = new THREE.Mesh(geos.itemPop, itemPopMat);
  itemPopMesh.position.set(0, 0.74, 0);
  itemPopMesh.visible = false;
  bodyPivot.add(itemPopMesh);

  // [30] NEW: Festive Elf Rescue Drone (Lakitu!)
  const rescueDroneGroup = new THREE.Group();
  rescueDroneGroup.visible = false;
  const rescueDroneMesh = new THREE.Mesh(geos.rescueDrone, sharedMats.rescueDrone);
  rescueDroneGroup.add(rescueDroneMesh);
  root.add(rescueDroneGroup);

  // [31] Drift Sparks InstancedMesh (one draw call)
  const SPARK_COUNT = 22;
  const sparksInstanced = new THREE.InstancedMesh(geos.sparkShard, sparkMat, SPARK_COUNT);
  sparksInstanced.frustumCulled = false;
  sparksInstanced.visible = false;
  for (let i = 0; i < SPARK_COUNT; i++) {
    _dummy.position.set(0, -50, 0);
    _dummy.scale.setScalar(0.001);
    _dummy.updateMatrix();
    sparksInstanced.setMatrixAt(i, _dummy.matrix);
    sparksInstanced.setColorAt(i, _tmpColor.setHex(0xe0f2fe));
  }
  sparksInstanced.instanceMatrix.needsUpdate = true;
  if (sparksInstanced.instanceColor) sparksInstanced.instanceColor.needsUpdate = true;
  bodyPivot.add(sparksInstanced);

  // [32] Multi-Surface Spray InstancedMesh (Water-Flume Turquoise / Off-Road Snow / Stall Smoke!)
  const SPRAY_COUNT = 10;
  const sprayInstanced = new THREE.InstancedMesh(geos.sprayParticle, sprayMat, SPRAY_COUNT);
  sprayInstanced.frustumCulled = false;
  sprayInstanced.visible = false;
  for (let i = 0; i < SPRAY_COUNT; i++) {
    _dummy.position.set(0, -50, 0);
    _dummy.scale.setScalar(0.001);
    _dummy.updateMatrix();
    sprayInstanced.setMatrixAt(i, _dummy.matrix);
    sprayInstanced.setColorAt(i, _tmpColor.setHex(0xf8fafc));
  }
  sprayInstanced.instanceMatrix.needsUpdate = true;
  if (sprayInstanced.instanceColor) sprayInstanced.instanceColor.needsUpdate = true;
  bodyPivot.add(sprayInstanced);

  // Santa's Sleigh power-up body, only shown while the ride lasts
  const sleighMesh = new THREE.Mesh(getSleighGeo(), sharedMats.driverMat);
  sleighMesh.visible = false;
  bodyPivot.add(sleighMesh);

  // Whatever the last item did to this racer (snowman, gift wrap, sprout fumes...)
  const gagMesh = new THREE.Mesh(getSleighGeo(), sharedMats.driverMat);
  gagMesh.visible = false;
  bodyPivot.add(gagMesh);
  let gag = null;
  let gagAge = 0;
  let shrinkScale = 1;

  // Guarantee zero shadow-map tax across every mesh inside this kart
  root.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = false;
      child.receiveShadow = false;
    }
  });

  // Floating Distance-Clamped Rival Nameplate (Sprite — not a Mesh)
  let nameplate = null;
  if (showNameplate) {
    nameplate = makeNameplateSprite(profile.name, colorHex);
    root.add(nameplate);
  }

  // Smooth internal visual states
  let visualRoll = 0;
  let visualPitch = 0;
  let visualSlip = 0;
  let visualSteer = 0;
  let squashY = 1;
  let wasAirborne = false;
  let maxAirThisJump = 0;
  let prevDriftTier = 0;
  let tierFlashTimer = 0;
  let wasTrickActive = false;
  let trickElapsed = 0;
  let prevSpeed = 0;
  let wasBoosting = false;
  let prevBoostTier = 0;
  let launchSquat = 0;
  let brakeGlow = 0;
  let prevTotalAir = 0;
  let driverDuck = 0;
  let dizzyScale = 0;
  let starAuraScale = 0;
  let fallSpinX = 0;
  let fallSpinZ = 0;
  let activeFaceKey = 'smile';

  const ITEM_POP_DURATION = 0.38;
  let itemPopTimer = 0;
  let itemPopBounce = 0;
  const itemPopColor = new THREE.Color(0xfacc15);

  const sparkTierColors = [0xe0f2fe, 0x38bdf8, 0xfb923c, 0xd946ef];
  const flameTierColors = [0x38bdf8, 0x38bdf8, 0xfb923c, 0xd946ef];
  const waterColors = [0x06b6d4, 0x67e8f9, 0xf0fdfa];
  const snowColors = [0xf8fafc, 0xe2e8f0, 0xbae6fd];
  const smokeColors = [0x94a3b8, 0xcbd5e1, 0x64748b];

  function setFaceExpression(key) {
    if (key !== activeFaceKey) {
      activeFaceKey = key;
      faceMat.map = faceOf(key);
    }
  }

  function triggerItemPop(colorHexVal) {
    if (colorHexVal !== undefined && colorHexVal !== null) {
      itemPopColor.set(colorHexVal);
    } else {
      itemPopColor.setHex(0xfacc15);
    }
    itemPopMat.color.copy(itemPopColor);
    itemPopTimer = ITEM_POP_DURATION;
    itemPopBounce = 1.0;
    itemPopMesh.visible = true;
  }

  function updateItemPop(safeDt) {
    if (itemPopTimer > 0) {
      itemPopTimer = Math.max(0, itemPopTimer - safeDt);
      const progress = 1 - itemPopTimer / ITEM_POP_DURATION;
      const easeOut = 1 - Math.pow(1 - progress, 3);
      const fade = Math.pow(1 - progress, 1.35);

      itemPopMesh.visible = true;
      itemPopMat.opacity = fade * 0.94;
      const s = 0.55 + easeOut * 2.55;
      itemPopMesh.scale.set(s, 0.72 + easeOut * 1.15, s);
      itemPopMesh.rotation.y = progress * 3.8;
      itemPopMesh.rotation.z = Math.sin(progress * Math.PI) * 0.25;
    } else {
      itemPopMesh.visible = false;
    }

    if (itemPopBounce > 0) {
      itemPopBounce = Math.max(0, itemPopBounce - safeDt * 3.2);
    }
  }

  function updateScarf(time, safeDt, absSpd, turnLean, boosting, drafting, airVel, isShocked) {
    const speedFactor = Math.min(1.5, absSpd / 28);
    const windFreq = 9 + speedFactor * 11 + (boosting ? 7 : 0) + (drafting ? 4 : 0) + (isShocked ? 12 : 0);
    const waveAmp = 0.12 + speedFactor * 0.18 + (boosting ? 0.14 : 0) + (isShocked ? 0.26 : 0);
    const targetX = isShocked
      ? -0.24 + Math.sin(time * windFreq) * waveAmp
      : THREE.MathUtils.clamp(0.32 - speedFactor * 0.34 - (boosting ? 0.16 : 0) + airVel * 0.04, -0.34, 0.42) +
        Math.sin(time * windFreq) * waveAmp * 0.55;
    const targetY = -turnLean * 0.42 + Math.cos(time * windFreq * 0.85) * waveAmp * 0.8;
    const targetZ = Math.sin(time * windFreq * 0.65) * 0.16;

    const k = Math.min(1, safeDt * 18);
    scarfTailPivot.rotation.x += (targetX - scarfTailPivot.rotation.x) * k;
    scarfTailPivot.rotation.y += (targetY - scarfTailPivot.rotation.y) * k;
    scarfTailPivot.rotation.z += (targetZ - scarfTailPivot.rotation.z) * k;
  }

  function resolveFace(time, isShocked, isCheering, isDetermined) {
    const blinkPeriod = 3.4 + (racerNum % 3) * 0.28;
    const isBlinking = (time + racerNum * 0.91) % blinkPeriod < 0.14;
    if (isShocked) return 'shock';
    if (isCheering) return isBlinking ? 'cheerBlink' : 'cheer';
    if (isDetermined) return 'determined';
    return isBlinking ? 'smileBlink' : 'smile';
  }

  /** The slapstick after a hit. Runs a little longer than the spin so the joke can land. */
  function updateGag(state, dt, time, cancel) {
    const spinning = (state.spinTimer || 0) > 0;
    if (spinning && gagSpin < state.spinTimer - 0.15) {
      gag = state.spinCause || 'bump';
      gagAge = 0;
      const geo = gagGeometry(gag);
      gagMesh.visible = Boolean(geo);
      if (geo) gagMesh.geometry = geo;
    }
    gagSpin = state.spinTimer || 0;
    if (!gag) return;
    gagAge += dt;
    const left = GAG_SECONDS - gagAge;
    if (cancel || left <= 0) {
      gag = null;
      gagMesh.visible = false;
      kartContent.scale.set(1, 1, 1);
      kartContent.visible = true;
      return;
    }

    // Props spring on and, at the end, burst off
    const on = Math.min(1, gagAge / 0.22);
    const spring = 1 + Math.sin(on * Math.PI) * 0.35;
    const off = left < 0.22 ? left / 0.22 : 1;
    const burst = off < 1 ? 1 + (1 - off) * 0.7 : 1;
    gagMesh.scale.set(spring * burst, (on * spring * Math.max(0.05, off)) || 0.05, spring * burst);
    gagMesh.position.set(0, 0, 0);
    gagMesh.rotation.set(0, 0, 0);

    if (gag === 'gift') {
      // Parcel hops along by itself, then the kart pops out of it
      kartContent.visible = off < 1;
      const hop = Math.abs(Math.sin(gagAge * 8));
      bodyPivot.position.y += hop * 0.7;
      gagMesh.scale.y *= 0.82 + hop * 0.24;
      gagMesh.rotation.z = Math.sin(gagAge * 16) * 0.12;
    } else if (gag === 'snow') {
      bodyPivot.rotation.z += Math.sin(gagAge * 11) * 0.3 * off;
      bodyPivot.position.y += Math.abs(Math.sin(gagAge * 11)) * 0.22;
    } else if (gag === 'bell') {
      // Flat as a pancake, then boing
      const flat = gagAge < 0.8 ? 0.16 : 1 - Math.cos((gagAge - 0.8) * 19) * Math.exp(-(gagAge - 0.8) * 4.5) * 0.84;
      const wide = 1 + (1 - Math.min(1, flat)) * 0.5;
      kartContent.scale.set(wide, flat, wide);
      gagMesh.position.y = Math.min(0, (flat - 1) * 2);
      gagMesh.rotation.y = time * 5;
    } else if (gag === 'blizzard') {
      // Frozen stiff and shivering
      bodyPivot.position.x = Math.sin(time * 70) * 0.05 * off;
    } else if (gag === 'sprout') {
      bodyPivot.rotation.z += Math.sin(gagAge * 7) * 0.24 * off;
      gagMesh.rotation.y = time * 1.6;
      gagMesh.position.y = Math.sin(gagAge * 5) * 0.14;
    } else if (gag === 'star') {
      // Booted into the air, head over heels
      const u = Math.min(1, gagAge / 0.95);
      bodyPivot.position.y += Math.sin(u * Math.PI) * 3.2;
      bodyPivot.rotation.x += u * Math.PI * 2;
    }
    if (gag !== 'blizzard') bodyPivot.position.x = 0;
  }
  let gagSpin = 0;

  let slideLook = 0;
  let slipSpeed = 0;
  let lastSpin = 0;
  let spinSpan = SPIN_SECONDS;
  function updateVisual(state, dt, time) {
    const safeDt = Math.min(0.05, Math.max(0.001, dt || 0.016));
    const isFalling = Boolean(state.falling);
    const isRespawning = (state.respawnTimer || 0) > 0;

    // 1. Wheel spin & front wheel steering
    // (steering help turns the wheel too, so the kart never looks as if it is on rails)
    const targetSteer = THREE.MathUtils.clamp((state.steerInput || 0) + (state.helpSteer || 0), -1, 1);
    visualSteer += (targetSteer - visualSteer) * Math.min(1, safeDt * 16);
    slideLook += ((state.drifting ? 1 : 0) - slideLook) * Math.min(1, safeDt * 12);
    for (let i = 0; i < frontSteerPivots.length; i++) {
      // Sliding: the front wheels point where the kart is going, not where its nose is
      frontSteerPivots[i].rotation.y = -visualSteer * 0.48 * (1 - slideLook * 0.55) - visualSlip * 0.8 * slideLook;
    }
    steeringWheelMesh.rotation.z = -visualSteer * 0.95;

    const wheelSpeed = state.speed || 0;
    const accelRate = (wheelSpeed - prevSpeed) / safeDt;
    const revSpin = (state.rocketRev || 0) > 0 && Math.abs(wheelSpeed) < 1 ? state.rocketRev * 18 : 0;
    for (let i = 0; i < wheelMeshes.length; i++) {
      const w = wheelMeshes[i];
      const spd = w.front ? wheelSpeed : wheelSpeed + revSpin;
      w.mesh.rotation.x -= (spd / w.radius) * safeDt;
    }

    // 2. Hop + Jump Ramp Airtime + Grounded Contact Shadow Blob + Landing Squash
    const hopY = state.hopY || 0;
    const airY = state.airY || 0;
    const totalAir = Math.max(hopY, airY);
    const airVel = (totalAir - prevTotalAir) / safeDt;
    prevTotalAir = totalAir;
    const isAirborne = totalAir > 0.03;

    updateItemPop(safeDt);
    const popBounceY = itemPopBounce > 0 ? Math.sin(itemPopBounce * Math.PI) * 0.24 * itemPopBounce : 0;

    const boosting = !isFalling && ((state.boostTimer || 0) > 0 || (state.starTimer || 0) > 0 || (state.sleighTimer || 0) > 0);
    const currentBoostTier = (state.starTimer || 0) > 0 ? 3 : Math.min(3, Math.max(1, state.boostTier || 1));

    if (boosting && (!wasBoosting || currentBoostTier > prevBoostTier)) {
      launchSquat = Math.min(1.25, launchSquat + (currentBoostTier >= 3 ? 1.15 : 0.95));
      if (!isAirborne) squashY = Math.min(squashY, 0.84);
    }
    wasBoosting = boosting;
    prevBoostTier = boosting ? currentBoostTier : 0;
    launchSquat *= Math.exp(-safeDt * 7.8);
    if (launchSquat < 0.004) launchSquat = 0;

    if (isAirborne && !isFalling) {
      maxAirThisJump = Math.max(maxAirThisJump, totalAir);
      squashY = 1 + Math.min(0.24, totalAir * 0.16);
    } else if (wasAirborne && !isAirborne && !isFalling) {
      squashY = maxAirThisJump > 1.2 ? 0.72 : 0.78;
      maxAirThisJump = 0;
    } else {
      squashY += (1 - squashY) * Math.min(1, safeDt * 14);
    }
    wasAirborne = isAirborne;

    const popSquashOffset = itemPopBounce > 0 ? Math.sin(itemPopBounce * Math.PI * 2) * 0.11 * itemPopBounce : 0;
    const finalSquashY = Math.max(0.66, squashY + popSquashOffset);
    const invXZ = 1 / Math.sqrt(Math.max(0.65, finalSquashY));
    bodyPivot.scale.set(invXZ, finalSquashY, invXZ);

    // Blizzard shrink + Santa's Sleigh
    const shrinkTarget = (state.shrinkTimer || 0) > 0 ? 0.52 : 1;
    shrinkScale += (shrinkTarget - shrinkScale) * Math.min(1, safeDt * 9);
    spinPivot.scale.setScalar(shrinkScale);
    const riding = (state.sleighTimer || 0) > 0;
    sleighMesh.visible = riding;
    kartContent.visible = true;
    if (riding) {
      sleighMesh.position.y = Math.sin(time * 9) * 0.1;
      sleighMesh.rotation.x = Math.sin(time * 9 + 0.8) * 0.05;
    }

    // Rev jitter / stall cough shake / tactile suspension jiggle
    const rocketRev = Math.max(0, state.rocketRev || 0);
    const stallTimer = Math.max(0, state.stallTimer || 0);
    let revJitterY = 0;
    let revJitterRoll = 0;
    if (!isFalling && !isRespawning) {
      if (rocketRev > 0) {
        const intensity = Math.min(1.35, rocketRev);
        revJitterY = Math.sin(time * 68) * 0.032 * intensity;
        revJitterRoll = Math.sin(time * 54) * 0.042 * intensity;
      } else if (stallTimer > 0) {
        revJitterY = Math.sin(time * 22) * 0.045;
        revJitterRoll = Math.cos(time * 17) * 0.065;
      }
    }

    let suspY = 0;
    let suspRoll = 0;
    let suspPitch = 0;
    if (!isAirborne && !isFalling && !isRespawning) {
      const absSpd = Math.abs(wheelSpeed);
      const speedNorm = Math.min(1, absSpd / 38);
      suspY = (Math.sin(time * 34 + racerSeed) * 0.013 + Math.sin(time * 58 + racerSeed * 1.9) * 0.006) * speedNorm;
      suspRoll = Math.sin(time * 28 + racerSeed) * 0.011 * speedNorm;
      suspPitch = Math.cos(time * 36 + racerSeed) * 0.009 * speedNorm;
      if (state.offRoad && absSpd > 2.5) {
        const offFactor = Math.min(1, absSpd / 22);
        suspY += (Math.sin(time * 21 + racerSeed) * 0.056 + Math.cos(time * 35 + racerSeed * 1.6) * 0.03) * offFactor;
        suspRoll += Math.sin(time * 18 + racerSeed) * 0.068 * offFactor;
        suspPitch += Math.cos(time * 23 + racerSeed) * 0.044 * offFactor;
      }
      suspY -= launchSquat * 0.065;
    }

    // Festive Elf Rescue Drone (Lakitu!) hovering & lowering kart
    if (isRespawning && !isFalling) {
      const bob = Math.sin(time * 8.2 + racerSeed) * 0.13;
      const sway = Math.sin(time * 4.4 + racerSeed) * 0.08;
      rescueDroneGroup.visible = true;
      rescueDroneGroup.position.set(0, totalAir + bob, 0);
      rescueDroneGroup.rotation.set(Math.cos(time * 3.8) * 0.05, 0, sway);
      bodyPivot.position.y = totalAir + bob * 0.65;
    } else {
      rescueDroneGroup.visible = false;
      bodyPivot.position.y = totalAir + revJitterY + suspY + popBounceY;
    }

    // Contact Shadow Blob — cleanly hidden when plunging into an abyss!
    if (isFalling) {
      shadowMesh.visible = false;
    } else {
      shadowMesh.visible = true;
      const shadowScale = Math.max(0.42, 1.0 - Math.min(totalAir, 6.5) * 0.088);
      shadowMesh.scale.set(shadowScale, shadowScale, 1);
      shadowMat.opacity = Math.max(0.16, 0.88 * Math.exp(-totalAir * 0.24));
    }

    // 3. Dynamic Braking Tail-Lights + Body Roll & Pitch (or Abyss Tumble!)
    const brakeInput = Math.max(0, state.brakeInput || 0);
    const isHardDecel = prevSpeed > 8 && accelRate < -24 && !state.offRoad && !boosting && (state.spinTimer || 0) <= 0;
    const isBraking = brakeInput > 0.1 || wheelSpeed < -0.5 || isHardDecel;
    brakeGlow += ((isBraking ? 1 : 0) - brakeGlow) * Math.min(1, safeDt * (isBraking ? 24 : 12));
    brakeMat.color.setScalar(0.5 + brakeGlow * 1.4);

    const holdIn = state.drifting ? (state.steerInput || 0) * (state.driftDir || 0) : 0;
    const turnLean = state.drifting
      ? (state.driftDir || 0) * (1 + holdIn * 0.35)
      : state.pendingDriftDir
        ? state.pendingDriftDir * 0.9
        : visualSteer * 0.7;
    if (isFalling) {
      fallSpinX += safeDt * 4.8;
      fallSpinZ += safeDt * 3.4;
      bodyPivot.rotation.set(fallSpinX, 0, fallSpinZ);
    } else if (isRespawning) {
      fallSpinX = 0;
      fallSpinZ = 0;
      bodyPivot.rotation.set(Math.sin(time * 4.6) * 0.06, 0, Math.sin(time * 5.2 + racerSeed) * 0.08);
    } else {
      fallSpinX = 0;
      fallSpinZ = 0;
      visualRoll += (-turnLean * 0.17 - visualRoll) * Math.min(1, safeDt * 11);
      bodyPivot.rotation.z = visualRoll + revJitterRoll + suspRoll;

      const targetPitch = boosting
        ? 0.115 + launchSquat * 0.145
        : airY > 0.2
          ? 0.14
          : rocketRev > 0
            ? 0.055 * Math.min(1, rocketRev)
            : isBraking && wheelSpeed > 3
              ? -0.055
              : 0;
      visualPitch += (targetPitch - visualPitch) * Math.min(1, safeDt * 11);
      bodyPivot.rotation.x = visualPitch + suspPitch;
    }

    prevSpeed = wheelSpeed;

    // 4. Visual drift slip angle + comical spin-out
    // Nose points further into the corner the harder you hold the drift
    const driftHold = state.drifting ? (state.steerInput || 0) * (state.driftDir || 0) : 0;
    const targetSlip = state.drifting && !isFalling
      ? -(state.driftDir || 0) * (0.44 + driftHold * 0.22)
      : -visualSteer * 0.11;
    // A light spring: the tail steps out with a flick, and wags once when it is let go
    slipSpeed += ((targetSlip - visualSlip) * 150 - slipSpeed * 16) * safeDt;
    visualSlip += slipSpeed * safeDt;
    if ((state.spinTimer || 0) > 0) {
      // Whole turns that start and end facing forward, easing out as the kart recovers
      if (state.spinTimer > lastSpin) spinSpan = Math.min(SPIN_SECONDS, state.spinTimer + safeDt); // some spins are shorter
      const spinU = THREE.MathUtils.clamp(1 - state.spinTimer / spinSpan, 0, 1);
      const turns = SPIN_TURNS[state.spinCause] ?? 2;
      spinPivot.rotation.y = (1 - Math.pow(1 - spinU, 1.7)) * Math.PI * 2 * turns;
      visualSlip = 0;
      slipSpeed = 0;
    } else {
      spinPivot.rotation.y = visualSlip;
    }
    lastSpin = state.spinTimer || 0;
    shadowMesh.rotation.y = spinPivot.rotation.y;
    underglowMesh.rotation.y = spinPivot.rotation.y;
    updateGag(state, safeDt, time, isFalling || isRespawning);

    // 5. Acrobatic 360° Ramp Trick Animations
    const trickActive = Boolean(state.trickActive) && !isFalling;
    if (trickActive) {
      if (!wasTrickActive) trickElapsed = 0;
      trickElapsed += safeDt;
      const rawU = typeof state.trickProgress === 'number'
        ? THREE.MathUtils.clamp(state.trickProgress, 0, 1)
        : Math.min(1, trickElapsed / 0.62);
      const eased = 1 - Math.pow(1 - rawU, 2.5);
      const tType = state.trickType || 0;
      if (tType === 0) {
        trickPivot.rotation.set(-eased * Math.PI * 2, 0, 0);
      } else if (tType === 1) {
        trickPivot.rotation.set(Math.sin(eased * Math.PI) * 0.26, eased * Math.PI * 2, 0);
      } else {
        trickPivot.rotation.set(-Math.sin(eased * Math.PI) * 0.38, eased * Math.PI * 2, eased * Math.PI * 2);
      }
    } else {
      trickPivot.rotation.set(0, 0, 0);
    }
    wasTrickActive = trickActive;

    // 6. Smart Steering Golden Antenna
    antennaMesh.visible = Boolean(state.smartSteer) && !isFalling;
    if (antennaMesh.visible) {
      antennaMesh.rotation.z = -visualSteer * 0.22 + Math.sin(time * 9 + racerNum) * 0.05;
      antennaMesh.rotation.x = Math.min(0.28, Math.abs(wheelSpeed) * 0.005);
    }

    // 7. Trailed Item Shield (swap shared geo/mat only when item changes)
    const trailed = state.trailedItem;
    if (trailed === 'bauble' || trailed === 'snowball') {
      if (activeTrailedType !== trailed) {
        activeTrailedType = trailed;
        trailedShieldMesh.geometry = trailed === 'bauble' ? geos.baubleShield : geos.snowballShield;
        trailedShieldMesh.material = trailed === 'bauble' ? sharedMats.baubleShield : sharedMats.snowballShield;
      }
      trailedShieldMesh.visible = true;
      trailedShieldMesh.position.y = 0.72 + Math.sin(time * 6.5 + racerNum) * 0.1;
      trailedShieldMesh.rotation.y = time * (trailed === 'snowball' ? 4.2 : 2.6);
    } else {
      trailedShieldMesh.visible = false;
    }

    // 8. Expressive Bobblehead Driver, Face Texture Swaps, Mittens, Scarf & Dizzy Stars
    const isShocked = isFalling || (state.spinTimer || 0) > 0 || stallTimer > 0;
    const isDrafting = Boolean(state.drafting);
    const isSulking = !isShocked && Boolean(state.finished) && (state.finishPlace || state.rank || 1) > 4;
    const isCheering = !isShocked && !isSulking && (boosting || trickActive || Boolean(state.finished));
    const isDetermined = !isShocked && !isCheering && (isDrafting || Boolean(state.drifting));
    const isSpeedDuck = !isShocked && !trickActive && !state.finished && !isRespawning && (boosting || isDrafting);

    setFaceExpression(isSulking ? 'sad' : resolveFace(time, isShocked || isRespawning, isCheering, isDetermined));
    updateLiveParts(time, safeDt, wheelSpeed, visualSteer, boosting, isShocked, isCheering && Boolean(state.finished));

    const targetDuck = isSpeedDuck ? (boosting ? 1.0 : 0.72) : 0;
    driverDuck += (targetDuck - driverDuck) * Math.min(1, safeDt * 11);

    const k12 = Math.min(1, safeDt * 12);
    driverGroup.rotation.z += ((isShocked ? Math.sin(time * 18) * 0.14 : -turnLean * 0.34) - driverGroup.rotation.z) * k12;
    driverGroup.position.x += ((isShocked ? 0 : turnLean * 0.075) - driverGroup.position.x) * k12;
    driverGroup.rotation.x += ((isShocked ? 0.16 : -driverDuck * 0.34) - driverGroup.rotation.x) * k12;
    driverGroup.position.y += ((0.80 - driverDuck * 0.055) - driverGroup.position.y) * k12;

    const apexYaw = state.drifting
      ? -((state.driftDir || 0) * 0.24 + visualSteer * 0.22)
      : -visualSteer * 0.42;
    headPivot.rotation.y = isShocked
      ? Math.sin(time * 26) * 0.34
      : headPivot.rotation.y + (apexYaw - headPivot.rotation.y) * k12;
    headPivot.rotation.x = trickActive
      ? 0.22
      : isShocked
        ? -0.14
        : driverDuck * 0.24 + Math.sin(time * 11 + racerNum) * 0.02;
    headPivot.rotation.z = isShocked
      ? Math.cos(time * 24) * 0.16
      : -turnLean * 0.09 + Math.sin(time * 9 + racerNum) * 0.035;

    updateScarf(time, safeDt, Math.abs(wheelSpeed), turnLean, boosting, isDrafting, airVel, isShocked);

    if (isShocked || isRespawning) {
      leftArmPivot.rotation.set(1.18 + Math.sin(time * 28) * 0.32, 0, 0.46);
      rightArmPivot.rotation.set(1.18 + Math.cos(time * 28) * 0.32, 0, -0.46);
    } else if (trickActive) {
      leftArmPivot.rotation.set(1.48 + Math.sin(time * 24) * 0.18, 0, 0.44);
      rightArmPivot.rotation.set(1.48 + Math.cos(time * 24) * 0.18, 0, -0.44);
    } else if (state.finished && !isSulking) {
      leftArmPivot.rotation.set(1.38 + Math.sin(time * 12) * 0.28, 0, 0.38);
      rightArmPivot.rotation.set(1.38 + Math.cos(time * 12) * 0.28, 0, -0.38);
    } else {
      const steerShift = visualSteer * 0.18;
      const tuckGripX = -driverDuck * 0.10;
      const k13 = Math.min(1, safeDt * 13);
      leftArmPivot.rotation.x += (tuckGripX + steerShift - leftArmPivot.rotation.x) * k13;
      rightArmPivot.rotation.x += (tuckGripX - steerShift - rightArmPivot.rotation.x) * k13;
      leftArmPivot.rotation.z += (-driverDuck * 0.12 + Math.max(0, visualSteer) * 0.08 - leftArmPivot.rotation.z) * k13;
      rightArmPivot.rotation.z += (driverDuck * 0.12 + Math.min(0, visualSteer) * 0.08 - rightArmPivot.rotation.z) * k13;
    }

    // Orbiting 3D Cartoon Dizzy Stars
    const showDizzy = ((state.spinTimer || 0) > 0 || stallTimer > 0) && !isFalling && !gagMesh.visible;
    dizzyScale += ((showDizzy ? 1 : 0) - dizzyScale) * Math.min(1, safeDt * (showDizzy ? 14 : 10));
    if (dizzyScale > 0.02) {
      dizzyStarsMesh.visible = true;
      dizzyStarsMesh.scale.setScalar(dizzyScale * (showDizzy ? 1 + Math.sin(time * 22) * 0.06 : 1));
      dizzyStarsMesh.rotation.set(0.22 + Math.sin(time * 4.5) * 0.10, time * 5.6, Math.cos(time * 3.8) * 0.08);
    } else {
      dizzyStarsMesh.visible = false;
    }

    // 9. Dual Boost Flames (Blue / Orange / Purple / Gold Star) & Engine Heat Glow
    const throttleAmt = Math.max(0, state.throttleInput || 0);
    const activeTierColor = (state.starTimer || 0) > 0
      ? 0xfacc15
      : flameTierColors[currentBoostTier] || 0x38bdf8;

    if (boosting) {
      boostFlamesMesh.visible = true;
      boostFlameMat.color.setHex(activeTierColor);
      const tierScale = 1.15 + currentBoostTier * 0.24;
      const pulse = 0.92 + Math.sin(time * 52) * 0.25;
      boostFlamesMesh.scale.set(tierScale, tierScale, pulse * (1.20 + currentBoostTier * 0.15));
    } else if (!isFalling && rocketRev > 0.2 && stallTimer <= 0) {
      boostFlamesMesh.visible = true;
      const revHex = rocketRev > 0.85 ? 0xf97316 : 0xfacc15;
      boostFlameMat.color.setHex(revHex);
      const sputter = 0.35 + Math.min(1, rocketRev) * 0.55 + Math.sin(time * 62) * 0.18;
      boostFlamesMesh.scale.set(0.58, 0.58, Math.max(0.22, sputter));
    } else {
      boostFlamesMesh.visible = false;
    }

    // 10. Crackling MK8 Drift Sparks (InstancedMesh — 8 lightweight shards!)
    const activeDriftVfx = state.drifting && !isAirborne && !isFalling && (state.spinTimer || 0) <= 0;
    if (activeDriftVfx) {
      const tier = Math.min(3, Math.max(0, state.driftTier || 0));
      if (tier > prevDriftTier) tierFlashTimer = 0.22;
      prevDriftTier = tier;
      if (tierFlashTimer > 0) tierFlashTimer = Math.max(0, tierFlashTimer - safeDt);

      const tierHex = sparkTierColors[tier];
      const flashBoost = 1 + (tierFlashTimer / 0.22) * 0.9;
      const sparkScale = (0.72 + tier * 0.42) * flashBoost;
      const spread = 0.46 + tier * 0.26;
      const speedMult = 8.5 + tier * 2.1;
      const driftDir = state.driftDir || 0;
      const visCount = tier === 0 ? 6 : tier === 1 ? 14 : tier === 2 ? 18 : SPARK_COUNT;

      sparksInstanced.visible = true;
      for (let i = 0; i < SPARK_COUNT; i++) {
        if (i >= visCount) {
          _dummy.scale.setScalar(0.0001);
          _dummy.updateMatrix();
          sparksInstanced.setMatrixAt(i, _dummy.matrix);
          continue;
        }
        const side = i % 2 === 0 ? -1 : 1;
        const seed = (i * 1.6180339) % 1;
        const cycle = (time * speedMult + seed * 3.17) % 1;
        const crackleX = Math.sin(time * 55 + i * 2.3) * (0.08 + tier * 0.05);
        const crackleY = Math.cos(time * 47 + i * 1.7) * (0.06 + tier * 0.04);

        _dummy.position.set(
          side * 1.04 + side * cycle * spread + crackleX - driftDir * cycle * 0.5,
          0.20 + Math.sin(cycle * Math.PI) * (0.48 + tier * 0.22) + crackleY,
          0.86 + cycle * (1.05 + tier * 0.35)
        );
        const ls = sparkScale * (1 - cycle * 0.72) * (i % 3 === 0 ? 0.85 : 1.05);
        _dummy.scale.set(ls, ls, ls * (1.2 + tier * 0.28));
        _dummy.rotation.set(cycle * 2.5, side * 0.35 - driftDir * 0.3, time * 14 + i);
        _dummy.updateMatrix();
        sparksInstanced.setMatrixAt(i, _dummy.matrix);
        sparksInstanced.setColorAt(i, _tmpColor.setHex(i % 5 === 0 ? 0xffffff : tierHex));
      }
      sparksInstanced.instanceMatrix.needsUpdate = true;
      if (sparksInstanced.instanceColor) sparksInstanced.instanceColor.needsUpdate = true;
    } else {
      prevDriftTier = 0;
      tierFlashTimer = 0;
      sparksInstanced.visible = false;
    }

    // 11. Sparkling Turquoise Water-Flume Spray / Off-Road Snow Spray / Stall Smoke (1 InstancedMesh!)
    const showWater = Boolean(state.onWater) && !isAirborne && !isFalling && Math.abs(wheelSpeed) > 3;
    const showSnow = !showWater && Boolean(state.offRoad) && !isAirborne && !isFalling && Math.abs(wheelSpeed) > 5;
    const showSmoke = !isFalling && stallTimer > 0;

    if (showWater || showSnow || showSmoke) {
      sprayInstanced.visible = true;
      sprayMat.opacity = showWater ? 0.90 : showSnow ? 0.86 : Math.min(0.76, stallTimer * 0.85);
      for (let i = 0; i < SPRAY_COUNT; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        if (showWater) {
          const cycle = (time * 7.8 + i * 0.23) % 1;
          const arc = Math.sin(cycle * Math.PI);
          _dummy.position.set(
            side * (0.98 + cycle * 0.78 + Math.sin(time * 24 + i) * 0.08),
            0.22 + arc * 1.18,
            0.92 + cycle * 1.85
          );
          const s = (0.55 + (i % 3) * 0.22) * (0.65 + arc * 0.85);
          _dummy.scale.set(s * 0.9, s * 1.15, s * 1.1);
          _dummy.rotation.set(time * 6 + i, time * 5, i);
          _dummy.updateMatrix();
          sprayInstanced.setMatrixAt(i, _dummy.matrix);
          sprayInstanced.setColorAt(i, _tmpColor.setHex(waterColors[i % waterColors.length]));
        } else if (showSnow) {
          const cycle = (time * 6.5 + i * 0.29) % 1;
          _dummy.position.set(
            side * (0.98 + cycle * 0.56),
            0.22 + Math.sin(cycle * Math.PI) * 0.88,
            1.0 + cycle * 1.65
          );
          _dummy.scale.setScalar(0.65 + cycle * 0.92);
          _dummy.rotation.set(time * 4 + i, i, time * 3);
          _dummy.updateMatrix();
          sprayInstanced.setMatrixAt(i, _dummy.matrix);
          sprayInstanced.setColorAt(i, _tmpColor.setHex(snowColors[i % snowColors.length]));
        } else {
          const cycle = (time * 3.8 + i * 0.19) % 1;
          _dummy.position.set(
            side * 0.42 + Math.sin(time * 9 + i) * 0.25 * cycle,
            0.95 + cycle * 1.25,
            1.52 + cycle * 1.35
          );
          _dummy.scale.setScalar(0.55 + cycle * 1.35);
          _dummy.rotation.set(time * 2 + i, i, 0);
          _dummy.updateMatrix();
          sprayInstanced.setMatrixAt(i, _dummy.matrix);
          sprayInstanced.setColorAt(i, _tmpColor.setHex(smokeColors[i % smokeColors.length]));
        }
      }
      sprayInstanced.instanceMatrix.needsUpdate = true;
      if (sprayInstanced.instanceColor) sprayInstanced.instanceColor.needsUpdate = true;
    } else {
      sprayInstanced.visible = false;
    }

    // 12. Star-Power Orbiting Rainbow Halo & Unified Gloss Shimmer / Invuln Flash
    const starActive = (state.starTimer || 0) > 0 && !isFalling;
    starAuraScale += ((starActive ? 1 : 0) - starAuraScale) * Math.min(1, safeDt * (starActive ? 11 : 9));
    if (starAuraScale > 0.02) {
      starAuraMesh.visible = true;
      starAuraMesh.scale.setScalar(starAuraScale * (1 + Math.sin(time * 16) * 0.05));
      starAuraMesh.rotation.set(Math.sin(time * 2.1) * 0.35, time * 3.8, Math.cos(time * 1.7) * 0.28);
      starAuraMat.color.setHSL((time * 1.55) % 1, 0.96, 0.65);
      starAuraMat.opacity = starAuraScale * (0.64 + Math.sin(time * 20) * 0.14);
    } else {
      starAuraMesh.visible = false;
    }

    if (starActive) {
      const hue = (time * 1.65) % 1;
      bodyMat.emissive.setHSL(hue, 0.95, 0.48);
      bodyMat.emissiveIntensity = 0.88;
    } else if ((state.invulnTimer || 0) > 0) {
      const flash = 0.24 + Math.sin(time * 11) * 0.22; // a soft pulse: this can last several seconds
      bodyMat.emissive.setHex(0x38bdf8);
      bodyMat.emissiveIntensity = flash;
    } else {
      bodyMat.emissive.setHex(0x000000);
      bodyMat.emissiveIntensity = 0;
    }

    // 13. Dynamic Road Underglow Disc (Drift Tier / Boost / Star Power!)
    const canGlow = !isFalling && !isRespawning && totalAir < 1.8;
    const heightFade = Math.max(0, 1 - totalAir / 1.8);
    if (canGlow && starActive) {
      underglowMesh.visible = true;
      underglowMat.color.setHSL((time * 1.65) % 1, 0.96, 0.6);
      underglowMat.opacity = 0.62 * heightFade;
    } else if (canGlow && boosting) {
      underglowMesh.visible = true;
      underglowMat.color.setHex(activeTierColor);
      underglowMat.opacity = 0.56 * heightFade;
    } else if (canGlow && activeDriftVfx && (state.driftTier || 0) >= 1) {
      const dtier = Math.min(3, Math.max(1, state.driftTier || 1));
      underglowMesh.visible = true;
      underglowMat.color.setHex(sparkTierColors[dtier]);
      underglowMat.opacity = (0.34 + dtier * 0.11) * heightFade;
    } else {
      underglowMesh.visible = false;
    }
  }

  /** Podium: everyone celebrates their own way, and the ones who lost make a scene. */
  function celebrate(time, idx = 0, sulk = false) {
    const t = time + idx * 0.7;
    updateItemPop(0.016);
    let hop = 0;
    let yaw = 0;
    let pitch = 0;
    let roll = 0;
    let armL = 1.38 + Math.sin(t * 9) * 0.32;
    let armR = 1.38 + Math.cos(t * 9) * 0.32;
    let headX = 0.1;
    let headY = Math.sin(t * 3) * 0.3;
    let headZ = 0;
    const beat = Math.abs(Math.sin(t * 4.5));

    if (sulk) {
      // Slumped over the wheel, with the odd theatrical sob
      const sob = Math.max(0, Math.sin(t * 1.7)) * Math.sin(t * 22) * 0.05;
      armL = -0.25;
      armR = -0.25;
      headX = -0.42 + sob;
      headY = Math.sin(t * 1.1) * 0.35;
      pitch = -0.05;
    } else if (cast.dance === 'spin') {
      yaw = t * 5;
      hop = beat * 0.25;
      roll = 0.1;
    } else if (cast.dance === 'wiggle') {
      yaw = Math.sin(t * 9) * 0.4;
      roll = Math.sin(t * 9 + 1) * 0.16;
      headZ = -roll * 2;
    } else if (cast.dance === 'headbang') {
      headX = Math.sin(t * 13) * 0.62;
      headY = 0;
      hop = Math.abs(Math.sin(t * 6.5)) * 0.18;
      pitch = Math.sin(t * 13) * 0.06;
    } else if (cast.dance === 'bounce') {
      hop = beat * 1.0;
      pitch = Math.sin(t * 9) * 0.2;
    } else if (cast.dance === 'strut') {
      yaw = Math.sin(t * 2.2) * 0.8;
      roll = Math.sin(t * 4.4) * 0.12;
      armL = 0.2;
      armR = 1.7 + Math.sin(t * 8) * 0.14; // royal wave
      headY = -yaw * 0.7;
      headZ = 0.2;
    } else if (cast.dance === 'wheelie') {
      pitch = 0.42 + Math.sin(t * 7) * 0.12;
      hop = 0.32 + Math.sin(t * 14) * 0.03;
    } else if (cast.dance === 'flap') {
      hop = 0.6 + Math.sin(t * 5) * 0.4;
      armL = 0.9 + Math.sin(t * 24) * 0.9;
      armR = armL;
    } else if (cast.dance === 'dizzy') {
      yaw = Math.sin(t * 1.3) * 7;
      roll = Math.sin(t * 5) * 0.2;
      headZ = Math.sin(t * 7) * 0.4;
    }

    const pop = itemPopBounce > 0 ? Math.sin(itemPopBounce * Math.PI) * 0.24 * itemPopBounce : 0;
    bodyPivot.position.y = hop + pop;
    bodyPivot.rotation.set(pitch, 0, roll);
    spinPivot.rotation.y = yaw;
    trickPivot.rotation.set(0, 0, 0);
    const squash = hop > 0.03 || sulk ? 1 : 0.92;
    bodyPivot.scale.set(1, squash, 1);

    shadowMesh.visible = true;
    shadowMesh.rotation.y = yaw;
    shadowMesh.scale.setScalar(Math.max(0.6, 1 - hop * 0.25));
    shadowMat.opacity = Math.max(0.4, 0.88 * Math.exp(-hop * 0.35));

    setFaceExpression(sulk ? 'sad' : resolveFace(time, false, true, false));
    updateLiveParts(time, 0.016, sulk ? 0 : 14, 0, false, false, !sulk);
    brakeMat.color.setScalar(0.8);

    driverGroup.position.set(0, 0.8, 0.04);
    driverGroup.rotation.set(sulk ? -0.3 : 0, 0, 0);
    leftArmPivot.rotation.set(armL, 0, sulk ? 0 : 0.38);
    rightArmPivot.rotation.set(armR, 0, sulk ? 0 : -0.38);
    headPivot.rotation.set(headX, headY, headZ);
    updateScarf(time, 0.016, 8, Math.sin(t * 3) * 0.3, false, false, 0, false);

    gagMesh.visible = false;
    dizzyStarsMesh.visible = false;
    starAuraMesh.visible = false;
    underglowMesh.visible = idx === 0 && !sulk;
    if (underglowMesh.visible) {
      underglowMat.color.setHex(0xfacc15);
      underglowMat.opacity = 0.38;
    }
    rescueDroneGroup.visible = false;
    boostFlamesMesh.visible = false;
    sparksInstanced.visible = false;
    sprayInstanced.visible = false;
    trailedShieldMesh.visible = false;
    antennaMesh.visible = false;
    dizzyScale = 0;
    starAuraScale = 0;
    fallSpinX = 0;
    fallSpinZ = 0;
    bodyMat.emissive.setHex(0x000000);
    bodyMat.emissiveIntensity = 0;
  }

  /** Fiddly bits are dropped on karts too far away to see them. */
  const fiddly = [steeringWheelPivot, scarfTailPivot, leftArmPivot, rightArmPivot];
  function setFar(far) {
    if (fiddly[0].visible === far) for (const o of fiddly) o.visible = !far;
  }

  return {
    root,
    setFar,
    updateVisual,
    celebrate,
    triggerItemPop,
    nameplate,
  };
}
