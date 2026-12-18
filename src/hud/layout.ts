// layout.ts — the instrument frame: WHERE things live.
//
// The overlay is a fixed set of regions around a clear centre. hud.ts hands
// these slots to the instruments, and each instrument only ever builds inside
// the slot it was given — so "nothing overlaps, the middle belongs to the fight"
// is decided here, once, by a few flex boxes, instead of by a dozen files
// agreeing on pixel offsets.
//
//   topLeft        stack (clock, frigate, time control)        topRight
//   notices        announce (phase banner, alarm)
//
//                         · the fight ·
//
//   bottomLeft     bottomCentre (hint, key strip, sim stats)   bottomRight
//
// `world` lies underneath it all for symbology glued to the 3D scene (aiming
// rings, lock box); `cards` and `touch` lie on top.
//
// Notices hang in the left gutter beside the stack. A narrow window has no
// gutter, so there they take their turn in the top column, under the stack —
// which is why the slot is built inside that column.
import "./hud.css";
import { h } from "./dom.ts";
import type { HudPart } from "./part.ts";

export interface Slots {
  world: HTMLElement;
  stack: HTMLElement;
  announce: HTMLElement;
  topLeft: HTMLElement;
  topRight: HTMLElement;
  notices: HTMLElement;
  bottomLeft: HTMLElement;
  bottomCentre: HTMLElement;
  bottomRight: HTMLElement;
  cards: HTMLElement;
  touch: HTMLElement;
}

/** What every instrument needs to know about the frame it is drawing into. */
export interface HudEnv {
  /** Pixels per layout unit (the stylesheet's --u), re-measured when the viewport changes. */
  u: number;
  width: number;
  height: number;
  /** The player asked the system for reduced motion: keep the information, drop the movement. */
  calm: boolean;
  /** A sortie is being flown (not the title card, not the debrief). */
  flying: boolean;
}

/** A HUD part with a name (for error reports) that can drop its animation state. */
export interface Instrument extends HudPart {
  name: string;
  /** The world was replaced (restart, save-state load): forget every event timestamp. */
  reset?(): void;
}

export interface Layout {
  root: HTMLElement;
  slots: Slots;
  env: HudEnv;
  /** Once per frame, before the instruments draw. */
  update(flying: boolean, device: string, scale: number): void;
  dispose(): void;
}

export function createLayout(parent: HTMLElement): Layout {
  const root = h("div", "fi");
  const region = (cls: string, into: HTMLElement = root) => into.appendChild(h("div", cls));

  // paint order: scrims, the world layer, the edge clusters, then cards and touch controls on top
  region("fi-scrim fi-scrim--top fi-instr");
  region("fi-scrim fi-scrim--bottom fi-instr");
  const world = region("fi-world fi-instr");
  const top = region("fi-top");
  const stack = region("fi-stack", top);
  const notices = region("fi-notices", top);
  const announce = region("fi-announce fi-instr", top);
  const topLeft = region("fi-tl");
  const topRight = region("fi-tr");
  const bottom = region("fi-bottom");
  const slots: Slots = {
    world, stack, announce, topLeft, topRight, notices,
    bottomLeft: region("fi-bl", bottom),
    bottomCentre: region("fi-bc", bottom),
    bottomRight: region("fi-br", bottom),
    cards: region("fi-cards"),
    touch: region("fi-touch"),
  };
  parent.appendChild(root);

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const env: HudEnv = { u: 12, width: 1, height: 1, calm: reduced.matches, flying: false };
  const onMotion = () => { env.calm = reduced.matches; };
  reduced.addEventListener("change", onMotion);

  const measure = () => {
    env.width = root.clientWidth || window.innerWidth;
    env.height = root.clientHeight || window.innerHeight;
    env.u = parseFloat(getComputedStyle(root).fontSize) || 12;
  };
  const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
  observer?.observe(root);
  window.addEventListener("resize", measure);
  measure();

  let flyingNow = false, deviceNow = "", scaleNow = 1;
  return {
    root, slots, env,
    update(flying, device, scale) {
      env.flying = flying;
      if (flying !== flyingNow) { flyingNow = flying; root.classList.toggle("is-flying", flying); }
      if (device !== deviceNow) { deviceNow = device; root.dataset.device = device; }
      if (scale !== scaleNow) {
        scaleNow = scale;
        root.style.setProperty("--fi-scale", String(scale));
        measure();
      }
    },
    dispose() {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
      reduced.removeEventListener("change", onMotion);
      root.remove();
    },
  };
}
