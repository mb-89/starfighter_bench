// hunter.ts — the second boss, a rocket frigate. You have passed it asleep in the carrier's hangar; now it comes after
// you, nose on, closer and closer, and you take it apart in flight: six rocket pods out on its arms (each one gone means
// fewer rockets), eight plates of armour, under them four weak points; and when those are gone its spine lies bare, and
// it throws itself at you. What you shoot off holds it back; what you do not, brings it on. Its rockets can all be shot
// down. To fire them it swings aside. Its measures come from the model (cad-workbench, hunter.js, notes).
import type { World } from "../world.ts";
import { type Mission, type Enemy, K, F } from "./types.ts";
import { DT, clamp, emit, rnd } from "./util.ts";
import { foe } from "./foes.ts";
import { HUNTER } from "./mounts.ts";
import { hurt } from "./player.ts";
import { volley } from "./descent.ts";

export const H = { pod: 44, plate: 52, node: 80, spine: 240, from: 460, close: 48, ram: 26, lunge: 14 };
export const newHunter = (): Mission["hn"] => ({ stage: 0, t: 0, r: H.from, pr: H.from, left: 1, press: 0, id: -1, spread: 0 });

/** Where one of its parts is: at, in the model's own frame (nose to −z), and it flies nose on to you from behind. */
const put = (b: Enemy, at: number[]) => { const c = Math.cos(b.yaw), s = Math.sin(b.yaw); return { x: b.x + at[0] * c + at[2] * s, y: b.y + at[1], d: b.d - (at[2] * c - at[0] * s) }; };

export function startHunter(w: World) {
  const m = w.m!; m.hn = newHunter();
  const b = foe(m, K.hunter, 0, 60, m.d - H.from, { vd: w.speed }); m.hn.id = b.id; b.hp = b.max = 1e6;
  HUNTER.plates.forEach((_, i) => foe(m, K.plate, 0, 0, b.d, { par: b.id, mi: i, hp: H.plate, max: H.plate }));
  HUNTER.pods.forEach((_, i) => foe(m, K.pod, 0, 0, b.d, { par: b.id, mi: i, hp: H.pod, max: H.pod }));
  HUNTER.nodes.forEach((_, i) => foe(m, K.node, 0, 0, b.d, { par: b.id, mi: i, hp: H.node, max: H.node, s: 1, cd: 200 + i * 90 }));
  foe(m, K.spine, 0, 0, b.d, { par: b.id, hp: H.spine, max: H.spine, s: 1 });
  emit(m, F.telegraph, 0, 60, b.d, { a: -1, s: 3 });
}

/** One of its rockets: out to the side first, then at you. */
export function launch(w: World, x: number, y: number, d: number, side: number) {
  const m = w.m!; foe(m, K.rocket, x, y, d, { vx: side * (46 + rnd(m) * 34), vy: 10 + rnd(m) * 46, vd: w.speed - 12, hp: 0.04, max: 0.04, ox: rnd(m) * 6.28 });
  emit(m, F.launch, x, y, d, { a: 9 });
}
export function rocket(w: World, e: Enemy) {
  const m = w.m!, s = w.ship, T = e.t / 120, dx = s.x - e.x, dy = s.y - e.y, dd = m.d - e.d, L = Math.hypot(dx, dy, dd) || 1;
  if (T > 0.45) {
    // it swings in slowly, and corkscrews
    const v = 74 + Math.min(34, T * 9), k = 1 - Math.exp(-DT * (0.5 + T * 0.9)), a = T * 5 + e.ox, r = clamp(L / 90, 0, 1) * 22;
    e.vx += ((dx / L) * v + Math.cos(a) * r - e.vx) * k; e.vy += ((dy / L) * v + Math.sin(a) * r - e.vy) * k; e.vd += (w.speed + (dd / L) * v - e.vd) * k;
  }
  e.x += e.vx * DT; e.y += e.vy * DT; e.d += e.vd * DT;
  if (L < 4.5 || e.d > m.d + 6) { if (L < 9) { hurt(m, 0.06, "heavy", -1, e, s); emit(m, F.boom, e.x, e.y, e.d, { vd: w.speed * 0.9, s: 0.9, a: e.k }); } e.hp = 0; }
}

export function hunterStep(w: World) {
  const m = w.m!, h = m.hn, s = w.ship, b = m.e.find((e) => e.id === h.id); if (!b) return;
  h.t++; h.pr = h.r;
  const T = h.t / 120, mine = m.e.filter((e) => e.par === b.id), plates = mine.filter((e) => e.k === K.plate && e.hp > 0), nodes = mine.filter((e) => e.k === K.node && e.hp > 0), pods = mine.filter((e) => e.k === K.pod && e.hp > 0), spine = mine.find((e) => e.k === K.spine);
  const was = h.left; h.left = (pods.reduce((q, e) => q + e.hp, 0) + plates.reduce((q, e) => q + e.hp, 0) + nodes.reduce((q, e) => q + e.hp, 0) + (spine ? Math.max(0, spine.hp) : 0)) / (HUNTER.pods.length * H.pod + HUNTER.plates.length * H.plate + HUNTER.nodes.length * H.node + H.spine);
  h.spread = clamp((T - 1.2) / 1.6, 0, 1);
  // its parts come off: each is seen, heard, and throws it back
  for (const e of mine) if (e.hp <= 0 && !e.n) {
    e.n = 1; e.shot = m.t; e.vx = b.vx; e.vy = b.vy; m.kills++; h.press = 0; h.r += e.k === K.plate ? 9 : e.k === K.pod ? 14 : e.k === K.node ? 24 : 0; m.shake = Math.max(m.shake, 0.4);
    emit(m, e.k === K.plate ? F.boom : F.bigBoom, e.x, e.y, e.d, { vd: w.speed, s: e.k === K.plate ? 1.6 : 1.5, a: e.k });
    if (e.k === K.spine) {
      h.stage = 3; h.t = 0; m.b = []; for (const q of m.e) if (q.k === K.rocket) q.hp = 0;
      emit(m, F.breach, b.x, b.y, b.d, { vd: w.speed, s: 2.2 }); m.shake = 1.5;
    }
  }
  for (const e of mine) if (e.k === K.node) e.s = HUNTER.nodes[e.mi].under.some((q) => plates.some((p) => p.mi === q)) ? 1 : 0;
  if (h.stage === 0 && T > 3) h.stage = 1;
  if (h.stage === 1 && !plates.length && !nodes.length) { h.stage = 2; h.t = 0; if (spine) spine.s = 0; emit(m, F.telegraph, b.x, b.y, b.d, { a: -1, s: 3 }); }

  // how close: the less is left of it the closer; and closer all the time in which it loses nothing
  if (h.stage < 2) {
    h.press = was - h.left > 1e-6 ? Math.max(0, h.press - 0.05) : Math.min(15, h.press + 1.6 * DT);
    const goal = H.close + 45 + 300 * Math.max(0, (h.left - 0.2) / 0.8);
    h.r += (clamp((goal - h.r) * 0.6, -62, 34) - (h.stage ? h.press : 0)) * DT;
  } else if (h.stage === 2) h.r += (T < 2.2 ? (165 - h.r) * 1.5 : -H.lunge - (T - 2.2) * 0.6) * DT; // it reels; then it comes for good
  if (h.stage < 3 && h.r < H.ram + HUNTER.half[2]) {
    // it has you between its arms: that costs, and it lets go once more
    hurt(m, 0.2, "crash", -1, b, s); m.shake = 1.4; h.r += 120; h.press = 0; if (h.stage === 2) h.t = 100; emit(m, F.crash, s.x, s.y, m.d + 1.5);
  }
  const calm = clamp(h.r / 220, 0.25, 1), x = s.x * (1 - calm * 0.7) + (Math.sin(T * 0.5 + 1) * 34 - b.yaw * 52) * calm, y = s.y * (1 - calm * 0.7) + 10 * calm + Math.sin(T * 0.71) * 20 * calm + 44 * Math.max(0, 1 - T / 4) * (h.stage === 0 ? 1 : 0);
  if (h.stage < 3) { b.vx += ((x - b.x) * 2.2 - b.vx * 2.7) * DT; b.vy += ((y - b.y) * 2.2 - b.vy * 2.7) * DT; }
  else { b.vx *= 0.995; b.vy -= 7 * DT; h.r += (18 + T * 20) * DT; }
  b.x += b.vx * DT; b.y += b.vy * DT; const d = m.d - h.r; b.vd = (d - b.d) / DT; b.d = d;
  // it swings to the side to fire, and slides along that way: you see its flank, and what hangs on it
  { const u = (T % 9) / 9, side = Math.floor(T / 9) % 2 ? 1 : -1, to = h.stage === 1 && T > 6 && u > 0.12 && u < 0.62 ? side * 0.58 : 0; b.yaw += (to - b.yaw) * (1 - Math.exp(-DT * 1.7)); }
  if (Math.abs(b.vd - w.speed) > 400) b.vd = w.speed;
  for (const e of mine) if (!e.n) { const at = e.k === K.pod ? HUNTER.pods[e.mi].at : e.k === K.plate ? HUNTER.plates[e.mi].at : e.k === K.node ? HUNTER.nodes[e.mi].at : HUNTER.spine.at; Object.assign(e, put(b, at)); e.vx = b.vx; e.vy = b.vy; e.vd = b.vd; }

  if (h.stage === 1 || (h.stage === 2 && T > 2.2)) {
    // rockets: the more is gone, the more of them; never so close that you have no time left for them
    const every = Math.round(lerp(400, 520, h.left)), n = Math.min(pods.length, h.t < 1400 ? 3 : h.stage === 2 ? 2 : 6), u = h.t % every;
    const air = m.e.filter((e) => e.k === K.rocket).length;
    if (u >= 60 && u < 60 + n * 22 && (u - 60) % 22 === 0 && air < 9) { const e = pods[((u - 60) / 22 + Math.floor(h.t / every)) % pods.length]; launch(w, e.x, e.y, e.d + 5, HUNTER.pods[e.mi].at[0] < 0 ? -1 : 1); }
    // and the weak points that lie open shoot too
    for (const e of nodes) if (!e.s && h.r > 120 && --e.cd <= 0) { e.cd = 330 + Math.floor(rnd(m) * 160); volley(w, e, e.x, e.y, e.d + 4, 84); }
  }
  if (h.stage === 3) {
    if (h.t % 26 === 0 && T < 4) emit(m, T < 2 ? F.bigBoom : F.boom, b.x + (rnd(m) - 0.5) * 46, b.y + (rnd(m) - 0.5) * 18, b.d + (rnd(m) - 0.5) * 70, { vd: w.speed, s: 1.2 + rnd(m), a: 1 });
    if (T > 2.8 && m.dv.phase === 2) { m.dv.phase = 3; m.dv.t = 0; }
    if (T > 9) m.e = [];
  }
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
