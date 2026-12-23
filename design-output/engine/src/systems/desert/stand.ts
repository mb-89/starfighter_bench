// stand.ts — the old test stand north-east of the base as one sees it (sim/mission/ducts.ts has it as numbers): four ducts on
// pillars that start and end in one long wall, under a great fan on a mast. Each has its own section, stuff and light, and tells
// from outside what it is for: the bell before it, and on the board over it a ship in the hole of its gates.
//   1 square, poured concrete, daylight through a slit in the roof — upright slits: on your side
//   2 a round steel pipe over two hills, rings of warm light       — flaps: over and under
//   3 six-sided, dark, red lamps, hazard stripes                   — shutters: the brake
//   4 eight-sided, black plates with blue light: the reactor's own — all of it
import * as THREE from "three";
import { BELL, bell, DUCT, DUCTS, FRONT, HOUSING, LEGS, TOWER, type Stop } from "../../sim/mission/ducts.ts";
import { asGate, type Course } from "../../sim/mission/course.ts";
import { hole, THICK } from "../../sim/mission/room.ts";
import { landAt } from "../../sim/mission/terrain.ts";
import { AMBER, clamp, CONCRETE, DARK, GRAPHITE, HAZARD, Kit, K, lamp, Lamps, LIGHT, look, type Look, off, type P3, PALE, smooth, STEEL, type St, WORN, works, YELLOW } from "./trackkit.ts";
import { figures, lead, neg, post, running, stood } from "./waykit.ts";

type P2 = [number, number];
interface Style { /** its section, w and h its half width and height */ ring(w: number, h: number): P2[]; /** the stuff of its strips, from outside, within, and of its gates */ out: Look; in(j: number): Look; wall: Look; /** its light */ hex: number; power: number; every: number; e: number }
const oval = (w: number, h: number, n: number): P2[] => Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI * 2 + Math.PI / n, c = Math.cos(a), s = Math.sin(a), k = (Math.abs(c) ** 3.4 + Math.abs(s) ** 3.4) ** (-1 / 3.4); return [c * k * w, s * k * h] as P2; });
const cut = (w: number, h: number, a: number, b: number): P2[] => [[-w + a, -h], [w - a, -h], [w, -h + b], [w, h - b], [w - a, h], [-w + a, h], [-w, h - b], [-w, -h + b], [-w + a, -h]];
const RUST = look(0x8a5a3c, K.steel), TAN = look(0xb3a083, K.concrete), NIGHT = look(0x23272d, K.steel), SOOT = look(0x4a4540, K.steel), RED = 0xff4a26, BLUE = 0x58c8ff, DAY = 0xfff1d8;
const STYLES: Style[] = [
  { ring: (w, h) => [[-w, -h], [w, -h], [w, h], [0.9, h], [-0.9, h], [-w, h], [-w, -h]], out: TAN, in: (j) => (j === 3 ? lamp(DAY, 2.4) : j ? CONCRETE : WORN), wall: PALE, hex: DAY, power: 5.5, every: 12, e: 0 },
  { ring: (w, h) => oval(w, h, 20), out: LIGHT, in: (j) => (j % 5 === 2 ? STEEL : LIGHT), wall: STEEL, hex: 0xffb060, power: 7, every: 22, e: 2.2 },
  { ring: (w, h) => [[-w + 3, -h], [w - 3, -h], [w + 0.9, 0], [w - 3, h], [-w + 3, h], [-w - 0.9, 0], [-w + 3, -h]], out: RUST, in: (j) => (j === 0 ? SOOT : GRAPHITE), wall: GRAPHITE, hex: RED, power: 7, every: 20, e: 2.6 },
  { ring: (w, h) => cut(w, h, 2.6, 2.4), out: DARK, in: (j) => (j % 2 ? NIGHT : j ? DARK : NIGHT), wall: DARK, hex: BLUE, power: 6, every: 20, e: 2.4 },
];
const at = (p: St, u: number, v: number, d = 0) => off(p, u, v, d);
/** Rows of a duct's outline from a to b (m along it), so wide; closer together where it turns. */
function* rows(i: number, a: number, b: number, w: number, h: number, step: number): Generator<St> { const l = DUCTS[i].line; for (let s = a; s < b - 0.01; s += step) yield post(l, s); yield post(l, b); void w; void h; }

/** The inside of duct i, lamps and gates. */
function* within(i: number, k: Kit, L: Lamps): Generator<void> {
  const S = STYLES[i], { line: l, gates } = DUCTS[i], P = [...rows(i, 0, l.long, 0, 0, 4)], sun = (s: number) => Math.max(smooth(10, -2, s), smooth(l.long - 14, l.long, s));
  k.rings(P.map((p) => S.ring(DUCT.w, DUCT.h).map(([u, v]) => at(p, u, v))), S.in, { mid: P.map((p) => p.o), in: true, set: (j) => { const q = sun(P[j].s); k.sun = q * 0.6; k.sky = Math.max(q, 0.05); }, v: P.map((p) => p.s) }); k.sun = 0; k.sky = 0.05; yield;
  // the lamps: what each duct is lit by
  for (let s = S.every / 2; s < l.long; s += S.every) {
    const p = post(l, s); if (gates.some((g) => Math.abs(g.s - s) < THICK + 2)) continue;
    if (i === 0) { L.add(at(p, 0, 6), S.hex, S.power, 24); for (const e of [-1, 1]) k.box(p, e * 8.05, e * 7.35, -7, 7, -0.7, 0.7, PALE, PALE, false); k.box(p, -7.4, 7.4, 6.3, 7.05, -0.7, 0.7, PALE); } // piers and beams under the slit
    if (i === 1) { L.add(at(p, 0, 3), S.hex, S.power, 26); for (const [d, q, m] of [[-0.9, 0.97, STEEL], [0.9, 0.97, STEEL]] as [number, number, Look][]) k.rings([d - 0.35, d + 0.35].map((z) => S.ring(DUCT.w * q, DUCT.h * q).map(([u, v]) => at(p, u, v, z))), () => m, { mid: [at(p, 0, 0, d - 0.35), at(p, 0, 0, d + 0.35)], in: true }); k.rings([-0.55, 0.55].map((z) => S.ring(DUCT.w * 0.985, DUCT.h * 0.985).map(([u, v]) => at(p, u, v, z))), (j) => (j < 10 ? lamp(S.hex, S.e) : null), { mid: [at(p, 0, 0, -0.55), at(p, 0, 0, 0.55)], in: true }); }
    if (i === 2) { L.add(at(p, 0, 5), 0xff7a48, S.power, 25); for (const e of [-1, 1]) { k.box(p, e * 5.3, e * 4.5, 6.35, 7, -3, 3, lamp(S.hex, S.e), DARK); k.box(p, e * 8.9, e * 8.2, -0.7, 0.7, -9, 9, YELLOW, YELLOW); } k.box(p, -5, 5, -7.05, -6.8, -0.8, 0.8, HAZARD); }
    if (i === 3) { L.add(at(p, 0, 4), S.hex, S.power, 25); for (const e of [-1, 1]) { k.box(p, e * 8.02, e * 7.7, -0.5, 0.1, -9.6, 9.6, lamp(S.hex, S.e), DARK); k.box(p, e * 6.9, e * 6.2, 5.2, 5.9, -9.6, 9.6, STEEL); } running(k, s * 0.05, 0x9fe4ff, 3, (m) => k.box(p, -0.35, 0.35, -7.05, -6.9, -4, 4, m)); }
  }
  yield; for (const g of gates) { gate(i, k, L, g); yield; }
}
/** A gate: what stands in the way (thick), stripes and a line of light round its hole, so that you see from far how you have to lie in it. */
function gate(i: number, k: Kit, L: Lamps, g: Stop): void {
  const S = STYLES[i], p = post(DUCTS[i].line, g.s), h = hole(asGate(g), 0), W = 9.3, H = 7.9, T = THICK, glow = lamp(g.kind === "shutter" ? 0xff5a30 : AMBER, 3.2); k.sun = 0; k.sky = 0.05;
  if (g.kind === "slot") for (const e of [-1, 1]) { const a = h.u + e * (h.w + 0.05), b = e * W; k.box(p, a, b, -H, H, -T, T, S.wall); k.box(p, a, a + e * 1.1, -H, H, -T - 0.25, -T, HAZARD); k.box(p, a, a + e * 0.28, -H, H, -T - 0.4, -T - 0.2, glow); }
  else if (g.kind === "ledge") for (const e of [-1, 1]) { const a = h.y + e * (h.h + 0.05), b = e * H, y0 = Math.min(a, b), y1 = Math.max(a, b); if (y1 - y0 < 0.4) continue; k.box(p, -W, W, y0, y1, -T, T, S.wall); const c = [Math.min(a, a + e * 1.1), Math.max(a, a + e * 1.1)]; k.box(p, -W, W, c[0], c[1], -T - 0.25, -T, HAZARD); const d = [Math.min(a, a + e * 0.28), Math.max(a, a + e * 0.28)]; k.box(p, -W, W, d[0], d[1], -T - 0.4, -T - 0.2, glow); }
  else { for (const e of [-1, 1]) { k.box(p, e * 6, e * W, -H, H, -T - 0.5, -T + 0.2, S.wall); k.box(p, e * 6, e * 6.9, -H, H, -T - 0.8, -T - 0.5, HAZARD); k.box(p, -W, W, e * H, e * 6.2, -T - 0.9, T, S.wall); } }
  L.add(at(p, h.u, h.y, -T - 4), g.kind === "shutter" ? 0xff7a48 : 0xffc070, 7, 20);
}
/** Outside: the shells, the bells, the pillars and the housings of the shutters. */
function* without(i: number, k: Kit): Generator<void> {
  const S = STYLES[i], { line: l, gates } = DUCTS[i], end = l.long - 12, P = [...rows(i, 12, end, 0, 0, 8)]; k.sun = k.sky = 1;
  k.rings(P.map((p) => S.ring(DUCT.w + 1.6, DUCT.h + 1.6).map(([u, v]) => at(p, u, v))), () => S.out, { mid: P.map((p) => p.o), v: P.map((p) => p.s) }); yield;
  for (let s = 30; s < l.long - 24; s += 22) { const p = post(l, s); k.rings([-0.8, 0.8].map((z) => S.ring(DUCT.w + 2.3, DUCT.h + 2.3).map(([u, v]) => at(p, u, v, z))), () => (i === 0 ? CONCRETE : DARK), { mid: [at(p, 0, 0, -0.8), at(p, 0, 0, 0.8)] }); for (const z of [-0.8, 0.8]) k.rings([1.5, 2.3].map((w) => S.ring(DUCT.w + w, DUCT.h + w).map(([u, v]) => at(p, u, v, z))), () => (i === 0 ? CONCRETE : DARK), { mid: [at(p, 0, 0, z - Math.sign(z)), at(p, 0, 0, z - Math.sign(z))] }); } yield;
  for (const g of gates) if (g.kind === "shutter") { const p = post(l, g.s); for (const e of [-1, 1]) { k.box(p, e * 8.6, e * HOUSING.w, -HOUSING.h, HOUSING.h, -HOUSING.long, HOUSING.long, S.out, STEEL); k.box(p, e * (HOUSING.w + 0.05), e * (HOUSING.w + 0.35), -4, 4, -2.6, 2.6, HAZARD); } }
  // the bell before its way in
  const p0 = post(l, 0), B = Array.from({ length: 9 }, (_, j) => (j / 8) * BELL.long), ring = (d: number, more: number) => { const [w, h] = bell(d); return S.ring(w + more, h + more).map(([u, v]) => at(p0, u, v, -d)); }, mid = B.map((d) => at(p0, 0, 0, -d));
  k.sun = 1; k.rings(B.map((d) => ring(d, 0)), () => (i === 3 ? GRAPHITE : S.out), { mid, in: true, set: (j) => { k.sky = 0.3 + 0.7 * (j / 8); } }); k.sky = 1; k.rings(B.map((d) => ring(d, 1.6)), () => S.out, { mid });
  { const d = BELL.long; k.rings([0, 1.6].map((w) => ring(d, w)), () => (i === 2 ? HAZARD : S.wall), { mid: [at(p0, 0, 0, -d + 1), at(p0, 0, 0, -d + 1)] }); k.rings([-0.1, 0.7].map((w) => ring(d + 0.12, w)), () => lamp(S.hex, 2.6), { mid: [at(p0, 0, 0, -d + 1), at(p0, 0, 0, -d + 1)] }); for (let j = 1; j < 4; j++) k.rings([0, 1.1].map((z) => ring(j * 8 + z, -0.12)), (q) => (q % 2 && i ? null : lamp(S.hex, 1.6)), { mid: [at(p0, 0, 0, -j * 8), at(p0, 0, 0, -j * 8 - 1.1)], in: true }); }
  for (const e of [-1, 1]) for (const z of [-6, -24]) { const [w] = bell(-z), q = at(p0, e * w * 0.6, 0, z), g = landAt(q[0], -q[2]); k.beam([q[0], g - 2, q[2]], [q[0], q[1] - bell(-z)[1] - 1, q[2]], 1.1, STEEL, 6); }
}
/** The long wall: a plate with the holes of the eight ends in it, a base, a cornice, and what stands on top. */
function* front(k: Kit): Generator<void> {
  const { z, thick, x0, x1, y0, y1 } = FRONT, holes = DUCTS.flatMap(({ line: l }) => { const a = l.at[0], b = l.at[l.at.length - 1]; return [[a.x, a.y], [b.x, b.y]]; }).sort((a, b) => a[0] - b[0]), w = DUCT.w + 0.95, h = DUCT.h + 0.05; k.sun = k.sky = 1; // (wide enough for the six-sided one)
  // both its faces, with the holes in them
  for (const [Z, side] of [[-z, 1], [-z - thick, -1]]) {
    const face = (a: number, b: number, c: number, d: number) => { if (b - a > 0.01 && d - c > 0.01) k.quad([a, c, Z], [b, c, Z], [b, d, Z], [a, d, Z], PALE, [0, 0, side], [a, c, b, c, b, d, a, d]); };
    let x = x0; for (const [X, Y] of holes) { face(x, X - w, y0, y1); face(X - w, X + w, y0, Y - h); face(X - w, X + w, Y + h, y1); x = X + w; } face(x, x1, y0, y1);
  }
  const p = stood(0, 0, z, 0); k.quad([x0, y1, -z], [x1, y1, -z], [x1, y1, -z - thick], [x0, y1, -z - thick], WORN, [0, 1, 0]); for (const [X, n] of [[x0, -1], [x1, 1]]) k.quad([X, y0, -z], [X, y1, -z], [X, y1, -z - thick], [X, y0, -z - thick], PALE, [n, 0, 0]); yield;
  k.box(p, x0 - 0.8, x1 + 0.8, y1 - 2.4, y1 + 1.2, -1.2, thick + 1.2, CONCRETE, WORN); { let a = x0; for (const [X, Y] of [...holes, [x1 + 20, 0]]) { const b = Math.min(x1, X - 12); if (b > a && (Y < 20 || X > x1)) { k.box(p, a, b, y0, -13, -1.4, 0, HAZARD, STEEL, false); a = X + 12; } } }
  for (const [X, Y] of holes) if (!DUCTS.some((d) => d.line.at[0].x === X)) { // a way out: a frame of red light, and the leaves behind it are shut
    const q = stood(X, Y, z, 0), w = DUCT.w; for (const e of [-1, 1]) { k.box(q, e * w, e * (w + 1.6), -h - 1.6, h + 1.6, -1.2, 0, DARK); k.box(q, -w, w, e > 0 ? h : -h - 1.6, e > 0 ? h + 1.6 : -h, -1.2, 0, DARK); k.box(q, e * w, e * (w + 0.35), -h, h, -1.4, -1.2, lamp(0xff3318, 2.2)); }
  }
  const xs = holes.map((q) => q[0]); for (let i = 0; i + 1 < xs.length; i++) { const X = (xs[i] + xs[i + 1]) / 2; if (xs[i + 1] - xs[i] < 34) continue; k.box(p, X - 2, X + 2, y0, y1 - 2.4, -2, 0, CONCRETE, CONCRETE, false); } yield;
  // on the roof: coolers, pipes
  for (let i = 0; i < 11; i++) { const X = x0 + 26 + i * 55 + (i % 3) * 6; k.box(p, X - 5, X + 5, y1 + 1.2, y1 + 5 + (i % 2) * 2, 4, 11, i % 2 ? LIGHT : GRAPHITE, STEEL, false); } for (const d of [9, 11.4]) k.beam([x0 + 10, y1 + 2.4, -z - d], [x1 - 10, y1 + 2.4, -z - d], 0.8, d > 10 ? RUST : LIGHT, 6);
}
/** A picture on a board: a hole, and a ship in it as it has to lie. m: its middle. */
function sign(k: Kit, m: P3, kind: Stop["kind"], h: number): void {
  const d: P3 = [0, 0, 1], q = (a: number, b: number, c: number, e: number, l: Look) => k.quad([m[0] + a, m[1] + c, m[2]], [m[0] + b, m[1] + c, m[2]], [m[0] + b, m[1] + e, m[2]], [m[0] + a, m[1] + e, m[2]], l, d), grey = look(0x8a8f94, K.lamp, 0.35), white = lamp(0xf4fbff, 2.6), w = h * 0.5, y = h * 0.5;
  if (kind === "slot") { q(-w, -h * 0.13, -y, y, grey); q(h * 0.13, w, -y, y, grey); q(-h * 0.035, h * 0.035, -h * 0.4, h * 0.4, white); q(-h * 0.1, 0, -h * 0.07, h * 0.07, white); }
  else if (kind === "ledge") { q(-w, w, -y, h * 0.1, grey); q(-h * 0.36, h * 0.36, h * 0.265, h * 0.335, white); q(-h * 0.07, h * 0.07, h * 0.3, h * 0.42, white); }
  else { q(-w, -h * 0.4, -y, y, grey); q(h * 0.4, w, -y, y, grey); for (const e of [-1, 1]) for (let j = 0; j < 2; j++) { const a = e * h * (0.17 + j * 0.12); k.quad([m[0] + a, m[1] - h * 0.42, m[2]], [m[0] + a + e * h * 0.05, m[1] - h * 0.42, m[2]], [m[0] + a + e * h * 0.05, m[1] - h * 0.16, m[2]], [m[0] + a, m[1] - h * 0.16, m[2]], lamp(0xff4a26, 2), d); } q(-h * 0.3, h * 0.3, h * 0.045, h * 0.115, white); q(-h * 0.07, h * 0.07, h * 0.08, h * 0.2, white); }
}
/** Where the boards hang: over each bell. */
const BOARD = { y: 35.4, w: 24.5, h: 6.8 };
function boards(k: Kit): void {
  DUCTS.forEach(({ line: l, gates }, i) => {
    const X = l.at[0].x, z = -FRONT.z, p = stood(X, BOARD.y, FRONT.z, 0); k.sun = k.sky = 1; k.box(p, -BOARD.w, BOARD.w, -BOARD.h, BOARD.h, -1.4, 0, DARK, STEEL); k.box(p, -BOARD.w, BOARD.w, BOARD.h, BOARD.h + 0.5, -1.7, 0, lamp(STYLES[i].hex, 2), STEEL);
    figures(k, [X - BOARD.w + 4.4, BOARD.y, z + 1.5], [1, 0, 0], [0, 1, 0], [0, 0, 1], String(i + 1), 8.6, lamp(0xf4fbff, 2.2));
    const kinds = [...new Set(gates.map((g) => g.kind))]; if (kinds.length === 1) sign(k, [X - BOARD.w + 14.6, BOARD.y, z + 1.5], kinds[0], 9.6); else kinds.forEach((q, j) => sign(k, [X - BOARD.w + 10.4 + j * 5.6, BOARD.y, z + 1.5], q, 5));
  });
}
/** The times' places: the best one for each duct, on its board. */
export const slate = (i: number): { m: P3; x: P3; y: P3; out: P3; h: number } => ({ m: [DUCTS[i].line.at[0].x + 11.4, BOARD.y, -FRONT.z + 1.5], x: [1, 0, 0], y: [0, 1, 0], out: [0, 0, 1], h: i === 3 ? 4.4 : 5 });
/** The mast and the ring of the great fan; its blades turn. */
function mast(k: Kit): void {
  const { x, z, hub, fan, thick, house, roof } = TOWER, g = landAt(x, z) - 4, c: P3 = [x, hub, -z]; k.sun = k.sky = 1;
  k.box(stood(x, 0, z, 0), -house, house, g, roof, -house, house, PALE, WORN, false); k.box(stood(x, 0, z, 0), -house - 0.6, house + 0.6, roof - 2, roof + 0.8, -house - 0.6, house + 0.6, CONCRETE, WORN);
  const side = (y: number) => 12.5 - 7.5 * clamp((y - roof) / (hub - 12 - roof)), top = hub - 4, n = 7; for (const a of [-1, 1]) for (const b of [-1, 1]) k.beam([x + a * 12.5, roof, -z + b * 12.5], [x + a * 5, top, -z + b * 5], 0.95, LIGHT, 4, 0.7);
  for (let i = 0; i < n; i++) { const y0 = roof + ((top - roof) * i) / n, y1 = roof + ((top - roof) * (i + 1)) / n, s0 = side(y0), s1 = side(y1); for (const q of [0, 1, 2, 3]) { const r = (u: number, y: number, s: number): P3 => (q === 0 ? [x + u * s, y, -z + s] : q === 1 ? [x + u * s, y, -z - s] : q === 2 ? [x + s, y, -z + u * s] : [x - s, y, -z + u * s]); k.beam(r(-1, y0, s0), r(1, y1, s1), 0.4, STEEL, 3); k.beam(r(1, y0, s0), r(-1, y1, s1), 0.4, STEEL, 3); k.beam(r(-1, y1, s1), r(1, y1, s1), 0.45, STEEL, 3); } }
  const R = 40, circle = (r: number, d: number): P3[] => Array.from({ length: R + 1 }, (_, i) => { const a = (i / R) * Math.PI * 2; return [x + Math.cos(a) * r, hub + Math.sin(a) * r, -z + d]; }), rows = [circle(fan - 3.4, -thick), circle(fan, -thick), circle(fan, thick), circle(fan - 3.4, thick), circle(fan - 3.4, -thick)], cs: P3[] = rows.map(() => c);
  k.rings([rows[1], rows[2]], () => LIGHT, { mid: [c, c] }); k.rings([rows[3], rows[4]], () => DARK, { mid: [c, c], in: true }); k.rings([rows[2], rows[3]], (j) => (j % 4 < 2 ? look(0xd8552a) : look(0xe9e4da)), { mid: [[x, hub, -z - 50], [x, hub, -z - 50]] }); k.rings([rows[0], rows[1]], (j) => (j % 4 < 2 ? look(0xd8552a) : look(0xe9e4da)), { mid: [[x, hub, -z + 50], [x, hub, -z + 50]] }); void cs;
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2; for (const d of [-thick + 1, thick - 1]) k.beam([x, hub, -z + d], [x + Math.cos(a) * (fan - 2), hub + Math.sin(a) * (fan - 2), -z + d], 0.8, STEEL, 4); } k.beam([x, hub, -z - thick], [x, hub, -z - 1], 4.6, GRAPHITE, 10); k.beam([x - 5, top, -z - 5], [x, hub, -z - 4], 1.4, STEEL, 4); k.beam([x + 5, top, -z - 5], [x, hub, -z - 4], 1.4, STEEL, 4);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; running(k, i * 0.52, AMBER, 6, (l) => k.beam([x + Math.cos(a) * (fan - 1.5), hub + Math.sin(a) * (fan - 1.5), -z + thick], [x + Math.cos(a) * (fan - 1.5), hub + Math.sin(a) * (fan - 1.5), -z + thick + 0.9], 0.9, l, 6)); }
  running(k, 1, 0xff3018, 7, (l) => k.beam([x, hub + fan, -z], [x, hub + fan + 2.4, -z], 1, l, 5));
}
/** The fan's blades, round (0, 0), looking along z. */
function blades(): Kit { const k = new Kit(500), n = 7; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, d: P3 = [Math.cos(a), Math.sin(a), 0], e: P3 = [-Math.sin(a), Math.cos(a), 0], q = (r: number, w: number, z: number): P3 => [d[0] * r + e[0] * w, d[1] * r + e[1] * w, z]; for (const o of [1, -1]) { k.quad(q(4, -1.6, 1.9), q(4, 1.6, -1.9), q(25, 3.6, -1.5), q(25, -3.6, 1.5), LIGHT, [0, 0, o]); k.quad(q(25, -3.6, 1.5), q(25, 3.6, -1.5), q(33.2, 3.6, -0.9), q(33.2, -3.6, 0.9), look(0xd8552a), [0, 0, o]); } } k.beam([0, 0, -2.6], [0, 0, 3.4], 4.4, DARK, 12, 3.2); k.beam([0, 0, 3.4], [0, 0, 5], 3.2, YELLOW, 12, 0.6); return k; }

export interface TestStand { group: THREE.Group; /** the parts of a duct's inside: shown when you are near its ends or in it */ update(sec: number, tick: number, eye: THREE.Vector3, co: Course | undefined): void }
export function* buildStand(): Generator<void, TestStand> {
  const group = new THREE.Group(), out = new Kit(20000), top = new Kit(6000), wm = works(), L = new Lamps(), add = (k: Kit, shade: boolean) => { const m = new THREE.Mesh(k.done(), wm); m.castShadow = m.receiveShadow = shade; group.add(m); return m; };
  for (let i = 0; i < 4; i++) yield* without(i, out); yield* front(out); boards(out); for (const [x, z, y] of LEGS) { const g = landAt(x, z) - 3; if (y - g < 2) continue; out.beam([x, g, -z], [x, y - 1.4, -z], 1.7, PALE, 8, 1.3); out.beam([x, y - 1.6, -z], [x, y + 0.6, -z], 1.7, CONCRETE, 8, 5); } yield;
  mast(top); lead(top, [[330, 236], [420, 420], [560, 640], [600, 760]], 42, AMBER, 12); add(out, true); add(top, true); yield;
  const inner: THREE.Mesh[] = []; for (let i = 0; i < 4; i++) { const k = new Kit(9000); yield* within(i, k, L); yield* k.bake(L); const m = add(k, false); m.receiveShadow = false; inner.push(m); yield; }
  const fan = add(blades(), true); fan.position.set(TOWER.x, TOWER.hub, -TOWER.z);
  // the leaves of the shutters and of the ways out, which slide; and over each shutter a light: green, there is room; red, there is none
  const doors = DUCTS.flatMap(({ line: l, gates }, duct) => [...gates.filter((g) => g.kind === "shutter").map((g) => ({ duct, g: g as Stop | null, p: post(l, g.s) })), { duct, g: null as Stop | null, p: post(l, l.long - 7) }]);
  const leaf = new Kit(200), at0: St = stood(0, 0, 0, 0); leaf.sun = 0.7; leaf.sky = 0.6; leaf.box(at0, 0, 9.4, -8.2, 8.2, -THICK + 0.4, THICK - 0.4, HAZARD, DARK); for (const y of [-5.4, 0, 5.4]) for (const e of [-1, 1]) leaf.box(at0, 1.5, 9.2, y - 0.5, y + 0.5, e > 0 ? THICK - 0.4 : -THICK + 0.1, e > 0 ? THICK - 0.1 : -THICK + 0.4, DARK, STEEL); for (const e of [-1, 1]) leaf.box(at0, 0, 0.3, -8.2, 8.2, e > 0 ? THICK - 0.4 : -THICK + 0.1, e > 0 ? THICK - 0.1 : -THICK + 0.4, lamp(0xff5a30, 2.4));
  const leaves = new THREE.InstancedMesh(leaf.done(), wm, doors.length * 2), bar = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.7, 0.3), new THREE.MeshBasicMaterial({ fog: false }), doors.length * 2); leaves.frustumCulled = bar.frustumCulled = false; group.add(leaves, bar);
  const M = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(), O = new THREE.Vector3(), GREEN = new THREE.Color(0.1, 2.4, 0.7), STOPS = new THREE.Color(3, 0.16, 0.06);
  return { group, update(sec, tick, eye, co) {
    fan.rotation.z = -sec * 1.1; const near = eye.x > 380 && eye.x < 1140 && -eye.z > 480 && -eye.z < 1160;
    inner.forEach((m, i) => { m.visible = co?.duct === i || (near && !(co && co.duct >= 0)); }); leaves.visible = near; bar.visible = near; if (!near) return;
    doors.forEach(({ duct, g, p }, i) => {
      const w = g ? hole(asGate(g), tick).w : co?.duct === duct ? 8.7 * smooth(p.s - 190, p.s - 110, co.s) : (co?.done === duct + 1 && tick - co.when < 240 ? 8.7 * (1 - clamp((tick - co.when - 60) / 120)) : 0);
      for (const e of [0, 1]) { const k = e ? 1 : -1; X.set(p.r[0] * k, 0, p.r[2] * k); Z.set(-p.f[0] * k, 0, -p.f[2] * k); O.set(p.o[0] + X.x * w, p.o[1], p.o[2] + X.z * w); M.makeBasis(X, Y, Z).setPosition(O); leaves.setMatrixAt(i * 2 + e, M); const q = off(p, 0, k * 5.75, -THICK - 1.05); X.set(p.r[0], 0, p.r[2]).multiplyScalar(w > 0.2 ? w * 2 : 1); Z.set(-p.f[0], 0, -p.f[2]); O.set(q[0], q[1], q[2]); M.makeBasis(X, Y, Z).setPosition(O); if (!g) M.makeScale(0, 0, 0); bar.setMatrixAt(i * 2 + e, M); bar.setColorAt(i * 2 + e, w > 2.4 ? GREEN : STOPS); }
    }); leaves.instanceMatrix.needsUpdate = bar.instanceMatrix.needsUpdate = true; if (bar.instanceColor) bar.instanceColor.needsUpdate = true;
  } };
}
