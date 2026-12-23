// waykit.ts — what the canyon run's gates (rungates.ts) and the test stand (stand.ts) are both built with: places along a line of
// the simulation as the kit wants them (trackkit.ts), times in figures of light, and masts of lamps that lead the way to them.
import { spot, type Line } from "../../sim/mission/line.ts";
import { landAt } from "../../sim/mission/terrain.ts";
import { DARK, type Kit, look, lamp, K, type Look, type P3, STEEL, type St } from "./trackkit.ts";

/** A place that looks along a heading (radians to the left of north), z to the north; as the kit's boxes want it. */
export const stood = (x: number, y: number, z: number, to: number): St => ({ s: 0, o: [x, y, -z], r: [Math.cos(to), 0, -Math.sin(to)], t: [Math.cos(to), 0, -Math.sin(to)], n: [0, 1, 0], f: [-Math.sin(to), 0, -Math.cos(to)], sun: 1, sky: 1 } as unknown as St);
/** So far along a line, looking along it, level. */
export const post = (l: Line, s: number): St => { const q = spot(l, s); return { ...stood(q.x, q.y, q.z, q.to), s }; };
export const neg = (v: P3): P3 => [-v[0], -v[1], -v[2]];
/** A lamp that lights up in turn with the others: a light that runs along them. at: when, in radians of its beat. */
export const running = (k: Kit, at: number, hex: number, e: number, f: (l: Look) => void) => { const was = k.ph; k.ph = at; f(look(hex, K.pulse, e)); k.ph = was; };

const SEG = [0b1110111, 0b0100100, 0b1011101, 0b1101101, 0b0101110, 0b1101011, 0b1111011, 0b0100101, 0b1111111, 0b1101111]; // bits: top, left up, right up, middle, left down, right down, bottom
/** Figures of seven strokes, a colon, a point, a dash; m: the middle, x to the right and y up as you read them. */
export function figures(k: Kit, m: P3, x: P3, y: P3, out: P3, text: string, h: number, l: Look): void {
  const w = h * 0.52, t = h * 0.13, gap = h * 0.3, wide = (c: string) => (c === ":" || c === "." ? t * 1.4 : w), at = (a: number, b: number): P3 => [m[0] + x[0] * a + y[0] * b, m[1] + x[1] * a + y[1] * b, m[2] + x[2] * a + y[2] * b], r = (a: number, b: number, W: number, H: number) => k.quad(at(a - W / 2, b - H / 2), at(a + W / 2, b - H / 2), at(a + W / 2, b + H / 2), at(a - W / 2, b + H / 2), l, out);
  let X = -[...text].reduce((n, c) => n + wide(c) + gap, -gap) / 2;
  for (const c of text) {
    const c0 = X + wide(c) / 2, a = w / 2 - t / 2, b = h / 4, L = w - t * 1.5, H = h / 2 - t * 0.95; X += wide(c) + gap;
    if (c === ":") { r(c0, h * 0.2, t * 1.3, t * 1.3); r(c0, -h * 0.2, t * 1.3, t * 1.3); continue; } if (c === ".") { r(c0, -h / 2 + t * 0.65, t * 1.3, t * 1.3); continue; }
    const q = c === "-" ? 8 : SEG[+c]; if (q & 1) r(c0, h / 2 - t / 2, L, t); if (q & 2) r(c0 - a, b, t, H); if (q & 4) r(c0 + a, b, t, H); if (q & 8) r(c0, 0, L, t); if (q & 16) r(c0 - a, -b, t, H); if (q & 32) r(c0 + a, -b, t, H); if (q & 64) r(c0, -h / 2 + t / 2, L, t);
  }
}
/** A row of lamps on masts over the plain, from place to place (x, z), a light running along it. */
export function lead(k: Kit, way: [number, number][], every: number, hex: number, side = 9): void {
  let n = 0; for (let i = 0; i + 1 < way.length; i++) { const [a, b] = way[i], [c, d] = way[i + 1], L = Math.hypot(c - a, d - b), to = Math.atan2(-(c - a), d - b); for (let s = 0; s < L; s += every) { n++; for (const e of [-1, 1]) { const x = a + ((c - a) * s) / L + Math.cos(to) * e * side, z = b + ((d - b) * s) / L + Math.sin(to) * e * side, y = landAt(x, z), p = stood(x, y, z, to); k.beam([x, y - 1, -z], [x, y + 5, -z], 0.28, STEEL, 3); k.box(p, -0.9, 0.9, 5, 5.7, -0.9, 0.9, DARK, DARK, false); k.beam([x, y + 5.7, -z], [x, y + 6.8, -z], 0.55, lamp(hex, 1.8), 5, 0.3); running(k, n * 0.7, hex, 5, (l) => k.beam([x, y + 6.8, -z], [x, y + 8, -z], 0.6, l, 5, 0.2)); } } }
}
/** Where a wall is, from a place to one side at its height: so many metres off, at most far. */
export function wallAt(x: number, y: number, z: number, dx: number, dz: number, far: number): number { let d = 2; while (d < far && landAt(x + dx * d, z + dz * d) < y) d += 2; return d; }
export { lamp };
