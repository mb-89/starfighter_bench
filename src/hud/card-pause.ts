// card-pause.ts — the pause card.
//
// Pause is also this game's microscope: you freeze a frame to LOOK at it, then
// walk it one 120 Hz tick at a time — forward, or back along the flight tape.
// So the card is a strip under the clock, never a curtain over the middle: the
// word, the tick counter (it kicks "+1" each time a single step runs), where
// "now" sits on the tape, and the keys that matter while frozen. On a touch
// screen that is the PAUSE button alone: the rest are keys it does not have.
import "./cards.css";
import type { FrameView } from "../loop.ts";
import type { HudEnv, Instrument } from "./layout.ts";
import { h, attrWriter, classWriter, numberWriter, opacityWriter, shownWriter, slideWriter, textWriter } from "./dom.ts";
import { createGlyph, createKeycap, type Keycap } from "./glyphs.ts";

const LEGEND: { label: string; codes: string[] }[] = [
  { label: "STEP", codes: ["Comma", "Period"] },
  { label: "REPLAY", codes: ["Slash"] },
  { label: "TIME SCALE", codes: ["BracketLeft", "BracketRight"] },
  { label: "REAL TIME", codes: ["Digit1"] },
  { label: "CONTROLS", codes: ["KeyH"] },
  { label: "RESTART", codes: ["Backspace"] },
];

export function createPauseCard(slot: HTMLElement, _env: HudEnv): Instrument {
  const root = slot.appendChild(h("div", "fi-pause"));
  const setShown = shownWriter(root, false);

  const head = root.appendChild(h("div", "fi-pause-head"));
  head.appendChild(h("i", "fi-pause-rule"));
  head.appendChild(h("div", "fi-pause-word", "PAUSED"));
  const counter = head.appendChild(h("div", "fi-pause-tick"));
  const setTick = numberWriter(counter.appendChild(h("span")), (n) => "TICK " + n);
  const fadeStep = opacityWriter(counter.appendChild(h("b", "", "+1")));
  head.appendChild(h("i", "fi-pause-rule"));

  // the flight tape: how much past there is to walk back into, and where we are in it
  const tape = root.appendChild(h("div", "fi-pause-tape"));
  const showTape = shownWriter(tape, false);
  const setReach = numberWriter(tape.appendChild(h("span", "fi-label")), (n) => `TAPE ${n.toFixed(1)} s`, 0.1);
  const slideNow = slideWriter(tape.appendChild(h("div", "fi-pause-track")).appendChild(h("i")));
  const behind = tape.appendChild(h("span", "fi-pause-behind"));
  const setBehind = textWriter(behind);
  const setBehindTone = attrWriter(behind, "data-tone");

  const legend = root.appendChild(h("div", "fi-pause-keys"));
  const setKeyless = classWriter(legend, "is-keyless");
  const resume = createGlyph("pause");
  const first = legend.appendChild(h("span", "fi-pause-key"));
  first.append(resume.el, h("span", "fi-label", "RESUME"));
  const keycaps: Keycap[] = [];
  for (const entry of LEGEND) {
    const item = legend.appendChild(h("span", "fi-pause-key"));
    for (const code of entry.codes) {
      const cap = createKeycap(code);
      keycaps.push(cap);
      item.appendChild(cap.el);
    }
    item.appendChild(h("span", "fi-label", entry.label));
  }

  let stepGlow = 0, relabel = 0, behindTicks = -1;

  return {
    name: "pause card",
    frame(view: FrameView) {
      const on = view.time.paused;
      setShown(on);
      if (!on) { stepGlow = 0; return; }
      setTick(view.w.tick);
      // a single step ran this frame: the "+1" lights and fades (real time — the sim is frozen)
      if (view.clock.stepsThisFrame > 0) stepGlow = 1;
      else stepGlow = Math.max(0, stepGlow - view.frameDt * 2);
      fadeStep(stepGlow);

      const { begin, end, tick } = view.tape;
      const recorded = end > begin;
      showTape(recorded);
      if (recorded) {
        setReach((end - begin) / view.simHz);
        slideNow((tick - begin) / (end - begin));
        const ticks = Math.max(0, end - tick);
        if (ticks !== behindTicks) {
          behindTicks = ticks;
          setBehind(ticks === 0 ? "LIVE" : `−${(ticks / view.simHz).toFixed(2)} s`);
          setBehindTone(ticks === 0 ? "off" : "caution");
        }
      }

      resume.update(view.meta);
      setKeyless(view.meta.device === "touch");
      if (++relabel >= 120) {
        relabel = 0;
        for (const cap of keycaps) cap.refresh();
      }
    },
    dispose() {
      root.remove();
    },
  };
}
