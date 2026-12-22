import * as THREE from 'three';
import { sampleTrack, wrapT, getSplitHalfWidthAt } from './tracks.js';
import { isInTRange } from './worlds/parts.js';

/**
 * Steering help, on by default on phones. Three jobs, and it never does more than each one needs:
 *  1. the road does some of the turning, so a weak or late thumb still gets round a bend
 *  2. it leans away from edges, harder where there is a drop
 *  3. it finds a safe way over broken and split roads, going by where the player is already heading
 * Turning harder than the road does, or turning away from it, always wins, and the first job fades
 * away for a player who keeps getting round bends without it.
 */
const clamp = THREE.MathUtils.clamp;

const BEND = 0.8; // how much of a bend the road takes by itself
const DRAG = 0.12; // what being carried round costs in top speed, so steering well is always quicker

const makeSample = () => ({
  pos: new THREE.Vector3(),
  tangent: new THREE.Vector3(),
  right: new THREE.Vector3(),
  up: new THREE.Vector3(),
});
const _ahead = makeSample();

const unitsAhead = (track, t, from) => {
  let d = t - from;
  if (d < -0.5) d += 1;
  if (d > 0.5) d -= 1;
  return d * track.totalLength;
};

/** Point the kart at `lat`, `dist` units up the road, but only if it is not already going there. */
function headFor(racer, lat, dist, dt) {
  const need = clamp(Math.atan2(lat - racer.lat, Math.max(14, dist)) * 1.35, -0.55, 0.55);
  if (Math.abs(need) < 0.02 || racer.heading * Math.sign(need) >= Math.abs(need)) return 0;
  const pull = Math.min(1, 0.15 + Math.abs(need) / 0.3);
  racer.heading += (need - racer.heading) * Math.min(1, 5.5 * pull * dt);
  return pull;
}

/** Bouncing from drum to drum counts as a road of its own. Returns the middle of it. */
function bounceLine(track, gap) {
  if (gap.bounceLat === undefined) {
    const inside = (track.mushrooms || []).filter((m) => isInTRange(m.t, gap.tStart, gap.tEnd));
    const width = gap.tEnd - gap.tStart;
    const whole = inside.length > 1 && inside.at(-1).t > gap.tStart + width * 0.6;
    gap.bounceLat = whole ? inside.reduce((a, m) => a + m.lat, 0) / inside.length : null;
  }
  return gap.bounceLat;
}

/** With help on, the lip of a hole acts like a kerb: the kart runs along it instead of over it. */
function holdBack(racer, lat, side) {
  if ((racer.lat - lat) * side > 0) return false;
  racer.lat = lat;
  if (racer.heading * side < 0) racer.heading = side * 0.05;
  return true;
}

/** Once the drums are chosen, both sides close in like a funnel, so a held thumb can't miss them. */
function holdDrums(racer, middle, dist) {
  const room = 2.6 + Math.max(0, dist - 5) * 0.25;
  return holdBack(racer, middle - room, 1) || holdBack(racer, middle + room, -1);
}

function crossGaps(racer, track, steer, dt) {
  const gaps = track.roadGaps || [];
  for (let i = 0; i < gaps.length; i++) {
    const g = gaps[i];
    if (!g || g.sideSafeMin == null) continue;
    const inside = isInTRange(racer.t, g.tStart, g.tEnd);
    const dist = inside ? 0 : unitsAhead(track, g.tStart, racer.t);
    if (dist < 0 || dist > 85) continue;
    const bridge = (g.sideSafeMin + g.sideSafeMax) * 0.5;
    const drums = bounceLine(track, g);
    // Go by where the player is pointing on the way in. Undecided means the bridge.
    if (dist > 50) racer.gapRoute = null;
    else if (!racer.gapRoute || (dist > 24 && Math.abs(steer) > 0.35)) {
      const aim = racer.lat + Math.sin(racer.heading) * 25 + steer * 4;
      racer.gapRoute = drums !== null && Math.abs(aim - drums) + 2 < Math.abs(aim - bridge) ? 'drums' : 'bridge';
    }
    const onDrums = racer.gapRoute === 'drums';
    // Too late to change sides now
    if (dist < 40) racer.heading = clamp(racer.heading, -0.4, 0.4);
    if (onDrums) holdDrums(racer, drums, dist);
    if (inside && !onDrums && holdBack(racer, g.sideSafeMin + 0.7, 1)) return 1;
    // Last chance: slide off the spot between the two ways over
    if (!onDrums && dist < 16 && racer.lat > drums + 4.6 && racer.lat < g.sideSafeMin + 0.7) racer.lat += 24 * dt;
    const lat = onDrums ? clamp(racer.lat, drums - 2, drums + 2) : clamp(racer.lat, g.sideSafeMin + 1.7, g.sideSafeMax - 1.7);
    return headFor(racer, lat, dist - 10, dt) || 0.01;
  }
  return 0;
}

function crossSplits(racer, track, steer, dt) {
  const zones = track.splitZones || [];
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i];
    const inside = isInTRange(racer.t, z.tStart, z.tEnd);
    const dist = inside ? 0 : unitsAhead(track, z.tStart, racer.t);
    if (dist < 0 || dist > 70) continue;
    const reach = racer.speed * 0.4;
    const hole = Math.max(getSplitHalfWidthAt(zones, racer.t), getSplitHalfWidthAt(zones, wrapT(racer.t + reach / track.totalLength)), inside ? 0 : z.gapHW);
    if (hole < 0.1) continue;
    const now = getSplitHalfWidthAt(zones, racer.t);
    if (now > 0.25 && !racer.airborne && holdBack(racer, Math.sign(racer.lat) * (now + 0.7), Math.sign(racer.lat))) return 1;
    const aim = racer.lat + Math.sin(racer.heading) * reach;
    const side = inside && Math.abs(racer.lat) > 0.5 ? Math.sign(racer.lat) : Math.sign(aim + steer * 4) || 1;
    const clear = hole + 2.4;
    if (racer.lat * side > clear && aim * side > clear) continue;
    return headFor(racer, side * (clear + 1.4), Math.max(dist, 18), dt) || 0.01;
  }
  return 0;
}

/** Aim for the clear way between two beams, unless the player is busy steering somewhere else. */
function findGap(racer, track, steer, dt) {
  const beams = (track.beams ||= (track.hazards || []).filter((h) => h.type === 'laser'));
  if (beams.length !== 2 || Math.abs(steer) > 0.6) return 0;
  const dist = unitsAhead(track, beams[0].t, racer.t);
  if (dist < 0 || dist > 60) return 0;
  const eta = dist / Math.max(20, racer.speed);
  const middle = (beams[0].forecast(eta).lat + beams[1].forecast(eta).lat) / 2;
  return Math.abs(racer.lat - middle) < 1.2 ? 0 : headFor(racer, middle, dist, dt);
}

/** Lean away from the edge the kart is about to run over. */
function guardEdge(racer, track, here, dt) {
  const aheadT = wrapT(racer.t + (racer.speed * Math.cos(racer.heading) * 0.34) / track.totalLength);
  sampleTrack(track, aheadT, _ahead);
  const aim = racer.lat + racer.speed * Math.sin(racer.heading) * 0.34;
  const side = Math.sign(Math.abs(aim) > Math.abs(racer.lat) ? aim : racer.lat) || 1;
  const drop = track.isWallPresent && (!track.isWallPresent(racer.t, side) || !track.isWallPresent(aheadT, side));
  const keep = drop ? 2.4 : 1.5;
  const past = Math.max(racer.lat * side - (here.roadHW - keep), aim * side - (_ahead.roadHW - keep * 0.6));
  if (past <= 0) return 0;
  const urgency = clamp(past / (drop ? 2.2 : 3), 0, 1);
  if (racer.heading * side < (drop ? -0.28 : -0.2)) return 0;
  racer.heading -= side * urgency * (drop ? 3.8 : 2.6) * dt;
  return urgency;
}

/**
 * Nudges racer.heading. Returns the share of top speed left: 1 when the player is doing the work.
 * `here` is the track sample under the kart.
 */
export function steerHelp(racer, track, here, steer, dt) {
  racer.smartSteerActive = false;
  racer.helpSteer = 0; // for the look of the front wheels
  if (!racer.smartSteer || racer.speed < 4) return 1;
  if (racer.airborne) {
    // Over the drums the only job is to come down on the next one
    const gaps = track.roadGaps || [];
    for (let i = 0; i < gaps.length; i++) {
      const g = gaps[i];
      if (!g || g.sideSafeMin == null || bounceLine(track, g) === null) continue;
      const dist = isInTRange(racer.t, g.tStart, g.tEnd) ? 0 : unitsAhead(track, g.tStart, racer.t);
      if (dist >= 0 && dist < 20 && racer.lat < g.sideSafeMin && racer.gapRoute !== 'bridge') {
        holdDrums(racer, g.bounceLat, dist);
        headFor(racer, clamp(racer.lat, g.bounceLat - 3, g.bounceLat + 3), 20, dt);
      }
    }
    crossSplits(racer, track, steer, dt);
    return 1;
  }

  let top = 1;
  const turn = here.curvature * racer.speed;
  if (racer.helpWanted === undefined) racer.helpWanted = 1;
  const into = Math.sign(turn);
  if (into) {
    const own = racer.steerRate * into; // how fast the player is already turning into the bend
    const need = Math.abs(turn);
    if (need > 0.2) {
      const share = clamp(own / need, 0, 1);
      racer.helpWanted = clamp(racer.helpWanted + (share > 0.6 ? -0.22 : 0.3) * dt, 0.2, 1);
    }
    if (racer.drifting) {
      // A drift held past the end of its bend runs wide instead of into the inside wall
      const over = racer.steerRate * racer.driftDir - turn * racer.driftDir;
      const inside = racer.lat * racer.driftDir - (here.roadHW - 5);
      if (over > 0 && inside > 0 && steer * racer.driftDir < 0.5) {
        racer.heading -= racer.driftDir * over * Math.min(1.2, inside / 2.5) * dt;
      }
    } else {
      const will = own >= 0 ? Math.max(0, 1 - own / need) : Math.max(0, 1 - Math.abs(steer) / 0.4);
      const help = need * BEND * racer.helpWanted * will;
      racer.heading += help * into * dt;
      racer.helpSteer = into * Math.min(0.5, help);
      top = 1 - DRAG * clamp(help / Math.max(0.12, need), 0, 1);
    }
  }

  const pull = crossGaps(racer, track, steer, dt) || crossSplits(racer, track, steer, dt) || findGap(racer, track, steer, dt) || guardEdge(racer, track, here, dt);
  racer.smartSteerActive = pull > 0.05;
  if (pull > 0.5) racer.helpWanted = Math.min(1, racer.helpWanted + 0.6 * dt);
  return top;
}
