import * as THREE from "three";

const COUNT = 700;
const SIZE = 36;
const wrap = (value: number, middle: number) =>
  middle + THREE.MathUtils.euclideanModulo(value - middle + SIZE / 2, SIZE) - SIZE / 2;

/** Snowflakes in a box that follows the player around. */
export class Snowfall {
  readonly points: THREE.Points;

  private flakes = Array.from({ length: COUNT }, () => ({
    position: new THREE.Vector3().random().multiplyScalar(SIZE),
    speed: 1.2 + Math.random() * 1.4,
  }));
  private time = 0;

  constructor() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(new Float32Array(COUNT * 3), 3),
    );
    this.points = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({ color: "#ffffff", size: 0.16 }),
    );
    this.points.frustumCulled = false;
  }

  update(dt: number, around: THREE.Vector3) {
    if (!this.points.visible) return;
    this.time += dt;
    const attribute = this.points.geometry.attributes.position;
    this.flakes.forEach(({ position, speed }, i) => {
      position.y = wrap(position.y - speed * dt, around.y + 6);
      position.x = wrap(position.x + Math.sin(this.time + i) * 0.5 * dt, around.x);
      position.z = wrap(position.z + Math.cos(this.time * 0.7 + i) * 0.5 * dt, around.z);
      // Flakes melt at the surface of the sea.
      attribute.setXYZ(i, position.x, position.y > 0 ? position.y : -1000, position.z);
    });
    attribute.needsUpdate = true;
  }
}
