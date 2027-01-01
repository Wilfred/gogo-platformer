import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { Baddies } from "./baddies";
import { FollowCamera } from "./camera";
import { Character } from "./character";
import { Input } from "./input";
import { BADDIES, createLevel } from "./level";
import { Particles } from "./particles";
import { Player, type State } from "./player";
import { Sound } from "./sound";

const STEP = 1 / 60;
const SKY = { color: new THREE.Color("#a8e0f2"), near: 60, far: 170 };
const DEEP = { color: new THREE.Color("#1c7ea3"), near: 2, far: 42 };

const $ = (id: string) => document.getElementById(id)!;

await RAPIER.init();

const canvas = $("game") as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.shadowMap.enabled = true;

const scene = new THREE.Scene();
const fog = new THREE.Fog(SKY.color.clone(), SKY.near, SKY.far);
scene.fog = fog;
scene.background = fog.color;
scene.add(new THREE.HemisphereLight("#e8f8ff", "#a88f6a", 1.9));

const sun = new THREE.DirectionalLight("#fff1d0", 2.4);
const SUN_OFFSET = new THREE.Vector3(9, 30, 12);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.04;
Object.assign(sun.shadow.camera, { left: -28, right: 28, top: 28, bottom: -28, far: 80 });
scene.add(sun, sun.target);

const level = createLevel();
const player = new Player(level);
const character = new Character();
const particles = new Particles();
const follow = new FollowCamera(level);
const input = new Input(canvas);
const baddies = new Baddies(BADDIES);
const sound = new Sound();
player.onJump = () => sound.play("jump");
scene.add(level.scene, character.root, particles.mesh, baddies.group);

let clock = 0;
let collected = 0;
let won = false;
let messageUntil = 0;

const touch = document.body.classList.contains("touch");
const WALK_HINT = touch
  ? "Push into a wall to climb it"
  : "WASD to move, Space to jump, mouse to look. Push into a wall to climb it";
const CLIMB_HINT = touch
  ? "Jump to leap off the wall, Down to let go"
  : "W and S to climb, Space to leap off, Shift to let go";
const SWIM_HINT = touch
  ? "Down to dive, hold Jump to rise"
  : "Shift to dive, hold Space to rise. Swim into a wall to climb out";
const HINTS: Record<State, string> = {
  ground: WALK_HINT,
  air: WALK_HINT,
  climb: CLIMB_HINT,
  mantle: CLIMB_HINT,
  swim: SWIM_HINT,
};

function say(text: string) {
  $("message").textContent = text;
  messageUntil = clock + 4;
}

function restart() {
  player.reset();
  baddies.reset();
  follow.reset(player.position);
  for (const gem of level.gems) {
    gem.taken = false;
    gem.mesh.visible = true;
  }
  clock = 0;
  collected = 0;
  won = false;
  $("win").hidden = true;
  say(`Find all ${level.gems.length} gems, then climb to the red flag`);
}

function collectGems() {
  const middle = player.position.clone();
  middle.y += 0.8;
  for (const gem of level.gems) {
    if (gem.taken || gem.mesh.position.distanceTo(middle) > 1.25) continue;
    gem.taken = true;
    gem.mesh.visible = false;
    collected++;
    particles.burst(gem.mesh.position, "#ffb52e", 14, 5);
    sound.play("gem");
    if (collected === level.gems.length) say("All gems found! Climb to the red flag");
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
  const seconds = Math.floor(clock);
  $("win-time").textContent =
    `All ${collected} gems in ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  $("win").hidden = false;
  document.exitPointerLock?.();
  $("again").focus();
}

function step() {
  const before = player.state;
  const jump = input.takeJump();
  if (!won) clock += STEP;
  player.update(STEP, {
    move: won ? new THREE.Vector3() : follow.toWorld(input.move),
    jump: jump && !won,
    jumpHeld: input.jumpHeld,
    dive: input.diveHeld && !won,
  });
  const enteredWater = player.state === "swim" && before === "air";
  const leapt = before === "swim" && player.state === "air";
  if (enteredWater || leapt) {
    particles.burst(player.position.clone().setY(0.1), "#dff6ff", enteredWater ? 24 : 12, 5);
  }
  if (enteredWater) sound.play("splash");
  sound.setUnderwater(player.state === "swim");
  if (!won) {
    baddies.update(STEP, player, (kind) => {
      sound.play(kind);
      const head = player.position.clone();
      head.y += kind === "bump" ? 1.6 : 0.2;
      particles.burst(head, kind === "bump" ? "#ffe066" : "#ffffff", 10, 3.5);
    });
    collectGems();
    checkFlag();
  }
}

/** The character is drawn between the last two physics steps. */
const previous = player.position.clone();
const drawn = new THREE.Vector3();
let behind = 0;

function advance(dt: number) {
  behind += dt;
  while (behind >= STEP) {
    previous.copy(player.position);
    step();
    behind -= STEP;
  }
  drawn.lerpVectors(previous, player.position, behind / STEP);
  character.root.position.copy(drawn);
  character.update(dt, player.state, player.velocity, player.facing);
  particles.update(dt);
  follow.update(dt, player, drawn, input.takeLook());
}

function setText(id: string, text: string) {
  const element = $(id);
  if (element.textContent !== text) element.textContent = text;
}

function render(now: number) {
  level.update(now / 1000);

  const look = follow.camera.position.y < 0 ? DEEP : SKY;
  fog.color.copy(look.color);
  fog.near = look.near;
  fog.far = look.far;

  sun.target.position.copy(drawn);
  sun.position.copy(drawn).add(SUN_OFFSET);

  setText("gem-count", `${collected} / ${level.gems.length}`);
  setText("hint", HINTS[player.state]);
  $("message").classList.toggle("show", clock < messageUntil && !won);

  renderer.render(scene, follow.camera);
}

function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight, false);
  follow.camera.aspect = innerWidth / innerHeight;
  follow.camera.updateProjectionMatrix();
}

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
input.onRestart = restart;
$("again").addEventListener("click", restart);
resize();
restart();

let last = performance.now();
renderer.setAnimationLoop((now: number) => {
  // Long gaps, such as a hidden tab, are skipped rather than caught up on.
  advance(THREE.MathUtils.clamp((now - last) / 1000, 0, 0.1));
  last = now;
  render(now);
});

if (import.meta.env.DEV) {
  Object.assign(window, { game: { baddies, sound, player, follow, level, renderer, advance, render } });
}
