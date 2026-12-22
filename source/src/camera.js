import * as THREE from 'three';
import { sampleTrack } from './tracks.js';

function createSampleStruct() {
  return {
    pos: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
    bank: 0,
    curvature: 0,
    surface: 'road',
  };
}

const _sample = createSampleStruct();
const _aheadSample = createSampleStruct();
const _lookSample = createSampleStruct();

const _desiredPos = new THREE.Vector3();
const _desiredLook = new THREE.Vector3();
const _aheadTarget = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _camPos = new THREE.Vector3();
const _camLook = new THREE.Vector3();
const _fallAnchorPos = new THREE.Vector3();
const _showcaseTarget = new THREE.Vector3();

/**
 * Spring-damped 3rd-person Mario Kart 8 Deluxe follow camera with corner anticipation
 * look-ahead, grounded/weighted vertical response, crisp mushroom bounce & ramp framing,
 * safe abyss-fall watching, Elf-Lakitu rescue follow, Rocket Start tension zoom, instant
 * look-back view, dynamic boost FOV kick, hit trauma shake, showcase orbit, and podium orbit.
 */
/** The best bits of each map: move `move` units on from one mark while looking at another. */
const SHOW_FLY = 0.56;
const SHOW_SHOTS = {
  toyshop: [
    { from: 'table', move: 45, up: 16, side: -16, look: 'loop', ahead: 40, lookUp: 26, fov: 70 },
    { from: 'piano', move: 60, up: 16, side: 12, look: 'drums', ahead: 40, lookUp: 6 },
  ],
  sisters: [
    { from: 's2', move: 60, up: 26, side: 20, look: 'summit', ahead: 0, lookUp: 0 },
    { from: 'climb2', move: 60, up: 22, side: 14, look: 'mouth', ahead: 0, lookUp: 6 },
  ],
  dechmont: [
    { from: 'field', move: 50, up: 14, side: 14, look: 'ship', ahead: 30, lookUp: 0, fov: 70 },
    { from: 'beamIn', move: 20, up: 6, side: -14, look: 'beam', ahead: 120, lookUp: 0, fov: 72 },
  ],
};
const _flat = new THREE.Vector3();

export function createChaseCamera(camera) {
  let initialized = false;
  let camHeading = 0;
  let smoothAirY = 0;
  let currentFov = 62;
  let shakeTrauma = 0;
  let wasLookBack = false;
  let wasFalling = false;
  let wasRespawning = false;
  let wasCannon = false;

  function applyFov(targetFov, rate) {
    // Open vertical FOV on narrow portrait phones so both track edges & chasms stay clearly visible
    const aspect = camera.aspect || 1;
    const portraitExtra = aspect < 1.0 ? Math.min(22, (1.0 - aspect) * 38) : 0;
    const adjusted = targetFov + portraitExtra;
    if (rate >= 1) {
      currentFov = adjusted;
    } else {
      currentFov += (adjusted - currentFov) * rate;
    }
    if (Math.abs(camera.fov - currentFov) > 0.05) {
      camera.fov = currentFov;
      camera.updateProjectionMatrix();
    }
  }

  /** Lean the camera with the road, so loops and barrel rolls feel like loops and barrel rolls. */
  function leanTo(up, rate) {
    camera.up.lerp(up, rate);
    if (camera.up.lengthSq() < 0.02) camera.up.copy(up);
    camera.up.normalize();
  }
  const upright = () => camera.up.set(0, 1, 0);

  function reset() {
    upright();
    initialized = false;
    camHeading = 0;
    smoothAirY = 0;
    currentFov = 62;
    shakeTrauma = 0;
    wasLookBack = false;
    wasFalling = false;
    wasRespawning = false;
    wasCannon = false;
    camera.fov = currentFov;
    camera.updateProjectionMatrix();
  }

  function addShake(amount) {
    shakeTrauma = Math.min(1.0, shakeTrauma + amount);
  }

  function updateTitlePreview(track, time) {
    const t = (time * 0.026) % 1;
    sampleTrack(track, t, _sample);
    sampleTrack(track, t + 0.045, _lookSample);

    _camPos
      .copy(_sample.pos)
      .addScaledVector(_sample.up, 11.2 + Math.sin(time * 0.48) * 1.65)
      .addScaledVector(_sample.right, Math.sin(time * 0.32) * 7.2);

    _camLook
      .copy(_lookSample.pos)
      .addScaledVector(_lookSample.up, 2.4 + Math.cos(time * 0.4) * 0.45);

    camera.position.copy(_camPos);
    camera.up.copy(_sample.up);
    camera.lookAt(_camLook);
    applyFov(58, 1);
  }

  /**
   * Hero 3D showcase orbit camera for title/garage kart preview.
   * Framed with generous headroom so tall elf hats & reindeer antlers never clip!
   * Supports layoutMode: 'desktop' (right side) or 'mobile-top' (upper viewport above bottom sheet).
   */
  function updateShowcaseCamera(showcasePos, time = 0, layoutMode = 'desktop') {
    upright();
    if (showcasePos) {
      _showcaseTarget.set(
        showcasePos.x || 0,
        showcasePos.y || 0,
        showcasePos.z || 0
      );
    } else {
      _showcaseTarget.set(0, 0, 0);
    }

    const isMobileTop = layoutMode === 'mobile-top';
    const angle = 0.24 + Math.sin(time * 0.32) * 0.22;
    const radius = isMobileTop ? 8.9 : 8.1 + Math.cos(time * 0.25) * 0.25;
    const height = isMobileTop ? 3.35 : 3.15 + Math.sin(time * 0.48) * 0.16;
    const lookY = isMobileTop ? _showcaseTarget.y - 0.65 : _showcaseTarget.y + 1.38;

    camera.position.set(
      _showcaseTarget.x + Math.sin(angle) * radius,
      _showcaseTarget.y + height,
      _showcaseTarget.z + Math.cos(angle) * radius
    );
    camera.lookAt(
      _showcaseTarget.x,
      lookY,
      _showcaseTarget.z
    );

    applyFov(isMobileTop ? 46 : 48, 1);
  }

  /**
   * The show before the lights: two swoops past the best bits of the map, then along the grid
   * to the player's own kart. `u` runs 0 to 1.
   */
  function updateShow(track, u, grid, local) {
    const shots = SHOW_SHOTS[track.id] || [];
    const flying = shots.length ? SHOW_FLY : 0;
    if (u < flying) {
      const n = (u / flying) * shots.length;
      const shot = shots[Math.min(shots.length - 1, Math.floor(n))];
      const k = n - Math.floor(n);
      const from = track.marks?.[shot.from] ?? 0;
      const at = track.marks?.[shot.look] ?? 0;
      sampleTrack(track, from + (shot.move * k) / track.totalLength + 1, _sample);
      sampleTrack(track, at + (shot.ahead || 0) / track.totalLength + 1, _lookSample);
      _camPos.copy(_sample.pos);
      _camPos.y += shot.up + (shot.rise || 0) * k;
      _camPos.addScaledVector(_flat.set(_sample.right.x, 0, _sample.right.z).normalize(), shot.side || 0);
      _camLook.copy(_lookSample.pos);
      _camLook.y += shot.lookUp || 0;
      upright();
      camera.position.copy(_camPos);
      camera.lookAt(_camLook);
      applyFov(shot.fov || 64, 1);
      return;
    }

    const k = (u - flying) / (1 - flying);
    upright();
    if (k < 0.55) {
      // Slide across the front of the grid
      const front = grid.reduce((a, r) => (r.totalProgress > a.totalProgress ? r : a), grid[0]);
      sampleTrack(track, front.t, _sample);
      const s = k / 0.55;
      _camPos.copy(_sample.pos).addScaledVector(_sample.tangent, 8.5 - s * 1.5).addScaledVector(_sample.right, 6 - s * 11).addScaledVector(_sample.up, 2.7);
      _camLook.copy(_sample.pos).addScaledVector(_sample.tangent, -7).addScaledVector(_sample.right, 1 - s * 2.5).addScaledVector(_sample.up, 1.2);
      applyFov(54, 1);
    } else {
      // Then right up in the player's face
      const s = (k - 0.55) / 0.45;
      sampleTrack(track, local.t, _sample);
      _camPos.copy(local.worldPos).addScaledVector(_sample.tangent, 5.6 - s * 1.0).addScaledVector(_sample.right, 1.9 - s * 1.2).addScaledVector(_sample.up, 1.9);
      _camLook.copy(local.worldPos).addScaledVector(_sample.up, 1.5);
      applyFov(50, 1);
    }
    camera.position.copy(_camPos);
    camera.lookAt(_camLook);
  }

  function updateIntroSweep(racer, track, introProgress) {
    // introProgress: 0 -> 1 over the 3-2-1 countdown
    sampleTrack(track, racer.t, _sample);
    const clampedProgress = Math.max(0, Math.min(1, introProgress));
    const ease = 1 - Math.pow(1 - clampedProgress, 3);

    const rev = Math.max(0, Math.min(1.5, racer.rocketRev || 0));
    const revActive = rev > 0.1;
    const revFactor = revActive ? Math.min(1.2, (rev - 0.1) / 0.9) : 0;

    const orbitAngle = (1 - ease) * 1.15;
    // Rocket Start tension zoom-in as engine revs climb
    const revZoom = revFactor * 1.05;
    const dist = 14.5 - ease * 7.4 - revZoom;
    const height = 8.2 - ease * 4.95 - revZoom * 0.22;

    const sinA = Math.sin(orbitAngle);
    const cosA = Math.cos(orbitAngle);

    _camPos
      .copy(racer.worldPos)
      .addScaledVector(_sample.tangent, -dist * cosA)
      .addScaledVector(_sample.right, dist * sinA * 0.85)
      .addScaledVector(_sample.up, height);

    // Subtle tactile engine-rev micro-vibration during Rocket Start buildup
    if (revActive) {
      const vibTime = (typeof performance !== 'undefined' ? performance.now() : Date.now()) * 0.001;
      const vibMag = Math.min(0.11, revFactor * 0.075);
      _camPos.addScaledVector(_sample.right, Math.sin(vibTime * 78) * vibMag);
      _camPos.addScaledVector(_sample.up, Math.cos(vibTime * 94) * vibMag * 0.72);
    }

    _camLook
      .copy(racer.worldPos)
      .addScaledVector(_sample.tangent, 6.5 + ease * 3.5)
      .addScaledVector(_sample.up, 1.5);

    camera.position.copy(_camPos);
    leanTo(_sample.up, 1);
    camera.lookAt(_camLook);

    const targetFov = 62 - revFactor * 3.4;
    applyFov(targetFov, 0.22);

    camHeading = racer.heading || 0;
    smoothAirY = 0;
    wasLookBack = false;
    wasFalling = false;
    wasRespawning = false;
    wasCannon = false;
    initialized = true;
  }

  function updateRaceFollow(racer, track, dt, time, lookBack = false) {
    const safeDt = Math.min(0.1, Math.max(0.001, dt || 0.016));
    sampleTrack(track, racer.t, _sample);
    sampleTrack(track, racer.t + 0.025, _aheadSample);

    const isFalling = Boolean(racer.falling);
    const isRespawning = (racer.respawnTimer || 0) > 0;
    const isCannon = Boolean(racer.cannon);

    // On transition from abyss fall -> Elf Rescue Drone respawn, cut cleanly behind the drone!
    if (isRespawning && (wasFalling || !wasRespawning)) {
      initialized = false;
      camHeading = racer.heading || 0;
      smoothAirY = Math.max(0, racer.airY || 0);
    }

    // Crisp, grounded vertical airtime tracking:
    // Kills floaty lag while cleanly framing punchy hops, jump ramps, bouncy mushrooms & cannon arcs!
    const rawAirY = Math.max(0, racer.airY || 0);
    const targetAirY = rawAirY > 0.12 ? rawAirY : 0;
    const airTrackRate = isCannon ? 12.0 : targetAirY > smoothAirY ? 7.8 : 9.8;
    const airSpring = 1 - Math.exp(-airTrackRate * safeDt);
    smoothAirY += (targetAirY - smoothAirY) * airSpring;
    if (smoothAirY < 0.002 && targetAirY === 0) smoothAirY = 0;

    // Let the kart turn first and the camera follow, so you see it lean and slide into corners.
    // The curvature term keeps that lag through a long bend instead of only at turn-in.
    const cornerLag = THREE.MathUtils.clamp(
      (_sample.curvature || 0) * (racer.speed || 0) * 0.13,
      -0.13,
      0.13
    );
    const targetCamHeading = isCannon
      ? 0
      : (racer.heading || 0) - cornerLag + (racer.drifting ? (racer.driftDir || 0) * 0.1 : 0);
    const headingRate = isCannon ? 7.0 : racer.drifting ? 5.0 : 6.0;
    const headingSpring = 1 - Math.exp(-headingRate * safeDt);
    if (!initialized || isFalling) {
      if (!initialized) camHeading = targetCamHeading;
    } else {
      camHeading += (targetCamHeading - camHeading) * headingSpring;
    }

    // Forward direction rotated directly from track tangent by camHeading along track right
    const cosH = Math.cos(camHeading);
    const sinH = Math.sin(camHeading);
    _forward
      .copy(_sample.tangent)
      .multiplyScalar(cosH)
      .addScaledVector(_sample.right, sinH)
      .normalize();

    const boosting = (racer.boostTimer || 0) > 0 || (racer.starTimer || 0) > 0 || (racer.sleighTimer || 0) > 0;
    const isLookBack = Boolean(lookBack) && !isFalling && !isRespawning && !isCannon;

    if (isFalling) {
      // Lock camera cleanly above the cliff edge so it NEVER plunges inside terrain!
      if (!wasFalling) {
        const edgeLat = Math.max(
          -(track.roadHalfWidth + 1.0),
          Math.min(track.roadHalfWidth + 1.0, racer.lat || 0)
        );
        _fallAnchorPos
          .copy(_sample.pos)
          .addScaledVector(_sample.right, edgeLat * 0.85)
          .addScaledVector(_forward, -8.5)
          .addScaledVector(_sample.up, 5.4);
      }
      _desiredPos.copy(_fallAnchorPos);

      // Watch the kart plummet straight down into the chasm below!
      const fallDepth = Math.max(-22.0, racer.airY || 0);
      _desiredLook
        .copy(racer.worldPos)
        .addScaledVector(_sample.up, fallDepth + 0.6);
    } else if (isLookBack) {
      // MK8 instant rear-view mirror camera: kept cleanly inside road corridor so it never clips walls/snowbanks!
      const distAhead = boosting ? 7.6 : 7.0;
      const rearHeight = 4.05 + smoothAirY * 0.60;
      const safeLat = Math.max(
        -(track.roadHalfWidth - 0.8),
        Math.min(track.roadHalfWidth - 0.8, racer.lat || 0)
      );

      _desiredPos
        .copy(_sample.pos)
        .addScaledVector(_sample.right, safeLat)
        .addScaledVector(_sample.tangent, distAhead)
        .addScaledVector(_sample.up, rearHeight);

      _desiredLook
        .copy(racer.worldPos)
        .addScaledVector(_sample.tangent, -12.0)
        .addScaledVector(_sample.up, 1.45 + smoothAirY * 0.72);
    } else if (isCannon) {
      // Cinematic Star Cannon Flight framing: wider & slightly lower behind the soaring kart!
      const distBack = 11.2;
      const heightUp = 2.2 + smoothAirY * 0.88;

      _desiredPos
        .copy(racer.worldPos)
        .addScaledVector(_forward, -distBack)
        .addScaledVector(_sample.up, heightUp);

      const minCamUp = 2.4;
      const curUp =
        (_desiredPos.x - _sample.pos.x) * _sample.up.x +
        (_desiredPos.y - _sample.pos.y) * _sample.up.y +
        (_desiredPos.z - _sample.pos.z) * _sample.up.z;
      if (curUp < minCamUp) {
        _desiredPos.addScaledVector(_sample.up, minCamUp - curUp);
      }

      _desiredLook
        .copy(racer.worldPos)
        .addScaledVector(_forward, 13.5)
        .addScaledVector(_sample.up, 1.7 + smoothAirY * 1.02);

      _aheadTarget
        .copy(_aheadSample.pos)
        .addScaledVector(_aheadSample.right, (racer.lat || 0) * 0.65)
        .addScaledVector(_aheadSample.up, 1.7 + smoothAirY * 1.02);

      _desiredLook.lerp(_aheadTarget, 0.12);
    } else {
      // Planted, weighty Mario Kart 8 follow framing
      const airDistExtra = Math.min(2.2, smoothAirY * 0.30);
      const riding = (racer.sleighTimer || 0) > 0;
      const distBack = (riding ? 9.2 : boosting ? 6.9 : 6.6) + airDistExtra;
      const heightUp = (riding ? 3.9 : boosting ? 2.8 : 3.05) + smoothAirY * 0.62;
      const dropLookOffset = Math.max(-5.5, Math.min(0, racer.airY || 0)) * 0.75;

      _desiredPos
        .copy(racer.worldPos)
        .addScaledVector(_forward, -distBack)
        .addScaledVector(_sample.up, heightUp);

      // Keep camera safely above the cliff/road plane even while kart dips over an abyss lip
      const minCamUp = 2.6;
      const curUp =
        (_desiredPos.x - _sample.pos.x) * _sample.up.x +
        (_desiredPos.y - _sample.pos.y) * _sample.up.y +
        (_desiredPos.z - _sample.pos.z) * _sample.up.z;
      if (curUp < minCamUp) {
        _desiredPos.addScaledVector(_sample.up, minCamUp - curUp);
      }

      _desiredLook
        .copy(racer.worldPos)
        .addScaledVector(_forward, 11.5)
        .addScaledVector(_sample.up, 1.45 + smoothAirY * 0.82 + dropLookOffset);

      // Gentle 18% corner look-ahead blend that assists readability without overriding kart heading
      _aheadTarget
        .copy(_aheadSample.pos)
        .addScaledVector(_aheadSample.right, (racer.lat || 0) * 0.52)
        .addScaledVector(_aheadSample.up, 1.45 + smoothAirY * 0.82);

      _desiredLook.lerp(_aheadTarget, 0.18);
    }

    // Snap immediately on first frame, rescue cut, or Look-Back toggle to avoid whip-panning
    if (!initialized || isLookBack !== wasLookBack) {
      _camPos.copy(_desiredPos);
      _camLook.copy(_desiredLook);
      initialized = true;
    } else {
      const posRate = isFalling ? 6.5 : isLookBack ? 18.0 : isCannon ? 10.5 : 13.5;
      const lookRate = isFalling ? 9.5 : isLookBack ? 20.0 : isCannon ? 13.5 : 16.5;
      const posSpring = 1 - Math.exp(-posRate * safeDt);
      const lookSpring = 1 - Math.exp(-lookRate * safeDt);
      _camPos.lerp(_desiredPos, posSpring);
      _camLook.lerp(_desiredLook, lookSpring);
    }
    wasLookBack = isLookBack;
    wasFalling = isFalling;
    wasRespawning = isRespawning;
    wasCannon = isCannon;

    // Damped hit shake
    camera.position.copy(_camPos);
    if (shakeTrauma > 0.005) {
      const mag = shakeTrauma * shakeTrauma * 0.85;
      camera.position.x += Math.sin(time * 62) * mag;
      camera.position.y += Math.cos(time * 74) * mag * 0.7;
      shakeTrauma = Math.max(0, shakeTrauma - safeDt * 2.4);
    }

    leanTo(_sample.up, 1 - Math.exp(-9 * safeDt));
    camera.lookAt(_camLook);

    // Dynamic Boost + Speed + Airtime FOV Kick (calibrated for BASE_MAX_SPEED = 48.0)
    const speedFactor = Math.min(1, Math.max(0, (racer.speed || 0) / 48.0));
    const airFovBonus = Math.min(4.0, smoothAirY * 0.62);
    const targetFov = isFalling
      ? 64.0
      : isLookBack
      ? 64.5
      : isCannon
      ? 76.0
      : (boosting ? 75.0 : 60.5 + speedFactor * 6.5) + airFovBonus;
    applyFov(targetFov, Math.min(1, safeDt * 6.5));
  }

  function updateFinishOrbit(racer, track, dt, time) {
    const safeDt = Math.min(0.1, Math.max(0.001, dt || 0.016));
    sampleTrack(track, racer.t, _sample);
    const heading = racer.heading || 0;
    const cosH = Math.cos(heading);
    const sinH = Math.sin(heading);
    _forward
      .copy(_sample.tangent)
      .multiplyScalar(cosH)
      .addScaledVector(_sample.right, sinH)
      .normalize();

    const orbitAngle = 0.52 + Math.sin(time * 0.9) * 0.35;
    const dist = 6.8;
    const height = 2.55;
    const sinA = Math.sin(orbitAngle);
    const cosA = Math.cos(orbitAngle);

    _desiredPos
      .copy(racer.worldPos)
      .addScaledVector(_forward, dist * cosA)
      .addScaledVector(_sample.right, dist * sinA)
      .addScaledVector(_sample.up, height);

    _desiredLook
      .copy(racer.worldPos)
      .addScaledVector(_sample.up, 1.15);

    const posSpring = 1 - Math.exp(-3.8 * safeDt);
    const lookSpring = 1 - Math.exp(-5.0 * safeDt);
    if (!initialized) {
      _camPos.copy(_desiredPos);
      _camLook.copy(_desiredLook);
      initialized = true;
    } else {
      _camPos.lerp(_desiredPos, posSpring);
      _camLook.lerp(_desiredLook, lookSpring);
    }

    camera.position.copy(_camPos);
    leanTo(_sample.up, 1 - Math.exp(-6 * safeDt));
    camera.lookAt(_camLook);
    applyFov(52, Math.min(1, safeDt * 4.5));
  }

  let podiumPush = 0;
  let podiumX = 0;
  /** Sways around the podium; leans in on `focusX` while somebody is being announced. */
  function updatePodiumOrbit(time, dt = 0.016, focusX = null) {
    const k = Math.min(1, dt * 2.2);
    podiumPush += ((focusX === null ? 0 : 1) - podiumPush) * k;
    podiumX += ((focusX ?? 0) - podiumX) * k;
    const angle = Math.sin(time * 0.45) * (0.55 - podiumPush * 0.3);
    const dist = 14.5 * Math.min(1.75, Math.max(1, 1.15 / camera.aspect)) * (1 - podiumPush * 0.16); // step back on tall phones
    camera.position.set(podiumX * 0.6 + Math.sin(angle) * dist, 6.2 + Math.sin(time * 0.8) * 0.4, Math.cos(angle) * dist);
    upright();
    camera.lookAt(podiumX * 0.75, 3.2 + podiumPush * (focusX === 0 ? 1.7 : 0.4), 0);
    applyFov(52, 1);
  }

  return {
    reset,
    addShake,
    updateTitlePreview,
    updateShowcaseCamera,
    updateShow,
    updateIntroSweep,
    updateRaceFollow,
    updateFinishOrbit,
    updatePodiumOrbit,
  };
}
