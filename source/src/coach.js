/**
 * Teaches the controls inside the first race. One tip at a time, next to the thing it is about,
 * and each one is gone for good as soon as the player has done it.
 */
const KEY = 'wlc_lessons';
const PATIENCE = 12; // seconds a tip stays up before leaving a player alone until the next race
const GAP = 1.6; // quiet time between tips

export function createCoach() {
  let known = {};
  let tip = '';
  let quiet = 0;
  let steered = 0;
  let charged = false; // sparks were showing a moment ago
  let shownFor = {};

  try {
    known = JSON.parse(localStorage.getItem(KEY) || '{}') || {};
  } catch (_) {}

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(known));
    } catch (_) {}
  }

  function learn(id) {
    if (known[id]) return;
    known[id] = true;
    save();
    if (tip === id) quiet = GAP;
  }

  return {
    /** True until they have steered for themselves once, so the first grid is not all rocket starts. */
    isNew: () => !known.steer,

    newRace() {
      tip = '';
      quiet = 0;
      steered = 0;
      charged = false;
      shownFor = {};
    },

    startAgain() {
      known = {};
      save();
      this.newRace();
    },

    /** Call every frame. Gives back the tip to show, or ''. `racing` is false during the countdown. */
    update(dt, me, input, racing) {
      if (known.steer && known.drift && known.release && known.item) return '';
      if (Math.abs(input.steer) > 0.3) steered += dt;
      if (racing && steered > 0.7) learn('steer');
      const sparks = me.drifting && me.driftTier >= 1;
      if (sparks) learn('drift');
      if (charged && !me.drifting && me.boostTimer > 0) learn('release');
      charged = sparks;
      if (racing && input.itemJustPressed && me.item && !(me.rouletteTimer > 0)) learn('item');

      let next = '';
      const busy = me.finished || me.falling || me.spinTimer > 0;
      quiet = Math.max(0, quiet - dt);
      if (!busy && sparks && !known.release) next = 'release'; // the moment to let go will not wait
      else if (!busy && quiet <= 0) {
        if (!known.steer) next = 'steer';
        else if (!racing) next = '';
        else if (!known.item && me.item && !(me.rouletteTimer > 0)) next = 'item';
        else if (!known.drift || (!known.release && me.drifting)) next = 'drift';
      }
      if (next && racing) {
        shownFor[next] = (shownFor[next] || 0) + dt;
        if (shownFor[next] > PATIENCE) next = '';
      }
      tip = next;
      return tip;
    },
  };
}
