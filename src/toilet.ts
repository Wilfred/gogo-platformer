import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import type { ToiletSpot } from "./designs";
import type { Gem } from "./gems";
import { LavaPool } from "./lava";
import { flat, shadowed } from "./level";
import type { Player } from "./player";

// Everything here is measured from the ground in the middle of the bowl, and
// the toilet faces +z.
const SIDES = 16;
/** Turned so that a flat side, not a corner, faces each ladder. */
const TURN = Math.PI / SIDES;
const FLAT = Math.cos(TURN);
const RIM = 8;
const OUTER = 7;
const INNER = 5.6;
/** The bottom of the bowl. */
const FLOOR = 1.2;
const WATER = 5.4;
const TANK = { w: 9, top: 17.5, front: -7.45, back: -11 };
/** High enough to peep over the bowl from where the player starts. */
const EYES = RIM + 5.7;
const BUTTON = { r: 1.3, h: 0.25, z: -9.3 };

const GURGLE_TIME = 2.6;
const FLUSH_TIME = 4;
/** Seconds of quiet between gurgles. */
const QUIET = { min: 6, max: 12 };
/** How fast swimmers are carried round. Much slower than they can swim. */
const WHIRL_SPEED = 2.2;
/** How far a flush lowers the water. */
const FLUSH_DROP = 1.2;

/** How long it sits still between climbs. */
const REST_TIME = 9;
const WALK_SPEED = 2;
const CLIMB_SPEED = 2.4;
const LEAP_TIME = 1.7;
const LEAP_HEIGHT = 3;
/**
 * How it dies, in seconds: it goes dizzy, throws out whoever is in it, staggers,
 * topples over backwards, lies there with its bottom showing, and goes pop.
 */
const DIZZY_TIME = 1.8;
const STAGGER_TIME = 1.9;
const TOPPLE_TIME = 1.3;
const LIE_TIME = 1.6;
const POP_TIME = 0.35;
const THROW_SPEED = 17;
const THROW_TIME = 1.55;
/** Where they land, in front of it. */
const THROW_TO = 9;

/** How far its middle stays from a wall it is climbing. */
const REACH = 8.2;

type Rumble = "gurgle" | "flush";
export type Noise = Rumble | "boing" | "thud" | "groan" | "pop";

interface Leg {
  how: "walk" | "climb" | "leap";
  to: THREE.Vector3;
}

interface Part {
  collider: RAPIER.ColliderDesc;
  climbable: boolean;
}

const hull = (points: THREE.Vector3[]) =>
  RAPIER.ColliderDesc.convexHull(new Float32Array(points.flatMap((p) => [p.x, p.y, p.z])))!;

/** A colour that glows a little, so that it isn't dull in the shade. */
function glossy(color: string, glow: string) {
  const material = flat(color);
  material.emissive.set(glow);
  material.side = THREE.DoubleSide;
  return material;
}

/**
 * A giant, grumpy toilet with lava in its bowl, and a ladder to get out. It
 * climbs up buildings, and takes along anyone who is in it or on it.
 */
export class Toilet {
  readonly group = new THREE.Group();

  private readonly parts: Part[] = [];
  private readonly handles = new Set<number>();
  private body!: RAPIER.RigidBody;
  private world!: RAPIER.World;
  private gems: Gem[] = [];
  /** Where it really is. The group is drawn between the last two places. */
  private readonly at = new THREE.Vector3();
  private readonly before = new THREE.Vector3();
  /** The whole journey, in groups of legs with a rest after each group. */
  private readonly journey: Leg[][];
  private trip = 0;
  private legs: Leg[] = [];
  private from = new THREE.Vector3();
  private progress = 0;
  private rest = REST_TIME;
  private readonly arms: { joint: THREE.Group; elbow: THREE.Group }[] = [];

  private readonly pool: LavaPool;
  private readonly button: THREE.Mesh;
  private readonly pupils: THREE.Mesh[] = [];
  private readonly brows: THREE.Mesh[] = [];
  private rumble: Rumble | null = null;
  /** A rumble that hasn't been heard yet. */
  private started: Noise | null = null;
  private left = 0;
  private quiet = 4;
  private pressed = false;
  /** How long it has been dying for, or null while it is well. */
  private dying: number | null = null;
  /** Whether it threw the player out as it died. */
  threw = false;
  private readonly crosses: THREE.Mesh[] = [];
  private climbable!: Set<number>;
  private opaque!: Set<number>;
  private time = 0;
  private level = WATER;
  /** How much higher it is drawn while it lies on its back. */
  private raised = 0;

  constructor(private spot: ToiletSpot) {
    this.at.set(spot.x, spot.y, spot.z);
    this.before.copy(this.at);
    this.group.position.copy(this.at);
    this.journey = this.plan();
    const china = glossy(spot.color, "#3c464c");
    const seat = glossy(spot.seat, "#30141f");
    const inside = glossy("#8f3a2c", "#3a0c04");

    // The bowl, as an outline spun round, going up the outside and down the inside.
    const spin = (outline: [r: number, y: number][], material: THREE.Material) =>
      this.add(
        new THREE.LatheGeometry(outline.map(([r, y]) => new THREE.Vector2(r, y)), SIDES, TURN),
        material,
      );
    spin(
      [
        [0, 0],
        [5.2, 0],
        [5.2, 0.5],
        [4.5, FLOOR],
        [OUTER, 3.2],
        [OUTER, RIM - 0.4],
        [INNER, RIM - 0.4],
        [INNER, WATER],
      ],
      china,
    );
    spin(
      [
        [INNER, WATER],
        [INNER, 3.4],
        [3, FLOOR],
        [0, FLOOR],
      ],
      inside,
    );
    spin(
      [
        [INNER, RIM - 0.4],
        [OUTER + 0.2, RIM - 0.4],
        [OUTER + 0.2, RIM],
        [INNER, RIM],
        [INNER, RIM - 0.4],
      ],
      seat,
    );
    for (let i = 0; i < SIDES; i++) {
      const wedge = (outline: [r: number, y: number][]) =>
        hull(
          [i, i + 1].flatMap((side) => {
            const angle = TURN + (side / SIDES) * Math.PI * 2;
            return outline.map(
              ([r, y]) => new THREE.Vector3(Math.sin(angle) * r, y, Math.cos(angle) * r),
            );
          }),
        );
      this.solid(wedge([[INNER, 3.2], [OUTER, 3.2], [INNER, RIM], [OUTER, RIM]]), false);
      this.solid(wedge([[INNER, 3.4], [OUTER, 3.2], [4.5, FLOOR], [3, FLOOR]]), false);
    }
    this.solid(RAPIER.ColliderDesc.cylinder(FLOOR / 2, 5).setTranslation(0, FLOOR / 2, 0), false);

    // The shelf behind the bowl, and the tank standing on it.
    this.add(new THREE.BoxGeometry(8, 3, 4.3), china, 0, RIM - 1.5, -8.8);
    this.solid(RAPIER.ColliderDesc.cuboid(4, 1.5, 2.15).setTranslation(0, RIM - 1.5, -8.8), false);
    const depth = TANK.front - TANK.back;
    const tall = TANK.top - RIM;
    const middle = TANK.front - depth / 2;
    this.add(new THREE.BoxGeometry(TANK.w, tall, depth - 0.35), china, 0, RIM + tall / 2, middle - 0.175);
    this.add(new THREE.BoxGeometry(TANK.w + 0.2, 0.5, depth + 0.1), seat, 0, TANK.top - 0.23, middle);
    this.solid(
      RAPIER.ColliderDesc.cuboid(TANK.w / 2, tall / 2, depth / 2).setTranslation(0, RIM + tall / 2, middle),
      true,
    );

    this.button = this.add(
      new THREE.CylinderGeometry(BUTTON.r, BUTTON.r, 0.5, 12),
      flat("#ffcf3f"),
      0,
      TANK.top,
      BUTTON.z,
    );
    this.solid(
      RAPIER.ColliderDesc.cylinder(0.25, BUTTON.r).setTranslation(0, TANK.top + BUTTON.h - 0.25, BUTTON.z),
      true,
    );

    this.addFace(seat);
    this.addLadder(2.8, 3.4, -INNER * FLAT + 0.2, 1);
    this.addLadder(3, 0, OUTER * FLAT + 0.25, 0);
    this.addArms();
    this.pool = new LavaPool(INNER, spot.lava, spot.swirl);
    this.pool.group.position.y = WATER;
    this.group.add(this.pool.group);
  }

  /** Up onto each building in turn, and then back the same way. */
  private plan() {
    const stops = [this.at.clone()];
    const up = this.spot.climbs.map(({ x, y, h, w }): Leg[] => {
      const from = stops[stops.length - 1];
      const roof = new THREE.Vector3(x, y + h, this.at.z);
      const foot = new THREE.Vector3(x - w / 2 - REACH, from.y, this.at.z);
      stops.push(roof);
      return [
        { how: "walk", to: foot },
        { how: "climb", to: foot.clone().setY(roof.y) },
        { how: "leap", to: roof },
      ];
    });
    const down = up.map(([foot, top], i): Leg[] => [
      { how: "leap", to: top.to },
      { how: "climb", to: foot.to },
      { how: "walk", to: stops[i] },
    ]);
    return [...up, ...down.reverse()];
  }

  /** Makes it solid. */
  build(world: RAPIER.World, climbable: Set<number>, opaque: Set<number>) {
    this.world = world;
    this.climbable = climbable;
    this.opaque = opaque;
    // Fixed, and put in each new place, as the player can't walk freely on a
    // kinematic body.
    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(this.at.x, this.at.y, this.at.z),
    );
    for (const part of this.parts) {
      const { handle } = world.createCollider(part.collider, this.body);
      this.handles.add(handle);
      (part.climbable ? climbable : opaque).add(handle);
    }
  }

  /** Takes charge of any gems in the bowl. */
  load(gems: Gem[]) {
    this.gems = gems.filter((gem) => this.surfaceAt(gem.mesh.position) !== null);
  }

  private add(geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0) {
    const mesh = shadowed(new THREE.Mesh(geometry, material));
    mesh.position.set(x, y, z);
    this.group.add(mesh);
    return mesh;
  }

  private solid(collider: RAPIER.ColliderDesc, climbable: boolean) {
    this.parts.push({ collider, climbable });
  }

  /** The open lid has the eyes on it, so that the bowl is the mouth. */
  private addFace(lid: THREE.Material) {
    const shape = new THREE.Shape();
    shape.moveTo(-4, 0).lineTo(4, 0).lineTo(4.2, 6.2).lineTo(3.2, 8.2).lineTo(1.5, 8.9);
    shape.lineTo(-1.5, 8.9).lineTo(-3.2, 8.2).lineTo(-4.2, 6.2);
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.35, bevelEnabled: false });
    this.add(geometry, lid, 0, RIM, TANK.front - 0.35);
    for (const side of [-1, 1]) {
      const eye = new THREE.SphereGeometry(1.25, 10, 7).scale(1, 1, 0.3);
      this.add(eye, flat("#ffffff"), side * 1.75, EYES, TANK.front);
      const pupil = new THREE.SphereGeometry(0.55, 8, 6).scale(1, 1, 0.3);
      this.pupils.push(this.add(pupil, flat("#2c2a44"), side * 1.75, EYES, TANK.front + 0.32));
      for (const turn of [-1, 1]) {
        const cross = new THREE.BoxGeometry(1.9, 0.42, 0.3).rotateZ((turn * Math.PI) / 4);
        const mesh = this.add(cross, flat("#2c2a44"), side * 1.75, EYES, TANK.front + 0.4);
        mesh.visible = false;
        this.crosses.push(mesh);
      }
      const brow = new THREE.BoxGeometry(2.7, 0.5, 0.5);
      this.brows.push(this.add(brow, flat("#4b4560"), side * 1.75, EYES + 1.3, TANK.front + 0.3));
    }
  }

  /** Long arms, with rubber gloves on. */
  private addArms() {
    const sleeve = glossy(this.spot.color, "#3c464c");
    const glove = flat("#ffcf3f");
    const part = (geometry: THREE.BufferGeometry, material: THREE.Material, y: number) => {
      const mesh = shadowed(new THREE.Mesh(geometry, material));
      mesh.position.y = y;
      return mesh;
    };
    for (const side of [-1, 1]) {
      const joint = new THREE.Group();
      joint.position.set(side * (OUTER + 0.2), 6, 0.5);
      const elbow = new THREE.Group();
      elbow.position.y = -2.6;
      joint.add(part(new THREE.CylinderGeometry(0.5, 0.45, 2.8, 7), sleeve, -1.3), elbow);
      elbow.add(
        part(new THREE.CylinderGeometry(0.45, 0.4, 2, 7), sleeve, -0.9),
        part(new THREE.CylinderGeometry(0.6, 0.7, 0.7, 7), glove, -1.9),
        part(new THREE.IcosahedronGeometry(0.85, 1), glove, -2.7),
      );
      for (const finger of [-0.5, 0, 0.5]) {
        const mesh = part(new THREE.CylinderGeometry(0.2, 0.24, 1, 5), glove, -3.5);
        mesh.position.z = finger;
        elbow.add(mesh);
      }
      const thumb = part(new THREE.CylinderGeometry(0.2, 0.24, 0.9, 5), glove, -2.8);
      thumb.position.set(-side * 0.4, -2.8, 0.85);
      thumb.rotation.x = -0.9;
      elbow.add(thumb);
      this.group.add(joint);
      this.arms.push({ joint, elbow });
    }
  }

  /** A ladder up to the rim. Its rails poke up `above` it, to be easy to spot. */
  private addLadder(width: number, bottom: number, z: number, above: number) {
    const red = flat("#f0503c");
    const yellow = flat("#ffcf3f");
    const height = RIM - bottom;
    for (const side of [-1, 1]) {
      const rail = new THREE.BoxGeometry(0.28, height + above, 0.35);
      this.add(rail, red, (side * (width - 0.28)) / 2, bottom + (height + above) / 2, z);
    }
    for (let y = bottom + 0.35; y < RIM; y += 0.65) {
      this.add(new THREE.BoxGeometry(width - 0.3, 0.2, 0.25), yellow, 0, y, z);
    }
    this.solid(
      RAPIER.ColliderDesc.cuboid(width / 2, height / 2, 0.2).setTranslation(0, bottom + height / 2, z),
      true,
    );
  }

  /** The height of the water here, or null outside the bowl. */
  surfaceAt({ x, y, z }: THREE.Vector3) {
    if (this.empty) return null;
    const position = this.at;
    const inside =
      Math.hypot(x - position.x, z - position.z) < INNER &&
      y > position.y + FLOOR - 0.5 &&
      y < position.y + RIM;
    return inside ? position.y + this.level : null;
  }

  /** Whether it has thrown everyone out, and can't be touched any more. */
  private get empty() {
    return this.dying !== null && this.dying >= DIZZY_TIME;
  }

  /** It can't live without its gems. */
  die() {
    if (this.dying !== null) return;
    this.dying = 0;
    this.start("flush");
    for (const pupil of this.pupils) pupil.visible = false;
    for (const cross of this.crosses) cross.visible = true;
  }

  /** Returns the noise to make, if any. */
  private expire(dt: number, player: Player): Noise | null {
    const before = this.dying!;
    const now = (this.dying = before + dt);
    const passed = (time: number) => before < time && now >= time;
    this.before.copy(this.at);

    if (passed(DIZZY_TIME)) {
      if (this.carries(player, true)) {
        const aim = this.at.clone().sub(player.position);
        aim.z += THROW_TO;
        player.launch(aim.divideScalar(THROW_TIME).setY(THROW_SPEED), THROW_TIME);
        this.threw = true;
      }
      for (const handle of this.handles) {
        this.climbable.delete(handle);
        this.opaque.delete(handle);
      }
      this.world.removeRigidBody(this.body);
      this.world.step();
      // The last of the lava, in the bottom of the bowl.
      this.pool.group.position.y = FLOOR + 0.1;
      this.pool.group.scale.setScalar(0.5);
      return "groan";
    }
    const falls = DIZZY_TIME + STAGGER_TIME;
    const landed = falls + TOPPLE_TIME;
    const pop = landed + LIE_TIME;
    if (now < falls) {
      // Sways about, more and more.
      const sway = now < DIZZY_TIME ? 0.035 * (now / DIZZY_TIME) : 0.12;
      const turn = Math.sin(now * 6) * sway;
      this.group.rotation.z = THREE.MathUtils.damp(this.group.rotation.z, turn, 9, dt);
    } else if (now < pop) {
      // Falls slowly at first, and then bounces a little.
      const fall = THREE.MathUtils.clamp((now - falls) / TOPPLE_TIME, 0, 1) ** 3;
      const bounce = Math.exp(-(now - landed) * 4) * Math.abs(Math.sin((now - landed) * 9)) * 0.12;
      this.group.rotation.set((-fall * Math.PI) / 2 + (now > landed ? bounce : 0), 0, 0);
      // Lies on the back of its tank, and not under the ground.
      // If it was halfway up a wall, it falls back down to the bottom.
      const [leg] = this.legs;
      const ground = !leg ? this.at.y : leg.how === "climb" ? Math.min(this.from.y, leg.to.y) : leg.to.y;
      this.raised = (ground - this.at.y - TANK.back) * fall;
    } else {
      const left = Math.max(0, 1 - (now - pop) / POP_TIME);
      this.group.scale.setScalar(Math.max(left * (1 + 1.2 * (1 - left)), 0.001));
      this.pool.light.intensity = 0;
    }
    if (passed(landed)) return "thud";
    return passed(pop) ? "pop" : null;
  }

  /** The middle of it, wherever it has got to. */
  get middle() {
    return new THREE.Vector3(0, 6, 0).applyEuler(this.group.rotation).add(this.group.position);
  }

  /** Somewhere on the water for a bubble to pop, while it is rumbling. */
  bubble() {
    if (!this.rumble || this.empty || Math.random() > (this.rumble === "flush" ? 0.35 : 0.16)) return null;
    return this.pool.spot().add(this.at);
  }

  private start(rumble: Rumble) {
    this.rumble = rumble;
    this.left = rumble === "flush" ? FLUSH_TIME : GURGLE_TIME;
    this.started = rumble;
  }

  /** Whether the player is in it, on it or holding onto it. */
  private carries(player: Player, emptying = false) {
    if (this.empty && !emptying) return false;
    if (player.holding) return this.handles.has(player.holding.handle);
    if (this.surfaceAt(player.position) !== null) return true;
    const { x, y, z } = player.position.clone().sub(this.at);
    // By now there is no lava, but someone may still be in the bowl.
    if (emptying && Math.hypot(x, z) < INNER && y > 0 && y < RIM) return true;
    const above = Math.hypot(x, z) < OUTER + 0.3 || (Math.abs(x) < 4.9 && z < 0 && z > -11.3);
    return above && y > 3 && y < TANK.top + 4;
  }

  /** Whether the player would be squashed by it, if it was at this place. */
  private blocked(at: THREE.Vector3, player: Player) {
    const { x, y, z } = player.position.clone().sub(at);
    return Math.abs(x) < 8.3 && z > -12 && z < 8.5 && y > -3 && y < TANK.top + 0.5;
  }

  /** Carries on with its journey, unless someone is in the way. */
  private travel(dt: number, player: Player) {
    this.before.copy(this.at);
    const riding = this.carries(player);
    if (!this.legs.length) {
      const waiting = this.rest;
      this.rest -= dt;
      // A warning that it is about to set off.
      if (waiting > 1.5 && this.rest <= 1.5 && !this.rumble) this.start("gurgle");
      if (this.rest > 0 || (!riding && this.blocked(this.at, player))) return;
      this.legs = [...this.journey[this.trip]];
      this.trip = (this.trip + 1) % this.journey.length;
      this.from.copy(this.at);
      this.progress = 0;
    }

    const { how, to } = this.legs[0];
    if (!riding) {
      if (this.blocked(this.at, player)) return;
      // Looks before it leaps.
      if (how === "leap" && !this.progress && this.blocked(to, player)) return;
    }
    if (how === "leap" && !this.progress) this.started = "boing";

    const length = this.from.distanceTo(to);
    const time = how === "leap" ? LEAP_TIME : length / (how === "walk" ? WALK_SPEED : CLIMB_SPEED);
    this.progress = Math.min(this.progress + dt / Math.max(time, dt), 1);
    let along = this.progress;
    // It heaves itself up, one hand at a time.
    if (how === "climb") along -= Math.sin(this.grip(length)) / (this.grips(length) * Math.PI * 2);
    this.at.lerpVectors(this.from, to, along);
    if (how === "leap") this.at.y += Math.sin(this.progress * Math.PI) * LEAP_HEIGHT;
    if (this.progress === 1) {
      this.at.copy(to);
      this.from.copy(to);
      this.legs.shift();
      this.progress = 0;
      if (how === "leap") this.started = "thud";
      if (!this.legs.length) this.rest = REST_TIME;
    }

    const moved = this.at.clone().sub(this.before);
    this.body.setTranslation(this.at, true);
    // Queries only see where it has gone once the world has been stepped.
    this.world.step();
    for (const gem of this.gems) gem.mesh.position.add(moved);
    if (riding) player.carry(moved);
  }

  private grips(length: number) {
    return Math.max(1, Math.round(length / 2.2));
  }

  private grip(length: number) {
    return this.progress * this.grips(length) * Math.PI * 2;
  }

  /** Each arm swings `out` from its side, and bends forwards at the elbow. */
  private moveArms(dt: number) {
    const t = this.time;
    const how = this.legs[0]?.how;
    let out = [0.3, 0.3];
    let swing = [0, 0];
    let bend = [-0.5, -0.5];
    if (this.dying !== null) {
      // Flails about, and then flops.
      const flail = this.dying < DIZZY_TIME + STAGGER_TIME + TOPPLE_TIME ? 1 : 0;
      out = [1.7 + Math.sin(t * 15) * 0.8 * flail, 1.7 + Math.cos(t * 13) * 0.8 * flail];
      bend = [0, 0];
    } else if (how === "climb") {
      const pull = Math.sin(this.grip(this.from.distanceTo(this.legs[0].to)) / 2) * 0.6;
      out = [2.3 - pull, 2.5 + pull];
      bend = [-0.3, -0.2];
    } else if (how === "leap") {
      out = [2.5 + Math.sin(t * 14) * 0.3, 2.5 - Math.sin(t * 14) * 0.3];
      bend = [-0.1, -0.1];
    } else if (how === "walk") {
      swing = [Math.sin(t * 6) * 0.7, -Math.sin(t * 6) * 0.7];
    } else if (this.rumble) {
      // Clutches its tummy.
      swing = [-0.7, -0.7];
      bend = [-1.2 + Math.sin(t * 20) * 0.1, -1.2 - Math.sin(t * 20) * 0.1];
    } else if (t % 7 < 2.5) {
      // Shakes its fist.
      out = [0.3, 2.6 + Math.sin(t * 8) * 0.3];
      bend = [-0.5, -0.9 + Math.sin(t * 16) * 0.4];
    }
    this.arms.forEach(({ joint, elbow }, i) => {
      const side = i ? 1 : -1;
      joint.rotation.z = THREE.MathUtils.damp(joint.rotation.z, side * out[i], 8, dt);
      joint.rotation.x = THREE.MathUtils.damp(joint.rotation.x, swing[i], 8, dt);
      elbow.rotation.x = THREE.MathUtils.damp(elbow.rotation.x, bend[i], 8, dt);
    });
  }

  /** Draws it part of the way between its last two places. */
  draw(between: number) {
    this.group.position.lerpVectors(this.before, this.at, between);
    this.group.position.y += this.raised;
  }

  /** Returns the noise to make, if it has just started one. */
  step(dt: number, player: Player): Noise | null {
    this.time += dt;
    if (this.dying === null) this.travel(dt, player);
    this.moveArms(dt);
    if (this.empty) return this.expire(dt, player);
    const local = player.position.clone().sub(this.at);

    const pressed =
      player.state === "ground" &&
      local.y > TANK.top + 0.1 &&
      Math.hypot(local.x, local.z - BUTTON.z) < BUTTON.r + 0.2;
    if (pressed && !this.pressed && this.rumble !== "flush") this.start("flush");
    this.pressed = pressed;
    this.button.position.y = THREE.MathUtils.damp(
      this.button.position.y,
      TANK.top - (pressed ? 0.15 : 0),
      15,
      dt,
    );

    if (this.rumble) {
      this.left -= dt;
      if (this.left <= 0) {
        this.rumble = null;
        this.quiet = THREE.MathUtils.randFloat(QUIET.min, QUIET.max);
      }
    } else {
      this.quiet -= dt;
      if (this.quiet <= 0) this.start("gurgle");
    }

    // Builds up, and then dies away.
    const length = this.rumble === "flush" ? FLUSH_TIME : GURGLE_TIME;
    const force = this.rumble ? Math.sin((this.left / length) * Math.PI) : 0;
    this.level = WATER - (this.rumble === "flush" ? force * FLUSH_DROP : 0);
    this.pool.group.position.y = this.level;
    this.pool.update(dt, this.time, force);

    const waddle = this.legs[0]?.how === "walk" ? Math.sin(this.time * 9) * 0.02 : 0;
    this.group.rotation.z = Math.sin(this.time * 31) * 0.006 * force + waddle;
    this.group.rotation.x = Math.sin(this.time * 37) * 0.005 * force;
    this.look(dt, local, force);

    if (force && player.state === "swim" && this.surfaceAt(player.position) !== null) {
      const round = new THREE.Vector3(local.z, 0, -local.x).clampLength(0, 1);
      player.push(round.multiplyScalar(WHIRL_SPEED * force * dt));
    }

    const { started } = this;
    this.started = null;
    const noise = this.dying === null ? null : this.expire(dt, player);
    return noise ?? started;
  }

  /** The eyes follow the player. */
  private look(dt: number, player: THREE.Vector3, force: number) {
    this.pupils.forEach((pupil, i) => {
      const side = i ? 1 : -1;
      const x = player.x - side * 1.75;
      const y = player.y - EYES;
      const far = Math.max(Math.hypot(x, y, player.z - TANK.front), 0.01);
      const to = new THREE.Vector2(x, y).multiplyScalar(0.9 / far).clampLength(0, 0.6);
      pupil.position.x = THREE.MathUtils.damp(pupil.position.x, side * 1.75 + to.x, 8, dt);
      pupil.position.y = THREE.MathUtils.damp(pupil.position.y, EYES + to.y, 8, dt);
      const brow = this.brows[i];
      const tilt = side * (this.dying === null ? 0.32 + force * 0.15 : -0.3);
      brow.rotation.z = THREE.MathUtils.damp(brow.rotation.z, tilt, 6, dt);
      const height = EYES + (this.dying === null ? 1.3 : 1.9) + Math.sin(this.time * 24) * 0.1 * force;
      brow.position.y = THREE.MathUtils.damp(brow.position.y, height, 10, dt);
    });
  }
}

/** A stack of giant toilet rolls, all climbed as one. */
export function createRolls(x: number, y: number, z: number, count: number) {
  const r = 2;
  const h = 2.75;
  const group = new THREE.Group();
  group.position.set(x, y, z);
  const paper = glossy("#fffaf0", "#3a3630");
  for (let i = 0; i < count; i++) {
    const roll = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(r, r, h - 0.12, 14), paper));
    roll.position.y = h * (i + 0.5);
    const crease = new THREE.Mesh(new THREE.CylinderGeometry(r - 0.15, r - 0.15, 0.2, 14), flat("#d8cfc0"));
    crease.position.y = h * i + 0.05;
    group.add(roll, crease);
  }
  const top = h * count;
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.04, 12), flat("#b98a5e"));
  tube.position.y = top - 0.05;
  const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.04, 12), flat("#5d4330"));
  hole.position.y = top - 0.03;
  // The loose end, trailing down the side and along the ground.
  const sheet = shadowed(new THREE.Mesh(new THREE.BoxGeometry(1.5, top, 0.06), paper));
  sheet.position.set(0, top / 2, r + 0.02);
  const trail = shadowed(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 2), paper));
  trail.position.set(0, 0.05, r + 1);
  group.add(tube, hole, sheet, trail);
  const collider = RAPIER.ColliderDesc.cylinder(top / 2, r).setTranslation(x, y + top / 2, z);
  return { group, collider };
}
