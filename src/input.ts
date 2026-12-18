// ─────────────────────────────────────────────────────────────────────────────
// input.ts — CONTROLLER-FIRST. Merges a standard-mapping gamepad, the keyboard
// (one hand, left side) and on-screen touch controls into one normalized Input
// snapshot. Systems only ever see the snapshot.
// ─────────────────────────────────────────────────────────────────────────────

export interface Input {
  moveX: number; // -1..1
  moveY: number; // -1..1 (stick convention: negative = up)
  boost: number; // 0..1
  brake: number; // 0..1
  gatlingHeld: boolean; // primary, sustained
  artilleryPressed: boolean; // edge
  rocketPressed: boolean; // edge (one rocket per painted target)
  rollLeft: boolean; // edge
  rollRight: boolean; // edge
  gamepadConnected: boolean;
}

/** Menu-level edges, read once per rendered frame by main.ts. */
export interface MenuInput {
  restart: boolean; // R (pause screen)
  quit: boolean; // T (pause screen)
  step: boolean; // . — freeze + advance one sim tick
  slower: boolean; // [
  faster: boolean; // ]
  realtime: boolean; // 1
  confirm: boolean;
  pause: boolean;
  mute: boolean;
  any: boolean;
}

export function neutralInput(): Input {
  return {
    moveX: 0, moveY: 0, boost: 0, brake: 0, gatlingHeld: false,
    artilleryPressed: false, rocketPressed: false, rollLeft: false, rollRight: false,
    gamepadConnected: false,
  };
}

const DEADZONE = 0.12;
function dz(v: number) {
  return Math.abs(v) < DEADZONE ? 0 : (v - Math.sign(v) * DEADZONE) / (1 - DEADZONE);
}

const keys = new Set<string>();

// Edge detection: every source just reports "is it down now"; one shared latch
// per action turns that into a single press.
const prev: Record<string, boolean> = {};
function edge(name: string, now: boolean): boolean {
  const was = prev[name] ?? false;
  prev[name] = now;
  return now && !was;
}

// keyboard edges queued by keydown so a tap shorter than a frame still counts
const tapped = new Set<string>();
// double-tap A/D (or ←/→) = barrel roll
let lastTapCode = "";
let lastTapAt = 0;
let dblRoll = 0;

// ── touch state ──
export const touch = {
  active: false,
  stickId: -1,
  ox: 0, oy: 0, // stick origin (px)
  x: 0, y: 0, // stick vector -1..1
  fire: false, boost: false,
  arty: false, rocket: false, rollL: false, rollR: false,
};

const GAME_KEYS = new Set([
  "Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Tab",
  "KeyW", "KeyA", "KeyS", "KeyD", "KeyQ", "KeyE", "KeyC", "KeyX", "KeyF", "KeyZ",
]);

export function initInput() {
  window.addEventListener("keydown", (e) => {
    if (GAME_KEYS.has(e.code) || (e.ctrlKey && e.code !== "KeyR")) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    tapped.add(e.code);
    const side = e.code === "KeyA" || e.code === "ArrowLeft" ? -1
      : e.code === "KeyD" || e.code === "ArrowRight" ? 1 : 0;
    if (side) {
      const now = performance.now();
      if (lastTapCode === e.code && now - lastTapAt < 230) { dblRoll = side; lastTapCode = ""; }
      else { lastTapCode = e.code; lastTapAt = now; }
    }
  });
  window.addEventListener("keyup", (e) => keys.delete(e.code));
  window.addEventListener("blur", () => { keys.clear(); });
  window.addEventListener("gamepadconnected", () => {});
}

function firstGamepad(): Gamepad | null {
  const pads = navigator.getGamepads?.() ?? [];
  for (const p of pads) if (p && p.connected && p.buttons.length >= 8) return p;
  return null;
}

const k = (...codes: string[]) => codes.some((c) => keys.has(c));

export function readInput(): Input {
  const pad = firstGamepad();

  // ── keyboard (one hand, left side; arrows also steer) ──
  let moveX = (k("KeyD", "ArrowRight") ? 1 : 0) - (k("KeyA", "ArrowLeft") ? 1 : 0);
  let moveY = (k("KeyS", "ArrowDown") ? 1 : 0) - (k("KeyW", "ArrowUp") ? 1 : 0);
  if (moveX && moveY) { moveX *= 0.7071; moveY *= 0.7071; }
  let boost = k("ShiftLeft", "ShiftRight") ? 1 : 0;
  let brake = k("KeyF", "KeyZ", "ControlLeft", "ControlRight") ? 1 : 0;
  let gatling = k("Space");
  let arty = k("KeyC", "KeyJ");
  let rocket = k("KeyX", "KeyK");
  let rollL = k("KeyQ");
  let rollR = k("KeyE");

  // ── gamepad ──
  if (pad) {
    const btn = (i: number) => pad.buttons[i]?.value ?? 0;
    const pressed = (i: number) => pad.buttons[i]?.pressed ?? false;
    const gx = dz(pad.axes[0] ?? 0), gy = dz(pad.axes[1] ?? 0);
    if (Math.abs(gx) > Math.abs(moveX)) moveX = gx;
    if (Math.abs(gy) > Math.abs(moveY)) moveY = gy;
    const dpx = (pressed(15) ? 1 : 0) - (pressed(14) ? 1 : 0);
    const dpy = (pressed(13) ? 1 : 0) - (pressed(12) ? 1 : 0);
    if (dpx) moveX = dpx;
    if (dpy) moveY = dpy;
    boost = Math.max(boost, btn(7)); // RT
    brake = Math.max(brake, btn(6)); // LT
    gatling = gatling || pressed(0); // A — held
    arty = arty || pressed(2); // X
    rocket = rocket || pressed(1); // B
    rollL = rollL || pressed(4); // LB
    rollR = rollR || pressed(5); // RB
  }

  // ── touch ──
  if (touch.active) {
    if (Math.abs(touch.x) > Math.abs(moveX)) moveX = touch.x;
    if (Math.abs(touch.y) > Math.abs(moveY)) moveY = touch.y;
    gatling = gatling || touch.fire;
    if (touch.boost) boost = 1;
    arty = arty || touch.arty;
    rocket = rocket || touch.rocket;
    rollL = rollL || touch.rollL;
    rollR = rollR || touch.rollR;
  }

  const out: Input = {
    moveX, moveY, boost, brake,
    gatlingHeld: gatling,
    artilleryPressed: edge("arty", arty),
    rocketPressed: edge("rocket", rocket),
    rollLeft: edge("rollL", rollL) || dblRoll < 0,
    rollRight: edge("rollR", rollR) || dblRoll > 0,
    gamepadConnected: !!pad,
  };
  dblRoll = 0;
  return out;
}

export function readMenu(): MenuInput {
  const pad = firstGamepad();
  const p = (i: number) => pad?.buttons[i]?.pressed ?? false;
  const start = edge("m.start", p(9));
  const out: MenuInput = {
    confirm: tapped.has("Enter") || tapped.has("NumpadEnter") || tapped.has("Space") || edge("m.a", p(0)) || start,
    pause: tapped.has("Escape") || tapped.has("KeyP") || start,
    mute: tapped.has("KeyM"),
    restart: tapped.has("KeyR"),
    quit: tapped.has("KeyT"),
    step: tapped.has("Period"),
    slower: tapped.has("BracketLeft"),
    faster: tapped.has("BracketRight"),
    realtime: tapped.has("Digit1"),
    any: tapped.size > 0,
  };
  tapped.clear();
  return out;
}

/** Gamepad rumble for hits and big explosions (silently absent on most pads). */
export function rumble(strong: number, weak: number, ms: number) {
  const pad = firstGamepad() as (Gamepad & { vibrationActuator?: { playEffect?: Function } }) | null;
  try {
    void pad?.vibrationActuator?.playEffect?.("dual-rumble", {
      duration: ms, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak),
    })?.catch?.(() => {});
  } catch { /* no actuator */ }
}

// ── touch controls: left half = floating stick, right side = buttons ──
export function initTouch(root: HTMLElement) {
  const stickEl = root.querySelector<HTMLElement>("#tstick");
  const nubEl = root.querySelector<HTMLElement>("#tnub");
  const zone = root.querySelector<HTMLElement>("#tzone");
  if (!zone) return;
  const R = 56;

  const setStick = (cx: number, cy: number) => {
    let dx = cx - touch.ox, dy = cy - touch.oy;
    const len = Math.hypot(dx, dy);
    if (len > R) { dx *= R / len; dy *= R / len; }
    touch.x = dx / R; touch.y = dy / R;
    if (nubEl) nubEl.style.transform = `translate(${dx}px, ${dy}px)`;
  };

  zone.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse") return;
    touch.active = true;
    if (touch.stickId !== -1) return;
    touch.stickId = e.pointerId;
    touch.ox = e.clientX; touch.oy = e.clientY;
    zone.setPointerCapture(e.pointerId);
    if (stickEl) {
      stickEl.style.left = `${e.clientX}px`; stickEl.style.top = `${e.clientY}px`;
      stickEl.classList.add("on");
    }
    setStick(e.clientX, e.clientY);
  });
  zone.addEventListener("pointermove", (e) => {
    if (e.pointerId === touch.stickId) setStick(e.clientX, e.clientY);
  });
  const end = (e: PointerEvent) => {
    if (e.pointerId !== touch.stickId) return;
    touch.stickId = -1; touch.x = 0; touch.y = 0;
    stickEl?.classList.remove("on");
    if (nubEl) nubEl.style.transform = "";
  };
  zone.addEventListener("pointerup", end);
  zone.addEventListener("pointercancel", end);

  const bind = (sel: string, key: "fire" | "boost" | "arty" | "rocket" | "rollL" | "rollR") => {
    const el = root.querySelector<HTMLElement>(sel);
    if (!el) return;
    const on = (e: PointerEvent) => {
      e.preventDefault(); touch.active = true; touch[key] = true; el.classList.add("on");
      el.setPointerCapture(e.pointerId);
    };
    const off = () => { touch[key] = false; el.classList.remove("on"); };
    el.addEventListener("pointerdown", on);
    el.addEventListener("pointerup", off);
    el.addEventListener("pointercancel", off);
  };
  bind("#tfire", "fire"); bind("#tboost", "boost"); bind("#tarty", "arty");
  bind("#trocket", "rocket"); bind("#trolll", "rollL"); bind("#trollr", "rollR");
}
