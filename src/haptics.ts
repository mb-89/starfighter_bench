// haptics.ts — gamepad rumble. A perceptual layer like audio: it only reacts to
// GameEvents and reads state; the sim never knows it exists. Strength is
// TUNING.rumble (0 = off).
import type { GameEvent, World } from "./world.ts";
import type { Tuning } from "./tuning.ts";
import type { FrameView } from "./loop.ts";
import { rumble } from "./input.ts";

export interface Haptics {
  event(ev: GameEvent, w: World, T: Tuning): void;
  frame(view: FrameView): void;
  dispose(): void;
}

export function createHaptics(): Haptics {
  let gatlingT = 0;
  let boostT = 0;
  return {
    event(ev, _w, T) {
      const k = T.rumble;
      if (k <= 0) return;
      switch (ev.kind) {
        case "artyLaunch": rumble(1.0 * k, 0.7 * k, 180); break; // the dunk
        case "artyImpact": rumble(0.55 * k, 0.35 * k, 220); break; // the boom, felt at range
        case "shellEject": rumble(0, 0.35 * k, 40); break; // the ping
        case "rocketLaunch": rumble(0.35 * k, 0.8 * k, 160); break;
        case "rocketImpact": rumble(0.4 * k, 0.3 * k, 160); break;
        case "overheat": rumble(0.5 * k, 0.9 * k, 260); break;
        case "playerHit": rumble(0.9 * k, 0.9 * k, 200); break;
        case "playerDeath": rumble(1 * k, 1 * k, 600); break;
        case "deflect": rumble(0.2 * k, 0.7 * k, 70); break;
        case "rollStart": rumble(0.15 * k, 0.45 * k, 110); break;
        case "kill": rumble(0.25 * k, 0.2 * k, 80); break;
        case "blast": rumble(0.3 * k, 0.2 * k, 120); break;
        case "bossDeath": rumble(1 * k, 1 * k, 1200); break;
        case "energyEmpty": rumble(0.2 * k, 0.5 * k, 90); break;
        default: break;
      }
    },
    frame(view) {
      const k = view.T.rumble;
      if (k <= 0 || view.time.paused || view.autopilot || view.meta.device !== "gamepad") return;
      // sustained textures, refreshed in short overlapping slices
      gatlingT -= view.frameDt;
      boostT -= view.frameDt;
      const g = view.w.weapons;
      if (view.input.gatlingHeld && !g.overheated && g.gatlingSpool > 0.2 && gatlingT <= 0) {
        rumble(0.12 * k * g.gatlingSpool, (0.3 + 0.25 * g.heat) * k, 60);
        gatlingT = 0.045;
      }
      if (view.w.ship.thrust > 0.2 && boostT <= 0) {
        rumble(0.18 * k * view.w.ship.thrust, 0.1 * k, 90);
        boostT = 0.07;
      }
    },
    dispose() {},
  };
}
