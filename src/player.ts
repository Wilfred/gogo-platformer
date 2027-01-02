import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import type { Level } from "./level";

export type State = "ground" | "air" | "climb" | "mantle" | "swim";

export interface Intent {
  /** Horizontal world-space direction, at most 1 long. */
  move: THREE.Vector3;
  jump: boolean;
  jumpHeld: boolean;
  dive: boolean;
}

const RADIUS = 0.35;
const HALF_HEIGHT = 0.45;
/** From the feet to the middle of the capsule. */
const CENTER = RADIUS + HALF_HEIGHT;
/** Height of the ray that looks for walls. */
const CHEST = 1;

const RUN_SPEED = 6;
const CLIMB_SPEED = 3.2;
const SWIM_SPEED = 4.6;
const JUMP_SPEED = 10;
const BOUNCE_SPEED = 11;
const GRAVITY = 25;
const MAX_FALL = 22;
const COYOTE_TIME = 0.1;
const JUMP_BUFFER = 0.12;
const MANTLE_TIME = 0.35;
/** Height of the feet while floating, compared to the surface. */
const FLOAT_LEVEL = -1.15;
/** Gap between the middle of the body and a climbed wall. */
const WALL_GAP = RADIUS + 0.06;

const UP = new THREE.Vector3(0, 1, 0);

export class Player {
  state: State = "air";
  /** Position of the feet. */
  readonly position = new THREE.Vector3();
  readonly velocity = new THREE.Vector3();
  /** Direction the body faces, as a rotation about the vertical axis. */
  facing = Math.PI;

  onJump = () => {};

  readonly collider: RAPIER.Collider;
  private controller: RAPIER.KinematicCharacterController;
  /** The rock being climbed, and the direction out from its face. */
  private rock: RAPIER.Collider | null = null;
  private wall = new THREE.Vector3();
  private sinceGround = 0;
  private sinceJump = Infinity;
  private grabCooldown = 0;
  /** Time left of being thrown. */
  private glide = 0;
  private mantle = { time: 0, from: new THREE.Vector3(), to: new THREE.Vector3() };

  constructor(private level: Level) {
    this.collider = level.world.createCollider(
      RAPIER.ColliderDesc.capsule(HALF_HEIGHT, RADIUS),
    );
    this.controller = level.world.createCharacterController(0.02);
    this.controller.setMaxSlopeClimbAngle(THREE.MathUtils.degToRad(50));
    this.controller.enableAutostep(0.3, 0.2, false);
    this.reset();
  }

  reset() {
    this.position.set(...this.level.design.start);
    this.velocity.set(0, 0, 0);
    this.state = "air";
    this.facing = Math.PI;
    this.sinceJump = Infinity;
    this.grabCooldown = 0;
  }

  update(dt: number, intent: Intent) {
    this.sinceJump = intent.jump ? 0 : this.sinceJump + dt;
    this.grabCooldown -= dt;
    switch (this.state) {
      case "ground":
      case "air":
        this.walk(dt, intent);
        break;
      case "climb":
        this.climb(dt, intent);
        break;
      case "mantle":
        this.pullUp(dt);
        break;
      case "swim":
        this.swim(dt, intent);
        break;
    }
  }

  private walk(dt: number, { move, jumpHeld }: Intent) {
    const { velocity } = this;
    const grounded = this.state === "ground";
    this.sinceGround = grounded ? 0 : this.sinceGround + dt;

    this.glide = grounded ? 0 : this.glide - dt;
    const thrown = this.glide > 0;
    const grip = grounded ? 14 : thrown ? 0 : 5;
    velocity.x = THREE.MathUtils.damp(velocity.x, move.x * RUN_SPEED, grip, dt);
    velocity.z = THREE.MathUtils.damp(velocity.z, move.z * RUN_SPEED, grip, dt);
    this.turnTowards(move, dt);

    // Letting go of jump early cuts the jump short.
    const gravity = velocity.y > 0 && !jumpHeld && !thrown ? GRAVITY * 1.8 : GRAVITY;
    velocity.y = Math.max(velocity.y - gravity * dt, -MAX_FALL);

    if (this.sinceJump < JUMP_BUFFER && this.sinceGround < COYOTE_TIME) {
      this.jump(JUMP_SPEED);
    }

    const landed = this.slide(dt, grounded && velocity.y <= 0);
    if (landed && velocity.y <= 0) {
      velocity.y = 0;
      this.state = "ground";
    } else {
      this.state = "air";
    }

    const height = this.position.y - this.level.waterAt(this.position);
    const sinking = height < -1 && velocity.y <= 0;
    if (sinking || height < -1.4) this.state = "swim";
    else this.tryGrab(move);
  }

  private climb(dt: number, { move, dive }: Intent) {
    const { velocity, wall } = this;
    if (this.sinceJump < JUMP_BUFFER) {
      velocity.copy(wall).multiplyScalar(6);
      this.facing = Math.atan2(wall.x, wall.z);
      this.letGo();
      this.jump(JUMP_SPEED * 0.9);
      return;
    }
    if (dive) {
      velocity.set(0, 0, 0);
      this.letGo();
      return;
    }

    // Pushing towards the wall climbs up it, and pulling away climbs down.
    const side = new THREE.Vector3().crossVectors(UP, wall);
    const climb = -move.dot(wall) * CLIMB_SPEED;
    const shuffle = move.dot(side) * CLIMB_SPEED;
    const offset = side.multiplyScalar(shuffle * dt).setY(climb * dt);

    // Carries on across the joins of things that are made of several pieces.
    const ahead = this.castWall(wall.clone().negate(), WALL_GAP + 0.2);
    if (ahead) this.rock = ahead.collider;

    const hit = this.nearestWall(offset);
    if (!hit) {
      velocity.set(0, 0, 0);
      if (climb > 0) this.tryMantle();
      return;
    }

    velocity.copy(offset).divideScalar(dt);
    wall.copy(hit.normal);
    this.move(offset.addScaledVector(wall, WALL_GAP - hit.distance));
    this.facing = dampAngle(this.facing, Math.atan2(-wall.x, -wall.z), 12, dt);

    if (climb < 0) {
      if (this.controller.computedGrounded()) this.letGo();
      else if (this.position.y < this.level.waterAt(this.position) + FLOAT_LEVEL - 0.1) this.state = "swim";
    }
  }

  private swim(dt: number, { move, jumpHeld, dive }: Intent) {
    const { velocity, position } = this;
    const depth = this.level.waterAt(position) + FLOAT_LEVEL - position.y;
    if (this.sinceJump < JUMP_BUFFER && depth < 0.3) {
      this.jump(JUMP_SPEED * 0.85);
      this.state = "air";
      return;
    }

    let rise = 0.8;
    if (dive) rise = -SWIM_SPEED;
    else if (jumpHeld) rise = SWIM_SPEED;
    // Ease to a stop at the surface rather than bobbing out of it.
    rise = Math.min(rise, depth * 6);

    velocity.x = THREE.MathUtils.damp(velocity.x, move.x * SWIM_SPEED, 4, dt);
    velocity.z = THREE.MathUtils.damp(velocity.z, move.z * SWIM_SPEED, 4, dt);
    velocity.y = THREE.MathUtils.damp(velocity.y, rise, 5, dt);
    this.turnTowards(move, dt);
    this.slide(dt, false);

    const { world } = this.level.design;
    const fromCenter = new THREE.Vector2(position.x - world.x, position.z - world.z);
    if (fromCenter.length() > world.radius) {
      fromCenter.setLength(world.radius);
      position.x = world.x + fromCenter.x;
      position.z = world.z + fromCenter.y;
    }

    // Walls can be climbed straight out of the water.
    if (depth < 0.3) this.tryGrab(move);
  }

  private pullUp(dt: number) {
    const { mantle, position } = this;
    mantle.time += dt;
    const t = Math.min(mantle.time / MANTLE_TIME, 1);
    // Up first, and then forwards onto the ledge.
    const up = THREE.MathUtils.smoothstep(t, 0, 0.7);
    const forward = THREE.MathUtils.smoothstep(t, 0.4, 1);
    position.lerpVectors(mantle.from, mantle.to, forward);
    position.y = THREE.MathUtils.lerp(mantle.from.y, mantle.to.y, up);
    if (t === 1) this.state = "ground";
  }

  /** Springs up off something squashy. Holding jump goes higher. */
  bounce() {
    this.velocity.y = BOUNCE_SPEED;
    if (this.state === "swim") return;
    this.state = "air";
    this.sinceGround = Infinity;
  }

  /** Gets moved out of something solid. */
  push(offset: THREE.Vector3) {
    this.move(offset);
  }

  /** Gets thrown, letting go of anything. It can't be steered for `glide` seconds. */
  launch(velocity: THREE.Vector3, glide: number) {
    this.velocity.copy(velocity);
    this.glide = glide;
    this.rock = null;
    this.letGo();
  }

  /** Gets taken along by something that is moving. */
  carry(offset: THREE.Vector3) {
    this.position.add(offset);
    this.mantle.from.add(offset);
    this.mantle.to.add(offset);
  }

  /** What is being climbed, if anything. */
  get holding() {
    return this.state === "climb" || this.state === "mantle" ? this.rock : null;
  }

  /** Gets pushed back with a little hop. */
  knock(away: THREE.Vector3, speed: number) {
    this.velocity.copy(away).multiplyScalar(speed);
    if (this.state === "swim") return;
    this.velocity.y = 5;
    this.letGo();
  }

  private jump(speed: number) {
    this.onJump();
    this.velocity.y = speed;
    this.sinceJump = Infinity;
    this.sinceGround = Infinity;
  }

  private letGo() {
    this.state = "air";
    this.grabCooldown = 0.35;
    this.sinceGround = Infinity;
  }

  private tryGrab(move: THREE.Vector3) {
    if (this.grabCooldown > 0 || move.length() < 0.3) return;
    const direction = move.clone().normalize();
    const hit = this.castWall(direction, RADIUS + 0.25);
    if (!hit || direction.dot(hit.normal) > -0.6) return;
    this.rock = hit.collider;
    this.wall.copy(hit.normal);
    this.velocity.set(0, 0, 0);
    this.state = "climb";
  }

  private tryMantle() {
    const over = this.position.clone().addScaledVector(this.wall, -(WALL_GAP + 0.45));
    over.y += CHEST + 0.5;
    const hit = this.level.world.castRay(
      new RAPIER.Ray(over, { x: 0, y: -1, z: 0 }),
      1.5,
      true,
      undefined,
      undefined,
      this.collider,
    );
    // A hit at zero distance means the ledge is blocked.
    if (!hit || hit.timeOfImpact === 0) return;
    this.mantle.time = 0;
    this.mantle.from.copy(this.position);
    this.mantle.to.copy(over).setY(over.y - hit.timeOfImpact + 0.02);
    this.state = "mantle";
  }

  /** Looks for a climbable, near-vertical surface at chest height. */
  private castWall(direction: THREE.Vector3, reach: number) {
    const origin = this.position.clone();
    origin.y += CHEST;
    const hit = this.level.world.castRayAndGetNormal(
      new RAPIER.Ray(origin, direction),
      reach,
      true,
      undefined,
      undefined,
      this.collider,
    );
    if (!hit || !this.level.climbable.has(hit.collider.handle)) return null;
    if (Math.abs(hit.normal.y) > 0.3) return null;
    const normal = new THREE.Vector3(hit.normal.x, 0, hit.normal.z).normalize();
    return { normal, collider: hit.collider };
  }

  /**
   * Finds the closest part of the climbed rock to the chest. Unlike a ray, this
   * turns smoothly around corners. Returns null past the top or bottom edge.
   */
  private nearestWall(offset: THREE.Vector3) {
    const chest = this.position.clone().add(offset);
    chest.y += CHEST;
    const nearest = this.rock?.projectPoint(chest, true);
    if (!nearest || nearest.isInside) return null;
    const normal = chest.sub(nearest.point);
    if (Math.abs(normal.y) > 0.05) return null;
    normal.y = 0;
    const distance = normal.length();
    return { normal: normal.divideScalar(distance), distance };
  }

  private turnTowards(move: THREE.Vector3, dt: number) {
    if (move.length() < 0.1) return;
    this.facing = dampAngle(this.facing, Math.atan2(move.x, move.z), 12, dt);
  }

  /** Moves by the current velocity, and returns whether it ended on the ground. */
  private slide(dt: number, snap: boolean) {
    if (snap) this.controller.enableSnapToGround(0.25);
    else this.controller.disableSnapToGround();
    const wanted = this.velocity.y * dt;
    const moved = this.move(this.velocity.clone().multiplyScalar(dt));
    // Stop rising after hitting something overhead.
    if (wanted > 0 && moved.y < wanted * 0.5) this.velocity.y = 0;
    return this.controller.computedGrounded();
  }

  private move(offset: THREE.Vector3) {
    const { x, y, z } = this.position;
    this.collider.setTranslation({ x, y: y + CENTER, z });
    this.controller.computeColliderMovement(this.collider, offset);
    const moved = this.controller.computedMovement();
    this.position.add(moved);
    return moved;
  }
}

export function dampAngle(from: number, to: number, lambda: number, dt: number) {
  const turn = THREE.MathUtils.euclideanModulo(to - from + Math.PI, Math.PI * 2) - Math.PI;
  return from + turn * (1 - Math.exp(-lambda * dt));
}
