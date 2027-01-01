import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";

export const SEABED = -9;
export const SPAWN = new THREE.Vector3(0, 1.6, 4);
/** Swimmers are kept inside this circle. */
export const WORLD = { x: 13, z: -13, radius: 55 };

interface Rock {
  x: number;
  z: number;
  r: number;
  top: number;
  sides?: number;
  /** Floating rocks taper to a point this far below the top. */
  float?: number;
}

const HOME: Rock = { x: 0, z: 0, r: 8, top: 1.6, sides: 10 };
const MESA: Rock = { x: 0, z: -29, r: 7, top: 11, sides: 9 };
const SKY: Rock = { x: 28, z: -28, r: 4.2, top: 14, float: 7 };
const SPIRE_ISLAND: Rock = { x: 28, z: 1, r: 8, top: 1.8, sides: 10 };
const SPIRE: Rock = { x: 28, z: 2, r: 2.8, top: 18, sides: 7 };
const MONSTER_ISLAND: Rock = { x: -20, z: -17, r: 7.5, top: 1.6, sides: 10 };
/** Turns the monster statue to face the home island. */
const MONSTER_TURN = 0.85;

const ROCKS: Rock[] = [
  HOME,
  { x: 0, z: -11, r: 1.7, top: 1.8, sides: 7 },
  { x: 2.6, z: -15.2, r: 1.6, top: 2.6, sides: 6 },
  { x: 0, z: -19.2, r: 1.6, top: 3.2, sides: 7 },
  MESA,
  { x: 11, z: -29, r: 1.8, top: 11.5, float: 3 },
  { x: 15.8, z: -26.5, r: 1.7, top: 12.4, float: 3 },
  { x: 20.4, z: -29.4, r: 1.7, top: 13.3, float: 3 },
  SKY,
  SPIRE_ISLAND,
  SPIRE,
  MONSTER_ISLAND,
];

/** Underwater arches to swim through, rotated about the vertical axis. */
const ARCHES = [
  { x: 27, z: -19, turn: 0.2 },
  { x: 28.5, z: -13.5, turn: -0.25 },
  { x: -13, z: -6, turn: 1.1 },
];

const TREES = [
  [-4.5, 1.6, -2.5, 1.2],
  [5, 1.6, -1, 1],
  [-3.5, 1.6, 4.5, 0.85],
  [-3.5, 11, -31, 1.1],
  [3, 11, -32.5, 0.9],
  [30, 14, -29.5, 0.9],
  [23, 1.8, -1.5, 1],
  [33, 1.8, 3.5, 1.2],
];

export interface BaddieSpot {
  x: number;
  y: number;
  z: number;
  /** How far it wanders from its spot. */
  roam: number;
  color: string;
  size?: number;
}

export const BADDIES: BaddieSpot[] = [
  { x: 0, y: 1.6, z: -2.5, roam: 2.5, color: "#9a7bc8" },
  { x: 0.5, y: 11, z: -28.5, roam: 2.5, color: "#e07a5f", size: 1.2 },
  { x: 28, y: 1.8, z: -4, roam: 1.7, color: "#4f9fb5" },
  // The statue's little ones, at its feet and behind it.
  { x: -16, y: 1.6, z: -13.5, roam: 0.9, color: "#8d86a3", size: 0.8 },
  { x: -23.8, y: 1.6, z: -20.3, roam: 1.1, color: "#8d86a3", size: 0.8 },
  // On the seabed, between the arches.
  { x: 27.8, y: SEABED, z: -16.2, roam: 1.4, color: "#e3a23c" },
];

export interface Gem {
  mesh: THREE.Mesh;
  taken: boolean;
}

export interface Level {
  world: RAPIER.World;
  scene: THREE.Group;
  gems: Gem[];
  flag: THREE.Group;
  climbable: Set<number>;
  update(time: number): void;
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

function createRock(rock: Rock) {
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
  const grass = new THREE.Color("#7cc45a");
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
  const strata = [new THREE.Color("#c98f62"), new THREE.Color("#b97f56")];
  group.add(ringMesh(body, (row) => strata[row % 2].clone()), turf);

  const collider = RAPIER.ColliderDesc.convexHull(
    new Float32Array(solid.flatMap((p) => [p.x, p.y, p.z])),
  )!;
  return { group, collider };
}

function createTree([x, y, z, size]: number[]) {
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
        flat(["#3f9457", "#4aa661", "#59b76d"][i]),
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

  return { group, solid, gems };
}

function createSeabed() {
  const geometry = new THREE.PlaneGeometry(260, 260, 44, 44).rotateX(-Math.PI / 2);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    position.setY(i, random(-0.35, 0.05));
  }
  const mesh = new THREE.Mesh(geometry, flat("#e3cf98"));
  mesh.position.set(WORLD.x, SEABED, WORLD.z);
  mesh.receiveShadow = true;
  return mesh;
}

function createWater() {
  const geometry = new THREE.PlaneGeometry(420, 420, 90, 90).rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshPhongMaterial({
      color: "#35a9cf",
      specular: "#5b8a99",
      shininess: 40,
      flatShading: true,
      transparent: true,
      opacity: 0.68,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  mesh.position.set(WORLD.x, 0, WORLD.z);
  const position = geometry.attributes.position;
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

function createClouds() {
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
      WORLD.x + Math.cos(angle) * distance,
      random(22, 36),
      WORLD.z + Math.sin(angle) * distance,
    );
    clouds.add(cloud);
  }
  return clouds;
}

function createFish() {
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
        // Three schools: by the arches, and off the near side of the islands.
        const [x, z] = [[28, -16], [-13, -6], [14, -12]][i % 3];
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

function createSeaweed() {
  const group = new THREE.Group();
  const material = flat("#2f9e77");
  for (let i = 0; i < 70; i++) {
    const height = random(1, 3);
    const mesh = new THREE.Mesh(new THREE.ConeGeometry(0.16, height, 4), material);
    mesh.position.set(
      WORLD.x + random(-34, 34),
      SEABED + height / 2 - 0.3,
      WORLD.z + random(-30, 30),
    );
    mesh.rotation.set(random(-0.2, 0.2), random(0, 3), random(-0.2, 0.2));
    group.add(mesh);
  }
  return group;
}

function createFlag() {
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
  flag.position.set(SPIRE.x, SPIRE.top, SPIRE.z);
  return flag;
}

export function createLevel(): Level {
  THREE.MathUtils.seededRandom(7);
  const world = new RAPIER.World({ x: 0, y: 0, z: 0 });
  const scene = new THREE.Group();
  const climbable = new Set<number>();

  for (const rock of ROCKS) {
    const { group, collider } = createRock(rock);
    scene.add(group);
    climbable.add(world.createCollider(collider).handle);
  }

  const stone = flat("#9aa7a0");
  for (const { x, z, turn } of ARCHES) {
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

  const monster = createMonster();
  monster.group.position.set(MONSTER_ISLAND.x, MONSTER_ISLAND.top, MONSTER_ISLAND.z);
  monster.group.rotation.y = MONSTER_TURN;
  monster.group.updateMatrixWorld(true);
  scene.add(monster.group);
  for (const part of monster.solid) {
    const hull = part.geometry.clone().applyMatrix4(part.matrixWorld);
    const points = new Float32Array(hull.attributes.position.array);
    climbable.add(world.createCollider(RAPIER.ColliderDesc.convexHull(points)!).handle);
  }

  for (const tree of TREES) {
    scene.add(createTree(tree));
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
    RAPIER.ColliderDesc.cuboid(130, 1, 130).setTranslation(WORLD.x, SEABED - 1, WORLD.z),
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
  const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

  const gemGeometry = new THREE.OctahedronGeometry(0.38).scale(0.8, 1.2, 0.8);
  const gemMaterial = new THREE.MeshLambertMaterial({
    color: "#ffb52e",
    emissive: "#a85a00",
    flatShading: true,
  });
  const gems = [
    at(2, 2.6, -3.5),
    at(2.6, 3.6, -15.2),
    offWall(MESA, Math.PI / 2, 7.5),
    at(-1, 12, -32),
    at(11, 12.5, -29),
    at(20.4, 14.3, -29.4),
    at(28, 15, -27),
    at(27, SEABED + 1.7, -19),
    at(28.5, SEABED + 1.7, -13.5),
    at(-13, SEABED + 1.7, -6),
    offWall(SPIRE, -Math.PI / 2, 8),
    offWall(SPIRE, 0, 13),
    ...monster.gems.map((gem) => monster.group.localToWorld(gem)),
  ].map((position) => {
    const mesh = new THREE.Mesh(gemGeometry, gemMaterial);
    mesh.position.copy(position);
    mesh.castShadow = true;
    scene.add(mesh);
    return { mesh, taken: false };
  });

  const water = createWater();
  const fish = createFish();
  const clouds = createClouds();
  const flag = createFlag();
  scene.add(createSeabed(), createSeaweed(), water.mesh, fish.group, clouds, flag);

  return {
    world,
    scene,
    gems,
    flag,
    climbable,
    update(time) {
      water.update(time);
      fish.update(time);
      clouds.position.x = Math.sin(time * 0.02) * 12;
      flag.rotation.y = Math.sin(time * 1.5) * 0.25;
      for (const { mesh } of gems) mesh.rotation.y = time * 2;
    },
  };
}
