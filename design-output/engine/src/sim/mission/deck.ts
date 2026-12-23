// deck.ts — down on the floor. In the hangar, press down when you are as low as you can fly (or the button that takes you onto
// the road on the training ground), and the drives hold the ship close over the deck; up lets go. Nothing says so. Whoever
// slides to the end of the right launch slot finds the door in the wall (duct.ts); whoever does not, is lifted off before it.
import type { World } from "../world.ts";
import { F, type Mission } from "./types.ts";
import { DT, clamp, emit, rs } from "./util.ts";
import { DECK, DUCT, POSTS, floorAt, sizeAt } from "./duct.ts";
import { MOUTH, THROAT } from "./rail.ts";
import { headingAt } from "./rail.ts";

/** How high the ship's middle hangs over the floor. */
export const HANG = 1.9;
const HOLD = 0.42, WIDE = 112, OFF = THROAT - 290;
/** Where you can go down, on the main way. */
const over = (m: Mission) => m.route === 0 && m.mode === 0 && m.d > MOUTH + 40 && m.d < OFF;
export const floor = (m: Mission) => (m.route === 3 ? floorAt(m.d - DUCT.at) : DECK);
/** Whether it takes the way through the door. */
export const atDoor = (m: Mission, x: number) => m.on > 0 && Math.abs(x - DUCT.x0!) < 44;

/** Before the ship moves. down, up: the stick (−1 … 1) ; lock, lift: the buttons. */
export function press(w: World, iy: number, lock: boolean, lift: boolean) {
  const m = w.m!, s = w.ship; m.pdeck = m.deck;
  if (!m.on) {
    m.press = over(m) && iy < -0.6 && s.y < -28 ? m.press + 1 : 0;
    if (over(m) && (lock || m.press > HOLD * 120)) { m.on = 1; m.press = 0; emit(m, F.attach, s.x, s.y, m.d); }
  } else if (m.route === 0) {
    m.press = iy > 0.6 ? m.press + 1 : 0;
    if (lift || m.press > 0.3 * 120 || m.mode !== 0 || (m.d > OFF && !atDoor(m, s.x))) letGo(m);
  }
  m.deck = clamp(m.deck + (m.on ? DT / 0.5 : -DT / 0.9), 0, 1);
}
export function letGo(m: Mission) { m.on = 0; m.press = 0; }
/** Half the room there is on the deck. */
export const wide = (m: Mission, hw: number) => (m.on && m.route === 0 ? WIDE : hw);

/** On the floor the ship's height is not yours; in the bends it is pushed outwards, walls and posts throw it back and cost speed. */
export function slide(w: World) {
  const m = w.m!, s = w.ship; if (!m.on) return;
  const y = floor(m) + HANG + 0.12 * Math.sin(m.t / 23), low = y - s.y; s.vy += clamp(low * 90 - s.vy * 17, -260, 260) * DT * 2; s.vy = clamp(s.vy, -46, 30); // (it goes down quickly, and softly at the end)
  if (Math.abs(low) < 1.5 && m.t % 9 === 0) emit(m, F.spark, s.x + rs(m) * 1.5, floor(m) + 0.2, m.d - 1, { a: 1, s: 0.5 });
  if (m.route !== 3) return;
  const q = m.d - DUCT.at, k = (headingAt(m.d + 3) - headingAt(m.d - 3)) / 6; s.vx += k * w.speed * w.speed * 0.34 * DT;
  const hw = sizeAt(q)[0] - 2.2; let hit = 0;
  if (Math.abs(s.x) > hw - 0.4 && s.vx * s.x > 0) { hit = Math.abs(s.vx); s.vx *= -0.35; }
  for (const [at, x, h, l] of POSTS) if (Math.abs(q - at) < l + 2.4 && Math.abs(s.x - x) < h + 1.9) { const side = Math.sign(s.x - x) || 1; s.x = x + side * (h + 1.9); s.vx = side * 26; hit = 40; }
  if (hit > 9) { w.speed = Math.max(52, w.speed * (hit > 30 ? 0.62 : 0.9)); m.boost = Math.max(0, m.boost - 0.12); m.shake = Math.max(m.shake, hit > 30 ? 0.7 : 0.3); emit(m, F.crash, s.x, s.y, m.d + 1.5); }
}
