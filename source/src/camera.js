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
const _forward = new THREE.Vector3();
const _camPos = new THREE.Vector3();
const _camLook = new THREE.Vector3();
const _fallAnchorPos = new THREE.Vector3();
const _showcaseTarget = new THREE.Vector3();
const _fwd = new THREE.Vector3(0, 0, -1);
const _side = new THREE.Vector3(1, 0, 0);
const _above = new THREE.Vector3(0, 1, 0);
const _across = new THREE.Vector3();
const _pivot = new THREE.Vector3();
const _behind = createSampleStruct();
const _ease = new THREE.Vector3();
const _easeLook = new THREE.Vector3();
const _level = new THREE.Vector3();
const _v = new THREE.Vector3();
const RAD = Math.PI / 180;
/** How far down the screen the wheels sit: above the thumbs' row of buttons, with the road opening out above. */
const KART_AT = 0.74;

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
    { from: 'home', move: -20, up: 14, side: -16, look: 'trainB', ahead: 40, lookUp: 12 },
    { from: 'piano', move: 60, up: 16, side: 12, look: 'drums', ahead: 40, lookUp: 6 },
  ],
  sisters: [
    { from: 's3', move: 40, up: 14, side: 0, look: 'approach', ahead: 60, lookUp: 30 },
    { from: 'summit', move: 26, up: 17, side: 10, look: 'mouth', ahead: 0, lookUp: 16 },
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
  let wasFollowing = false;
  let rigFov = 62;
  let camLat = 0;
  let lookYaw = 0;
  let lookTip = 0;
  let lastBoost = 0;
  let punch = 0;
  let kick = 0;
  let surge = 0;
  let topAir = 0;
  let bang = 0;
  let thump = 0;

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
    wasFollowing = false;
    lookYaw = lookTip = lastBoost = punch = kick = surge = topAir = bang = thump = 0;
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
    wasFollowing = false;
    wasLookBack = false;
    wasFalling = false;
    wasRespawning = false;
    wasCannon = false;
    initialized = true;
  }

  /**
   * The normal racing view. Everything is worked out around the kart in the road's own frame, so the
   * kart stays at the same spot on the screen through loops, dips and barrel rolls, clear of the
   * thumbs in both bottom corners. Leaves the result in _desiredPos, _desiredLook and rigFov.
   */
  function followRig(racer, track, dt, boosting) {
    const fresh = !initialized || !(wasFollowing || wasCannon);
    const ease = (rate) => (fresh ? 1 : 1 - Math.exp(-rate * dt));
    const speed = racer.speed || 0;
    const riding = (racer.sleighTimer || 0) > 0;

    // The road's frame, with the joins between samples smoothed out
    _fwd.lerp(_sample.tangent, ease(13)).normalize();
    _side.lerp(_sample.right, ease(13));
    _side.addScaledVector(_fwd, -_side.dot(_fwd)).normalize();
    _above.crossVectors(_side, _fwd).normalize();

    // A fresh boost throws the kart forward and the camera has to catch up
    const boost = racer.boostTimer || 0;
    if (boost > lastBoost + 0.2) punch = Math.min(1.5, 0.55 + 0.25 * (racer.boostTier || 1));
    lastBoost = boost;
    punch *= Math.exp(-3.2 * dt);
    kick += (punch - kick) * ease(13);
    surge += ((boosting ? 1 : 0) - surge) * ease(boosting ? 6 : 2.6);

    // A thump when the wheels come down after a real jump
    if (racer.airborne) topAir = Math.max(topAir, racer.airY || 0);
    else if (topAir > 0) {
      if (topAir > 1) bang = Math.min(0.7, topAir * 0.18);
      topAir = 0;
    }
    bang *= Math.exp(-9 * dt);
    thump += (bang - thump) * ease(20);

    // How wide a view the screen needs. Long phones already see plenty to the sides, so they get
    // less height of view and the kart does not shrink.
    const pace = Math.min(1, Math.max(0, speed / 48));
    const wide = 45 + pace * 3.5 + surge * 4 + kick * 3 + Math.min(2, smoothAirY * 0.4);
    const aspect = Math.max(1, camera.aspect || 1);
    rigFov = THREE.MathUtils.clamp(2 * Math.atan(Math.tan(wide * RAD) / aspect) / RAD, 50, 74);

    const dist = (riding ? 11 : 7.6 + pace * 1.2) + surge * 0.4 + kick * 1.25 + Math.min(2.2, smoothAirY * 0.3);
    const height = (riding ? 5 : 3.75 + pace * 0.35) + smoothAirY * 0.62 - thump;

    // Shoves and swerves move the kart on the screen a little before the view follows
    const lat = racer.lat || 0;
    if (fresh || Math.abs(camLat - lat) > 6) camLat = lat;
    camLat += (lat - camLat) * ease(12);
    camLat = THREE.MathUtils.clamp(camLat, lat - 1.2, lat + 1.2);

    const cosH = Math.cos(camHeading);
    const sinH = Math.sin(camHeading);
    _forward.copy(_fwd).multiplyScalar(cosH).addScaledVector(_side, sinH).normalize();
    _across.copy(_side).multiplyScalar(cosH).addScaledVector(_fwd, -sinH).normalize();

    _pivot.copy(racer.worldPos).addScaledVector(_side, camLat - lat);
    _desiredPos.copy(_pivot).addScaledVector(_forward, -dist).addScaledVector(_above, height);

    // Stay between the walls and above the road, going by the road where the camera is
    const back = racer.t - (dist * cosH) / track.totalLength;
    sampleTrack(track, back < 0 ? back + 1 : back, _behind);
    _v.subVectors(_desiredPos, _behind.pos);
    const camSide = _v.dot(_behind.right);
    const limit = (_behind.wallHW ?? track.wallHalfWidth) - 0.7;
    const over = camSide - THREE.MathUtils.clamp(camSide, -limit, limit);
    if (over) _desiredPos.addScaledVector(_behind.right, -over);
    const low = 2.2 - _v.dot(_behind.up);
    if (low > 0) _desiredPos.addScaledVector(_behind.up, low);

    // Turn a little towards where the road goes next, and tip up or down with it
    const reach = 16 + Math.min(1.3, speed / 48) * 18;
    sampleTrack(track, racer.t + reach / track.totalLength, _aheadSample);
    _v.copy(_aheadSample.pos).addScaledVector(_aheadSample.right, lat * 0.5).sub(racer.worldPos);
    const yaw = THREE.MathUtils.clamp(Math.atan2(_v.dot(_across), Math.max(8, _v.dot(_forward))) * 0.3, -0.13, 0.13);
    const tip = THREE.MathUtils.clamp(Math.atan2(_v.dot(_above), reach) * 0.3, -0.1, 0.08);
    lookYaw += (yaw - lookYaw) * ease(3.6);
    lookTip += (tip - lookTip) * ease(4.5);

    // Pitch that puts the wheels KART_AT of the way down the screen, whatever its shape
    const wheels = Math.atan2(height - smoothAirY * 0.75, dist);
    const pitch = wheels - Math.atan((KART_AT * 2 - 1) * Math.tan(rigFov * 0.5 * RAD)) - lookTip;
    const dropped = Math.max(-5.5, Math.min(0, racer.airY || 0)) * 0.06;
    const down = Math.tan(pitch - dropped);
    _desiredLook
      .copy(_desiredPos)
      .addScaledVector(_forward, 18 * Math.cos(lookYaw))
      .addScaledVector(_across, 18 * Math.sin(lookYaw))
      .addScaledVector(_above, -18 * down);
  }

  /** The road's up, with ordinary banking halved: enough to feel a bend without tipping the horizon about. */
  function levelled(s) {
    let roll = s.bank || 0;
    roll -= Math.PI * 2 * Math.round(roll / (Math.PI * 2));
    const keep = THREE.MathUtils.smoothstep(Math.abs(roll), 0.22, 0.6);
    return _level.copy(s.up).applyAxisAngle(s.tangent, -roll * 0.55 * (1 - keep));
  }

  function updateRaceFollow(racer, track, dt, time, lookBack = false) {
    swing = null;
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
    const targetCamHeading = isCannon ? 0 : (racer.heading || 0) - cornerLag + (racer.drifting ? (racer.driftDir || 0) * 0.1 : 0);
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
      // Flying: sit behind and a little above, with the kart in the middle and the landing in view below it
      const k = initialized ? 1 - Math.exp(-7 * safeDt) : 1;
      _fwd.lerp(_sample.tangent, k).normalize();
      _side.lerp(_sample.right, k);
      _side.addScaledVector(_fwd, -_side.dot(_fwd)).normalize();
      _above.crossVectors(_side, _fwd).normalize();
      _pivot.copy(racer.worldPos).addScaledVector(_sample.up, racer.airY || 0);
      _desiredPos.copy(_pivot).addScaledVector(_fwd, -10.5).addScaledVector(_above, 3.4);
      _desiredLook.copy(_pivot).addScaledVector(_fwd, 14).addScaledVector(_above, -0.4);
    } else {
      followRig(racer, track, safeDt, boosting);
    }
    const following = !isFalling && !isLookBack && !isCannon;

    // Snap immediately on first frame, rescue cut, or Look-Back toggle to avoid whip-panning
    if (!initialized || isLookBack !== wasLookBack) {
      _camPos.copy(_desiredPos);
      _camLook.copy(_desiredLook);
      _ease.set(0, 0, 0);
      _easeLook.set(0, 0, 0);
      initialized = true;
    } else if (following || isCannon) {
      // These hold the kart steady on the screen by themselves; only the hand-over between shots is eased
      if (!(wasFollowing || wasCannon) || isCannon !== wasCannon) {
        _ease.subVectors(_camPos, _desiredPos);
        _easeLook.subVectors(_camLook, _desiredLook);
      }
      _ease.multiplyScalar(Math.exp(-(isCannon ? 4.5 : 6) * safeDt));
      _easeLook.multiplyScalar(Math.exp(-(isCannon ? 6 : 7) * safeDt));
      _camPos.addVectors(_desiredPos, _ease);
      _camLook.addVectors(_desiredLook, _easeLook);
    } else {
      const posRate = isFalling ? 6.5 : 18.0;
      const lookRate = isFalling ? 9.5 : 20.0;
      const posSpring = 1 - Math.exp(-posRate * safeDt);
      const lookSpring = 1 - Math.exp(-lookRate * safeDt);
      _camPos.lerp(_desiredPos, posSpring);
      _camLook.lerp(_desiredLook, lookSpring);
    }
    wasFollowing = following;
    wasLookBack = isLookBack;
    wasFalling = isFalling;
    wasRespawning = isRespawning;
    wasCannon = isCannon;

    // Damped hit shake
    camera.position.copy(_camPos);
    if (shakeTrauma > 0.005) {
      const mag = shakeTrauma * shakeTrauma * 0.55;
      camera.position.addScaledVector(_sample.right, Math.sin(time * 62) * mag);
      camera.position.addScaledVector(_sample.up, Math.cos(time * 74) * mag * 0.7);
      shakeTrauma = Math.max(0, shakeTrauma - safeDt * 2.4);
    }

    leanTo(levelled(_sample), 1 - Math.exp(-8 * safeDt));
    camera.lookAt(_camLook);

    // Dynamic Boost + Speed + Airtime FOV Kick (calibrated for BASE_MAX_SPEED = 48.0)
    if (following) {
      applyFov(rigFov, Math.min(1, safeDt * 9));
    } else {
      applyFov(isFalling ? 64.0 : isLookBack ? 64.5 : 76.0, Math.min(1, safeDt * 6.5));
    }
  }

  /**
   * Over the line: swing round from behind to look the winner (or not) in the face. Everything is
   * measured from the kart, which is still going flat out, so it never leaves the picture.
   */
  let swing = null;
  function updateFinishOrbit(racer, track, dt, time) {
    const safeDt = Math.min(0.1, Math.max(0.001, dt || 0.016));
    sampleTrack(track, racer.t, _sample);
    const heading = racer.heading || 0;
    _forward
      .copy(_sample.tangent)
      .multiplyScalar(Math.cos(heading))
      .addScaledVector(_sample.right, Math.sin(heading))
      .normalize();

    if (!swing) {
      _ease.subVectors(_camPos, racer.worldPos);
      const back = -_ease.dot(_forward);
      const height = _ease.dot(_sample.up);
      swing = { t: 0, dist: THREE.MathUtils.clamp(back, 4, 14), height: THREE.MathUtils.clamp(height, 1.5, 8), at: time };
      _easeLook.subVectors(_camLook, racer.worldPos);
      if (!initialized || _easeLook.length() > 30) _easeLook.set(0, 1.15, 0);
    }
    swing.t = Math.min(1, swing.t + safeDt / 1.5);
    const k = swing.t * swing.t * (3 - 2 * swing.t);
    const angle = THREE.MathUtils.lerp(Math.PI, 0.52, k) + Math.sin((time - swing.at) * 0.9) * 0.3 * k;
    const dist = THREE.MathUtils.lerp(swing.dist, 6.8, k);
    const height = THREE.MathUtils.lerp(swing.height, 2.55, k) + Math.sin(k * Math.PI) * 1.2;

    _camPos
      .copy(racer.worldPos)
      .addScaledVector(_forward, dist * Math.cos(angle))
      .addScaledVector(_sample.right, dist * Math.sin(angle))
      .addScaledVector(_sample.up, height);
    _easeLook.multiplyScalar(Math.exp(-5 * safeDt));
    // Aim a little over the driver, which leaves the kart clear of the words across the middle
    _camLook.copy(racer.worldPos).addScaledVector(_sample.up, 1.15 + 1.1 * k).add(_easeLook);
    initialized = true;

    camera.position.copy(_camPos);
    leanTo(_sample.up, 1 - Math.exp(-6 * safeDt));
    camera.lookAt(_camLook);
    applyFov(52, Math.min(1, safeDt * 4.5));
  }

  const podiumAt = { x: 0, y: 0, z: 0, half: 0, up: 0, sway: 0, lift: 0 };
  /**
   * Glides between the shots of the prize-giving (see podium.js). However tall or wide the phone,
   * `half` metres either side of the middle stay in the picture; `lift` holds the action up clear
   * of the words along the bottom, and `columns` leaves room for the cards.
   */
  function updatePodiumOrbit(time, dt, shot, cut = false) {
    applyFov(48, 1);
    const wide = camera.aspect > 1;
    const k = cut ? 1 : 1 - Math.exp(-2.6 * dt);
    for (const name in podiumAt) {
      let want = shot[name];
      if (shot.columns && wide && name === 'half') want /= 0.4;
      if (shot.columns && !wide) want = name === 'half' ? 9 : name === 'lift' ? 0.32 : want; // the cards are underneath instead
      podiumAt[name] += (want - podiumAt[name]) * k;
    }
    const { x, y, z, half, up, sway, lift } = podiumAt;
    const tall = Math.tan((camera.fov * Math.PI) / 360);
    const dist = Math.max(9.5, half / (tall * Math.min(1.8, camera.aspect)));
    const angle = Math.sin(time * 0.45) * sway;
    const flat = Math.cos(up) * dist;
    camera.position.set(x + Math.sin(angle) * flat, y + Math.sin(up) * dist, z + Math.cos(angle) * flat);
    upright();
    _camLook.set(x, y - lift * tall * dist, z);
    if (podiumShake > 0.002) {
      podiumShake *= Math.exp(-5 * dt);
      _camLook.y += Math.sin(time * 61) * podiumShake;
      _camLook.x += Math.sin(time * 47) * podiumShake * 0.6;
    }
    camera.lookAt(_camLook);
  }
  let podiumShake = 0;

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
    shakePodium: (amount) => (podiumShake = amount),
  };
}
