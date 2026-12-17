// glyphs.ts — "the keys are shown as small icons on screen."
//
// One glyph per control, drawn from input.ts's binding tables, so the HUD can
// never show a key the game does not read. A glyph follows the live device:
// a keycap with the label printed on THIS keyboard, a gamepad button drawn as
// the button it is (round face buttons, bumpers, triggers), or the name of the
// on-screen touch button. It lights while the control is physically held.
import "./glyphs.css";
import { KEY_BINDINGS, PAD_BINDINGS, keyLabel, type ActionId, type Device, type InputMeta } from "../input.ts";
import { h, attrWriter, classWriter, textWriter } from "./dom.ts";

/** Everything the HUD can draw an icon for. */
export type ControlId = "steer" | "boost" | "brake" | "gatling" | "artillery" | "rocket" | "rollL" | "rollR" | "pause" | "confirm";
export type ButtonId = Exclude<ControlId, "steer">;
type Bound = Exclude<ActionId, "up" | "down" | "left" | "right">;

export interface Glyph {
  el: HTMLElement;
  /** Redraw for the live device if it changed, and light up while held. Cheap when nothing did. */
  update(meta: InputMeta): void;
}

/** The controls, in the order the HUD always lists them (key strip, title card, help card). */
export const CONTROLS: { name: string; short: string; note: string; ids: ControlId[] }[] = [
  { name: "STEER", short: "STEER", note: "", ids: ["steer"] },
  { name: "BOOST", short: "BOOST", note: "hold", ids: ["boost"] },
  { name: "BRAKE", short: "BRAKE", note: "hold", ids: ["brake"] },
  { name: "GATLING", short: "GATLING", note: "hold", ids: ["gatling"] },
  { name: "ARTILLERY", short: "ARTILLERY", note: "", ids: ["artillery"] },
  { name: "ROCKET", short: "ROCKET", note: "needs a lock", ids: ["rocket"] },
  { name: "BARREL ROLL", short: "ROLL", note: "bats shots back", ids: ["rollL", "rollR"] },
  { name: "PAUSE", short: "PAUSE", note: "", ids: ["pause"] },
];

/** "Confirm" is the gatling's button (Space / A): input.ts reads it that way. */
export const BOUND: Record<ButtonId, Bound> = {
  boost: "boost", brake: "brake", gatling: "gatling", artillery: "artillery", rocket: "rocket",
  rollL: "rollL", rollR: "rollR", pause: "pause", confirm: "gatling",
};

/** How each pad button is drawn. */
const PAD_SHAPE: Record<Bound, string> = {
  gatling: "face", rocket: "face", artillery: "face",
  rollL: "bumper-l", rollR: "bumper-r", brake: "trigger-l", boost: "trigger-r", pause: "start",
};

/** The words on the on-screen touch buttons (touch.ts draws the same ones). */
export const TOUCH_LABEL: Record<ButtonId, string> = {
  gatling: "GUN", artillery: "ARTY", rocket: "RKT", rollL: "ROLL L", rollR: "ROLL R",
  boost: "BOOST", brake: "BRAKE", pause: "PAUSE", confirm: "TAP",
};

/** The keyboard layout arrives a moment after boot; labels are re-read this often (in frames). */
const RELABEL_EVERY = 120;

function createButton(id: ButtonId, pinned?: Device): Glyph {
  const action = BOUND[id];
  const el = h("span", "fi-key");
  const setShape = attrWriter(el, "data-shape");
  const setLabel = textWriter(el);
  const setLit = classWriter(el, "is-lit");
  let device: Device | "" = "";
  let age = 0;
  return {
    el,
    update(meta) {
      const want = pinned ?? meta.device;
      if (want !== device || ++age >= RELABEL_EVERY) {
        device = want;
        age = 0;
        if (device === "gamepad") { setShape(PAD_SHAPE[action]); setLabel(PAD_BINDINGS[action].glyph); }
        else if (device === "touch") { setShape("touch"); setLabel(TOUCH_LABEL[id]); }
        else { setShape("key"); setLabel(keyLabel(KEY_BINDINGS[action][0])); }
      }
      setLit(meta.held[action]);
    },
  };
}

const STEER_KEYS = ["up", "left", "down", "right"] as const;

/** Steering: W over A S D on a keyboard; a stick with a live thumb on a pad or a touch screen. */
function createSteer(pinned?: Device): Glyph {
  const el = h("span", "fi-steer");
  const setDevice = attrWriter(el, "data-device");
  const keys = STEER_KEYS.map((action) => {
    const key = h("span", "fi-key");
    key.dataset.shape = "key";
    el.appendChild(key);
    return { action, setLabel: textWriter(key), setLit: classWriter(key, "is-lit") };
  });
  const stick = el.appendChild(h("span", "fi-stick"));
  const thumb = stick.appendChild(h("i"));
  let device: Device | "" = "";
  let age = 0;
  let tx = 0, ty = 0;
  return {
    el,
    update(meta) {
      const want = pinned ?? meta.device;
      if (want !== device || ++age >= RELABEL_EVERY) {
        device = want;
        age = 0;
        setDevice(device);
        for (const k of keys) k.setLabel(keyLabel(KEY_BINDINGS[k.action][0]));
      }
      if (device === "keyboard") {
        for (const k of keys) k.setLit(meta.held[k.action]);
        return;
      }
      // the thumb travels 60 % of its own width: whole per-cent steps are finer than a pixel
      const m = Math.max(1, Math.hypot(meta.stickX, meta.stickY));
      const x = Math.round((meta.stickX / m) * 60), y = Math.round((meta.stickY / m) * 60);
      if (x !== tx || y !== ty) {
        tx = x; ty = y;
        thumb.style.transform = `translate(${x}%,${y}%)`;
      }
    },
  };
}

/** A control's icon. It follows the live device unless `pinned` to one (the help card shows both). */
export function createGlyph(id: ControlId, pinned?: Device): Glyph {
  return id === "steer" ? createSteer(pinned) : createButton(id, pinned);
}

export interface Keycap {
  el: HTMLElement;
  /** Re-read the label (the real keyboard layout may have arrived since it was built). */
  refresh(): void;
}

/** Dev keys input.ts has no short name for (it only names the keys it reads itself). */
const DEV_LABEL: Record<string, string> = { Comma: ",", Slash: "/" };

function capLabel(code: string): string {
  const label = keyLabel(code);
  return label === code ? DEV_LABEL[code] ?? label : label;
}

/** A plain keycap for one physical key (KeyboardEvent.code): the dev and time-control keys. */
export function createKeycap(code: string): Keycap {
  const el = h("span", "fi-key");
  el.dataset.shape = "key";
  const setLabel = textWriter(el);
  setLabel(capLabel(code));
  return { el, refresh() { setLabel(capLabel(code)); } };
}
