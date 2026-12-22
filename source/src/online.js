import { createTrail } from './trail.js';
import { applyBoost, startSleighRide, triggerSpinOut, updateWorldPose } from './physics.js';

/**
 * Racing with other phones: what net.js hears, turned into karts on the road.
 * The host's phone decides hits and items; everyone drives their own kart on their own phone.
 */
const CPU_AFTER = 3; // seconds of silence before the computer drives somebody's kart
const TIMERS = ['boostTimer', 'starTimer', 'spinTimer', 'invulnTimer', 'sleighTimer', 'shrinkTimer'];
const LOOKS = ['drifting', 'driftDir', 'driftTier', 'boostTier', 'trickActive', 'trickType', 'trickProgress', 'drafting', 'smartSteer', 'falling', 'respawnTimer', 'onWater', 'lap', 'checkpoint', 'totalProgress'];
// Everything a phone needs to take its kart back from the computer mid-corner
const KART = ['t', 'lat', 'speed', 'heading', 'lap', 'checkpoint', 'crossedStartLine', 'totalProgress', 'coins', 'item', 'itemCharges', 'rouletteTimer', 'rouletteDisplay', 'finished', 'classified', 'finishTime', 'airY', 'hopY', 'airVelY', 'airborne', 'falling', 'fallTimer', 'respawnTimer', 'respawnLat', 'cannon', 'spinTimer', 'spinCause', 'spinBy', 'invulnTimer', 'starTimer', 'shrinkTimer', 'sleighTimer'];
// In laps. Coming back by way of another phone that had been asleep can leave us far behind our own kart
const LOST_GROUND = 0.15;
// Things that happened to somebody else which the guests should see and hear too
const SHARED = new Set(['item_use', 'blueshell_impact', 'shield_block']);

export function createOnline(game) {
  const { app, audio, chaseCam } = game;
  let grace = null;
  const net = () => game.net();
  const me = () => app.racers.find((r) => r.id === app.localRacerId);
  const inRace = () => app.screen === 'race' || app.screen === 'intro';
  const isRacing = (raceId) => Boolean(raceId) && app.onlineRace === raceId && inRace();

  /** Make a kart that was only being drawn safe for the physics to drive. */
  function makeDrivable(r) {
    // Carried over the line without a lap being counted: put it back a whisker so that it is
    if (r.checkpoint === 3 && r.t < 0.3) r.t = 0.9995;
    r.crossedStartLine = r.lap > 1 || r.checkpoint > 0 || r.t < 0.5;
    r.lat = Math.max(-14, Math.min(14, r.lat));
    if (r.falling) r.fallTimer = 0.2;
    if (r.respawnTimer > 0) r.respawnLat = r.lat;
    if (r._flying && !r.cannon) {
      const c = app.activeTrack.cannons?.find((x) => {
        const whole = (((x.targetT - x.t) % 1) + 1) % 1;
        return (((r.t - x.t) % 1) + 1) % 1 < whole;
      });
      if (c) {
        const left = ((((c.targetT - r.t) % 1) + 1) % 1) / ((((c.targetT - c.t) % 1) + 1) % 1);
        r.cannon = { startT: r.t, startLat: r.lat, targetT: c.targetT, targetLat: c.targetLat ?? 0, elapsed: 0, duration: Math.max(0.3, (c.duration || 1.8) * left), peakHeight: r.airY };
      }
    } else if (r.airY > 0.3 && !r.airborne) {
      r.airborne = true;
      r.airVelY = 0;
    }
  }

  // ------------------------------------------------------------------ on the host's phone
  function onGuestKart(id, k, when) {
    const r = app.racers.find((x) => x.id === id);
    if (!r?.isRemote || !app.activeTrack) return;
    r._trail ||= createTrail();
    if (r.cpu && r._trail.age(net().clock()) === Infinity) r._trail.startFrom(r.t, r.lat);
    r._trail.push(k, when, net().clock(), app.activeTrack.totalLength);
    if (r.finished) return;
    for (const key of LOOKS) r[key] = k[key];
    r.speed = k.speed;
    r.steerInput = k.steer;
    r.boostTimer = k.boostTimer;
    r._flying = k.flying;
    // Their own phone notices when they drive into something
    if (k.spinTimer > 0.6 && r.spinTimer <= 0 && r.invulnTimer <= 0) {
      r.spinTimer = k.spinTimer;
      r.invulnTimer = k.invulnTimer;
      r.spinCause = 'bump';
      r.spinBy = null;
    }
    r._done = k.finished ? { time: k.finishTime, bestLap: k.bestLap } : null;
  }

  /** Draw a guest's kart from their own phone's news. False means the computer should drive it. */
  function stepGuest(r, dt, events) {
    const quiet = r._trail ? r._trail.age(net().clock()) : app.raceTime;
    if (!net().isDriving(r.id) || quiet > CPU_AFTER) {
      if (!r.cpu) {
        r.cpu = true;
        makeDrivable(r);
        r._trail?.clear();
      }
      return false;
    }
    if (r.cpu) {
      r.cpu = false;
      r.cannon = null;
      r.airborne = false;
    }
    r._trail?.place(r, net().clock(), dt);
    if (r._done && !r.finished) {
      r.finished = true;
      r.finishTime = r._done.time || app.raceTime;
      r.bestLap = r._done.bestLap;
      events.push({ type: 'finish', racer: r });
    }
    countDown(r, dt);
    updateWorldPose(r, app.activeTrack);
    return true;
  }

  function countDown(r, dt) {
    for (const key of TIMERS) if (r[key] > 0) r[key] = Math.max(0, r[key] - dt);
  }

  /** Where somebody's kart has got to while the computer was driving it. */
  function getKart(id) {
    const r = app.racers.find((x) => x.id === id);
    if (!r || !inRace()) return null;
    if (!r.cpu && r.isRemote) makeDrivable(r);
    r._trail?.clear();
    const kart = { lapStartTime: r.lapStartTime || 0 };
    for (const key of KART) kart[key] = r[key] ?? null;
    return kart;
  }

  /** Let the guests in on what everyone else is up to. */
  function share(events) {
    let list = null;
    for (const ev of events) {
      if (SHARED.has(ev.type) && ev.racer) (list ||= []).push({ type: ev.type, id: ev.racer.id, item: ev.item || null });
    }
    if (list) net().broadcastEvents(list);
  }

  // ------------------------------------------------------------------ on a guest's phone
  function onRemoteEvents(list) {
    if (app.screen !== 'race') return;
    game.events(
      list
        .map((e) => ({ type: e.type, item: e.item, racer: app.racers.find((r) => r.id === e.id) }))
        .filter((e) => e.racer && !(e.type === 'item_use' && e.racer.id === app.localRacerId))
    );
  }

  function onRaceSnapshot(world, when) {
    const { activeTrack, itemManager } = app;
    if (!net().isGuest() || !activeTrack || !inRace()) return;
    const clock = net().clock();
    const age = Math.max(0, (clock - when) / 1000);
    keepTime(world, age);
    grace = world.grace;
    if (activeTrack.setLanternVisuals && world.lanterns !== activeTrack.lanternLayersLit) {
      activeTrack.lanternLayersLit = world.lanterns;
      activeTrack.setLanternVisuals(world.lanterns);
    }
    if (world.grace > 0 && app.bannerTimer <= 0) app.bannerSub = `Race ending in ${Math.ceil(world.grace)}s`;
    if (world.items && itemManager) itemManager.applyNetState(world.items, Math.min(age, 0.4));

    for (let i = 0; i < world.racers.length; i++) {
      const r = app.racers[i];
      const nr = world.racers[i];
      if (!r) continue;
      if (r.id === app.localRacerId) {
        hearAboutMe(r, nr, clock, age);
        continue;
      }
      (r._trail ||= createTrail()).push(nr, when, clock, activeTrack.totalLength);
      for (const key of LOOKS) r[key] = nr[key];
      for (const key of TIMERS) r[key] = nr[key];
      r._flying = nr.flying;
      r.item = nr.item;
      r.itemCharges = nr.itemCharges;
      r.trailedItem = nr.trailedItem;
      r.rouletteTimer = nr.rouletteTimer;
      r.coins = nr.coins;
      r.finished = nr.finished;
      r.finishTime = nr.finishTime;
      r.spinCause = nr.spinCause;
      r.spinBy = nr.spinBy;
      r.steerInput = nr.steer;
      r.speed = nr.speed;
    }
  }

  /** Everyone's countdown and race clock follow the host's, however long their phone took to load. */
  function keepTime(world, age) {
    if (world.phase === 'race') {
      const off = world.raceTime + age - app.raceTime;
      if (app.screen === 'race') app.raceTime += Math.abs(off) > 0.3 ? off : off * 0.1;
      else if (world.raceTime + age > 0.25) app.countdownTimer = Math.min(app.countdownTimer, 0.001);
    } else if (app.screen === 'intro') {
      const off = world.countdown - age - app.countdownTimer;
      if (off < -0.12 || (off > 0.12 && app.countdownTimer > 3.3)) app.countdownTimer += off;
    }
  }

  /** The host has the last word on what hit us and what we are carrying, never on where we are. */
  function hearAboutMe(r, nr, clock, age) {
    if (!net().isActionPending()) {
      const spun = r.rouletteTimer || 0;
      if (spun <= 0 && nr.rouletteTimer > 0.6) {
        audio.playItemPickup?.();
        r.rouletteTimer = nr.rouletteTimer;
      } else if (spun > 0 && nr.rouletteTimer <= 0) {
        audio.playItemAward?.();
        r.rouletteTimer = 0;
      }
      r.item = nr.item;
      r.itemCharges = nr.itemCharges;
      r.trailedItem = nr.trailedItem;
      if (nr.rouletteTimer > 0) r.rouletteDisplay = nr.rouletteDisplay;
    }
    if (nr.coins > r.coins) audio.playCoin?.(nr.coins);
    r.coins = nr.coins;

    // Judged by when it wears off, which is the same however late the news is, so one hit lands once
    if (r.spinTimer > 0) r._spinEnds = Math.max(r._spinEnds || 0, clock + r.spinTimer * 1000);
    const spinEnds = clock + (nr.spinTimer - age) * 1000;
    if (nr.spinTimer > 0.05 && spinEnds > (r._spinEnds || 0) + 500) {
      r._spinEnds = spinEnds;
      r.starTimer = r.sleighTimer = r.invulnTimer = r.spinTimer = 0;
      const { coins } = r;
      triggerSpinOut(r, null, nr.spinCause || 'bump', nr.spinBy);
      r.coins = coins;
      game.events([{ type: 'hit', racer: r }]);
    }
    if (nr.starTimer - age > r.starTimer + 0.4) r.starTimer = nr.starTimer - age;
    if (nr.sleighTimer > 3 && nr.sleighTimer - age > (r.sleighTimer || 0) + 0.6) {
      startSleighRide(r);
      r.sleighTimer = nr.sleighTimer;
    }
    if (nr.shrinkTimer - age > (r.shrinkTimer || 0) + 0.4) r.shrinkTimer = nr.shrinkTimer - age;
  }

  /** Between news, other karts carry on along the road and their effects wear off. */
  function stepOther(r, dt) {
    r._trail?.place(r, net().clock(), dt);
    countDown(r, dt);
    updateWorldPose(r, app.activeTrack);
  }

  /** Use our item at once and tell the host, rather than waiting for the host to tell us. */
  function useItem(r, events) {
    if (!r.item || r.rouletteTimer > 0 || net().isActionPending()) return;
    if (r.spinTimer > 0 || r.sleighTimer > 0 || r.falling || r.respawnTimer > 0 || r.cannon) return;
    if (r.item === 'cocoa' || r.item === 'triple_cocoa') {
      if (!app.itemManager.useItem(r, events)) return;
    } else {
      events.push({ type: 'item_use', item: r.item, racer: r });
      if (r.item === 'sprout') applyBoost(r, 1.7, 23.0, 3, true);
      r.item = null;
      r.itemCharges = 0;
      r.trailedItem = null;
    }
    net().sendAction(false);
  }

  // ------------------------------------------------------------------ dropping out and coming back
  function onKartBack(kart) {
    const r = me();
    if (!r || !kart || !inRace()) return;
    const { lapStartTime } = r;
    Object.assign(r, kart);
    r.lapStartTime = Math.max(lapStartTime || 0, kart.lapStartTime || 0);
    r.drifting = false;
    r.driftTier = 0;
    r.trickActive = false;
    r.activeBoosts = [];
    r.slideVel = r.steerRate = r.smoothSteer = 0;
    r._spinEnds = 0;
    updateWorldPose(r, app.activeTrack);
    chaseCam.reset();
    app.autopilot = r.finished ? 0 : 3;
    app.hadHelp = true;
    if (app.screen === 'race') game.toast(r.finished ? 'Welcome back! The computer finished it for you.' : 'Welcome back! The computer kept your seat warm.', 2.6);
  }

  /** For a moment after coming back the kart drives itself, until the player takes the wheel. */
  function onAutopilot(frameInput, dt) {
    if (!(app.autopilot > 0)) return false;
    app.autopilot -= dt;
    if (Math.abs(frameInput.steer) > 0.1 || frameInput.drift || frameInput.brake > 0) app.autopilot = 0;
    return app.autopilot > 0;
  }

  function startRace(payload) {
    app.mode = payload.mode || 'single';
    app.speedClass = payload.speedClass || '150cc';
    app.gpRaceIndex = payload.gpRaceIndex || 0;
    if (payload.gpPoints) app.gpPoints = payload.gpPoints;
    // If the room is handed to this phone mid-cup, it has to carry on from the same score sheet
    app.gpStats = payload.gpStats || {};
    if (!app.gpRaceIndex) app.awardedCupRaces.clear();
    game.launch(payload.trackId, payload.roster, net().getLocalPlayerId());
  }

  const amIn = (list) => Boolean(list?.some((r) => r.id === net().getLocalPlayerId()));

  function onRaceStart(payload) {
    if (amIn(payload.roster)) startRace(payload);
  }

  function onRaceResults(payload) {
    if (!payload?.results) return;
    if (!amIn(payload.results)) {
      game.status("They're between races. You're in the next one!");
      return;
    }
    if (payload.gpPoints) app.gpPoints = payload.gpPoints;
    if (payload.gpStats) app.gpStats = payload.gpStats;
    if (payload.awards) game.awards.load(payload.awards);
    payload.results.forEach((nr) => {
      const r = app.racers.find((x) => x.id === nr.id);
      if (!r) return;
      r.finished = Boolean(nr.finished);
      r.classified = Boolean(nr.classified);
      r.finishTime = nr.finishTime ?? null;
      r.lastSector = nr.lastSector || r.lastSector;
      r.bestLap = nr.bestLap ?? r.bestLap;
      r.rank = nr.rank || r.rank;
    });
    game.results(payload.results);
  }

  /** Just let into a room, or back into one: catch up with whatever everyone else is looking at. */
  function onRoomSync({ stage, kart, mustTake, first, wasHosting, host }) {
    if (stage.name === 'race') {
      if (!amIn(stage.roster)) {
        if (app.screen !== 'lobby') game.lobby();
        game.status("They're mid-race! You're in the next one, so get comfy.");
        return;
      }
      if (!isRacing(stage.raceId)) {
        startRace(stage);
        if (kart && stage.age > 11000) {
          game.skipIntro();
          onKartBack(kart);
        }
      } else if (kart && (mustTake || kart.totalProgress > (me()?.totalProgress ?? 0) + LOST_GROUND)) onKartBack(kart);
      if (wasHosting) game.toast(`Welcome back! ${host} is running the room now.`, 3);
    } else if (stage.name === 'results') {
      if (app.screen === 'results' && app.onlineRace === stage.raceId) game.redraw();
      else if (amIn(stage.results)) {
        app.mode = stage.mode || app.mode;
        app.gpRaceIndex = stage.gpRaceIndex ?? app.gpRaceIndex;
        app.localRacerId = net().getLocalPlayerId();
        app.onlineRace = stage.raceId;
        onRaceResults(stage);
      } else {
        if (app.screen !== 'lobby') game.lobby();
        game.status("They're between races. You're in the next one!");
      }
    } else if (stage.name === 'podium') {
      if (app.screen === 'podium') game.redraw();
      else {
        app.localRacerId = net().getLocalPlayerId();
        game.podium(stage.standings);
      }
    } else if (!first && ['race', 'intro', 'results', 'podium'].includes(app.screen)) game.lobby();
    if (wasHosting && app.screen === 'lobby') game.status(`Welcome back! ${host} is running the room now.`);
    if (wasHosting) game.redraw();
  }

  /** The host's phone has gone and ours is next in line: referee from what we last knew. */
  function onBecameHost(oldName, why) {
    if (inRace()) {
      app.racers.forEach((r) => {
        r.isRemote = r.isHuman && r.id !== app.localRacerId;
        if (r.id === app.localRacerId) return;
        r.cpu = !r.isRemote;
        if (!r.isRemote) makeDrivable(r);
      });
      app.onlineGraceTimer = grace || 0;
      app.onlineResultsSent = false;
    }
    app.selectedTrackId = net().getTrackId();
    const text = why === 'alone' ? "Can't hear the others, so the computer is driving for them." : oldName ? `${oldName} ${why === 'left' ? 'left' : 'dropped out'}. You're running the room now!` : '';
    if (text && inRace()) game.toast(text, 3.2);
    else if (text) game.status(text);
    game.redraw();
  }

  function onGuestAway(id, away) {
    const r = app.racers.find((x) => x.id === id);
    if (!r?.isRemote || !inRace() || r._saidAway === away) return;
    if (away || r._saidAway) game.toast(away ? `${r.name}'s phone nodded off. The computer is driving.` : `${r.name} is back!`, 2);
    r._saidAway = away;
  }

  return {
    // for net.js
    isRacing,
    getKart,
    getRacerIds: () => app.racers.map((r) => r.id),
    getHostExtra: () => ({ awards: game.awards.save(), pending: app.racers.map((r) => r._pendingItem || null) }),
    takeHostExtra(extra) {
      if (!extra) return;
      game.awards.load(extra.awards);
      extra.pending?.forEach((item, i) => app.racers[i] && (app.racers[i]._pendingItem = item));
    },
    onGuestKart,
    onGuestAway,
    onRemoteEvents,
    onRaceSnapshot,
    onRaceStart,
    onRaceResults,
    onRoomSync,
    onKartBack,
    onBecameHost,
    // for the race loop
    stepGuest,
    stepOther,
    onAutopilot,
    useItem,
    share,
  };
}
