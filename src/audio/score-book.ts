// ─────────────────────────────────────────────────────────────────────────────
// score-book.ts — the music, written down.
//
// Everything is in D minor, and that is not an accident: the engine drones on D
// and climbs to A under boost, the casing ping is a D, the lock tone is D + A,
// the combo steps climb from D. The cockpit and the score are one instrument.
//
// A bar is sixteen steps. A lane is a list of bars, cycled; each bar is a string
// with one character per step:
//   drums   x = hit    o = soft hit    . = rest
//   bass    1 = the chord's root    8 = the root an octave up    5 = its fifth
//           7 = its flat seventh    2 = the semitone above the root (the nervous one)
//           - = keep holding the note    . = rest
//   arp     0 1 2 = the chord's three notes, 3 4 5 = the same an octave up, 6 = the top
// Lanes of different lengths drift against each other and against the chords,
// which is where the variety comes from. The lead is a melody, so it is written
// as notes: [step within the chord cycle, semitones above D3, length in steps].
//
// `joins` is the fight talking: each lane comes in once the intensity (0..1, from
// the drones alive and the combo) reaches its number. 0 = always there.
// ─────────────────────────────────────────────────────────────────────────────

/** `root`: semitones from D for the bass. `pad`: the three sustained notes, in semitones above D3. */
export interface Chord {
  root: number;
  pad: readonly [number, number, number];
}

export type LeadNote = readonly [step: number, semitones: number, length: number];
export type Lane = "kick" | "hat" | "rim" | "tom" | "bass" | "arp" | "lead";

export interface Mood {
  chords: readonly Chord[]; // one per bar, cycled
  kick: readonly string[];
  hat: readonly string[];
  rim: readonly string[];
  tom: readonly string[];
  bass: readonly string[];
  arp: readonly string[];
  lead: readonly LeadNote[];
  /** The lead plays the first time through only (the debrief resolves once, then rests). */
  leadOnce: boolean;
  /** Octaves the bass sits below its usual register. */
  bassDrop: number;
  /** Levels of the two sustained layers, 0..1: the pad, and the uneasy high drone. */
  pad: number;
  drone: number;
  /** Pad brightness in Hz: when it is calm, and when the fight is at its height. */
  bright: readonly [number, number];
  joins: Readonly<Record<Lane, number>>;
  /** Start on the very next step instead of waiting for the beat (silences do not wait). */
  abrupt: boolean;
}

// ── the harmony ──
const Dm: Chord = { root: 0, pad: [0, 7, 15] }; // D A F
const Dm9: Chord = { root: 0, pad: [3, 7, 14] }; // F A E
const BbM7: Chord = { root: -4, pad: [-4, 3, 7] }; // B♭ F A
const Bb: Chord = { root: -4, pad: [-4, 5, 12] }; // B♭ G D  (with the sixth: it wants to move)
const C: Chord = { root: -2, pad: [-2, 5, 14] }; // C G E
const F: Chord = { root: 3, pad: [-2, 3, 7] }; // C F A
const Gm: Chord = { root: -7, pad: [0, 5, 8] }; // D G B♭
const Am: Chord = { root: -5, pad: [2, 7, 10] }; // E A C
const A: Chord = { root: -5, pad: [2, 7, 11] }; // E A C♯: the dominant, with its leading note
const Dsus2: Chord = { root: 0, pad: [0, 7, 14] }; // D A E
const Dsus4: Chord = { root: 0, pad: [0, 7, 17] }; // D A G
const EbOverD: Chord = { root: 0, pad: [1, 5, 8] }; // E♭ G B♭ over a D in the bass: the walls closing in
const D5: Chord = { root: 0, pad: [0, 7, 12] }; // D A D: no third, no comfort
const BbTritone: Chord = { root: -4, pad: [-4, 2, 8] }; // B♭ E B♭: the klaxon's interval, held
const Dmaj: Chord = { root: 0, pad: [0, 7, 16] }; // D A F♯: the third turns major — you made it

const REST = "................";
const NONE: readonly string[] = [];
const ALWAYS: Record<Lane, number> = { kick: 0, hat: 0, rim: 0, tom: 0, bass: 0, arp: 0, lead: 0 };

function mood(m: Partial<Mood> & Pick<Mood, "chords">): Mood {
  return {
    kick: NONE, hat: NONE, rim: NONE, tom: NONE, bass: NONE, arp: NONE, lead: [], leadOnce: false,
    bassDrop: 0, pad: 0, drone: 0, bright: [700, 700], joins: ALWAYS, abrupt: false, ...m,
  };
}

// The frigate's motif: D down to B♭, then the leap of a tritone to E — the klaxon's
// two notes — and a slow walk home. Bars 5–8 answer it a fourth higher and hang on the dominant.
const MOTIF: LeadNote[] = [
  [0, 0, 6], [6, -4, 6], [12, 2, 10], [22, 3, 4], [26, 2, 2], [28, 0, 4],
  [32, 0, 6], [38, -4, 6], [44, 2, 10], [54, 3, 4], [58, 2, 2], [60, 0, 4],
  [64, 5, 6], [70, 1, 6], [76, 7, 10], [86, 8, 4], [90, 7, 2], [92, 5, 4],
  [96, 7, 8], [104, 11, 8], [112, 14, 12],
];

export const BOOK = {
  /** Behind the title card: a low pulse, a pad that breathes, a sonar pluck now and then. */
  title: mood({
    chords: [Dm9, Dm9, BbM7, BbM7, Gm, Gm, Am, Am],
    bass: ["1-----..1---....", "1-----..1---..5."],
    arp: [REST, "......4.........", REST, "..3.......5....."],
    pad: 1, bright: [750, 750],
  }),

  /** FIRST CONTACT (and the launch before it): lean and driving. Bass and kick first; the rest has to be earned. */
  contact: mood({
    chords: [Dm, Dm, Dm, Dm, Bb, Bb, C, C],
    kick: ["x...x...x...x..."],
    hat: ["..x...x...x...x.", "..x...x...x.o.xo"],
    rim: ["....x.......x...", "....x.......x..o"],
    bass: ["1..1..1...1.1.8.", "1..1..1...1.5.7."],
    arp: ["0.2.4.2.0.2.4.5.", "0.2.4.2.3.2.4.6."],
    pad: 0.5, bright: [500, 1500],
    joins: { ...ALWAYS, hat: 0.2, rim: 0.4, arp: 0.5 },
  }),

  /** DEBRIS FIELD: sparse and tense. Long low notes, the odd knock, a second that will not resolve. */
  debris: mood({
    chords: [Dsus2, Dsus2, EbOverD, Dsus2],
    kick: ["x...............", "x.........x.....", "x...............", "x.....x...x....."],
    rim: ["......o.....x...", "....o...........", "......x......o..", "..........o....."],
    tom: [REST, "..............x.", REST, "............x.x."],
    bass: ["1-----------....", REST, "2-----------....", "1-------....1-.."],
    arp: ["....3...........", REST, "..........4.....", REST],
    pad: 0.7, drone: 0.6, bright: [380, 900],
    joins: { ...ALWAYS, rim: 0.15, tom: 0.45 },
  }),

  /** INTERCEPTORS: urgent. A gallop in the bass, sixteenths on top, the dominant every fourth bar. */
  interceptors: mood({
    chords: [Dm, F, Gm, A],
    kick: ["x...x...x...x.x."],
    hat: ["xoxoxoxoxoxoxoxo"],
    rim: ["....x.......x...", "....x.......x.x."],
    tom: [REST, REST, REST, "..........x.x.xx"],
    bass: ["1.111.111.111.11", "1.111.111.115.87"],
    arp: ["0123432101234543"],
    pad: 0.45, bright: [700, 2200],
    joins: { ...ALWAYS, hat: 0.15, rim: 0.3, tom: 0.5, arp: 0.45 },
  }),

  /** The frigate brakes in: one held note an octave under everything, and room for the sound of it. */
  arrival: mood({
    chords: [D5],
    bass: ["1---------------"],
    bassDrop: 1, pad: 0.25, drone: 0.5, bright: [300, 300],
    abrupt: true,
  }),

  /** THE FRIGATE: heavy, half-time, and it brings its own tune. */
  frigate: mood({
    chords: [D5, BbTritone, D5, BbTritone, Gm, Gm, A, A],
    kick: ["x.....x...x.....", "x.....x...x...x."],
    tom: ["........x.......", "........x.....xx"],
    hat: ["..x...x...x...x."],
    bass: ["1-----1---1-1-..", "1-----1---1-..1."],
    lead: MOTIF,
    bassDrop: 1, pad: 0.6, drone: 0.35, bright: [450, 1300],
    joins: { ...ALWAYS, hat: 0.5 },
  }),

  /** Silence, used on purpose: under the klaxon, and while the frigate comes apart. */
  hush: mood({ chords: [D5], abrupt: true }),

  /** Debrief, rank S: B♭ – C – D major, the third arriving in the melody, and a little shine on top. */
  debriefS: mood({
    chords: [Bb, C, Dmaj, Dmaj],
    bass: ["1-------1-----5-"],
    arp: ["0.1.2.3.4.3.2.1."],
    lead: [[0, 12, 12], [16, 14, 12], [32, 16, 8], [40, 19, 22]],
    leadOnce: true, pad: 0.9, bright: [1300, 1300],
  }),

  /** Rank A: the same resolve, without the shine. */
  debriefA: mood({
    chords: [Bb, C, Dmaj, Dmaj],
    bass: ["1-------1-------"],
    arp: ["0...2...4...2..."],
    lead: [[0, 12, 12], [16, 14, 12], [32, 16, 8], [40, 19, 22]],
    leadOnce: true, pad: 0.9, bright: [1100, 1100],
  }),

  /** Rank B: it gets as far as a suspended chord and stays there. Not bad. Not finished. */
  debriefB: mood({
    chords: [Bb, C, Dsus4, Dsus2],
    bass: ["1-------1-------"],
    arp: ["0...2...4......."],
    lead: [[0, 12, 12], [16, 14, 12], [32, 17, 10], [44, 14, 18]],
    leadOnce: true, pad: 0.8, bright: [900, 900],
  }),

  /** Rank C: still minor, and the melody goes down instead of up. */
  debriefC: mood({
    chords: [Gm, Am, Dm, Dm],
    bass: ["1-----------...."],
    lead: [[0, 12, 12], [16, 10, 12], [32, 7, 24]],
    leadOnce: true, pad: 0.7, bright: [600, 600],
  }),
} satisfies Record<string, Mood>;

export type MoodName = keyof typeof BOOK;
