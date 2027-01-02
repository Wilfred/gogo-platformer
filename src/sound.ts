import * as Tone from "tone";
import { chordNotes, chordRoot, SONGS, type SongName } from "./songs";

/** The icy bells pick from these notes, so they never clash. */
const BELLS = ["C5", "D5", "E5", "G5", "A5", "C6", "D6", "E6"];
/** How far above the root each bass note is, for a major or minor chord. */
const BASS_STEPS: Record<string, (minor: boolean) => number> = {
  1: () => 0,
  3: (minor) => (minor ? 3 : 4),
  5: () => 7,
  7: () => 10,
  8: () => 12,
};
const FILL = { snare: "....x..ox.xoxxxx", kick: "x.....x...x.x..." };

const MUTE_KEY = "gogo-muted";

/** Music and sound effects, all synthesised. Silent until `start`. */
export class Sound {
  /** Everything passes through here on its way to the speakers. */
  output: Tone.Gain | null = null;
  muted = false;

  private underwater = false;
  private song: SongName = "bouncy";
  private music: ReturnType<typeof createMusic> | null = null;
  private effects: ReturnType<typeof createEffects> | null = null;

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === "1";
    } catch {
      // Storage can be unavailable; sound is simply on.
    }
    // Browsers only allow sound once the player has pressed something. An iPad
    // also stops it when switching apps, and needs another press to carry on.
    const gestures = ["keydown", "pointerdown", "pointerup", "click"];
    const wake = async () => {
      if (Tone.getContext().state !== "running") await Tone.start();
      if (Tone.getContext().state === "running") this.start();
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

  setSong(song: SongName) {
    this.song = song;
    this.music?.setSong(song);
  }

  play(effect: keyof ReturnType<typeof createEffects>) {
    this.effects?.[effect]();
  }

  private start() {
    if (this.output) return;
    // Plans the music further ahead, so that it survives a stutter. Sound
    // effects don't wait for this.
    Tone.getContext().lookAhead = 0.2;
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
  const squeeze = new Tone.Compressor({ threshold: -18, ratio: 3 }).connect(output);
  const wobble = new Tone.Vibrato({ frequency: 2.5, depth: 0.25, wet: 0 }).connect(squeeze);
  const filter = new Tone.Filter(SONGS.bouncy.dry.cutoff, "lowpass").connect(wobble);
  const echo = new Tone.FeedbackDelay({ delayTime: "8n.", feedback: 0.35, wet: 0 }).connect(filter);
  const hall = new Tone.Reverb({ decay: 5, wet: 0.5 }).connect(filter);
  const left = new Tone.Panner(-0.35).connect(echo);
  const right = new Tone.Panner(0.35).connect(filter);

  // The tunes.
  const lead = new Tone.Synth({
    volume: -18,
    oscillator: { type: "fatsquare8", count: 2, spread: 12 },
    envelope: { attack: 0.01, decay: 0.15, sustain: 0.3, release: 0.15 },
  }).connect(echo);
  const second = new Tone.Synth({
    volume: -23,
    oscillator: { type: "triangle8" },
    envelope: { attack: 0.01, decay: 0.15, sustain: 0.3, release: 0.15 },
  }).connect(right);
  const bubbleLead = new Tone.Synth({
    volume: -14,
    oscillator: { type: "sine" },
    envelope: { attack: 0.06, decay: 0.3, sustain: 0.4, release: 0.8 },
  }).connect(echo);
  const softLead = new Tone.Synth({
    volume: -15,
    oscillator: { type: "triangle" },
    envelope: { attack: 0.05, decay: 0.4, sustain: 0.35, release: 1.2 },
  }).connect(hall);
  const sparkle = new Tone.Synth({
    volume: -25,
    oscillator: { type: "triangle" },
    envelope: { attack: 0.005, decay: 0.12, sustain: 0.05, release: 0.1 },
  }).connect(left);

  // The chords.
  const strum = new Tone.PolySynth(Tone.Synth, {
    volume: -23,
    oscillator: { type: "triangle8" },
    envelope: { attack: 0.005, decay: 0.15, sustain: 0.08, release: 0.15 },
  }).connect(right);
  const pad = new Tone.PolySynth(Tone.Synth, {
    volume: -20,
    oscillator: { type: "triangle" },
    envelope: { attack: 0.8, decay: 1, sustain: 0.7, release: 2 },
  }).connect(hall);

  // The rhythm. The bass has some higher notes in it so that it can still be
  // heard on a phone or a tablet.
  const bassTone = new Tone.Filter(900, "lowpass").connect(filter);
  const bass = new Tone.Synth({
    volume: -10,
    oscillator: { type: "sawtooth8" },
    envelope: { attack: 0.008, decay: 0.2, sustain: 0.45, release: 0.08 },
  }).connect(bassTone);
  const kick = new Tone.MembraneSynth({
    volume: -9,
    octaves: 5,
    envelope: { attack: 0.001, decay: 0.25, sustain: 0, release: 0.1 },
  }).connect(filter);
  const noise = (volume: number, decay: number, type: "white" | "pink", to: Tone.InputNode) =>
    new Tone.NoiseSynth({
      volume,
      noise: { type },
      envelope: { attack: 0.001, decay, sustain: 0 },
    }).connect(to);
  const snare = noise(-13, 0.14, "pink", filter);
  const hat = noise(-19, 0.04, "white", new Tone.Filter(7000, "highpass").connect(left));

  // For the snow: a little wind, and bells now and then.
  const bells = new Tone.PolySynth(Tone.Synth, {
    volume: -17,
    oscillator: { type: "sine" },
    envelope: { attack: 0.005, decay: 1.2, sustain: 0, release: 1.2 },
  }).connect(hall);
  const gusts = new Tone.AutoFilter({ frequency: 0.08, baseFrequency: 250, octaves: 2 })
    .connect(filter)
    .start();
  const wind = new Tone.Noise({ type: "pink", volume: -30, fadeIn: 2, fadeOut: 1 }).connect(gusts);

  const transport = Tone.getTransport();
  let wet = false;
  let current: SongName | null = null;
  let step = 0;
  let latest = 0;

  const loudness = (mark: string | undefined) => (mark === "x" ? 1 : mark === "o" ? 0.4 : 0);
  const shift = (note: string, semitones: number) =>
    Tone.Frequency(note).transpose(semitones).toFrequency();

  const playStep = (time: number) => {
    if (!current) return;
    const { sections, dreamy } = SONGS[current];
    // Find the section and bar that this step falls in.
    const length = sections.reduce((sum, { chords }) => sum + chords.length, 0);
    let bar = Math.floor(step / 16) % length;
    const beat = step % 16;
    step++;
    // If the device stutters, late steps all arrive at once. Skip them, as the
    // instruments can't play two notes at the same moment.
    if (time < latest + 0.02 || time < Tone.immediate()) return;
    latest = time;
    let index = 0;
    while (bar >= sections[index].chords.length) bar -= sections[index++].chords.length;
    const { groove, chords, tune, harmony, fill } = sections[index];
    const chord = chords[bar];
    const notes = chordNotes(chord);
    const filling = fill && bar === chords.length - 1;
    const soft = dreamy ? 0.5 : 1;

    const thump = loudness((filling ? FILL : groove).kick[beat]);
    if (thump) kick.triggerAttackRelease("C1", "8n", time, thump * soft);
    const crack = loudness((filling ? FILL : groove).snare[beat]);
    if (crack) snare.triggerAttackRelease("16n", time, crack * soft);
    const tick = loudness(groove.hat[beat]);
    if (tick && !wet) hat.triggerAttackRelease("32n", time, tick);

    const degree = BASS_STEPS[groove.bass[beat]];
    if (degree) {
      const note = shift(chordRoot(chord), degree(/m(?!aj)/.test(chord)));
      bass.triggerAttackRelease(note, dreamy ? "8n." : "16n.", time, dreamy ? 0.6 : 1);
    }

    const strummed = loudness(groove.strum?.[beat]);
    if (strummed) strum.triggerAttackRelease(notes, "16n", time, strummed);
    if (dreamy && beat === 0 && chords[bar - 1] !== chord) {
      const bars = chords[bar + 1] === chord ? 2 : 1;
      pad.triggerAttackRelease(notes, `${bars}m`, time);
    }
    const ripple = notes[Number(groove.sparkle?.[beat])];
    if (ripple) sparkle.triggerAttackRelease(shift(ripple, 12), "16n", time);
    if (dreamy && beat % 2 === 0 && Math.random() < 0.12) {
      const note = BELLS[Math.floor(Math.random() * BELLS.length)];
      bells.triggerAttackRelease(note, "4n", time, 0.3 + Math.random() * 0.5);
    }

    const note = beat % 2 === 0 ? tune?.[bar].split(" ")[beat / 2] : undefined;
    if (!note || note === ".") return;
    if (wet) bubbleLead.triggerAttackRelease(shift(note, -12), "4n", time);
    else if (dreamy) softLead.triggerAttackRelease(note, "4n.", time);
    else lead.triggerAttackRelease(note, "8n", time);
    if (harmony && !wet) {
      // The nearest note of the chord that is at least a third below.
      const top = Tone.Frequency(note).toMidi() - 3;
      const below = notes
        .flatMap((n) => [0, 12, 24].map((up) => Tone.Frequency(n).toMidi() + up))
        .filter((midi) => midi <= top);
      second.triggerAttackRelease(Tone.Frequency(Math.max(...below), "midi").toFrequency(), "8n", time);
    }
  };
  transport.scheduleRepeat(playStep, "16n", 0);
  transport.swingSubdivision = "16n";

  const applyWater = (time: number) => {
    if (!current) return;
    const to = SONGS[current][wet ? "wet" : "dry"];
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
    setSong(next: SongName) {
      if (next === current) return;
      current = next;
      transport.stop();
      step = 0;
      for (const synth of [strum, pad, bells]) synth.releaseAll();
      if (SONGS[next].dreamy) wind.start();
      else if (wind.state === "started") wind.stop();
      transport.swing = SONGS[next].swing;
      applyWater(0.1);
      // Leaves time for the last notes of the song before.
      transport.start("+0.3", 0);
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

  // For the toilet: round, bubbly bloops over a rumble that opens and closes.
  const bloop = new Tone.Synth({
    volume: -3,
    oscillator: { type: "sine" },
    envelope: { attack: 0.01, decay: 0.1, sustain: 0.5, release: 0.04 },
  }).connect(output);
  const throat = new Tone.Filter({ frequency: 300, type: "bandpass", Q: 3 }).connect(output);
  const rumble = new Tone.NoiseSynth({
    volume: 2,
    noise: { type: "brown" },
    envelope: { attack: 0.3, decay: 0.1, sustain: 1, release: 0.6 },
  }).connect(throat);
  const rush = new Tone.NoiseSynth({
    volume: -13,
    noise: { type: "pink" },
    envelope: { attack: 0.25, decay: 2.6, sustain: 0.05, release: 0.6 },
  }).connect(new Tone.Filter(2600, "lowpass").connect(output));

  // A synth can't be started twice at the same moment.
  let last = 0;
  const soon = () => (last = Math.max(Tone.immediate(), last + 0.02));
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

  const boom = new Tone.MembraneSynth({
    volume: -3,
    octaves: 4,
    envelope: { attack: 0.001, decay: 0.9, sustain: 0, release: 0.3 },
  }).connect(output);
  const sizzle = new Tone.NoiseSynth({
    volume: -16,
    noise: { type: "white" },
    envelope: { attack: 0.02, decay: 1.1, sustain: 0 },
  }).connect(new Tone.Filter(4500, "highpass").connect(output));

  let gurgled = 0;
  const gurgle = (length: number, delay = 0) => {
    const start = Math.max(soon() + delay, gurgled);
    gurgled = start + length + 0.3;
    rumble.triggerAttackRelease(length, start);
    // Sinks lower and slower towards the end, like the last of a bath.
    for (let t = 0; t < length; ) {
      const along = t / length;
      const each = 0.07 + along * 0.09 + Math.random() * 0.06;
      const low = (190 - along * 90) * (0.75 + Math.random() * 0.6);
      const time = start + t;
      bloop.triggerAttackRelease(low, each * 0.7, time, 0.6 + Math.random() * 0.4);
      bloop.frequency.exponentialRampToValueAtTime(low * 2.3, time + each * 0.8);
      throat.frequency.linearRampToValueAtTime(180 + Math.random() * 500, time + each);
      t += each + (Math.random() < 0.2 ? 0.12 : 0.01);
    }
  };

  return {
    gurgle: () => gurgle(2.2),
    flush: () => {
      rush.triggerAttackRelease(2.8, soon());
      gurgle(2, 1.7);
    },
    jump: () => sweep([280, 620], 0.14),
    gem: () => tune(["B5", "E6", "G6", "B6"], 0.07),
    bump: () => sweep([330, 130, 240, 110], 0.1),
    squash: () => sweep([180, 90, 700], 0.11),
    splash: () => splash.triggerAttackRelease(0.4, soon()),
    // The toilet's last words.
    groan: () => {
      sweep([420, 300, 380, 190, 240, 110, 55], 0.25);
      gurgle(0.9, 0.5);
    },
    pop: () => {
      sweep([160, 900, 300], 0.09);
      splash.triggerAttackRelease(0.5, soon());
    },
    quake: () => {
      const start = Math.max(soon(), gurgled);
      gurgled = start + 2.2;
      throat.frequency.setValueAtTime(130, start);
      throat.frequency.linearRampToValueAtTime(420, start + 1.9);
      rumble.triggerAttackRelease(1.9, start);
    },
    erupt: () => {
      const time = soon();
      boom.triggerAttackRelease("G1", 0.8, time);
      rush.triggerAttackRelease(1.6, time);
    },
    boing: () => sweep([120, 420, 260, 700], 0.14),
    thud: () => {
      sweep([150, 45], 0.25);
      splash.triggerAttackRelease(0.3, soon());
    },
    sizzle: () => sizzle.triggerAttackRelease(1, soon()),
    win: () => tune(["C5", "E5", "G5", "C6", "G5", "C6", "E6", "G6"], 0.13),
  };
}
