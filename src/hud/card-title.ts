// card-title.ts — the title card, over the attract mode.
//
// The autopilot is already flying the range behind it, so the card stays out
// of the middle: the name and the pitch up top, the control table for the
// device in your hands along the bottom, and one instruction between them.
// Touch another device and the table redraws itself for that one.
//
// A phone shows this card before anyone has touched anything, while the input
// layer still assumes a keyboard. So where the main pointer is a finger, the
// untouched card speaks touch from the first frame.
import "./cards.css";
import type { InputMeta } from "../input.ts";
import type { FrameView } from "../loop.ts";
import type { HudEnv, Instrument } from "./layout.ts";
import { h, shownWriter, textWriter } from "./dom.ts";
import { CONTROLS, createGlyph, type Glyph } from "./glyphs.ts";

export function createTitleCard(slot: HTMLElement, _env: HudEnv): Instrument {
  const root = slot.appendChild(h("div", "fi-title"));
  const setShown = shownWriter(root, false);

  const head = root.appendChild(h("div", "fi-title-head"));
  head.appendChild(h("div", "fi-title-eyebrow", "ORBITAL PROVING RANGE · LIVE-FIRE SORTIE"));
  head.appendChild(h("div", "fi-title-name", "STARFIGHTER"));
  head.appendChild(h("div", "fi-title-pitch", "One prototype strike fighter. A hundred seconds of live fire. The picket frigate is the final exam."));

  const setPress = textWriter(root.appendChild(h("div", "fi-title-press")));

  const foot = root.appendChild(h("div", "fi-title-foot"));
  const table = foot.appendChild(h("div", "fi-title-table"));
  const glyphs: Glyph[] = [];
  for (const control of CONTROLS) {
    const cell = table.appendChild(h("div", "fi-title-cell"));
    const keys = cell.appendChild(h("div", "fi-title-keys"));
    for (const id of control.ids) {
      const glyph = createGlyph(id);
      glyphs.push(glyph);
      keys.appendChild(glyph.el);
    }
    const words = cell.appendChild(h("div", "fi-title-words"));
    words.appendChild(h("div", "fi-title-action", control.name));
    if (control.note) words.appendChild(h("div", "fi-title-note", control.note));
  }
  const setDevice = textWriter(foot.appendChild(h("div", "fi-title-device")));
  const blocked = foot.appendChild(h("div", "fi-title-blocked", "GAMEPAD BLOCKED IN THIS FRAME — open the game in its own tab to fly with a controller"));
  const showBlocked = shownWriter(blocked, false);

  const fingerFirst = typeof window.matchMedia === "function" && window.matchMedia("(hover: none) and (pointer: coarse)").matches;
  let asTouch: InputMeta | null = null;

  return {
    name: "title card",
    frame(view: FrameView) {
      const on = view.w.mission.mode === "title";
      setShown(on);
      if (!on) return;
      let meta = view.meta;
      if (fingerFirst && meta.device === "keyboard" && !meta.gamepadConnected) {
        asTouch = Object.assign(asTouch ?? { ...meta }, meta);
        asTouch.device = "touch";
        meta = asTouch;
      }
      setPress(meta.device === "touch" ? "TAP ANYWHERE" : "PRESS ANY BUTTON");
      setDevice(
        meta.device === "gamepad" ? "GAMEPAD LIVE"
          : meta.device === "touch" ? "TOUCH CONTROLS LIVE"
          : meta.gamepadConnected ? "KEYBOARD LIVE · GAMEPAD READY"
          : "KEYBOARD LIVE · ONE HAND, LEFT SIDE · OR CONNECT A GAMEPAD AND PRESS A BUTTON ON IT",
      );
      showBlocked(meta.gamepadBlocked);
      for (const g of glyphs) g.update(meta);
    },
    dispose() {
      root.remove();
    },
  };
}
