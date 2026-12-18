// ─────────────────────────────────────────────────────────────────────────────
// events.ts — the choreography: turns "what happened" (GameEvents) into what you
// see and feel on screen.
//
// This is the ONE place that fires impact feedback — explosions, camera shake,
// recoil, screen flashes. The camera and the post chain never react to combat
// events on their own, so nothing is ever shaken twice.
//
// THE CUE SHEET below names every event the sim can emit. Each has a cue (they
// are written by subject in fx/cues-*.ts, on the stage of fx/stage.ts) or an
// explicit `null` with the reason this layer gives it no picture. Nothing falls
// through a default: add an event to world.ts and this file stops compiling
// until somebody has decided what it deserves.
//
// Some things last longer than an event — a wreck that burns, a lance that hums,
// a casing in flight. Each file of cues keeps its own going from frame(), read
// off the world, so they survive a pause, a rewind and a rebuilt renderer.
// ─────────────────────────────────────────────────────────────────────────────

import type { GameEventKind } from "../world.ts";
import type { Layer, RenderCtx } from "./layer.ts";
import { createStage, type Cue, type Ev, type Sustained } from "./fx/stage.ts";
import { weaponCues } from "./fx/cues-weapons.ts";
import { combatCues } from "./fx/cues-combat.ts";
import { playerCues } from "./fx/cues-player.ts";
import { bossCues } from "./fx/cues-boss.ts";

type CueSheet = { [K in GameEventKind]: Cue<K> | null };

export function createChoreography(ctx: RenderCtx): Layer {
  const stage = createStage(ctx);
  const weapons = weaponCues(stage);
  const combat = combatCues(stage);
  const player = playerCues(stage);
  const boss = bossCues(stage);
  const lasting: Sustained[] = [weapons, player, boss];

  const sheet: CueSheet = {
    // ── your weapons ──
    gatlingFire: weapons.gatlingFire,
    overheat: weapons.overheat,
    gatlingReady: weapons.gatlingReady,
    artyLaunch: weapons.artyLaunch,
    shellEject: weapons.shellEject,
    artyReady: null, // the reload lamps along the ship's spine say it
    artyDenied: null, // a dry click: sound and HUD
    artyImpact: weapons.artyImpact,
    rocketLaunch: weapons.rocketLaunch,
    rocketImpact: weapons.rocketImpact,
    rocketRegen: null, // the round sliding back onto its rail is the ship model's
    rocketDenied: null, // sound and HUD
    lockStart: null, // the lock is the reticle's to show
    lockAcquired: null,
    lockLost: null,

    // ── what your fire does, and what theirs looks like leaving ──
    hit: combat.hit,
    kill: combat.kill,
    blast: combat.blast,
    asteroidHit: combat.asteroidHit,
    asteroidBreak: combat.asteroidBreak,
    enemySpawn: combat.enemySpawn,
    enemyFire: combat.enemyFire,

    // ── you ──
    playerHit: player.playerHit,
    shieldLow: player.shieldLow,
    playerDeath: player.playerDeath,
    playerRespawn: player.playerRespawn,
    deflect: player.deflect,
    nearMiss: player.nearMiss,
    rollStart: player.rollStart,
    rollEnd: null, // the vapour off the wingtips simply stops
    boostStart: player.boostStart,
    boostEnd: null, // the plumes shorten on their own
    brakeStart: player.brakeStart,
    brakeEnd: null,
    energyEmpty: player.energyEmpty,

    // ── the mission: cards, captions and counters are the HUD's ──
    sortieStart: null,
    phase: null,
    hint: null,
    combo: null,
    comboLost: null,
    sortieComplete: null,

    // ── the frigate ──
    bossWarning: boss.bossWarning,
    bossArrive: boss.bossArrive,
    bossPhase: null, // told by what the hull does next
    bossCharge: boss.bossCharge,
    bossBeam: boss.bossBeam,
    bossBeamEnd: boss.bossBeamEnd,
    bossDeath: boss.bossDeath,
    bossEscape: boss.bossEscape,
  };

  const play = <K extends GameEventKind>(ev: Ev<K>) => {
    const cue = sheet[ev.kind as K];
    if (cue) cue(ev);
  };

  return {
    name: "events",

    event(ev, w, T) {
      stage.begin(w, T);
      play(ev);
    },

    frame(view) {
      stage.fx.sync(view);
      stage.frame(view);
      for (const s of lasting) s.frame(view);
    },

    reset() {
      stage.reset();
      for (const s of lasting) s.reset?.();
    },

    dispose() {
      for (const s of lasting) s.dispose?.();
    },
  };
}
