// binds.ts — what every button and key does, as data the player changes in the pause menu.
// One list of actions for all devices; remembered in this browser.
//
// Controller buttons are numbered by PLACE, as browsers do (0 bottom, 1 right, 2 left, 3 top), and
// keys go by place too (KeyboardEvent.code), so a layout fits every make and language.

const STEER = ["up", "down", "left", "right"] as const;
const ON_PAD = ["fire", "boost", "shield", "missile", "choose", "bank", "brake", "lock", "lift", "feel", "pause"] as const;
const ON_KEYS = ["fire", "boost", "shield", "missile", "power", "bank", "brake", "lock", "lift", "feel", "pause"] as const;
export type Steer = (typeof STEER)[number];
/** choose: the click of the power stick, back to even; the stick itself is in flick.ts. Keys have a button and steer instead. */
export type PadAction = (typeof ON_PAD)[number];
export type KeyAction = (typeof ON_KEYS)[number];
export type Key = string | null;
/** What steers on a controller. The power triangle is on the stick that does not. */
export type Stick = "left" | "right" | "cross";

interface Binds { pad: Record<PadAction, number>; stick: Stick; keys: Record<KeyAction | Steer, [Key, Key]> }
const DEFAULT: Binds = {
  // The owner's layout (2026-12-22), by how the thumb lies: the bottom button is pressed almost always, so it fires;
  // the left one comes second (shield, rail), then the top one (missiles) and the right one (on its side, and thrown).
  // Of the shoulder buttons only the big ones are used, as pedals: the right one boosts, the left one brakes and
  // steadies the aim. Power is on the free stick and its click.
  pad: { fire: 0, boost: 7, shield: 2, missile: 3, choose: 11, brake: 6, bank: 1, lock: 13, lift: 12, feel: 8, pause: 9 },
  stick: "left",
  keys: {
    up: ["KeyW", "ArrowUp"], down: ["KeyS", "ArrowDown"], left: ["KeyA", "ArrowLeft"], right: ["KeyD", "ArrowRight"],
    // right hand by the letters, or left hand by the bottom row for those who steer with the arrows
    fire: ["Space", null], boost: ["ShiftLeft", "ShiftRight"], shield: ["KeyJ", "KeyX"], missile: ["KeyK", "KeyC"], power: ["KeyL", "KeyZ"],
    brake: ["KeyQ", null], bank: ["KeyE", null], lock: ["KeyF", null], lift: ["KeyR", null], feel: ["KeyH", null], pause: [null, null], // Esc always pauses as well
  },
};
const copy = (): Binds => JSON.parse(JSON.stringify(DEFAULT));
const LS = "sf-engine.binds.2", KEYS = [...STEER, ...ON_KEYS];
export let binds = copy();

try {
  // take only what fits: a stored layout may be older than the list of actions
  const s = JSON.parse(localStorage.getItem(LS) || "null");
  if (s) {
    // older layouts had a button for each side: what was on them is what the thumbs know
    for (const q of [s.pad, s.keys]) if (q) { q.brake ??= q.bankL; q.bank ??= q.bankR; }
    // for a few hours the two were the other way round
    if (!s.v && s.pad?.bank === 6 && s.pad.brake === 7) { s.pad.bank = 7; s.pad.brake = 6; }
    if (!s.v && s.keys?.bank?.[0] === "KeyQ" && s.keys.brake?.[0] === "KeyE") { const q = s.keys.bank; s.keys.bank = s.keys.brake; s.keys.brake = q; }
    // until 2026-12-22 the right trigger banked and the right button boosted
    if ((s.v ?? 0) < 4 && s.pad?.boost === 1 && s.pad.bank === 7) { s.pad.boost = 7; s.pad.bank = 1; }
    const b = copy();
    const has = (a: PadAction) => Number.isInteger(s.pad?.[a]);
    for (const a of ON_PAD) if (has(a)) b.pad[a] = s.pad[a];
    for (const a of KEYS) if (Array.isArray(s.keys?.[a])) b.keys[a] = [0, 1].map((i) => (typeof s.keys[a][i] === "string" ? s.keys[a][i] : null)) as [Key, Key];
    if (["left", "right", "cross"].includes(s.stick)) b.stick = s.stick;
    // an action that is newer than the stored layout may find its button taken: it gets a free one
    for (const a of ON_PAD) if (!has(a) && ON_PAD.some((o) => o !== a && b.pad[o] === b.pad[a])) b.pad[a] = [11, 10, 4, 5, 8, 12, 13, 14, 15].find((i) => !Object.values(b.pad).includes(i)) ?? b.pad[a];
    if (new Set(Object.values(b.pad)).size === ON_PAD.length) binds = b;
  }
} catch { /* no storage */ }
const store = () => { try { localStorage.setItem(LS, JSON.stringify({ ...binds, v: 4 })); } catch { /* no storage */ } };

/** Put an action on a button. What was there moves to the old one, so nothing is ever without a button. */
export function bindPad(a: PadAction, i: number) {
  const other = ON_PAD.find((b) => binds.pad[b] === i);
  if (other) binds.pad[other] = binds.pad[a];
  binds.pad[a] = i; store();
}
export function bindStick(s: Stick) {
  binds.stick = s;
  // choosing is the click of the triangle's stick, so it moves along with it
  const click = s === "right" ? 10 : 11;
  if (binds.pad.choose === 21 - click) bindPad("choose", click); else store();
}
/** The same for a key; every action has room for two, and may have none. */
export function bindKey(a: KeyAction | Steer, slot: number, code: string) {
  for (const b of KEYS) for (const i of [0, 1]) if (binds.keys[b][i] === code) binds.keys[b][i] = binds.keys[a][slot];
  binds.keys[a][slot] = code; store();
}
export const changed = () => KEYS.some((a) => binds.keys[a].some((k, i) => k !== DEFAULT.keys[a][i])) || ON_PAD.some((a) => binds.pad[a] !== DEFAULT.pad[a]) || binds.stick !== DEFAULT.stick;
export function reset() { binds = copy(); store(); }
export const boundKey = (code: string) => KEYS.some((a) => binds.keys[a].includes(code));
