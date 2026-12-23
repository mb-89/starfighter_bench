// menu.ts — Esc (or the controller's pause button) in a mission stops the game and shows every
// control in one place. It never leaves the mission by itself: that is a button. The controller's
// buttons and the keys are changed here: choose one, press the new one.
import * as variants from "./variants.ts";
import * as pads from "./pad.ts";
import * as B from "./binds.ts";

export interface Menu {
  readonly open: boolean; show(on: boolean): void; names(f: (c: string) => string): void;
  /** While open, once per frame: the controller moves through it. */
  pad(now: number): void;
}

export function createMenu(o: { resume(): void; quit(): void; restart(): void; train(): void; touch(): boolean }): Menu {
  const el = document.getElementById("menu")!;
  let open = false, name = (c: string) => c.replace("Key", ""), drawn = "";
  /** What waits for its new button: "pad:fire", "stick:" or "key:fire:0". */
  let wait = "";
  const text = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const change = (id: string, label: string) => `<button class="bind${wait === id ? " wait" : ""}" data-b="${id}">${wait === id ? (id === "stick:" ? "push it" : "press") : text(label)}</button>`;
  const keyOf = (a: B.KeyAction) => name(B.binds.keys[a][0] ?? B.binds.keys[a][1] ?? "–");
  const key = (slot: number, ...a: (B.KeyAction | B.Steer)[]) => a.map((x) => { const c = B.binds.keys[x][slot]; return change(`key:${x}:${slot}`, c ? name(c) : "–"); }).join("");
  const btn = (...a: B.PadAction[]) => a.map((x) => change(`pad:${x}`, pads.label(x))).join("");
  const line = (what: string, p: string, k1: string, k2: string) => `<tr><th>${what}</th>${pads.pad.name ? `<td>${p}</td>` : ""}<td>${k1}</td><td>${k2}</td></tr>`;
  const row = (what: string, ...a: (B.KeyAction & B.PadAction)[]) => line(what, btn(...a), key(0, ...a), key(1, ...a));
  const chord = (what: string, a: B.KeyAction) => line(what, "", `<kbd>${text(keyOf("power"))}</kbd><i>+</i><kbd>${text(keyOf(a))}</kbd>`, "");
  // the same list for thumbs: the buttons as they look on screen
  const pic = (id: string) => `<span class="pic">${document.querySelector(`#touch .${id} svg`)?.outerHTML ?? ""}</span>`, tri = '<span class="pic"><svg viewBox="0 0 24 24"><path d="M12 4 21 19H3Z"/></svg></span>';
  const byHand = () => `<table class="hand">
        <tr><th>Steer, aim</th><td>left thumb</td><th>Fire</th><td>${pic("fire")}</td></tr>
        <tr><th>Boost</th><td>${pic("boost")}</td><th>Bank: hold and steer; tap: a push that way</th><td>${pic("roll")}</td></tr>
        <tr><th>Brake: slower, tighter turns</th><td>${pic("brake")}</td><th>Down onto the road, and off it (training ground)</th><td>${pic("lock")}</td></tr>
        <tr><th>Shield: tap turns its colour, hold loads the railgun</th><td>${pic("shield")}</td><th>Missiles: hold and sweep to lock, press again to fire</th><td>${pic("missile")}</td></tr>
        <tr><th>Power: tap a corner for drives, shields or weapons; the middle for even; or drag</th><td>${tri}</td><th></th><td></td></tr>
      </table>`;
  const seen = () => (pads.pad.blocked ? "This page is not allowed to read controllers." : pads.pad.name ? text(pads.pad.name) : "Controller: press any button on it");
  const buttons = () => [...el.querySelectorAll<HTMLElement>("button")];
  const state = () => `${pads.pad.name}|${pads.pad.blocked}|${o.touch()}`;
  function draw() {
    const id = (b?: Element | null) => { const d = (b as HTMLElement | null)?.dataset; return d ? d.b ?? d.v ?? d.a : undefined; }, was = el.contains(document.activeElement) ? id(document.activeElement) : undefined; drawn = state();
    const ships = variants.all().find((s) => s.id === "ship")!, spots = variants.all().find((s) => s.id === "display")!, booms = variants.all().find((s) => s.id === "blast")!;
    const pick = (s: typeof ships, label: string) => `<div class="pick"><span>${label}</span>${s.variants.filter((v) => !["seed", "draftA"].includes(v.id)).map((v) => `<button data-v="${s.id}:${v.id}" aria-pressed="${v.id === s.active}">${v.label}</button>`).join("")}</div>`;
    el.innerHTML = `<div class="box" role="dialog" aria-label="Paused">
      ${o.touch() ? byHand() : `<table>
        ${line("Steer, aim", change("stick:", pads.stickLabel()), key(0, "up", "left", "down", "right"), key(1, "up", "left", "down", "right"))}
        ${row("Fire", "fire")}
        ${row("Boost", "boost")}
        ${row("Bank: hold and steer, the ship goes on its side and turns faster", "bank")}
        ${line("Push: press it twice, up, down or to a side (a barrel roll)", `${text(pads.label("bank"))} ×2`, `${text(keyOf("bank"))} ×2`, "")}
        ${row("Brake: slower, and in open space much tighter turns", "brake")}
        ${row("Down onto the road (training ground)", "lock")}
        ${row("Up off it again", "lift")}
        ${row("Shield: tap turns its colour, hold loads the railgun", "shield")}
        ${row("Missiles: hold and sweep to lock, press again to fire", "missile")}
        ${pads.pad.name ? line("Power: push to a point and let go; flick to a corner; click: even", `<kbd>${pads.triLabel()}</kbd>${btn("choose")}`, "", "") : ""}
        ${line("Power: tap for even or last, hold and steer", "", key(0, "power"), key(1, "power"))}
        ${chord("Power to drives", "boost")}
        ${chord("Power to shields", "shield")}
        ${chord("Power to weapons", "fire")}
        ${line("Pause", btn("pause"), "<kbd>Esc</kbd>", key(0, "pause"))}
      </table><p class="seen"><span>${seen()}</span>${B.changed() ? '<button data-a="reset">Reset controls</button>' : ""}</p>`}
      ${pick(ships, "Ship")}${o.touch() ? "" : pick(spots, "Display")}${pick(booms, "Explosions")}
      <div class="go"><button data-a="resume" class="main">Resume</button><button data-a="restart">Start over</button><button data-a="train">Training ground</button><button data-a="quit">Leave the mission</button></div>
    </div>`;
    if (was) (buttons().find((b) => id(b) === was) ?? (el.querySelector(".main") as HTMLElement)).focus();
  }
  const main = () => (el.querySelector(".main") as HTMLElement)?.focus();
  /** The nearest button that way; what is straight ahead counts as nearer. */
  function move(dx: number, dy: number) {
    const from = document.activeElement as HTMLElement; if (!el.contains(from)) return main();
    const mid = (e: HTMLElement) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, [x, y] = mid(from);
    let best: HTMLElement | null = null, bd = Infinity;
    for (const b of buttons()) {
      const [u, v] = mid(b), ahead = (u - x) * dx + (v - y) * dy, aside = Math.abs((u - x) * dy) + Math.abs((v - y) * dx);
      if (ahead < 8 || (dx && aside > 12)) continue;
      const d = ahead * (dy ? 4 : 1) + aside; if (d < bd) { bd = d; best = b; }
    }
    best?.focus(); best?.scrollIntoView({ block: "nearest" });
  }
  el.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest("button"); if (!b) return;
    if (b.dataset.v) { const [s, v] = b.dataset.v.split(":"); variants.set(s, v); draw(); return; }
    if (b.dataset.b) { wait = wait === b.dataset.b ? "" : b.dataset.b; draw(); return; }
    ({ resume: o.resume, quit: o.quit, restart: o.restart, train: o.train, reset: () => { B.reset(); wait = ""; draw(); } } as Record<string, () => void>)[b.dataset.a!]?.();
  });
  const done = () => { wait = ""; pads.muteHeld(); draw(); };
  addEventListener("keydown", (e) => {
    if (!open) return;
    if (wait) {
      e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return;
      const [kind, a, slot] = wait.split(":");
      if (e.code === "Escape") return done();
      if (kind === "key" && e.code) { B.bindKey(a as B.KeyAction, +slot, e.code); done(); }
      return;
    }
    const d = ({ ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] } as Record<string, [number, number]>)[e.code];
    if (d) { e.preventDefault(); move(...d); }
  }, { capture: true });
  return {
    get open() { return open; },
    show(on) { open = on; wait = ""; el.hidden = !on; if (on) { draw(); main(); } },
    names(f) { name = f; if (open) draw(); },
    pad(now) {
      if (state() !== drawn) draw();
      if (wait) {
        const [kind, a] = wait.split(":"), i = pads.anyHit(), s = kind === "stick" ? pads.pushed() : null;
        if (s) { B.bindStick(s); done(); }
        else if (i >= 0) { if (kind === "pad") B.bindPad(a as B.PadAction, i); done(); } // any other wait: a press gives up
        return;
      }
      const d = pads.nav(now); if (d) move(...d);
      if (pads.hitButton(pads.yes())) { const b = document.activeElement as HTMLElement; if (el.contains(b)) b.click(); else main(); }
      else if (pads.hitButton(pads.no()) || pads.hit("pause")) o.resume();
    },
  };
}
