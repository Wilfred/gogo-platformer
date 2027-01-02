/**
 * The music for each level, written as patterns. Change these to change the
 * tunes.
 *
 * Rhythms have 16 steps to a bar, and "." is a rest. In drums and chords, "x"
 * is loud and "o" is soft. In the bassline, 1, 3, 5 and 7 are notes of the
 * chord counting up from its root, and 8 is the root an octave higher. In the
 * sparkle, 0 to 3 pick out the notes of the chord, lowest first.
 */

const CHORDS = {
  C: ["C2", "G3", "C4", "E4"],
  Dm: ["D2", "A3", "D4", "F4"],
  Em: ["E2", "G3", "B3", "E4"],
  E: ["E2", "G#3", "B3", "E4"],
  F: ["F1", "A3", "C4", "F4"],
  G: ["G1", "G3", "B3", "D4"],
  Am: ["A1", "A3", "C4", "E4"],
  Cmaj9: ["C2", "G3", "B3", "D4", "E4"],
  Am9: ["A1", "G3", "B3", "C4", "E4"],
  Fmaj7: ["F1", "A3", "C4", "E4", "G4"],
  G6: ["G1", "G3", "B3", "D4", "E4"],
  Dm9: ["D2", "F3", "A3", "C4", "E4"],
};
export type Chord = keyof typeof CHORDS;
export const chordNotes = (chord: Chord) => CHORDS[chord].slice(1);
export const chordRoot = (chord: Chord) => CHORDS[chord][0];

interface Groove {
  kick: string;
  snare: string;
  hat: string;
  bass: string;
  /** Short chords, strummed along with the beat. */
  strum?: string;
  /** A quick, quiet pattern that ripples through the chord. */
  sparkle?: string;
}

export interface Section {
  groove: Groove;
  /** One chord for each bar. */
  chords: Chord[];
  /** Eight notes for each bar. */
  tune?: string[];
  /** Adds a second voice underneath the tune. */
  harmony?: boolean;
  /** Ends with a roll on the drums. */
  fill?: boolean;
}

interface Mood {
  tempo: number;
  cutoff: number;
  echo: number;
  wobble: number;
}

export interface Song {
  /** How it sounds in the air and in the water. */
  dry: Mood;
  wet: Mood;
  /** From 0 for a straight beat to 1 for a very bouncy one. */
  swing: number;
  /** Soft drums, held chords, wind and bells, for the snow. */
  dreamy?: boolean;
  /** Played in order, and then round again. */
  sections: Section[];
}

// ---- Level 1: sunny and bouncy ----

const SUNNY_CHORDS: Chord[] = ["C", "Am", "F", "G", "C", "Em", "F", "G"];
const SUNNY_TUNE = [
  "E5 . G5 . C6 . G5 .",
  "A5 . G5 E5 . . C5 .",
  "F5 . A5 . C6 . A5 .",
  "G5 . . D5 G5 . . .",
  "E5 . G5 . C6 . D6 .",
  "B5 . G5 . E5 . . .",
  "F5 . G5 A5 . C6 . A5",
  "G5 . D5 . G5 . . .",
];
const SUNNY_GROOVE: Groove = {
  kick: "x.....x.x.......",
  snare: "....x.......x..o",
  hat: "x.o.x.o.x.o.x.oo",
  bass: "1..1..5.8..5..3.",
  strum: "..x...x...x...x.",
};

const bouncy: Song = {
  dry: { tempo: 116, cutoff: 9000, echo: 0.08, wobble: 0 },
  wet: { tempo: 84, cutoff: 750, echo: 0.4, wobble: 0.6 },
  swing: 0.25,
  sections: [
    { groove: SUNNY_GROOVE, chords: SUNNY_CHORDS, tune: SUNNY_TUNE, fill: true },
    {
      groove: { ...SUNNY_GROOVE, sparkle: "0.1.2.1.0.1.2.1." },
      chords: SUNNY_CHORDS,
      tune: SUNNY_TUNE,
      harmony: true,
      fill: true,
    },
    {
      groove: {
        kick: "x...x...x...x...",
        snare: "....x.......x...",
        hat: "..x...x...x...x.",
        bass: "1.1.5.5.8.8.5.3.",
        strum: "x..x..x.....x...",
        sparkle: "0121012101210121",
      },
      chords: ["F", "G", "Em", "Am", "Dm", "G", "C", "G"],
      tune: [
        "A5 . F5 A5 C6 . A5 .",
        "B5 . G5 B5 D6 . B5 .",
        "G5 . E5 G5 B5 . G5 .",
        "A5 . . G5 E5 . . .",
        "F5 . D5 F5 A5 . F5 .",
        "G5 . A5 B5 D6 . B5 .",
        "C6 . G5 . E5 . G5 .",
        "D5 . G5 . B5 . . .",
      ],
      fill: true,
    },
  ],
};

// ---- Level 2: soft and snowy ----

const SNOW_GROOVE: Groove = {
  kick: "x.........x.....",
  snare: "....o.......o...",
  hat: "..o...o...o...oo",
  bass: "1.....1.5.....8.",
};
const SNOW_CHORDS: Chord[] = [
  "Cmaj9", "Cmaj9", "Am9", "Am9", "Fmaj7", "Fmaj7", "G6", "G6",
];

const snowy: Song = {
  dry: { tempo: 74, cutoff: 6000, echo: 0.3, wobble: 0 },
  wet: { tempo: 54, cutoff: 650, echo: 0.5, wobble: 0.6 },
  swing: 0.35,
  dreamy: true,
  sections: [
    { groove: SNOW_GROOVE, chords: SNOW_CHORDS },
    {
      groove: { ...SNOW_GROOVE, sparkle: "0...1...2...3..." },
      chords: SNOW_CHORDS,
      tune: [
        "E5 . . . G5 . . .",
        "D5 . . . . . B4 .",
        "C5 . . . E5 . . .",
        "B4 . . . . . . .",
        "A4 . . . C5 . E5 .",
        "G5 . . . . . E5 .",
        "D5 . . . E5 . . .",
        "B4 . . . . . . .",
      ],
    },
    {
      groove: {
        kick: "x......xx.......",
        snare: "....o.......o..o",
        hat: "o.o.o.o.o.o.o.o.",
        bass: "1..5..8.7..5..3.",
        sparkle: "0.1.2.3.2.1.2.1.",
      },
      chords: ["Fmaj7", "G6", "Am9", "Am9", "Dm9", "G6", "Cmaj9", "Cmaj9"],
      tune: [
        "A5 . . G5 . . E5 .",
        "D5 . . E5 . . G5 .",
        "E5 . . . . . . .",
        ". . C5 . D5 . E5 .",
        "F5 . . E5 . . C5 .",
        "D5 . . B4 . . D5 .",
        "E5 . . . . . . .",
        ". . . . . . . .",
      ],
    },
  ],
};

// ---- Level 3: a chase with the big monster ----

const CHASE_CHORDS: Chord[] = ["Am", "Am", "F", "G", "Am", "C", "Dm", "E"];
const CHASE_TUNE = [
  "A4 A4 C5 A4 D5 A4 C5 B4",
  "A4 A4 E5 . D5 C5 B4 .",
  "F4 A4 C5 A4 F5 . E5 D5",
  "D5 . B4 D5 G5 . F5 .",
  "E5 E5 . E5 D5 C5 D5 E5",
  "G5 . E5 C5 G5 . E5 .",
  "F5 E5 D5 . A5 . F5 D5",
  "E5 . G#5 . B5 B5 B5 .",
];
const CHASE_GROOVE: Groove = {
  kick: "x.....x.x.x.....",
  snare: "....x.......x...",
  hat: "x.o.x.o.x.o.x.o.",
  bass: "1.8.1.8.1.8.5.7.",
  strum: "x.....x.....x...",
};

const stompy: Song = {
  dry: { tempo: 156, cutoff: 10000, echo: 0.05, wobble: 0 },
  wet: { tempo: 104, cutoff: 700, echo: 0.4, wobble: 0.6 },
  swing: 0,
  sections: [
    { groove: CHASE_GROOVE, chords: CHASE_CHORDS, tune: CHASE_TUNE, fill: true },
    {
      groove: {
        ...CHASE_GROOVE,
        kick: "x...x...x...x.x.",
        hat: "xoxoxoxoxoxoxoxo",
        sparkle: "0.1.2.1.0.1.2.1.",
      },
      chords: CHASE_CHORDS,
      tune: CHASE_TUNE,
      harmony: true,
      fill: true,
    },
    {
      // Heavy, stomping footsteps.
      groove: {
        kick: "x.......x.......",
        snare: "........x.....o.",
        hat: "x...x...x...x...",
        bass: "1.1...1.1.5.7.5.",
        strum: "x.......x.......",
        sparkle: "0120120120120120",
      },
      chords: ["F", "G", "Am", "Am", "F", "G", "E", "E"],
      tune: [
        "C6 . . . A5 . F5 .",
        "D6 . . . B5 . G5 .",
        "C6 . B5 . A5 . E5 .",
        "A5 . . . . . . .",
        "C6 . . . A5 . C6 .",
        "D6 . . . B5 . D6 .",
        "E6 . D6 . B5 . G#5 .",
        "E5 G#5 B5 D6 E6 . . .",
      ],
      fill: true,
    },
  ],
};

// ---- Level 4: drums on the volcano ----

const FIERY_CHORDS: Chord[] = ["Dm", "Dm", "F", "G", "Dm", "C", "Am", "Am"];
const FIERY_TUNE = [
  "D5 . D5 F5 . D5 A5 .",
  "G5 F5 D5 . C5 . D5 .",
  "F5 . F5 A5 . F5 C6 .",
  "B5 A5 G5 . D5 . G5 .",
  "A5 . A5 F5 . D5 F5 .",
  "G5 . E5 . C5 . E5 .",
  "A5 . E5 . C5 E5 A5 .",
  "G5 . E5 . A4 . . .",
];
const FIERY_GROOVE: Groove = {
  kick: "x..x..x.x..x..x.",
  snare: "....o..o....x.oo",
  hat: "x.oxx.oxx.oxx.ox",
  bass: "1..1..5.1..1..8.",
  strum: "x.....x...x.....",
};

const fiery: Song = {
  dry: { tempo: 138, cutoff: 9500, echo: 0.1, wobble: 0 },
  wet: { tempo: 96, cutoff: 750, echo: 0.4, wobble: 0.6 },
  swing: 0.1,
  sections: [
    { groove: FIERY_GROOVE, chords: FIERY_CHORDS, tune: FIERY_TUNE, fill: true },
    {
      groove: { ...FIERY_GROOVE, sparkle: "0.1.2.1.0.1.2.1." },
      chords: FIERY_CHORDS,
      tune: FIERY_TUNE,
      harmony: true,
      fill: true,
    },
    {
      // Mostly drums.
      groove: {
        kick: "x..x..x.x.x.x.x.",
        snare: "..o.x..oo.o.x.xx",
        hat: "x.x.x.x.x.x.x.x.",
        bass: "1.....1.....5.7.",
        sparkle: "0...2...1...2...",
      },
      chords: ["Dm", "Dm", "F", "C"],
      fill: true,
    },
  ],
};

// ---- Level 5: sneaking up on the giant toilet ----

const PLUMB_CHORDS: Chord[] = ["Am", "Am", "Dm", "E", "Am", "F", "E", "Am"];
const PLUMB_TUNE = [
  "A4 . C5 . E5 . C5 .",
  "D5 C5 B4 . A4 . . .",
  "D5 . F5 . A5 . F5 .",
  "G#5 . E5 . B4 . . .",
  "A5 . E5 . C5 . E5 .",
  "F5 . C5 . A4 . C5 .",
  "B4 . D5 . G#5 . E5 .",
  "A5 . . E5 A4 . . .",
];
const PLUMB_GROOVE: Groove = {
  kick: "x.......x.x.....",
  snare: "....x.......x..o",
  hat: "x..ox..ox..ox..o",
  bass: "1...5...8...5.3.",
  strum: "....x.......x...",
};

const plumby: Song = {
  dry: { tempo: 126, cutoff: 9000, echo: 0.1, wobble: 0 },
  wet: { tempo: 90, cutoff: 750, echo: 0.4, wobble: 0.7 },
  swing: 0.5,
  sections: [
    { groove: PLUMB_GROOVE, chords: PLUMB_CHORDS, tune: PLUMB_TUNE, fill: true },
    {
      groove: {
        ...PLUMB_GROOVE,
        kick: "x...x...x...x...",
        strum: "..x...x...x...x.",
        sparkle: "0...2...1...2...",
      },
      chords: ["C", "G", "Am", "Em", "F", "C", "Dm", "E"],
      tune: [
        "G5 . E5 . C5 . E5 .",
        "D5 . G5 . B5 . . .",
        "C6 . A5 . E5 . A5 .",
        "G5 . E5 . B4 . . .",
        "A5 . F5 . C5 . F5 .",
        "G5 . E5 . C5 . . .",
        "F5 . D5 . A5 . F5 .",
        "E5 . G#5 . B5 . . .",
      ],
      fill: true,
    },
    { groove: PLUMB_GROOVE, chords: PLUMB_CHORDS, tune: PLUMB_TUNE, harmony: true, fill: true },
  ],
};

export const SONGS = { bouncy, snowy, stompy, fiery, plumby };
export type SongName = keyof typeof SONGS;
