import * as THREE from "three";
import { flat, shadowed } from "./level";

/** What a monster does while it is standing about. */
const IDLES = ["look", "scratch", "stomp", "wave", "dance", "stretch", "jump"] as const;
/** How it walks about, and how it runs after someone. Each has its own way. */
const WALKS = ["march", "sneak", "swagger"] as const;
const CHASES = ["grab", "flail", "charge"] as const;

export type Idle = (typeof IDLES)[number];
export type Mood = "idle" | "walk" | "chase" | "gloat" | "squashed";

const pick = <T>(from: readonly T[]) => from[Math.floor(Math.random() * from.length)];

/**
 * `swing` turns each arm forwards and up, and `out` lifts it sideways: 0 hangs
 * down, and about 3 is straight up. `step` lifts each foot. Lengths are for a
 * monster of size 1.
 */
interface Pose {
  swing: [number, number];
  out: [number, number];
  step: [number, number];
  /** How far forwards each foot is. */
  stride: [number, number];
  nod: number;
  turn: number;
  tilt: number;
  lean: number;
  sway: number;
  lift: number;
  mouth: number;
}

const STILL: Pose = {
  swing: [0, 0],
  out: [0.3, 0.3],
  step: [0, 0],
  stride: [0, 0],
  nod: 0,
  turn: 0,
  tilt: 0,
  lean: 0,
  sway: 0,
  lift: 0,
  mouth: 1,
};

/** A small, grumpy relative of the statue, facing +z. */
export class Monster {
  readonly group = new THREE.Group();
  readonly body = new THREE.Group();
  readonly head = new THREE.Group();

  private readonly arms: THREE.Group[] = [];
  private readonly feet: THREE.Mesh[] = [];
  private readonly mouth: THREE.Mesh;
  private readonly walk = pick(WALKS);
  private readonly chase = pick(CHASES);
  private idle: Idle = "look";
  private time = Math.random() * 9;
  private pace = 0;

  constructor(color: string) {
    const skin = flat(color);
    const pale = flat(new THREE.Color(color).offsetHSL(0, -0.05, 0.13));
    const dark = flat("#3a3450");
    const ivory = flat("#fff4dc");
    const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
    const add = (
      to: THREE.Group,
      geometry: THREE.BufferGeometry,
      material: THREE.Material,
      x: number,
      y: number,
      z: number,
    ) => {
      const mesh = shadowed(new THREE.Mesh(geometry, material));
      mesh.position.set(x, y, z);
      to.add(mesh);
      return mesh;
    };

    this.group.add(this.body);
    add(this.body, new THREE.CylinderGeometry(0.42, 0.55, 0.6, 8).rotateY(Math.PI / 8), skin, 0, 0.45, 0);
    add(this.body, box(0.5, 0.35, 0.1), pale, 0, 0.42, 0.45);
    // The head turns about the neck.
    this.head.position.y = 0.7;
    this.body.add(this.head);
    add(this.head, box(0.95, 0.65, 0.75), skin, 0, 0.3, 0);
    this.mouth = add(this.head, box(0.62, 0.16, 0.04), dark, 0, 0.1, 0.38);
    for (const side of [-1, 1]) {
      this.feet.push(add(this.group, box(0.34, 0.2, 0.5), pale, side * 0.26, 0.1, 0.12));
      const arm = new THREE.Group();
      arm.position.set(side * 0.53, 0.66, 0.05);
      add(arm, box(0.18, 0.54, 0.22), skin, 0, -0.22, 0);
      add(arm, box(0.25, 0.2, 0.3), pale, 0, -0.54, 0.02);
      this.body.add(arm);
      this.arms.push(arm);
      add(this.head, new THREE.ConeGeometry(0.13, 0.42, 5), ivory, side * 0.34, 0.78, 0).rotation.z =
        side * -0.3;
      add(this.head, box(0.26, 0.26, 0.06), ivory, side * 0.23, 0.37, 0.38);
      add(this.head, box(0.11, 0.13, 0.04), dark, side * 0.19, 0.34, 0.42);
      add(this.head, box(0.36, 0.09, 0.14), pale, side * 0.23, 0.54, 0.4).rotation.z = side * 0.3;
      // Two teeth, pointing up.
      add(this.head, new THREE.ConeGeometry(0.07, 0.16, 4), ivory, side * 0.18, 0.1, 0.41);
    }
  }

  /** Picks something new to do while standing about. */
  fidget() {
    this.idle = pick(IDLES.filter((idle) => idle !== this.idle));
  }

  /** `speed` is how fast it is walking, for its size. */
  update(dt: number, mood: Mood, speed: number) {
    this.time += dt;
    this.pace += speed * 5 * dt;
    const pose = { ...STILL, ...this.pose(mood) };
    const ease = (from: number, to: number) => THREE.MathUtils.damp(from, to, 14, dt);
    this.arms.forEach((arm, i) => {
      arm.rotation.x = ease(arm.rotation.x, -pose.swing[i]);
      arm.rotation.z = ease(arm.rotation.z, (i ? 1 : -1) * pose.out[i]);
    });
    this.feet.forEach((foot, i) => {
      foot.position.y = ease(foot.position.y, 0.1 + Math.max(0, pose.step[i]) + pose.lift);
      foot.position.z = ease(foot.position.z, 0.12 + pose.stride[i]);
    });
    const { head, body, mouth } = this;
    head.rotation.set(
      ease(head.rotation.x, pose.nod),
      ease(head.rotation.y, pose.turn),
      ease(head.rotation.z, pose.tilt),
    );
    body.rotation.x = ease(body.rotation.x, pose.lean);
    body.rotation.z = ease(body.rotation.z, pose.sway);
    body.position.y = ease(body.position.y, pose.lift);
    mouth.scale.y = ease(mouth.scale.y, pose.mouth);
  }

  private pose(mood: Mood): Partial<Pose> {
    const t = this.time;
    const s = Math.sin(this.pace);
    const c = Math.cos(this.pace);
    const walking: Partial<Pose> = { step: [c * 0.16, -c * 0.16], stride: [s * 0.2, -s * 0.2] };
    switch (mood) {
      case "squashed":
        return { out: [1.5, 1.5], mouth: 0.4 };
      case "gloat": {
        // Pumps its fists in the air.
        const pump = Math.sin(t * 16) * 0.45;
        return { out: [2.5 + pump, 2.5 - pump], nod: -0.25, sway: pump * 0.2, mouth: 2.2 };
      }
      case "chase":
        switch (this.chase) {
          case "grab":
            return { ...walking, swing: [1.5 + s * 0.35, 1.5 - s * 0.35], out: [0, 0], lean: 0.15, mouth: 1.8 };
          case "flail":
            return {
              ...walking,
              out: [2.4 + Math.sin(t * 13) * 0.6, 2.4 + Math.cos(t * 15) * 0.6],
              tilt: Math.sin(t * 9) * 0.15,
              mouth: 2.2,
            };
          case "charge":
            return { ...walking, swing: [-1.1, -1.1], out: [0.5, 0.5], lean: 0.35, nod: 0.15, mouth: 1.3 };
        }
      case "walk":
        switch (this.walk) {
          case "march":
            return { ...walking, swing: [-s * 0.9, s * 0.9], out: [0.15, 0.15] };
          case "sneak":
            return {
              ...walking,
              step: [c * 0.3, -c * 0.3],
              swing: [1 + s * 0.2, 1 - s * 0.2],
              out: [0.2, 0.2],
              lean: 0.2,
              turn: Math.sin(t * 1.5) * 0.4,
            };
          case "swagger":
            return {
              ...walking,
              swing: [-s * 0.4, s * 0.4],
              out: [0.8 - c * 0.3, 0.8 + c * 0.3],
              sway: s * 0.12,
              tilt: -s * 0.1,
            };
        }
      case "idle":
        return this.fidgeting(t);
    }
  }

  private fidgeting(t: number): Partial<Pose> {
    const breath = Math.sin(t * 2.5) * 0.06;
    switch (this.idle) {
      case "look":
        return { turn: Math.sin(t * 1.6) * 0.7, out: [0.3 + breath, 0.3 + breath] };
      case "scratch":
        return { out: [0.3, 2.7 + Math.sin(t * 22) * 0.15], tilt: 0.22, nod: 0.1 };
      case "stomp": {
        const stamp = Math.sin(t * 9);
        return {
          step: [stamp * 0.25, -stamp * 0.25],
          swing: [0.5 + stamp * 0.6, 0.5 - stamp * 0.6],
          nod: 0.2,
          mouth: 1.8,
        };
      }
      case "wave":
        return { out: [2.5 + Math.sin(t * 10) * 0.4, 0.3], tilt: -0.12, mouth: 1.5 };
      case "dance": {
        const beat = Math.sin(t * 7);
        return {
          out: [1.6 + beat, 1.6 - beat],
          sway: beat * 0.16,
          tilt: -beat * 0.2,
          step: [beat * 0.14, -beat * 0.14],
          mouth: 1.4,
        };
      }
      case "stretch":
        return { out: [2.9 + breath, 2.9 + breath], nod: -0.35, lean: -0.1, mouth: 2.6 };
      case "jump": {
        const up = Math.abs(Math.sin(t * 5));
        return { lift: up * 0.3, out: [0.4 + up * 1.8, 0.4 + up * 1.8], mouth: 1 + up };
      }
    }
  }
}
