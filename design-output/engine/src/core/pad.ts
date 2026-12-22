// pad.ts — game controllers: which one is in use, what is printed on it and how its stick is read.
// What its buttons do is in binds.ts.
//
// poll() runs once per rendered frame. input.ts turns the result into the same packed input as keys.
import * as params from "./params.ts";
import { binds, type Action, type Stick } from "./binds.ts";

params.group("pad", "Controller stick", [
  { id: "pad.dead", label: "Dead zone in the middle", min: 0, max: 0.35, step: 0.01, def: 0.12 },
  { id: "pad.full", label: "Counts as fully pushed from", min: 0.6, max: 1, step: 0.01, def: 0.88, note: "some sticks never report 1" },
  { id: "pad.curve", label: "Finer near the middle", min: 1, max: 2.5, step: 0.05, def: 1.2 },
]);

// ── what is printed on it ──
const PRINT = {
  nintendo: ["B", "A", "Y", "X", "L", "R", "ZL", "ZR", "−", "+", "L click", "R click", "↑", "↓", "←", "→", "Home", "Capture"],
  sony: ["✕", "○", "□", "△", "L1", "R1", "L2", "R2", "Create", "Options", "L3", "R3", "↑", "↓", "←", "→", "PS", "Pad"],
  xbox: ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "View", "Menu", "L click", "R click", "↑", "↓", "←", "→", "Xbox", "Share"],
};
let make: keyof typeof PRINT = "xbox";
const print = (i: number) => PRINT[make][i] ?? `#${i + 1}`;
export const label = (a: Action) => print(binds.pad[a]);
export const triLabel = () => (binds.stick === "right" ? "left stick" : "right stick");
export const stickLabel = () => ({ left: "left stick", right: "right stick", cross: "cross" })[binds.stick];
/** Yes and no in menus, where that maker's players expect them: Nintendo's A is on the right. */
export const yes = () => (make === "nintendo" ? 1 : 0), no = () => 1 - yes();
export const yesLabel = () => print(yes());

// ── the state of this frame ──
const pressed = new Set<number>(), fresh = new Set<number>(), muted = new Set<number>();
let sticks: [number, number][] = [[0, 0], [0, 0]], cur = -1, name = "", blocked = false, lost = false, using = false, x = 0, y = 0, values: readonly GamepadButton[] = [];
export const pad = {
  /** Its name, or "" until one is used (browsers show none before the first press either). */
  get name() { return name; },
  /** The page is not allowed to read controllers. */
  get blocked() { return blocked; },
  /** True in the frame in which the one in use went away. */
  get lost() { return lost; },
  /** The last thing touched was the controller, not a key or the screen. */
  get using() { return using; },
  get x() { return x; }, get y() { return y; },
};
const on = (i: number) => pressed.has(i) && !muted.has(i);
export const held = (a: Action) => on(binds.pad[a]);
export const hit = (a: Action) => fresh.has(binds.pad[a]);
export const hitButton = (i: number) => fresh.has(i);
export const anyHit = () => [...fresh][0] ?? -1;
/** The stick being pushed, or the cross: for choosing what steers. */
export const pushed = (): Stick | null => (fresh.has(12) || fresh.has(13) || fresh.has(14) || fresh.has(15) ? "cross" : Math.hypot(...sticks[0]) > 0.7 ? "left" : Math.hypot(...sticks[1]) > 0.7 ? "right" : null);
/** How far an analogue trigger is pulled; 1 for a plain button. */
export const amount = (a: Action) => (held(a) ? Math.max(0.1, values[binds.pad[a]]?.value || 1) : 0);
/** Buttons down now do nothing until they are let go: the press that closes a menu must not fire. */
export function muteHeld() { for (const i of pressed) muted.add(i); fresh.clear(); }

/** Round dead zone, then the round stick stretched to the square the keys reach: corners can be aimed at. */
export function shape(ax: number, ay: number): [number, number] {
  const m = Math.hypot(ax, ay), dead = params.get("pad.dead"), t = Math.min(1, (m - dead) / (params.get("pad.full") - dead));
  if (!(t > 0)) return [0, 0];
  const r = t ** params.get("pad.curve"), ux = ax / m, uy = ay / m, k = r * (1 + (1 / Math.max(Math.abs(ux), Math.abs(uy)) - 1) * r);
  return [ux * k, uy * k];
}

if (typeof addEventListener !== "undefined") {
  addEventListener("keydown", () => { using = false; }, { capture: true });
  addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse") using = false; }, { capture: true });
}

export function poll() {
  let list: Gamepad[] = [];
  try { list = [...(navigator.getGamepads?.() ?? [])].filter((g): g is Gamepad => !!g && g.connected); blocked = false; } catch { blocked = true; }
  const busy = (g?: Gamepad) => !!g && (g.buttons.some((b) => b.pressed) || (g.mapping === "standard" && g.axes.some((v) => Math.abs(v) > 0.6)));
  let g = list.find((q) => q.index === cur);
  lost = cur >= 0 && !g;
  // several may be listed, and some are not controllers at all: only being used makes one the one in use
  if (!busy(g)) g = list.find((q) => q !== g && busy(q)) ?? g;
  if ((g?.index ?? -1) !== cur) { cur = g?.index ?? -1; pressed.clear(); muted.clear(); }
  fresh.clear();
  if (!g) { pressed.clear(); name = ""; x = y = 0; sticks = [[0, 0], [0, 0]]; values = []; if (lost) using = false; return; }
  name = g.id.replace(/\s*\(.*$/, "").replace(/^[0-9a-f]{1,4}-[0-9a-f]{1,4}-/i, "").trim() || "Controller";
  make = /057e|nintendo|pro controller|joy-?con/i.test(g.id) ? "nintendo" : /054c|dualsh|dualse|playstation/i.test(g.id) ? "sony" : "xbox";
  values = g.buttons;
  g.buttons.forEach((b, i) => {
    if (b.pressed) { if (!pressed.has(i)) { pressed.add(i); fresh.add(i); } } else { pressed.delete(i); muted.delete(i); }
  });
  sticks = [shape(g.axes[0] ?? 0, g.axes[1] ?? 0), shape(g.axes[2] ?? 0, g.axes[3] ?? 0)];
  const c = (i: number) => (pressed.has(i) ? 1 : 0);
  [x, y] = binds.stick === "cross" ? [c(15) - c(14), c(13) - c(12)] : sticks[binds.stick === "right" ? 1 : 0];
  if (fresh.size || Math.hypot(x, y) > 0.3) using = true;
}

/**
 * The split that the free stick asks for, as shares of drives, shields, weapons; null while it rests.
 * Only its direction counts, and only well away from the middle: so letting go keeps the split instead
 * of dragging it back. The directions are the triangle's own (up drives, lower left shields, lower right
 * weapons). Near a corner is the corner; between two corners the power is shared by those two.
 */
export function split(): [number, number, number] | null {
  const [x, y] = sticks[binds.stick === "right" ? 0 : 1];
  if (Math.max(Math.abs(x), Math.abs(y)) < 0.6) return null;
  const turn = ((Math.atan2(x, -y) * 180) / Math.PI + 360) % 360, from = Math.floor(turn / 120) % 3; // clockwise from up
  const next = Math.min(1, Math.max(0, (turn - from * 120 - 28) / 64)), ring = [0, 2, 1], s: [number, number, number] = [0, 0, 0];
  s[ring[from]] = 1 - next; s[ring[(from + 1) % 3]] = next;
  return s;
}

// ── moving through a menu: the cross or the stick, again and again while held ──
let dir = "", next = 0;
export function nav(now: number): [number, number] | null {
  const [x, y] = sticks[0], s = Math.max(Math.abs(x), Math.abs(y)) > 0.55, h = Math.abs(x) > Math.abs(y);
  const d: [number, number] = on(12) ? [0, -1] : on(13) ? [0, 1] : on(14) ? [-1, 0] : on(15) ? [1, 0] : s ? (h ? [Math.sign(x), 0] : [0, Math.sign(y)]) : [0, 0];
  const key = d.join();
  if (key === "0,0") { dir = ""; return null; }
  if (key !== dir) { dir = key; next = now + 380; return d; }
  if (now < next) return null;
  next = now + 130; return d;
}
