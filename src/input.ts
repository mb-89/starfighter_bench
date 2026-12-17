// ─────────────────────────────────────────────────────────────────────────────
// input.ts — CONTROLLER-FIRST. Reads a standard-mapping gamepad every frame and
// merges the keyboard in. Produces two things:
//
//   Input      what the SIM consumes: a normalized snapshot, engine-free.
//   InputMeta  what the PERCEPTUAL side wants: which device is live, which
//              physical buttons are down (to light the on-screen key icons).
//
// Edge inputs (artillery, rocket, barrel roll) are LATCHED: a press is held
// until a sim step has actually consumed it, then cleared. The sim runs at a
// fixed 120 Hz and a rendered frame may contain 0, 1 or several steps — without
// the latch a 144 Hz display drops presses and a 60 Hz display fires twice.
// ─────────────────────────────────────────────────────────────────────────────

export interface Input {
  moveX: number; // -1..1  (+ = right)
  moveY: number; // -1..1  (+ = stick pulled back / S key; see TUNING.invertY)
  boost: number; // 0..1
  brake: number; // 0..1
  gatlingHeld: boolean; // primary, sustained
  artilleryPressed: boolean; // edge
  rocketPressed: boolean; // edge (fires only if locked)
  rollLeft: boolean; // edge
  rollRight: boolean; // edge
}

export function neutralInput(): Input {
  return {
    moveX: 0, moveY: 0, boost: 0, brake: 0, gatlingHeld: false,
    artilleryPressed: false, rocketPressed: false, rollLeft: false, rollRight: false,
  };
}

export type Device = "keyboard" | "gamepad" | "touch";
export type ActionId =
  | "up" | "down" | "left" | "right" | "boost" | "brake"
  | "gatling" | "artillery" | "rocket" | "rollL" | "rollR" | "pause";

export const ACTIONS: ActionId[] = [
  "up", "down", "left", "right", "boost", "brake", "gatling", "artillery", "rocket", "rollL", "rollR", "pause",
];

export interface InputMeta {
  device: Device; // whichever was touched last — the HUD swaps its glyphs to match
  gamepadConnected: boolean;
  gamepadName: string;
  gamepadBlocked: boolean; // the browser refused the Gamepad API (sandboxed frame)
  held: Record<ActionId, boolean>; // physical state, for lighting the on-screen icons
  stickX: number; // raw steering after dead-zone, for the HUD stick icon
  stickY: number;
  anyPressed: boolean; // edge: some game key/button went down this frame
  pausePressed: boolean; // edge
  confirmPressed: boolean; // edge: Space / Enter / A
  idle: number; // seconds since a human last touched anything
  focused: boolean; // window has focus and is visible
}

// ── Bindings (single source of truth; the HUD renders its key icons from this) ──
// Keyboard uses physical key positions (KeyboardEvent.code), so the layout is the
// same hand shape on QWERTY, QWERTZ and AZERTY. The first code of each list is the
// one shown on screen.
export const KEY_BINDINGS: Record<ActionId, string[]> = {
  up: ["KeyW", "ArrowUp"],
  down: ["KeyS", "ArrowDown"],
  left: ["KeyA", "ArrowLeft"],
  right: ["KeyD", "ArrowRight"],
  boost: ["ShiftLeft", "ShiftRight"],
  brake: ["ControlLeft", "ControlRight", "KeyZ"], // Z: same finger, and can't trigger Ctrl+W
  gatling: ["Space"],
  artillery: ["KeyC", "KeyJ"],
  rocket: ["KeyX", "KeyK"],
  rollL: ["KeyQ"],
  rollR: ["KeyE"],
  pause: ["Escape", "KeyP"],
};

/** Standard-mapping gamepad button indices + the glyph the HUD draws for each. */
export const PAD_BINDINGS: Record<Exclude<ActionId, "up" | "down" | "left" | "right">, { button: number; glyph: string }> = {
  gatling: { button: 0, glyph: "A" },
  rocket: { button: 1, glyph: "B" },
  artillery: { button: 2, glyph: "X" },
  rollL: { button: 4, glyph: "LB" },
  rollR: { button: 5, glyph: "RB" },
  brake: { button: 6, glyph: "LT" },
  boost: { button: 7, glyph: "RT" },
  pause: { button: 9, glyph: "START" },
};

const codeToAction = new Map<string, ActionId>();
for (const a of ACTIONS) for (const c of KEY_BINDINGS[a]) codeToAction.set(c, a);

// ── Module state ────────────────────────────────────────────────────────────
// Parked on globalThis, like the store: a hot reload of THIS file (new bindings,
// a new dead-zone curve) keeps the keys that are physically down, the latches
// and the window listeners. Those are attached once per page and call through
// `S.on`, which every evaluation of this module re-points at the newest code.
interface Handlers {
  keydown(e: KeyboardEvent): void;
  keyup(e: KeyboardEvent): void;
  pointerdown(e: PointerEvent): void;
  blur(): void;
  focus(): void;
  visibility(): void;
  beforeunload(e: BeforeUnloadEvent): void;
}
interface InputState {
  keys: Set<string>;
  latched: { artillery: boolean; rocket: boolean; rollL: boolean; rollR: boolean };
  frameEdge: { any: boolean; pause: boolean; confirm: boolean };
  padPrev: boolean[];
  touch: { x: number; y: number; gatling: boolean; boost: boolean; brake: boolean };
  layoutLabels: Map<string, string>;
  padIndex: number;
  device: Device;
  idle: number;
  focused: boolean;
  gamepadBlocked: boolean;
  wired: boolean;
  on: Handlers | null;
}
const anchor = globalThis as unknown as { __starfighterInput?: InputState };
const S: InputState = (anchor.__starfighterInput ??= {
  keys: new Set<string>(),
  latched: { artillery: false, rocket: false, rollL: false, rollR: false },
  frameEdge: { any: false, pause: false, confirm: false },
  padPrev: [],
  touch: { x: 0, y: 0, gatling: false, boost: false, brake: false },
  layoutLabels: new Map<string, string>(),
  padIndex: -1,
  device: "keyboard",
  idle: 0,
  focused: true,
  gamepadBlocked: false,
  wired: false,
  on: null,
});
const { keys, latched, frameEdge, padPrev, touch, layoutLabels } = S;
let tuneDeadzone = 0.12;
let tuneCurve = 1.35;

const meta: InputMeta = {
  device: "keyboard",
  gamepadConnected: false,
  gamepadName: "",
  gamepadBlocked: false,
  held: {
    up: false, down: false, left: false, right: false, boost: false, brake: false,
    gatling: false, artillery: false, rocket: false, rollL: false, rollR: false, pause: false,
  },
  stickX: 0,
  stickY: 0,
  anyPressed: false,
  pausePressed: false,
  confirmPressed: false,
  idle: 0,
  focused: true,
};

function isTypingTarget(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  if (!el || !el.tagName) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable === true;
}

function keyHeld(a: ActionId): boolean {
  for (const c of KEY_BINDINGS[a]) if (keys.has(c)) return true;
  return false;
}

// Alt-tabbing away with a key down would leave it "stuck": drop everything.
function dropAll(): void {
  keys.clear();
  touch.x = touch.y = 0;
  touch.gatling = touch.boost = touch.brake = false;
}

const handlers: Handlers = {
  keydown(e) {
    if (isTypingTarget(e.target)) return;
    if (e.code === "Enter" && !e.repeat) {
      frameEdge.confirm = true;
      frameEdge.any = true;
      S.idle = 0;
      return;
    }
    const action = codeToAction.get(e.code);
    if (!action) return;
    // Space scrolls, Ctrl+S saves, Ctrl+D bookmarks… none of that mid-dogfight.
    // (Ctrl+W can't be stopped by a page; see the beforeunload guard below.)
    if (!e.metaKey) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    S.device = "keyboard";
    S.idle = 0;
    frameEdge.any = true;
    if (action === "pause") frameEdge.pause = true;
    if (action === "gatling") frameEdge.confirm = true;
    if (action === "artillery") latched.artillery = true;
    if (action === "rocket") latched.rocket = true;
    if (action === "rollL") latched.rollL = true;
    if (action === "rollR") latched.rollR = true;
  },
  keyup(e) {
    keys.delete(e.code);
  },
  pointerdown(e) {
    S.idle = 0;
    if (e.pointerType === "touch") S.device = "touch"; // the HUD brings up its on-screen controls
    // clicks on dev UI (tuning sliders, buttons) are not "press any button"
    const el = e.target as Element | null;
    if (el && typeof el.closest === "function" && el.closest("[data-ui]")) return;
    frameEdge.any = true;
  },
  blur() { S.focused = false; dropAll(); },
  focus() { S.focused = true; },
  visibility() {
    if (document.hidden) { S.focused = false; dropAll(); } else S.focused = document.hasFocus();
  },
  // Brake is Ctrl and "steer up" is W — and Ctrl+W closes the tab, which no page
  // can intercept. So while a Ctrl key is physically down we ask the browser to
  // confirm before leaving. (Fullscreen with F also captures the shortcut where
  // the Keyboard Lock API exists.)
  beforeunload(e) {
    if (keys.has("ControlLeft") || keys.has("ControlRight")) {
      e.preventDefault();
      e.returnValue = "";
    }
  },
};
S.on = handlers;

/** Attach the window listeners — once per page, however often this file is hot-reloaded. */
export function initInput(): void {
  if (S.wired) return;
  S.wired = true;
  window.addEventListener("keydown", (e) => S.on?.keydown(e));
  window.addEventListener("keyup", (e) => S.on?.keyup(e));
  window.addEventListener("pointerdown", (e) => S.on?.pointerdown(e));
  window.addEventListener("blur", () => S.on?.blur());
  window.addEventListener("focus", () => S.on?.focus());
  document.addEventListener("visibilitychange", () => S.on?.visibility());
  window.addEventListener("beforeunload", (e) => S.on?.beforeunload(e));
  S.focused = typeof document.hasFocus === "function" ? document.hasFocus() : true;
}

function readPads(): Gamepad | null {
  if (S.gamepadBlocked || typeof navigator === "undefined" || !navigator.getGamepads) return null;
  let pads: (Gamepad | null)[];
  try {
    pads = navigator.getGamepads();
  } catch {
    S.gamepadBlocked = true; // SecurityError inside a frame without the gamepad permission
    return null;
  }
  let fallback: Gamepad | null = null;
  for (const p of pads) {
    if (!p || !p.connected) continue;
    if (p.mapping === "standard") return p;
    fallback ??= p;
  }
  return fallback;
}

function shapeStick(x: number, y: number, out: { x: number; y: number }) {
  // radial dead-zone (no cross-shaped dead area), then a response curve
  const m = Math.hypot(x, y);
  if (m <= tuneDeadzone) { out.x = 0; out.y = 0; return; }
  const n = Math.min(1, (m - tuneDeadzone) / (1 - tuneDeadzone));
  const shaped = Math.pow(n, tuneCurve);
  out.x = (x / m) * shaped;
  out.y = (y / m) * shaped;
}

const _stick = { x: 0, y: 0 };
const _out: Input = neutralInput();

/**
 * Poll every device once per rendered frame. Returns the SAME two objects each
 * call (no garbage); the caller must treat them as valid for this frame only.
 */
export function pollInput(frameDt: number, deadzone = 0.12, curve = 1.35): { input: Input; meta: InputMeta } {
  tuneDeadzone = deadzone;
  tuneCurve = curve;
  S.idle += frameDt;

  // ── keyboard ──
  let kx = (keyHeld("right") ? 1 : 0) - (keyHeld("left") ? 1 : 0);
  let ky = (keyHeld("down") ? 1 : 0) - (keyHeld("up") ? 1 : 0);
  if (kx !== 0 && ky !== 0) { kx *= Math.SQRT1_2; ky *= Math.SQRT1_2; } // diagonals aren't faster
  const held = meta.held;
  for (const a of ACTIONS) held[a] = keyHeld(a);
  if (keys.size > 0) S.idle = 0;

  let moveX = kx + touch.x, moveY = ky + touch.y;
  let boost = held.boost || touch.boost ? 1 : 0;
  let brake = held.brake || touch.brake ? 1 : 0;
  let gatling = held.gatling || touch.gatling;
  if (S.device === "touch") {
    if (touch.x !== 0 || touch.y !== 0 || touch.gatling || touch.boost || touch.brake) S.idle = 0;
    held.boost = held.boost || touch.boost;
    held.brake = held.brake || touch.brake;
    held.gatling = held.gatling || touch.gatling;
  }

  // ── gamepad ──
  const pad = readPads();
  meta.gamepadConnected = !!pad;
  meta.gamepadName = pad ? pad.id : "";
  meta.gamepadBlocked = S.gamepadBlocked;
  meta.stickX = kx + touch.x;
  meta.stickY = ky + touch.y;
  if (pad) {
    S.padIndex = pad.index;
    const b = (i: number) => pad.buttons[i]?.pressed ?? false;
    const v = (i: number) => pad.buttons[i]?.value ?? 0;
    shapeStick(pad.axes[0] ?? 0, pad.axes[1] ?? 0, _stick);
    // d-pad steers too (digital)
    let dx = (b(15) ? 1 : 0) - (b(14) ? 1 : 0);
    let dy = (b(13) ? 1 : 0) - (b(12) ? 1 : 0);
    if (dx !== 0 && dy !== 0) { dx *= Math.SQRT1_2; dy *= Math.SQRT1_2; }
    const px = _stick.x + dx, py = _stick.y + dy;

    let active = Math.hypot(px, py) > 0.05 || v(6) > 0.08 || v(7) > 0.08;
    for (let i = 0; i < pad.buttons.length; i++) {
      const down = b(i);
      const was = padPrev[i] ?? false;
      if (down) active = true;
      if (down && !was) {
        frameEdge.any = true;
        if (i === PAD_BINDINGS.artillery.button) latched.artillery = true;
        if (i === PAD_BINDINGS.rocket.button) latched.rocket = true;
        if (i === PAD_BINDINGS.rollL.button) latched.rollL = true;
        if (i === PAD_BINDINGS.rollR.button) latched.rollR = true;
        if (i === PAD_BINDINGS.pause.button) frameEdge.pause = true;
        if (i === PAD_BINDINGS.gatling.button) frameEdge.confirm = true;
      }
      padPrev[i] = down;
    }
    if (active) { S.device = "gamepad"; S.idle = 0; }

    moveX += px;
    moveY += py;
    boost = Math.max(boost, v(PAD_BINDINGS.boost.button));
    brake = Math.max(brake, v(PAD_BINDINGS.brake.button));
    gatling = gatling || b(PAD_BINDINGS.gatling.button);

    if (S.device === "gamepad") {
      meta.stickX = px;
      meta.stickY = py;
      held.left = px < -0.3; held.right = px > 0.3; held.up = py < -0.3; held.down = py > 0.3;
    }
    held.boost = held.boost || v(PAD_BINDINGS.boost.button) > 0.1;
    held.brake = held.brake || v(PAD_BINDINGS.brake.button) > 0.1;
    held.gatling = held.gatling || b(PAD_BINDINGS.gatling.button);
    held.artillery = held.artillery || b(PAD_BINDINGS.artillery.button);
    held.rocket = held.rocket || b(PAD_BINDINGS.rocket.button);
    held.rollL = held.rollL || b(PAD_BINDINGS.rollL.button);
    held.rollR = held.rollR || b(PAD_BINDINGS.rollR.button);
    held.pause = held.pause || b(PAD_BINDINGS.pause.button);
  } else {
    S.padIndex = -1;
    padPrev.length = 0;
    if (S.device === "gamepad") S.device = "keyboard";
  }

  // clamp the merged stick to the unit disc
  const mm = Math.hypot(moveX, moveY);
  if (mm > 1) { moveX /= mm; moveY /= mm; }

  _out.moveX = moveX;
  _out.moveY = moveY;
  _out.boost = boost;
  _out.brake = brake;
  _out.gatlingHeld = gatling;
  _out.artilleryPressed = latched.artillery;
  _out.rocketPressed = latched.rocket;
  _out.rollLeft = latched.rollL;
  _out.rollRight = latched.rollR;

  meta.device = S.device;
  meta.anyPressed = frameEdge.any;
  meta.pausePressed = frameEdge.pause;
  meta.confirmPressed = frameEdge.confirm;
  meta.idle = S.idle;
  meta.focused = S.focused;
  frameEdge.any = frameEdge.pause = frameEdge.confirm = false;

  return { input: _out, meta };
}

/**
 * Latch a press as if the button had gone down — the seam for anything that is
 * not a physical key or pad button (tests, a future touch layout).
 */
export function latchPress(action: "artillery" | "rocket" | "rollL" | "rollR"): void {
  latched[action] = true;
}

// ── on-screen (touch) controls report through these three ───────────────────
/** The virtual stick, −1..1 on each axis (0, 0 when the thumb lifts). */
export function touchStick(x: number, y: number): void {
  touch.x = Math.max(-1, Math.min(1, x));
  touch.y = Math.max(-1, Math.min(1, y));
  S.device = "touch";
  S.idle = 0;
}

/** A held on-screen button went down or came up. */
export function touchHold(action: "gatling" | "boost" | "brake", down: boolean): void {
  touch[action] = down;
  S.device = "touch";
  S.idle = 0;
  if (down) {
    frameEdge.any = true;
    if (action === "gatling") frameEdge.confirm = true;
  }
}

/** A tap on an on-screen button. */
export function touchTap(action: "artillery" | "rocket" | "rollL" | "rollR" | "pause" | "confirm"): void {
  S.device = "touch";
  S.idle = 0;
  frameEdge.any = true;
  if (action === "pause") frameEdge.pause = true;
  else if (action === "confirm") frameEdge.confirm = true;
  else latched[action] = true;
}

/** A sim step has consumed the latched edges: release them. */
export function consumeEdges(): void {
  latched.artillery = latched.rocket = latched.rollL = latched.rollR = false;
}

/** Gamepad vibration. Perceptual only — the sim never calls this. */
export function rumble(strong: number, weak: number, ms: number): void {
  if (S.padIndex < 0 || S.gamepadBlocked) return;
  try {
    const pad = navigator.getGamepads()[S.padIndex];
    const act = pad?.vibrationActuator as (GamepadHapticActuator & {
      playEffect?: (type: string, params: Record<string, number>) => Promise<unknown>;
    }) | undefined;
    if (!act || !act.playEffect) return;
    void act.playEffect("dual-rumble", {
      startDelay: 0,
      duration: ms,
      strongMagnitude: Math.max(0, Math.min(1, strong)),
      weakMagnitude: Math.max(0, Math.min(1, weak)),
    }).catch(() => {});
  } catch {
    /* no haptics here — fine */
  }
}

// ── Key labels for the on-screen icons ──────────────────────────────────────
const DEFAULT_LABEL: Record<string, string> = {
  Space: "Space", ShiftLeft: "Shift", ShiftRight: "Shift", ControlLeft: "Ctrl", ControlRight: "Ctrl",
  Escape: "Esc", Enter: "Enter", Backspace: "Bksp", Period: ".", BracketLeft: "[", BracketRight: "]",
  ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→", Digit1: "1",
};

/** What is printed on that key for THIS user's keyboard layout (falls back to US). */
export function keyLabel(code: string): string {
  const mapped = layoutLabels.get(code);
  if (mapped) return mapped;
  if (DEFAULT_LABEL[code]) return DEFAULT_LABEL[code];
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  return code;
}

/** Ask the browser for the real layout (Chromium only). Resolves either way. */
export async function loadKeyboardLayout(): Promise<void> {
  try {
    const kb = (navigator as Navigator & { keyboard?: { getLayoutMap?: () => Promise<Map<string, string>> } }).keyboard;
    const map = await kb?.getLayoutMap?.();
    if (!map) return;
    map.forEach((label, code) => {
      if (code.startsWith("Key") || code === "BracketLeft" || code === "BracketRight" || code === "Period") {
        layoutLabels.set(code, label.toUpperCase());
      }
    });
  } catch {
    /* not available — US labels it is */
  }
}
