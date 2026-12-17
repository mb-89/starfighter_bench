// events.ts — the choreography: turns "what happened" (GameEvents) into what you
// see and feel on screen (PLACEHOLDER: the bare minimum).
//
// This is the ONE place that fires impact feedback — explosions, camera shake,
// recoil, screen flashes. The camera and the post chain never react to combat
// events on their own, so nothing is ever shaken twice.
import type { Layer, RenderCtx } from "./layer.ts";
import { PAL } from "../palette.ts";

export function createChoreography(ctx: RenderCtx): Layer {
  const { fx, rig, post } = ctx;
  return {
    name: "events",
    frame() {},
    event(ev) {
      switch (ev.kind) {
        case "kill": fx.explosion(ev.x, ev.y, ev.z, ev.radius * 2.4, PAL.enemyGlow); break;
        case "blast": case "artyImpact": case "rocketImpact": fx.explosion(ev.x, ev.y, ev.z, ev.radius); break;
        case "asteroidBreak": fx.explosion(ev.x, ev.y, ev.z, ev.radius, PAL.rock); break;
        case "gatlingFire": fx.flash(ev.x, ev.y, ev.z, 0.6, PAL.tracer, 0.05, 5, false); break;
        case "artyLaunch": fx.flash(ev.x, ev.y, ev.z, 2.2, PAL.shell, 0.12, 6, false); rig.kick(1, 0.3); break;
        case "playerHit": rig.shake(0.5); post.hurt(0.6); break;
        case "playerDeath": fx.explosion(ev.x, ev.y, 0, 9); rig.shake(1); break;
        default: break;
      }
    },
  };
}
