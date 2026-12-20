// input.ts — keyboard + gamepad, sampled once per rendered frame into a PACKED
// input: five integers. The sim only ever sees packed inputs, so what the
// recorder stores is exactly what the sim used: replays are bit-identical.

/** [moveX -127..127, moveY -127..127, boost 0..255, brake 0..255, buttons bitmask] */
export type Packed = [number, number, number, number, number];

export const BTN = {
  rollL: 1, // edge
  rollR: 2, // edge
  start: 4, // edge: title → launch
  back: 8, // edge: training → warp in → title
  // held (not edges): the sim sees them every tick and finds presses and releases itself
  fire: 16,
  shield: 32,
  missile: 64,
  power: 128,
} as const;
const EDGES = BTN.rollL | BTN.rollR | BTN.start | BTN.back;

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
let gpPrev = 0;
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
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
  });
  addEventListener("keyup", (e) => keys.delete(e.code));
  addEventListener("blur", () => keys.clear());
}

const q = (v: number, n: number) => Math.round(Math.max(-1, Math.min(1, v)) * n);
const DZ = 0.14;
const dz = (v: number) => (Math.abs(v) < DZ ? 0 : (v - Math.sign(v) * DZ) / (1 - DZ));

export function sampleInput(): Packed {
  const k = (...c: string[]) => c.some((x) => keys.has(x));
  const p = (...c: string[]) => c.some((x) => pressed.has(x));

  let x = (k("KeyD", "ArrowRight") ? 1 : 0) - (k("KeyA", "ArrowLeft") ? 1 : 0);
  let y = (k("KeyS", "ArrowDown") ? 1 : 0) - (k("KeyW", "ArrowUp") ? 1 : 0);
  let b = k("ShiftLeft", "ShiftRight", "KeyK") ? 1 : 0;
  let r = k("ControlLeft", "ControlRight") ? 1 : 0;
  let btn = 0;
  if (p("KeyQ")) btn |= BTN.rollL;
  if (p("KeyE")) btn |= BTN.rollR;
  if (p("Enter", "Space")) btn |= BTN.start;
  if (p("Escape", "Backspace")) btn |= BTN.back;
  // layout: left hand steers (WASD), right hand J fire · K boost · L shield · I missile, thumb Space power
  if (k("KeyJ")) btn |= BTN.fire;
  if (k("KeyL")) btn |= BTN.shield;
  if (k("KeyI")) btn |= BTN.missile;
  if (k("Space")) btn |= BTN.power;
  pressed.clear();

  const pad = (navigator.getGamepads?.() ?? []).find((g) => g && g.connected) ?? null;
  if (pad) {
    const ax = pad.axes;
    const gx = dz(ax[0] ?? 0), gy = dz(ax[1] ?? 0);
    if (gx) x = gx;
    if (gy) y = gy;
    b = Math.max(b, pad.buttons[7]?.value ?? 0);
    r = Math.max(r, pad.buttons[6]?.value ?? 0);
    let now = 0;
    if (pad.buttons[4]?.pressed) now |= BTN.rollL;
    if (pad.buttons[5]?.pressed) now |= BTN.rollR;
    if (pad.buttons[0]?.pressed || pad.buttons[9]?.pressed) now |= BTN.start;
    if (pad.buttons[8]?.pressed) now |= BTN.back;
    btn |= now & ~gpPrev;
    gpPrev = now;
  }
  return [q(x, 127), q(y, 127), Math.round(Math.max(0, Math.min(1, b)) * 255), Math.round(Math.max(0, Math.min(1, r)) * 255), btn];
}
