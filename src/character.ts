import * as THREE from "three";
import { type Hairstyle, type Look, PARTS } from "./looks";
import { dampAngle, type State } from "./player";

const cloth = (color: string) => new THREE.MeshLambertMaterial({ color, flatShading: true });
const SKIN = cloth("#f0b48a");
const EYES = cloth("#23201e");
const PACK = cloth("#f2c14e");
const TIES = cloth("#ffd84d");

function box(w: number, h: number, d: number, material: THREE.Material, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(0, y, z);
  mesh.castShadow = true;
  return mesh;
}

/** A limb that hangs down from its joint, with a second joint half way. */
function limb(
  x: number,
  y: number,
  size: number,
  length: number,
  upper: THREE.Material,
  lower: THREE.Material,
) {
  const joint = new THREE.Group();
  joint.position.set(x, y, 0);
  const middle = new THREE.Group();
  middle.position.y = -length / 2;
  joint.add(box(size, length / 2, size, upper, -length / 4), middle);
  middle.add(box(size * 0.88, length / 2, size * 0.88, lower, -length / 4));
  return { joint, middle };
}

/** Hair for a head whose middle is 0.22 up, and which is 0.26 from there to its edge. */
function createHair(style: Hairstyle, material: THREE.Material) {
  const hair = new THREE.Group();
  const add = (geometry: THREE.BufferGeometry, x: number, y: number, z: number, of = material) => {
    const mesh = new THREE.Mesh(geometry, of);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    hair.add(mesh);
    return mesh;
  };
  /** Something pointing out of the head, `back` and `side` ways from straight up. */
  const spike = (r: number, length: number, back: number, side: number) => {
    const mesh = add(new THREE.ConeGeometry(r, length, 5), 0, 0.22, -0.02);
    mesh.rotation.set(-back, 0, side);
    mesh.translateY(0.24 + length / 2);
  };

  if (style !== "mohawk") {
    const cap = new THREE.SphereGeometry(0.3, 7, 4, 0, Math.PI * 2, 0, Math.PI * 0.55);
    add(cap, 0, 0.25, -0.04).rotation.x = -0.35;
  }
  switch (style) {
    case "spiky":
      for (const back of [-0.35, 0.35, 1.05, 1.7]) {
        for (const side of back < 1.5 ? [-0.75, 0, 0.75] : [0]) spike(0.12, 0.32, back, side);
      }
      break;
    case "curly":
      for (const [x, y, z] of [
        [0, 0.52, 0.08], [-0.2, 0.46, 0.06], [0.2, 0.46, 0.06], [-0.3, 0.3, -0.04], [0.3, 0.3, -0.04],
        [0, 0.54, -0.16], [-0.2, 0.44, -0.22], [0.2, 0.44, -0.22], [0, 0.34, -0.33],
        [-0.22, 0.2, -0.24], [0.22, 0.2, -0.24], [0, 0.14, -0.28],
      ]) {
        add(new THREE.IcosahedronGeometry(0.16, 0), x, y, z).rotation.set(x * 9, y * 9, z * 9);
      }
      break;
    case "long":
      add(new THREE.BoxGeometry(0.52, 0.56, 0.14), 0, 0.06, -0.24);
      for (const side of [-1, 1]) add(new THREE.BoxGeometry(0.1, 0.46, 0.24), side * 0.26, 0.1, -0.1);
      break;
    case "bunches":
      for (const side of [-1, 1]) {
        add(new THREE.BoxGeometry(0.08, 0.1, 0.1), side * 0.31, 0.3, -0.06, TIES);
        add(new THREE.IcosahedronGeometry(0.15, 0), side * 0.43, 0.26, -0.06).scale.y = 1.2;
        add(new THREE.ConeGeometry(0.11, 0.3, 5), side * 0.47, 0.06, -0.06).rotation.x = Math.PI;
      }
      break;
    case "mohawk":
      for (const back of [-0.65, -0.25, 0.15, 0.55, 0.95, 1.35, 1.75]) spike(0.12, 0.34, back, 0);
      break;
  }
  return hair;
}

/**
 * Joint angles about the sideways axis, in radians. Zero hangs straight down
 * and negative swings forwards. `spread` tilts the arms away from the body.
 */
interface Pose {
  pitch: number;
  lift: number;
  head: number;
  arms: [number, number];
  elbows: [number, number];
  legs: [number, number];
  knees: [number, number];
  spread: number;
}

/** The low-poly person. All of the animation is procedural. */
export class Character {
  readonly root = new THREE.Group();

  private body = new THREE.Group();
  private head = new THREE.Group();
  private hair = new THREE.Group();
  private colors = { hair: cloth("#fff"), top: cloth("#fff"), trousers: cloth("#fff"), shoes: cloth("#fff") };
  private arms = [-1, 1].map((side) => limb(side * 0.33, 0.45, 0.16, 0.62, this.colors.top, SKIN));
  private legs = [-1, 1].map((side) => limb(side * 0.13, -0.1, 0.2, 0.7, this.colors.trousers, SKIN));
  private phase = 0;
  private time = 0;

  constructor() {
    // The body turns about its middle, which is 0.8 above the feet.
    this.body.position.y = 0.8;
    this.root.add(this.body);

    const torso = new THREE.Mesh(
      new THREE.CylinderGeometry(0.34, 0.27, 0.62, 6).scale(1, 1, 0.68),
      this.colors.top,
    );
    torso.position.y = 0.2;
    torso.castShadow = true;
    this.body.add(torso, box(0.36, 0.38, 0.18, PACK, 0.24, -0.27));

    this.head.position.y = 0.52;
    const face = new THREE.Mesh(new THREE.IcosahedronGeometry(0.26, 1), SKIN);
    face.position.y = 0.22;
    face.castShadow = true;
    this.head.add(face, this.hair);
    for (const side of [-1, 1]) {
      const eye = box(0.05, 0.08, 0.03, EYES, 0.22, 0.25);
      eye.position.x = side * 0.1;
      this.head.add(eye);
    }
    this.body.add(this.head);

    for (const { joint } of [...this.arms, ...this.legs]) this.body.add(joint);
    for (const { middle } of this.legs) middle.add(box(0.2, 0.1, 0.32, this.colors.shoes, -0.34, 0.05));
  }

  /** Changes hair and clothes. */
  wear(look: Look) {
    for (const part of PARTS) this.colors[part].color.set(look[part]);
    this.head.remove(this.hair);
    this.hair.traverse((object) => {
      if (object instanceof THREE.Mesh) object.geometry.dispose();
    });
    this.hair = createHair(look.style, this.colors.hair);
    this.head.add(this.hair);
  }

  update(dt: number, state: State, velocity: THREE.Vector3, facing: number) {
    this.time += dt;
    this.root.rotation.y = facing;
    const pose = this.pose(dt, state, velocity);

    const ease = (from: number, to: number) => dampAngle(from, to, 16, dt);
    this.body.rotation.x = dampAngle(this.body.rotation.x, pose.pitch, 8, dt);
    this.body.position.y = THREE.MathUtils.damp(this.body.position.y, 0.8 + pose.lift, 16, dt);
    this.head.rotation.x = ease(this.head.rotation.x, pose.head);
    for (const i of [0, 1]) {
      const { joint: arm, middle: elbow } = this.arms[i];
      const { joint: leg, middle: knee } = this.legs[i];
      arm.rotation.x = ease(arm.rotation.x, pose.arms[i]);
      arm.rotation.z = ease(arm.rotation.z, (i ? 1 : -1) * pose.spread);
      elbow.rotation.x = ease(elbow.rotation.x, pose.elbows[i]);
      leg.rotation.x = ease(leg.rotation.x, pose.legs[i]);
      knee.rotation.x = ease(knee.rotation.x, pose.knees[i]);
    }
  }

  private pose(dt: number, state: State, velocity: THREE.Vector3): Pose {
    const speed = Math.hypot(velocity.x, velocity.z);
    switch (state) {
      case "ground": {
        this.phase += speed * 2.1 * dt;
        const run = Math.min(speed / 6, 1);
        const swing = Math.sin(this.phase);
        const bend = Math.cos(this.phase);
        const breath = Math.sin(this.time * 2) * 0.03;
        return {
          pitch: run * 0.15,
          lift: run * Math.abs(bend) * 0.07 - run * 0.02,
          head: -run * 0.1 + breath,
          arms: [swing * run, -swing * run],
          elbows: [-0.15 - run, -0.15 - run],
          legs: [-swing * run, swing * run],
          knees: [run * (0.5 - bend * 0.5) * 1.3, run * (0.5 + bend * 0.5) * 1.3],
          spread: 0.12 + breath,
        };
      }
      case "air": {
        const rising = velocity.y > 0;
        return {
          pitch: 0.05,
          lift: 0,
          head: rising ? -0.2 : 0.2,
          arms: rising ? [-2.6, -2.3] : [-1.6, -1.6],
          elbows: [-0.3, -0.3],
          legs: rising ? [-1, 0.3] : [-0.5, 0.1],
          knees: rising ? [1.3, 0.6] : [0.7, 0.4],
          spread: rising ? 0.2 : 0.9,
        };
      }
      case "climb": {
        this.phase += Math.max(speed, Math.abs(velocity.y)) * 2.4 * dt;
        const reach = Math.sin(this.phase);
        return {
          pitch: 0.05,
          lift: 0,
          head: -0.35,
          arms: [-2.5 - reach * 0.45, -2.5 + reach * 0.45],
          elbows: [-0.5 + reach * 0.4, -0.5 - reach * 0.4],
          legs: [-0.9 + reach * 0.45, -0.9 - reach * 0.45],
          knees: [1.3 - reach * 0.4, 1.3 + reach * 0.4],
          spread: 0.2,
        };
      }
      case "mantle":
        return {
          pitch: 0.35,
          lift: 0,
          head: -0.3,
          arms: [-0.5, -0.5],
          elbows: [-0.5, -0.5],
          legs: [-1.5, 0.1],
          knees: [1.7, 0.3],
          spread: 0.3,
        };
      case "swim": {
        const total = Math.hypot(speed, velocity.y);
        if (total < 1.2) {
          // Treading water.
          const t = this.time * 3;
          return {
            pitch: 0.1,
            lift: Math.sin(t * 0.6) * 0.04,
            head: -0.1,
            arms: [-0.7, -0.7],
            elbows: [-0.6, -0.6],
            legs: [-0.4 + Math.sin(t) * 0.4, -0.4 - Math.sin(t) * 0.4],
            knees: [0.6 - Math.sin(t) * 0.4, 0.6 + Math.sin(t) * 0.4],
            spread: 0.9 + Math.sin(t) * 0.35,
          };
        }
        // Front crawl, pointing along the direction of travel.
        this.phase += total * 1.5 * dt;
        const kick = Math.sin(this.phase * 2.5) * 0.35;
        const pull = Math.sin(this.phase);
        return {
          pitch: Math.PI / 2 - Math.atan2(velocity.y, speed),
          lift: 0.1,
          head: -0.7,
          arms: [this.phase, this.phase + Math.PI],
          elbows: [-0.3 - Math.max(0, pull) * 0.5, -0.3 - Math.max(0, -pull) * 0.5],
          legs: [kick, -kick],
          knees: [0.2, 0.2],
          spread: 0.1,
        };
      }
    }
  }
}
