import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { sampleTrack, wrapT } from './tracks.js';
import { applyBoost, PHYSICS, triggerSpinOut, startSleighRide } from './physics.js';

export const ITEM_CATALOG = {
  cocoa: {
    id: 'cocoa',
    name: 'Hot Cocoa Boost',
    icon: '☕',
    color: '#fb923c',
    desc: 'Instant speed burst — ignores snow!',
  },
  triple_cocoa: {
    id: 'triple_cocoa',
    name: 'Triple Cocoa',
    icon: '☕×3',
    color: '#f97316',
    desc: '3 Hot Cocoa boosts for massive comebacks!',
  },
  snowball: {
    id: 'snowball',
    name: 'Snowball',
    icon: '❄️',
    color: '#38bdf8',
    desc: 'Homing snowball — also acts as a rear shield!',
  },
  bauble: {
    id: 'bauble',
    name: 'Bauble Trap',
    icon: '🎄',
    color: '#ef4444',
    desc: 'Drops a festive trap & shields your rear bumper!',
  },
  star: {
    id: 'star',
    name: 'Christmas Star',
    icon: '⭐',
    color: '#facc15',
    desc: '5s rainbow speed & invincibility!',
  },
  blueshell: {
    id: 'blueshell',
    name: 'Last Orders',
    icon: '🔔',
    color: '#ca8a04',
    desc: 'Brass handbell — locks a target oval ahead of the leader!',
  },
  sleigh: {
    id: 'sleigh',
    name: "Santa's Sleigh",
    icon: '🛷',
    color: '#dc2626',
    desc: 'Flies you up the field on autopilot, knocking karts aside!',
  },
  blizzard: {
    id: 'blizzard',
    name: 'Blizzard',
    icon: '🌨️',
    color: '#a5b4fc',
    desc: 'Spins, shrinks and slows every other racer!',
  },
  sprout: {
    id: 'sprout',
    name: 'Sprout Power',
    icon: '🥬',
    color: '#84cc16',
    desc: 'Eat a sprout, go like the wind. Pity whoever is behind you!',
  },
};

export const ITEM_KEYS = ['cocoa', 'triple_cocoa', 'snowball', 'bauble', 'star', 'blueshell', 'sleigh', 'blizzard', 'sprout'];

const ROULETTE_DURATION = 1.8;
const ROULETTE_TOTAL_TICKS = 20;

const _sample = {
  pos: new THREE.Vector3(),
  tangent: new THREE.Vector3(),
  right: new THREE.Vector3(),
  up: new THREE.Vector3(),
  bank: 0,
  curvature: 0,
  surface: 'road',
};

const _basisMat = new THREE.Matrix4();
const _negTan = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _tempPos = new THREE.Vector3();
const _tempPos2 = new THREE.Vector3();
const _tempVel = new THREE.Vector3();
const _tempQuat = new THREE.Quaternion();
const _tempColor = new THREE.Color();
const _burstDummy = new THREE.Object3D();
const _burstColor = new THREE.Color();

function prepGeoForMerge(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const key of Object.keys(g.attributes)) {
    if (key !== 'position' && key !== 'normal') {
      g.deleteAttribute(key);
    }
  }
  if (!g.attributes.normal) g.computeVertexNormals();
  return g;
}

function mergeSafeGeos(geos) {
  const prepped = geos.map((raw) => prepGeoForMerge(raw));
  const merged = mergeGeometries(prepped, false);
  prepped.forEach((g) => g.dispose());
  return merged;
}

/**
 * Section 11: Exact 8-racer draw weights table with Gold Bow shift (+1 place toward back)
 * and catch-up shift (up to +10pp Triple Cocoa when >5s behind, places 3-8).
 * Atomic bell rules: true rank >= 4, raceTime > 20s, lead >= 1.5s, 25s impact CD, max 1 active/reserved.
 */
function rollPositionWeightedItem(rank, totalRacers = 8, allowBlueShell = true, gapSecToLeader = 0, trueRank = rank, allowBlizzard = false) {
  let w;
  if (rank <= 2) {
    w = { cocoa: 14, triple_cocoa: 0, snowball: 25, bauble: 45, star: 0, blueshell: 0, sprout: 16 };
  } else if (rank <= 5) {
    w = { cocoa: 15, triple_cocoa: 13, snowball: 32, bauble: 14, star: 8, blueshell: 2, sprout: 16 };
  } else {
    w = { cocoa: 10, triple_cocoa: 30, snowball: 16, bauble: 3, star: 18, blueshell: 6, sprout: 6 };
  }
  // The big comeback items only appear at the very back of the pack
  w.sleigh = trueRank >= 7 ? 16 : trueRank === 6 ? 7 : 0;
  w.blizzard = allowBlizzard ? (trueRank >= 7 ? 9 : trueRank === 6 ? 4 : 0) : 0;


  // Catch-up shift for places 3-8 > 5s behind leader
  if (trueRank >= 3 && gapSecToLeader > 5.0) {
    let shift = Math.min(10, Math.round((gapSecToLeader - 5.0) * 2.5));
    const fromBauble = Math.min(shift, w.bauble);
    w.bauble -= fromBauble;
    shift -= fromBauble;
    const fromSnowball = Math.min(shift, w.snowball);
    w.snowball -= fromSnowball;
    shift -= fromSnowball;
    w.triple_cocoa += fromBauble + fromSnowball;
  }

  // Enforce true-position & atomic global eligibility for Last Orders bell
  if (!allowBlueShell || trueRank < 4) {
    w.cocoa += w.blueshell;
    w.blueshell = 0;
  }

  const totalW = w.cocoa + w.triple_cocoa + w.snowball + w.bauble + w.star + w.blueshell + w.sleigh + w.blizzard + w.sprout;
  let roll = Math.random() * totalW;
  const order = ITEM_KEYS;
  for (let i = 0; i < order.length; i++) {
    const k = order[i];
    if (roll < w[k]) return k;
    roll -= w[k];
  }
  return 'cocoa';
}

function evalElasticRespawnScale(u) {
  // Elastic pop-in bounce: rises smoothly from 0.01 -> overshoots 1.22 -> dips 0.95 -> settles 1.0
  const c = THREE.MathUtils.clamp(u, 0, 1);
  if (c < 0.52) {
    const t = c / 0.52;
    return 0.01 + 1.21 * Math.sin(t * Math.PI * 0.5);
  }
  if (c < 0.80) {
    const t = (c - 0.52) / 0.28;
    return 1.22 - 0.27 * (0.5 - 0.5 * Math.cos(t * Math.PI));
  }
  const t = (c - 0.80) / 0.20;
  return 0.95 + 0.05 * (0.5 - 0.5 * Math.cos(t * Math.PI));
}

function evalRouletteTickIndex(rouletteTimer) {
  const prog = THREE.MathUtils.clamp(1 - Math.max(0, rouletteTimer) / ROULETTE_DURATION, 0, 1);
  // Natural MK8 deceleration: fast zippy ticks at start -> suspenseful slower ticks near lock-in
  return Math.floor(ROULETTE_TOTAL_TICKS * (1 - Math.pow(1 - prog, 1.6)));
}

// ---------------------------------------------------------------------------
// Shared Procedural Geometries & Canvas Textures (Zero External Assets!)
// ---------------------------------------------------------------------------
let _vfxGeos = null;
function getVfxGeos() {
  if (_vfxGeos) return _vfxGeos;

  const shardOcta = new THREE.OctahedronGeometry(0.27, 0);
  const shardTetra = new THREE.TetrahedronGeometry(0.32, 0);
  const shardConfetti = new THREE.BoxGeometry(0.34, 0.055, 0.24);
  const iceCrystal = new THREE.OctahedronGeometry(0.36, 0);
  iceCrystal.scale(0.68, 1.45, 0.68);
  const sparkleOcta = new THREE.OctahedronGeometry(0.18, 0);
  const steamSphere = new THREE.SphereGeometry(0.38, 10, 8);
  const ribbonBlade = new THREE.OctahedronGeometry(0.22, 0);
  ribbonBlade.scale(0.65, 0.55, 1.9);

  const ringOuter = new THREE.RingGeometry(0.74, 1.04, 32);
  ringOuter.rotateX(-Math.PI / 2);
  const ringInner = new THREE.RingGeometry(0.45, 0.68, 28);
  ringInner.rotateX(-Math.PI / 2);

  // 5-pointed flat starburst halo ring for Star activation
  const starShape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 1.15 : 0.52;
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    if (i === 0) starShape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  starShape.closePath();
  const starBurstGeo = new THREE.ShapeGeometry(starShape);
  starBurstGeo.rotateX(-Math.PI / 2);

  const domeOuter = new THREE.SphereGeometry(1, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.56);
  const domeMid = new THREE.SphereGeometry(0.78, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56);
  const domeCore = new THREE.SphereGeometry(0.52, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58);
  const pillarOuter = new THREE.CylinderGeometry(0.32, 0.56, 3.6, 18, 1, true);
  pillarOuter.translate(0, 1.8, 0);
  const pillarCore = new THREE.CylinderGeometry(0.14, 0.28, 3.9, 14, 1, true);
  pillarCore.translate(0, 1.95, 0);
  const pillarRing = new THREE.TorusGeometry(0.62, 0.065, 8, 24);
  pillarRing.rotateX(Math.PI / 2);

  _vfxGeos = {
    shardOcta,
    shardTetra,
    shardConfetti,
    iceCrystal,
    sparkleOcta,
    steamSphere,
    ribbonBlade,
    ringOuter,
    ringInner,
    starBurstGeo,
    domeOuter,
    domeMid,
    domeCore,
    pillarOuter,
    pillarCore,
    pillarRing,
  };
  return _vfxGeos;
}

// ---------------------------------------------------------------------------
// Shared Star-Coin Geometry & Materials (100% Procedural)
// ---------------------------------------------------------------------------
let _coinAssets = null;

function getStarCoinAssets() {
  if (_coinAssets) return _coinAssets;

  const coinGoldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xd97706,
    emissiveIntensity: 0.35,
    metalness: 0.82,
    roughness: 0.2,
  });
  const coinRimMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.4,
    metalness: 0.85,
    roughness: 0.16,
  });
  const starMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfacc15,
    emissiveIntensity: 0.58,
    metalness: 0.65,
    roughness: 0.18,
  });

  const discGeo = new THREE.CylinderGeometry(0.66, 0.66, 0.15, 18);
  discGeo.rotateX(Math.PI / 2);

  const rimGeo = new THREE.TorusGeometry(0.64, 0.072, 6, 18);

  // 5-Pointed Christmas Star Emblem protruding cleanly from both faces
  const starShape = new THREE.Shape();
  const points = 5;
  const outerR = 0.42;
  const innerR = 0.18;
  for (let i = 0; i < points * 2; i++) {
    const rad = i % 2 === 0 ? outerR : innerR;
    const ang = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2;
    const x = Math.cos(ang) * rad;
    const y = Math.sin(ang) * rad;
    if (i === 0) starShape.moveTo(x, y);
    else starShape.lineTo(x, y);
  }
  starShape.closePath();

  const starGeo = new THREE.ExtrudeGeometry(starShape, {
    depth: 0.24,
    bevelEnabled: false,
  });
  starGeo.translate(0, 0, -0.12);

  // Merge all 3 coin parts into ONE single draw-call geometry (3x faster for 48 coins!)
  const mergedCoinGeo = mergeGeometries([discGeo.toNonIndexed(), rimGeo.toNonIndexed(), starGeo.toNonIndexed()], false);
  discGeo.dispose();
  rimGeo.dispose();
  starGeo.dispose();

  _coinAssets = { mergedCoinGeo, coinGoldMat };
  return _coinAssets;
}

function makeStarCoinMesh() {
  const a = getStarCoinAssets();
  return new THREE.Mesh(a.mergedCoinGeo, a.coinGoldMat);
}

// ---------------------------------------------------------------------------
// MK8 Prismatic Festive Crystal Item Box Assets (100% Procedural Canvas + PBR)
// ---------------------------------------------------------------------------
let _giftBoxAssets = null;

function createQuestionFaceTextures() {
  const size = 256;

  // 1. Albedo / Diffuse prismatic crystal face with glowing white/gold `?`
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d');

  // Subtle crystalline frosted base with diagonal prismatic sheen
  const bg = ctx.createLinearGradient(0, 0, size, size);
  bg.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
  bg.addColorStop(0.28, 'rgba(224, 242, 254, 0.72)');
  bg.addColorStop(0.55, 'rgba(254, 240, 138, 0.78)');
  bg.addColorStop(0.82, 'rgba(245, 208, 254, 0.76)');
  bg.addColorStop(1, 'rgba(255, 255, 255, 0.94)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Glossy crystalline facet highlights
  ctx.save();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(size * 0.72, 0);
  ctx.lineTo(0, size * 0.72);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.beginPath();
  ctx.moveTo(size, size);
  ctx.lineTo(size * 0.35, size);
  ctx.lineTo(size, size * 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Golden border trim framing the face cleanly around the `?`
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.95)';
  ctx.lineWidth = 14;
  ctx.strokeRect(11, 11, size - 22, size - 22);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.lineWidth = 4;
  ctx.strokeRect(21, 21, size - 42, size - 42);

  // Subtle corner diamond sparkles
  const corners = [
    [38, 38],
    [size - 38, 38],
    [38, size - 38],
    [size - 38, size - 38],
  ];
  ctx.fillStyle = '#fef9c3';
  for (let i = 0; i < corners.length; i++) {
    const [cx, cy] = corners[i];
    ctx.beginPath();
    ctx.moveTo(cx, cy - 11);
    ctx.lineTo(cx + 8, cy);
    ctx.lineTo(cx, cy + 11);
    ctx.lineTo(cx - 8, cy);
    ctx.closePath();
    ctx.fill();
  }

  // Iconic bold MK8 glowing white/gold `?` emblem
  const drawQuestionMark = (targetCtx, glowColor, strokeColor, fillColor, blurAmt) => {
    targetCtx.save();
    targetCtx.font = '900 176px "Arial Black", "Impact", system-ui, sans-serif';
    targetCtx.textAlign = 'center';
    targetCtx.textBaseline = 'middle';
    targetCtx.lineJoin = 'round';
    targetCtx.shadowColor = glowColor;
    targetCtx.shadowBlur = blurAmt;
    targetCtx.lineWidth = 18;
    targetCtx.strokeStyle = strokeColor;
    targetCtx.strokeText('?', size * 0.5, size * 0.54);

    targetCtx.shadowBlur = blurAmt * 0.45;
    targetCtx.fillStyle = fillColor;
    targetCtx.fillText('?', size * 0.5, size * 0.54);
    targetCtx.restore();
  };

  drawQuestionMark(ctx, '#facc15', '#d97706', '#ffffff', 22);

  const colorTex = new THREE.CanvasTexture(colorCanvas);
  colorTex.colorSpace = THREE.SRGBColorSpace;
  colorTex.needsUpdate = true;

  // 2. Emissive map so `?` & crystal border edges radiate luminous white-gold glow!
  const emCanvas = document.createElement('canvas');
  emCanvas.width = size;
  emCanvas.height = size;
  const ectx = emCanvas.getContext('2d');
  ectx.fillStyle = '#181828';
  ectx.fillRect(0, 0, size, size);

  ectx.strokeStyle = '#fde047';
  ectx.lineWidth = 10;
  ectx.strokeRect(14, 14, size - 28, size - 28);
  drawQuestionMark(ectx, '#fef08a', '#facc15', '#ffffff', 26);

  const emissiveTex = new THREE.CanvasTexture(emCanvas);
  emissiveTex.colorSpace = THREE.SRGBColorSpace;
  emissiveTex.needsUpdate = true;

  return { colorTex, emissiveTex };
}

function createLightPoolTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size / 2;

  const grad = ctx.createRadialGradient(cx, cx, 2, cx, cx, cx);
  grad.addColorStop(0.0, 'rgba(255, 253, 224, 0.98)');
  grad.addColorStop(0.24, 'rgba(250, 204, 21, 0.78)');
  grad.addColorStop(0.46, 'rgba(56, 189, 248, 0.44)');
  grad.addColorStop(0.68, 'rgba(232, 121, 249, 0.30)');
  grad.addColorStop(0.86, 'rgba(250, 204, 21, 0.14)');
  grad.addColorStop(1.0, 'rgba(250, 204, 21, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Soft sparkling 4-point star highlight inside pool
  ctx.save();
  ctx.translate(cx, cx);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, -44);
    ctx.lineTo(5, -6);
    ctx.lineTo(0, 0);
    ctx.lineTo(-5, -6);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function getGiftBoxAssets() {
  if (_giftBoxAssets) return _giftBoxAssets;

  const { colorTex, emissiveTex } = createQuestionFaceTextures();
  const lightPoolTex = createLightPoolTexture();

  const outerCubeGeo = new THREE.BoxGeometry(1.56, 1.56, 1.56);
  const edgeBarXGeo = new THREE.BoxGeometry(1.66, 0.11, 0.11);
  const edgeBarYGeo = new THREE.BoxGeometry(0.11, 1.66, 0.11);
  const edgeBarZGeo = new THREE.BoxGeometry(0.11, 0.11, 1.66);

  // Subtle ribbon collar strips hugging the top/side seams cleanly around `?`
  const bowLoopGeo = new THREE.TorusGeometry(0.32, 0.095, 8, 16);
  const bowInnerLoopGeo = new THREE.TorusGeometry(0.21, 0.068, 6, 12);
  const bowKnotGeo = new THREE.SphereGeometry(0.16, 10, 8);
  const bowTailGeo = new THREE.BoxGeometry(0.16, 0.045, 0.44);
  const bowStrapGeo = new THREE.BoxGeometry(0.11, 0.055, 1.54);

  const coreOctaGeo = new THREE.OctahedronGeometry(0.56, 0);
  const coreWireGeo = new THREE.OctahedronGeometry(0.69, 0);
  const doubleHaloGeo = new THREE.TorusGeometry(1.42, 0.085, 8, 24);
  const decalGeo = new THREE.PlaneGeometry(3.9, 3.9);
  decalGeo.rotateX(-Math.PI / 2);

  const ribbonGoldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xd97706,
    emissiveIntensity: 0.45,
    metalness: 0.72,
    roughness: 0.2,
  });

  // Pre-merge all 12 golden crystal edges + festive top bow into ONE single 60-FPS geometry!
  const goldParts = [];
  const pushPart = (geo, pos, rot) => {
    const g = geo.clone().toNonIndexed();
    if (rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rot[0], rot[1], rot[2])));
    if (pos) g.translate(pos[0], pos[1], pos[2]);
    goldParts.push(g);
  };
  const e = 0.785;
  [-1, 1].forEach((si) => {
    [-1, 1].forEach((sj) => {
      pushPart(edgeBarXGeo, [0, si * e, sj * e]);
      pushPart(edgeBarYGeo, [si * e, 0, sj * e]);
      pushPart(edgeBarZGeo, [si * e, sj * e, 0]);
    });
  });
  const by = 0.84;
  pushPart(bowLoopGeo, [-0.28, by + 0.14, 0], [0.18, 0.22, 0.45]);
  pushPart(bowLoopGeo, [0.28, by + 0.14, 0], [-0.18, -0.22, -0.45]);
  pushPart(bowInnerLoopGeo, [0, by + 0.12, 0.2], [0.45, Math.PI / 2, 0.25]);
  pushPart(bowInnerLoopGeo, [0, by + 0.12, -0.2], [-0.45, Math.PI / 2, -0.25]);
  pushPart(bowKnotGeo, [0, by + 0.08, 0]);
  pushPart(bowStrapGeo, [0, by - 0.04, 0], [0, Math.PI / 4, 0]);
  pushPart(bowStrapGeo, [0, by - 0.04, 0], [0, -Math.PI / 4, 0]);
  const mergedGoldTrimGeo = mergeGeometries(goldParts, false);
  goldParts.forEach((g) => g.dispose());
  [edgeBarXGeo, edgeBarYGeo, edgeBarZGeo, bowLoopGeo, bowInnerLoopGeo, bowKnotGeo, bowTailGeo, bowStrapGeo].forEach((g) => g.dispose());

  const coreWireMat = new THREE.MeshBasicMaterial({
    color: 0xfef9c3,
    wireframe: true,
    transparent: true,
    opacity: 0.58,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  _giftBoxAssets = {
    colorTex,
    emissiveTex,
    lightPoolTex,
    outerCubeGeo,
    mergedGoldTrimGeo,
    coreOctaGeo,
    coreWireGeo,
    doubleHaloGeo,
    decalGeo,
    ribbonGoldMat,
    coreWireMat,
  };
  return _giftBoxAssets;
}

// ---------------------------------------------------------------------------
// Procedural 3D Item Meshes
// ---------------------------------------------------------------------------
function makeGiftBoxMesh(index = 0, isDouble = false) {
  const a = getGiftBoxAssets();
  const root = new THREE.Group();
  const spinPivot = new THREE.Group();
  const tiltGroup = new THREE.Group();

  // Tilted cleanly on its vertex corner inside the spinning pivot like Mario Kart 8!
  tiltGroup.rotation.set(0.58, 0, Math.PI / 4);
  spinPivot.add(tiltGroup);
  if (isDouble) spinPivot.scale.setScalar(1.16);
  root.add(spinPivot);

  const jewelHues = [0.96, 0.38, 0.58, 0.82]; // festive ruby, emerald, sapphire, prism-magenta
  const baseHue = isDouble ? 0.13 : jewelHues[index % jewelHues.length];
  const initColor = new THREE.Color().setHSL(baseHue, 0.88, isDouble ? 0.60 : 0.62);

  // Fast glossy translucent crystal outer cube with glowing white/gold `?` on every face (zero iridescence FPS tax!)
  const outerMat = new THREE.MeshStandardMaterial({
    color: initColor,
    emissive: initColor.clone(),
    emissiveIntensity: isDouble ? 0.92 : 0.72,
    map: a.colorTex,
    emissiveMap: a.emissiveTex,
    roughness: 0.12,
    metalness: isDouble ? 0.42 : 0.22,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });

  const cube = new THREE.Mesh(a.outerCubeGeo, outerMat);
  cube.renderOrder = 3;
  tiltGroup.add(cube);

  // Single merged draw call for all 12 golden crystal edge bars + festive sculpted bow!
  const goldTrim = new THREE.Mesh(a.mergedGoldTrimGeo, a.ribbonGoldMat);
  tiltGroup.add(goldTrim);

  // Double crossed golden halo rings for Golden Double-Prism reward boxes!
  if (isDouble) {
    const haloA = new THREE.Mesh(a.doubleHaloGeo, a.ribbonGoldMat);
    haloA.rotation.x = Math.PI / 3;
    const haloB = new THREE.Mesh(a.doubleHaloGeo, a.ribbonGoldMat);
    haloB.rotation.y = Math.PI / 2;
    haloB.rotation.x = -Math.PI / 3;
    spinPivot.add(haloA, haloB);
  }

  // Inner counter-rotating holographic rainbow octahedron crystal core!
  const coreGroup = new THREE.Group();
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: isDouble ? 0xfacc15 : 0x38bdf8,
    emissiveIntensity: 1.15,
    metalness: 0.35,
    roughness: 0.14,
    flatShading: true,
  });
  const coreMesh = new THREE.Mesh(a.coreOctaGeo, coreMat);
  coreMesh.renderOrder = 2;
  coreGroup.add(coreMesh);
  spinPivot.add(coreGroup);

  root.userData = {
    spinPivot,
    tiltGroup,
    outerMat,
    coreGroup,
    coreMat,
    baseHue,
    isDouble,
  };

  return root;
}

function makeGiftBoxLightPool() {
  const a = getGiftBoxAssets();
  const mat = new THREE.MeshBasicMaterial({
    map: a.lightPoolTex,
    color: 0xffffff,
    transparent: true,
    opacity: 0.62,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const mesh = new THREE.Mesh(a.decalGeo, mat);
  mesh.renderOrder = 1;
  return { mesh, mat };
}

// ---------------------------------------------------------------------------
// Snowball + 3D Lock-On Reticle Meshes (Shared Geometries & Materials)
// ---------------------------------------------------------------------------
let _snowballAssets = null;
function getSnowballAssets() {
  if (_snowballAssets) return _snowballAssets;
  const arcGeo = new THREE.RingGeometry(1.18, 1.46, 12, 1, -0.52, 1.04);
  arcGeo.rotateX(-Math.PI / 2);
  const chevronGeo = new THREE.ConeGeometry(0.24, 0.48, 3);
  chevronGeo.rotateX(Math.PI / 2);
  const innerRingGeo = new THREE.RingGeometry(0.62, 0.78, 4);
  innerRingGeo.rotateX(-Math.PI / 2);
  const uprightHaloGeo = new THREE.TorusGeometry(1.26, 0.065, 6, 24);

  const baseSpike = new THREE.ConeGeometry(0.14, 0.42, 5);
  const spikeParts = [];
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const sp = baseSpike.clone();
    sp.rotateZ(-Math.cos(ang) * 1.25);
    sp.rotateX(Math.sin(ang) * 1.25);
    sp.translate(Math.cos(ang) * 0.65, (i % 2 === 0 ? 1 : -1) * 0.15, Math.sin(ang) * 0.65);
    spikeParts.push(sp);
  }
  const mergedSpikesGeo = mergeSafeGeos(spikeParts);
  spikeParts.forEach((g) => g.dispose());
  baseSpike.dispose();

  _snowballAssets = {
    outerSphere: new THREE.IcosahedronGeometry(0.68, 1),
    innerCore: new THREE.OctahedronGeometry(0.42, 0),
    ring1: new THREE.TorusGeometry(0.94, 0.085, 8, 20),
    ring2: new THREE.TorusGeometry(0.84, 0.055, 6, 18),
    auraSphere: new THREE.SphereGeometry(0.88, 12, 10),
    mergedSpikesGeo,
    arcGeo,
    chevronGeo,
    innerRingGeo,
    uprightHaloGeo,
    coreMat: new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.95,
    }),
    outerMat: new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.62,
      roughness: 0.14,
      metalness: 0.22,
      transparent: true,
      opacity: 0.86,
      flatShading: true,
    }),
    spikeMat: new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.65,
      roughness: 0.15,
      metalness: 0.3,
    }),
    ring1Mat: new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    ring2Mat: new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    auraMat: new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  };
  return _snowballAssets;
}

function makeSnowballMesh() {
  const a = getSnowballAssets();
  const g = new THREE.Group();

  const crystalCore = new THREE.Mesh(a.innerCore, a.coreMat);
  g.add(crystalCore);

  const outerShell = new THREE.Mesh(a.outerSphere, a.outerMat);
  g.add(outerShell);

  const spikesMesh = new THREE.Mesh(a.mergedSpikesGeo, a.spikeMat);
  g.add(spikesMesh);

  const ring1 = new THREE.Mesh(a.ring1, a.ring1Mat);
  ring1.rotation.x = Math.PI / 2;
  g.add(ring1);

  const ring2 = new THREE.Mesh(a.ring2, a.ring2Mat);
  ring2.rotation.y = Math.PI / 3;
  g.add(ring2);

  const aura = new THREE.Mesh(a.auraSphere, a.auraMat);
  g.add(aura);

  g.userData = { crystalCore, outerShell, ring1, ring2, aura };
  return g;
}

function makeLockOnReticleMesh() {
  const a = getSnowballAssets();
  const root = new THREE.Group();
  const spinOuter = new THREE.Group();
  const spinInner = new THREE.Group();
  root.add(spinOuter, spinInner);

  const redMat = new THREE.MeshBasicMaterial({
    color: 0xef4444,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const cyanMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  // 4 segmented outer reticle arcs alternating Red & Cyan
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2;
    const mat = i % 2 === 0 ? redMat : cyanMat;
    const seg = new THREE.Mesh(a.arcGeo, mat);
    seg.rotation.y = ang;
    spinOuter.add(seg);

    const chev = new THREE.Mesh(a.chevronGeo, mat);
    chev.position.set(Math.sin(ang) * 1.65, 0, Math.cos(ang) * 1.65);
    chev.rotation.y = ang + Math.PI;
    spinOuter.add(chev);
  }

  // Inner counter-spinning diamond lock ring
  const innerRing = new THREE.Mesh(a.innerRingGeo, cyanMat);
  spinInner.add(innerRing);

  // Thin vertical beacon ring so reticle is clearly visible from low chase-camera angle!
  const uprightHalo = new THREE.Mesh(a.uprightHaloGeo, redMat);
  uprightHalo.rotation.x = Math.PI / 2;
  spinOuter.add(uprightHalo);

  root.visible = false;
  root.userData = { spinOuter, spinInner, redMat, cyanMat };
  return root;
}

// ---------------------------------------------------------------------------
// Mirror-Chrome Festive Bauble Trap Meshes
// ---------------------------------------------------------------------------
const BAUBLE_PALETTE = [
  { name: 'ruby', color: 0xe11d48, emissive: 0x881337, ring: 0xf43f5e },
  { name: 'emerald', color: 0x10b981, emissive: 0x065f46, ring: 0x34d399 },
  { name: 'gold', color: 0xf59e0b, emissive: 0x92400e, ring: 0xfacc15 },
  { name: 'magenta', color: 0xd946ef, emissive: 0x86198f, ring: 0xe879f9 },
];

let _baubleAssets = null;
function getBaubleAssets() {
  if (_baubleAssets) return _baubleAssets;
  const sphereGeo = new THREE.SphereGeometry(0.86, 18, 14);
  const stripeGeo = new THREE.TorusGeometry(0.865, 0.095, 8, 22);
  const subStripeGeo = new THREE.TorusGeometry(0.75, 0.055, 6, 20);
  const crownBaseGeo = new THREE.CylinderGeometry(0.28, 0.34, 0.22, 8);
  const crownProngGeo = new THREE.ConeGeometry(0.07, 0.16, 5);
  const loopGeo = new THREE.TorusGeometry(0.16, 0.045, 6, 14);
  const warningRingGeo = new THREE.RingGeometry(1.05, 1.38, 28);
  warningRingGeo.rotateX(-Math.PI / 2);
  const warningInnerGeo = new THREE.RingGeometry(0.58, 0.72, 24);
  warningInnerGeo.rotateX(-Math.PI / 2);

  // Pre-merge both gold stripes + crown cap + 6 prongs + loop into ONE draw call!
  const goldParts = [];
  const stripePart = stripeGeo.clone();
  stripePart.rotateX(Math.PI / 2);
  stripePart.translate(0, 0.88, 0);
  goldParts.push(stripePart);

  const upperPart = subStripeGeo.clone();
  upperPart.rotateX(Math.PI / 2);
  upperPart.translate(0, 1.3, 0);
  goldParts.push(upperPart);

  const capPart = crownBaseGeo.clone();
  capPart.translate(0, 1.76, 0);
  goldParts.push(capPart);

  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const p = crownProngGeo.clone();
    p.translate(Math.cos(ang) * 0.26, 1.90, Math.sin(ang) * 0.26);
    goldParts.push(p);
  }

  const loopPart = loopGeo.clone();
  loopPart.translate(0, 2.02, 0);
  goldParts.push(loopPart);

  const mergedGoldCrownGeo = mergeSafeGeos(goldParts);
  goldParts.forEach((p) => p.dispose());
  [stripeGeo, subStripeGeo, crownBaseGeo, crownProngGeo, loopGeo].forEach((g) => g.dispose());

  const goldCrownMat = new THREE.MeshStandardMaterial({
    color: 0xfde047,
    emissive: 0xd97706,
    emissiveIntensity: 0.45,
    metalness: 0.88,
    roughness: 0.14,
  });

  const chromeMaterials = BAUBLE_PALETTE.map(
    (p) =>
      new THREE.MeshStandardMaterial({
        color: p.color,
        emissive: p.emissive,
        emissiveIntensity: 0.42,
        metalness: 0.82,
        roughness: 0.12,
      })
  );

  _baubleAssets = {
    sphereGeo,
    mergedGoldCrownGeo,
    warningRingGeo,
    warningInnerGeo,
    goldCrownMat,
    chromeMaterials,
  };
  return _baubleAssets;
}

/** Hazards from here up are sprout clouds rather than baubles; the number travels online. */
const SPROUT_CLOUD = 100;
const isCloud = (colorIdx) => colorIdx >= SPROUT_CLOUD;

let _cloudAssets = null;
function makeSproutCloudMesh() {
  if (!_cloudAssets) {
    const puffs = [[0, 0.95, 0, 0.95], [0.85, 0.75, 0.2, 0.68], [-0.85, 0.8, -0.1, 0.7], [0.3, 0.7, 0.85, 0.62], [-0.35, 0.75, -0.8, 0.66], [0.2, 1.65, 0.1, 0.55]].map(([x, y, z, r]) =>
      new THREE.IcosahedronGeometry(r, 1).translate(x, y, z)
    );
    const eyes = [-0.34, 0.34].map((x) => new THREE.SphereGeometry(0.17, 7, 6).translate(x, 1.12, 0.95));
    eyes.push(new THREE.TorusGeometry(0.26, 0.07, 5, 10, Math.PI).rotateX(Math.PI).translate(0, 0.72, 0.98));
    _cloudAssets = {
      puff: mergeSafeGeos(puffs),
      face: mergeSafeGeos(eyes),
      puffMat: new THREE.MeshLambertMaterial({ color: 0x9bdc3a, emissive: 0x3f7a10, emissiveIntensity: 0.5, transparent: true, opacity: 0.8, depthWrite: false }),
      faceMat: new THREE.MeshBasicMaterial({ color: 0x1a3a08 }),
    };
  }
  const a = _cloudAssets;
  const g = new THREE.Group();
  g.add(new THREE.Mesh(a.puff, a.puffMat), new THREE.Mesh(a.face, a.faceMat));
  return g;
}

function makeBaubleMesh(colorIdx = 0) {
  if (isCloud(colorIdx)) return makeSproutCloudMesh();
  const a = getBaubleAssets();
  const idx = ((colorIdx % BAUBLE_PALETTE.length) + BAUBLE_PALETTE.length) % BAUBLE_PALETTE.length;
  const g = new THREE.Group();

  const sphere = new THREE.Mesh(a.sphereGeo, a.chromeMaterials[idx]);
  sphere.position.y = 0.88;
  g.add(sphere);

  const goldCrown = new THREE.Mesh(a.mergedGoldCrownGeo, a.goldCrownMat);
  g.add(goldCrown);
  return g;
}

function makeBaubleWarningRing(colorIdx = 0) {
  const a = getBaubleAssets();
  const pal = BAUBLE_PALETTE[((colorIdx % BAUBLE_PALETTE.length) + BAUBLE_PALETTE.length) % BAUBLE_PALETTE.length];
  const g = new THREE.Group();

  const outerMat = new THREE.MeshBasicMaterial({
    color: pal.ring,
    transparent: true,
    opacity: 0.52,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const innerMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.45,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });

  const outer = new THREE.Mesh(a.warningRingGeo, outerMat);
  const inner = new THREE.Mesh(a.warningInnerGeo, innerMat);
  g.add(outer, inner);
  return { group: g, outerMat, innerMat };
}

// ---------------------------------------------------------------------------
// Winged Sleigh Bell Blue Shell + Pulsing Danger Target Ring
// ---------------------------------------------------------------------------
let _blueShellAssets = null;
function getBlueShellAssets() {
  if (_blueShellAssets) return _blueShellAssets;

  const blueShellMat = new THREE.MeshStandardMaterial({
    color: 0x1d4ed8,
    emissive: 0x2563eb,
    emissiveIntensity: 0.65,
    metalness: 0.62,
    roughness: 0.15,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xd97706,
    emissiveIntensity: 0.48,
    metalness: 0.86,
    roughness: 0.16,
  });
  const wingMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xbae6fd,
    emissiveIntensity: 0.45,
    roughness: 0.25,
  });
  const haloMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const domeGeo = new THREE.SphereGeometry(0.95, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.62);
  domeGeo.translate(0, -0.05, 0);

  const bellRim = new THREE.TorusGeometry(0.94, 0.15, 8, 20);
  bellRim.rotateX(Math.PI / 2);
  bellRim.translate(0, -0.14, 0);
  const belly = new THREE.CylinderGeometry(0.82, 0.65, 0.32, 14);
  belly.translate(0, -0.26, 0);
  const topSpike = new THREE.ConeGeometry(0.24, 0.62, 8);
  topSpike.translate(0, 1.12, 0);
  const mergedGoldPartsGeo = mergeSafeGeos([bellRim, belly, topSpike]);
  bellRim.dispose();
  belly.dispose();
  topSpike.dispose();

  const baseSpike = new THREE.ConeGeometry(0.16, 0.45, 6);
  const spikeParts = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const sp = baseSpike.clone();
    sp.rotateZ(-Math.cos(a) * 0.85);
    sp.rotateX(Math.sin(a) * 0.85);
    sp.translate(Math.cos(a) * 0.72, 0.42, Math.sin(a) * 0.72);
    spikeParts.push(sp);
  }
  const mergedSpikesGeo = mergeSafeGeos(spikeParts);
  spikeParts.forEach((g) => g.dispose());
  baseSpike.dispose();

  const buildWingGeo = (side) => {
    const primary = new THREE.BoxGeometry(1.15, 0.12, 0.56);
    primary.rotateZ(side * 0.22);
    primary.rotateY(-side * 0.18);
    primary.translate(side * 0.58, 0.12, 0.06);
    const tip = new THREE.ConeGeometry(0.32, 0.75, 6);
    tip.rotateZ(-side * (Math.PI / 2 - 0.2));
    tip.translate(side * 1.25, 0.28, 0.16);
    const trim = new THREE.BoxGeometry(0.95, 0.14, 0.12);
    trim.rotateZ(side * 0.22);
    trim.translate(side * 0.5, 0.12, -0.18);
    const merged = mergeSafeGeos([primary, tip, trim]);
    primary.dispose();
    tip.dispose();
    trim.dispose();
    return merged;
  };

  const haloGeo = new THREE.TorusGeometry(1.22, 0.09, 6, 22);
  haloGeo.rotateX(Math.PI / 2);
  haloGeo.translate(0, -0.35, 0);

  _blueShellAssets = {
    blueShellMat,
    goldMat,
    wingMat,
    haloMat,
    domeGeo,
    mergedGoldPartsGeo,
    mergedSpikesGeo,
    leftWingGeo: buildWingGeo(-1),
    rightWingGeo: buildWingGeo(1),
    haloGeo,
  };
  return _blueShellAssets;
}

function makeBlueShellMesh() {
  const a = getBlueShellAssets();
  const root = new THREE.Group();
  const spinBody = new THREE.Group();
  root.add(spinBody);

  spinBody.add(
    new THREE.Mesh(a.domeGeo, a.blueShellMat),
    new THREE.Mesh(a.mergedGoldPartsGeo, a.goldMat),
    new THREE.Mesh(a.mergedSpikesGeo, a.wingMat)
  );

  const leftWing = new THREE.Group();
  leftWing.position.set(-0.88, 0.38, 0.05);
  leftWing.add(new THREE.Mesh(a.leftWingGeo, a.wingMat));

  const rightWing = new THREE.Group();
  rightWing.position.set(0.88, 0.38, 0.05);
  rightWing.add(new THREE.Mesh(a.rightWingGeo, a.wingMat));

  const halo = new THREE.Mesh(a.haloGeo, a.haloMat);
  root.add(leftWing, rightWing, halo);

  return { mesh: root, spinBody, leftWing, rightWing, halo };
}

let _dangerRingGeos = null;
function getDangerRingGeos() {
  if (_dangerRingGeos) return _dangerRingGeos;
  const outerRingGeo = new THREE.RingGeometry(2.6, 3.25, 36);
  outerRingGeo.rotateX(-Math.PI / 2);
  const innerRingGeo = new THREE.RingGeometry(1.45, 1.92, 32);
  innerRingGeo.rotateX(-Math.PI / 2);
  const centerFillGeo = new THREE.CircleGeometry(1.45, 24);
  centerFillGeo.rotateX(-Math.PI / 2);
  const tickGeo = new THREE.PlaneGeometry(0.32, 1.15);
  tickGeo.rotateX(-Math.PI / 2);
  _dangerRingGeos = { outerRingGeo, innerRingGeo, centerFillGeo, tickGeo };
  return _dangerRingGeos;
}

function makeBlueShellDangerRing() {
  const g = getDangerRingGeos();
  const root = new THREE.Group();
  const spinOuter = new THREE.Group();
  const spinInner = new THREE.Group();
  root.add(spinOuter, spinInner);

  const redMat = new THREE.MeshBasicMaterial({
    color: 0xef4444,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
  });
  const blueMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.88,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
  });
  const fillMat = new THREE.MeshBasicMaterial({
    color: 0xdc2626,
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });

  const outerRing = new THREE.Mesh(g.outerRingGeo, redMat);
  spinOuter.add(outerRing);

  const innerRing = new THREE.Mesh(g.innerRingGeo, blueMat);
  spinInner.add(innerRing);

  const centerFill = new THREE.Mesh(g.centerFillGeo, fillMat);
  root.add(centerFill);

  // 4 targeting crosshair ticks rotating around the bullseye
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const tick = new THREE.Mesh(g.tickGeo, i % 2 === 0 ? blueMat : redMat);
    tick.position.set(Math.sin(a) * 2.25, 0.02, Math.cos(a) * 2.25);
    tick.rotation.y = a;
    spinInner.add(tick);
  }

  root.visible = false;
  return { group: root, spinOuter, spinInner, redMat, blueMat, fillMat };
}

function makeShockwaveDome(worldPos, upVec) {
  const geos = getVfxGeos();
  const g = new THREE.Group();
  g.position.copy(worldPos);
  if (upVec) {
    g.quaternion.setFromUnitVectors(_upAxis, upVec);
  }

  const outerMat = new THREE.MeshBasicMaterial({
    color: 0x2563eb,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const midMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.82,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const innerMat = new THREE.MeshBasicMaterial({
    color: 0xfef9c3,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.95,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const goldRingMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const pillarOuterMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.76,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const pillarCoreMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  // Multi-layered 3D icy explosion domes
  const outerDome = new THREE.Mesh(geos.domeOuter, outerMat);
  const midDome = new THREE.Mesh(geos.domeMid, midMat);
  const innerDome = new THREE.Mesh(geos.domeCore, innerMat);

  // Ground double shockwave rings
  const ring = new THREE.Mesh(geos.ringOuter, ringMat);
  ring.position.y = 0.12;
  const goldRing = new THREE.Mesh(geos.ringInner, goldRingMat);
  goldRing.position.y = 0.16;

  // Towering vertical blue-gold frost pillar + ascending frost halo rings
  const pillarGroup = new THREE.Group();
  const pillarOuter = new THREE.Mesh(geos.pillarOuter, pillarOuterMat);
  const pillarCore = new THREE.Mesh(geos.pillarCore, pillarCoreMat);
  const halo1 = new THREE.Mesh(geos.pillarRing, ringMat);
  halo1.position.y = 0.75;
  const halo2 = new THREE.Mesh(geos.pillarRing, goldRingMat);
  halo2.position.y = 1.65;
  halo2.scale.setScalar(0.8);
  pillarGroup.add(pillarOuter, pillarCore, halo1, halo2);

  g.add(outerDome, midDome, innerDome, ring, goldRing, pillarGroup);
  return {
    group: g,
    pillarGroup,
    halo1,
    halo2,
    outerMat,
    midMat,
    innerMat,
    ringMat,
    goldRingMat,
    pillarOuterMat,
    pillarCoreMat,
  };
}

// ---------------------------------------------------------------------------
// Item Manager
// ---------------------------------------------------------------------------
export function createItemManager(track, scene) {
  const group = new THREE.Group();
  scene.add(group);

  let nextEntityId = 1;
  let nextBaubleColor = 0;
  let lastRacerCount = 8;
  let lastRacers = [];
  let lastRaceTime = 0;
  let lastHasActiveBlueShell = false;

  const boxes = [];
  const coins = [];        // Track-spawned spinning gold star-coins
  const droppedCoins = []; // Temporary coins dropped when a racer gets hit
  const projectiles = [];  // Homing Snowballs
  const hazards = [];      // Bauble Traps
  const blueShells = [];   // Winged Sleigh Bell Shells
  const bursts = [];       // Shatter / crystal / confetti / sparkle particle bursts
  const shockwaves = [];   // Expanding icy-blue Blue Shell explosion domes + frost pillars
  const vfxRings = [];     // Expanding 3D shockwave & starburst rings (box, cocoa, snowball, bauble, star)
  const motes = [];        // Lightweight floating steam / ice-ribbon / star-rainbow / comet trail particles

  // 1. Spawn MK8 Prismatic Crystal Gift Boxes (incl. Golden Double-Prism Boxes) + Road Light Pool Decals
  (track.itemBoxSpawns || []).forEach((sp, idx) => {
    const isDouble = Boolean(sp.isDouble);
    const mesh = makeGiftBoxMesh(idx, isDouble);
    const s = sampleTrack(track, sp.t, _sample);
    mesh.position.copy(s.pos).addScaledVector(s.right, sp.lat).addScaledVector(s.up, isDouble ? 1.72 : 1.5);
    group.add(mesh);

    const pool = makeGiftBoxLightPool();
    pool.mesh.position.copy(s.pos).addScaledVector(s.right, sp.lat).addScaledVector(s.up, 0.07);
    pool.mesh.quaternion.setFromUnitVectors(_upAxis, s.up);
    if (isDouble) pool.mesh.scale.setScalar(1.28);
    group.add(pool.mesh);

    boxes.push({
      id: idx,
      t: sp.t,
      lat: sp.lat,
      isDouble,
      active: true,
      respawnTimer: 0,
      respawnAnim: 1.0,
      basePos: mesh.position.clone(),
      roadPos: pool.mesh.position.clone(),
      up: s.up.clone(),
      mesh,
      decal: pool.mesh,
      decalMat: pool.mat,
    });
  });

  // 2. Spawn Spinning Gold Star-Coins from track.coinSpawns
  (track.coinSpawns || []).forEach((sp, idx) => {
    const mesh = makeStarCoinMesh();
    const s = sampleTrack(track, sp.t, _sample);
    mesh.position.copy(s.pos).addScaledVector(s.right, sp.lat).addScaledVector(s.up, 1.05);
    group.add(mesh);

    coins.push({
      id: idx,
      t: sp.t,
      lat: sp.lat,
      active: true,
      respawnTimer: 0,
      basePos: mesh.position.clone(),
      up: s.up.clone(),
      mesh,
    });
  });

  // -------------------------------------------------------------------------
  // Unified Procedural 3D VFX Spawners (Shared Geometries, Clean Disposal)
  // -------------------------------------------------------------------------
  function spawnShockwaveRing(worldPos, upVec, opts = {}) {
    const geos = getVfxGeos();
    const g = new THREE.Group();
    g.position.copy(worldPos);
    if (upVec) {
      g.quaternion.setFromUnitVectors(_upAxis, upVec);
    }

    const outerMat = new THREE.MeshBasicMaterial({
      color: opts.color ?? 0xfacc15,
      transparent: true,
      opacity: opts.opacity ?? 0.92,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const innerMat = new THREE.MeshBasicMaterial({
      color: opts.innerColor ?? 0xfef9c3,
      transparent: true,
      opacity: (opts.opacity ?? 0.92) * 0.85,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const outerGeo = opts.starburst ? geos.starBurstGeo : geos.ringOuter;
    const outerMesh = new THREE.Mesh(outerGeo, outerMat);
    const innerMesh = new THREE.Mesh(geos.ringInner, innerMat);
    innerMesh.position.y = 0.04;
    g.add(outerMesh, innerMesh);

    const startScale = opts.startScale ?? 0.6;
    g.scale.setScalar(startScale);
    group.add(g);

    vfxRings.push({
      group: g,
      mats: [outerMat, innerMat],
      life: opts.duration ?? 0.45,
      maxLife: opts.duration ?? 0.45,
      startScale,
      endScale: opts.endScale ?? 4.8,
      baseOpacity: opts.opacity ?? 0.92,
      spinSpeed: opts.spinSpeed ?? 2.2,
      riseSpeed: opts.riseSpeed ?? 0.5,
      up: upVec ? upVec.clone() : _upAxis.clone(),
    });
  }

  function spawnBurst(worldPos, colorHex, count = 10, opts = {}) {
    const geos = getVfxGeos();
    const palette = Array.isArray(opts.palette) && opts.palette.length > 0 ? opts.palette : [colorHex];
    const shape = opts.shape || 'octa';
    const geoA =
      shape === 'confetti'
        ? geos.shardConfetti
        : shape === 'ice'
          ? geos.iceCrystal
          : shape === 'sparkle'
            ? geos.sparkleOcta
            : geos.shardOcta;

    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 1,
      blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      depthWrite: !opts.additive,
    });

    const instMesh = new THREE.InstancedMesh(geoA, mat, count);
    instMesh.frustumCulled = false;

    const minSpeed = opts.minSpeed ?? 6;
    const maxSpeed = opts.maxSpeed ?? 13;
    const minVy = opts.minVy ?? 4;
    const maxVy = opts.maxVy ?? 11;
    const gravity = opts.gravity ?? 19;
    const duration = opts.duration ?? 0.58;
    const scaleMin = opts.scaleMin ?? 0.75;
    const scaleMax = opts.scaleMax ?? 1.25;
    const drag = opts.drag ?? 0;

    const parts = [];
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const spd = minSpeed + Math.random() * (maxSpeed - minSpeed);
      const sc = scaleMin + Math.random() * (scaleMax - scaleMin);
      const rx0 = Math.random() * 6;
      const ry0 = Math.random() * 6;
      const rz0 = Math.random() * 6;
      parts.push({
        x: worldPos.x,
        y: worldPos.y,
        z: worldPos.z,
        vx: Math.cos(a) * spd,
        vy: minVy + Math.random() * (maxVy - minVy),
        vz: Math.sin(a) * spd,
        rx: rx0,
        ry: ry0,
        rz: rz0,
        rvx: (Math.random() - 0.5) * 16,
        rvy: (Math.random() - 0.5) * 16,
        rvz: (Math.random() - 0.5) * 14,
        baseScale: sc,
      });
      _burstDummy.position.copy(worldPos);
      _burstDummy.rotation.set(rx0, ry0, rz0);
      _burstDummy.scale.setScalar(sc);
      _burstDummy.updateMatrix();
      instMesh.setMatrixAt(i, _burstDummy.matrix);
      _burstColor.set(palette[i % palette.length]);
      instMesh.setColorAt(i, _burstColor);
    }
    instMesh.instanceMatrix.needsUpdate = true;
    if (instMesh.instanceColor) instMesh.instanceColor.needsUpdate = true;

    group.add(instMesh);
    bursts.push({
      instMesh,
      mat,
      parts,
      gravity,
      drag,
      life: duration,
      maxLife: duration,
    });
  }

  function spawnMote(worldPos, velVec, colorHex, opts = {}) {
    // Cap concurrent trail motes for silky 60fps even with 8 karts + shells + stars!
    if (motes.length >= 160) {
      const oldest = motes.shift();
      group.remove(oldest.mesh);
      oldest.mat.dispose();
    }

    const geos = getVfxGeos();
    const kind = opts.kind || 'sparkle';
    const geo =
      kind === 'steam'
        ? geos.steamSphere
        : kind === 'ribbon'
          ? geos.ribbonBlade
          : geos.sparkleOcta;

    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: opts.opacity ?? 0.9,
      blending: opts.additive !== false ? THREE.AdditiveBlending : THREE.NormalBlending,
      depthWrite: false,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(worldPos);
    const startScale = opts.startScale ?? 0.8;
    mesh.scale.setScalar(startScale);
    if (opts.quat) {
      mesh.quaternion.copy(opts.quat);
    } else {
      mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    }
    group.add(mesh);

    motes.push({
      mesh,
      mat,
      vx: velVec.x,
      vy: velVec.y,
      vz: velVec.z,
      gravity: opts.gravity ?? 0,
      drag: opts.drag ?? 1.5,
      spin: opts.spin ?? 6.5,
      startScale,
      endScale: opts.endScale ?? 0.08,
      baseOpacity: opts.opacity ?? 0.9,
      life: opts.life ?? 0.42,
      maxLife: opts.life ?? 0.42,
    });
  }

  function spawnBoxShatterVFX(worldPos, upVec) {
    // 16 glittering spinning prismatic crystal & metallic gold shards flying outward with gravity
    spawnBurst(worldPos, 0xfacc15, 16, {
      shape: 'crystal',
      palette: [0xfacc15, 0x38bdf8, 0xf43f5e, 0xe879f9, 0x4ade80, 0xffffff],
      minSpeed: 7.5,
      maxSpeed: 16.5,
      minVy: 5.5,
      maxVy: 13.0,
      gravity: 22,
      duration: 0.72,
      scaleMin: 0.85,
      scaleMax: 1.45,
    });

    // Expanding golden shockwave ring
    spawnShockwaveRing(worldPos, upVec, {
      color: 0xfacc15,
      innerColor: 0xffffff,
      startScale: 0.7,
      endScale: 4.9,
      duration: 0.44,
      spinSpeed: 3.5,
      riseSpeed: 0.8,
    });

    // Upward glittering rainbow/gold sparkles
    spawnBurst(worldPos, 0xfef9c3, 10, {
      shape: 'sparkle',
      palette: [0xffffff, 0xfef08a, 0x7dd3fc, 0xf5d0fe],
      additive: true,
      minSpeed: 1.8,
      maxSpeed: 5.5,
      minVy: 6.5,
      maxVy: 12.5,
      gravity: 4.5,
      drag: 1.4,
      duration: 0.65,
      scaleMin: 0.65,
      scaleMax: 1.25,
    });
  }

  function spawnCocoaBoostVFX(racer) {
    const s = sampleTrack(track, racer.t, _sample);
    const pos = _tempPos.copy(s.pos).addScaledVector(s.right, racer.lat).addScaledVector(s.up, 0.55 + (racer.airY || 0));

    // 3D Expanding Warm-Amber/Gold Boost Shockwave Ring around kart!
    spawnShockwaveRing(pos, s.up, {
      color: 0xf59e0b,
      innerColor: 0xfef08a,
      startScale: 1.0,
      endScale: 5.8,
      duration: 0.46,
      opacity: 0.94,
      spinSpeed: 4.2,
      riseSpeed: 0.6,
    });

    // Rising creamy cocoa steam puff burst!
    const steamPalette = [0xfff7ed, 0xfde68a, 0xfed7aa, 0xfb923c];
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2 + Math.random() * 0.35;
      const rad = 0.7 + Math.random() * 0.95;
      const spawnP = _tempPos2
        .copy(pos)
        .addScaledVector(s.right, Math.cos(ang) * rad)
        .addScaledVector(s.tangent, Math.sin(ang) * rad - 0.5)
        .addScaledVector(s.up, 0.25 + Math.random() * 0.5);

      const vel = _tempVel.set(
        Math.cos(ang) * (1.8 + Math.random() * 2.2) - s.tangent.x * 3.5,
        3.6 + Math.random() * 3.8,
        Math.sin(ang) * (1.8 + Math.random() * 2.2) - s.tangent.z * 3.5
      );
      spawnMote(spawnP, vel, steamPalette[i % steamPalette.length], {
        kind: 'steam',
        additive: false,
        opacity: 0.72,
        startScale: 0.45 + Math.random() * 0.25,
        endScale: 1.35 + Math.random() * 0.4,
        life: 0.52 + Math.random() * 0.18,
        drag: 2.2,
        gravity: -1.8, // gentle buoyant rise
        spin: 2.5,
      });
    }

    // Crisp warm golden sparks
    spawnBurst(pos, 0xfb923c, 10, {
      shape: 'sparkle',
      palette: [0xfef08a, 0xfb923c, 0xffffff],
      additive: true,
      minSpeed: 4.5,
      maxSpeed: 10.0,
      minVy: 2.5,
      maxVy: 7.5,
      gravity: 9.0,
      duration: 0.48,
    });
  }

  function spawnStarActivateVFX(racer) {
    const s = sampleTrack(track, racer.t, _sample);
    const pos = _tempPos.copy(s.pos).addScaledVector(s.right, racer.lat).addScaledVector(s.up, 0.85 + (racer.airY || 0));

    // Golden starburst ring + outer rainbow halo ring!
    spawnShockwaveRing(pos, s.up, {
      starburst: true,
      color: 0xfacc15,
      innerColor: 0xffffff,
      startScale: 0.9,
      endScale: 6.4,
      duration: 0.56,
      opacity: 0.96,
      spinSpeed: 5.5,
      riseSpeed: 1.1,
    });
    spawnShockwaveRing(pos, s.up, {
      color: 0xfef08a,
      innerColor: 0x38bdf8,
      startScale: 1.1,
      endScale: 7.0,
      duration: 0.5,
      opacity: 0.82,
      spinSpeed: -3.5,
      riseSpeed: 0.5,
    });

    // Radiant golden & rainbow sparkles bursting around the kart
    spawnBurst(pos, 0xfacc15, 18, {
      shape: 'sparkle',
      palette: [0xfacc15, 0xffffff, 0xf43f5e, 0x38bdf8, 0x4ade80, 0xe879f9],
      additive: true,
      minSpeed: 5.5,
      maxSpeed: 14.5,
      minVy: 4.5,
      maxVy: 11.5,
      gravity: 8.5,
      drag: 1.0,
      duration: 0.68,
      scaleMin: 0.9,
      scaleMax: 1.65,
    });
  }

  function spawnSnowballHitVFX(worldPos, upVec, isShieldBlock = false) {
    if (isShieldBlock) {
      spawnShockwaveRing(worldPos, upVec, {
        color: 0xfef08a,
        innerColor: 0x38bdf8,
        startScale: 0.6,
        endScale: 4.8,
        duration: 0.42,
        spinSpeed: 5.0,
      });
      spawnBurst(worldPos, 0xfef08a, 18, {
        shape: 'ice',
        palette: [0xfef08a, 0x38bdf8, 0xffffff, 0xfacc15],
        minSpeed: 6.5,
        maxSpeed: 15.0,
        minVy: 4.0,
        maxVy: 11.0,
        gravity: 20,
        duration: 0.6,
      });
    } else {
      // Expanding 3D icy shockwave ring + 18 frost shards!
      spawnShockwaveRing(worldPos, upVec, {
        color: 0x38bdf8,
        innerColor: 0xe0f2fe,
        startScale: 0.7,
        endScale: 5.4,
        duration: 0.48,
        opacity: 0.95,
        spinSpeed: 3.6,
      });
      spawnBurst(worldPos, 0x38bdf8, 18, {
        shape: 'ice',
        palette: [0x38bdf8, 0xe0f2fe, 0x7dd3fc, 0xffffff, 0x0ea5e9],
        minSpeed: 7.0,
        maxSpeed: 15.5,
        minVy: 4.5,
        maxVy: 12.0,
        gravity: 21,
        duration: 0.68,
        scaleMin: 0.8,
        scaleMax: 1.45,
      });
    }
  }

  function spawnBaubleHitVFX(worldPos, upVec, colorIdx = 0) {
    if (isCloud(colorIdx)) {
      spawnShockwaveRing(worldPos, upVec, { color: 0xa3e635, innerColor: 0x4d7c0f, startScale: 0.6, endScale: 5.0, duration: 0.6, opacity: 0.8, spinSpeed: 1.5 });
      spawnBurst(worldPos, 0x9bdc3a, 14, { palette: [0x9bdc3a, 0x65a30d, 0xd9f99d], minSpeed: 2.5, maxSpeed: 7, minVy: 2, maxVy: 6, gravity: 3, drag: 2.2, duration: 0.95, scaleMin: 1.2, scaleMax: 2.6 });
      return;
    }
    const pal = BAUBLE_PALETTE[((colorIdx % BAUBLE_PALETTE.length) + BAUBLE_PALETTE.length) % BAUBLE_PALETTE.length];
    // Expanding festive shockwave ring
    spawnShockwaveRing(worldPos, upVec, {
      color: pal.ring,
      innerColor: 0xfacc15,
      startScale: 0.7,
      endScale: 5.2,
      duration: 0.46,
      opacity: 0.94,
      spinSpeed: 4.0,
    });
    // 18 shiny metallic glitter confetti shards!
    spawnBurst(worldPos, pal.color, 18, {
      shape: 'confetti',
      palette: [pal.color, 0xfacc15, 0xfef08a, 0xffffff, 0xe879f9, 0x34d399],
      minSpeed: 6.5,
      maxSpeed: 15.0,
      minVy: 5.5,
      maxVy: 12.5,
      gravity: 16,
      drag: 1.1,
      duration: 0.78,
      scaleMin: 0.85,
      scaleMax: 1.5,
    });
  }

  function spawnShockwave(worldPos, upVec) {
    const sw = makeShockwaveDome(worldPos, upVec);
    sw.group.scale.setScalar(0.65);
    group.add(sw.group);
    shockwaves.push({
      ...sw,
      life: 0.92,
      maxLife: 0.92,
    });

    // Huge ground shockwave ring across the track!
    spawnShockwaveRing(worldPos, upVec, {
      color: 0x38bdf8,
      innerColor: 0xfacc15,
      startScale: 1.2,
      endScale: 11.5,
      duration: 0.72,
      opacity: 0.96,
      spinSpeed: 4.5,
      riseSpeed: 0.35,
    });

    // 24 flying ice crystals blasting outward & skyward!
    spawnBurst(worldPos, 0x38bdf8, 24, {
      shape: 'ice',
      palette: [0x38bdf8, 0x2563eb, 0xe0f2fe, 0xfacc15, 0xffffff],
      minSpeed: 9.0,
      maxSpeed: 21.0,
      minVy: 8.0,
      maxVy: 19.0,
      gravity: 23,
      duration: 0.92,
      scaleMin: 1.0,
      scaleMax: 1.85,
    });
  }

  // -------------------------------------------------------------------------
  // Entity Spawners
  // -------------------------------------------------------------------------
  function spawnSnowball(owner, idOverride = null) {
    const mesh = makeSnowballMesh();
    const startT = wrapT(owner.t + 3.2 / track.totalLength);
    const s = sampleTrack(track, startT, _sample);
    mesh.position.copy(s.pos).addScaledVector(s.right, owner.lat).addScaledVector(s.up, 0.95);
    group.add(mesh);

    const reticle = makeLockOnReticleMesh();
    group.add(reticle);

    const proj = {
      id: idOverride || nextEntityId++,
      ownerId: owner.id,
      targetId: null,
      t: startT,
      lat: owner.lat,
      speed: 88,
      life: 3.0,
      trailAccum: 0,
      mesh,
      reticle,
    };
    projectiles.push(proj);
    return proj;
  }

  function spawnBauble(owner, idOverride = null, colorOverride = null, behind = 3.0) {
    const colorIdx = typeof colorOverride === 'number' ? colorOverride : nextBaubleColor++;
    const mesh = makeBaubleMesh(colorIdx);
    const startT = wrapT(owner.t - 0.65 / track.totalLength);
    const dropT = wrapT(owner.t - behind / track.totalLength);

    const sDrop = sampleTrack(track, dropT, _sample);
    mesh.position.copy(sDrop.pos).addScaledVector(sDrop.right, owner.lat).addScaledVector(sDrop.up, 0.8);
    group.add(mesh);

    const warn = makeBaubleWarningRing(colorIdx);
    warn.group.position.copy(sDrop.pos).addScaledVector(sDrop.right, owner.lat).addScaledVector(sDrop.up, 0.07);
    warn.group.quaternion.setFromUnitVectors(_upAxis, sDrop.up);
    warn.group.scale.setScalar(0.15);
    warn.group.visible = !isCloud(colorIdx);
    group.add(warn.group);

    const pal = BAUBLE_PALETTE[((colorIdx % BAUBLE_PALETTE.length) + BAUBLE_PALETTE.length) % BAUBLE_PALETTE.length];

    const hz = {
      id: idOverride || nextEntityId++,
      ownerId: owner.id,
      colorIdx,
      colorHex: pal.color,
      startT,
      t: dropT,
      lat: owner.lat,
      age: 0,
      life: 12.0,
      grace: 0.45,
      mesh,
      warning: warn,
    };
    hazards.push(hz);
    return hz;
  }

  function spawnBlueShell(owner, idOverride = null) {
    const visual = makeBlueShellMesh();
    const startT = wrapT(owner.t + 2.6 / track.totalLength);
    const s = sampleTrack(track, startT, _sample);
    visual.mesh.position.copy(s.pos).addScaledVector(s.right, owner.lat).addScaledVector(s.up, 4.2);
    group.add(visual.mesh);

    const dangerRing = makeBlueShellDangerRing();
    group.add(dangerRing.group);

    const bs = {
      id: idOverride || nextEntityId++,
      ownerId: owner.id,
      targetId: null,
      t: startT,
      lat: owner.lat,
      speed: 115,
      state: 'flying', // 'flying' | 'circling' | 'locked'
      circleTimer: 0.85,
      lockWaitTimer: 0,
      lockedT: null,
      lockedLat: 0,
      age: 0,
      life: 14.0,
      trailAccum: 0,
      prevFwdT: null,
      visual,
      mesh: visual.mesh,
      dangerRing,
    };
    blueShells.push(bs);
    return bs;
  }

  /**
   * Drop glowing temporary collectible coins near a hit racer!
   */
  function spawnDroppedCoins(racer, count = 3) {
    if (!racer || !count || count <= 0) return;
    const maxLat = Math.max(2, track.wallHalfWidth - 1.3);
    const n = Math.min(6, Math.max(1, Math.floor(count)));

    for (let i = 0; i < n; i++) {
      const spreadAngle = (i / n - 0.5) * Math.PI * 1.3 + (Math.random() - 0.5) * 0.35;
      const distLat = Math.sin(spreadAngle) * (2.2 + Math.random() * 1.4);
      const distAlong = (-1.6 - Math.cos(spreadAngle) * 2.2) / track.totalLength;
      const dropT = wrapT(racer.t + distAlong);
      const dropLat = THREE.MathUtils.clamp(racer.lat + distLat, -maxLat, maxLat);

      const mesh = makeStarCoinMesh();
      const s = sampleTrack(track, dropT, _sample);
      mesh.position.copy(s.pos).addScaledVector(s.right, dropLat).addScaledVector(s.up, 1.05);
      group.add(mesh);

      droppedCoins.push({
        id: nextEntityId++,
        ownerId: racer.id,
        t: dropT,
        lat: dropLat,
        life: 10.0,
        age: 0,
        basePos: s.pos.clone().addScaledVector(s.right, dropLat),
        up: s.up.clone(),
        mesh,
      });
    }
  }

  function findLeaderTarget(racers) {
    if (!racers || racers.length === 0) return null;
    let best = null;
    for (let i = 0; i < racers.length; i++) {
      const r = racers[i];
      if (!best) {
        best = r;
        continue;
      }
      if (best.finished && !r.finished) {
        best = r;
      } else if (best.finished === r.finished && r.rank < best.rank) {
        best = r;
      }
    }
    return best;
  }

  /**
   * MK8 Early Roulette Stop!
   * After a brief 0.35s minimum spin (rouletteTimer < 0.85), tapping Item immediately locks in
   * the position-weighted item, awards 3 charges for Triple Cocoa, and emits 'item_award'.
   */
  /**
   * Section 11: Early reveal after 0.35s reveals the ALREADY-ROLLED item without rerolling or discharging!
   */
  function stopRouletteEarly(racer, events) {
    if (!racer || !(racer.rouletteTimer > 0 && racer.rouletteTimer < ROULETTE_DURATION - 0.35)) {
      return null;
    }

    racer.item = racer._pendingItem || rollPositionWeightedItem(racer.rank || 1, lastRacerCount, false, 0, racer.rank || 1);
    racer._pendingItem = null;
    racer._doubleLuck = false;
    racer.itemCharges = racer.item === 'triple_cocoa' ? 3 : 1;
    racer.rouletteTimer = 0;
    racer.rouletteDisplay = racer.item;
    racer.trailedItem = racer.item === 'bauble' || racer.item === 'snowball' ? racer.item : null;

    if (Array.isArray(events)) {
      events.push({ type: 'item_award', racer, item: racer.item });
    }
    return racer.item;
  }

  /**
   * Use the racer's currently held item. Returns item id used or null.
   */
  function useItem(racer, events) {
    if (!racer.item || racer.rouletteTimer > 0 || racer.spinTimer > 0) return null;
    if ((racer.sleighTimer || 0) > 0 || racer.falling || (racer.respawnTimer || 0) > 0 || racer.cannon) return null;
    const itemId = racer.item;
    racer.trailedItem = null;

    if (itemId === 'triple_cocoa') {
      if ((racer.cocoaUseCooldown || 0) > 0) return null;
      const currentCharges = racer.itemCharges > 0 ? racer.itemCharges : 3;
      racer.itemCharges = Math.max(0, currentCharges - 1);
      racer.cocoaUseCooldown = 0.5;
      if (racer.itemCharges <= 0) {
        racer.item = null;
      }
      applyBoost(racer, 1.1, 18.0, 2, true);
      spawnCocoaBoostVFX(racer);
      if (events) {
        events.push({ type: 'item_use', item: 'triple_cocoa', racer, chargesLeft: racer.itemCharges });
      }
      return itemId;
    }

    racer.item = null;
    racer.itemCharges = 0;

    if (itemId === 'cocoa') {
      applyBoost(racer, 1.35, 22.0, 2, true);
      spawnCocoaBoostVFX(racer);
      if (events) events.push({ type: 'item_use', item: 'cocoa', racer });
    } else if (itemId === 'star') {
      racer.starTimer = PHYSICS.STAR_DURATION;
      spawnStarActivateVFX(racer);
      if (events) events.push({ type: 'item_use', item: 'star', racer });
    } else if (itemId === 'snowball') {
      spawnSnowball(racer);
      if (events) events.push({ type: 'item_use', item: 'snowball', racer });
    } else if (itemId === 'bauble') {
      spawnBauble(racer);
      if (events) events.push({ type: 'item_use', item: 'bauble', racer });
    } else if (itemId === 'sprout') {
      applyBoost(racer, 1.7, 23.0, 3, true);
      // Two clouds: one straight out the back, one lingering a bit further down the road
      [3.2, 8.5].forEach((behind, i) => {
        const cloud = spawnBauble(racer, null, SPROUT_CLOUD, behind);
        cloud.life = 6.5 + i;
        cloud.grace = 1.2;
        if (i) cloud.lat = THREE.MathUtils.clamp(cloud.lat + (cloud.lat > 0 ? -2.2 : 2.2), -(track.roadHalfWidth || 7), track.roadHalfWidth || 7);
      });
      if (events) events.push({ type: 'item_use', item: 'sprout', racer });
    } else if (itemId === 'blueshell') {
      spawnBlueShell(racer);
      if (events) events.push({ type: 'item_use', item: 'blueshell', racer });
    } else if (itemId === 'sleigh') {
      startSleighRide(racer);
      spawnStarActivateVFX(racer);
      if (events) events.push({ type: 'item_use', item: 'sleigh', racer });
    } else if (itemId === 'blizzard') {
      group.userData.lastBlizzardTime = lastRaceTime;
      if (events) events.push({ type: 'item_use', item: 'blizzard', racer });
      lastRacers.forEach((other) => {
        if (other.id === racer.id || other.finished) return;
        if ((other.starTimer || 0) > 0 || (other.sleighTimer || 0) > 0) return;
        // Leaders stay small for longer, exactly when the pack needs to catch them
        const u = 1 - ((other.rank || 1) - 1) / Math.max(1, lastRacers.length - 1);
        other.shrinkTimer = PHYSICS.SHRINK_DURATION * (0.65 + 0.6 * u);
        other.item = null;
        other.itemCharges = 0;
        other.trailedItem = null;
        triggerSpinOut(other, events, 'blizzard', racer.id);
        spawnSnowballHitVFX(other.worldPos, _upAxis, false);
      });
    }

    return itemId;
  }

  function removeProjectileAt(idx) {
    const p = projectiles[idx];
    group.remove(p.mesh);
    if (p.reticle) {
      group.remove(p.reticle);
      p.reticle.userData.redMat.dispose();
      p.reticle.userData.cyanMat.dispose();
    }
    projectiles.splice(idx, 1);
  }

  function removeHazardAt(idx) {
    const hz = hazards[idx];
    group.remove(hz.mesh);
    if (hz.warning) {
      group.remove(hz.warning.group);
      hz.warning.outerMat.dispose();
      hz.warning.innerMat.dispose();
    }
    hazards.splice(idx, 1);
  }

  function removeBlueShellAt(idx) {
    const bs = blueShells[idx];
    group.remove(bs.mesh);
    if (bs.dangerRing) {
      group.remove(bs.dangerRing.group);
      bs.dangerRing.redMat.dispose();
      bs.dangerRing.blueMat.dispose();
      bs.dangerRing.fillMat.dispose();
    }
    blueShells.splice(idx, 1);
  }

  /**
   * Step Gift Boxes, Star-Coins, Roulettes, Snowballs, Baubles, Blue Shells & All 3D VFX.
   */
  function update(dt, time, racers, authoritative = true) {
    const events = [];

    if (racers && racers.length > 0) {
      lastRacerCount = racers.length;
      lastRacers = racers;
    }
    lastRaceTime = time;

    // Clear incoming warnings before evaluating active projectiles & blue shells
    for (let r = 0; r < racers.length; r++) {
      racers[r].incomingWarning = null;
    }

    // 1. Update MK8 Prismatic Crystal Gift Boxes, Road Light Pools & Pickups
    const pickupLenT = 2.4 / track.totalLength;
    for (let i = 0; i < boxes.length; i++) {
      const box = boxes[i];
      if (!box.active) {
        box.respawnTimer -= dt;
        if (box.respawnTimer <= 0) {
          box.active = true;
          box.respawnAnim = 0;
          box.mesh.visible = true;
          box.mesh.scale.setScalar(0.01);
          box.decal.visible = true;
          box.decal.scale.setScalar(0.05);
        }
        continue;
      }

      const ud = box.mesh.userData;
      // Smooth double-axis tumble spin on outer crystal + counter-rotating rainbow core!
      ud.spinPivot.rotation.y = time * 1.9 + i * 0.75;
      ud.spinPivot.rotation.x = Math.sin(time * 1.5 + i * 1.1) * 0.30;

      ud.coreGroup.rotation.y = -time * 3.8 - i * 0.9;
      ud.coreGroup.rotation.z = time * 2.4 + i * 0.5;
      const corePulse = 0.94 + Math.sin(time * 5.2 + i * 1.3) * 0.14;
      ud.coreGroup.scale.setScalar(corePulse);

      // Shifting iridescent festive jewel outer tint + full holographic rainbow inner core!
      const outerHue = (ud.baseHue + time * 0.09 + i * 0.07) % 1;
      ud.outerMat.color.setHSL(outerHue, 0.85, 0.64);
      ud.outerMat.emissive.setHSL((outerHue + 0.08) % 1, 0.92, 0.48);

      const coreHue = (time * 0.42 + i * 0.21) % 1;
      ud.coreMat.color.setHSL(coreHue, 0.98, 0.72);
      ud.coreMat.emissive.setHSL(coreHue, 1.0, 0.56);

      // Gentle vertical levitation bob
      const bob = Math.sin(time * 3.1 + i * 0.85) * 0.24;
      box.mesh.position.copy(box.basePos).addScaledVector(box.up, bob);

      // Elastic pop-in respawn bounce (overshoots 1.22 then settles smoothly to 1.0!)
      let decalScaleFactor = 1.0;
      if (box.respawnAnim < 1.0) {
        box.respawnAnim = Math.min(1.0, box.respawnAnim + dt * 2.35);
        const sc = evalElasticRespawnScale(box.respawnAnim);
        box.mesh.scale.setScalar(sc);
        decalScaleFactor = Math.min(1.0, box.respawnAnim * 1.75);
      } else if (box.mesh.scale.x !== 1) {
        box.mesh.scale.setScalar(1);
      }

      // Pulsing golden/rainbow road light pool decal underneath each active box
      const poolPulse = 0.92 + Math.sin(time * 3.6 + i * 0.9) * 0.13;
      box.decal.scale.setScalar(poolPulse * decalScaleFactor);
      box.decal.rotateY(dt * 0.9);
      box.decalMat.opacity = (0.48 + Math.sin(time * 3.6 + i * 0.9) * 0.18) * decalScaleFactor;
      box.decalMat.color.setHSL((0.12 + Math.sin(time * 1.4 + i) * 0.08 + 1) % 1, 0.65, 0.9);

      if (!authoritative) continue;

      for (let r = 0; r < racers.length; r++) {
        const racer = racers[r];
        if (racer.finished) continue;
        let dT = Math.abs(racer.t - box.t);
        if (dT > 0.5) dT = 1 - dT;
        if (dT < pickupLenT && Math.abs(racer.lat - box.lat) < 2.05) {
          const hasHeldOrSpin = Boolean(racer.item) || (racer.rouletteTimer || 0) > 0;
          // Section 11: A full slot passes through ordinary gift boxes WITHOUT removing them!
          if (hasHeldOrSpin && !box.isDouble) continue;

          const boxPos = box.mesh.position.clone();
          box.active = false;
          box.respawnTimer = 3.5;
          box.respawnAnim = 0;
          box.mesh.visible = false;
          box.decal.visible = false;

          spawnBoxShatterVFX(boxPos, box.up);

          if (box.isDouble) {
            racer.coins = Math.min(10, (racer.coins || 0) + 2);
            events.push({ type: 'coin', racer, coins: racer.coins });
          }

          let startedRoulette = false;
          if (!hasHeldOrSpin) {
            // Roll ONCE atomically at pickup! Early stop reveals this prize without rerolling.
            const trueRank = racer.rank || 1;
            const luckRank = box.isDouble ? Math.min(racers.length, trueRank + 1) : trueRank;
            const leader = racers.find((rc) => rc.rank === 1);
            const second = racers.find((rc) => rc.rank === 2);
            const leadGapSec = leader && second
              ? Math.max(0, (leader.totalProgress - second.totalProgress) * track.totalLength / 48.0)
              : 0;
            const gapToLeaderSec = leader
              ? Math.max(0, (leader.totalProgress - racer.totalProgress) * track.totalLength / 48.0)
              : 0;
            const bellInUse =
              blueShells.length > 0 ||
              racers.some((rc) => rc.item === 'blueshell' || rc._pendingItem === 'blueshell');
            const bellCooldownOk = (time - (group.userData.lastBellImpactTime ?? -999)) >= 25.0;
            const allowBell = !bellInUse && bellCooldownOk && time >= 20.0 && leadGapSec >= 1.5;

            const allowBlizzard =
              time >= 30.0 &&
              time - (group.userData.lastBlizzardTime ?? -999) >= 30.0 &&
              !racers.some((rc) => rc.item === 'blizzard' || rc._pendingItem === 'blizzard');

            racer._pendingItem = rollPositionWeightedItem(luckRank, racers.length, allowBell, gapToLeaderSec, trueRank, allowBlizzard);
            racer.rouletteTimer = ROULETTE_DURATION;
            racer.rouletteDisplay = ITEM_KEYS[Math.floor(Math.random() * ITEM_KEYS.length)];
            startedRoulette = true;
          }
          events.push({ type: 'item_pickup', racer, boxPos, startedRoulette, isDouble: Boolean(box.isDouble) });
          break;
        }
      }
    }

    // 2. Update Spinning Gold Star-Coins (track.coinSpawns)
    const coinLenT = 2.0 / track.totalLength;
    for (let i = 0; i < coins.length; i++) {
      const coin = coins[i];
      if (!coin.active) {
        coin.respawnTimer -= dt;
        if (coin.respawnTimer <= 0) {
          coin.active = true;
          coin.mesh.visible = true;
          coin.mesh.scale.setScalar(0.01);
        }
        continue;
      }

      coin.mesh.rotation.y = time * 3.2 + i * 0.55;
      const bob = Math.sin(time * 3.6 + i * 0.8) * 0.18;
      coin.mesh.position.copy(coin.basePos).addScaledVector(coin.up, bob);
      if (coin.mesh.scale.x < 1) {
        const sc = Math.min(1, coin.mesh.scale.x + dt * 5.0);
        coin.mesh.scale.setScalar(sc);
      }

      if (!authoritative) continue;

      for (let r = 0; r < racers.length; r++) {
        const racer = racers[r];
        let dT = Math.abs(racer.t - coin.t);
        if (dT > 0.5) dT = 1 - dT;
        if (dT < coinLenT && Math.abs(racer.lat - coin.lat) < 1.85) {
          coin.active = false;
          coin.respawnTimer = 8.0;
          coin.mesh.visible = false;
          racer.coins = Math.min(10, (racer.coins || 0) + 1);
          spawnBurst(coin.mesh.position, 0xfacc15, 8);
          events.push({ type: 'coin', racer, coins: racer.coins });
          break;
        }
      }
    }

    // 2b. Update Temporary Dropped Coins
    for (let i = droppedCoins.length - 1; i >= 0; i--) {
      const dc = droppedCoins[i];
      dc.life -= dt;
      dc.age += dt;

      let heightOff = 1.05 + Math.sin(time * 4.2 + dc.id) * 0.18;
      if (dc.age < 0.65) {
        const u = dc.age / 0.65;
        const hop1 =
          u < 0.65
            ? Math.sin((u / 0.65) * Math.PI) * 2.2
            : Math.sin(((u - 0.65) / 0.35) * Math.PI) * 0.75;
        heightOff = 0.8 + hop1;
      }
      dc.mesh.position.copy(dc.basePos).addScaledVector(dc.up, heightOff);
      dc.mesh.rotation.y = time * 4.6 + dc.id;
      dc.mesh.visible = dc.life > 2.0 || Math.floor(time * 12) % 2 === 0;

      let collected = false;
      if (authoritative && dc.age > 0.18) {
        for (let r = 0; r < racers.length; r++) {
          const racer = racers[r];
          if (racer.id === dc.ownerId && dc.age < 0.7) continue;
          let dT = Math.abs(racer.t - dc.t);
          if (dT > 0.5) dT = 1 - dT;
          if (dT < coinLenT && Math.abs(racer.lat - dc.lat) < 1.85) {
            racer.coins = Math.min(10, (racer.coins || 0) + 1);
            spawnBurst(dc.mesh.position, 0xfacc15, 8);
            events.push({ type: 'coin', racer, coins: racer.coins });
            collected = true;
            break;
          }
        }
      }

      if (collected || dc.life <= 0) {
        group.remove(dc.mesh);
        droppedCoins.splice(i, 1);
      }
    }

    // 3. Step Item Roulettes (Natural Deceleration), Trailed Shields & Star Rainbow Trails
    const hasActiveBlueShell =
      blueShells.length > 0 || racers.some((rc) => rc.item === 'blueshell');
    lastHasActiveBlueShell = hasActiveBlueShell;

    for (let r = 0; r < racers.length; r++) {
      const racer = racers[r];
      if (racer.rouletteTimer > 0) {
        const prevTick = evalRouletteTickIndex(racer.rouletteTimer);
        racer.rouletteTimer -= dt;
        const nextTick = evalRouletteTickIndex(racer.rouletteTimer);

        if (nextTick !== prevTick && racer.rouletteTimer > 0) {
          const prog = THREE.MathUtils.clamp(1 - racer.rouletteTimer / ROULETTE_DURATION, 0, 1);
          const idx = (nextTick + r) % ITEM_KEYS.length;
          racer.rouletteDisplay = ITEM_KEYS[idx];
          events.push({ type: 'roulette_tick', racer, progress: prog });
        }

        if (racer.rouletteTimer <= 0) {
          racer.rouletteTimer = 0;
          if (authoritative) {
            racer.item = racer._pendingItem || rollPositionWeightedItem(racer.rank || 1, racers.length, false, 0, racer.rank || 1);
            racer._pendingItem = null;
            racer._doubleLuck = false;
            racer.itemCharges = racer.item === 'triple_cocoa' ? 3 : 1;
          }
          racer.rouletteDisplay = racer.item;
          events.push({ type: 'item_award', racer, item: racer.item });
        }
      }

      // Automatic Trailed Shield Mechanic: holding bauble or snowball shields the rear bumper!
      if (racer.rouletteTimer <= 0 && (racer.item === 'bauble' || racer.item === 'snowball')) {
        racer.trailedItem = racer.item;
      } else {
        racer.trailedItem = null;
      }

      // Continuous Trailing Rainbow Sparkle Motes behind any kart with Star Power!
      if ((racer.starTimer || 0) > 0) {
        racer._starTrailAccum = (racer._starTrailAccum || 0) + dt;
        if (racer._starTrailAccum >= 0.036) {
          racer._starTrailAccum = 0;
          const s = sampleTrack(track, racer.t, _sample);
          for (let k = 0; k < 2; k++) {
            const sideOff = (Math.random() - 0.5) * 1.9;
            const spawnP = _tempPos
              .copy(s.pos)
              .addScaledVector(s.right, racer.lat + sideOff)
              .addScaledVector(s.tangent, -1.4 - Math.random() * 0.6)
              .addScaledVector(s.up, 0.5 + (racer.airY || 0) + Math.random() * 0.9);
            const hue = (time * 1.85 + r * 0.25 + k * 0.37) % 1;
            const hex = _tempColor.setHSL(hue, 1.0, 0.65).getHex();
            const vel = _tempVel.set(
              (Math.random() - 0.5) * 2.4 - s.tangent.x * 2.5,
              1.6 + Math.random() * 2.6,
              (Math.random() - 0.5) * 2.4 - s.tangent.z * 2.5
            );
            spawnMote(spawnP, vel, hex, {
              kind: 'sparkle',
              additive: true,
              opacity: 0.95,
              startScale: 0.9 + Math.random() * 0.65,
              endScale: 0.06,
              life: 0.52 + Math.random() * 0.2,
              drag: 1.8,
              spin: 11.0,
            });
          }
        }
      }
    }

    // 4. Step Homing Snowball Projectiles + Ice-Ribbon Trail + 3D Lock-On Reticle
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];
      p.life -= dt;
      p.t = wrapT(p.t + (p.speed * dt) / track.totalLength);

      // Homing lock onto nearest eligible rival ahead on same branch within 85u
      let bestTarget = null;
      let bestDist = 85.0 / track.totalLength;
      for (let r = 0; r < racers.length; r++) {
        const cand = racers[r];
        if (cand.id === p.ownerId && p.life > 4.1) continue;
        let dT = cand.t - p.t;
        if (dT < -0.5) dT += 1;
        if (dT > 0.002 && dT < bestDist) {
          bestDist = dT;
          bestTarget = cand;
        }
      }

      if (bestTarget) {
        p.targetId = bestTarget.id;
        if (!bestTarget.incomingWarning) {
          bestTarget.incomingWarning = 'snowball';
        }
        const diffLat = bestTarget.lat - p.lat;
        p.lat += THREE.MathUtils.clamp(diffLat, -14 * dt, 14 * dt);
      } else if (authoritative) {
        p.targetId = null;
      }
      p.lat = THREE.MathUtils.clamp(p.lat, -track.wallHalfWidth + 1.0, track.wallHalfWidth - 1.0);

      const s = sampleTrack(track, p.t, _sample);
      p.mesh.position.copy(s.pos).addScaledVector(s.right, p.lat).addScaledVector(s.up, 0.98);
      const ud = p.mesh.userData;
      if (ud.outerShell) {
        ud.outerShell.rotation.x -= dt * 11;
        ud.outerShell.rotation.y += dt * 6;
        ud.crystalCore.rotation.y -= dt * 14;
        ud.ring1.rotation.z += dt * 9;
        ud.ring2.rotation.x += dt * 11;
        ud.ring2.rotation.y -= dt * 7;
        ud.aura.scale.setScalar(0.95 + Math.sin(time * 18 + p.id) * 0.12);
      } else {
        p.mesh.rotation.x -= dt * 10;
        p.mesh.rotation.y += dt * 5;
      }

      // Glowing Ice-Ribbon Particle Trail streaming behind snowball!
      p.trailAccum = (p.trailAccum || 0) + dt;
      if (p.trailAccum >= 0.024) {
        p.trailAccum = 0;
        _negTan.copy(s.tangent).negate();
        _basisMat.makeBasis(s.right, s.up, _negTan);
        const trailQuat = _tempQuat.setFromRotationMatrix(_basisMat);
        const trailP = _tempPos
          .copy(p.mesh.position)
          .addScaledVector(s.right, (Math.random() - 0.5) * 0.45)
          .addScaledVector(s.up, (Math.random() - 0.5) * 0.35);
        const vel = _tempVel.set(
          -s.tangent.x * 6 + (Math.random() - 0.5) * 2.0,
          0.6 + Math.random() * 1.4,
          -s.tangent.z * 6 + (Math.random() - 0.5) * 2.0
        );
        spawnMote(trailP, vel, Math.random() < 0.55 ? 0x38bdf8 : 0xe0f2fe, {
          kind: 'ribbon',
          quat: trailQuat,
          additive: true,
          opacity: 0.88,
          startScale: 0.95,
          endScale: 0.08,
          life: 0.34,
          drag: 2.0,
          spin: 0,
        });
      }

      // 3D Pulsing Red/Cyan Lock-On Reticle Ring hovering directly over locked kart!
      const lockedRacer = bestTarget || (p.targetId ? racers.find((rc) => rc.id === p.targetId) : null);
      if (p.reticle) {
        if (lockedRacer) {
          p.reticle.visible = true;
          const ts = sampleTrack(track, lockedRacer.t, _sample);
          p.reticle.position
            .copy(ts.pos)
            .addScaledVector(ts.right, lockedRacer.lat)
            .addScaledVector(ts.up, 2.95 + (lockedRacer.airY || 0));
          p.reticle.quaternion.setFromUnitVectors(_upAxis, ts.up);
          const rud = p.reticle.userData;
          rud.spinOuter.rotation.y = time * 4.8 + p.id;
          rud.spinInner.rotation.y = -time * 7.2 - p.id;
          const pulse = 0.92 + Math.sin(time * 20) * 0.16;
          p.reticle.scale.setScalar(pulse);
          const flash = 0.5 + 0.5 * Math.sin(time * 22);
          rud.redMat.opacity = 0.55 + flash * 0.45;
          rud.cyanMat.opacity = 0.55 + (1 - flash) * 0.45;
        } else {
          p.reticle.visible = false;
        }
      }

      let hit = false;
      if (authoritative) {
        const hitT = 2.4 / track.totalLength;
        for (let r = 0; r < racers.length; r++) {
          const racer = racers[r];
          if (racer.id === p.ownerId && p.life > 4.0) continue;
          let dT = Math.abs(racer.t - p.t);
          if (dT > 0.5) dT = 1 - dT;
          if (dT < hitT && Math.abs(racer.lat - p.lat) < 2.0) {
            const hitSample = sampleTrack(track, p.t, _sample);
            if (racer.trailedItem === 'bauble' || racer.trailedItem === 'snowball') {
              racer.item = null;
              racer.itemCharges = 0;
              racer.trailedItem = null;
              spawnSnowballHitVFX(p.mesh.position, hitSample.up, true);
              events.push({ type: 'shield_block', racer });
            } else {
              triggerSpinOut(racer, events, 'snow', p.ownerId);
              spawnSnowballHitVFX(p.mesh.position, hitSample.up, false);
            }
            hit = true;
            break;
          }
        }
      }

      if (hit || p.life <= 0) {
        removeProjectileAt(i);
      }
    }

    // 5. Step Mirror-Chrome Bauble Traps + 0.25s Toss Arc + Road Warning Circle
    for (let i = hazards.length - 1; i >= 0; i--) {
      const hz = hazards[i];
      hz.life -= dt;
      hz.age = (hz.age || 0) + dt;
      if (hz.grace > 0) hz.grace -= dt;

      // Juicy 0.25s bounce-pop toss arc behind the kart, then squash-stretch settle & idle bob!
      let curT = hz.t;
      let yOffset = 0;
      let sx = 1;
      let sy = 1;

      if (hz.age < 0.25 && typeof hz.startT === 'number') {
        const u = hz.age / 0.25;
        let diffT = hz.t - hz.startT;
        if (diffT > 0.5) diffT -= 1;
        if (diffT < -0.5) diffT += 1;
        curT = wrapT(hz.startT + diffT * u);
        yOffset = Math.sin(u * Math.PI) * 1.65;
        // Slight stretch mid-air
        sy = 1 + Math.sin(u * Math.PI) * 0.14;
        sx = 1 - Math.sin(u * Math.PI) * 0.08;
      } else if (hz.age < 0.44) {
        const u = (hz.age - 0.25) / 0.19;
        const squash = Math.sin(u * Math.PI * 2) * (1 - u) * 0.22;
        sy = 1 - squash;
        sx = 1 + squash * 0.65;
        yOffset = Math.max(0, Math.sin(u * Math.PI) * 0.28);
      } else {
        yOffset = Math.abs(Math.sin(time * 4 + hz.id)) * 0.2;
      }

      const s = sampleTrack(track, curT, _sample);
      hz.mesh.position.copy(s.pos).addScaledVector(s.right, hz.lat).addScaledVector(s.up, yOffset);
      hz.mesh.scale.set(sx, sy, sx);
      if (isCloud(hz.colorIdx)) {
        // Hangs about, swelling and turning its face to its next victim
        hz.mesh.position.addScaledVector(s.up, 0.25 + Math.sin(time * 2.2 + hz.id) * 0.2);
        hz.mesh.scale.setScalar(Math.min(1, hz.life * 1.5) * Math.min(1, hz.age * 3) * (1.05 + Math.sin(time * 5 + hz.id) * 0.1) + 0.001);
        _basisMat.makeBasis(s.right, s.up, _negTan.copy(s.tangent).negate());
        hz.mesh.quaternion.setFromRotationMatrix(_basisMat);
      } else hz.mesh.rotation.y = time * 2.0 + hz.id;

      if (hz.warning) {
        const sLand = sampleTrack(track, hz.t, _sample);
        hz.warning.group.position
          .copy(sLand.pos)
          .addScaledVector(sLand.right, hz.lat)
          .addScaledVector(sLand.up, 0.07);
        hz.warning.group.quaternion.setFromUnitVectors(_upAxis, sLand.up);
        const landAlpha = Math.min(1, hz.age / 0.26);
        const pulse = 0.92 + Math.sin(time * 5.5 + hz.id) * 0.12;
        hz.warning.group.scale.setScalar(pulse * landAlpha);
        hz.warning.outerMat.opacity = (0.42 + Math.sin(time * 5.5 + hz.id) * 0.16) * landAlpha;
        hz.warning.innerMat.opacity = (0.36 + Math.cos(time * 5.5 + hz.id) * 0.14) * landAlpha;
      }

      let triggered = false;
      if (authoritative) {
        const hitT = 2.2 / track.totalLength;
        for (let r = 0; r < racers.length; r++) {
          const racer = racers[r];
          if (racer.id === hz.ownerId && hz.grace > 0) continue;
          let dT = Math.abs(racer.t - hz.t);
          if (dT > 0.5) dT = 1 - dT;
          if (dT < hitT && Math.abs(racer.lat - hz.lat) < 1.95) {
            const hitSample = sampleTrack(track, hz.t, _sample);
            triggerSpinOut(racer, events, isCloud(hz.colorIdx) ? 'sprout' : 'gift', hz.ownerId);
            spawnBaubleHitVFX(hz.mesh.position, hitSample.up, hz.colorIdx);
            triggered = true;
            break;
          }
        }
      }

      if (triggered || hz.life <= 0) {
        removeHazardAt(i);
      }
    }

    // 6. Step Winged Sleigh Bell Blue Shells + Comet Tail + Overhead Danger Target Ring!
    for (let i = blueShells.length - 1; i >= 0; i--) {
      const bs = blueShells[i];
      bs.life -= dt;
      bs.age += dt;

      // Animate flapping wings & spinning inner bell-shell
      const flapSpeed = bs.state === 'circling' ? 32 : 20;
      const flapAmp = bs.state === 'circling' ? 0.65 : 0.48;
      const flap = Math.sin(time * flapSpeed + bs.id) * flapAmp;
      bs.visual.leftWing.rotation.z = flap;
      bs.visual.rightWing.rotation.z = -flap;
      bs.visual.spinBody.rotation.y += dt * (bs.state === 'circling' ? 18 : 11);
      bs.visual.halo.scale.setScalar(0.92 + Math.sin(time * 18) * 0.14);

      const target =
        (bs.state === 'circling' && bs.targetId
          ? racers.find((rc) => rc.id === bs.targetId)
          : null) || findLeaderTarget(racers);

      if (target) {
        bs.targetId = target.id;
        target.incomingWarning = 'blueshell';
      }

      let exploded = false;

      if (bs.state === 'flying') {
        bs.t = wrapT(bs.t + (bs.speed * dt) / track.totalLength);

        let fwdT = 0.5;
        if (target) {
          fwdT = target.t - bs.t;
          if (fwdT < -0.5) fwdT += 1;
          if (fwdT > 0.5) fwdT -= 1;

          const desiredLat = Math.abs(fwdT) < 0.16 ? target.lat : 0;
          bs.lat += THREE.MathUtils.clamp(desiredLat - bs.lat, -24 * dt, 24 * dt);
        } else {
          bs.lat += THREE.MathUtils.clamp(-bs.lat, -16 * dt, 16 * dt);
        }
        bs.lat = THREE.MathUtils.clamp(bs.lat, -track.wallHalfWidth + 1.2, track.wallHalfWidth - 1.2);

        const s = sampleTrack(track, bs.t, _sample);
        const flyHeight = 4.2 + Math.sin(time * 10 + bs.id) * 0.32;
        bs.mesh.position.copy(s.pos).addScaledVector(s.right, bs.lat).addScaledVector(s.up, flyHeight);

        _negTan.copy(s.tangent).negate();
        _basisMat.makeBasis(s.right, s.up, _negTan);
        bs.mesh.quaternion.setFromRotationMatrix(_basisMat);

        if (bs.dangerRing) {
          bs.dangerRing.group.visible = false;
        }

        // Check lock-on arrival above 1st place (with anti-overshoot crossing check)
        if (target && !target.finished && !(target.id === bs.ownerId && bs.age < 0.75)) {
          const lockDist = 8.0 / track.totalLength;
          const crossed = bs.prevFwdT !== null && bs.prevFwdT > 0 && fwdT <= 0 && bs.prevFwdT < 0.15;
          if (Math.abs(fwdT) < lockDist || crossed) {
            // Wait up to 3.0s for a wide grounded section before locking target oval!
            const tSample = sampleTrack(track, target.t, _sample);
            const wideGrounded = !target.airborne && !target.cannon && (tSample.roadHW ?? track.roadHalfWidth) >= 7.5 && !track.isPointInGap?.(target.t, target.lat);
            if (wideGrounded || (bs.lockWaitTimer || 0) >= 3.0) {
              if ((bs.lockWaitTimer || 0) >= 3.0 && !wideGrounded) {
                exploded = true; // Fizzle safely with zero damage!
              } else {
                bs.state = 'circling';
                bs.circleTimer = 0.85;
                // Lock FIXED oval (3u lateral x 7u longitudinal) ahead of leader — NEVER chase sideways!
                bs.lockedT = wrapT(target.t + ((target.speed || 30) * 0.45) / track.totalLength);
                const maxLockLat = Math.max(0, (tSample.roadHW ?? track.roadHalfWidth) - 4.0);
                bs.lockedLat = THREE.MathUtils.clamp(target.lat, -maxLockLat, maxLockLat);
              }
            } else {
              bs.lockWaitTimer = (bs.lockWaitTimer || 0) + dt;
            }
          }
        } else if (target?.finished) {
          exploded = true; // Leader crossing finish line is safe!
        }
        bs.prevFwdT = fwdT;
      } else {
        // Section 11: Fixed 0.85s target oval strike — never chases leader sideways! Ordinary shields stay intact!
        bs.circleTimer -= dt;
        const prog = THREE.MathUtils.clamp(1 - bs.circleTimer / 0.85, 0, 1);
        bs.t = bs.lockedT ?? bs.t;
        bs.lat = bs.lockedLat ?? bs.lat;
        const s = sampleTrack(track, bs.t, _sample);
        _tempPos.copy(s.pos).addScaledVector(s.right, bs.lat);

        const orbitAng = prog * Math.PI * 5.0;
        const orbitRad = (1 - prog * 0.78) * 2.2;
        const slamDrop = prog > 0.72 ? ((prog - 0.72) / 0.28) * 3.1 : prog * 0.6;
        const height = Math.max(0.95, 4.35 - slamDrop);

        bs.mesh.position
          .copy(_tempPos)
          .addScaledVector(s.right, Math.cos(orbitAng) * orbitRad)
          .addScaledVector(s.tangent, Math.sin(orbitAng) * orbitRad)
          .addScaledVector(s.up, height);

        _negTan.copy(s.tangent).negate();
        _basisMat.makeBasis(s.right, s.up, _negTan);
        bs.mesh.quaternion.setFromRotationMatrix(_basisMat);
        bs.mesh.rotateZ(0.35 * (1 - prog * 0.5));
        bs.mesh.rotateX(prog * 0.85);

        if (bs.dangerRing) {
          bs.dangerRing.group.visible = true;
          bs.dangerRing.group.position.copy(_tempPos).addScaledVector(s.up, 0.09);
          bs.dangerRing.group.quaternion.setFromUnitVectors(_upAxis, s.up);
          const ringPulse = (1.1 - prog * 0.16) + Math.sin(time * 28) * 0.12;
          bs.dangerRing.group.scale.setScalar(ringPulse);
          bs.dangerRing.spinOuter.rotation.y = time * 5.2;
          bs.dangerRing.spinInner.rotation.y = -time * 9.0;
          const strobe = 0.5 + 0.5 * Math.sin(time * 32);
          bs.dangerRing.redMat.opacity = 0.55 + strobe * 0.45;
          bs.dangerRing.blueMat.opacity = 0.55 + (1 - strobe) * 0.45;
          bs.dangerRing.fillMat.opacity = 0.18 + strobe * 0.22;
        }

        if (bs.circleTimer <= 0) {
          const impactPos = _tempPos.clone().addScaledVector(s.up, 0.25);
          spawnShockwave(impactPos, s.up);

          if (authoritative) {
            group.userData.lastBellImpactTime = time;
            const blastT = 7.0 / track.totalLength;
            const blastLat = 3.0;
            for (let r = 0; r < racers.length; r++) {
              const racer = racers[r];
              if (racer.finished) continue;
              let dT = Math.abs(racer.t - bs.t);
              if (dT > 0.5) dT = 1 - dT;
              // Hits anyone inside the fixed 3u x 7u oval; dodging out escapes cleanly!
              if (dT < blastT && Math.abs(racer.lat - bs.lat) < blastLat) {
                triggerSpinOut(racer, events, 'bell', bs.ownerId);
              }
            }
            events.push({ type: 'blueshell_impact', racer: target, ownerId: bs.ownerId });
          }
          exploded = true;
        }
      }

      // Glowing Comet Tail trail particles streaming behind Blue Shell in flight & dive!
      if (!exploded) {
        bs.trailAccum = (bs.trailAccum || 0) + dt;
        if (bs.trailAccum >= 0.022) {
          bs.trailAccum = 0;
          const sTrail = sampleTrack(track, bs.t, _sample);
          const cometColors = [0x38bdf8, 0x2563eb, 0xe0f2fe, 0xfacc15];
          for (let k = 0; k < 2; k++) {
            const pOff = _tempPos2
              .copy(bs.mesh.position)
              .addScaledVector(sTrail.right, (Math.random() - 0.5) * 0.7)
              .addScaledVector(sTrail.up, (Math.random() - 0.5) * 0.55);
            const vel = _tempVel.set(
              -sTrail.tangent.x * 7.5 + (Math.random() - 0.5) * 3.0,
              (Math.random() - 0.35) * 2.4,
              -sTrail.tangent.z * 7.5 + (Math.random() - 0.5) * 3.0
            );
            spawnMote(pOff, vel, cometColors[Math.floor(Math.random() * cometColors.length)], {
              kind: k === 0 ? 'ribbon' : 'sparkle',
              additive: true,
              opacity: 0.92,
              startScale: k === 0 ? 1.25 : 0.85,
              endScale: 0.08,
              life: 0.42,
              drag: 1.8,
              spin: 8.5,
            });
          }
        }
      }

      if (exploded || bs.life <= 0) {
        removeBlueShellAt(i);
      }
    }

    // 7. Step Multi-Layered Icy Blue Shell Explosion Domes + Vertical Frost Pillars
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const sw = shockwaves[i];
      sw.life -= dt;
      if (sw.life <= 0) {
        group.remove(sw.group);
        sw.outerMat.dispose();
        sw.midMat.dispose();
        sw.innerMat.dispose();
        sw.ringMat.dispose();
        sw.goldRingMat.dispose();
        sw.pillarOuterMat.dispose();
        sw.pillarCoreMat.dispose();
        shockwaves.splice(i, 1);
        continue;
      }
      const p = 1 - sw.life / sw.maxLife;
      const eased = 1 - Math.pow(1 - p, 2.5);
      const scale = 0.7 + eased * 9.5;
      sw.group.scale.setScalar(scale);

      // Towering frost pillar stretches dramatically upward & spins!
      sw.pillarGroup.scale.set(
        Math.max(0.18, 1.0 - p * 0.65),
        0.55 + Math.sin(Math.min(1, p * 1.45) * Math.PI * 0.5) * 1.35,
        Math.max(0.18, 1.0 - p * 0.65)
      );
      sw.pillarGroup.rotation.y += dt * 5.2;
      sw.halo1.position.y = 0.4 + p * 2.6;
      sw.halo2.position.y = 0.9 + p * 2.9;

      const fade = Math.max(0, 1 - p * p);
      sw.outerMat.opacity = 0.72 * fade;
      sw.midMat.opacity = 0.82 * Math.max(0, 1 - p * 1.15);
      sw.innerMat.opacity = 0.92 * Math.max(0, 1 - p * 1.55);
      sw.ringMat.opacity = 0.94 * fade;
      sw.goldRingMat.opacity = 0.88 * Math.max(0, 1 - p * 1.25);
      sw.pillarOuterMat.opacity = 0.76 * fade;
      sw.pillarCoreMat.opacity = 0.92 * Math.max(0, 1 - p * 1.3);
    }

    // 8. Step 3D Expanding Shockwave & Starburst Rings
    for (let i = vfxRings.length - 1; i >= 0; i--) {
      const r = vfxRings[i];
      r.life -= dt;
      if (r.life <= 0) {
        group.remove(r.group);
        r.mats.forEach((m) => m.dispose());
        vfxRings.splice(i, 1);
        continue;
      }
      const p = 1 - r.life / r.maxLife;
      const eased = 1 - Math.pow(1 - p, 2.4);
      const sc = r.startScale + (r.endScale - r.startScale) * eased;
      r.group.scale.setScalar(sc);
      r.group.rotateY(r.spinSpeed * dt);
      r.group.position.addScaledVector(r.up, r.riseSpeed * dt);
      const fade = Math.max(0, 1 - p * p);
      r.mats[0].opacity = r.baseOpacity * fade;
      r.mats[1].opacity = r.baseOpacity * 0.85 * Math.max(0, 1 - p * 1.35);
    }

    // 9. Step Shatter / Crystal / Confetti / Sparkle InstancedMesh Particle Bursts
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i];
      b.life -= dt;
      if (b.life <= 0) {
        group.remove(b.instMesh);
        b.mat.dispose();
        bursts.splice(i, 1);
        continue;
      }
      const ratio = b.life / b.maxLife;
      b.mat.opacity = Math.min(1, ratio * 1.35);
      const damp = b.drag > 0 ? Math.max(0, 1 - b.drag * dt) : 1;
      for (let j = 0; j < b.parts.length; j++) {
        const pt = b.parts[j];
        pt.vy -= b.gravity * dt;
        pt.vx *= damp;
        pt.vz *= damp;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.z += pt.vz * dt;
        pt.rx += pt.rvx * dt;
        pt.ry += pt.rvy * dt;
        pt.rz += pt.rvz * dt;
        _burstDummy.position.set(pt.x, pt.y, pt.z);
        _burstDummy.rotation.set(pt.rx, pt.ry, pt.rz);
        _burstDummy.scale.setScalar(pt.baseScale * (0.35 + 0.65 * ratio));
        _burstDummy.updateMatrix();
        b.instMesh.setMatrixAt(j, _burstDummy.matrix);
      }
      b.instMesh.instanceMatrix.needsUpdate = true;
    }

    // 10. Step Lightweight Floating Steam / Ribbon / Star / Comet Motes
    for (let i = motes.length - 1; i >= 0; i--) {
      const m = motes[i];
      m.life -= dt;
      if (m.life <= 0) {
        group.remove(m.mesh);
        m.mat.dispose();
        motes.splice(i, 1);
        continue;
      }
      const p = 1 - m.life / m.maxLife;
      const damp = Math.max(0, 1 - m.drag * dt);
      m.vx *= damp;
      m.vz *= damp;
      m.vy -= m.gravity * dt;
      m.mesh.position.x += m.vx * dt;
      m.mesh.position.y += m.vy * dt;
      m.mesh.position.z += m.vz * dt;
      if (m.spin !== 0) {
        m.mesh.rotation.x += m.spin * dt;
        m.mesh.rotation.y += m.spin * 0.8 * dt;
      }
      const sc = m.startScale + (m.endScale - m.startScale) * p;
      m.mesh.scale.setScalar(Math.max(0.01, sc));
      m.mat.opacity = m.baseOpacity * Math.max(0, 1 - p * p);
    }

    return events;
  }

  /**
   * Expose live world positions of Gift Boxes, Snowballs, Blue Shells & Bauble Traps
   * for the upgraded live Minimap!
   */
  function getMinimapEntities() {
    return {
      boxes: boxes.map((b) => ({
        id: b.id,
        active: b.active,
        isDouble: Boolean(b.isDouble),
        t: b.t,
        lat: b.lat,
        worldPos: b.basePos,
      })),
      projectiles: projectiles.map((p) => ({
        id: p.id,
        t: p.t,
        lat: p.lat,
        targetId: p.targetId || null,
        worldPos: p.mesh.position,
      })),
      blueShells: blueShells.map((bs) => ({
        id: bs.id,
        t: bs.t,
        lat: bs.lat,
        state: bs.state,
        targetId: bs.targetId || null,
        worldPos: bs.mesh.position,
      })),
      hazards: hazards.map((hz) => ({
        id: hz.id,
        t: hz.t,
        lat: hz.lat,
        color: hz.colorHex,
        worldPos: hz.mesh.position,
      })),
    };
  }

  function getNetState() {
    return {
      boxes: boxes.map((b) => (b.active ? 1 : 0)),
      coins: coins.map((c) => (c.active ? 1 : 0)),
      projectiles: projectiles.map((p) => ({
        id: p.id,
        t: p.t,
        lat: p.lat,
        ownerId: p.ownerId,
        targetId: p.targetId || null,
      })),
      hazards: hazards.map((h) => ({
        id: h.id,
        t: h.t,
        lat: h.lat,
        ownerId: h.ownerId,
        colorIdx: h.colorIdx || 0,
      })),
      blueShells: blueShells.map((bs) => ({
        id: bs.id,
        ownerId: bs.ownerId,
        targetId: bs.targetId,
        t: bs.t,
        lat: bs.lat,
        state: bs.state,
        circleTimer: bs.circleTimer,
      })),
      droppedCoins: droppedCoins.map((dc) => ({
        id: dc.id,
        ownerId: dc.ownerId,
        t: dc.t,
        lat: dc.lat,
        life: dc.life,
      })),
    };
  }

  function applyNetState(netItems) {
    if (!netItems) return;

    if (netItems.boxes) {
      netItems.boxes.forEach((flag, idx) => {
        const box = boxes[idx];
        if (!box) return;
        const nextActive = flag === 1;
        if (box.active && !nextActive) {
          spawnBoxShatterVFX(box.mesh.position, box.up);
        } else if (!box.active && nextActive) {
          box.respawnAnim = 0;
          box.mesh.scale.setScalar(0.01);
          box.decal.scale.setScalar(0.05);
        }
        box.active = nextActive;
        box.mesh.visible = nextActive;
        box.decal.visible = nextActive;
      });
    }

    if (netItems.coins) {
      netItems.coins.forEach((flag, idx) => {
        if (coins[idx]) {
          coins[idx].active = flag === 1;
          coins[idx].mesh.visible = flag === 1;
        }
      });
    }

    // Reconcile projectiles
    if (netItems.projectiles) {
      const seen = new Set();
      netItems.projectiles.forEach((np) => {
        seen.add(np.id);
        let p = projectiles.find((x) => x.id === np.id);
        if (!p) {
          const mesh = makeSnowballMesh();
          const s = sampleTrack(track, np.t, _sample);
          mesh.position.copy(s.pos).addScaledVector(s.right, np.lat).addScaledVector(s.up, 0.98);
          group.add(mesh);
          const reticle = makeLockOnReticleMesh();
          group.add(reticle);
          p = {
            id: np.id,
            ownerId: np.ownerId,
            targetId: np.targetId || null,
            t: np.t,
            lat: np.lat,
            speed: 86,
            life: 4,
            trailAccum: 0,
            mesh,
            reticle,
          };
          projectiles.push(p);
        }
        p.t = np.t;
        p.lat = np.lat;
        if (np.targetId !== undefined) p.targetId = np.targetId;
      });
      for (let i = projectiles.length - 1; i >= 0; i--) {
        if (!seen.has(projectiles[i].id)) {
          const gone = projectiles[i];
          const s = sampleTrack(track, gone.t, _sample);
          spawnSnowballHitVFX(gone.mesh.position, s.up, false);
          removeProjectileAt(i);
        }
      }
    }

    // Reconcile hazards
    if (netItems.hazards) {
      const seen = new Set();
      netItems.hazards.forEach((nh) => {
        seen.add(nh.id);
        let h = hazards.find((x) => x.id === nh.id);
        if (!h) {
          const colorIdx = typeof nh.colorIdx === 'number' ? nh.colorIdx : nh.id % BAUBLE_PALETTE.length;
          const mesh = makeBaubleMesh(colorIdx);
          const s = sampleTrack(track, nh.t, _sample);
          mesh.position.copy(s.pos).addScaledVector(s.right, nh.lat);
          group.add(mesh);

          const warn = makeBaubleWarningRing(colorIdx);
          warn.group.visible = !isCloud(colorIdx);
          warn.group.position.copy(s.pos).addScaledVector(s.right, nh.lat).addScaledVector(s.up, 0.07);
          warn.group.quaternion.setFromUnitVectors(_upAxis, s.up);
          group.add(warn.group);

          const pal = BAUBLE_PALETTE[((colorIdx % BAUBLE_PALETTE.length) + BAUBLE_PALETTE.length) % BAUBLE_PALETTE.length];
          h = {
            id: nh.id,
            ownerId: nh.ownerId,
            colorIdx,
            colorHex: pal.color,
            t: nh.t,
            lat: nh.lat,
            age: 0.3,
            life: 20,
            grace: 0,
            mesh,
            warning: warn,
          };
          hazards.push(h);
        }
        h.t = nh.t;
        h.lat = nh.lat;
      });
      for (let i = hazards.length - 1; i >= 0; i--) {
        if (!seen.has(hazards[i].id)) {
          const gone = hazards[i];
          const s = sampleTrack(track, gone.t, _sample);
          spawnBaubleHitVFX(gone.mesh.position, s.up, gone.colorIdx);
          removeHazardAt(i);
        }
      }
    }

    // Reconcile Blue Shells (trigger massive icy explosion dome on guest when circling shell detonates!)
    if (netItems.blueShells) {
      const seen = new Set();
      netItems.blueShells.forEach((nbs) => {
        seen.add(nbs.id);
        let bs = blueShells.find((x) => x.id === nbs.id);
        if (!bs) {
          const visual = makeBlueShellMesh();
          const s = sampleTrack(track, nbs.t, _sample);
          visual.mesh.position.copy(s.pos).addScaledVector(s.right, nbs.lat).addScaledVector(s.up, 4.2);
          group.add(visual.mesh);
          const dangerRing = makeBlueShellDangerRing();
          group.add(dangerRing.group);
          bs = {
            id: nbs.id,
            ownerId: nbs.ownerId,
            targetId: nbs.targetId,
            t: nbs.t,
            lat: nbs.lat,
            speed: 115,
            state: nbs.state || 'flying',
            circleTimer: typeof nbs.circleTimer === 'number' ? nbs.circleTimer : 0.65,
            age: 1,
            life: 14,
            trailAccum: 0,
            prevFwdT: null,
            visual,
            mesh: visual.mesh,
            dangerRing,
          };
          blueShells.push(bs);
        }
        bs.t = nbs.t;
        bs.lat = nbs.lat;
        bs.targetId = nbs.targetId;
        bs.state = nbs.state || bs.state;
        if (typeof nbs.circleTimer === 'number') {
          bs.circleTimer = nbs.circleTimer;
        }
      });
      for (let i = blueShells.length - 1; i >= 0; i--) {
        if (!seen.has(blueShells[i].id)) {
          const gone = blueShells[i];
          if (gone.state === 'circling') {
            const s = sampleTrack(track, gone.t, _sample);
            const impactPos = s.pos.clone().addScaledVector(s.right, gone.lat).addScaledVector(s.up, 0.25);
            spawnShockwave(impactPos, s.up);
          }
          removeBlueShellAt(i);
        }
      }
    }

    // Reconcile Dropped Coins
    if (netItems.droppedCoins) {
      const seen = new Set();
      netItems.droppedCoins.forEach((ndc) => {
        seen.add(ndc.id);
        let dc = droppedCoins.find((x) => x.id === ndc.id);
        if (!dc) {
          const mesh = makeStarCoinMesh();
          const s = sampleTrack(track, ndc.t, _sample);
          const basePos = s.pos.clone().addScaledVector(s.right, ndc.lat);
          mesh.position.copy(basePos).addScaledVector(s.up, 1.05);
          group.add(mesh);
          dc = {
            id: ndc.id,
            ownerId: ndc.ownerId,
            t: ndc.t,
            lat: ndc.lat,
            life: ndc.life,
            age: 0.7,
            basePos,
            up: s.up.clone(),
            mesh,
          };
          droppedCoins.push(dc);
        }
        dc.life = ndc.life;
      });
      for (let i = droppedCoins.length - 1; i >= 0; i--) {
        if (!seen.has(droppedCoins[i].id)) {
          group.remove(droppedCoins[i].mesh);
          droppedCoins.splice(i, 1);
        }
      }
    }
  }

  function dispose() {
    for (let i = 0; i < boxes.length; i++) {
      boxes[i].mesh.userData.outerMat.dispose();
      boxes[i].mesh.userData.coreMat.dispose();
      boxes[i].decalMat.dispose();
    }
    while (projectiles.length > 0) removeProjectileAt(projectiles.length - 1);
    while (hazards.length > 0) removeHazardAt(hazards.length - 1);
    while (blueShells.length > 0) removeBlueShellAt(blueShells.length - 1);
    for (let i = 0; i < shockwaves.length; i++) {
      const sw = shockwaves[i];
      sw.outerMat.dispose();
      sw.midMat.dispose();
      sw.innerMat.dispose();
      sw.ringMat.dispose();
      sw.goldRingMat.dispose();
      sw.pillarOuterMat.dispose();
      sw.pillarCoreMat.dispose();
    }
    for (let i = 0; i < vfxRings.length; i++) {
      vfxRings[i].mats.forEach((m) => m.dispose());
    }
    for (let i = 0; i < bursts.length; i++) {
      bursts[i].mat.dispose();
    }
    for (let i = 0; i < motes.length; i++) {
      motes[i].mat.dispose();
    }
    scene.remove(group);
  }

  return {
    boxes,
    coins,
    droppedCoins,
    projectiles,
    hazards,
    blueShells,
    useItem,
    stopRouletteEarly,
    spawnDroppedCoins,
    update,
    getMinimapEntities,
    getNetState,
    applyNetState,
    dispose,
  };
}
