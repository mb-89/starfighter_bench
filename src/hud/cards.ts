// cards.ts — the four cards, as one instrument: title, pause, debrief, help.
//
// Cards are the HUD talking to you BETWEEN the flying; each one is its own
// small file and decides for itself when it is up (mission.mode, time.paused,
// settings.help). This file only mounts them in the right slots — the pause
// card under the clock, the other three on the top layer — and passes frames on.
import type { HudEnv, Instrument, Slots } from "./layout.ts";
import { createTitleCard } from "./card-title.ts";
import { createPauseCard } from "./card-pause.ts";
import { createDebriefCard } from "./card-debrief.ts";
import { createHelpCard } from "./card-help.ts";

export function createCards(slots: Slots, env: HudEnv): Instrument {
  const cards: Instrument[] = [
    createPauseCard(slots.stack, env),
    createTitleCard(slots.cards, env),
    createDebriefCard(slots.cards, env),
    createHelpCard(slots.cards, env), // last: it lies over the other two
  ];
  return {
    name: "cards",
    frame(view, engine) {
      for (const card of cards) card.frame(view, engine);
    },
    dispose() {
      for (const card of cards) card.dispose();
    },
  };
}
