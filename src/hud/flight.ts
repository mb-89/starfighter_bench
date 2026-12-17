// flight.ts — the flight cluster (bottom left): how fast, and how much thrust
// is left.
//
// Boost and brake drain one shared tank (ship.energy). The gauge shows the
// tank, a notch marks the level it must climb back to after running dry
// (T.energyRelockAt), and while it is locked out the whole row says so — a held
// boost key that does nothing must never be a mystery.
import "./clusters.css";
import type { GameEvent, World } from "../world.ts";
import type { Tuning } from "../tuning.ts";
import type { FrameView } from "../loop.ts";
import type { HudEnv, Instrument, Slots } from "./layout.ts";
import { h, attrWriter, classWriter, numberWriter, placeWriter, scaleWriter, slideWriter, textWriter, varWriter } from "./dom.ts";
import { NEVER, blink, clamp01, jolt } from "./motion.ts";
import { createGlyph } from "./glyphs.ts";

export function createFlight(slots: Slots, env: HudEnv): Instrument {
  const root = slots.bottomLeft.appendChild(h("div", "fi-flight fi-instr"));

  // ── velocity ──
  const head = root.appendChild(h("div", "fi-cl-head"));
  head.appendChild(h("span", "fi-label", "VELOCITY"));
  const state = head.appendChild(h("span", "fi-cl-state"));
  const setState = textWriter(state);
  const setStateTone = attrWriter(state, "data-tone");

  const speedRow = root.appendChild(h("div", "fi-flight-speed"));
  const setSpeed = numberWriter(speedRow.appendChild(h("span", "fi-read")), (n) => String(n));
  speedRow.appendChild(h("span", "fi-unit", "m/s"));
  // a tape from brake speed to boost speed: the caret is where you are, the notch is cruise
  const tape = speedRow.appendChild(h("div", "fi-tape"));
  const setCruise = varWriter(tape, "--cruise");
  const caret = tape.appendChild(h("i", "fi-tape-caret"));
  const slideCaret = slideWriter(caret);
  const setCaretTone = attrWriter(caret, "data-tone");

  // ── thrusters ──
  const thr = root.appendChild(h("div", "fi-thr"));
  const setThrTone = attrWriter(thr, "data-tone");
  const placeThr = placeWriter(thr);
  const thrHead = thr.appendChild(h("div", "fi-cl-head"));
  thrHead.appendChild(h("span", "fi-label", "THRUSTERS"));
  const lockNote = thrHead.appendChild(h("span", "fi-cl-state"));
  const setLockNote = textWriter(lockNote);
  const dimLockNote = classWriter(lockNote, "is-dim");
  const setEnergy = numberWriter(thrHead.appendChild(h("span", "fi-read fi-thr-pct")), (n) => n + "%");
  const gauge = thr.appendChild(h("div", "fi-gauge"));
  const fill = scaleWriter(gauge.appendChild(h("i")));
  const notch = gauge.appendChild(h("b", "fi-thr-notch"));
  const setNotch = varWriter(notch, "--at");

  // ── the two keys ──
  const keys = root.appendChild(h("div", "fi-flight-keys"));
  const dimKeys = classWriter(keys, "is-locked");
  const boost = createGlyph("boost");
  const brake = createGlyph("brake");
  keys.append(boost.el, h("span", "fi-label", "BOOST"), brake.el, h("span", "fi-label", "BRAKE"));

  let emptyAt = NEVER;
  let tuned: Tuning | null = null;

  return {
    name: "flight cluster",

    event(ev: GameEvent, w: World) {
      if (ev.kind === "energyEmpty") emptyAt = w.time;
    },

    reset() { emptyAt = NEVER; },

    frame(view: FrameView) {
      if (!env.flying) return;
      const { w, T } = view;
      const ship = w.ship;
      const now = view.simTime;

      const span = Math.max(1, T.boostSpeed - T.brakeSpeed);
      if (T !== tuned) {
        // the scale marks only move when a tuning number does
        tuned = T;
        setCruise((clamp01((T.cruiseSpeed - T.brakeSpeed) / span) * 100).toFixed(1) + "%");
        setNotch((clamp01(T.energyRelockAt) * 100).toFixed(1) + "%");
      }
      setSpeed(w.speed);
      slideCaret((w.speed - T.brakeSpeed) / span);

      const boosting = ship.thrust > 0.05, braking = ship.thrust < -0.05;
      setState(boosting ? "BOOST" : braking ? "BRAKE" : "CRUISE");
      const tone = boosting ? "ink" : braking ? "caution" : "off";
      setStateTone(tone);
      setCaretTone(tone === "off" ? "nominal" : tone);

      const locked = ship.energyLocked;
      setThrTone(locked ? "danger" : ship.energy < 0.25 ? "caution" : "nominal");
      setLockNote(locked ? "LOCKED OUT" : "");
      dimLockNote(locked && !blink(now, 4));
      setEnergy(Math.round(ship.energy * 100));
      fill(ship.energy);
      placeThr(env.calm ? 0 : jolt(now, emptyAt, 0.35, 4) * env.u * 0.45, 0);

      dimKeys(locked);
      boost.update(view.meta);
      brake.update(view.meta);
    },

    dispose() {
      root.remove();
    },
  };
}
