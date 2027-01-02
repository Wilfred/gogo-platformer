import * as THREE from "three";

/** Glows, so it isn't shaded by the sun. */
export const lavaMaterial = (opacity: number) =>
  new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

/** Gives each triangle one colour. The geometry must not be indexed. */
export function paint(
  geometry: THREE.BufferGeometry,
  color: (x: number, z: number) => THREE.Color,
) {
  const { position } = geometry.attributes;
  const colors: number[] = [];
  for (let i = 0; i < position.count; i += 3) {
    const x = (position.getX(i) + position.getX(i + 1) + position.getX(i + 2)) / 3;
    const z = (position.getZ(i) + position.getZ(i + 1) + position.getZ(i + 2)) / 3;
    const { r, g, b } = color(x, z);
    for (let corner = 0; corner < 3; corner++) colors.push(r, g, b);
  }
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
}

/** A round pool of lava, with bright arms that swirl round. */
export class LavaPool {
  readonly group = new THREE.Group();
  readonly light: THREE.PointLight;
  private readonly mesh: THREE.Mesh;

  constructor(
    private radius: number,
    lava: string,
    swirl: string,
  ) {
    const geometry = new THREE.RingGeometry(0.01, radius, 32, 8)
      .rotateX(-Math.PI / 2)
      .toNonIndexed();
    const dark = new THREE.Color(lava);
    const bright = dark.clone().lerp(new THREE.Color(swirl), 0.6);
    paint(geometry, (x, z) =>
      Math.sin(Math.atan2(z, x) * 3 + Math.hypot(x, z) * 1.1) > 0.5 ? bright : dark,
    );
    this.mesh = new THREE.Mesh(geometry, lavaMaterial(0.8));
    this.light = new THREE.PointLight(swirl, 60, 14);
    this.light.position.y = 1.2;
    this.group.add(this.mesh, this.light);
  }

  /** `force` goes from 0 when it is calm to 1 for a whirlpool. */
  update(dt: number, time: number, force: number) {
    this.mesh.rotation.y += (0.15 + force * 3) * dt;
    const { position } = this.mesh.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      const [x, z] = [position.getX(i), position.getZ(i)];
      const r = Math.hypot(x, z) / this.radius;
      const ripple = Math.sin(x * 2 + time * 3) * Math.cos(z * 2 + time * 2.3);
      position.setY(i, ripple * (0.04 + force * 0.12) - force * 1.1 * (1 - r) ** 2);
    }
    position.needsUpdate = true;
  }

  /** Somewhere on the surface, for a bubble to pop. */
  spot() {
    const angle = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * (this.radius - 1);
    return new THREE.Vector3(Math.cos(angle) * r, this.group.position.y, Math.sin(angle) * r);
  }
}
