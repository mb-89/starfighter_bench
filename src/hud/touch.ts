// touch.ts — on-screen controls, for when the live device is a touch screen.
//
// A stick under the left thumb, the buttons under the right, reporting through
// input.ts's three touch entry points (touchStick / touchHold / touchTap) — so
// to the sim a thumb is just another controller. The buttons double as the
// weapons read-out here (the corner clusters step aside to make room): a ring
// around GUN is its heat, around ARTY its reload, around BOOST / BRAKE the
// thruster tank, and RKT counts the rack.
import "./touch.css";
import { touchHold, touchStick, touchTap } from "../input.ts";
import type { FrameView } from "../loop.ts";
import type { HudEnv, Instrument, Slots } from "./layout.ts";
import { h, attrWriter, classWriter, numberWriter, shownWriter, varWriter } from "./dom.ts";
import { TOUCH_LABEL } from "./glyphs.ts";

type HoldId = "gatling" | "boost" | "brake";
type TapId = "artillery" | "rocket" | "rollL" | "rollR" | "pause";

/** A ring level 0..1 as a custom property, in hundredths. */
function levelWriter(node: HTMLElement): (v: number) => void {
  const set = varWriter(node, "--v");
  let cur = -1;
  return (v) => {
    const q = Math.round((v < 0 ? 0 : v > 1 ? 1 : v) * 100);
    if (q === cur) return;
    cur = q;
    set(String(q / 100));
  };
}

export function createTouch(slots: Slots, env: HudEnv): Instrument {
  const root = slots.touch.appendChild(h("div", "fi-pad"));
  const setShown = shownWriter(root, false);
  const listeners: [HTMLElement, string, (e: PointerEvent) => void][] = [];
  const listen = (el: HTMLElement, type: string, fn: (e: PointerEvent) => void) => {
    el.addEventListener(type, fn as EventListener);
    listeners.push([el, type, fn]);
  };
  /** Keep hearing from a finger that slides off its control (a pointer that is already gone has nothing to capture). */
  const capture = (el: HTMLElement, pointer: number) => {
    try { el.setPointerCapture(pointer); } catch { /* the control still works while the finger stays on it */ }
  };

  // ── the stick ──
  const stick = root.appendChild(h("div", "fi-pad-stick"));
  stick.dataset.ui = "";
  const thumb = stick.appendChild(h("i"));
  let thumbX = 0, thumbY = 0;
  let finger = -1, cx = 0, cy = 0, reach = 1;
  const steer = (e: PointerEvent) => {
    let x = (e.clientX - cx) / reach, y = (e.clientY - cy) / reach;
    const m = Math.hypot(x, y);
    if (m > 1) { x /= m; y /= m; }
    touchStick(x, y);
  };
  listen(stick, "pointerdown", (e) => {
    if (finger !== -1) return;
    finger = e.pointerId;
    capture(stick, finger);
    const box = stick.getBoundingClientRect();
    cx = box.left + box.width / 2;
    cy = box.top + box.height / 2;
    reach = Math.max(1, box.width * 0.36);
    steer(e);
  });
  listen(stick, "pointermove", (e) => { if (e.pointerId === finger) steer(e); });
  const release = (e: PointerEvent) => {
    if (e.pointerId !== finger) return;
    finger = -1;
    touchStick(0, 0);
  };
  listen(stick, "pointerup", release);
  listen(stick, "pointercancel", release);

  // ── the buttons ──
  const buttons = root.appendChild(h("div", "fi-pad-buttons"));
  const button = (id: HoldId | TapId, cls: string) => {
    const el = buttons.appendChild(h("div", `fi-pad-btn ${cls}`));
    el.dataset.ui = "";
    el.appendChild(h("span", "", TOUCH_LABEL[id]));
    return el;
  };
  const held = new Set<HoldId>();
  const hold = (id: HoldId, cls: string) => {
    const el = button(id, cls);
    let by = -1;
    listen(el, "pointerdown", (e) => {
      if (by !== -1) return;
      by = e.pointerId;
      capture(el, by);
      held.add(id);
      touchHold(id, true);
    });
    const up = (e: PointerEvent) => {
      if (e.pointerId !== by) return;
      by = -1;
      held.delete(id);
      touchHold(id, false);
    };
    listen(el, "pointerup", up);
    listen(el, "pointercancel", up);
    return el;
  };
  const tap = (id: TapId, cls: string) => {
    const el = button(id, cls);
    listen(el, "pointerdown", () => touchTap(id));
    return el;
  };

  const pauseBtn = tap("pause", "fi-pad-btn--pause");
  tap("rollL", "fi-pad-btn--rolll");
  tap("rollR", "fi-pad-btn--rollr");
  const boost = hold("boost", "fi-pad-btn--boost");
  const arty = tap("artillery", "fi-pad-btn--arty");
  const rocket = tap("rocket", "fi-pad-btn--rocket");
  const brake = hold("brake", "fi-pad-btn--brake");
  const gun = hold("gatling", "fi-pad-btn--gun");
  const rackCount = numberWriter(rocket.appendChild(h("b")), (n) => "×" + n);

  // held buttons light when input.ts reports them held; taps answer under the finger (:active)
  const litGun = classWriter(gun, "is-lit"), litBoost = classWriter(boost, "is-lit"), litBrake = classWriter(brake, "is-lit");
  const litPause = classWriter(pauseBtn, "is-lit");
  const gunHeat = levelWriter(gun), gunTone = attrWriter(gun, "data-tone");
  const artyLoad = levelWriter(arty), artyTone = attrWriter(arty, "data-tone");
  const rocketTone = attrWriter(rocket, "data-tone");
  const boostTank = levelWriter(boost), boostTone = attrWriter(boost, "data-tone");
  const brakeTank = levelWriter(brake), brakeTone = attrWriter(brake, "data-tone");

  return {
    name: "touch controls",

    frame(view: FrameView) {
      const on = view.meta.device === "touch" && env.flying;
      setShown(on);
      if (!on) return;
      const { w, T, meta } = view;

      // the thumb cap follows what input.ts actually read
      const x = Math.round(meta.stickX * 36), y = Math.round(meta.stickY * 36);
      if (x !== thumbX || y !== thumbY) {
        thumbX = x; thumbY = y;
        thumb.style.transform = `translate(${x}%,${y}%)`;
      }

      const g = w.weapons;
      litGun(meta.held.gatling); litBoost(meta.held.boost); litBrake(meta.held.brake);
      litPause(view.time.paused);

      gunHeat(g.heat);
      gunTone(g.overheated ? "danger" : g.heat >= T.hudHeatCaution ? "caution" : "nominal");
      const reloading = g.artilleryReload > 0;
      artyLoad(reloading ? 1 - g.artilleryReload / Math.max(0.01, T.artilleryReloadTime) : 1);
      artyTone(reloading ? "caution" : "ready");
      rackCount(g.rockets);
      rocketTone(g.rockets <= 0 ? "off" : w.lock.locked ? "lock" : "nominal");
      const tankTone = w.ship.energyLocked ? "danger" : w.ship.energy < 0.25 ? "caution" : "nominal";
      boostTank(w.ship.energy); boostTone(tankTone);
      brakeTank(w.ship.energy); brakeTone(tankTone);
    },

    dispose() {
      for (const [el, type, fn] of listeners) el.removeEventListener(type, fn as EventListener);
      listeners.length = 0;
      // let go of whatever a finger was still on (and only that: these calls mark touch as the live device)
      if (finger !== -1) touchStick(0, 0);
      for (const id of held) touchHold(id, false);
      held.clear();
      root.remove();
    },
  };
}
