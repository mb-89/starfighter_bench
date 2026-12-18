// ─────────────────────────────────────────────────────────────────────────────
// store.ts — THE PERSISTENCE ANCHOR.
//
// This module holds the live game state. Avoid editing this file during a tuning
// session: as long as it is never invalidated, its module instance (and the
// `world` inside it) survives every hot reload of tuning.ts and the systems.
// That is what makes reloads "bumpless" — the ship's position/velocity, the
// enemies, the lasers all persist while the *behaviour* around them swaps out.
// ─────────────────────────────────────────────────────────────────────────────

import type { World } from "./world.ts";
import { createWorld } from "./world.ts";

// Time control — persists across hot reloads like the world, so a slow-mo or
// paused session isn't lost when you tweak tuning. `scale` multiplies realtime;
// `paused` freezes the sim; `pendingSteps` advances exactly N fixed ticks.
export interface TimeControl {
  scale: number;
  paused: boolean;
  pendingSteps: number;
}

interface Store {
  world: World;
  time: TimeControl;
  userPaused: boolean; // the in-game pause menu (vs. the dev freeze-frame tools)
  dev: boolean; // dev overlay (` key): tuning/time-control readouts
}

export const store: Store = {
  world: createWorld("title"),
  time: { scale: 1, paused: false, pendingSteps: 0 },
  userPaused: false,
  dev: false,
};

export function resetWorld() {
  store.world = createWorld("title");
}
