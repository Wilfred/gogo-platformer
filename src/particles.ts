import * as THREE from "three";

const COUNT = 120;
const LIFETIME = 0.7;

/** A fixed pool of small shards, used for splashes and collected gems. */
export class Particles {
  readonly mesh = new THREE.InstancedMesh(
    new THREE.TetrahedronGeometry(0.13),
    new THREE.MeshLambertMaterial({ flatShading: true }),
    COUNT,
  );

  private shards = Array.from({ length: COUNT }, () => ({
    position: new THREE.Vector3(),
    velocity: new THREE.Vector3(),
    life: 0,
  }));
  private next = 0;
  private dummy = new THREE.Object3D();

  constructor() {
    this.mesh.frustumCulled = false;
    this.update(0);
  }

  burst(at: THREE.Vector3, color: THREE.ColorRepresentation, count: number, speed: number) {
    const tint = new THREE.Color(color);
    for (let i = 0; i < count; i++) {
      const shard = this.shards[this.next];
      shard.position.copy(at);
      shard.velocity.randomDirection().multiplyScalar(speed * (0.5 + Math.random() * 0.5));
      shard.velocity.y = Math.abs(shard.velocity.y) * 1.4;
      shard.life = LIFETIME;
      this.mesh.setColorAt(this.next, tint);
      this.next = (this.next + 1) % COUNT;
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt: number) {
    this.shards.forEach((shard, i) => {
      shard.life = Math.max(0, shard.life - dt);
      shard.velocity.y -= 12 * dt;
      shard.position.addScaledVector(shard.velocity, dt);
      this.dummy.position.copy(shard.position);
      this.dummy.rotation.set(shard.life * 9, i, 0);
      this.dummy.scale.setScalar(shard.life / LIFETIME);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
