// menu.ts — Esc in a mission stops the game and shows every control in one place. It never
// leaves the mission by itself: that is a button.
import * as variants from "./variants.ts";

export interface Menu { readonly open: boolean; show(on: boolean): void; names(f: (c: string) => string): void }

export function createMenu(o: { resume(): void; quit(): void; restart(): void; touch(): boolean }): Menu {
  const el = document.getElementById("menu")!;
  let open = false, name = (c: string) => c.replace("Key", "");
  const cap = (...c: string[]) => c.map((x) => (x.length === 1 ? `<i>${x}</i>` : `<kbd>${name(x)}</kbd>`)).join("");
  const row = (what: string, a: string, b = "") => `<tr><th>${what}</th><td>${a}</td><td>${b}</td></tr>`;
  // the same list for thumbs: the buttons as they look on screen
  const pic = (id: string) => `<span class="pic">${document.querySelector(`#touch .${id} svg`)?.outerHTML ?? ""}</span>`, tri = '<span class="pic"><svg viewBox="0 0 24 24"><path d="M12 4 21 19H3Z"/></svg></span>';
  const byHand = () => `<table class="hand">
        <tr><th>Steer, aim</th><td>left thumb</td><th>Fire</th><td>${pic("fire")}</td></tr>
        <tr><th>Boost</th><td>${pic("boost")}</td><th>Barrel roll</th><td>${pic("roll")}</td></tr>
        <tr><th>Shield: tap turns its colour, hold loads the railgun</th><td>${pic("shield")}</td><th>Missiles: hold and sweep to lock, press again to fire</th><td>${pic("missile")}</td></tr>
        <tr><th>Power: tap a corner for drives, shields or weapons; the middle for even; or drag</th><td>${tri}</td><th></th><td></td></tr>
      </table>`;
  function draw() {
    const ships = variants.all().find((s) => s.id === "ship")!, spots = variants.all().find((s) => s.id === "hud")!;
    const pick = (s: typeof ships, label: string) => `<div class="pick"><span>${label}</span>${s.variants.filter((v) => !["seed", "draftA"].includes(v.id)).map((v) => `<button data-v="${s.id}:${v.id}" aria-pressed="${v.id === s.active}">${v.label}</button>`).join("")}</div>`;
    el.innerHTML = `<div class="box" role="dialog" aria-label="Paused">
      ${o.touch() ? byHand() : `<table>
        ${row("Steer, aim", cap("KeyW", "KeyA", "KeyS", "KeyD"), cap("ArrowUp", "ArrowLeft", "ArrowDown", "ArrowRight"))}
        ${row("Fire", cap("Space"))}
        ${row("Boost", cap("ShiftLeft"))}
        ${row("Barrel roll", cap("KeyQ", "/", "KeyE"))}
        ${row("Shield: tap turns its colour, hold loads the railgun", cap("KeyJ"), cap("KeyX"))}
        ${row("Missiles: hold and sweep to lock, press again to fire", cap("KeyK"), cap("KeyC"))}
        ${row("Power: tap centre or last, hold and steer", cap("KeyL"), cap("KeyZ"))}
        ${row("Power to drives", cap("KeyL", "+", "ShiftLeft"))}
        ${row("Power to shields", cap("KeyL", "+", "KeyJ"))}
        ${row("Power to weapons", cap("KeyL", "+", "Space"))}
      </table>`}
      ${pick(ships, "Ship")}${o.touch() ? "" : pick(spots, "Triangle")}
      <div class="go"><button data-a="resume" class="main">Resume</button><button data-a="restart">Start over</button><button data-a="quit">Leave the mission</button></div>
    </div>`;
  }
  el.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest("button"); if (!b) return;
    if (b.dataset.v) { const [s, v] = b.dataset.v.split(":"); variants.set(s, v); draw(); return; }
    ({ resume: o.resume, quit: o.quit, restart: o.restart } as Record<string, () => void>)[b.dataset.a!]?.();
  });
  return {
    get open() { return open; },
    show(on) { open = on; el.hidden = !on; if (on) { draw(); (el.querySelector(".main") as HTMLElement)?.focus(); } },
    names(f) { name = f; if (open) draw(); },
  };
}
