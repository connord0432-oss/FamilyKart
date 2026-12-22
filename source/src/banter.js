import { castOf, pickLine } from './cast.js';

/**
 * Who says what, and when. Watches the racers for big moments and gives one of them a line, so
 * it works the same offline, hosting or as a guest. Never lets two people talk at once.
 */
export function createBanter({ say, voice, noise, onHit }) {
  const seen = new Map();
  let quiet = 0;
  let localRank = 0;
  let noises = 0;

  function speak(racer, mood, { force = false, volume = 1 } = {}) {
    if (!racer || (quiet > 0 && !force)) return false;
    const line = pickLine(racer, mood);
    if (!line) return false;
    say(racer, line, mood);
    voice(castOf(racer).voice, mood, volume);
    quiet = 3.4;
    return true;
  }

  return {
    speak,
    reset() {
      seen.clear();
      quiet = 0;
      noises = 0;
      localRank = 0;
    },
    update(dt, raceTime, racers, local) {
      quiet = Math.max(0, quiet - dt);
      noises = Math.max(0, noises - dt);
      if (!local) return;

      for (const r of racers) {
        const now = {
          spin: (r.spinTimer || 0) > 0,
          fall: Boolean(r.falling),
          big: (r.starTimer || 0) > 0 || (r.sleighTimer || 0) > 0 || ((r.boostTimer || 0) > 0 && r.boostTier >= 3),
          done: Boolean(r.finished),
        };
        const was = seen.get(r.id) || now;
        seen.set(r.id, now);
        if (now.spin && !was.spin) onHit?.(r);
        const isLocal = r === local;
        const gap = isLocal ? 0 : r.worldPos.distanceTo(local.worldPos);
        const volume = isLocal ? 1 : Math.max(0, 1 - gap / 34) * 0.75;
        if (gap > 34) continue;

        if (now.spin && !was.spin) {
          if (!speak(r, 'hit', { force: isLocal, volume }) && noises <= 0) {
            noise(castOf(r).voice, volume);
            noises = 0.7;
          }
        } else if (now.fall && !was.fall) speak(r, 'fall', { force: isLocal, volume });
        else if (now.big && !was.big && (isLocal || Math.random() < 0.4)) speak(r, 'boost', { volume });
        else if (now.done && !was.done && isLocal) speak(r, r.rank <= 3 ? 'win' : 'lose', { force: true });
      }

      // Overtakes: whoever comes out on top gets to gloat
      if (raceTime > 4 && !local.finished) {
        if (localRank && local.rank > localRank && Math.random() < 0.6) {
          const rival = racers.find((r) => r.rank === local.rank - 1);
          if (rival && rival.worldPos.distanceTo(local.worldPos) < 26) speak(rival, 'pass', { volume: 0.8 });
        } else if (localRank && local.rank < localRank && Math.random() < 0.4) speak(local, 'pass');
        localRank = local.rank;
      }
    },
    /** Someone let fly with an item. */
    fired(racer, local) {
      if (racer === local ? Math.random() < 0.5 : racer?.worldPos && racer.worldPos.distanceTo(local.worldPos) < 22 && Math.random() < 0.4) speak(racer, 'fire');
    },
  };
}
