/**
 * Keeps count of the daft things everyone does over a cup, then makes sure all eight racers
 * go home with something. Only runs where the race is refereed (offline, or on the host).
 */
const AWARDS = [
  { key: 'hitsTaken', min: 2, icon: '🎯', title: 'Human Target', text: (n) => `Hit ${n} times. It wasn't personal. Mostly.` },
  { key: 'hitsLanded', min: 2, icon: '😈', title: 'Top of the Naughty List', text: (n) => `Hit other people ${n} times and enjoyed it.` },
  { key: 'falls', min: 1, icon: '🪂', title: 'Gravity Tester', text: (n) => `Fell off ${n === 1 ? 'once' : `${n} times`}. Gravity still works.` },
  { key: 'sprouts', min: 1, icon: '🥬', title: 'Least Fun in a Lift', text: (n) => `${n} sprout${n === 1 ? '' : 's'} eaten. Windows open, please.` },
  { key: 'lead', min: 12, icon: '👑', title: 'Absolute Show-Off', text: (n) => `${Math.round(n)} seconds out in front, waving.` },
  { key: 'sideways', min: 8, icon: '🌀', title: 'Never Knowingly Straight', text: (n) => `${Math.round(n)} seconds spent sideways.` },
  { key: 'offRoad', min: 3, icon: '🌲', title: 'Took the Scenic Route', text: (n) => `${Math.round(n)} seconds admiring the verge.` },
  { key: 'last', min: 10, icon: '🐌', title: 'Fashionably Late', text: (n) => `${Math.round(n)} seconds guarding last place.` },
  { key: 'bumps', min: 3, icon: '🤼', title: 'Close Talker', text: (n) => `${n} bumps. Just being friendly.` },
  { key: 'items', min: 1, icon: '🎁', title: 'Most Generous', text: (n) => `Gave away ${n} items, at speed.` },
];
const CONSOLATION = { icon: '🍪', title: 'Very Good Sport', text: 'Turned up, raced nicely, gets a biscuit.' };

export function createAwards() {
  let tally = {};
  const seen = new Map();
  const of = (id) => (tally[id] ||= Object.fromEntries(AWARDS.map((a) => [a.key, 0])));

  return {
    reset() {
      tally = {};
      seen.clear();
    },
    // The host keeps count, so whoever takes over hosting needs the tally so far
    save: () => tally,
    load(saved) {
      if (saved) tally = saved;
    },
    watch(racers, dt) {
      for (const r of racers) {
        if (r.finished) continue;
        const t = of(r.id);
        if (r.rank === 1) t.lead += dt;
        if (r.rank === racers.length) t.last += dt;
        if (r.drifting) t.sideways += dt;
        if (r.offRoad) t.offRoad += dt;
        if (r.falling && !seen.get(r.id)) t.falls += 1;
        seen.set(r.id, Boolean(r.falling));
      }
    },
    event(ev) {
      if (ev.type === 'hit') {
        of(ev.racer.id).hitsTaken += 1;
        if (ev.by && ev.by !== ev.racer.id) of(ev.by).hitsLanded += 1;
      } else if (ev.type === 'item_use') {
        of(ev.racer.id).items += 1;
        if (ev.item === 'sprout') of(ev.racer.id).sprouts += 1;
      } else if (ev.type === 'kart_bump') {
        if (ev.a) of(ev.a.id).bumps += 1;
        if (ev.b) of(ev.b.id).bumps += 1;
      }
    },
    /** One award each: every prize goes to whoever earned it most and is still empty-handed. */
    give(ids) {
      const out = {};
      for (const a of AWARDS) {
        const best = ids.filter((id) => !out[id]).sort((x, y) => of(y)[a.key] - of(x)[a.key])[0];
        const n = best === undefined ? 0 : of(best)[a.key];
        if (n >= a.min) out[best] = { icon: a.icon, title: a.title, text: a.text(n) };
      }
      for (const id of ids) out[id] ||= { ...CONSOLATION };
      return out;
    },
  };
}
