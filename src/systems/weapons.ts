// weapons.ts — three distinct weapon feels:
//   GATLING   : held, short spool then meaty RPM, hard overheat
//   ARTILLERY : press, heavy launch + AOE impact, casing eject, slow reload
//   ROCKETS   : press, one homing rocket per painted target, fanning out
// Systems push GameEvents (for audio/FX); detonation + AOE live in collision.ts.
import type { World, Projectile, Vec3 } from "../world.ts";
import { rnds, findEnemy } from "../world.ts";
import type { Input } from "../input.ts";
import type { Tuning } from "../tuning.ts";
import { aimDir } from "./lockon.ts";

const _a: Vec3 = { x: 0, y: 0, z: 1 };

export function updateWeapons(w: World, input: Input, dt: number, T: Tuning) {
  const armed = w.player.alive && w.director.warpT < 0 && w.mode !== "victory";
  updateGatling(w, armed && input.gatlingHeld, dt, T);
  updateArtillery(w, armed && input.artilleryPressed, dt, T);
  updateRockets(w, armed && input.rocketPressed, dt, T);
  integrate(w, dt, T);
}

// ── GATLING ───────────────────────────────────────────────────────────────
function updateGatling(w: World, held: boolean, dt: number, T: Tuning) {
  const g = w.weapons;
  if (g.gatlingCd > 0) g.gatlingCd -= dt;

  const wantsFire = held && !g.overheated;

  if (wantsFire) {
    g.gatlingSpool = Math.min(1, g.gatlingSpool + dt / T.gatlingSpoolTime);
    g.heat += dt / T.heatUpTime;
    if (g.heat >= 1) {
      g.heat = 1;
      g.overheated = true;
      w.events.push({ kind: "overheat" });
    }
    const rate = T.gatlingFireRate * g.gatlingSpool;
    if (g.gatlingSpool > 0.12 && g.gatlingCd <= 0 && rate > 0.5) {
      fireTracer(w, T);
      g.gatlingCd += 1 / rate;
      if (g.gatlingCd < 0) g.gatlingCd = 0;
    }
  } else {
    // spool down fast; cool down (a hard overheat stays locked until fully cool,
    // and cools slower — feathering the trigger is the skill)
    g.gatlingSpool = Math.max(0, g.gatlingSpool - dt / (T.gatlingSpoolTime * 0.8));
    g.heat = Math.max(0, g.heat - dt / (g.overheated ? T.coolTime : T.coolTimeSoft));
    if (g.overheated && g.heat <= 0) { g.overheated = false; w.events.push({ kind: "cooled" }); }
    if (g.gatlingCd < 0) g.gatlingCd = 0;
  }
}

function fireTracer(w: World, T: Tuning) {
  const ship = w.ship;
  const ox = ship.pos.x, oy = ship.pos.y - 0.35, oz = 3.2;
  const a = aimDir(ship, _a);
  let dx = a.x, dy = a.y, dz = a.z;

  // aim assist: if something sits right on the nose, lead it properly
  const t = findEnemy(w, w.lock.aimId);
  if (t && t.alive) {
    const dist = Math.hypot(t.pos.x - ox, t.pos.y - oy, t.pos.z - oz);
    const tt = dist / T.gatlingTracerSpeed;
    const px = t.pos.x + t.vel.x * tt - ox;
    const py = t.pos.y + t.vel.y * tt - oy;
    const pz = t.pos.z + t.vel.z * tt - oz;
    const l = Math.hypot(px, py, pz) || 1;
    dx = px / l; dy = py / l; dz = pz / l;
  }
  const s = T.gatlingSpread;
  dx += rnds(w) * s; dy += rnds(w) * s;
  const len = Math.hypot(dx, dy, dz) || 1;
  const v = T.gatlingTracerSpeed;
  push(w, {
    kind: "gatling",
    pos: { x: ox, y: oy, z: oz }, prev: { x: ox, y: oy, z: oz },
    vel: { x: (dx / len) * v, y: (dy / len) * v, z: (dz / len) * v },
    life: T.gatlingTracerLife, age: 0, homingId: 0, aoeRadius: 0, damage: T.gatlingDamage,
  });
  w.stats.shots++;
  w.events.push({ kind: "gatling", x: ox, y: oy });
}

// ── ARTILLERY ─────────────────────────────────────────────────────────────
function updateArtillery(w: World, pressed: boolean, dt: number, T: Tuning) {
  const a = w.weapons;
  if (a.artilleryReload > 0) a.artilleryReload -= dt;

  // casing eject (the ping) fires once, a beat after the shot
  if (a.artilleryEject > 0) {
    a.artilleryEject -= dt;
    if (a.artilleryEject <= 0) {
      a.artilleryEject = 0;
      w.events.push({ kind: "shellEject", x: w.ship.pos.x, y: w.ship.pos.y });
    }
  }

  if (!pressed) return;
  if (a.artilleryReload > 0) { w.events.push({ kind: "denied" }); return; }

  const ship = w.ship;
  const ox = ship.pos.x, oy = ship.pos.y - 0.2;
  const d = aimDir(ship, _a);
  let dx = d.x, dy = d.y, dz = d.z;
  let life: number = T.artilleryShellLife;
  // if the nose is on something, the shell flies to it and is fused for its range
  const t = findEnemy(w, w.lock.aimId);
  if (t && t.alive) {
    const dist = Math.hypot(t.pos.x - ox, t.pos.y - oy, t.pos.z - 3);
    const tt = dist / T.artilleryShellSpeed;
    const px = t.pos.x + t.vel.x * tt - ox, py = t.pos.y + t.vel.y * tt - oy, pz = t.pos.z + t.vel.z * tt - 3;
    const l = Math.hypot(px, py, pz) || 1;
    dx = px / l; dy = py / l; dz = pz / l;
    life = Math.min(life, tt + 0.03);
  }
  const v = T.artilleryShellSpeed;
  push(w, {
    kind: "artillery",
    pos: { x: ox, y: oy, z: 3 }, prev: { x: ox, y: oy, z: 3 },
    vel: { x: dx * v, y: dy * v, z: dz * v },
    life, age: 0, homingId: 0,
    aoeRadius: T.artilleryAoeRadius, damage: T.artilleryAoeDamage,
  });
  a.artilleryReload = T.artilleryReloadTime;
  a.artilleryEject = T.artilleryEjectDelay;
  w.stats.shots++;
  w.events.push({ kind: "artyLaunch", x: ox, y: oy });
}

// ── ROCKETS ───────────────────────────────────────────────────────────────
function updateRockets(w: World, pressed: boolean, dt: number, T: Tuning) {
  const r = w.weapons;
  if (r.rockets < T.rocketMax) {
    r.rocketRegen += dt;
    if (r.rocketRegen >= T.rocketRegenTime) {
      r.rocketRegen -= T.rocketRegenTime;
      r.rockets = Math.min(T.rocketMax, r.rockets + 1);
    }
  } else r.rocketRegen = 0;

  if (pressed) {
    let queued = 0;
    for (const l of w.lock.locks) {
      if (!l.locked || queued >= r.rockets - r.salvo.length) continue;
      if (r.salvo.includes(l.id)) continue;
      r.salvo.push(l.id);
      queued++;
    }
    if (queued === 0) w.events.push({ kind: "denied" });
    else w.lock.locks = w.lock.locks.filter((l) => !l.locked); // repaint for the next salvo
  }

  // rippling the salvo out over a few frames reads (and sounds) far better
  if (r.salvoCd > 0) r.salvoCd -= dt;
  if (r.salvo.length > 0 && r.salvoCd <= 0 && r.rockets > 0 && w.player.alive) {
    const id = r.salvo.shift()!;
    const side = (r.salvoSide = -r.salvoSide);
    const ox = w.ship.pos.x + side * 1.6, oy = w.ship.pos.y - 0.3;
    const n = r.rockets;
    push(w, {
      kind: "rocket",
      pos: { x: ox, y: oy, z: 1.5 }, prev: { x: ox, y: oy, z: 1.5 },
      // kicked out sideways and a little up/down so the swarm fans, then curls in
      vel: { x: side * T.rocketKick, y: (n % 2 ? 1 : -1) * T.rocketKick * 0.55 + rnds(w) * 8, z: T.rocketSpeed * 0.45 },
      life: T.rocketLife, age: 0, homingId: id,
      aoeRadius: T.rocketAoeRadius, damage: T.rocketAoeDamage,
    });
    r.rockets -= 1;
    r.salvoCd = T.rocketSalvoGap;
    w.stats.shots++;
    w.events.push({ kind: "rocketLaunch", x: ox, y: oy });
  }
  if (!w.player.alive) r.salvo.length = 0;
}

// ── projectile motion (homing) ─────────────────────────────────────────────
function integrate(w: World, dt: number, T: Tuning) {
  for (const p of w.projectiles) {
    p.age += dt;
    if (p.kind === "rocket") {
      let t = findEnemy(w, p.homingId);
      if (!t || !t.alive) {
        // target died mid-flight: take the nearest thing ahead instead
        let best = 1e9;
        t = undefined;
        for (const e of w.enemies) {
          if (!e.alive || e.shielded || e.kind === "asteroid" || e.pos.z < p.pos.z - 10) continue;
          const d = Math.hypot(e.pos.x - p.pos.x, e.pos.y - p.pos.y, e.pos.z - p.pos.z);
          if (d < best) { best = d; t = e; }
        }
        p.homingId = t ? t.id : 0;
      }
      // accelerate up to speed, steering harder the longer it flies
      const sp = Math.hypot(p.vel.x, p.vel.y, p.vel.z) || 1;
      const want = Math.min(T.rocketSpeed, sp + 420 * dt);
      let tx = 0, ty = 0, tz = 1;
      if (t) {
        const dx = t.pos.x - p.pos.x, dy = t.pos.y - p.pos.y, dz = t.pos.z - p.pos.z;
        const len = Math.hypot(dx, dy, dz) || 1;
        const lead = Math.min(0.5, len / want);
        const lx = dx + t.vel.x * lead, ly = dy + t.vel.y * lead, lz = dz + t.vel.z * lead;
        const ll = Math.hypot(lx, ly, lz) || 1;
        tx = lx / ll; ty = ly / ll; tz = lz / ll;
      }
      const steer = Math.min(1, T.rocketHomingRate * (0.35 + p.age * 3.2) * dt);
      p.vel.x += (tx * want - p.vel.x) * steer;
      p.vel.y += (ty * want - p.vel.y) * steer;
      p.vel.z += (tz * want - p.vel.z) * steer;
      const s2 = Math.hypot(p.vel.x, p.vel.y, p.vel.z) || 1;
      p.vel.x *= want / s2; p.vel.y *= want / s2; p.vel.z *= want / s2;
    }
    p.pos.x += p.vel.x * dt;
    p.pos.y += p.vel.y * dt;
    p.pos.z += p.vel.z * dt;
    p.life -= dt;
  }
}

function push(w: World, p: Omit<Projectile, "id" | "detonated">) {
  (p as Projectile).id = w.nextId++;
  (p as Projectile).detonated = false;
  w.projectiles.push(p as Projectile);
}
