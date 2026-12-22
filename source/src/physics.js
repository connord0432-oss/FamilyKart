import * as THREE from 'three';
import { sampleTrack, wrapT, getSplitHalfWidthAt, stepLanternRun } from './tracks.js';

export const SPEED_CLASSES = {
  '100cc': 0.85,
  '150cc': 1.0,
  '200cc': 1.22,
};

export const PHYSICS = {
  BASE_MAX_SPEED: 48.0,
  ACCEL: 45.0,
  BRAKE_DECEL: 46.0,
  COAST_DECEL: 14.5,
  REVERSE_MAX: -11.5,
  OFFROAD_MULT: 0.68,
  HOP_DURATION: 0.20,
  HOP_HEIGHT: 0.72,
  MIN_DRIFT_SPEED: 13.5,
  TIER1_TIME: 0.60,
  TIER2_TIME: 1.35,
  TIER3_TIME: 2.30,
  SPIN_DURATION: 0.95,
  INVULN_DURATION: 2.2,
  STAR_DURATION: 5.0,
  STAR_BONUS_SPEED: 14.0,
  // Santa's Sleigh: autopilot rocket ride for racers at the back
  SLEIGH_DURATION: 4.2,
  SLEIGH_SPEED: 80.0,
  SLEIGH_HEIGHT: 1.5,
  // Blizzard: everyone else is spun, shrunk and slowed
  SHRINK_DURATION: 4.0,
  SHRINK_SPEED_MULT: 0.74,
  GRAVITY: 54.0,
  SLIPSTREAM_TIME: 1.45,
  SLIPSTREAM_RECHARGE_DELAY: 0.4,
  MAX_COINS: 10,
  COIN_SPEED_PER: 0.005,
  // Grip steering is agile when slow and deliberately wide at race pace, so corners reward a drift
  STEER_RATE_SLOW: 1.85,
  STEER_RATE_FAST: 0.90,
  // Drift carve rates at 48 u/s: stick away from the corner / neutral / into the corner
  DRIFT_RATE_OUT: 0.20,
  DRIFT_RATE_NEUTRAL: 0.62,
  DRIFT_RATE_IN: 1.38,
  // Holding full lock without drifting scrubs a little top speed
  GRIP_SCRUB: 0.09,
};

/** Maximum grip-steering yaw rate (rad/s) at a given speed. */
export function steerMaxRate(speed) {
  const u = THREE.MathUtils.clamp((Math.abs(speed) - 12) / 36, 0, 1);
  return THREE.MathUtils.lerp(PHYSICS.STEER_RATE_SLOW, PHYSICS.STEER_RATE_FAST, u);
}

/** Keeps the drift radius steady across speed classes and boosts. */
export function driftSpeedScale(speed) {
  return THREE.MathUtils.clamp(Math.abs(speed) / 48, 0.75, 1.35);
}

const _sampleBefore = {
  pos: new THREE.Vector3(),
  tangent: new THREE.Vector3(),
  right: new THREE.Vector3(),
  up: new THREE.Vector3(),
  bank: 0,
  curvature: 0,
  surface: 'road',
  roadHW: undefined,
  wallHW: undefined,
};

const _sampleAfter = {
  pos: new THREE.Vector3(),
  tangent: new THREE.Vector3(),
  right: new THREE.Vector3(),
  up: new THREE.Vector3(),
  bank: 0,
  curvature: 0,
  surface: 'road',
  roadHW: undefined,
  wallHW: undefined,
};

const _sampleLook = {
  pos: new THREE.Vector3(),
  tangent: new THREE.Vector3(),
  right: new THREE.Vector3(),
  up: new THREE.Vector3(),
  bank: 0,
  curvature: 0,
  surface: 'road',
  roadHW: undefined,
  wallHW: undefined,
};

const _basisMat = new THREE.Matrix4();
const _negTan = new THREE.Vector3();
const _qTrack = new THREE.Quaternion();
const _qYaw = new THREE.Quaternion();
const _upAxis = new THREE.Vector3(0, 1, 0);

/**
 * Create initial racer physics & race state.
 */
export function createRacerState(profile, gridIndex, isHuman, isRemote = false) {
  // Staggered 2-column grid just behind the Start/Finish banner
  const row = Math.floor(gridIndex / 2);
  const col = gridIndex % 2;
  const startT = wrapT(0.992 - row * 0.0085 - col * 0.003);
  const startLat = col === 0 ? -3.1 : 3.1;

  return {
    id: profile.id,
    cast: profile.cast,
    name: profile.name,
    color: profile.color,
    hat: profile.hat || 'own',
    scarf: profile.scarf || '#fbbf24',
    skin: profile.skin || '#fbd3b6',
    num: profile.num || gridIndex + 1,
    isHuman,
    isRemote,
    gridIndex,

    // Spline Kinematics & Free-Steering
    t: startT,
    lat: startLat,
    speed: 0,
    heading: 0,
    steerRate: 0,
    smoothSteer: 0,
    wallSoundCooldown: 0,
    driftArmed: false,
    smartSteer: false,
    smartSteerActive: false,
    hopTimer: 0,
    hopY: 0,
    pendingDriftDir: 0,

    // Jump Ramps & Acrobatic Tricks
    airY: 0,
    airVelY: 0,
    airborne: false,
    rampWindowTimer: 0,
    rampCooldown: 0,
    trickBufferTimer: 0,
    trickActive: false,
    trickType: 0,
    trickProgress: 0,
    cannon: null,

    // Drift & 3-Tier Mini-Turbo
    drifting: false,
    driftDir: 0,
    driftCharge: 0,
    driftTier: 0,
    driftReleaseTimer: 0,
    slideVel: 0, // sideways shove from drift kick-out and kart bumps

    // Coins (0..10, +1% top speed per coin)
    coins: 0,

    // Rocket Start (Countdown Boost)
    rocketRev: 0,
    rocketState: 'idle', // 'idle' | 'charging' | 'perfect' | 'good' | 'stall'
    rocketHoldTime: 0,
    rocketEarlyHold: false,
    stallTimer: 0,

    // Slipstream (Drafting)
    drafting: false,
    slipstreamTimer: 0,

    // Boosts & Status (independent expiries — largest live bonus wins!)
    boostTimer: 0,
    boostBonus: 0,
    boostTier: 1,
    activeBoosts: [],
    boostOffroadTimer: 0,
    ignoreOffroad: false,
    starTimer: 0,
    spinTimer: 0,
    invulnTimer: 0,
    sleighTimer: 0,
    shrinkTimer: 0,
    brakeHoldTimer: 0,
    draftCooldown: 0,
    lastDraftTargetId: null,
    cocoaUseCooldown: 0,
    cleanLap: true,
    offRoad: false,
    onIce: false,
    onWater: false,
    boostPadCooldown: 0,
    mushroomCooldown: 0,
    boostRingCooldown: 0,

    // Abyss Falling state & Wrong-Way Guard
    falling: false,
    fallTimer: 0,
    respawnTimer: 0,
    respawnLat: 0,
    wrongWay: false,
    wrongWayTimer: 0,

    // Controls mirror (for visuals & net sync)
    steerInput: 0,
    throttleInput: 0,

    // Lap, Lap Times & Standings
    lap: 1,
    checkpoint: 0,
    crossedStartLine: false,
    lastSector: 0,
    totalProgress: startT - 1,
    unwrappedProgress: startT - 1,
    rank: gridIndex + 1,
    finished: false,
    classified: false,
    finishTime: null,
    finishOrder: 0,
    points: 0,
    lapTimes: [],
    lapStartTime: 0,
    bestLap: null,

    // Items & Trailed Shield Support
    item: null,
    itemCharges: 0,
    trailedItem: null,
    incomingWarning: false,
    rouletteTimer: 0,
    rouletteDisplay: null,

    // World coordinates cache
    worldPos: new THREE.Vector3(),
    worldQuat: new THREE.Quaternion(),

    // AI personality (populated by ai.js for bots)
    ai: null,
  };
}

/**
 * Trigger a boost on a racer.
 */
/**
 * Trigger an independent boost effect on a racer.
 * Each boost keeps its own expiry; the largest live bonus wins without weak effects extending strong ones!
 * `ignoreOffroad` may be a boolean (uses full duration) or explicit forgiveness seconds (e.g. 0.25s MT exit).
 */
export function applyBoost(racer, duration, bonusSpeed, tier = 1, ignoreOffroad = true) {
  if (!Array.isArray(racer.activeBoosts)) racer.activeBoosts = [];
  racer.activeBoosts.push({ rem: duration, bonus: bonusSpeed, tier });
  let bestBonus = 0;
  let bestRem = 0;
  let bestTier = 1;
  for (let i = 0; i < racer.activeBoosts.length; i++) {
    const b = racer.activeBoosts[i];
    if (b.bonus > bestBonus || (b.bonus === bestBonus && b.rem > bestRem)) {
      bestBonus = b.bonus;
      bestRem = b.rem;
      bestTier = b.tier;
    } else if (b.rem > bestRem && bestBonus === 0) {
      bestRem = b.rem;
    }
  }
  racer.boostBonus = bestBonus;
  racer.boostTimer = bestRem;
  racer.boostTier = bestTier;
  if (typeof ignoreOffroad === 'number' && ignoreOffroad > 0) {
    racer.boostOffroadTimer = Math.max(racer.boostOffroadTimer || 0, ignoreOffroad);
  } else if (ignoreOffroad === true) {
    racer.boostOffroadTimer = Math.max(racer.boostOffroadTimer || 0, duration);
  }
  racer.ignoreOffroad = (racer.starTimer || 0) > 0 || (racer.boostOffroadTimer || 0) > 0;
}

/**
 * Trigger a spin-out hit (snowball, bauble, sleigh bell shell, or star contact).
 * `cause` picks the gag (snow, gift, bell, blizzard, sprout, star, bump); `by` is who to blame.
 * Drops up to 3 coins and emits a 'coin_drop' event for items.js to scatter them.
 */
export function triggerSpinOut(racer, events, cause = 'bump', by = null) {
  if (
    racer.starTimer > 0 ||
    racer.sleighTimer > 0 ||
    racer.invulnTimer > 0 ||
    racer.spinTimer > 0 ||
    racer.falling ||
    racer.respawnTimer > 0 ||
    racer.cannon
  ) {
    return false;
  }

  racer.spinTimer = PHYSICS.SPIN_DURATION;
  racer.spinCause = cause;
  racer.spinBy = by;
  racer.invulnTimer = PHYSICS.SPIN_DURATION + PHYSICS.INVULN_DURATION;
  racer.drifting = false;
  racer.driftDir = 0;
  racer.driftCharge = 0;
  racer.driftTier = 0;
  racer.driftReleaseTimer = 0;
  racer.activeBoosts = [];
  racer.boostTimer = 0;
  racer.boostBonus = 0;
  racer.boostTier = 1;
  racer.boostOffroadTimer = 0;
  racer.ignoreOffroad = false;
  racer.trickActive = false;
  racer.trickProgress = 0;
  racer.rampWindowTimer = 0;
  racer.drafting = false;
  racer.slipstreamTimer = 0;
  racer.steerRate = 0;
  racer.smoothSteer = 0;
  racer.slideVel = 0;
  racer.speed = Math.min(racer.speed, 20);
  racer.cleanLap = false;

  // Section 11: Drop at most 2 Gold Coins on direct hit
  const currentCoins = Math.max(0, racer.coins || 0);
  const dropped = Math.min(2, currentCoins);
  if (dropped > 0) {
    racer.coins = currentCoins - dropped;
    if (events) events.push({ type: 'coin_drop', racer, count: dropped });
  }

  if (events) events.push({ type: 'hit', racer, cause, by });
  return true;
}

/**
 * Step Rocket Start revving during the 3-2-1 countdown.
 * Starting around countdownTimer <= 2.25 hits the sweet-spot Rocket Start!
 * Starting too early (> 2.55 and held continuously) over-revs into a stall.
 */
export function stepCountdownRev(racer, input, countdownTimer, dt, events) {
  const isAutoAccel = Boolean(input?.autoAccel ?? racer.autoAccel ?? false);
  const revPressed = isAutoAccel
    ? Boolean(input?.drift) || (input?.manualThrottle || 0) > 0.25
    : (input?.throttle || 0) > 0.25 || Boolean(input?.drift);

  racer.throttleInput = revPressed ? 1 : 0;
  racer.steerInput = input?.steer || 0;

  if (revPressed) {
    if (countdownTimer > 2.55) {
      racer.rocketEarlyHold = true;
    }
    racer.rocketHoldTime = (racer.rocketHoldTime || 0) + dt;
    // Slight extra heat buildup when holding before the 2.55 mark so continuous early hold stalls
    const revRate = racer.rocketEarlyHold ? 0.54 : 0.50;
    racer.rocketRev = Math.min(1.4, (racer.rocketRev || 0) + dt * revRate);
  } else {
    racer.rocketEarlyHold = false;
    racer.rocketRev = Math.max(0, (racer.rocketRev || 0) - dt * 1.15);
    if (racer.rocketRev <= 0.01) {
      racer.rocketRev = 0;
      racer.rocketHoldTime = 0;
    }
  }

  const rev = racer.rocketRev;
  if (rev <= 0.01) {
    racer.rocketState = 'idle';
  } else if (rev >= 1.24) {
    racer.rocketState = 'stall';
  } else if (rev >= 0.76 && rev <= 1.16) {
    racer.rocketState = 'perfect';
  } else if ((rev >= 0.38 && rev < 0.76) || (rev > 1.16 && rev < 1.24)) {
    racer.rocketState = 'good';
  } else {
    racer.rocketState = 'charging';
  }

  return racer.rocketState;
}

/**
 * Resolve Rocket Start boost or stall when countdown hits GO!
 */
export function resolveRocketStart(racer, events) {
  const state = racer.rocketState || 'idle';

  if (state === 'perfect') {
    applyBoost(racer, 1.55, 25, 3, true);
    racer.speed = Math.max(racer.speed, 26);
    if (events) events.push({ type: 'rocket_start', racer, quality: 'perfect' });
  } else if (state === 'good') {
    applyBoost(racer, 0.95, 16, 1, true);
    racer.speed = Math.max(racer.speed, 18);
    if (events) events.push({ type: 'rocket_start', racer, quality: 'good' });
  } else if (state === 'stall') {
    racer.stallTimer = 0.75;
    racer.speed = 0;
    if (events) events.push({ type: 'rocket_stall', racer });
  }

  racer.rocketRev = 0;
  racer.rocketState = 'idle';
  racer.rocketHoldTime = 0;
  racer.rocketEarlyHold = false;

  return state;
}

/**
 * Give a CPU racer a believable start: mostly clean launches, now and then a slow one.
 */
export function applyAIRocketStart(racer, speedClass = '150cc') {
  const good = speedClass === '100cc' ? 0.35 : speedClass === '200cc' ? 0.85 : 0.65;
  const roll = Math.random();
  if (roll < good * 0.45) racer.rocketState = 'perfect';
  else if (roll < good) racer.rocketState = 'good';
  else racer.rocketState = 'idle';
  resolveRocketStart(racer, null);
}

/**
 * Release an active drift cleanly, firing any earned 3-tier Mini-Turbo
 * and smoothing velocity down the exit line with zero jarring snap.
 */
function releaseDrift(racer, events) {
  const tier = racer.driftTier;
  racer.drifting = false;
  racer.driftDir = 0;
  racer.driftCharge = 0;
  racer.driftTier = 0;
  // Keep the line the player carved; only the spin of the kart is damped
  racer.steerRate *= 0.45;
  racer.driftReleaseTimer = 0.22;

  if (tier === 1) {
    // Prototype Section 05 Mini-Turbo burst + 0.25s snow forgiveness on release!
    applyBoost(racer, 0.80, 14.0, 1, 0.3);
    events.push({ type: 'mini_turbo', racer, tier: 1 });
  } else if (tier === 2) {
    applyBoost(racer, 1.35, 19.0, 2, 0.4);
    events.push({ type: 'mini_turbo', racer, tier: 2 });
  } else if (tier >= 3) {
    applyBoost(racer, 2.00, 24.0, 3, 0.5);
    events.push({ type: 'mini_turbo', racer, tier: 3 });
  }
}

function sampleTrackDyn(track, t, out) {
  out.roadHW = undefined;
  out.wallHW = undefined;
  const res = sampleTrack(track, t, out);
  if (
    (res.roadHW === undefined || res.wallHW === undefined) &&
    Array.isArray(track.samples) &&
    track.samples.length > 0
  ) {
    const n = track.samples.length;
    const f = wrapT(t) * n;
    const i0 = Math.floor(f) % n;
    const i1 = (i0 + 1) % n;
    const alpha = f - Math.floor(f);
    const s0 = track.samples[i0];
    const s1 = track.samples[i1];
    if (
      res.roadHW === undefined &&
      (typeof s0?.roadHW === 'number' || typeof s1?.roadHW === 'number')
    ) {
      const r0 = typeof s0?.roadHW === 'number' ? s0.roadHW : track.roadHalfWidth;
      const r1 = typeof s1?.roadHW === 'number' ? s1.roadHW : track.roadHalfWidth;
      res.roadHW = r0 + (r1 - r0) * alpha;
    }
    if (
      res.wallHW === undefined &&
      (typeof s0?.wallHW === 'number' || typeof s1?.wallHW === 'number')
    ) {
      const w0 = typeof s0?.wallHW === 'number' ? s0.wallHW : track.wallHalfWidth;
      const w1 = typeof s1?.wallHW === 'number' ? s1.wallHW : track.wallHalfWidth;
      res.wallHW = w0 + (w1 - w0) * alpha;
    }
  }
  return res;
}

function isInTRange(t, tStart, tEnd) {
  const wt = wrapT(t);
  const s = wrapT(tStart);
  const e = wrapT(tEnd);
  if (s <= e) return wt >= s && wt <= e;
  return wt >= s || wt <= e;
}

function forwardSpanContains(prevT, curT, threshold) {
  if (prevT <= curT) return threshold >= prevT && threshold <= curT;
  return threshold >= prevT || threshold <= curT;
}

/**
 * Returns true when (t, lat) is over a broken road gap and NOT on its safe side bridge.
 */
export function isOverRoadGap(track, t, lat) {
  const gaps = track?.roadGaps;
  if (Array.isArray(gaps)) {
    for (let i = 0; i < gaps.length; i++) {
      const g = gaps[i];
      if (!g) continue;
      if (!isInTRange(t, g.tStart, g.tEnd)) continue;
      const onSafeBridge =
        typeof g.sideSafeMin === 'number' &&
        typeof g.sideSafeMax === 'number' &&
        lat >= g.sideSafeMin &&
        lat <= g.sideSafeMax;
      if (!onSafeBridge) return true;
    }
  }
  const splits = track?.splitZones;
  if (Array.isArray(splits) && splits.length > 0) {
    const splitHW =
      typeof track.getSplitHalfWidthAt === 'function'
        ? track.getSplitHalfWidthAt(t)
        : getSplitHalfWidthAt(splits, t);
    if (splitHW > 0.25 && Math.abs(lat) < splitHW) {
      return true;
    }
  }
  return false;
}

/**
 * Pick where the rescue drone sets a fallen kart down.
 * Bridges and split roads put the kart on the safe deck right where it fell, so nobody can
 * get stuck falling into the same hole; a gap with no deck goes back to the run-up.
 */
function findRescueSpot(track, t, lat) {
  const gaps = track?.roadGaps || [];
  const back = wrapT(t - 10 / track.totalLength);
  for (let i = 0; i < gaps.length; i++) {
    const g = gaps[i];
    if (!g || !isInTRange(t, g.tStart, g.tEnd)) continue;
    if (typeof g.sideSafeMin === 'number' && typeof g.sideSafeMax === 'number') {
      return { t, lat: (g.sideSafeMin + g.sideSafeMax) * 0.5 };
    }
    return { t: wrapT(g.tStart - 8 / track.totalLength), lat: 0 };
  }
  for (let i = 0; i < gaps.length; i++) {
    const g = gaps[i];
    if (g && g.sideSafeMin == null && isInTRange(back, g.tStart, g.tEnd)) {
      return { t: wrapT(g.tStart - 8 / track.totalLength), lat: 0 };
    }
  }
  const splits = track?.splitZones || [];
  for (let i = 0; i < splits.length; i++) {
    const sz = splits[i];
    if (sz && isInTRange(back, sz.tStart, sz.tEnd)) {
      return { t: back, lat: (lat < 0 ? -1 : 1) * ((sz.gapHW || 0) + 3.6) };
    }
  }
  return { t: back, lat: 0 };
}

function getCliffEdgeLat(track, sample = null) {
  const roadHW = sample?.roadHW ?? track.roadHalfWidth;
  return typeof track.cliffEdgeLat === 'number'
    ? track.cliffEdgeLat + (roadHW - track.roadHalfWidth)
    : roadHW + 1.0;
}

function isWallPresentAt(track, t, wallSign) {
  if (!wallSign) return true;
  return track.isWallPresent ? Boolean(track.isWallPresent(t, wallSign)) : true;
}

function isOverAbyssAt(track, t, lat, sample = null) {
  if (isOverRoadGap(track, t, lat)) return true;
  if (!lat) return false;
  const wallSign = Math.sign(lat);
  if (isWallPresentAt(track, t, wallSign)) return false;
  return Math.abs(lat) > getCliffEdgeLat(track, sample);
}

function triggerAbyssFall(racer, events) {
  if (racer.falling || racer.respawnTimer > 0 || racer.cannon) return false;
  racer.falling = true;
  racer.fallTimer = 0.65;
  racer.cleanLap = false;
  racer.activeBoosts = [];
  racer.drifting = false;
  racer.driftDir = 0;
  racer.driftCharge = 0;
  racer.driftTier = 0;
  racer.driftReleaseTimer = 0;
  racer.boostTimer = 0;
  racer.boostBonus = 0;
  racer.boostTier = 1;
  racer.boostOffroadTimer = 0;
  racer.ignoreOffroad = false;
  racer.hopTimer = 0;
  racer.pendingDriftDir = 0;
  racer.trickActive = false;
  racer.trickProgress = 0;
  racer.rampWindowTimer = 0;
  racer.drafting = false;
  racer.slipstreamTimer = 0;
  racer.steerRate = 0;
  racer.smoothSteer = 0;
  racer.slideVel = 0;
  racer.offRoad = false;
  racer.onWater = false;
  racer.onIce = false;
  racer.smartSteerActive = false;

  const currentCoins = Math.max(0, racer.coins || 0);
  const dropped = Math.min(3, currentCoins);
  if (dropped > 0) {
    racer.coins = currentCoins - dropped;
    events.push({ type: 'coin_drop', racer, count: dropped });
  }

  events.push({ type: 'abyss_fall', racer });
  return true;
}

/**
 * Step a single kart's MK8-style arcade spline-kinematics forward by dt.
 * Returns array of gameplay events for audio/camera/VFX feedback.
 */
export function stepKartPhysics(racer, input, track, dt, raceActive, raceTime, speedMultiplier = 1.0) {
  const events = [];

  const steerIn = THREE.MathUtils.clamp(input?.steer || 0, -1, 1);
  const throttleIn = THREE.MathUtils.clamp(input?.throttle || 0, 0, 1);
  const brakeIn = THREE.MathUtils.clamp(input?.brake || 0, 0, 1);
  const driftHeld = Boolean(input?.drift);
  const driftJustPressed = Boolean(input?.driftJustPressed);
  const trickJustPressed = Boolean(input?.trickJustPressed);

  racer.steerInput = steerIn;
  racer.throttleInput = throttleIn;
  racer.brakeInput = brakeIn;

  if (!raceActive) {
    racer.hopTimer = 0;
    racer.hopY = 0;
    racer.airY = 0;
    racer.airVelY = 0;
    racer.airborne = false;
    racer.falling = false;
    racer.fallTimer = 0;
    racer.respawnTimer = 0;
    racer.cannon = null;
    racer.mushroomCooldown = 0;
    racer.boostRingCooldown = 0;
    racer.onWater = false;
    racer.steerRate = 0;
    racer.smoothSteer = 0;
    racer.smartSteerActive = false;
    racer.wrongWay = false;
    racer.wrongWayTimer = 0;
    updateWorldPose(racer, track);
    return events;
  }

  const resolvedSpeedMult =
    typeof speedMultiplier === 'string'
      ? (SPEED_CLASSES[speedMultiplier] ?? 1.0)
      : speedMultiplier;

  // Decrement timers
  if (racer.invulnTimer > 0) racer.invulnTimer = Math.max(0, racer.invulnTimer - dt);
  if (racer.boostPadCooldown > 0) racer.boostPadCooldown = Math.max(0, racer.boostPadCooldown - dt);
  if (racer.mushroomCooldown > 0) racer.mushroomCooldown = Math.max(0, racer.mushroomCooldown - dt);
  if (racer.boostRingCooldown > 0) racer.boostRingCooldown = Math.max(0, racer.boostRingCooldown - dt);
  if (racer.rampCooldown > 0) racer.rampCooldown = Math.max(0, racer.rampCooldown - dt);
  if (racer.wallSoundCooldown > 0) racer.wallSoundCooldown = Math.max(0, racer.wallSoundCooldown - dt);
  if (racer.trickBufferTimer > 0) racer.trickBufferTimer = Math.max(0, racer.trickBufferTimer - dt);
  if (driftJustPressed || trickJustPressed) racer.trickBufferTimer = 0.22;
  if (racer.driftReleaseTimer > 0) racer.driftReleaseTimer = Math.max(0, racer.driftReleaseTimer - dt);
  if (racer.cocoaUseCooldown > 0) racer.cocoaUseCooldown = Math.max(0, racer.cocoaUseCooldown - dt);
  if (racer.draftCooldown > 0) racer.draftCooldown = Math.max(0, racer.draftCooldown - dt);
  if (racer.starTimer > 0) {
    racer.starTimer = Math.max(0, racer.starTimer - dt);
  }
  if (racer.shrinkTimer > 0) racer.shrinkTimer = Math.max(0, racer.shrinkTimer - dt);
  if (racer.boostOffroadTimer > 0) {
    racer.boostOffroadTimer = Math.max(0, racer.boostOffroadTimer - dt);
  }
  if (Array.isArray(racer.activeBoosts) && racer.activeBoosts.length > 0) {
    let bestBonus = 0;
    let bestRem = 0;
    let bestTier = 1;
    for (let i = racer.activeBoosts.length - 1; i >= 0; i--) {
      const b = racer.activeBoosts[i];
      b.rem -= dt;
      if (b.rem <= 0) {
        racer.activeBoosts.splice(i, 1);
        continue;
      }
      if (b.bonus > bestBonus || (b.bonus === bestBonus && b.rem > bestRem)) {
        bestBonus = b.bonus;
        bestRem = b.rem;
        bestTier = b.tier;
      }
    }
    racer.boostBonus = bestBonus;
    racer.boostTimer = bestRem;
    racer.boostTier = bestBonus > 0 ? bestTier : 1;
  } else if (racer.boostTimer > 0) {
    racer.boostTimer = Math.max(0, racer.boostTimer - dt);
    if (racer.boostTimer <= 0) {
      racer.boostBonus = 0;
      racer.boostTier = 1;
    }
  }
  // Derive off-road snow immunity strictly from currently active effects each tick!
  racer.ignoreOffroad = racer.starTimer > 0 || racer.boostOffroadTimer > 0;

  // Abyss Falling state -> plummet, then transition cleanly to Elf-Lakitu Rescue
  if (racer.falling) {
    racer.fallTimer = Math.max(0, (racer.fallTimer || 0) - dt);
    racer.airY = (racer.airY || 0) - 26.0 * dt;
    racer.hopY = racer.airY;
    racer.speed *= Math.pow(0.94, dt * 60);
    racer.lat += racer.speed * Math.sin(racer.heading) * dt * 0.35;
    racer.drifting = false;
    racer.boostTimer = 0;
    racer.boostBonus = 0;
    racer.offRoad = false;
    racer.onWater = false;
    racer.onIce = false;
    racer.smartSteerActive = false;
    racer.wrongWay = false;
    racer.wrongWayTimer = 0;

    if (racer.fallTimer <= 0) {
      racer.falling = false;
      racer.fallTimer = 0;
      racer.respawnTimer = 0.75;
      const spot = findRescueSpot(track, racer.t, racer.lat);
      racer.t = spot.t;
      racer.lat = spot.lat;
      racer.respawnLat = spot.lat;
      racer.heading = 0;
      racer.steerRate = 0;
      racer.smoothSteer = 0;
      racer.speed = 0;
      racer.cannon = null;
      racer.airY = 6.5;
      racer.hopY = 6.5;
      racer.airVelY = 0;
      racer.airborne = true;
      racer.spinTimer = 0;
      racer.stallTimer = 0;
      racer.mushroomCooldown = 0.4;
      racer.invulnTimer = Math.max(racer.invulnTimer, 0.95);
      events.push({ type: 'lakitu_rescue', racer });
    }

    updateWorldPose(racer, track);
    return events;
  }

  // Elf-Lakitu Rescue state -> smoothly lower kart from y = 6.5 back onto the road with small rolling start
  if (racer.respawnTimer > 0) {
    racer.respawnTimer = Math.max(0, racer.respawnTimer - dt);
    const u = 1 - racer.respawnTimer / 0.75;
    const ease = u * u * (3 - 2 * u);
    racer.airY = 6.5 * (1 - ease);
    racer.hopY = racer.airY;
    racer.lat = racer.respawnLat || 0;
    racer.heading = 0;
    racer.steerRate = 0;
    racer.smoothSteer = 0;
    racer.speed = 0;
    racer.drifting = false;
    racer.offRoad = false;
    racer.onWater = false;
    racer.onIce = false;
    racer.smartSteerActive = false;
    racer.wrongWay = false;
    racer.wrongWayTimer = 0;
    racer.invulnTimer = Math.max(racer.invulnTimer, 0.25);

    if (racer.respawnTimer <= 0) {
      racer.respawnTimer = 0;
      racer.airY = 0;
      racer.hopY = 0;
      racer.airVelY = 0;
      racer.airborne = false;
      racer.speed = 18.0 * resolvedSpeedMult; // small rolling start on rescue
      racer.invulnTimer = 1.5;
    }

    updateWorldPose(racer, track);
    return events;
  }

  // Santa's Sleigh autopilot
  if (racer.sleighTimer > 0) {
    stepSleighRide(racer, track, dt, raceTime, resolvedSpeedMult, events);
    updateWorldPose(racer, track);
    return events;
  }

  // Mega-Cannon Star Launch Flight
  if (racer.cannon) {
    const c = racer.cannon;
    const prevT = racer.t;
    c.elapsed += dt;
    const u = Math.min(1, c.elapsed / c.duration);

    let spanT = wrapT(c.targetT) - wrapT(c.startT);
    if (spanT < 0) spanT += 1;

    racer.t = u >= 1 ? wrapT(c.targetT) : wrapT(c.startT + spanT * u);
    racer.lat = c.startLat + (c.targetLat - c.startLat) * u;
    racer.airY = Math.sin(u * Math.PI) * c.peakHeight;
    racer.hopY = racer.airY;
    racer.airVelY = 0;
    racer.airborne = true;
    racer.heading = 0;
    racer.steerRate = 0;
    racer.smoothSteer = 0;
    racer.speed = 64 * resolvedSpeedMult;
    racer.trickActive = true;
    racer.trickType = 1;
    racer.trickProgress = u;
    racer.drifting = false;
    racer.offRoad = false;
    racer.onIce = false;
    racer.onWater = false;
    racer.smartSteerActive = false;
    racer.wrongWay = false;
    racer.wrongWayTimer = 0;

    updateProgressAndCheckpoints(racer, prevT, track, raceTime, dt, events, true);

    if (u >= 1) {
      racer.cannon = null;
      racer.airY = 0;
      racer.hopY = 0;
      racer.airVelY = 0;
      racer.airborne = false;
      racer.trickActive = false;
      racer.trickProgress = 0;
      applyBoost(racer, 1.0, 18, 2, true);
      events.push({ type: 'cannon_land', racer });
    }

    updateWorldPose(racer, track);
    return events;
  }

  // Sample track before movement (with dynamic per-sample road/wall widths)
  sampleTrackDyn(track, racer.t, _sampleBefore);
  const roadHWBefore = _sampleBefore.roadHW ?? track.roadHalfWidth;
  const wallHWBefore = _sampleBefore.wallHW ?? track.wallHalfWidth;
  const overAbyssBefore = isOverAbyssAt(track, racer.t, racer.lat, _sampleBefore);
  racer.onIce = !racer.airborne && _sampleBefore.surface === 'ice';
  racer.onWater = !racer.airborne && _sampleBefore.surface === 'water';
  racer.offRoad =
    !racer.airborne &&
    !overAbyssBefore &&
    !racer.onWater &&
    Math.abs(racer.lat) > roadHWBefore + 0.65;

  // Rocket Start Stall Recovery
  if (racer.stallTimer > 0) {
    racer.stallTimer = Math.max(0, racer.stallTimer - dt);
    racer.speed = Math.max(0, racer.speed - 32 * dt);
    racer.steerRate *= Math.max(0, 1 - 12 * dt);
    racer.smoothSteer = 0;
    racer.smartSteerActive = false;
    updateWorldPose(racer, track);
    return events;
  }

  // Spin-out state
  if (racer.spinTimer > 0) {
    racer.spinTimer = Math.max(0, racer.spinTimer - dt);
    racer.speed = Math.max(0, racer.speed - 28 * dt);
    racer.steerRate = 0;
    racer.smoothSteer = 0;
    racer.smartSteerActive = false;
    // Gently bleed airborne height if spun mid-air (respecting open abyss drop-offs)
    if (racer.airborne) {
      racer.airVelY -= PHYSICS.GRAVITY * dt;
      racer.airY += racer.airVelY * dt;
      if (racer.airY <= 0 && !overAbyssBefore && racer.airY >= -1.4) {
        racer.airY = 0;
        racer.airVelY = 0;
        racer.airborne = false;
      }
      racer.hopY = racer.airY;
    }
    advanceAlongTrack(racer, track, dt, raceTime, events);
    if (checkCannonTrigger(racer, track, resolvedSpeedMult, events)) {
      updateWorldPose(racer, track);
      return events;
    }
    if (!racer.airborne && isOverAbyssAt(track, racer.t, racer.lat, _sampleAfter)) {
      racer.airborne = true;
      racer.airVelY = 0;
    }
    if (racer.airY < -4.2) {
      triggerAbyssFall(racer, events);
    }
    updateWorldPose(racer, track);
    return events;
  }

  // -------------------------------------------------------------------------
  // 1. Airborne Ramp / Mushroom Physics & Acrobatic Trick Boosts
  // -------------------------------------------------------------------------
  if (racer.airborne) {
    if (racer.rampWindowTimer > 0) {
      if (!racer.trickActive && (driftJustPressed || trickJustPressed)) {
        racer.trickActive = true;
        racer.trickType = Math.floor(Math.random() * 3);
        racer.trickProgress = 0;
        racer.airVelY += 2.2;
        racer.rampWindowTimer = 0;
        events.push({ type: 'trick', racer, trickType: racer.trickType });
      } else {
        racer.rampWindowTimer = Math.max(0, racer.rampWindowTimer - dt);
      }
    }

    racer.airVelY -= PHYSICS.GRAVITY * dt;
    racer.airY += racer.airVelY * dt;

    if (racer.trickActive) {
      racer.trickProgress = Math.min(1, racer.trickProgress + dt * 1.45);
    }

    // Only land if above safe road deck (never snap onto invisible air over an abyss!)
    if (racer.airY <= 0 && !overAbyssBefore && racer.airY >= -1.4) {
      racer.airY = 0;
      racer.airVelY = 0;
      racer.airborne = false;
      racer.rampWindowTimer = 0;
      racer.netFlightTimer = 0;
      if (racer.netSavedExitSpeed > 0) {
        racer.speed = Math.max(racer.speed, racer.netSavedExitSpeed);
        racer.netSavedExitSpeed = 0;
      }
      if (racer.trickActive) {
        racer.trickActive = false;
        racer.trickProgress = 0;
        applyBoost(racer, 0.75, 14, 2, false);
        events.push({ type: 'trick_land', racer });
      }
    }
    racer.hopY = racer.airY;
  }

  // -------------------------------------------------------------------------
  // 2. MK8 Hop-Drift & Soft-Drifting State Machine (Grounded)
  // -------------------------------------------------------------------------
  if (!racer.airborne) {
    if (driftJustPressed && racer.hopTimer <= 0 && !racer.drifting && racer.speed > 6.0) {
      racer.hopTimer = PHYSICS.HOP_DURATION;
      racer.pendingDriftDir = Math.abs(steerIn) > 0.12 ? Math.sign(steerIn) : 0;
      events.push({ type: 'hop', racer });
    }

    if (racer.hopTimer > 0) {
      racer.hopTimer = Math.max(0, racer.hopTimer - dt);
      const u = 1 - racer.hopTimer / PHYSICS.HOP_DURATION;
      racer.airY = 4 * PHYSICS.HOP_HEIGHT * u * (1 - u);
      racer.hopY = racer.airY;

      // Commit or refine drift direction during early hop like MK8
      if ((racer.pendingDriftDir === 0 || u < 0.5) && Math.abs(steerIn) > 0.14) {
        racer.pendingDriftDir = Math.sign(steerIn);
      }

      if (racer.hopTimer <= 0) {
        racer.airY = 0;
        racer.hopY = 0;
        if (driftHeld && racer.pendingDriftDir !== 0 && racer.speed > PHYSICS.MIN_DRIFT_SPEED) {
          racer.drifting = true;
          racer.driftDir = racer.pendingDriftDir;
          racer.driftCharge = 0;
          racer.driftTier = 0;
          // Crisp MK8 drift bite + subtle outward slip kick on touchdown
          racer.steerRate = racer.driftDir * PHYSICS.DRIFT_RATE_NEUTRAL;
          racer.slideVel = -racer.driftDir * 4.2;
        } else {
          racer.driftArmed = driftHeld;
        }
        racer.pendingDriftDir = 0;
      }
    } else {
      racer.airY = 0;
      racer.hopY = 0;
    }

    // Hopped straight up and still holding: the drift starts as soon as they pick a side
    if (racer.driftArmed) {
      if (!driftHeld || racer.drifting) racer.driftArmed = false;
      else if (racer.hopTimer <= 0 && Math.abs(steerIn) > 0.3 && racer.speed > PHYSICS.MIN_DRIFT_SPEED) {
        racer.driftArmed = false;
        racer.drifting = true;
        racer.driftDir = Math.sign(steerIn);
        racer.driftCharge = 0;
        racer.driftTier = 0;
        racer.steerRate = racer.driftDir * PHYSICS.DRIFT_RATE_NEUTRAL;
        racer.slideVel = -racer.driftDir * 4.2;
      }
    }

    if (racer.drifting) {
      if (!driftHeld || racer.speed < 11.5) {
        releaseDrift(racer, events);
      } else {
        // Soft-drifting charge rate:
        // +1 (full into drift) = 1.32x, 0 (neutral) = 1.00x, -1 (counter-steer) = 0.68x
        const steerAligned = THREE.MathUtils.clamp(steerIn * racer.driftDir, -1, 1);
        const chargeMult = 1.0 + steerAligned * 0.32;
        racer.driftCharge += dt * chargeMult;

        let nextTier = 0;
        if (racer.driftCharge >= PHYSICS.TIER3_TIME) nextTier = 3;
        else if (racer.driftCharge >= PHYSICS.TIER2_TIME) nextTier = 2;
        else if (racer.driftCharge >= PHYSICS.TIER1_TIME) nextTier = 1;

        if (nextTier > racer.driftTier) {
          racer.driftTier = nextTier;
          events.push({ type: 'drift_tier', racer, tier: nextTier });
        }
      }
    }
  }

  // -------------------------------------------------------------------------
  // 3. Speed Classes, Gold Coin Bonus (+1% each) & Acceleration / Brake-Drift
  // -------------------------------------------------------------------------
  const coinCount = THREE.MathUtils.clamp(racer.coins || 0, 0, PHYSICS.MAX_COINS);
  const coinMult = 1 + coinCount * PHYSICS.COIN_SPEED_PER; // up to +10%!

  const starBonus = racer.starTimer > 0 ? (PHYSICS.STAR_BONUS_SPEED || 14.0) : 0;
  const activeBoost = Math.max(racer.boostBonus, starBonus);
  const waterMult = racer.onWater ? 1.18 : 1.0;
  const offroadPenalty = racer.offRoad && !racer.ignoreOffroad && racer.starTimer <= 0;
  const steerLoad = THREE.MathUtils.clamp((Math.abs(racer.smoothSteer || 0) - 0.55) / 0.45, 0, 1);
  const gripScrub = racer.drifting || racer.airborne ? 1 : 1 - PHYSICS.GRIP_SCRUB * steerLoad;
  const maxSpeed =
    PHYSICS.BASE_MAX_SPEED *
      resolvedSpeedMult *
      coinMult *
      waterMult *
      (offroadPenalty ? PHYSICS.OFFROAD_MULT : 1.0) *
      gripScrub *
      (racer.shrinkTimer > 0 ? PHYSICS.SHRINK_SPEED_MULT : 1) +
    activeBoost;

  const accelScale = Math.pow(Math.max(0.5, resolvedSpeedMult), 0.55);

  if (racer.airborne && (racer.netFlightTimer || 0) > 0) {
    // Section 08: Preserve solved hop carry velocity during rescue-net arc (even with trick boost active!)
    racer.netFlightTimer = Math.max(0, racer.netFlightTimer - dt);
  } else if (activeBoost > 0) {
    // Surge rapidly up to boosted speed
    racer.speed += (maxSpeed - racer.speed) * Math.min(1, dt * 7.8);
    // Allow subtle brake-drift speed trim even during boost in 200cc hairpins
    if (racer.drifting && brakeIn > 0.1) {
      racer.speed = Math.max(20.0, racer.speed - 14.0 * brakeIn * dt);
    }
  } else if (racer.drifting && brakeIn > 0.1) {
    // MK8 200cc Brake-Drifting: gently trims speed without dropping out of drift!
    const brakeFloor = 17.5 * resolvedSpeedMult;
    if (racer.speed > brakeFloor) {
      racer.speed = Math.max(brakeFloor, racer.speed - 22.0 * brakeIn * dt);
    } else if (throttleIn > 0.05) {
      racer.speed = Math.min(brakeFloor, racer.speed + PHYSICS.ACCEL * 0.6 * throttleIn * dt);
    }
  } else if (throttleIn > 0.05) {
    if (racer.speed < maxSpeed) {
      const accelBoost = racer.speed < 22 ? 1.35 : 1.0;
      racer.speed = Math.min(
        maxSpeed,
        racer.speed + PHYSICS.ACCEL * accelScale * accelBoost * throttleIn * dt
      );
    } else {
      // Gentle bleed-down when exiting a boost or entering snow
      const dragRate = offroadPenalty ? 26.0 : 11.5;
      racer.speed = Math.max(maxSpeed, racer.speed - dragRate * dt);
    }
  } else if (brakeIn > 0.05) {
    if (racer.speed > 0.6) {
      racer.brakeHoldTimer = 0;
      racer.speed = Math.max(0, racer.speed - PHYSICS.BRAKE_DECEL * brakeIn * dt);
    } else {
      // Section 04: Require 0.3s continuous brake when nearly stopped before reverse engages
      racer.brakeHoldTimer = (racer.brakeHoldTimer || 0) + dt;
      if (racer.brakeHoldTimer >= 0.3) {
        racer.speed = Math.max(PHYSICS.REVERSE_MAX, racer.speed - PHYSICS.BRAKE_DECEL * 0.65 * brakeIn * dt);
      } else {
        racer.speed = Math.max(0, racer.speed - PHYSICS.BRAKE_DECEL * brakeIn * dt);
      }
    }
  } else {
    racer.brakeHoldTimer = 0;
    // Coasting deceleration
    if (racer.speed > 0) racer.speed = Math.max(0, racer.speed - PHYSICS.COAST_DECEL * dt);
    else if (racer.speed < 0) racer.speed = Math.min(0, racer.speed + PHYSICS.COAST_DECEL * dt);
  }

  // -------------------------------------------------------------------------
  // 4. True Free-Steering Angular Velocity, Progressive Curve & Curvature-Matched Drift
  // -------------------------------------------------------------------------
  const speedRatio = Math.min(1, Math.abs(racer.speed) / 12.0);
  const iceGrip = racer.onIce ? 0.84 : 1.0;
  const airSteerMult = racer.airborne ? 0.92 : 1.0;

  // Smooth input ramp (attack = 11.5, release = 16.5) + progressive precision curve (x^1.35)
  // Snappy, planted tire bite with zero mushy lag while keeping micro-taps silky!
  const prevSmooth = racer.smoothSteer || 0;
  const isReleasing = Math.abs(steerIn) < Math.abs(prevSmooth) || steerIn * prevSmooth < 0;
  const steerSmoothRate = isReleasing ? 16.5 : 11.5;
  racer.smoothSteer = prevSmooth + (steerIn - prevSmooth) * (1 - Math.exp(-steerSmoothRate * dt));
  if (Math.abs(steerIn) < 0.005 && Math.abs(racer.smoothSteer) < 0.005) {
    racer.smoothSteer = 0;
  }
  const curvedSteer =
    Math.sign(racer.smoothSteer) * Math.pow(Math.abs(racer.smoothSteer), 1.35);

  if (racer.drifting && !racer.airborne) {
    // Hold into the corner to tighten the drift, away from it to run wide
    const steerAligned = THREE.MathUtils.clamp(steerIn * racer.driftDir, -1, 1);
    const baseTurnRate =
      (steerAligned >= 0
        ? THREE.MathUtils.lerp(PHYSICS.DRIFT_RATE_NEUTRAL, PHYSICS.DRIFT_RATE_IN, steerAligned)
        : THREE.MathUtils.lerp(PHYSICS.DRIFT_RATE_NEUTRAL, PHYSICS.DRIFT_RATE_OUT, -steerAligned)) *
      driftSpeedScale(racer.speed);

    // Brake-drifting tightens turn radius by +24% for 200cc hairpins
    const brakeTurnMult = brakeIn > 0.08 ? 1 + 0.24 * brakeIn : 1.0;
    const targetDriftRate = racer.driftDir * baseTurnRate * brakeTurnMult * iceGrip * speedRatio;
    const driftResponse = racer.onIce ? 8.0 : 12.0;

    racer.steerRate += (targetDriftRate - racer.steerRate) * Math.min(1, dt * driftResponse);
    racer.heading += racer.steerRate * dt;
  } else {
    const revSign = racer.speed >= -0.1 ? 1 : -1;
    const targetSteerRate =
      curvedSteer * steerMaxRate(racer.speed) * speedRatio * iceGrip * airSteerMult * revSign;

    // Tight, planted MK8 tire bite: crisp attack (20.0) & release (25.0)
    const isSteering = Math.abs(steerIn) > 0.03;
    let responseRate;
    if (racer.driftReleaseTimer > 0) {
      responseRate = racer.onIce ? 13.0 : 22.0;
    } else if (isSteering) {
      responseRate = racer.onIce ? 11.0 : 20.0;
    } else {
      responseRate = racer.onIce ? 12.5 : 25.0;
    }

    racer.steerRate += (targetSteerRate - racer.steerRate) * Math.min(1, dt * responseRate);
    racer.heading += racer.steerRate * dt;

    // Subtle front-wheel caster self-alignment for composed straight-line stability
    if (
      Math.abs(steerIn) < 0.04 &&
      !racer.drifting &&
      !racer.airborne &&
      Math.abs(racer.heading) < 0.42
    ) {
      racer.heading -= racer.heading * Math.min(1, 1.25 * dt * speedRatio);
    }
  }

  // Toggleable Smart Steering (MK8 Golden Antenna for young/casual family members)
  // Kid-proof guidance for Star Cannons, Broken-Road Bypass Bridges, Split Center Voids & Cliffs!
  racer.smartSteerActive = false;
  if (racer.smartSteer && racer.speed > 4.0 && !racer.airborne) {
    const lookAheadLat = racer.lat + racer.speed * Math.sin(racer.heading) * 0.34;
    const lookAheadT = wrapT(racer.t + (racer.speed * Math.cos(racer.heading) * 0.34) / track.totalLength);
    sampleTrackDyn(track, lookAheadT, _sampleLook);
    const lookRoadHW = _sampleLook.roadHW ?? roadHWBefore;
    const candidateSide = Math.sign(Math.abs(lookAheadLat) > Math.abs(racer.lat) ? lookAheadLat : racer.lat) || 1;
    const cliffSideOpen =
      !isWallPresentAt(track, racer.t, candidateSide) ||
      !isWallPresentAt(track, lookAheadT, candidateSide);

    let alignedWithMushroom = false;
    if (cliffSideOpen && Array.isArray(track.mushrooms) && track.mushrooms.length > 0) {
      for (let i = 0; i < track.mushrooms.length; i++) {
        const m = track.mushrooms[i];
        let dT = m.t - racer.t;
        if (dT < -0.5) dT += 1;
        if (dT > 0.5) dT -= 1;
        const dS = dT * track.totalLength;
        if (dS >= -2.5 && dS <= 46 && Math.sign(m.lat) === candidateSide) {
          const projectedLat =
            racer.lat + Math.tan(racer.heading) * Math.max(0, dS);
          const mRad = (m.radius || 2.2) + 2.4;
          if (Math.abs(projectedLat - m.lat) <= mRad) {
            alignedWithMushroom = true;
            break;
          }
        }
      }
    }

    let handledSmartGuide = false;

    // Check 1: Required Star Cannon Guide
    if (Array.isArray(track.cannons) && track.cannons.length > 0) {
      for (let i = 0; i < track.cannons.length; i++) {
        const c = track.cannons[i];
        if (!c) continue;
        let dT = c.t - racer.t;
        if (dT < -0.5) dT += 1;
        if (dT > 0.5) dT -= 1;
        if (dT >= -0.002 && dT <= 0.055) {
          const errLat = (c.lat ?? 0) - racer.lat;
          const wantH = THREE.MathUtils.clamp(errLat * 0.14, -0.52, 0.52);
          racer.heading += (wantH - racer.heading) * Math.min(1, 5.2 * dt);
          racer.smartSteerActive = true;
          handledSmartGuide = true;
          break;
        }
      }
    }

    // Check 2: Broken-Road Safe Bypass Bridge Guide
    if (!handledSmartGuide && !alignedWithMushroom && Array.isArray(track.roadGaps) && track.roadGaps.length > 0) {
      for (let i = 0; i < track.roadGaps.length; i++) {
        const g = track.roadGaps[i];
        if (!g || g.sideSafeMin == null || g.sideSafeMax == null) continue;
        let dStart = g.tStart - racer.t;
        if (dStart < -0.5) dStart += 1;
        if (dStart > 0.5) dStart -= 1;
        if (isInTRange(racer.t, g.tStart, g.tEnd) || (dStart > 0 && dStart <= 0.062)) {
          const bridgeCenter = (g.sideSafeMin + g.sideSafeMax) * 0.5;
          const errLat = bridgeCenter - racer.lat;
          const wantH = THREE.MathUtils.clamp(errLat * 0.14, -0.52, 0.52);
          racer.heading += (wantH - racer.heading) * Math.min(1, 5.0 * dt);
          racer.smartSteerActive = true;
          handledSmartGuide = true;
          break;
        }
      }
    }

    // Check 3: Split Highway Center-Void Guard
    if (!handledSmartGuide && Array.isArray(track.splitZones) && track.splitZones.length > 0) {
      for (let i = 0; i < track.splitZones.length; i++) {
        const sz = track.splitZones[i];
        if (!sz) continue;
        let dStart = sz.tStart - racer.t;
        if (dStart < -0.5) dStart += 1;
        if (dStart > 0.5) dStart -= 1;
        const splitHWHere =
          typeof track.getSplitHalfWidthAt === 'function'
            ? track.getSplitHalfWidthAt(isInTRange(racer.t, sz.tStart, sz.tEnd) ? racer.t : sz.tStart + (sz.fade || 0.018))
            : getSplitHalfWidthAt(track.splitZones, isInTRange(racer.t, sz.tStart, sz.tEnd) ? racer.t : sz.tStart + (sz.fade || 0.018));
        const activeSplitHW = Math.max(splitHWHere, isInTRange(racer.t, sz.tStart, sz.tEnd) ? 0 : (sz.gapHW || 0) * 0.5);
        const nearSplit = isInTRange(racer.t, sz.tStart, sz.tEnd) || (dStart > 0 && dStart <= 0.048);
        if (nearSplit && activeSplitHW > 0.1 && (Math.abs(racer.lat) < activeSplitHW + 1.6 || Math.abs(lookAheadLat) < activeSplitHW + 1.2)) {
          const safeSide = racer.lat >= 0 ? 1 : -1;
          const targetLat = safeSide * (activeSplitHW + 3.2);
          const errLat = targetLat - racer.lat;
          const wantH = THREE.MathUtils.clamp(errLat * 0.14, -0.52, 0.52);
          racer.heading += (wantH - racer.heading) * Math.min(1, 4.8 * dt);
          racer.smartSteerActive = true;
          handledSmartGuide = true;
          break;
        }
      }
    }

    // Check 4: Outer Cliff & Road Edge Guard
    if (!handledSmartGuide && cliffSideOpen && !alignedWithMushroom) {
      const cliffGuardStart = roadHWBefore - 2.85;
      const pastGuard = Math.abs(racer.lat) - cliffGuardStart;
      const projectedPastCliff = Math.abs(lookAheadLat) - (lookRoadHW - 1.2);
      if (pastGuard > 0 || projectedPastCliff > 0) {
        const urgency = THREE.MathUtils.clamp(
          Math.max(pastGuard / 2.2, projectedPastCliff / 2.4),
          0,
          1
        );
        if (racer.heading * candidateSide > -0.28) {
          racer.heading -= candidateSide * urgency * 3.6 * dt;
          racer.smartSteerActive = urgency > 0.05;
        }
      }
    } else if (!handledSmartGuide && !cliffSideOpen) {
      const edgeStart = roadHWBefore - 1.85;
      const pastEdge = Math.abs(racer.lat) - edgeStart;
      const projectedPast = Math.abs(lookAheadLat) - (lookRoadHW - 0.75);

      if (pastEdge > 0 || projectedPast > 0) {
        const side = Math.sign(pastEdge > 0 ? racer.lat : lookAheadLat) || 1;
        const urgency = THREE.MathUtils.clamp(
          Math.max(pastEdge / 3.0, projectedPast / 3.4),
          0,
          1
        );
        // Gently nudge heading inward only if pointing outward or still on the shoulder
        if (racer.heading * side > -0.22) {
          racer.heading -= side * urgency * 2.15 * dt;
          racer.smartSteerActive = urgency > 0.08;
        }
      }
    }
  }

  // Wide heading bounds preserve full corner freedom while preventing spline reversal
  racer.heading = THREE.MathUtils.clamp(racer.heading, -1.22, 1.22);

  // -------------------------------------------------------------------------
  // 5. Advance Along Spline, World-Space Curvature Inertia, Walls, Mushrooms, Rings, Pads & Ramps
  // -------------------------------------------------------------------------
  advanceAlongTrack(racer, track, dt, raceTime, events);

  // Mega-Cannon Launch Pads (checked before road-gap drop so edge cannons launch cleanly!)
  if (checkCannonTrigger(racer, track, resolvedSpeedMult, events)) {
    updateWorldPose(racer, track);
    return events;
  }

  // Giant Bouncy Polka-Dot Mushrooms (grounded OR descending mid-air!)
  let bouncedOnMushroom = false;
  if (
    racer.mushroomCooldown <= 0 &&
    Array.isArray(track.mushrooms) &&
    track.mushrooms.length > 0 &&
    racer.airVelY <= 4.0 &&
    racer.airY >= -2.5
  ) {
    for (let i = 0; i < track.mushrooms.length; i++) {
      const m = track.mushrooms[i];
      if (!m) continue;
      const capH = m.capHeight ?? 1.2;
      if (racer.airY > capH + 2.2) continue;

      let dT = racer.t - m.t;
      if (dT > 0.5) dT -= 1;
      if (dT < -0.5) dT += 1;
      const dS = dT * track.totalLength;
      const dLat = racer.lat - m.lat;
      const hitRadius = (m.radius ?? 2.0) + 1.15;

      if (dS * dS + dLat * dLat <= hitRadius * hitRadius) {
        if (racer.drifting) {
          releaseDrift(racer, events);
        }
        // If landing a chained trick straight onto another mushroom, reward it first!
        if (racer.trickActive) {
          racer.trickActive = false;
          racer.trickProgress = 0;
          applyBoost(racer, 0.75, 14, 2, false);
          events.push({ type: 'trick_land', racer });
        }

        // Section 08: Solve vertical impulse & bounded forward carry when targeting next rescue net!
        let launchVy = m.bounceVel ?? 21.5;
        let carrySpeed = Math.max(racer.speed, 38 * resolvedSpeedMult);
        if (typeof m.nextT === 'number' && typeof m.targetFlightTime === 'number') {
          const T = Math.max(0.45, m.targetFlightTime);
          const nextH = m.nextCapHeight ?? 0;
          const curH = m.capHeight ?? 0;
          const dy = nextH - curH;
          launchVy = (dy + 0.5 * PHYSICS.GRAVITY * T * T) / T;
          let hopDT = m.nextT - m.t;
          if (hopDT < -0.5) hopDT += 1;
          if (hopDT > 0.5) hopDT -= 1;
          const hopDist = hopDT * track.totalLength;
          // Inside-lane scaling along curved bridge matches advanceAlongTrack!
          const laneScale = THREE.MathUtils.clamp(1 - racer.lat * _sampleBefore.curvature, 0.72, 1.35);
          carrySpeed = (hopDist * laneScale) / T;
          racer.netFlightTimer = T;
          // Preserve driver's entry excess speed reward for safe exit!
          racer.netSavedExitSpeed = Math.max(racer.netSavedExitSpeed || 0, racer.speed);
        } else {
          racer.netFlightTimer = 0;
        }

        racer.hopTimer = 0;
        racer.pendingDriftDir = 0;
        racer.airVelY = launchVy;
        racer.airborne = true;
        racer.airY = Math.max(racer.airY, (m.capHeight ?? 0.8) + 0.25);
        racer.hopY = racer.airY;
        racer.speed = carrySpeed;
        racer.rampWindowTimer = 0.36;
        racer.mushroomCooldown = 0.25;
        racer.trickActive = false;
        racer.trickProgress = 0;
        racer.offRoad = false;
        bouncedOnMushroom = true;

        if (typeof track.animateMushroomBounce === 'function') {
          track.animateMushroomBounce(i);
        }
        events.push({ type: 'mushroom_bounce', racer, mushroomIndex: i, isGreen: Boolean(m.isGreen) });

        // Fresh trick press on take-off changes animation & landing reward WITHOUT making net bounce overshoot!
        if (trickJustPressed || driftJustPressed || racer.trickBufferTimer > 0) {
          racer.trickActive = true;
          racer.trickType = Math.floor(Math.random() * 3);
          racer.trickProgress = 0;
          if (typeof m.nextT !== 'number') {
            racer.airVelY += 2.2;
          }
          racer.rampWindowTimer = 0;
          racer.trickBufferTimer = 0;
          events.push({ type: 'trick', racer, trickType: racer.trickType });
        }
        break;
      }
    }
  }

  // Open Cliff Abyss & Broken Road Gap Drop-Off check (only if not saved by a bouncy mushroom!)
  const overAbyssAfter = isOverAbyssAt(track, racer.t, racer.lat, _sampleAfter);
  if (!bouncedOnMushroom && !racer.airborne && overAbyssAfter) {
    racer.airborne = true;
    racer.airVelY = 0;
    racer.hopTimer = 0;
    racer.pendingDriftDir = 0;
    racer.drifting = false;
    racer.driftDir = 0;
    racer.driftCharge = 0;
    racer.driftTier = 0;
    racer.driftReleaseTimer = 0;
    racer.offRoad = false;
    racer.onIce = false;
    racer.onWater = false;
  }

  // 3D Aerial Boost Rings
  if (
    racer.boostRingCooldown <= 0 &&
    Array.isArray(track.boostRings) &&
    track.boostRings.length > 0
  ) {
    for (let i = 0; i < track.boostRings.length; i++) {
      const ring = track.boostRings[i];
      if (!ring) continue;
      let dT = Math.abs(racer.t - ring.t);
      if (dT > 0.5) dT = 1 - dT;
      if (
        dT < 4.5 / track.totalLength &&
        Math.abs(racer.lat - ring.lat) < (ring.radius || 2.8) + 1.0
      ) {
        applyBoost(racer, 1.35, 22.0, 2, true);
        racer.boostRingCooldown = 0.8;
        events.push({ type: 'boost_ring', racer, ringIndex: i });
        break;
      }
    }
  }

  // Boost pad detection (only when grounded)
  if (!racer.airborne && racer.boostPadCooldown <= 0 && track.boostPads) {
    for (let i = 0; i < track.boostPads.length; i++) {
      const pad = track.boostPads[i];
      let dT = Math.abs(racer.t - pad.t);
      if (dT > 0.5) dT = 1 - dT;
      if (dT <= pad.halfT && Math.abs(racer.lat - pad.lat) <= pad.halfW) {
        applyBoost(racer, 1.15, 22.0, 2, false);
        racer.boostPadCooldown = 0.75;
        events.push({ type: 'boost_pad', racer });
        break;
      }
    }
  }

  // Jump Ramp detection (when grounded)
  if (!racer.airborne && racer.rampCooldown <= 0 && track.ramps && track.ramps.length > 0 && racer.speed > 12) {
    for (let i = 0; i < track.ramps.length; i++) {
      const ramp = track.ramps[i];
      let dT = Math.abs(racer.t - ramp.t);
      if (dT > 0.5) dT = 1 - dT;
      const halfT = ramp.halfT || 0.008;
      const halfW = ramp.halfW || 3.0;
      if (dT <= halfT && Math.abs(racer.lat - ramp.lat) <= halfW) {
        if (racer.drifting) {
          releaseDrift(racer, events);
        }
        racer.hopTimer = 0;
        racer.pendingDriftDir = 0;
        racer.airVelY = ramp.launchVel || 15.5;
        racer.airborne = true;
        racer.airY = Math.max(racer.airY, 0.08);
        racer.hopY = racer.airY;
        racer.rampWindowTimer = 0.38;
        racer.rampCooldown = 0.65;
        racer.trickActive = false;
        racer.trickProgress = 0;
        events.push({ type: 'ramp_launch', racer });

        // Frame-perfect OR buffered MK8 trick tap right at the ramp lip!
        if (trickJustPressed || driftJustPressed || racer.trickBufferTimer > 0) {
          racer.trickActive = true;
          racer.trickType = Math.floor(Math.random() * 3);
          racer.trickProgress = 0;
          racer.airVelY += 2.2;
          racer.rampWindowTimer = 0;
          racer.trickBufferTimer = 0;
          events.push({ type: 'trick', racer, trickType: racer.trickType });
        }
        break;
      }
    }
  }

  // Interactive Track Hazard Collisions (penguins, rolling snowballs, drifting ornaments)
  if (
    (racer.airY || 0) >= -0.6 &&
    (racer.airY || 0) < 1.2 &&
    Array.isArray(track.hazards) &&
    track.hazards.length > 0
  ) {
    for (let i = 0; i < track.hazards.length; i++) {
      const hazard = track.hazards[i];
      if (!hazard || hazard.active === false || (hazard.knockedTimer || 0) > 0) continue;
      if (hazard.perRacerCooldowns && (hazard.perRacerCooldowns.get(racer.id) || 0) > 0) continue;
      let dT = Math.abs(racer.t - hazard.t);
      if (dT > 0.5) dT = 1 - dT;
      const rad = hazard.radius || 1.2;
      if (
        dT < (rad + 1.1) / track.totalLength &&
        Math.abs(racer.lat - hazard.lat) < rad + 0.95
      ) {
        if (racer.starTimer > 0) {
          // Star invincibility knocks the hazard visibly out of the way (1.5s recovery)!
          hazard.knockedTimer = 1.5;
          hazard.hitCooldown = 1.5;
          const pushDir = hazard.lat >= racer.lat ? 1 : -1;
          const wallHWAfter = _sampleAfter.wallHW ?? track.wallHalfWidth;
          hazard.lat = THREE.MathUtils.clamp(
            hazard.lat + pushDir * 3.5,
            -(wallHWAfter - 1.2),
            wallHWAfter - 1.2
          );
          events.push({ type: 'hazard_knock', racer, hazard });
        } else if (triggerSpinOut(racer, events)) {
          if (hazard.perRacerCooldowns) {
            hazard.perRacerCooldowns.set(racer.id, 1.4);
          }
          break;
        }
      }
    }
  }

  // Trigger ABYSS FALL if kart plunged deep below the cliff/mushroom deck!
  if (racer.airY < -4.2) {
    triggerAbyssFall(racer, events);
  }

  // Wrong-Way Guard for kids & reversed karts
  const goingWrong =
    !racer.finished &&
    !racer.falling &&
    racer.respawnTimer <= 0 &&
    !racer.cannon &&
    racer.spinTimer <= 0 &&
    (racer.speed < -2.2 || (Math.abs(racer.heading) > 1.12 && racer.speed > 4.0));
  if (goingWrong) {
    racer.wrongWayTimer = (racer.wrongWayTimer || 0) + dt;
  } else {
    racer.wrongWayTimer = Math.max(0, (racer.wrongWayTimer || 0) - dt * 2.5);
  }
  racer.wrongWay = racer.wrongWayTimer > 0.55;

  updateWorldPose(racer, track);
  return events;
}

export function startSleighRide(racer) {
  racer.sleighTimer = PHYSICS.SLEIGH_DURATION;
  racer.shrinkTimer = 0;
  racer.spinTimer = 0;
  racer.stallTimer = 0;
  racer.drifting = false;
  racer.driftDir = 0;
  racer.driftCharge = 0;
  racer.driftTier = 0;
  racer.hopTimer = 0;
  racer.pendingDriftDir = 0;
  racer.trickActive = false;
  racer.trickProgress = 0;
  racer.airborne = false;
  racer.airVelY = 0;
  racer.netFlightTimer = 0;
  racer.netSavedExitSpeed = 0;
  racer.slideVel = 0;
}

function isUnsafeToLand(track, t) {
  const gaps = track?.roadGaps || [];
  for (let i = 0; i < gaps.length; i++) {
    const g = gaps[i];
    // Leave a run-off after the gap, and never stop on the lip just before it
    if (g && isInTRange(t, g.tStart - 40 / track.totalLength, g.tEnd + 8 / track.totalLength)) return true;
  }
  return false;
}

/** Fly the racing line on autopilot, weaving round monuments and split roads. */
function stepSleighRide(racer, track, dt, raceTime, speedMult, events) {
  racer.sleighTimer = Math.max(0, racer.sleighTimer - dt);
  // Keep going until there is road underneath to land on
  if (racer.sleighTimer <= 0.02 && isUnsafeToLand(track, racer.t)) racer.sleighTimer = 0.02;

  const targetSpeed = PHYSICS.SLEIGH_SPEED * speedMult;
  racer.speed += (targetSpeed - racer.speed) * Math.min(1, dt * 5);
  racer.steerRate = 0;
  racer.smoothSteer = 0;
  racer.offRoad = false;
  racer.onIce = false;
  racer.onWater = false;
  racer.wrongWay = false;
  racer.wrongWayTimer = 0;
  racer.smartSteerActive = false;

  let targetLat = racer.lat * 0.6;
  const side = racer.lat >= 0 ? 1 : -1;
  const L = track.totalLength;
  const ahead = (t) => {
    let d = t - racer.t;
    if (d < -0.5) d += 1;
    if (d > 0.5) d -= 1;
    return d * L;
  };
  (track.pillars || []).forEach((p) => {
    const d = ahead(p.t);
    if (d > -8 && d < 110) targetLat = (p.lat || 0) + side * ((p.radius || 2) + 3.6);
  });
  (track.splitZones || []).forEach((sz) => {
    const d = ahead(sz.tStart);
    if ((d > 0 && d < 110) || isInTRange(racer.t, sz.tStart, sz.tEnd)) {
      targetLat = side * Math.max((sz.gapHW || 0) + 3.8, Math.abs(targetLat));
    }
  });
  racer.lat += THREE.MathUtils.clamp((targetLat - racer.lat) * 2.5, -16, 16) * dt;

  const rise = Math.min(1, (PHYSICS.SLEIGH_DURATION - racer.sleighTimer) / 0.35);
  const settle = Math.min(1, racer.sleighTimer / 0.3);
  racer.airY = PHYSICS.SLEIGH_HEIGHT * Math.min(rise, isUnsafeToLand(track, racer.t) ? 1 : settle);
  racer.hopY = racer.airY;

  sampleTrackDyn(track, racer.t, _sampleBefore);
  racer.heading = 0;
  advanceAlongTrack(racer, track, dt, raceTime, events);
  racer.heading = 0;

  if (racer.sleighTimer <= 0) {
    racer.airY = 0;
    racer.hopY = 0;
    racer.airborne = false;
    racer.invulnTimer = Math.max(racer.invulnTimer, 1.2);
    applyBoost(racer, 0.9, 16, 2, true);
    events.push({ type: 'sleigh_end', racer });
  }
}

function checkCannonTrigger(racer, track, resolvedSpeedMult, events) {
  if (
    racer.airborne ||
    racer.cannon ||
    racer.falling ||
    racer.respawnTimer > 0 ||
    !Array.isArray(track.cannons) ||
    track.cannons.length === 0
  ) {
    return false;
  }
  for (let i = 0; i < track.cannons.length; i++) {
    const c = track.cannons[i];
    if (!c) continue;
    const halfT = c.halfT ?? 0.012;
    const halfW = c.halfW ?? 4.5;
    let dT = Math.abs(racer.t - c.t);
    if (dT > 0.5) dT = 1 - dT;
    if (dT <= halfT && Math.abs(racer.lat - (c.lat ?? 0)) <= halfW) {
      const duration = c.duration || 1.65;
      const peakHeight = c.peakHeight || 28;
      racer.drifting = false;
      racer.driftDir = 0;
      racer.driftCharge = 0;
      racer.driftTier = 0;
      racer.driftReleaseTimer = 0;
      racer.spinTimer = 0;
      racer.stallTimer = 0;
      racer.hopTimer = 0;
      racer.pendingDriftDir = 0;
      racer.rampWindowTimer = 0;
      racer.drafting = false;
      racer.slipstreamTimer = 0;
      racer.steerRate = 0;
      racer.smoothSteer = 0;
      racer.offRoad = false;
      racer.onIce = false;
      racer.onWater = false;
      racer.smartSteerActive = false;
      racer.heading = 0;
      racer.speed = 64 * resolvedSpeedMult;
      racer.airborne = true;
      racer.airVelY = 0;
      racer.airY = 0;
      racer.hopY = 0;
      racer.trickActive = true;
      racer.trickType = 1;
      racer.trickProgress = 0;
      racer.invulnTimer = Math.max(racer.invulnTimer, duration + 0.5);
      racer.cannon = {
        startT: racer.t,
        startLat: racer.lat,
        targetT: c.targetT,
        targetLat: c.targetLat ?? 0,
        elapsed: 0,
        duration,
        peakHeight,
      };
      events.push({ type: 'cannon_launch', racer });
      return true;
    }
  }
  return false;
}

function resolvePillarCollisions(racer, track, wallHW, events) {
  if (
    (racer.airY || 0) >= 3.5 ||
    racer.cannon ||
    !Array.isArray(track.pillars) ||
    track.pillars.length === 0
  ) {
    return;
  }

  for (let i = 0; i < track.pillars.length; i++) {
    const p = track.pillars[i];
    if (!p) continue;
    const pLat = p.lat || 0;
    const minDist = (p.radius || 2.0) + 1.15;

    let dT = racer.t - p.t;
    if (dT > 0.5) dT -= 1;
    if (dT < -0.5) dT += 1;
    const dS = dT * track.totalLength;
    const dLat = racer.lat - pLat;
    const distSq = dS * dS + dLat * dLat;

    if (distSq < minDist * minDist) {
      const dist = Math.sqrt(distSq);
      let nS;
      let nLat;
      let side;
      if (dist > 1e-4) {
        nS = dS / dist;
        nLat = dLat / dist;
        side = nLat !== 0 ? Math.sign(nLat) : (racer.heading >= 0 ? 1 : -1);
      } else {
        side = racer.heading >= 0 ? 1 : -1;
        nS = 0;
        nLat = side;
      }

      // Break dead-center front-face symmetry so the kart glides smoothly around the monument
      const pushDist = minDist + 0.04;
      const lateralBias = Math.abs(nLat) < 0.25 && nS < 0 ? side * 0.28 : 0;
      racer.t = wrapT(p.t + (nS * pushDist) / track.totalLength);
      racer.lat = pLat + nLat * pushDist + lateralBias;

      // Respect outer guardrail if present on the side we pushed toward
      const maxLat = wallHW - 0.85;
      if (Math.abs(racer.lat) > maxLat && isWallPresentAt(track, racer.t, Math.sign(racer.lat))) {
        racer.lat = Math.sign(racer.lat) * (maxLat - 0.05);
      }

      // Gently deflect heading tangent to the pillar side
      if (nS < 0.15) {
        const tangentHeading = THREE.MathUtils.clamp(
          side * Math.max(0.24, -nS * 0.58),
          -0.65,
          0.65
        );
        racer.heading = THREE.MathUtils.lerp(racer.heading, tangentHeading, 0.55);
      } else if (racer.heading * side < 0) {
        racer.heading *= 0.4;
      }

      racer.steerRate *= 0.35;
      if ((racer.wallSoundCooldown || 0) <= 0) {
        racer.speed *= 0.88;
        racer.wallSoundCooldown = 0.35;
        events.push({ type: 'wall_bounce', racer });
      }
    }
  }
}

let _finishOrderCounter = 0;
export function resetFinishOrder() {
  _finishOrderCounter = 0;
}

function updateProgressAndCheckpoints(racer, prevT, track, raceTime, dt, events, swept = false) {
  // Starting grid lies behind the finish line (t ~ 0.992). First forward crossing begins Lap 1 & never completes a lap.
  if (!racer.crossedStartLine && prevT > 0.80 && racer.t < 0.20) {
    racer.crossedStartLine = true;
    racer.lapStartTime = raceTime;
  }

  if (swept) {
    if (
      racer.checkpoint === 0 &&
      ((racer.t >= 0.20 && racer.t < 0.48) || forwardSpanContains(prevT, racer.t, 0.25))
    ) {
      racer.checkpoint = 1;
    }
    if (
      racer.checkpoint === 1 &&
      ((racer.t >= 0.46 && racer.t < 0.74) || forwardSpanContains(prevT, racer.t, 0.50))
    ) {
      racer.checkpoint = 2;
    }
    if (
      racer.checkpoint === 2 &&
      ((racer.t >= 0.72 && racer.t < 0.96) || forwardSpanContains(prevT, racer.t, 0.75))
    ) {
      racer.checkpoint = 3;
    }
  } else if (racer.checkpoint === 0 && racer.t >= 0.20 && racer.t < 0.48) {
    racer.checkpoint = 1;
  } else if (racer.checkpoint === 1 && racer.t >= 0.46 && racer.t < 0.74) {
    racer.checkpoint = 2;
  } else if (racer.checkpoint === 2 && racer.t >= 0.72 && racer.t < 0.96) {
    racer.checkpoint = 3;
  }

  racer.lastSector = racer.checkpoint;

  // Lap wrap detection with intra-step crossing time interpolation!
  if (racer.checkpoint === 3 && prevT > 0.82 && racer.t < 0.22) {
    const wrappedSpan = (1 - prevT) + racer.t;
    const crossFrac = wrappedSpan > 1e-6 ? THREE.MathUtils.clamp((1 - prevT) / wrappedSpan, 0, 1) : 1;
    const crossTime = Math.max(0, raceTime - Math.max(0, dt || 0) * (1 - crossFrac));
    const lapDuration = Math.max(0, crossTime - (racer.lapStartTime || 0));
    if (!racer.finished && lapDuration > 0.5) {
      if (!Array.isArray(racer.lapTimes)) racer.lapTimes = [];
      racer.lapTimes.push(lapDuration);
      if (racer.bestLap === null || racer.bestLap === undefined || lapDuration < racer.bestLap) {
        racer.bestLap = lapDuration;
      }
      racer.lapStartTime = crossTime;
    }

    racer.lap += 1;
    racer.checkpoint = 0;
    racer.lastSector = 0;

    if (!racer.finished && racer.lap > track.laps) {
      racer.finished = true;
      racer.finishTime = crossTime;
      racer.finishOrder = ++_finishOrderCounter;
      events.push({ type: 'finish', racer, lapTime: lapDuration });
    } else if (!racer.finished) {
      events.push({
        type: 'lap',
        racer,
        lap: racer.lap,
        finalLap: racer.lap === track.laps,
        lapTime: lapDuration,
      });
    }
  }

  // Continuous progress for accurate real-time rankings (never reward reversing over the start line)
  if (racer.lap === 1 && racer.checkpoint === 0 && racer.t > 0.80) {
    racer.totalProgress = racer.t - 1;
  } else {
    racer.totalProgress = (racer.lap - 1) + racer.t;
  }
  racer.unwrappedProgress = racer.totalProgress;
}

function advanceAlongTrack(racer, track, dt, raceTime, events) {
  const prevT = racer.t;
  const dsForward = racer.speed * Math.cos(racer.heading) * dt;
  const dLat = racer.speed * Math.sin(racer.heading) * dt;

  // Inside-lane apex advantage: cutting the inside of a turn covers more spline t!
  const laneScale = THREE.MathUtils.clamp(1 - racer.lat * _sampleBefore.curvature, 0.52, 1.65);
  const dtSpline = dsForward / (track.totalLength * laneScale);

  racer.t = wrapT(racer.t + dtSpline);
  racer.lat += dLat + (racer.slideVel || 0) * dt;
  racer.slideVel = (racer.slideVel || 0) * Math.exp(-5.5 * dt);
  if (Math.abs(racer.slideVel) < 0.05) racer.slideVel = 0;

  // Full world-space curvature inertia: corners demand genuine steering/drifting!
  sampleTrackDyn(track, racer.t, _sampleAfter);
  const dotR = _sampleAfter.tangent.dot(_sampleBefore.right);
  const dotF = _sampleAfter.tangent.dot(_sampleBefore.tangent);
  const trackTurn = Math.atan2(dotR, dotF);
  racer.heading -= trackTurn * 0.96;
  racer.heading = THREE.MathUtils.clamp(racer.heading, -1.22, 1.22);

  // Smooth wall gliding where a wall exists; open cliffs/abyss let karts fly freely!
  const wallHWAfter = _sampleAfter.wallHW ?? track.wallHalfWidth;
  const maxLat = wallHWAfter - 0.85;
  if (Math.abs(racer.lat) > maxLat) {
    const wallSign = Math.sign(racer.lat);
    const wallPresent = isWallPresentAt(track, racer.t, wallSign);
    if (wallPresent && (racer.airY || 0) >= -1.4) {
      const impactHeading = racer.heading * wallSign;
      racer.lat = wallSign * (maxLat - 0.05);
      // Slide gently parallel/inward along the guardrail
      racer.heading = -wallSign * Math.max(0.06, Math.abs(racer.heading) * 0.25);
      racer.steerRate *= 0.25;
      if (impactHeading > 0.22) {
        racer.speed *= 0.91;
        if ((racer.wallSoundCooldown || 0) <= 0) {
          racer.wallSoundCooldown = 0.35;
          events.push({ type: 'wall_bounce', racer });
        }
      } else {
        // Soft guardrail graze keeps speed flowing smoothly without grinding to a halt
        racer.speed *= Math.max(0.91, 1 - 1.2 * dt);
      }
      if (racer.drifting && racer.driftDir === wallSign) {
        // Gentle charge slowdown on wall brush without erasing player's drift tier
        racer.driftCharge = Math.max(0, racer.driftCharge - 0.35 * dt);
      }
    }
  }

  // Central split-path monuments / pillars
  resolvePillarCollisions(racer, track, wallHWAfter, events);

  // Quarter-lap checkpoint progression & lap tracking
  updateProgressAndCheckpoints(racer, prevT, track, raceTime, dt, events, false);
  // Signature 3-gate Lantern Run swept crossing check
  stepLanternRun(racer, prevT, track, events, applyBoost);
}

/**
 * Step Slipstream (Drafting) across all racers.
 * Staying 3.5..18 units directly behind another kart at speed builds a Slipstream Boost!
 */
export function stepSlipstream(racers, track, dt, events = []) {
  const minDT = 3.5 / track.totalLength;
  const maxDT = 18.0 / track.totalLength;

  for (let i = 0; i < racers.length; i++) {
    const a = racers[i];
    a.drafting = false;

    if (
      a.finished ||
      a.spinTimer > 0 ||
      a.stallTimer > 0 ||
      a.falling ||
      a.respawnTimer > 0 ||
      a.cannon ||
      a.sleighTimer > 0 ||
      a.speed <= 26
    ) {
      a.slipstreamTimer = Math.max(0, (a.slipstreamTimer || 0) - dt * 1.2);
      continue;
    }

    let draftTarget = null;
    for (let j = 0; j < racers.length; j++) {
      if (i === j) continue;
      const b = racers[j];
      if (b.speed < 12 || b.falling || b.respawnTimer > 0 || b.cannon) continue;

      let dT = b.t - a.t;
      if (dT < -0.5) dT += 1;
      if (dT > 0.5) dT -= 1;

      if (dT > minDT && dT < maxDT && Math.abs(b.lat - a.lat) < 2.2) {
        const splitHW =
          typeof track.getSplitHalfWidthAt === 'function'
            ? track.getSplitHalfWidthAt(a.t)
            : 0;
        if (splitHW > 0.3 && Math.sign(a.lat) !== Math.sign(b.lat)) continue;
        if (a.draftCooldown > 0 && a.lastDraftTargetId === b.id) continue;
        a.drafting = true;
        draftTarget = b.id;
        break;
      }
    }

    if (a.drafting) {
      a.lastDraftTargetId = draftTarget;
      a.slipstreamTimer = (a.slipstreamTimer || 0) + dt;
      if (a.slipstreamTimer >= PHYSICS.SLIPSTREAM_TIME) {
        applyBoost(a, 1.1, 15.0, 2, false);
        a.slipstreamTimer = 0;
        a.drafting = false;
        a.draftCooldown = PHYSICS.SLIPSTREAM_RECHARGE_DELAY || 0.4;
        events.push({ type: 'slipstream', racer: a });
      }
    } else {
      a.slipstreamTimer = Math.max(0, (a.slipstreamTimer || 0) - dt * 0.9);
    }
  }

  return events;
}

/**
 * Resolve elastic kart-to-kart bumps and Christmas Star knockouts.
 */
export function resolveKartCollisions(racers, track, dt = 1 / 60) {
  const events = [];
  const hitLenT = 2.6 / track.totalLength;
  const hitLat = 1.95;
  for (let i = 0; i < racers.length; i++) {
    if (racers[i].bumpCooldown > 0) racers[i].bumpCooldown -= dt;
  }

  for (let i = 0; i < racers.length; i++) {
    for (let j = i + 1; j < racers.length; j++) {
      const a = racers[i];
      const b = racers[j];

      if (
        a.falling ||
        a.respawnTimer > 0 ||
        a.cannon ||
        b.falling ||
        b.respawnTimer > 0 ||
        b.cannon
      ) continue;

      // Allow high-flying ramp jumps to cleanly clear karts underneath
      if (Math.abs((a.airY || 0) - (b.airY || 0)) > 1.8) continue;

      let dT = a.t - b.t;
      if (dT > 0.5) dT -= 1;
      if (dT < -0.5) dT += 1;

      if (Math.abs(dT) < hitLenT) {
        const dLat = a.lat - b.lat;
        if (Math.abs(dLat) < hitLat) {
          // Star knockout!
          const aPower = a.starTimer > 0 || a.sleighTimer > 0 || (b.shrinkTimer > 0 && !(a.shrinkTimer > 0));
          const bPower = b.starTimer > 0 || b.sleighTimer > 0 || (a.shrinkTimer > 0 && !(b.shrinkTimer > 0));
          if (aPower && !bPower) {
            if (triggerSpinOut(b, events, 'star', a.id)) {
              b.lat += (dLat >= 0 ? -1 : 1) * 2.1;
            }
            continue;
          }
          if (bPower && !aPower) {
            if (triggerSpinOut(a, events, 'star', b.id)) {
              a.lat += (dLat >= 0 ? 1 : -1) * 2.1;
            }
            continue;
          }

          // Clean elastic push apart laterally
          const overlap = (hitLat - Math.abs(dLat)) * 0.52;
          const pushSign = dLat >= 0 ? 1 : -1;
          a.lat += pushSign * overlap;
          b.lat -= pushSign * overlap;

          const relSpeed = Math.abs((a.speed || 0) - (b.speed || 0));
          const nudge = THREE.MathUtils.clamp(0.025 + relSpeed * 0.0025, 0.02, 0.06);
          a.heading += pushSign * nudge;
          b.heading -= pushSign * nudge;
          // Shoulder-barge: both karts bounce apart instead of grinding along together
          const shove = THREE.MathUtils.clamp(3.2 + relSpeed * 0.22, 3.2, 7.5);
          a.slideVel = pushSign * Math.max(shove, pushSign * (a.slideVel || 0));
          b.slideVel = -pushSign * Math.max(shove, -pushSign * (b.slideVel || 0));

          if (relSpeed > 3.0 && (a.bumpCooldown || 0) <= 0 && (b.bumpCooldown || 0) <= 0) {
            a.bumpCooldown = 0.35;
            b.bumpCooldown = 0.35;
            events.push({ type: 'kart_bump', a, b });
          }
        }
      }
    }
  }
  return events;
}

/**
 * Compute world position and orientation quaternion from spline state.
 */
export function updateWorldPose(racer, track) {
  const s = sampleTrack(track, racer.t, _sampleBefore);

  racer.worldPos
    .copy(s.pos)
    .addScaledVector(s.right, racer.lat)
    .addScaledVector(s.up, 0.04);

  _negTan.copy(s.tangent).negate();
  _basisMat.makeBasis(s.right, s.up, _negTan);
  _qTrack.setFromRotationMatrix(_basisMat);
  _qYaw.setFromAxisAngle(_upAxis, -racer.heading);
  racer.worldQuat.copy(_qTrack).multiply(_qYaw);
}

/**
 * Update live race positions (1..N), preserving finish order for finished racers.
 */
export function updateRaceStandings(racers) {
  const sorted = [...racers].sort((a, b) => {
    if (a.finished && b.finished) {
      const ta = a.finishTime ?? Infinity;
      const tb = b.finishTime ?? Infinity;
      if (Math.abs(ta - tb) > 1e-6) return ta - tb;
      return (a.finishOrder || 0) - (b.finishOrder || 0);
    }
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
  sorted.forEach((r, idx) => {
    r.rank = idx + 1;
  });
  return sorted;
}
