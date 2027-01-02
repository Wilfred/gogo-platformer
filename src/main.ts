import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { Baddies } from "./baddies";
import { FollowCamera } from "./camera";
import { Character } from "./character";
import { DressUp } from "./dressup";
import { Input } from "./input";
import { DESIGNS } from "./designs";
import { createLevel } from "./level";
import { loadLook } from "./looks";
import { Particles } from "./particles";
import { Player, type State } from "./player";
import { Snowfall } from "./snowfall";
import { Sound } from "./sound";

const STEP = 1 / 60;
const SKY = { near: 60, far: 170 };
const DEEP = { near: 2, far: 42 };
/** How long to celebrate at the flag before the next level, in seconds. */
const CELEBRATE = 3;
const FADE = 0.6;

const $ = (id: string) => document.getElementById(id)!;

await RAPIER.init();

const canvas = $("game") as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.shadowMap.enabled = true;

const scene = new THREE.Scene();
const fog = new THREE.Fog("#ffffff", SKY.near, SKY.far);
scene.fog = fog;
scene.background = fog.color;
scene.add(new THREE.HemisphereLight("#e8f8ff", "#a88f6a", 1.9));

const sun = new THREE.DirectionalLight("#fff1d0", 2.4);
const SUN_OFFSET = new THREE.Vector3(15, 50, 20);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.04;
Object.assign(sun.shadow.camera, { left: -28, right: 28, top: 28, bottom: -28, far: 120 });
scene.add(sun, sun.target);

const character = new Character();
character.wear(loadLook());
const dressUp = new DressUp();
const particles = new Particles();
const snowfall = new Snowfall();
const input = new Input(canvas);
const sound = new Sound();
scene.add(character.root, particles.mesh, snowfall.points);

let current = Math.max(0, DESIGNS.findIndex(({ name }) => `#${name}` === location.hash));
let level = createLevel(DESIGNS[current]);
let player = new Player(level);
let baddies = new Baddies(level);
const follow = new FollowCamera(level);

/** The character is drawn between the last two physics steps. */
const previous = new THREE.Vector3();
const drawn = new THREE.Vector3();
let behind = 0;

let clock = 0;
let collected = 0;
let won = false;
let celebrated = 0;
let messageUntil = 0;

function hints(walk: string, climb: string, swim: string): Record<State, string> {
  return { ground: walk, air: walk, climb, mantle: climb, swim };
}
const TOUCH_HINTS = hints(
  "Push into a wall to climb it",
  "Jump to leap off the wall, Down to let go",
  "Down to dive, hold Jump to rise",
);
const KEY_HINTS = hints(
  "WASD to move, Space to jump, mouse to look. Push into a wall to climb it",
  "W and S to climb, Space to leap off, Shift to let go",
  "Shift to dive, hold Space to rise. Swim into a wall to climb out",
);

function say(text: string) {
  $("message").textContent = text;
  messageUntil = clock + 4;
}

/** Swaps in a level, and starts it from the beginning. */
function load(index: number) {
  scene.remove(level.scene, baddies.group);
  for (const group of [level.scene, baddies.group]) {
    group.traverse((object) => {
      if (object instanceof THREE.Mesh) object.geometry.dispose();
    });
  }
  level.world.free();
  current = index;
  level = createLevel(DESIGNS[current]);
  player = new Player(level);
  baddies = new Baddies(level);
  history.replaceState(null, "", `#${level.design.name}`);
  enter();
}

function enter() {
  player.onJump = () => sound.play("jump");
  follow.level = level;
  snowfall.points.visible = level.design.snowfall;
  sound.setSong(level.design.song);
  scene.add(level.scene, baddies.group);
  follow.reset(player.position);
  previous.copy(player.position);
  clock = 0;
  collected = 0;
  won = false;
  celebrated = 0;
  $("fade").classList.remove("show");
  $("win").hidden = true;
  resume();
  say(`Find all ${level.gems.length} gems, then climb to the red flag`);
}

const inLava = (position: THREE.Vector3) =>
  level.design.lavaSea !== undefined || level.pool?.surfaceAt(position) != null;

function collectGems() {
  const middle = player.position.clone();
  middle.y += 0.8;
  for (const gem of level.gems) {
    if (!gem.ready || gem.mesh.position.distanceTo(middle) > 1.25) continue;
    gem.take();
    collected++;
    particles.burst(gem.mesh.position, "#ffb52e", 14, 5);
    sound.play("gem");
    if (collected < level.gems.length) continue;
    level.toilet?.die();
    say("All gems found! Climb to the red flag");
  }
}

function checkFlag() {
  if (player.state !== "ground" || player.position.distanceTo(level.flag.position) > 1.8) return;
  const missing = level.gems.length - collected;
  if (missing > 0) {
    if (clock > messageUntil) say(`${missing} ${missing === 1 ? "gem" : "gems"} still to find`);
    return;
  }
  won = true;
  sound.play("win");
  if (current === DESIGNS.length - 1) showWin();
}

/** Throws confetti, and then moves on to the next level. */
function celebrate() {
  const before = celebrated;
  celebrated += STEP;
  if (Math.floor(before / 0.35) !== Math.floor(celebrated / 0.35)) {
    const above = player.position.clone();
    above.y += 2.2;
    particles.burst(above, new THREE.Color().setHSL(Math.random(), 0.9, 0.6), 16, 6);
  }
  if (current === DESIGNS.length - 1) return;
  if (celebrated > CELEBRATE - FADE) $("fade").classList.add("show");
  if (celebrated > CELEBRATE) load(current + 1);
}

function showWin() {
  const seconds = Math.floor(clock);
  $("win-time").textContent =
    `All ${collected} gems in ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  $("win").hidden = false;
  document.exitPointerLock?.();
  $("again").focus();
}

function step() {
  const before = player.state;
  const falling = player.velocity.y;
  const jump = input.takeJump();
  if (!won) clock += STEP;
  player.update(STEP, {
    move: won ? new THREE.Vector3() : follow.toWorld(input.move),
    jump: jump && !won,
    jumpHeld: input.jumpHeld,
    dive: input.diveHeld && !won,
  });
  level.step(STEP);
  // Stepping up onto its head is fine; only a proper jump squashes the statue.
  if (player.state === "ground" && falling < -3 && level.bonkStatue(player.position)) {
    player.bounce();
    sound.play("squash");
    particles.burst(player.position, "#ffffff", 40, 7);
  }
  const noise = level.pool?.step(STEP, player);
  if (noise) sound.play(noise);
  if (noise === "thud") particles.burst(level.toilet!.group.position, "#fff6df", 40, 11);
  // Steps back to see it fall.
  if (noise === "groan" && level.toilet!.threw) follow.cut(0, -0.1);
  if (noise === "pop") {
    for (const color of ["#ffffff", "#f08cb4", "#ffcf3f"]) {
      particles.burst(level.toilet!.middle, color, 30, 13);
    }
  }
  const bubble = level.pool?.bubble();
  if (bubble) particles.burst(bubble, Math.random() < 0.5 ? "#ff5a1f" : "#ffc23d", 6, 5);
  const enteredWater = player.state === "swim" && before === "air";
  const leapt = before === "swim" && player.state === "air";
  if (enteredWater || leapt) {
    const surface = player.position.clone().setY(level.waterAt(player.position) + 0.1);
    particles.burst(surface, inLava(player.position) ? "#ff7a1f" : "#dff6ff", enteredWater ? 24 : 12, 5);
  }
  if (enteredWater) {
    sound.play("splash");
    if (inLava(player.position)) sound.play("sizzle");
  }
  sound.setUnderwater(player.state === "swim");
  if (!won) {
    baddies.update(STEP, player, (kind, at) => {
      if (kind === "vanish") {
        particles.burst(at, "#ffffff", 18, 4);
        return;
      }
      if (kind === "shrink") {
        sound.play("bump");
        return;
      }
      sound.play(kind);
      const head = player.position.clone();
      head.y += kind === "bump" ? 1.6 : 0.2;
      particles.burst(head, kind === "bump" ? "#ffe066" : "#ffffff", 10, 3.5);
    });
    collectGems();
    checkFlag();
  } else {
    celebrate();
  }
}

function advance(dt: number) {
  behind += dt;
  while (behind >= STEP) {
    previous.copy(player.position);
    step();
    behind -= STEP;
  }
  drawn.lerpVectors(previous, player.position, behind / STEP);
  level.toilet?.draw(behind / STEP);
  character.root.position.copy(drawn);
  character.update(dt, player.state, player.velocity, player.facing);
  particles.update(dt);
  snowfall.update(dt, drawn);
  follow.update(dt, player, drawn, input.takeLook());
}

function setText(id: string, text: string) {
  const element = $(id);
  if (element.textContent !== text) element.textContent = text;
}

function render(now: number) {
  level.draw(now / 1000, follow.camera.position);

  const under = follow.camera.position.y < level.waterAt(follow.camera.position);
  const look = under ? DEEP : SKY;
  const { deep, sky, toilet } = level.design;
  fog.color.set(!under ? sky : toilet && inLava(follow.camera.position) ? toilet.deep : deep);
  fog.near = look.near;
  fog.far = look.far;

  sun.target.position.copy(drawn);
  sun.position.copy(drawn).add(SUN_OFFSET);

  setText("gem-count", `${collected} / ${level.gems.length}`);
  setText("hint", (input.touch ? TOUCH_HINTS : KEY_HINTS)[player.state]);
  $("message").classList.toggle("show", clock < messageUntil && !won);

  renderer.render(scene, follow.camera);
}

function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight, false);
  follow.camera.aspect = innerWidth / innerHeight;
  follow.camera.updateProjectionMatrix();
}

const menu = $("menu") as HTMLDialogElement;
let pausedAt = 0;

function pause() {
  if (menu.open) return;
  pausedAt = performance.now();
  input.clear();
  sound.setPaused(true);
  levelButtons.forEach((button, i) => {
    button.setAttribute("aria-current", String(i === current));
  });
  menu.showModal();
  levelButtons[current].focus();
  document.exitPointerLock?.();
}

function resume() {
  if (!menu.open) return;
  menu.close();
  // Closing gives the focus back to the pause button, which would take the keys.
  (document.activeElement as HTMLElement | null)?.blur();
  input.clear();
  sound.setPaused(false);
}

/** Opens the wardrobe, which pauses the game. */
function dress() {
  menu.close();
  input.clear();
  document.exitPointerLock?.();
  dressUp.start();
}

function togglePause() {
  if (dressUp.open) {
    dressUp.close();
    return;
  }
  if (!menu.open) pause();
  // Some browsers report one press of Escape twice: once for letting go of the
  // mouse, which pauses, and once as a key.
  else if (performance.now() - pausedAt > 250) resume();
}

const levelButtons = [...document.querySelectorAll<HTMLButtonElement>("#levels button")];
levelButtons.forEach((button, i) => {
  // Choosing the level being played just carries on with it.
  button.addEventListener("click", () => (i === current ? resume() : load(i)));
});
dressUp.onChange = (look) => {
  character.wear(look);
  sound.play("jump");
};
dressUp.onClose = () => {
  input.clear();
  sound.setPaused(false);
};
$("clothes").addEventListener("click", dress);
$("dressed").addEventListener("click", () => dressUp.close());
$("resume").addEventListener("click", resume);
$("restart").addEventListener("click", () => load(current));
$("pause").addEventListener("click", pause);
menu.addEventListener("cancel", (e) => {
  e.preventDefault();
  togglePause();
});
menu.addEventListener("keydown", (e) => {
  const turn = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
  if (!turn) return;
  e.preventDefault();
  const buttons = [...menu.querySelectorAll("button")];
  const from = buttons.indexOf(document.activeElement as HTMLButtonElement);
  buttons[(from + turn + buttons.length) % buttons.length].focus();
});
// Escape lets go of a captured mouse without sending a key press.
document.addEventListener("pointerlockchange", () => {
  if (!document.pointerLockElement && !won && !dressUp.open) pause();
});

// Waits for the player when they switch to another app.
document.addEventListener("visibilitychange", () => {
  if (document.hidden && !won && !dressUp.open) pause();
});

function toggleSound() {
  sound.toggleMute();
  showSound();
}

function showSound() {
  $("sound").setAttribute("aria-pressed", String(!sound.muted));
}

addEventListener("resize", resize);
input.onMute = toggleSound;
$("sound").addEventListener("click", () => {
  toggleSound();
  // Give the keys back to the game.
  $("sound").blur();
});
showSound();
input.onRestart = () => load(current);
input.onPause = togglePause;
$("again").addEventListener("click", () => load(0));
resize();
enter();
dress();

let last = performance.now();
renderer.setAnimationLoop((now: number) => {
  // Long gaps, such as a hidden tab, are skipped rather than caught up on.
  const dt = THREE.MathUtils.clamp((now - last) / 1000, 0, 0.1);
  last = now;
  if (dressUp.open) {
    dressUp.update(dt);
    renderer.render(dressUp.scene, dressUp.camera);
    return;
  }
  if (!menu.open) advance(dt);
  render(now);
});

if (import.meta.env.DEV) {
  const game = {
    get baddies() {
      return baddies;
    },
    get player() {
      return player;
    },
    get level() {
      return level;
    },
    sound,
    follow,
    dressUp,
    load,
    renderer,
    advance,
    render,
  };
  Object.assign(window, { game });
}
