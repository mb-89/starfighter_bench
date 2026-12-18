// mission.ts — what the sortie is asking of you: the phase banner, the frigate
// bar, and the alarm that announces it.
//
// The director (systems/mission.ts) only says WHAT happened — phase { name, sub },
// bossWarning, the Boss record in the world. How that reads is decided here:
//   • a phase slides in under the clock, holds for T.hudBannerTime, and leaves
//   • bossWarning takes that same slot over with a hazard band and a red edge
//     (both step aside while the game is paused: the pause card sits above that
//     slot and would push them down over the fight — they carry on where they
//     were, since their clock is the sim's)
//   • while world.boss exists a bar under the clock tracks the fight: turrets
//     left, then core integrity, how long before it gives up and jumps out, and
//     the two calls that matter in the moment — CORE EXPOSED (shoot now) and
//     LANCE CHARGING (move now, and which way)
//
// "Which way" is the lance's own fairness rule, read back to the pilot: the aim
// follows the ship until it LOCKS, and a locked cut never moves again. So the
// call says TRACKING while there is nothing to dodge yet, and the moment the aim
// commits it names the way off that line — up or down for a rake (it cuts the
// whole width at one altitude), left or right for a pillar (the whole height
// down one column) — or CLEAR once the ship is off it.
import "./mission.css";
import type { Boss, Enemy, GameEvent, World } from "../world.ts";
import type { Tuning } from "../tuning.ts";
import type { FrameView } from "../loop.ts";
import type { HudEnv, Instrument, Slots } from "./layout.ts";
import { h, attrWriter, classWriter, numberWriter, opacityWriter, placeWriter, scaleWriter, shownWriter, textWriter } from "./dom.ts";
import { NEVER, blink, clamp01, easeIn, easeOut, phase, within } from "./motion.ts";

const BANNER_IN = 0.45, BANNER_OUT = 0.4;
const ALARM_TIME = 3.6;
const MAX_TURRETS = 8;
const CLEAR_MARGIN = 1.15; // "clear" is called this far outside the lance's actual reach

/** The second half of the call line: what to do about it. */
interface Go { word: string; dir: "" | "up" | "down" | "left" | "right"; tone: string; }
const GO = {
  tracking: { word: "TRACKING YOU", dir: "", tone: "caution" },
  climb: { word: "CLIMB", dir: "up", tone: "ink" },
  dive: { word: "DIVE", dir: "down", tone: "ink" },
  left: { word: "BREAK LEFT", dir: "left", tone: "ink" },
  right: { word: "BREAK RIGHT", dir: "right", tone: "ink" },
  clear: { word: "CLEAR", dir: "", tone: "ready" },
  run: { word: "KEEP MOVING", dir: "", tone: "ink" },
  fire: { word: "FIRE", dir: "", tone: "ink" },
} as const satisfies Record<string, Go>;

/**
 * Which side of a committed line to leave by (+1 / −1 along that axis): the side
 * the ship is already on — unless the box wall is too close on that side to get
 * clear, in which case it has to cross.
 */
function offLine(ship: number, line: number, half: number, need: number): number {
  const side = Math.abs(ship - line) < 0.5 ? (line > 0 ? -1 : 1) : ship > line ? 1 : -1;
  const room = side > 0 ? half - line : half + line;
  return room >= need ? side : -side;
}

/** The pilot's answer to the lance, from where it is aimed and whether that aim can still move. */
function lanceCall(w: World, boss: Boss, T: Tuning): Go {
  const s = w.ship.pos;
  const need = T.bossBeamRadius + T.shipRadius;
  if (boss.sweep === "hound") {
    // it ignites on the spot it locked, then comes after you — slower than you fly
    if (boss.beamOn) return GO.run;
    if (!boss.beamLocked) return GO.tracking;
    if (Math.hypot(s.x - boss.beamX, s.y - boss.beamY) > need * CLEAR_MARGIN) return GO.run;
    return offLine(s.x, boss.beamX, T.boxHalfWidth, need) > 0 ? GO.right : GO.left;
  }
  if (!boss.beamLocked) return GO.tracking;
  const cutting = boss.beamOn && boss.stroke % 2 === 0; // else it is parked outside the box, lined up on its next cut
  if (boss.sweep === "rake") {
    const line = cutting ? boss.beamY : boss.beamToY;
    if (Math.abs(s.y - line) > need * CLEAR_MARGIN) return GO.clear;
    return offLine(s.y, line, T.boxHalfHeight, need) > 0 ? GO.climb : GO.dive;
  }
  const line = cutting ? boss.beamX : boss.beamToX;
  if (Math.abs(s.x - line) > need * CLEAR_MARGIN) return GO.clear;
  return offLine(s.x, line, T.boxHalfWidth, need) > 0 ? GO.right : GO.left;
}

function createBanner(slot: HTMLElement, env: HudEnv) {
  const root = slot.appendChild(h("div", "fi-banner"));
  const setShown = shownWriter(root, false);
  const setTone = attrWriter(root, "data-tone");
  const fade = opacityWriter(root);
  const ruleLeft = scaleWriter(root.appendChild(h("i", "fi-banner-rule")));
  const text = root.appendChild(h("div", "fi-banner-text"));
  const slide = placeWriter(text);
  const setName = textWriter(text.appendChild(h("div", "fi-banner-name")));
  const sub = text.appendChild(h("div", "fi-banner-sub"));
  const setSub = textWriter(sub);
  const fadeSub = opacityWriter(sub);
  const ruleRight = scaleWriter(root.appendChild(h("i", "fi-banner-rule")));
  let at = NEVER, held = false, waiting = false;

  return {
    root,
    show(name: string, subtitle: string, tone: string, time: number) {
      setName(name);
      setSub(subtitle);
      setTone(tone);
      at = time;
      waiting = held;
    },
    /** The alarm owns the slot while `on`: a banner caught under it starts over once the slot is free. */
    hold(on: boolean, now: number, stay: number) {
      if (on && !held && within(now, at, BANNER_IN + stay + BANNER_OUT)) waiting = true;
      if (!on && held && waiting) { at = now; waiting = false; }
      held = on;
    },
    reset() { at = NEVER; waiting = false; },
    frame(now: number, stay: number, paused: boolean) {
      const total = BANNER_IN + stay + BANNER_OUT;
      const live = !held && !paused && within(now, at, total);
      setShown(live);
      if (!live) return;
      const age = now - at;
      const arrive = easeOut(clamp01(age / BANNER_IN));
      const leave = easeIn(clamp01((age - BANNER_IN - stay) / BANNER_OUT));
      fade(arrive * (1 - leave));
      slide(env.calm ? 0 : ((1 - arrive) * 3 - leave * 3) * env.u, 0);
      ruleLeft(arrive * (1 - leave));
      ruleRight(arrive * (1 - leave));
      fadeSub(clamp01((age - 0.2) / 0.4));
    },
  };
}

function createAlarm(slot: HTMLElement, edgeSlot: HTMLElement, env: HudEnv) {
  const edge = edgeSlot.appendChild(h("div", "fi-alarm-edge"));
  const showEdge = shownWriter(edge, false);
  const fadeEdge = opacityWriter(edge);
  const root = slot.appendChild(h("div", "fi-alarm"));
  const setShown = shownWriter(root, false);
  const open = scaleWriter(root, "Y");
  const hazards = [h("div", "fi-alarm-hazard"), h("div", "fi-alarm-hazard")];
  const runs = hazards.map((hz) => placeWriter(hz.appendChild(h("i"))));
  const body = h("div", "fi-alarm-body");
  const word = body.appendChild(h("div", "fi-alarm-word", "WARNING"));
  const dimWord = classWriter(word, "is-dim");
  body.appendChild(h("div", "fi-alarm-sub", "CAPITAL-CLASS CONTACT · PICKET FRIGATE INBOUND"));
  root.append(hazards[0], body, hazards[1]);
  let at = NEVER;

  return {
    root, edge,
    fire(time: number) { at = time; },
    reset() { at = NEVER; },
    active(now: number) { return within(now, at, ALARM_TIME); },
    frame(now: number, paused: boolean) {
      const live = !paused && within(now, at, ALARM_TIME);
      setShown(live);
      showEdge(live);
      if (!live) return;
      const age = now - at;
      const gate = easeOut(clamp01(age / 0.22)) * (1 - easeIn(clamp01((age - (ALARM_TIME - 0.35)) / 0.35)));
      open(env.calm ? 1 : gate);
      // the hazard stripes crawl in opposite directions; the word and the screen edge throb together
      const crawl = env.calm ? 0 : (age * 5) % 4;
      runs[0](-crawl * env.u, 0);
      runs[1]((crawl - 4) * env.u, 0);
      const throb = 0.5 + 0.5 * Math.cos(age * Math.PI * 2 * 1.6);
      dimWord(!blink(age + 0.15, 3.2) && age < ALARM_TIME - 0.6);
      fadeEdge(gate * (0.35 + 0.65 * throb));
    },
  };
}

function createFrigateBar(slot: HTMLElement) {
  const root = slot.appendChild(h("div", "fi-boss fi-instr"));
  const setShown = shownWriter(root, false);
  const flash = classWriter(root, "is-flash");
  const head = root.appendChild(h("div", "fi-boss-head"));
  head.appendChild(h("span", "fi-label", "PICKET FRIGATE"));
  // the fight has a clock: it jumps out when T.bossTimeout runs down (and every second left is score)
  const jump = head.appendChild(h("span", "fi-boss-jump"));
  const showJump = shownWriter(jump, false);
  const setJumpTone = attrWriter(jump, "data-tone");
  const dimJump = classWriter(jump, "is-dim");
  jump.appendChild(h("span", "", "JUMPS IN"));
  const setJump = numberWriter(jump.appendChild(h("b")), (n) => n + " s");
  const state = head.appendChild(h("span", "fi-boss-state"));
  const setState = textWriter(state);
  const setStateTone = attrWriter(state, "data-tone");
  const row = root.appendChild(h("div", "fi-boss-row"));
  const turretBox = row.appendChild(h("div", "fi-boss-turrets"));
  const core = row.appendChild(h("div", "fi-gauge fi-boss-core"));
  const fillCore = scaleWriter(core.appendChild(h("i")));
  const setCoreState = attrWriter(core, "data-state");
  const call = root.appendChild(h("div", "fi-boss-call"));
  const setCall = textWriter(call.appendChild(h("span")));
  const setCallTone = attrWriter(call, "data-tone");
  const showCall = classWriter(call, "is-on");
  const dimCall = classWriter(call, "is-dim");
  // what to do about it: a word and, where there is a way out, an arrow drawn pointing that way
  const go = call.appendChild(h("span", "fi-boss-go"));
  go.appendChild(h("i"));
  const setGoWord = textWriter(go.appendChild(h("b")));
  const setGoDir = attrWriter(go, "data-dir");
  const setGoTone = attrWriter(go, "data-tone");
  const setGo = (to: Go) => { setGoWord(to.word); setGoDir(to.dir); setGoTone(to.tone); };

  const turrets: ((on: boolean) => void)[] = [];
  let phaseAt = NEVER, chargeTenths = -1, stateKey = -1;

  /** One of the frigate's parts, while it still stands. */
  const part = (w: World, id: number): Enemy | null => {
    for (const e of w.enemies) if (e.id === id) return e.alive ? e : null;
    return null;
  };

  return {
    root,
    event(ev: GameEvent, w: World) {
      if (ev.kind === "bossPhase" || ev.kind === "bossArrive") phaseAt = w.time;
    },
    reset() { phaseAt = NEVER; },
    frame(view: FrameView) {
      const { w, T } = view;
      const boss = w.boss;
      setShown(boss !== null);
      if (!boss) return;
      const now = view.simTime;
      flash(within(now, phaseAt, 0.3));

      const count = Math.min(MAX_TURRETS, boss.turretIds.length);
      if (count !== turrets.length) {
        turrets.length = 0;
        turretBox.replaceChildren();
        for (let i = 0; i < count; i++) turrets.push(classWriter(turretBox.appendChild(h("i")), "is-up"));
      }
      let up = 0;
      for (let i = 0; i < count; i++) {
        const on = part(w, boss.turretIds[i]) !== null;
        turrets[i](on);
        if (on) up++;
      }
      const core = part(w, boss.coreId);
      const integrity = core ? Math.max(0, core.hp) / Math.max(1, core.maxHp) : 0;
      // the sim's own word for it: the shutters are far enough apart that shots reach the reactor
      const exposed = boss.state === "core" && core !== null && !core.armored;
      fillCore(integrity);
      setCoreState(boss.state === "core" ? (exposed ? "open" : "shut") : boss.state === "dying" ? "gone" : "sealed");

      // the state word is only rebuilt when the number in it changes
      const fighting = boss.state === "turrets" || boss.state === "core";
      const key = boss.state === "turrets" ? 100 + up * 10 + count : boss.state === "core" ? 1000 + Math.ceil(integrity * 100) : 0;
      if (!fighting || key !== stateKey) {
        stateKey = key;
        switch (boss.state) {
          case "arriving": setState("INBOUND"); setStateTone("caution"); break;
          case "turrets": setState(`TURRETS ${up}/${count}`); setStateTone("enemy"); break;
          case "core": setState(`CORE ${key - 1000}%`); setStateTone("enemy"); break;
          case "dying": setState("BREAKING UP"); setStateTone("ink"); break;
          default: setState("WITHDRAWING"); setStateTone("caution"); break;
        }
      }

      showJump(fighting);
      if (fighting) {
        const left = Math.max(0, T.bossTimeout - boss.fightT);
        setJump(Math.ceil(left));
        setJumpTone(left <= 5 ? "danger" : left <= 10 ? "caution" : "off");
        dimJump(left <= 5 && !blink(now, 4));
      }

      // the call line: one instruction, the most urgent one
      if (boss.beamOn) {
        chargeTenths = -1;
        showCall(true);
        setCallTone("danger");
        dimCall(false);
        setCall("LANCE FIRING");
        setGo(lanceCall(w, boss, T));
      } else if (boss.beamCharge > 0) {
        showCall(true);
        setCallTone("danger");
        dimCall(!blink(now, 6));
        const tenths = Math.ceil((1 - clamp01(boss.beamCharge)) * T.bossBeamCharge * 10);
        if (tenths !== chargeTenths) {
          chargeTenths = tenths;
          setCall(`LANCE CHARGING ${(tenths / 10).toFixed(1)} s`);
        }
        setGo(lanceCall(w, boss, T));
      } else if (exposed) {
        chargeTenths = -1;
        showCall(true);
        setCallTone("ready");
        dimCall(!blink(now, 3));
        setCall("CORE EXPOSED");
        setGo(GO.fire);
      } else {
        chargeTenths = -1;
        showCall(false);
      }
    },
  };
}

export function createMission(slots: Slots, env: HudEnv): Instrument {
  const bar = createFrigateBar(slots.stack);
  const banner = createBanner(slots.announce, env);
  const alarm = createAlarm(slots.announce, slots.world, env);

  return {
    name: "mission",

    event(ev: GameEvent, w: World) {
      bar.event(ev, w);
      switch (ev.kind) {
        case "phase": if (ev.name) banner.show(ev.name, ev.sub, "nominal", w.time); break;
        case "bossWarning": alarm.fire(w.time); break;
        case "bossDeath": banner.show("FRIGATE DESTROYED", "reactor breach — range is clear", "ready", w.time); break;
        case "bossEscape": banner.show("FRIGATE ESCAPED", "it jumped out before the core gave way", "caution", w.time); break;
        default: break;
      }
    },

    reset() {
      bar.reset();
      banner.reset();
      alarm.reset();
    },

    frame(view: FrameView) {
      if (!env.flying) return;
      const now = view.simTime;
      bar.frame(view);
      alarm.frame(now, view.time.paused);
      banner.hold(alarm.active(now), now, view.T.hudBannerTime);
      banner.frame(now, view.T.hudBannerTime, view.time.paused);
    },

    dispose() {
      bar.root.remove();
      banner.root.remove();
      alarm.root.remove();
      alarm.edge.remove();
    },
  };
}
