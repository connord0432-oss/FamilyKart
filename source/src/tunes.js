/**
 * The music, as data. One original tune per world, one for the menus and one for star power.
 *
 * A melody has 16 steps to a bar and '-' rests. Every world has two halves, A and B, of 8 bars
 * each, and a `form` that says how to play them: which half, how far to shift the lead (in
 * octaves), and which parts are playing. That makes about a minute before anything repeats exactly.
 *
 *   parts: l lead, h harmony under it, b bass, c chords, a broken chords,
 *          k kick, s snare, t shaker, x the world's own percussion
 */
const SEMI = {
  C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4,
  F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9,
  'A#': 10, Bb: 10, B: 11,
};

export function noteHz(name) {
  const m = /^([A-G][#b]?)(-?\d)$/.exec(name || '');
  if (!m) return 0;
  return 440 * 2 ** (((parseInt(m[2], 10) + 1) * 12 + SEMI[m[1]] - 69) / 12);
}

const seq = (text) => text.trim().split(/\s+/).map(noteHz);
const chords = (text) => text.split('|').map((bar) => seq(bar));
/** Broken chords: one digit per step picks a chord note, '-' rests. */
const arpFrom = (bars, pattern, octave) =>
  bars.flatMap((bar) => [...pattern].map((c) => (c === '-' ? 0 : bar[Number(c) % bar.length] * octave)));
/** Bass line from one root per bar: 'r'oot, 'f'ifth, 'o'ctave or '-' per step. */
const bassFrom = (roots, pattern) =>
  seq(roots).flatMap((root) => [...pattern].map((c) => ({ r: root, f: root * 1.5, o: root * 2 })[c] || 0));

/** A second voice under the lead: the nearest chord note at least a minor third below it. */
function harmonise(melody, bars) {
  return melody.map((f, i) => {
    if (!f) return 0;
    const bar = bars[Math.floor(i / 16) % bars.length];
    let best = 0;
    for (const c of bar) for (const o of [1, 2, 4]) if (c * o <= f / 1.185 && c * o > best) best = c * o;
    return best;
  });
}

function part({ bars, melody, arp, arpOctave, roots, bass }) {
  const barChords = chords(bars);
  const lead = seq(melody);
  return { barChords, lead, harmony: harmonise(lead, barChords), arp: arpFrom(barChords, arp, arpOctave), bass: bassFrom(roots, bass) };
}

export const TRACK_THEMES = {
  // Livi Toy Night: a wound-up music box with a cheeky bounce
  toyshop: {
    bpm: 134, swing: 0.16, voice: 'box', leadLen: 3, extra: 'tock', extraSteps: [0, 4, 8, 12],
    chordCutoff: 1500, chordHits: [4, 12], chordLen: 1.6,
    kickSteps: [0, 8, 14], snareSteps: [4, 12],
    parts: {
      A: part({
        bars: 'C4 E4 G4 B4|A3 C4 E4 G4|D4 F4 A4 C5|G3 B3 D4 F4|C4 E4 G4 Bb4|F3 A3 C4 E4|F3 Ab3 C4 D4|G3 B3 D4 F4',
        melody:
          'G5 - E5 - G5 - C6 - B5 - G5 - E5 - - - ' +
          'A5 - E5 - A5 - C6 - B5 - A5 - G5 - - - ' +
          'F5 - A5 - D6 - C6 - A5 - F5 - D5 - E5 - ' +
          'F5 - F#5 - G5 - B5 - D6 - - - B5 - G5 - ' +
          'E6 - D6 - C6 - G5 - Bb5 - C6 - G5 - - - ' +
          'A5 - C6 - F6 - E6 - C6 - A5 - F5 - - - ' +
          'Ab5 - C6 - D6 - F6 - D6 - C6 - Ab5 - - - ' +
          'G5 - A5 - B5 - D6 - F6 - D6 - B5 - - -',
        arp: '--0--2--3--2-1-3', arpOctave: 4,
        roots: 'C3 A2 D3 G2 C3 F2 F2 G2', bass: 'r---f---r---f-f-',
      }),
      // The clockwork soldiers get their turn
      B: part({
        bars: 'F3 A3 C4 E4|G3 B3 D4 F4|E3 G3 B3 D4|A3 C4 E4 G4|D4 F4 A4 C5|G3 B3 D4 F4|C4 E4 G4 B4|G3 B3 D4 F4',
        melody:
          'A5 C6 F6 C6 A5 - C6 - E6 - - - C6 - A5 - ' +
          'B5 D6 G6 D6 B5 - D6 - F6 - - - D6 - B5 - ' +
          'G5 B5 E6 B5 G5 - B5 - D6 - - - B5 - G5 - ' +
          'A5 C6 E6 C6 A5 - C6 - E6 - D6 - C6 - - - ' +
          'D6 - A5 - F5 - A5 - D6 - E6 - F6 - - - ' +
          'D6 - B5 - G5 - B5 - D6 - E6 - F6 - - - ' +
          'E6 - G6 - E6 - C6 - G5 - C6 - E6 - - - ' +
          'D6 - - - B5 - G5 - A5 - B5 - D6 - - -',
        arp: '0-2-3-2-0-2-3-2-', arpOctave: 2,
        roots: 'F2 G2 E2 A2 D3 G2 C3 G2', bass: 'r-r-f-r-r-r-f-o-',
      }),
    },
    form: [['A', 0, 'lbcktx'], ['A', 0, 'lhbcksta'], ['B', 0, 'lbckst'], ['A', -1, 'lbax'], ['B', 0, 'lhbckstx'], ['A', 0, 'lbcksta']],
    fanfare: [['G4', 0], ['G4', 0.16], ['C5', 0.32], ['E5', 0.56], ['G5', 0.8], ['C6', 1.1]],
  },

  // The Five Sisters: a minor-key reel, stamped out on the bings
  sisters: {
    bpm: 116, swing: 0.08, voice: 'fiddle', leadLen: 1.25, extra: 'bodhran', extraSteps: [0, 3, 6, 8, 10, 13, 14],
    chordCutoff: 1200, chordHits: [0, 6, 12], chordLen: 1.8,
    kickSteps: [0, 4, 8, 12], snareSteps: [4, 12, 15],
    parts: {
      A: part({
        bars: 'A3 C4 E4 A4|G3 B3 D4 G4|A3 C4 E4 A4|E3 G3 B3 E4|F3 A3 C4 F4|G3 B3 D4 G4|A3 C4 E4 A4|E3 G#3 B3 E4',
        melody:
          'A5 - E5 A5 C6 A5 E5 A5 B5 A5 G5 E5 D5 E5 G5 A5 ' +
          'B5 - G5 B5 D6 B5 G5 B5 A5 G5 E5 D5 B4 D5 E5 G5 ' +
          'A5 - E5 A5 C6 A5 E5 A5 C6 D6 E6 D6 C6 B5 A5 G5 ' +
          'E5 G5 B5 E6 D6 B5 G5 B5 A5 G5 E5 D5 E5 - E5 - ' +
          'C6 - A5 C6 F6 C6 A5 C6 E6 - C6 E6 D6 C6 A5 C6 ' +
          'D6 - B5 D6 G6 D6 B5 D6 E6 D6 B5 G5 A5 B5 D6 E6 ' +
          'E6 D6 C6 B5 A5 - E5 A5 C6 B5 A5 G5 E5 G5 A5 B5 ' +
          'C6 A5 B5 G#5 E5 G#5 B5 D6 C6 B5 A5 G#5 B5 - E6 -',
        arp: '3-----2-----3-1-', arpOctave: 1,
        roots: 'A2 G2 A2 E2 F2 G2 A2 E2', bass: 'r-r-f-r-r-r-f-r-',
      }),
      // Up to the major and over the top of the hill
      B: part({
        bars: 'C4 E4 G4 C5|G3 B3 D4 G4|A3 C4 E4 A4|E3 G3 B3 E4|F3 A3 C4 F4|C4 E4 G4 C5|D4 F4 A4 D5|E3 G#3 B3 E4',
        melody:
          'G5 - E6 - G6 E6 C6 E6 G6 - E6 C6 D6 E6 D6 C6 ' +
          'B5 - D6 - G6 D6 B5 D6 G6 - D6 B5 C6 D6 C6 B5 ' +
          'A5 - C6 - E6 C6 A5 C6 E6 - D6 C6 B5 C6 B5 A5 ' +
          'G5 - B5 - E6 B5 G5 B5 D6 - B5 G5 A5 B5 A5 G5 ' +
          'A5 - C6 - F6 C6 A5 C6 F6 - E6 C6 D6 C6 A5 C6 ' +
          'G5 - C6 - E6 C6 G5 C6 E6 - G6 E6 D6 C6 B5 C6 ' +
          'D6 - F6 - A6 F6 D6 F6 A6 - F6 D6 E6 D6 C6 B5 ' +
          'G#5 - B5 - E6 B5 G#5 B5 D6 C6 B5 G#5 E5 - E5 -',
        arp: '0-------2-------', arpOctave: 2,
        roots: 'C3 G2 A2 E2 F2 C3 D3 E2', bass: 'r---f---r---f-r-',
      }),
    },
    form: [['A', 0, 'lbcx'], ['A', 0, 'lhbckt'], ['B', 0, 'lbckst'], ['A', -1, 'lhbx'], ['B', 0, 'lhbckstx'], ['A', 0, 'lhbcksta']],
    fanfare: [['A4', 0], ['E5', 0.16], ['A5', 0.32], ['G5', 0.56], ['E5', 0.8], ['A5', 1.1]],
  },

  // The Dechmont Incident: a theremin over a nervous pulse
  dechmont: {
    bpm: 142, swing: 0, voice: 'theremin', leadLen: 5.5, extra: 'blip', extraSteps: [2, 5, 11],
    chordCutoff: 1700, chordHits: [0, 6, 10], chordLen: 2.4,
    kickSteps: [0, 4, 8, 12], snareSteps: [4, 12],
    parts: {
      A: part({
        bars: 'E3 G3 B3 F#4|C4 E4 G4 B4|A3 C4 E4 B4|B3 D#4 F#4 A4|E3 G3 B3 F#4|G3 B3 D4 A4|F3 A3 C4 E4|B3 D#4 F#4 A4',
        melody:
          'B5 - - - - - E6 - - - - - D#6 - E6 - ' +
          'G6 - - - - - E6 - - - - - B5 - - - ' +
          'C6 - - - - - E6 - - - - - C6 - B5 - ' +
          'A5 - - - - - F#5 - - - B5 - - - - - ' +
          'B5 - - - - - E6 - - - - - F#6 - G6 - ' +
          'B6 - - - - - A6 - - - G6 - - - D6 - ' +
          'F6 - - - - - E6 - - - C6 - - - A5 - ' +
          'B5 - - - D#6 - - - F#6 - - - A6 - - -',
        arp: '0-2-3-2-1-2-3-20', arpOctave: 2,
        roots: 'E2 C3 A2 B2 E2 G2 F2 B2', bass: 'r-r-o-r-r-r-o-f-',
      }),
      // Something is answering
      B: part({
        bars: 'A3 C4 E4 G4|E3 G3 B3 D4|A3 C4 E4 G4|E3 G3 B3 D4|C4 E4 G4 B4|D4 F#4 A4 C5|A3 C4 E4 G4|B3 D#4 F#4 A4',
        melody:
          'E6 - - C6 - - A5 - - - - - B5 - C6 - ' +
          'B5 - - G5 - - E5 - - - - - - - - - ' +
          'E6 - - C6 - - A5 - - - - - C6 - D6 - ' +
          'E6 - - B5 - - G5 - - - - - - - - - ' +
          'G6 - - - - - E6 - - - C6 - - - E6 - ' +
          'F#6 - - - - - D6 - - - A5 - - - D6 - ' +
          'E6 - - - - - C6 - - - A5 - - - C6 - ' +
          'D#6 - - - F#6 - - - B5 - - - - - - -',
        arp: '0-0-2-0-0-3-0-2-', arpOctave: 2,
        roots: 'A2 E2 A2 E2 C3 D3 A2 B2', bass: 'r-rr--r-r-rr--o-',
      }),
    },
    form: [['A', -1, 'lbkta'], ['A', -1, 'lbcksta'], ['B', -1, 'lbckstx'], ['A', 0, 'lbcax'], ['B', -1, 'lhbckst'], ['A', 0, 'lbcksta']],
    fanfare: [['E5', 0], ['F#5', 0.24], ['B4', 0.48], ['E5', 0.8], ['G5', 0.95], ['B5', 1.1]],
  },
};

// Star power: sixteen seconds of showing off
export const STAR_THEME = {
  bpm: 156, swing: 0, voice: 'bells', leadLen: 1.45, extra: 'jingle', extraSteps: [2, 6, 10, 14],
  chordCutoff: 1500, chordHits: [0, 8], chordLen: 6.5,
  kickSteps: [0, 4, 8, 12], snareSteps: [4, 12],
  parts: {
    A: (() => {
      const barChords = chords('C4 E4 G4 B4|D4 F#4 A4 C5|E4 G4 B4 D5|G4 B4 D5 F5');
      return {
        barChords,
        lead: seq(
          'C5 E5 G5 C6 G5 E5 C5 E5 G5 C6 E6 C6 G5 E5 G5 C6 ' +
          'D5 F#5 A5 D6 A5 F#5 D5 F#5 A5 D6 F#6 D6 A5 F#5 A5 D6 ' +
          'E5 G5 B5 E6 B5 G5 E5 G5 B5 E6 G6 E6 B5 G5 B5 E6 ' +
          'G5 B5 D6 G6 D6 B5 G5 B5 D6 G6 B6 G6 D6 B5 D6 F6'
        ),
        bass: bassFrom('C3 D3 E3 G2', 'r-o-r-o-r-o-r-f-'),
      };
    })(),
  },
  form: [['A', 0, 'lbckstx']],
};

// Menus and results: a cosy winter lilt in F
export const MENU_THEME = {
  bpm: 108, swing: 0.1, voice: 'rhodes', leadLen: 3.4, extra: 'jingle', extraSteps: [0, 8],
  chordCutoff: 1200, chordHits: [0], chordLen: 13.5,
  kickSteps: [0, 8], snareSteps: [],
  parts: {
    A: part({
      bars: 'F3 A3 C4 E4|D3 F3 A3 C4|Bb3 D4 F4 A4|C4 E4 G4 Bb4|F3 A3 C4 E4|D3 F3 A3 C4|G3 Bb3 D4 F4|C4 E4 G4 Bb4',
      melody:
        'A4 - C5 - F5 - E5 - C5 - - A4 - - - - ' +
        'F5 - - E5 - D5 - A4 - - - C5 - - - - ' +
        'D5 - F5 - A5 - G5 - F5 - - D5 - - - - ' +
        'E5 - - D5 - C5 - G4 - - - Bb4 - C5 - - ' +
        'A4 - C5 - F5 - G5 - A5 - - F5 - - - - ' +
        'F5 - - E5 - D5 - F5 - - - A5 - - - - ' +
        'Bb5 - A5 - G5 - F5 - D5 - - G5 - - - - ' +
        'E5 - - G5 - F5 - E5 - - - C5 - - - -',
      arp: '--2-3---2-1-3---', arpOctave: 2,
      roots: 'F2 D2 Bb2 C3 F2 D2 G2 C3', bass: 'r-----f-r-----f-',
    }),
    B: part({
      bars: 'G3 Bb3 D4 F4|C4 E4 G4 Bb4|A3 C4 E4 G4|D3 F3 A3 C4|Bb3 D4 F4 A4|A3 C4 E4 G4|G3 Bb3 D4 F4|C4 E4 G4 Bb4',
      melody:
        'Bb4 - D5 - F5 - - - D5 - F5 - G5 - - - ' +
        'E5 - - - C5 - - - G4 - Bb4 - C5 - - - ' +
        'C5 - E5 - G5 - - - E5 - G5 - A5 - - - ' +
        'F5 - - - D5 - - - A4 - C5 - D5 - - - ' +
        'D5 - F5 - A5 - - - G5 - F5 - D5 - - - ' +
        'C5 - E5 - G5 - - - E5 - D5 - C5 - - - ' +
        'Bb4 - D5 - G5 - F5 - D5 - Bb4 - D5 - - - ' +
        'C5 - - - E5 - - - G5 - - - Bb5 - - -',
      arp: '0---2---3---2---', arpOctave: 2,
      roots: 'G2 C3 A2 D2 Bb2 A2 G2 C3', bass: 'r-------f-----r-',
    }),
  },
  form: [['A', 0, 'lbca'], ['A', 0, 'lbcax'], ['B', 0, 'lhbcx'], ['A', 1, 'lbcakx']],
};
