// input.ts — keyboard and controller (pad.ts), sampled once per rendered frame into a PACKED
// input: five integers. The sim only ever sees packed inputs, so what the
// recorder stores is exactly what the sim used: replays are bit-identical.

import { pad, held as padHeld, hit, hitButton, amount, chosen, yes } from "./pad.ts";
import { get as param } from "./params.ts";
import { binds, boundKey, type KeyAction, type Steer } from "./binds.ts";

/** [moveX -127..127, moveY -127..127, boost 0..255, brake 0..255, buttons bitmask] */
export type Packed = [number, number, number, number, number];

export const BTN = {
  dash: 1, // edge: a push the way the stick points; to the side it is a barrel roll
  start: 4, // edge: title → launch
  back: 8, // edge: training → warp in → title (a mission pauses instead: see main.ts)
  fire: 16, shield: 32, missile: 64, power: 128, // held
  game: 256, // edge, with start: launch into the level, not free flight
  quit: 512, // edge: leave the mission (from the pause screen)
  wasBoost: 1024, // never sent: the mission remembers last tick's boost in this bit
  bank: 1 << 24, // held: the stick lays the ship on its side; above the shares
  toggle: 1 << 26, // edge: the split goes to the centre, or back to the last one
  training: 1 << 27, // edge, with start and game: to the training ground, not the sortie
  lock: 1 << 28, // edge: down onto the road (training ground)
  lift: 1 << 29, // edge: up off it again
  split: 2048, // held: the split is set directly (the controller's free stick); its shares are in the bits above
} as const;
/** On the ground (surface mode) the same buttons do something else: the trigger is the pedal, and what fires boosts, as nothing shoots there. What banks in the air drifts here too. For hands that are not a person's. */
export const surfaceHands = (x: number, o: { drift?: boolean; boost?: boolean; brake?: number; gas?: number; btn?: number } = {}): Packed => [Math.round(x * 127), 0, Math.round((o.gas ?? 1) * 255), Math.round((o.brake ?? 0) * 255), (o.btn ?? 0) | (o.drift ? BTN.bank : 0) | (o.boost ? BTN.fire : 0)];
const EDGES = BTN.dash | BTN.start | BTN.back | BTN.game | BTN.quit | BTN.toggle | BTN.training | BTN.lock | BTN.lift;

/** The shares of drives and shields (weapons get the rest), six bits each, above the buttons. */
export const splitBits = (s: number[]) => { const c = s.map((v) => Math.max(0, v)), n = c[0] + c[1] + c[2] || 1; return BTN.split | (Math.round((c[0] / n) * 63) << 12) | (Math.round((c[1] / n) * 63) << 18); };
export const splitOf = (p: Packed): [number, number, number] => { const d = ((p[4] >> 12) & 63) / 63, s = Math.min(1 - d, ((p[4] >> 18) & 63) / 63); return [d, s, 1 - d - s]; };

export const NEUTRAL: Packed = [0, 0, 0, 0, 0];

export const mx = (p: Packed) => p[0] / 127;
export const my = (p: Packed) => p[1] / 127;
export const boost = (p: Packed) => p[2] / 255;
export const brake = (p: Packed) => p[3] / 255;
export const has = (p: Packed, b: number) => (p[4] & b) !== 0;
/** The same input without its one-shot presses (for the 2nd+ tick of a frame). */
export const held = (p: Packed): Packed => [p[0], p[1], p[2], p[3], p[4] & ~EDGES];
/** Anything a pilot did on purpose? Used to take over from a replay. */
export const active = (p: Packed) => p[0] !== 0 || p[1] !== 0 || p[2] !== 0 || p[3] !== 0 || p[4] !== 0;

const keys = new Set<string>();
const pressed = new Set<string>(); // keydowns since the last sample
let wired = false;

const isTyping = (e: Event) => {
  const t = e.target as HTMLElement | null;
  return !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
};

export function initInput() {
  if (wired) return;
  wired = true;
  addEventListener("keydown", (e) => {
    if (isTyping(e)) return;
    if (!e.repeat) pressed.add(e.code);
    keys.add(e.code);
    // the page must not scroll or search; a focused button keeps its Space
    if (!(e.target as HTMLElement).closest?.("button") && !e.ctrlKey && !e.metaKey && (e.code === "Space" || e.code.startsWith("Arrow") || (mission && boundKey(e.code)))) e.preventDefault();
  });
  addEventListener("keyup", (e) => keys.delete(e.code));
  addEventListener("blur", () => keys.clear());
}

const q = (v: number, n: number) => Math.round(Math.max(-1, Math.min(1, v)) * n);

/** True while a mission runs: Space fires and Enter only starts; Esc is the page's (pause). */
let mission = false;
export const setMission = (on: boolean) => { mission = on; };

/** The split just chosen, kept up until the point is there: by time, and by frames in case the picture stalls. */
let want: number[] | null = null, wantTill = 0, wantFrames = 0;

let lastBank = -1e9;

export function sampleInput(): Packed {
  // a key tapped between two frames still counts as down for this one
  const k = (...c: string[]) => c.some((x) => keys.has(x) || pressed.has(x));
  const p = (...c: string[]) => c.some((x) => pressed.has(x));

  const down = (a: KeyAction | Steer) => binds.keys[a].some((c) => c !== null && (keys.has(c) || pressed.has(c)));
  const tapped = (a: KeyAction) => binds.keys[a].some((c) => c !== null && pressed.has(c));

  let x = +down("right") - +down("left"), y = +down("down") - +down("up");
  let b = +down("boost"), r = down("brake") || (!mission && k("ControlLeft", "ControlRight")) ? 1 : 0;
  let btn = 0;
  if (p("Enter") || (!mission && p("Space"))) btn |= BTN.start;
  if (!mission && p("Escape", "Backspace")) btn |= BTN.back;
  for (const a of ["fire", "shield", "missile", "power"] as const) if (down(a)) btn |= BTN[a];

  if (pad.name) {
    if (pad.x || pad.y) { x = pad.x; y = pad.y; }
    b = Math.max(b, amount("boost"));
    r = Math.max(r, amount("brake"));
    if (mission) for (const a of ["fire", "shield", "missile"] as const) if (padHeld(a)) btn |= BTN[a];
    if (hit("pause") || hitButton(yes()) || (!mission && hitButton(0))) btn |= BTN.start; // on the title, and after the end
    if (!mission && hitButton(8)) btn |= BTN.back;
  }
  if (tapped("lift") || (mission && pad.name && hit("lift"))) btn |= BTN.lift;
  if (tapped("lock") || (mission && pad.name && hit("lock"))) btn |= BTN.lock;
  // bank while held; the second press in quick succession is the push (and holding on banks again after it)
  const now = performance.now();
  if (down("bank") || (pad.name && padHeld("bank"))) btn |= BTN.bank;
  if (tapped("bank") || (pad.name && hit("bank"))) { if (now - lastBank < param("pad.double") * 1000) { btn |= BTN.dash; lastBank = -1e9; } else lastBank = now; }
  const powerKey = down("power");
  pressed.clear();
  if (!mission || powerKey) want = null; // the keyboard's power button has the word
  else if (pad.name && (hit("choose") || chosen())) { want = hit("choose") ? [1, 1, 1] : chosen(); wantTill = now + 250; wantFrames = 16; } // the click: back to the middle
  if (want && (now < wantTill || wantFrames > 0)) { wantFrames--; btn |= splitBits(want); } else want = null;
  return [q(x, 127), q(y, 127), Math.round(Math.max(0, Math.min(1, b)) * 255), Math.round(Math.max(0, Math.min(1, r)) * 255), btn];
}

/** What is printed on these keys on this keyboard (a German Z is not where an English one is). */
export async function keyNames(): Promise<(code: string) => string> {
  const base: Record<string, string> = { Space: "Space", ShiftLeft: "Shift", ShiftRight: "R Shift", ControlLeft: "Ctrl", ControlRight: "R Ctrl", AltLeft: "Alt", AltRight: "R Alt", Tab: "Tab", CapsLock: "Caps", Backspace: "⌫", Escape: "Esc", Enter: "Enter", ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→" };
  let map: Map<string, string> | null = null;
  try { map = await (navigator as unknown as { keyboard?: { getLayoutMap(): Promise<Map<string, string>> } }).keyboard?.getLayoutMap() ?? null; } catch { /* not allowed here */ }
  return (c) => base[c] ?? (map?.get(c) ?? c.replace(/^Key|^Digit/, "")).toUpperCase();
}
