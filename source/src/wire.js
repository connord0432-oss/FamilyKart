import { ITEM_KEYS } from './items.js';

/**
 * Race messages packed into bytes. A host phone sends one of these to every other phone twenty
 * times a second, so names and spare digits are left out: both ends know the order things come in.
 * Karts are sent in starting order, which is the same on every phone.
 */
export const WORLD = 1; // host to guests: every kart and every item on the road
export const MINE = 2; // guest to host: just their own kart

const CAUSES = [null, 'bump', 'snow', 'gift', 'bell', 'blizzard', 'sprout', 'star'];
const TIMERS = [
  ['boostTimer', 50],
  ['starTimer', 25],
  ['spinTimer', 50],
  ['invulnTimer', 25],
  ['sleighTimer', 25],
  ['shrinkTimer', 25],
  ['respawnTimer', 100],
  ['rouletteTimer', 50],
];
const FLAGS = ['drifting', 'trickActive', 'drafting', 'smartSteer', 'falling', 'onWater', 'finished', 'classified', 'flying'];

const out = new DataView(new ArrayBuffer(6000));
let at = 0;
let input = out;

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v) || 0;
const putU8 = (v) => out.setUint8(at++, clamp(Math.round(v), 0, 255));
const putI8 = (v) => out.setInt8(at++, clamp(Math.round(v), -127, 127));
const putU16 = (v) => (out.setUint16(at, clamp(Math.round(v), 0, 65535)), (at += 2));
const putI16 = (v) => (out.setInt16(at, clamp(Math.round(v), -32767, 32767)), (at += 2));
const putU32 = (v) => (out.setUint32(at, v >>> 0), (at += 4));
const putF32 = (v) => (out.setFloat32(at, v || 0), (at += 4));
const getU8 = () => input.getUint8(at++);
const getI8 = () => input.getInt8(at++);
const getU16 = () => ((at += 2), input.getUint16(at - 2));
const getI16 = () => ((at += 2), input.getInt16(at - 2));
const getU32 = () => ((at += 4), input.getUint32(at - 4));
const getF32 = () => ((at += 4), input.getFloat32(at - 4));

// 65536 steps round the lap is about 2 cm of road
const putT = (t) => (out.setUint16(at, Math.round(t * 65536) & 65535), (at += 2));
const getT = () => getU16() / 65536;
const itemCode = (item) => (item ? ITEM_KEYS.indexOf(item) + 1 : 0);
const itemOf = (code) => (code ? ITEM_KEYS[code - 1] || null : null);

/** A short stand-in for a race's id, so leftovers from the last race can be told apart. */
export function raceTag(id) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) & 65535;
  return h;
}

/** Is a newer than b, for counters that wrap round at 65536? */
export const isNewer = (a, b) => ((a - b) & 65535) > 0 && ((a - b) & 65535) < 32768;

function putKart(r) {
  let flags = 0;
  for (let i = 0; i < FLAGS.length; i++) if (r[FLAGS[i]] || (FLAGS[i] === 'flying' && r.cannon)) flags |= 1 << i;
  flags |= ((r.driftDir || 0) + 1) << 9;
  flags |= clamp(r.driftTier || 0, 0, 3) << 11;
  flags |= clamp(r.boostTier || 0, 0, 3) << 13;
  let timers = 0;
  for (let i = 0; i < TIMERS.length; i++) if (r[TIMERS[i][0]] > 0) timers |= 1 << i;

  putT(r.t);
  putI16(r.lat * 100);
  putI16(r.speed * 100);
  putI16(r.heading * 5000);
  putI8((r.steerInput || 0) * 100);
  putU16(flags);
  putU8(clamp(r.lap || 1, 0, 15) * 4 + clamp(r.checkpoint || 0, 0, 3));
  putU8(timers);
  for (let i = 0; i < TIMERS.length; i++) if (timers & (1 << i)) putU8(Math.max(1, r[TIMERS[i][0]] * TIMERS[i][1]));
  putI16((r.airY || r.hopY || 0) * 100);
  if (r.trickActive) {
    putU8(r.trickType || 0);
    putU8((r.trickProgress || 0) * 200);
  }
  if (r.finished) {
    putF32(r.finishTime);
    putF32(r.bestLap);
  }
}

function getKart(k) {
  k.t = getT();
  k.lat = getI16() / 100;
  k.speed = getI16() / 100;
  k.heading = getI16() / 5000;
  k.steer = getI8() / 100;
  const flags = getU16();
  for (let i = 0; i < FLAGS.length; i++) k[FLAGS[i]] = (flags & (1 << i)) !== 0;
  k.driftDir = ((flags >> 9) & 3) - 1;
  k.driftTier = (flags >> 11) & 3;
  k.boostTier = (flags >> 13) & 3;
  const lap = getU8();
  k.lap = lap >> 2;
  k.checkpoint = lap & 3;
  const timers = getU8();
  for (let i = 0; i < TIMERS.length; i++) k[TIMERS[i][0]] = timers & (1 << i) ? getU8() / TIMERS[i][1] : 0;
  k.airY = getI16() / 100;
  k.trickType = k.trickActive ? getU8() : 0;
  k.trickProgress = k.trickActive ? getU8() / 200 : 0;
  k.finishTime = k.finished ? getF32() : null;
  k.bestLap = (k.finished && getF32()) || null;
  // The same sum physics.js does, so it need not be sent
  k.totalProgress = k.lap === 1 && k.checkpoint === 0 && k.t > 0.8 ? k.t - 1 : k.lap - 1 + k.t;
  return k;
}

function putBits(list) {
  putU8(list.length);
  for (let i = 0; i < list.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8 && i + j < list.length; j++) if (list[i + j].active) byte |= 1 << j;
    out.setUint8(at++, byte);
  }
}

function getBits(list) {
  const n = getU8();
  list.length = n;
  for (let i = 0; i < n; i += 8) {
    const byte = getU8();
    for (let j = 0; j < 8 && i + j < n; j++) list[i + j] = byte & (1 << j) ? 1 : 0;
  }
  return list;
}

let sentTraps = '';
let trapsDue = 0;

/** Which phone each message goes to only changes these bytes, so the rest is packed once. */
export const HEADER = { echo: 13, held: 17, ack: 19 };

/**
 * Everything the guests need. Traps lie still, so those go out when they change and now and then.
 */
export function packWorld({ tag, seq, clock, phase, raceTime, countdown, lanterns, grace }, racers, items) {
  at = 0;
  putU8(WORLD);
  putU16(tag);
  putU16(seq);
  putU32(clock);
  putF32(phase === 'race' ? raceTime : -countdown);
  at = 20; // the per-guest bytes
  putU8((lanterns || 0) * 2 + (phase === 'race' ? 1 : 0));
  putU8(grace == null ? 255 : clamp(grace * 4, 0, 250));
  putU8(racers.length);
  for (const r of racers) {
    putKart(r);
    putU8((r.coins || 0) * 16 + itemCode(r.item));
    putU8(clamp(r.itemCharges || 0, 0, 3) * 16 + itemCode(r.trailedItem));
    if (r.rouletteTimer > 0) putU8(itemCode(r.rouletteDisplay));
    if (r.spinTimer > 0) {
      const by = racers.findIndex((x) => x.id === r.spinBy);
      putU8(Math.max(0, CAUSES.indexOf(r.spinCause || null)) * 16 + by + 1);
    }
  }
  if (!items) {
    putU8(0);
  } else {
    const who = (id) => racers.findIndex((r) => r.id === id) + 1;
    let traps = '';
    for (const h of items.hazards) traps += `${h.id},`;
    for (const c of items.droppedCoins) traps += `${c.id};`;
    trapsDue -= 1;
    const withTraps = traps !== sentTraps || trapsDue <= 0;
    putU8(withTraps ? 3 : 1);
    putBits(items.boxes);
    putBits(items.coins);
    putU8(items.projectiles.length);
    for (const p of items.projectiles) {
      putU16(p.id & 65535);
      putT(p.t);
      putI16(p.lat * 100);
      putU8(who(p.ownerId) * 16 + who(p.targetId));
    }
    putU8(items.blueShells.length);
    for (const b of items.blueShells) {
      putU16(b.id & 65535);
      putT(b.t);
      putI16(b.lat * 100);
      putU8(who(b.ownerId) * 16 + who(b.targetId));
      putU8(b.state === 'circling' ? 1 + clamp(b.circleTimer, 0, 5) * 50 : 0);
    }
    if (withTraps) {
      sentTraps = traps;
      trapsDue = 6;
      putU8(items.hazards.length);
      for (const h of items.hazards) {
        putU16(h.id & 65535);
        putT(h.t);
        putI16(h.lat * 100);
        putU8(who(h.ownerId));
        putU8(h.colorIdx || 0);
        putU8(h.life * 8);
      }
      putU8(items.droppedCoins.length);
      for (const c of items.droppedCoins) {
        putU16(c.id & 65535);
        putT(c.t);
        putI16(c.lat * 100);
        putU8(who(c.ownerId));
        putU8(c.life * 8);
      }
    }
  }
  return new DataView(out.buffer.slice(0, at));
}

const world = { type: 'world', racers: [], items: null };
const worldItems = { boxes: [], coins: [], projectiles: [], blueShells: [], hazards: null, droppedCoins: null };

/** The result is reused for the next message, so copy out anything worth keeping. */
export function unpackWorld(view, racerIds) {
  input = view;
  at = 1;
  world.tag = getU16();
  world.seq = getU16();
  world.clock = getU32();
  const time = getF32();
  world.echo = getU32();
  world.held = getU16();
  world.ack = getU8();
  const bits = getU8();
  world.phase = bits & 1 ? 'race' : 'intro';
  world.raceTime = bits & 1 ? time : 0;
  world.countdown = bits & 1 ? 0 : -time;
  world.lanterns = bits >> 1;
  const grace = getU8();
  world.grace = grace === 255 ? null : grace / 4;
  const n = getU8();
  world.racers.length = n;
  const who = (code) => (code ? racerIds[code - 1] ?? null : null);
  for (let i = 0; i < n; i++) {
    const k = getKart((world.racers[i] ||= {}));
    const a = getU8();
    const b = getU8();
    k.coins = a >> 4;
    k.item = itemOf(a & 15);
    k.itemCharges = b >> 4;
    k.trailedItem = itemOf(b & 15);
    k.rouletteDisplay = k.rouletteTimer > 0 ? itemOf(getU8()) : k.item;
    const spin = k.spinTimer > 0 ? getU8() : 0;
    k.spinCause = CAUSES[spin >> 4] || null;
    k.spinBy = who(spin & 15);
  }
  const has = getU8();
  world.items = has ? worldItems : null;
  if (!has) return world;
  getBits(worldItems.boxes);
  getBits(worldItems.coins);
  const list = (read) => Array.from({ length: getU8() }, read);
  worldItems.projectiles = list(() => {
    const p = { id: getU16(), t: getT(), lat: getI16() / 100 };
    const ids = getU8();
    p.ownerId = who(ids >> 4);
    p.targetId = who(ids & 15);
    return p;
  });
  worldItems.blueShells = list(() => {
    const p = { id: getU16(), t: getT(), lat: getI16() / 100 };
    const ids = getU8();
    p.ownerId = who(ids >> 4);
    p.targetId = who(ids & 15);
    const c = getU8();
    p.state = c ? 'circling' : 'flying';
    p.circleTimer = c ? (c - 1) / 50 : 0.65;
    return p;
  });
  const traps = has & 2;
  worldItems.hazards = traps
    ? list(() => ({ id: getU16(), t: getT(), lat: getI16() / 100, ownerId: who(getU8()), colorIdx: getU8(), life: getU8() / 8 }))
    : null;
  worldItems.droppedCoins = traps
    ? list(() => ({ id: getU16(), t: getT(), lat: getI16() / 100, ownerId: who(getU8()), life: getU8() / 8 }))
    : null;
  return world;
}

export function packMine({ tag, seq, stamp, hostTime, life }, racer) {
  at = 0;
  putU8(MINE);
  putU16(tag);
  putU16(seq);
  putU32(stamp);
  putU32(hostTime);
  putU8(life & 255);
  putKart(racer);
  return new DataView(out.buffer.slice(0, at));
}

const mine = {};
export function unpackMine(view) {
  input = view;
  at = 1;
  mine.tag = getU16();
  mine.seq = getU16();
  mine.stamp = getU32();
  mine.hostTime = getU32();
  mine.life = getU8();
  return getKart(mine);
}
