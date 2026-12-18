// status.ts — how you are doing: shield (top left), score and kill chain (top
// right), the sortie clock (top centre).
//
// All three are calm when nothing is happening and move only when the state
// does: the shield bar is knocked sideways by a hit and shows the chunk you
// just lost before it drains away; the score rolls up instead of jumping; the
// chain row does not exist until there is a chain.
import "./status.css";
import type { GameEvent, World } from "../world.ts";
import type { FrameView } from "../loop.ts";
import type { HudEnv, Instrument, Slots } from "./layout.ts";
import { h, attrWriter, classWriter, numberWriter, opacityWriter, placeWriter, scaleWriter, shownWriter, textWriter } from "./dom.ts";
import { NEVER, blink, clamp01, easeIn, easeOut, jolt, lerp, phase, within } from "./motion.ts";

const GHOST_HOLD = 0.14; // seconds the lost chunk of shield stays whole…
const GHOST_DRAIN = 0.5; // …and then takes to drain
const SCORE_DIGITS = 7;

function createShield(slot: HTMLElement, env: HudEnv) {
  const root = slot.appendChild(h("div", "fi-shield fi-instr"));
  const setTone = attrWriter(root, "data-tone");
  const place = placeWriter(root);
  const setPulse = classWriter(root, "is-pulse");
  const head = root.appendChild(h("div", "fi-shield-head"));
  const setLabel = textWriter(head.appendChild(h("span", "fi-label", "SHIELD")));
  const note = head.appendChild(h("span", "fi-shield-note"));
  const setNote = textWriter(note);
  const setNoteTone = attrWriter(note, "data-tone");
  const value = head.appendChild(h("span", "fi-read"));
  const setValue = numberWriter(value, (n) => String(n));
  const showValue = shownWriter(value);
  const bar = root.appendChild(h("div", "fi-gauge fi-gauge--cut"));
  const ghost = scaleWriter(bar.appendChild(h("i", "fi-shield-ghost")));
  const fill = scaleWriter(bar.appendChild(h("i")));
  const sheen = bar.appendChild(h("i", "fi-shield-sheen"));
  const showSheen = shownWriter(sheen, false);
  root.appendChild(h("div", "fi-rule"));

  let hitAt = NEVER, ghostFrom = 0, ghostNow = 0, shown = 1, sheenAt = -1, rebootTenths = -1;

  return {
    root,
    event(ev: GameEvent, w: World) {
      if (ev.kind !== "playerHit") return;
      ghostFrom = Math.max(ghostNow, shown);
      hitAt = w.time;
    },
    reset() { hitAt = NEVER; },
    frame(view: FrameView) {
      const { w, T } = view;
      const ship = w.ship;
      const now = view.simTime;
      const max = Math.max(1, T.shieldMax);
      const frac = clamp01(ship.shield / max);
      shown = frac;

      const age = now - hitAt;
      if (age < 0 || age > GHOST_HOLD + GHOST_DRAIN) ghostNow = frac;
      else ghostNow = lerp(ghostFrom, frac, age < GHOST_HOLD ? 0 : easeIn((age - GHOST_HOLD) / GHOST_DRAIN));
      place(env.calm ? 0 : jolt(now, hitAt, 0.35, 4) * env.u * 0.5, 0);

      if (!ship.alive) {
        // down: the bar becomes the reboot countdown
        setTone("danger");
        setPulse(blink(now, 4));
        setLabel("SHIELD DOWN");
        setNoteTone("caution");
        const tenths = Math.ceil(Math.max(0, ship.respawnT) * 10);
        if (tenths !== rebootTenths) {
          rebootTenths = tenths;
          setNote(`REBOOT ${(tenths / 10).toFixed(1)} s`);
        }
        showValue(false);
        fill(1 - clamp01(ship.respawnT / Math.max(0.01, T.respawnTime)));
        ghost(0);
        showSheen(false);
        return;
      }

      rebootTenths = -1;
      const low = frac <= 0.3;
      setTone(low ? "danger" : frac <= 0.55 ? "caution" : "nominal");
      setPulse(low && blink(now, 3));
      setLabel("SHIELD");
      showValue(true);
      setValue(Math.ceil(ship.shield));
      fill(frac);
      ghost(ghostNow);

      // regenerating: a glint runs along the part that is already back
      const regen = frac < 1 && ship.shieldDelay <= 0;
      setNoteTone(regen ? "ready" : "danger");
      setNote(regen ? "REGEN" : low ? "LOW" : "");
      showSheen(regen && !env.calm);
      if (regen && !env.calm) {
        const travel = now * 1.3;
        const at = Math.round((travel - Math.floor(travel)) * frac * 50);
        if (at !== sheenAt) {
          sheenAt = at;
          sheen.style.transform = `translateX(${at * 10 - 100}%)`;
        }
      }
    },
  };
}

function createScore(slot: HTMLElement, env: HudEnv) {
  const root = slot.appendChild(h("div", "fi-score fi-instr"));
  root.appendChild(h("div", "fi-label", "SCORE"));
  const digits = root.appendChild(h("div", "fi-score-num"));
  const setPad = textWriter(digits.appendChild(h("span", "fi-score-pad")));
  const setDigits = textWriter(digits.appendChild(h("span")));
  root.appendChild(h("div", "fi-rule fi-rule--right"));

  const chain = root.appendChild(h("div", "fi-chain"));
  const setChainState = attrWriter(chain, "data-state");
  const fadeChain = opacityWriter(chain);
  const lost = chain.appendChild(h("span", "fi-chain-lost", "CHAIN LOST"));
  lost.dataset.tone = "caution";
  const live = chain.appendChild(h("span", "fi-chain-live"));
  live.appendChild(h("span", "fi-label", "CHAIN"));
  const setCount = numberWriter(live.appendChild(h("span", "fi-read fi-chain-count")), (n) => String(n));
  const timer = live.appendChild(h("div", "fi-gauge fi-chain-timer"));
  const setTimerTone = attrWriter(timer, "data-tone");
  const fillTimer = scaleWriter(timer.appendChild(h("i")));
  const mult = live.appendChild(h("span", "fi-chain-mult"));
  const setMult = numberWriter(mult, (n) => "×" + n);
  const setMultTone = attrWriter(mult, "data-tone");
  const popMult = placeWriter(mult);

  let rolled = -1, drawn = -1;
  let comboAt = NEVER, lostAt = NEVER;

  return {
    root,
    event(ev: GameEvent, w: World) {
      if (ev.kind === "combo") comboAt = w.time;
      else if (ev.kind === "comboLost") lostAt = w.time;
    },
    reset() {
      comboAt = lostAt = NEVER;
      rolled = -1;
    },
    frame(view: FrameView) {
      const { w, T } = view;
      const now = view.simTime;

      // the score rolls toward its value (and snaps on the first frame of a new world)
      if (rolled < 0 || Math.abs(w.score - rolled) < 1) rolled = w.score;
      else rolled += (w.score - rolled) * (1 - Math.exp(-view.fxDt * 12));
      const whole = Math.round(rolled);
      if (whole !== drawn) {
        drawn = whole;
        const s = String(whole);
        setPad(s.length < SCORE_DIGITS ? "0".repeat(SCORE_DIGITS - s.length) : "");
        setDigits(s);
      }

      const c = w.combo;
      if (c.count > 0) {
        setChainState("live");
        fadeChain(1);
        setCount(c.count);
        const left = clamp01(c.timer / Math.max(0.01, T.comboWindow));
        fillTimer(left);
        setTimerTone(left < 0.3 ? "caution" : "nominal");
        setMult(c.mult);
        setMultTone(c.mult >= T.comboMaxMult ? "ready" : c.mult > 1 ? "ink" : "off");
        popMult(0, 0, env.calm ? 1 : 1 + 0.45 * (1 - easeOut(phase(now, comboAt, 0.28))));
      } else if (within(now, lostAt, 1.2)) {
        setChainState("lost");
        fadeChain(1 - easeIn(phase(now, lostAt, 1.2)));
      } else {
        setChainState("idle");
      }
    },
  };
}

function createClock(slot: HTMLElement) {
  const root = slot.appendChild(h("div", "fi-clock fi-instr"));
  const row = root.appendChild(h("div", "fi-clock-row"));
  const setLabel = textWriter(row.appendChild(h("span", "fi-label")));
  const setTime = textWriter(row.appendChild(h("span", "fi-read")));
  const setPhase = textWriter(root.appendChild(h("div", "fi-label fi-clock-phase")));
  let tenths = -1, lap = -2;
  return {
    root,
    frame(view: FrameView) {
      const m = view.w.mission;
      const lapNow = m.mode === "endless" ? m.loop : -1;
      if (lapNow !== lap) {
        lap = lapNow;
        setLabel(lap < 0 ? "SORTIE" : `ENDLESS · LOOP ${lap + 1}`);
      }
      const q = Math.floor(m.t * 10);
      if (q !== tenths) {
        tenths = q;
        const sec = Math.floor(q / 10) % 60;
        setTime(`${Math.floor(q / 600)}:${sec < 10 ? "0" : ""}${sec}.${q % 10}`);
      }
      setPhase(m.phase);
    },
  };
}

export function createStatus(slots: Slots, env: HudEnv): Instrument {
  const shield = createShield(slots.topLeft, env);
  const score = createScore(slots.topRight, env);
  const clock = createClock(slots.stack);
  return {
    name: "status",
    event(ev, w) {
      shield.event(ev, w);
      score.event(ev, w);
    },
    reset() {
      shield.reset();
      score.reset();
    },
    frame(view) {
      if (!env.flying) return;
      shield.frame(view);
      score.frame(view);
      clock.frame(view);
    },
    dispose() {
      shield.root.remove();
      score.root.remove();
      clock.root.remove();
    },
  };
}
