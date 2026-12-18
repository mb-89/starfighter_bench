// Headless playthrough: an autopilot bot flies the whole sortie at 120 Hz in Node.
// Run with:  node scripts/sim-test.ts   (Node 22.18+ strips the types natively)
import { createWorld } from "../src/world.ts";
import { step, startSortie } from "../src/loop.ts";
import { emptyInput } from "../src/input.ts";
import { TUNING } from "../src/tuning.ts";
import { grade } from "../src/systems/mission.ts";
import { firePoint } from "../src/systems/aim.ts";

const DT = 1 / 120;
const skill = Number(process.argv[2] ?? 1); // 0 = sits still and holds the trigger
let w = startSortie(createWorld("title"));
const counts: Record<string, number> = {};
let maxBullets = 0, maxEnemies = 0, t = 0, rollCd = 0, cooling = false;

while (w.mode !== "results" && t < 900) {
  const inp = emptyInput();
  // trigger discipline with hysteresis: dump to 85% heat, let it cool to 20%
  if (w.weapons.heat > 0.85) cooling = true;
  if (w.weapons.heat < 0.2) cooling = false;
  inp.gatlingHeld = !cooling;
  if (skill > 0) {
    // chase the closest killable enemy laterally, dodge obstacles + bullets
    // steer so the line of fire (not the ship) crosses the nearest target
    let tx = w.ship.pos.x, ty = w.ship.pos.y, best = Infinity;
    for (const e of w.enemies) {
      if (!e.alive || e.invuln || e.pos.z < 10) continue;
      if (e.pos.z < best) {
        best = e.pos.z;
        const fp = firePoint(w, TUNING, e.pos.z);
        tx = w.ship.pos.x + (e.pos.x - fp.x) * 0.6; ty = w.ship.pos.y + (e.pos.y - fp.y) * 0.6;
      }
    }
    for (const o of w.obstacles) {
      if (o.z < 0 || o.z > 45) continue;
      if (o.kind === "spire" && Math.abs(o.x - w.ship.pos.x) < o.r + 5 && w.ship.pos.y < o.top) tx = o.x + Math.sign(w.ship.pos.x - o.x || 1) * 14;
      if (o.kind === "beam" && Math.abs(o.y - w.ship.pos.y) < 5 && Math.abs(o.x - w.ship.pos.x) < o.half) ty = o.y + (o.y > 0 ? -9 : 9);
    }
    const b = w.boss?.beam;
    if (b && b.state > 0) { if (b.vertical) tx = b.fixed + (b.fixed > 0 ? -16 : 16); else ty = b.fixed + (b.fixed > 0 ? -10 : 10); }
    inp.moveX = Math.max(-1, Math.min(1, (tx - w.ship.pos.x) * 0.15));
    inp.moveY = -Math.max(-1, Math.min(1, (ty - w.ship.pos.y) * 0.15));
    inp.artilleryPressed = w.weapons.artilleryReload <= 0 && w.enemies.some((e) => e.alive && !e.invuln && e.pos.z > 40);
    inp.rocketPressed = w.lock.locked;
    rollCd -= DT;
    const threat = w.bullets.some((bl) => bl.pos.z > 0 && bl.pos.z < 12 && Math.hypot(bl.pos.x - w.ship.pos.x, bl.pos.y - w.ship.pos.y) < 4);
    if (threat && rollCd <= 0 && skill > 1) { inp.rollLeft = true; rollCd = 0.6; }
  }
  step(w, inp, DT, TUNING);
  for (const ev of w.events) counts[ev.kind] = (counts[ev.kind] ?? 0) + 1;
  w.events.length = 0;
  if (w.slowmo > 0) w.slowmo -= DT;
  maxBullets = Math.max(maxBullets, w.bullets.length);
  maxEnemies = Math.max(maxEnemies, w.enemies.length);
  t += DT;
}
const g = grade(w, TUNING);
console.log(JSON.stringify({
  skill, mode: w.mode, success: w.success, simSeconds: +t.toFixed(1), missionDist: Math.round(w.missionDist),
  bossPhase: w.boss?.phase ?? null, shield: Math.round(w.ship.shield), score: w.score, ...g,
  stats: w.stats, maxBullets, maxEnemies, events: counts,
}, null, 1));
