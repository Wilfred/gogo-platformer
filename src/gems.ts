import * as THREE from "three";

const COLOR = "#ffb52e";
const DROP_TIME = 1;

/** A four-pointed twinkle, drawn once and shared by every gem. */
const twinkle = (() => {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const draw = canvas.getContext("2d")!;
  draw.translate(32, 32);
  const glow = draw.createRadialGradient(0, 0, 0, 0, 0, 32);
  glow.addColorStop(0, "#ffffff");
  glow.addColorStop(0.3, "#fff3c4");
  glow.addColorStop(1, "#ffdf8000");
  draw.fillStyle = glow;
  draw.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 ? 5 : 32;
    draw.lineTo(Math.cos((i * Math.PI) / 4) * r, Math.sin((i * Math.PI) / 4) * r);
  }
  draw.fill();
  return new THREE.CanvasTexture(canvas);
})();

const shell = new THREE.OctahedronGeometry(0.42).scale(0.8, 1.2, 0.8);
const crystal = (side: THREE.Side, opacity: number) =>
  new THREE.MeshPhongMaterial({
    color: COLOR,
    emissive: "#b86400",
    specular: "#ffffff",
    shininess: 60,
    flatShading: true,
    transparent: true,
    opacity,
    side,
  });
// The far faces are drawn first, so they show through the near ones.
const backMaterial = crystal(THREE.BackSide, 0.55);
const frontMaterial = crystal(THREE.FrontSide, 0.5);
const coreMaterial = new THREE.MeshBasicMaterial({ color: "#fff0b8", transparent: true, opacity: 0.8 });

/** Where the twinkles sit around a gem. */
const TWINKLES = [
  [0.3, 0.3, 0.15],
  [-0.32, -0.05, 0.2],
  [0.1, -0.35, -0.3],
  [-0.15, 0.5, -0.1],
];

export class Gem {
  readonly mesh = new THREE.Group();
  taken = false;
  /** Carried gems belong to a monster until it drops them. */
  carried = false;

  private twinkles: THREE.Sprite[];
  private drop: { from: THREE.Vector3; to: THREE.Vector3; time: number } | null = null;
  private phase = Math.random() * 9;

  constructor(position: THREE.Vector3) {
    this.mesh.position.copy(position);
    const core = new THREE.Mesh(shell, coreMaterial);
    core.scale.setScalar(0.35);
    const back = new THREE.Mesh(shell, backMaterial);
    const front = new THREE.Mesh(shell, frontMaterial);
    front.castShadow = true;
    this.twinkles = TWINKLES.map(([x, y, z]) => {
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: twinkle, transparent: true, depthWrite: false }),
      );
      sprite.position.set(x, y, z);
      return sprite;
    });
    this.mesh.add(back, core, front, ...this.twinkles);
  }

  get ready() {
    return !this.taken && !this.carried && !this.drop;
  }

  take() {
    this.taken = true;
    this.mesh.visible = false;
  }

  /** Falls in an arc, and can then be collected. */
  dropTo(to: THREE.Vector3) {
    if (this.taken) return;
    this.carried = false;
    this.drop = { from: this.mesh.position.clone(), to, time: 0 };
  }

  step(dt: number) {
    if (!this.drop) return;
    const { from, to } = this.drop;
    this.drop.time += dt;
    const t = Math.min(this.drop.time / DROP_TIME, 1);
    this.mesh.position.lerpVectors(from, to, t);
    this.mesh.position.y = THREE.MathUtils.lerp(from.y, to.y, t * t) + Math.sin(t * Math.PI) * 2;
    if (t === 1) this.drop = null;
  }

  draw(time: number, cameraY: number) {
    this.mesh.rotation.y = time * 1.6 + this.phase;
    // See-through things don't hide each other, so gems on the far side of the
    // water's surface are drawn before the water, and the others after it.
    const order = this.mesh.position.y > 0 === cameraY > 0 ? 1 : -2;
    this.mesh.children.forEach((child, i) => {
      child.renderOrder = order + i * 0.1;
    });
    this.twinkles.forEach((sprite, i) => {
      const blink = Math.max(0, Math.sin(time * 2.6 + this.phase + i * 1.7)) ** 3;
      sprite.scale.setScalar(0.05 + blink * 0.6);
      sprite.material.rotation = time * 0.6 + i;
    });
  }
}
