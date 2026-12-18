// toasts.ts — short notices from the machine room: hot-reload diffs, save
// states, toggles, errors.
//
// Toasts are about the SESSION, not the sortie, so unlike the rest of the HUD
// they run on real time: a reload that lands while the sim is paused must still
// appear and still go away. The hot-reload toast is the reward for the whole
// "edit a number, feel it mid-flight" loop, so a tuning diff line
// ("key  old → new") is set as a little before/after readout, not as a string.
import "./notices.css";
import type { FrameView } from "../loop.ts";
import type { HudEnv, Instrument, Slots } from "./layout.ts";
import { h } from "./dom.ts";

export type ToastTone = "info" | "good" | "warn";

export interface Toasts extends Instrument {
  push(title: string, lines?: string[], tone?: ToastTone): void;
}

const MAX_VISIBLE = 4;
const MAX_NARROW = 2; // a narrow window queues them under the top stack, over the fight: two is plenty there
const EXIT = 0.3; // seconds the leave transition takes
const DIFF = /^(\S+)\s{2,}(.+) → (.+)$/; // "key  old → new", as main.ts writes a tuning change

interface Toast { el: HTMLElement; age: number; life: number; leaving: boolean; }

export function createToasts(slots: Slots, env: HudEnv): Toasts {
  const root = slots.notices.appendChild(h("div", "fi-toasts"));
  const live: Toast[] = [];
  let lifeTime = 4.5;

  const leave = (t: Toast) => {
    if (t.leaving) return;
    t.leaving = true;
    t.age = t.life;
    t.el.classList.add("is-out");
  };

  return {
    name: "toasts",

    push(title, lines = [], tone = "info") {
      const el = h("div", "fi-toast");
      el.dataset.tone = tone === "good" ? "ready" : tone === "warn" ? "caution" : "nominal";
      el.appendChild(h("div", "fi-toast-title", title));
      for (const line of lines) {
        const diff = DIFF.exec(line);
        if (!diff) { el.appendChild(h("div", "fi-toast-line", line)); continue; }
        const row = el.appendChild(h("div", "fi-toast-line fi-toast-diff"));
        row.append(h("span", "fi-toast-key", diff[1]), h("s", "", diff[2]), h("i", "", "→"), h("b", "", diff[3]));
      }
      const life = Math.min(10, lifeTime + lines.length * 0.5);
      const bar = el.appendChild(h("i", "fi-toast-life"));
      bar.style.animationDuration = life + "s";
      root.appendChild(el);
      live.push({ el, age: 0, life, leaving: false });
      // the oldest give way when the stack is full
      const room = env.width * 4 <= env.height * 5 ? MAX_NARROW : MAX_VISIBLE;
      for (let i = 0; i < live.length - room; i++) leave(live[i]);
    },

    frame(view: FrameView) {
      lifeTime = view.T.hudToastTime;
      if (live.length === 0) return;
      for (let i = live.length - 1; i >= 0; i--) {
        const t = live[i];
        t.age += view.frameDt;
        if (t.age >= t.life) leave(t);
        if (t.age >= t.life + EXIT) {
          t.el.remove();
          live.splice(i, 1);
        }
      }
    },

    dispose() {
      root.remove();
      live.length = 0;
    },
  };
}
