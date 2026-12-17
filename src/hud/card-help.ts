// card-help.ts — the controls card (H / F1): every control on both devices,
// and every dev key main.ts listens for.
//
// The flight half is generated from input.ts's binding tables (first binding,
// then the alternates), so it cannot drift from what the game actually reads.
// The dev half mirrors onDevKey in main.ts by hand — it is the one list in the
// HUD that has to be kept in step with another file.
import "./cards.css";
import { KEY_BINDINGS, keyLabel, type ActionId } from "../input.ts";
import type { FrameView } from "../loop.ts";
import type { HudEnv, Instrument } from "./layout.ts";
import { h, shownWriter } from "./dom.ts";
import { BOUND, CONTROLS, createGlyph, createKeycap, type ControlId, type Glyph, type Keycap } from "./glyphs.ts";

/** Time control: the README's feel-debugging keys. */
const TIME_KEYS: { codes: string[]; does: string }[] = [
  { codes: ["Comma", "Period"], does: "one 120 Hz tick back / forward · hold to scrub" },
  { codes: ["Slash"], does: "loop your last seconds of stick" },
  { codes: ["BracketLeft", "BracketRight"], does: "slower / faster · 0.1× to 4×" },
  { codes: ["Digit1"], does: "back to real time" },
];

/** Everything else onDevKey handles. */
const DEV_KEYS: { codes: string[]; does: string }[] = [
  { codes: ["KeyT"], does: "live tuning sliders" },
  { codes: ["KeyG"], does: "feel graphs" },
  { codes: ["KeyO"], does: "autopilot on / off" },
  { codes: ["Digit9", "Digit0"], does: "save state / restore it" },
  { codes: ["Backspace"], does: "restart the sortie" },
  { codes: ["KeyM", "KeyN"], does: "sound / music" },
  { codes: ["KeyU"], does: "hide the HUD" },
  { codes: ["KeyF"], does: "fullscreen" },
  { codes: ["KeyH", "F1"], does: "this card" },
];

/** The other keys bound to a control, after the one its icon shows. */
function alternates(id: ControlId): string[] {
  const actions: ActionId[] = id === "steer" ? ["up", "left", "down", "right"] : [BOUND[id]];
  const codes: string[] = [];
  for (const action of actions) {
    const [first, ...rest] = KEY_BINDINGS[action];
    for (const code of rest) if (keyLabel(code) !== keyLabel(first)) codes.push(code);
  }
  return codes;
}

export function createHelpCard(slot: HTMLElement, _env: HudEnv): Instrument {
  const root = slot.appendChild(h("div", "fi-help"));
  const setShown = shownWriter(root, false);
  const card = root.appendChild(h("div", "fi-plate fi-help-card"));
  const glyphs: Glyph[] = [];
  const keycaps: Keycap[] = [];
  const cap = (code: string) => {
    const k = createKeycap(code);
    keycaps.push(k);
    return k.el;
  };

  // ── flight: one row per control, keyboard and gamepad side by side ──
  const flight = card.appendChild(h("div", "fi-help-flight"));
  const head = flight.appendChild(h("div", "fi-help-row fi-help-row--head"));
  head.append(h("span", "fi-help-title", "FLIGHT"), h("span", "fi-label", "KEYBOARD"), h("span", "fi-label", "GAMEPAD"));
  for (const control of CONTROLS) {
    const row = flight.appendChild(h("div", "fi-help-row"));
    const name = row.appendChild(h("span", "fi-help-name", control.name));
    if (control.note) name.appendChild(h("small", "", control.note));
    const keyboard = row.appendChild(h("span", "fi-help-keys"));
    const pad = row.appendChild(h("span", "fi-help-keys"));
    for (const id of control.ids) {
      const onKeys = createGlyph(id, "keyboard");
      const onPad = createGlyph(id, "gamepad");
      glyphs.push(onKeys, onPad);
      keyboard.appendChild(onKeys.el);
      pad.appendChild(onPad.el);
    }
    const others = control.ids.flatMap(alternates);
    if (others.length) {
      keyboard.appendChild(h("i", "", "or"));
      for (const code of others) keyboard.appendChild(cap(code));
    }
    if (control.ids[0] === "steer") pad.append(h("i", "", "or"), h("em", "", "D-PAD"));
  }

  // ── time control and dev keys ──
  const side = card.appendChild(h("div", "fi-help-side"));
  const list = (title: string, entries: { codes: string[]; does: string }[], lead?: HTMLElement) => {
    side.appendChild(h("div", "fi-help-title", title));
    if (lead) side.appendChild(lead);
    for (const entry of entries) {
      const row = side.appendChild(h("div", "fi-help-item"));
      const keys = row.appendChild(h("span", "fi-help-keys"));
      for (const code of entry.codes) keys.appendChild(cap(code));
      row.appendChild(h("span", "fi-help-does", entry.does));
    }
  };
  const pauseRow = h("div", "fi-help-item");
  const pauseKeys = pauseRow.appendChild(h("span", "fi-help-keys"));
  const pause = createGlyph("pause", "keyboard");
  glyphs.push(pause);
  pauseKeys.appendChild(pause.el);
  pauseRow.appendChild(h("span", "fi-help-does", "pause / resume"));
  list("TIME CONTROL", TIME_KEYS, pauseRow);
  list("DEV", DEV_KEYS);

  let relabel = 0;
  return {
    name: "help card",
    frame(view: FrameView) {
      const on = view.settings.help;
      setShown(on);
      if (!on) return;
      for (const g of glyphs) g.update(view.meta);
      if (++relabel >= 120) {
        relabel = 0;
        for (const k of keycaps) k.refresh();
      }
    },
    dispose() {
      root.remove();
    },
  };
}
