#!/usr/bin/env node
// hmr-check.mjs — proves the headline promise in a real browser: edit a file
// while the game is flying and the world survives.
//
//   node tools/hmr-check.mjs
//
// It copies the project into a scratch folder (your working tree is never
// touched), boots the dev server there, lets the autopilot fly, then edits files
// one after another exactly as an editor would and checks after each save that
//   • the page was NOT reloaded and the world object is the very same one
//   • the sim kept counting ticks (no restart, no stall)
//   • tuning.ts → the new number is live, and the HUD says which one changed
//   • a system  → new logic, same world, same WebGL canvas
//   • render/   → the scene was rebuilt (new canvas), the world was not
//   • hud/, audio.ts, main.ts → rebuilt or re-wired, the world untouched
//   • a full page reload (the fallback for files nothing accepts) resumes mid-flight
//
// Needs Playwright with a Chromium build (not a dependency of the game itself).
import { createRequire } from "node:module";
import { cpSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const require = createRequire(import.meta.url);
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const work = join(root, ".runtime", `hmr-check-${process.pid}`);

let chromium;
try {
  ({ chromium } = require("playwright"));
} catch {
  console.error("Playwright is not installed. Run: npm i -D playwright && npx playwright install chromium");
  process.exit(2);
}

// ── a scratch copy to edit ──
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });
for (const f of ["src", "index.html", "vite.config.ts", "tsconfig.json", "package.json"]) {
  cpSync(join(root, f), join(work, f), { recursive: true });
}
symlinkSync(join(root, "node_modules"), join(work, "node_modules"), "dir");

const server = await createServer({
  root: work,
  configFile: join(work, "vite.config.ts"),
  logLevel: "error",
  server: {
    port: 5800 + Math.floor(Math.random() * 150), strictPort: false, open: false, host: "127.0.0.1",
    watch: { usePolling: true, interval: 60 },
    fs: { allow: [work, root] },
  },
  optimizeDeps: { noDiscovery: true, include: [] },
});
await server.listen();
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch({ args: ["--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const errors = [];
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
page.on("console", (m) => { if (m.type() === "error") errors.push(`console: ${m.text()}`); });

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok });
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${detail ? "  — " + detail : ""}`);
};

/** What must survive, read out of the page. */
const probe = () => page.evaluate(() => {
  const sf = window.__sf;
  const w = sf.world;
  return {
    token: window.__pageToken ?? null, // dies with a page reload
    marker: w.__marker ?? null, // dies if the world object is replaced
    tick: w.tick,
    missionT: w.mission.t,
    mode: w.mission.mode,
    reloads: sf.store.reloads,
    sameCanvas: document.querySelector("#app canvas") === window.__canvas0,
    canvases: document.querySelectorAll("#app canvas").length,
    hasEngine: !!sf.engine,
    hud: document.getElementById("hud").innerText,
  };
});
const edit = (rel, change) => {
  const file = join(work, rel);
  const before = readFileSync(file, "utf8");
  const after = change(before);
  if (after === before) throw new Error(`edit of ${rel} changed nothing`);
  writeFileSync(file, after);
};
const touch = (rel) => edit(rel, (s) => s + `\n// touched by hmr-check ${Date.now()}\n`);
const waitReloads = (n) => page.waitForFunction((want) => window.__sf.store.reloads >= want, n, { timeout: 20000 });

let failed = false;
try {
  await page.goto(`${url}?demo&fresh&mute&seed=7`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__sf && window.__sf.ready, null, { timeout: 120000 });
  await page.waitForTimeout(2500);
  await page.evaluate(() => {
    window.__pageToken = "same-page";
    window.__sf.world.__marker = 42;
    window.__canvas0 = document.querySelector("#app canvas");
  });
  let a = await probe();
  check("the game is flying", a.mode !== "title" && a.tick > 0 && a.canvases === 1, `tick ${a.tick}, mode ${a.mode}`);

  // 1 ── tuning.ts: the file you edit constantly
  const oldRoll = await page.evaluate(() => window.__sf.tuning.bankMaxRoll);
  edit("src/tuning.ts", (s) => s.replace(/bankMaxRoll:\s*[\d.]+/, "bankMaxRoll: 1.25"));
  await page.waitForFunction(() => window.__sf.tuning.bankMaxRoll === 1.25, null, { timeout: 20000 });
  await page.waitForTimeout(400);
  let b = await probe();
  check("tuning.ts — the new number is live", true, `bankMaxRoll ${oldRoll} → 1.25`);
  check("tuning.ts — no page reload, same world object", b.token === "same-page" && b.marker === 42);
  check("tuning.ts — the sim never stopped", b.tick > a.tick && b.missionT > a.missionT, `tick ${a.tick} → ${b.tick}`);
  check("tuning.ts — same WebGL canvas", b.sameCanvas && b.canvases === 1);
  check("tuning.ts — the HUD names what changed", /bankMaxRoll/.test(b.hud), JSON.stringify((b.hud.match(/bankMaxRoll[^\n]*/) ?? [""])[0]));
  a = b;

  // 2 ── a system: new logic, same world
  touch("src/systems/flight.ts");
  await waitReloads(a.reloads + 1);
  await page.waitForTimeout(300);
  b = await probe();
  check("systems/flight.ts — same world, same canvas, sim running", b.token === "same-page" && b.marker === 42 && b.sameCanvas && b.tick > a.tick, `tick ${a.tick} → ${b.tick}`);
  a = b;

  // 3 ── the renderer: the heavier reload (scene rebuilt, world kept)
  touch("src/render/ship.ts");
  await waitReloads(a.reloads + 1);
  await page.waitForTimeout(600);
  b = await probe();
  check("render/ship.ts — world kept", b.token === "same-page" && b.marker === 42 && b.tick > a.tick);
  check("render/ship.ts — scene rebuilt on a fresh canvas, exactly one left", !b.sameCanvas && b.canvases === 1 && b.hasEngine);
  await page.evaluate(() => { window.__canvas0 = document.querySelector("#app canvas"); });
  a = b;

  // 4 ── HUD and audio: each rebuilt on its own
  touch("src/hud/hud.ts");
  await waitReloads(a.reloads + 1);
  await page.waitForTimeout(300);
  b = await probe();
  check("hud/hud.ts — world kept, canvas kept", b.token === "same-page" && b.marker === 42 && b.sameCanvas && b.tick > a.tick);
  a = b;
  touch("src/audio.ts");
  await waitReloads(a.reloads + 1);
  await page.waitForTimeout(300);
  b = await probe();
  check("audio.ts — world kept, canvas kept", b.token === "same-page" && b.marker === 42 && b.sameCanvas && b.tick > a.tick);
  a = b;

  // 5 ── main.ts itself: re-wired around the same live objects
  touch("src/main.ts");
  await waitReloads(a.reloads + 1);
  await page.waitForTimeout(600);
  b = await probe();
  check("main.ts — no page reload, same world, same canvas, sim running", b.token === "same-page" && b.marker === 42 && b.sameCanvas && b.canvases === 1 && b.tick > a.tick, `tick ${a.tick} → ${b.tick}`);
  a = b;

  // 5b ── input.ts: a key held THROUGH the reload stays held, and new bindings answer at once
  await page.evaluate(() => { window.__sf.store.settings.autopilot = false; });
  await page.bringToFront();
  await page.keyboard.down("KeyD"); // steer right, and keep holding
  await page.waitForTimeout(500);
  edit("src/input.ts", (s) => s.replace('right: ["KeyD", "ArrowRight"]', 'right: ["KeyD", "ArrowRight", "KeyY"]'));
  await waitReloads(a.reloads + 1);
  await page.waitForTimeout(700);
  let held = await page.evaluate(() => ({
    keys: [...globalThis.__starfighterInput.keys],
    x: window.__sf.world.ship.pos.x, vx: window.__sf.world.ship.vel.x,
  }));
  b = await probe();
  check("input.ts — no page reload, same world", b.token === "same-page" && b.marker === 42 && b.tick > a.tick);
  check("input.ts — the key held through the reload is still held", held.keys.includes("KeyD"), `keys down: ${held.keys.join(",") || "none"}`);
  await page.keyboard.up("KeyD");
  await page.waitForTimeout(900);
  const rest = await page.evaluate(() => ({ keys: globalThis.__starfighterInput.keys.size, x: window.__sf.world.ship.pos.x }));
  await page.keyboard.down("KeyA");
  await page.waitForTimeout(700);
  await page.keyboard.up("KeyA");
  const left = await page.evaluate(() => window.__sf.world.ship.pos.x);
  await page.keyboard.down("KeyY"); // bound a moment ago, by the edit
  await page.waitForTimeout(700);
  held = await page.evaluate(() => ({ keys: [...globalThis.__starfighterInput.keys], x: window.__sf.world.ship.pos.x, vx: window.__sf.world.ship.vel.x }));
  await page.keyboard.up("KeyY");
  check("input.ts — releasing the key lands in the new code", rest.keys === 0);
  check("input.ts — the old bindings still steer", left < rest.x - 0.5, `x ${rest.x.toFixed(1)} → ${left.toFixed(1)}`);
  check("input.ts — a binding added by the edit steers at once", held.x > left + 0.5 && held.vx > 0, `x ${left.toFixed(1)} → ${held.x.toFixed(1)}`);
  await page.evaluate(() => { window.__sf.store.settings.autopilot = true; });
  a = await probe();

  // 6 ── and after main.ts was swapped, tuning edits must still land
  edit("src/tuning.ts", (s) => s.replace(/bankMaxRoll:\s*[\d.]+/, "bankMaxRoll: 0.6"));
  await page.waitForFunction(() => window.__sf.tuning.bankMaxRoll === 0.6, null, { timeout: 20000 });
  b = await probe();
  check("tuning.ts again after the main.ts swap — still live, still the same world", b.token === "same-page" && b.marker === 42 && b.tick > a.tick);
  a = b;

  // 7 ── the fallback: a full page reload resumes from the session snapshot
  // (drop ?demo&fresh from the address first: they ask for a brand-new sortie)
  await page.evaluate(() => history.replaceState(null, "", location.pathname));
  await page.reload({ waitUntil: "load" });
  await page.waitForFunction(() => window.__sf && window.__sf.ready, null, { timeout: 120000 });
  await page.waitForTimeout(500);
  b = await probe();
  check("full page reload — the sortie resumes where it was", b.token === null && b.mode === a.mode && b.tick >= a.tick, `tick ${a.tick} → ${b.tick}`);

  for (const e of errors) console.log(`  !! ${e}`);
  check("no errors in the console", errors.length === 0);
} catch (e) {
  console.log(` FAIL  ${e.message.split("\n")[0]}`);
  for (const er of errors) console.log(`  !! ${er}`);
  failed = true;
} finally {
  await browser.close();
  await server.close();
  rmSync(work, { recursive: true, force: true });
}
const bad = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - bad}/${results.length} checks passed`);
process.exit(failed || bad ? 1 : 0);
