// tasks.ts — what is measured: how the machine answers the stick (no person), and how well a person can do things with it (people.ts).
import { type Course, type Craft, type See, DT } from "./craft.ts";
import { hands, ideal, type Person, wander } from "./people.ts";

export type Axis = "x" | "y";
const DEG = 180 / Math.PI, of = (s: See, k: "nose" | "path" | "view", a: Axis) => (a === "x" ? s[k] : s[`${k}Y`]);
export interface Answer { /** the fastest it turns, held (rad/s) */ rate: number; /** until the nose begins to turn, and until its way does (s, a tenth of the full rate) */ nose: number; way: number; /** until its way turns at 63 % of the full rate (s) */ rise: number; /** by how much it is faster at first than it stays (share) */ over: number;
  /** let go: how far it still turns, as time at the full rate (s); until it has stopped (s); how far it swings back (share of the turn) */ coast: number; stop: number; back: number; /** how far the view is behind its way (s) */ view: number; slide: number; /** the speed left after it */ kept: number }
/** The stick over at once, held, and let go. */
export function answer(make: () => Craft, amp = 1, a: Axis = "x", lean = false, held = 1.1): Answer {
  const c = make(), n = Math.round(held / DT), N: number[] = [], W: number[] = [], V: number[] = []; let v0 = 0, v1 = 0, slide = 0; const s0 = c.see();
  for (let i = 0; i < n + 168; i++) { const s = c.see(); if (!i) v0 = s.v; if (i === n) v1 = s.v; N.push(of(s, "nose", a) - of(s0, "nose", a)); W.push(of(s, "path", a) - of(s0, "path", a)); V.push(of(s, "view", a) - of(s0, "view", a)); if (i < n) slide = Math.max(slide, Math.abs(of(s, "nose", a) - of(s, "path", a))); const on = i < n ? amp : 0; c.act({ x: a === "x" ? on : 0, y: a === "y" ? on : 0, lean: lean && i < n }); }
  const e = Math.sign(amp), D = (q: number[], i: number) => (e * (q[Math.min(q.length - 1, i + 2)] - q[Math.max(0, i - 2)])) / (4 * DT), rate = (e * (W[n - 1] - W[n - 31])) / (30 * DT), first = (q: number[], k: number) => { for (let i = 0; i < n; i++) if (D(q, i) >= k * rate) return i * DT; return held; };
  let top = 0, end = W.length - 1; for (let i = 0; i < n; i++) top = Math.max(top, D(W, i)); while (end > n && Math.abs(D(W, end)) < 0.1 * rate) end--; const best = Math.max(...W.map((q) => q * e)), last = W[W.length - 1] * e; let lag = 0; for (let i = n - 30; i < n; i++) lag += (e * (W[i] - V[i])) / 30;
  return { rate, nose: first(N, 0.1), way: first(W, 0.1), rise: first(W, 0.63), over: Math.max(0, top / rate - 1), coast: (best - W[n] * e) / rate, stop: (end - n) * DT, back: Math.max(0, best - last) / best, view: lag / rate, slide, kept: v1 / v0 };
}
/** The stick to and fro, ever quicker: the bandwidth (rad/s) of its nose, where a person who follows by eye gets into trouble, and the phase delay (s). As in ADS-33E, figure 6, for a machine that turns as fast as the stick is over. */
export function sweep(make: () => Craft, a: Axis = "x", amp = 0.35, k: "nose" | "path" = "nose"): { band: number; delay: number } {
  const W = [1, 1.5, 2.2, 3.2, 4.5, 6.5, 9, 13, 18], P: number[] = [], G: number[] = []; let last = -90;
  for (const w of W) {
    const c = make(), T = (2 * Math.PI) / w, pre = Math.round(Math.max(0.6, Math.ceil(0.8 / T) * T) / DT), n = Math.round((Math.max(1, Math.ceil(1 / T)) * T) / DT); const S = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], B = [0, 0, 0, 0];
    for (let i = 0; i < pre + n; i++) { const q = of(c.see(), k, a), t = i * DT; if (i >= pre) { const f = [Math.sin(w * t), Math.cos(w * t), 1, (t - (pre * DT)) / (n * DT)]; for (let r = 0; r < 4; r++) { B[r] += f[r] * q; for (let s = 0; s < 4; s++) S[r][s] += f[r] * f[s]; } } const u = amp * Math.sin(w * t); c.act({ x: a === "x" ? u : 0, y: a === "y" ? u : 0 }); }
    for (let i = 0; i < 4; i++) for (let r = i + 1; r < 4; r++) { const g = S[r][i] / S[i][i]; for (let s = i; s < 4; s++) S[r][s] -= g * S[i][s]; B[r] -= g * B[i]; } const x = [0, 0, 0, 0]; for (let i = 3; i >= 0; i--) { x[i] = B[i]; for (let s = i + 1; s < 4; s++) x[i] -= S[i][s] * x[s]; x[i] /= S[i][i]; }
    let ph = Math.atan2(x[1], x[0]) * DEG; while (ph > last + 90) ph -= 360; while (ph < last - 270) ph += 360; last = ph; P.push(ph); G.push(20 * Math.log10(Math.hypot(x[0], x[1]) / amp));
  }
  const at = (y: number, Q: number[], R: number[]) => { for (let i = 1; i < Q.length; i++) if (Q[i] <= y) { const t = (Q[i - 1] - y) / (Q[i - 1] - Q[i] || 1); return R[i - 1] + (R[i] - R[i - 1]) * Math.max(0, t); } return R[R.length - 1]; }, val = (w: number, Q: number[]) => { for (let i = 1; i < W.length; i++) if (W[i] >= w) return Q[i - 1] + ((Q[i] - Q[i - 1]) * (w - W[i - 1])) / (W[i] - W[i - 1]); const m = W.length - 1; return Q[m] + ((Q[m] - Q[m - 1]) * (w - W[m])) / (W[m] - W[m - 1]); };
  const w180 = at(-180, P, W), byPhase = at(-135, P, W), byGain = at(val(w180, G) + 6, G, W); return { band: Math.min(byPhase, byGain), delay: (-180 - val(2 * w180, P)) / (DEG * 2 * w180) };
}

export interface Done { /** how far off it was (rad or m, mean square) */ off: number; /** how often the stick was turned round (1/s) */ work: number }
const PUSH = [1.2, 2, 3.2, 5, 8];
/** Everybody tries: the best, and how many of them come near it (forgiving: it does not have to be just right). */
function best<T extends Done>(f: (push: number) => T): T & { easy: number; push: number } { const all = PUSH.map((p) => ({ ...f(p), push: p })), b = all.reduce((x, y) => (y.off < x.off ? y : x)); return { ...b, easy: all.filter((q) => q.off < b.off * 1.35).length / PUSH.length }; }
const turns = () => { let w = 0, e = 0, n = 0; return { see(x: number) { const d = x - w; w = x; if (Math.abs(x) > 0.08 && Math.sign(d) !== e && Math.abs(d) > 1e-4) { if (e) n++; e = Math.sign(d); } }, get n() { return n; } }; };

/** Its way after something that wanders about in front of it, up and down too if it can. */
export function follow(make: () => Craft, fast: number, fastY: number, o: Partial<Person> = {}, sec = 12) {
  return best((push) => { const c = make(), h = hands({ push, ...o }), g = hands({ push, ...o, seed: 5 }), T = wander(fast), U = wander(fastY, 2), k = turns(); let sum = 0, n = 0; const s0 = c.see();
    for (let i = 0; i < sec / DT; i++) { const t = i * DT, s = c.see(), ex = T(t) - (s.path - s0.path), ey = fastY ? U(t) - (s.pathY - s0.pathY) : 0; if (t > 2) { sum += ex * ex + ey * ey; n++; } const x = h(ex), y = fastY ? g(ey) : 0; k.see(x); c.act({ x, y }); }
    return { off: Math.sqrt(sum / n), work: k.n / sec }; });
}
/** The gun's aim on something that flies about in the picture. */
export function aim(make: () => Craft, fast: number, sec = 12) {
  return best((push) => { const c = make(), h = hands({ push }), g = hands({ push, seed: 5 }), T = wander(fast), U = wander(fast * 0.4, 2), k = turns(); let sum = 0, n = 0; const s0 = c.see(), d = 0.3;
    for (let i = 0; i < sec / DT; i++) { const t = i * DT, s = c.see(), ex = T(t) - (s.view - s0.view) - s.ax, ey = U(t) - (s.viewY - s0.viewY) - (s.ay - s0.ay); if (t > 2) { sum += ex * ex + ey * ey; n++; } const x = h(ex), y = g(ey); k.see(x); c.act({ x, y }); }
    let least = 0; for (let i = 0; i < 1200; i++) least += (T(i / 100) - T(i / 100 - d)) ** 2 + (U(i / 100) - U(i / 100 - d)) ** 2; return { off: Math.sqrt(sum / n) / Math.sqrt(least / 1200), work: k.n / sec }; });
}
/** Turn to somewhere else and stay on it: until it is on it for good (s, to 3°), and how far it goes past it (rad). */
export function turnTo(make: () => Craft, by: number, a: Axis = "x") {
  let r = { sec: 9, past: 9, push: 0 }; for (const push of PUSH) { const c = make(), h = hands({ push, shake: 0.02 }), s0 = c.see(); let last = 0, past = 0; for (let i = 0; i < 5 / DT; i++) { const s = c.see(), e = by - (of(s, "path", a) - of(s0, "path", a)); if (Math.abs(e) > 3 / DEG) last = i * DT; past = Math.max(past, -e * Math.sign(by)); const x = h(e); c.act({ x: a === "x" ? x : 0, y: a === "y" ? x : 0 }); } if (last < r.sec) r = { sec: last, past, push }; } return r;
}
/** Slalom: gates every so many seconds of flight, side meters left and right (and up and down) of the line. How far it goes past the middle of the gates (m). */
export function slalom(make: () => Craft, every: number, side: number, up = 0, n = 7) {
  return best((push) => { const c = make(), s0 = c.see(), V = s0.v, k = turns(), h = hands({ push }), g = hands({ push, seed: 5 }), at = (i: number) => (i < 1 ? [0, 0] : [side * (i % 2 ? 1 : -1), up * (Math.floor(i / 2) % 2 ? 1 : -1)]); let i = 1, sum = 0;
    // it looks at the next gate, and the closer that is the more at the one after it
    const C = Math.cos(c.dir), S = Math.sin(c.dir); for (let j = 0; j < ((n + 2) * every * 2) / DT && i <= n; j++) { const s = c.see(), z = (s.z - s0.z) * C + (s.x - s0.x) * S, u = (s.x - s0.x) * C - (s.z - s0.z) * S, q = at(i), left = i * every * V - z;
      if (left <= 0) { sum += (u - q[0]) ** 2 + (s.y - s0.y - q[1]) ** 2; i++; continue; }
      const r = at(i + 1), look = Math.max(left, 0.45 * V), w = Math.max(0, 1 - left / (0.45 * V)), px = q[0] + (r[0] - q[0]) * w * 0.5, py = q[1] + (r[1] - q[1]) * w * 0.5, x = h(Math.atan2(px - u, look) - s.path), y = up ? g(Math.atan2(py - (s.y - s0.y), look) - s.pathY) : 0; k.see(x); c.act({ x, y }); }
    return { off: i > n ? Math.sqrt(sum / n) : 99, work: k.n / (n * every) }; });
}
/** Along a road or a corridor, looking a moment ahead (the best of a few), from s to s (m): how far off the line it should fly (m, mean square), how often it hit something. u, v: how far right of and above the middle that line is. */
export function keep(make: () => Craft, L: Course, from: number, to: number, o: { lean?: (s: number) => boolean; boost?: boolean; u?: (s: number) => number; v?: (s: number) => number; flat?: boolean; start?: number } = {}) {
  const wrap = (q: number) => Math.atan2(Math.sin(q), Math.cos(q)); let B: (Done & { hits: number; sec: number; far: number }) | null = null;
  for (const ahead of [0.45, 0.7, 1]) for (const push of [1.6, 3, 5.5]) {
    const c = make(), h = hands({ push }), g = hands({ push, seed: 5 }), k = turns(), m = c.w?.m; let s = o.start ?? from, sum = 0, n = 0, t = 0, hits = 0, stun = 0, shake = 0, far = 0;
    for (; t < 40 / DT; t++) {
      const q = c.see(); s = L.near(q.x, q.z, s); if (s >= to) break; const p = L.at(s), A = L.at(s + ahead * q.v), U = o.u?.(s) ?? 0, W = o.v?.(s) ?? 0, side = (q.x - p.x) * Math.cos(p.to) - (q.z - p.z) * Math.sin(p.to), high = q.y - p.y;
      if (s > from) { const e = (side - U) ** 2 + (o.flat ? 0 : (high - W) ** 2); sum += e; far = Math.max(far, Math.sqrt(e)); n++; }
      const U1 = o.u?.(s + ahead * q.v) ?? 0, W1 = o.v?.(s + ahead * q.v) ?? 0, dx = A.x + Math.cos(A.to) * U1 - q.x, dz = A.z - Math.sin(A.to) * U1 - q.z, x = h(wrap(Math.atan2(dx, dz) - c.dir - q.path) / (o.lean?.(s) ? 2 : 1)), y = o.flat ? 0 : g(Math.atan2(A.y + W1 - q.y, Math.hypot(dx, dz)) - q.pathY); k.see(x);
      c.act({ x, y, lean: o.lean?.(s), boost: o.boost }); if (m) { if ((o.flat ? m.shake > shake + 0.01 : m.stun > stun) && s > from) hits++; stun = m.stun; shake = m.shake; if (m.deaths) { hits += 9; break; } }
    }
    const r = { off: s >= to ? Math.sqrt(sum / Math.max(1, n)) : 99, work: k.n / (t * DT), hits, sec: t * DT, far }; if (!B || r.off + r.hits < B.off + B.hits) B = r;
  } return B!;
}
/** How roughly it takes your eyes and the ship along: the most its view's turning changes (rad/s²), the hardest knock (m/s²), while somebody flies along a line or just holds the stick for a while, lets go, and pushes the other way. */
export function rough(c: Craft, sec: number, h: (s: See, t: number) => { x: number; y: number; lean?: boolean; boost?: boolean; brake?: boolean }, skip = 0.2) {
  let v = c.see(), wx = 0, wy = 0, view = 0, knock = 0, dead = 0; const m = c.w?.m, was = m?.deaths ?? 0; let gv = m ? [m.gv[0], c.w.ship.vy, m.gv[1]] : [0, 0, 0];
  for (let i = 0; i < sec / DT; i++) { c.act(h(v, i * DT)); if (m && m.deaths > was) { dead = 1; break; } const q = c.see(), nx = (q.view - v.view) / DT, ny = (q.viewY - v.viewY) / DT; v = q; if (i * DT > skip) view = Math.max(view, Math.hypot(nx - wx, ny - wy) / DT); wx = nx; wy = ny; if (m) { const n = [m.gv[0], c.w.ship.vy, m.gv[1]]; if (i * DT > skip) knock = Math.max(knock, Math.hypot(n[0] - gv[0], n[1] - gv[1], n[2] - gv[2]) / DT); gv = n; } }
  return { view, knock, dead };
}
/** Hands that fly along a line, as in keep, for rough. */
export function along(L: Course, from: number, dir: number, push = 2.5, ahead = 0.8) { const wrap = (q: number) => Math.atan2(Math.sin(q), Math.cos(q)), h = hands({ push }), g = hands({ push, seed: 5 }); let s = from; return (q: See) => { s = L.near(q.x, q.z, s); const A = L.at(s + ahead * q.v), dx = A.x - q.x, dz = A.z - q.z; return { x: h(wrap(Math.atan2(dx, dz) - dir - q.path)), y: g(Math.atan2(A.y - q.y, Math.hypot(dx, dz)) - q.pathY) }; }; }
/** How much tighter it turns on the brake: the radius it comes to, against the one without; and how soon boost has brought most of its speed (s). */
export function tools(make: () => Craft): { tighter: number; soon: number; slow: number } {
  const R = (brake: boolean) => { const c = make(); let a = c.see(); for (let i = 0; i < 190; i++) { c.act({ x: 1, y: 0, brake }); if (i === 159) a = c.see(); } const b = c.see(); return b.v / Math.abs((b.path - a.path) / (30 * DT)); }, c = make(), v0 = c.see().v, V: number[] = []; for (let i = 0; i < 480; i++) { c.act({ x: 0, y: 0, boost: true }); V.push(c.see().v); }
  const top = V[479], d = make(), W: number[] = []; for (let i = 0; i < 360; i++) { d.act({ x: 0, y: 0, brake: true }); W.push(d.see().v); } const low = W[359], when = (Q: number[], to: number, up: boolean) => { const i = Q.findIndex((q) => (up ? q >= to : q <= to)); return i < 0 ? 9 : i * DT; };
  return { tighter: R(true) / R(false), soon: when(V, v0 + 0.63 * (top - v0), true), slow: when(W, v0 + 0.63 * (low - v0), false) };
}
/** The hands that make a view jump: hard over, let go, hard over the other way. */
export const wild = (y = 0) => (_: See, t: number) => { const k = Math.floor(t / 0.7) % 4, x = [1, 0, -1, 0][k]; return { x, y: y * [0, 1, 0, -1][k] }; };
/** The same with the ideal machine: what a person makes of it. */
export const perfect = (R: number, Ry: number, v: number, lean = 1, at?: Parameters<typeof ideal>[4]) => () => ideal(R, Ry, v, lean, at);
