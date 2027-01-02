/** What is in each level. Change these to change the game. */

import type { SongName } from "./songs";

export const SEABED = -9;

export interface Rock {
  x: number;
  z: number;
  r: number;
  top: number;
  sides?: number;
  /** Floating rocks taper to a point this far below the top. */
  float?: number;
}

export interface BaddieSpot {
  x: number;
  y: number;
  z: number;
  /** How far it wanders from its spot. */
  roam: number;
  color: string;
  size?: number;
  /**
   * A boss gets smaller each time it is squashed, going through these sizes.
   * It carries gems, and drops a share of them each time.
   */
  boss?: { sizes: number[]; gems: number };
}

/** A volcano in giant steps, with lava in the top. */
export interface VolcanoSpot {
  x: number;
  y: number;
  z: number;
  walls: [string, string];
  ground: string;
  inside: string;
  lava: string;
  swirl: string;
  smoke: string;
}

/** A block with windows and a flat roof, standing on the ground at `y`. */
export interface Building {
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
  h: number;
  color: string;
  roof: string;
}

/** A giant toilet, facing +z, with a pool of lava in its bowl. It is safe to swim in. */
export interface ToiletSpot {
  x: number;
  y: number;
  z: number;
  color: string;
  seat: string;
  lava: string;
  /** The bright stripes that swirl round in it. */
  swirl: string;
  /** How it looks from inside. */
  deep: string;
  /**
   * It climbs onto these in turn, always up their left sides, and then back
   * down. Each needs a roof big enough for it, and space on its left.
   */
  climbs: Building[];
}

/** A gem at a point, or stuck to the side of a rock, `angle` round from +x. */
export type GemSpot = [x: number, y: number, z: number] | { wall: Rock; angle: number; y: number };

export interface Design {
  /** Put this after # in the web address to start here. */
  name: string;
  song: SongName;
  start: [x: number, y: number, z: number];
  /** Starts with the camera low down, looking up at something tall. */
  lookUp?: boolean;
  /** Swimmers are kept inside this circle. */
  world: { x: number; z: number; radius: number };
  sky: string;
  deep: string;
  water: string;
  sand: string;
  turf: string;
  /** Makes the sea into lava, with patches of this colour. It is safe to swim in. */
  lavaSea?: string;
  strata: [string, string];
  leaves: [string, string, string];
  snowfall: boolean;
  /** The first rock is where the player starts. */
  rocks: Rock[];
  /** Where the flag stands, such as on top of a rock. */
  flag: { x: number; z: number; top: number };
  /** Underwater arches to swim through, rotated about the vertical axis. */
  arches: { x: number; z: number; turn: number }[];
  statue?: { kind: "monster" | "snowman"; x: number; y: number; z: number; turn: number };
  toilet?: ToiletSpot;
  volcano?: VolcanoSpot;
  buildings?: Building[];
  /** Stacks of giant toilet rolls to climb. */
  rolls?: [x: number, y: number, z: number, count: number][];
  trees: [x: number, y: number, z: number, size: number][];
  /** The middles of the circles that fish swim in. */
  fish: [x: number, z: number][];
  gems: GemSpot[];
  baddies: BaddieSpot[];
}

const MESA: Rock = { x: 0, z: -29, r: 7, top: 11, sides: 9 };
const SPIRE: Rock = { x: 28, z: 2, r: 2.8, top: 18, sides: 7 };

const ISLANDS: Design = {
  name: "islands",
  song: "bouncy",
  start: [0, 1.6, 4],
  world: { x: 13, z: -13, radius: 55 },
  sky: "#a8e0f2",
  deep: "#1c7ea3",
  water: "#35a9cf",
  sand: "#e3cf98",
  turf: "#7cc45a",
  strata: ["#c98f62", "#b97f56"],
  leaves: ["#3f9457", "#4aa661", "#59b76d"],
  snowfall: false,
  rocks: [
    { x: 0, z: 0, r: 8, top: 1.6, sides: 10 },
    { x: 0, z: -11, r: 1.7, top: 1.8, sides: 7 },
    { x: 2.6, z: -15.2, r: 1.6, top: 2.6, sides: 6 },
    { x: 0, z: -19.2, r: 1.6, top: 3.2, sides: 7 },
    MESA,
    { x: 11, z: -29, r: 1.8, top: 11.5, float: 3 },
    { x: 15.8, z: -26.5, r: 1.7, top: 12.4, float: 3 },
    { x: 20.4, z: -29.4, r: 1.7, top: 13.3, float: 3 },
    { x: 28, z: -28, r: 4.2, top: 14, float: 7 },
    { x: 28, z: 1, r: 8, top: 1.8, sides: 10 },
    SPIRE,
    { x: -20, z: -17, r: 7.5, top: 1.6, sides: 10 },
  ],
  flag: SPIRE,
  arches: [
    { x: 27, z: -19, turn: 0.2 },
    { x: 28.5, z: -13.5, turn: -0.25 },
    { x: -13, z: -6, turn: 1.1 },
  ],
  // Turned to face the first island.
  statue: { kind: "monster", x: -20, y: 1.6, z: -17, turn: 0.85 },
  trees: [
    [-4.5, 1.6, -2.5, 1.2],
    [5, 1.6, -1, 1],
    [-3.5, 1.6, 4.5, 0.85],
    [-3.5, 11, -31, 1.1],
    [3, 11, -32.5, 0.9],
    [30, 14, -29.5, 0.9],
    [23, 1.8, -1.5, 1],
    [33, 1.8, 3.5, 1.2],
  ],
  fish: [
    [28, -16],
    [-13, -6],
    [14, -12],
  ],
  gems: [
    [2, 2.6, -3.5],
    [2.6, 3.6, -15.2],
    { wall: MESA, angle: Math.PI / 2, y: 7.5 },
    [-1, 12, -32],
    [11, 12.5, -29],
    [20.4, 14.3, -29.4],
    [28, 15, -27],
    [27, SEABED + 1.7, -19],
    [28.5, SEABED + 1.7, -13.5],
    [-13, SEABED + 1.7, -6],
    { wall: SPIRE, angle: -Math.PI / 2, y: 8 },
    { wall: SPIRE, angle: 0, y: 13 },
  ],
  baddies: [
    { x: 0, y: 1.6, z: -2.5, roam: 2.5, color: "#9a7bc8" },
    { x: 0.5, y: 11, z: -28.5, roam: 2.5, color: "#e07a5f", size: 1.2 },
    { x: 28, y: 1.8, z: -4, roam: 1.7, color: "#4f9fb5" },
    // The statue's little ones, at its feet and behind it.
    { x: -16, y: 1.6, z: -13.5, roam: 0.9, color: "#8d86a3", size: 0.8 },
    { x: -23.8, y: 1.6, z: -20.3, roam: 1.1, color: "#8d86a3", size: 0.8 },
    // On the seabed, between the arches.
    { x: 27.8, y: SEABED, z: -16.2, roam: 1.4, color: "#e3a23c" },
  ],
};

// A mountain in three giant steps.
const FOOTHILL: Rock = { x: 22, z: -24, r: 8, top: 5, sides: 10 };
const SLOPE: Rock = { x: 22, z: -24, r: 5.2, top: 11, sides: 9 };
const PEAK: Rock = { x: 22, z: -24, r: 2.6, top: 17, sides: 7 };

const SNOW: Design = {
  name: "snow",
  song: "snowy",
  start: [0, 1.6, 4],
  world: { x: 10, z: -14, radius: 50 },
  sky: "#c9dcf0",
  deep: "#23618f",
  water: "#4f93c4",
  sand: "#b9cbd8",
  turf: "#dbe6f2",
  strata: ["#8fb8d8", "#7ca8cc"],
  leaves: ["#3d7f78", "#7fb0b0", "#dbe6f2"],
  snowfall: true,
  rocks: [
    { x: 0, z: 0, r: 8, top: 1.6, sides: 10 },
    // Ice floes to hop along.
    { x: 0, z: -11, r: 2, top: 0.6, float: 2.4 },
    { x: -3, z: -16, r: 2, top: 0.8, float: 2.4 },
    { x: 1, z: -20.3, r: 2, top: 1, float: 2.4 },
    { x: 10.5, z: -1, r: 1.7, top: 0.8, float: 2.4 },
    { x: 10.4, z: -29, r: 2, top: 1, float: 2.4 },
    // The snowman's island.
    { x: -1, z: -31, r: 7.5, top: 1.8, sides: 10 },
    FOOTHILL,
    SLOPE,
    PEAK,
    // Floating ice, reached from the mountain.
    { x: 12.6, z: -24, r: 1.9, top: 11.3, float: 3 },
    { x: 8.5, z: -20, r: 1.9, top: 12, float: 3 },
    { x: 3.5, z: -15.5, r: 3.2, top: 12.7, float: 5 },
    { x: 20, z: -2, r: 7, top: 1.8, sides: 9 },
  ],
  flag: PEAK,
  arches: [
    { x: 20, z: -12.3, turn: 0.15 },
    { x: 9, z: -14, turn: -0.5 },
  ],
  statue: { kind: "snowman", x: -1, y: 1.8, z: -31, turn: 0 },
  trees: [
    [-4.8, 1.6, -2, 1.2],
    [5, 1.6, 0.5, 1],
    [-3.5, 1.6, 4.8, 0.85],
    [-6, 1.8, -34, 1],
    [23.5, 1.8, 0.5, 1.2],
    [17, 1.8, 1, 0.9],
    [2.3, 12.7, -16.5, 0.7],
  ],
  fish: [
    [20, -12],
    [9, -14],
    [-9, -12],
  ],
  gems: [
    [-2.5, 2.6, -4.5],
    [-3, 1.8, -16],
    [20, 2.8, -5.5],
    [20, SEABED + 1.7, -12.3],
    [9, SEABED + 1.7, -14],
    { wall: FOOTHILL, angle: Math.PI / 2, y: 3 },
    [22, 6, -30.5],
    { wall: SLOPE, angle: 0, y: 8 },
    { wall: PEAK, angle: Math.PI / 2, y: 14 },
    [8.5, 13, -20],
    [4.1, 13.7, -15],
  ],
  baddies: [
    { x: 0, y: 1.6, z: -2.5, roam: 2.5, color: "#6fa3d8" },
    { x: 20, y: 1.8, z: -2.5, roam: 2.3, color: "#9a7bc8", size: 1.2 },
    { x: -1, y: 1.8, z: -25.8, roam: 1, color: "#e07a5f" },
    { x: -1, y: 1.8, z: -36.2, roam: 1, color: "#4f9fb5", size: 0.8 },
    { x: 14.5, y: SEABED, z: -13.5, roam: 2, color: "#e3a23c" },
  ],
};

const LOOKOUT: Rock = { x: 0, z: -44, r: 3, top: 11, sides: 7 };

const BIG_MONSTER: Design = {
  name: "monster",
  song: "stompy",
  start: [0, 1.6, 3],
  world: { x: 0, z: -24, radius: 42 },
  sky: "#ffcfae",
  deep: "#454a91",
  water: "#6c78c9",
  sand: "#d9b48f",
  turf: "#d982ac",
  strata: ["#8d6db3", "#7d5fa3"],
  leaves: ["#e0703f", "#ef8f4a", "#f7b25c"],
  snowfall: false,
  rocks: [
    { x: 0, z: 0, r: 6, top: 1.6, sides: 9 },
    // The monster's big round stage.
    { x: 0, z: -25, r: 18, top: 1.6, sides: 14 },
    // Towers to climb, for jumping onto its head.
    { x: 11, z: -15.5, r: 1.9, top: 9, sides: 7 },
    { x: -11, z: -15.5, r: 1.9, top: 9, sides: 7 },
    { x: 12.5, z: -32, r: 1.9, top: 9, sides: 7 },
    { x: -12.5, z: -32, r: 1.9, top: 9, sides: 7 },
    LOOKOUT,
  ],
  flag: LOOKOUT,
  arches: [],
  trees: [
    [-3.8, 1.6, 1, 1],
    [4, 1.6, -0.5, 0.85],
    [16, 1.6, -24, 1],
    [-16, 1.6, -23, 1.1],
  ],
  fish: [
    [14, -2],
    [-14, -2],
    [-26, -25],
  ],
  // The monster has all of them!
  gems: [],
  baddies: [
    {
      x: 0,
      y: 1.6,
      z: -25,
      roam: 9,
      color: "#6fbf5a",
      boss: { sizes: [5, 3.4, 2], gems: 9 },
    },
  ],
};

const LOOKOUT_STACK: Rock = { x: 27, z: -24, r: 3, top: 7, sides: 7 };

const VOLCANO: Design = {
  name: "volcano",
  song: "fiery",
  start: [0, 1.6, 4],
  lookUp: true,
  world: { x: 0, z: -26, radius: 46 },
  sky: "#c9b3ee",
  deep: "#a82408",
  water: "#e8330c",
  lavaSea: "#ff9a1f",
  sand: "#8f3a2c",
  turf: "#7bbf5e",
  strata: ["#6d5a7d", "#5d4b6d"],
  leaves: ["#2f8f6b", "#45a86f", "#7ccf6a"],
  snowfall: false,
  rocks: [
    { x: 0, z: 0, r: 7, top: 1.6, sides: 9 },
    // Stepping stones to the volcano.
    { x: 0, z: -9.6, r: 2, top: 1.2, float: 2.6 },
    { x: 0.5, z: -14, r: 2, top: 1.3, float: 2.6 },
    // An island on each side.
    { x: -26, z: -20, r: 6, top: 1.6, sides: 9 },
    { x: 25, z: -21, r: 6.5, top: 1.6, sides: 9 },
    LOOKOUT_STACK,
  ],
  // On the far side of the crater.
  flag: { x: 0, z: -41, top: 15.1 },
  arches: [],
  volcano: {
    x: 0,
    y: 1.6,
    z: -35,
    walls: ["#5d4b6d", "#75628a"],
    ground: "#8a759c",
    inside: "#8f3a2c",
    lava: "#e8330c",
    swirl: "#ffa928",
    smoke: "#f3e6f5",
  },
  trees: [
    [-4.5, 1.6, -1.5, 1.1],
    [4.6, 1.6, 0.5, 0.9],
    [-28.5, 1.6, -22, 1.2],
    [-25, 1.6, -23.5, 0.8],
    [22, 1.6, -18.5, 1],
    [-15, 1.6, -27, 1],
    [15.5, 1.6, -29, 1.1],
  ],
  fish: [
    [14, -8],
    [-14, -8],
    [-25, -38],
  ],
  gems: [
    [0, 2.3, -9.6],
    [-26, 2.6, -19],
    [27, 8, -24],
    [5, 2.6, -19],
    // On the steps, going round and up.
    [-6, 7.1, -24.5],
    [12, 7.1, -36],
    [0, 7.1, -47],
    [0, 11.6, -26.4],
    [-8.7, 11.6, -36],
    // In the crater, and one that only the volcano can throw you up to.
    [3, 13.9, -35],
    [-3, 13.9, -35],
    [0, 11.8, -35],
    [0, 17.6, -35],
  ],
  baddies: [
    { x: -3, y: 1.6, z: -18.8, roam: 1.2, color: "#f0653a" },
    { x: 0, y: 6.1, z: -23.2, roam: 0.9, color: "#f2a33c", size: 0.8 },
    { x: -10, y: 1.6, z: -22.5, roam: 1, color: "#d9483b", size: 1.2 },
    { x: 24, y: 1.6, z: -19.5, roam: 1.6, color: "#f0653a" },
    { x: -26, y: 1.6, z: -17.5, roam: 1.4, color: "#f2a33c" },
  ],
};

const FLATS: Building = { x: 17, y: 1.5, z: -20.5, w: 16, d: 17, h: 7, color: "#f4a261", roof: "#d9774a" };
const SKYSCRAPER: Building = { x: 34, y: 1.5, z: -20.5, w: 16, d: 17, h: 15, color: "#7f8fe0", roof: "#5b69bd" };

const TOWEL_TOWER: Rock = { x: 13, z: -38.5, r: 3, top: 13, sides: 7 };

const TOILET: Design = {
  name: "toilet",
  song: "plumby",
  start: [0, 1.6, 3],
  lookUp: true,
  world: { x: 12, z: -22, radius: 50 },
  sky: "#c3ecff",
  deep: "#1f7f8c",
  water: "#3fb6bd",
  sand: "#e6dcc0",
  turf: "#86d6bd",
  strata: ["#f0f4f5", "#9fd0e0"],
  leaves: ["#e88bb0", "#f2a3c2", "#f9c0d6"],
  snowfall: false,
  rocks: [
    { x: 0, z: 0, r: 6, top: 1.6, sides: 9 },
    { x: 0, z: -24, r: 18, top: 1.6, sides: 14 },
    // The town.
    { x: 25.5, z: -20.5, r: 22, top: 1.5, sides: 16 },
    TOWEL_TOWER,
  ],
  flag: TOWEL_TOWER,
  arches: [],
  toilet: {
    x: 0,
    y: 1.6,
    z: -22,
    color: "#f7fafc",
    seat: "#f08cb4",
    lava: "#e8330c",
    swirl: "#ff9a1f",
    deep: "#a82408",
    climbs: [FLATS, SKYSCRAPER],
  },
  buildings: [
    FLATS,
    SKYSCRAPER,
    { x: 27, y: 1.5, z: -36, w: 6, d: 4, h: 9, color: "#f2cc5c", roof: "#d1a23a" },
    { x: 31, y: 1.5, z: -7, w: 6, d: 5, h: 4, color: "#ef7d8e", roof: "#c95569" },
  ],
  rolls: [
    // Giant steps up to the seat.
    [-10.5, 1.6, -12.5, 1],
    [-13, 1.6, -17, 2],
    [-10.1, 1.6, -21, 3],
    [12, 1.5, -7, 1],
  ],
  trees: [
    [-3.8, 1.6, 1, 1],
    [4, 1.6, -0.5, 0.85],
    [24, 1.5, -6, 1.1],
    [-12, 1.6, -31, 1],
  ],
  fish: [
    [14, -2],
    [-14, -2],
    [-26, -25],
  ],
  // All in the toilet!
  gems: [
    [0, 6.9, -18.5],
    [3.4, 6.9, -21],
    [-3.4, 6.9, -21],
    [2.2, 6.9, -24.6],
    [-2.2, 6.9, -24.6],
    [0, 4, -22],
    [2, 4.2, -20.2],
    [-2, 4.2, -20.2],
    [0, 4.2, -24.6],
  ],
  baddies: [
    { x: 6, y: 1.6, z: -11, roam: 1.6, color: "#a9764a" },
    { x: -5.5, y: 1.6, z: -10.5, roam: 1.5, color: "#8a5f3c", size: 0.8 },
    { x: 19, y: 1.5, z: -7.5, roam: 1.5, color: "#a9764a", size: 1.2 },
  ],
};

/** Played in this order. */
export const DESIGNS = [ISLANDS, SNOW, BIG_MONSTER, VOLCANO, TOILET];
