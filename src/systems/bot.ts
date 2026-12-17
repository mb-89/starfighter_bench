// bot.ts — the autopilot (STUB: chases the nearest target and holds the trigger).
import type { World } from "../world.ts";
import type { Input } from "../input.ts";
import type { Tuning } from "../tuning.ts";

/** Scratch memory for the autopilot. Plain numbers, owned by the caller (store / test). */
export type BotMemory = Record<string, number>;

const out: Input = {
  moveX: 0, moveY: 0, boost: 0, brake: 0, gatlingHeld: false,
  artilleryPressed: false, rocketPressed: false, rollLeft: false, rollRight: false,
};

/** Pure function of the world: what would a competent pilot press right now? */
export function botInput(w: World, T: Tuning, _mem: BotMemory): Input {
  out.moveX = out.moveY = out.boost = out.brake = 0;
  out.gatlingHeld = out.artilleryPressed = out.rocketPressed = out.rollLeft = out.rollRight = false;
  let best = null as (typeof w.enemies)[number] | null;
  for (const e of w.enemies) {
    if (!e.alive || e.pos.z < 10 || e.pos.z > 240) continue;
    if (!best || e.pos.z < best.pos.z) best = e;
  }
  if (best) {
    const dx = best.pos.x - w.ship.pos.x, dy = best.pos.y - w.ship.pos.y;
    out.moveX = Math.max(-1, Math.min(1, dx / 6));
    out.moveY = Math.max(-1, Math.min(1, -dy / 6));
    out.gatlingHeld = Math.hypot(dx, dy) < 10 && !w.weapons.overheated && w.weapons.heat < 0.85;
    out.rocketPressed = w.lock.locked && w.weapons.rockets > 0 && w.tick % 240 === 0;
    out.artilleryPressed = w.weapons.artilleryReload <= 0 && best.pos.z > 60 && Math.hypot(dx, dy) < 12;
  }
  // the stub rolls now and then so every move shows up in demo captures
  out.rollLeft = w.tick % 1100 === 500;
  out.rollRight = w.tick % 1100 === 1050;
  out.boost = w.tick % 1500 > 1300 ? 1 : 0;
  void T;
  return out;
}
