import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import type { ToiletSpot } from "./designs";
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

export type Rumble = "gurgle" | "flush";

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

/** A giant, grumpy toilet with lava in its bowl, and a ladder to get out. */
export class Toilet {
  readonly group = new THREE.Group();
  readonly parts: Part[] = [];

  private readonly water: THREE.Mesh;
  private readonly button: THREE.Mesh;
  private readonly pupils: THREE.Mesh[] = [];
  private readonly brows: THREE.Mesh[] = [];
  private rumble: Rumble | null = null;
  /** A rumble that hasn't been heard yet. */
  private started: Rumble | null = null;
  private left = 0;
  private quiet = 4;
  private pressed = false;
  private happy = false;
  private time = 0;
  private level = WATER;

  constructor(private spot: ToiletSpot) {
    this.group.position.set(spot.x, spot.y, spot.z);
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
    this.water = this.addWater();
  }

  private add(geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0) {
    const mesh = shadowed(new THREE.Mesh(geometry, material));
    mesh.position.set(x, y, z);
    this.group.add(mesh);
    return mesh;
  }

  private solid(collider: RAPIER.ColliderDesc, climbable: boolean) {
    const { x, y, z } = collider.translation;
    const { x: ox, y: oy, z: oz } = this.group.position;
    this.parts.push({ collider: collider.setTranslation(x + ox, y + oy, z + oz), climbable });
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
      const brow = new THREE.BoxGeometry(2.7, 0.5, 0.5);
      this.brows.push(this.add(brow, flat("#4b4560"), side * 1.75, EYES + 1.3, TANK.front + 0.3));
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

  private addWater() {
    const geometry = new THREE.RingGeometry(0.01, INNER, 32, 8)
      .rotateX(-Math.PI / 2)
      .toNonIndexed();
    const { position } = geometry.attributes;
    const colors: number[] = [];
    const light = new THREE.Color(this.spot.swirl);
    const dark = new THREE.Color(this.spot.lava);
    for (let i = 0; i < position.count; i += 3) {
      // Each triangle is one colour, in spiral arms so that it can be seen turning.
      const x = (position.getX(i) + position.getX(i + 1) + position.getX(i + 2)) / 3;
      const z = (position.getZ(i) + position.getZ(i + 1) + position.getZ(i + 2)) / 3;
      const arm = Math.sin(Math.atan2(z, x) * 3 + Math.hypot(x, z) * 1.1);
      const tint = dark.clone().lerp(light, arm > 0.5 ? 0.6 : 0);
      for (let corner = 0; corner < 3; corner++) colors.push(tint.r, tint.g, tint.b);
    }
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    const mesh = new THREE.Mesh(
      geometry,
      // Not shaded by the sun, so that it glows.
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.8,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    mesh.position.y = WATER;
    const glow = new THREE.PointLight(this.spot.swirl, 60, 14);
    glow.position.y = WATER + 1.2;
    this.group.add(mesh, glow);
    return mesh;
  }

  /** The height of the water here, or null outside the bowl. */
  surfaceAt({ x, y, z }: THREE.Vector3) {
    const { position } = this.group;
    const inside =
      Math.hypot(x - position.x, z - position.z) < INNER &&
      y > position.y + FLOOR - 0.5 &&
      y < position.y + RIM;
    return inside ? position.y + this.level : null;
  }

  /** Cheers it up, once all its gems are gone. */
  cheerUp() {
    this.happy = true;
    this.start("flush");
  }

  /** Somewhere on the water for a bubble to pop, while it is rumbling. */
  bubble() {
    if (!this.rumble || Math.random() > (this.rumble === "flush" ? 0.35 : 0.16)) return null;
    const angle = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * (INNER - 1);
    return new THREE.Vector3(Math.cos(angle) * r, this.level, Math.sin(angle) * r).add(
      this.group.position,
    );
  }

  private start(rumble: Rumble) {
    this.rumble = rumble;
    this.left = rumble === "flush" ? FLUSH_TIME : GURGLE_TIME;
    this.started = rumble;
  }

  /** Returns the noise to make, if it has just started rumbling. */
  step(dt: number, player: Player): Rumble | null {
    this.time += dt;
    const local = player.position.clone().sub(this.group.position);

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
    this.swirl(dt, force);

    this.group.rotation.z = Math.sin(this.time * 31) * 0.006 * force;
    this.group.rotation.x = Math.sin(this.time * 37) * 0.005 * force;
    this.look(dt, local, force);

    if (force && player.state === "swim" && this.surfaceAt(player.position) !== null) {
      const round = new THREE.Vector3(local.z, 0, -local.x).clampLength(0, 1);
      player.push(round.multiplyScalar(WHIRL_SPEED * force * dt));
    }

    const { started } = this;
    this.started = null;
    return started;
  }

  private swirl(dt: number, force: number) {
    this.water.rotation.y += (0.15 + force * 3) * dt;
    this.water.position.y = this.level;
    const { position } = this.water.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      const [x, z] = [position.getX(i), position.getZ(i)];
      const r = Math.hypot(x, z) / INNER;
      const ripple = Math.sin(x * 2 + this.time * 3) * Math.cos(z * 2 + this.time * 2.3);
      position.setY(i, ripple * (0.04 + force * 0.12) - force * 1.1 * (1 - r) ** 2);
    }
    position.needsUpdate = true;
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
      const tilt = side * (this.happy ? -0.2 : 0.32 + force * 0.15);
      brow.rotation.z = THREE.MathUtils.damp(brow.rotation.z, tilt, 6, dt);
      const height = EYES + (this.happy ? 1.8 : 1.3) + Math.sin(this.time * 24) * 0.1 * force;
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
