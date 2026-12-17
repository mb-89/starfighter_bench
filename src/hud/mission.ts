// mission.ts — what the sortie is asking of you: the phase banner, the frigate
// bar, and the alarm that announces it.
//
// The director (systems/mission.ts) only says WHAT happened — phase { name, sub },
// bossWarning, the Boss record in the world. How that reads is decided here:
//   • a phase slides in under the clock, holds for T.hudBannerTime, and leaves
//   • bossWarning takes that same slot over with a hazard band and a red edge
//   • while world.boss exists a bar under the clock tracks the fight: turrets
//     left, then core integrity, and the two calls that matter in the moment —
//     CORE EXPOSED (shoot now) and LANCE CHARGING (move now, and which way)
import "./mission.css";
import type { Boss, GameEvent, World } from "../world.ts";
import type { FrameView } from "../loop.ts";
import type { HudEnv, Instrument, Slots } from "./layout.ts";
import { h, attrWriter, classWriter, opacityWriter, placeWriter, scaleWriter, shownWriter, textWriter } from "./dom.ts";
import { NEVER, blink, clamp01, easeIn, easeOut, phase, within } from "./motion.ts";

const BANNER_IN = 0.45, BANNER_OUT = 0.4;
const ALARM_TIME = 3.6;
const MAX_TURRETS = 8;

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
    frame(now: number, stay: number) {
      const total = BANNER_IN + stay + BANNER_OUT;
      const live = !held && within(now, at, total);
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
    frame(now: number) {
      const live = within(now, at, ALARM_TIME);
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
  const arrow = call.appendChild(h("span", "fi-boss-break"));
  const setArrow = textWriter(arrow);

  const turrets: ((on: boolean) => void)[] = [];
  let phaseAt = NEVER, chargeTenths = -1;

  /** 0..1 hit points left on one of the frigate's parts (0 once it is gone). */
  const integrityOf = (w: World, id: number): number => {
    for (const e of w.enemies) if (e.id === id) return e.alive ? Math.max(0, e.hp) / Math.max(1, e.maxHp) : 0;
    return 0;
  };

  /** Which way is clear of the lance: away from it, or toward the roomier side if it is dead ahead. */
  const breakCall = (w: World, boss: Boss): string => {
    const dx = w.ship.pos.x - boss.beamX;
    const right = Math.abs(dx) >= 1 ? dx > 0 : boss.beamX < 0;
    return right ? "BREAK RIGHT ▶" : "◀ BREAK LEFT";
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
        const on = integrityOf(w, boss.turretIds[i]) > 0;
        turrets[i](on);
        if (on) up++;
      }
      const integrity = integrityOf(w, boss.coreId);
      const exposed = boss.state === "core" && boss.shutter > 0.5;
      fillCore(integrity);
      setCoreState(boss.state === "core" ? (exposed ? "open" : "shut") : boss.state === "dying" ? "gone" : "sealed");

      switch (boss.state) {
        case "arriving": setState("INBOUND"); setStateTone("caution"); break;
        case "turrets": setState(`TURRETS ${up}/${count}`); setStateTone("enemy"); break;
        case "core": setState(`CORE ${Math.ceil(integrity * 100)}%`); setStateTone("enemy"); break;
        case "dying": setState("BREAKING UP"); setStateTone("ink"); break;
        default: setState("WITHDRAWING"); setStateTone("caution"); break;
      }

      // the call line: one instruction, the most urgent one
      if (boss.beamOn) {
        chargeTenths = -1;
        showCall(true);
        setCallTone("danger");
        dimCall(false);
        setCall("LANCE FIRING");
        setArrow(breakCall(w, boss));
      } else if (boss.beamCharge > 0) {
        showCall(true);
        setCallTone("danger");
        dimCall(!blink(now, 6));
        const tenths = Math.ceil((1 - clamp01(boss.beamCharge)) * T.bossBeamCharge * 10);
        if (tenths !== chargeTenths) {
          chargeTenths = tenths;
          setCall(`LANCE CHARGING ${(tenths / 10).toFixed(1)} s`);
        }
        setArrow(breakCall(w, boss));
      } else if (exposed) {
        chargeTenths = -1;
        showCall(true);
        setCallTone("ready");
        dimCall(!blink(now, 3));
        setCall("CORE EXPOSED");
        setArrow("FIRE");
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
      alarm.frame(now);
      banner.hold(alarm.active(now), now, view.T.hudBannerTime);
      banner.frame(now, view.T.hudBannerTime);
    },

    dispose() {
      bar.root.remove();
      banner.root.remove();
      alarm.root.remove();
      alarm.edge.remove();
    },
  };
}
