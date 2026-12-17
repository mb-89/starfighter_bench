// keystrip.ts — the key strip along the bottom edge: one icon per control.
//
// "The keys are shown as small icons on screen, so you always know which
// button does what" — the README's promise, kept literally. The strip is built
// from the binding tables, swaps its whole glyph set the moment another device
// is touched, and each icon lights while its control is held: press a key and
// you can see the game heard it.
import "./clusters.css";
import type { FrameView } from "../loop.ts";
import type { HudEnv, Instrument, Slots } from "./layout.ts";
import { h, shownWriter } from "./dom.ts";
import { CONTROLS, createGlyph, type Glyph } from "./glyphs.ts";

export function createKeyStrip(slots: Slots, env: HudEnv): Instrument {
  const root = slots.bottomCentre.appendChild(h("div", "fi-strip fi-instr"));
  const setShown = shownWriter(root);
  const glyphs: Glyph[] = [];
  for (const control of CONTROLS) {
    const cell = root.appendChild(h("div", "fi-strip-item"));
    const keys = cell.appendChild(h("div", "fi-strip-keys"));
    for (const id of control.ids) {
      const glyph = createGlyph(id);
      glyphs.push(glyph);
      keys.appendChild(glyph.el);
    }
    cell.appendChild(h("span", "fi-label", control.short));
  }

  return {
    name: "key strip",
    frame(view: FrameView) {
      if (!env.flying) return;
      setShown(view.T.hudKeyStrip);
      if (!view.T.hudKeyStrip) return;
      for (const g of glyphs) g.update(view.meta);
    },
    dispose() {
      root.remove();
    },
  };
}
