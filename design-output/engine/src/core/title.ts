// title.ts — the menu on the title screen: the words, and left of the chosen one the ship you fly,
// rolling about its long axis, and the button that starts it.
//
// It only says which row is chosen and that a row was tapped or clicked; starting is an input like
// every other (main.ts), so the simulation sees one button.
import * as pads from "./pad.ts";
import { binds } from "./binds.ts";
import { BTN } from "./input.ts";
import type { Sheet } from "../render/silhouette.ts";

const ROWS = [
  { word: "Sortie", btn: BTN.game },
  { word: "Training", btn: BTN.game | BTN.training },
];
const TURN = 3.6; // seconds for a whole roll
const SHIP = { w: 58, h: 46 }; // the cursor, in page pixels (index.html has the same)

export interface Title {
  /** What starting means now, on top of BTN.start. */
  readonly btn: number;
  /** Before the input is read, once per frame: the controller chooses. up: the title is there to be used. */
  hands(now: number, up: boolean): void;
  /** It was asked for, and is not ready yet. */
  wait(on: boolean): void;
  /** After the frame: how far it is faded in, and the ship's outline once there is one. */
  draw(now: number, opacity: number, sheet: Sheet | null): void;
}

export function createTitle(o: { start(): void; touch(): boolean }): Title {
  const el = document.getElementById("title")!, list = el.querySelector(".rows") as HTMLElement;
  list.innerHTML = ROWS.map((r, i) => `<div class="row" role="menuitem" data-row="${i}"><span class="key"></span><span class="ship"></span><b>${r.word}</b></div>`).join("");
  const rows = [...list.children] as HTMLElement[], keys = rows.map((r) => r.querySelector(".key") as HTMLElement);
  const ship = document.createElement("canvas"), c = ship.getContext("2d")!;
  let at = -1, up = false, rest = false, held: { id: number; x: number; y: number } | null = null, mouse = "";
  const choose = (i: number) => {
    i = Math.max(0, Math.min(ROWS.length - 1, i)); if (i === at) return; at = i;
    rows.forEach((r, j) => { r.classList.toggle("on", j === i); r.classList.remove("wait"); r.setAttribute("aria-current", String(j === i)); });
    rows[i].querySelector(".ship")!.appendChild(ship);
  };
  choose(0);

  addEventListener("keydown", (e) => {
    if (!up || e.repeat || e.ctrlKey || e.metaKey || /^(INPUT|SELECT|TEXTAREA)$/.test((e.target as HTMLElement).tagName)) return;
    if (e.code === "ArrowUp" || e.code === "KeyW" || binds.keys.up.includes(e.code)) choose(at - 1);
    else if (e.code === "ArrowDown" || e.code === "KeyS" || binds.keys.down.includes(e.code)) choose(at + 1);
  });
  rows.forEach((r, i) => {
    r.addEventListener("pointerdown", (e) => { if (!up || e.button) return; choose(i); held = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
  });
  // only a mouse that moves chooses: one that lies still over a row leaves it to the keys
  addEventListener("pointermove", (e) => {
    const p = `${e.screenX},${e.screenY}`; if (e.pointerType !== "mouse" || p === mouse) return; mouse = p;
    const i = rows.findIndex((r) => r.contains(e.target as Node)); if (up && i >= 0) choose(i);
  });
  // let go where it was pressed (the page may have moved under the finger: the first touch lays it out for thumbs)
  addEventListener("pointerup", (e) => { const h = held; if (!h || h.id !== e.pointerId) return; held = null; if (up && Math.hypot(e.clientX - h.x, e.clientY - h.y) < 24) o.start(); });
  addEventListener("pointercancel", () => { held = null; });

  return {
    get btn() { return ROWS[at].btn; },
    hands(now, on) {
      if (on && !up) { rest = true; pads.muteHeld(); } // what is still held from the mission does not choose
      if (!on) held = null;
      up = on; if (!up) return;
      const d = pads.nav(now); if (!d) rest = rest && pads.pushed() !== null; else if (!rest && d[1]) choose(at + d[1]);
      const pad = pads.pad.using, word = o.touch() ? "" : pad ? pads.yesLabel() : "Enter";
      for (const k of keys) { if (k.textContent !== word) k.textContent = word; k.classList.toggle("round", pad); }
    },
    wait(on) { rows[at].classList.toggle("wait", on); },
    draw(now, opacity, sheet) {
      el.style.opacity = String(opacity); el.classList.toggle("up", up && opacity > 0.3);
      if (opacity <= 0) return;
      const k = Math.min(3, devicePixelRatio || 1), W = Math.round(SHIP.w * k), H = Math.round(SHIP.h * k);
      if (ship.width !== W || ship.height !== H) { ship.width = W; ship.height = H; } else c.clearRect(0, 0, W, H);
      if (sheet) sheet.draw(c, now / 1000 / TURN, W, H);
      else { c.fillStyle = "#dfe5da"; c.beginPath(); c.moveTo(W * 0.64, H * 0.5); c.lineTo(W * 0.4, H * 0.34); c.lineTo(W * 0.4, H * 0.66); c.fill(); }
    },
  };
}
