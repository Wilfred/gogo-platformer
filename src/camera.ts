import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { SEABED } from "./designs";
import type { Level } from "./level";
import { dampAngle, type Player } from "./player";

const DISTANCE = 8.5;

/** Orbits the player, and drifts round behind them when left alone. */
export class FollowCamera {
  readonly camera = new THREE.PerspectiveCamera(55, 1, 0.1, 260);
  yaw = 0;

  private pitch = 0.35;
  private distance = DISTANCE;
  private sinceLook = Infinity;
  private target = new THREE.Vector3();

  constructor(public level: Level) {}

  reset(position: THREE.Vector3) {
    this.yaw = 0;
    this.pitch = 0.35;
    this.target.copy(position);
    this.target.y += 1.3;
  }

  /** Turns stick or key input into a world-space direction. */
  toWorld({ x, y }: { x: number; y: number }) {
    return new THREE.Vector3(x, 0, -y).applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.yaw);
  }

  update(dt: number, player: Player, position: THREE.Vector3, look: { x: number; y: number }) {
    this.sinceLook = look.x || look.y ? 0 : this.sinceLook + dt;
    this.yaw -= look.x;
    this.pitch = THREE.MathUtils.clamp(this.pitch + look.y, -0.5, 1.3);

    if (this.sinceLook > 1) {
      const behind = player.facing + Math.PI;
      const speed = Math.hypot(player.velocity.x, player.velocity.z);
      if (player.state === "climb") {
        this.yaw = dampAngle(this.yaw, behind, 2.5, dt);
      } else if (speed > 1) {
        // Strongest when running sideways, and nothing when running at the camera.
        this.yaw = dampAngle(this.yaw, this.yaw + Math.sin(behind - this.yaw), 0.9, dt);
      }
    }

    const wanted = position.clone();
    wanted.y += 1.3;
    this.target.x = THREE.MathUtils.damp(this.target.x, wanted.x, 18, dt);
    this.target.y = THREE.MathUtils.damp(this.target.y, wanted.y, 9, dt);
    this.target.z = THREE.MathUtils.damp(this.target.z, wanted.z, 18, dt);

    const out = new THREE.Vector3().setFromSphericalCoords(1, Math.PI / 2 - this.pitch, this.yaw);
    // Only rocks block the view. Trees and arches are small enough to ignore.
    const hit = this.level.world.castRay(
      new RAPIER.Ray(this.target, out),
      DISTANCE + 0.3,
      true,
      undefined,
      undefined,
      undefined,
      undefined,
      (collider) => this.level.climbable.has(collider.handle),
    );
    const clear = hit ? Math.max(hit.timeOfImpact - 0.3, 0.8) : DISTANCE;
    // Move in at once so as not to see through walls, but ease back out.
    this.distance =
      clear < this.distance ? clear : THREE.MathUtils.damp(this.distance, clear, 4, dt);

    this.camera.position.copy(this.target).addScaledVector(out, this.distance);
    this.camera.position.y = Math.max(this.camera.position.y, SEABED + 0.5);
    this.camera.lookAt(this.target);
  }
}
