/**
 * Warm, Musical, Nintendo-Arcade Pure Web Audio API Synthesizer for West Lothian Cup.
 *
 * Architecture:
 * - Warmth & Dynamics Master Chain: sfxGain / musicGain -> highshelf (-4dB @ 5500Hz)
 *   -> DynamicsCompressorNode -> masterGain (0.58) -> destination, plus a gentle
 *   lowpass-filtered slapback echo send for bells, chimes, Rhodes lead & harp arps.
 * - Cozy Purring Kart Engine: Soft sine sub-purr (52-125Hz) + deeply lowpassed warm
 *   triangle (170-380Hz, Q=0.8) at polite volume (0.032-0.055), zero sawtooth buzz,
 *   and soft pink-noise drift glide (0.025-0.038).
 * - Sample-Accurate Lookahead Music Sequencer: 105ms lookahead on ctx.currentTime
 *   driven by a lightweight 30ms scheduler tick (zero setInterval groove jitter!).
 * - 3 Catchy Original Mario Kart-Style Themes (8-bar loops, zero harsh square waves):
 *     'toyshop'   - Livi Toy Night (music box, C major)
 *     'sisters'   - The Five Sisters (fiddle reel, A minor)
 *     'dechmont'  - The Dechmont Incident (theremin, E minor)
 *   Plus 1.12x Final Lap tempo boost and sparkling Star Power arpeggio theme!
 */
export function createAudioEngine() {
  let ctx = null;
  let masterGain = null;
  let warmthFilter = null;
  let compressor = null;
  let sfxGain = null;
  let musicGain = null;
  let fxSend = null;
  let echoDelay = null;
  let echoFilter = null;
  let echoFeedback = null;
  let echoWet = null;

  // Cozy purring kart engine nodes
  let engineSubOsc = null;
  let engineSubGain = null;
  let engineTriOsc = null;
  let engineTriGain = null;
  let engineOvertoneOsc = null;
  let engineOvertoneGain = null;
  let engineFilter = null;
  let engineGain = null;

  // Ultra-soft drift tire glide (pink noise)
  let driftNoiseNode = null;
  let driftFilter = null;
  let driftGain = null;

  let muted = false;
  let musicEnabled = true;
  let racingAudioActive = false;
  let musicMode = 'off'; // 'off' | 'menu' | 'race'

  // Lookahead sequencer state
  let musicRunning = false;
  let schedulerTimer = null;
  let nextNoteTime = 0;
  let musicStep = 0;
  let lastThemeKey = '';
  let currentTheme = 'toyshop';
  let finalLapMode = false;
  let starMusicMode = false;

  const LOOKAHEAD_SEC = 0.105;
  const SCHEDULER_INTERVAL_MS = 30;
  const MASTER_LEVEL = 0.58;
  const MUSIC_LEVEL = 0.36;
  const SFX_LEVEL = 0.84;

  // Track countdown rev activity so updateEngine(racer, false) doesn't fight updateCountdownRev
  let lastCountdownRevMs = 0;

  // Auto-pitch fallback if playRouletteTick() is called without explicit progress
  let lastRouletteTickMs = 0;
  let autoRouletteStep = 0;

  // Noise buffers: warm pink noise (whooshes, drifts, snares) + white noise (tiny shaker)
  let pinkNoiseBuffer = null;
  let whiteNoiseBuffer = null;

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

  function ensureInit() {
    if (ctx) {
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return true;
    }

    if (typeof window === 'undefined') return false;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;

    try {
      ctx = new AudioCtx();
      pinkNoiseBuffer = createPinkNoiseBuffer(ctx, 2.0);
      whiteNoiseBuffer = createWhiteNoiseBuffer(ctx, 1.0);

      // Master output bus with warm high-shelf & smooth dynamics compressor
      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : MASTER_LEVEL;
      masterGain.connect(ctx.destination);

      compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 20;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.008;
      compressor.release.value = 0.18;
      compressor.connect(masterGain);

      warmthFilter = ctx.createBiquadFilter();
      warmthFilter.type = 'highshelf';
      warmthFilter.frequency.value = 5500;
      warmthFilter.gain.value = -4.0;
      warmthFilter.connect(compressor);

      sfxGain = ctx.createGain();
      sfxGain.gain.value = SFX_LEVEL;
      sfxGain.connect(warmthFilter);

      musicGain = ctx.createGain();
      musicGain.gain.value = musicEnabled ? MUSIC_LEVEL : 0;
      musicGain.connect(warmthFilter);

      // Soft warm slapback echo send for Rhodes lead, bells, coin & harp chimes
      fxSend = ctx.createGain();
      fxSend.gain.value = 1.0;

      echoDelay = ctx.createDelay(0.6);
      echoDelay.delayTime.value = 0.21;

      echoFilter = ctx.createBiquadFilter();
      echoFilter.type = 'lowpass';
      echoFilter.frequency.value = 2300;
      echoFilter.Q.value = 0.5;

      echoFeedback = ctx.createGain();
      echoFeedback.gain.value = 0.19;

      echoWet = ctx.createGain();
      echoWet.gain.value = 0.16;

      fxSend.connect(echoDelay);
      echoDelay.connect(echoFilter);
      echoFilter.connect(echoFeedback);
      echoFeedback.connect(echoDelay);
      echoFilter.connect(echoWet);
      echoWet.connect(warmthFilter);

      // Cozy Soft Purring Kart Engine (Sine sub-purr + deeply lowpassed warm triangle)
      engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 210;
      engineFilter.Q.value = 0.8;

      engineGain = ctx.createGain();
      engineGain.gain.value = 0.0001;

      engineSubOsc = ctx.createOscillator();
      engineSubOsc.type = 'sine';
      engineSubOsc.frequency.value = 56;
      engineSubGain = ctx.createGain();
      engineSubGain.gain.value = 0.68;

      engineTriOsc = ctx.createOscillator();
      engineTriOsc.type = 'triangle';
      engineTriOsc.frequency.value = 64;
      engineTriGain = ctx.createGain();
      engineTriGain.gain.value = 0.42;

      engineOvertoneOsc = ctx.createOscillator();
      engineOvertoneOsc.type = 'sine';
      engineOvertoneOsc.frequency.value = 128;
      engineOvertoneGain = ctx.createGain();
      engineOvertoneGain.gain.value = 0.14;

      engineSubOsc.connect(engineSubGain);
      engineSubGain.connect(engineFilter);
      engineTriOsc.connect(engineTriGain);
      engineTriGain.connect(engineFilter);
      engineOvertoneOsc.connect(engineOvertoneGain);
      engineOvertoneGain.connect(engineFilter);

      engineFilter.connect(engineGain);
      engineGain.connect(sfxGain);

      engineSubOsc.start();
      engineTriOsc.start();
      engineOvertoneOsc.start();

      // Ultra-Soft Drift Tire Glide (pink noise through gentle mid-low bandpass)
      driftNoiseNode = ctx.createBufferSource();
      driftNoiseNode.buffer = pinkNoiseBuffer;
      driftNoiseNode.loop = true;

      driftFilter = ctx.createBiquadFilter();
      driftFilter.type = 'bandpass';
      driftFilter.frequency.value = 700;
      driftFilter.Q.value = 1.05;

      driftGain = ctx.createGain();
      driftGain.gain.value = 0.0001;

      driftNoiseNode.connect(driftFilter);
      driftFilter.connect(driftGain);
      driftGain.connect(sfxGain);
      driftNoiseNode.start();

      return true;
    } catch (_) {
      return false;
    }
  }

  function unlock() {
    // Without this an iPhone with its ring switch off plays the whole game in silence
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
    if (!ensureInit() || !ctx) return;
    // iOS Safari unlock: play a silent 1-sample buffer inside user gesture if not yet running
    if (ctx.state !== 'running') {
      try {
        const silentBuf = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = silentBuf;
        src.connect(ctx.destination);
        src.start(0);
      } catch (_) {}
      ctx.resume().catch(() => {});
    }
  }

  function handleVisibilityChange(hidden) {
    if (!ctx) return;
    if (hidden) {
      if (ctx.state === 'running') {
        ctx.suspend().catch(() => {});
      }
    } else if (!muted) {
      ctx.resume().catch(() => {});
    }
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

  // -------------------------------------------------------------------------
  // Continuous Soft Purring Kart Engine & Countdown Revving
  // -------------------------------------------------------------------------
  function smoothstep(edge0, edge1, x) {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  }

  function computeGearModulatedRpm(spdRatio) {
    const g1 = spdRatio * 1.08;
    const g2 = 0.34 + (spdRatio - 0.38) * 0.96;
    const g3 = 0.66 + (spdRatio - 0.78) * 0.88;

    const blend12 = smoothstep(0.35, 0.42, spdRatio);
    const blend23 = smoothstep(0.75, 0.83, spdRatio);

    const lowMid = g1 + (g2 - g1) * blend12;
    return Math.max(0, Math.min(1.25, lowMid + (g3 - lowMid) * blend23));
  }

  function updateCountdownRev(revAmount = 0) {
    if (!ctx || !engineGain) return;
    const now = ctx.currentTime;
    lastCountdownRevMs = (typeof performance !== 'undefined' ? performance.now() : Date.now());

    const rev = Math.max(0, Math.min(1.4, revAmount || 0));
    const purr = rev > 0.82 ? Math.sin(now * 42) * 2.2 * Math.min(1, (rev - 0.82) * 3) : 0;
    const baseFreq = 54 + Math.min(1.2, rev) * 58 + purr; // 54Hz -> ~124Hz cozy purr

    engineSubOsc.frequency.setTargetAtTime(Math.max(52, baseFreq * 0.92), now, 0.045);
    engineTriOsc.frequency.setTargetAtTime(baseFreq, now, 0.045);
    engineOvertoneOsc.frequency.setTargetAtTime(baseFreq * 1.996, now, 0.045);
    engineFilter.frequency.setTargetAtTime(175 + Math.min(1.2, rev) * 185, now, 0.05);
    engineGain.gain.setTargetAtTime(0.030 + Math.min(1.15, rev) * 0.025, now, 0.05);
    driftGain.gain.setTargetAtTime(0.0001, now, 0.05);
  }

  function updateEngine(racer, active) {
    const wasActive = racingAudioActive;
    racingAudioActive = Boolean(active);
    if (!ctx || !engineGain) return;
    const now = ctx.currentTime;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();

    if (racingAudioActive && !wasActive && musicRunning) {
      nextNoteTime = now + 0.04;
    }

    if (!racingAudioActive || !racer) {
      if (racer && ((racer.rocketRev || 0) > 0.02 || nowMs - lastCountdownRevMs < 120)) {
        if ((racer.rocketRev || 0) > 0.02 && nowMs - lastCountdownRevMs >= 120) {
          updateCountdownRev(racer.rocketRev);
        }
        return;
      }
      engineGain.gain.setTargetAtTime(0.0001, now, 0.09);
      driftGain.gain.setTargetAtTime(0.0001, now, 0.07);
      return;
    }

    const spdRatio = Math.min(1.4, Math.abs(racer.speed || 0) / 48);
    const gearRpm = computeGearModulatedRpm(spdRatio);
    const boostPitch = (racer.boostTimer > 0 || racer.starTimer > 0) ? 1.12 : 1.0;
    const airBonus = (racer.airY || 0) > 0.25 ? 1.04 : 1.0;

    // Gentle purring pitch window: 52Hz - 125Hz (boost slightly above stays deeply lowpassed & warm)
    const subFreq = Math.min(125, Math.max(52, (52 + gearRpm * 52) * boostPitch * airBonus));
    const triFreq = Math.min(138, Math.max(56, (56 + gearRpm * 62) * boostPitch * airBonus));
    const cutoff = Math.min(380, Math.max(170, 170 + gearRpm * 165 + (boostPitch > 1 ? 38 : 0)));
    const targetVol = 0.032 + Math.min(1.0, spdRatio) * 0.023; // 0.032 - 0.055 cozy ceiling

    engineSubOsc.frequency.setTargetAtTime(subFreq, now, 0.06);
    engineTriOsc.frequency.setTargetAtTime(triFreq, now, 0.06);
    engineOvertoneOsc.frequency.setTargetAtTime(triFreq * 1.996, now, 0.06);
    engineFilter.frequency.setTargetAtTime(cutoff, now, 0.07);
    engineGain.gain.setTargetAtTime(targetVol, now, 0.07);

    const grounded = (racer.hopY || 0) < 0.05 && (racer.airY || 0) < 0.12;
    if (racer.drifting && grounded && (racer.spinTimer || 0) <= 0) {
      const tier = Math.min(3, Math.max(0, racer.driftTier || 0));
      const freq = 640 + tier * 95;
      const driftVol = 0.025 + Math.min(1, tier / 3) * 0.015; // 0.025 - 0.040 ultra-soft glide
      driftFilter.frequency.setTargetAtTime(freq, now, 0.06);
      driftGain.gain.setTargetAtTime(driftVol, now, 0.06);
    } else {
      driftGain.gain.setTargetAtTime(0.0001, now, 0.06);
    }
  }

  // -------------------------------------------------------------------------
  // Warm Click-Free Synthesis Primitives (Zero Sawtooth Buzz / Zero Screech)
  // -------------------------------------------------------------------------
  function connectWithSend(node, dest, sendAmount = 0) {
    node.connect(dest);
    if (sendAmount > 0 && fxSend) {
      const sendGain = ctx.createGain();
      sendGain.gain.value = sendAmount;
      node.connect(sendGain);
      sendGain.connect(fxSend);
    }
  }

  function playSoftTone(freqStart, freqEnd, duration, type = 'sine', vol = 0.16, delay = 0, opts = {}) {
    if (!ensureInit() || muted) return;
    const {
      attack = 0.006,
      lowpass = null,
      q = 0.7,
      send = 0,
      dest = sfxGain,
      startTime = null,
    } = opts;

    const now = startTime !== null ? startTime : ctx.currentTime + delay;
    const dur = Math.max(0.02, duration);
    const atk = Math.min(dur * 0.45, Math.max(0.003, attack));
    const f0 = Math.max(22, freqStart);
    const f1 = Math.max(22, freqEnd);

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, now);
    if (f1 !== f0) {
      osc.frequency.exponentialRampToValueAtTime(f1, now + dur);
    }

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, vol), now + atk);
    g.gain.exponentialRampToValueAtTime(0.0004, now + dur);

    if (lowpass) {
      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(lowpass, now);
      flt.Q.value = q;
      osc.connect(flt);
      flt.connect(g);
    } else {
      osc.connect(g);
    }

    connectWithSend(g, dest, send);
    osc.start(now);
    osc.stop(now + dur + 0.03);
  }

  /**
   * Warm Rhodes / Marimba voice: pure sine fundamental + gentle 2nd harmonic (0.18)
   * + optional whisper 3rd harmonic transient for acoustic wooden/tine clarity.
   */
  function playRhodes(freq, startTime, duration, vol = 0.14, dest = musicGain, opts = {}) {
    if (!freq || freq <= 0) return;
    const {
      attack = 0.012,
      send = 0.16,
      h2Ratio = 0.18,
      h3Ratio = 0.04,
      pitchEnd = null,
    } = opts;

    const dur = Math.max(0.04, duration);
    const atk = Math.min(dur * 0.4, Math.max(0.003, attack));

    // Fundamental sine
    const osc1 = ctx.createOscillator();
    const g1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, startTime);
    if (pitchEnd && pitchEnd !== freq) {
      osc1.frequency.exponentialRampToValueAtTime(Math.max(22, pitchEnd), startTime + dur);
    }
    g1.gain.setValueAtTime(0.0001, startTime);
    g1.gain.linearRampToValueAtTime(vol, startTime + atk);
    g1.gain.exponentialRampToValueAtTime(0.0004, startTime + dur);
    osc1.connect(g1);
    connectWithSend(g1, dest, send);
    osc1.start(startTime);
    osc1.stop(startTime + dur + 0.03);

    // Subtle warm 2nd harmonic
    if (h2Ratio > 0 && freq * 2 < 7500) {
      const osc2 = ctx.createOscillator();
      const g2 = ctx.createGain();
      const dur2 = dur * 0.72;
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(freq * 2, startTime);
      if (pitchEnd && pitchEnd !== freq) {
        osc2.frequency.exponentialRampToValueAtTime(Math.max(40, pitchEnd * 2), startTime + dur2);
      }
      g2.gain.setValueAtTime(0.0001, startTime);
      g2.gain.linearRampToValueAtTime(vol * h2Ratio, startTime + atk);
      g2.gain.exponentialRampToValueAtTime(0.0004, startTime + dur2);
      osc2.connect(g2);
      connectWithSend(g2, dest, send * 0.75);
      osc2.start(startTime);
      osc2.stop(startTime + dur2 + 0.03);
    }

    // Whisper 3rd harmonic attack articulation (decays quickly so it never rings harsh)
    if (h3Ratio > 0 && freq * 3 < 7200) {
      const osc3 = ctx.createOscillator();
      const g3 = ctx.createGain();
      const dur3 = Math.min(dur * 0.45, 0.068);
      osc3.type = 'sine';
      osc3.frequency.setValueAtTime(freq * 3, startTime);
      g3.gain.setValueAtTime(0.0001, startTime);
      g3.gain.linearRampToValueAtTime(vol * h3Ratio, startTime + Math.min(atk, 0.008));
      g3.gain.exponentialRampToValueAtTime(0.0004, startTime + dur3);
      osc3.connect(g3);
      g3.connect(dest);
      osc3.start(startTime);
      osc3.stop(startTime + dur3 + 0.02);
    }
  }

  /**
   * Pure harmonic additive bell / celesta chime (strictly integer harmonics — ZERO metallic screech!).
   */
  function playWarmBell(freq, duration = 0.28, vol = 0.14, delay = 0, opts = {}) {
    if (!ensureInit() || muted) return;
    const {
      attack = 0.004,
      send = 0.24,
      octaveAmt = 0.26,
      fifthAmt = 0.0,
      pitchEnd = null,
      dest = sfxGain,
    } = opts;
    const now = ctx.currentTime + delay;
    playRhodes(freq, now, duration, vol, dest, {
      attack,
      send,
      h2Ratio: octaveAmt,
      h3Ratio: 0.06,
      pitchEnd,
    });
    if (fifthAmt > 0 && freq * 1.5 < 7500) {
      playSoftTone(freq * 1.5, pitchEnd ? pitchEnd * 1.5 : freq * 1.5, duration * 0.65, 'sine', vol * fifthAmt, delay, {
        attack: attack + 0.002,
        send: send * 0.8,
        dest,
      });
    }
  }

  /**
   * Soft click-free filtered noise burst (defaults to warm pink noise!).
   */
  function playWarmNoise(duration, filterFreq, vol = 0.12, filterType = 'bandpass', delay = 0, opts = {}) {
    if (!ensureInit() || muted) return;
    const {
      freqEndMult = 1.5,
      q = 1.0,
      attack = 0.008,
      usePink = true,
      dest = sfxGain,
      startTime = null,
    } = opts;
    const buf = usePink ? pinkNoiseBuffer : whiteNoiseBuffer;
    if (!buf) return;

    const now = startTime !== null ? startTime : ctx.currentTime + delay;
    const dur = Math.max(0.02, duration);
    const atk = Math.min(dur * 0.45, Math.max(0.003, attack));

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const flt = ctx.createBiquadFilter();
    flt.type = filterType;
    flt.Q.value = q;
    const f0 = Math.max(50, filterFreq);
    const f1 = Math.max(50, Math.min(9500, filterFreq * freqEndMult));
    flt.frequency.setValueAtTime(f0, now);
    if (f1 !== f0) {
      flt.frequency.exponentialRampToValueAtTime(f1, now + dur);
    }

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, vol), now + atk);
    g.gain.exponentialRampToValueAtTime(0.0004, now + dur);

    src.connect(flt);
    flt.connect(g);
    g.connect(dest);
    src.start(now, Math.random() * 0.4);
    src.stop(now + dur + 0.03);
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
    playSoftTone(185, 325, 0.11, 'sine', 0.19, 0, { attack: 0.004 });
    playSoftTone(370, 520, 0.075, 'triangle', 0.055, 0.01, { attack: 0.004, lowpass: 1400 });
  }

  function playDriftTier(tier = 1) {
    const t = Math.min(2, Math.max(0, (tier || 1) - 1));
    const notes = [523.25, 659.25, 880.0]; // C5 -> E5 -> A5
    const f = notes[t];
    playWarmBell(f, 0.22, 0.14, 0, { pitchEnd: f * 1.03, octaveAmt: 0.24, send: 0.26 });
    playWarmBell(f * 1.25, 0.20, 0.09, 0.038, { octaveAmt: 0.18, send: 0.28 });
    if (t === 2) {
      playWarmBell(f * 1.5, 0.26, 0.085, 0.072, { octaveAmt: 0.16, send: 0.30 });
    }
  }

  /**
   * Warm punchy sub-bass thump + silky pink-noise turbo swoosh + uplifting major chord bloom!
   */
  function playBoost(tier = 1) {
    const t = Math.max(1, Math.min(3, tier || 1));
    const pitch = 1 + (t - 1) * 0.14;
    // Punchy warm sub thump
    playSoftTone(108 + t * 6, 42, 0.24 + t * 0.03, 'sine', 0.24 + t * 0.025, 0, { attack: 0.005 });
    // Silky aerodynamic turbo whoosh (pink noise)
    playWarmNoise(0.34 + t * 0.05, 420 * pitch, 0.15, 'bandpass', 0, {
      freqEndMult: 3.1,
      q: 1.15,
      attack: 0.018,
    });
    // Smooth warm sweeping triangle fifth (NO raw sawtooth!)
    playSoftTone(220 * pitch, 440 * pitch, 0.28, 'triangle', 0.10, 0, {
      attack: 0.012,
      lowpass: 1450,
      send: 0.15,
    });
    playSoftTone(330 * pitch, 659.25 * pitch, 0.30, 'sine', 0.11, 0.02, {
      attack: 0.015,
      send: 0.2,
    });
    if (t >= 2) {
      const root = t === 3 ? 659.25 : 523.25;
      playWarmBell(root, 0.24, 0.09, 0.045, { send: 0.28 });
      playWarmBell(root * 1.25, 0.26, 0.08, 0.085, { send: 0.28 });
    }
  }

  /**
   * Cozy rich sub-bass turbo punch + velvety cocoa steam swoosh + toasted-gold harmonic bloom!
   */
  function playCocoaBoost() {
    // Warm thick sub-bass thump
    playSoftTone(114, 40, 0.30, 'sine', 0.30, 0, { attack: 0.005 });
    playSoftTone(170, 62, 0.20, 'triangle', 0.12, 0, { attack: 0.006, lowpass: 650 });

    // Velvety rising steam whoosh
    playWarmNoise(0.44, 340, 0.17, 'bandpass', 0, {
      freqEndMult: 4.0,
      q: 1.2,
      attack: 0.016,
    });
    playWarmNoise(0.28, 1200, 0.075, 'bandpass', 0.04, {
      freqEndMult: 2.2,
      q: 0.9,
      attack: 0.025,
    });

    // Warm uplifting D-major harmonic sweep & bell sparkle
    playSoftTone(220, 440, 0.30, 'triangle', 0.095, 0, { attack: 0.012, lowpass: 1300 });
    playSoftTone(293.66, 587.33, 0.34, 'sine', 0.11, 0.015, { attack: 0.014, send: 0.18 });
    [587.33, 739.99, 880.0, 1174.66].forEach((f, i) => {
      playWarmBell(f, 0.28, 0.085 - i * 0.008, 0.035 + i * 0.032, { octaveAmt: 0.20, send: 0.28 });
    });
  }

  /**
   * Iconic joyful rubbery Nintendo BOING! (150Hz -> 440Hz -> 310Hz smooth warm resonant sine + spring wobble!)
   */
  function playMushroomBounce() {
    if (!ensureInit() || muted) return;
    const now = ctx.currentTime;

    // Tiny cushioned cap thump on impact
    playSoftTone(140, 68, 0.085, 'sine', 0.18, 0, { attack: 0.004 });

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
    bodyG.gain.value = 0.28;

    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(720, now);
    flt.frequency.exponentialRampToValueAtTime(1650, now + 0.085);
    flt.frequency.exponentialRampToValueAtTime(980, now + 0.38);
    flt.Q.value = 2.1; // Warm playful resonant bounce!

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.26, now + 0.01);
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
    if (!ensureInit() || muted) return;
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
    g.gain.linearRampToValueAtTime(0.18, now + 0.025);
    g.gain.setValueAtTime(0.17, now + 0.45);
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
    // Gentle ascending G major triad chime (warm celesta/harp)
    const notes = [587.33, 739.99, 880.0]; // D5 -> F#5 -> A5 (cheerful uplifting)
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
    playSoftTone(110, 48, 0.22, 'sine', 0.18, 0, { attack: 0.006 });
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
      playSoftTone(124, 42, 0.28, 'sine', 0.28, 0, { attack: 0.005 });
      playWarmNoise(0.46, 540, 0.18, 'bandpass', 0, {
        freqEndMult: 3.1,
        q: 1.15,
        attack: 0.015,
      });
      playSoftTone(261.63, 523.25, 0.34, 'triangle', 0.10, 0, { attack: 0.012, lowpass: 1450 });
      const chord = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98];
      chord.forEach((n, i) => {
        playWarmBell(n, 0.32, 0.115 - i * 0.008, 0.03 + i * 0.04, {
          octaveAmt: 0.20,
          send: 0.28,
        });
      });
    } else if (quality === 'stall') {
      // Gentle comical muted sputter (no harsh square/sawtooth!)
      playSoftTone(165, 84, 0.11, 'triangle', 0.16, 0, { attack: 0.005, lowpass: 420 });
      playWarmNoise(0.085, 340, 0.12, 'lowpass', 0.03, { freqEndMult: 0.55, q: 0.9 });
      playSoftTone(140, 68, 0.12, 'triangle', 0.14, 0.12, { attack: 0.005, lowpass: 380 });
      playWarmNoise(0.11, 290, 0.13, 'lowpass', 0.17, { freqEndMult: 0.5, q: 0.9 });
      playSoftTone(116, 52, 0.24, 'triangle', 0.14, 0.24, { attack: 0.006, lowpass: 320 });
    } else {
      playSoftTone(112, 44, 0.22, 'sine', 0.22, 0, { attack: 0.005 });
      playWarmNoise(0.32, 560, 0.14, 'bandpass', 0, { freqEndMult: 2.5, q: 1.1 });
      playWarmBell(523.25, 0.20, 0.12, 0.02, { send: 0.2 });
      playWarmBell(659.25, 0.22, 0.12, 0.06, { send: 0.24 });
      playWarmBell(783.99, 0.26, 0.13, 0.10, { send: 0.26 });
    }
  }

  function playTrick() {
    const gliss = [587.33, 739.99, 880.0, 1174.66, 1318.51, 1479.98];
    gliss.forEach((n, i) => {
      playWarmBell(n, 0.19, 0.115 - i * 0.008, i * 0.032, {
        pitchEnd: n * 1.02,
        octaveAmt: 0.18,
        send: 0.26,
      });
    });
    playWarmNoise(0.16, 2600, 0.04, 'bandpass', 0.02, { freqEndMult: 1.7, q: 0.9 });
  }

  function playCoin(coinCount = 1) {
    // Classic warm B5 -> E6 arcade coin ping without harsh square wave!
    const stepPitch = 1 + Math.min(10, Math.max(0, (coinCount || 1) - 1)) * 0.020;
    const n1 = 987.77 * stepPitch;
    const n2 = 1318.51 * stepPitch;
    playWarmBell(n1, 0.11, 0.14, 0, { attack: 0.003, octaveAmt: 0.22, send: 0.18 });
    playWarmBell(n2, 0.30, 0.15, 0.066, { attack: 0.003, octaveAmt: 0.24, send: 0.26 });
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
    if (ensureInit() && !muted) {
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
    playWarmNoise(0.18, 1450, 0.10, 'bandpass', 0, { freqEndMult: 1.9, q: 1.2, attack: 0.006 });
    playSoftTone(1120, 480, 0.18, 'sine', 0.105, 0.01, { attack: 0.005, send: 0.18 });
  }

  function playBaubleDrop() {
    playWoodPop(420, 0.07, 0.16, 0);
    if (ensureInit() && !muted) {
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
      g.gain.linearRampToValueAtTime(0.19, now + 0.008);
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
    playWarmBell(880.0, 0.10, 0.11, 0, { octaveAmt: 0.18, send: 0.14 });
    playWarmBell(1174.66, 0.11, 0.115, 0.095, { octaveAmt: 0.18, send: 0.16 });
  }

  function playBlueShellImpact() {
    // Big warm cinematic sub-bass boom + rolling pink frost blast + crystal harp cascade
    playSoftTone(118, 28, 0.66, 'sine', 0.34, 0, { attack: 0.006 });
    playSoftTone(155, 38, 0.50, 'triangle', 0.18, 0, { attack: 0.008, lowpass: 520 });
    playWarmNoise(0.68, 480, 0.22, 'lowpass', 0, { freqEndMult: 0.30, q: 0.9, attack: 0.01 });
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

  function playVoice(voice, mood = 'pick', volume = 1) {
    if (!voice || volume < 0.05 || !ensureInit() || muted) return;
    const now = ctx.currentTime + 0.02;
    let t = now;
    const out = ctx.createGain();
    out.gain.value = 0.5 * volume;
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
      bodyLvl.gain.value = 0.22;
      osc.connect(body).connect(bodyLvl).connect(env);
      env.connect(out);
      osc.start(t);
      wob.start(t);
      osc.stop(t + dur + 0.03);
      wob.stop(t + dur + 0.03);
      t += dur * 0.94;
    }
    if (mood === 'pick' || mood === 'go' || mood === 'win') playKartNoise(voice, volume * 0.8, t - ctx.currentTime);
  }

  function playKartNoise(voice, volume = 1, delay = 0) {
    if (!voice || volume < 0.05 || !ensureInit() || muted) return;
    const v = volume;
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
    playWarmNoise(0.6, 700, 0.12, 'bandpass', 0, { freqEndMult: 2.6, q: 1.0, attack: 0.03 });
    for (let i = 0; i < 12; i++) {
      playWarmBell(i % 2 ? 2637.0 : 2349.3, 0.12, i % 4 === 0 ? 0.075 : 0.05, i * 0.11, { octaveAmt: 0.2, send: 0.24 });
    }
    playWarmBell(783.99, 0.3, 0.1, 0.02, { octaveAmt: 0.2, send: 0.3 });
    playWarmBell(1046.5, 0.34, 0.1, 0.16, { octaveAmt: 0.2, send: 0.3 });
  }

  function playBlizzard() {
    playSoftTone(140, 34, 0.7, 'sine', 0.3, 0, { attack: 0.006 });
    playWarmNoise(1.2, 900, 0.17, 'bandpass', 0, { freqEndMult: 0.45, q: 0.8, attack: 0.02 });
    [2093.0, 1760.0, 1396.9, 1108.7, 880.0].forEach((n, i) => {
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
    if (!ensureInit() || muted) return;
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
    lp.frequency.value = 720;
    lp.Q.value = 5;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.2 * volume, now + 0.03);
    g.gain.setValueAtTime(0.2 * volume, now + len * 0.7);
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
      playWarmNoise(0.3, 900, 0.26 * volume, 'lowpass', 0, { freqEndMult: 0.3, q: 0.7 });
      playSoftTone(300, 150, 0.16, 'triangle', 0.12 * volume, 0.14);
    } else if (cause === 'gift') {
      playWarmNoise(0.34, 3800, 0.12 * volume, 'highpass', 0, { freqEndMult: 1.4, q: 0.6 });
      [523, 659, 784].forEach((f, i) => playSoftTone(f, f, 0.16, 'triangle', 0.1 * volume, 1.4 + i * 0.07));
    } else if (cause === 'bell') {
      [660, 1320, 1985].forEach((f, i) => playSoftTone(f, f * 0.995, 1.1 - i * 0.25, 'sine', (0.17 / (i + 1)) * volume, 0));
      playSoftTone(120, 420, 0.4, 'sine', 0.15 * volume, 0.85); // boing
    } else if (cause === 'blizzard') {
      [2093, 2637, 3136].forEach((f, i) => playSoftTone(f, f, 0.22, 'sine', 0.07 * volume, i * 0.05));
    } else if (cause === 'sprout') {
      playParp(0.8 * volume);
    } else if (cause === 'star') {
      playSoftTone(220, 990, 0.5, 'triangle', 0.14 * volume, 0);
      playSoftTone(140, 50, 0.2, 'sine', 0.24 * volume, 0.9);
    }
  }

  /** A cheeky "got them". */
  function playGotcha() {
    [784, 988, 1319].forEach((f, i) => playSoftTone(f, f, 0.14, 'square', 0.05, i * 0.075, { lowpass: 2600 }));
  }

  function playHit() {
    // Punchy warm comedic bonk
    playSoftTone(168, 46, 0.22, 'sine', 0.27, 0, { attack: 0.004 });
    playSoftTone(215, 72, 0.20, 'triangle', 0.15, 0, { attack: 0.005, lowpass: 620 });
    playWarmNoise(0.18, 520, 0.15, 'lowpass', 0, { freqEndMult: 0.45, q: 0.9 });

    // Classic playful gentle downward spin whistle
    if (ensureInit() && !muted) {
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
      g.gain.linearRampToValueAtTime(0.125, now + 0.015);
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
    playSoftTone(138, 66, 0.11, 'sine', 0.18, 0, { attack: 0.004 });
    playWarmNoise(0.075, 360, 0.075, 'lowpass', 0, { freqEndMult: 0.6, q: 0.9 });
  }

  function playCountdown(step) {
    // step: 3, 2, 1, or 0 (GO!)
    if (step > 0) {
      playSoftTone(220, 110, 0.10, 'sine', 0.10, 0, { attack: 0.004 });
      playWarmBell(440.0, 0.24, 0.19, 0, { octaveAmt: 0.22, send: 0.20 });
    } else {
      playSoftTone(146.83, 73.42, 0.20, 'sine', 0.18, 0, { attack: 0.005 });
      playWarmBell(587.33, 0.22, 0.17, 0, { octaveAmt: 0.22, send: 0.24 });
      playWarmBell(880.0, 0.46, 0.20, 0.04, { octaveAmt: 0.24, send: 0.30 });
      playWarmBell(1174.66, 0.42, 0.14, 0.065, { octaveAmt: 0.18, send: 0.32 });
      playWarmBell(1479.98, 0.38, 0.09, 0.09, { octaveAmt: 0.12, send: 0.34 });
    }
  }

  function playLap(finalLap = false) {
    if (finalLap) {
      const notes = [587.33, 739.99, 880.0, 1174.66, 1046.5, 1174.66];
      // Klaxon first, then the bells: you should know about this one without looking
      [0, 0.17, 0.34].forEach((d) => {
        playSoftTone(466, 466, 0.13, 'square', 0.07, d, { lowpass: 1900 });
        playSoftTone(587, 587, 0.13, 'square', 0.06, d, { lowpass: 1900 });
      });
      notes.forEach((n, i) => {
        playWarmBell(n, i === notes.length - 1 ? 0.38 : 0.16, 0.15, 0.5 + i * 0.072, {
          octaveAmt: 0.22,
          send: 0.28,
        });
      });
    } else {
      [587.33, 739.99, 880.0].forEach((n, i) => {
        playWarmBell(n, 0.22, 0.16, i * 0.078, { octaveAmt: 0.20, send: 0.26 });
      });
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
    if (!ctx || muted) return;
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
    if (!ctx || muted) return;
    playWarmBell(freq, 0.42, 0.13, 0, { octaveAmt: 0.3, send: 0.2 });
  }

  function playOvertake() {
    playWarmBell(783.99, 0.13, 0.075, 0, { octaveAmt: 0.18, send: 0.2 });
    playWarmBell(1174.66, 0.22, 0.08, 0.055, { octaveAmt: 0.2, send: 0.26 });
  }

  /** Fanfare over the map's title card. */
  function playShowIntro() {
    [[392, 0], [392, 0.16], [523.25, 0.32], [659.25, 0.56], [783.99, 0.8], [1046.5, 1.1]].forEach(([f, d], i) => {
      playSoftTone(f, f, i === 5 ? 0.9 : 0.2, 'triangle', 0.11, d, { attack: 0.012, send: 0.3 });
      playSoftTone(f / 2, f / 2, i === 5 ? 0.9 : 0.2, 'sawtooth', 0.035, d, { attack: 0.012, lowpass: 1500 });
    });
  }

  function playFirework(volume = 1) {
    playSoftTone(110, 38, 0.4, 'sine', 0.2 * volume, 0, { attack: 0.003 });
    playWarmNoise(0.55, 2200, 0.1 * volume, 'bandpass', 0.04, { freqEndMult: 0.35, q: 0.6 });
  }

  /** Builds for `len` seconds, then a cymbal. */
  function playDrumroll(len = 1.6) {
    const n = Math.floor(len / 0.055);
    for (let i = 0; i < n; i++) playWarmNoise(0.05, 420 + (i % 2) * 90, 0.05 + 0.1 * (i / n), 'bandpass', i * 0.055, { q: 1.2 });
    playWarmNoise(1.1, 6200, 0.16, 'highpass', len, { q: 0.5 });
  }

  function playFinish(isWinner = false) {
    if (isWinner) {
      const line = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
      line.forEach((n, i) => {
        const last = i === line.length - 1;
        playWarmBell(n, last ? 0.65 : 0.18, 0.16, i * 0.105, {
          octaveAmt: 0.24,
          send: 0.32,
        });
      });
      // Lush final Cmaj9 warm chord cushion
      [523.25, 659.25, 783.99, 987.77, 1174.66].forEach((f) => {
        playSoftTone(f, f, 0.85, 'sine', 0.055, 0.525, { attack: 0.03, send: 0.35 });
      });
    } else {
      const line = [440, 523.25, 659.25, 783.99];
      line.forEach((n, i) => {
        playWarmBell(n, i === line.length - 1 ? 0.55 : 0.18, 0.145, i * 0.11, {
          octaveAmt: 0.20,
          send: 0.30,
        });
      });
    }
  }

  // -------------------------------------------------------------------------
  // Sample-Accurate Lookahead Web Audio Music Sequencer
  // -------------------------------------------------------------------------
  const SEMI = {
    C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4,
    F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9,
    'A#': 10, Bb: 10, B: 11,
  };

  function noteHz(name) {
    if (!name || name === '-' || name === '.') return 0;
    const m = /^([A-G][#b]?)(-?\d)$/.exec(name);
    if (!m) return 0;
    const midi = (parseInt(m[2], 10) + 1) * 12 + SEMI[m[1]];
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function parseSeq(str) {
    return str.trim().split(/\s+/).map(noteHz);
  }

  function parseChord(names) {
    return names.map(noteHz);
  }

  // Warm Music Instrument Voices (ALL smooth, zero square waves!)
  function playMusicKick(time, vol = 0.25) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(120, time);
    osc.frequency.exponentialRampToValueAtTime(44, time + 0.115);

    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0005, time + 0.18);

    osc.connect(g);
    g.connect(musicGain);
    osc.start(time);
    osc.stop(time + 0.20);
  }

  function playMusicSnare(time, vol = 0.068) {
    // Soft brushed acoustic snare (pink noise @ 1800Hz) + delicate body tap
    playWarmNoise(0.095, 1800, vol, 'bandpass', 0, {
      freqEndMult: 0.92,
      q: 0.85,
      attack: 0.004,
      usePink: true,
      dest: musicGain,
      startTime: time,
    });
    playSoftTone(195, 128, 0.065, 'sine', vol * 0.55, 0, {
      attack: 0.003,
      dest: musicGain,
      startTime: time,
    });
  }

  function playMusicShaker(time, vol = 0.025) {
    if (!whiteNoiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = whiteNoiseBuffer;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(7500, time);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0004, time + 0.044);

    src.connect(hp);
    hp.connect(g);
    g.connect(musicGain);
    src.start(time, Math.random() * 0.3);
    src.stop(time + 0.055);
  }

  function playMusicBass(freq, time, duration, vol = 0.20) {
    if (!freq) return;
    // Warm plucked upright / synth bass: sine sub + lowpassed triangle punch
    const oscS = ctx.createOscillator();
    const gS = ctx.createGain();
    oscS.type = 'sine';
    oscS.frequency.setValueAtTime(freq, time);
    gS.gain.setValueAtTime(0.0001, time);
    gS.gain.linearRampToValueAtTime(vol, time + 0.006);
    gS.gain.exponentialRampToValueAtTime(0.0005, time + duration);
    oscS.connect(gS);
    gS.connect(musicGain);
    oscS.start(time);
    oscS.stop(time + duration + 0.025);

    const oscT = ctx.createOscillator();
    const flt = ctx.createBiquadFilter();
    const gT = ctx.createGain();
    oscT.type = 'triangle';
    oscT.frequency.setValueAtTime(freq, time);
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(480, time);
    flt.frequency.exponentialRampToValueAtTime(210, time + duration);
    flt.Q.value = 0.7;
    gT.gain.setValueAtTime(0.0001, time);
    gT.gain.linearRampToValueAtTime(vol * 0.44, time + 0.005);
    gT.gain.exponentialRampToValueAtTime(0.0005, time + duration * 0.85);
    oscT.connect(flt);
    flt.connect(gT);
    gT.connect(musicGain);
    oscT.start(time);
    oscT.stop(time + duration + 0.025);
  }

  function playMusicChord(freqs, time, duration, vol = 0.036, cutoff = 1150, send = 0.14) {
    if (!freqs || !freqs.length) return;
    freqs.forEach((f, idx) => {
      if (!f) return;
      const osc = ctx.createOscillator();
      const flt = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, time);
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(cutoff, time);
      flt.Q.value = 0.6;
      const atk = Math.min(duration * 0.35, 0.016);
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(vol, time + atk);
      g.gain.exponentialRampToValueAtTime(0.0004, time + duration);
      osc.connect(flt);
      flt.connect(g);
      connectWithSend(g, musicGain, send);
      osc.start(time);
      osc.stop(time + duration + 0.03);
    });
  }

  // -------------------------------------------------------------------------
  // One original theme per world (8-bar / 128-step loops), each with its own lead instrument
  // -------------------------------------------------------------------------
  const chords = (text) => text.split('|').map((bar) => parseChord(bar.trim().split(' ')));
  /** Broken chords: one digit per step picks a chord note, '-' rests. */
  const arpFrom = (bars, pattern, octave) =>
    bars.flatMap((bar) => [...pattern].map((c) => (c === '-' ? 0 : bar[Number(c) % bar.length] * octave)));
  /** Bass line from one root and one fifth per bar: 'r', 'f' or '-' per step. */
  const bassFrom = (roots, pattern) =>
    parseSeq(roots).flatMap((root) => [...pattern].map((c) => (c === 'r' ? root : c === 'f' ? root * 1.5 : c === 'o' ? root * 2 : 0)));

  const TOY_CHORDS = chords('C4 E4 G4 B4|A3 C4 E4 G4|D4 F4 A4 C5|G3 B3 D4 F4|C4 E4 G4 Bb4|F3 A3 C4 E4|F3 Ab3 C4 D4|G3 B3 D4 F4');
  const REEL_CHORDS = chords('A3 C4 E4 A4|G3 B3 D4 G4|A3 C4 E4 A4|E3 G3 B3 E4|F3 A3 C4 F4|G3 B3 D4 G4|A3 C4 E4 A4|E3 G#3 B3 E4');
  const UFO_CHORDS = chords('E3 G3 B3 F#4|C4 E4 G4 B4|A3 C4 E4 B4|B3 D#4 F#4 A4|E3 G3 B3 F#4|G3 B3 D4 A4|F3 A3 C4 E4|B3 D#4 F#4 A4');

  const TRACK_THEMES = {
    // Livi Toy Night: a wound-up music box with a cheeky bounce
    toyshop: {
      bpm: 134, voice: 'box', leadVol: 0.15, leadLenSteps: 3, leadAttack: 0.004, leadSend: 0.26,
      chordCutoff: 1300, chordVol: 0.032, chordSend: 0.14, chordHits: [4, 12], chordLenSteps: 1.4,
      kickSteps: [0, 8, 14], snareSteps: [4, 12], arpVol: 0.03, arpSend: 0.24,
      barChords: TOY_CHORDS,
      melody: parseSeq(
        'G5 - E5 - G5 - C6 - B5 - G5 - E5 - - - ' +
        'A5 - E5 - A5 - C6 - B5 - A5 - G5 - - - ' +
        'F5 - A5 - D6 - C6 - A5 - F5 - D5 - E5 - ' +
        'F5 - F#5 - G5 - B5 - D6 - - - B5 - G5 - ' +
        'E6 - D6 - C6 - G5 - Bb5 - C6 - G5 - - - ' +
        'A5 - C6 - F6 - E6 - C6 - A5 - F5 - - - ' +
        'Ab5 - C6 - D6 - F6 - D6 - C6 - Ab5 - - - ' +
        'G5 - A5 - B5 - D6 - C6 - - - C6 - - -'
      ),
      arp: arpFrom(TOY_CHORDS, '--0--2--3--2-1-3', 4),
      bass: bassFrom('C3 A2 D3 G2 C3 F2 F2 G2', 'r---f---r---f-f-'),
    },

    // The Five Sisters: a minor-key reel, stamped out on the bings
    sisters: {
      bpm: 116, voice: 'fiddle', leadVol: 0.075, leadLenSteps: 1.15, leadAttack: 0.012, leadSend: 0.2,
      chordCutoff: 900, chordVol: 0.045, chordSend: 0.12, chordHits: [0, 4, 6, 10, 12], chordLenSteps: 1.5,
      kickSteps: [0, 4, 8, 12], snareSteps: [2, 6, 10, 14, 15], arpVol: 0.028, arpSend: 0.16,
      barChords: REEL_CHORDS,
      melody: parseSeq(
        'A5 - E5 A5 C6 A5 E5 A5 B5 A5 G5 E5 D5 E5 G5 A5 ' +
        'B5 - G5 B5 D6 B5 G5 B5 A5 G5 E5 D5 B4 D5 E5 G5 ' +
        'A5 - E5 A5 C6 A5 E5 A5 C6 D6 E6 D6 C6 B5 A5 G5 ' +
        'E5 G5 B5 E6 D6 B5 G5 B5 A5 G5 E5 D5 E5 - E5 - ' +
        'C6 - A5 C6 F6 C6 A5 C6 E6 - C6 E6 D6 C6 A5 C6 ' +
        'D6 - B5 D6 G6 D6 B5 D6 E6 D6 B5 G5 A5 B5 D6 E6 ' +
        'E6 D6 C6 B5 A5 - E5 A5 C6 B5 A5 G5 E5 G5 A5 B5 ' +
        'C6 A5 B5 G#5 E5 G#5 B5 D6 C6 B5 A5 G#5 A5 - A5 -'
      ),
      arp: arpFrom(REEL_CHORDS, '3-------3-----3-', 1),
      bass: bassFrom('A2 G2 A2 E2 F2 G2 A2 E2', 'r-rrr-r-r-rrf-r-'),
    },

    // The Dechmont Incident: a theremin over a nervous pulse
    dechmont: {
      bpm: 142, voice: 'theremin', leadVol: 0.085, leadLenSteps: 5.5, leadAttack: 0.05, leadSend: 0.34,
      chordCutoff: 1500, chordVol: 0.03, chordSend: 0.28, chordHits: [0, 3, 6, 10], chordLenSteps: 2.4,
      kickSteps: [0, 4, 8, 12], snareSteps: [4, 12], arpVol: 0.036, arpSend: 0.3,
      barChords: UFO_CHORDS,
      melody: parseSeq(
        'B5 - - - - - E6 - - - - - D#6 - E6 - ' +
        'G6 - - - - - E6 - - - - - B5 - - - ' +
        'C6 - - - - - E6 - - - - - C6 - B5 - ' +
        'A5 - - - - - F#5 - - - B5 - - - - - ' +
        'B5 - - - - - E6 - - - - - F#6 - G6 - ' +
        'B6 - - - - - A6 - - - G6 - - - D6 - ' +
        'F6 - - - - - E6 - - - C6 - - - A5 - ' +
        'B5 - - - D#6 - - - F#6 - - - A6 - - -'
      ),
      arp: arpFrom(UFO_CHORDS, '0-2-3-2-1-2-3-20', 2),
      bass: bassFrom('E2 C3 A2 B2 E2 G2 F2 B2', 'r-r-o-r-r-r-o-f-'),
    },
  };

  let thereminFrom = 0;
  /** Lead line in the voice of the current world. */
  function playThemeLead(theme, freq, time, dur) {
    if (theme.voice === 'box') {
      playSoftTone(freq, freq, dur, 'sine', theme.leadVol, 0, { attack: 0.003, send: theme.leadSend, dest: musicGain, startTime: time });
      playSoftTone(freq * 4, freq * 4, dur * 0.35, 'sine', theme.leadVol * 0.22, 0, { attack: 0.002, send: theme.leadSend, dest: musicGain, startTime: time });
      return;
    }
    if (theme.voice === 'fiddle') {
      playSoftTone(freq, freq, dur, 'sawtooth', theme.leadVol, 0, { attack: 0.012, lowpass: 2700, send: theme.leadSend, dest: musicGain, startTime: time });
      playSoftTone(freq * 1.004, freq * 1.004, dur, 'triangle', theme.leadVol * 0.9, 0, { attack: 0.018, send: theme.leadSend, dest: musicGain, startTime: time });
      return;
    }
    const osc = ctx.createOscillator();
    const wobble = ctx.createOscillator();
    const depth = ctx.createGain();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(thereminFrom || freq, time);
    osc.frequency.exponentialRampToValueAtTime(freq, time + 0.09);
    thereminFrom = freq;
    wobble.frequency.value = 6.2;
    depth.gain.setValueAtTime(0, time);
    depth.gain.linearRampToValueAtTime(freq * 0.014, time + dur * 0.5);
    wobble.connect(depth);
    depth.connect(osc.frequency);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(theme.leadVol, time + theme.leadAttack);
    gain.gain.setValueAtTime(theme.leadVol, time + dur * 0.7);
    gain.gain.exponentialRampToValueAtTime(0.0004, time + dur);
    osc.connect(gain);
    connectWithSend(gain, musicGain, theme.leadSend);
    osc.start(time);
    wobble.start(time);
    osc.stop(time + dur + 0.03);
    wobble.stop(time + dur + 0.03);
  }

  // Sparkling Star-Power Arpeggio Anthem (156 BPM, warm Rhodes + shimmering bells!)
  const STAR_THEME = {
    bpm: 156,
    leadVol: 0.13,
    barChords: [
      parseChord(['C4', 'E4', 'G4', 'B4']),   // Cmaj7
      parseChord(['D4', 'F#4', 'A4', 'C5']),  // D7
      parseChord(['E4', 'G4', 'B4', 'D5']),   // Em7
      parseChord(['G4', 'B4', 'D5', 'F5']),   // G7
    ],
    melody: parseSeq(
      'C5 E5 G5 C6 G5 E5 C5 E5 G5 C6 E6 C6 G5 E5 G5 C6 ' +
      'D5 F#5 A5 D6 A5 F#5 D5 F#5 A5 D6 F#6 D6 A5 F#5 A5 D6 ' +
      'E5 G5 B5 E6 B5 G5 E5 G5 B5 E6 G6 E6 B5 G5 B5 E6 ' +
      'G5 B5 D6 G6 D6 B5 G5 B5 D6 G6 B6 G6 D6 B5 D6 F6'
    ),
    bass: parseSeq(
      'C3 C2 C3 C2 C3 C2 C3 C2 C3 C2 C3 C2 C3 C2 C3 G2 ' +
      'D3 D2 D3 D2 D3 D2 D3 D2 D3 D2 D3 D2 D3 D2 D3 A2 ' +
      'E3 E2 E3 E2 E3 E2 E3 E2 E3 E2 E3 E2 E3 E2 E3 B2 ' +
      'G3 G2 G3 G2 G3 G2 G3 G2 G3 G2 G3 G2 G3 F3 E3 D3'
    ),
  };

  // Gentle 4-bar Cozy Winter Music-Box / Rhodes Title Theme (112 BPM, F Major)
  const MENU_THEME = {
    bpm: 112,
    leadVol: 0.095,
    chordVol: 0.024,
    bassVol: 0.12,
    barChords: [
      parseChord(['F3', 'A3', 'C4', 'E4']),   // Fmaj7
      parseChord(['D3', 'F3', 'A3', 'C4']),   // Dm7
      parseChord(['Bb3', 'D4', 'F4', 'A4']),  // Bbmaj7
      parseChord(['C4', 'D4', 'F4', 'G4']),   // C9sus4
    ],
    melody: parseSeq(
      'A4 - C5 - F5 - E5 - C5 - - A4 - - - - ' +
      'F5 - - E5 - D5 - A4 - - - C5 - - - - ' +
      'D5 - F5 - A5 - G5 - F5 - - D5 - - - - ' +
      'E5 - - D5 - C5 - G4 - - - A4 - C5 - -'
    ),
    arp: parseSeq(
      '- F5 - A5 - C6 - A5 - F5 - C6 - A5 - - ' +
      '- D5 - F5 - A5 - F5 - D5 - A5 - F5 - - ' +
      '- D5 - F5 - Bb5 - F5 - D5 - Bb5 - F5 - - ' +
      '- C5 - F5 - G5 - C6 - G5 - F5 - E5 - -'
    ),
    bass: parseSeq(
      'F2 - - - C3 - - - F2 - - - C3 - - - ' +
      'D2 - - - A2 - - - D2 - - - A2 - - - ' +
      'Bb2 - - - F2 - - - Bb2 - - - F2 - - - ' +
      'C3 - - - G2 - - - C3 - - - G2 - - -'
    ),
  };

  function getStepDurationSec() {
    if (musicMode === 'menu') {
      return 60 / MENU_THEME.bpm / 4;
    }
    const theme = starMusicMode ? STAR_THEME : (TRACK_THEMES[currentTheme] || TRACK_THEMES.toyshop);
    const tempoMult = (!starMusicMode && finalLapMode) ? 1.2 : 1.0;
    const bpm = theme.bpm * tempoMult;
    return 60 / bpm / 4; // 16th-note step duration in seconds
  }

  function scheduleStep(stepIndex, time, stepSec) {
    const canPlay = musicMode === 'menu' || (musicMode === 'race' && racingAudioActive);
    if (!ctx || muted || !musicEnabled || !canPlay || ctx.state !== 'running') {
      return;
    }

    if (musicMode === 'menu') {
      const len = MENU_THEME.melody.length;
      const step = stepIndex % len;
      const barStep = step % 16;
      const barIdx = Math.floor(step / 16) % MENU_THEME.barChords.length;

      const leadFreq = MENU_THEME.melody[step];
      const arpFreq = MENU_THEME.arp[step];
      const bassFreq = MENU_THEME.bass[step];

      if (leadFreq > 0) {
        playRhodes(leadFreq, time, stepSec * 3.1, MENU_THEME.leadVol, musicGain, {
          attack: 0.016,
          send: 0.28,
          h2Ratio: 0.16,
          h3Ratio: 0.035,
        });
      }
      if (arpFreq > 0) {
        playSoftTone(arpFreq, arpFreq, stepSec * 1.9, 'sine', 0.028, 0, {
          attack: 0.008,
          send: 0.30,
          dest: musicGain,
          startTime: time,
        });
      }
      if (bassFreq > 0) {
        playMusicBass(bassFreq, time, stepSec * 3.2, MENU_THEME.bassVol);
      }
      if (barStep === 0) {
        playMusicChord(MENU_THEME.barChords[barIdx], time, stepSec * 13.5, MENU_THEME.chordVol, 960, 0.22);
      }
      if (barStep === 4 || barStep === 12) {
        playMusicShaker(time, 0.011);
      }
      return;
    }

    if (starMusicMode) {
      const len = STAR_THEME.melody.length;
      const step = stepIndex % len;
      const barStep = step % 16;
      const barIdx = Math.floor(step / 16) % STAR_THEME.barChords.length;

      const leadFreq = STAR_THEME.melody[step];
      const bassFreq = STAR_THEME.bass[step];
      if (leadFreq > 0) {
        playRhodes(leadFreq, time, stepSec * 1.45, STAR_THEME.leadVol, musicGain, {
          attack: 0.005,
          send: 0.24,
          h2Ratio: 0.22,
          h3Ratio: 0.06,
        });
        // Delicate octave bell sparkle on strong beats
        if (barStep % 2 === 0 && leadFreq * 2 < 7500) {
          playSoftTone(leadFreq * 2, leadFreq * 2, stepSec * 1.1, 'sine', 0.042, 0, {
            attack: 0.004,
            send: 0.26,
            dest: musicGain,
            startTime: time,
          });
        }
      }
      if (bassFreq > 0) {
        playMusicBass(bassFreq, time, stepSec * 0.92, 0.19);
      }
      if (barStep === 0 || barStep === 8) {
        playMusicChord(STAR_THEME.barChords[barIdx], time, stepSec * 6.5, 0.032, 1300, 0.16);
      }
      if (barStep % 4 === 0) playMusicKick(time, 0.24);
      if (barStep === 4 || barStep === 12) playMusicSnare(time, 0.055);
      if (barStep % 2 === 0) playMusicShaker(time, barStep % 4 === 2 ? 0.025 : 0.017);
      return;
    }

    const theme = TRACK_THEMES[currentTheme] || TRACK_THEMES.toyshop;
    const len = theme.melody.length;
    const step = stepIndex % len;
    const barStep = step % 16;
    const barIdx = Math.floor(step / 16) % theme.barChords.length;

    const leadFreq = theme.melody[step];
    const arpFreq = theme.arp ? theme.arp[step] : 0;
    const bassFreq = theme.bass[step];

    if (leadFreq > 0) {
      playThemeLead(theme, leadFreq, time, stepSec * theme.leadLenSteps);
    }

    if (arpFreq > 0) {
      playSoftTone(arpFreq, arpFreq, stepSec * 1.45, 'sine', theme.arpVol, 0, {
        attack: 0.005,
        send: theme.arpSend,
        dest: musicGain,
        startTime: time,
      });
    }

    if (bassFreq > 0) {
      playMusicBass(bassFreq, time, stepSec * 1.65, 0.21);
    }

    if (theme.chordHits.includes(barStep)) {
      const stabSteps = theme.chordLenSteps || 2.1;
      playMusicChord(
        theme.barChords[barIdx],
        time,
        stepSec * stabSteps,
        theme.chordVol,
        theme.chordCutoff,
        theme.chordSend
      );
    }

    if (theme.kickSteps.includes(barStep)) {
      playMusicKick(time, 0.24);
    }
    if (theme.snareSteps.includes(barStep)) {
      playMusicSnare(time, finalLapMode ? 0.068 : 0.056);
    }
    if (barStep % 2 === 0) {
      const shakerVol = barStep % 4 === 2 ? 0.025 : 0.016;
      playMusicShaker(time, finalLapMode ? Math.min(0.028, shakerVol * 1.12) : shakerVol);
    }
  }

  function schedulerTick() {
    if (!musicRunning) return;
    const canPlay = musicMode === 'menu' || (musicMode === 'race' && racingAudioActive);
    if (!ctx || ctx.state !== 'running' || muted || !musicEnabled || !canPlay) {
      if (ctx) nextNoteTime = ctx.currentTime + 0.05;
      return;
    }

    const themeKey = musicMode === 'menu' ? 'menu' : (starMusicMode ? 'star' : currentTheme);
    if (themeKey !== lastThemeKey) {
      lastThemeKey = themeKey;
      musicStep = 0;
    }

    const now = ctx.currentTime;
    // Prevent catch-up note bursts after tab pause / backgrounding
    if (nextNoteTime < now - 0.15) {
      nextNoteTime = now + 0.04;
    }

    const stepSec = getStepDurationSec();
    while (nextNoteTime < now + LOOKAHEAD_SEC) {
      scheduleStep(musicStep, nextNoteTime, stepSec);
      nextNoteTime += stepSec;
      musicStep++;
    }
  }

  function setTrackTheme(trackId) {
    if (TRACK_THEMES[trackId]) {
      currentTheme = trackId;
    } else {
      currentTheme = 'toyshop';
    }
  }

  function setMusicState(state = {}) {
    if (!state || typeof state !== 'object') return;
    if (typeof state.finalLap === 'boolean') {
      finalLapMode = state.finalLap;
    }
    if (typeof state.starActive === 'boolean') {
      starMusicMode = state.starActive;
    }
  }

  function startMenuMusic() {
    if (musicMode !== 'menu') {
      musicStep = 0;
      lastThemeKey = 'menu';
    }
    musicMode = 'menu';
    if (!musicRunning) {
      musicRunning = true;
      nextNoteTime = ctx ? ctx.currentTime + 0.06 : 0;
      if (typeof window !== 'undefined') {
        schedulerTimer = window.setInterval(schedulerTick, SCHEDULER_INTERVAL_MS);
      }
    } else if (ctx) {
      nextNoteTime = ctx.currentTime + 0.06;
    }
  }

  function startMusic() {
    musicMode = 'race';
    lastThemeKey = starMusicMode ? 'star' : currentTheme;
    musicStep = 0;
    if (!musicRunning) {
      musicRunning = true;
      nextNoteTime = ctx ? ctx.currentTime + 0.05 : 0;
      if (typeof window !== 'undefined') {
        schedulerTimer = window.setInterval(schedulerTick, SCHEDULER_INTERVAL_MS);
      }
    } else if (ctx) {
      nextNoteTime = ctx.currentTime + 0.05;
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

  return {
    unlock,
    handleVisibilityChange,
    setMuted,
    isMuted: () => muted,
    setMusicEnabled,
    isMusicEnabled: () => musicEnabled,
    updateEngine,
    updateCountdownRev,
    playHop,
    playDriftTier,
    playBoost,
    playCocoaBoost,
    playMushroomBounce,
    playAbyssFall,
    playLakituRescue,
    playBoostRing,
    playRocketStart,
    playTrick,
    playCoin,
    playSlipstream,
    playItemPickup,
    playShieldBlock,
    playBlueShellLaunch,
    playBlueShellWarning,
    playBlueShellImpact,
    playRouletteTick,
    playItemAward,
    playSnowballThrow,
    playBaubleDrop,
    playStarActivate,
    playVoice,
    playKartNoise,
    playSleigh,
    playBlizzard,
    playHit,
    playParp,
    playShowIntro,
    playFirework,
    playDrumroll,
    playGag,
    playGotcha,
    playWallBump,
    playCountdown,
    playLap,
    playFinish,
    playUiClick,
    playUiSelect,
    playUiBack,
    playUiToggle,
    playUiStart,
    playOvertake,
    playLanternNote,
    playPianoKey,
    setTrackTheme,
    setMusicState,
    startMenuMusic,
    startMusic,
    stopMusic,
  };
}
