#!/usr/bin/env node
// shot.mjs — deterministic screenshots of the running game (dev tool).
//
//   node tools/shot.mjs --t 12,35,60                 # one PNG per sortie time (seconds)
//   node tools/shot.mjs --t 20 --seed 7 --size 1600x900 --out shots/look
//   node tools/shot.mjs --t 5 --query "nohud&hide=fx,dust"   # extra URL parameters (hide = renderer layers to switch off)
//   node tools/shot.mjs --t 30 --script stage.js       # run a JS file in the page before the shot
//                                                      #   e.g.  __sf.set({ fovBase: 80 });
//                                                      #         __sf.run(0.4, () => ({ gatlingHeld: true, moveX: 1 }));
//   node tools/shot.mjs --t 41 --burst 5 --dt 0.05     # +5 frames, 50 ms of sim apart (watch an explosion evolve)
//
// It boots Vite on a free port, opens the game in headless Chromium with
// ?demo&ff=<t>&pause — the autopilot flies a fixed-seed sortie, the sim is
// fast-forwarded with exact 120 Hz steps (no wall clock involved), and the frame
// at <t> is captured. Same seed + same code = same picture.
//
// Needs Playwright with a Chromium build (not a dependency of the game itself).
import { createRequire } from "node:module";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const require = createRequire(import.meta.url);
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}
const times = String(arg("t", "12")).split(",").map(Number);
const seed = arg("seed", "7");
const [width, height] = String(arg("size", "1280x720")).split("x").map(Number);
const out = arg("out", "shots/shot");
const extra = arg("query", "");
const scriptFile = arg("script", "");
const evalJs = scriptFile ? readFileSync(resolve(process.cwd(), scriptFile), "utf8") : "";
const scale = Number(arg("dpr", "1"));
const settle = Number(arg("settle", "350"));
const burst = Number(arg("burst", "0")); // extra frames after each --t …
const burstDt = Number(arg("dt", "0.05")); // … this many sim-seconds apart (motion studies)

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
  // no dependency pre-bundling: nothing to wait for, and parallel runs never fight over a cache
  optimizeDeps: { noDiscovery: true, include: [] },
});
await server.listen();
const base = server.resolvedUrls.local[0];

const browser = await chromium.launch({ args: ["--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"] });
const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale });
let failed = false;
try {
  for (const t of times) {
    const page = await context.newPage();
    const problems = [];
    page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
    page.on("console", (m) => { if (m.type() === "error") problems.push(`console: ${m.text()}`); });
    // a module that fails to compile never lets the game boot: say which one, and stop waiting
    let broken = null;
    const dead = new Promise((_, reject) => {
      page.on("response", (r) => {
        if (r.status() >= 500 && !broken) { broken = r.url().replace(base, ""); reject(new Error(`the dev server could not serve ${broken}`)); }
      });
    });
    dead.catch(() => {});
    const url = `${base}?demo&fresh&mute&pause&seed=${seed}&ff=${t}${extra ? "&" + extra : ""}`;
    try {
      await Promise.race([
        (async () => {
          await page.goto(url, { waitUntil: "load" });
          await page.waitForFunction(() => window.__sf && window.__sf.ready, null, { timeout: 150000 });
        })(),
        dead,
      ]);
    } catch (e) {
      console.log(`!! the game did not boot: ${e.message.split("\n")[0]}`);
      if (broken) console.log(`   (see the compile error above; if ${broken} is not your file, its owner is mid-edit: retry in a minute)`);
      for (const p of problems) console.log(`  !! ${p}`);
      failed = true;
      await page.close();
      continue;
    }
    if (evalJs) await page.evaluate(evalJs);
    // paused: every rAF redraws the same sim state; give fonts and shaders a moment
    await page.waitForTimeout(settle);
    const file = resolve(root, `${out}-t${String(t).replace(".", "_")}.png`);
    mkdirSync(dirname(file), { recursive: true });
    await page.screenshot({ path: file });
    const info = await page.evaluate(() => {
      const w = window.__sf.world;
      return {
        mode: w.mission.mode, phase: w.mission.phase, t: +w.mission.t.toFixed(2), score: w.score,
        enemies: w.enemies.length, bolts: w.bolts.length, rocks: w.asteroids.length, shots: w.projectiles.length,
        shield: Math.round(w.ship.shield), boss: w.boss ? w.boss.state : null, fps: Math.round(window.__sf.store.clock.fps),
      };
    });
    console.log(`${file}\n  ${JSON.stringify(info)}`);
    for (let i = 1; i <= burst; i++) {
      await page.evaluate((dt) => window.__sf.frame(dt), burstDt);
      await page.waitForTimeout(120);
      const bf = resolve(root, `${out}-t${String(t).replace(".", "_")}-b${i}.png`);
      await page.screenshot({ path: bf });
      console.log(bf);
    }
    for (const p of problems) { console.log(`  !! ${p}`); failed = true; }
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
process.exit(failed ? 1 : 0);
