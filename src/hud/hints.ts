// hints.ts — one control prompt at a time, with the live key icon.
//
// The director raises hint { id } when a control first becomes useful. The
// prompt names the key on the device in your hands, stays until you actually
// do the thing (then confirms it with a tick of mint and steps aside), and
// gives up quietly after T.hudHintTime. The autopilot doing it does not count,
// and a pilot who is already doing it is not told to.
//
// Its place is above the key strip — except on a touch screen held upright,
// where the stick and the buttons leave no room there: then it queues with the
// notices, under the top stack.
import "./notices.css";
import type { GameEvent, GameEventKind, World } from "../world.ts";
import type { FrameView } from "../loop.ts";
import type { HudEnv, Instrument, Slots } from "./layout.ts";
import { h, attrWriter, opacityWriter, placeWriter, shownWriter, textWriter } from "./dom.ts";
import { NEVER, clamp01, easeOut } from "./motion.ts";
import { TOUCH_LABEL, createGlyph, type ButtonId, type ControlId, type Glyph } from "./glyphs.ts";

type HintId = Extract<GameEvent, { kind: "hint" }>["id"];

interface HintText {
  controls: ControlId[];
  verb: string; // what to do with the control ("HOLD"), or "" for a plain press
  what: string;
  note: string;
  /** The event that proves the player did it. */
  done: GameEventKind;
  /** Held controls raise that event only once: is the ship already at it? (a boost held since before the hint) */
  doing?: (w: World) => boolean;
}

const HINTS: Record<HintId, HintText> = {
  gatling: { controls: ["gatling"], verb: "HOLD", what: "GATLING", note: "watch the heat", done: "gatlingFire" },
  artillery: { controls: ["artillery"], verb: "", what: "ARTILLERY", note: "one heavy shell", done: "artyLaunch" },
  rocket: { controls: ["rocket"], verb: "", what: "ROCKET", note: "needs a lock", done: "rocketLaunch" },
  roll: { controls: ["rollL", "rollR"], verb: "", what: "BARREL ROLL", note: "bats shots back", done: "rollStart", doing: (w) => w.ship.rolling },
  boost: { controls: ["boost"], verb: "HOLD", what: "BOOST", note: "", done: "boostStart", doing: (w) => w.ship.thrust > 0.5 },
  brake: { controls: ["brake"], verb: "HOLD", what: "BRAKE", note: "", done: "brakeStart", doing: (w) => w.ship.thrust < -0.5 },
};

const CONFIRM = 0.55; // seconds the "you did it" tick stays up
const FADE = 0.35;

export function createHints(slots: Slots, env: HudEnv): Instrument {
  const root = slots.bottomCentre.appendChild(h("div", "fi-hint fi-instr"));
  const setShown = shownWriter(root, false);
  const setState = attrWriter(root, "data-state");
  const fade = opacityWriter(root);
  const rise = placeWriter(root);
  const setVerb = textWriter(root.appendChild(h("span", "fi-hint-verb")));
  const keys = root.appendChild(h("span", "fi-hint-keys"));
  const what = root.appendChild(h("span", "fi-hint-what"));
  const setWhat = textWriter(what);
  const showWhat = shownWriter(what);
  const setNote = textWriter(root.appendChild(h("span", "fi-hint-note")));

  // every glyph a hint can need, built once; a hint only chooses which ones are in the row
  const glyphs = new Map<ControlId, Glyph>();
  for (const id of ["gatling", "artillery", "rocket", "rollL", "rollR", "boost", "brake"] as ControlId[]) glyphs.set(id, createGlyph(id));
  let showing: Glyph[] = [];

  let current: HintText | null = null;
  let shownAt = NEVER, doneAt = NEVER;
  let autopilot = false;
  /** On a touch screen the on-screen button already carries this hint's word ("HOLD [BOOST]"). */
  let namedByButton = false;
  let upright = false;

  return {
    name: "hints",

    event(ev: GameEvent, w: World) {
      if (ev.kind === "hint") {
        const hint = HINTS[ev.id];
        if (!autopilot && hint.doing?.(w)) return;
        current = hint;
        namedByButton = hint.controls.length === 1 && TOUCH_LABEL[hint.controls[0] as ButtonId] === hint.what;
        shownAt = w.time;
        doneAt = NEVER;
        setVerb(current.verb);
        setWhat(current.what);
        setNote(current.note);
        showing = current.controls.map((id) => glyphs.get(id)!);
        keys.replaceChildren(...showing.map((g) => g.el));
      } else if (current && ev.kind === current.done && !autopilot && doneAt === NEVER) {
        doneAt = w.time;
      }
    },

    reset() {
      current = null;
      shownAt = doneAt = NEVER;
    },

    frame(view: FrameView) {
      autopilot = view.autopilot;
      if (!env.flying) return;
      const squeezed = view.meta.device === "touch" && env.width <= env.height;
      if (squeezed !== upright) {
        upright = squeezed;
        if (upright) slots.notices.prepend(root);
        else slots.bottomCentre.prepend(root);
      }
      const now = view.simTime;
      const age = now - shownAt;
      if (current && doneAt === NEVER && !autopilot && current.doing?.(view.w)) doneAt = view.w.time;
      const done = doneAt !== NEVER;
      const end = done ? doneAt + CONFIRM : shownAt + view.T.hudHintTime;
      const live = current !== null && age >= 0 && now < end + FADE;
      setShown(live);
      if (!live) return;

      const arrive = easeOut(clamp01(age / 0.3));
      const leave = clamp01((now - end) / FADE);
      setState(done ? "done" : "ask");
      showWhat(!(namedByButton && view.meta.device === "touch"));
      fade(arrive * (1 - leave));
      rise(0, env.calm ? 0 : (1 - arrive) * env.u * 1.2);
      for (const g of showing) g.update(view.meta);
    },

    dispose() {
      root.remove();
    },
  };
}
