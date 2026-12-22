/**
 * Where another phone's kart is right now.
 *
 * News of it arrives late, unevenly and sometimes not at all. So the kart is drawn where it must
 * have got to since the last news, by carrying on along the road at the same speed, and when fresh
 * news disagrees the difference is steered out gently instead of jumping. Everyone sees everyone
 * else level with where they really are, which is what makes bumps and overtakes feel fair.
 */
const CARRY_LAT = 0.22; // seconds a sideways slide is believed for
const SLIDE = 14; // metres per second
const TELEPORT = 45; // metres of disagreement that means it really did move (a rescue, a restart)

const shortWay = (d) => (d > 0.5 ? d - 1 : d < -0.5 ? d + 1 : d);

export function createTrail() {
  let t = 0;
  let lat = 0;
  let heading = 0;
  let airY = 0;
  let speed = 0; // along the road, laps per second
  let slide = 0; // sideways, metres per second
  let time = -1;
  let held = false; // being rescued or flown somewhere: go exactly where told
  let gapT = 0; // drawn minus true, wearing off
  let gapLat = 0;
  let drawnT = 0;
  let drawnLat = 0;
  let drawn = false;

  const ahead = (now) => Math.min(6, Math.max(0, (now - time) / 1000));
  const trueT = (now) => t + speed * ahead(now);
  const trueLat = (now) => lat + slide * Math.min(CARRY_LAT, ahead(now));

  return {
    /** News, with the local time it was true at. Late news about the past is ignored. */
    push(k, when, now, length) {
      if (time >= 0 && when <= time) return;
      const dt = (when - time) / 1000;
      const moved = shortWay(k.t - t);
      const wasSpeed = speed;
      speed = (k.speed * Math.cos(k.heading)) / length;
      slide = k.speed * Math.sin(k.heading);
      if (time >= 0 && dt > 0.02 && dt < 0.5) {
        // Cutting inside a bend covers more road than the wheels do, so trust the distance covered
        const seen = moved / dt;
        if (speed > 0 && seen > speed * 0.5 && seen < speed * 1.7) speed = (speed + seen) / 2;
        slide = Math.max(-14, Math.min(14, (k.lat - lat) / dt));
      }
      if (wasSpeed > 0 && k.spinTimer > 0) slide = 0;
      t = k.t;
      lat = k.lat;
      heading = k.heading;
      airY = k.airY;
      time = when;
      held = k.falling || k.respawnTimer > 0;
      if (held) speed = slide = 0;
      if (!drawn) return;
      gapT = shortWay(drawnT - trueT(now));
      gapLat = drawnLat - trueLat(now);
      if (Math.abs(gapT) * length > TELEPORT || held) gapT = gapLat = 0;
    },

    /** Move the racer to where it should be drawn. */
    place(racer, now, dt) {
      if (time < 0) return;
      const fade = Math.exp(-dt * 6);
      gapT *= fade;
      // Sideways is what the eye catches, so never quicker than a kart could slide
      gapLat -= Math.sign(gapLat) * Math.min(Math.abs(gapLat) * (1 - fade), SLIDE * dt);
      let nextT = trueT(now) + gapT;
      // A kart that was put too far forward waits for the news to catch up; it never reverses
      if (drawn && speed > 0 && shortWay(nextT - drawnT) < 0 && gapT !== 0) {
        nextT = drawnT + speed * dt * 0.25;
        gapT = shortWay(nextT - trueT(now));
      }
      drawnT = ((nextT % 1) + 1) % 1;
      drawnLat = trueLat(now) + gapLat;
      drawn = true;
      const k = 1 - Math.exp(-dt * 14);
      racer.t = drawnT;
      racer.lat = drawnLat;
      racer.heading += ((ahead(now) > 0.5 ? 0 : heading) - racer.heading) * k;
      racer.airY += ((ahead(now) > 0.7 ? 0 : airY) - racer.airY) * k;
      racer.hopY = racer.airY;
    },

    /** The computer was driving: carry on from where it had got to. */
    startFrom(fromT, fromLat) {
      time = -1;
      drawnT = fromT;
      drawnLat = fromLat;
      drawn = true;
    },

    /** How long since anything was heard, in seconds. */
    age: (now) => (time < 0 ? Infinity : (now - time) / 1000),
    clear() {
      time = -1;
      drawn = false;
      gapT = gapLat = 0;
    },
  };
}
