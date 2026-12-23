// shootable.ts — whatever moves or fires at you can be shot (npm run test:shootable). The ship is put on the way, the stick
// aims at one of each kind, the guns fire; then: is it gone, does it stay gone, does it still shoot or lay flak.
import { BEGIN } from "../src/sim/mission/spurs.ts";
import { step, worldAt } from "../src/sim/step.ts";
import { jumpTo, respawn } from "../src/sim/mission/index.ts";
import { K, S, type Enemy } from "../src/sim/mission/types.ts";
import { lead, stickFor } from "../src/sim/mission/player.ts";
import { BTN, splitBits } from "../src/core/input.ts";
import { allDead, bare, dead, kindOf, Nr, ST, standing } from "../src/sim/mission/standing.ts";
import { BATTERIES, gunFor } from "../src/sim/mission/fleet.ts";
import { batteries, upOf } from "../src/sim/mission/foes.ts";
import type { World } from "../src/sim/world.ts";

let bad = 0; const say = (ok: boolean, t: string) => { if (!ok) bad++; console.log(ok ? "ok  " : "FAIL", t); };
const safe = (w: World) => { const m = w.m!; m.hull = 1; m.inv = 9; m.heat = 0; m.jam = 0; };
const go = (w: World, x = 0, y = 0, b = 0) => step(w, [Math.round(x * 127), Math.round(-y * 127), 0, 0, b] as never);
const start = (d: number) => { const w = worldAt("level", 0); jumpTo(w, d, 1); return w; };

/** From d on: aim at whatever `of` names until it is gone. Seconds under fire, or −1. */
function shoot(d: number, to: number, of: (w: World) => Enemy | undefined, X = 0, Y = 0, button: number = BTN.fire) {
  const w = start(d), m = w.m!; let id = -1, t = 0;
  while (m.d < to && w.m === m) { safe(w); m.b = [];
    let e = id >= 0 ? [...m.e, ...standing(m)].find((q) => q.id === id) : of(w); if (id >= 0 && !e) { if (id >= ST ? dead(m, id - ST) : m.e.every((q) => q.id !== id) && t > 0) return { w, id, sec: t / 120 }; id = -1; t = 0; }
    if (e && lead(w, e).r < 30) { id = -1; t = 0; e = undefined; }
    w.ship.x += (X - w.ship.x) * 0.04; w.ship.y += (Y - w.ship.y) * 0.04;
    if (e) { id = e.id; const L = lead(w, e), q = stickFor(w, L.x, L.y); t++; go(w, q[0], q[1], button); } else go(w); }
  return { w, id, sec: -1 };
}
const near = (kind: string) => (w: World) => standing(w.m!).filter((e) => kindOf(e.id - ST) === kind && lead(w, e).r > 60).sort((a, b) => Math.hypot(lead(w, a).x, lead(w, a).y) - Math.hypot(lead(w, b).x, lead(w, b).y))[0];

for (const [kind, d, to, x, y] of [["battery", 7200, 9600, 0, 0], ["gun", 3200, 6200, 0, 10], ["gun", 6900, 9000, 0, 20], ["patrol", 3100, 9000, 0, 10], ["parked", 9500, 10200, 0, 0], ["gunship", 9500, 10250, 0, 0]] as const) {
  const r = shoot(d, to, near(kind), x, y), m = r.w.m!, k = m.kills; if (r.sec < 0) { say(false, `${kind} from ${d}: not shot down`); continue; }
  const n = r.id - ST; respawn(r.w); say(dead(m, n) && standing(m).every((e) => e.id !== r.id) && m.kills <= k, `${kind} ${n} from ${d}: gone after ${r.sec.toFixed(1)} s of fire, and still gone after you start again`);
}
// a turret on each kind of ship, from the side it stands on; the ship itself must still be there
for (const [name, k, d, X, Y] of [["frigate", K.frigate, 4450, 20, 34], ["gunship", K.gunship, 3400, 25, 34], ["gunship", K.gunship, 3400, 25, -30], ["platform", K.platform, BEGIN + 700, 0, 16]] as const) {
  const r = shoot(d, d + 2600, (w) => { const m = w.m!, s = m.e.find((e) => e.k === k && e.d - m.d < 420), t = s && m.e.find((e) => e.k === K.turret && e.par === s.id && upOf(m, e) === Math.sign(Y) && lead(w, e).r > 50); if (s && t) m.e = m.e.filter((e) => e === s || e.par === s.id); return t; }, X, Y);
  const s = r.w.m!.e.find((e) => e.k === k); say(r.sec >= 0 && r.sec < 3 && !!s, `a turret on the ${name}, from ${Y > 0 ? "above" : "below"}: ${r.sec.toFixed(1)} s, the ship has ${s ? Math.round((s.hp / s.max) * 100) : 0} % left`);
}
// batteries: what is dead does not fire, and nobody fires for it
{
  const count = (kill: boolean) => { const w = start(7560), m = w.m!; if (kill) m.st = BATTERIES.flatMap((_, i) => [Nr.battery(i), 99, 0]); let n = 0; for (let t = 1; t <= 84 * 14; t++) { m.t = t; m.d = 7700; m.mode = 0; m.b = []; batteries(w); n += m.b.filter((b) => b.k === S.heavy).length; } return n; };
  const a = count(false), b = count(true); say(a > 0 && b === 0, `the batteries fire ${a} rounds in ten seconds; once all are shot, ${b}`);
}
{ // flak: every burst of the field asks gunFor who lays it (systems/fx/flak.ts leaves it out if that gun is gone)
  const G = { p: [0, 0, 0] as [number, number, number], b: 0, n: 0 }, who = new Set<number>(); for (let i = 0; i < 4000; i++) { gunFor(-2400 + (i % 40) * 60, (i % 7) * 40 - 120, 300 + (i % 60) * 50, (i * 0.618) % 1, G); who.add(G.n); const k = kindOf(G.n); if ((k === "battery") !== G.b >= 0) say(false, "a burst names the wrong gun"); }
  say(who.size > 40, `${who.size} different guns lay the flak, each by its own number`);
}
{ // nothing far away is ever offered to the guns, and the list costs little
  let far = 0, most = 0; const w = start(3000), m = w.m!; let t = 0, n = 0; while (m.d < 9600) { safe(w); go(w); const t0 = performance.now(); m.st = m.st ?? []; m.st.length = 0; const l = standing({ ...m }); t += performance.now() - t0; n++; most = Math.max(most, l.length); for (const e of l) far = Math.max(far, Math.hypot(e.x - w.ship.x, e.d - m.d)); }
  say(far < 720, `the farthest thing offered is ${far.toFixed(0)} m away, ${most} at once at most, ${((t / n) * 1000).toFixed(0)} µs each time`); void allDead;
}
{ // a copy of the world taken in the middle of it goes on exactly alike
  let a = start(7200), b: World | null = null, same = true; const input = (w: World, i: number) => { const e = near(i % 600 < 300 ? "battery" : "gun")(w), L = e && lead(w, e), q = L ? stickFor(w, L.x, L.y) : [0, 0]; return [Math.round(q[0] * 127), Math.round(-q[1] * 127), 0, 0, BTN.fire] as never; };
  for (let i = 0; i < 3600; i++) { if (i % 450 === 200) b = JSON.parse(JSON.stringify(a)); const p = input(a, i); step(a, p); if (b) { step(b, p); if (i % 50 === 0) same &&= JSON.stringify(a) === JSON.stringify(b); } }
  say(same && (a.m!.st?.length ?? 0) > 5, `replays stay exact, with ${(a.m!.st?.length ?? 0) / 3} of them hit`);
}
{ // a cruiser: both clamps of the side you see, then the bare reactor; a hand 0.25 s late and up to 2 % off, on one pass
  const names: string[] = []; let even = 0;
  for (const [how, split] of [["power even", 0], ["power in the guns", splitBits([0, 0, 1])]] as const) for (const [c, d] of [[1, 3700], [0, 3950], [2, 5000], [3, 6000], [5, 7100], [6, 7700], [7, 8150]]) {
    const w = start(d), m = w.m!, late: number[][] = []; let first = -1, open = -1, end = -1, sx = 0, sy = 0, ex = 0, ey = 0, r = c * 77 + 1; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647) * 2 - 1;
    let had = 0; for (let i = 0; i < 25 * 120 && m.mode === 0; i++) { if (!dead(m, Nr.reactor(c))) had = m.kills; safe(w); m.b = []; if (i % 60 === 0) { ex = rnd() * 0.02; ey = rnd() * 0.02; } if (dead(m, Nr.reactor(c))) { end = i; break; }
      const e = standing(m).filter((q) => q.id >= ST + Nr.clamp(c, 0, 0) && q.id <= ST + Nr.reactor(c) && lead(w, q).r > 40).sort((a, b) => (b.k === K.reactor ? 1 : 0) - (a.k === K.reactor ? 1 : 0) || a.hp - b.hp || a.id - b.id)[0]; if (open < 0 && bare(m, c)) open = i;
      let x = 0, y = 0, b = i < 40 ? split : 0; if (e) { const L = lead(w, e); [x, y] = stickFor(w, L.x + ex, L.y + ey); if (Math.hypot(L.x - m.aim.x, L.y - m.aim.y) < 0.1) { b |= BTN.fire; if (first < 0) first = i; } }
      sx += Math.max(-0.06, Math.min(0.06, x - sx)); sy += Math.max(-0.06, Math.min(0.06, y - sy)); late.push([sx, sy, b]); const q = late.length > 30 ? late.shift()! : [0, 0, i < 40 ? split : 0]; go(w, q[0], q[1], q[2]); }
    const s = end >= 0 ? `${((open - first) / 120).toFixed(1)} + ${((end - open) / 120).toFixed(1)} s` : open >= 0 ? "bare, not down" : first >= 0 ? "clamps only" : "never in reach"; names.push(`${c}: ${s}`); if (end >= 0) { even++; const g = allDead(m); say(m.kills - had >= 10 && m.kills - had < 20, `  ${m.kills - had} points in that moment, 10 of them the cruiser`); say([0, 3, 7].every((k) => g.has(Nr.gun(c, k))) && m.wr!.some((q) => q.k === K.cruiser && q.ox === c) && m.e.every((q) => q.on !== c || q.hp <= 0), `cruiser ${c}, ${how}: down, its guns and turrets with it (${s})`); const kills = m.kills; respawn(w); say(dead(m, Nr.reactor(c)) && m.kills <= kills, `  and still gone after you start again`); } else console.log(`     cruiser ${c}, ${how}: ${s}`);
  }
  say(even >= 6, `cruisers brought down in ${even} of 14 passes`);
}
process.exit(bad ? 1 : 0);
