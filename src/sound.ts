import * as Tone from "tone";

/** The notes of the bouncy tune, with eight steps in each bar. */
const BARS = [
  { bass: "C2", chord: ["E4", "G4", "C5"], tune: "E5 . G5 . C6 . G5 ." },
  { bass: "A1", chord: ["E4", "A4", "C5"], tune: "A5 . G5 E5 . . C5 ." },
  { bass: "F1", chord: ["F4", "A4", "C5"], tune: "F5 . A5 . C6 . A5 ." },
  { bass: "G1", chord: ["D4", "G4", "B4"], tune: "G5 . . D5 G5 . . ." },
  { bass: "C2", chord: ["E4", "G4", "C5"], tune: "E5 . G5 . C6 . D6 ." },
  { bass: "E2", chord: ["E4", "G4", "B4"], tune: "B5 . G5 . E5 . . ." },
  { bass: "F1", chord: ["F4", "A4", "C5"], tune: "F5 . G5 A5 . C6 . A5" },
  { bass: "G1", chord: ["D4", "G4", "B4"], tune: "G5 . D5 . G5 . . ." },
].map((bar) => ({ ...bar, tune: bar.tune.split(" ") }));

/** A fast, stompy chase tune for the big monster. */
const STOMPS = [
  { bass: "A1", chord: ["A3", "C4", "E4"], tune: "A4 A4 C5 A4 D5 A4 C5 B4" },
  { bass: "A1", chord: ["A3", "C4", "E4"], tune: "A4 A4 E5 . D5 C5 B4 ." },
  { bass: "F1", chord: ["A3", "C4", "F4"], tune: "F4 A4 C5 A4 F5 . E5 D5" },
  { bass: "G1", chord: ["G3", "B3", "D4"], tune: "D5 . B4 D5 G5 . F5 ." },
  { bass: "A1", chord: ["A3", "C4", "E4"], tune: "E5 E5 . E5 D5 C5 D5 E5" },
  { bass: "C2", chord: ["G3", "C4", "E4"], tune: "G5 . E5 C5 G5 . E5 ." },
  { bass: "D2", chord: ["A3", "D4", "F4"], tune: "F5 E5 D5 . A5 . F5 D5" },
  { bass: "E2", chord: ["G#3", "B3", "E4"], tune: "E5 . G#5 . B5 B5 B5 ." },
].map((bar) => ({ ...bar, tune: bar.tune.split(" ") }));

/** Slow chords for the snow, each two bars long. */
const PADS = [
  ["C3", "G3", "D4", "E4"],
  ["A2", "E3", "B3", "C4"],
  ["F2", "C3", "E4", "A4"],
  ["G2", "D3", "B3", "E4"],
];
/** The icy bells pick from these notes, so they never clash. */
const BELLS = ["C5", "D5", "E5", "G5", "A5", "C6", "D6", "E6"];

/** How each song sounds in the air and in the water. */
const SONGS = {
  bouncy: {
    dry: { tempo: 116, cutoff: 9000, echo: 0, wobble: 0 },
    wet: { tempo: 84, cutoff: 750, echo: 0.4, wobble: 0.6 },
  },
  stompy: {
    dry: { tempo: 156, cutoff: 9000, echo: 0, wobble: 0 },
    wet: { tempo: 104, cutoff: 700, echo: 0.4, wobble: 0.6 },
  },
  snowy: {
    dry: { tempo: 66, cutoff: 5000, echo: 0.35, wobble: 0 },
    wet: { tempo: 48, cutoff: 600, echo: 0.5, wobble: 0.6 },
  },
};
type Song = keyof typeof SONGS;

const MUTE_KEY = "gogo-muted";

/** Music and sound effects, all synthesised. Silent until `start`. */
export class Sound {
  /** Everything passes through here on its way to the speakers. */
  output: Tone.Gain | null = null;
  muted = false;

  private underwater = false;
  private song: Song = "bouncy";
  private music: ReturnType<typeof createMusic> | null = null;
  private effects: ReturnType<typeof createEffects> | null = null;

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === "1";
    } catch {
      // Storage can be unavailable; sound is simply on.
    }
    // Browsers only allow sound once the player has pressed something.
    const gestures = ["keydown", "pointerdown", "pointerup", "click"];
    const wake = async () => {
      await Tone.start();
      if (Tone.getContext().state !== "running") return;
      for (const type of gestures) removeEventListener(type, wake, true);
      this.start();
    };
    for (const type of gestures) addEventListener(type, wake, true);
    document.addEventListener("visibilitychange", () => this.applyMute());
  }

  /** Turns everything down while the game is paused. */
  setPaused(paused: boolean) {
    this.output?.gain.rampTo(paused ? 0.25 : 0.8, 0.2);
  }

  toggleMute() {
    this.muted = !this.muted;
    this.applyMute();
    try {
      localStorage.setItem(MUTE_KEY, this.muted ? "1" : "0");
    } catch {
      // The choice just won't be remembered.
    }
  }

  setUnderwater(underwater: boolean) {
    if (underwater === this.underwater) return;
    this.underwater = underwater;
    this.music?.setUnderwater(underwater);
  }

  setSong(song: Song) {
    this.song = song;
    this.music?.setSong(song);
  }

  play(effect: keyof ReturnType<typeof createEffects>) {
    this.effects?.[effect]();
  }

  private start() {
    if (this.output) return;
    this.output = new Tone.Gain(0.8).toDestination();
    this.effects = createEffects(this.output);
    this.music = createMusic(this.output);
    this.music.setUnderwater(this.underwater);
    this.music.setSong(this.song);
    this.applyMute();
  }

  private applyMute() {
    Tone.getDestination().mute = this.muted || document.hidden;
  }
}

function createMusic(output: Tone.Gain) {
  const wobble = new Tone.Vibrato({ frequency: 2.5, depth: 0.25, wet: 0 }).connect(output);
  const echo = new Tone.FeedbackDelay({ delayTime: 0.33, feedback: 0.4, wet: 0 }).connect(wobble);
  const filter = new Tone.Filter(SONGS.bouncy.dry.cutoff, "lowpass").connect(echo);

  const lead = new Tone.Synth({
    volume: -17,
    oscillator: { type: "square8" },
    envelope: { attack: 0.01, decay: 0.15, sustain: 0.25, release: 0.15 },
  }).connect(filter);
  const bubbleLead = new Tone.Synth({
    volume: -14,
    oscillator: { type: "sine" },
    envelope: { attack: 0.06, decay: 0.3, sustain: 0.4, release: 0.8 },
  }).connect(filter);
  const chords = new Tone.PolySynth(Tone.Synth, {
    volume: -23,
    oscillator: { type: "triangle" },
    envelope: { attack: 0.01, decay: 0.2, sustain: 0.1, release: 0.2 },
  }).connect(filter);
  const bass = new Tone.Synth({
    volume: -11,
    oscillator: { type: "triangle" },
    envelope: { attack: 0.01, decay: 0.25, sustain: 0.3, release: 0.1 },
  }).connect(filter);

  const kick = new Tone.MembraneSynth({
    volume: -10,
    octaves: 5,
    envelope: { attack: 0.001, decay: 0.25, sustain: 0, release: 0.1 },
  }).connect(filter);
  const drum = (volume: number, decay: number, type: "white" | "pink") =>
    new Tone.NoiseSynth({
      volume,
      noise: { type },
      envelope: { attack: 0.001, decay, sustain: 0 },
    }).connect(filter);
  const snare = drum(-17, 0.14, "pink");
  const hat = drum(-32, 0.04, "white");

  let wet = false;
  /** Plays a tune. Driving ones add drums and a galloping bass. */
  const play = (bars: typeof BARS, driving = false) => new Tone.Sequence<number>(
    (time, step) => {
      const bar = bars[Math.floor(step / 8)];
      const beat = step % 8;
      const note = bar.tune[beat];
      if (note !== ".") {
        if (wet) bubbleLead.triggerAttackRelease(Tone.Frequency(note).transpose(-12).toFrequency(), "4n", time);
        else lead.triggerAttackRelease(note, "8n", time);
      }
      if (driving) {
        const octave = Tone.Frequency(bar.bass).transpose(beat % 2 ? 12 : 0).toFrequency();
        bass.triggerAttackRelease(octave, "16n", time);
        if (beat % 4 === 0 || beat === 3) kick.triggerAttackRelease("C1", "8n", time);
        if (beat % 4 === 2) snare.triggerAttackRelease("16n", time);
        hat.triggerAttackRelease("32n", time);
      } else if (beat % 4 === 0) {
        bass.triggerAttackRelease(bar.bass, "8n", time);
      }
      if (beat % 4 === 2) chords.triggerAttackRelease(bar.chord, "16n", time);
    },
    Array.from({ length: bars.length * 8 }, (_, i) => i),
    "8n",
  );

  // The snow music: soft chords, a little wind, and bells now and then.
  const hall = new Tone.Reverb({ decay: 6, wet: 0.6 }).connect(filter);
  const pad = new Tone.PolySynth(Tone.Synth, {
    volume: -10,
    oscillator: { type: "triangle" },
    envelope: { attack: 2, decay: 1, sustain: 0.7, release: 4 },
  }).connect(hall);
  const bells = new Tone.PolySynth(Tone.Synth, {
    volume: -11,
    oscillator: { type: "sine" },
    envelope: { attack: 0.005, decay: 1.2, sustain: 0, release: 1.2 },
  }).connect(hall);
  const gusts = new Tone.AutoFilter({ frequency: 0.08, baseFrequency: 250, octaves: 2 })
    .connect(filter)
    .start();
  const wind = new Tone.Noise({ type: "pink", volume: -29, fadeIn: 2, fadeOut: 1 }).connect(gusts);
  const snowy = new Tone.Sequence<number>(
    (time, step) => {
      if (step % 16 === 0) pad.triggerAttackRelease(PADS[step / 16], "1m + 2n", time);
      if (Math.random() < (step % 4 === 0 ? 0.55 : 0.16)) {
        const note = BELLS[Math.floor(Math.random() * BELLS.length)];
        bells.triggerAttackRelease(note, "4n", time, 0.4 + Math.random() * 0.6);
      }
    },
    Array.from({ length: PADS.length * 16 }, (_, i) => i),
    "8n",
  );

  const parts = { bouncy: play(BARS), stompy: play(STOMPS, true), snowy };
  const transport = Tone.getTransport();
  let song: Song | null = null;
  const applyWater = (time: number) => {
    if (!song) return;
    const to = SONGS[song][wet ? "wet" : "dry"];
    filter.frequency.rampTo(to.cutoff, time);
    echo.wet.rampTo(to.echo, time);
    wobble.wet.rampTo(to.wobble, time);
    transport.bpm.rampTo(to.tempo, time);
  };

  return {
    setUnderwater(underwater: boolean) {
      wet = underwater;
      applyWater(0.5);
    },
    setSong(next: Song) {
      if (next === song) return;
      song = next;
      transport.stop();
      transport.cancel();
      for (const part of Object.values(parts)) part.stop(0);
      for (const synth of [chords, pad, bells]) synth.releaseAll();
      if (song === "snowy") wind.start();
      else if (wind.state === "started") wind.stop();
      applyWater(0.1);
      parts[song].start(0);
      transport.start("+0.1", 0);
    },
  };
}

function createEffects(output: Tone.Gain) {
  const blip = (type: "square8" | "triangle" | "sine", volume: number, release = 0.08) =>
    new Tone.PolySynth(Tone.Synth, {
      volume,
      oscillator: { type },
      envelope: { attack: 0.005, decay: 0.08, sustain: 0.3, release },
    }).connect(output);
  const chime = blip("triangle", -7, 0.3);

  const slide = new Tone.Synth({
    volume: -9,
    oscillator: { type: "triangle" },
    envelope: { attack: 0.005, decay: 0.1, sustain: 0.5, release: 0.06 },
  }).connect(output);
  const splashFilter = new Tone.Filter(1800, "lowpass").connect(output);
  const splash = new Tone.NoiseSynth({
    volume: -14,
    noise: { type: "pink" },
    envelope: { attack: 0.01, decay: 0.45, sustain: 0 },
  }).connect(splashFilter);

  // A synth can't be started twice at the same moment.
  let last = 0;
  const soon = () => (last = Math.max(Tone.now(), last + 0.02));
  const sweep = (stops: number[], each: number) => {
    const time = soon();
    slide.frequency.cancelScheduledValues(time);
    slide.triggerAttackRelease(stops[0], each * (stops.length - 1), time);
    stops.slice(1).forEach((stop, i) => {
      slide.frequency.exponentialRampToValueAtTime(stop, time + each * (i + 1));
    });
  };
  const tune = (notes: string[], gap: number) => {
    const time = soon();
    notes.forEach((note, i) => chime.triggerAttackRelease(note, gap, time + i * gap));
  };

  return {
    jump: () => sweep([280, 620], 0.14),
    gem: () => tune(["B5", "E6", "G6", "B6"], 0.07),
    bump: () => sweep([330, 130, 240, 110], 0.1),
    squash: () => sweep([180, 90, 700], 0.11),
    splash: () => splash.triggerAttackRelease(0.4, soon()),
    win: () => tune(["C5", "E5", "G5", "C6", "G5", "C6", "E6", "G6"], 0.13),
  };
}
