import * as THREE from "three";
import type { BaddieSpot } from "./designs";
import type { Gem } from "./gems";
import { flat, type Level, shadowed } from "./level";
import { dampAngle, type Player } from "./player";

const WALK_SPEED = 1.3;
const CHASE_SPEED = 2.4;
const NOTICE = 4.5;
const WIDTH = 0.6;
const HEIGHT = 1.35;
/** How long a squashed one lies flat, and how long it takes to vanish. */
const SQUASH_TIME = 0.7;
const VANISH_TIME = 0.25;
const PLAYER_RADIUS = 0.35;
const PLAYER_HEIGHT = 1.6;

/** A small, grumpy relative of the statue, facing +z. */
function createBody(color: string) {
  const group = new THREE.Group();
  const skin = flat(color);
  const pale = flat(new THREE.Color(color).offsetHSL(0, -0.05, 0.13));
  const dark = flat("#3a3450");
  const ivory = flat("#fff4dc");
  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
  const add = (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    x: number,
    y: number,
    z: number,
  ) => {
    const mesh = shadowed(new THREE.Mesh(geometry, material));
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };

  add(new THREE.CylinderGeometry(0.42, 0.55, 0.6, 8).rotateY(Math.PI / 8), skin, 0, 0.45, 0);
  add(box(0.5, 0.35, 0.1), pale, 0, 0.42, 0.45);
  add(box(0.95, 0.65, 0.75), skin, 0, 1, 0);
  add(box(0.62, 0.16, 0.04), dark, 0, 0.8, 0.38);
  for (const side of [-1, 1]) {
    add(box(0.34, 0.2, 0.5), pale, side * 0.26, 0.1, 0.12);
    add(box(0.16, 0.42, 0.22), skin, side * 0.56, 0.5, 0.05).rotation.z = side * 0.3;
    add(new THREE.ConeGeometry(0.13, 0.42, 5), ivory, side * 0.34, 1.48, 0).rotation.z = side * -0.3;
    add(box(0.26, 0.26, 0.06), ivory, side * 0.23, 1.07, 0.38);
    add(box(0.11, 0.13, 0.04), dark, side * 0.19, 1.04, 0.42);
    add(box(0.36, 0.09, 0.14), pale, side * 0.23, 1.24, 0.4).rotation.z = side * 0.3;
    // Two teeth, pointing up.
    add(new THREE.ConeGeometry(0.07, 0.16, 4), ivory, side * 0.18, 0.8, 0.41);
  }
  return group;
}

export type Touch = "bump" | "squash" | "shrink" | "vanish";

/** Where a boss of size 1 carries its gems: on its head, tummy and back. */
const CARRY = [
  [0, 1.5, 0.15],
  [0.16, 0.5, 0.58],
  [-0.16, 0.5, 0.58],
  [-0.2, 1.45, -0.1],
  [0.2, 1.45, -0.1],
  [0, 0.28, 0.66],
  [0, 1, -0.45],
  [-0.2, 0.6, -0.55],
  [0.2, 0.6, -0.55],
].map(([x, y, z]) => new THREE.Vector3(x, y, z));

class Baddie {
  readonly mesh: THREE.Group;
  private readonly home: THREE.Vector3;
  private readonly target: THREE.Vector3;
  private readonly sizes: number[];
  private size: number;
  private readonly load: Gem[] = [];
  private facing = 0;
  private wait = 0;
  private gloat = 0;
  /** Time left before it disappears, once squashed. */
  private squashed = Infinity;
  private time = Math.random() * 9;

  constructor(
    private spot: BaddieSpot,
    level: Level,
  ) {
    this.sizes = [...(spot.boss?.sizes ?? [spot.size ?? 1])];
    this.size = this.sizes.shift()!;
    this.mesh = createBody(spot.color);
    this.home = new THREE.Vector3(spot.x, spot.y, spot.z);
    this.target = this.home.clone();
    this.mesh.position.copy(this.home);
    this.mesh.scale.setScalar(this.size);
    for (let i = 0; i < (spot.boss?.gems ?? 0); i++) {
      const gem = level.addGem(this.home);
      gem.carried = true;
      this.load.push(gem);
    }
    this.carry();
  }

  private carry() {
    if (!this.load.length) return;
    this.mesh.updateMatrixWorld();
    this.load.forEach((gem, i) => {
      gem.mesh.position.copy(CARRY[i % CARRY.length]);
      this.mesh.localToWorld(gem.mesh.position);
    });
  }

  /** Drops a fair share of the gems it has left, in a ring around it. */
  private dropGems() {
    const share = this.load.splice(-Math.ceil(this.load.length / (this.sizes.length + 1)));
    share.forEach((gem, i) => {
      const angle = this.facing + ((i + 0.5) / share.length) * Math.PI * 2;
      const r = WIDTH * this.size + 0.8;
      const to = new THREE.Vector3(Math.sin(angle) * r, 0, Math.cos(angle) * r);
      to.add(this.mesh.position).setY(this.home.y + 0.9);
      gem.dropTo(to);
    });
  }

  /** Moves, and says whether the player just bumped into it or squashed it. */
  update(dt: number, player: Player): Touch | null {
    if (!this.mesh.visible) return null;
    this.time += dt;
    this.squashed -= dt;
    if (this.squashed <= 0) {
      const smaller = this.sizes.shift();
      if (!smaller) {
        this.mesh.visible = false;
        return "vanish";
      }
      // Springs back up, only smaller, and hops about crossly.
      this.size = smaller;
      this.squashed = Infinity;
      this.gloat = 1.3;
      return "shrink";
    }
    this.gloat -= dt;
    this.wait -= dt;
    const { position } = this.mesh;
    const flatNow = this.squashed < Infinity;

    let speed = 0;
    if (!flatNow && this.gloat <= 0) {
      const near =
        Math.hypot(player.position.x - position.x, player.position.z - position.z) <
          NOTICE * (this.spot.boss ? 4 : 1) &&
        Math.abs(player.position.y - position.y) < 2 * (this.spot.boss ? 5 : 1);
      if (near) {
        this.target.copy(player.position).sub(this.home).setY(0);
        this.target.clampLength(0, this.spot.roam).add(this.home);
        this.wait = 0;
      }
      const path = this.target.clone().sub(position).setY(0);
      if (path.length() > 0.15) {
        if (this.wait <= 0) {
          speed = near ? CHASE_SPEED : WALK_SPEED;
          position.addScaledVector(path.normalize(), speed * dt);
          this.facing = dampAngle(this.facing, Math.atan2(path.x, path.z), 7, dt);
        }
      } else if (!near) {
        const angle = Math.random() * Math.PI * 2;
        const r = Math.sqrt(Math.random()) * this.spot.roam;
        this.target.set(Math.cos(angle) * r, 0, Math.sin(angle) * r).add(this.home);
        this.wait = 0.5 + Math.random();
      }
    }

    // Waddle when walking, and hop up and down after bumping someone.
    const hop = this.gloat > 0 ? Math.abs(Math.sin(this.time * 10)) * 0.35 : 0;
    position.y = this.home.y + hop;
    this.mesh.rotation.set(0, this.facing, speed ? Math.sin((this.time * speed * 5) / Math.sqrt(this.size)) * 0.12 : 0);
    const tall = flatNow ? 0.22 : 1 + Math.sin(this.time * 3) * 0.03;
    const { scale } = this.mesh;
    scale.y = THREE.MathUtils.damp(scale.y, tall * this.size, flatNow ? 25 : 9, dt);
    const wide = this.squashed < VANISH_TIME && !this.sizes.length ? 0 : flatNow ? 1.4 : 1;
    scale.x = scale.z = THREE.MathUtils.damp(scale.x, this.size * wide, 15, dt);
    this.carry();

    return flatNow ? null : this.touch(player);
  }

  private touch(player: Player): Touch | null {
    if (player.state === "climb" || player.state === "mantle") return null;
    const away = player.position.clone().sub(this.mesh.position);
    const height = away.y;
    away.y = 0;
    const overlap = WIDTH * this.size + PLAYER_RADIUS - away.length();
    if (overlap < 0) return null;
    if (height > HEIGHT * this.size || height < -PLAYER_HEIGHT) return null;

    // Diving down onto one counts too.
    const falling = player.state !== "ground" && player.velocity.y < (player.state === "swim" ? -1 : 0);
    if (falling && height > HEIGHT * this.size * 0.4) {
      if (this.spot.boss && this.gloat > 0) {
        // Too springy just after popping back up: it flings the player off.
        player.knock(away.lengthSq() > 0.001 ? away.normalize() : new THREE.Vector3(0, 0, 1), 9);
        player.bounce();
        return "bump";
      }
      this.squashed = SQUASH_TIME;
      this.dropGems();
      player.bounce();
      return "squash";
    }

    if (away.lengthSq() < 0.001) away.set(0, 0, 1);
    away.normalize();
    player.push(away.clone().multiplyScalar(Math.min(overlap, 0.15)));
    if (this.gloat > 0) return null;
    this.gloat = 1.3;
    player.knock(away, 4 + this.size * 0.5);
    return "bump";
  }
}

export class Baddies {
  readonly group = new THREE.Group();
  readonly all: Baddie[];

  constructor(level: Level) {
    this.all = level.design.baddies.map((spot) => new Baddie(spot, level));
    this.group.add(...this.all.map((baddie) => baddie.mesh));
  }

  update(dt: number, player: Player, onTouch: (kind: Touch, at: THREE.Vector3) => void) {
    for (const baddie of this.all) {
      const kind = baddie.update(dt, player);
      if (kind) onTouch(kind, baddie.mesh.position);
    }
  }
}
