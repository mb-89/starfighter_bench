// flick.ts — the power stick's gestures, with a thumb and a spring that behave like real ones (npm run test:flick):
// several frame rates, a controller that reports only every 8 or 15 ms, a spring that swings past the middle.
import { Flick, type Taken } from "../src/core/flick.ts";
const SET = { out: 130, back: 130 };
type Path = (t: number) => [number, number];
let bad = 0, runs = 0;
const dir = (deg: number, r: number): [number, number] => [Math.sin((deg * Math.PI) / 180) * r, -Math.cos((deg * Math.PI) / 180) * r];
const name = (q: Taken) => (q ? `${q.corner ? "corner" : "point"} ${Math.round((Math.atan2(q.x, -q.y) * 180) / Math.PI + 360) % 360}° ${Math.hypot(q.x, q.y).toFixed(2)}` : "nothing");
/** The spring: gone in some 50 ms, a little too far, then still. */
const spring = (r: number, t: number, tau: number) => r * Math.exp(-t / tau) * Math.cos((t / tau) * 0.95);
/** Pushed out in `up` ms, held, let go (tau) or brought back by the thumb in `hand` ms. */
const push = (deg: number, r: number, up: number, hold: number, tau: number, hand = 0): Path => (t) => {
  if (t < 0) return [0, 0]; if (t < up) return dir(deg, r * (t / up)); if (t < up + hold) return dir(deg, r); const q = t - up - hold;
  return hand ? dir(deg, r * Math.max(0, 1 - q / hand)) : dir(deg, spring(r, q, tau));
};
function run(what: string, path: Path, want: (got: { t: number; q: Taken }[], fps: number) => boolean, click = -1) {
  let ok = true, said = "";
  for (const fps of [30, 60, 75, 144]) for (const rep of [4, 8, 15]) for (const ph of [0, 0.33, 0.7]) {
    const f = new Flick(), got: { t: number; q: Taken }[] = []; let clicked = false;
    for (let t = -200 + (ph * 1000) / fps; t < 1600; t += 1000 / fps) { const T = Math.floor(t / rep) * rep, [x, y] = path(T); if (click >= 0 && t >= click && !clicked) { clicked = true; f.cancel(t + 1000); } const q = f.step(t + 1000, x, y, SET); if (q) got.push({ t, q }); }
    runs++; if (!want(got, fps)) { ok = false; said ||= `${fps} fps, reports every ${rep} ms: ${got.map((g) => `${Math.round(g.t)} ms ${name(g.q)}`).join(", ") || "nothing"}`; }
  }
  if (!ok) bad++; console.log(ok ? "ok  " : "FAIL", what, said);
}
const point = (deg: number, r: number) => (g: { t: number; q: Taken }[]) => g.length === 1 && !!g[0].q && !g[0].q.corner && Math.hypot(g[0].q.x - dir(deg, r)[0], g[0].q.y - dir(deg, r)[1]) < 0.13;
const corner = (deg: number, by: number) => (g: { t: number; q: Taken }[], fps = 60) => g.length === 1 && !!g[0].q?.corner && Math.hypot(g[0].q.x - dir(deg, 1)[0], g[0].q.y - dir(deg, 1)[1]) < 0.01 && g[0].t <= by + (fps < 40 ? 75 : 0); // at 30 fps its furthest point can fall between two frames: then the way back says it
const none = (g: unknown[]) => g.length === 0;

for (const tau of [12, 22, 34]) { // a stiff spring, a soft one, a thumb that rides back on it
  run(`held half way, let go (spring ${tau} ms)`, push(200, 0.55, 220, 500, tau), point(200, 0.55));
  run(`held at the rim between two corners, let go (${tau})`, push(60, 1, 260, 400, tau), point(60, 1));
  run(`a short push, let go at once (${tau})`, push(300, 0.7, 160, 30, tau), point(300, 0.7));
  for (const [deg, c] of [[4, 0], [118, 120], [236, 240], [335, 0], [150, 120], [215, 240]]) run(`flicked towards ${deg}° (${tau})`, push(deg, 1, 60, 20, tau), corner(c, 60 + 1000 / 30 + 16));
}
run("brought back slowly by the thumb: nothing", push(240, 0.9, 250, 300, 0, 420), none);
run("brought back slowly from half way: nothing", push(100, 0.5, 250, 300, 0, 380), none);
run("the stick trembles at rest: nothing", (t) => (t < 0 ? [0, 0] : dir(t * 3, 0.14 + 0.05 * Math.sin(t / 30))), none);
run("flicked and held there: once, and nothing when let go", push(240, 1, 60, 700, 22), corner(240, 110));
run("flicked, then moved on along the rim: the corner, then the point", (t) => (t < 60 ? push(240, 1, 60, 0, 22)(t) : t < 260 ? dir(240, 1) : t < 460 ? dir(240 + ((t - 260) / 200) * 60, 1) : t < 760 ? dir(300, 1) : dir(300, spring(1, t - 760, 22))), (g) => g.length === 2 && !!g[0].q!.corner && !g[1].q!.corner && point(300, 1)([g[1]]));
run("from one corner across the middle to another, and held", (t) => { const a = dir(240, 1), b = dir(0, 1); if (t < 300) return push(240, 1, 240, 400, 22)(t); if (t < 400) return a; const k = Math.min(1, (t - 400) / 90); return t < 900 ? [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k] : dir(0, spring(1, t - 900, 22)); }, (g) => { const l = g[g.length - 1]; return g.length === 1 && Math.hypot(l.q!.x, l.q!.y + 1) < 0.1; });
run("two flicks, one after the other", (t) => (t < 240 ? push(240, 1, 55, 20, 14)(t) : push(120, 1, 55, 20, 14)(t - 240)), (g, fps) => g.length === 2 && corner(240, 110)([g[0]], fps) && corner(120, 350)([g[1]], fps));
run("clicked while pushed: what follows means nothing", push(120, 0.8, 200, 400, 22), none, 350);
run("the click lets the stick slip", (t) => (t < 0 || t > 90 ? [0, 0] : dir(70, 0.45)), none, 0);
console.log(bad ? `${bad} FAILED` : `all passed (${runs} runs)`); process.exit(bad ? 1 : 0);
