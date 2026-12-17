// timecontrol.ts — what TIME is doing, and who is flying.
//
// The README's feel-debugging tools are only tools if their state is visible
// at a glance. So, under the sortie clock:
//   AUTOPILOT   whenever the autopilot has the stick, and how to take it back
//   REPLAY LOOP whenever the flight tape is re-flying your last seconds, how far
//               round the lap is, and the key that hands the stick back
//   0.25×       whenever the time scale is not 1, and the key that undoes it
// (the pause card, card-pause.ts, sits just below them), and on the bottom edge
// one dim line of sim statistics: frame rate, frame time, sim steps per frame,
// the fixed sim rate, draw calls, hot reloads survived.
import "./notices.css";
import type { FrameView } from "../loop.ts";
import type { Engine } from "../render/scene.ts";
import type { HudEnv, Instrument, Slots } from "./layout.ts";
import { h, attrWriter, numberWriter, scaleWriter, shownWriter, textWriter } from "./dom.ts";
import { createKeycap } from "./glyphs.ts";

const STATS_EVERY = 0.25; // seconds between refreshes of the stats line (real time)

export function createTimeControl(slots: Slots, _env: HudEnv): Instrument {
  const chips = slots.stack.appendChild(h("div", "fi-time"));

  const auto = chips.appendChild(h("div", "fi-chip"));
  auto.dataset.tone = "caution";
  const showAuto = shownWriter(auto, false);
  auto.appendChild(h("b", "", "AUTOPILOT"));
  const takeKey = createKeycap("KeyO");
  const showTakeKey = shownWriter(takeKey.el, false);
  auto.appendChild(takeKey.el);
  const setTake = textWriter(auto.appendChild(h("span")));

  const replay = chips.appendChild(h("div", "fi-chip"));
  replay.dataset.tone = "caution";
  const showReplay = shownWriter(replay, false);
  replay.appendChild(h("b", "", "REPLAY LOOP"));
  const fillLap = scaleWriter(replay.appendChild(h("div", "fi-gauge fi-chip-lap")).appendChild(h("i")));
  const stopKey = createKeycap("Slash");
  replay.append(stopKey.el, h("span", "", "TAKES THE STICK"));

  const scale = chips.appendChild(h("div", "fi-chip"));
  scale.dataset.tone = "caution";
  const showScale = shownWriter(scale, false);
  const setScale = numberWriter(scale.appendChild(h("b")), (n) => Math.round(n * 100) / 100 + "×", 0.01);
  const setScaleWord = textWriter(scale.appendChild(h("span")));
  const realKey = createKeycap("Digit1");
  scale.append(realKey.el, h("span", "", "REAL TIME"));

  const stats = slots.bottomCentre.appendChild(h("div", "fi-stats"));
  const showStats = shownWriter(stats);
  const setStats = textWriter(stats);
  const setStatsTone = attrWriter(stats, "data-tone");

  let statsClock = STATS_EVERY, frames = 0, steps = 0;
  let relabel = 0;

  return {
    name: "time control",

    frame(view: FrameView, engine: Engine | null) {
      const { time, clock, w, tape } = view;

      // who is flying: the tape while it loops, else maybe the autopilot (the
      // title card's attract mode needs no label)
      showReplay(tape.loop);
      if (tape.loop) fillLap((tape.tick - tape.loopStart) / Math.max(1, tape.loopEnd - tape.loopStart));
      const autopilot = view.autopilot && !tape.loop && w.mission.mode !== "title";
      showAuto(autopilot);
      if (autopilot) {
        const asked = view.settings.autopilot; // engaged with O: only O hands the stick back
        showTakeKey(asked);
        setTake(asked ? "TAKES THE STICK" : "TOUCH A CONTROL TO FLY");
      }

      // slowed or sped up
      const scaled = time.scale !== 1;
      showScale(scaled);
      if (scaled) {
        setScale(time.scale);
        setScaleWord(time.scale < 1 ? "SLOW MOTION" : "FAST FORWARD");
      }

      if (++relabel >= 120) {
        relabel = 0;
        takeKey.refresh();
        stopKey.refresh();
        realKey.refresh();
      }

      // the stats line, averaged over a short window so it can actually be read
      const wanted = view.T.hudSimStats;
      showStats(wanted);
      if (!wanted) return;
      frames += 1;
      steps += clock.stepsThisFrame;
      statsClock += view.frameDt;
      if (statsClock < STATS_EVERY) return;
      const perFrame = steps / frames;
      const info = engine ? engine.info() : null;
      setStats(
        `${clock.fps.toFixed(0)} fps · ${clock.frameMs.toFixed(1)} ms · ${perFrame.toFixed(perFrame % 1 === 0 ? 0 : 2)} steps/frame · sim ${view.simHz} Hz` +
        (info ? ` · ${info.drawCalls} draws` + (info.scale < 0.999 ? ` · res ${Math.round(info.scale * 100)}%` : "") : "") +
        ` · ${view.reloads} hot reload${view.reloads === 1 ? "" : "s"}`,
      );
      setStatsTone(clock.fps < 50 && !time.paused ? "caution" : "off");
      statsClock = 0; frames = 0; steps = 0;
    },

    dispose() {
      chips.remove();
      stats.remove();
    },
  };
}
