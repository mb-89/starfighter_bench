// trackroad.ts — the racing track's road: the banked ribbon with its marks, the rails, what carries it (piers, legs into the
// lake, brackets to the canyon's walls), arrows at the bends, gantries; and the way in: pylons, sheets of light, rows of lamps.
import { bit, GATE_B, LAP, OPEN, railed, surface } from "../../sim/mission/track.ts";
import { landAt, WATER } from "../../sim/mission/terrain.ts";
import { lakeAt } from "../../sim/mission/water.ts";
import { AMBER, clamp, CONCRETE, CYAN, DARK, GRAPHITE, HAZARD, inside, K, Kit, lamp, land, land as land0, LIGHT, look, material, mix, off, on, type P3, PALE, place, smooth, type St, STEEL, WARM, WORN, YELLOW, type Look, BLACK, sunAt } from "./trackkit.ts";

// ── the surface ──
/** uv: metres to the right, metres along; k: half its width, how it bends. All marks fade into an even tone where they get too fine, along the way also by how fast you go: they never flicker. */
export const road = () => material("road", /* glsl */ `
  float u = vU.x, s = vU.y, w = vK.x, be = vK.y, au = abs(u), e = w - au, fu = fwidth(u) + .012, fs = fwidth(s) + uV + .015, near = clamp(1.4 - fs*.12, 0., 1.);
  // graphite plates, 8 m long, three beside each other; rubbed lighter where everybody drives
  vec3 c = vec3(.040, .044, .052); c *= 1. + (th(vec3(floor(s/8.), floor(u*1.5/w + .5), 1.)) - .5)*.55*near; c *= .72 + .55*tn(vec3(u*.55, s*.021, 2.)) + .25*(tn(vec3(u*3.1, s*.05, 5.)) - .5)*near;
  c = mix(c, vec3(.076, .079, .085), .5*exp(-u*u/(w*w*.10))); c *= 1. - .62*bar(s, 8., .16, fs) - .5*line(au - w*.36 + .55, .05, fu); rough = .50 + .22*tn(vec3(u*.4, s*.06, 8.)); metal = .12;
  float bend = smoothstep(.0021, .0040, abs(be)), outer = sign(be)*u, A = smoothstep(GATEB + 400., GATEB + 460., s)*step(s, LAP - 30.), B = step(GATEB + 24., s)*smoothstep(GATEB + 215., GATEB + 185., s), way = max(A, B), run = ahead(s);
  // paint: bars in from both edges every 24 m, dashes, edge lines, blocks of amber along the edges
  vec3 pale = vec3(.56, .54, .49), amb = vec3(.78, .33, .035); float wear = .72 + .4*tn(vec3(u*.8, s*.5, 3.));
  float side = clamp((au - w*.44)/fu + .5, 0., 1.)*clamp((e - 3.1)/fu + .5, 0., 1.), cross1 = bar(s, 24., 1.9, fs)*side*(1. - way)*(1. - bend*step(0., outer)), dash = bar(s - 6., 24., 12., fs)*line(au - w*.36, .17, fu), edge = line(e - 2.35, .19, fu);
  c = mix(c, pale*wear, max(max(cross1*.85, dash*.8), edge*.9)); float kerb = clamp((1.5 - e)/fu + .5, 0., 1.); c = mix(c, mix(vec3(.020), amb*.9, bar(s, 24., 12., fs))*wear, kerb);
  // arrows across the outer half of a bend: they point to where it goes, whichever way you come
  float eo = w - outer, ds = abs(mod(s, 24.) - 12.), q = eo + .62*ds, arrow = bend*bar(s - 6.5, 24., 11., fs)*bar(q - .4, 4.4, 2.3, fu + .62*fs)*clamp((q - 4.)/fu, 0., 1.)*clamp((17.4 - q)/fu, 0., 1.)*step(3., eo)*(1. - way);
  c = mix(c, amb*wear, arrow); glow += AMB*arrow*(.28 + .5*run*step(.5, uMode));
  // the open ground: great arrows to the nearer gate
  float dir = B > 0. ? -1. : 1., Q = dir*s + au*.95, big = way*clamp((e - 3.)/fu, 0., 1.)*bar(Q, 48., 15., fs + .95*fu), rim1 = big - way*clamp((e - 3.9)/fu, 0., 1.)*bar(Q - .9, 48., 13.2, fs + .95*fu); c = mix(c, amb*wear, big*.92); glow += AMB*(big*(.10 + (1. - step(.5, uMode))*1.1*pow(1. - fract(Q/144. - uT*1.2), 5.)) + max(rim1, 0.)*.7);
  // the finishing line before each gate
  float D = s > LAP*.9 ? LAP - s : s - GATEB, ck = clamp((D - 13.)/fs + .5, 0., 1.)*clamp((25. - D)/fs + .5, 0., 1.)*clamp((e - 2.6)/fu, 0., 1.); if (ck > 0.) { float a = bar(u, 4., 2., fu), b = bar(D - 1., 4., 2., fs); c = mix(c, mix(vec3(.012), pale*1.15, a*b + (1. - a)*(1. - b)), ck); glow += vec3(.5, .8, 1.)*uFlash*ck; }
  // lamps set into it: down the middle and beside the edges; they light up one after the other, ahead of you
  float mid = bar(s - 4., 12., 3.4, fs)*line(u, .26, fu)*(1. - way), sl = bar(s - 10., 12., 2.2, fs)*line(e - 1.9, .16, fu); vec3 hue = mix(CYA, AMB, bend); glow += (CYA*mid*(.55 + 3.6*run) + hue*sl*(.5 + 4.2*run)) + (mid + sl + edge)*uFlash*vec3(1., 1.5, 1.8); c *= 1. - .8*max(mid, sl);
  diffuseColor.rgb = c;`);

/** Which side of a bend is outside: 1 right, −1 left, 0: no bend worth it. */
const outer = (b: { bend: number }, least = 1 / 420) => (Math.abs(b.bend) < least ? 0 : Math.sign(b.bend));

/** The surface, from place to place: goes into `top`; the slab under it, rails and aprons into `k`. */
export function* ribbon(P: St[], top: Kit, k: Kit): Generator<void, void> {
  const c: Look = { c: [0.2, 0.2, 0.2], k: 0, e: 0 }, C = [-1, -0.5, 0, 0.5, 1]; let was: number[] = [];
  for (const p of P) { top.by(p); c.k = p.b.w; c.e = p.b.bend; const row = C.map((q) => top.vert(on(p, p.b.w * q, 0), p.n[0], p.n[1], p.n[2], p.b.w * q, p.s, c)); if (was.length) for (let i = 0; i < 4; i++) { top.tri(was[i], was[i + 1], row[i + 1]); top.tri(was[i], row[i + 1], row[i]); } was = row; }
  const v = P.map((p) => p.s), set = (i: number) => k.by(P[i]); yield;
  k.rings(P.map((p) => { const w = p.b.w; return [on(p, w + 1.1, -0.5), on(p, w + 0.5, -1.4), on(p, w * 0.5, -2.2), on(p, -w * 0.5, -2.2), on(p, -w - 0.5, -1.4), on(p, -w - 1.1, -0.5)]; }), (j) => (j === 2 ? GRAPHITE : DARK), { mid: P.map((p) => on(p, 0, -0.7)), set, v }); yield;
  // the rails: a kerb of concrete, the strip of energy, a cap of steel. On the open ground none: a sloping apron
  const RAIL = [[0, -0.05], [0.3, 0.65], [0.3, 1.25], [0.12, 1.4], [0.5, 1.68], [1.05, 1.55], [1.2, -0.55]], strip = look(0xffffff, K.strip), RL = [CONCRETE, strip, DARK, LIGHT, STEEL, STEEL];
  let run: St[] = []; const flush = (r: boolean) => {
    const Q = run; if (Q.length > 1) for (const s of [1, -1]) {
      const v = Q.map((p) => p.s), set = (i: number) => k.by(Q[i]);
      if (r) {
        k.rings(Q.map((p) => RAIL.map(([a, h]) => on(p, s * (p.b.w + a), h))), (j) => RL[j], { mid: Q.map((p) => on(p, s * (p.b.w + 0.65), 0.75)), set, v, e: (i) => (outer(Q[i].b, 0.0021) === s ? smooth(0.0021, 0.004, Math.abs(Q[i].b.bend)) : 0) });
        for (const p of Q) if (p.s % 8 === 0) { k.by(p); k.beam(on(p, s * (p.b.w + 1.35), -1.2), on(p, s * (p.b.w + 1.15), 1.52), 0.26, p.s % 48 === 0 ? YELLOW : STEEL, 3); }
      } else {
        const rows = Q.map((p) => { const w = p.b.w, y = -Math.sin(p.b.bank) * w * s; return [off(p, s * w, y), off(p, s * (w + 1.2), y - 0.05), off(p, s * (w + 3.4), y - 0.75), off(p, s * (w + 6), y - 3.5)]; }); // (the ground comes up to it: nothing to run into)
        k.rings(rows, (j) => [HAZARD, PALE, WORN][j], { mid: Q.map((p) => off(p, 0, -60)), set, v });
        for (const p of Q) if (p.s % 16 === 0) { k.by(p); k.ph = p.s; const l = look(0xffffff, K.run, 2.4), a = p.b.w + 0.35, h = -Math.sin(p.b.bank) * p.b.w * s; k.box(p, s * a, s * (a + 0.7), h - 0.3, h + 0.07, -0.9, 0.9, l, l, false); k.ph = 0; }
      }
    }
    run = [];
  };
  let is = railed(P[0].s + 1); for (const p of P) { run.push(p); const r = railed(p.s + 1); if (r !== is) { flush(is); is = r; run.push(p); } if (run.length === 28) { flush(is); run.push(p); yield; } } flush(is);
}

// ── what carries it ──
export function* carry(P: St[], k: Kit): Generator<void, void> {
  let last = -1e3, n = 0;
  for (const p of P) {
    const d = inside(p.s), w = p.b.w, y = p.o[1], hall = d > 0 && p.s > 336 && p.s < 632; if ((d > -6 && !hall) || !railed(p.s) || p.s % 8) continue;
    const land = (p: St, u: number) => (hall ? WATER - 12 : land0(p, u)), a = land(p, -w * 0.55), b = land(p, w * 0.55), low = y - Math.min(a, b); if (p.s - last < (low > 14 ? 40 : 24)) continue; last = p.s; k.by(p); if (++n % 12 === 0) yield;
    const x = w * 0.55, hy = (s: number) => surface(p.b, s * x) - y - 1.7;
    if (low < 13) { for (const s of [-1, 1]) { const g = land(p, s * x) - y; if (hy(s) - g < 0.7) continue; k.box(p, s * x - 1.5, s * x + 1.5, g - 1, hy(s) + 0.6, -1, 1, CONCRETE, CONCRETE, false); k.box(p, s * x - 2.8, s * x + 2.8, g - 1, g + 0.7, -2.2, 2.2, WORN, WORN, false); } continue; }
    // in the canyon: brackets where a wall is near, else long legs, down into the water
    k.beam(off(p, -x - 3, hy(-1) - 1.2), off(p, x + 3, hy(1) - 1.2), 1.5, STEEL);
    for (const s of [-1, 1]) {
      let q = 0; for (let t = w + 4; t < w + 44; t += 3) if (land(p, s * t) > y - 6) { q = t; break; } const e = hy(s) - 1.2;
      if (q) { let f = q; const Y = -26; for (let t = w * 0.6; t < q + 2; t += 3) if (land(p, s * t) > y + Y) { f = t; break; } k.beam(off(p, s * x, e), off(p, s * (q + 5), e - 2), 1.2, GRAPHITE); k.beam(off(p, s * (x + 2), e - 0.5), off(p, s * (f + 4), Y), 1.05, STEEL); k.beam(off(p, s * mix(x, q, 0.55), e - 1), off(p, s * mix(x + 2, f + 4, 0.5), (e + Y) / 2), 0.55, STEEL); k.box(p, s * (q - 1.5), s * (q + 7), e - 6, e + 2, -3.4, 3.4, CONCRETE); k.box(p, s * (f - 0.5), s * (f + 7), Y - 4, Y + 3.6, -3.2, 3.2, WORN); }
      else { const X = s * (x + 1 + low * 0.09), g = Math.min(land(p, X) - y, 0) - 2, at = off(p, X, 0), wet = Math.max(hall ? WATER : lakeAt(at[0], -at[2]), -1e4) - y; for (const z of [-3.6, 3.6]) k.beam(off(p, s * x, e, z), off(p, X, g, z * 1.4), 0.95, GRAPHITE, 6, 1.25); for (let h = e - 7, i = 0; h > g + 4; h -= 11, i++) { const t = (e - h) / (e - g), u = mix(s * x, X, t), z = 3.6 * (1 + 0.4 * t); k.beam(off(p, u, h, -z), off(p, u, h, z), 0.45, STEEL); k.beam(off(p, u, h, i % 2 ? -z : z), off(p, mix(u, X, 11 / (h - g + 11)), h - 10, i % 2 ? z : -z), 0.35, STEEL); } if (wet > g) { k.box(p, X - 4.4, X + 4.4, wet - 2, wet + 1.7, -8.6, 8.6, CONCRETE, PALE, false); k.ph = p.s * 0.05; for (const z of [-8.2, 8.2]) k.box(p, X - 0.4, X + 0.4, wet + 1.7, wet + 2.5, z - 0.4, z + 0.4, look(0xff4030, K.pulse, 2.4), look(0xff4030, K.pulse, 2.4), false); k.ph = 0; } }
    }
  }
}

// ── arrows and gantries ──
const SEG = [0b1110111, 0b0100100, 0b1011101, 0b1101101, 0b0101110, 0b1101011, 0b1111011, 0b0100101, 0b1111111, 0b1101111]; // bits: top, left up, right up, middle, left down, right down, bottom
/** Figures of seven strokes, as a stencil leaves them; their middle at m, x to the right and y up as you read them. */
export function figures(k: Kit, m: P3, x: P3, y: P3, out: P3, text: string, h: number, l: Look): void {
  const w = h * 0.52, t = h * 0.13, step = w + h * 0.3, at = (a: number, b: number): P3 => [m[0] + x[0] * a + y[0] * b, m[1] + x[1] * a + y[1] * b, m[2] + x[2] * a + y[2] * b], r = (a: number, b: number, W: number, H: number) => k.quad(at(a - W / 2, b - H / 2), at(a + W / 2, b - H / 2), at(a + W / 2, b + H / 2), at(a - W / 2, b + H / 2), l, out);
  [...text].forEach((c, i) => { const q = SEG[+c], X = (i - (text.length - 1) / 2) * step, a = w / 2 - t / 2, b = h / 4, L = w - t * 1.5, H = h / 2 - t * 0.95; if (q & 1) r(X, h / 2 - t / 2, L, t); if (q & 2) r(X - a, b, t, H); if (q & 4) r(X + a, b, t, H); if (q & 8) r(X, 0, L, t); if (q & 16) r(X - a, -b, t, H); if (q & 32) r(X + a, -b, t, H); if (q & 64) r(X, -h / 2 + t / 2, L, t); });
}
/** Boards on the outside of the bends, the same from both sides; gantries over the road. */
export function* signs(P: St[], k: Kit, gantries: [number, string][]): Generator<void, void> {
  let n = 0; const board = look(0xffffff, K.board), neg = (v: P3): P3 => [-v[0], -v[1], -v[2]];
  for (const p of P) {
    const o = outer(p.b), d = inside(p.s); if (p.s % 24 || !o || Math.abs(d) < 26 || (d > 0 && (d < 230 || p.s > 1200)) || !railed(p.s) || (p.s > HAIR[0] - 175 && p.s < HAIR[1] + 175)) continue; if (++n % 14 === 0) yield; k.by(p);
    const w = p.b.w, a = w + 1.7, b = w + (d > 0 ? 7 : 9.5), y = (h: number) => h - Math.sin(p.b.bank) * o * w, A = off(p, o * b, y(2.6)), B = off(p, o * a, y(2.6)), C = off(p, o * a, y(5.8)), D = off(p, o * b, y(5.8)), z = (v: P3, q: number): P3 => [v[0] + p.f[0] * q, v[1], v[2] + p.f[2] * q];
    k.quad(z(A, -0.25), z(B, -0.25), z(C, -0.25), z(D, -0.25), board, neg(p.f), [-1, -1, 1, -1, 1, 1, -1, 1]); k.quad(z(A, 0.25), z(B, 0.25), z(C, 0.25), z(D, 0.25), board, p.f, [-1, -1, 1, -1, 1, 1, -1, 1]);
    const e = (q: P3, r: P3, u: P3) => k.quad(z(q, -0.25), z(r, -0.25), z(r, 0.25), z(q, 0.25), STEEL, u); e(D, C, [0, 1, 0]); e(A, B, [0, -1, 0]); e(B, C, p.r); for (const u of [a + 1, b - 1]) k.beam(off(p, o * u, y(-2.2)), off(p, o * u, y(3)), 0.24, STEEL, 3); k.beam(off(p, o * (w - 1), y(-1.9)), off(p, o * b, y(-2)), 0.4, DARK);
  }
  for (const [s, text] of gantries) {
    if (s < P[0].s || s >= P[P.length - 1].s) continue; const p = place(s), q = P.find((a) => a.s >= s)!; k.by(q); const w = p.b.w, W = w + 6.5, T = 21.5 + Math.abs(Math.sin(p.b.bank)) * w * 0.9; yield;
    for (const e of [-1, 1]) { const g = Math.max(land(p, e * (W + 2)) - p.o[1] - 1, -7 - Math.abs(Math.sin(p.b.bank) * w)), y0 = -Math.sin(p.b.bank) * w * e; for (const z of [-1.5, 1.5]) k.beam(off(p, e * (W + 2), g, z * 1.6), off(p, e * W, T, z), 0.75, GRAPHITE, 4, 0.55); for (let h = 0; h < 4; h++) k.beam(off(p, e * (W + 1.6 - h * 0.4), h * (T - 1) / 4 - 1, h % 2 ? 1.7 : -1.7), off(p, e * (W + 1.2 - h * 0.4), (h + 1) * (T - 1) / 4 - 1, h % 2 ? -1.7 : 1.7), 0.26, STEEL, 3); k.beam(off(p, e * (w - 2), y0 - 1.7), off(p, e * (W + 2), y0 - 1.9), 0.9, DARK); if (g > land(p, e * (W + 2)) - p.o[1]) { k.beam(off(p, e * (W + 2), g + 0.6), off(p, e * (w - 5), y0 - 2.2), 0.5, STEEL); k.box(p, e * (W + 2) - 1.3, e * (W + 2) + 1.3, g - 0.6, g + 0.8, -3.4, 3.4, GRAPHITE); } k.ph = s; k.box(p, e * (W - 0.85), e * (W - 0.6), 3, T - 1, -0.35, 0.35, look(0xffffff, K.run, 2.2)); k.ph = 0; }
    k.box(p, -W - 1, W + 1, T, T + 2.6, -1.9, 1.9, GRAPHITE, STEEL); k.ph = s; for (const z of [-1.6, 1.6]) k.box(p, -w, w, T - 0.35, T - 0.02, z - 0.2, z + 0.2, look(0xffffff, K.run, 2.2)); k.ph = 0;
    for (const z of [-1, 1]) { const f: P3 = z < 0 ? neg(p.f) : p.f, r: P3 = z < 0 ? p.r : neg(p.r); k.box(p, -7, 7, T + 2.6, T + 8.2, z < 0 ? -0.5 : 0.1, z < 0 ? -0.1 : 0.5, DARK, STEEL); figures(k, off(p, 0, T + 5.4, z * 0.62), r, [0, 1, 0], f, text, 4, lamp(WARM, 1.25)); for (const u of [-1, 1]) k.quad(off(p, u * 9, T + 0.4, z * 1.95), off(p, u * (w + 4), T + 0.4, z * 1.95), off(p, u * (w + 4), T + 2.2, z * 1.95), off(p, u * 9, T + 2.2, z * 1.95), HAZARD, f); }
  }
}

// ── the hairpin before gate B: here one has to brake ──
/** From where to where: the tight left-hander after the canyon. */
const HAIR = ((): [number, number] => { let a = 0, b = 0; for (let s = 3440; s < GATE_B; s += 4) if (bit(s).bend > 1 / 135) { a ||= s; b = s; } return [a, b]; })();
/** A lit wall of arrows on its outside, folded, so that each way sees its own arrows; boards 150, 100, 50 metres before it, from both sides. */
export function* hairpin(P: St[], of: (s: number) => Kit): Generator<void, void> {
  const board = look(0xffffff, K.board), e = 1, N = Math.round((HAIR[1] - HAIR[0] + 40) / 11), at = (i: number) => { const p = place(HAIR[0] - 20 + i * 11 / 2), y = -Math.sin(p.b.bank) * e * p.b.w; return { p, y }; }, near = (s: number) => P.find((q) => q.s >= s)!;
  for (let i = 0; i < N; i++) {
    const a = at(2 * i), m = at(2 * i + 1), b = at(2 * i + 2), k = of(m.p.s), v = (q: typeof a, u: number, y: number) => off(q.p, e * (q.p.b.w + u), q.y + y), mid = m.p; k.by(near(mid.s));
    for (const [q, n] of [[a, [-mid.f[0], 0, -mid.f[2]]], [b, mid.f]] as [typeof a, P3][]) { k.quad(v(q, 5.4, 1.8), v(m, 2.2, 1.8), v(m, 2.2, 7.6), v(q, 5.4, 7.6), board, n, [-1, -1, 1, -1, 1, 1, -1, 1]); k.quad(v(q, 5.4, -3), v(m, 2.2, -3), v(m, 2.2, 1.8), v(q, 5.4, 1.8), CONCRETE, n); }
    k.quad(v(a, 5.4, 7.6), v(m, 2.2, 7.6), v(b, 5.4, 7.6), v(b, 7, 7.6), STEEL, [0, 1, 0]); k.quad(v(a, 5.4, -3), v(b, 5.4, -3), v(b, 5.4, 7.6), v(a, 5.4, 7.6), DARK, mid.r); k.ph = mid.s; k.beam(v(m, 2, 0.4), v(m, 2, 8.4), 0.26, look(0xffffff, K.run, 2.8), 4); k.ph = 0; if (i % 8 === 7) yield;
  }
  for (const [s0, dir] of [[HAIR[0], -1], [HAIR[1], 1]]) for (const [d, text] of [[150, "150"], [100, "100"], [50, "50"]] as const) {
    const p = place(s0 + dir * d), k = of(p.s), n: P3 = dir < 0 ? [-p.f[0], 0, -p.f[2]] : p.f, r: P3 = dir < 0 ? p.r : [-p.r[0], 0, -p.r[2]], bars = d / 50; k.by(near(p.s));
    for (const e of [-1, 1]) { const w = p.b.w, y = -Math.sin(p.b.bank) * e * w, u = e * (w + 6.4), g = land(p, u) - p.o[1], z = dir * 0.36; for (const q of [-3, 3]) k.beam(off(p, u + q, Math.min(g, y) - 1), off(p, u + q, y + 11), 0.34, STEEL, 4); k.box(p, u - 4.6, u + 4.6, y + 3, y + 11.4, -0.3, 0.3, DARK, STEEL); figures(k, off(p, u, y + 8.6, z), r, [0, 1, 0], n, text, 3.6, lamp(0xfff2dc, 1.9)); for (let i = 0; i < bars; i++) k.quad(off(p, u - 4, y + 3.5 + i * 0.95, z), off(p, u + 4, y + 3.5 + i * 0.95, z), off(p, u + 4, y + 4.1 + i * 0.95, z), off(p, u - 4, y + 4.1 + i * 0.95, z), lamp(0xff3a22, 2.1), n); }
  }
}

// ── the way in ──
/** Sheets of light: k 0: a sail that runs down to the road, 1: a beam into the sky, 2: a lamp's cone. uv: across, along. */
const sheet = (hex: number, kind: number, e: number) => look(hex, kind, e);
/** From far away: here is the gate. Pylons to both sides, nearer and lower the closer it gets, with sails of light down to the road; rows of lamps that converge; posts that show the height; arrows on the sand. */
export function* approach(k: Kit, air: Kit): Generator<void, void> {
  const S0 = OPEN.from + 440, S1 = LAP - 60, up: P3 = [0, 1, 0]; k.sky = 1; air.ph = 0;
  for (let i = 0; i < 6; i++) {
    const t = i / 5, s = mix(S0 + 20, S1 - 60, 1 - (1 - t) ** 1.15), p = place(s), w = p.b.w, D = mix(44, 12, t), H = mix(62, 34, t), X = w + D, l = look(0xffffff, K.run, 2.6);
    for (const e of [-1, 1]) {
      const g = land(p, e * X) - p.o[1]; k.sun = sunAt(...off(p, e * X, H * 0.5)); const c = (u: number, y: number, z: number) => off(p, e * u, y, z);
      k.box(p, e * (X - 5), e * (X + 5), g - 3, g + 1.6, -7, 7, CONCRETE, WORN, false); k.wedge([c(X - 1.6, g, -4.6), c(X + 3.4, g, -4.6), c(X + 3.4, g, 4.6), c(X - 1.6, g, 4.6)], [c(X - 3.6, H, -1.3), c(X - 2.2, H, -1.3), c(X - 2.2, H, 1.3), c(X - 3.6, H, 1.3)], GRAPHITE);
      k.wedge([c(X + 3, g, -0.8), c(X + 9, g, -0.8), c(X + 9, g, 0.8), c(X + 3, g, 0.8)], [c(X - 2.1, H * 0.72, -0.5), c(X - 1.5, H * 0.72, -0.5), c(X - 1.5, H * 0.72, 0.5), c(X - 2.1, H * 0.72, 0.5)], STEEL);
      for (let j = 0; j < 7; j++) { const a = (j + 0.25) / 7, b = (j + 0.8) / 7, x = (q: number) => X - 1.75 - 2 * q, y = (q: number) => mix(g, H, q); k.ph = s - 40 + j * 7; for (const z of [-1, 1]) { const za = z * (mix(4.6, 1.3, a) + 0.12), zb = z * (mix(4.6, 1.3, b) + 0.12); k.quad(c(x(a) + 0.3, y(a), za), c(x(a) + 1.5, y(a), za), c(x(b) + 1.2, y(b), zb), c(x(b) + 0.3, y(b), zb), l, z < 0 ? [-p.f[0], 0, -p.f[2]] : p.f); } k.quad(c(x(a), y(a), -0.7), c(x(a), y(a), 0.7), c(x(b), y(b), 0.7), c(x(b), y(b), -0.7), l, [-p.r[0] * e, 0, -p.r[2] * e]); }
      k.ph = i; k.box(p, e * (X - 3.4), e * (X - 2.4), H, H + 1, -0.5, 0.5, look(0xff4030, K.pulse, 3), undefined, false); k.ph = 0;
      // the sail: from the pylon's top down to the road's edge
      const q = sheet(0xffb04a, 0, 0.5); air.quad(c(w + 1.5, 0.8, 0), c(X - 2, g + 2, 0), c(X - 3.4, H, 0), c(X - 5.4, H, 0), q, up, [0, 0, 1, 0, 1, 1, 0.86, 1]);
    }
    yield;
  }
  // rows of lamps on masts, from far outside to the road's edge; they run towards the gate
  for (const e of [-1, 1]) for (let s = OPEN.from + 300; s < S1 - 20; s += 24) {
    const p = place(s), t = clamp((s - OPEN.from - 300) / (S1 - OPEN.from - 340)), u = e * (p.b.w + mix(112, 6.5, 1 - (1 - t) ** 1.6)), g = land(p, u) - p.o[1], h = Math.max(g + 2.4, 0.6); k.sun = sunAt(...off(p, u, h)); k.beam(off(p, u, g - 1), off(p, u, h), 0.22, STEEL, 3); k.ph = s; const l = look(0xffffff, K.run, 3); k.box(p, u - 0.9, u + 0.9, h, h + 0.8, -0.9, 0.9, l, l, false); k.ph = 0;
  }
  yield;
  // posts that show how high: a band every 3 m, a bright one where a glider's back is
  for (let s = S0 + 48; s < S1; s += 48) { const p = place(s); for (const e of [-1, 1]) { const u = e * (p.b.w + 4.4), g = land(p, u) - p.o[1]; k.sun = sunAt(...off(p, u, 6)); k.beam(off(p, u, g - 1), off(p, u, 0), 0.5, CONCRETE); for (let j = 0; j < 5; j++) k.beam(off(p, u, j * 3), off(p, u, j * 3 + 2.6), 0.3, j % 2 ? BLACK : YELLOW, 4); k.box(p, u - 0.5, u + 0.5, 2.65, 3, -0.5, 0.5, lamp(CYAN, 2)); k.box(p, u - 0.5, u + 0.5, 14.6, 15.4, -0.5, 0.5, lamp(AMBER, 2.2)); } }
  yield;
  // three great arrows on the sand, before it begins: painted on it, in pieces that follow the ground
  for (let i = 0; i < 3; i++) for (const e of [-1, 1]) for (let j = 0; j < 10; j++) {
    const x = 610 + i * 46, at = (a: number, d: number, h: number): P3 => { const X = x - a * 0.9 + d, z = 306 + e * a; return [X, Math.max(landAt(X, z), landAt(X + 2, z), landAt(X - 2, z), landAt(X, z + 2), landAt(X, z - 2)) + h, -z]; }, a = j * 4.1, b = a + 4.1; k.sun = sunAt(x, landAt(x, 306) + 1, -306); k.sky = 1;
    for (const [d0, d1, h, l] of [[0, 7, 0.1, look(0xc98a24)], [7, 13.4, 0.1, look(0xc98a24)], [13.4, 14.8, 0.14, look(0xffffff, K.run, 2.6)]] as const) { k.ph = GATE_B + 400 + i * 46; k.quad(at(a, d0, h), at(b, d0, h), at(b, d1, h), at(a, d1, h), l, up); k.ph = 0; }
  }
  // a beam into the sky over each gate
  for (const [s, hex] of [[LAP - 4, 0xffb04a], [GATE_B - 4, 0x9fe2ff]] as const) { const p = place(s), A = s > GATE_B; for (const e of [-1, 1]) for (const r of [p.r, p.f]) { const a = off(p, e * 60, 38), v = (u: number, y: number): P3 => [a[0] + r[0] * u, a[1] + y, a[2] + r[2] * u], q = A ? 2.6 : 1.4; air.quad(v(-q, 0), v(q, 0), v(q * 5, A ? 420 : 220), v(-q * 5, A ? 420 : 220), sheet(hex, 1, A ? 0.85 : 0.38), up, [0, 0, 1, 0, 1, 1, 0, 1]); } }
}
