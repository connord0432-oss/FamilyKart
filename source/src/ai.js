import * as THREE from 'three';
import { sampleTrack } from './tracks.js';
import { PHYSICS, steerMaxRate, driftSpeedScale } from './physics.js';

const _sNow = {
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

const _sAhead = {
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

function forwardDT(targetT, fromT) {
  let dT = targetT - fromT;
  if (dT < -0.5) dT += 1;
  if (dT > 0.5) dT -= 1;
  return dT;
}

function wrapT(t) {
  let w = t % 1;
  if (w < 0) w += 1;
  return w;
}

function isInTRange(t, tStart, tEnd) {
  const wt = wrapT(t);
  const s = wrapT(tStart);
  const e = wrapT(tEnd);
  if (s <= e) return wt >= s && wt <= e;
  return wt >= s || wt <= e;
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

function isWallOpenAt(track, t, side) {
  if (typeof track.isWallPresent === 'function') {
    return !track.isWallPresent(wrapT(t), side);
  }
  if (!Array.isArray(track.abyssZones) || track.abyssZones.length === 0) return false;
  const wt = wrapT(t);
  for (let i = 0; i < track.abyssZones.length; i++) {
    const z = track.abyssZones[i];
    if (!z) continue;
    const startT = z.startT ?? z.t0 ?? z.fromT ?? 0;
    const endT = z.endT ?? z.t1 ?? z.toT ?? 0;
    const inRange =
      startT <= endT
        ? wt >= startT && wt <= endT
        : wt >= startT || wt <= endT;
    if (inRange && (z.side === 0 || z.side === side)) return true;
  }
  return false;
}

function getUpcomingOpenSides(track, t) {
  let leftOpen = false;
  let rightOpen = false;
  const offsets = [0, 0.018, 0.038];
  for (let i = 0; i < offsets.length; i++) {
    const sampleT = t + offsets[i];
    if (isWallOpenAt(track, sampleT, -1)) leftOpen = true;
    if (isWallOpenAt(track, sampleT, 1)) rightOpen = true;
  }
  return { leftOpen, rightOpen };
}

function getSpeedClassTuning(speedClass) {
  if (speedClass === '100cc') {
    return {
      skillScale: 0.96,
      trickBias: -0.15,
      driftThresholdMult: 1.18,
      reactionInterval: 0.30,
      rubberFloor: 0.76,
      rubberCeil: 1.1,
      paceShift: -1.2,
      bigTurboChance: 0.15,
      allowBrakeDrift: false,
    };
  }
  if (speedClass === '200cc') {
    return {
      skillScale: 1.0,
      trickBias: 0.12,
      driftThresholdMult: 0.88,
      reactionInterval: 0.12,
      rubberFloor: 0.84,
      rubberCeil: 1.10,
      paceShift: 0.8,
      bigTurboChance: 0.7,
      allowBrakeDrift: true,
    };
  }
  // Default: '150cc'
  return {
    skillScale: 1.0,
    trickBias: 0.0,
    driftThresholdMult: 1.0,
    reactionInterval: 0.20,
    rubberFloor: 0.80,
    rubberCeil: 1.13,
    paceShift: 0,
    bigTurboChance: 0.4,
    allowBrakeDrift: false,
  };
}

// Where each CPU likes to sit, in seconds ahead of (+) or behind (-) the human it is racing.
// Spreading them out keeps rivals both in front and in the mirrors. They only partly give way, so
// a slow driver still finds most of them in front and a quick one has to beat the first two.
const PACE_OFFSETS = [0.9, -0.2, -1.1, -2.1, -3.2, -4.5, -6.0];
const PACE_GIVE = 0.04; // change of speed for every second out of place
// When the humans are spread out, the last three go back to keep the slowest one company
const KEEP_COMPANY_FROM = 4;
const COMPANY_OFFSETS = [-0.8, -2.4, -4.0]; // slow drivers find them about three seconds further up than this
const COMPANY_GAP = 4; // seconds between first and last human

const AI_STYLES = ['late_braker', 'collector', 'glider', 'drafter'];

/**
 * Assign distinct, cup-stable racing personalities to each AI racer.
 */
export function initAIProfile(racer, index) {
  const skills = [1.0, 0.99, 0.98, 0.97, 0.96, 0.95, 0.94];
  const baseSkill = skills[index % skills.length];
  const style = AI_STYLES[index % AI_STYLES.length];
  racer.ai = {
    style,
    baseSkill,
    laneBias: style === 'late_braker' ? 2.6 : style === 'collector' ? 1.8 : ((index % 5) - 2) * 1.4,
    lanePhase: index * 1.37,
    driftEagerness: style === 'late_braker' ? 0.98 : (0.78 + (index % 3) * 0.12),
    reactionTimer: 0,
    heldSteer: 0,
    trickChance: THREE.MathUtils.clamp(0.58 + (baseSkill - 0.86) * 2.4, 0.55, 0.92),
    itemHoldTimer: 0,
    itemUseCooldown: 0,
    prevDrift: false,
    driftGoal: PHYSICS.TIER2_TIME + 0.08,
    paceOffset: PACE_OFFSETS[index % PACE_OFFSETS.length],
    trickDecided: false,
    willTrick: false,
    trickTriggerAt: 0.2,
  };
}

/**
 * Compute AI input + rubber-banding multiplier for a bot racer.
 * Uses MK8-style curvature feedforward, soft-drifting, jump-ramp tricks,
 * coin/pad seeking, bauble dodging, and smart usage of all 6 items.
 */
export function computeAIInput(
  racer,
  allRacers,
  track,
  itemManager,
  time,
  dt,
  speedClass = '150cc'
) {
  if (!racer.ai) initAIProfile(racer, racer.gridIndex || 0);
  const ai = racer.ai;
  const tuning = getSpeedClassTuning(speedClass);

  if (ai.itemUseCooldown > 0) {
    ai.itemUseCooldown = Math.max(0, ai.itemUseCooldown - dt);
  }

  // Neutral input while plummeting, soaring in a Star Cannon, or carried by Elf-Lakitu Rescue
  if (racer.falling || racer.respawnTimer > 0 || racer.cannon || racer.sleighTimer > 0) {
    ai.prevDrift = false;
    ai.trickDecided = false;
    ai.willTrick = false;
    return {
      input: {
        steer: 0,
        throttle: 0,
        brake: 0,
        drift: false,
        driftJustPressed: false,
        trickJustPressed: false,
        itemJustPressed: false,
        pauseJustPressed: false,
      },
      speedMultiplier: 1.0,
    };
  }

  // Sample current & upcoming curvature, dynamic road widths + open cliff/abyss zones
  sampleTrackDyn(track, racer.t, _sNow);
  sampleTrackDyn(track, racer.t + 0.032, _sAhead);
  const { leftOpen, rightOpen } = getUpcomingOpenSides(track, racer.t);
  const roadHW = _sNow.roadHW ?? track.roadHalfWidth;
  const aheadRoadHW = _sAhead.roadHW ?? roadHW;
  const safeWidth = Math.min(roadHW, aheadRoadHW);

  const upcomingCurve = _sAhead.curvature;
  const currentCurve = _sNow.curvature;
  const curveSignal = currentCurve * 0.55 + upcomingCurve * 0.45;

  // 1. Base racing line: hug apex on corners + organic variation on straights
  // Tightly clamp safe margins near open abyss cliffs so bots never suicide!
  const roadSafe = safeWidth - 2.15;
  const cliffSafeMargin = Math.min(roadSafe, Math.max(2.8, safeWidth - 3.6));
  const leftSafe = leftOpen ? -cliffSafeMargin : -roadSafe;
  const rightSafe = rightOpen ? cliffSafeMargin : roadSafe;

  let targetLat =
    Math.sin(time * 0.45 + ai.lanePhase) * 1.9 +
    ai.laneBias * 0.5 +
    THREE.MathUtils.clamp(curveSignal * 150, leftSafe * 0.72, rightSafe * 0.72);

  // Smoothly enjoy water flume currents (+18% speed bonus!)
  if (_sAhead.surface === 'water' || _sNow.surface === 'water') {
    targetLat *= 0.45;
  }
  if (Array.isArray(track.waterZones)) {
    for (let i = 0; i < track.waterZones.length; i++) {
      const wz = track.waterZones[i];
      if (!wz) continue;
      const dT = forwardDT(wz.t ?? wz.startT ?? 0, racer.t);
      if (dT > -0.01 && dT < 0.045 && typeof wz.lat === 'number') {
        targetLat = wz.lat;
        break;
      }
    }
  }

  // 2. Collect nearby Gold Coins when below max (10)
  const coinList = itemManager?.coins || track.coins;
  if (!racer.finished && (racer.coins || 0) < PHYSICS.MAX_COINS && Array.isArray(coinList)) {
    let bestCoinDist = 0.044;
    let bestCoinLat = null;
    for (let i = 0; i < coinList.length; i++) {
      const c = coinList[i];
      if (c.active === false) continue;
      const dT = forwardDT(c.t, racer.t);
      if (
        dT > 0.004 &&
        dT < bestCoinDist &&
        Math.abs(c.lat - racer.lat) < 4.5 &&
        c.lat >= leftSafe &&
        c.lat <= rightSafe
      ) {
        bestCoinDist = dT;
        bestCoinLat = c.lat;
      }
    }
    if (bestCoinLat !== null) {
      targetLat = bestCoinLat;
    }
  }

  // 3. Opportunistically aim for nearby Boost Pads (inside safe cliff bounds)
  if (Array.isArray(track.boostPads)) {
    for (let i = 0; i < track.boostPads.length; i++) {
      const pad = track.boostPads[i];
      const dT = forwardDT(pad.t, racer.t);
      if (
        dT > 0.004 &&
        dT < 0.048 &&
        Math.abs(pad.lat - racer.lat) < 5.8 &&
        pad.lat >= leftSafe &&
        pad.lat <= rightSafe
      ) {
        targetLat = pad.lat;
        break;
      }
    }
  }

  // 4. Aim for Jump Ramps to launch & perform aerial Tricks!
  if (!racer.finished && Array.isArray(track.ramps)) {
    for (let i = 0; i < track.ramps.length; i++) {
      const ramp = track.ramps[i];
      const dT = forwardDT(ramp.t, racer.t);
      if (
        dT > 0.005 &&
        dT < 0.056 &&
        Math.abs(ramp.lat - racer.lat) < 6.4 &&
        ramp.lat >= leftSafe &&
        ramp.lat <= rightSafe
      ) {
        targetLat = ramp.lat;
        break;
      }
    }
  }

  // 4b. High-skill bots occasionally commit to Bouncy Mushroom shortcuts (safe chaining!)
  let aimingMushroom = false;
  if (!racer.finished && Array.isArray(track.mushrooms) && track.mushrooms.length > 0) {
    let bestMushDT = racer.airborne ? 0.095 : 0.062;
    let bestMushLat = null;

    for (let i = 0; i < track.mushrooms.length; i++) {
      const m = track.mushrooms[i];
      if (!m) continue;
      const dT = forwardDT(m.t, racer.t);
      if (dT <= 0.002 || dT >= bestMushDT) continue;

      const isOuterAbyssMush = Math.abs(m.lat) > roadHW - 1.2;
      const latReach = racer.airborne ? 9.5 : 6.2;
      if (Math.abs(m.lat - racer.lat) > latReach) continue;

      if (!isOuterAbyssMush) {
        bestMushDT = dT;
        bestMushLat = m.lat;
      } else if (racer.airborne && Math.sign(racer.lat) === Math.sign(m.lat)) {
        // Rafts beyond the cliff edge are the player's shortcut; CPUs only use them to save a fall
        bestMushDT = dT;
        bestMushLat = m.lat;
      }
    }

    if (bestMushLat !== null) {
      targetLat = bestMushLat;
      aimingMushroom = true;
    }
  }

  // 4c. Broken Road Gaps: safely chain through Bouncy Mushrooms OR take the wooden bypass bridge!
  let navigatingGap = false;
  if (!racer.finished && Array.isArray(track.roadGaps) && track.roadGaps.length > 0) {
    let bestGap = null;
    let bestGapDist = Infinity;
    let bestInGap = false;
    for (let i = 0; i < track.roadGaps.length; i++) {
      const g = track.roadGaps[i];
      if (!g) continue;
      const inGap = isInTRange(racer.t, g.tStart, g.tEnd);
      const dStart = forwardDT(g.tStart, racer.t);
      if (inGap) {
        bestGap = g;
        bestGapDist = 0;
        bestInGap = true;
        break;
      }
      if (dStart > 0 && dStart < 0.095 && dStart < bestGapDist) {
        bestGap = g;
        bestGapDist = dStart;
        bestInGap = false;
      }
    }

    if (bestGap) {
      const hasBridge =
        typeof bestGap.sideSafeMin === 'number' && typeof bestGap.sideSafeMax === 'number';
      const bridgeCenter = hasBridge
        ? (bestGap.sideSafeMin + bestGap.sideSafeMax) * 0.5
        : null;
      const onBridgeNow =
        hasBridge && racer.lat >= bestGap.sideSafeMin && racer.lat <= bestGap.sideSafeMax;

      // Search for nearest upcoming Bouncy Mushroom inside/around this gap
      let gapMushLat = null;
      let gapMushDT = Infinity;
      if (Array.isArray(track.mushrooms) && track.mushrooms.length > 0) {
        for (let i = 0; i < track.mushrooms.length; i++) {
          const m = track.mushrooms[i];
          if (!m) continue;
          const dT = forwardDT(m.t, racer.t);
          if (dT <= 0.001 || dT > 0.115) continue;
          const nearGap =
            isInTRange(m.t, wrapT(bestGap.tStart - 0.018), wrapT(bestGap.tEnd + 0.012));
          if (nearGap && dT < gapMushDT) {
            gapMushDT = dT;
            gapMushLat = m.lat;
          }
        }
      }

      const prefersMushrooms =
        !hasBridge ||
        (bestInGap && !onBridgeNow && gapMushLat !== null) ||
        (!bestInGap &&
          gapMushLat !== null &&
          ((ai.baseSkill >= 0.93 &&
            ((racer.lap || 1) + (racer.gridIndex || 0)) % 2 === 0 &&
            Math.abs(racer.lat - gapMushLat) < 6.5) ||
            Math.abs(racer.lat - gapMushLat) < Math.abs(racer.lat - bridgeCenter) - 2.0));

      if (prefersMushrooms && gapMushLat !== null) {
        targetLat = gapMushLat;
        aimingMushroom = true;
        navigatingGap = true;
      } else if (hasBridge) {
        targetLat = bridgeCenter;
        aimingMushroom = false;
        navigatingGap = true;
      } else if (gapMushLat !== null) {
        targetLat = gapMushLat;
        aimingMushroom = true;
        navigatingGap = true;
      }
    }
  }

  // 4d. Aim cleanly for upcoming Mega-Cannon Launch Pads!
  let aimingCannon = false;
  if (!racer.finished && Array.isArray(track.cannons) && track.cannons.length > 0) {
    let bestCannon = null;
    let bestCannonDT = 0.095;
    for (let i = 0; i < track.cannons.length; i++) {
      const c = track.cannons[i];
      if (!c) continue;
      const dT = forwardDT(c.t, racer.t);
      if (dT > -0.002 && dT < bestCannonDT) {
        bestCannonDT = dT;
        bestCannon = c;
      }
    }
    if (bestCannon) {
      targetLat = bestCannon.lat ?? 0;
      aimingCannon = true;
      aimingMushroom = false;
    }
  }

  // 4e. Steer smoothly around Central Split-Path Monuments / Pillars!
  let avoidingPillar = false;
  if (Array.isArray(track.pillars) && track.pillars.length > 0 && !racer.cannon) {
    let closestPillar = null;
    let closestPillarDT = 0.082;
    for (let i = 0; i < track.pillars.length; i++) {
      const p = track.pillars[i];
      if (!p) continue;
      const dT = forwardDT(p.t, racer.t);
      if (dT > -0.002 && dT < closestPillarDT) {
        const pLat = p.lat || 0;
        const clearance = (p.radius || 2.0) + 3.4;
        if (
          Math.abs(targetLat - pLat) < clearance ||
          (dT < 0.052 && Math.abs(racer.lat - pLat) < clearance)
        ) {
          closestPillarDT = dT;
          closestPillar = p;
        }
      }
    }
    if (closestPillar) {
      const pLat = closestPillar.lat || 0;
      const clearance = (closestPillar.radius || 2.0) + 3.4;
      const rightCandidate = pLat + clearance;
      const leftCandidate = pLat - clearance;
      const rightRoomy = rightCandidate <= rightSafe;
      const leftRoomy = leftCandidate >= leftSafe;
      let side;
      if (rightRoomy && !leftRoomy) side = 1;
      else if (leftRoomy && !rightRoomy) side = -1;
      else {
        const rel = racer.lat - pLat;
        side = Math.abs(rel) > 0.35 ? Math.sign(rel) : (ai.laneBias >= 0 ? 1 : -1);
      }
      const chosen = pLat + side * clearance;
      const edgeLimit = Math.max(0.5, safeWidth - 1.5);
      targetLat = THREE.MathUtils.clamp(
        chosen,
        leftRoomy ? leftSafe : -edgeLimit,
        rightRoomy ? rightSafe : edgeLimit
      );
      avoidingPillar = true;
    }
  }

  // 4f. Twin roads: pick a side early and stay well clear of the gap in the middle
  let splitSide = 0;
  let splitClear = 0;
  if (Array.isArray(track.splitZones) && !racer.cannon) {
    for (let i = 0; i < track.splitZones.length; i++) {
      const sz = track.splitZones[i];
      if (!sz) continue;
      const inside = isInTRange(racer.t, sz.tStart, sz.tEnd);
      const dStart = forwardDT(sz.tStart, racer.t);
      if (!inside && !(dStart > 0 && dStart < 0.05)) continue;
      if (!inside && !ai.splitCommitted) {
        ai.splitSide = Math.abs(racer.lat) > 2.5 ? Math.sign(racer.lat) : ai.laneBias >= 0 ? 1 : -1;
        // Lights that take turns: go for the side that should be clear on arrival
        const blocked = (sd) =>
          (track.hazards || []).filter((hz) => {
            const d = forwardDT(hz.t, racer.t);
            const st = isInTRange(hz.t, sz.tStart, sz.tEnd) && d > 0 && hz.forecast?.((d * track.totalLength) / Math.max(40, racer.speed));
            return st && st.active !== false && st.lat * sd > 0;
          }).length;
        if (blocked(ai.splitSide) > blocked(-ai.splitSide) + 1) ai.splitSide *= -1;
        ai.splitCommitted = true;
      }
      splitSide = inside && Math.abs(racer.lat) > 1 ? Math.sign(racer.lat) : ai.splitSide || 1;
      splitClear = (sz.gapHW || 0) + 3.4;
    }
  }
  if (splitSide === 0) ai.splitCommitted = false;

  // 5. Dodge nearby Bauble Traps & Dynamic Track Hazards (Highest steering priority)
  let closestThreatDT = 0.055;
  let threatLat = null;
  let threatClearance = 4.4;

  if (itemManager && Array.isArray(itemManager.hazards)) {
    for (let i = 0; i < itemManager.hazards.length; i++) {
      const hz = itemManager.hazards[i];
      const dT = forwardDT(hz.t, racer.t);
      if (dT > 0.002 && dT < closestThreatDT && Math.abs(hz.lat - racer.lat) < 3.0) {
        closestThreatDT = dT;
        threatLat = hz.lat;
        threatClearance = 4.4;
      }
    }
  }

  if (Array.isArray(track.hazards)) {
    for (let i = 0; i < track.hazards.length; i++) {
      const hz = track.hazards[i];
      if (!hz || (!hz.forecast && hz.active === false) || (hz.knockedTimer || 0) > 0.25) continue;
      const dT = forwardDT(hz.t, racer.t);
      const rad = hz.radius || 1.2;
      if (dT > 0.002 && dT < closestThreatDT) {
        // Aim to miss where it will be on arrival, not where it is now
        const eta = (dT * track.totalLength) / Math.max(18, racer.speed);
        const swing = hz.swingAmp ?? hz.amp ?? 0;
        const ahead = hz.forecast?.(eta);
        if (ahead && ahead.active === false) continue;
        const futureLat = ahead
          ? ahead.lat
          : typeof hz.simAng === 'number'
            ? hz.baseLat + Math.sin(hz.simAng + eta * hz.speed) * swing
            : hz.lat;
        const danger = rad + 2.4;
        if (Math.abs(futureLat - targetLat) < danger || (eta < 0.35 && Math.abs(futureLat - racer.lat) < danger)) {
          closestThreatDT = dT;
          threatLat = futureLat;
          threatClearance = rad + 3.0;
        }
      }
    }
  }

  if (
    threatLat !== null &&
    (racer.starTimer || 0) <= 0 &&
    !racer.airborne &&
    !navigatingGap &&
    !aimingCannon
  ) {
    // Swerve cleanly toward the roomier safe side (never dodge off an open cliff!)
    let dodgeDir =
      Math.abs(racer.lat - threatLat) > 0.8 ? Math.sign(racer.lat - threatLat) : threatLat >= 0 ? -1 : 1;
    let candidate = threatLat + dodgeDir * threatClearance;
    if (candidate < leftSafe || candidate > rightSafe) {
      const alt = threatLat - dodgeDir * threatClearance;
      if (alt >= leftSafe && alt <= rightSafe) {
        candidate = alt;
      } else {
        candidate = THREE.MathUtils.clamp(candidate, leftSafe, rightSafe);
      }
    }
    targetLat = candidate;
    aimingMushroom = false;
  }

  if (!aimingMushroom && !navigatingGap && !aimingCannon) {
    targetLat = THREE.MathUtils.clamp(targetLat, leftSafe, rightSafe);
  }
  if (splitSide !== 0) {
    targetLat = splitSide * Math.max(splitClear, targetLat * splitSide);
  }

  // -------------------------------------------------------------------------
  // Steering Controller (inverse of the steering and drift rates in physics.js)
  // -------------------------------------------------------------------------
  const latErr = targetLat - racer.lat;
  let desiredHeading = THREE.MathUtils.clamp(
    latErr * (racer.airborne ? 0.13 : 0.11),
    racer.airborne ? -0.72 : -0.62,
    racer.airborne ? 0.72 : 0.62
  );
  if (splitSide !== 0) {
    // Never swing towards the hole faster than there is room to turn back
    const room = Math.max(0, racer.lat * splitSide - splitClear + 1.6);
    const grip = Math.max(0.06, steerMaxRate(racer.speed) * 0.85 - racer.speed * currentCurve * splitSide);
    const most = Math.sqrt((1.4 * grip * room) / Math.max(20, racer.speed));
    if (desiredHeading * splitSide < -most) desiredHeading = -splitSide * most;
  }
  const headingErr = desiredHeading - racer.heading;
  const curvatureAngVel = racer.speed * currentCurve * 0.96;

  let steer = 0;
  let brake = 0;

  if (racer.drifting) {
    // Authentic MK8 soft-drifting & counter-steering inverse solver:
    const desiredAngVel = curvatureAngVel + headingErr * 2.15;
    const desiredInDriftDir = desiredAngVel * racer.driftDir;
    const rateScale = driftSpeedScale(racer.speed);
    const neutral = PHYSICS.DRIFT_RATE_NEUTRAL * rateScale;
    const span =
      desiredInDriftDir >= neutral
        ? (PHYSICS.DRIFT_RATE_IN - PHYSICS.DRIFT_RATE_NEUTRAL) * rateScale
        : (PHYSICS.DRIFT_RATE_NEUTRAL - PHYSICS.DRIFT_RATE_OUT) * rateScale;
    const steerAligned = THREE.MathUtils.clamp((desiredInDriftDir - neutral) / span, -1, 1);
    steer = steerAligned * racer.driftDir;

    // 200cc brake-drifting on sharp hairpins when pushing past full carve rate
    if (
      tuning.allowBrakeDrift &&
      racer.speed > 29 &&
      (desiredInDriftDir > PHYSICS.DRIFT_RATE_IN * rateScale ||
        (Math.abs(curveSignal) > 0.015 && racer.lat * -racer.driftDir > roadHW - 3.2))
    ) {
      brake = THREE.MathUtils.clamp((desiredInDriftDir - 1.25) * 0.9, 0.2, 0.65);
    }
  } else {
    // Curvature feedforward + PD heading control, undoing the x^1.35 stick curve
    const airScale = racer.airborne ? 0.58 : 1.0;
    const desiredRate =
      headingErr * (racer.airborne ? 3.2 : 2.35) -
      (racer.steerRate || 0) * 0.20 +
      curvatureAngVel * 0.95;
    const normSteer = THREE.MathUtils.clamp(
      desiredRate / (steerMaxRate(racer.speed) * airScale),
      -1,
      1
    );
    steer = Math.sign(normSteer) * Math.pow(Math.abs(normSteer), 0.78);
  }

  // -------------------------------------------------------------------------
  // Aerial Ramp Trick Execution
  // -------------------------------------------------------------------------
  let trickJustPressed = false;
  if (racer.airborne) {
    if (racer.rampWindowTimer > 0 && !racer.trickActive && !racer.finished) {
      if (!ai.trickDecided) {
        ai.trickDecided = true;
        const chance = THREE.MathUtils.clamp(ai.trickChance + tuning.trickBias, 0.35, 0.96);
        ai.willTrick = Math.random() < chance;
        ai.trickTriggerAt = 0.25 - Math.random() * 0.13;
      }
      if (ai.willTrick && racer.rampWindowTimer <= ai.trickTriggerAt) {
        trickJustPressed = true;
        ai.willTrick = false;
      }
    }
  } else {
    ai.trickDecided = false;
    ai.willTrick = false;
  }

  // -------------------------------------------------------------------------
  // Corner Hop-Drift Decision Logic (suppressed near open cliffs or mushroom lines)
  // -------------------------------------------------------------------------
  const curveEntryThreshold = 0.0074 * tuning.driftThresholdMult;
  const nearOpenEdge =
    (leftOpen && racer.lat < leftSafe + 0.6) || (rightOpen && racer.lat > rightSafe - 0.6);
  const sharpTurn = Math.abs(curveSignal) > curveEntryThreshold && racer.speed > 21;
  const nearHole = splitSide !== 0 && Math.sign(curveSignal) !== splitSide;
  const suppressDrift = aimingMushroom || navigatingGap || aimingCannon || avoidingPillar || nearHole;
  const keepDrifting =
    racer.drifting &&
    !suppressDrift &&
    !nearOpenEdge &&
    Math.abs(curveSignal) > 0.0038 &&
    Math.sign(curveSignal) === racer.driftDir &&
    racer.driftCharge < ai.driftGoal &&
    Math.abs(racer.lat) < roadHW - 0.6;

  const wantsDrift =
    !racer.finished &&
    !racer.airborne &&
    !suppressDrift &&
    !nearOpenEdge &&
    ((sharpTurn && Math.abs(racer.lat) < roadHW - 1.3) || keepDrifting);

  const driftJustPressed = wantsDrift && !ai.prevDrift && !racer.drifting && !racer.airborne;
  ai.prevDrift = wantsDrift;

  if (driftJustPressed) {
    // Better racers hold on for the bigger mini-turbo
    ai.driftGoal =
      Math.random() < tuning.bigTurboChance * ai.baseSkill
        ? PHYSICS.TIER3_TIME + 0.08
        : PHYSICS.TIER2_TIME + 0.08;
    steer = Math.sign(curveSignal) * 0.92;
  }

  // -------------------------------------------------------------------------
  // Smart Usage for All 6 Items (incl. Triple Cocoa & Sleigh Bell Shell)
  // -------------------------------------------------------------------------
  let itemJustPressed = false;
  if (racer.item && racer.rouletteTimer <= 0 && !racer.finished && ai.itemUseCooldown <= 0) {
    ai.itemHoldTimer += dt;
    const item = racer.item;
    const isTripleCocoa = item === 'triple_cocoa' || item === 'tripleCocoa' || item === 'cocoa3';
    const isSleighBell =
      item === 'blueshell' ||
      item === 'sleigh_bell' ||
      item === 'bell' ||
      item === 'sleighBell' ||
      item === 'blue_shell' ||
      item === 'bell_shell';

    if (item === 'cocoa') {
      // Pop Hot Cocoa on straights, off-road recovery, or once not boosting
      const goodMoment = racer.offRoad || Math.abs(curveSignal) < 0.009 || ai.itemHoldTimer > 1.3;
      if (racer.boostTimer < 0.2 && ai.itemHoldTimer > 0.75 && goodMoment) {
        itemJustPressed = true;
      }
    } else if (isTripleCocoa) {
      // Space out Triple Cocoa charges cleanly so none are wasted overlapping!
      const notBoosting = racer.boostTimer < 0.25;
      const goodLine = racer.offRoad || Math.abs(curveSignal) < 0.011 || ai.itemHoldTimer > 1.1;
      if (notBoosting && ai.itemHoldTimer > 0.55 && goodLine) {
        itemJustPressed = true;
        ai.itemUseCooldown = 1.25;
      }
    } else if (item === 'star') {
      // Activate Star quickly, especially near rival pack or off-road
      const rivalNearby = allRacers.some((other) => {
        if (other.id === racer.id) return false;
        const dT = forwardDT(other.t, racer.t);
        return dT > -0.01 && dT < 0.05 && Math.abs(other.lat - racer.lat) < 4.5;
      });
      if (ai.itemHoldTimer > (rivalNearby || racer.offRoad ? 0.55 : 0.95)) {
        itemJustPressed = true;
      }
    } else if (item === 'bauble') {
      // Drop defensively when rival is close behind, on incoming threat, or cleanly on-road
      const rivalBehind = allRacers.some((other) => {
        if (other.id === racer.id) return false;
        const dT = forwardDT(other.t, racer.t);
        return dT < -0.004 && dT > -0.048 && Math.abs(other.lat - racer.lat) < 3.6;
      });
      // Hold defensive bauble shield when a snowball is closing! Do NOT drop it immediately on warning!
      if ((rivalBehind && ai.itemHoldTimer > 0.45 && !racer.incomingWarning) || (ai.itemHoldTimer > 2.4 && !racer.incomingWarning && Math.abs(racer.lat) < roadHW - 1.9)) {
        itemJustPressed = true;
      }
    } else if (track.simTime < 14 && (item === 'snowball' || isSleighBell || item === 'blizzard')) {
      // Let everyone find their feet before the snow starts flying
    } else if (item === 'snowball') {
      // Fire at rivals ahead within homing corridor; keep trailing as shield when snowball incoming!
      const targetAhead = allRacers.some((other) => {
        if (other.id === racer.id) return false;
        const dT = forwardDT(other.t, racer.t);
        return dT > 0.008 && dT < 0.092 && Math.abs(other.lat - racer.lat) < 6.2;
      });
      if ((targetAhead && ai.itemHoldTimer > 0.4 && racer.incomingWarning !== 'snowball') || (ai.itemHoldTimer > 3.2 && !racer.incomingWarning)) {
        itemJustPressed = true;
      }
    } else if (item === 'sprout') {
      // Best served to someone right behind, but it is a boost too, so don't sit on it
      const nosy = allRacers.some((other) => {
        if (other.id === racer.id) return false;
        const dT = forwardDT(other.t, racer.t);
        return dT < -0.003 && dT > -0.03 && Math.abs(other.lat - racer.lat) < 3;
      });
      if (racer.boostTimer < 0.2 && ((nosy && ai.itemHoldTimer > 0.6) || ai.itemHoldTimer > 2.2)) itemJustPressed = true;
    } else if (item === 'sleigh' || item === 'blizzard') {
      if (ai.itemHoldTimer > 1.0) itemJustPressed = true;
    } else if (isSleighBell) {
      // Sleigh Bell Shell hunts 1st place! Launch when not in 1st (avoid self-blast!)
      if (racer.rank > 1 && ai.itemHoldTimer > 0.85) {
        itemJustPressed = true;
      }
    } else {
      // Safe fallback for any additional custom item
      if (ai.itemHoldTimer > 1.8) {
        itemJustPressed = true;
      }
    }

    if (itemJustPressed) {
      ai.itemHoldTimer = 0;
    }
  } else if (!racer.item) {
    ai.itemHoldTimer = 0;
  }

  // -------------------------------------------------------------------------
  // Fun, Competitive Family Rubber-Banding + Gentle Speed-Class Skill Scaling
  // -------------------------------------------------------------------------
  let first = -Infinity;
  let last = Infinity;
  for (let i = 0; i < allRacers.length; i++) {
    const r = allRacers[i];
    if (!r.isHuman || r.disconnected || r.lagging) continue;
    first = Math.max(first, r.totalProgress);
    if (!r.finished) last = Math.min(last, r.totalProgress);
  }
  let rubberMult = 1.0;
  if (first > -Infinity && !racer.finished) {
    const toSeconds = track.totalLength / PHYSICS.BASE_MAX_SPEED;
    const place = PACE_OFFSETS.indexOf(ai.paceOffset);
    const company = place >= KEEP_COMPANY_FROM && last < Infinity && (first - last) * toSeconds > COMPANY_GAP;
    const gapSec = (racer.totalProgress - (company ? last : first)) * toSeconds;
    const want = (company ? COMPANY_OFFSETS[place - KEEP_COMPANY_FROM] : ai.paceOffset || 0) + tuning.paceShift;
    rubberMult = THREE.MathUtils.clamp(1 + (want - gapSec) * PACE_GIVE, tuning.rubberFloor, tuning.rubberCeil);
  }

  const skillFactor = racer.finished ? 0.72 : ai.baseSkill * tuning.skillScale;
  const speedMultiplier = skillFactor * rubberMult;

  return {
    input: {
      steer,
      throttle: 1.0,
      brake,
      drift: wantsDrift,
      driftJustPressed,
      trickJustPressed,
      itemJustPressed,
      pauseJustPressed: false,
    },
    speedMultiplier,
  };
}
