// ─────────────────────────────────────────────────────────────────────────────
// input.ts — CONTROLLER-FIRST. Reads a standard-mapping gamepad each frame and
// falls back to keyboard. Produces a normalized Input snapshot the systems read.
// ─────────────────────────────────────────────────────────────────────────────

export interface Input {
  moveX: number; // -1..1
  moveY: number; // -1..1
  boost: number; // 0..1
  brake: number; // 0..1
  gatlingHeld: boolean; // primary, sustained
  artilleryPressed: boolean; // edge
  rocketPressed: boolean; // edge (fires only if locked)
  rollLeft: boolean; // edge
  rollRight: boolean; // edge
  gamepadConnected: boolean;
}

const DEADZONE = 0.12;
function dz(v: number) {
  return Math.abs(v) < DEADZONE ? 0 : (v - Math.sign(v) * DEADZONE) / (1 - DEADZONE);
}

const keys = new Set<string>();
let kArtyPrev = false;
let kRocketPrev = false;
let kRollLPrev = false;
let kRollRPrev = false;

// gamepad edge tracking
let gpArtyPrev = false;
let gpRocketPrev = false;
let gpRollLPrev = false;
let gpRollRPrev = false;

export function initInput() {
  window.addEventListener("keydown", (e) => keys.add(e.code));
  window.addEventListener("keyup", (e) => keys.delete(e.code));
  window.addEventListener("gamepadconnected", () => {});
}

function firstGamepad(): Gamepad | null {
  const pads = navigator.getGamepads?.() ?? [];
  for (const p of pads) if (p && p.connected) return p;
  return null;
}

export function readInput(): Input {
  const pad = firstGamepad();

  if (pad) {
    const ax = pad.axes;
    const btn = (i: number) => (pad.buttons[i]?.value ?? 0);
    const pressed = (i: number) => (pad.buttons[i]?.pressed ?? false);

    const moveX = dz(ax[0] ?? 0);
    const moveY = dz(ax[1] ?? 0);
    const boost = btn(7); // RT
    const brake = btn(6); // LT
    const gatling = pressed(0); // A — held
    const artyNow = pressed(2); // X — press
    const rocketNow = pressed(1); // B — press
    const rollLNow = pressed(4); // LB
    const rollRNow = pressed(5); // RB

    const out: Input = {
      moveX, moveY, boost, brake,
      gatlingHeld: gatling,
      artilleryPressed: artyNow && !gpArtyPrev,
      rocketPressed: rocketNow && !gpRocketPrev,
      rollLeft: rollLNow && !gpRollLPrev,
      rollRight: rollRNow && !gpRollRPrev,
      gamepadConnected: true,
    };
    gpArtyPrev = artyNow;
    gpRocketPrev = rocketNow;
    gpRollLPrev = rollLNow;
    gpRollRPrev = rollRNow;
    return out;
  }

  // ── keyboard fallback ──
  const kx = (keys.has("KeyD") || keys.has("ArrowRight") ? 1 : 0) - (keys.has("KeyA") || keys.has("ArrowLeft") ? 1 : 0);
  const ky = (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0) - (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0);
  const artyNow = keys.has("KeyJ");
  const rocketNow = keys.has("KeyK");
  const rollLNow = keys.has("KeyQ");
  const rollRNow = keys.has("KeyE");

  const out: Input = {
    moveX: kx,
    moveY: ky,
    boost: keys.has("ShiftLeft") || keys.has("ShiftRight") ? 1 : 0,
    brake: keys.has("ControlLeft") || keys.has("ControlRight") ? 1 : 0,
    gatlingHeld: keys.has("Space"),
    artilleryPressed: artyNow && !kArtyPrev,
    rocketPressed: rocketNow && !kRocketPrev,
    rollLeft: rollLNow && !kRollLPrev,
    rollRight: rollRNow && !kRollRPrev,
    gamepadConnected: false,
  };
  kArtyPrev = artyNow;
  kRocketPrev = rocketNow;
  kRollLPrev = rollLNow;
  kRollRPrev = rollRNow;
  return out;
}
