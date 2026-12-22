import './style.css';
import * as THREE from 'three';
import { shiny, LIGHT } from './quality.js';
import {
  TRACK_DEFINITIONS,
  LAYOUT_VERSION,
  buildTrack,
  buildTrackEnvironment,
  buildPodiumScene,
  sampleTrack,
  wrapT,
} from './tracks.js';
import { createKartVisual } from './kart.js';
import { setPortraitRenderer } from './portraits.js';
import { createPerfGovernor, drawEverythingOnce, keepShaders } from './perf.js';
import { portrait } from './portraits.js';
import { viewport } from './viewport.js';
import { createBanter } from './banter.js';
import { createAwards } from './awards.js';
import { createParty } from './party.js';
import { GAG_WORDS, warmGags } from './gags.js';
import { CAST, castOf, lookOf, pickLine } from './cast.js';
import {
  SPEED_CLASSES,
  createRacerState,
  stepCountdownRev,
  resolveRocketStart,
  applyAIRocketStart,
  startSleighRide,
  stepKartPhysics,
  stepSlipstream,
  resolveKartCollisions,
  updateRaceStandings,
  updateWorldPose,
  resetFinishOrder,
  applyBoost,
} from './physics.js';
import { initAIProfile, computeAIInput } from './ai.js';
import { createItemManager } from './items.js';
import { createChaseCamera } from './camera.js';
import { createInputManager } from './input.js';
import { createAudioEngine } from './audio.js';
import { createNetManager, parseRoomFromUrl } from './net.js';
import { createUIManager, GP_POINTS, formatOrdinal, formatRaceTime } from './ui.js';

// ---------------------------------------------------------------------------
// LocalStorage Profile Persistence
// ---------------------------------------------------------------------------
let firstVisit = false;
function loadSavedProfile() {
  // Newcomers get somebody at random, so a room full of phones is not a room full of teapots
  const anyone = CAST[Math.floor(Math.random() * CAST.length)];
  const def = { rosterId: anyone.id, ...lookOf(anyone) };
  try {
    const saved = JSON.parse(localStorage.getItem('wlc_profile') || 'null');
    if (saved) {
      // Profiles from before the one-off karts have no `cast`: keep the person, fit the new gear
      const base = castOf({ cast: saved.cast || saved.rosterId });
      const look = { rosterId: base.id, ...lookOf(base) };
      if (!saved.cast) return { ...look, name: String(saved.name || base.name).slice(0, 12) };
      return {
        ...look,
        name: String(saved.name || base.name).slice(0, 12),
        color: saved.color || base.color,
        hat: saved.hat || 'own',
      };
    }
  } catch (_) {}
  firstVisit = true;
  return def;
}

function saveProfile(p) {
  try {
    localStorage.setItem('wlc_profile', JSON.stringify(p));
  } catch (_) {}
}

function loadRecords() {
  try {
    const key = `wlc_records_${LAYOUT_VERSION}`;
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch (_) {}
  return {};
}

function saveRecords(records) {
  try {
    const key = `wlc_records_${LAYOUT_VERSION}`;
    localStorage.setItem(key, JSON.stringify(records));
  } catch (_) {}
}

function loadPostcards() {
  try {
    const raw = localStorage.getItem('wlc_postcards');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch (_) {}
  return {};
}

function savePostcards(cards) {
  try {
    localStorage.setItem('wlc_postcards', JSON.stringify(cards));
  } catch (_) {}
}

function loadLessons() {
  try {
    const raw = localStorage.getItem('wlc_lessons');
    if (raw) return JSON.parse(raw) || {};
  } catch (_) {}
  return {};
}

function saveLessons(lessons) {
  try {
    localStorage.setItem('wlc_lessons', JSON.stringify(lessons));
  } catch (_) {}
}

function sortCupStandings(ids, gpStats) {
  return [...ids].sort((a, b) => {
    const sa = gpStats[a] || { points: 0, wins: 0, seconds: 0, thirds: 0, lastPos: 99 };
    const sb = gpStats[b] || { points: 0, wins: 0, seconds: 0, thirds: 0, lastPos: 99 };
    if (sb.points !== sa.points) return sb.points - sa.points;
    if (sb.wins !== sa.wins) return sb.wins - sa.wins;
    if (sb.seconds !== sa.seconds) return sb.seconds - sa.seconds;
    if (sb.thirds !== sa.thirds) return sb.thirds - sa.thirds;
    return sa.lastPos - sb.lastPos;
  });
}

// ---------------------------------------------------------------------------
// Renderer, Lighting ToneMapping & Soft Shadows Setup
// ---------------------------------------------------------------------------
const canvasContainer = document.getElementById('canvas-container');
const uiRoot = document.getElementById('ui-root');

const input = createInputManager();
const audio = createAudioEngine();

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
setPortraitRenderer(renderer);
const perf = createPerfGovernor(renderer, Math.min(window.devicePixelRatio || 1, LIGHT ? 1.35 : 1.75));
const keepNewShaders = keepShaders(renderer);
renderer.debug.checkShaderErrors = import.meta.env.DEV; // asking makes the phone wait for the answer
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = false;
canvasContainer.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.25, 1450);

const chaseCam = createChaseCamera(camera);
const party = createParty(scene);
const awards = createAwards();

let drawnW = 0;
let drawnH = 0;
function handleViewportResize() {
  const w = viewport.width();
  const h = viewport.height();
  if (w === drawnW && h === drawnH) return;
  drawnW = w;
  drawnH = h;
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  document.getElementById('touch-controls')?.classList.toggle('hidden', !needsTouchControls());
}

const needsTouchControls = () => input.isTouchDevice || viewport.width() <= 920 || viewport.height() <= 520;

viewport.start(handleViewportResize);

// Unlock Web Audio on first user gesture anywhere (including iOS Safari touchstart/touchend)
const unlockOnce = () => {
  audio.unlock();
  if (app.screen === 'title' || app.screen === 'lobby') {
    audio.startMenuMusic?.();
  }
};
window.addEventListener('touchstart', unlockOnce, { passive: true });
window.addEventListener('touchend', unlockOnce, { passive: true });
window.addEventListener('pointerdown', unlockOnce, { passive: true });
window.addEventListener('keydown', unlockOnce, { passive: true });

// Screen Wake Lock so mobile screens never dim/sleep mid-race while using Auto-Gas
let wakeLock = null;
async function updateWakeLock() {
  if (typeof navigator === 'undefined' || !navigator.wakeLock?.request) return;
  const shouldKeepAwake = !document.hidden && (app.screen === 'race' || app.screen === 'intro');
  if (shouldKeepAwake && !wakeLock) {
    try {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => {
        wakeLock = null;
      });
    } catch (_) {
      wakeLock = null;
    }
  } else if (!shouldKeepAwake && wakeLock) {
    try {
      await wakeLock.release();
    } catch (_) {}
    wakeLock = null;
  }
}

document.addEventListener('visibilitychange', () => {
  audio.handleVisibilityChange?.(document.hidden);
  if (document.hidden && !net.isOnline() && (app.screen === 'race' || app.screen === 'intro')) {
    app.paused = true;
    audio.updateEngine(null, false);
  }
  updateWakeLock();
});

// Core Application State
const app = {
  screen: 'title', // 'title' | 'lobby' | 'intro' | 'race' | 'results' | 'podium'
  menuStep: 'home', // 'home' | 'driver' | 'setup'
  pendingMode: 'gp', // 'gp' | 'single' | 'home' | 'lobby'
  showHelpModal: false,
  showOptionsModal: false,
  showPostcardsModal: false,
  returnToLobbyAfterDriver: false,
  lastLocalRank: 0,
  profile: loadSavedProfile(),
  records: loadRecords(),
  postcards: loadPostcards(),
  lessons: loadLessons(),
  selectedTrackId: 'toyshop',
  speedClass: input.getSpeedClass ? input.getSpeedClass() : '150cc',
  smartSteer: input.getSmartSteer ? input.getSmartSteer() : false,
  mode: 'single', // 'single' | 'gp' | 'timetrial' | 'practice'
  gpCupId: 0,
  gpRaceIndex: 0,
  gpPoints: {},
  gpStats: {},
  awardedCupRaces: new Set(),
  lastFinishOrder: null,
  localLitLantern: false,
  paused: false,
  ghostSamples: [],
  ghostReplay: null,
  ghostMesh: null,

  // Active 3D scene objects
  activeTrack: null,
  activePodium: null,
  showcaseGroup: null,
  showcaseKart: null,
  showcasePos: new THREE.Vector3(),
  itemManager: null,
  racers: [],
  kartVisuals: new Map(),
  localRacerId: 'local_0',

  // Race timing, banners & action toasts
  countdownTimer: 0,
  lastCountdownInt: 4,
  raceTime: 0,
  bannerText: '',
  bannerSub: '',
  bannerTimer: 0,
  toastText: '',
  toastTimer: 0,
  itemUsePulse: 0,
  itemFlashType: null,
  finishTransitionTimer: 0,
  onlineGraceTimer: 0,
  onlineResultsSent: false,
  warningBeepCooldown: 0,
  skidAccum: 0,

  // Lobby state
  lobbyStatus: '',
  lobbyError: false,
  prefillCode: parseRoomFromUrl(),
};

const _skidSample = {
  pos: new THREE.Vector3(),
  tangent: new THREE.Vector3(),
  right: new THREE.Vector3(),
  up: new THREE.Vector3(),
  bank: 0,
  curvature: 0,
  surface: 'road',
};

const _ghostBasis = new THREE.Matrix4();

const banter = createBanter({
  say: (racer, line, mood) => ui.say(racer, line, mood),
  voice: (voice, mood, volume) => audio.playVoice(voice, mood, volume),
  noise: (voice, volume) => audio.playKartNoise(voice, volume),
  onHit: announceHit,
});

/** Tell the player what just hit them, or that they got somebody. */
function announceHit(victim) {
  const words = GAG_WORDS[victim.spinCause];
  const near = victim.worldPos.distanceTo(chaseCam.camera?.position || camera.position) < 60;
  if (victim.id === app.localRacerId || near) audio.playGag(victim.spinCause, victim.id === app.localRacerId ? 1 : 0.5);
  if (!words) return;
  const by = app.racers.find((r) => r.id === victim.spinBy);
  if (victim.id === app.localRacerId) {
    showToast(by === victim ? `${words.you} BY YOUR OWN TRAP!` : by ? `${words.you} BY ${by.name.toUpperCase()}!` : `${words.you}!`, 1.8);
  } else if (victim.spinBy === app.localRacerId && words.them) {
    showToast(`${words.them} ${victim.name.toUpperCase()}!`, 1.6);
    audio.playGotcha();
    input.vibrate?.(18);
  }
}

function showToast(text, duration = 1.45) {
  app.toastText = text;
  app.toastTimer = duration;
}

// ---------------------------------------------------------------------------
// PeerJS Family Room Networking
// ---------------------------------------------------------------------------
const net = createNetManager({
  onStatus(text, isError) {
    app.lobbyStatus = text;
    app.lobbyError = Boolean(isError);
    if (app.screen === 'lobby') refreshLobbyUI();
  },
  onLobbyUpdate() {
    if (app.screen === 'lobby') refreshLobbyUI();
  },
  /** Give a player the racer they asked for, or the next free one if somebody beat them to it. */
  seatPlayer(profile, others) {
    const want = castOf(profile);
    const taken = new Set(others.map((p) => castOf(p).id));
    if (!taken.has(want.id)) return { look: { cast: want.id } };
    const got = CAST.find((c) => !taken.has(c.id)) || want;
    const look = lookOf(got);
    if (profile.name && profile.name !== want.name) look.name = profile.name;
    return { look, note: `${want.name} is taken, so you're ${got.name}. Tap your face to swap.` };
  },
  onRaceStart(payload) {
    app.mode = payload.mode || 'single';
    app.speedClass = payload.speedClass || '150cc';
    app.gpRaceIndex = payload.gpRaceIndex || 0;
    if (payload.gpPoints) app.gpPoints = payload.gpPoints;
    launchRaceWithRoster(payload.trackId, payload.roster, net.getLocalPlayerId());
  },
  onRaceSnapshot(snapshot) {
    if (!net.isGuest() || !app.activeTrack) return;
    applyHostSnapshot(snapshot);
  },
  onRemoteItemUse(playerId) {
    if (!net.isHost() || !app.itemManager) return;
    const racer = app.racers.find((r) => r.id === playerId);
    if (racer) {
      const evs = [];
      app.itemManager.useItem(racer, evs);
      handleGameplayEvents(evs);
    }
  },
  onRemoteStopRoulette(playerId) {
    if (!net.isHost() || !app.itemManager?.stopRouletteEarly) return;
    const racer = app.racers.find((r) => r.id === playerId);
    if (racer) {
      const evs = [];
      app.itemManager.stopRouletteEarly(racer, evs);
      handleGameplayEvents(evs);
    }
  },
  onRaceResults(payload) {
    if (!net.isGuest() || !payload?.results) return;
    if (payload.gpPoints) app.gpPoints = payload.gpPoints;
    if (payload.gpStats) app.gpStats = payload.gpStats;
    payload.results.forEach((nr) => {
      const r = app.racers.find((x) => x.id === nr.id);
      if (r) {
        r.finished = Boolean(nr.finished);
        r.classified = Boolean(nr.classified);
        r.finishTime = nr.finishTime ?? null;
        r.lastSector = nr.lastSector || r.lastSector;
        r.bestLap = nr.bestLap ?? r.bestLap;
        r.rank = nr.rank || r.rank;
      }
    });
    showResultsScreen(payload.results);
  },
  onGuestDisconnected(playerId) {
    const r = app.racers.find((x) => x.id === playerId);
    if (r) {
      r.disconnected = true;
      showToast(`${r.name} lost connection — CPU holding seat`, 2.0);
    }
  },
  onHostClosed() {
    app.paused = false;
    audio.updateEngine(null, false);
    audio.stopMusic();
    app.lobbyStatus = 'Room closed by host. You can start a new race anytime.';
    app.lobbyError = true;
    openLobbyScreen();
  },
  onShowPodium(standings) {
    showPodiumCelebration(standings);
  },
  onReturnLobby() {
    app.lobbyStatus = 'Waiting for the host to pick the next race.';
    app.lobbyError = false;
    openLobbyScreen();
  },
});

// ---------------------------------------------------------------------------
// UI Manager & Handlers
// ---------------------------------------------------------------------------
const ui = createUIManager(uiRoot, {
  onChooseMode(mode) {
    audio.unlock();
    audio.playUiSelect?.();
    if (mode === 'lobby') {
      openLobbyScreen();
      return;
    }
    app.pendingMode = mode;
    app.menuStep = 'driver';
    app.returnToLobbyAfterDriver = false;
    refreshTitleUI();
  },
  onOpenDriverPicker(fromLobby = false) {
    audio.unlock();
    audio.playUiClick?.();
    app.pendingMode = fromLobby ? 'lobby' : 'home';
    app.returnToLobbyAfterDriver = Boolean(fromLobby);
    app.screen = 'title';
    app.menuStep = 'driver';
    if (!app.activeTrack) loadPreviewTrack(app.selectedTrackId, true);
    else rebuildTitleShowcaseKart();
    refreshTitleUI();
  },
  onMenuBack() {
    audio.playUiBack?.();
    if (app.menuStep === 'setup') {
      app.menuStep = 'driver';
      refreshTitleUI();
      return;
    }
    if (app.menuStep === 'driver') {
      saveProfile(app.profile);
      if (app.returnToLobbyAfterDriver) {
        app.returnToLobbyAfterDriver = false;
        openLobbyScreen();
        if (net.isOnline()) net.updateProfile(app.profile);
        return;
      }
      app.menuStep = 'home';
      refreshTitleUI();
    }
  },
  onMenuNext() {
    audio.playUiSelect?.();
    if (app.menuStep === 'driver') {
      if (app.returnToLobbyAfterDriver) {
        app.returnToLobbyAfterDriver = false;
        saveProfile(app.profile);
        openLobbyScreen();
        if (net.isOnline()) net.updateProfile(app.profile);
        else if (app.prefillCode) joinRoom(app.prefillCode); // came from an invite: straight in
        return;
      }
      if (app.pendingMode === 'home') {
        app.menuStep = 'home';
        refreshTitleUI();
        return;
      }
      app.menuStep = 'setup';
      refreshTitleUI();
    }
  },
  onLaunchFromSetup() {
    audio.unlock();
    audio.playUiStart?.();
    net.leaveRoom();
    resetCup();
    const roster = app.pendingMode === 'timetrial' || app.pendingMode === 'practice'
      ? [buildOfflineRoster()[0]]
      : buildOfflineRoster();
    if (app.pendingMode === 'gp') {
      app.mode = 'gp';
      launchRaceWithRoster(TRACK_DEFINITIONS[0].id, roster, roster[0].id);
    } else if (app.pendingMode === 'timetrial') {
      app.mode = 'timetrial';
      launchRaceWithRoster(app.selectedTrackId, roster, roster[0].id);
    } else if (app.pendingMode === 'practice') {
      app.mode = 'practice';
      launchRaceWithRoster(app.selectedTrackId, roster, roster[0].id);
    } else {
      app.mode = 'single';
      launchRaceWithRoster(app.selectedTrackId, roster, roster[0].id);
    }
  },
  onSelectRoster(rosterId) {
    const member = CAST.find((c) => c.id === rosterId);
    if (!member) return;
    audio.unlock();
    app.profile = { rosterId: member.id, ...lookOf(member) };
    audio.playVoice(member.voice, 'pick');
    app.showcaseLine = pickLine(app.profile, 'pick');
    saveProfile(app.profile);
    rebuildTitleShowcaseKart();
    app.showcaseKart?.triggerItemPop?.(app.profile.color);
    refreshTitleUI();
  },
  onSelectHat(hatId) {
    audio.unlock();
    audio.playUiSelect?.();
    app.profile.hat = hatId;
    saveProfile(app.profile);
    rebuildTitleShowcaseKart();
    app.showcaseKart?.triggerItemPop?.(app.profile.color);
    refreshTitleUI();
  },
  onCustomName(val) {
    app.profile.name = String(val || '').slice(0, 12) || 'Racer';
    saveProfile(app.profile);
  },
  onSelectColor(hex) {
    audio.unlock();
    audio.playUiSelect?.();
    app.profile.color = hex;
    saveProfile(app.profile);
    rebuildTitleShowcaseKart();
    app.showcaseKart?.triggerItemPop?.(app.profile.color);
    refreshTitleUI();
  },
  onSelectSpeedClass(cc) {
    if (!SPEED_CLASSES[cc]) return;
    audio.playUiClick?.();
    app.speedClass = cc;
    if (input.setSpeedClass) input.setSpeedClass(cc);
    refreshTitleUI();
  },
  onSelectTrack(trackId) {
    audio.playUiClick?.();
    app.selectedTrackId = trackId;
    loadPreviewTrack(trackId, true);
    refreshTitleUI();
  },
  onToggleEasySteer() {
    const next = !(app.smartSteer && input.getAutoAccel());
    app.smartSteer = next;
    input.setSmartSteer?.(next);
    input.setAutoAccel(next);
    audio.playUiToggle?.(next);
    refreshTitleUI();
  },
  onToggleHelpModal(val) {
    audio.playUiClick?.();
    app.showHelpModal = Boolean(val);
    refreshTitleUI();
  },
  onToggleOptionsModal(val) {
    audio.playUiClick?.();
    app.showOptionsModal = Boolean(val);
    refreshTitleUI();
  },
  onTogglePostcardsModal(val) {
    audio.playUiClick?.();
    app.showPostcardsModal = Boolean(val);
    refreshTitleUI();
  },
  onResetLessons() {
    audio.playUiClick?.();
    app.lessons = {};
    saveLessons(app.lessons);
    showToast('Tips reset! Ready for next race.', 1.3);
    refreshTitleUI();
  },
  onResetRecords() {
    audio.playUiBack?.();
    app.records = {};
    saveRecords(app.records);
    refreshTitleUI();
  },
  onPickAnotherTrack() {
    app.paused = false;
    audio.updateEngine(null, false);
    audio.playUiClick?.();
    net.leaveRoom();
    app.screen = 'title';
    app.pendingMode = 'single';
    app.menuStep = 'setup';
    chaseCam.reset();
    loadPreviewTrack(app.selectedTrackId, true);
    audio.startMenuMusic?.();
    refreshTitleUI();
  },
  onStartSingleRace() {
    audio.unlock();
    audio.playUiStart?.();
    net.leaveRoom();
    app.mode = 'single';
    app.gpRaceIndex = 0;
    app.gpPoints = {};
    const roster = buildOfflineRoster();
    launchRaceWithRoster(app.selectedTrackId, roster, roster[0].id);
  },
  onStartGrandPrix() {
    audio.unlock();
    audio.playUiStart?.();
    net.leaveRoom();
    app.mode = 'gp';
    resetCup();
    const roster = buildOfflineRoster();
    launchRaceWithRoster(TRACK_DEFINITIONS[0].id, roster, roster[0].id);
  },
  onOpenLobby() {
    audio.unlock();
    audio.playUiSelect?.();
    openLobbyScreen();
  },
  onLobbyBack() {
    audio.playUiBack?.();
    net.leaveRoom();
    showTitleScreen();
  },
  onHostRoom() {
    audio.unlock();
    audio.playUiSelect?.();
    net.hostRoom(app.profile, app.selectedTrackId, 'single');
  },
  onJoinRoom: joinRoom,
  onLeaveRoom() {
    audio.playUiBack?.();
    net.leaveRoom();
    app.lobbyStatus = '';
    app.lobbyError = false;
    refreshLobbyUI();
  },
  onLobbySelectTrack(trackId) {
    audio.playUiClick?.();
    app.selectedTrackId = trackId;
    net.setHostConfig(trackId, app.mode);
    loadPreviewTrack(trackId, false);
  },
  onLobbyStart(mode) {
    if (!net.isHost()) return;
    audio.unlock();
    app.mode = mode;
    resetCup();
    const trackId = mode === 'gp' ? TRACK_DEFINITIONS[0].id : app.selectedTrackId;
    const roster = buildOnlineRoster(net.getPlayers());
    net.broadcastRaceStart({
      mode,
      speedClass: app.speedClass,
      trackId,
      roster,
      gpRaceIndex: 0,
      gpPoints: app.gpPoints,
    });
    launchRaceWithRoster(trackId, roster, net.getLocalPlayerId());
  },
  onToggleMute() {
    audio.setMuted(!audio.isMuted());
    if (app.screen === 'title') refreshTitleUI();
  },
  onToggleMusic() {
    audio.setMusicEnabled(!audio.isMusicEnabled());
    if (app.screen === 'title') refreshTitleUI();
  },
  onToggleFullscreen() {
    try {
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      } else {
        document.documentElement?.requestFullscreen?.().catch(() => {});
      }
    } catch (_) {}
  },
  onToggleAutoAccel(val) {
    const next = typeof val === 'boolean' ? val : !input.getAutoAccel();
    input.setAutoAccel(next);
    audio.playUiToggle?.(next);
    if (app.screen === 'title') refreshTitleUI();
  },
  onToggleSmartSteer(val) {
    const next = typeof val === 'boolean' ? val : !app.smartSteer;
    app.smartSteer = next;
    if (input.setSmartSteer) input.setSmartSteer(next);
    const localRacer = app.racers.find((r) => r.id === app.localRacerId);
    if (localRacer) localRacer.smartSteer = next;
    audio.playUiToggle?.(next);
    if (app.screen === 'title') refreshTitleUI();
  },
  onTogglePause(forceState) {
    if (app.screen !== 'race' && app.screen !== 'intro') return;
    app.paused = typeof forceState === 'boolean' ? forceState : !app.paused;
    if (app.paused) audio.updateEngine(null, false);
  },
  onRestartRace() {
    if (net.isGuest()) return;
    app.paused = false;
    const roster = seatNewcomers(app.racers.map(toRosterEntry));
    const tid = app.activeTrack ? app.activeTrack.id : app.selectedTrackId;
    if (net.isHost()) {
      net.broadcastRaceStart({
        mode: app.mode,
        speedClass: app.speedClass,
        trackId: tid,
        roster,
        gpRaceIndex: app.gpRaceIndex,
        gpPoints: app.gpPoints,
      });
    }
    launchRaceWithRoster(tid, roster, app.localRacerId);
  },
  onBackToRoom() {
    if (!net.isHost()) return;
    app.paused = false;
    audio.playUiClick?.();
    net.broadcastReturnLobby();
    app.lobbyStatus = '';
    app.lobbyError = false;
    openLobbyScreen();
  },
  onResultsNext() {
    if (app.mode === 'gp') {
      if (app.gpRaceIndex < TRACK_DEFINITIONS.length - 1) {
        app.gpRaceIndex += 1;
        const nextTrack = TRACK_DEFINITIONS[app.gpRaceIndex].id;
        // Section 10: Subsequent GP grids ordered by previous race results (winner first!)
        const orderSrc = Array.isArray(app.lastFinishOrder) && app.lastFinishOrder.length > 0
          ? app.lastFinishOrder
          : app.racers;
        // Results rows sent by a host carry no driver details, so look the racer up
        const roster = seatNewcomers(orderSrc.map((o) => toRosterEntry(app.racers.find((r) => r.id === o.id) || o)));
        if (net.isHost()) {
          net.broadcastRaceStart({
            mode: 'gp',
            speedClass: app.speedClass,
            trackId: nextTrack,
            roster,
            gpRaceIndex: app.gpRaceIndex,
            gpPoints: app.gpPoints,
          });
        }
        launchRaceWithRoster(nextTrack, roster, app.localRacerId);
      } else {
        showPodiumCelebration();
      }
    }
  },
  onQuitToTitle() {
    app.paused = false;
    audio.updateEngine(null, false);
    audio.stopMusic();
    net.leaveRoom();
    showTitleScreen();
  },
});

/** Start a cup from zero so no points carry over from the last one. */
function resetCup() {
  app.gpCupId += 1;
  app.gpRaceIndex = 0;
  app.gpPoints = {};
  app.gpStats = {};
  app.awardedCupRaces.clear();
  awards.reset();
  app.lastFinishOrder = null;
}

/** Racer details for the next race. Anyone who dropped out becomes a CPU. */
function toRosterEntry(r) {
  return {
    id: r.id,
    cast: r.cast,
    name: r.name,
    color: r.color,
    hat: r.hat,
    scarf: r.scarf,
    skin: r.skin,
    num: r.num,
    isHuman: r.isHuman && !r.disconnected,
    aiStyle: r.ai?.style,
    aiBaseSkill: r.ai?.baseSkill,
    aiPaceOffset: r.ai?.paceOffset,
  };
}

// ---------------------------------------------------------------------------
// Roster Builders
// ---------------------------------------------------------------------------
function buildOfflineRoster() {
  const player = { id: 'local_0', ...app.profile, isHuman: true };
  const bots = CAST.filter((c) => c.id !== app.profile.rosterId).map((c, idx) => ({
    id: `ai_${idx}`,
    ...lookOf(c),
    isHuman: false,
  }));
  return [player, ...bots];
}

/** Anyone who turned up mid-cup takes over a computer racer's seat, points and all. */
function seatNewcomers(roster) {
  if (!net.isHost()) return roster;
  for (const p of net.getPlayers()) {
    if (p.disconnected || roster.some((r) => r.id === p.id)) continue;
    const i = roster.findIndex((r) => !r.isHuman && castOf(r).id === castOf(p).id);
    const at = i >= 0 ? i : roster.findIndex((r) => !r.isHuman);
    if (at < 0) break;
    const old = roster[at];
    roster[at] = { ...lookOf(castOf(p)), id: p.id, name: p.name, color: p.color, hat: p.hat || 'own', num: old.num, isHuman: true };
    app.gpPoints[p.id] = app.gpPoints[old.id] || 0;
    if (app.gpStats[old.id]) app.gpStats[p.id] = app.gpStats[old.id];
    delete app.gpPoints[old.id];
    delete app.gpStats[old.id];
  }
  return roster;
}

function joinRoom(code) {
  audio.unlock();
  audio.playUiSelect?.();
  net.joinRoom(code, app.profile);
}

function buildOnlineRoster(humanPlayers) {
  const roster = humanPlayers.map((p, idx) => ({
    ...lookOf(castOf(p)),
    id: p.id,
    name: p.name,
    color: p.color,
    hat: p.hat || 'own',
    num: idx + 1,
    isHuman: true,
  }));

  // Characters nobody picked fill the empty seats
  const taken = new Set(roster.map((r) => r.cast));
  const spare = CAST.filter((c) => !taken.has(c.id));
  for (let i = 0; roster.length < 8; i++) {
    const c = spare[i % spare.length];
    roster.push({ ...lookOf(c), id: `ai_${i}`, num: roster.length + 1, isHuman: false });
  }
  return roster;
}

// ---------------------------------------------------------------------------
// Scene & Live 3D Hero Kart Showcase Helpers
// ---------------------------------------------------------------------------
/** Free GPU memory for a scene branch that is being thrown away. */
function disposeTree(root, withGeometry = true) {
  root.traverse((o) => {
    if (withGeometry) o.geometry?.dispose?.();
    if (o.isInstancedMesh) o.dispose();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    mats.forEach((m) => {
      if (withGeometry) {
        for (const key of Object.keys(m)) {
          if (m[key]?.isTexture) m[key].dispose();
        }
      }
      m.dispose();
    });
  });
}

function removeKart(kv) {
  scene.remove(kv.root);
  disposeTree(kv.root, false); // kart shapes are shared between karts and kept
  kv.nameplate?.material?.map?.dispose?.();
}

function clearSceneEntities() {
  if (app.itemManager) {
    app.itemManager.dispose();
    app.itemManager = null;
  }
  app.kartVisuals.forEach(removeKart);
  app.kartVisuals.clear();

  if (app.showcaseGroup) {
    scene.remove(app.showcaseGroup);
    disposeTree(app.showcaseGroup, false);
    app.showcaseGroup = null;
    app.showcaseKart = null;
  }
  if (app.activeTrack) {
    scene.remove(app.activeTrack.group);
    disposeTree(app.activeTrack.group);
    app.activeTrack = null;
  }
  party.clear();
  app.ceremony = null;
  if (app.activePodium) {
    scene.remove(app.activePodium.group);
    disposeTree(app.activePodium.group, false);
    app.activePodium = null;
  }
  if (app.ghostMesh) {
    scene.remove(app.ghostMesh);
    app.ghostMesh = null;
  }
}

function rebuildTitleShowcaseKart() {
  if (!app.activeTrack || app.screen !== 'title') return;
  if (app.showcaseGroup) {
    scene.remove(app.showcaseGroup);
    disposeTree(app.showcaseGroup, false);
    app.showcaseGroup = null;
    app.showcaseKart = null;
  }

  const g = new THREE.Group();
  const s = sampleTrack(app.activeTrack, 0.028);
  app.showcasePos.copy(s.pos).addScaledVector(s.right, 1.8).addScaledVector(s.up, 0.06);
  g.position.copy(app.showcasePos);

  // Festive snowy turntable disc right on the Start/Finish straight
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(2.55, 2.8, 0.24, 24),
    shiny({ color: 0xf8fafc, roughness: 0.45, metalness: 0.1 })
  );
  disc.position.y = 0.12;
  disc.receiveShadow = true;
  g.add(disc);

  const goldRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.6, 0.1, 8, 28),
    shiny({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.55,
      metalness: 0.65,
      roughness: 0.25,
    })
  );
  goldRing.rotation.x = Math.PI / 2;
  goldRing.position.y = 0.22;
  g.add(goldRing);

  const kv = createKartVisual(app.profile, false);
  kv.root.position.y = 0.25;
  g.add(kv.root);

  scene.add(g);
  app.showcaseGroup = g;
  app.showcaseKart = kv;

  if (app.activeTrack.updateSunTarget) {
    app.activeTrack.updateSunTarget(app.showcasePos);
  }
}

// Environment Reflection Cache (one baked PMREM cubemap per circuit)
const envCache = new Map();
function applyTrackEnvironment(trackDef) {
  if (!trackDef || !buildTrackEnvironment) return;
  let envTex = envCache.get(trackDef.id);
  if (!envTex) {
    envTex = buildTrackEnvironment(renderer, trackDef);
    envCache.set(trackDef.id, envTex);
  }
  scene.environment = envTex;
}

function loadPreviewTrack(trackId, withShowcase = true) {
  clearSceneEntities();
  const track = buildTrack(trackId);
  app.activeTrack = track;
  scene.add(track.group);
  scene.fog = new THREE.Fog(track.def.fogColor, track.def.fogNear, track.def.fogFar);
  track.fog = scene.fog;
  scene.background = new THREE.Color(track.def.fogColor);
  applyTrackEnvironment(track.def);
  if (track.setStartLights) track.setStartLights(0, false);
  if (withShowcase && app.screen === 'title') {
    rebuildTitleShowcaseKart();
  }
}

function showTitleScreen() {
  viewport.wantSideways(false);
  app.screen = 'title';
  app.racers = [];
  app.menuStep = 'home';
  app.showHelpModal = false;
  app.showOptionsModal = false;
  app.returnToLobbyAfterDriver = false;
  document.getElementById('speed-lines')?.classList.add('hidden');
  chaseCam.reset();
  loadPreviewTrack(app.selectedTrackId, true);
  audio.startMenuMusic?.();
  refreshTitleUI();
}

function refreshTitleUI() {
  ui.renderTitle({
    profile: app.profile,
    selectedTrackId: app.selectedTrackId,
    speedClass: app.speedClass,
    smartSteer: app.smartSteer,
    muted: audio.isMuted(),
    musicEnabled: audio.isMusicEnabled(),
    autoAccel: input.getAutoAccel(),
    isTouchDevice: input.isTouchDevice,
    records: app.records,
    menuStep: app.menuStep,
    pendingMode: app.pendingMode,
    showHelpModal: app.showHelpModal,
    showOptionsModal: app.showOptionsModal,
    showPostcardsModal: app.showPostcardsModal,
    postcards: app.postcards,
    rosterId: app.profile.rosterId,
    showcaseLine: app.showcaseLine,
  });
  updateWakeLock();
}

function openLobbyScreen() {
  viewport.wantSideways(false);
  app.screen = 'lobby';
  document.getElementById('speed-lines')?.classList.add('hidden');
  audio.updateEngine(null, false);
  if (!app.activeTrack || app.racers.length > 0) {
    app.racers = [];
    chaseCam.reset();
    loadPreviewTrack(app.selectedTrackId, false);
  } else if (app.showcaseGroup) {
    scene.remove(app.showcaseGroup);
    disposeTree(app.showcaseGroup, false);
    app.showcaseGroup = null;
    app.showcaseKart = null;
  }
  audio.startMenuMusic?.();
  refreshLobbyUI();
}

function refreshLobbyUI() {
  ui.renderLobby({
    role: net.getRole(),
    roomCode: net.getRoomCode(),
    players: net.getPlayers(),
    trackId: app.selectedTrackId,
    speedClass: app.speedClass,
    mode: app.mode,
    statusText: app.lobbyStatus,
    statusError: app.lobbyError,
    prefillCode: app.prefillCode,
    localId: net.getLocalPlayerId(),
    profile: app.profile,
  });
}

/** See-through copy of the player's kart for the Time Trial ghost. */
function buildGhostKart() {
  const kv = createKartVisual(app.profile, false);
  const ghostMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });
  kv.root.traverse((o) => {
    if (o.isMesh) o.material = ghostMat;
  });
  return kv.root;
}

const COUNTDOWN = 3.2;
const SHOW_TIME = 6.4;
const inShow = () => app.screen === 'intro' && app.countdownTimer > COUNTDOWN;

function skipShow() {
  if (!inShow() || net.isOnline() || app.paused) return;
  app.countdownTimer = COUNTDOWN;
  endShow();
}

function endShow() {
  app.showIntroduced = true;
  ui.hideShow();
  app.bannerSub = input.getAutoAccel() ? 'Hold DRIFT on "2" for Rocket Start!' : 'Hold GAS on "2" for Rocket Start!';
}

function launchRaceWithRoster(trackId, roster, localId) {
  viewport.wantSideways(true);
  clearSceneEntities();
  resetFinishOrder();
  input.setRaceInputActive?.(true);
  const track = buildTrack(trackId);
  app.activeTrack = track;
  scene.add(track.group);
  scene.fog = new THREE.Fog(track.def.fogColor, track.def.fogNear, track.def.fogFar);
  track.fog = scene.fog;
  scene.background = new THREE.Color(track.def.fogColor);
  applyTrackEnvironment(track.def);
  if (track.setStartLights) track.setStartLights(0, false);

  const isSolo = app.mode === 'timetrial' || app.mode === 'practice';
  app.itemManager = isSolo ? null : createItemManager(track, scene);
  app.localRacerId = localId;
  app.racers = [];
  app.paused = false;
  app.localLitLantern = false;
  app.ghostSamples = [];
  app.ghostReplay = null;
  if (app.mode === 'timetrial') {
    const assistTag = app.smartSteer || input.getAutoAccel() ? 'assisted' : 'manual';
    try {
      const raw = localStorage.getItem(`wlc_ghost_${LAYOUT_VERSION}_${trackId}_${app.speedClass}_${assistTag}`);
      if (raw) app.ghostReplay = JSON.parse(raw);
    } catch (_) {}
    if (Array.isArray(app.ghostReplay) && app.ghostReplay.length > 4) {
      app.ghostMesh = buildGhostKart();
      scene.add(app.ghostMesh);
    }
  }

  roster.forEach((profile, idx) => {
    const isLocal = profile.id === localId;
    const isRemote = profile.isHuman && !isLocal;
    const r = createRacerState(profile, idx, profile.isHuman, isRemote);
    r.speedClass = app.speedClass;
    if (app.mode === 'timetrial' && isLocal) {
      r.item = 'triple_cocoa';
      r.itemCharges = 3;
    }
    if (isLocal) {
      r.smartSteer = app.smartSteer;
    }
    if (!profile.isHuman) {
      initAIProfile(r, idx);
      if (profile.aiStyle) r.ai.style = profile.aiStyle;
      if (typeof profile.aiBaseSkill === 'number') r.ai.baseSkill = profile.aiBaseSkill;
      if (typeof profile.aiPaceOffset === 'number') r.ai.paceOffset = profile.aiPaceOffset;
    }
    updateWorldPose(r, track);
    app.racers.push(r);

    const kv = createKartVisual(profile, !isLocal);
    kv.root.position.copy(r.worldPos);
    kv.root.quaternion.copy(r.worldQuat);
    scene.add(kv.root);
    app.kartVisuals.set(r.id, kv);
  });

  // The first time out on a map gets the full show. Online everyone sits through it together,
  // so all the countdowns stay in step.
  const showtime = !isSolo && (net.isOnline() || app.shownTrack !== `${app.mode}_${trackId}`);
  app.shownTrack = `${app.mode}_${trackId}`;
  app.screen = 'intro';
  app.countdownTimer = COUNTDOWN + (showtime ? SHOW_TIME : 0);
  app.showIntroduced = !showtime;
  app.showSpoke = false;
  app.lastCountdownInt = 4;
  app.raceTime = 0;
  app.bannerText = showtime ? '' : '3';
  app.bannerSub = input.getAutoAccel()
    ? 'Hold DRIFT on "2" for Rocket Start!'
    : 'Hold GAS on "2" for Rocket Start!';
  app.bannerTimer = 0;
  app.toastText = '';
  app.toastTimer = 0;
  app.itemUsePulse = 0;
  app.itemFlashType = null;
  app.finishTransitionTimer = 0;
  app.onlineGraceTimer = 0;
  app.onlineResultsSent = false;
  app.warningBeepCooldown = 0;
  app.lastLocalRank = 0;
  banter.reset();
  warmGags();
  app.racers.forEach((r) => portrait(r)); // the speech bubbles need these the moment someone talks

  chaseCam.reset();
  if (audio.setTrackTheme) audio.setTrackTheme(track.id);
  if (audio.setMusicState) audio.setMusicState({ finalLap: false, starActive: false });
  audio.startMusic();

  ui.renderRaceHUD({
    trackName: track.name,
    totalLaps: track.laps,
    speedClass: app.speedClass,
    smartSteer: app.smartSteer,
    muted: audio.isMuted(),
    musicEnabled: audio.isMusicEnabled(),
    autoAccel: input.getAutoAccel(),
    showTouchControls: needsTouchControls(),
    netRole: net.getRole(),
    input,
  });
  if (showtime) {
    ui.renderShow({
      name: track.name,
      line: track.def.subtitle,
      tag: app.mode === 'gp' ? `Race ${app.gpRaceIndex + 1} of ${TRACK_DEFINITIONS.length} • ${app.speedClass}` : `${track.laps} laps • ${app.speedClass}`,
      canSkip: !net.isOnline(),
      onSkip: skipShow,
    });
    audio.playShowIntro();
  }
  updateWakeLock();
  camera.position.copy(app.racers[0].worldPos).y += 4;
  const tidy = drawEverythingOnce(renderer, scene, camera);
  keepNewShaders();
  tidy();
}

function showResultsScreen(overrideSorted = null) {
  app.screen = 'results';
  audio.updateEngine(null, false);
  if (audio.setMusicState) audio.setMusicState({ finalLap: false, starActive: false });
  document.getElementById('speed-lines')?.classList.add('hidden');

  const sorted = Array.isArray(overrideSorted) && overrideSorted.length > 0
    ? overrideSorted
    : updateRaceStandings(app.racers);
  app.lastFinishOrder = sorted;

  // Dedupe cup points by cupId + raceIndex so retries/messages never double-award!
  const cupAwardKey = `${app.gpCupId}_${app.gpRaceIndex}`;
  if (!overrideSorted && app.mode === 'gp' && !app.awardedCupRaces.has(cupAwardKey)) {
    app.awardedCupRaces.add(cupAwardKey);
    sorted.forEach((r, idx) => {
      const pos = idx + 1;
      const pts = GP_POINTS[idx] || 1;
      app.gpPoints[r.id] = (app.gpPoints[r.id] || 0) + pts;
      const st = app.gpStats[r.id] || { points: 0, wins: 0, seconds: 0, thirds: 0, lastPos: 99 };
      st.points += pts;
      if (pos === 1) st.wins += 1;
      if (pos === 2) st.seconds += 1;
      if (pos === 3) st.thirds += 1;
      st.lastPos = pos;
      app.gpStats[r.id] = st;
    });
  }

  // Host publishes ONE authoritative results object to all guests!
  if (net.isHost() && !app.onlineResultsSent) {
    app.onlineResultsSent = true;
    net.broadcastRaceResults({
      gpPoints: app.gpPoints,
      gpStats: app.gpStats,
      results: sorted.map((r) => ({
        id: r.id,
        cast: r.cast,
        name: r.name,
        color: r.color,
        rank: r.rank,
        finished: Boolean(r.finished),
        classified: Boolean(r.classified),
        finishTime: r.finishTime ?? null,
        lastSector: r.lastSector || 0,
        bestLap: r.bestLap ?? null,
      })),
    });
  }

  // Persist records by course + class + mode + layoutVersion (never in Practice!)
  const trackId = app.activeTrack?.id || app.selectedTrackId;
  const recKey = `${trackId}_${app.speedClass}`;
  const modeRecKey = `${trackId}_${app.speedClass}_${app.mode}_${LAYOUT_VERSION}`;
  const prevRec = app.records[modeRecKey] || app.records[recKey] || {};
  const localRacer = sorted.find((r) => r.id === app.localRacerId);
  const assistsUsed = Boolean(app.smartSteer || input.getAutoAccel());
  let newRecord = false;
  let newBestLap = false;
  if (localRacer && app.mode !== 'practice') {
    const nextRec = { ...prevRec, assistsUsed };
    if (localRacer.finished && localRacer.finishTime > 0 && (!prevRec.bestTime || localRacer.finishTime < prevRec.bestTime)) {
      nextRec.bestTime = localRacer.finishTime;
      nextRec.bestTimeDriver = localRacer.name;
      newRecord = true;
      if (app.mode === 'timetrial' && app.ghostSamples.length > 5) {
        const assistTag = assistsUsed ? 'assisted' : 'manual';
        try {
          localStorage.setItem(`wlc_ghost_${LAYOUT_VERSION}_${trackId}_${app.speedClass}_${assistTag}`, JSON.stringify(app.ghostSamples));
        } catch (_) {}
      }
    }
    if (localRacer.bestLap > 0 && (!prevRec.bestLap || localRacer.bestLap < prevRec.bestLap)) {
      nextRec.bestLap = localRacer.bestLap;
      nextRec.bestLapDriver = localRacer.name;
      newBestLap = true;
    }
    if (newRecord || newBestLap) {
      app.records[modeRecKey] = nextRec;
      app.records[recKey] = nextRec;
      saveRecords(app.records);
    }

    // Unlock Postcard Album milestones (course completion, Lantern Run foil, clean lap scarf!)
    const pid = app.profile.rosterId || 'default';
    const cardSet = app.postcards[pid] || {};
    cardSet[trackId] = {
      ...(cardSet[trackId] || {}),
      completed: true,
      lanternFoil: Boolean(cardSet[trackId]?.lanternFoil || app.localLitLantern),
    };
    if (localRacer.cleanLap) cardSet.scarfUnlocked = true;
    app.postcards[pid] = cardSet;
    savePostcards(app.postcards);
  }

  // Generate ONE true story from actual telemetry + nearest rival margin
  let storyText = '';
  if (localRacer) {
    const localIdx = sorted.findIndex((r) => r.id === localRacer.id);
    const rival = localIdx > 0 ? sorted[localIdx - 1] : sorted[localIdx + 1];
    if (rival && rival.finished && localRacer.finished && rival.finishTime != null && localRacer.finishTime != null) {
      const diff = Math.abs(localRacer.finishTime - rival.finishTime);
      const fmt = diff < 1 ? `${diff.toFixed(3)} s` : `${diff.toFixed(2)} s`;
      if (diff < 0.2) storyText = `📸 PHOTO FINISH! ${localIdx < sorted.indexOf(rival) ? `You pipped ${rival.name}` : `${rival.name} pipped you`} by ${fmt}!`;
      else storyText = localIdx < sorted.indexOf(rival)
        ? `You beat ${rival.name} by ${fmt}!`
        : `${rival.name} edged ahead by ${fmt}.`;
    } else if (localRacer.bestLap > 0 && Array.isArray(localRacer.lapTimes) && localRacer.lapTimes.length > 0) {
      const bestIdx = localRacer.lapTimes.indexOf(localRacer.bestLap);
      storyText = `Fastest lap: Lap ${bestIdx + 1} (${formatRaceTime(localRacer.bestLap)})`;
    } else if (app.localLitLantern) {
      storyText = 'You lit all three star gates!';
    }
  }

  ui.renderResults({
    trackName: app.activeTrack?.name || 'Circuit',
    speedClass: app.speedClass,
    racers: sorted,
    localId: app.localRacerId,
    isGrandPrix: app.mode === 'gp',
    gpRaceIndex: app.gpRaceIndex,
    gpTotals: app.gpPoints,
    canAdvance: !net.isGuest(),
    isRoomHost: net.isHost(),
    newRecord,
    newBestLap,
    storyText,
  });
}

/** The prize-giving, in seconds: who is announced and when they land on their block. */
const CEREMONY = [
  { at: 0.3, say: 'The West Lothian Cup' },
  { at: 2.0, say: 'In third place...', roll: 0.9 },
  { at: 3.0, land: 3 },
  { at: 5.2, say: 'In second place...', roll: 0.9 },
  { at: 6.2, land: 2 },
  { at: 8.4, say: 'And your champion is...', roll: 1.9 },
  { at: 10.4, land: 1 },
];
const CEREMONY_END = 13.4;

function stepCeremony(dt) {
  const c = app.ceremony;
  if (!c) return;
  const skipped = c.t >= CEREMONY_END;
  c.t += dt;
  while (c.step < CEREMONY.length && c.t >= CEREMONY[c.step].at) {
    const s = CEREMONY[c.step++];
    if (skipped && s.land !== 1) {
      if (s.land) app.activePodium.land(s.land, true);
      continue;
    }
    if (s.say) ui.ceremonySay(s.say);
    if (s.roll) audio.playDrumroll(s.roll);
    if (s.land) {
      const r = c.standings[s.land - 1];
      app.activePodium.land(s.land, skipped);
      if (!r) continue;
      ui.ceremonySay(s.land === 1 ? `${r.name.toUpperCase()}!!!` : `${r.name}!`, `${r.cupPoints} points`, s.land === 1);
      audio.playVoice(castOf(r).voice, 'win');
      const spot = app.activePodium.spot(s.land);
      party.confetti(spot, s.land === 1 ? 150 : 50, 3);
      if (s.land === 1) {
        audio.playFinish(true);
        party.fireworks(new THREE.Vector3(0, 0, -16), 9, { spread: 18, height: 19, power: 15, gap: 0.45 });
      }
    }
  }
  if (c.t >= CEREMONY_END) {
    app.ceremony = null;
    ui.renderPodium(c.standings, app.localRacerId, net.getRole());
  }
}

function showPodiumCelebration(overrideStandings = null) {
  clearSceneEntities();
  app.screen = 'podium';
  audio.updateEngine(null, false);
  audio.stopMusic();
  const prizes = awards.give(app.racers.map((r) => r.id));

  const standings = Array.isArray(overrideStandings) && overrideStandings.length > 0
    ? overrideStandings
    : sortCupStandings(
        app.racers.map((r) => r.id),
        app.gpStats
      ).map((id) => {
        const r = app.racers.find((x) => x.id === id);
        return {
          id: r.id,
          cast: r.cast,
          name: r.name,
          color: r.color,
          hat: r.hat,
          scarf: r.scarf,
          skin: r.skin,
          num: r.num,
          isHuman: r.isHuman,
          cupPoints: app.gpPoints[r.id] || 0,
          award: prizes[r.id],
        };
      });

  // Unlock Podium Portrait postcard when local driver wins the Cup!
  if (standings[0]?.id === app.localRacerId && app.mode === 'gp') {
    const pid = app.profile.rosterId || 'default';
    app.postcards[pid] = { ...(app.postcards[pid] || {}), cupWinner: true };
    savePostcards(app.postcards);
  }

  if (net.isHost() && !overrideStandings) {
    net.broadcastShowPodium(standings);
  }

  const podium = buildPodiumScene(standings, createKartVisual);
  app.activePodium = podium;
  scene.add(podium.group);
  scene.fog = new THREE.Fog(0x0b142c, 40, 220);
  scene.background = new THREE.Color(0x0b142c);
  applyTrackEnvironment(TRACK_DEFINITIONS[2]);

  app.ceremony = { t: 0, step: 0, standings };
  ui.renderCeremony(() => {
    if (app.ceremony && app.ceremony.t > 0.6) app.ceremony.t = CEREMONY_END;
  });
}

// ---------------------------------------------------------------------------
// Gameplay Event Audio, VFX & Action Toast Feedback
// ---------------------------------------------------------------------------
function handleGameplayEvents(events) {
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    const isLocal = ev.racer?.id === app.localRacerId;
    if (app.mode === 'gp' && !net.isGuest()) awards.event(ev);

    if (ev.type === 'coin_drop' && app.itemManager?.spawnDroppedCoins && ev.racer && ev.count > 0) {
      app.itemManager.spawnDroppedCoins(ev.racer, ev.count);
    } else if (ev.type === 'hop' && isLocal) {
      audio.playHop();
    } else if (ev.type === 'drift_tier' && isLocal) {
      audio.playDriftTier(ev.tier);
      input.vibrate?.(10);
    } else if (ev.type === 'mini_turbo' && isLocal) {
      audio.playBoost(ev.tier);
      if (ev.tier === 3) showToast('⚡ ULTRA MINI-TURBO!', 1.35);
      else if (ev.tier === 2) showToast('🔥 SUPER MINI-TURBO!', 1.15);
    } else if (ev.type === 'boost_pad' && isLocal) {
      audio.playBoost(2);
    } else if (ev.type === 'ramp_launch' && isLocal) {
      audio.playHop();
    } else if (ev.type === 'trick' && isLocal) {
      if (audio.playTrick) audio.playTrick();
      showToast('✨ STUNT TRICK!', 1.1);
    } else if (ev.type === 'trick_land' && isLocal) {
      audio.playBoost(2);
      showToast('🚀 TRICK BOOST!', 1.15);
    } else if (ev.type === 'mushroom_bounce' && isLocal) {
      if (audio.playMushroomBounce) audio.playMushroomBounce();
      input.vibrate?.(18);
      chaseCam.addShake(0.18);
      showToast(ev.isGreen ? '🍄 SUPER MUSHROOM BOUNCE!' : '🍄 MUSHROOM BOUNCE!', 1.0);
    } else if (ev.type === 'abyss_fall' && isLocal) {
      if (audio.playAbyssFall) audio.playAbyssFall();
      input.vibrate?.(32);
      chaseCam.addShake(0.45);
      showToast('😱 FELL OFF THE EDGE!', 1.15);
    } else if (ev.type === 'lakitu_rescue' && isLocal) {
      if (audio.playLakituRescue) audio.playLakituRescue();
      showToast('🛷 ELF RESCUE!', 1.0);
    } else if (ev.type === 'boost_ring' && isLocal) {
      if (audio.playBoostRing) audio.playBoostRing();
      chaseCam.addShake(0.16);
      showToast('✨ STAR RING BOOST!', 1.05);
    } else if (ev.type === 'lantern_gate' && isLocal) {
      audio.playLanternNote?.(ev.step);
      showToast(`⭐ STAR GATE ${ev.step}/3`, 0.9);
    } else if (ev.type === 'lantern_complete') {
      if (isLocal) {
        app.localLitLantern = true;
        audio.playLanternNote?.(3);
        chaseCam.addShake(0.18);
        showToast('🌟 ALL 3 STARS! +BOOST', 1.4);
      }
      if (ev.addedLayer && !isLocal) {
        showToast(`${ev.racer?.name || 'Racer'} lit all 3 stars!`, 1.4);
      }
    } else if (ev.type === 'cannon_launch' && isLocal) {
      if (audio.playBoostRing) audio.playBoostRing();
      audio.playBoost(3);
      chaseCam.addShake(0.28);
      showToast(app.activeTrack?.cannons?.find((c) => Math.abs(c.t - ev.racer.t) < 0.03)?.shout || '🚀 LIFT OFF!', 1.55);
    } else if (ev.type === 'cannon_land' && isLocal) {
      audio.playBoost(2);
      chaseCam.addShake(0.22);
    } else if (ev.type === 'slipstream' && isLocal) {
      if (audio.playSlipstream) audio.playSlipstream();
      showToast('💨 SLIPSTREAM BOOST!', 1.3);
    } else if (ev.type === 'rocket_start' && isLocal) {
      if (audio.playRocketStart) audio.playRocketStart(ev.quality);
      showToast(ev.quality === 'perfect' ? '🚀 PERFECT ROCKET START!' : '🔥 ROCKET START!', 1.6);
    } else if (ev.type === 'rocket_stall' && isLocal) {
      if (audio.playRocketStart) audio.playRocketStart('stall');
      chaseCam.addShake(0.45);
      showToast('💨 ENGINE STALL!', 1.3);
    } else if (ev.type === 'coin' && isLocal) {
      if (audio.playCoin) audio.playCoin(ev.coins);
    } else if (ev.type === 'shield_block' && isLocal) {
      if (audio.playShieldBlock) audio.playShieldBlock();
      chaseCam.addShake(0.25);
      showToast('🛡️ SHIELD BLOCKED!', 1.35);
    } else if (ev.type === 'wall_bounce' && isLocal) {
      audio.playWallBump();
      chaseCam.addShake(0.26);
    } else if (ev.type === 'kart_bump') {
      if (ev.a?.id === app.localRacerId || ev.b?.id === app.localRacerId) {
        audio.playWallBump();
        chaseCam.addShake(0.20);
      }
    } else if (ev.type === 'hit') {
      if (isLocal) {
        audio.playHit();
        input.vibrate?.(32);
        chaseCam.addShake(0.75);
      }
    } else if (ev.type === 'blueshell_impact') {
      if (audio.playBlueShellImpact) audio.playBlueShellImpact();
      chaseCam.addShake(0.75);
      showToast('🔔 LAST ORDERS!', 1.45);
    } else if (ev.type === 'item_pickup' && isLocal) {
      if (audio.playItemPickup) audio.playItemPickup();
      input.vibrate?.(14);
      chaseCam.addShake(ev.isDouble ? 0.20 : 0.13);
      if (ev.isDouble) showToast('✨ +2 COINS & GOLD BOW!', 1.05);
    } else if (ev.type === 'roulette_tick' && isLocal) {
      audio.playRouletteTick(ev.progress);
    } else if (ev.type === 'item_award' && isLocal) {
      audio.playItemAward();
    } else if (ev.type === 'item_use') {
      const popPalette = {
        cocoa: 0xfb923c,
        triple_cocoa: 0xf59e0b,
        snowball: 0x38bdf8,
        bauble: 0xef4444,
        star: 0xfacc15,
        blueshell: 0x2563eb,
        sleigh: 0xdc2626,
        blizzard: 0xa5b4fc,
        sprout: 0x84cc16,
      };
      const kv = app.kartVisuals.get(ev.racer?.id);
      if (kv?.triggerItemPop) kv.triggerItemPop(popPalette[ev.item] || 0xfacc15);
      banter.fired(ev.racer, app.racers.find((r) => r.id === app.localRacerId));

      if (isLocal) {
        app.itemUsePulse += 1;
        app.itemFlashType = ev.item;
      }

      if (ev.item === 'blizzard') {
        audio.playBlizzard();
        chaseCam.addShake(isLocal ? 0.25 : 0.6);
        ui.flashBlizzard();
        showToast(isLocal ? '🌨️ BLIZZARD! EVERYONE SHRINKS!' : `🌨️ ${ev.racer?.name || 'A rival'} SENT A BLIZZARD!`, 1.8);
      } else if (ev.item === 'sleigh') {
        if (isLocal) {
          audio.playSleigh();
          chaseCam.addShake(0.24);
          showToast("🛷 SANTA'S SLEIGH!", 1.6);
        }
      } else if (ev.item === 'blueshell') {
        if (audio.playBlueShellLaunch) audio.playBlueShellLaunch();
        if (isLocal) chaseCam.addShake(0.24);
        showToast('🔔 LAST ORDERS BELL RUNG!', 1.6);
      } else if (isLocal) {
        if (ev.item === 'cocoa' || ev.item === 'triple_cocoa') {
          if (audio.playCocoaBoost) audio.playCocoaBoost();
          else audio.playBoost(2);
          chaseCam.addShake(0.20);
        } else if (ev.item === 'snowball') {
          audio.playSnowballThrow();
          chaseCam.addShake(0.11);
        } else if (ev.item === 'bauble') {
          audio.playBaubleDrop();
        } else if (ev.item === 'sprout') {
          audio.playBoost(3);
          audio.playParp();
          chaseCam.addShake(0.3);
          showToast('🥬 PAAARP! SPROUT POWER!', 1.6);
        } else if (ev.item === 'star') {
          audio.playStarActivate();
          chaseCam.addShake(0.24);
          showToast('⭐ CHRISTMAS STAR POWER!', 1.5);
        }
      }
    } else if (ev.type === 'lap' && isLocal) {
      audio.playLap(ev.finalLap);
      if (ev.finalLap) {
        ui.slam('final');
        chaseCam.addShake(0.3);
        const s = sampleTrack(app.activeTrack, wrapT(ev.racer.t + 60 / app.activeTrack.totalLength));
        party.fireworks(s.pos, 5, { gap: 0.18 });
      }
      app.bannerText = ev.finalLap ? 'FINAL LAP!' : `LAP ${ev.lap}!`;
      const lapStr = ev.lapTime > 0 ? `Lap Time ${formatRaceTime(ev.lapTime)}` : '';
      app.bannerSub = ev.finalLap
        ? `${lapStr ? `${lapStr} • ` : ''}Push for the finish!`
        : lapStr;
      app.bannerTimer = 2.0;
    } else if (ev.type === 'finish' && isLocal) {
      const rank = ev.racer.rank || 1;
      audio.playFinish(rank <= 3);
      ui.slam('finish');
      chaseCam.addShake(0.4);
      input.vibrate?.(60);
      party.confetti(ev.racer.worldPos, rank <= 3 ? 150 : 70, 6);
      if (rank <= 3) party.fireworks(ev.racer.worldPos, 7 - rank, { gap: 0.4 });
      app.bannerText = `${formatOrdinal(rank).toUpperCase()} PLACE!`;
      app.bannerSub = `${['🏆 ', '🥈 ', '🥉 '][rank - 1] || ''}Finish Time: ${formatRaceTime(ev.racer.finishTime || app.raceTime)}`;
      app.bannerTimer = 4.5;
      if (!net.isOnline()) {
        app.finishTransitionTimer = 4.2;
      }
    }
    // Online Family Room: first human finish starts visible 30s grace period on host!
    if (ev.type === 'finish' && net.isHost() && ev.racer?.isHuman && app.onlineGraceTimer <= 0) {
      app.onlineGraceTimer = 30.0;
      showToast(`${ev.racer.name} finished! 30s left for family!`, 2.5);
    }
  }
}

// ---------------------------------------------------------------------------
// PeerJS Host Snapshot Application (Guest Interpolation)
// ---------------------------------------------------------------------------
function applyHostSnapshot(snapshot) {
  if (!snapshot?.racers) return;
  if (typeof snapshot.lanternLayersLit === 'number' && app.activeTrack?.setLanternVisuals) {
    app.activeTrack.lanternLayersLit = snapshot.lanternLayersLit;
    app.activeTrack.setLanternVisuals(snapshot.lanternLayersLit);
  }
  if (typeof snapshot.graceRemaining === 'number' && snapshot.graceRemaining > 0 && app.bannerTimer <= 0) {
    app.bannerSub = `Race ending in ${Math.ceil(snapshot.graceRemaining)}s`;
  }
  if (snapshot.items && app.itemManager) {
    app.itemManager.applyNetState(snapshot.items);
  }

  snapshot.racers.forEach((nr) => {
    const r = app.racers.find((x) => x.id === nr.id);
    if (!r) return;

    if (r.id === app.localRacerId) {
      const prevRoulette = r.rouletteTimer || 0;
      const nextRoulette = nr.rouletteTimer || 0;
      if (prevRoulette <= 0 && nextRoulette > 0) {
        audio.playItemPickup?.();
      } else if (prevRoulette > 0 && nextRoulette <= 0) {
        audio.playItemAward?.();
      }
      r.item = nr.item;
      r.itemCharges = nr.itemCharges || 0;
      r.trailedItem = nr.trailedItem || null;
      r.incomingWarning = nr.incomingWarning || null;
      r.coins = nr.coins ?? r.coins;
      r.rouletteTimer = nextRoulette;
      r.rouletteDisplay = nr.rouletteDisplay;
      r.rank = nr.rank;
      if (nr.spinTimer > r.spinTimer + 0.15) {
        r.spinTimer = nr.spinTimer;
        r.spinCause = nr.spinCause;
        r.spinBy = nr.spinBy;
        r.invulnTimer = nr.invulnTimer;
        audio.playHit();
        chaseCam.addShake(0.7);
      }
      if (nr.starTimer > r.starTimer + 0.25) {
        r.starTimer = nr.starTimer;
      }
      if ((nr.sleighTimer || 0) > (r.sleighTimer || 0) + 0.4 && nr.sleighTimer > 3) {
        startSleighRide(r);
        r.sleighTimer = nr.sleighTimer;
        audio.playSleigh();
        showToast("🛷 SANTA'S SLEIGH!", 1.6);
      }
      if ((nr.shrinkTimer || 0) > (r.shrinkTimer || 0) + 0.4) {
        r.shrinkTimer = nr.shrinkTimer;
        audio.playBlizzard();
        ui.flashBlizzard();
        showToast('🌨️ BLIZZARD!', 1.6);
      }
    } else {
      r._netTarget = nr;
      r.item = nr.item;
      r.itemCharges = nr.itemCharges || 0;
      r.trailedItem = nr.trailedItem || null;
      r.coins = nr.coins || 0;
      r.rank = nr.rank;
      r.lap = nr.lap;
      r.checkpoint = nr.checkpoint;
      r.totalProgress = nr.totalProgress;
      r.finished = nr.finished === 1;
      r.finishTime = nr.finishTime;
      r.drifting = nr.drifting === 1;
      r.driftDir = nr.driftDir;
      r.driftTier = nr.driftTier;
      r.boostTimer = nr.boostTimer;
      r.boostTier = nr.boostTier;
      r.starTimer = nr.starTimer;
      r.spinTimer = nr.spinTimer;
      r.spinCause = nr.spinCause;
      r.spinBy = nr.spinBy;
      r.invulnTimer = nr.invulnTimer;
      r.sleighTimer = nr.sleighTimer || 0;
      r.shrinkTimer = nr.shrinkTimer || 0;
      r.trickActive = nr.trickActive === 1;
      r.trickType = nr.trickType || 0;
      r.trickProgress = nr.trickProgress || 0;
      r.drafting = nr.drafting === 1;
      r.smartSteer = nr.smartSteer === 1;
      r.falling = nr.falling === 1;
      r.respawnTimer = nr.respawnTimer || 0;
      r.onWater = nr.onWater === 1;
      r.steerInput = nr.steer;
      r.speed = nr.speed;
    }
  });
}

function interpolateRemoteRacer(racer, target, dt) {
  let dT = target.t - racer.t;
  if (dT > 0.5) dT -= 1;
  if (dT < -0.5) dT += 1;
  const k = Math.min(1, dt * 14);
  racer.t = wrapT(racer.t + dT * k);
  racer.lat += (target.lat - racer.lat) * k;
  racer.heading += (target.heading - racer.heading) * k;
  racer.airY += ((target.airY ?? target.hopY ?? 0) - racer.airY) * k;
  racer.hopY = racer.airY;
}

// ---------------------------------------------------------------------------
// Main Game Loop (clamped dt)
// ---------------------------------------------------------------------------
let lastFrameTime = performance.now();
let elapsed = 0;
let smoothFps = 60;

function tick(now) {
  requestAnimationFrame(tick);

  const rawDt = Math.max(0.001, (now - lastFrameTime) / 1000);
  const dt = Math.min(0.05, rawDt);
  smoothFps = smoothFps * 0.92 + Math.min(120, 1 / rawDt) * 0.08;
  lastFrameTime = now;
  elapsed += dt;
  keepNewShaders();
  if (!app.paused || net.isOnline()) party.update(dt, (at) => audio.playFirework(Math.max(0.25, 1 - at.distanceTo(camera.position) / 160)));

  // Title Screen: Live 3D Hero Kart Showcase + Winter Track!
  if (app.screen === 'title') {
    input.setRaceInputActive?.(false);
    if (app.activeTrack) {
      app.activeTrack.update(dt, elapsed, app.showcasePos, 0, 0);
    }
    if (app.showcaseKart) {
      app.showcaseKart.root.rotation.y = 2.6 + elapsed * 0.65;
      app.showcaseKart.updateVisual(
        {
          speed: 0,
          steerInput: Math.sin(elapsed * 1.4) * 0.35,
          smartSteer: app.smartSteer,
          hopY: 0,
          airY: 0,
        },
        dt,
        elapsed
      );
      if (app.menuStep === 'setup' && app.activeTrack) {
        chaseCam.updateTitlePreview(app.activeTrack, elapsed);
      } else if (chaseCam.updateShowcaseCamera && viewport.width() > 900) {
        // Offset framing slightly left so the hero kart shines cleanly on the right with full headroom!
        const offsetTarget = app.showcasePos.clone().add(new THREE.Vector3(-2.2, 0, 0));
        chaseCam.updateShowcaseCamera(offsetTarget, elapsed, 'desktop');
      } else if (chaseCam.updateShowcaseCamera && viewport.height() > viewport.width()) {
        // Portrait phone bottom-sheet layout: frame spinning 3D kart cleanly above the menu!
        chaseCam.updateShowcaseCamera(app.showcasePos, elapsed, 'mobile-top');
      } else if (app.activeTrack) {
        chaseCam.updateTitlePreview(app.activeTrack, elapsed);
      }
    } else if (app.activeTrack) {
      chaseCam.updateTitlePreview(app.activeTrack, elapsed);
    }
    renderer.render(scene, camera);
    return;
  }

  // Lobby: Scenic winter flyover
  if (app.screen === 'lobby') {
    input.setRaceInputActive?.(false);
    if (app.activeTrack) {
      app.activeTrack.update(dt, elapsed, camera.position, 0, 0);
      chaseCam.updateTitlePreview(app.activeTrack, elapsed);
    }
    renderer.render(scene, camera);
    return;
  }

  // Podium Celebration
  if (app.screen === 'podium') {
    input.setRaceInputActive?.(false);
    if (app.activePodium) {
      stepCeremony(dt);
      app.activePodium.update(dt, elapsed);
      chaseCam.updatePodiumOrbit(elapsed, dt, app.ceremony ? app.activePodium.focus : null);
    }
    renderer.render(scene, camera);
    return;
  }

  // Results Screen
  if (app.screen === 'results') {
    input.setRaceInputActive?.(false);
    if (app.activeTrack) {
      app.activeTrack.update(dt, elapsed, camera.position, app.raceTime, 0);
    }
    renderer.render(scene, camera);
    return;
  }

  // Intro Countdown & Active Race
  const localRacer = app.racers.find((r) => r.id === app.localRacerId) || app.racers[0];
  const frameInput = input.poll(Boolean(localRacer?.airborne), true);
  frameInput.autoAccel = input.getAutoAccel();

  if (frameInput.pauseJustPressed) {
    app.paused = !app.paused;
    if (app.paused) audio.updateEngine(null, false);
  }

  // Online the menu opens over a live race, so one player can't freeze everyone else
  if ((!app.paused || net.isOnline()) && app.activeTrack) {
    const isAuthoritative = !net.isGuest();
    const raceActive = app.screen === 'race';
    const allEvents = [];
    const speedMultBase = SPEED_CLASSES[app.speedClass] || 1.0;

    if (app.toastTimer > 0) {
      app.toastTimer -= dt;
      if (app.toastTimer <= 0) app.toastText = '';
    }

    if (app.screen === 'intro') {
      app.countdownTimer -= dt;
      const showing = inShow();
      if (!showing && !app.showIntroduced) endShow();
      if (showing && frameInput.itemJustPressed) skipShow();
      if (showing && app.countdownTimer < COUNTDOWN + SHOW_TIME * 0.44) ui.showGrid();
      if (showing && localRacer && !app.showSpoke && app.countdownTimer < COUNTDOWN + 1.4) {
        app.showSpoke = true;
        banter.speak(localRacer, 'pick', { force: true });
      }
      const countInt = Math.ceil(app.countdownTimer);
      if (countInt !== app.lastCountdownInt && countInt <= 3 && countInt >= 1) {
        app.lastCountdownInt = countInt;
        app.bannerText = String(countInt);
        app.bannerSub =
          countInt <= 2
            ? input.getAutoAccel()
              ? 'Hold DRIFT now for Rocket Start!'
              : 'Hold GAS now for Rocket Start!'
            : 'Get Ready!';
        audio.playCountdown(countInt);
        if (app.activeTrack.setStartLights) {
          // 3 -> 1st red, 2 -> 2 reds, 1 -> 3 reds!
          app.activeTrack.setStartLights(4 - countInt, false);
        }
      }

      // Rocket Start countdown revving for local player!
      if (localRacer && !inShow()) {
        stepCountdownRev(localRacer, frameInput, app.countdownTimer, dt, allEvents);
        if (audio.updateCountdownRev) audio.updateCountdownRev(localRacer.rocketRev || 0);
      }

      if (app.countdownTimer <= 0) {
        app.screen = 'race';
        app.bannerText = 'GO!';
        app.bannerSub = '';
        app.bannerTimer = 1.05;
        audio.playCountdown(0);
        banter.speak(localRacer, 'go');
        if (isAuthoritative) {
          app.racers.forEach((r) => {
            if (!r.isHuman) applyAIRocketStart(r, app.speedClass);
          });
        }
        if (app.activeTrack.setStartLights) {
          app.activeTrack.setStartLights(3, true);
        }
        if (localRacer) {
          resolveRocketStart(localRacer, allEvents);
          if (audio.updateCountdownRev) audio.updateCountdownRev(0);
          // Prevent held countdown rev Drift button from triggering an unintended hop on green!
          if (frameInput.drift) {
            frameInput.driftJustPressed = false;
            frameInput.trickJustPressed = false;
            input.consumeDriftEdge?.();
          }
        }
      }
    }

    if (raceActive) {
      app.raceTime += dt;
      if (app.mode === 'timetrial' && localRacer && !localRacer.finished) {
        // Record compact 5Hz local ghost frames
        if (app.ghostSamples.length === 0 || app.raceTime - app.ghostSamples[app.ghostSamples.length - 1][0] >= 0.2) {
          app.ghostSamples.push([+app.raceTime.toFixed(2), +localRacer.t.toFixed(4), +localRacer.lat.toFixed(2), +(localRacer.airY || 0).toFixed(2)]);
        }
        // Replay saved ghost, hiding when overlapping player!
        if (app.ghostMesh && Array.isArray(app.ghostReplay) && app.ghostReplay.length > 2) {
          const frames = app.ghostReplay;
          let g = 0;
          while (g < frames.length - 2 && frames[g + 1][0] <= app.raceTime) g++;
          const f0 = frames[g];
          const f1 = frames[g + 1];
          const u = THREE.MathUtils.clamp((app.raceTime - f0[0]) / Math.max(0.01, f1[0] - f0[0]), 0, 1);
          let stepT = f1[1] - f0[1];
          if (stepT < -0.5) stepT += 1;
          if (stepT > 0.5) stepT -= 1;
          const gs = sampleTrack(app.activeTrack, wrapT(f0[1] + stepT * u));
          app.ghostMesh.position
            .copy(gs.pos)
            .addScaledVector(gs.right, f0[2] + (f1[2] - f0[2]) * u)
            .addScaledVector(gs.up, f0[3] + (f1[3] - f0[3]) * u);
          _ghostBasis.makeBasis(gs.right, gs.up, gs.tangent.clone().negate());
          app.ghostMesh.quaternion.setFromRotationMatrix(_ghostBasis);
          app.ghostMesh.visible = app.ghostMesh.position.distanceTo(localRacer.worldPos) > 4.5;
        }
      }
      // Contextual one-lesson-at-a-time prompts (dismissed on success!)
      if (localRacer && !localRacer.finished) {
        if (!app.lessons.drift && localRacer.drifting) {
          app.lessons.drift = true;
          saveLessons(app.lessons);
        } else if (!app.lessons.release && localRacer.boostTier >= 1 && localRacer.boostTimer > 0 && app.lessons.drift) {
          app.lessons.release = true;
          saveLessons(app.lessons);
        }
        if (!app.lessons.drift && app.raceTime > 2.2 && app.raceTime < 6.5 && !app.toastText) {
          showToast(input.isTouchDevice ? 'Tip: Hold DRIFT and turn!' : 'Tip: Hold DRIFT (Shift) and turn!', 1.2);
        } else if (app.lessons.drift && !app.lessons.release && localRacer.driftTier >= 1 && !app.toastText) {
          showToast('Tip: Release DRIFT for speed!', 0.9);
        }
      }
      if (app.bannerTimer > 0) {
        app.bannerTimer -= dt;
        if (app.bannerTimer <= 0) {
          app.bannerText = '';
          app.bannerSub = '';
        }
      }
    }

    // Local item trigger (Space/E/F/ITEM are dedicated exclusively to items — never dropped during jumps!)
    let localUsedItem = false;
    let localStopRoulette = false;
    if (raceActive && frameInput.itemJustPressed && localRacer && !localRacer.finished) {
      if (localRacer.rouletteTimer > 0 && localRacer.rouletteTimer < 1.45) {
        if (isAuthoritative && app.itemManager?.stopRouletteEarly) {
          app.itemManager.stopRouletteEarly(localRacer, allEvents);
        } else if (!isAuthoritative) {
          localStopRoulette = true;
        }
      } else if (isAuthoritative) {
        if (app.itemManager) {
          const used = app.itemManager.useItem(localRacer, allEvents);
          localUsedItem = Boolean(used);
        } else if (localRacer.item === 'triple_cocoa' && (localRacer.itemCharges || 0) > 0 && (localRacer.cocoaUseCooldown || 0) <= 0) {
          // Time Trial built-in 3 Hot Cocoa charges (no item boxes or random attacks!)
          localRacer.itemCharges -= 1;
          localRacer.cocoaUseCooldown = 0.5;
          if (localRacer.itemCharges <= 0) localRacer.item = null;
          applyBoost(localRacer, 1.1, 18.0, 2, true);
          allEvents.push({ type: 'item_use', item: 'triple_cocoa', racer: localRacer, chargesLeft: localRacer.itemCharges });
          localUsedItem = true;
        }
      } else if (localRacer.item && localRacer.rouletteTimer <= 0) {
        localUsedItem = true;
        if (localRacer.item === 'cocoa' || localRacer.item === 'triple_cocoa') {
          app.itemManager.useItem(localRacer, allEvents);
        }
      }
    }

    // Skid mark cadence (~25Hz when drifting on track)
    app.skidAccum += dt;
    const emitSkidThisFrame = app.skidAccum >= 0.04;
    if (emitSkidThisFrame) app.skidAccum = 0;

    // Step every racer
    for (let i = 0; i < app.racers.length; i++) {
      const r = app.racers[i];

      if (r.id === app.localRacerId) {
        let ctrl = frameInput;
        let spdMult = speedMultBase;
        if (r.finished) {
          const auto = computeAIInput(r, app.racers, app.activeTrack, app.itemManager, elapsed, dt, app.speedClass);
          ctrl = auto.input;
          spdMult = 0.72 * speedMultBase;
        }
        const evs = stepKartPhysics(r, ctrl, app.activeTrack, dt, raceActive, app.raceTime, spdMult);
        allEvents.push(...evs);
      } else if (isAuthoritative) {
        const gs = r.isRemote ? net.getGuestState(r.id) : null;
        // A phone that locks or loses signal goes quiet long before the connection closes
        r.lagging = r.isRemote && (gs ? now - gs.receivedAt > 4000 : app.raceTime > 4);
        if (r.isRemote && !r.disconnected && !r.lagging) {
          if (gs) {
            interpolateRemoteRacer(r, gs, dt);
            r.speed = gs.speed;
            r.steerInput = gs.steer;
            r.drifting = gs.drifting === 1;
            r.driftDir = gs.driftDir;
            r.driftTier = gs.driftTier;
            r.trickActive = gs.trickActive === 1;
            r.trickType = gs.trickType || 0;
            r.trickProgress = gs.trickProgress || 0;
            r.drafting = gs.drafting === 1;
            r.smartSteer = gs.smartSteer === 1;
            r.falling = gs.falling === 1;
            r.respawnTimer = gs.respawnTimer || 0;
            r.onWater = gs.onWater === 1;
            r.lap = gs.lap;
            r.checkpoint = gs.checkpoint;
            r.totalProgress = gs.totalProgress;
            if (gs.finished === 1 && !r.finished) {
              r.finished = true;
              r.finishTime = gs.finishTime || app.raceTime;
              allEvents.push({ type: 'finish', racer: r });
            }
          }
          if (r.spinTimer > 0) r.spinTimer = Math.max(0, r.spinTimer - dt);
          if (r.invulnTimer > 0) r.invulnTimer = Math.max(0, r.invulnTimer - dt);
          if (r.starTimer > 0) r.starTimer = Math.max(0, r.starTimer - dt);
          if (r.sleighTimer > 0) r.sleighTimer = Math.max(0, r.sleighTimer - dt);
          if (r.shrinkTimer > 0) r.shrinkTimer = Math.max(0, r.shrinkTimer - dt);
          updateWorldPose(r, app.activeTrack);
        } else {
          const aiOut = computeAIInput(r, app.racers, app.activeTrack, app.itemManager, elapsed, dt, app.speedClass);
          if (raceActive && aiOut.input.itemJustPressed) {
            app.itemManager.useItem(r, allEvents);
          }
          const evs = stepKartPhysics(
            r,
            aiOut.input,
            app.activeTrack,
            dt,
            raceActive,
            app.raceTime,
            aiOut.speedMultiplier * speedMultBase
          );
          allEvents.push(...evs);
        }
      } else {
        if (r._netTarget) {
          interpolateRemoteRacer(r, r._netTarget, dt);
        }
        updateWorldPose(r, app.activeTrack);
      }

      // Stamp persistent drift tire skid marks on road
      if (
        raceActive &&
        emitSkidThisFrame &&
        r.drifting &&
        (r.airY || 0) < 0.08 &&
        r.speed > 16 &&
        r.spinTimer <= 0 &&
        app.activeTrack.addSkidMark
      ) {
        sampleTrack(app.activeTrack, r.t, _skidSample);
        const skidColors = [0x1e293b, 0x38bdf8, 0xf97316, 0xc026d3];
        app.activeTrack.addSkidMark(
          r.worldPos,
          _skidSample.right,
          _skidSample.up,
          _skidSample.tangent,
          skidColors[r.driftTier || 0]
        );
      }

      // Sync 3D visual kart mesh & distance-clamped nameplate scale
      const kv = app.kartVisuals.get(r.id);
      if (kv) {
        kv.root.position.copy(r.worldPos);
        kv.root.quaternion.copy(r.worldQuat);
        kv.updateVisual(r, dt, elapsed);
        kv.setFar(kv.root.position.distanceToSquared(camera.position) > 45 * 45);
        if (kv.nameplate) {
          const dist = kv.root.position.distanceTo(camera.position);
          // Prevent giant billboards up close and hide cleanly far away
          const scaleFactor = THREE.MathUtils.clamp(dist / 16, 0.42, 1.05);
          kv.nameplate.scale.set(3.1 * scaleFactor, 0.82 * scaleFactor, 1);
          kv.nameplate.visible = dist > 3.2 && dist < 85;
        }
      }
    }

    // Collisions, Slipstream Drafting, Items, Coins & Standings
    if (raceActive) {
      if (isAuthoritative) {
        allEvents.push(...resolveKartCollisions(app.racers, app.activeTrack, dt));
        stepSlipstream(app.racers, app.activeTrack, dt, allEvents);
      } else if (localRacer && !localRacer.finished) {
        // The host owns hits and items, but a guest's own bumps and slipstream must feel instant
        const near = app.racers.filter(
          (r) => !(r.starTimer > 0 || r.sleighTimer > 0 || r.shrinkTimer > 0) || r === localRacer
        );
        if (!(localRacer.starTimer > 0 || localRacer.sleighTimer > 0 || localRacer.shrinkTimer > 0)) {
          allEvents.push(...resolveKartCollisions(near, app.activeTrack, dt));
        }
        stepSlipstream(app.racers, app.activeTrack, dt, allEvents);
      }
      if (app.itemManager) {
        allEvents.push(...app.itemManager.update(dt, app.raceTime, app.racers, isAuthoritative));
      }
      updateRaceStandings(app.racers);
      if (localRacer && app.raceTime > 2.0 && !localRacer.finished) {
        if (app.lastLocalRank > 0 && localRacer.rank < app.lastLocalRank) {
          audio.playOvertake?.();
        }
        app.lastLocalRank = localRacer.rank;
      }
    }

    handleGameplayEvents(allEvents);
    if (raceActive && isAuthoritative && app.mode === 'gp') awards.watch(app.racers, dt);
    if (app.screen === 'race' && !app.paused) perf.frame(rawDt, app.activeTrack, camera.position);
    if (app.screen === 'race') banter.update(dt, app.raceTime, app.racers, localRacer);

    // Incoming Threat Warning Siren Pulse
    if (localRacer?.incomingWarning && raceActive) {
      app.warningBeepCooldown -= dt;
      if (app.warningBeepCooldown <= 0) {
        if (audio.playBlueShellWarning) audio.playBlueShellWarning();
        app.warningBeepCooldown = localRacer.incomingWarning === 'blueshell' ? 0.42 : 0.65;
      }
    } else {
      app.warningBeepCooldown = 0;
    }

    // Dynamic Final Lap Tempo & Star Invincibility Music
    if (audio.setMusicState && localRacer) {
      audio.setMusicState({
        finalLap: localRacer.lap >= app.activeTrack.laps && !localRacer.finished,
        starActive: (localRacer.starTimer || 0) > 0,
      });
    }

    // Network 20Hz Sync
    if (net.isHost()) {
      net.maybeSendHostSnapshot(now, app.racers, app.itemManager, {
        raceTime: app.raceTime,
        phase: app.screen,
        lanternLayersLit: app.activeTrack?.lanternLayersLit || 0,
        graceRemaining: app.onlineGraceTimer > 0 ? app.onlineGraceTimer : null,
      });
    } else if (net.isGuest()) {
      net.maybeSendGuestState(now, localRacer, localUsedItem, localStopRoulette);
    }

    // Update Track Snow, Sun Shadows & Animated Pads/Ramps (interactive hazards use raceTime & active simDt!)
    if (localRacer) {
      app.activeTrack.focusT = localRacer.t;
      app.activeTrack.setLap(localRacer.lap);
      app.activeTrack.watchLocal(localRacer, audio);
    }
    app.activeTrack.focus = camera.position;
    app.activeTrack.update(dt, elapsed, localRacer?.worldPos, app.raceTime, raceActive ? dt : 0);

    // Camera Update (with Victory Finish Orbit & Look-Back support!)
    if (inShow() && localRacer) {
      chaseCam.updateShow(app.activeTrack, 1 - (app.countdownTimer - COUNTDOWN) / SHOW_TIME, app.racers, localRacer);
    } else if (app.screen === 'intro' && localRacer) {
      const introProgress = 1 - Math.max(0, app.countdownTimer) / COUNTDOWN;
      chaseCam.updateIntroSweep(localRacer, app.activeTrack, introProgress);
    } else if (app.screen === 'race' && localRacer?.finished && chaseCam.updateFinishOrbit) {
      chaseCam.updateFinishOrbit(localRacer, app.activeTrack, dt, elapsed);
    } else if (localRacer) {
      chaseCam.updateRaceFollow(localRacer, app.activeTrack, dt, elapsed, Boolean(frameInput.lookBack));
    }

    // Continuous Web Audio engine + drift hiss
    audio.updateEngine(localRacer, raceActive);

    // Online Family Room 30s grace period (ends early when all connected humans finish!)
    if (net.isHost() && app.onlineGraceTimer > 0) {
      app.onlineGraceTimer -= dt;
      const connectedHumans = app.racers.filter((r) => r.isHuman && !r.disconnected && !r.lagging);
      const allDone = connectedHumans.every((r) => r.finished);
      if (allDone || app.onlineGraceTimer <= 0) {
        app.racers.forEach((r) => {
          if (!r.finished) {
            r.classified = true;
            r.finishTime = null;
            r.lastSector = (r.checkpoint || 0) + 1;
          }
        });
        showResultsScreen();
        return;
      }
    }

    // Transition to Results shortly after local player finishes (offline celebration — never fabricate rival finish times!)
    if (app.finishTransitionTimer > 0) {
      app.finishTransitionTimer -= dt;
      if (app.finishTransitionTimer <= 0) {
        app.racers.forEach((r) => {
          if (!r.finished) {
            r.classified = true;
            r.finishTime = null;
            r.lastSector = (r.checkpoint || 0) + 1;
          }
        });
        showResultsScreen();
        return;
      }
    }
  }

  // Update Race HUD (including live MK8 minimap entities & item flash juice!)
  if (app.screen === 'intro' || app.screen === 'race') {
    ui.updateHUD(localRacer, app.racers, app.activeTrack, {
      isIntro: app.screen === 'intro',
      raceTime: app.raceTime,
      bannerText: app.bannerText,
      bannerSub: app.bannerSub,
      toastText: app.toastText,
      itemUsePulse: app.itemUsePulse,
      itemFlashType: app.itemFlashType,
      mapEntities: app.itemManager?.getMinimapEntities ? app.itemManager.getMinimapEntities() : null,
      paused: app.paused,
      muted: audio.isMuted(),
      musicEnabled: audio.isMusicEnabled(),
      autoAccel: input.getAutoAccel(),
      smartSteer: app.smartSteer,
    });
  }

  renderer.render(scene, camera);
}

// ---------------------------------------------------------------------------
// Read-only Inspection Helper & Bootstrap
// ---------------------------------------------------------------------------
window.addEventListener('keydown', (e) => {
  if (e.code !== 'Escape' || app.screen !== 'title') return;
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  if (app.showHelpModal) {
    app.showHelpModal = false;
    audio.playUiBack?.();
    refreshTitleUI();
  } else if (app.showOptionsModal) {
    app.showOptionsModal = false;
    audio.playUiBack?.();
    refreshTitleUI();
  } else if (app.menuStep === 'setup') {
    app.menuStep = 'driver';
    audio.playUiBack?.();
    refreshTitleUI();
  } else if (app.menuStep === 'driver') {
    app.menuStep = 'home';
    audio.playUiBack?.();
    refreshTitleUI();
  }
});

window.__WLC__ = {
  getState: () => ({
    screen: app.screen,
    menuStep: app.menuStep,
    track: app.activeTrack?.id,
    speedClass: app.speedClass,
    smartSteer: app.smartSteer,
    raceTime: app.raceTime,
    paused: app.paused,
    roomCode: net.getRoomCode(),
    netRole: net.getRole(),
    prefillCode: app.prefillCode,
    player: app.racers.find((r) => r.id === app.localRacerId) || null,
    racerCount: app.racers.length,
  }),
  getPerf: () => ({
    fps: Math.round(smoothFps),
    drawCalls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    geometries: renderer.info.memory.geometries,
    textures: renderer.info.memory.textures,
  }),
};

if (app.prefillCode) {
  if (firstVisit) {
    // Straight from an invite link: choose a racer, then on to the room
    showTitleScreen();
    app.pendingMode = 'lobby';
    app.menuStep = 'driver';
    app.returnToLobbyAfterDriver = true;
    refreshTitleUI();
  } else {
    loadPreviewTrack(app.selectedTrackId, false);
    openLobbyScreen();
  }
} else {
  showTitleScreen();
}

requestAnimationFrame(tick);
