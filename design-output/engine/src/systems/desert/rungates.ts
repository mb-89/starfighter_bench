// rungates.ts — the canyon run as one sees it (sim/mission/canyon.ts): the gate its clock starts at, with your best time on it, the
// one it stops at, and between them doorways of lamps that hang from cables between the walls, a light running through them the way
// you go. They stand where the field's middle is: whoever flies through them has read the bend already.
import { DOOR, DOORS, FRAME, GO, RUN, STOP } from "../../sim/mission/canyon.ts";
import { spot } from "../../sim/mission/line.ts";
import { landAt } from "../../sim/mission/terrain.ts";
import { AMBER, CHECK, DARK, GRAPHITE, HAZARD, Kit, lamp, LIGHT, off, type P3, PALE, STEEL, type St, sunAt } from "./trackkit.ts";
import { lead, neg, post, running, wallAt } from "./waykit.ts";

const W = FRAME.w, H = FRAME.h;
const foot = (p: St, u: number, d = 0) => { const q = off(p, u, 0, d); return landAt(q[0], -q[2]) - p.o[1]; };
/** One of the two great gates: two towers from the ground up, a bridge between them with a board, a rim of light. */
function gate(k: Kit, s: number, end: boolean): void {
  const p = post(RUN, s), n = neg(p.f), mark = end ? CHECK : HAZARD; k.sun = k.sky = 1;
  for (const e of [-1, 1]) {
    const b = Math.min(foot(p, e * W), foot(p, e * (W + 9)), foot(p, e * W, 6), foot(p, e * W, -6)) - 3, x = (a: number, c: number) => (e < 0 ? [-c, -a] : [a, c]) as [number, number];
    { const [a, c] = x(W + 1, W + 9); k.box(p, a, c, b, H + 10, -4, 4, PALE, STEEL); } { const [a, c] = x(W + 0.2, W + 11); k.box(p, a, c, b, b + 9, -5.5, 5.5, GRAPHITE, STEEL); }
    { const [a, c] = x(W + 2.4, W + 7.6); k.box(p, a, c, -H + 6, H - 4, -4.5, 4.5, mark, mark); k.box(p, a, c, H + 10, H + 15, -2, 2, DARK, STEEL); }
    k.beam(off(p, e * (W + 5), H + 15), off(p, e * (W + 5), H + 34), 0.5, STEEL, 4, 0.15); running(k, end ? 3 : 0, 0xff3a20, 6, (l) => k.beam(off(p, e * (W + 5), H + 34), off(p, e * (W + 5), H + 35.4), 0.9, l, 5));
    for (const d of [-4.2, 4.2]) k.quad(off(p, e * (W + 0.95), -H + 2, d), off(p, e * (W + 0.95), H, d), off(p, e * (W + 1.9), H, d * 1.03), off(p, e * (W + 1.9), -H + 2, d * 1.03), lamp(end ? 0xf4fbff : AMBER, 2.6), d < 0 ? n : p.f);
  }
  k.box(p, -W - 1, W + 1, H, H + 3, -3, 3, LIGHT, STEEL); for (let u = -W + 4; u < W; u += 8) { k.beam(off(p, u - 4, H + 3), off(p, u, H + 10), 0.45, STEEL, 3); k.beam(off(p, u, H + 10), off(p, u + 4, H + 3), 0.45, STEEL, 3); } k.beam(off(p, -W - 1, H + 10), off(p, W + 1, H + 10), 0.6, STEEL, 4);
  k.box(p, -17, 17, H + 2, H + 14, -4.2, -3.2, DARK, STEEL); k.box(p, -17, 17, H + 2, H + 14, 3.2, 4.2, mark, STEEL);
  for (const d of [-3.15, 3.15]) k.quad(off(p, -W, H - 0.05, d), off(p, W, H - 0.05, d), off(p, W, H + 0.9, d * 1.02), off(p, -W, H + 0.9, d * 1.02), lamp(end ? 0xf4fbff : AMBER, 2.6), d < 0 ? n : p.f);
}
/** Where a gate's time stands: the middle of its board, what is right and up on it, and the side it shows. */
export const board = (s: number): { m: P3; x: P3; y: P3; out: P3; h: number } => { const p = post(RUN, s); return { m: off(p, 0, H + 8, -4.3), x: p.r, y: [0, 1, 0], out: neg(p.f), h: 7 }; };
/** A doorway: a cable from wall to wall, two chains of lamps on it, a weight at the end of each. */
function door(k: Kit, s: number): void {
  const p = post(RUN, s), q = spot(RUN, s), y = p.o[1] + DOOR.h + 3; k.sun = sunAt(p.o[0], p.o[1], p.o[2]); k.sky = 1;
  const top = off(p, 0, DOOR.h + 1), ends = [-1, 1].map((e) => { const d = wallAt(q.x, y + 12, q.z, p.r[0] * e, -p.r[2] * e, 110), mast = d >= 110, a = off(p, e * (mast ? DOOR.w + 14 : d), mast ? DOOR.h + 7 : DOOR.h + 15); return { d, a, mast }; });
  for (const [i, e] of [-1, 1].entries()) {
    const knee = off(p, e * DOOR.w, DOOR.h + 2), { a, d, mast } = ends[i], m: P3 = [0, 1, 2].map((j) => (knee[j] + a[j]) / 2 - (j === 1 && !mast ? d * 0.035 : 0)) as P3; k.beam(knee, m, 0.22, STEEL, 3); k.beam(m, a, 0.22, STEEL, 3); k.beam(knee, top, 0.22, STEEL, 3); if (!mast) k.beam(a, off(p, e * (d + 3), DOOR.h + 13), 1.3, DARK, 5); else { const g: P3 = [a[0], landAt(a[0], -a[2]) - 2, a[2]]; k.beam(g, [a[0], a[1] + 1.5, a[2]], 0.9, STEEL, 4, 0.5); } // (from wall to wall, or where they are far off from a mast)
    k.beam(knee, off(p, e * DOOR.w, -DOOR.h), 0.16, STEEL, 3); k.beam(off(p, e * DOOR.w, -DOOR.h - 2.2), off(p, e * DOOR.w, -DOOR.h), 0.5, HAZARD, 5, 0.9);
    for (let j = 0; j < 5; j++) { const v = DOOR.h - 1 - j * ((2 * DOOR.h - 2) / 4); k.beam(off(p, e * DOOR.w, v - 1), off(p, e * DOOR.w, v + 1), 0.55, lamp(AMBER, 2.1), 6); running(k, s * 0.03, 0xffd9a0, 5, (l) => k.beam(off(p, e * DOOR.w, v - 0.45), off(p, e * DOOR.w, v + 0.45), 0.72, l, 6)); k.beam(off(p, e * DOOR.w, v + 1), off(p, e * DOOR.w, v + 1.35), 0.8, DARK, 6); }
  }
}
/** All of it, in parts along the run, so that what is out of sight is left out. */
export function* runGates(): Generator<void, Kit[]> {
  const cut = [0, 900, 1700, 2350, 3000], kits = cut.slice(1).map(() => new Kit(3000)), of = (s: number) => kits[cut.findIndex((c, i) => s >= c && s < cut[i + 1])];
  gate(of(GO), GO, false); gate(of(STOP), STOP, true); yield; for (const s of DOORS) { door(of(s), s); yield; } kits[0].sun = kits[0].sky = 1; lead(kits[0], [[0, 236], [-10, 380], [-24, 520]], 36, AMBER, 12); return kits;
}
