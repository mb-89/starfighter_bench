// trackroad.ts — the racing track's roads under the ground: the banked ribbons with their marks, the rails, what carries them,
// arrows at the bends (in the colour of what each asks), the soft noses where two roads part, and where a road ends in the air.
import { along, bit, branch, cave, MAIN, railed, RIBBON, type Ribbon, ribbonOf, type Split, SPLITS, surface } from "../../sim/mission/track.ts";
import { ASK, beside, clear, CONCRETE, CYAN, DARK, GRAPHITE, HAZARD, HUE, K, Kit, type Lamps, lamp, LIGHT, look, type Look, material, mix, off, on, type P3, place, type St, STEEL, WARM, YELLOW } from "./trackkit.ts";

const ROADS: Ribbon[] = [MAIN, ...SPLITS.map((q) => q.ribbon)];
/** What is asked at s: 0 nothing, else as ASK says. */
export const asks = (s: number): number => { for (const q of SPLITS) if (ribbonOf(s) === q.ribbon) for (const b of q.bends) if (s > b.from - 12 && s < b.to + 12) return ASK[b.ask]; return 0; };

/** Whether another road runs close below this place (an underpass). */
const over = (b: Ribbon["bits"][number], id: number): boolean => { for (const r of ROADS) { if (r.id === id) continue; for (let i = 0; i < r.bits.length; i += 3) { const q = r.bits[i], h = b.y - q.y; if (h > 7 && h < 60 && Math.hypot(q.x - b.x, q.z - b.z) < q.w * 0.75) return true; } } return false; };
/** Straights high over the cave's floor that are a grating as well: from, to. */
const DEEP = [[2456, 2640], [11104, 11328], [13224, 13400], [21616, 21848], [22960, 23104], [32536, 32800], [33328, 33456]];
let nets: [number, number][] | null = null;
/** Whether the road is a steel grating at s (F-Zero GX has them: you see through it from above and from below): wherever one road runs over another, and on DEEP. */
export function grated(s: number): boolean {
  if (!nets) { nets = DEEP.map(([a, b]) => [a, b]); for (const r of ROADS) { const R = r.id * RIBBON; let a = -1, z = -1; const end = () => { if (a >= 0) nets!.push([a - 24, z + 24]); a = -1; }; for (let t = 0; t < r.length; t += 8) { if (!cave(R + t) && !place(R + t).fork && over(bit(R + t), r.id)) { if (a < 0) a = R + t; z = R + t; } else if (R + t - z > 56) end(); } end(); } }
  return nets.some(([a, b]) => s >= a && s < b);
}

// ── the surface ──
/** uv: metres to the right, metres along; k: half its width, how it bends, which ribbon; colour: whether its left and its right edge are open here (another road goes on), and what is asked (in quarters). All marks fade into an even tone where they get too fine, along the way also by how fast you go: they never flicker. */
export const road = (grate = false) => material("road" + grate, /* glsl */ `
  float u = vU.x, s = vU.y, w = vK.x, be = vK.y, id = floor(vK.z + .5), g = s + id*1e4, au = abs(u), e = w - au, fu = fwidth(u) + .012, fs = fwidth(s) + uV + .015, near = clamp(1.4 - fs*.12, 0., 1.), open = smoothstep(.3, .7, u < 0. ? vC.r : vC.g), shut = 1. - open, ask = floor(pow(max(vC.b, 0.), .4545)*4. + .5);
  // graphite plates, 8 m long, three beside each other; rubbed lighter where everybody drives
  vec3 c = vec3(.044, .048, .057); c *= 1. + (th(vec3(floor(s/8.), floor(u*1.5/w + .5), 1. + id)) - .5)*.55*near; c *= .72 + .55*tn(vec3(u*.55, s*.021, 2.)) + .25*(tn(vec3(u*3.1, s*.05, 5.)) - .5)*near;
  c = mix(c, vec3(.080, .083, .090), .5*exp(-u*u/(w*w*.10))); c *= 1. - .62*bar(s, 8., .16, fs) - .5*line(au - w*.36 + .55, .05, fu); rough = .50 + .22*tn(vec3(u*.4, s*.06, 8.)); metal = .12;
  float bend = smoothstep(.0028, .0036, abs(be)), outer = sign(be)*u, run = ahead(g), end = id < .5 ? 1e4 : (id < 1.5 ? LEN.x : id < 2.5 ? LEN.y : LEN.z) - s, jump = step(end, 120.);
  // paint: bars in from both edges every 24 m, dashes, edge lines, blocks of colour along the edges; where another road goes on beside it only a thin row of points
  vec3 pale = vec3(.56, .54, .49), col = hue(ask, s), pnt = mix(vec3(.60, .60, .58), col, step(.5, ask))*.72; float wear = .72 + .4*tn(vec3(u*.8, s*.5, 3.));
  float side = clamp((au - w*.44)/fu + .5, 0., 1.)*clamp((e - 3.1)/fu + .5, 0., 1.), cross1 = bar(s, 24., 1.9, fs)*side*(1. - bend*step(0., outer))*shut*(1. - jump), dash = bar(s - 6., 24., 12., fs)*line(au - w*.36, .17, fu)*(1. - jump), edge = line(e - 2.35, .19, fu)*shut, soft = open*line(e - 1.2, .22, fu)*bar(s, 6., 3., fs);
  c = mix(c, pale*wear, max(max(cross1*.85, dash*.8), max(edge*.9, soft*.8))); float kerb = clamp((1.5 - e)/fu + .5, 0., 1.)*shut; c = mix(c, mix(vec3(.020), pnt, bar(s, 24., 12., fs))*wear, kerb);
  // arrows across the outer half of a bend: they point to where it goes, whichever way you come
  float eo = w - outer, ds = abs(mod(s, 24.) - 12.), q = eo + .62*ds, arrow = bend*bar(s - 6.5, 24., 11., fs)*bar(q - .4, 4.4, 2.3, fu + .62*fs)*clamp((q - 4.)/fu, 0., 1.)*clamp((w*.62 - q)/fu, 0., 1.)*step(3., eo)*shut*(1. - jump);
  c = mix(c, pnt*wear, arrow); glow += col*arrow*(.30 + .6*run);
  // where it ends in the air: great arrows to the edge, faster and faster; and the edge itself
  if (jump > .5) { float a = s - end*0. + au*.9, big = clamp((e - 3.)/fu, 0., 1.)*bar(a, 20., 8., fs + .9*fu); c = mix(c, vec3(.8, .75, .6)*wear, big*.8); glow += hue(id, s)*big*(id > 2.5 ? .35 : 1.)*(.25 + 1.5*pow(max(0., 1. - fract(a/60. - uT*2.2)), 4.)); glow += vec3(1., .9, .7)*1.5*line(end - 1.5, .7, fs)*step(3., e); }
  // and where one comes down from it: a field of bars, framed, in the colour of the road above
  for (int i = 0; i < 3; i++) { vec4 z = LAND[i]; float l = g - z.x, v = u - z.y; if (l < 20. || l > 190. || abs(v) > z.z + 1.) continue; vec3 h = hue(z.w, s); float in1 = clamp((z.z - abs(v))/fu + .5, 0., 1.)*clamp((l - 24.)/fs, 0., 1.)*clamp((186. - l)/fs, 0., 1.), bars = in1*bar(l + abs(v)*.5, 18., 4., fs + .5*fu)*(1. - .8*smoothstep(90., 186., l)), rim = in1*line(z.z - abs(v) - .5, .35, fu); c = mix(c, h*.55*wear, max(bars*.75, rim)); glow += h*(bars*.16 + rim*.7); }
  // lamps set into it: down the middle and beside the edges; they light up one after the other, ahead of you
  float mid = bar(s - 4., 12., 3.4, fs)*line(u, .26, fu)*(1. - jump), sl = bar(s - 10., 12., 2.2, fs)*line(e - 1.9, .16, fu)*shut; vec3 tint = ask < .5 ? CYA : col; glow += CYA*mid*(.55 + 3.6*run) + tint*sl*(.6 + 4.2*run) + (mid + sl + edge)*uFlash*vec3(1., 1.5, 1.8); c *= 1. - .8*max(mid, sl);
  ${grate ? `// a grating: bars both ways, stronger ones at the plates' seams; painted and lit things lie on solid plate. How much of it is steel, evenly: so it turns into a veil far off and at speed
  float net = 1. - (1. - bar(u + .17, 1.5, .34, fu))*(1. - bar(s + .15, 1.5, .30, fs)), ribs = max(bar(s + .45, 8., .9, fs), line(au - w*.36, .55, fu)), plate = max(clamp((3.1 - e)/fu + .5, 0., 1.), line(u, .75, fu)*(1. - jump));
  float paint = max(max(arrow, cross1), jump > .5 ? clamp((e - 3.)/fu, 0., 1.)*bar(s + au*.9, 20., 8., fs + .9*fu) : 0.); c = mix(c, vec3(.15, .16, .17), .75*(1. - max(max(paint, plate), dash)));
  if (!gl_FrontFacing) { c *= .7; glow *= .25; } diffuseColor.a = max(max(net, ribs), max(paint, plate));` : ""}
  diffuseColor.rgb = c;`, { clear: grate, pars: `const vec3 LEN = vec3(${SPLITS.map((q) => q.ribbon.length.toFixed(1)).join()}); const vec4 LAND[3] = vec4[3](${SPLITS.map((q) => { const r = q.ribbon, b = r.bits[r.bits.length - 1], m = along(b.x, b.z, q.land); return `vec4(${m.s.toFixed(1)}, ${m.u.toFixed(1)}, 11., ${q.ribbon.id.toFixed(1)})`; }).join()});` });

/** Which side of a bend is outside: 1 right, −1 left, 0: no bend worth it. */
const outer = (b: { bend: number }, least = 1 / 420) => (Math.abs(b.bend) < least ? 0 : Math.sign(b.bend));
/** What there is of a road at a place: from a to b (metres to the right), and whether that is an edge with a rail or the other road goes on there. */
interface Row { p: St; a: number; b: number; la: boolean; lb: boolean }
function row(p: St): Row | null {
  const w = p.b.w, o: Row = { p, a: -w, b: w, la: true, lb: true };
  if (p.fork) {
    const e = -p.fork.side, D = (u: number) => beside(p, u).d, inn = D(e * w), out = D(-e * w); if (out < 0.4) return null; // (e: the side the main road is on)
    if (inn < 0) { let x = e * w, y = -e * w; for (let i = 0; i < 14; i++) { const m = (x + y) / 2; if (D(m) < 0) x = m; else y = m; } if (e > 0) { o.b = y; o.lb = false; } else { o.a = y; o.la = false; } }
  } else if (p.s < RIBBON) { const q = branch(p.s); if (q && p.s >= q.at) for (const e of [-1, 1]) { const m = along(p.b.x + p.b.fz * e * w, p.b.z - p.b.fx * e * w, q.ribbon.id * RIBBON + p.s - q.at), d = m.s - q.ribbon.id * RIBBON; if (e === q.side && d > 1 && Math.abs(m.u) < bit(m.s).w - 0.05) { if (e < 0) o.la = false; else o.lb = false; } } }
  return o;
}
const RAIL = [[0, -0.05], [0.3, 0.6], [0.3, 1.25], [0.45, 1.62], [1.1, 1.5], [1.2, -0.7]], RL = [CONCRETE, look(0xffffff, K.strip), LIGHT, STEEL, STEEL];
/** The road, from place to place: its surface goes into `full`, or `net` where it is a grating; what is under it and the rails into `k`. */
export function* ribbon(P: St[], full: Kit, net: Kit, k: Kit): Generator<void, void> {
  if (!P.length) return; const id = ribbonOf(P[0].s).id, R = id * RIBBON; k.ph = R; full.ph = net.ph = id; let top = full;
  let was: number[] = [], ask = -1, run: Row[] = [], n = 0;
  /** Under a grating: a girder along each edge, two between, and a bar across at every seam. */
  const girders = (Q: Row[]) => {
    const v = Q.map((r) => r.p.s - R), set = (i: number) => k.by(Q[i].p); for (const e of [-1, 1]) k.rings(Q.map((r) => { const u = e < 0 ? r.a : r.b, o = (e < 0 ? r.la : r.lb) ? 1.15 : 0; return [on(r.p, u + e * o, -0.65), on(r.p, u - e * 0.9, -1.9), on(r.p, u - e * 2.4, -1.9), on(r.p, u - e * 3.1, -0.06)]; }), () => DARK, { mid: Q.map((r) => on(r.p, (e < 0 ? r.a : r.b) - e * 1.2, -0.7)), set, v });
    Q.forEach(({ p, a, b }, i) => { k.by(p); if (i + 1 < Q.length) for (const e of [-0.36, 0.36]) k.beam(on(p, e * p.b.w, -0.6), on(Q[i + 1].p, e * Q[i + 1].p.b.w, -0.6), 0.42, GRAPHITE); if ((p.s - R) % 8 === 0 && (i || Q.length < 2)) k.beam(on(p, a + 2.4, -0.55), on(p, b - 2.4, -0.55), 0.34, GRAPHITE); });
  };
  const flush = () => {
    const Q = run; run = []; if (Q.length < 2) return; const v = Q.map((r) => r.p.s - R), set = (i: number) => k.by(Q[i].p);
    if (top === net) girders(Q); else k.rings(Q.map(({ p, a, b, la, lb }) => { const c = (a + b) / 2, h = (b - a) / 2; return [on(p, b + (lb ? 1.15 : 0), -0.65), on(p, c + h * 0.55, -2.3), on(p, c - h * 0.55, -2.3), on(p, a - (la ? 1.15 : 0), -0.65)]; }), (j) => (j === 1 ? GRAPHITE : DARK), { mid: Q.map((r) => on(r.p, (r.a + r.b) / 2, -0.7)), set, v });
    for (const s of [-1, 1]) { let A = -1; for (let i = 0; i <= Q.length; i++) { const is = i < Q.length && (s < 0 ? Q[i].la : Q[i].lb); if (is && A < 0) A = i; if (!is && A >= 0) { if (i - A > 1) rail(k, Q.slice(A, i).map((r) => r.p), s); A = -1; } } }
  };
  for (const p of P) {
    const r = row(p); if (!r) { flush(); was = []; continue; } const q = asks(p.s), kind = grated(p.s) ? net : full, turn = kind !== top, c: Look = { c: [r.la ? 0 : 1, r.lb ? 0 : 1, q / 4], k: p.b.w, e: p.b.bend }; full.by(p); net.by(p);
    const put = () => { const o: number[] = []; for (let i = 0; i < 5; i++) { const u = mix(r.a, r.b, i / 4); o.push(top.vert(on(p, u, 0), p.n[0], p.n[1], p.n[2], u, p.s - R, c)); } return o; };
    if (turn) { if (was.length) { const c1 = c.c[2]; c.c[2] = ask / 4; const a = put(); for (let i = 0; i < 4; i++) { top.tri(was[i], was[i + 1], a[i + 1]); top.tri(was[i], a[i + 1], a[i]); } c.c[2] = c1; run.push(r); } flush(); was = []; top = kind; }
    if (was.length && q !== ask) { const c1 = c.c[2]; c.c[2] = ask / 4; const a = put(); for (let i = 0; i < 4; i++) { top.tri(was[i], was[i + 1], a[i + 1]); top.tri(was[i], a[i + 1], a[i]); } c.c[2] = c1; was = []; }
    const o = put(); if (was.length) for (let i = 0; i < 4; i++) { top.tri(was[i], was[i + 1], o[i + 1]); top.tri(was[i], o[i + 1], o[i]); } was = o; ask = q; run.push(r); if (run.length === 24) { flush(); run.push(r); yield; } if (++n % 60 === 0) yield;
  }
  flush(); k.ph = 0;
}
/** The rail on one side: a kerb of concrete, the strip of light, a cap of steel. */
export function rail(k: Kit, Q: St[], s: number): void {
  const R = ribbonOf(Q[0].s).id * RIBBON; k.ph = R; k.rings(Q.map((p) => RAIL.map(([a, h]) => on(p, s * (p.b.w + a), h))), (j) => RL[j], { mid: Q.map((p) => on(p, s * (p.b.w + 0.7), 0.5)), set: (i) => k.by(Q[i]), v: Q.map((p) => p.s - R), e: (i) => asks(Q[i].s) });
  for (const p of Q) if ((p.s - R) % 16 === 0 && clear(p, s * (p.b.w + 1.4), surface(p.b, s * p.b.w) - p.b.y)) { k.by(p); k.beam(on(p, s * (p.b.w + 1.4), -1.3), on(p, s * (p.b.w + 1.2), 1.5), 0.28, (p.s - R) % 48 === 0 ? YELLOW : STEEL, 3); } k.ph = 0;
}

// ── what carries it ──
/** Whether something else passes below a place (or right beside it), no more than `deep` metres under it. */
function busy(x: number, z: number, y: number, deep: number, own: number, s: number): boolean {
  for (const r of ROADS) for (let i = 0; i < r.bits.length; i += 3) { const b = r.bits[i], d = (b.x - x) ** 2 + (b.z - z) ** 2; if (d < (b.w + 13) ** 2 && b.y < y + 4 && b.y > y - deep - 25 && !(r.id === own && Math.abs(i * 4 - s) < 60)) return true; } return false;
}
/** Where the cave's floor is under a place (x, y, z of the world), or null: none found. */
export type Foot = (x: number, y: number, z: number) => number | null;
/** Masts under it, forked at the top, that stand on the cave's floor wherever that is; none where another road lies below. And lamps on arms over its edge, by turns left and right. */
export function* carry(P: St[], k: Kit, L: Lamps, foot: Foot): Generator<void, void> {
  if (!P.length) return; const id = ribbonOf(P[0].s).id, R = id * RIBBON; let last = -1e3, lit = -1e3, n = 0, e = 1;
  for (const p of P) {
    const s = p.s - R, w = p.b.w; if (cave(p.s) || s % 8) continue; 
    if (s % 24 === 0 && over(p.b, id)) { k.by(p); for (const q of [-0.72, 0.72]) { const y = surface(p.b, q * w) - p.b.y; k.box(p, q * w - 0.3, q * w + 0.3, y - 1.5, y - 1.1, -4, 4, lamp(WARM, 2.2)); L.add(off(p, q * w, y - 4), WARM, 1.5, 52); } } // light for the road below
    if (s - last >= 72 && !(id && p.fork && beside(p, 0).d < 30)) { const F = foot(p.b.x, p.b.y, p.b.z), D = F === null ? 48 : p.b.y - F; if (!busy(p.b.x, p.b.z, p.b.y, D, id, s)) {
      last = s; k.by(p); const x = w * 0.62, hy = (q: number) => surface(p.b, q * x) - p.b.y - 2.2, y0 = Math.min(hy(-1), hy(1)) - 11;
      k.beam(off(p, -x - 2, hy(-1) - 0.5), off(p, x + 2, hy(1) - 0.5), 0.9, STEEL); for (const q of [-1, 1]) k.beam(off(p, q * x, hy(q) - 0.6), off(p, q * 0.9, y0), 0.75, GRAPHITE, 4, 1.1); if (D > 5 - y0) { const r = 1.5 + D * 0.014; k.beam(off(p, 0, y0 + 1.5), off(p, 0, -D - 5), 1.5, GRAPHITE, 6, r); if (F !== null) { k.beam(off(p, 0, -D + 3.5), off(p, 0, -D + 1.2), r + 0.7, DARK, 8, r + 2.4); k.beam(off(p, 0, -D + 1.2), off(p, 0, -D - 6), r + 2.4, CONCRETE, 8, r + 3); } k.ph = p.s; k.box(p, -1.7, 1.7, y0 - 3.4, y0 - 2.8, -1.7, 1.7, look(id ? HUE[id] : CYAN, K.run, 2)); k.ph = 0; }
    } }
    if (s - lit >= (id ? 56 : 48) && (!id || s < ribbonOf(p.s).length - 60)) { lit = s; e = -e; k.by(p); const fk = id ? p.fork : branch(p.s), a = fk ? (id ? fk.side : -fk.side) : (asks(p.s) > 1 ? -outer(p.b, 1 / 200) : outer(p.b, 1 / 200)) || e; const y = surface(p.b, a * (w + 2)) - p.b.y; if ([0, 5, 9].some((h) => !clear(p, a * (w + 2), y + h)) || !clear(p, a * (w - 4), y + 10, 3)) continue; const c = off(p, a * (w - 3.4), y + 10.4); k.beam(off(p, a * (w + 2), y - 1.2), off(p, a * (w + 2), y + 9), 0.26, STEEL, 3, 0.18); k.beam(off(p, a * (w + 2), y + 9), off(p, a * (w - 2), y + 10.6), 0.18, STEEL, 3); k.box(p, a * (w - 5), a * (w - 1.6), y + 10.4, y + 10.8, -0.7, 0.7, DARK, DARK, false); k.quad(off(p, a * (w - 4.8), y + 10.36, -0.55), off(p, a * (w - 1.8), y + 10.36, -0.55), off(p, a * (w - 1.8), y + 10.36, 0.55), off(p, a * (w - 4.8), y + 10.36, 0.55), lamp(WARM, 2.4), [0, -1, 0]); L.add([c[0], c[1] - 0.8, c[2]], 0xffe6c4, 1.7, 62); }
    if (++n % 40 === 0) yield;
  }
}

// ── arrows and figures ──
const SEG = [0b1110111, 0b0100100, 0b1011101, 0b1101101, 0b0101110, 0b1101011, 0b1111011, 0b0100101, 0b1111111, 0b1101111]; // bits: top, left up, right up, middle, left down, right down, bottom
/** Figures of seven strokes, as a stencil leaves them; their middle at m, x to the right and y up as you read them. */
export function figures(k: Kit, m: P3, x: P3, y: P3, out: P3, text: string, h: number, l: Look): void {
  const w = h * 0.52, t = h * 0.13, step = w + h * 0.3, at = (a: number, b: number): P3 => [m[0] + x[0] * a + y[0] * b, m[1] + x[1] * a + y[1] * b, m[2] + x[2] * a + y[2] * b], r = (a: number, b: number, W: number, H: number) => k.quad(at(a - W / 2, b - H / 2), at(a + W / 2, b - H / 2), at(a + W / 2, b + H / 2), at(a - W / 2, b + H / 2), l, out);
  [...text].forEach((c, i) => { const q = SEG[+c], X = (i - (text.length - 1) / 2) * step, a = w / 2 - t / 2, b = h / 4, L = w - t * 1.5, H = h / 2 - t * 0.95; if (q & 1) r(X, h / 2 - t / 2, L, t); if (q & 2) r(X - a, b, t, H); if (q & 4) r(X + a, b, t, H); if (q & 8) r(X, 0, L, t); if (q & 16) r(X - a, -b, t, H); if (q & 32) r(X + a, -b, t, H); if (q & 64) r(X, -h / 2 + t / 2, L, t); });
}
const neg = (v: P3): P3 => [-v[0], -v[1], -v[2]];
/** Boards on the outside of the blue bends, the same from both sides, in the colour of what is asked. */
export function* signs(P: St[], k: Kit): Generator<void, void> {
  if (!P.length) return; const R = ribbonOf(P[0].s).id * RIBBON; let n = 0;
  for (const p of P) {
    const o = outer(p.b), q = asks(p.s); if ((p.s - R) % 24 || !o || q > 1 || cave(p.s) || !railed(p.s) || p.fork) continue; if (++n % 12 === 0) yield; k.by(p); const r = row(p); if (!r || !(o < 0 ? r.la : r.lb) || !clear(p, o * (p.b.w + 5), surface(p.b, o * p.b.w) - p.b.y + 2, 4.5)) continue;
    const board = look(0xffffff, K.board, q), w = p.b.w, a = w + 1.7, b = w + 8.5, y = (h: number) => h - Math.sin(p.b.bank) * o * w, z = (u: number, h: number, d: number) => off(p, o * u, y(h), d); k.ph = p.s - R;
    k.quad(z(b, 2.4, -0.25), z(a, 2.4, -0.25), z(a, 5.4, -0.25), z(b, 5.4, -0.25), board, neg(p.f), [-1, -1, 1, -1, 1, 1, -1, 1]); k.quad(z(b, 2.4, 0.25), z(a, 2.4, 0.25), z(a, 5.4, 0.25), z(b, 5.4, 0.25), board, p.f, [-1, -1, 1, -1, 1, 1, -1, 1]); k.ph = 0;
    k.quad(z(b, 5.4, -0.25), z(a, 5.4, -0.25), z(a, 5.4, 0.25), z(b, 5.4, 0.25), STEEL, [0, 1, 0]); for (const u of [a + 1, b - 1]) k.beam(z(u, -2, 0), z(u, 2.6, 0), 0.24, STEEL, 3); k.beam(z(w - 1, -1.9, 0), z(b, -2, 0), 0.4, DARK);
  }
}
/** Where more is asked than the stick: a lit wall of arrows round the outside, folded, so that each way sees its own; before a bend to brake for, boards that count down to it. */
export function* walls(q: Split, of: (s: number) => Kit, L: Lamps): Generator<void, void> {
  const R = q.ribbon.id * RIBBON; let was = R;
  for (const bend of q.bends) {
    const a0 = ASK[bend.ask]; if (a0 > 1) {
      const e = Math.sign(bend.turn), board = look(0xffffff, K.board, a0), N = Math.round((bend.to - bend.from + 36) / 10), at = (i: number) => { const p = place(bend.from - 18 + i * 5); p.sun = p.sky = 0; return { p, y: surface(p.b, e * p.b.w) - p.b.y }; };
      for (let i = 0; i < N; i++) {
        const a = at(2 * i), m = at(2 * i + 1), b = at(2 * i + 2), k = of(m.p.s), v = (q: typeof a, u: number, y: number) => off(q.p, e * (q.p.b.w + u), q.y + y), f = m.p.f; k.sun = k.sky = 0; k.ph = a0 === 4 ? (i % 2) * 48 * 0.5 + 1 : 0;
        for (const [c, n] of [[a, neg(f)], [b, f]] as [typeof a, P3][]) k.quad(v(c, 5, 1.9), v(m, 2, 1.9), v(m, 2, 6.4), v(c, 5, 6.4), board, n, [-1, -1, 1, -1, 1, 1, -1, 1]); k.ph = 0;
        k.quad(v(a, 5, 6.4), v(m, 2, 6.4), v(b, 5, 6.4), v(b, 6.4, 6.4), STEEL, [0, 1, 0]); k.quad(v(a, 5.1, 0.4), v(b, 5.1, 0.4), v(b, 5.1, 6.4), v(a, 5.1, 6.4), DARK, m.p.r.map((x) => x * e) as P3); k.beam(v(a, 1, -1.8), v(a, 5.4, 1.9), 0.3, STEEL, 3); if (i % 4 === 2) L.add(v(m, -2, 5), HUE[a0], 0.9, 40); if (i % 8 === 7) yield;
      }
    }
    if (a0 > 2) for (const [d, text] of [[150, "150"], [100, "100"], [50, "50"]] as const) {
      const s = bend.from - d; if (s < was + 20) continue; const p = place(s), k = of(s), n = neg(p.f); k.sun = k.sky = 0; for (const e of [-1, 1]) { const y = surface(p.b, e * p.b.w) - p.b.y, u = e * (p.b.w + 5.6); if (!clear(p, u, y, 4.5)) continue; for (const x of [-2.6, 2.6]) k.beam(off(p, u + x, y - 2), off(p, u + x, y + 8), 0.28, STEEL, 3); k.beam(off(p, e * (p.b.w - 1), y - 2), off(p, u + e * 3, y - 2), 0.4, DARK); k.box(p, u - 4, u + 4, y + 2.2, y + 9.4, -0.25, 0.25, DARK, STEEL); figures(k, off(p, u, y + 6.9, -0.32), p.r, [0, 1, 0], n, text, 3.2, lamp(0xfff2dc, 1.9)); for (let i = 0; i < d / 50; i++) k.quad(off(p, u - 3.5, y + 2.6 + i * 0.85, -0.32), off(p, u + 3.5, y + 2.6 + i * 0.85, -0.32), off(p, u + 3.5, y + 3.15 + i * 0.85, -0.32), off(p, u - 3.5, y + 3.15 + i * 0.85, -0.32), lamp(HUE[3], 2.1), n); }
    }
    was = bend.to; yield;
  }
}
/** The soft nose where two roads part, and the edge in the air where the practice road ends. */
export function* ends(q: Split, of: (s: number) => Kit, L: Lamps): Generator<void, void> {
  const R = q.ribbon.id * RIBBON, hue = q.ribbon.id, e = q.side; let s = R + 100; for (; s < R + 400; s += 2) { const p = place(s); if (beside(p, -e * (p.b.w + 1.3)).d > 1.4 + 1.2) break; }
  // rows of soft barrels, more of them the wider the gap, and arrows to both sides over them
  for (let i = 0; i < 4; i++) { const p = place(s + i * 4), gap = beside(p, -e * p.b.w).d, m = -e * (p.b.w + gap / 2), y = on(p, -e * p.b.w, 0)[1] - p.o[1], k = of(p.s), n = Math.max(1, Math.floor((gap - 2) / 2.6)); k.sun = k.sky = 0; for (let j = 0; j < n; j++) { const u = m + (j - (n - 1) / 2) * 2.6; k.beam(off(p, u, y - 1.2), off(p, u, y + 2.2), 1.25, i % 2 ? YELLOW : look(0xc8c4ba), 7); k.beam(off(p, u, y + 2.2), off(p, u, y + 2.5), 1.25, DARK, 7, 0.1); k.beam(off(p, u, y + 0.6), off(p, u, y + 1.3), 1.32, lamp(HUE[hue], 1.2), 7); } }
  { const p = place(s + 18), gap = beside(p, -e * p.b.w).d, m = -e * (p.b.w + gap / 2), y = on(p, -e * p.b.w, 0)[1] - p.o[1], k = of(p.s), n = neg(p.f), H = 4.6; k.sun = k.sky = 0; k.box(p, m - 6.4, m + 6.4, y + 3.2, y + 3.6 + H, 0, 0.5, DARK, STEEL); for (const d of [-1, 1]) { k.quad(off(p, m + d * 0.2, y + 3.4, -0.1), off(p, m + d * 6.2, y + 3.4, -0.1), off(p, m + d * 6.2, y + 3.4 + H, -0.1), off(p, m + d * 0.2, y + 3.4 + H, -0.1), look(0xffffff, K.board, d === e ? hue : 0), n, [-1, -1, 1, -1, 1, 1, -1, 1]); k.beam(off(p, m + d * 2.2, y - 2.5), off(p, m + d * 2.2, y + 3.4), 0.4, STEEL, 4); } k.box(p, m - 3.4, m + 3.4, y - 3, y - 0.8, -3, 5, HAZARD); L.add(off(p, m, y + 5, -8), WARM, 1.6, 50); } yield;
  // the edge: a lip of steel with a bright line, hazard below, arrows that point down at both sides
  const p = place(R + q.ribbon.length), k = of(p.s), w = p.b.w; k.sun = k.sky = 0; k.box(p, -w - 0.9, w + 0.9, -2.4, 0.02, 0, 1.4, HAZARD, STEEL); k.quad(off(p, -w, -0.9, 1.46), off(p, w, -0.9, 1.46), off(p, w, -0.35, 1.46), off(p, -w, -0.35, 1.46), lamp(HUE[hue], 2.4), p.f); k.quad(off(p, -w, 0.05, 0.2), off(p, w, 0.05, 0.2), off(p, w, 0.05, 0.9), off(p, -w, 0.05, 0.9), lamp(0xfff0d0, 2.2), [0, 1, 0]);
  for (const d of [-1, 1]) { const u = d * (w + 4.2); if (!clear(p, u, 2, 3)) continue; k.box(p, u - 2.3, u + 2.3, -1.5, 9.4, 0.1, 0.5, DARK, STEEL); for (const [z, n] of [[0, neg(p.f)], [0.6, p.f]] as [number, P3][]) k.quad(off(p, u - 2, 9, z), off(p, u - 2, -1, z), off(p, u + 2, -1, z), off(p, u + 2, 9, z), look(0xffffff, K.board, hue), n, [-1, -1, 1, -1, 1, 1, -1, 1]); k.beam(off(p, d * (w - 1), -1.6), off(p, u + d * 2, -1.6), 0.5, STEEL); L.add(off(p, u, 6, -4), HUE[hue], 1.4, 50); } L.add(off(p, 0, -6, 30), HUE[hue], 1.5, 70);
  yield;
}
