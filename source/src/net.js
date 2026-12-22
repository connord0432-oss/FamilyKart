import Peer from 'peerjs';
import { WORLD, MINE, HEADER, packWorld, unpackWorld, packMine, unpackMine, raceTag, isNewer } from './wire.js';

/*
 * Family rooms, phone to phone.
 *
 * One phone runs the room (the host) and the others talk to it. Any phone can take that job over:
 * everybody knows the whole line-up and what was last announced, so when the host's phone locks,
 * rings or dies, the next phone in the list carries on and the rest move across to it.
 *
 * Each phone has one address of its own for the whole session. The host also holds the "door", an
 * address made from the room code, which is all a newcomer needs. The matchmaking service is only
 * used to introduce phones to each other; a race carries on without it.
 */
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const DOOR = 'west-lothian-cup-room-';
const PHONE = 'west-lothian-cup-phone-';
const VERSION = 5; // raise it whenever messages change shape, so an old copy of the game is told to refresh
const SEATS = 8;
const SEND_EVERY = 50; // ms between race messages
const FAST_LANE = 77; // any channel number both ends agree on

// How long the host can be quiet before another phone takes over, in ms
const PATIENCE = { lobby: 30000, launch: 12000, race: 3500, results: 12000, podium: 20000 };
const TURN = 3000; // how long each phone in the line of succession gets to answer
const SEAT_KEPT = 180000; // a sleeping phone keeps its place in the lobby this long

const now = () => Date.now(); // unlike performance.now, this keeps going while an iPhone sleeps
const loadedAt = now();
const randomId = () => Array.from({ length: 12 }, () => CODE_CHARS[Math.floor(Math.random() * 32)]).join('');

export function generateRoomCode() {
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
}

export function sanitizeRoomCode(raw) {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4);
}

export function parseRoomFromUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    const room = sanitizeRoomCode(params.get('room') || '');
    return room.length === 4 ? room : '';
  } catch (_) {
    return '';
  }
}

export function buildInviteUrl(code) {
  const clean = sanitizeRoomCode(code);
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}?room=${clean}`;
}

/** Stays with the phone, so tapping the invite again brings you back to your own seat. */
function phoneId() {
  try {
    const known = localStorage.getItem('wlc_phone') || randomId();
    localStorage.setItem('wlc_phone', known);
    return known;
  } catch (_) {
    return randomId();
  }
}

/** Stays with the tab, so a reload (Safari does it by itself when short of memory) can carry on. */
const SEAT = 'wlc_seat';
function savedSeat() {
  try {
    const seat = JSON.parse(sessionStorage.getItem(SEAT) || 'null');
    return seat && now() - seat.at < 20 * 60000 ? seat : null;
  } catch (_) {
    return null;
  }
}
function saveSeat(seat) {
  try {
    if (seat) sessionStorage.setItem(SEAT, JSON.stringify({ ...seat, at: now() }));
    else sessionStorage.removeItem(SEAT);
  } catch (_) {}
}

export function createNetManager(callbacks = {}) {
  const phone = phoneId();
  const visit = randomId(); // this one loading of the page
  let role = 'offline'; // 'offline' | 'host' | 'guest'
  let roomCode = '';
  let doorKey = ''; // lets the next host take over the room code straight away
  let epoch = 0; // how many times the room has changed hands
  let myId = 'p_local';
  let myProfile = {};
  let players = []; // everyone with a seat, in the order they would take over as host
  let selectedTrackId = 'toyshop';
  let selectedMode = 'single';
  let stage = { name: 'lobby' }; // the last big thing announced, for anyone who missed it
  let stageAt = 0;

  let mine = null; // this phone's own address
  let door = null; // the room code's address, while hosting
  const links = new Set();
  let hostLink = null;
  const seats = new Map(); // playerId -> link, while hosting
  const early = new Map(); // phones that heard we are the new host before we did

  let joining = null; // knocking on a room for the first time, or after a reload
  let lost = null; // the host has gone quiet and we are working out who is next
  let lonely = 0; // hosting with nobody there after a gap: the others may have carried on elsewhere
  let tookOverAt = 0;
  let gaveUpRoom = false; // we were the host until this phone nodded off
  let asleep = false;
  let life = 1; // goes up each time this phone wakes, so what it said before sleeping is ignored
  let needKart = false; // the computer has been driving: ask where it got to

  let actionSeq = 0;
  let pendingAction = null;
  let mySeq = 0;
  let worldSeq = 0;
  let lastSendAt = 0;
  let clock = 0; // ms, moved on smoothly once a frame
  let sync = null; // how the host's clock compares with ours
  let notice = '';

  // ------------------------------------------------------------------ telling the player
  const status = (text, isError = false) => callbacks.onStatus?.(text, isError);
  function setNotice(text, reload = false) {
    if (text === notice) return;
    notice = text;
    callbacks.onNotice?.(text, reload);
  }
  const nameOf = (p) => p?.name || 'The host';
  const player = (id) => players.find((p) => p.id === id);
  const hostPlayer = () => players.find((p) => p.isHost);
  const lobbyChanged = () => callbacks.onLobbyUpdate?.();

  // ------------------------------------------------------------------ addresses
  /** An address on the matchmaking service, kept registered for as long as it is wanted. */
  function register(id, options) {
    const station = { peer: null, id, since: now(), nextTry: 0, everOpen: false };
    const peer = new Peer(id, Object.assign({ debug: 0 }, options));
    station.peer = peer;
    peer.on('open', () => {
      station.everOpen = true;
      station.failedAt = 0;
      if (station === door) {
        status(`Room ${roomCode} is open! Share the link or code with family.`);
        lobbyChanged();
      }
      pulse();
    });
    peer.on('connection', (conn) => addLink(conn, false));
    peer.on('error', (err) => brokerError(station, err));
    return station;
  }

  /** Is the matchmaking service listening to us? It doesn't say hello again when we come back. */
  const ready = (s) => Boolean(s?.peer && !s.peer.destroyed && !s.peer.disconnected && (s.peer.open || s.peer.socket?._socket?.readyState === 1));

  function brokerError(station, err) {
    const type = err?.type;
    if (type === 'peer-unavailable') {
      const peerId = String(err.message || '').split(' ').pop();
      for (const link of links) if (link.peerId === peerId && !link.open) unlink(link, 'nobody');
      return;
    }
    if (type === 'unavailable-id' && station === door && !station.everOpen && role === 'host') {
      if (stage.name === 'lobby' && players.length === 1 && epoch === 0) {
        // Somebody else is using this code
        roomCode = generateRoomCode();
        lobbyChanged();
      }
      door = null;
      station.peer.destroy();
      doorRetryAt = now() + (epoch === 0 ? 0 : 5000);
      return;
    }
    if (type === 'browser-incompatible') status('This browser can\'t play online. Try Safari or Chrome.', true);
    else station.failedAt ||= now();
  }
  let doorRetryAt = 0;

  function tendStation(s) {
    const { peer } = s;
    if (peer.destroyed || ready(s)) {
      s.since = now();
      return;
    }
    if (!peer.disconnected && now() - s.since > 5000) {
      // iPhones can leave a new connection hanging after a spell in the background
      peer.disconnect();
      s.failedAt ||= now();
    }
    if (peer.disconnected && now() >= s.nextTry) {
      s.nextTry = now() + 3000;
      s.since = now();
      try {
        peer.reconnect();
      } catch (_) {}
    }
  }

  function openMine() {
    if (!mine || mine.peer.destroyed) mine = register(PHONE + randomId());
  }

  function tendDoor() {
    if (role === 'host' && !door && now() >= doorRetryAt) door = register(DOOR + roomCode, { token: doorKey });
  }

  /** Stop answering the door but keep the calls that came in through it. */
  function closeDoor() {
    if (!door) return;
    const old = door;
    door = null;
    old.peer.disconnect();
    retired.push(old.peer);
  }
  const retired = [];

  // ------------------------------------------------------------------ calls between phones
  function addLink(conn, outgoing) {
    const link = { conn, outgoing, peerId: conn.peer, playerId: null, open: false, born: now(), heard: now(), fast: null, inSeq: -1, askedAt: 0, unanswered: 0, stamp: 0, stampAt: 0 };
    links.add(link);
    conn.on('open', () => {
      link.open = true;
      link.heard = now();
      openFastLane(link);
      if (link.onOpen) link.onOpen();
    });
    conn.on('data', (data) => {
      noticeGap();
      link.heard = now();
      if (data instanceof ArrayBuffer || ArrayBuffer.isView(data)) fastMessage(link, data);
      else if (data && typeof data === 'object') message(link, data);
    });
    conn.on('close', () => unlink(link, 'closed'));
    conn.on('error', (err) => {
      if (err?.type === 'negotiation-failed') unlink(link, 'blocked');
    });
    return link;
  }

  /** Race positions go in a lane of their own where a lost one is skipped, not waited for. */
  function openFastLane(link) {
    try {
      const lane = link.conn.peerConnection.createDataChannel('fast', { negotiated: true, id: FAST_LANE, ordered: false, maxRetransmits: 0 });
      lane.binaryType = 'arraybuffer';
      lane.onmessage = (e) => {
        noticeGap();
        link.heard = now();
        fastMessage(link, e.data);
      };
      link.fast = lane;
    } catch (_) {} // the ordinary lane will do
  }

  function unlink(link, why) {
    if (!links.delete(link)) return;
    // Someone there but unreachable is a different problem from nobody there
    const answered = Boolean(link.conn.peerConnection?.remoteDescription);
    try {
      link.conn.close();
    } catch (_) {}
    if (why === 'quiet') return;
    if (link === hostLink) {
      hostLink = null;
      if (role === 'guest') hostGone('closed');
    }
    if (role === 'host' && link.playerId && seats.get(link.playerId) === link) {
      seats.delete(link.playerId);
      setAway(player(link.playerId), true);
      noteEmpty();
    }
    if (joining?.link === link) joinFailed(why === 'closed' ? 'dropped' : why === 'blocked' || answered ? 'blocked' : why);
  }

  function say(link, msg) {
    if (!link?.open) return false;
    try {
      link.conn.send(msg);
      return true;
    } catch (_) {
      return false;
    }
  }

  function tellAll(msg) {
    seats.forEach((link) => say(link, msg));
  }

  const guestsAwake = () => [...seats.keys()].filter((id) => !player(id)?.away).length;

  /** What we tell another host. A phone that has just woken up can't know yet who waited for it. */
  const guestsClaimed = () => (now() - wokeAt < 4000 && wokeFrom > 2000 ? 0 : guestsAwake());

  /**
   * Two phones can both keep a room going while they can't hear each other. Both use this one rule
   * to agree which carries on: the fuller, then the one that changed hands last.
   */
  function theirsWins(msg) {
    const ours = guestsClaimed();
    if (msg.guests !== ours) return msg.guests > ours;
    if (msg.epoch !== epoch) return msg.epoch > epoch;
    return msg.peerId > mine?.id;
  }

  /** The last guest vanished without a word, so perhaps it is us they have lost. */
  function noteEmpty() {
    if (role === 'host' && players.length > 1 && !guestsAwake()) lonely ||= now();
  }

  function linkTo(peerId) {
    let best = null;
    for (const l of links) if (l.peerId === peerId && (!best || (l.open && !best.open))) best = l;
    return best;
  }

  function hello(extra) {
    return {
      type: 'hello', v: VERSION, code: roomCode, phone, visit, peerId: mine?.id, playerId: myId, life, epoch, profile: myProfile,
      hosting: role === 'host', guests: guestsClaimed(), ...extra,
    };
  }

  const beat = () => ({ type: 'beat', hosting: role === 'host', epoch, peerId: mine?.id, guests: guestsClaimed() });

  /** Ring a phone (once) and ask whether it is, or knows, the host. */
  function ask(peerId, extra) {
    if (!peerId || peerId === mine?.id) return null;
    let link = linkTo(peerId);
    if (link && !link.open && now() - link.born > 9000) {
      unlink(link, 'quiet');
      link = null;
    }
    // A line can look open and be dead, above all one from before this phone slept. Everyone says
    // something once a second, so a line that stays silent after we ask is worth dialling again
    if (link?.open && link.askedAt && link.heard < link.unanswered && now() - link.unanswered > (link.born < wokeAt ? 2000 : 8000) && ready(mine)) {
      unlink(link, 'quiet');
      if (link === hostLink) hostLink = null;
      link = null;
    }
    if (!link) {
      if (!ready(mine)) return null;
      const conn = mine.peer.connect(peerId, { reliable: true });
      if (!conn) return null;
      link = addLink(conn, true);
      link.onOpen = () => ask(peerId, extra);
      return link;
    }
    if (link.open && now() - link.askedAt > 1000) {
      if (!(link.heard < link.unanswered)) link.unanswered = now();
      link.askedAt = now();
      say(link, hello(extra));
    }
    return link;
  }

  // ------------------------------------------------------------------ messages
  function message(link, msg) {
    switch (msg.type) {
      case 'hello': return onHello(link, msg);
      case 'welcome': return onWelcome(link, msg);
      case 'no': return onRefused(link, msg);
      case 'try': return onTry(link, msg);
      case 'hold': return onHold(link, msg);
      case 'bye': return onBye(link);
      case 'nap': return onNap(link);
      case 'back': return onBack(link, msg);
      case 'handover': return onHandover(link, msg);
      case 'beat': return onBeat(link, msg);
      default:
    }
    if (role === 'host' && link.playerId) {
      if (msg.type === 'act') onAction(link, msg);
      else if (msg.type === 'profile') {
        seatPlayer(player(link.playerId), msg.profile, link);
        lobbySync();
      }
    } else if (link === hostLink) onHostSays(msg);
    return undefined;
  }

  function onHostSays(msg) {
    if (msg.type === 'room') {
      takeRoom(msg);
      lobbyChanged();
    } else if (msg.type === 'note') status(msg.text);
    else if (msg.type === 'race_start') {
      setStage({ name: 'race', ...msg });
      callbacks.onRaceStart?.(msg);
    } else if (msg.type === 'race_results') {
      setStage({ name: 'results', ...msg });
      callbacks.onRaceResults?.(msg);
    } else if (msg.type === 'show_podium') {
      setStage({ name: 'podium', ...msg });
      callbacks.onShowPodium?.(msg.standings);
    } else if (msg.type === 'return_lobby') {
      setStage({ name: 'lobby' });
      callbacks.onReturnLobby?.();
    } else if (msg.type === 'events') callbacks.onRemoteEvents?.(msg.list);
    else if (msg.type === 'kart' && msg.life === life) {
      needKart = false;
      setNotice('');
      if (stage.name === 'race' && msg.raceId === stage.raceId) callbacks.onKartBack?.(msg.kart);
    }
  }

  function setStage(next) {
    stage = next;
    stageAt = now();
    pendingAction = null;
  }

  function takeRoom(msg) {
    epoch = msg.epoch;
    players = msg.players || [];
    selectedTrackId = msg.trackId || selectedTrackId;
    selectedMode = msg.mode || selectedMode;
    doorKey = msg.doorKey || doorKey;
    remember();
  }

  const roomNow = () => ({ type: 'room', epoch, players, trackId: selectedTrackId, mode: selectedMode, doorKey });

  function lobbySync() {
    if (role !== 'host') return;
    tellAll(roomNow());
    remember();
    lobbyChanged();
  }

  function remember() {
    if (role === 'offline') return;
    saveSeat({ code: roomCode, playerId: myId, doorKey, epoch, hosting: role === 'host', peers: players.filter((p) => p.id !== myId).map((p) => p.peerId) });
  }

  // ------------------------------------------------------------------ hosting
  function playerEntry(id, peerId, profile, isHost) {
    return {
      id,
      peerId,
      phone: '',
      name: String(profile?.name || 'Guest').slice(0, 12),
      cast: profile?.cast,
      color: profile?.color || '#38bdf8',
      hat: profile?.hat || 'own',
      scarf: profile?.scarf || '#fbbf24',
      skin: profile?.skin || '#fbd3b6',
      isHost,
      away: false,
    };
  }

  /** Dress a player as the racer they asked for. No two people get to be the same one. */
  function seatPlayer(p, profile, link) {
    const seat = callbacks.seatPlayer?.(profile || {}, players.filter((o) => o !== p));
    const { id, peerId, isHost, away, phone: itsPhone, awayAt } = p;
    Object.assign(p, playerEntry(id, peerId, { ...profile, ...seat?.look }, isHost), { away, phone: itsPhone, awayAt });
    if (seat?.note && link) say(link, { type: 'note', text: seat.note });
    return seat?.note || '';
  }

  /** The first awake phone after the host is next in line. */
  const heir = () => players.find((p) => !p.isHost && !p.away);

  function setAway(p, away) {
    if (!p || p.away === away) return;
    p.away = away;
    p.awayAt = away ? now() : 0;
    callbacks.onGuestAway?.(p.id, away);
    lobbySync();
  }

  function onHello(link, msg) {
    if (msg.v !== VERSION) return refuse(link, 'version', msg.v > VERSION);
    if (role === 'offline' || joining || msg.code !== roomCode) return refuse(link, 'gone');
    if (role === 'guest') {
      if (msg.spare) return undefined; // keeping a line to us open in case we have to take over
      // Two phones losing the host at the same moment is no coincidence
      if (msg.lost && !lost && hostLink && now() - hostLink.heard > 1500) hostGone('quiet');
      if (hostLink?.open && !lost && msg.epoch <= epoch) {
        say(link, { type: 'try', peerId: hostPlayer()?.peerId, epoch });
      } else {
        // Our host has gone as well. Whoever asked first is waiting for us to take over
        (lost?.knocks || early).set(msg.playerId, { link, msg });
        say(link, { type: 'hold', lost: Boolean(lost) });
      }
      return undefined;
    }
    if (msg.spare) return undefined;
    if (msg.hosting && theirsWins(msg)) {
      say(link, hello());
      return undefined;
    }

    let p = player(msg.playerId);
    const known = p && p.id !== myId;
    // The invite tapped again in a new tab, while the old one sleeps in the background
    if (!known) p = players.find((x) => x.phone === msg.phone && x.away && x.id !== myId);
    const isNew = !p;
    if (isNew) {
      if (players.length >= SEATS) {
        const gone = players.filter((x) => x.away && now() - x.awayAt > 60000).sort((a, b) => a.awayAt - b.awayAt)[0];
        if (!gone) return refuse(link, 'full');
        removePlayer(gone);
      }
      p = playerEntry(`guest_${randomId().slice(0, 5)}`, msg.peerId, msg.profile, false);
      players.push(p);
    }
    const old = seats.get(p.id);
    if (old && old !== link) {
      if (old.visit !== msg.visit) say(old, { type: 'no', why: 'moved' });
      old.playerId = null;
      setTimeout(() => unlink(old, 'quiet'), 400);
    }
    const note = known ? '' : seatPlayer(p, msg.profile);
    p.peerId = msg.peerId; // not link.peerId, which may be the door they came in by
    p.phone = msg.phone;
    p.away = false;
    link.playerId = p.id;
    link.visit = msg.visit;
    link.inSeq = -1;
    link.stamp = 0;
    link.life = msg.life & 255;
    link.actionSeq ??= 0;
    seats.set(p.id, link);
    say(link, {
      ...roomNow(), type: 'welcome', peerId: mine.id, guests: guestsAwake(), playerId: p.id, isNew, note, stage: stageAge(),
      life: msg.life, kart: stage.name === 'race' ? callbacks.getKart?.(p.id) : null,
    });
    callbacks.onGuestAway?.(p.id, false);
    lobbySync();
    return undefined;
  }

  const stageAge = () => ({ ...stage, age: now() - stageAt });

  function refuse(link, why, newer = false) {
    say(link, { type: 'no', why, newer });
    setTimeout(() => unlink(link, 'quiet'), 400);
  }

  function removePlayer(p) {
    players = players.filter((x) => x !== p);
    const link = seats.get(p.id);
    seats.delete(p.id);
    if (link) {
      link.playerId = null;
      setTimeout(() => unlink(link, 'quiet'), 400);
    }
    callbacks.onGuestAway?.(p.id, true);
  }

  function onBye(link) {
    const p = role === 'host' && player(link.playerId);
    if (!p || seats.get(p.id) !== link) return;
    removePlayer(p);
    lobbySync();
  }

  function onNap(link) {
    if (role === 'host') {
      link.life = -1; // nothing it sends counts until it says it is back
      setAway(player(link.playerId), true);
    } else if (link === hostLink) {
      hostNaps = now();
      if (stage.name !== 'race') setNotice(`${nameOf(hostPlayer())}'s phone is having a nap. Hang on...`);
    }
  }
  let hostNaps = 0;

  /** Another phone says it is the host of this room too. */
  function onBeat(link, msg) {
    if (role !== 'host' || !msg.hosting) return;
    if (link.playerId && seats.get(link.playerId) === link && msg.epoch >= epoch) {
      // One of our guests gave up on us while this phone was out of it
      seats.delete(link.playerId);
      setAway(player(link.playerId), true);
      link.playerId = null;
      lonely ||= now();
    }
    if (theirsWins(msg)) ask(msg.peerId);
  }

  /** A phone that nodded off is awake again: its kart, wherever the computer has got it to. */
  function onBack(link, msg) {
    if (role !== 'host') {
      const h = hostPlayer();
      if (h && h.id !== myId) say(link, { type: 'try', peerId: h.peerId, epoch });
      return;
    }
    const p = player(link.playerId);
    if (!p) {
      onHello(link, msg); // it was the host when it nodded off
      return;
    }
    link.life = msg.life & 255;
    say(link, { type: 'kart', life: msg.life, raceId: stage.raceId, kart: stage.name === 'race' ? callbacks.getKart?.(p.id) : null });
    setAway(p, false);
  }

  function onAction(link, msg) {
    if (msg.raceId !== stage.raceId || msg.seq <= link.actionSeq) return;
    link.actionSeq = msg.seq;
    if (msg.stop) callbacks.onRemoteStopRoulette?.(link.playerId);
    else callbacks.onRemoteItemUse?.(link.playerId);
  }

  // ------------------------------------------------------------------ changing hands
  /** Take over the room, from the last thing everybody was told. */
  function becomeHost(nextEpoch, why) {
    const before = hostPlayer();
    const knocks = new Map([...early, ...(lost?.knocks || [])]);
    early.clear();
    tookOverAt = now();
    const oldLink = hostLink;
    role = 'host';
    gaveUpRoom = false;
    epoch = nextEpoch;
    lost = null;
    hostLink = null;
    needKart = false;
    pendingAction = null;
    hostNaps = 0;
    seats.clear();
    players.forEach((p) => {
      p.isHost = p.id === myId;
      if (p === before && !p.isHost) {
        p.away = true;
        p.awayAt = now();
      }
    });
    if (why === 'left') players = players.filter((p) => p !== before);
    if (oldLink) oldLink.heard = now();
    doorRetryAt = 0;
    tendDoor();
    worldSeq = 0;
    setNotice('');
    status('');
    callbacks.onBecameHost?.(before && before.id !== myId ? before.name : '', why);
    knocks.forEach(({ link, msg }) => link.open && onHello(link, msg));
    lobbySync();
  }

  /** Give the room to the next phone in line. True if there was one. */
  function handOver(why) {
    const fit = players.filter((p) => !p.isHost && !p.away && seats.get(p.id)?.open);
    const next = fit.find((p) => now() - seats.get(p.id).heard < 1500) || fit[0];
    if (!next) return false;
    const link = seats.get(next.id);
    const msg = { type: 'handover', to: next.id, epoch: epoch + 1, why, extra: callbacks.getHostExtra?.() };
    say(link, msg);
    seats.forEach((l) => l !== link && say(l, msg));
    epoch += 1;
    players.forEach((p) => (p.isHost = p === next));
    const me = player(myId);
    if (me) me.away = true;
    role = 'guest';
    gaveUpRoom = true;
    hostLink = link;
    seats.clear();
    closeDoor();
    return true;
  }

  function onHandover(link, msg) {
    if (role !== 'guest' || link !== hostLink || msg.epoch <= epoch) return;
    if (msg.to === myId) {
      callbacks.takeHostExtra?.(msg.extra);
      becomeHost(msg.epoch, msg.why);
      return;
    }
    const before = hostPlayer();
    players.forEach((p) => (p.isHost = p.id === msg.to));
    if (before) before.away = true;
    epoch = msg.epoch;
    hostGone('handover');
  }

  function hostGone(why) {
    if (role !== 'guest' || lost) return;
    lost = { at: now(), why, knocks: new Map(), woke: woke(), before: hostPlayer() };
    sync = null;
    if (why !== 'handover' && !asleep) {
      setNotice(stage.name === 'race' ? 'Lost the others for a moment. Keep driving!' : `Lost touch with ${nameOf(lost.before)}'s phone. Finding the others...`);
    }
    search();
  }

  /**
   * The host has gone quiet. Everyone asks the next phone in line, which takes over once somebody
   * else has lost the host too. If nobody has, it is our own signal that dropped, so keep asking.
   */
  function search() {
    if (!lost || role !== 'guest' || asleep) return;
    redialIfDeaf();
    const waited = now() - lost.at;
    const old = lost.why === 'handover' ? null : lost.before;
    const line = players.filter((p) => p.id !== old?.id && (!p.away || p.id === myId));
    if (lost.why === 'handover') line.sort((a, b) => b.isHost - a.isHost);
    const turn = Math.min(line.length - 1, Math.floor(waited / TURN));
    if (lost.detour) ask(lost.detour, { lost: true });
    if (old && waited > 1500) ask(old.peerId, { lost: true });
    for (let i = 0; i <= turn; i++) if (line[i]?.id !== myId) ask(line[i]?.peerId, { lost: true });

    const mineToTake = line[turn]?.id === myId;
    const waitedMyTurn = waited - turn * TURN;
    const others = line.filter((p) => p.id !== myId);
    if (mineToTake || waited > 9000) {
      others.slice(0, 3).forEach((p) => ask(p.peerId, { lost: true }));
      const agreed = lost.agreed || [...lost.knocks.values()].some((k) => k.link.open);
      // Just woken up: far more likely that the others are all fine without us
      const enough = lost.woke ? 9000 : others.length ? TURN : 1200;
      if ((mineToTake && agreed && !lost.woke) || (waitedMyTurn > enough && !lost.elsewhere) || waited > 16000) {
        const alone = !agreed && others.length > 0;
        becomeHost(epoch + 1, alone || lost.woke ? 'alone' : 'quiet');
        lonely = now();
      }
    }
  }

  /** Hosting a room with people missing after a gap: look round in case they carried on without us. */
  let lastLook = 0;
  let lookAt = 0;
  function lookForOthers() {
    if (!lonely || now() - lastLook < (now() - lonely < 20000 ? 1500 : 5000)) return;
    lastLook = now();
    redialIfDeaf();
    const others = players.filter((p) => p.id !== myId && (p.away || !seats.has(p.id)));
    if (!others.length || (guestsAwake() && now() - lonely > 60000)) {
      if (guestsAwake()) lonely = 0;
      return;
    }
    ask(others[lookAt++ % others.length].peerId);
  }

  function onHold(_link, msg) {
    if (lost && msg.lost) lost.agreed = true;
  }

  function onTry(link, msg) {
    if (!msg.peerId || msg.peerId === mine?.id) return;
    if (joining) {
      joining.detour = msg.peerId;
      joining.nextTry = 0;
      joining.link = null;
      if (!joining.resume) unlink(link, 'quiet');
      pulse();
    } else if (lost) {
      lost.detour = msg.peerId;
      lost.elsewhere = true; // somebody is hosting, so it must not be us
      ask(msg.peerId, { lost: true });
    } else if (role === 'host') ask(msg.peerId); // theirsWins() settles it
    else if (link === hostLink) {
      hostGone('moved');
      onTry(link, msg);
    }
  }

  function onWelcome(link, msg) {
    if (role === 'offline' && !joining) return;
    if (role === 'host' && !theirsWins(msg)) return; // already sorted out
    if (role === 'guest' && !joining && !lost && hostLink?.open && msg.epoch < epoch) return;
    const wasHosting = role === 'host' || gaveUpRoom;
    gaveUpRoom = false;
    const first = Boolean(joining) && !joining.resume;
    if (role === 'host') {
      tellAll({ type: 'try', peerId: msg.peerId, epoch: msg.epoch });
      closeDoor();
    }
    if (hostLink && hostLink !== link) unlink(hostLink, 'quiet');
    role = 'guest';
    hostLink = link;
    joining = null;
    lost = null;
    lonely = 0;
    hostNaps = 0;
    seats.clear();
    early.clear();
    sync = null;
    link.inSeq = -1;
    myId = msg.playerId;
    stage = msg.stage || { name: 'lobby' };
    stageAt = now() - (stage.age || 0);
    pendingAction = null;
    takeRoom(msg);
    const mustTake = needKart || !callbacks.isRacing?.(stage.raceId);
    needKart = false;
    setNotice('');
    status(msg.note || '');
    callbacks.onRoomSync?.({ stage, kart: msg.kart, mustTake, first, wasHosting, host: nameOf(hostPlayer()) });
    lobbyChanged();
  }

  function onRefused(link, msg) {
    if (!joining && link !== hostLink) return;
    if (msg.why === 'moved') return giveUp('You carried on in another tab, so this one has stopped.', 'moved');
    if (msg.why === 'full') return giveUp('That room is full: eight is the limit. Start a room of your own, or try again if somebody leaves.');
    if (msg.why === 'gone' && joining?.resume) return undefined; // the others may still know
    if (msg.why === 'gone') return giveUp(`Room ${roomCode} has finished. Ask for a new code, or start a room of your own.`);
    if (msg.why === 'version') {
      if (msg.newer) return giveUp("The host's phone has an older copy of the game. Ask them to close the page and open it again.");
      return giveUp('There is a newer version of the game. Close this page, open the link again and join.');
    }
    return undefined;
  }

  // ------------------------------------------------------------------ joining
  function giveUp(text) {
    reset();
    status(text, true);
    callbacks.onOffline?.(text);
  }

  function joinRoom(rawCode, profile, seat = null) {
    const clean = sanitizeRoomCode(rawCode);
    if (clean.length !== 4) {
      status('Room codes are four letters or numbers.', true);
      return false;
    }
    if (joining?.code === clean) return true; // tapped twice
    reset();
    myProfile = { ...profile };
    role = 'guest';
    roomCode = clean;
    joining = { code: clean, at: now(), nextTry: 0, misses: 0, blocked: 0, link: null, resume: seat };
    if (seat) {
      myId = seat.playerId;
      doorKey = seat.doorKey;
      epoch = seat.epoch;
      needKart = true;
    }
    status(seat ? 'Getting you back in...' : `Knocking on room ${clean}...`);
    lobbyChanged();
    openMine();
    pulse();
    return true;
  }

  /** Coming back after a reload: ask everybody we knew at once. */
  function knockAll(j) {
    if (now() - j.at > (ready(mine) ? 13000 : 30000)) {
      // Nobody left in the room. Whoever was running it can open it again under the same code
      if (j.resume.hosting) openRoom(roomCode, doorKey, epoch + 1);
      else giveUp(`Everyone has left room ${j.code}. Start a new one, or join another.`);
      return;
    }
    [j.detour, DOOR + j.code, ...j.resume.peers].forEach((peerId) => ask(peerId));
  }

  function knock() {
    if (joining.resume) {
      knockAll(joining);
      return;
    }
    if (now() < joining.nextTry) return;
    const j = joining;
    if (j.link) {
      const waited = now() - j.link.born;
      if (j.link.open) {
        if (now() - j.link.heard > 5000) unlink(j.link, 'silent');
        else ask(j.link.peerId);
      } else if (waited > (j.link.conn.peerConnection?.remoteDescription ? 11000 : 6000)) unlink(j.link, 'silent'); // one lost hello shouldn't cost ten seconds
      return;
    }
    if (!ready(mine)) {
      if (now() - j.at > 7000) status(navigator.onLine === false ? 'This phone is offline. Check the Wi-Fi or signal.' : "Can't reach the matchmaker. Check your signal. Still trying...", true);
      return;
    }
    j.link = ask(j.detour || DOOR + j.code);
    j.detour = null;
  }

  function joinFailed(why) {
    const j = joining;
    if (!j || j.resume) return;
    j.link = null;
    j.misses += 1;
    j.nextTry = now() + 2000;
    if (why === 'blocked') {
      j.blocked += 1;
      if (j.blocked >= 3) {
        giveUp(`Room ${j.code} is there, but this phone can't reach it directly. Get everyone on the same Wi-Fi, switch off any VPN, then join again.`);
        return;
      }
      status("Found the room, but the phones can't reach each other yet. It helps to be on the same Wi-Fi. Trying again...", true);
    } else if (j.misses >= 9) giveUp(`Couldn't find room ${j.code}. Check the code with whoever is hosting, or start a room of your own.`);
    else if (why === 'silent') status("Room found, but the host's phone isn't answering. Ask them to have the game open on their screen.", true);
    else status(`No answer from room ${j.code} yet. Check the code, and ask the host to open the game. Still looking...`, j.misses > 1);
  }

  function openRoom(code, key, startEpoch) {
    const profile = myProfile;
    joining = null;
    role = 'host';
    roomCode = code;
    doorKey = key;
    epoch = startEpoch;
    myId = `host_${randomId().slice(0, 5)}`;
    setStage({ name: 'lobby' });
    players = [playerEntry(myId, mine.id, profile, true)];
    players[0].phone = phone;
    status(`Opening room ${roomCode}...`);
    tendDoor();
    remember();
    lobbyChanged();
  }

  function hostRoom(profile, trackId = 'toyshop', mode = 'single') {
    reset();
    myProfile = { ...profile };
    selectedTrackId = trackId;
    selectedMode = mode;
    openMine();
    openRoom(generateRoomCode(), randomId(), 0);
    return roomCode;
  }

  // ------------------------------------------------------------------ leaving
  function reset() {
    const peers = [mine?.peer, door?.peer, ...retired].filter(Boolean);
    mine = null;
    door = null;
    retired.length = 0;
    links.clear();
    seats.clear();
    early.clear();
    gaveUpRoom = false;
    hostLink = null;
    joining = null;
    lost = null;
    lonely = 0;
    role = 'offline';
    roomCode = '';
    epoch = 0;
    players = [];
    stage = { name: 'lobby' };
    needKart = false;
    pendingAction = null;
    sync = null;
    hostNaps = 0;
    saveSeat(null);
    setNotice('');
    // A moment for any goodbye to get out
    if (peers.length) {
      setTimeout(() => peers.forEach((p) => {
        try {
          p.destroy();
        } catch (_) {}
      }), 400);
    }
  }

  function leaveRoom() {
    if (role === 'offline') return;
    if (role === 'host') handOver('left');
    else say(hostLink, { type: 'bye' });
    reset();
    lobbyChanged();
  }

  // ------------------------------------------------------------------ sleeping and waking
  let hiddenAt = 0;
  let wokeAt = 0;
  let wokeFrom = 0; // how long the last sleep was
  const woke = () => now() - wokeAt < 12000;

  function goToSleep() {
    if (asleep) return;
    asleep = true;
    hiddenAt = now();
    if (role === 'host') {
      // Mid-race nobody should wait, so pass it on before this phone freezes
      if (stage.name === 'race' && handOver('nap')) return;
      tellAll({ type: 'nap' });
    } else if (role === 'guest' && !joining) say(hostLink, { type: 'nap' });
  }

  let redialAt = 0;
  /** Drop our lines to the matchmaker and call it again. */
  function redial() {
    redialAt = now();
    for (const s of [mine, door]) {
      if (!s || s.peer.destroyed) continue;
      if (!s.peer.disconnected) s.peer.disconnect();
      s.nextTry = 0;
      tendStation(s);
    }
  }

  /**
   * Going from Wi-Fi to mobile signal can leave every line looking open with nothing getting
   * through, the matchmaker's included. If nobody at all has been heard, start with a fresh one.
   */
  function redialIfDeaf() {
    if (now() - redialAt < 10000 || players.length < 2) return;
    for (const l of links) if (l.open && now() - l.heard < 5000) return;
    redial();
  }

  function wakeUp(slept) {
    asleep = false;
    if (role === 'offline') return;
    wokeAt = now();
    wokeFrom = slept;
    lastPulse = now();
    links.forEach((l) => (l.heard = Math.max(l.heard, now() - 200)));
    if (slept > 4000) {
      // The old connection may look open and be dead
      redial();
    }
    if (joining) {
      joining.nextTry = 0;
      return;
    }
    life += 1;
    sync = null;
    needKart = stage.name === 'race';
    if (role === 'host') {
      if (slept > 2000) {
        lonely = now();
        tellAll(beat());
      }
      lobbySync();
      pulse();
      return;
    }
    if (lost) Object.assign(lost, { at: now(), woke: true });
    if (hostLink?.open) {
      say(hostLink, { ...hello(), type: 'back' });
      const link = hostLink;
      const askedAt = now();
      // No answer means they have moved on, or the connection died while we slept
      setTimeout(() => {
        if (link === hostLink && link.heard < askedAt) hostGone('asleep');
      }, 1500);
    } else if (!lost) hostGone('asleep');
    if (slept > 1500) setNotice('Welcome back! Catching up with the others...');
    pulse();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) goToSleep();
    else if (asleep) wakeUp(now() - hiddenAt);
  });
  window.addEventListener('online', () => role !== 'offline' && !asleep && redialIfDeaf());
  window.addEventListener('pagehide', goToSleep);
  window.addEventListener('pageshow', () => asleep && !document.hidden && wakeUp(now() - hiddenAt));

  // ------------------------------------------------------------------ the heartbeat
  let lastPulse = now();
  let lastBeat = 0;
  let lastSaved = 0;

  /** Phones can be frozen without being told, and whatever runs first afterwards has to notice. */
  function noticeGap() {
    const gap = now() - lastPulse;
    lastPulse = now();
    if (gap > 2500 && !asleep && role !== 'offline') wakeUp(gap);
  }

  function pulse() {
    noticeGap();
    if (role === 'offline') return;
    if (asleep && document.hidden) return;

    if (mine) {
      if (mine.peer.destroyed) openMine();
      else tendStation(mine);
    }
    if (door) tendStation(door);
    tendDoor();
    if (now() - lastBeat > 1000) {
      lastBeat = now();
      links.forEach((l) => say(l, beat()));
    }
    if (now() - lastSaved > 10000) {
      lastSaved = now();
      remember();
    }

    if (joining) knock();
    else if (role === 'host') tendGuests();
    else tendHost();
  }
  setInterval(pulse, 250);

  function tendGuests() {
    const checking = woke() && wokeFrom > 2000; // did anyone wait for us?
    const limit = checking ? 2500 : stage.name === 'race' && now() - stageAt > 12000 ? 3000 : 12000;
    for (const p of players) {
      const link = seats.get(p.id);
      if (p.id === myId || (link && link.life === -1)) continue;
      const quiet = link ? now() - link.heard > limit : p.away || now() - tookOverAt > 4000;
      if (quiet !== p.away) {
        setAway(p, quiet);
        if (quiet) noteEmpty();
      }
    }
    if (stage.name === 'lobby') {
      const stale = players.filter((p) => p.away && p.id !== myId && now() - p.awayAt > SEAT_KEPT);
      stale.forEach(removePlayer);
      if (stale.length) lobbySync();
    }
    lookForOthers();
    // Hosting but unreachable: friends can't find the door
    if (door && !ready(door) && now() - door.since > 4000 && stage.name === 'lobby') {
      status(navigator.onLine === false ? 'This phone is offline. Check the Wi-Fi or signal.' : "Can't reach the matchmaker, so nobody new can join yet. Still trying...", true);
      door.told = true;
    } else if (door?.told && ready(door)) {
      door.told = false;
      status(`Room ${roomCode} is open! Share the link or code with family.`);
    }
    if (woke() && wokeFrom > 4000 && now() - wokeAt > 8000 && !ready(mine) && !guestsAwake() && navigator.onLine !== false) stuck();
  }

  function tendHost() {
    if (lost?.why === 'quiet' && hostLink?.open && hostLink.heard > lost.at + 50) {
      lost = null; // they are back, and so are we
      setNotice('');
    }
    if (lost) {
      search();
      if (lost && now() - lost.at > 10000 && !ready(mine) && navigator.onLine !== false) stuck();
      return;
    }
    const quiet = now() - hostLink.heard;
    const kind = stage.name === 'race' && now() - stageAt < 12000 ? 'launch' : stage.name;
    if (quiet > PATIENCE[kind]) {
      hostGone('quiet');
      return;
    }
    if (hostNaps && quiet < 300 && now() - hostNaps > 1500) hostNaps = 0;
    if (needKart) return;
    if (kind === 'race') setNotice(quiet > 900 ? 'Bad signal. Keep driving!' : '');
    else if (quiet > 3000 || hostNaps) setNotice(`${nameOf(hostPlayer())}'s phone is having a nap. Hang on...`);
    else setNotice('');
    // Keep a line open to whoever is next in line, so a change of host takes no time at all
    const next = heir();
    if (next && next.id !== myId && !linkTo(next.peerId)?.open) ask(next.peerId, { spare: true });
  }

  /** New connections can stay broken after a long sleep until the page is loaded afresh. */
  function stuck() {
    setNotice('Still trying to get back to the others.', true);
  }

  function reload() {
    remember();
    window.location.replace(buildInviteUrl(roomCode));
  }

  // ------------------------------------------------------------------ announcements
  function setHostConfig(trackId, mode) {
    if (role !== 'host') return;
    selectedTrackId = trackId;
    selectedMode = mode;
    lobbySync();
  }

  /** Swap racer without leaving the room. */
  function updateProfile(profile) {
    myProfile = { ...profile };
    if (role === 'guest') say(hostLink, { type: 'profile', profile: myProfile });
    else if (role === 'host') {
      status(seatPlayer(player(myId), profile));
      lobbySync();
    }
  }

  function announce(name, msg) {
    if (role !== 'host') return;
    setStage({ name, ...msg });
    tellAll(msg);
  }

  function broadcastRaceStart(payload) {
    if (role !== 'host') return;
    const raceId = `${roomCode}_${now().toString(36)}`;
    announce('race', { type: 'race_start', raceId, ...payload });
  }

  // ------------------------------------------------------------------ the race itself
  /** Move the shared clock on by one frame. Real time is ragged, so it is followed, not copied. */
  function tick(rawDt) {
    clock += rawDt * 1000;
    const off = now() - loadedAt - clock;
    clock += Math.abs(off) > 120 ? off : off * 0.05;
  }

  function sendFast(link, view) {
    const { fast } = link;
    if (fast?.readyState === 'open') {
      if (fast.bufferedAmount > 2000) return; // the connection is behind already; old news won't help it
      try {
        fast.send(view);
      } catch (_) {}
    } else say(link, view.buffer);
  }

  const due = (nowMs) => {
    if (nowMs - lastSendAt < SEND_EVERY - 4) return false;
    lastSendAt = nowMs - lastSendAt > SEND_EVERY * 2 ? nowMs : lastSendAt + SEND_EVERY;
    return true;
  };

  function maybeSendHostSnapshot(nowMs, racers, itemManager, race) {
    if (role !== 'host' || seats.size === 0 || stage.name !== 'race' || !due(nowMs)) return;
    let view = null;
    seats.forEach((link, id) => {
      if (!link.open || player(id)?.away || !racers.some((r) => r.id === id)) return;
      view ||= packWorld({ ...race, tag: raceTag(stage.raceId), seq: (worldSeq = (worldSeq + 1) & 65535), clock }, racers, itemManager);
      view.setUint32(HEADER.echo, link.stamp);
      view.setUint16(HEADER.held, link.stamp ? Math.min(65535, now() - link.stampAt) : 65535);
      view.setUint8(HEADER.ack, link.actionSeq & 255);
      sendFast(link, view);
    });
  }

  function maybeSendGuestState(nowMs, racer) {
    if (role !== 'guest' || !hostLink?.open || (lost && lost.why !== 'quiet') || needKart || asleep || !racer || stage.name !== 'race' || !due(nowMs)) return;
    mySeq = (mySeq + 1) & 65535;
    const stamp = now() - loadedAt || 1;
    sendFast(hostLink, packMine({ tag: raceTag(stage.raceId), seq: mySeq, stamp, hostTime: clock + (sync?.offset || 0), life }, racer));
  }

  /** Items matter too much to lose, so these go the sure way. */
  function sendAction(stop) {
    if (role !== 'guest' || !hostLink?.open || lost) return;
    actionSeq += 1;
    pendingAction = { seq: actionSeq, until: now() + 1500 };
    say(hostLink, { type: 'act', raceId: stage.raceId, seq: actionSeq, stop: Boolean(stop) });
  }

  function fastMessage(link, data) {
    const view = ArrayBuffer.isView(data) ? new DataView(data.buffer, data.byteOffset, data.byteLength) : new DataView(data);
    const kind = view.getUint8(0);
    if (kind === MINE && role === 'host' && link.playerId) {
      const k = unpackMine(view);
      if (k.tag !== raceTag(stage.raceId || '') || k.life !== link.life) return;
      if (link.inSeq >= 0 && !isNewer(k.seq, link.inSeq)) return;
      link.inSeq = k.seq;
      link.stamp = k.stamp;
      link.stampAt = now();
      const here = now() - loadedAt;
      const age = here - k.hostTime;
      callbacks.onGuestKart?.(link.playerId, k, here - (age > -100 && age < 1000 ? Math.max(0, age) : 60));
    } else if (kind === WORLD && link === hostLink && !asleep) {
      const world = unpackWorld(view, callbacks.getRacerIds?.() || []);
      if (world.tag !== raceTag(stage.raceId || '')) return;
      if (link.inSeq >= 0 && !isNewer(world.seq, link.inSeq)) return;
      link.inSeq = world.seq;
      const here = now() - loadedAt;
      const rtt = world.held < 2000 ? here - world.echo - world.held : -1;
      syncClock(world.clock, here, rtt);
      if (pendingAction && (((world.ack - pendingAction.seq) & 255) < 128 || now() > pendingAction.until)) pendingAction = null;
      callbacks.onRaceSnapshot?.(world, Math.min(here, world.clock - sync.offset));
    }
  }

  /** The quickest round trips say the most about the difference between two clocks. */
  function syncClock(theirs, here, rtt) {
    if (!sync) sync = { offset: theirs + 40 - here, best: Infinity, at: 0, target: 0 };
    if (rtt < 0 || rtt > 5000) return;
    if (rtt <= sync.best + 3 || here - sync.at > 5000) {
      const first = sync.best === Infinity;
      sync.best = rtt;
      sync.at = here;
      sync.target = theirs + rtt / 2 - here;
      if (first || Math.abs(sync.target - sync.offset) > 200) sync.offset = sync.target;
    }
    sync.offset += (sync.target - sync.offset) * 0.05;
  }

  /** Is this person's own phone driving their kart, as far as the host can tell? */
  const isDriving = (id) => player(id)?.away === false;

  return {
    hostRoom,
    joinRoom,
    updateProfile,
    leaveRoom,
    reload,
    setHostConfig,
    savedSeat,
    broadcastRaceStart,
    broadcastRaceResults: (payload) => announce('results', { type: 'race_results', raceId: stage.raceId, ...payload }),
    broadcastReturnLobby: () => announce('lobby', { type: 'return_lobby' }),
    broadcastShowPodium: (standings) => announce('podium', { type: 'show_podium', standings }),
    broadcastEvents(list) {
      seats.forEach((link, id) => player(id)?.away || say(link, { type: 'events', list }));
    },
    tick,
    maybeSendHostSnapshot,
    maybeSendGuestState,
    sendAction,
    isDriving,
    isActionPending: () => Boolean(pendingAction),
    clock: () => clock,
    /** Building a track can hold everything up for seconds. That is not the same as sleeping. */
    stillHere() {
      lastPulse = now();
      links.forEach((l) => (l.heard = now()));
    },
    getRole: () => role,
    getRoomCode: () => roomCode,
    getPlayers: () => players.map((p) => ({ ...p })),
    getTrackId: () => selectedTrackId,
    getRaceId: () => stage.raceId || '',
    getLocalPlayerId: () => myId,
    getHostName: () => nameOf(hostPlayer()),
    getLink: () => ({ rtt: sync?.best ?? null, offset: sync?.offset ?? null, lost: lost?.why || '', seats: seats.size, epoch, notice, links: links.size, life, needKart, lives: [...seats.values()].map((l) => l.life) }),
    isOnline: () => role === 'host' || role === 'guest',
    isHost: () => role === 'host',
    isGuest: () => role === 'guest',
  };
}
