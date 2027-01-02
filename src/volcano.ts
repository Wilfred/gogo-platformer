import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { SEABED, type VolcanoSpot } from "./designs";
import { LavaPool } from "./lava";
import { flat, shadowed } from "./level";
import type { Player } from "./player";

// Everything here is measured from the ground in the middle of the volcano.
const SIDES = 12;
/** Turned so that a flat side faces the front. */
const TURN = Math.PI / SIDES;
const FLAT = Math.cos(TURN);
/** Giant steps, from the ground up. */
const STEPS = [
  { r: 19, top: 0 },
  { r: 14, top: 4.5 },
  { r: 10.5, top: 9 },
];
const CRATER = { outer: 7.5, inner: 4.8, top: 13.5, floor: 9, lava: 12.2 };
/** The sides that lava runs down, counting round from the front. */
const STREAMS = [2, 5, 7, 10];

const QUIET = { min: 7, max: 11 };
/** It shakes for a while, and then goes off. */
const SHAKE_TIME = 2;
const ERUPT_TIME = 2.5;
/** Swimmers drift to the middle before it goes off, and then get thrown up. */
const PULL_SPEED = 3.4;
const THROW_SPEED = 19;
const GLIDE_TIME = 0.25;
const BLOBS = 36;

/** A volcano to climb, with a pool of lava in the top that throws people out. */
export class Volcano {
  readonly group = new THREE.Group();

  private readonly pool: LavaPool;
  private readonly streams: { drop: THREE.Mesh; path: THREE.CurvePath<THREE.Vector3>; at: number }[] = [];
  private readonly blobs: { mesh: THREE.Mesh; velocity: THREE.Vector3 }[] = [];
  private readonly smoke: THREE.Mesh[] = [];
  private time = 0;
  private quiet = 5;
  /** How long it has been shaking and then erupting for, or null when calm. */
  private going: number | null = null;

  constructor(private spot: VolcanoSpot) {
    this.group.position.set(spot.x, spot.y, spot.z);
    const walls = spot.walls.map((color) => flat(color));
    const ground = flat(spot.ground);
    const ring = (outline: [r: number, y: number][], material: THREE.Material) => {
      const points = outline.map(([r, y]) => new THREE.Vector2(r, y));
      const mesh = shadowed(new THREE.Mesh(new THREE.LatheGeometry(points, SIDES, TURN), material));
      this.group.add(mesh);
    };
    let bottom = SEABED - spot.y - 0.5;
    let inner = STEPS[0].r;
    STEPS.forEach(({ r, top }, i) => {
      const half = i ? (bottom + top) / 2 : top - 1.2;
      ring([[r, bottom], [r, half]], walls[0]);
      ring([[r, half], [r, top]], walls[1]);
      inner = STEPS[i + 1]?.r ?? CRATER.outer;
      ring([[r, top], [inner, top]], ground);
      bottom = top;
    });
    const half = (CRATER.floor + CRATER.top) / 2;
    ring([[CRATER.outer, CRATER.floor], [CRATER.outer, half]], walls[0]);
    ring([[CRATER.outer, half], [CRATER.outer, CRATER.top]], walls[1]);
    ring([[CRATER.outer, CRATER.top], [CRATER.inner, CRATER.top]], ground);
    const hot = flat(spot.inside);
    hot.emissive.set("#3a0c04");
    ring([[CRATER.inner, CRATER.top], [CRATER.inner, CRATER.floor], [0, CRATER.floor]], hot);

    this.pool = new LavaPool(CRATER.inner, spot.lava, spot.swirl);
    this.pool.group.position.y = CRATER.lava;
    this.group.add(this.pool.group);
    for (const side of STREAMS) this.addStream(side);
    this.addBlobs();
  }

  /** Lava running down the steps and into the sea. */
  private addStream(side: number) {
    const stream = new THREE.Group();
    stream.rotation.y = (side / SIDES) * Math.PI * 2;
    const lava = new THREE.MeshBasicMaterial({ color: this.spot.lava });
    const bright = new THREE.MeshBasicMaterial({ color: this.spot.swirl });
    const points = [new THREE.Vector3(0, CRATER.top, CRATER.inner * FLAT - 0.1)];
    const corner = (y: number, r: number) => points.push(new THREE.Vector3(0, y, r * FLAT));
    corner(CRATER.top, CRATER.outer);
    for (const { r, top } of [...STEPS].reverse()) {
      corner(top, points.length > 2 ? points[points.length - 1].z / FLAT : CRATER.outer);
      corner(top, r);
    }
    corner(-this.spot.y - 0.5, STEPS[0].r);

    const path = new THREE.CurvePath<THREE.Vector3>();
    for (let i = 1; i < points.length; i++) {
      const [from, to] = [points[i - 1], points[i]];
      path.add(new THREE.LineCurve3(from, to));
      const size = to.clone().sub(from);
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(2, Math.abs(size.y) + 0.24, Math.abs(size.z) + 0.24),
        lava,
      );
      mesh.position.copy(from).add(to).divideScalar(2);
      stream.add(mesh);
    }
    const count = 9;
    for (let i = 0; i < count; i++) {
      const drop = new THREE.Mesh(new THREE.BoxGeometry(0.5 + (i % 3) * 0.4, 0.4, 0.7), bright);
      drop.position.x = ((i * 5) % 3) * 0.5 - 0.5;
      stream.add(drop);
      this.streams.push({ drop, path, at: i / count });
    }
    this.group.add(stream);
  }

  private addBlobs() {
    const chunk = new THREE.IcosahedronGeometry(0.5, 0);
    const colors = [this.spot.lava, this.spot.swirl, "#ffd75e"].map(
      (color) => new THREE.MeshBasicMaterial({ color }),
    );
    for (let i = 0; i < BLOBS; i++) {
      const mesh = new THREE.Mesh(chunk, colors[i % colors.length]);
      mesh.visible = false;
      this.group.add(mesh);
      this.blobs.push({ mesh, velocity: new THREE.Vector3() });
    }
    const puff = new THREE.IcosahedronGeometry(1, 0);
    const material = flat(this.spot.smoke);
    for (let i = 0; i < 9; i++) {
      const mesh = new THREE.Mesh(puff, material);
      mesh.rotation.set(i, i * 2, 0);
      this.group.add(mesh);
      this.smoke.push(mesh);
    }
  }

  /** Makes it solid. */
  build(world: RAPIER.World, climbable: Set<number>) {
    const { position } = this.group;
    const add = (corners: [side: number, r: number, y: number][]) => {
      const points = corners.flatMap(([side, r, y]) => {
        const angle = TURN + (side / SIDES) * Math.PI * 2;
        return [position.x + Math.sin(angle) * r, position.y + y, position.z + Math.cos(angle) * r];
      });
      const collider = RAPIER.ColliderDesc.convexHull(new Float32Array(points))!;
      climbable.add(world.createCollider(collider).handle);
    };
    const sides = Array.from({ length: SIDES }, (_, i) => i);
    let bottom = SEABED - position.y - 0.5;
    for (const { r, top } of STEPS) {
      add(sides.flatMap((side): [number, number, number][] => [[side, r, bottom], [side, r, top]]));
      bottom = top;
    }
    for (const side of sides) {
      add(
        [side, side + 1].flatMap((edge) =>
          [CRATER.inner, CRATER.outer].flatMap((r): [number, number, number][] => [
            [edge, r, CRATER.floor],
            [edge, r, CRATER.top],
          ]),
        ),
      );
    }
  }

  /** The height of the lava here, or null outside the crater. */
  surfaceAt({ x, y, z }: THREE.Vector3) {
    const { position } = this.group;
    const inside =
      Math.hypot(x - position.x, z - position.z) < CRATER.inner &&
      y > position.y + CRATER.floor - 0.5 &&
      y < position.y + CRATER.top;
    return inside ? position.y + CRATER.lava : null;
  }

  /** Somewhere on the lava for a bubble to pop, while it is shaking. */
  bubble() {
    if (this.going === null || Math.random() > 0.3) return null;
    return this.pool.spot().add(this.group.position);
  }

  /** Returns the noise to make, if it has just started one. */
  step(dt: number, player: Player): "quake" | "erupt" | null {
    this.time += dt;
    let noise: "quake" | "erupt" | null = null;
    if (this.going === null) {
      this.quiet -= dt;
      if (this.quiet <= 0) {
        this.going = 0;
        noise = "quake";
      }
    } else {
      const before = this.going;
      this.going += dt;
      const swimming = player.state === "swim" && this.surfaceAt(player.position) !== null;
      if (this.going < SHAKE_TIME) {
        if (swimming) {
          const middle = this.group.position.clone().sub(player.position).setY(0);
          player.push(middle.clampLength(0, PULL_SPEED * dt));
        }
      } else if (before < SHAKE_TIME) {
        noise = "erupt";
        if (swimming) {
          // Over the middle by the time it gets up to the gem.
          const aim = this.group.position.clone().sub(player.position).setY(0);
          aim.divideScalar(GLIDE_TIME).setY(THROW_SPEED);
          player.launch(aim, GLIDE_TIME);
        }
      } else if (this.going > SHAKE_TIME + ERUPT_TIME) {
        this.going = null;
        this.quiet = THREE.MathUtils.randFloat(QUIET.min, QUIET.max);
      }
    }
    const shaking = this.going !== null && this.going < SHAKE_TIME;
    const erupting = this.going !== null && !shaking;
    this.pool.update(dt, this.time, shaking ? this.going! / SHAKE_TIME : 0);
    this.pool.light.intensity = THREE.MathUtils.damp(
      this.pool.light.intensity,
      erupting ? 200 : 60,
      6,
      dt,
    );
    this.group.rotation.z = shaking ? Math.sin(this.time * 43) * 0.002 : 0;
    this.flow(dt);
    this.throwBlobs(dt, erupting);
    this.puff(erupting);
    return noise;
  }

  private flow(dt: number) {
    for (const stream of this.streams) {
      stream.at = (stream.at + dt * 0.07) % 1;
      const point = stream.path.getPointAt(stream.at);
      // Just in front of the stream, so that it shows.
      stream.drop.position.y = point.y;
      stream.drop.position.z = point.z;
    }
  }

  /** Blobs fly out and land all around. They are only for show. */
  private throwBlobs(dt: number, erupting: boolean) {
    let ready = erupting ? 1 : 0;
    for (const { mesh, velocity } of this.blobs) {
      if (mesh.visible) {
        velocity.y -= 20 * dt;
        mesh.position.addScaledVector(velocity, dt);
        mesh.rotation.x += dt * 5;
        mesh.visible = mesh.position.y > -this.spot.y - 0.5;
      } else if (ready && Math.random() < 0.6) {
        ready--;
        const angle = Math.random() * Math.PI * 2;
        const out = 1 + Math.random() * 7;
        velocity.set(Math.cos(angle) * out, 14 + Math.random() * 10, Math.sin(angle) * out);
        mesh.position.set(0, CRATER.lava, 0);
        mesh.scale.setScalar(0.6 + Math.random() * 1.1);
        mesh.visible = true;
      }
    }
  }

  private puff(erupting: boolean) {
    this.smoke.forEach((mesh, i) => {
      const along = (this.time * 0.09 + i / this.smoke.length) % 1;
      // Starts well above the crater, to keep the view clear inside it.
      mesh.position.set(Math.sin(i * 2.4) * (1 + along * 3) + along * 6, 21 + along * 16, Math.cos(i * 2.4) * 2);
      const size = Math.sin(along * Math.PI) * (erupting ? 3 : 2);
      mesh.scale.setScalar(Math.max(size, 0.001));
    });
  }
}
