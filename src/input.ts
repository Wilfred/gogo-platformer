import nipplejs from "nipplejs";

const KEYS: Record<string, string> = {
  KeyW: "up",
  ArrowUp: "up",
  KeyS: "down",
  ArrowDown: "down",
  KeyA: "left",
  ArrowLeft: "left",
  KeyD: "right",
  ArrowRight: "right",
  Space: "jump",
  ShiftLeft: "dive",
  ShiftRight: "dive",
  KeyC: "dive",
};

/** Keyboard, mouse and touch input, merged into one set of game actions. */
export class Input {
  onRestart = () => {};
  onMute = () => {};
  onPause = () => {};

  /** Whether the player is using the screen rather than a keyboard. */
  touch = matchMedia("(pointer: coarse)").matches;

  private held = new Set<string>();
  private jumpQueued = false;
  private stick = { x: 0, y: 0 };
  private look = { x: 0, y: 0 };

  constructor(canvas: HTMLCanvasElement) {
    addEventListener("keydown", (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const inDialog = e.target instanceof Element && e.target.closest("dialog") !== null;
      if (e.code === "KeyR" && !e.repeat && !inDialog) this.onRestart();
      if (e.code === "KeyM" && !e.repeat) this.onMute();
      if (e.code === "Escape") {
        // Otherwise the browser would close the menu as soon as it opened.
        e.preventDefault();
        if (!e.repeat) this.onPause();
      }
      const action = KEYS[e.code];
      // Leave the keys alone when they are for a button or a choice.
      if (!action || inDialog || e.target instanceof HTMLButtonElement) return;
      e.preventDefault();
      if (e.repeat) return;
      this.setTouch(false);
      this.press(action);
    });
    addEventListener("keyup", (e) => {
      const action = KEYS[e.code];
      if (action) this.held.delete(action);
    });
    addEventListener("blur", () => this.held.clear());

    this.bindLook(canvas);
    this.bindTouch();
  }

  /** Movement with x to the right and y forwards, at most 1 long. */
  get move() {
    const axis = (pos: string, neg: string) =>
      Number(this.held.has(pos)) - Number(this.held.has(neg));
    const x = axis("right", "left") + this.stick.x;
    const y = axis("up", "down") + this.stick.y;
    const scale = 1 / Math.max(1, Math.hypot(x, y));
    return { x: x * scale, y: y * scale };
  }

  /** Forgets anything that is held down. */
  clear() {
    this.held.clear();
    this.stick = { x: 0, y: 0 };
    this.jumpQueued = false;
  }

  get jumpHeld() {
    return this.held.has("jump");
  }

  get diveHeld() {
    return this.held.has("dive");
  }

  takeJump() {
    const queued = this.jumpQueued;
    this.jumpQueued = false;
    return queued;
  }

  takeLook() {
    const look = this.look;
    this.look = { x: 0, y: 0 };
    return look;
  }

  private press(action: string) {
    this.held.add(action);
    if (action === "jump") this.jumpQueued = true;
  }

  private bindLook(canvas: HTMLCanvasElement) {
    let dragging: number | null = null;
    let last = { x: 0, y: 0 };
    canvas.addEventListener("pointerdown", (e) => {
      dragging = e.pointerId;
      last = { x: e.clientX, y: e.clientY };
      canvas.setPointerCapture(e.pointerId);
      if (e.pointerType === "mouse") {
        // Dragging still works where pointer lock is refused, or missing as on an iPad.
        Promise.resolve(canvas.requestPointerLock?.()).catch(() => {});
      }
    });
    const release = (e: PointerEvent) => {
      if (e.pointerId === dragging) dragging = null;
    };
    canvas.addEventListener("pointerup", release);
    canvas.addEventListener("pointercancel", release);
    canvas.addEventListener("pointermove", (e) => {
      const locked = document.pointerLockElement === canvas;
      if (!locked && e.pointerId !== dragging) return;
      const speed = e.pointerType === "mouse" ? 0.003 : 0.007;
      // Safari doesn't fill in the movement for fingers.
      this.look.x += (locked ? e.movementX : e.clientX - last.x) * speed;
      this.look.y += (locked ? e.movementY : e.clientY - last.y) * speed;
      last = { x: e.clientX, y: e.clientY };
    });
  }

  /** Shows or hides the on-screen controls. */
  private setTouch(touch: boolean) {
    if (touch === this.touch) return;
    this.touch = touch;
    this.clear();
    document.body.classList.toggle("touch", touch);
  }

  private bindTouch() {
    document.body.classList.toggle("touch", this.touch);
    // An iPad can have a keyboard too, so follow whichever is being used.
    addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse") this.setTouch(true);
    }, true);
    // Stops Safari zooming, and magnifying when a button is tapped twice.
    addEventListener("gesturestart", (e) => e.preventDefault());
    const controls = document.getElementById("touch")!;
    for (const element of [controls, document.getElementById("game")!]) {
      element.addEventListener("touchstart", (e) => e.preventDefault(), { passive: false });
    }

    const stick = nipplejs.create({
      zone: document.getElementById("stick")!,
      mode: "static",
      position: { left: "50%", top: "50%" },
      // The same test as for the button sizes in style.css.
      size: matchMedia("(min-width: 600px) and (min-height: 600px)").matches ? 160 : 110,
      color: { front: "#fffdf5", back: "#17313f55" },
    });
    // It may have moved since it was last touched, if the screen was turned.
    controls.addEventListener("pointerdown", () => stick.reposition(), true);
    stick.on("move", (e) => {
      this.stick = { x: e.data.vector.x, y: e.data.vector.y };
    });
    stick.on("end", () => {
      this.stick = { x: 0, y: 0 };
    });

    for (const [id, action] of [
      ["btn-jump", "jump"],
      ["btn-dive", "dive"],
    ]) {
      const button = document.getElementById(id)!;
      button.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        this.press(action);
      });
      for (const type of ["pointerup", "pointercancel", "pointerleave"]) {
        button.addEventListener(type, () => this.held.delete(action));
      }
    }
  }
}
