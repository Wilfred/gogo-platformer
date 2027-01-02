import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { type Building, type Design, type Rock, SEABED } from "./designs";
import { Gem } from "./gems";
import { lavaMaterial, paint } from "./lava";
import { createRolls, Toilet } from "./toilet";
import { Volcano } from "./volcano";

export interface Level {
  design: Design;
  world: RAPIER.World;
  scene: THREE.Group;
  gems: Gem[];
  flag: THREE.Group;
  climbable: Set<number>;
  /** Big things that can't be climbed, but that block the view. */
  opaque: Set<number>;
  toilet?: Toilet;
  volcano?: Volcano;
  /** The pool of lava up high, if this level has one. */
  pool?: Toilet | Volcano;
  /** The height of the sea at this point, or of the pool when in it. */
  waterAt(position: THREE.Vector3): number;
  addGem(position: THREE.Vector3): Gem;
  /**
   * Squashes the statue if something has just landed on its head, making it
   * drop its gems. Returns whether it did.
   */
  bonkStatue(feet: THREE.Vector3): boolean;
  /** Moves anything that is falling. */
  step(dt: number): void;
  draw(time: number, camera: THREE.Vector3): void;
}

const random = (min: number, max: number) =>
  min + (max - min) * THREE.MathUtils.seededRandom();

export const flat = (color: THREE.ColorRepresentation) =>
  new THREE.MeshLambertMaterial({ color, flatShading: true });

export function shadowed<T extends THREE.Mesh>(mesh: T): T {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Joins rings of points into a faceted solid, with a colour for each face. */
function ringMesh(
  rings: THREE.Vector3[][],
  color: (row: number) => THREE.Color,
): THREE.Mesh {
  const positions: number[] = [];
  const colors: number[] = [];
  const face = (row: number, ...points: THREE.Vector3[]) => {
    const tint = color(row).offsetHSL(0, 0, random(-0.025, 0.025));
    for (const p of points) {
      positions.push(p.x, p.y, p.z);
      colors.push(tint.r, tint.g, tint.b);
    }
  };
  for (let row = 0; row < rings.length - 1; row++) {
    const upper = rings[row];
    const lower = rings[row + 1];
    for (let i = 0; i < upper.length; i++) {
      const j = (i + 1) % upper.length;
      face(row, upper[i], upper[j], lower[i]);
      face(row, upper[j], lower[j], lower[i]);
    }
  }
  const top = rings[0];
  const center = top
    .reduce((sum, p) => sum.add(p), new THREE.Vector3())
    .divideScalar(top.length);
  top.forEach((p, i) => face(0, center, top[(i + 1) % top.length], p));

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return shadowed(
    new THREE.Mesh(
      geometry,
      new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
    ),
  );
}

function createRock(rock: Rock, design: Design) {
  const sides = rock.sides ?? 7;
  const outline = Array.from({ length: sides }, (_, i) => {
    const angle = ((i + random(-0.15, 0.15)) / sides) * Math.PI * 2;
    const r = rock.r * random(0.94, 1.06);
    return [Math.cos(angle) * r, Math.sin(angle) * r];
  });
  const ring = (y: number, scale: number, grow = 0, jitter = 0) =>
    outline.map(([x, z]) => {
      const s = scale + (grow + random(-jitter, jitter)) / rock.r;
      return new THREE.Vector3(rock.x + x * s, y, rock.z + z * s);
    });

  const { top } = rock;
  const group = new THREE.Group();
  const grass = new THREE.Color(design.turf);
  const turf = ringMesh(
    [ring(top, 1, 0.12), ring(top - 0.35, 1, 0.12, 0.05), ring(top - 0.4, 0.9)],
    () => grass.clone(),
  );

  let body: THREE.Vector3[][];
  let solid: THREE.Vector3[];
  if (rock.float) {
    const rim = ring(top - 1.4, 1);
    const tip = ring(top - rock.float, 0.2);
    body = [ring(top - 0.1, 1), rim, ring(top - rock.float * 0.7, 0.65, 0, 0.15), tip];
    solid = [...ring(top, 1), ...rim, ...tip];
  } else {
    const rows = Math.ceil((top - SEABED) / 2);
    body = Array.from({ length: rows + 1 }, (_, i) =>
      ring(THREE.MathUtils.lerp(top - 0.1, SEABED - 0.5, i / rows), 1, 0, 0.07),
    );
    solid = [...ring(top, 1), ...ring(SEABED - 0.5, 1)];
  }
  const strata = design.strata.map((color) => new THREE.Color(color));
  group.add(ringMesh(body, (row) => strata[row % 2].clone()), turf);

  const collider = RAPIER.ColliderDesc.convexHull(
    new Float32Array(solid.flatMap((p) => [p.x, p.y, p.z])),
  )!;
  return { group, collider };
}

function createBuilding({ x, y, z, w, d, h, color, roof }: Building) {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  const walls = shadowed(new THREE.Mesh(new THREE.BoxGeometry(w, h - 0.5, d), flat(color)));
  walls.position.y = (h - 0.5) / 2;
  const top = shadowed(new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.5, d + 0.2), flat(roof)));
  top.position.y = h - 0.25;
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.2, 0.1), flat("#7a4a35"));
  door.position.set(0, 1.1, d / 2);
  group.add(walls, top, door);

  // Rows of windows on each side, some with the lights on.
  const panes: THREE.Matrix4[] = [];
  for (const [turn, width, out] of [
    [0, w, d / 2],
    [Math.PI / 2, d, w / 2],
    [Math.PI, w, d / 2],
    [-Math.PI / 2, d, w / 2],
  ]) {
    const across = Math.floor(width / 2.6);
    for (let floor = 2.6; floor < h - 1.2; floor += 2.6) {
      for (let i = 0; i < across; i++) {
        const along = ((i + 0.5) / across - 0.5) * width;
        panes.push(
          new THREE.Matrix4()
            .makeRotationY(turn)
            .multiply(new THREE.Matrix4().makeTranslation(along, floor + 0.5, out)),
        );
      }
    }
  }
  const windows = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.2, 1.3, 0.1),
    new THREE.MeshLambertMaterial(),
    panes.length,
  );
  panes.forEach((pane, i) => {
    windows.setMatrixAt(i, pane);
    windows.setColorAt(i, new THREE.Color(random(0, 1) < 0.35 ? "#ffe48a" : "#bfe6f5"));
  });
  group.add(windows);

  const collider = RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y + h / 2, z);
  return { group, collider };
}

function createTree([x, y, z, size]: number[], colors: string[]) {
  const tree = new THREE.Group();
  const trunk = shadowed(
    new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 1.4, 6), flat("#8a5a3c")),
  );
  trunk.position.y = 0.7;
  tree.add(trunk);
  for (let i = 0; i < 3; i++) {
    const leaves = shadowed(
      new THREE.Mesh(
        new THREE.ConeGeometry(1.25 - i * 0.3, 1.4, 7),
        flat(colors[i]),
      ),
    );
    leaves.position.y = 1.7 + i * 0.8;
    leaves.rotation.y = random(0, 3);
    tree.add(leaves);
  }
  tree.position.set(x, y, z);
  tree.scale.setScalar(size);
  return tree;
}

/**
 * A horned stone monster, facing +z and standing on the origin. Its `solid`
 * parts are climbable, and the rest are only for show.
 */
function createMonster() {
  const group = new THREE.Group();
  const solid: THREE.Mesh[] = [];
  const stone = flat("#8d86a3");
  const pale = flat("#aaa3bd");
  const dark = flat("#4b4560");
  const ivory = flat("#efe6cf");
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

  // The shoulders are a ledge around the head, 7.5 above the ground.
  const torso = new THREE.CylinderGeometry(2.9, 2.9, 7.5, 8).rotateY(Math.PI / 8);
  solid.push(
    add(torso, stone, 0, 3.75, 0),
    add(box(3.6, 3.8, 3.2), stone, 0, 9.4, 0),
    add(box(1.5, 5, 1.9), stone, -3.4, 5, 0),
    add(box(1.5, 3.5, 1.9), stone, 3.4, 5.75, 0),
    // The left arm reaches out, with the palm up.
    add(box(1.5, 1.2, 4), stone, 3.4, 4.6, 2.9),
    add(box(2.2, 0.5, 2), pale, 3.4, 4.95, 5),
  );
  add(box(2.9, 4, 0.16), pale, 0, 3.6, 2.68);

  for (const side of [-1, 1]) {
    solid.push(add(box(2, 1.2, 3), stone, side * 1.5, 0.6, 2.2));
    for (const toe of [-0.6, 0, 0.6]) {
      const claw = add(new THREE.ConeGeometry(0.22, 0.7, 4), ivory, side * 1.5 + toe, 0.3, 3.9);
      claw.rotation.x = Math.PI / 2;
    }
    const horn = add(new THREE.ConeGeometry(0.5, 2.2, 5), ivory, side * 1.35, 12.2, -0.5);
    horn.rotation.z = side * -0.3;
    solid.push(horn);
    add(box(1.1, 1.1, 0.1), dark, side * 0.9, 9.9, 1.6);
    const brow = add(box(1.5, 0.3, 0.4), pale, side * 0.9, 10.65, 1.65);
    brow.rotation.z = side * 0.25;
    for (let i = 0; i < 4; i++) {
      const spike = add(new THREE.ConeGeometry(0.35, 1, 4), pale, side * 1.3, 1.6 + i * 1.6, -2.9);
      spike.rotation.x = -Math.PI / 2;
    }
  }

  add(box(2.7, 1, 0.1), dark, 0, 8.45, 1.6);
  for (let i = 0; i < 5; i++) {
    const tooth = add(new THREE.ConeGeometry(0.2, 0.45, 4), ivory, (i - 2) * 0.52, 8.7, 1.68);
    tooth.rotation.x = Math.PI;
  }

  // Gem eyes, and more on the palm, the head and the back.
  const gems = [
    [-0.9, 9.9, 1.85],
    [0.9, 9.9, 1.85],
    [3.4, 6.1, 5],
    [0, 12.3, 0],
    [0, 5, -3.3],
  ].map(([x, y, z]) => new THREE.Vector3(x, y, z));

  // Landing on top of the head, from a jump, squashes it.
  const head = new THREE.Box3(new THREE.Vector3(-2, 10.9, -1.8), new THREE.Vector3(2, 12, 1.8));
  return { group, solid, gems, head };
}

/**
 * A giant snowman with a top hat, facing +z and standing on the origin. Each
 * ball is a step up to the next.
 */
function createSnowman() {
  const group = new THREE.Group();
  const white = flat("#eef4fb");
  const coal = flat("#33384a");
  const red = flat("#d9483b");
  const wood = flat("#7a5038");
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
  const drum = (r: number, h: number, y: number, material = white) =>
    add(new THREE.CylinderGeometry(r, r, h, 10).rotateY(Math.PI / 10), material, 0, y + h / 2, 0);

  const solid = [
    drum(3.5, 3.8, 0),
    drum(2.5, 3, 3.8),
    drum(1.6, 2.6, 6.8),
    drum(1.35, 0.15, 9.4, coal),
    drum(0.75, 1.5, 9.5, coal),
  ];
  drum(0.79, 0.35, 9.6, red);
  drum(1.72, 0.45, 6.8, red);
  add(new THREE.BoxGeometry(0.5, 1.7, 0.15), red, 0.9, 6, 2.35).rotation.z = 0.1;

  // Carrot nose, coal eyes and smile, and stick arms.
  add(new THREE.ConeGeometry(0.24, 1.4, 6).rotateX(Math.PI / 2), flat("#f08a3c"), 0, 8.2, 2.1);
  for (const side of [-1, 1]) {
    add(new THREE.BoxGeometry(0.3, 0.36, 0.15), coal, side * 0.55, 8.75, 1.5);
    const arm = add(new THREE.CylinderGeometry(0.1, 0.16, 3.2, 5), wood, side * 3.7, 6, 0);
    arm.rotation.z = side * -1;
    const twig = add(new THREE.CylinderGeometry(0.06, 0.08, 0.9, 4), wood, side * 4.6, 6.9, 0);
    twig.rotation.z = side * -0.2;
  }
  for (let i = -2; i <= 2; i++) {
    add(new THREE.BoxGeometry(0.18, 0.18, 0.12), coal, i * 0.27, 7.45 + i * i * 0.07, 1.53);
  }

  // Gems for buttons, and more on the hat and the back.
  const gems = [
    [0, 5.3, 2.75],
    [0, 2.2, 3.7],
    [0, 12, 0],
    [0, 5.5, -2.9],
  ].map(([x, y, z]) => new THREE.Vector3(x, y, z));

  // Landing on the head or the hat, from a jump, squashes it.
  const head = new THREE.Box3(new THREE.Vector3(-1.8, 9.2, -1.8), new THREE.Vector3(1.8, 11.8, 1.8));
  return { group, solid, gems, head };
}

function createSeabed({ world, sand }: Design) {
  const geometry = new THREE.PlaneGeometry(260, 260, 44, 44).rotateX(-Math.PI / 2);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    position.setY(i, random(-0.35, 0.05));
  }
  const mesh = new THREE.Mesh(geometry, flat(sand));
  mesh.position.set(world.x, SEABED, world.z);
  mesh.receiveShadow = true;
  return mesh;
}

/** The sea, when it is made of lava. */
function createLavaSea(water: string, bright: string) {
  const geometry = new THREE.PlaneGeometry(420, 420, 84, 84).rotateX(-Math.PI / 2).toNonIndexed();
  const dark = new THREE.Color(water);
  const light = dark.clone().lerp(new THREE.Color(bright), 0.6);
  const middle = dark.clone().lerp(light, 0.4);
  paint(geometry, (x, z) => {
    const patch = Math.sin(x * 0.21 + Math.sin(z * 0.13) * 2) + Math.sin(z * 0.27 + Math.sin(x * 0.17) * 2);
    return patch > 1 ? light : patch > 0.4 ? middle : dark;
  });
  return new THREE.Mesh(geometry, lavaMaterial(0.84));
}

function createSea(water: string) {
  const geometry = new THREE.PlaneGeometry(420, 420, 90, 90).rotateX(-Math.PI / 2);
  return new THREE.Mesh(
    geometry,
    new THREE.MeshPhongMaterial({
      color: water,
      specular: "#5b8a99",
      shininess: 40,
      flatShading: true,
      transparent: true,
      opacity: 0.68,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
}

function createWater({ world, water, lavaSea }: Design) {
  const mesh = lavaSea ? createLavaSea(water, lavaSea) : createSea(water);
  mesh.position.set(world.x, 0, world.z);
  const position = mesh.geometry.attributes.position;
  return {
    mesh,
    update(time: number) {
      for (let i = 0; i < position.count; i++) {
        const x = position.getX(i);
        const z = position.getZ(i);
        position.setY(
          i,
          0.09 * Math.sin(x * 0.55 + time * 1.3) + 0.09 * Math.cos(z * 0.7 + time),
        );
      }
      position.needsUpdate = true;
    },
  };
}

function createClouds({ world }: Design) {
  const clouds = new THREE.Group();
  const puff = new THREE.IcosahedronGeometry(1, 0);
  const material = flat("#ffffff");
  for (let i = 0; i < 14; i++) {
    const cloud = new THREE.Group();
    for (let j = 0; j < 4; j++) {
      const mesh = new THREE.Mesh(puff, material);
      mesh.position.set(j * 2.2 - 3.3, random(-0.4, 0.4), random(-1, 1));
      mesh.scale.set(random(1.6, 2.6), random(1, 1.7), random(1.4, 2.2));
      mesh.rotation.y = random(0, 3);
      cloud.add(mesh);
    }
    const angle = (i / 14) * Math.PI * 2;
    const distance = random(50, 90);
    cloud.position.set(
      world.x + Math.cos(angle) * distance,
      random(22, 36),
      world.z + Math.sin(angle) * distance,
    );
    clouds.add(cloud);
  }
  return clouds;
}

function createFish(schools: Design["fish"]) {
  const fish = new THREE.Group();
  const colors = ["#ff8552", "#ffd166", "#ef5d7a"];
  for (let i = 0; i < 12; i++) {
    const one = new THREE.Group();
    const material = flat(colors[i % 3]);
    const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.3), material);
    body.scale.set(0.45, 0.8, 1.3);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.3, 4), material);
    tail.rotation.x = Math.PI / 2;
    tail.scale.x = 0.3;
    tail.position.z = -0.45;
    one.add(body, tail);
    fish.add(one);
  }
  return {
    group: fish,
    update(time: number) {
      fish.children.forEach((one, i) => {
        const [x, z] = schools[i % schools.length];
        const r = 2.5 + (i % 4) * 0.9;
        const angle = time * (0.35 + (i % 4) * 0.05) + i * 1.7;
        one.position.set(
          x + Math.cos(angle) * r,
          -3.2 - (i % 4) * 0.5 + Math.sin(time + i) * 0.25,
          z + Math.sin(angle) * r,
        );
        one.rotation.y = -angle + Math.sin(time * 9 + i) * 0.15;
      });
    },
  };
}

function createSeaweed({ world, lavaSea }: Design) {
  const group = new THREE.Group();
  const material = flat(lavaSea ? "#ffb53d" : "#2f9e77");
  for (let i = 0; i < 70; i++) {
    const height = random(1, 3);
    const mesh = new THREE.Mesh(new THREE.ConeGeometry(0.16, height, 4), material);
    mesh.position.set(
      world.x + random(-34, 34),
      SEABED + height / 2 - 0.3,
      world.z + random(-30, 30),
    );
    mesh.rotation.set(random(-0.2, 0.2), random(0, 3), random(-0.2, 0.2));
    group.add(mesh);
  }
  return group;
}

function createFlag({ x, z, top }: Design["flag"]) {
  const flag = new THREE.Group();
  const pole = shadowed(
    new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.4, 6), flat("#f4efe2")),
  );
  pole.position.y = 1.7;
  const cloth = shadowed(
    new THREE.Mesh(
      new THREE.ConeGeometry(0.6, 1.5, 3).rotateZ(-Math.PI / 2).scale(1, 1, 0.15),
      flat("#e8553d"),
    ),
  );
  cloth.position.set(0.8, 2.8, 0);
  flag.add(pole, cloth);
  flag.position.set(x, top, z);
  return flag;
}

function createStatue({ kind, x, y, z, turn }: NonNullable<Design["statue"]>) {
  const statue = kind === "monster" ? createMonster() : createSnowman();
  statue.group.position.set(x, y, z);
  statue.group.rotation.y = turn;
  statue.group.updateMatrixWorld(true);
  return statue;
}

export function createLevel(design: Design): Level {
  THREE.MathUtils.seededRandom(7);
  const world = new RAPIER.World({ x: 0, y: 0, z: 0 });
  const scene = new THREE.Group();
  const climbable = new Set<number>();
  const opaque = new Set<number>();

  for (const rock of design.rocks) {
    const { group, collider } = createRock(rock, design);
    scene.add(group);
    climbable.add(world.createCollider(collider).handle);
  }

  const stone = flat("#9aa7a0");
  for (const { x, z, turn } of design.arches) {
    const arch = new THREE.Group();
    arch.position.set(x, SEABED, z);
    arch.rotation.y = turn;
    for (const [px, py, w, h] of [
      [-2.6, 2.2, 1.2, 4.8],
      [2.6, 2.2, 1.2, 4.8],
      [0, 5.1, 7, 1],
    ]) {
      const block = shadowed(new THREE.Mesh(new THREE.BoxGeometry(w, h, 1.4), stone));
      block.position.set(px, py, 0);
      arch.add(block);
      const at = block.position.clone().applyEuler(arch.rotation).add(arch.position);
      world.createCollider(
        RAPIER.ColliderDesc.cuboid(w / 2, h / 2, 0.7)
          .setTranslation(at.x, at.y, at.z)
          .setRotation(arch.quaternion),
      );
    }
    scene.add(arch);
  }

  const statue = design.statue && createStatue(design.statue);
  const statueColliders: RAPIER.Collider[] = [];
  if (statue) {
    scene.add(statue.group);
    for (const part of statue.solid) {
      const hull = part.geometry.clone().applyMatrix4(part.matrixWorld);
      const points = new Float32Array(hull.attributes.position.array);
      const collider = world.createCollider(RAPIER.ColliderDesc.convexHull(points)!);
      statueColliders.push(collider);
      climbable.add(collider.handle);
    }
  }

  const toilet = design.toilet && new Toilet(design.toilet);
  if (toilet) {
    scene.add(toilet.group);
    toilet.build(world, climbable, opaque);
  }
  const volcano = design.volcano && new Volcano(design.volcano);
  if (volcano) {
    scene.add(volcano.group);
    volcano.build(world, climbable);
  }
  const pool = toilet ?? volcano;
  const waterAt = (position: THREE.Vector3) => pool?.surfaceAt(position) ?? 0;

  for (const [x, y, z, count] of design.rolls ?? []) {
    const { group, collider } = createRolls(x, y, z, count);
    scene.add(group);
    climbable.add(world.createCollider(collider).handle);
  }

  for (const building of design.buildings ?? []) {
    const { group, collider } = createBuilding(building);
    scene.add(group);
    climbable.add(world.createCollider(collider).handle);
  }

  for (const tree of design.trees) {
    scene.add(createTree(tree, design.leaves));
    const [x, y, z, size] = tree;
    world.createCollider(
      RAPIER.ColliderDesc.cylinder(size * 1.5, size * 0.25).setTranslation(
        x,
        y + size * 1.5,
        z,
      ),
    );
  }

  world.createCollider(
    RAPIER.ColliderDesc.cuboid(130, 1, 130).setTranslation(design.world.x, SEABED - 1, design.world.z),
  );
  // Queries only see colliders once the world has been stepped.
  world.step();

  /** A point just off the face of a rock, `angle` radians round from +x. */
  const offWall = (rock: Rock, angle: number, y: number) => {
    const out = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
    const from = new THREE.Vector3(rock.x, y, rock.z).addScaledVector(out, rock.r * 2);
    const hit = world.castRay(new RAPIER.Ray(from, out.clone().negate()), rock.r * 2, true);
    return from.addScaledVector(out, 0.7 - (hit?.timeOfImpact ?? 0));
  };

  const gems: Gem[] = [];
  const addGem = (position: THREE.Vector3) => {
    const gem = new Gem(position);
    scene.add(gem.mesh);
    gems.push(gem);
    return gem;
  };
  for (const gem of design.gems) {
    addGem(Array.isArray(gem) ? new THREE.Vector3(...gem) : offWall(gem.wall, gem.angle, gem.y));
  }
  toilet?.load(gems);
  const statueGems = (statue?.gems ?? []).map((gem) => addGem(statue!.group.localToWorld(gem)));
  let squashed = false;

  const water = createWater(design);
  const fish = createFish(design.fish);
  const clouds = createClouds(design);
  const flag = createFlag(design.flag);
  scene.add(createSeabed(design), createSeaweed(design), water.mesh, fish.group, clouds, flag);

  return {
    design,
    world,
    scene,
    gems,
    flag,
    climbable,
    opaque,
    toilet,
    volcano,
    pool,
    waterAt,
    addGem,
    bonkStatue(feet) {
      if (!statue || squashed) return false;
      const local = statue.group.worldToLocal(feet.clone());
      if (!statue.head.containsPoint(local)) return false;
      squashed = true;
      for (const collider of statueColliders) {
        climbable.delete(collider.handle);
        world.removeCollider(collider, false);
      }
      world.step();
      // The gems land in a ring on the ground around where it stood.
      statueGems.forEach((gem, i) => {
        const angle = (i / statueGems.length) * Math.PI * 2 + 0.3;
        const to = new THREE.Vector3(Math.cos(angle) * 3.5, 0.9, Math.sin(angle) * 3.5);
        gem.dropTo(to.add(statue.group.position));
      });
      return true;
    },
    step(dt) {
      for (const gem of gems) gem.step(dt);
      if (statue && squashed && statue.group.visible) {
        const { scale } = statue.group;
        scale.y = THREE.MathUtils.damp(scale.y, 0, 6, dt);
        scale.x = scale.z = THREE.MathUtils.damp(scale.x, 1.25, 6, dt);
        statue.group.visible = scale.y > 0.03;
      }
    },
    draw(time, camera) {
      water.update(time);
      fish.update(time);
      clouds.position.x = Math.sin(time * 0.02) * 12;
      flag.rotation.y = Math.sin(time * 1.5) * 0.25;
      for (const gem of gems) {
        const water = waterAt(gem.mesh.position);
        gem.draw(time, gem.mesh.position.y > water === camera.y > water);
      }
    },
  };
}
