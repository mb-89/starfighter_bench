// ─────────────────────────────────────────────────────────────────────────────
// telemetry.ts — the feel graphs (G).
//
// tuning.ts is a list of numbers; this is where you SEE what they do. Four
// strip charts on one canvas, each drawn as cause against effect:
//
//   RESPONSE   stick X → lateral velocity → bank     lateralAccel, lateralDamping, bankResponse
//   THROTTLE   boost / brake → speed, and the tank   throttleAccel, energyDrainTime, …
//   GATLING    trigger → spool → heat, hard lock     gatlingSpoolTime, heatUpTime, coolTime
//   FRAMES     one bar per rendered frame, coloured by the sim steps it ran
//
// The first three are recorded against SIM time (chart-paper.ts), so they stand still
// on pause and stretch in slow motion. One ink means one thing on every strip:
// white is what the pilot asked for, cyan is what the ship did about it, amber
// is what it cost.
//
// Cheap enough to leave on: nothing is allocated per frame, the canvas is drawn
// once per frame and only when its picture changed, and the numbers are
// re-worded a few times a second rather than every frame.
// ─────────────────────────────────────────────────────────────────────────────
import "./dev.css";
import type { HudPart } from "../part.ts";
import type { FrameView } from "../../loop.ts";
import type { Engine } from "../../render/scene.ts";
import { keyLabel } from "../../input.ts";
import { createChartPaper } from "./chart-paper.ts";
import { createFrameStrip, STEP_CLASSES } from "./frame-strip.ts";

// ── what is recorded ──
const STICK = 0, VEL = 1, BANK = 2, THRUST = 3, SPEED = 4, TANK = 5, DRY = 6, TRIGGER = 7, SPOOL = 8, HEAT = 9, LOCKED = 10;
const CHANNELS = 11;

// ── what is written out ──
const R_STICK = 0, R_VEL = 1, R_BANK = 2, R_THRUST = 3, R_SPEED = 4, R_TANK = 5, R_SPOOL = 6, R_HEAT = 7,
  R_MS = 8, R_WORST = 9, R_FPS = 10, R_STEPS = 11, R_SIM = 12, R_SPAN = 13, R_DRAWS = 14, R_TRIS = 15, R_RES = 16, R_RATE = 17;
const READOUTS = 18;

const signed = (v: number, digits: number) => (v < 0 ? "-" : "+") + Math.abs(v).toFixed(digits);
/** How each readout is worded, from its value rounded to the precision shown (a readout is only re-worded when that changes). */
const WORDING: ((q: number) => string)[] = [
  (q) => `STICK ${signed(q / 100, 2)}`,
  (q) => `VEL ${signed(q / 10, 1).padStart(5)}`,
  (q) => `BANK ${signed(q, 0).padStart(3)}°`,
  (q) => `THRUST ${signed(q / 100, 2)}`,
  (q) => `SPEED ${String(q).padStart(3)}`,
  (q) => `TANK ${String(q).padStart(3)}%`,
  (q) => `SPOOL ${String(q).padStart(3)}%`,
  (q) => `HEAT ${String(q).padStart(3)}%`,
  (q) => `${(q / 10).toFixed(1).padStart(4)} ms`,
  (q) => `worst ${q < 1000 ? (q / 10).toFixed(1) : Math.round(q / 10)}`, // (a hitch of 100 ms or more in whole milliseconds: it stays clear of the key to the bars)
  (q) => `${String(q).padStart(3)} fps`,
  (q) => `${(q / 100).toFixed(2)} steps/frame`,
  (q) => `SIM ${q} Hz`,
  (q) => `${q / 10} s across`,
  (q) => `DRAW ${q}`,
  (q) => `TRIS ${(q / 10).toFixed(1)}k`,
  (q) => `RES ${(q / 100).toFixed(2)}×`,
  (q) => (q === 0 ? "HOLD" : q === 100 ? "LIVE" : `${q / 100}×`),
];
/** Digits kept by each readout: value × this, rounded. */
const PRECISION = [100, 10, 1, 100, 1, 100, 100, 100, 10, 10, 1, 100, 1, 10, 1, 0.01, 100, 100];

// ── where things sit: strip titles, plot heights (shares of the free height), text columns ──
const TITLES = ["RESPONSE", "THROTTLE", "GATLING", "FRAMES"];
const SHARE = [5.4, 4.2, 3.4, 4.2];
// header readouts, in characters from the left edge (the strip is about fifty wide)
const C1 = 12, C2 = 26, C3 = 38; // RESPONSE, THROTTLE
const G2 = 21, G3 = 33, G4 = 43; // GATLING: trigger, spool, heat, "LOCKED"
const F2 = 22; // FRAMES: mean, worst
const STEP_LABEL = ["0", "1", "2", "3", "4+"];
const SWING = 1.25; // a ±1 signal fills 80 % of its strip: an overshoot (a barrel-roll dash) still shows
const SWING_LO = -SWING, SWING_HI = SWING; // (worked out once: a "-SWING" written at each call is a new heap number every frame)
const TANK_LO = -0.06, TANK_HI = 1.06; // the tank and the gatling run 0..1, with a little air above and below
const HEAT_LO = -0.04, HEAT_HI = 1.12;
const BAR_PITCH = 3; // pixels per frame bar: two of bar, one of gap
const FULL_STEPS = 4; // the frame-time scale: a frame as long as this many sim steps fills the strip
const READOUT_EVERY = 100000; // microseconds between re-wordings of the numbers (counted whole: a fraction kept from frame to frame is a new heap number every frame)

interface Inks { ink: string; primary: string; dim: string; warn: string; danger: string; line: string; }

export function createTelemetry(root: HTMLElement): HudPart {
  // built the first time the strips are shown
  let plate: HTMLElement | null = null;
  let canvas: HTMLCanvasElement | null = null;
  let pen: CanvasRenderingContext2D | null = null;
  let observer: ResizeObserver | null = null;

  let visible = false;
  let sized = false; // the canvas matches its box
  let dirty = true; // the picture is out of date
  let epoch = -1;
  let lastTick = -1;
  let sinceReadouts = READOUT_EVERY;
  let wordedTick = -1;
  let seconds = 0;

  const paper = createChartPaper(CHANNELS);
  const frames = createFrameStrip();
  const stats = new Float32Array(3);
  const text: string[] = new Array<string>(READOUTS).fill("");
  const shown = new Int32Array(READOUTS).fill(-2147483648);
  let locked = false;
  let dry = false;

  // layout, in CSS pixels
  let W = 0, H = 0, dpr = 1, screenDpr = 0, u = 10, advance = 6;
  let left = 0, wide = 0;
  let paperWide = 0, paperSeconds = 0;
  const headY = new Float32Array(4), plotY = new Float32Array(4), plotH = new Float32Array(4);
  let lineA = 0, lineB = 0;
  let font = "", bold = "";
  let fontsAsked = false;
  let key = "G"; // the key that toggles the strips, as this keyboard prints it
  let simHz = 0, fullMs = 0; // the frame bars' scale, in milliseconds

  // Text sits on whole pixels, `chars` character cells in from an edge. (Crisper,
  // and a whole number passes into fillText without allocating; a fractional
  // coordinate is boxed on every call.)
  const fromLeft = (chars: number) => Math.round(left + chars * advance);
  const fromRight = (chars: number) => Math.round(left + wide - chars * advance);
  const inks: Inks = { ink: "#e9fbff", primary: "#8ff3ff", dim: "#4f8794", warn: "#ffc145", danger: "#ff4a4a", line: "rgba(143,243,255,0.28)" };
  const stepInk: string[] = new Array<string>(STEP_CLASSES).fill("");

  function build() {
    plate = document.createElement("div");
    plate.className = "telem";
    plate.setAttribute("aria-label", "telemetry");
    canvas = document.createElement("canvas");
    plate.append(canvas);
    root.append(plate);
    pen = canvas.getContext("2d");
    if (typeof ResizeObserver !== "undefined") {
      // (an observer also reports once when it starts watching: only a real change of size is news)
      observer = new ResizeObserver(() => {
        if (canvas && (canvas.clientWidth !== W || canvas.clientHeight !== H)) sized = false;
      });
      observer.observe(canvas);
    }
  }

  function layout() {
    const c = canvas, p = pen;
    if (!c || !p) return;
    W = c.clientWidth;
    H = c.clientHeight;
    if (W < 16 || H < 16) return; // not on screen yet
    screenDpr = window.devicePixelRatio || 1;
    dpr = Math.min(screenDpr, 2);
    c.width = Math.round(W * dpr);
    c.height = Math.round(H * dpr);

    // type and inks come from the stylesheet, so the strips follow theme.css
    const style = getComputedStyle(c);
    u = parseFloat(style.fontSize) || 10;
    font = `${u}px ${style.fontFamily}`;
    bold = `700 ${font}`;
    const ink = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
    inks.ink = ink("--ink", inks.ink);
    inks.primary = ink("--primary", inks.primary);
    inks.dim = ink("--dim", inks.dim);
    inks.warn = ink("--warn", inks.warn);
    inks.danger = ink("--danger", inks.danger);
    inks.line = ink("--line", inks.line);
    stepInk[0] = inks.dim;
    stepInk[1] = inks.primary;
    stepInk[2] = inks.ink;
    stepInk[3] = inks.warn;
    stepInk[4] = inks.danger;
    p.font = font;
    advance = p.measureText("0").width || u * 0.6;
    key = keyLabel("KeyG");
    if (!fontsAsked && document.fonts && !(document.fonts.check(font) && document.fonts.check(bold))) {
      // the first picture is being set in a fallback face: lay out again once the real one is in
      fontsAsked = true;
      Promise.all([document.fonts.load(font), document.fonts.load(bold)]).then(() => { sized = false; }, () => {});
    }

    const pad = Math.round(u * 0.9), head = Math.round(u * 1.6), gap = Math.round(u * 0.9), line = Math.round(u * 1.55);
    left = pad;
    wide = Math.max(16, Math.floor(W - 2 * pad));
    const free = Math.max(u * 8, H - (2 * pad + 4 * head + 4 * gap + 2 * line));
    const shares = SHARE[0] + SHARE[1] + SHARE[2] + SHARE[3];
    let y = pad;
    for (let i = 0; i < 4; i++) {
      headY[i] = y + Math.round(u * 0.95);
      plotY[i] = y + head;
      plotH[i] = Math.floor((free * SHARE[i]) / shares);
      y = plotY[i] + plotH[i] + gap;
    }
    lineA = y + Math.round(u * 0.85);
    lineB = lineA + line;

    if (wide !== paperWide || seconds !== paperSeconds) {
      // a different width or time span is a different paper: what was recorded no longer lines up
      paperWide = wide;
      paperSeconds = seconds;
      paper.setup(wide, seconds);
    }
    sized = true;
    dirty = true;
  }

  /** Re-word one readout if the digits it shows have changed. */
  function word(i: number, value: number): boolean {
    const q = Math.round(value * PRECISION[i]);
    if (q === shown[i]) return false;
    shown[i] = q;
    text[i] = WORDING[i](q);
    return true;
  }

  function reword(view: FrameView, engine: Engine | null): boolean {
    const w = view.w, s = w.ship, g = w.weapons;
    let any = false;
    any = word(R_STICK, view.input.moveX) || any;
    any = word(R_VEL, s.vel.x) || any;
    any = word(R_BANK, (-s.bank * 180) / Math.PI) || any;
    any = word(R_THRUST, s.thrust) || any;
    any = word(R_SPEED, w.speed) || any;
    any = word(R_TANK, s.energy) || any;
    any = word(R_SPOOL, g.gatlingSpool) || any;
    any = word(R_HEAT, g.heat) || any;
    frames.stats(Math.floor(wide / BAR_PITCH), stats);
    any = word(R_MS, stats[0]) || any;
    any = word(R_WORST, stats[1]) || any;
    any = word(R_FPS, stats[0] > 0 ? 1000 / stats[0] : 0) || any;
    any = word(R_STEPS, stats[2]) || any;
    any = word(R_SIM, view.simHz) || any;
    any = word(R_SPAN, seconds) || any;
    if (engine) {
      const info = engine.info();
      any = word(R_DRAWS, info.drawCalls) || any;
      any = word(R_TRIS, info.triangles) || any;
      any = word(R_RES, info.scale) || any;
    }
    any = word(R_RATE, view.time.paused ? 0 : view.time.scale) || any;
    if (locked !== g.overheated || dry !== s.energyLocked) {
      locked = g.overheated;
      dry = s.energyLocked;
      any = true;
    }
    return any;
  }

  function draw() {
    const p = pen;
    if (!p) return;
    const x = left, w = wide;
    p.setTransform(dpr, 0, 0, dpr, 0, 0);
    p.clearRect(0, 0, W, H);
    p.lineJoin = "round";

    // ── scales: a floor under every strip, a centre line where zero sits in the middle ──
    // (a level hairline lies along the middle of a pixel row: the pen is moved down half a
    // pixel for these, so that the numbers handed to it stay whole — see chart-paper.ts)
    p.lineWidth = 1;
    p.strokeStyle = inks.line;
    p.translate(0, 0.5);
    p.beginPath();
    for (let i = 0; i < 4; i++) {
      const y = plotY[i] + plotH[i];
      p.moveTo(x, y);
      p.lineTo(x + w, y);
    }
    for (let i = 0; i < 2; i++) {
      const y = Math.round(plotY[i] + plotH[i] / 2);
      p.moveTo(x, y);
      p.lineTo(x + w, y);
    }
    p.stroke();
    // fainter: full deflection, whole seconds of sim time, and — under the frame bars — one sim step of time
    p.globalAlpha = 0.4;
    p.beginPath();
    for (let i = 0; i < 2; i++) {
      const mid = plotY[i] + plotH[i] / 2;
      const reach = plotH[i] / 2 / SWING;
      const up = Math.round(mid - reach), down = Math.round(mid + reach);
      p.moveTo(x, up);
      p.lineTo(x + w, up);
      p.moveTo(x, down);
      p.lineTo(x + w, down);
    }
    const ceiling = Math.round(plotY[2] + plotH[2] * (1 - (1 - HEAT_LO) / (HEAT_HI - HEAT_LO))); // heat = 100 %
    p.moveTo(x, ceiling);
    p.lineTo(x + w, ceiling);
    for (let k = 1; k < FULL_STEPS; k++) {
      const y = Math.round(plotY[3] + plotH[3] * (1 - k / FULL_STEPS));
      p.moveTo(x, y);
      p.lineTo(x + w, y);
    }
    p.translate(0, -0.5);
    for (let i = 0; i < 3; i++) paper.seconds(p, x, plotY[i], w, plotH[i]);
    p.stroke();
    p.globalAlpha = 1;

    // ── RESPONSE: the stick, the velocity that chases it, the bank that chases the velocity ──
    let y = plotY[0], h = plotH[0];
    p.lineWidth = 1.5;
    p.strokeStyle = inks.warn;
    p.beginPath();
    paper.line(p, BANK, SWING_LO, SWING_HI, x, y, w, h);
    p.stroke();
    p.strokeStyle = inks.primary;
    p.beginPath();
    paper.line(p, VEL, SWING_LO, SWING_HI, x, y, w, h);
    p.stroke();
    p.lineWidth = 1;
    p.strokeStyle = inks.ink;
    p.beginPath();
    paper.line(p, STICK, SWING_LO, SWING_HI, x, y, w, h);
    p.stroke();
    p.fillStyle = inks.warn;
    p.beginPath();
    paper.tip(p, BANK, SWING_LO, SWING_HI, x, y, w, h);
    p.fill();
    p.fillStyle = inks.primary;
    p.beginPath();
    paper.tip(p, VEL, SWING_LO, SWING_HI, x, y, w, h);
    p.fill();

    // ── THROTTLE: boost up / brake down, the speed that follows, the tank it drains ──
    y = plotY[1];
    h = plotH[1];
    p.fillStyle = inks.danger;
    p.globalAlpha = 0.24;
    p.beginPath();
    paper.flags(p, DRY, x, y, w, h);
    p.fill();
    p.fillStyle = inks.ink;
    p.globalAlpha = 0.16;
    p.beginPath();
    paper.area(p, THRUST, SWING_LO, SWING_HI, 0, x, y, w, h);
    p.fill();
    p.globalAlpha = 1;
    p.lineWidth = 1.5;
    p.strokeStyle = inks.warn;
    p.beginPath();
    paper.line(p, TANK, TANK_LO, TANK_HI, x, y, w, h);
    p.stroke();
    p.strokeStyle = inks.primary;
    p.beginPath();
    paper.line(p, SPEED, SWING_LO, SWING_HI, x, y, w, h);
    p.stroke();
    p.lineWidth = 1;
    p.strokeStyle = inks.ink;
    p.beginPath();
    paper.line(p, THRUST, SWING_LO, SWING_HI, x, y, w, h);
    p.stroke();
    p.fillStyle = inks.warn;
    p.beginPath();
    paper.tip(p, TANK, TANK_LO, TANK_HI, x, y, w, h);
    p.fill();
    p.fillStyle = inks.primary;
    p.beginPath();
    paper.tip(p, SPEED, SWING_LO, SWING_HI, x, y, w, h);
    p.fill();

    // ── GATLING: the trigger along the floor, the barrels spooling, the heat they build ──
    y = plotY[2];
    h = plotH[2];
    p.fillStyle = inks.danger;
    p.globalAlpha = 0.24;
    p.beginPath();
    paper.flags(p, LOCKED, x, y, w, h);
    p.fill();
    p.fillStyle = inks.warn;
    p.globalAlpha = 0.2;
    p.beginPath();
    paper.area(p, HEAT, HEAT_LO, HEAT_HI, 0, x, y, w, h);
    p.fill();
    p.globalAlpha = 1;
    p.lineWidth = 1.5;
    p.strokeStyle = inks.primary;
    p.beginPath();
    paper.line(p, SPOOL, HEAT_LO, HEAT_HI, x, y, w, h);
    p.stroke();
    p.strokeStyle = inks.warn;
    p.beginPath();
    paper.line(p, HEAT, HEAT_LO, HEAT_HI, x, y, w, h);
    p.stroke();
    p.fillStyle = inks.ink;
    p.beginPath();
    paper.flags(p, TRIGGER, x, y + h - 2, w, 2);
    p.fill();
    p.fillStyle = inks.warn;
    p.beginPath();
    paper.tip(p, HEAT, HEAT_LO, HEAT_HI, x, y, w, h);
    p.fill();

    // ── FRAMES: one bar per rendered frame, on a scale of FULL_STEPS sim steps of time ──
    y = plotY[3];
    h = plotH[3];
    for (let cls = 0; cls < STEP_CLASSES; cls++) {
      // a pale body with a bright end: the ends line up into the frame-time trace, the colour says how many steps
      p.fillStyle = stepInk[cls];
      p.globalAlpha = 0.3;
      p.beginPath();
      frames.bars(p, cls, fullMs, BAR_PITCH, 0, x, y, w, h);
      p.fill();
      p.globalAlpha = 1;
      p.beginPath();
      frames.bars(p, cls, fullMs, BAR_PITCH, 2, x, y, w, h);
      p.fill();
    }
    p.fillStyle = inks.danger;
    p.beginPath();
    frames.clipped(p, fullMs, BAR_PITCH, x, y, w);
    p.fill();

    // ── words ──
    p.textBaseline = "alphabetic";
    p.textAlign = "left";
    p.font = bold;
    p.fillStyle = inks.dim;
    for (let i = 0; i < 4; i++) p.fillText(TITLES[i], x, headY[i]);
    p.font = font;
    p.fillStyle = inks.ink;
    p.fillText(text[R_STICK], fromLeft(C1), headY[0]);
    p.fillText(text[R_THRUST], fromLeft(C1), headY[1]);
    p.fillText("TRIGGER", fromLeft(C1), headY[2]);
    p.fillText(text[R_MS], fromLeft(C1), headY[3]);
    p.fillStyle = inks.primary;
    p.fillText(text[R_VEL], fromLeft(C2), headY[0]);
    p.fillText(text[R_SPEED], fromLeft(C2), headY[1]);
    p.fillText(text[R_SPOOL], fromLeft(G2), headY[2]);
    p.fillText(text[R_WORST], fromLeft(F2), headY[3]);
    p.fillStyle = inks.warn;
    p.fillText(text[R_BANK], fromLeft(C3), headY[0]);
    if (!dry) p.fillText(text[R_TANK], fromLeft(C3), headY[1]);
    if (!locked) p.fillText(text[R_HEAT], fromLeft(G3), headY[2]);
    p.fillStyle = inks.danger;
    if (dry) p.fillText(text[R_TANK], fromLeft(C3), headY[1]);
    if (locked) {
      p.fillText(text[R_HEAT], fromLeft(G3), headY[2]);
      p.fillText("LOCKED", fromLeft(G4), headY[2]);
    }

    // the key to the bar colours: how many sim steps a frame ran
    p.textAlign = "right";
    p.fillStyle = inks.dim;
    p.fillText("STEPS", x + w, headY[3]);
    for (let cls = STEP_CLASSES - 1, chars = 6; cls >= 0; cls--) {
      p.fillStyle = stepInk[cls];
      p.fillText(STEP_LABEL[cls], fromRight(chars), headY[3]);
      chars += STEP_LABEL[cls].length + 1;
    }

    // the two lines of numbers under the strips: the loop, then the renderer
    p.textAlign = "left";
    p.fillStyle = inks.primary;
    p.fillText(text[R_FPS], x, lineA);
    p.fillText(text[R_STEPS], fromLeft(9), lineA);
    p.fillText(text[R_DRAWS], x, lineB);
    p.fillText(text[R_TRIS], fromLeft(11), lineB);
    p.fillText(text[R_RES], fromLeft(24), lineB);
    p.fillStyle = inks.dim;
    p.fillText(text[R_SIM], fromLeft(28), lineA);
    p.textAlign = "right";
    p.fillText(text[R_SPAN], x + w, lineA);
    // the G key, drawn as the HUD draws a key; beside it, whether the paper is moving
    const cap = Math.round(u * 0.75) * 2;
    const capX = x + w - cap, capY = Math.round(lineB - u * 1.1);
    p.fillRect(capX, capY, cap, 1);
    p.fillRect(capX, capY + cap - 2, cap, 2);
    p.fillRect(capX, capY, 1, cap);
    p.fillRect(capX + cap - 1, capY, 1, cap);
    p.textAlign = "center";
    p.fillText(key, capX + cap / 2, lineB);
    p.textAlign = "right";
    p.fillStyle = shown[R_RATE] === 100 ? inks.dim : inks.warn;
    p.fillText(text[R_RATE], capX - Math.round(advance), lineB);
  }

  function hide() {
    visible = false;
    if (plate) plate.hidden = true;
  }

  return {
    frame(view, engine) {
      if (!(view.settings.telemetry && view.settings.hud)) {
        if (visible) hide();
        return;
      }
      if (!plate) build();
      if (!visible) {
        // back on screen: whatever was on the paper is from another moment
        visible = true;
        if (plate) plate.hidden = false;
        paper.clear();
        frames.clear();
        lastTick = -1;
        sized = false;
      }
      const T = view.T;
      if (T.telemetrySeconds !== seconds) {
        seconds = T.telemetrySeconds;
        sized = false;
      }
      if (!sized || (window.devicePixelRatio || 1) !== screenDpr) layout();
      if (!sized) return;
      if (view.simHz !== simHz) {
        simHz = view.simHz;
        fullMs = (1000 / simHz) * FULL_STEPS;
      }
      if (view.epoch !== epoch) {
        // Another world (a restart, a restored state): nothing on the paper belongs to it.
        // Unless it is this same flight, earlier (a rewind, a lap of the replay loop):
        // then the paper winds back with it. The frame bars are the display's own
        // history, not the world's, and stay either way.
        epoch = view.epoch;
        if (!view.tape.inPast) paper.clear();
        lastTick = -1;
        dirty = true;
      }

      // ── record ──
      const w = view.w, s = w.ship, g = w.weapons, now = paper.now;
      const off = w.speed - T.cruiseSpeed;
      now[STICK] = view.input.moveX;
      now[VEL] = s.vel.x / Math.max(1, T.lateralMaxSpeed);
      now[BANK] = -s.bank / Math.max(0.01, T.bankMaxRoll); // flipped: banking INTO a right turn reads upward, like the stick
      now[THRUST] = s.thrust;
      now[SPEED] = off / Math.max(1, off >= 0 ? T.boostSpeed - T.cruiseSpeed : T.cruiseSpeed - T.brakeSpeed);
      now[TANK] = s.energy;
      now[DRY] = s.energyLocked ? 1 : 0;
      now[TRIGGER] = view.input.gatlingHeld ? 1 : 0;
      now[SPOOL] = g.gatlingSpool;
      now[HEAT] = g.heat;
      now[LOCKED] = g.overheated ? 1 : 0;
      if (paper.write(view)) dirty = true;

      // a bar for every frame the sim was running in (and for each single step taken while paused)
      const steps = lastTick >= 0 && w.tick >= lastTick ? w.tick - lastTick : view.clock.stepsThisFrame;
      lastTick = w.tick;
      if (!view.time.paused || steps > 0) {
        frames.push(view.frameDt * 1000, steps);
        dirty = true;
      }

      // the numbers: a few times a second while flying, and at once when the sim stops on a tick
      sinceReadouts += Math.round(view.frameDt * 1e6);
      if (sinceReadouts >= READOUT_EVERY || (view.time.paused && wordedTick !== w.tick)) {
        sinceReadouts = 0;
        wordedTick = w.tick;
        if (reword(view, engine)) dirty = true;
      }

      if (dirty && view.draw) {
        dirty = false;
        draw();
      }
    },

    dispose() {
      observer?.disconnect();
      observer = null;
      plate?.remove();
      plate = canvas = pen = null;
      visible = false;
    },
  };
}
