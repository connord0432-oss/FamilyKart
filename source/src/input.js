/**
 * Unified Keyboard, Gamepad API, and Mobile Touch Input Controller.
 * Outputs normalized frame input:
 * {
 *   steer (-1..1), throttle (0..1), brake (0..1),
 *   drift, driftJustPressed, trickJustPressed,
 *   itemJustPressed, pauseJustPressed, lookBack
 * }
 */
import { viewport } from './viewport.js';

const VALID_SPEED_CLASSES = new Set(['100cc', '150cc', '200cc']);

export function createInputManager() {
  const keys = new Set();
  const touchState = {
    drift: false,
    item: false,
    gas: false,
    brake: false,
    lookBack: false,
    trick: false,
  };

  let touchSteerAnalog = 0;
  let rightMouseDrift = false;
  let prevDrift = false;
  let prevItem = false;
  let prevPause = false;
  let prevTouchTrick = false;
  let raceActiveForKeys = false;

  // One-shot queued edges so taps between simulation ticks are never dropped
  const queuedEdges = {
    drift: false,
    item: false,
    pause: false,
    trick: false,
  };

  // Track bound touch cleanup hooks for window blur safety
  const blurCleanupFns = [];

  // Detect touch-first devices to enable Auto-Accelerate cleanly by default
  const isTouchDevice =
    typeof window !== 'undefined' &&
    ('ontouchstart' in window ||
      navigator.maxTouchPoints > 0 ||
      (window.matchMedia && window.matchMedia('(pointer: coarse)').matches));

  let autoAccel = isTouchDevice;
  let smartSteer = isTouchDevice; // most people on a phone are new to this
  let speedClass = '100cc'; // a gentle first go; whatever is picked after that is remembered

  const SMART_KEY = isTouchDevice ? 'wlc_smart_steer_touch' : 'wlc_smart_steer';

  // Load saved family accessibility preferences
  try {
    const savedAuto = localStorage.getItem('wlc_auto_accel');
    if (savedAuto !== null) autoAccel = savedAuto === '1';

    const savedSmart = localStorage.getItem(SMART_KEY);
    if (savedSmart !== null) smartSteer = savedSmart === '1';

    const savedSpeed = localStorage.getItem('wlc_speed_class');
    if (savedSpeed && VALID_SPEED_CLASSES.has(savedSpeed)) {
      speedClass = savedSpeed;
    }
  } catch (_) {}

  function setAutoAccel(val) {
    autoAccel = Boolean(val);
    try {
      localStorage.setItem('wlc_auto_accel', autoAccel ? '1' : '0');
    } catch (_) {}
  }

  function getAutoAccel() {
    return autoAccel;
  }

  function setSmartSteer(val) {
    smartSteer = Boolean(val);
    try {
      localStorage.setItem(SMART_KEY, smartSteer ? '1' : '0');
    } catch (_) {}
  }

  function getSmartSteer() {
    return smartSteer;
  }

  function setSpeedClass(val) {
    speedClass = VALID_SPEED_CLASSES.has(val) ? val : '150cc';
    try {
      localStorage.setItem('wlc_speed_class', speedClass);
    } catch (_) {}
  }

  function getSpeedClass() {
    return speedClass;
  }

  function onKeyDown(e) {
    // Do not hijack typing in custom name or room code inputs
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    const wasDown = keys.has(e.code);
    keys.add(e.code);
    if (!wasDown) {
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        queuedEdges.drift = true;
        queuedEdges.trick = true;
      } else if (e.code === 'Space' || e.code === 'KeyE' || e.code === 'KeyF') {
        queuedEdges.item = true;
      } else if (e.code === 'Escape' || e.code === 'KeyP') {
        queuedEdges.pause = true;
      }
    }
    const preventCodes = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];
    if (raceActiveForKeys) preventCodes.push('Tab');
    if (preventCodes.includes(e.code)) {
      e.preventDefault();
    }
  }

  function onKeyUp(e) {
    keys.delete(e.code);
  }

  // Safe mobile haptic pulse helper
  function vibrate(ms = 10) {
    if (isTouchDevice && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(ms);
      } catch (_) {}
    }
  }

  function clearTouchState() {
    touchState.drift = false;
    touchState.item = false;
    touchState.gas = false;
    touchState.brake = false;
    touchState.lookBack = false;
    touchState.trick = false;
    touchSteerAnalog = 0;
  }

  function resetTouchBindings() {
    clearTouchState();
    for (let i = 0; i < blurCleanupFns.length; i++) {
      blurCleanupFns[i]();
    }
    blurCleanupFns.length = 0;
  }

  function clearHeldInputs() {
    keys.clear();
    rightMouseDrift = false;
    queuedEdges.drift = false;
    queuedEdges.item = false;
    queuedEdges.pause = false;
    queuedEdges.trick = false;
    clearTouchState();
    for (let i = 0; i < blurCleanupFns.length; i++) {
      blurCleanupFns[i]();
    }
  }

  function onBlur() {
    clearHeldInputs();
  }

  function onVisibilityChange() {
    if (document.hidden) clearHeldInputs();
  }

  function onMouseDown(e) {
    if (e.button === 2) {
      if (!rightMouseDrift) {
        queuedEdges.drift = true;
        queuedEdges.trick = true;
      }
      rightMouseDrift = true;
    }
  }

  function onMouseUp(e) {
    if (e.button === 2) rightMouseDrift = false;
  }

  function onGamepadDisconnected() {
    clearHeldInputs();
  }

  function onContextMenu(e) {
    const target = e.target;
    if (!target) return;
    const tag = target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (target.closest && (target.closest('#app') || target.closest('.touch-controls') || target.closest('.hud-tool-btn'))) {
      e.preventDefault();
    }
  }

  window.addEventListener('keydown', onKeyDown, { passive: false });
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  window.addEventListener('pagehide', onBlur);
  window.addEventListener('orientationchange', onBlur);
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  window.addEventListener('contextmenu', onContextMenu);
  window.addEventListener('gamepaddisconnected', onGamepadDisconnected);

  /**
   * Bind a touch button DOM element to a control flag with multi-touch pointer safety.
   */
  function bindTouchControl(el, keyName) {
    if (!el) return;
    const activePointers = new Set();
    el.style.touchAction = 'none';

    const press = (e) => {
      e.preventDefault();
      activePointers.add(e.pointerId);
      if (!touchState[keyName]) {
        if (keyName === 'drift') {
          queuedEdges.drift = true;
          queuedEdges.trick = true;
        } else if (keyName === 'item') {
          queuedEdges.item = true;
        } else if (keyName === 'trick') {
          queuedEdges.trick = true;
        }
      }
      touchState[keyName] = true;
      el.classList.add('pressed');
      vibrate(8);
      if (el.setPointerCapture) {
        try {
          el.setPointerCapture(e.pointerId);
        } catch (_) {}
      }
    };

    const release = (e) => {
      activePointers.delete(e.pointerId);
      if (activePointers.size === 0) {
        touchState[keyName] = false;
        el.classList.remove('pressed');
      }
    };

    blurCleanupFns.push(() => {
      activePointers.clear();
      el.classList.remove('pressed');
    });

    el.addEventListener('pointerdown', press, { passive: false });
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('lostpointercapture', release);
  }

  /**
   * Steering for a left thumb that can land anywhere in the zone. Land on the pad and its middle is
   * straight ahead, so tapping an arrow works too. Land elsewhere and the pad moves to the thumb.
   * Push past the edge and the pad is dragged along, so turning back always answers at once.
   */
  function bindSteerZone(zone, pad, knob) {
    if (!zone || !pad || !knob) return;
    let thumb = null;
    let home = null;
    let middle = 0;
    let reach = 50;

    const show = (steer) => {
      touchSteerAnalog = steer;
      knob.style.transform = `translate(${(steer * reach).toFixed(1)}px, 0)`;
      pad.classList.toggle('to-left', steer < -0.2);
      pad.classList.toggle('to-right', steer > 0.2);
    };
    const placePad = (y) => {
      pad.style.transform = `translate(${(middle - home.x).toFixed(1)}px, ${(y - home.y).toFixed(1)}px)`;
    };
    const steerTo = (x) => {
      let off = x - middle;
      if (Math.abs(off) > reach) {
        middle = x - Math.sign(off) * reach;
        off = Math.sign(off) * reach;
      }
      const dead = 3;
      return (Math.sign(off) * Math.max(0, Math.abs(off) - dead)) / (reach - dead);
    };
    const letGo = () => {
      thumb = null;
      pad.classList.remove('held', 'to-left', 'to-right');
      pad.style.transform = '';
      show(0);
    };

    let padY = 0;
    const take = (e) => {
      thumb = e.pointerId;
      pad.style.transform = '';
      home = viewport.box(pad);
      reach = home.w * 0.34;
      const p = viewport.point(e);
      const onPad = Math.abs(p.x - home.x) < home.w / 2 && Math.abs(p.y - home.y) < home.h / 2;
      middle = onPad ? home.x : p.x;
      padY = onPad ? home.y : p.y;
      pad.classList.add('held');
      show(steerTo(p.x));
      placePad(padY);
      vibrate(8);
      try {
        zone.setPointerCapture(e.pointerId);
      } catch (_) {}
    };
    zone.addEventListener(
      'pointerdown',
      (e) => {
        e.preventDefault();
        if (thumb === null) take(e);
      },
      { passive: false }
    );
    zone.addEventListener(
      'pointermove',
      (e) => {
        e.preventDefault();
        if (e.pointerId !== thumb) {
          // A palm is resting here doing nothing, and this is the thumb that means to steer
          if (e.buttons && Math.abs(touchSteerAnalog) < 0.15) take(e);
          return;
        }
        show(steerTo(viewport.point(e).x));
        placePad(padY);
      },
      { passive: false }
    );
    for (const end of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      zone.addEventListener(end, (e) => e.pointerId === thumb && letGo());
    }
    blurCleanupFns.push(letGo);
  }

  /**
   * The right thumb's corner. A touch presses whichever button is nearest, so nobody has to look
   * down to hit one. `buttons` maps a control name to its element.
   */
  function bindThumbZone(zone, buttons) {
    if (!zone) return;
    const held = new Map();
    const names = Object.keys(buttons).filter((name) => buttons[name]);

    const nearest = (p) => {
      let best = null;
      let bestGap = Infinity;
      for (const name of names) {
        if (buttons[name].offsetWidth === 0) continue;
        const b = viewport.box(buttons[name]);
        const gap = Math.hypot(p.x - b.x, p.y - b.y) - b.w / 2;
        if (gap < bestGap) {
          bestGap = gap;
          best = name;
        }
      }
      // The brake only answers to a touch that means it
      if (best === 'brake' && bestGap > 6) return 'drift';
      return best;
    };
    const release = (e) => {
      const name = held.get(e.pointerId);
      if (!name) return;
      held.delete(e.pointerId);
      if ([...held.values()].includes(name)) return;
      touchState[name] = false;
      buttons[name].classList.remove('pressed');
    };

    zone.addEventListener(
      'pointerdown',
      (e) => {
        e.preventDefault();
        const name = nearest(viewport.point(e));
        if (!name) return;
        held.set(e.pointerId, name);
        if (!touchState[name]) {
          if (name === 'drift') {
            queuedEdges.drift = true;
            queuedEdges.trick = true;
          } else if (name === 'item') queuedEdges.item = true;
        }
        touchState[name] = true;
        buttons[name].classList.add('pressed');
        vibrate(8);
        try {
          zone.setPointerCapture(e.pointerId);
        } catch (_) {}
      },
      { passive: false }
    );
    for (const end of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(end, release);
    blurCleanupFns.push(() => {
      held.clear();
      names.forEach((name) => buttons[name].classList.remove('pressed'));
    });
  }

  /**
   * Poll Keyboard + Gamepad + Touch into one unified frame snapshot.
   * Space is dedicated exclusively to Item. Drift/Trick share a clean single edge (fresh press only).
   * Pass `inRace = true` only during active intro/racing so Tab stays available for menus.
   */
  function poll(_isAirborne, inRace = true) {
    raceActiveForKeys = Boolean(inRace);
    let steer = 0;
    let throttle = 0;
    let brake = 0;
    let drift = false;
    let item = false;
    let pause = false;
    let lookBack = false;

    // 1. Keyboard
    if (keys.has('KeyA') || keys.has('ArrowLeft')) steer -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) steer += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) throttle = 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) brake = 1;
    if (keys.has('ShiftLeft') || keys.has('ShiftRight') || rightMouseDrift) drift = true;
    if (keys.has('Space') || keys.has('KeyE') || keys.has('KeyF')) item = true;
    if (keys.has('Escape') || keys.has('KeyP')) pause = true;
    if (keys.has('KeyC') || (raceActiveForKeys && keys.has('Tab'))) lookBack = true;

    // 2. Touch Controls (proportional analog slide-steering + Gas/Brake/Drift/Item)
    steer += touchSteerAnalog;
    if (touchState.gas) throttle = 1;
    if (touchState.drift) drift = true;
    if (touchState.item) item = true;
    if (touchState.brake) brake = 1;
    if (touchState.lookBack) lookBack = true;

    // 3. Standard Gamepad API
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (let i = 0; i < pads.length; i++) {
      const gp = pads[i];
      if (!gp || !gp.connected) continue;

      const lx = gp.axes[0] || 0;
      if (Math.abs(lx) > 0.15) {
        steer = Math.max(-1, Math.min(1, steer + lx));
      }
      // D-pad left/right
      if (gp.buttons[14]?.pressed) steer -= 1;
      if (gp.buttons[15]?.pressed) steer += 1;

      // Gas: A (0) or R2 (7)
      const r2 = gp.buttons[7]?.value || 0;
      if (gp.buttons[0]?.pressed || r2 > 0.15) {
        throttle = Math.max(throttle, gp.buttons[0]?.pressed ? 1 : r2);
      }

      // Brake: L2 (6)
      const l2 = gp.buttons[6]?.value || 0;
      if (l2 > 0.2) brake = Math.max(brake, l2);

      // Drift / Trick: R1 (5) or B (1)
      if (gp.buttons[5]?.pressed || gp.buttons[1]?.pressed) drift = true;

      // Item: L1 (4) or X (2)
      if (gp.buttons[4]?.pressed || gp.buttons[2]?.pressed) item = true;

      // Look-Back: Y (3)
      if (gp.buttons[3]?.pressed) lookBack = true;

      // Pause: Start (9)
      if (gp.buttons[9]?.pressed) pause = true;
      break;
    }

    steer = Math.max(-1, Math.min(1, steer));

    const manualThrottle = throttle;
    // Manual braking takes priority over Auto Gas & simultaneous W+S (except deliberate brake-drifting).
    if (autoAccel && brake < 0.2) {
      throttle = 1;
    } else if (!drift && brake >= 0.2) {
      throttle = 0;
    }

    const driftJustPressed = (drift && !prevDrift) || queuedEdges.drift;
    const itemJustPressed = (item && !prevItem) || queuedEdges.item;
    const pauseJustPressed = (pause && !prevPause) || queuedEdges.pause;
    const touchTrickJustPressed = touchState.trick && !prevTouchTrick;
    const trickJustPressed = driftJustPressed || touchTrickJustPressed || queuedEdges.trick;

    queuedEdges.drift = false;
    queuedEdges.item = false;
    queuedEdges.pause = false;
    queuedEdges.trick = false;

    prevDrift = drift;
    prevItem = item;
    prevPause = pause;
    prevTouchTrick = touchState.trick;

    return {
      steer,
      throttle,
      manualThrottle,
      brake,
      drift,
      driftJustPressed,
      trickJustPressed,
      itemJustPressed,
      pauseJustPressed,
      lookBack,
    };
  }

  function consumeDriftEdge() {
    queuedEdges.drift = false;
    queuedEdges.trick = false;
    prevDrift = true;
  }

  function setRaceInputActive(active) {
    if (Boolean(active) !== raceActiveForKeys) {
      for (const key in queuedEdges) queuedEdges[key] = false; // a key pressed in a menu is not for the race
    }
    raceActiveForKeys = Boolean(active);
  }

  return {
    poll,
    bindTouchControl,
    bindSteerZone,
    bindThumbZone,
    resetTouchBindings,
    clearHeldInputs,
    consumeDriftEdge,
    setRaceInputActive,
    vibrate,
    setAutoAccel,
    getAutoAccel,
    setSmartSteer,
    getSmartSteer,
    setSpeedClass,
    getSpeedClass,
    isTouchDevice,
  };
}
