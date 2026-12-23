// relays.ts — five relays in the carrier that keep its rear gate shut (saucer.ts). Each is hidden in another way, nothing points to
// them, and nobody has to find them on the first flight:
//   0 the service way  through the low door behind the launch slot, sliding over the hangar's deck (deck.ts, duct.ts)
//   1 the odd crate    one of the containers in the cargo hall is no container: shoot it, and it is open at both ends; the relay
//                      hangs inside, under its roof
//   2 the drain        a fifth way out of the reactor's chamber, without a light or a sign (room.ts)
//   3 behind a plate   in the cargo hall's end wall. Nothing to be seen, but a ping's echo shines through; shoot the plate off
//   4 the door's pocket  behind the leaf of the last sliding door before the reactor: only while that stands wide to the right
// What you have shot stays shot, whatever happens to you.
import type { World } from "../world.ts";
import { type Enemy, type Mission, K, F } from "./types.ts";
import { emit } from "./util.ts";
import { KINDS } from "./kinds.ts";
import { foe } from "./foes.ts";
import { CARGO, CRATE, SOLIDS } from "./level1.ts";
import { CORE, TUNNEL_END } from "./rail.ts";
import { DUCT, HALL, floorAt } from "./duct.ts";
import { ARMS, place } from "./room.ts";
import { solidAt } from "./player.ts";

const arm = 4, END = CARGO.at + CARGO.n * 120 - 10, POCKET = SOLIDS.find((q) => q.t === "door" && q.rot === 1 && q.d === TUNNEL_END - 110)!;
const drain = (() => { const A = ARMS[arm], [x, y, z] = place(arm, (A.hall[0] + A.hall[1]) / 2, -6.5, -3); return [x, y, CORE + z]; })();
/** Where each is: x, y, d. */
export const RELAY: [number, number, number][] = [
  [HALL.relay[1], floorAt(HALL.relay[0]) + HALL.relay[2], DUCT.at + HALL.relay[0]],
  [CRATE.x + 5.5, CRATE.y + 2.6, CRATE.d + 11],
  drain as [number, number, number],
  [-78.6, -18, END + 9],
  [26.5, -17, TUNNEL_END - 110 + 9],
];
export const shot = (m: Mission, i: number) => ((m.rl >> i) & 1) === 1;
/** What lies over it is still there: 1 the crate's ends, 3 the plate. (m.cov: the tick each was shot open, 0: not yet) */
export const covered = (m: Mission, i: number) => (i === 1 && !m.cov[0]) || (i === 3 && !m.cov[1]) || (i === 4 && pocketShut(m));
const pocketShut = (m: Mission) => solidAt(POCKET, m).x - POCKET.hw < RELAY[4][0] + 2.5;

/** Every tick: those you come near are there. */
export function relays(w: World) {
  const m = w.m!; if (m.mode === 1) return;
  for (let i = 0; i < RELAY.length; i++) {
    if (shot(m, i)) continue; const [x, y, d] = RELAY[i], r = d - m.d;
    if (i === 2 ? m.mode !== 2 || m.boss.phase < 1 || m.boss.phase > 3 : m.mode !== 0 || r > 760 || r < 6) continue;
    if (!m.e.some((e) => e.k === K.relay && e.mi === i)) foe(m, K.relay, x, y, d, i === 2 ? { mi: i, path: 10 + arm } : { mi: i });
    if (i === 1 && !m.cov[0] && !m.e.some((e) => e.k === K.cover && e.mi === 0)) foe(m, K.cover, CRATE.x, CRATE.y, CRATE.d, { mi: 0 });
    if (i === 3 && !m.cov[1] && !m.e.some((e) => e.k === K.cover && e.mi === 1)) foe(m, K.cover, x, y, END - 1, { mi: 1, hp: 3.2, max: 3.2 });
  }
  if (m.rk && shot(m, 1) && !m.cov[0]) m.cov[0] = 1;
  if (shot(m, 3) && !m.cov[1]) m.cov[1] = 1;
}
KINDS[K.relay] = {
  hp: 2.2, size: 3.4, points: 5, bang: 1.1, hidden: (w, e) => covered(w.m!, e.mi),
  died(w: World, e: Enemy) { const m = w.m!; m.rl |= 1 << e.mi; m.rt = m.t; emit(m, F.relay, e.x, e.y, e.d, { a: e.mi }); m.shake = Math.max(m.shake, 0.35); },
};
// the lids: rounds find them, but nothing helps you aim there
KINDS[K.cover] = { hp: 2, size: 7, hull: { hx: 13.5, hy: 7.5, hz: 18 }, points: 0, bang: 0.8, quiet: true, died(w, e) { w.m!.cov[e.mi] = w.m!.t; } };
