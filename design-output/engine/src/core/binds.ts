// binds.ts — what every button and key does, as data the player changes in the pause menu.
// One list of actions for all devices; remembered in this browser.
//
// Controller buttons are numbered by PLACE, as browsers do (0 bottom, 1 right, 2 left, 3 top), and
// keys go by place too (KeyboardEvent.code), so a layout fits every make and language.

const STEER = ["up", "down", "left", "right"] as const;
const DO = ["fire", "boost", "shield", "missile", "power", "even", "rollL", "rollR", "pause"] as const;
export type Steer = (typeof STEER)[number];
export type Action = (typeof DO)[number];
export type Key = string | null;
/** What steers on a controller. The power triangle is on the stick that does not. */
export type Stick = "left" | "right" | "cross";

interface Binds { pad: Record<Action, number>; stick: Stick; keys: Record<Action | Steer, [Key, Key]> }
const DEFAULT: Binds = {
  // The trigger finger fires, so the thumb is free: boost under it, shield and missiles left and right of it.
  pad: { fire: 7, boost: 0, shield: 2, missile: 1, power: 6, even: 11, rollL: 4, rollR: 5, pause: 9 },
  stick: "left",
  keys: {
    up: ["KeyW", "ArrowUp"], down: ["KeyS", "ArrowDown"], left: ["KeyA", "ArrowLeft"], right: ["KeyD", "ArrowRight"],
    // right hand by the letters, or left hand by the bottom row for those who steer with the arrows
    fire: ["Space", null], boost: ["ShiftLeft", "ShiftRight"], shield: ["KeyJ", "KeyX"], missile: ["KeyK", "KeyC"], power: ["KeyL", "KeyZ"], even: [null, null],
    rollL: ["KeyQ", null], rollR: ["KeyE", null], pause: [null, null], // Esc always pauses as well
  },
};
const copy = (): Binds => JSON.parse(JSON.stringify(DEFAULT));
const LS = "sf-engine.binds", KEYS = [...STEER, ...DO];
export let binds = copy();

try {
  // take only what fits: a stored layout may be older than the list of actions
  const s = JSON.parse(localStorage.getItem(LS) || "null");
  if (s) {
    const b = copy();
    for (const a of DO) if (Number.isInteger(s.pad?.[a])) b.pad[a] = s.pad[a];
    for (const a of KEYS) if (Array.isArray(s.keys?.[a])) b.keys[a] = [0, 1].map((i) => (typeof s.keys[a][i] === "string" ? s.keys[a][i] : null)) as [Key, Key];
    if (["left", "right", "cross"].includes(s.stick)) b.stick = s.stick;
    // an action that is newer than the stored layout may find its button taken: it gets a free one
    for (const a of DO) if (!Number.isInteger(s.pad?.[a]) && DO.some((o) => o !== a && b.pad[o] === b.pad[a])) b.pad[a] = [11, 10, 3, 8, 12, 13, 14, 15].find((i) => !Object.values(b.pad).includes(i)) ?? b.pad[a];
    if (new Set(Object.values(b.pad)).size === DO.length) binds = b;
  }
} catch { /* no storage */ }
const store = () => { try { localStorage.setItem(LS, JSON.stringify(binds)); } catch { /* no storage */ } };

/** Put an action on a button. What was there moves to the old one, so nothing is ever without a button. */
export function bindPad(a: Action, i: number) {
  const other = DO.find((b) => binds.pad[b] === i);
  if (other) binds.pad[other] = binds.pad[a];
  binds.pad[a] = i; store();
}
export function bindStick(s: Stick) {
  binds.stick = s;
  // "even" is the click of the triangle's stick, so it moves along with it
  const click = s === "right" ? 10 : 11;
  if (binds.pad.even === 21 - click) bindPad("even", click); else store();
}
/** The same for a key; every action has room for two. */
export function bindKey(a: Action | Steer, slot: number, code: string) {
  for (const b of KEYS) for (const i of [0, 1]) if (binds.keys[b][i] === code) binds.keys[b][i] = binds.keys[a][slot];
  binds.keys[a][slot] = code; store();
}
export const changed = () => KEYS.some((a) => binds.keys[a].some((k, i) => k !== DEFAULT.keys[a][i])) || DO.some((a) => binds.pad[a] !== DEFAULT.pad[a]) || binds.stick !== DEFAULT.stick;
export function reset() { binds = copy(); store(); }
export const boundKey = (code: string) => KEYS.some((a) => binds.keys[a].includes(code));
