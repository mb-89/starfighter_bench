// touch.ts — playing on a phone or tablet: a stick that appears under the left thumb, buttons
// under the right one, and the power triangle on screen as a control of its own (tap a corner:
// all to that system, tap the middle: back to the centre, drag: set the split).
//
// It only produces the same packed input as the keyboard, so the recorder, replays and the
// simulation know nothing about it. A phone held upright: the page lays itself on its side,
// because many apps lock the screen upright and the level is wide.
import { BTN, splitBits } from "./input.ts";
import type { Mission } from "../sim/mission/types.ts";

const qs = new URLSearchParams(typeof location === "undefined" ? "" : location.search);
/** A device whose main pointer is a finger. Also decides the lighter picture settings. */
export const mobile = qs.has("touch") || (typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches && navigator.maxTouchPoints > 0);

export interface TouchInput { x: number; y: number; boost: number; brake: number; btn: number }
export interface Tri { x: number; y: number; s: number }
export interface Touch {
  readonly on: boolean;
  /** Room to keep clear at the edges (notch, home bar), in page pixels. */
  readonly inset: { l: number; r: number; t: number; b: number };
  readonly k: number; // size of the controls: 1 on a usual phone
  read(): TouchInput | null;
  /** Keys or a controller took over: the controls on the screen go away until the next touch. */
  release(): void;
  /** While a finger lifts: the whole screen, where a phone offers it. */
  full(): void;
  /** After each frame: what to show, and which button the level hints at. */
  update(o: { scene: string; m: Mission | null; menu: boolean; tri: Tri; dt: number; /** ground below that would hold you */ land: boolean; /** what the gate ahead asks for */ ask?: string }): void;
}

const ICON: Record<string, string> = {
  fire: '<path d="M7 19V9M12 19V4M17 19V9"/>',
  shield: '<circle class="c" cx="12" cy="12" r="7.5"/><path class="d" d="M12 3.5 20.5 12 12 20.5 3.5 12Z"/>',
  missile: '<path d="M12 3c2.5 2.6 3 5 3 8v5H9v-5c0-3 .5-5.400 3-8ZM9 13l-3 4v2l3-1.500M15 13l3 4v2l-3-1.500M12 19v2.500"/>',
  boost: '<path d="m5 12 7-7 7 7M5 19l7-7 7 7"/>',
  brake: '<path d="m5 5 7 7 7-7M5 12l7 7 7-7"/>',
  lock: '<path d="M12 3v12M6.500 10l5.500 5.500 5.500-5.500M4 20.500h16"/>',
  roll: '<path d="M19.500 12a7.500 7.500 0 1 1-2.400-5.500M17.500 2.500v4.500H13"/>',
};
// from the right / bottom edge, and radius, for k = 1
const PADS: Record<string, { x: number; y: number; r: number; bit: number }> = {
  fire: { x: 78, y: 82, r: 43, bit: BTN.fire },
  boost: { x: 172, y: 50, r: 31, bit: 0 },
  shield: { x: 50, y: 172, r: 31, bit: BTN.shield },
  missile: { x: 143, y: 148, r: 31, bit: BTN.missile },
  roll: { x: 215, y: 122, r: 25, bit: BTN.bank },
  brake: { x: 247, y: 56, r: 27, bit: 0 },
  lock: { x: 288, y: 118, r: 25, bit: 0 }, // (only over ground that holds you: the training ground's road, the hangar's deck)
};
const HINT: Record<number, string> = { 1: "fire", 5: "shield", 6: "shield", 7: "missile", 8: "lock", 9: "lock" };
const STICK = 54;

export function createTouch(o: { pause(): void }): Touch {
  const root = document.documentElement, body = document.body, ui = document.createElement("div");
  ui.id = "touch"; ui.hidden = true;
  ui.innerHTML = `<div class="stick" hidden><i></i></div><button class="pause" aria-label="Pause"><svg viewBox="0 0 24 24"><path d="M9 5v14M15 5v14"/></svg></button>` +
    Object.keys(PADS).map((id) => `<div class="pad ${id}" data-p="${id}"><svg viewBox="0 0 24 24">${ICON[id]}</svg></div>`).join("");
  body.appendChild(ui);
  const stick = ui.querySelector(".stick") as HTMLElement, knob = stick.firstElementChild as HTMLElement;
  const pads = Object.fromEntries([...ui.querySelectorAll<HTMLElement>(".pad")].map((e) => [e.dataset.p!, e]));
  let on = mobile, turned = false, W = innerWidth, H = innerHeight, k = 1, live = false, scene = "title", tri: Tri = { x: -999, y: 0, s: 1 };
  const inset = { l: 0, r: 0, t: 0, b: 0 };

  function layout() {
    const w = innerWidth, h = innerHeight; turned = on && h > w;
    body.classList.toggle("touch", on);
    body.style.cssText = turned ? `position:fixed;left:0;top:0;width:${h}px;height:${w}px;transform-origin:0 0;transform:translateX(${w}px) rotate(90deg)` : "";
    [W, H] = turned ? [h, w] : [w, h];
    const cs = getComputedStyle(root), e = (n: string) => parseFloat(cs.getPropertyValue(n)) || 0, st = e("--sat"), sr = e("--sar"), sb = e("--sab"), sl = e("--sal");
    Object.assign(inset, turned ? { l: st, t: sr, r: sb, b: sl } : { l: sl, t: st, r: sr, b: sb });
    k = Math.min(1.35, Math.max(0.74, H / 390));
    for (const [id, p] of Object.entries(PADS)) { const s = pads[id].style, r = p.r * k; s.width = s.height = `${2 * r}px`; s.right = `${p.x * k - r + inset.r}px`; s.bottom = `${p.y * k - r + inset.b * 0.6}px`; }
    const ps = (ui.querySelector(".pause") as HTMLElement).style; ps.left = `${12 + inset.l}px`; ps.top = `${10 + inset.t}px`;
  }
  layout(); addEventListener("resize", layout);
  const use = (v: boolean) => { if (on === v) return; on = v; held.clear(); dispatchEvent(new Event("resize")); };

  // ── fingers ──
  type Finger = { kind: "stick" | "pad" | "bank" | "brake" | "tri" | "none"; x0: number; y0: number; x: number; y: number; t: number; drag: boolean };
  const held = new Map<number, Finger>();
  let dash = 0, lock = 0, start = 0, queue: { btn: number; boost: number }[] = [];
  /** Where on the page, also when it lies on its side. */
  const at = (e: PointerEvent): [number, number] => (turned ? [e.clientY, innerWidth - e.clientX] : [e.clientX, e.clientY]);
  const center = (id: string): [number, number] => [W - PADS[id].x * k - inset.r, H - PADS[id].y * k - inset.b * 0.6];
  const near = (f: Finger, id: string, more = 21) => { const c = center(id); return Math.hypot(f.x - c[0], f.y - c[1]) < (PADS[id].r + more) * k; };
  const mine = (e: PointerEvent) => !(e.target as HTMLElement).closest?.("#menu, #dev, #dev-open, .pause");

  addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse") return;
    use(true); if (!mine(e)) return;
    e.preventDefault();
    const [x, y] = at(e), f: Finger = { kind: "none", x0: x, y0: y, x, y, t: performance.now(), drag: false }; held.set(e.pointerId, f);
    if (!live) return;
    if (Math.hypot(x - tri.x, y - tri.y) < tri.s * 1.5) f.kind = "tri";
    else if (x < W * 0.46) { for (const q of held.values()) if (q !== f && q.kind === "stick") q.kind = "none"; f.kind = "stick"; }
    else { f.kind = "pad"; if (!pads.lock.hidden && near(f, "lock", 9)) { f.kind = "none"; lock = 1; navigator.vibrate?.(8); } else if (near(f, "roll", 9)) f.kind = "bank"; else if (near(f, "brake", 9)) f.kind = "brake"; }
  }, { passive: false });
  addEventListener("pointermove", (e) => {
    const f = held.get(e.pointerId); if (!f) return; [f.x, f.y] = at(e);
    if (f.kind === "stick") { const d = Math.hypot(f.x - f.x0, f.y - f.y0), R = STICK * k * 1.15; if (d > R) { f.x0 += (f.x - f.x0) * (1 - R / d); f.y0 += (f.y - f.y0) * (1 - R / d); } } // it follows the thumb
    if (f.kind === "tri" && Math.hypot(f.x - f.x0, f.y - f.y0) > 11 * k) f.drag = true;
  });
  const up = (e: PointerEvent) => {
    const f = held.get(e.pointerId); if (!f) return; held.delete(e.pointerId);
    if (e.type === "pointercancel") return;
    if (!live) { if (scene !== "title") start = 1; return; } // (the title is a menu: core/title.ts)
    if (f.kind === "bank" && performance.now() - f.t < 220) dash = 1;
    if (f.kind === "tri" && !f.drag) {
      // a corner is the power button's own chord, so it behaves the same: again = back
      const dx = f.x - tri.x, dy = f.y - tri.y, mid = Math.hypot(dx, dy) < tri.s * 0.36, P = BTN.power;
      // the middle: even, set directly (so it does not depend on how long a frame takes)
      if (mid) queue = Array.from({ length: 16 }, () => ({ btn: splitBits([1, 1, 1]), boost: 0 }));
      else { const c = dy < -Math.abs(dx) * 0.577 ? { btn: P, boost: 1 } : { btn: P | (dx < 0 ? BTN.shield : BTN.fire), boost: 0 }; queue = [c, { btn: 0, boost: 0 }]; }
      navigator.vibrate?.(8);
    }
  };
  addEventListener("pointerup", up); addEventListener("pointercancel", up);
  const release = () => { if (!qs.has("touch")) use(false); };
  addEventListener("keydown", release, { capture: true }); // a tablet with a keyboard
  // the page must not scroll, zoom or select while you play
  for (const ev of ["touchmove", "gesturestart", "contextmenu", "dblclick"]) addEventListener(ev, (e) => { if (on && !(e.target as HTMLElement).closest?.("#menu, #dev")) e.preventDefault(); }, { passive: false });
  ui.querySelector(".pause")!.addEventListener("click", (e) => { e.stopPropagation(); o.pause(); });

  let hull = 1; pads.lock.hidden = true;
  return {
    get on() { return on; }, inset, get k() { return k; }, release, full,
    read() {
      if (!on) return null;
      const r: TouchInput = { x: 0, y: 0, boost: 0, brake: 0, btn: 0 };
      if (start) { start = 0; r.btn |= BTN.start; full(); }
      if (!live) return r;
      const down = new Set<string>(); let any = false;
      for (const f of held.values()) {
        if (f.kind === "stick") {
          const c = (v: number) => { const q = Math.max(-1, Math.min(1, v / (STICK * k))), a = Math.max(0, Math.abs(q) - 0.07) / 0.93; return Math.sign(q) * a ** 1.25; };
          r.x = c(f.x - f.x0); r.y = c(f.y - f.y0);
          stick.hidden = false; any = true; stick.style.transform = `translate(${f.x0}px, ${f.y0}px)`; knob.style.transform = `translate(${f.x - f.x0}px, ${f.y - f.y0}px)`;
        } else if (f.kind === "pad") {
          // a thumb between two buttons presses both; one that misses them all fires
          const hit = ["fire", "boost", "shield", "missile"].filter((id) => near(f, id)); for (const id of hit.length ? hit : ["fire"]) down.add(id);
        } else if (f.kind === "bank") down.add("roll");
        else if (f.kind === "brake") down.add("brake");
        else if (f.kind === "tri" && f.drag) {
          const d = (tri.y + 0.5 * tri.s - f.y) / (1.5 * tri.s), w = (f.x - tri.x) / (1.732 * tri.s) + (1 - d) / 2; r.btn |= splitBits([d, 1 - d - w, w]);
        }
      }
      if (!any) stick.hidden = true;
      for (const id of down) { r.btn |= PADS[id].bit; if (id === "boost") r.boost = 1; if (id === "brake") r.brake = 1; }
      for (const id of Object.keys(PADS)) pads[id].classList.toggle("down", down.has(id));
      if (lock) { lock = 0; r.btn |= pads.lock.classList.contains("up") ? BTN.lift : BTN.lock; }
      if (dash) { dash = 0; r.btn |= BTN.dash; }
      const q = queue.shift(); if (q) { r.btn = (r.btn & ~(BTN.fire | BTN.shield | BTN.missile | BTN.power)) | q.btn; r.boost = q.boost; }
      return r;
    },
    update(v) {
      scene = v.scene; tri = v.tri; const was = live; live = on && scene === "level" && !!v.m && v.m.mode !== 4 && !v.menu;
      if (was !== live) { ui.hidden = !live; held.clear(); queue = []; stick.hidden = true; }
      if (!live) return;
      const m = v.m!, ask = v.ask, h = ask ? (ask === "Bank" ? "roll" : "brake") : m.hint && m.hintT > (m.hint === 1 ? 0 : 20) ? HINT[m.hint] : ""; // (in a duct of the test stand: what its next gate asks)
      pads.lock.hidden = !m.train && !(m.on && !m.route) && !v.land; pads.lock.classList.toggle("up", !!m.gl || !!m.on);
      for (const id of Object.keys(pads)) pads[id].classList.toggle("call", id === h);
      pads.shield.classList.toggle("violet", !!m.pol); pads.missile.classList.toggle("empty", m.mis < 1 && !m.locks.length); pads.boost.classList.toggle("empty", !!m.dry); pads.fire.classList.toggle("hot", !!m.jam); pads.missile.classList.toggle("locked", m.locks.length > 0);
      if (m.hull < hull - 0.05) navigator.vibrate?.(m.hull <= 0 ? [60, 40, 120] : 45); hull = m.hull;
    },
  };
}
let asked = false;
/** Android: take the whole screen and lie it on its side, where the page may. (iPhones do not offer it.) */
function full() {
  if (asked || !/Android/.test(navigator.userAgent)) return; asked = true;
  try { document.documentElement.requestFullscreen?.({ navigationUI: "hide" }).then(() => (screen.orientation as unknown as { lock?(o: string): Promise<void> }).lock?.("landscape")).catch(() => { /* not allowed here */ }); } catch { /* not allowed here */ }
}
