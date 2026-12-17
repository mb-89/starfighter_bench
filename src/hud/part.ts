// part.ts — the HUD is a handful of independent PARTS drawn over the canvas.
// hud.ts is the composition root; each part owns its DOM and updates it once per
// rendered frame. Parts only READ the world (the one exception: the tuning panel
// writes slider overrides into store.overrides — that is its whole job).
import type { GameEvent, World } from "../world.ts";
import type { Tuning } from "../tuning.ts";
import type { FrameView } from "../loop.ts";
import type { Engine } from "../render/scene.ts";

export interface HudPart {
  event?(ev: GameEvent, w: World, T: Tuning): void;
  /** `engine` is null for a frame or two while the renderer is being rebuilt. */
  frame(view: FrameView, engine: Engine | null): void;
  dispose(): void;
}
