// ─────────────────────────────────────────────────────────────────────────────
// input.ts — reads a standard-mapping gamepad and a ONE-HAND keyboard layout
// (everything under the left hand), merged, into a normalized Input snapshot.
//
// BINDINGS is the single source of truth: the game reads keys from it and the
// HUD draws its key icons from it, so they can never disagree. Keys are matched
// by physical position (KeyboardEvent.code), so the layout works on QWERTY,
// QWERTZ and AZERTY alike; keyLabel() shows what's printed on *your* keycap.
// ─────────────────────────────────────────────────────────────────────────────

export interface Input {
  moveX: number; // -1..1
  moveY: number; // -1..1
  boost: number; // 0..1
  brake: number; // 0..1
  gatlingHeld: boolean;
  artilleryPressed: boolean; // edge
  rocketPressed: boolean; // edge (fires only if locked)
  rollLeft: boolean; // edge
  rollRight: boolean; // edge
  confirm: boolean; // edge: start / continue
  pause: boolean; // edge: Start / Esc
  gamepadConnected: boolean;
}

export type Action =
  | "up" | "down" | "left" | "right"
  | "gatling" | "artillery" | "rocket" | "rollLeft" | "rollRight"
  | "boost" | "brake" | "pause";

export interface Binding {
  name: string; // shown in control lists
  keys: string[]; // KeyboardEvent.code values; the first one is the one shown
  pad: string; // gamepad glyph shown in the HUD
  padButtons: number[]; // standard-mapping button indices
}

export const BINDINGS: Record<Action, Binding> = {
  up: { name: "Climb", keys: ["KeyW", "ArrowUp"], pad: "L-stick", padButtons: [12] },
  left: { name: "Left", keys: ["KeyA", "ArrowLeft"], pad: "L-stick", padButtons: [14] },
  down: { name: "Dive", keys: ["KeyS", "ArrowDown"], pad: "L-stick", padButtons: [13] },
  right: { name: "Right", keys: ["KeyD", "ArrowRight"], pad: "L-stick", padButtons: [15] },
  gatling: { name: "Gatling (hold)", keys: ["Space"], pad: "A", padButtons: [0] },
  artillery: { name: "Artillery", keys: ["KeyC"], pad: "X", padButtons: [2] },
  rocket: { name: "Rocket (on lock)", keys: ["KeyX"], pad: "B", padButtons: [1, 3] },
  rollLeft: { name: "Roll left", keys: ["KeyQ"], pad: "LB", padButtons: [4] },
  rollRight: { name: "Roll right", keys: ["KeyE"], pad: "RB", padButtons: [5] },
  boost: { name: "Boost (hold)", keys: ["ShiftLeft", "ShiftRight"], pad: "RT", padButtons: [7] },
  brake: { name: "Brake (hold)", keys: ["ControlLeft", "ControlRight"], pad: "LT", padButtons: [6] },
  pause: { name: "Pause", keys: ["Escape"], pad: "☰", padButtons: [9] },
};

/** What's held right now, per action (keyboard or pad) — the HUD lights keys from this. */
export const held = Object.fromEntries(Object.keys(BINDINGS).map((a) => [a, false])) as Record<Action, boolean>;

const GAME_CODES = new Set(Object.values(BINDINGS).flatMap((b) => b.keys));

const DEADZONE = 0.12;
function dz(v: number) {
  return Math.abs(v) < DEADZONE ? 0 : (v - Math.sign(v) * DEADZONE) / (1 - DEADZONE);
}

const keys = new Set<string>();
const tapped = new Set<string>(); // pressed since the last read — so a tap shorter than a frame still counts
let clicked = false; // a click/tap counts as "confirm" on the title + results screens
const prev = new Map<string, boolean>();

/** Rising-edge detector keyed by name; call once per readInput for each name. */
function edge(name: string, now: boolean) {
  const was = prev.get(name) ?? false;
  prev.set(name, now);
  return now && !was;
}

// ── keycap labels for the player's actual keyboard layout ──
let layout: Map<string, string> | null = null;
const SPECIAL: Record<string, string> = {
  Space: "Space", ShiftLeft: "Shift", ShiftRight: "Shift", ControlLeft: "Ctrl", ControlRight: "Ctrl",
  AltLeft: "Alt", Escape: "Esc", Enter: "Enter", ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→",
};
// fallback when the Keyboard Map API isn't available (Firefox, Safari, iframes)
function guessLabel(code: string) {
  const lang = (navigator.language || "en").toLowerCase();
  if (lang.startsWith("de") && code === "KeyZ") return "Y";
  if (lang.startsWith("de") && code === "KeyY") return "Z";
  if (lang.startsWith("fr")) {
    const az: Record<string, string> = { KeyQ: "A", KeyA: "Q", KeyW: "Z", KeyZ: "W" };
    if (az[code]) return az[code];
  }
  return code.startsWith("Key") ? code.slice(3) : code.startsWith("Digit") ? code.slice(5) : code;
}
export function keyLabel(code: string): string {
  if (SPECIAL[code]) return SPECIAL[code];
  const l = layout?.get(code);
  return l ? l.toUpperCase() : guessLabel(code);
}
let layoutListeners: Array<() => void> = [];
export function onLayoutKnown(fn: () => void) { layoutListeners.push(fn); }

export function initInput() {
  window.addEventListener("keydown", (e) => {
    keys.add(e.code);
    if (!e.repeat) tapped.add(e.code);
    // Stop the browser acting on game keys: page scroll on Space, Ctrl+S/D/A/E/Q
    // shortcuts while braking, Alt focusing the menu bar. (Ctrl+W can't be
    // blocked by any page — main.ts guards that with a "Leave site?" prompt.)
    if (GAME_CODES.has(e.code) || e.ctrlKey || e.altKey || e.code === "AltLeft" || e.code === "Tab") e.preventDefault();
  });
  window.addEventListener("keyup", (e) => {
    keys.delete(e.code);
    if (GAME_CODES.has(e.code) || e.code === "AltLeft" || e.code === "AltRight") e.preventDefault();
  });
  window.addEventListener("blur", () => keys.clear());
  window.addEventListener("pointerdown", () => { clicked = true; });
  const kb = (navigator as unknown as { keyboard?: { getLayoutMap?: () => Promise<Map<string, string>> } }).keyboard;
  kb?.getLayoutMap?.()
    .then((m) => { layout = m; layoutListeners.forEach((f) => f()); })
    .catch(() => { /* not allowed here (e.g. inside an iframe): fall back to guessLabel */ });
}

function firstGamepad(): Gamepad | null {
  const pads = navigator.getGamepads?.() ?? [];
  for (const p of pads) if (p && p.connected) return p;
  return null;
}

export function readInput(): Input {
  const pad = firstGamepad();
  const pressed = (i: number) => pad?.buttons[i]?.pressed ?? false;
  const value = (i: number) => pad?.buttons[i]?.value ?? 0;
  for (const a of Object.keys(BINDINGS) as Action[]) {
    const b = BINDINGS[a];
    held[a] = b.keys.some((c) => keys.has(c) || tapped.has(c)) || b.padButtons.some(pressed);
  }

  let moveX = (held.right ? 1 : 0) - (held.left ? 1 : 0);
  let moveY = (held.down ? 1 : 0) - (held.up ? 1 : 0);
  let boost = BINDINGS.boost.keys.some((c) => keys.has(c)) ? 1 : 0;
  let brake = BINDINGS.brake.keys.some((c) => keys.has(c)) ? 1 : 0;

  if (pad) {
    const gx = dz(pad.axes[0] ?? 0), gy = dz(pad.axes[1] ?? 0);
    if (Math.abs(gx) > Math.abs(moveX)) moveX = gx;
    if (Math.abs(gy) > Math.abs(moveY)) moveY = gy;
    boost = Math.max(boost, value(7)); // analog triggers
    brake = Math.max(brake, value(6));
    held.boost ||= boost > 0.1;
    held.brake ||= brake > 0.1;
  }

  const confirm = keys.has("Enter") || keys.has("Space") || tapped.has("Enter") || tapped.has("Space") || clicked || pressed(0) || pressed(9);
  clicked = false;
  // a latched tap reads as held for exactly one frame; make sure its edge fires
  // even if the key was also down last frame (tap → release → tap within a frame)
  const tap = (a: Action) => BINDINGS[a].keys.some((c) => tapped.has(c) && !keys.has(c));
  const tapArty = tap("artillery"), tapRocket = tap("rocket"), tapRL = tap("rollLeft"), tapRR = tap("rollRight"), tapPause = tap("pause");
  tapped.clear();

  return {
    moveX, moveY, boost, brake,
    gatlingHeld: held.gatling,
    artilleryPressed: edge("arty", held.artillery) || tapArty,
    rocketPressed: edge("rocket", held.rocket) || tapRocket,
    rollLeft: edge("rollL", held.rollLeft) || tapRL,
    rollRight: edge("rollR", held.rollRight) || tapRR,
    confirm: edge("confirm", confirm),
    pause: edge("pause", held.pause) || tapPause,
    gamepadConnected: !!pad,
  };
}

/** A neutral input (title-screen autopilot, headless tests). */
export function emptyInput(): Input {
  return {
    moveX: 0, moveY: 0, boost: 0, brake: 0, gatlingHeld: false,
    artilleryPressed: false, rocketPressed: false, rollLeft: false, rollRight: false,
    confirm: false, pause: false, gamepadConnected: false,
  };
}
