// weapons.ts — the weapons cluster (bottom right): three rows, three identities.
//
//   GATLING    a heat bar. Amber past T.hudHeatCaution, then OVERHEAT in red while
//              the hard lock-out cools all the way back down — with the seconds
//              left, because "when do I get my gun back" is the only question then.
//   ARTILLERY  one long reload bar and a count of seconds; READY in mint.
//   ROCKETS    a rack of rounds (the next one visibly recharging, with its timer)
//              and what the lock-on system is doing — because a rocket only
//              leaves the rail on a hard lock.
//
// Each row carries the icon of the control that fires it, lit while held, and a
// refused press knocks its row sideways.
import "./clusters.css";
import type { GameEvent, World } from "../world.ts";
import type { Tuning } from "../tuning.ts";
import type { FrameView } from "../loop.ts";
import type { HudEnv, Instrument, Slots } from "./layout.ts";
import { h, attrWriter, classWriter, numberWriter, placeWriter, scaleWriter, shownWriter, textWriter, varWriter } from "./dom.ts";
import { NEVER, blink, clamp01, jolt, within } from "./motion.ts";
import { createGlyph, type ControlId } from "./glyphs.ts";

const MAX_ROUNDS = 6;

function createRow(root: HTMLElement, name: string, control: ControlId) {
  const el = root.appendChild(h("div", "fi-wpn"));
  const glyph = createGlyph(control);
  el.appendChild(h("div", "fi-wpn-key")).appendChild(glyph.el);
  const body = el.appendChild(h("div", "fi-wpn-body"));
  const head = body.appendChild(h("div", "fi-cl-head"));
  head.appendChild(h("span", "fi-wpn-name", name));
  const state = head.appendChild(h("span", "fi-cl-state"));
  return {
    body,
    glyph,
    setTone: attrWriter(el, "data-tone"),
    setState: textWriter(state),
    setStateTone: attrWriter(state, "data-tone"),
    dimState: classWriter(state, "is-dim"),
    flash: classWriter(el, "is-flash"),
    place: placeWriter(el),
  };
}

export function createWeapons(slots: Slots, env: HudEnv): Instrument {
  const root = slots.bottomRight.appendChild(h("div", "fi-weapons fi-instr"));

  // ── gatling: heat ──
  const gatling = createRow(root, "GATLING", "gatling");
  const heatGauge = gatling.body.appendChild(h("div", "fi-gauge fi-gauge--cut"));
  const fillHeat = scaleWriter(heatGauge.appendChild(h("i")));
  const setCaution = varWriter(heatGauge.appendChild(h("b", "fi-wpn-mark")), "--at");

  // ── artillery: reload ──
  const artillery = createRow(root, "ARTILLERY", "artillery");
  const reloadGauge = artillery.body.appendChild(h("div", "fi-gauge"));
  const fillReload = scaleWriter(reloadGauge.appendChild(h("i")));
  let reloadTenths = -1, coolTenths = -1;

  // ── rockets: the rack ──
  const rockets = createRow(root, "ROCKETS", "rocket");
  const rackRow = rockets.body.appendChild(h("div", "fi-rack"));
  const rack = rackRow.appendChild(h("div", "fi-rack-rounds"));
  const regen = rackRow.appendChild(h("span", "fi-rack-regen"));
  const showRegen = shownWriter(regen, false);
  const setRegen = numberWriter(regen, (n) => `+1 in ${n} s`);
  const rounds: { setState: (v: string) => void; charge: (v: number) => void }[] = [];
  let roundCount = 0;
  const buildRack = (count: number) => {
    roundCount = count;
    rounds.length = 0;
    rack.replaceChildren();
    for (let i = 0; i < count; i++) {
      const round = rack.appendChild(h("div", "fi-round"));
      rounds.push({ setState: attrWriter(round, "data-state"), charge: scaleWriter(round.appendChild(h("i"))) });
    }
  };

  let overheatAt = NEVER, cooledAt = NEVER, readyAt = NEVER, launchAt = NEVER, regenAt = NEVER;
  let artyDeniedAt = NEVER, rocketDeniedAt = NEVER, deniedEmpty = false;
  let tuned: Tuning | null = null;

  return {
    name: "weapons cluster",

    event(ev: GameEvent, w: World) {
      switch (ev.kind) {
        case "overheat": overheatAt = w.time; break;
        case "gatlingReady": cooledAt = w.time; break;
        case "artyReady": readyAt = w.time; break;
        case "artyDenied": artyDeniedAt = w.time; break;
        case "rocketLaunch": launchAt = w.time; break;
        case "rocketRegen": regenAt = w.time; break;
        case "rocketDenied": rocketDeniedAt = w.time; deniedEmpty = ev.reason === "empty"; break;
        default: break;
      }
    },

    reset() {
      overheatAt = cooledAt = readyAt = launchAt = regenAt = artyDeniedAt = rocketDeniedAt = NEVER;
    },

    frame(view: FrameView) {
      if (!env.flying) return;
      const { w, T, meta } = view;
      const g = w.weapons;
      const now = view.simTime;
      const knock = env.calm ? 0 : env.u * 0.45;
      if (T !== tuned) {
        tuned = T;
        setCaution((clamp01(T.hudHeatCaution) * 100).toFixed(1) + "%");
      }

      // ── gatling ──
      const firing = view.input.gatlingHeld && !g.overheated && g.gatlingSpool > 0.05 && w.ship.alive;
      const hot = g.heat >= T.hudHeatCaution;
      gatling.setTone(g.overheated ? "danger" : hot ? "caution" : "nominal");
      if (g.overheated) {
        // cooling is linear: what is left of the heat bar is what is left of the wait
        const tenths = Math.ceil(g.heat * T.coolTime * 10);
        if (tenths !== coolTenths) {
          coolTenths = tenths;
          gatling.setState(`OVERHEAT ${(tenths / 10).toFixed(1)} s`);
        }
      } else {
        coolTenths = -1;
        gatling.setState(hot ? "HOT" : firing ? "FIRING" : "READY");
      }
      gatling.setStateTone(g.overheated ? "danger" : hot ? "caution" : firing ? "ink" : "ready");
      gatling.dimState(g.overheated && !blink(now, 5));
      gatling.flash(within(now, cooledAt, 0.3));
      fillHeat(g.heat);
      gatling.place(jolt(now, overheatAt, 0.4, 4) * knock, 0);
      gatling.glyph.update(meta);

      // ── artillery ──
      const reloading = g.artilleryReload > 0;
      const refused = reloading && within(now, artyDeniedAt, 0.7);
      artillery.setTone(reloading ? "caution" : "ready");
      if (reloading) {
        const tenths = Math.ceil(g.artilleryReload * 10);
        if (tenths !== reloadTenths) {
          reloadTenths = tenths;
          artillery.setState((tenths / 10).toFixed(1) + " s");
        }
      } else {
        reloadTenths = -1;
        artillery.setState("READY");
      }
      artillery.setStateTone(refused ? "danger" : reloading ? "caution" : "ready");
      fillReload(reloading ? 1 - g.artilleryReload / Math.max(0.01, T.artilleryReloadTime) : 1);
      artillery.flash(within(now, readyAt, 0.3));
      artillery.place(jolt(now, artyDeniedAt, 0.3, 3) * knock, 0);
      artillery.glyph.update(meta);

      // ── rockets ──
      const max = Math.min(MAX_ROUNDS, Math.max(0, Math.round(T.rocketMax)));
      if (max !== roundCount) buildRack(max);
      const charging = g.rockets < max;
      for (let i = 0; i < roundCount; i++) {
        const r = rounds[i];
        if (i < g.rockets) { r.setState("full"); r.charge(1); }
        else if (i === g.rockets) { r.setState("charging"); r.charge(g.rocketRegen / Math.max(0.01, T.rocketRegenTime)); }
        else { r.setState("empty"); r.charge(0); }
      }
      showRegen(charging);
      if (charging) setRegen(Math.ceil(T.rocketRegenTime - g.rocketRegen));

      const lock = w.lock;
      const empty = g.rockets <= 0;
      // a refused press says why in red — for as long as the reason still holds
      const denied = within(now, rocketDeniedAt, 0.9) && (deniedEmpty ? empty : !lock.locked);
      rockets.setTone(empty ? "off" : lock.locked ? "lock" : "nominal");
      rockets.setState(denied && deniedEmpty ? "RACK EMPTY" : empty ? "EMPTY" : lock.locked ? "LOCK" : lock.targetId !== null && !denied ? "LOCKING" : "NO LOCK");
      rockets.setStateTone(denied ? "danger" : empty ? "off" : lock.locked ? "lock" : lock.targetId !== null ? "caution" : "off");
      rockets.flash(within(now, launchAt, 0.18) || within(now, regenAt, 0.3));
      rockets.place(jolt(now, rocketDeniedAt, 0.3, 3) * knock, 0);
      rockets.glyph.update(meta);
    },

    dispose() {
      root.remove();
    },
  };
}
