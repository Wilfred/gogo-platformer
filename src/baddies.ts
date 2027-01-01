import * as THREE from "three";
import type { BaddieSpot } from "./designs";
import { flat, shadowed } from "./level";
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

export type Touch = "bump" | "squash" | "vanish";

class Baddie {
  readonly mesh: THREE.Group;
  private readonly home: THREE.Vector3;
  private readonly target: THREE.Vector3;
  private readonly size: number;
  private facing = 0;
  private wait = 0;
  private gloat = 0;
  /** Time left before it disappears, once squashed. */
  private squashed = Infinity;
  private time = Math.random() * 9;

  constructor(private spot: BaddieSpot) {
    this.size = spot.size ?? 1;
    this.mesh = createBody(spot.color);
    this.home = new THREE.Vector3(spot.x, spot.y, spot.z);
    this.target = this.home.clone();
    this.reset();
  }

  reset() {
    this.mesh.position.copy(this.home);
    this.mesh.scale.setScalar(this.size);
    this.target.copy(this.home);
    this.mesh.visible = true;
    this.squashed = Infinity;
    this.gloat = this.wait = 0;
  }

  /** Moves, and says whether the player just bumped into it or squashed it. */
  update(dt: number, player: Player): Touch | null {
    if (!this.mesh.visible) return null;
    this.time += dt;
    this.squashed -= dt;
    if (this.squashed <= 0) {
      this.mesh.visible = false;
      return "vanish";
    }
    this.gloat -= dt;
    this.wait -= dt;
    const { position } = this.mesh;
    const flatNow = this.squashed < Infinity;

    let speed = 0;
    if (!flatNow && this.gloat <= 0) {
      const near =
        Math.hypot(player.position.x - position.x, player.position.z - position.z) < NOTICE &&
        Math.abs(player.position.y - position.y) < 2;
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
    this.mesh.rotation.set(0, this.facing, speed ? Math.sin(this.time * speed * 5) * 0.12 : 0);
    const tall = flatNow ? 0.22 : 1 + Math.sin(this.time * 3) * 0.03;
    const { scale } = this.mesh;
    scale.y = THREE.MathUtils.damp(scale.y, tall * this.size, flatNow ? 25 : 9, dt);
    const wide = this.squashed < VANISH_TIME ? 0 : flatNow ? 1.4 : 1;
    scale.x = scale.z = THREE.MathUtils.damp(scale.x, this.size * wide, 15, dt);

    return flatNow || this.gloat > 0 ? null : this.touch(player);
  }

  private touch(player: Player): Touch | null {
    if (player.state === "climb" || player.state === "mantle") return null;
    const away = player.position.clone().sub(this.mesh.position);
    const height = away.y;
    away.y = 0;
    if (away.length() > WIDTH * this.size + PLAYER_RADIUS) return null;
    if (height > HEIGHT * this.size || height < -PLAYER_HEIGHT) return null;

    // Diving down onto one counts too.
    const falling = player.state !== "ground" && player.velocity.y < (player.state === "swim" ? -1 : 0);
    if (falling && height > HEIGHT * this.size * 0.4) {
      this.squashed = SQUASH_TIME;
      player.bounce();
      return "squash";
    }
    this.gloat = 1.3;
    player.knock(away.lengthSq() > 0.001 ? away.normalize() : new THREE.Vector3(0, 0, 1));
    return "bump";
  }
}

export class Baddies {
  readonly group = new THREE.Group();
  readonly all: Baddie[];

  constructor(spots: BaddieSpot[]) {
    this.all = spots.map((spot) => new Baddie(spot));
    this.group.add(...this.all.map((baddie) => baddie.mesh));
  }

  reset() {
    for (const baddie of this.all) baddie.reset();
  }

  update(dt: number, player: Player, onTouch: (kind: Touch, at: THREE.Vector3) => void) {
    for (const baddie of this.all) {
      const kind = baddie.update(dt, player);
      if (kind) onTouch(kind, baddie.mesh.position);
    }
  }
}
