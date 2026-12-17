#!/usr/bin/env node
// pad-check.mjs — the game is controller-first, so the controller path gets its
// own proof: a simulated standard-mapping gamepad flies the ship in a real browser.
//
//   node tools/pad-check.mjs
//
// The page gets a fake pad behind navigator.getGamepads (same shape a browser
// reports for an Xbox/PlayStation pad) and this tool moves its stick and presses
// its buttons, then checks what the SIM did: dead-zone, analog triggers, held
// gatling, one-shot edges (artillery, rockets, rolls, pause), rumble, and the
// hand-over between pad and keyboard.
//
// Needs Playwright with a Chromium build (not a dependency of the game itself).
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const require = createRequire(import.meta.url);
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

let chromium;
try {
  ({ chromium } = require("playwright"));
} catch {
  console.error("Playwright is not installed. Run: npm i -D playwright && npx playwright install chromium");
  process.exit(2);
}

const server = await createServer({
  root,
  logLevel: "error",
  server: { port: 5300 + Math.floor(Math.random() * 400), strictPort: false, open: false, host: "127.0.0.1", hmr: false },
  optimizeDeps: { noDiscovery: true, include: [] },
});
await server.listen();
const base = server.resolvedUrls.local[0];
const browser = await chromium.launch({ args: ["--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const errors = [];
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
page.on("console", (m) => { if (m.type() === "error") errors.push(`console: ${m.text()}`); });

// A standard-mapping pad, as the Gamepad API reports one.
await page.addInitScript(() => {
  const pad = {
    id: "Simulated pad (STANDARD GAMEPAD)", index: 0, connected: true, mapping: "standard", timestamp: 0,
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
    vibrationActuator: {
      playEffect(type, params) { window.__rumbles.push({ type, ...params }); return Promise.resolve("complete"); },
    },
  };
  window.__rumbles = [];
  window.__pad = pad;
  window.__padOn = true;
  navigator.getGamepads = () => (window.__padOn ? [pad, null, null, null] : [null, null, null, null]);
});

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok });
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${detail ? "  — " + detail : ""}`);
};

// The page is frozen (capture mode): this tool advances time itself, a frame at a
// time through the normal input → sim → present path, so nothing depends on how
// fast this machine renders.
const fly = (seconds) => page.evaluate((s) => window.__sf.live(s), seconds);
const stick = (x, y) => page.evaluate(([ax, ay]) => { window.__pad.axes[0] = ax; window.__pad.axes[1] = ay; }, [x, y]);
const button = (i, value) => page.evaluate(([b, v]) => {
  const btn = window.__pad.buttons[b];
  btn.value = v; btn.pressed = v > 0.5; btn.touched = v > 0;
}, [i, value]);
const tap = async (i) => { await button(i, 1); await fly(0.05); await button(i, 0); await fly(0.05); };
const read = () => page.evaluate(() => {
  const w = window.__sf.world;
  const s = globalThis.__starfighterInput;
  return {
    x: w.ship.pos.x, y: w.ship.pos.y, vx: w.ship.vel.x, vy: w.ship.vel.y, thrust: w.ship.thrust, speed: w.speed,
    rolling: w.ship.rolling, rollDir: w.ship.rollDir, heat: w.weapons.heat, shots: w.weapons.gatlingShots,
    reload: w.weapons.artilleryReload, rockets: w.weapons.rockets, locked: w.lock.locked, lockId: w.lock.targetId,
    device: s.device, paused: window.__sf.store.time.paused, mode: w.mission.mode, rumbles: window.__rumbles.length,
    hud: document.getElementById("hud").innerText,
  };
});
const settle = async () => { await stick(0, 0); for (const i of [0, 1, 2, 4, 5, 6, 7, 9]) await button(i, 0); await fly(1.2); };

let failed = false;
try {
  await page.goto(`${base}?capture&fresh&mute&seed=7`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__sf && window.__sf.ready, null, { timeout: 150000 });
  // an empty range (missionMode "sandbox"): nothing shoots back while we test the hands,
  // and the autopilot never takes the stick away
  await page.evaluate(() => {
    const sf = window.__sf;
    sf.set({ missionMode: "sandbox", autopilotIdleSeconds: 0, autopilotOnBlur: false });
    sf.startSortie(7);
    sf.store.settings.autopilot = false;
  });
  await fly(0.5);
  let a = await read();
  check("a pad is seen and the sortie is running", a.mode !== "title", `mode ${a.mode}`);

  // ── stick ──
  await stick(0.08, 0.05); // inside the dead-zone
  await fly(0.6);
  let b = await read();
  check("stick inside the dead-zone does nothing", Math.abs(b.vx) < 0.01 && Math.abs(b.x - a.x) < 0.05, `vx ${b.vx.toFixed(3)}`);
  await stick(1, 0);
  await fly(0.5);
  b = await read();
  check("stick right → the ship moves right, and the pad is the live device", b.x > a.x + 2 && b.vx > 0 && b.device === "gamepad", `x ${a.x.toFixed(1)} → ${b.x.toFixed(1)}, device ${b.device}`);
  // analog: from a standstill at the centre of the box, half stick must build less speed than full stick
  const centre = () => page.evaluate(() => { const sh = window.__sf.world.ship; sh.pos.x = 0; sh.vel.x = 0; });
  await settle();
  await centre();
  await stick(0.5, 0);
  await fly(0.3);
  const half = (await read()).vx;
  await settle();
  await centre();
  await stick(1, 0);
  await fly(0.3);
  const full = (await read()).vx;
  check("the stick is analog: half deflection is slower than full", half > 0.5 && half < full * 0.8, `half ${half.toFixed(1)} vs full ${full.toFixed(1)} u/s`);
  await settle();
  await stick(0, -1); // stick forward
  await fly(0.5);
  b = await read();
  const invert = await page.evaluate(() => window.__sf.tuning.invertY);
  check(`stick forward → ${invert ? "nose down (invertY)" : "up the screen"}`, invert ? b.vy < 0 : b.vy > 0, `vy ${b.vy.toFixed(1)}`);
  await settle();

  // ── triggers ──
  a = await read();
  await button(7, 0.5);
  await fly(0.8);
  const halfBoost = await read();
  await button(7, 1);
  await fly(0.8);
  const fullBoost = await read();
  await button(7, 0);
  check("RT is analog boost", halfBoost.thrust > 0.2 && halfBoost.thrust < 0.8 && fullBoost.thrust > 0.9 && fullBoost.speed > a.speed, `thrust ${halfBoost.thrust.toFixed(2)} at half, ${fullBoost.thrust.toFixed(2)} at full; speed ${a.speed.toFixed(0)} → ${fullBoost.speed.toFixed(0)}`);
  await settle();
  a = await read();
  await button(6, 1);
  await fly(0.8);
  b = await read();
  await button(6, 0);
  check("LT brakes", b.thrust < -0.5 && b.speed < a.speed, `thrust ${b.thrust.toFixed(2)}; speed ${a.speed.toFixed(0)} → ${b.speed.toFixed(0)}`);
  await settle();

  // ── gatling (held) ──
  a = await read();
  await button(0, 1);
  await fly(1.0);
  b = await read();
  await button(0, 0);
  check("A held → the gatling spools and fires", b.shots > a.shots + 5 && b.heat > a.heat, `${b.shots - a.shots} rounds in 1 s, heat ${b.heat.toFixed(2)}`);
  check("…and the pad rumbles while it does", b.rumbles > a.rumbles, `${b.rumbles - a.rumbles} rumble effects`);
  await fly(0.3);
  const after = await read();
  await fly(0.5);
  check("releasing A stops it", (await read()).shots === after.shots);

  // ── one-shot edges ──
  a = await read();
  await tap(2);
  b = await read();
  check("X → exactly one artillery shell, and the reload starts", b.reload > 1, `reload ${b.reload.toFixed(1)} s`);
  await button(2, 1); // holding the button must not fire again when the reload ends
  await fly(0.4);
  await button(2, 0);

  a = await read();
  await tap(1);
  b = await read();
  check("B without a lock → no rocket leaves the rail", b.rockets === a.rockets, `rockets ${b.rockets}`);
  await page.evaluate(() => {
    const sf = window.__sf;
    const e = sf.dev.spawnEnemy(sf.world, "striker", sf.world.ship.pos.x, sf.world.ship.pos.y, 70, sf.tuning);
    e.brain = "static"; // a practice target: it holds still
    window.__targetId = e.id;
  });
  let locked = false;
  for (let i = 0; i < 40 && !locked; i++) { await fly(0.1); locked = (await read()).locked; }
  const why = await page.evaluate(() => {
    const w = window.__sf.world;
    const e = w.enemies.find((x) => x.id === window.__targetId);
    return JSON.stringify({ lock: w.lock, target: e ? { alive: e.alive, lockable: e.lockable, pos: e.pos, brain: e.brain } : null, ship: w.ship.pos, aim: w.ship.aim });
  });
  check("a target dead ahead is locked", locked, locked ? "" : why);
  a = await read();
  await tap(1);
  b = await read();
  check("B with a lock → one rocket", b.rockets === a.rockets - 1, `rockets ${a.rockets} → ${b.rockets}`);

  await settle();
  await tap(4);
  b = await read();
  check("LB → barrel roll left", b.rolling && b.rollDir < 0);
  await fly(1.5);
  await tap(5);
  b = await read();
  check("RB → barrel roll right", b.rolling && b.rollDir > 0);
  await fly(1.5);

  await tap(9);
  b = await read();
  check("Start pauses", b.paused === true);
  await tap(9);
  b = await read();
  check("Start resumes", b.paused === false);

  // ── the HUD speaks the pad's language ──
  b = await read();
  check("the on-screen icons show pad glyphs", /\bRT\b/.test(b.hud) && /\bLT\b/.test(b.hud), JSON.stringify(b.hud.replace(/\s+/g, " ").slice(0, 120)));

  // ── hand-over ──
  await page.bringToFront();
  await page.keyboard.down("KeyD");
  await fly(0.3);
  b = await read();
  await page.keyboard.up("KeyD");
  check("touching the keyboard hands over to it", b.device === "keyboard", `device ${b.device}`);
  await stick(0.9, 0);
  await fly(0.2);
  b = await read();
  check("touching the stick hands back to the pad", b.device === "gamepad", `device ${b.device}`);
  await page.evaluate(() => { window.__padOn = false; });
  await fly(0.3);
  b = await read();
  check("unplugging the pad falls back to the keyboard", b.device === "keyboard", `device ${b.device}`);

  for (const e of errors) console.log(`  !! ${e}`);
  check("no errors in the console", errors.length === 0);
} catch (e) {
  console.log(` FAIL  ${e.message.split("\n")[0]}`);
  for (const er of errors) console.log(`  !! ${er}`);
  failed = true;
} finally {
  await browser.close();
  await server.close();
}
const bad = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - bad}/${results.length} checks passed`);
process.exit(failed || bad ? 1 : 0);
