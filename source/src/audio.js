import { LIGHT } from './quality.js';
import { castOf } from './cast.js';
import { TRACK_THEMES, STAR_THEME, MENU_THEME, noteHz } from './tunes.js';

/**
 * Every sound in the game, made from scratch with Web Audio.
 *
 *   effects ─────────────┐
 *   engine, tyres, wind ─┼─> low cut ─> tilt ─> compressor ─> master ─> soft clip ─> speaker
 *   music ─> duck ───────┘
 *
 * It is mixed for a phone speaker, which plays next to nothing under 300 Hz: anything low also
 * has overtones higher up, so it is still there on a phone and still deep on headphones. The
 * tunes themselves are in tunes.js.
 */
const LOOKAHEAD = 0.18; // seconds of music booked in advance, so a slow frame can't trip it up
const SCHEDULER_MS = 45;
const MASTER_LEVEL = 0.92;
const MUSIC_LEVEL = 0.62;
const SFX_LEVEL = 1;
const ENGINE_LEVEL = 0.26;
const FINAL_LAP_TEMPO = 1.16;
const FINAL_LAP_KEY = 2 ** (2 / 12); // and up a tone
const MAX_VOICES = 56;

/** How loud each effect is, so that all of them can be balanced in one place. */
const LEVELS = {
  playHop: 1.41, playLand: 1.6, playDriftTier: 1.21, playBoost: 1.29, playCocoaBoost: 2.06, playMushroomBounce: 3.02, playAbyssFall: 0.59,
  playLakituRescue: 1.1, playBoostRing: 1.26, playRocketStart: 1.46, playTrick: 1.21, playCoin: 1.14, playSlipstream: 2.03,
  playItemPickup: 1.11, playShieldBlock: 1.8, playBlueShellLaunch: 2.04, playBlueShellWarning: 2.2, playBlueShellImpact: 1.72,
  playRouletteTick: 1.82, playItemAward: 0.94, playSnowballThrow: 1.69, playBaubleDrop: 1.84, playStarActivate: 1.14, playVoice: 1,
  playKartNoise: 1, playSleigh: 1.44, playBlizzard: 1.63, playHit: 2.2, playParp: 2.23, playShowIntro: 1.65, playFirework: 1.79,
  playDrumroll: 0.84, playCrowd: 1.3, playPlop: 1.4, playGag: 0.73, playGotcha: 2.12, playWallBump: 2.43, playCountdown: 0.81, playLap: 1.16, playFinish: 1.26,
  playUiClick: 1.86, playUiSelect: 1.09, playUiBack: 1.38, playUiToggle: 1.3, playUiStart: 1, playOvertake: 1.1, playOvertaken: 1.93,
  playLanternNote: 0.98, playPianoKey: 1.16,
};

/**
 * What each kart sounds like: [pitch, how much it putters, overtones 1, 2, 3...]. The overtones
 * do the work on a phone; the first one is only heard on headphones.
 */
const ENGINES = {
  whistle: [1.12, 0.2, [0.7, 0.6, 0.5, 0.42, 0.2, 0.16, 0.06]], // teapot
  squeak: [0.86, 0.42, [0.7, 0.8, 0.45, 0.5, 0.16, 0.12, 0.05]], // bathtub, bubbling
  rattle: [1.2, 0.3, [0.5, 0.5, 0.55, 0.3, 0.32, 0.12, 0.16]], // trolley
  moo: [0.8, 0.26, [0.8, 0.8, 0.6, 0.55, 0.3, 0.2, 0.1]],
  honk: [1.16, 0.18, [0.8, 0.25, 0.62, 0.16, 0.36, 0.08, 0.16]], // flamingo, hollow
  growl: [0.76, 0.5, [0.7, 0.8, 0.7, 0.6, 0.42, 0.3, 0.2]],
  squawk: [1.26, 0.24, [0.6, 0.5, 0.42, 0.36, 0.16, 0.12, 0.05]],
  parp: [0.94, 0.34, [0.9, 0.3, 0.7, 0.2, 0.42, 0.1, 0.2]], // roundabout
};

const nowMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const clamp01 = (x) => Math.max(0, Math.min(1, x));

export function createAudioEngine() {
  let ctx = null;
  let masterGain = null;
  let mixBus = null;
  let sfxGain = null;
  let musicGain = null;
  let musicDuck = null;
  let echoIn = null;
  let musicEcho = null;

  // One lot of nodes that runs for the whole race: the engine, a rival's engine, tyres and wind
  let engine = null;

  let muted = false;
  let musicEnabled = true;
  let racingAudioActive = false;
  let introActive = false;
  let musicMode = 'off'; // 'off' | 'menu' | 'race'

  // Sequencer
  let musicRunning = false;
  let schedulerTimer = null;
  let nextNoteTime = 0;
  let musicStep = 0;
  let playing = ''; // which tune the step counter belongs to
  let currentTheme = 'toyshop';
  let finalLapMode = false;
  let starMusicMode = false;

  // Track countdown rev activity so updateEngine(racer, false) doesn't fight updateCountdownRev
  let lastCountdownRevMs = 0;

  // Auto-pitch fallback if playRouletteTick() is called without explicit progress
  let lastRouletteTickMs = 0;
  let autoRouletteStep = 0;

  let pinkNoiseBuffer = null;
  let whiteNoiseBuffer = null;
  let drums = null;
  let waves = new Map();
  let sends = new Map();
  let level = 1; // set by the wrapper round each effect, from LEVELS
  const voiceEnds = new Float64Array(MAX_VOICES);

  try {
    if (typeof localStorage !== 'undefined') {
      if (localStorage.getItem('wlc_muted') === '1') muted = true;
      if (localStorage.getItem('wlc_music') === '0') musicEnabled = false;
    }
  } catch (_) {}

  function createPinkNoiseBuffer(audioCtx, seconds = 2.0) {
    const length = Math.floor(audioCtx.sampleRate * seconds);
    const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    // Paul Kellet refined pink noise filter
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    let peak = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      const sample = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
      b6 = white * 0.115926;
      data[i] = sample;
      const a = Math.abs(sample);
      if (a > peak) peak = a;
    }
    const norm = peak > 0 ? 0.85 / peak : 1;
    for (let i = 0; i < length; i++) data[i] *= norm;
    return buffer;
  }

  function createWhiteNoiseBuffer(audioCtx, seconds = 1.0) {
    const length = Math.floor(audioCtx.sampleRate * seconds);
    const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  /** The drum kit, drawn once into short samples so that each hit costs two nodes, not six. */
  function makeDrums(audioCtx) {
    const rate = audioCtx.sampleRate;
    const make = (seconds, fn) => {
      const buffer = audioCtx.createBuffer(1, Math.floor(rate * seconds), rate);
      const data = buffer.getChannelData(0);
      const tail = Math.floor(rate * 0.004);
      for (let i = 0; i < data.length; i++) data[i] = fn(i / rate, i) * Math.min(1, (data.length - i) / tail);
      return buffer;
    };
    const sweep = (from, to, fall) => {
      let phase = 0;
      return (t) => {
        phase += ((to + (from - to) * Math.exp(-t / fall)) * 2 * Math.PI) / rate;
        return Math.sin(phase);
      };
    };
    const noise = () => Math.random() * 2 - 1;
    // Low thump for headphones, knock at 200-700 Hz for phones
    const thump = sweep(190, 52, 0.03);
    const knock = sweep(720, 210, 0.012);
    const kick = make(0.2, (t) => Math.tanh(thump(t) * 1.7) * 0.62 * Math.exp(-t / 0.055) + knock(t) * 0.5 * Math.exp(-t / 0.022));
    const skin = sweep(330, 128, 0.02);
    const slap = sweep(900, 420, 0.01);
    const bodhran = make(0.16, (t) => skin(t) * 0.7 * Math.exp(-t / 0.045) + slap(t) * 0.3 * Math.exp(-t / 0.014));
    let low = 0;
    let lower = 0;
    const tap = sweep(300, 190, 0.02);
    const snare = make(0.15, (t) => {
      low += (noise() - low) * 0.42;
      lower += (low - lower) * 0.09;
      return (low - lower) * 1.15 * Math.exp(-t / 0.036) + tap(t) * 0.35 * Math.exp(-t / 0.026);
    });
    let hp = 0;
    const shaker = make(0.06, (t) => {
      const n = noise();
      hp += (n - hp) * 0.5;
      return (n - hp) * 0.7 * Math.min(1, t / 0.006) * Math.exp(-t / 0.013);
    });
    const partials = [2093, 2637, 3322, 4186, 4978, 5920];
    const jingle = make(0.2, (t) => partials.reduce((s, f, i) => s + Math.sin(f * 6.2832 * t + i) / (2.2 + i), 0) * 0.42 * Math.min(1, t / 0.004) * Math.exp(-t / 0.045));
    const wood = make(0.06, (t) => Math.sin(6.2832 * 1180 * t) * 0.6 * Math.exp(-t / 0.009) + Math.sin(6.2832 * 590 * t) * 0.4 * Math.exp(-t / 0.014));
    const blip = make(0.09, (t) => Math.sin(6.2832 * (t < 0.035 ? 1318.5 : 987.8) * t) * 0.6 * Math.min(1, t / 0.003) * Math.exp(-t / 0.03));
    return { kick, bodhran, snare, shaker, jingle, tock: wood, blip };
  }

  /** A single oscillator with its overtones built in, in place of one oscillator for each. */
  function wave(...overtones) {
    const key = overtones.join();
    if (!waves.has(key)) {
      const imag = new Float32Array(overtones.length + 1);
      overtones.forEach((v, i) => (imag[i + 1] = v));
      waves.set(key, ctx.createPeriodicWave(new Float32Array(imag.length), imag, { disableNormalization: true }));
    }
    return waves.get(key);
  }

  function gain(value, dest) {
    const g = ctx.createGain();
    g.gain.value = value;
    if (dest) g.connect(dest);
    return g;
  }

  function filter(type, frequency, q, dest) {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = frequency;
    f.Q.value = q;
    if (dest) f.connect(dest);
    return f;
  }

  function oscillator(shape, frequency, dest) {
    const o = ctx.createOscillator();
    if (typeof shape === 'string') o.type = shape;
    else o.setPeriodicWave(shape);
    o.frequency.value = frequency;
    if (dest) o.connect(dest);
    return o;
  }

  function ensureInit() {
    if (ctx) return true;
    if (typeof window === 'undefined') return false;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;

    try {
      ctx = new AudioCtx();
      waves = new Map();
      sends = new Map();
      voiceEnds.fill(0);
      pinkNoiseBuffer = createPinkNoiseBuffer(ctx, 2.0);
      whiteNoiseBuffer = createWhiteNoiseBuffer(ctx, 1.0);
      drums = makeDrums(ctx);

      // Straight up to 0.7, then rounds off: whatever piles up, it never crackles
      const clip = ctx.createWaveShaper();
      const curve = new Float32Array(1025);
      for (let i = 0; i < curve.length; i++) {
        const x = (i / 512 - 1) * 2;
        const a = Math.abs(x);
        curve[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.27 * Math.tanh((a - 0.7) / 0.27));
      }
      clip.curve = curve;
      clip.connect(ctx.destination);
      const half = gain(0.5, clip); // the curve covers -2 to 2

      masterGain = gain(muted ? 0 : MASTER_LEVEL, half);

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -18;
      compressor.knee.value = 14;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.006;
      compressor.release.value = 0.16;
      compressor.connect(masterGain);

      const tilt = filter('highshelf', 5500, 0.7, compressor);
      tilt.gain.value = -3;
      // Bass a phone can't play would only make the compressor squash what it can
      mixBus = filter('highpass', LIGHT ? 95 : 45, 0.7, tilt);

      sfxGain = gain(SFX_LEVEL, mixBus);
      musicDuck = gain(1, mixBus);
      musicGain = gain(musicEnabled ? MUSIC_LEVEL : 0, musicDuck);

      // Soft slapback echo for bells and leads. The music has its own way in, so it ducks too.
      echoIn = ctx.createDelay(0.6);
      echoIn.delayTime.value = 0.21;
      const echoTone = filter('lowpass', 2300, 0.5, null);
      echoIn.connect(echoTone);
      echoTone.connect(gain(0.19, echoIn));
      echoTone.connect(gain(0.2, mixBus));
      musicEcho = gain(1, echoIn);

      buildEngine();
      return true;
    } catch (_) {
      ctx = null;
      return false;
    }
  }

  function buildEngine() {
    const e = { sound: '', at: 0, gear: 0, shiftAt: -9, settled: 0, rpm: 0, air: 0, rivalGap: 99, rivalAt: 0 };
    const out = gain(ENGINE_LEVEL, mixBus);
    e.level = gain(0.0001, out);
    e.tone = filter('lowpass', 420, 0.6, e.level);
    e.putter = gain(1, e.tone);
    const shape = wave(...ENGINES.whistle[2]);
    e.oscA = oscillator(shape, 60, e.putter);
    e.oscB = oscillator(shape, 60.4, e.putter);
    e.beat = oscillator('sine', 14, null);
    e.beatDepth = gain(0.2, e.putter.gain);
    e.beat.connect(e.beatDepth);

    e.rivalLevel = gain(0.0001, null);
    if (ctx.createStereoPanner) {
      e.pan = ctx.createStereoPanner();
      e.rivalLevel.connect(e.pan);
      e.pan.connect(out);
    } else e.rivalLevel.connect(out);
    e.rival = oscillator(wave(0.4, 0.5, 0.55, 0.35, 0.3, 0.15), 90, filter('lowpass', 1100, 0.6, e.rivalLevel));

    // One loop of noise feeds both the tyres and the wind
    e.noise = ctx.createBufferSource();
    e.noise.buffer = pinkNoiseBuffer;
    e.noise.loop = true;
    e.tyreLevel = gain(0.0001, out);
    e.tyres = filter('bandpass', 900, 2.6, e.tyreLevel);
    e.windLevel = gain(0.0001, out);
    e.wind = filter('bandpass', 600, 0.6, e.windLevel);
    e.noise.connect(e.tyres);
    e.noise.connect(e.wind);

    for (const o of [e.oscA, e.oscB, e.beat, e.rival, e.noise]) o.start();
    engine = e;
  }

  // -------------------------------------------------------------------------
  // Waking up. A phone call, an alarm, the lock screen or another app can leave an iPhone's sound
  // 'interrupted', or claiming to be 'running' with its clock stopped. So never trust the state:
  // look at whether the clock moves, and try something stronger each time it doesn't.
  // -------------------------------------------------------------------------
  let stuck = 0; // 0 fine, 1 resume didn't do it, 2 nor did suspend and resume
  let checking = false;
  let tapped = -1e9;
  let clock = -1;
  let clockMs = 0;

  const hidden = () => typeof document !== 'undefined' && document.hidden;
  const hush = (promise) => promise?.catch?.(() => {});

  /** `tap` = we are inside a finger press, the only time an iPhone lets sound start. */
  function wake(tap = false) {
    if (!ctx || hidden()) return;
    if (stuck >= 2 && tap) {
      // Out of ideas: throw it away and start again
      const old = ctx;
      ctx = null;
      stuck = 0;
      hush(old.close?.());
      if (!ensureInit()) return;
      nextNoteTime = ctx.currentTime + 0.06;
      hush(ctx.resume());
    } else if (stuck >= 1 && ctx.state === 'running') {
      hush(ctx.suspend());
      hush(ctx.resume());
    } else hush(ctx.resume());
    check();
  }

  function check() {
    if (checking || !ctx) return;
    checking = true;
    const was = ctx;
    const from = ctx.currentTime;
    setTimeout(() => {
      checking = false;
      if (ctx !== was || hidden()) return;
      if (ctx.currentTime > from) {
        stuck = 0;
        return;
      }
      stuck = Math.min(2, stuck + 1);
      if (stuck === 1) wake(); // the second try needs no tap on most phones
    }, 260);
  }

  function unlock() {
    tapped = nowMs();
    if (ctx && ctx.state === 'running' && !stuck) return;
    // Without this an iPhone with its ring switch off plays the whole game in silence
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
    if (!ensureInit()) return;
    if (ctx.state !== 'running') {
      // Older iPhones only start once something has been played during a press
      try {
        const src = ctx.createBufferSource();
        src.buffer = ctx.createBuffer(1, 1, 22050);
        src.connect(ctx.destination);
        src.start(0);
      } catch (_) {}
    }
    wake(true);
  }

  function handleVisibilityChange(isHidden) {
    if (!ctx) return;
    if (isHidden) hush(ctx.suspend());
    else {
      wake();
      check();
    }
  }

  if (typeof window !== 'undefined') {
    // Coming back from a call or the app switcher doesn't always count as a visibility change
    for (const type of ['pageshow', 'focus']) window.addEventListener(type, () => (ctx?.state === 'running' ? check() : wake()));
  }

  /** Runs with the music: notices a clock that has quietly stopped. */
  function watchClock() {
    if (!ctx || ctx.state !== 'running' || hidden()) {
      clock = -1;
      return;
    }
    if (ctx.currentTime !== clock) {
      clock = ctx.currentTime;
      clockMs = nowMs();
    } else if (nowMs() - clockMs > 700) {
      clockMs = nowMs();
      check();
    }
  }

  /** Notes sent to a sleeping context would all go off at once when it wakes. */
  function awake() {
    return !muted && ensureInit() && (ctx.state === 'running' || nowMs() - tapped < 600);
  }

  function setMuted(val) {
    muted = Boolean(val);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('wlc_muted', muted ? '1' : '0');
      }
    } catch (_) {}
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(muted ? 0 : MASTER_LEVEL, ctx.currentTime, 0.03);
    }
  }

  function setMusicEnabled(val) {
    musicEnabled = Boolean(val);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('wlc_music', musicEnabled ? '1' : '0');
      }
    } catch (_) {}
    if (musicGain && ctx) {
      musicGain.gain.setTargetAtTime(musicEnabled ? MUSIC_LEVEL : 0, ctx.currentTime, 0.05);
    }
  }

  /** Dip the music to `depth` for a moment so that something else can be heard. */
  function duck(depth = 0.45, hold = 0.35, back = 0.6) {
    if (!ctx || !musicDuck) return;
    const now = ctx.currentTime;
    for (const [node, to] of [[musicDuck.gain, depth], [musicEcho.gain, depth]]) {
      node.cancelScheduledValues(now);
      node.setTargetAtTime(to, now, 0.02);
      node.setTargetAtTime(1, now + hold, back / 3);
    }
  }

  // -------------------------------------------------------------------------
  // Engine, tyres, wind and whoever is right behind you
  // -------------------------------------------------------------------------
  function tuneEngine(racer) {
    const sound = castOf(racer).voice.sig;
    if (engine.sound === sound) return;
    engine.sound = sound;
    const shape = wave(...(ENGINES[sound] || ENGINES.whistle)[2]);
    engine.oscA.setPeriodicWave(shape);
    engine.oscB.setPeriodicWave(shape);
  }

  /** rpm 0 to 1.3, load 0 to 1 (how hard it is working) */
  function setEngine(rpm, load, volume, now) {
    const [pitch, putter] = ENGINES[engine.sound] || ENGINES.whistle;
    const f = (50 + rpm * 62) * pitch;
    engine.oscA.frequency.setTargetAtTime(f, now, 0.045);
    engine.oscB.frequency.setTargetAtTime(f * 1.006 + 0.3, now, 0.045);
    engine.beat.frequency.setTargetAtTime(f / 4, now, 0.06);
    engine.beatDepth.gain.setTargetAtTime(putter * (1 - 0.55 * Math.min(1, rpm)), now, 0.08);
    engine.tone.frequency.setTargetAtTime(330 + rpm * 420 + load * 520, now, 0.06);
    engine.level.gain.setTargetAtTime(volume, now, 0.06);
  }

  function updateCountdownRev(revAmount = 0) {
    if (!ctx || !engine) return;
    lastCountdownRevMs = nowMs();
    const now = ctx.currentTime;
    const rev = Math.max(0, Math.min(1.4, revAmount || 0));
    const shiver = rev > 0.82 ? Math.sin(now * 42) * 0.04 : 0;
    setEngine(0.1 + rev * 0.85 + shiver, rev * 0.8, 0.07 + Math.min(1.15, rev) * 0.07, now);
    engine.tyreLevel.gain.setTargetAtTime(0.0001, now, 0.05);
  }

  /** @param racers everybody, for the sound of a rival close by */
  function updateEngine(racer, active, racers = null) {
    const was = racingAudioActive;
    racingAudioActive = Boolean(active);
    introActive = Boolean(racer) && !active;
    if (!ctx || !engine) return;
    const now = ctx.currentTime;

    if (racingAudioActive && !was && musicRunning) nextNoteTime = now + 0.04;

    if (!racingAudioActive || !racer) {
      engine.at = 0;
      if (racer) {
        tuneEngine(racer);
        if (nowMs() - lastCountdownRevMs < 120) return;
        if ((racer.rocketRev || 0) > 0.02) {
          updateCountdownRev(racer.rocketRev);
          return;
        }
      }
      if (was || engine.on) {
        for (const g of [engine.level, engine.tyreLevel, engine.windLevel, engine.rivalLevel]) g.gain.setTargetAtTime(0.0001, now, 0.08);
        engine.on = false;
      }
      return;
    }

    // Twenty times a second is plenty, and saves the phone hundreds of small jobs
    const dt = now - engine.at;
    if (dt < 0.045 && dt >= 0) return;
    engine.at = now;
    engine.on = true;
    tuneEngine(racer);

    // Heavy landings
    const air = Math.max(racer.airY || 0, 0);
    if (air < 0.05 && engine.air > 0.9 && !racer.falling) effects.playLand(clamp01(engine.air / 5));
    engine.air = air < 0.05 ? 0 : Math.max(engine.air, air);

    const speed = Math.min(1.4, Math.abs(racer.speed || 0) / 48);
    const boosting = racer.boostTimer > 0 || racer.starTimer > 0 || racer.sleighTimer > 0;
    // Three gears: it climbs, drops and climbs again
    const gear = speed > 0.72 ? 2 : speed > 0.36 ? 1 : 0;
    if (gear > engine.gear) engine.shiftAt = now;
    engine.gear = gear;
    const shifting = now - engine.shiftAt < 0.12;
    let rpm = gear === 0 ? 0.1 + speed * 2.0 : gear === 1 ? 0.42 + (speed - 0.36) * 1.35 : 0.55 + (speed - 0.72) * 0.95;
    if (boosting) rpm += 0.2;
    if (air > 0.25) rpm += 0.1;
    if (racer.drifting) rpm += 0.06;

    // Steady cruising fades into the background; anything happening brings it back
    const busy = boosting || racer.drifting || shifting || air > 0.25 || Math.abs(rpm - engine.rpm) > 0.025;
    engine.settled = busy ? Math.max(0, engine.settled - dt * 5) : Math.min(1, engine.settled + dt / 3);
    engine.rpm = rpm;
    const load = boosting ? 1 : racer.drifting ? 0.45 : 0.3 * (1 - engine.settled);
    const volume = (0.085 + Math.min(1, speed) * 0.035 + (boosting ? 0.035 : 0)) * (1 - engine.settled * 0.42) * (shifting ? 0.45 : 1);
    setEngine(rpm, load, volume, now);

    const grounded = (racer.hopY || 0) < 0.05 && air < 0.12;
    const tyres = racer.drifting && grounded && !(racer.spinTimer > 0);
    if (tyres) {
      const tier = Math.min(3, Math.max(0, racer.driftTier || 0));
      engine.tyres.frequency.setTargetAtTime(820 + tier * 210, now, 0.08);
      engine.tyreLevel.gain.setTargetAtTime(0.16 + tier * 0.03, now, 0.05);
    } else engine.tyreLevel.gain.setTargetAtTime(racer.offRoad && grounded && speed > 0.1 ? 0.1 : 0.0001, now, 0.06);
    const rush = Math.max(0, speed - 0.55);
    engine.wind.frequency.setTargetAtTime(480 + rush * 900 + (boosting ? 500 : 0), now, 0.12);
    engine.windLevel.gain.setTargetAtTime(0.0001 + rush * 0.07 + (boosting ? 0.07 : 0), now, 0.12);

    updateRival(racer, racers, dt, now);
  }

  /** The nearest other kart, swelling as it closes in and dropping in pitch as it goes by. */
  function updateRival(racer, racers, dt, now) {
    let gap = 22;
    let rival = null;
    if (racers && racer.worldPos) {
      for (const r of racers) {
        if (r === racer || !r.worldPos) continue;
        const d = r.worldPos.distanceTo(racer.worldPos);
        if (d < gap) {
          gap = d;
          rival = r;
        }
      }
    }
    if (!rival) {
      engine.rivalLevel.gain.setTargetAtTime(0.0001, now, 0.15);
      engine.rivalGap = 99;
      return;
    }
    const closing = engine.rivalGap < 90 && dt > 0 ? Math.max(-20, Math.min(20, (engine.rivalGap - gap) / dt)) : 0;
    engine.rivalGap = gap;
    const near = 1 - gap / 22;
    engine.rival.frequency.setTargetAtTime((84 + Math.min(1.2, Math.abs(rival.speed || 0) / 48) * 40) * (1 + closing * 0.008), now, 0.08);
    engine.rivalLevel.gain.setTargetAtTime(0.0001 + near * near * 0.07, now, 0.1);
    engine.pan?.pan.setTargetAtTime(Math.max(-0.7, Math.min(0.7, ((rival.lat || 0) - (racer.lat || 0)) / 9)), now, 0.1);
  }

  // -------------------------------------------------------------------------
  // Building blocks: a tone, a bell and a puff of noise. None of them can click.
  // -------------------------------------------------------------------------
  /** Hand out one of a fixed number of voices, or none if the phone has enough on already. */
  function takeVoice(from, until) {
    const now = ctx.currentTime;
    for (let i = 0; i < MAX_VOICES; i++) {
      if (voiceEnds[i] <= now) {
        voiceEnds[i] = until;
        return true;
      }
    }
    return false;
  }

  /** Echo sends are shared between notes, in steps of a tenth. */
  function connectWithSend(node, dest, amount = 0) {
    node.connect(dest);
    const step = Math.min(4, Math.round(amount * 10));
    if (!step) return;
    const music = dest === musicGain;
    const key = music ? step + 10 : step;
    if (!sends.has(key)) sends.set(key, gain((step / 10) * (music ? MUSIC_LEVEL : 1), music ? musicEcho : echoIn));
    node.connect(sends.get(key));
  }

  function envelope(g, peak, from, attack, dur) {
    g.gain.setValueAtTime(0.0001, from);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, peak), from + attack);
    g.gain.exponentialRampToValueAtTime(0.0004, from + dur);
  }

  function playSoftTone(freqStart, freqEnd, duration, type = 'sine', vol = 0.16, delay = 0, opts = {}) {
    if (!awake()) return;
    const { attack = 0.006, lowpass = null, q = 0.7, send = 0, dest = sfxGain, startTime = null } = opts;
    const from = startTime !== null ? startTime : ctx.currentTime + delay;
    const dur = Math.max(0.02, duration);
    if (!takeVoice(from, from + dur)) return;
    const f0 = Math.max(22, freqStart);
    const f1 = Math.max(22, freqEnd);

    const g = ctx.createGain();
    const osc = oscillator(type, f0, lowpass ? filter('lowpass', lowpass, q, g) : g);
    if (f1 !== f0) {
      osc.frequency.setValueAtTime(f0, from);
      osc.frequency.exponentialRampToValueAtTime(f1, from + dur);
    }
    envelope(g, vol * (dest === sfxGain ? level : 1), from, Math.min(dur * 0.45, Math.max(0.003, attack)), dur);
    connectWithSend(g, dest, send);
    osc.start(from);
    osc.stop(from + dur + 0.03);
  }

  /** Rhodes, marimba or bell, depending on the overtones and how long it rings. */
  function playRhodes(freq, startTime, duration, vol = 0.14, dest = musicGain, opts = {}) {
    if (!freq || freq <= 0) return;
    const { attack = 0.012, send = 0.16, h2Ratio = 0.18, h3Ratio = 0.04, pitchEnd = null } = opts;
    playSoftTone(freq, pitchEnd || freq, duration, wave(1, freq < 3700 ? h2Ratio : 0, freq < 2400 ? h3Ratio : 0), vol, 0, { attack, send, dest, startTime });
  }

  /** Notes in the effects are written in C; this moves them into the key the music is in. */
  let key = 1;

  function playWarmBell(freq, duration = 0.28, vol = 0.14, delay = 0, opts = {}) {
    if (!awake()) return;
    const { attack = 0.004, send = 0.24, octaveAmt = 0.26, fifthAmt = 0.0, pitchEnd = null, dest = sfxGain } = opts;
    const f = freq * key;
    const end = pitchEnd ? pitchEnd * key : null;
    playRhodes(f, ctx.currentTime + delay, duration, vol, dest, { attack, send, h2Ratio: octaveAmt, h3Ratio: 0.06, pitchEnd: end });
    if (fifthAmt > 0) playSoftTone(f * 1.5, (end || f) * 1.5, duration * 0.65, 'sine', vol * fifthAmt, delay, { attack, send: send * 0.8, dest });
  }

  /** Filtered noise with a soft edge: whooshes, puffs, splats. */
  function playWarmNoise(duration, filterFreq, vol = 0.12, filterType = 'bandpass', delay = 0, opts = {}) {
    if (!awake()) return;
    const { freqEndMult = 1.5, q = 1.0, attack = 0.008, usePink = true, dest = sfxGain, startTime = null } = opts;
    const from = startTime !== null ? startTime : ctx.currentTime + delay;
    const dur = Math.max(0.02, duration);
    if (!takeVoice(from, from + dur)) return;

    const g = ctx.createGain();
    const f0 = Math.max(50, filterFreq);
    const flt = filter(filterType, f0, q, g);
    flt.frequency.setValueAtTime(f0, from);
    flt.frequency.exponentialRampToValueAtTime(Math.max(50, Math.min(9500, filterFreq * freqEndMult)), from + dur);
    const src = ctx.createBufferSource();
    src.buffer = usePink ? pinkNoiseBuffer : whiteNoiseBuffer;
    src.connect(flt);
    envelope(g, vol * level, from, Math.min(dur * 0.45, Math.max(0.003, attack)), dur);
    g.connect(dest);
    src.start(from, Math.random() * 0.4);
    src.stop(from + dur + 0.03);
  }

  /** One of the drum samples. */
  function playDrum(name, time, vol, dest = musicGain, rate = 1) {
    if (!drums?.[name] || !takeVoice(time, time + 0.2)) return;
    const src = ctx.createBufferSource();
    src.buffer = drums[name];
    src.playbackRate.value = rate;
    src.connect(gain(vol * (dest === sfxGain ? level : 1), dest));
    src.start(time);
  }

  /** The low thump under a big moment: deep on headphones, and still a thump on a phone. */
  function playThump(from, to, duration, vol, delay = 0) {
    playSoftTone(from, to, duration, wave(0.8, 0.6, 0.5, 0.36, 0.26, 0.16), vol, delay, { attack: 0.004 });
    playSoftTone(from * 5.5, to * 4.5, duration * 0.7, 'triangle', vol * 1.1, delay, { attack: 0.003 });
  }


  /**
   * Tactile woody pop (marimba / cork / hop transient).
   */
  function playWoodPop(freq = 320, duration = 0.08, vol = 0.14, delay = 0) {
    playSoftTone(freq, freq * 0.62, duration, 'sine', vol, delay, { attack: 0.003 });
    playWarmNoise(duration * 0.45, freq * 2.1, vol * 0.22, 'bandpass', delay, {
      freqEndMult: 1.15,
      q: 2.0,
      attack: 0.002,
    });
  }

  // -------------------------------------------------------------------------
  // Clean, Tactile, Warm Nintendo-Arcade Sound Effects
  // -------------------------------------------------------------------------
  function playHop() {
    playSoftTone(210, 390, 0.11, wave(1, 0.6, 0.3, 0.15), 0.2, 0, { attack: 0.004 });
    playSoftTone(420, 760, 0.1, 'triangle', 0.3, 0.008, { attack: 0.004, lowpass: 2200 });
  }

  /** All four wheels back on the road. `weight` 0 to 1 is how far it fell. */
  function playLand(weight = 0.5) {
    playThump(150, 58, 0.16 + weight * 0.1, 0.16 + weight * 0.16);
    playWarmNoise(0.12 + weight * 0.14, 1300, 0.2 + weight * 0.3, 'bandpass', 0, { freqEndMult: 0.4, q: 0.7, attack: 0.003 });
    if (weight > 0.45) for (let i = 0; i < 3; i++) playDrum('tock', ctx.currentTime + 0.05 + i * 0.045, 0.16 * weight, sfxGain, 1.2 - i * 0.18); // loose bits
  }

  /** Each stage of a drift lands higher and richer than the last, so you can drive by ear. */
  function playDriftTier(tier = 1) {
    const t = Math.min(2, Math.max(0, (tier || 1) - 1));
    const f = [523.25, 783.99, 1046.5][t]; // C5, G5, C6
    playWarmBell(f, 0.2, 0.16, 0, { octaveAmt: 0.4, send: 0.2 });
    if (t > 0) playWarmBell(f * 1.25, 0.22, 0.12, 0.045, { octaveAmt: 0.25, send: 0.2 });
    if (t > 1) playWarmBell(f * 1.5, 0.34, 0.12, 0.09, { octaveAmt: 0.2, send: 0.3 });
    playWarmNoise(0.1 + t * 0.05, 2400 + t * 700, 0.1 + t * 0.03, 'bandpass', 0, { freqEndMult: 1.5, q: 1.4, attack: 0.003 });
  }

  /** A kick in the back, a whoosh, and a chord that gets bigger with the size of the boost. */
  function playBoost(tier = 1) {
    const t = Math.max(1, Math.min(3, tier || 1));
    playThump(120 + t * 8, 44, 0.2 + t * 0.05, 0.15 + t * 0.05);
    playWarmNoise(0.36 + t * 0.1, 560, 0.34 + t * 0.04, 'bandpass', 0, { freqEndMult: 3 + t, q: 0.9, attack: 0.012 });
    // A fifth that tears upwards
    const root = [261.63, 329.63, 392][t - 1] * key;
    playSoftTone(root, root * 2, 0.24 + t * 0.05, 'sawtooth', 0.05 + t * 0.012, 0, { attack: 0.012, lowpass: 2100, send: 0.1 });
    playSoftTone(root * 1.5, root * 3, 0.26 + t * 0.05, 'triangle', 0.1, 0.02, { attack: 0.015, send: 0.2 });
    const chord = [[], [1046.5, 1318.51], [1046.5, 1318.51, 1567.98, 2093]][t - 1];
    chord.forEach((f, i) => playWarmBell(f, 0.3 + i * 0.03, 0.1, 0.05 + i * 0.04, { octaveAmt: 0.2, send: 0.3 }));
    duck(0.75 - t * 0.12, 0.12 + t * 0.08, 0.5);
  }

  /**
   * Cozy rich sub-bass turbo punch + velvety cocoa steam swoosh + toasted-gold harmonic bloom!
   */
  function playCocoaBoost() {
    // Warm thick sub-bass thump
    playThump(126, 44, 0.32, 0.26);
    duck(0.5, 0.3, 0.5);

    // Velvety rising steam whoosh
    playWarmNoise(0.44, 340, 0.26, 'bandpass', 0, {
      freqEndMult: 4.0,
      q: 1.2,
      attack: 0.016,
    });
    playWarmNoise(0.28, 1200, 0.075, 'bandpass', 0.04, {
      freqEndMult: 2.2,
      q: 0.9,
      attack: 0.025,
    });

    // Warm uplifting C-major harmonic sweep & bell sparkle
    playSoftTone(196 * key, 392 * key, 0.30, 'triangle', 0.095, 0, { attack: 0.012, lowpass: 1300 });
    playSoftTone(261.63 * key, 523.25 * key, 0.34, 'sine', 0.11, 0.015, { attack: 0.014, send: 0.18 });
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      playWarmBell(f, 0.28, 0.085 - i * 0.008, 0.035 + i * 0.032, { octaveAmt: 0.20, send: 0.28 });
    });
  }

  /**
   * Iconic joyful rubbery Nintendo BOING! (150Hz -> 440Hz -> 310Hz smooth warm resonant sine + spring wobble!)
   */
  function playMushroomBounce() {
    if (!awake()) return;
    const now = ctx.currentTime;

    // Tiny cushioned cap thump on impact
    playThump(140, 68, 0.1, 0.14);

    // Primary rubbery boing pitch curve: 150 -> 440 -> 310 with playful settling spring wobble
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const flt = ctx.createBiquadFilter();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(440, now + 0.085);
    osc.frequency.exponentialRampToValueAtTime(265, now + 0.165);
    osc.frequency.exponentialRampToValueAtTime(355, now + 0.235);
    osc.frequency.exponentialRampToValueAtTime(295, now + 0.305);
    osc.frequency.exponentialRampToValueAtTime(310, now + 0.38);

    // Subtle warm harmonic triangle doubling deeply lowpassed for rubbery body
    const body = ctx.createOscillator();
    const bodyG = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(150, now);
    body.frequency.exponentialRampToValueAtTime(440, now + 0.085);
    body.frequency.exponentialRampToValueAtTime(265, now + 0.165);
    body.frequency.exponentialRampToValueAtTime(355, now + 0.235);
    body.frequency.exponentialRampToValueAtTime(295, now + 0.305);
    body.frequency.exponentialRampToValueAtTime(310, now + 0.38);
    bodyG.gain.value = 0.7;

    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(720, now);
    flt.frequency.exponentialRampToValueAtTime(2600, now + 0.085);
    flt.frequency.exponentialRampToValueAtTime(980, now + 0.38);
    flt.Q.value = 2.1; // Warm playful resonant bounce!

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.3 * level, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0006, now + 0.41);

    osc.connect(flt);
    body.connect(bodyG);
    bodyG.connect(flt);
    flt.connect(g);
    connectWithSend(g, sfxGain, 0.20);

    osc.start(now);
    body.start(now);
    osc.stop(now + 0.44);
    body.stop(now + 0.44);

    // Happy little spring twinkle pop on top
    playWarmBell(659.25, 0.20, 0.07, 0.055, { pitchEnd: 880, octaveAmt: 0.18, send: 0.25 });
  }

  /**
   * Classic comical descending cartoon fall whistle (820Hz -> 180Hz smooth sine slide)!
   */
  function playAbyssFall() {
    if (!awake()) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const vib = ctx.createOscillator();
    const vibG = ctx.createGain();
    const g = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(820, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.12);
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.82);

    // Subtle expressive breathy slide vibrato
    vib.type = 'sine';
    vib.frequency.setValueAtTime(6.8, now);
    vibG.gain.setValueAtTime(10, now);
    vibG.gain.exponentialRampToValueAtTime(4, now + 0.82);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.18 * level, now + 0.025);
    g.gain.setValueAtTime(0.17 * level, now + 0.45);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.86);

    vib.connect(vibG);
    vibG.connect(osc.frequency);
    osc.connect(g);
    connectWithSend(g, sfxGain, 0.22);

    osc.start(now);
    vib.start(now);
    osc.stop(now + 0.90);
    vib.stop(now + 0.90);

    // Soft breeze whoosh fading beneath the fall
    playWarmNoise(0.68, 920, 0.07, 'bandpass', 0.04, {
      freqEndMult: 0.30,
      q: 0.85,
      attack: 0.05,
    });
  }

  /**
   * Cheerful gentle 3-note chime as the Elf Rescue Drone sets you back onto the road!
   */
  function playLakituRescue() {
    // Gentle ascending major triad chime (warm celesta/harp)
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((f, i) => {
      playWarmBell(f, 0.34, 0.12, i * 0.085, {
        attack: 0.008,
        octaveAmt: 0.22,
        send: 0.32,
      });
    });
    // Tiny soft cushiony touchdown puff on beat 3
    playSoftTone(150, 72, 0.10, 'sine', 0.10, 0.17, { attack: 0.008 });
  }

  /**
   * Sparkling warm ascending major-7th harp arpeggio for Boost Rings!
   */
  function playBoostRing() {
    // Soft uplifting air bloom + warm sub kick
    playThump(120, 48, 0.24, 0.16);
    duck(0.55, 0.3, 0.5);
    playWarmNoise(0.36, 620, 0.10, 'bandpass', 0, {
      freqEndMult: 2.8,
      q: 1.0,
      attack: 0.02,
    });
    // Lush sparkling Gmaj7 / Cmaj7 harp cascade
    const arp = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51, 1567.98];
    arp.forEach((f, i) => {
      playWarmBell(f, 0.42 - i * 0.02, 0.105 - i * 0.006, i * 0.042, {
        attack: 0.004,
        octaveAmt: 0.20,
        send: 0.36,
      });
    });
  }

  function playRocketStart(quality = 'good') {
    if (quality === 'perfect') {
      playThump(140, 44, 0.34, 0.26);
      duck(0.4, 0.5, 0.6);
      playWarmNoise(0.46, 540, 0.18, 'bandpass', 0, {
        freqEndMult: 3.1,
        q: 1.15,
        attack: 0.015,
      });
      playSoftTone(261.63, 523.25, 0.34, 'triangle', 0.10, 0, { attack: 0.012, lowpass: 1450 });
      const chord = [523.25, 659.25, 783.99, 987.77, 1318.51, 1567.98];
      chord.forEach((n, i) => {
        playWarmBell(n, 0.32, 0.115 - i * 0.008, 0.03 + i * 0.04, {
          octaveAmt: 0.20,
          send: 0.28,
        });
      });
    } else if (quality === 'stall') {
      // Gentle comical muted sputter (no harsh square/sawtooth!)
      playSoftTone(165, 84, 0.11, 'sawtooth', 0.16, 0, { attack: 0.005, lowpass: 1500 });
      playWarmNoise(0.085, 1100, 0.2, 'bandpass', 0.03, { freqEndMult: 0.55, q: 0.9 });
      playSoftTone(140, 68, 0.12, 'sawtooth', 0.14, 0.12, { attack: 0.005, lowpass: 1300 });
      playWarmNoise(0.11, 900, 0.2, 'bandpass', 0.17, { freqEndMult: 0.5, q: 0.9 });
      playSoftTone(116, 52, 0.24, 'sawtooth', 0.14, 0.24, { attack: 0.006, lowpass: 1100 });
    } else {
      playThump(124, 46, 0.24, 0.2);
      playWarmNoise(0.32, 560, 0.14, 'bandpass', 0, { freqEndMult: 2.5, q: 1.1 });
      playWarmBell(523.25, 0.20, 0.12, 0.02, { send: 0.2 });
      playWarmBell(659.25, 0.22, 0.12, 0.06, { send: 0.24 });
      playWarmBell(783.99, 0.26, 0.13, 0.10, { send: 0.26 });
    }
  }

  function playTrick() {
    const gliss = [523.25, 659.25, 783.99, 1046.5, 1174.66, 1318.51];
    gliss.forEach((n, i) => {
      playWarmBell(n, 0.19, 0.115 - i * 0.008, i * 0.032, {
        pitchEnd: n * 1.02,
        octaveAmt: 0.18,
        send: 0.26,
      });
    });
    playWarmNoise(0.16, 2600, 0.04, 'bandpass', 0.02, { freqEndMult: 1.7, q: 0.9 });
  }

  const COIN_NOTES = [783.99, 880, 1046.5, 1174.66, 1318.51]; // up the scale as the purse fills
  function playCoin(coinCount = 1) {
    const n = Math.min(9, Math.max(0, (coinCount || 1) - 1));
    const f = COIN_NOTES[n % 5] * (n > 4 ? 2 : 1);
    playWarmBell(f, 0.1, 0.13, 0, { attack: 0.003, octaveAmt: 0.3, send: 0.2 });
    playWarmBell(f * 4 / 3, 0.28, 0.15, 0.06, { attack: 0.003, octaveAmt: 0.3, send: 0.3 });
  }

  function playSlipstream() {
    playWarmNoise(0.36, 400, 0.12, 'bandpass', 0, { freqEndMult: 3.4, q: 1.05, attack: 0.025 });
    playWarmBell(659.25, 0.22, 0.10, 0.03, { pitchEnd: 987.77, octaveAmt: 0.15, send: 0.22 });
    playWarmBell(987.77, 0.28, 0.10, 0.085, { pitchEnd: 1318.51, octaveAmt: 0.18, send: 0.28 });
  }

  /**
   * Warm tactile Gift Box pickup: crisp soft pop + glittering pure harmonic crystal chimes!
   */
  function playItemPickup() {
    playWoodPop(260, 0.10, 0.18, 0);
    playWarmNoise(0.18, 2800, 0.065, 'bandpass', 0, { freqEndMult: 1.6, q: 1.2, attack: 0.006 });

    const chimes = [1046.5, 1318.51, 1567.98, 1975.53, 2637.02];
    chimes.forEach((f, i) => {
      playWarmBell(f, 0.26 + i * 0.025, 0.10 - i * 0.010, i * 0.028, {
        attack: 0.003,
        octaveAmt: 0.16,
        send: 0.30,
      });
    });
  }

  /**
   * Crisp wooden marimba roulette slot tick rising smoothly across ~1 octave as progress -> 1!
   */
  function playRouletteTick(progress) {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    let p;
    if (typeof progress === 'number' && Number.isFinite(progress)) {
      p = Math.max(0, Math.min(1, progress));
    } else {
      if (nowMs - lastRouletteTickMs > 480) autoRouletteStep = 0;
      p = Math.min(1, autoRouletteStep / 14);
      autoRouletteStep++;
    }
    lastRouletteTickMs = nowMs;

    const baseFreq = 523.25 * Math.pow(2, p * 0.92); // C5 -> ~B5
    if (awake()) {
      playRhodes(baseFreq, ctx.currentTime, 0.075, 0.125, sfxGain, {
        attack: 0.002,
        send: 0.14,
        h2Ratio: 0.14,
        h3Ratio: 0.08,
      });
    }
  }

  /**
   * Joyful Mario Kart slot-lock triumphant sparkle chord (pure harmonic Cmaj9 celesta bloom!).
   */
  function playItemAward() {
    autoRouletteStep = 0;
    playWoodPop(380, 0.05, 0.10, 0);

    playWarmBell(523.25, 0.16, 0.12, 0.0, { octaveAmt: 0.18, send: 0.2 });
    playWarmBell(659.25, 0.16, 0.12, 0.05, { octaveAmt: 0.18, send: 0.2 });
    playWarmBell(783.99, 0.18, 0.13, 0.10, { octaveAmt: 0.18, send: 0.24 });

    const chord = [1046.5, 1318.51, 1567.98, 1975.53, 2349.32];
    chord.forEach((f, i) => {
      playWarmBell(f, 0.50 - i * 0.03, 0.095 - i * 0.010, 0.15 + i * 0.016, {
        attack: 0.005,
        octaveAmt: 0.16,
        send: 0.34,
      });
    });
    playSoftTone(523.25, 523.25, 0.42, 'sine', 0.10, 0.15, { attack: 0.012, send: 0.22 });
  }

  function playSnowballThrow() {
    playWoodPop(195, 0.12, 0.20, 0);
    playWarmNoise(0.24, 1450, 0.42, 'bandpass', 0, { freqEndMult: 1.9, q: 1.2, attack: 0.006 });
    playSoftTone(1120, 480, 0.2, 'sine', 0.22, 0.01, { attack: 0.005, send: 0.18 });
  }

  function playBaubleDrop() {
    playWoodPop(420, 0.07, 0.16, 0);
    if (awake()) {
      const now = ctx.currentTime + 0.04;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(410, now + 0.055);
      osc.frequency.exponentialRampToValueAtTime(290, now + 0.115);
      osc.frequency.exponentialRampToValueAtTime(365, now + 0.175);
      osc.frequency.exponentialRampToValueAtTime(320, now + 0.23);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.19 * level, now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0005, now + 0.25);
      osc.connect(g);
      connectWithSend(g, sfxGain, 0.18);
      osc.start(now);
      osc.stop(now + 0.28);
    }
    playWarmBell(1567.98, 0.16, 0.07, 0.14, { octaveAmt: 0.14, send: 0.24 });
  }

  function playShieldBlock() {
    playWoodPop(210, 0.09, 0.16, 0);
    playWarmBell(1046.5, 0.30, 0.125, 0, { octaveAmt: 0.24, fifthAmt: 0.10, send: 0.32 });
    playWarmBell(1567.98, 0.32, 0.105, 0.02, { octaveAmt: 0.18, send: 0.34 });
    playWarmBell(2093.0, 0.28, 0.08, 0.045, { octaveAmt: 0.12, send: 0.34 });
    playWarmNoise(0.14, 2900, 0.055, 'bandpass', 0, { freqEndMult: 1.5, q: 1.1 });
  }

  function playBlueShellLaunch() {
    playWarmNoise(0.38, 620, 0.14, 'bandpass', 0, { freqEndMult: 2.3, q: 1.2, attack: 0.015 });
    playSoftTone(260, 780, 0.34, 'triangle', 0.12, 0, { attack: 0.012, lowpass: 1500, send: 0.22 });
    playWarmBell(783.99, 0.16, 0.11, 0.06, { octaveAmt: 0.20, send: 0.24 });
    playWarmBell(1046.5, 0.20, 0.12, 0.18, { octaveAmt: 0.20, send: 0.28 });
  }

  function playBlueShellWarning() {
    // Urgent yet warm, comfortable two-tone bell chirp (no harsh square wave!)
    playWarmBell(783.99, 0.10, 0.14, 0, { octaveAmt: 0.18, send: 0.14 });
    playWarmBell(1046.5, 0.11, 0.15, 0.095, { octaveAmt: 0.18, send: 0.16 });
  }

  function playBlueShellImpact() {
    // Big warm cinematic boom + rolling pink frost blast + crystal harp cascade
    playThump(130, 32, 0.7, 0.32);
    duck(0.2, 0.9, 1.2);
    playWarmNoise(0.7, 1500, 0.3, 'lowpass', 0, { freqEndMult: 0.30, q: 0.9, attack: 0.01 });
    playWarmNoise(0.38, 1750, 0.10, 'bandpass', 0.04, { freqEndMult: 0.6, q: 1.1, attack: 0.02 });

    const cascade = [2093.0, 1975.53, 1567.98, 1318.51, 1174.66, 987.77, 783.99];
    cascade.forEach((n, i) => {
      playWarmBell(n, 0.32, 0.088 - i * 0.006, 0.06 + i * 0.045, {
        pitchEnd: n * 0.97,
        octaveAmt: 0.16,
        send: 0.34,
      });
    });
  }

  // -------------------------------------------------------------------------
  // Character voices: cartoon gibberish shaped like speech, plus a noise per kart
  // -------------------------------------------------------------------------
  const VOWELS = [[760, 1250], [430, 2150], [320, 2450], [480, 880], [340, 720], [640, 1750]];
  // Each syllable: [pitch start, pitch end, length in seconds, vowel]
  const MOODS = {
    pick: [[1, 1.15, 0.13, 0], [1.2, 1.1, 0.11, 1], [1.15, 1.6, 0.24, 0]],
    go: [[1, 1.2, 0.12, 3], [1.3, 2.0, 0.6, 2]],
    hit: [[1.9, 2.1, 0.1, 0], [2.0, 0.75, 0.62, 3]],
    fire: [[1.2, 1.5, 0.1, 0], [1.6, 1.1, 0.2, 0]],
    pass: [[1.3, 1.3, 0.12, 0], [1.55, 1.55, 0.12, 0], [1.3, 1.25, 0.14, 0], [1.75, 1.45, 0.28, 0]],
    boost: [[1.1, 2.1, 0.75, 4]],
    fall: [[2.2, 0.5, 1.15, 0]],
    win: [[1.2, 1.6, 0.13, 0], [1.6, 1.3, 0.12, 0], [1.4, 1.8, 0.13, 0], [1.8, 1.5, 0.12, 0], [1.6, 2.3, 0.5, 2]],
    lose: [[1.05, 0.95, 0.3, 0], [0.95, 0.84, 0.3, 0], [0.84, 0.6, 0.75, 3]],
  };

  // The mouth filters let some voices through far louder than others; this evens them out, by
  // measurement, so that nobody is drowned out: pick, go, hit, fire, pass, boost, fall, win, lose
  const VOICE_TRIM = {
    whistle: [1.37, 1.13, 0.64, 1.91, 0.98, 0.84, 1.06, 1.24, 3.74],
    squeak: [2.87, 2.83, 2.23, 3.27, 2.39, 2.3, 2.38, 3.38, 3.36],
    rattle: [1.97, 0.89, 0.77, 2.85, 1.46, 0.59, 1.06, 1.24, 1.57],
    moo: [2.49, 3.23, 1.93, 3.36, 2.11, 3.05, 1.97, 1.58, 3.09],
    honk: [0.97, 1.16, 0.77, 1.16, 0.66, 1.07, 0.76, 0.81, 2.74],
    growl: [3.7, 3.02, 2.62, 4.34, 2.61, 3.19, 2.61, 3.72, 4.13],
    squawk: [0.65, 0.82, 0.61, 0.79, 0.5, 0.74, 0.55, 0.66, 1.17],
    parp: [4.92, 0.95, 2.22, 5, 3.9, 1.57, 3.64, 0.73, 5],
  };
  const NOISE_TRIM = { whistle: 0.94, squeak: 2.61, rattle: 1.83, moo: 2.84, honk: 5, growl: 5, squawk: 2.8, parp: 5 };
  const MOOD_ORDER = Object.keys(MOODS);

  function playVoice(voice, mood = 'pick', volume = 1) {
    if (!voice || volume < 0.05 || !awake()) return;
    const now = ctx.currentTime + 0.02;
    let t = now;
    const out = ctx.createGain();
    out.gain.value = 0.5 * (VOICE_TRIM[voice.sig]?.[MOOD_ORDER.indexOf(mood)] ?? 1) * volume * level;
    out.connect(sfxGain);
    for (const [p0, p1, len, vowel] of MOODS[mood] || MOODS.pick) {
      const dur = len / voice.rate;
      // `bend` exaggerates or flattens the tune
      const f0 = voice.base * p0 ** voice.bend;
      const f1 = voice.base * p1 ** voice.bend;
      const osc = ctx.createOscillator();
      osc.type = voice.wave;
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
      const wob = ctx.createOscillator();
      const wobAmt = ctx.createGain();
      wob.frequency.value = dur > 0.4 ? 9 : 5;
      wobAmt.gain.value = voice.base * (dur > 0.4 ? 0.07 : 0.02);
      wob.connect(wobAmt).connect(osc.frequency);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.5, t + 0.025);
      env.gain.setValueAtTime(0.5, t + dur * 0.6);
      env.gain.exponentialRampToValueAtTime(0.001, t + dur);
      // Mouth: two resonances that open as the syllable goes on. Small voices have small heads.
      const head = 0.82 + Math.min(1, voice.base / 420) * 0.35;
      VOWELS[vowel].forEach((f, i) => {
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.Q.value = i ? 7 : 4.5;
        bp.frequency.setValueAtTime(f * head * 0.7, t);
        bp.frequency.linearRampToValueAtTime(f * head, t + Math.min(0.12, dur * 0.5));
        const lvl = ctx.createGain();
        lvl.gain.value = i ? 0.55 : 1;
        osc.connect(bp).connect(lvl).connect(env);
      });
      const body = ctx.createBiquadFilter();
      body.type = 'lowpass';
      body.frequency.value = Math.max(500, voice.base * 2.2);
      const bodyLvl = ctx.createGain();
      bodyLvl.gain.value = voice.base < 200 ? 0.08 : 0.2; // deep voices would be all rumble
      osc.connect(body).connect(bodyLvl).connect(env);
      env.connect(out);
      osc.start(t);
      wob.start(t);
      osc.stop(t + dur + 0.03);
      wob.stop(t + dur + 0.03);
      t += dur * 0.94;
    }
    if (volume > 0.6) duck(0.6, t - now, 0.5);
    if (mood === 'pick' || mood === 'go' || mood === 'win') playKartNoise(voice, volume * 0.8, t - ctx.currentTime);
  }

  function playKartNoise(voice, volume = 1, delay = 0) {
    if (!voice || volume < 0.05 || !awake()) return;
    const v = volume * NOISE_TRIM[voice.sig];
    const d = Math.max(0, delay);
    switch (voice.sig) {
      case 'whistle': // kettle coming to the boil
        playSoftTone(1250, 1980, 0.5, 'sine', 0.1 * v, d, { attack: 0.18, send: 0.2 });
        playSoftTone(1262, 2010, 0.5, 'triangle', 0.05 * v, d, { attack: 0.2 });
        playWarmNoise(0.5, 2600, 0.05 * v, 'bandpass', d, { attack: 0.15 });
        break;
      case 'squeak': // rubber duck, twice
        [0, 0.2].forEach((o) => {
          playSoftTone(780, 1480, 0.07, 'square', 0.06 * v, d + o, { lowpass: 2600 });
          playSoftTone(1480, 640, 0.09, 'square', 0.055 * v, d + o + 0.07, { lowpass: 2400 });
        });
        break;
      case 'rattle': // trolley over a kerb
        for (let i = 0; i < 7; i++) playWarmBell(1500 + ((i * 577) % 900), 0.07, 0.06 * v, d + i * 0.045, { octaveAmt: 0.5 });
        break;
      case 'moo':
        playSoftTone(128, 188, 0.28, 'sawtooth', 0.2 * v, d, { attack: 0.09, lowpass: 620 });
        playSoftTone(188, 104, 0.6, 'sawtooth', 0.2 * v, d + 0.24, { attack: 0.03, lowpass: 760 });
        break;
      case 'honk':
        [0, 0.17].forEach((o) => playSoftTone(420, 330, 0.13, 'sawtooth', 0.1 * v, d + o, { lowpass: 1500, q: 3 }));
        break;
      case 'growl':
        for (let i = 0; i < 6; i++) playSoftTone(92 - i * 5, 62, 0.075, 'sawtooth', 0.2 * v, d + i * 0.055, { lowpass: 480 });
        playSoftTone(116, 118, 0.5, 'square', 0.04 * v, d + 0.3, { attack: 0.1, lowpass: 900 });
        break;
      case 'squawk':
        [0, 0.17, 0.32].forEach((o, i) => playSoftTone(1250 - i * 90, 720, 0.14, 'sawtooth', 0.075 * v, d + o, { lowpass: 2600, q: 4 }));
        break;
      default: // clown horn
        playSoftTone(300, 285, 0.13, 'square', 0.09 * v, d, { lowpass: 1000, q: 3 });
        playSoftTone(220, 190, 0.26, 'square', 0.1 * v, d + 0.16, { lowpass: 900, q: 3 });
    }
  }

  function playSleigh() {
    // Jingling harness bells over a rising whoosh
    playWarmNoise(0.7, 700, 0.2, 'bandpass', 0, { freqEndMult: 2.6, q: 1.0, attack: 0.03 });
    if (awake()) for (let i = 0; i < 12; i++) playDrum('jingle', ctx.currentTime + i * 0.11, i % 4 === 0 ? 0.3 : 0.18, sfxGain, i % 2 ? 1 : 0.94);
    duck(0.5, 0.8, 0.8);
    playWarmBell(783.99, 0.3, 0.1, 0.02, { octaveAmt: 0.2, send: 0.3 });
    playWarmBell(1046.5, 0.34, 0.1, 0.16, { octaveAmt: 0.2, send: 0.3 });
  }

  function playBlizzard() {
    playThump(140, 34, 0.7, 0.28);
    duck(0.3, 0.8, 1);
    playWarmNoise(1.3, 1300, 0.34, 'bandpass', 0, { freqEndMult: 0.45, q: 0.8, attack: 0.02 });
    [2093.0, 1864.66, 1567.98, 1244.51, 1046.5].forEach((n, i) => {
      playWarmBell(n, 0.3, 0.08, i * 0.06, { pitchEnd: n * 0.8, octaveAmt: 0.15, send: 0.34 });
    });
  }

  function playStarActivate() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
    notes.forEach((n, i) => {
      playWarmBell(n, 0.28, 0.115, i * 0.048, { octaveAmt: 0.22, send: 0.30 });
    });
    playWarmNoise(0.26, 2600, 0.055, 'bandpass', 0.06, { freqEndMult: 1.7, q: 1.0 });
  }

  /** Sprouts have consequences. */
  function playParp(volume = 1) {
    if (!awake()) return;
    const now = ctx.currentTime;
    const len = 0.62;
    const osc = ctx.createOscillator();
    const flutter = ctx.createOscillator();
    const flutterGain = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.linearRampToValueAtTime(152, now + len * 0.35);
    osc.frequency.exponentialRampToValueAtTime(74, now + len);
    flutter.type = 'square';
    flutter.frequency.setValueAtTime(31, now);
    flutter.frequency.linearRampToValueAtTime(19, now + len);
    flutterGain.gain.value = 24;
    lp.type = 'lowpass';
    lp.frequency.value = 1100;
    lp.Q.value = 5;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.2 * volume * level, now + 0.03);
    g.gain.setValueAtTime(0.2 * volume * level, now + len * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0008, now + len);
    flutter.connect(flutterGain).connect(osc.frequency);
    osc.connect(lp).connect(g).connect(sfxGain);
    osc.start(now);
    flutter.start(now);
    osc.stop(now + len + 0.05);
    flutter.stop(now + len + 0.05);
  }

  /** The noise that goes with each kind of slapstick. */
  function playGag(cause, volume = 1) {
    if (cause === 'snow') {
      playWarmNoise(0.32, 1700, 0.95 * volume, 'lowpass', 0, { freqEndMult: 0.3, q: 0.7 });
      playSoftTone(420, 200, 0.16, 'triangle', 0.3 * volume, 0.14);
    } else if (cause === 'gift') {
      playWarmNoise(0.34, 3800, 0.22 * volume, 'highpass', 0, { freqEndMult: 1.4, q: 0.6 });
      [523.25, 659.25, 783.99].forEach((f, i) => playWarmBell(f, 0.2, 0.18 * volume, 1.4 + i * 0.07));
    } else if (cause === 'bell') {
      [660, 1320, 1985].forEach((f, i) => playSoftTone(f, f * 0.995, 1.1 - i * 0.25, 'sine', (0.17 / (i + 1)) * volume, 0));
      playSoftTone(120, 460, 0.4, wave(1, 0.5, 0.3), 0.15 * volume, 0.85); // boing
    } else if (cause === 'blizzard') {
      [1567.98, 2093, 2637].forEach((f, i) => playSoftTone(f, f, 0.24, 'sine', 0.13 * volume, i * 0.05));
    } else if (cause === 'sprout') {
      playParp(0.8 * volume);
    } else if (cause === 'star') {
      playSoftTone(220, 990, 0.5, 'triangle', 0.24 * volume, 0);
      playThump(150, 50, 0.24, 0.22 * volume, 0.9);
    }
  }

  /** A cheeky "got them". */
  function playGotcha() {
    [783.99, 1046.5, 1318.51].forEach((f, i) => playSoftTone(f * key, f * key, 0.14, 'square', 0.07, i * 0.075, { lowpass: 2600 }));
  }

  function playHit() {
    // Punchy warm comedic bonk
    playThump(190, 48, 0.26, 0.3);
    playSoftTone(660, 240, 0.16, 'triangle', 0.3, 0, { attack: 0.003 });
    playWarmNoise(0.24, 1700, 0.6, 'bandpass', 0, { freqEndMult: 0.4, q: 0.6, attack: 0.002 });
    duck(0.3, 0.45, 0.8);

    // Classic playful gentle downward spin whistle
    if (awake()) {
      const now = ctx.currentTime + 0.045;
      const osc = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const g = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(860, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.42);

      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(14, now);
      lfoGain.gain.setValueAtTime(26, now);
      lfoGain.gain.exponentialRampToValueAtTime(6, now + 0.42);

      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.125 * level, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0005, now + 0.44);

      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      osc.connect(g);
      connectWithSend(g, sfxGain, 0.18);

      osc.start(now);
      lfo.start(now);
      osc.stop(now + 0.47);
      lfo.stop(now + 0.47);
    }
  }

  function playWallBump() {
    playThump(150, 70, 0.13, 0.2);
    playWarmNoise(0.12, 1300, 0.5, 'bandpass', 0, { freqEndMult: 0.5, q: 0.8, attack: 0.002 });
  }

  function playCountdown(step) {
    // step: 3, 2, 1, or 0 (GO!)
    if (step > 0) {
      playWarmBell(523.25, 0.26, 0.2, 0, { octaveAmt: 0.4, send: 0.2 });
      playWarmBell(261.63, 0.2, 0.12, 0, { octaveAmt: 0.5, send: 0 });
    } else {
      playThump(146.83, 60, 0.26, 0.2);
      [523.25, 783.99, 1046.5, 1318.51].forEach((f, i) => playWarmBell(f, 0.6 - i * 0.05, 0.15, i * 0.012, { octaveAmt: 0.35, send: 0.3 }));
      playSoftTone(523.25 * key, 1046.5 * key, 0.3, 'sawtooth', 0.05, 0, { attack: 0.02, lowpass: 2400, send: 0.2 });
    }
  }

  function playLap(finalLap = false) {
    if (finalLap) {
      // Klaxon first, then the bells: you should know about this one without looking
      duck(0.12, 0.95, 0.5);
      [0, 0.17, 0.34].forEach((d) => {
        playSoftTone(523.25 * key, 523.25 * key, 0.13, 'square', 0.09, d, { lowpass: 2200 });
        playSoftTone(659.25 * key, 659.25 * key, 0.13, 'square', 0.075, d, { lowpass: 2200 });
      });
      [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98].forEach((n, i) => playWarmBell(n, i === 5 ? 0.5 : 0.16, 0.16, 0.5 + i * 0.072, { octaveAmt: 0.25, send: 0.3 }));
    } else {
      duck(0.5, 0.25, 0.4);
      [523.25, 783.99, 1046.5].forEach((n, i) => playWarmBell(n, 0.26, 0.17, i * 0.078, { octaveAmt: 0.25, send: 0.3 }));
    }
  }

  // Warm Nintendo-style UI & overtake micro-chimes
  function playUiClick() {
    playWoodPop(520, 0.045, 0.11, 0);
    playSoftTone(1046.5, 1046.5, 0.06, 'sine', 0.05, 0.008, { attack: 0.003, send: 0.12 });
  }

  function playUiSelect() {
    playWarmBell(587.33, 0.14, 0.11, 0, { octaveAmt: 0.2, send: 0.18 });
    playWarmBell(880.0, 0.20, 0.115, 0.045, { octaveAmt: 0.22, send: 0.22 });
  }

  function playUiBack() {
    playWarmBell(523.25, 0.12, 0.095, 0, { octaveAmt: 0.16, send: 0.15 });
    playWarmBell(392.0, 0.16, 0.09, 0.042, { octaveAmt: 0.14, send: 0.16 });
  }

  function playUiToggle(isOn = true) {
    if (isOn) {
      playWarmBell(523.25, 0.12, 0.105, 0, { octaveAmt: 0.2, send: 0.18 });
      playWarmBell(783.99, 0.20, 0.115, 0.045, { octaveAmt: 0.22, send: 0.24 });
    } else {
      playWarmBell(659.25, 0.12, 0.09, 0, { octaveAmt: 0.15, send: 0.16 });
      playWarmBell(440.0, 0.18, 0.085, 0.045, { octaveAmt: 0.14, send: 0.16 });
    }
  }

  function playUiStart() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      playWarmBell(f, i === notes.length - 1 ? 0.42 : 0.20, 0.125 - i * 0.008, i * 0.042, {
        octaveAmt: 0.24,
        send: 0.30,
      });
    });
  }

  function playLanternNote(step = 1) {
    if (!awake()) return;
    const notes = [523.25, 659.25, 783.99]; // C5 -> E5 -> G5 warm brass bell phrase
    const freq = notes[Math.max(0, Math.min(2, step - 1))];
    playWarmBell(freq, step >= 3 ? 0.48 : 0.30, 0.145, 0, { octaveAmt: 0.25, send: 0.32 });
    if (step >= 3) {
      playWarmBell(1046.5, 0.65, 0.135, 0.06, { octaveAmt: 0.22, send: 0.38 });
      playWarmBell(659.25, 0.55, 0.10, 0.03, { octaveAmt: 0.18, send: 0.28 });
    }
  }

  /** One note of the giant piano, as a kart rolls over the key. */
  function playPianoKey(freq) {
    if (!awake()) return;
    playWarmBell(freq, 0.42, 0.13, 0, { octaveAmt: 0.3, send: 0.2 });
  }

  /** Up a place. Taking the lead gets a fanfare of its own. */
  let placeMs = 0;
  function playOvertake(rank = 2) {
    if (nowMs() - placeMs < 900 && rank !== 1) return; // two karts swapping noses
    placeMs = nowMs();
    playWarmNoise(0.24, 900, 0.14, 'bandpass', 0, { freqEndMult: 2.4, q: 0.9, attack: 0.03 });
    if (rank === 1) {
      duck(0.5, 0.35, 0.5);
      [783.99, 1046.5, 1318.51, 1567.98].forEach((f, i) => {
        playWarmBell(f, i === 3 ? 0.5 : 0.14, 0.15, i * 0.07, { octaveAmt: 0.3, send: 0.3 });
        playSoftTone((f / 2) * key, (f / 2) * key, i === 3 ? 0.4 : 0.12, 'sawtooth', 0.04, i * 0.07, { attack: 0.01, lowpass: 2000 });
      });
    } else {
      playWarmBell(783.99, 0.12, 0.12, 0, { octaveAmt: 0.25, send: 0.2 });
      playWarmBell(1046.5, 0.24, 0.13, 0.06, { octaveAmt: 0.25, send: 0.3 });
    }
  }

  /** Down a place: two glum notes, quieter than going up. */
  function playOvertaken() {
    if (nowMs() - placeMs < 900) return;
    placeMs = nowMs();
    playSoftTone(523.25 * key, 493.88 * key, 0.14, 'triangle', 0.12, 0, { send: 0.1 });
    playSoftTone(392 * key, 349.23 * key, 0.24, 'triangle', 0.12, 0.12, { send: 0.2 });
  }

  /** Fanfare over the map's title card, in the map's own key. */
  function playShowIntro() {
    const line = (TRACK_THEMES[currentTheme] || TRACK_THEMES.toyshop).fanfare;
    line.forEach(([note, d], i) => {
      const f = noteHz(note);
      const len = i === line.length - 1 ? 0.9 : 0.22;
      playSoftTone(f, f, len, 'triangle', 0.14, d, { attack: 0.012, send: 0.3 });
      playSoftTone(f / 2, f / 2, len, 'sawtooth', 0.06, d, { attack: 0.012, lowpass: 1900 });
    });
  }

  function playFirework(volume = 1) {
    playThump(130, 40, 0.36, 0.16 * volume);
    playWarmNoise(0.6, 2600, 0.55 * volume, 'bandpass', 0.03, { freqEndMult: 0.35, q: 0.6, attack: 0.004 });
    for (let i = 0; i < 4; i++) playWarmNoise(0.03, 3000 + i * 500, 0.12 * volume, 'bandpass', 0.22 + i * 0.07 + Math.random() * 0.03, { q: 2, attack: 0.002 });
  }

  /** Builds for `len` seconds, then a cymbal. */
  function playDrumroll(len = 1.6) {
    if (!awake()) return;
    const n = Math.floor(len / 0.06);
    for (let i = 0; i < n; i++) playDrum('snare', ctx.currentTime + i * 0.06, 0.12 + 0.34 * (i / n) ** 1.5, sfxGain, i % 2 ? 1 : 1.06);
    playWarmNoise(1.1, 4200, 0.3, 'highpass', len, { q: 0.5, usePink: false, attack: 0.003 });
  }

  /** The audience at the prize-giving: 'cheer', 'aww' or 'ooh'. */
  function playCrowd(what = 'cheer') {
    if (!awake()) return;
    if (what === 'cheer') {
      playWarmNoise(1.7, 1500, 0.3, 'bandpass', 0, { freqEndMult: 0.7, q: 0.5, attack: 0.18 });
      for (let i = 0; i < 9; i++) {
        const f = 330 + ((i * 131) % 420);
        playSoftTone(f, f * (1.35 + (i % 3) * 0.2), 0.35 + (i % 4) * 0.12, 'sawtooth', 0.035, i * 0.07, { attack: 0.06, lowpass: 1700, q: 2 });
      }
      for (let i = 0; i < 16; i++) playWarmNoise(0.03, 1500 + ((i * 613) % 1400), 0.22, 'bandpass', 0.2 + i * 0.08 + Math.random() * 0.05, { q: 1.5, attack: 0.002 });
      return;
    }
    const sad = what === 'aww';
    [262, 311, 349, 392, 466, 523].forEach((f, i) => playSoftTone(f * (sad ? 1.12 : 0.85), f * (sad ? 0.74 : 1.3), sad ? 1.3 : 0.6, 'sawtooth', 0.05, i * 0.03, { attack: 0.12, lowpass: sad ? 820 : 640, q: 2.5 }));
  }

  /** Something going into a very large cup of tea. */
  function playPlop() {
    playSoftTone(720, 190, 0.12, 'sine', 0.3, 0, { attack: 0.003 });
    playSoftTone(240, 760, 0.16, 'sine', 0.24, 0.12, { attack: 0.01 });
    playWarmNoise(0.35, 900, 0.25, 'bandpass', 0.02, { freqEndMult: 2, q: 0.8 });
  }

  /** Stops the race music dead, plays you over the line, then the menu tune picks up. */
  function playFinish(isWinner = false) {
    if (!awake()) return;
    const beat = 0.125;
    const line = isWinner
      ? [[523.25, 0], [523.25, 1], [523.25, 2], [659.25, 3], [783.99, 5], [659.25, 6], [783.99, 7], [1046.5, 8]]
      : [[392, 0], [440, 1], [523.25, 2], [659.25, 4], [523.25, 6]];
    line.forEach(([f, at], i) => {
      const len = i === line.length - 1 ? 1.3 : 0.24;
      playWarmBell(f, len, 0.16, at * beat, { octaveAmt: 0.35, send: 0.3 });
      playSoftTone((f / 2) * key, (f / 2) * key, len * 0.9, 'sawtooth', isWinner ? 0.07 : 0.045, at * beat, { attack: 0.012, lowpass: isWinner ? 2400 : 1500, send: 0.1 });
    });
    const end = line[line.length - 1][1] * beat;
    const chord = isWinner ? [523.25, 659.25, 783.99, 1318.51] : [329.63, 392, 523.25];
    chord.forEach((f) => playSoftTone(f * key, f * key, 1.5, 'triangle', 0.06, end, { attack: 0.02, send: 0.3 }));
    if (isWinner) {
      playThump(130, 65, 0.4, 0.22, end);
      for (let i = 0; i < 9; i++) playDrum('jingle', ctx.currentTime + end + i * 0.125, 0.24 - i * 0.015, sfxGain);
      playDrum('snare', ctx.currentTime + end, 0.5, sfxGain, 0.9);
    }
    startResultsMusic(end + 1.7);
  }
  // -------------------------------------------------------------------------
  // The band
  // -------------------------------------------------------------------------
  const BASS_TONE = [1, 0.62, 0.46, 0.3, 0.18, 0.1]; // a phone plays everything here but the first
  /** How loud each part sits in each tune's voice. */
  const MIX = {
    box: { lead: 0.22, harmony: 0.1, bass: 0.16, chord: 0.05, arp: 0.05, kick: 0.5, snare: 0.32, shaker: 0.16, extra: 0.16 },
    fiddle: { lead: 0.3, harmony: 0.12, bass: 0.13, chord: 0.05, arp: 0.05, kick: 0.32, snare: 0.26, shaker: 0.15, extra: 0.24 },
    theremin: { lead: 0.115, harmony: 0.06, bass: 0.16, chord: 0.045, arp: 0.055, kick: 0.5, snare: 0.32, shaker: 0.16, extra: 0.1 },
    bells: { lead: 0.16, harmony: 0, bass: 0.18, chord: 0.05, arp: 0, kick: 0.5, snare: 0.32, shaker: 0.16, extra: 0.2 },
    rhodes: { lead: 0.2, harmony: 0.09, bass: 0.16, chord: 0.045, arp: 0.055, kick: 0.26, snare: 0.2, shaker: 0.1, extra: 0.1 },
  };

  function playMusicTone(f, time, len, vol, shape, attack, send, lowpass = null) {
    playSoftTone(f, f, len, shape, vol, 0, { attack, send, lowpass, dest: musicGain, startTime: time });
  }

  /** All the notes of a chord share one filter and one envelope. */
  function playMusicChord(freqs, shift, time, duration, vol, cutoff) {
    if (!takeVoice(time, time + duration)) return;
    const g = ctx.createGain();
    envelope(g, vol, time, Math.min(duration * 0.35, 0.016), duration);
    connectWithSend(g, musicGain, 0.15);
    const tone = filter('lowpass', cutoff, 0.6, g);
    freqs.forEach((f, i) => {
      const osc = oscillator(i % 2 ? 'sine' : 'triangle', f * shift, tone);
      osc.start(time);
      osc.stop(time + duration + 0.03);
    });
  }

  let slideFrom = 0;
  function playTheremin(freq, time, dur, vol) {
    if (!takeVoice(time, time + dur)) return;
    const g = ctx.createGain();
    // A little second and third harmonic: a pure whistle this long is hard on the ears
    const osc = oscillator(wave(1, 0.3, 0.12), freq, g);
    osc.frequency.setValueAtTime(slideFrom || freq, time);
    osc.frequency.exponentialRampToValueAtTime(freq, time + 0.09);
    slideFrom = freq;
    const depth = gain(0, osc.frequency);
    depth.gain.setValueAtTime(0, time);
    depth.gain.linearRampToValueAtTime(freq * 0.013, time + dur * 0.5);
    const wobble = oscillator('sine', 6.2, depth);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.05);
    g.gain.setValueAtTime(vol, time + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0004, time + dur);
    connectWithSend(g, musicGain, 0.3);
    for (const o of [osc, wobble]) {
      o.start(time);
      o.stop(time + dur + 0.03);
    }
  }

  function playLeadNote(voice, freq, time, dur, vol) {
    if (voice === 'box') {
      playMusicTone(freq, time, dur, vol, wave(1, 0.3, 0.1), 0.003, 0.3);
      playMusicTone(freq * 4, time, dur * 0.35, vol * 0.16, 'sine', 0.002, 0.2); // the tink of the comb
    } else if (voice === 'fiddle') {
      playMusicTone(freq, time, dur, vol, 'sawtooth', 0.014, 0.2, 2900);
    } else if (voice === 'theremin') playTheremin(freq, time, dur, vol);
    else playMusicTone(freq, time, dur, vol, wave(1, voice === 'bells' ? 0.35 : 0.24, 0.08), voice === 'bells' ? 0.005 : 0.012, 0.3);
  }

  function currentTune() {
    if (musicMode === 'menu') return MENU_THEME;
    return starMusicMode ? STAR_THEME : TRACK_THEMES[currentTheme] || TRACK_THEMES.toyshop;
  }

  /** @param quiet the bare bones, for the flyover before the race */
  function scheduleStep(tune, stepIndex, time, stepSec, quiet) {
    const partLen = tune.parts.A.lead.length;
    const [name, octave, playingParts] = tune.form[Math.floor(stepIndex / partLen) % tune.form.length];
    const part = tune.parts[name];
    const step = stepIndex % partLen;
    const beat = step % 16;
    const pushing = finalLapMode && musicMode === 'race';
    const has = (p) => (quiet ? 'at'.includes(p) : playingParts.includes(p) || (pushing && 'kst'.includes(p)));
    const shift = pushing && !starMusicMode ? FINAL_LAP_KEY : 1;
    const mix = MIX[tune.voice];
    const t = step % 2 ? time + stepSec * tune.swing : time;

    const lead = part.lead[step];
    if (lead && has('l')) playLeadNote(tune.voice, lead * shift * 2 ** octave, t, stepSec * tune.leadLen, mix.lead);
    if (part.harmony?.[step] && has('h')) {
      playMusicTone(part.harmony[step] * shift * 2 ** octave, t, stepSec * Math.min(3, tune.leadLen), mix.harmony, wave(1, 0.3, 0.1), 0.012, 0.2);
    }
    if (part.arp?.[step] && has('a')) playMusicTone(part.arp[step] * shift, t, stepSec * 1.6, mix.arp, wave(1, 0.2), 0.005, 0.3);
    if (part.bass[step] && has('b')) playMusicTone(part.bass[step] * shift, t, stepSec * (musicMode === 'menu' ? 3.4 : 1.8), mix.bass, wave(...BASS_TONE), 0.005, 0, 1400);
    if (tune.chordHits.includes(beat) && has('c')) {
      playMusicChord(part.barChords[step >> 4], shift, t, stepSec * tune.chordLen, mix.chord, tune.chordCutoff);
    }
    if (tune.kickSteps.includes(beat) && has('k')) playDrum('kick', t, mix.kick);
    if (tune.snareSteps.includes(beat) && has('s')) playDrum('snare', t, mix.snare);
    // The last bar of each half gets a little fill
    if (has('s') && !quiet && step >> 4 === part.barChords.length - 1 && (beat === 13 || beat === 14)) playDrum('snare', t, mix.snare * (beat === 14 ? 0.8 : 0.5));
    if (beat % 2 === 0 && has('t')) playDrum('shaker', t, mix.shaker * (beat % 4 === 2 ? 1 : 0.6));
    if (tune.extraSteps.includes(beat) && has('x')) playDrum(tune.extra, t, mix.extra * (beat % 8 === 0 ? 1 : 0.7), musicGain, tune.extra === 'tock' && beat % 8 ? 0.84 : 1);
  }

  function schedulerTick() {
    if (!musicRunning) return;
    watchClock();
    const quiet = musicMode === 'race' && !racingAudioActive;
    const canPlay = musicMode === 'menu' || (musicMode === 'race' && (racingAudioActive || introActive));
    if (!ctx || ctx.state !== 'running' || muted || !musicEnabled || !canPlay) {
      if (ctx) nextNoteTime = ctx.currentTime + 0.05;
      return;
    }

    // The race proper starts from the top, whatever the flyover was playing
    const tune = currentTune();
    const id = `${tune.voice}${quiet ? '?' : ''}`;
    if (id !== playing) {
      playing = id;
      musicStep = 0;
      slideFrom = 0;
    }
    key = musicMode !== 'race' ? 1 : (currentTheme === 'dechmont' && !starMusicMode ? 2 ** (-5 / 12) : 1) * (finalLapMode && !starMusicMode ? FINAL_LAP_KEY : 1);

    const now = ctx.currentTime;
    // Prevent catch-up note bursts after tab pause / backgrounding
    if (nextNoteTime < now - 0.1) nextNoteTime = now + 0.04;

    const stepSec = 60 / (tune.bpm * (finalLapMode && musicMode === 'race' && !starMusicMode ? FINAL_LAP_TEMPO : 1)) / 4;
    while (nextNoteTime < now + LOOKAHEAD) {
      scheduleStep(tune, musicStep, Math.max(now, nextNoteTime), stepSec, quiet);
      nextNoteTime += stepSec;
      musicStep++;
    }
  }

  function setTrackTheme(trackId) {
    currentTheme = TRACK_THEMES[trackId] ? trackId : 'toyshop';
  }

  function setMusicState(state = {}) {
    if (!state || typeof state !== 'object') return;
    if (typeof state.finalLap === 'boolean') finalLapMode = state.finalLap;
    if (typeof state.starActive === 'boolean') starMusicMode = state.starActive;
  }

  function play(mode, delay = 0.06) {
    if (musicMode !== mode || !musicRunning) playing = '';
    musicMode = mode;
    if (ctx) {
      nextNoteTime = ctx.currentTime + delay;
      // Undo whatever the finish did to the volume
      for (const g of [musicDuck.gain, musicEcho.gain]) {
        g.cancelScheduledValues(ctx.currentTime);
        g.setTargetAtTime(1, ctx.currentTime, 0.02);
      }
    }
    if (musicRunning) return;
    musicRunning = true;
    if (typeof window !== 'undefined') schedulerTimer = window.setInterval(schedulerTick, SCHEDULER_MS);
  }

  function startMenuMusic() {
    if (musicMode === 'menu' && musicRunning) return; // called on every tap in the menus
    play('menu');
  }

  function startMusic() {
    play('race');
  }

  /** Cut the race music for the fanfare, then relax into the menu tune. */
  function startResultsMusic(delay) {
    play('menu', delay);
    const now = ctx.currentTime;
    for (const g of [musicDuck.gain, musicEcho.gain]) {
      g.cancelScheduledValues(now);
      g.setTargetAtTime(0, now, 0.03);
      g.setValueAtTime(1, now + delay - 0.02);
    }
  }

  function stopMusic() {
    musicMode = 'off';
    musicRunning = false;
    if (schedulerTimer !== null) {
      if (typeof window !== 'undefined') {
        window.clearInterval(schedulerTimer);
      }
      schedulerTimer = null;
    }
  }

  const effects = {
    playHop, playLand, playDriftTier, playBoost, playCocoaBoost, playMushroomBounce, playAbyssFall, playLakituRescue, playBoostRing,
    playRocketStart, playTrick, playCoin, playSlipstream, playItemPickup, playShieldBlock, playBlueShellLaunch, playBlueShellWarning,
    playBlueShellImpact, playRouletteTick, playItemAward, playSnowballThrow, playBaubleDrop, playStarActivate, playVoice, playKartNoise,
    playSleigh, playBlizzard, playHit, playParp, playShowIntro, playFirework, playDrumroll, playCrowd, playPlop, playGag, playGotcha, playWallBump,
    playCountdown, playLap, playFinish, playUiClick, playUiSelect, playUiBack, playUiToggle, playUiStart, playOvertake, playOvertaken,
    playLanternNote, playPianoKey,
  };
  for (const [name, fn] of Object.entries(effects)) {
    effects[name] = (...args) => {
      const was = level;
      level = LEVELS[name] ?? 1;
      try {
        fn(...args);
      } finally {
        level = was;
      }
    };
  }

  return {
    unlock,
    handleVisibilityChange,
    setMuted,
    isMuted: () => muted,
    setMusicEnabled,
    isMusicEnabled: () => musicEnabled,
    updateEngine,
    updateCountdownRev,
    ...effects,
    setTrackTheme,
    setMusicState,
    startMenuMusic,
    startMusic,
    stopMusic,
  };
}
