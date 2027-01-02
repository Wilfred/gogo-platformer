import * as THREE from "three";
import { Character } from "./character";
import { flat, shadowed } from "./level";
import { COLORS, HAIRSTYLES, type Hairstyle, loadLook, type Look, type Part, PARTS, saveLook } from "./looks";

const FACE = `<circle cx="20" cy="23" r="10" fill="#f0b48a"/><path fill="#23201e" d="M15 22h3v4h-3zM22 22h3v4h-3z"/>`;
const CAP = `<path d="M9 22a11 11 0 0 1 22 0q-11-7-22 0z"/>`;
/** A picture of each hairstyle, drawn in the chosen colour. */
const HAIR_PICTURES: Record<Hairstyle, { behind?: string; front: string }> = {
  short: { front: CAP },
  spiky: { front: `<path d="M8 22L5 13l6 1 0-9 7 5 4-8 4 8 7-4-1 8 5 0-5 8q-12-7-24 0z"/>` },
  curly: {
    front: [[9, 20], [10, 12], [17, 8], [25, 8], [31, 13], [31, 20]]
      .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6"/>`)
      .join(""),
  },
  long: { behind: `<path d="M8 20h24v18H8z"/>`, front: CAP },
  bunches: { behind: `<circle cx="5" cy="24" r="5"/><circle cx="35" cy="24" r="5"/>`, front: CAP },
  mohawk: { front: `<path d="M16 15L14 2l12 0-2 13z"/>` },
};
/** What each row of colours is for. */
const PART_PICTURES: Record<Part, string> = {
  hair: `<circle cx="20" cy="23" r="10" fill="#f0b48a"/>${CAP}`,
  top: `<path d="M13 7L3 14l4 8 5-3v15h16V19l5 3 4-8-10-7q-7 6-14 0z"/>`,
  trousers: `<path d="M10 5h20l3 31h-9l-4-19-4 19H7z"/>`,
  shoes: `<path d="M6 12h11v9l15 5q4 2 4 7H6z"/>`,
};
const svg = (inside: string) => `<svg viewBox="0 0 40 40" aria-hidden="true">${inside}</svg>`;

/** Choosing hair and clothes, with the person trying them on. */
export class DressUp {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
  onChange = (_look: Look) => {};
  onClose = () => {};

  private readonly dialog = document.getElementById("dress") as HTMLDialogElement;
  private readonly person = new Character();
  private readonly look = loadLook();
  private readonly velocity = new THREE.Vector3();
  private time = 0;
  private hop = 0;

  constructor() {
    this.scene.background = new THREE.Color("#a8e0f2");
    this.scene.add(new THREE.HemisphereLight("#ffffff", "#c9b18a", 2.2));
    const sun = new THREE.DirectionalLight("#fff1d0", 2);
    sun.position.set(2, 4, 5);
    const stand = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1, 0.3, 12), flat("#7cc45a")));
    stand.position.y = -0.15;
    this.scene.add(sun, stand, this.person.root);
    this.person.wear(this.look);

    const rows = document.getElementById("wardrobe")!;
    rows.append(
      this.row("style", "Hairstyle", HAIRSTYLES, (style) => {
        const { behind = "", front } = HAIR_PICTURES[style];
        return svg(`<g fill="currentColor">${behind}</g>${FACE}<g fill="currentColor">${front}</g>`);
      }),
      ...PARTS.map((part) => this.row(part, part, COLORS[part], () => "", PART_PICTURES[part])),
    );
    this.show();
    this.dialog.addEventListener("close", () => {
      document.body.classList.remove("dressing");
      (document.activeElement as HTMLElement | null)?.blur();
      this.onClose();
    });
  }

  /** A row of things to pick from. The arrow keys move along it. */
  private row<K extends keyof Look>(
    key: K,
    name: string,
    choices: readonly Look[K][],
    picture: (choice: Look[K]) => string,
    heading?: string,
  ) {
    const row = document.createElement("div");
    row.className = `row ${key}`;
    row.setAttribute("role", "radiogroup");
    row.setAttribute("aria-label", name);
    if (heading) row.innerHTML = `<span class="heading">${svg(`<g fill="currentColor">${heading}</g>`)}</span>`;
    for (const choice of choices) {
      const label = document.createElement("label");
      const input = document.createElement("input");
      input.type = "radio";
      input.name = key;
      input.checked = this.look[key] === choice;
      input.setAttribute("aria-label", choice);
      input.addEventListener("change", () => {
        this.look[key] = choice;
        this.hop = 0.5;
        this.show();
        saveLook(this.look);
        this.onChange(this.look);
      });
      const swatch = document.createElement("span");
      swatch.innerHTML = picture(choice);
      if (key !== "style") swatch.style.background = choice;
      label.append(input, swatch);
      row.append(label);
    }
    return row;
  }

  private show() {
    this.person.wear(this.look);
    for (const key of PARTS) this.dialog.style.setProperty(`--${key}`, this.look[key]);
  }

  get open() {
    return this.dialog.open;
  }

  start() {
    document.body.classList.add("dressing");
    this.time = 0;
    this.dialog.showModal();
    document.getElementById("dressed")!.focus();
  }

  close() {
    this.dialog.close();
  }

  /** Turns from side to side, so that the back can be seen too, and hops when changed. */
  update(dt: number) {
    this.time += dt;
    this.hop = Math.max(0, this.hop - dt);
    const up = Math.sin((this.hop / 0.5) * Math.PI);
    this.person.root.position.y = up * 0.35;
    this.velocity.set(0, this.hop > 0.25 ? 1 : -1, 0);
    // Mostly facing the front, with a full turn now and then.
    const spin = THREE.MathUtils.smoothstep(this.time % 8, 5, 7.5) * Math.PI * 2;
    this.person.update(dt, this.hop ? "air" : "ground", this.velocity, spin + Math.sin(this.time * 1.2) * 0.3);

    // Keeps the person in the middle of the space beside or above the choices.
    const panel = this.dialog.getBoundingClientRect();
    const wide = innerWidth > innerHeight;
    const width = wide ? panel.left : innerWidth;
    const height = wide ? innerHeight : panel.top;
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.setViewOffset(
      innerWidth,
      innerHeight,
      (innerWidth - width) / 2,
      (innerHeight - height) / 2,
      innerWidth,
      innerHeight,
    );
    const fit = 3 / Math.tan(THREE.MathUtils.degToRad(16)) / 2;
    const distance = fit * Math.max(innerHeight / height, (innerHeight / width) * 0.7);
    this.camera.position.set(0, 1.3, distance);
    this.camera.lookAt(0, 1, 0);
  }
}
