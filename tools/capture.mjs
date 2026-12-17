#!/usr/bin/env node
// capture.mjs — a frame-perfect video of the running game (dev tool).
//
//   node tools/capture.mjs --t 20 --dur 12                    # 12 s from sortie time 20 → shots/clip.mp4
//   node tools/capture.mjs --t 0 --dur 30 --fps 30 --size 1280x720 --out shots/trailer --gif
//   node tools/capture.mjs --t 60 --dur 8 --script stage.js   # run a JS file in the page first
//   node tools/capture.mjs --cuts "4:6,41:7,128:9"            # several takes (start:seconds) cut together
//   node tools/capture.mjs --query title --dur 8              # the title card and its attract mode
//
// The page runs in capture mode (?capture): requestAnimationFrame is off and this
// tool advances the sim by exactly 1/fps per frame, so the clip plays at the right
// speed however slow the machine — or its software GL — happens to be. The
// autopilot flies a fixed-seed sortie: same seed + same code = same film.
//
// Needs ffmpeg on the PATH and Playwright with a Chromium build (neither is a
// dependency of the game itself).
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const require = createRequire(import.meta.url);
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith("--") ? process.argv[i + 1] : fallback;
}
const flag = (name) => process.argv.includes(`--${name}`);

const fps = Number(arg("fps", "30"));
const seed = arg("seed", "7");
const [width, height] = String(arg("size", "1280x720")).split("x").map(Number);
const out = resolve(root, arg("out", "shots/clip"));
const extra = arg("query", "");
const scriptFile = arg("script", "");
const stage = scriptFile ? readFileSync(resolve(process.cwd(), scriptFile), "utf8") : "";
// "live" plays every frame through the game's own loop (autopilot at the stick,
// kill-cam slow motion and all); "bot" / "idle" step the sim with a scripted pilot.
const pilot = arg("pilot", "live");
const crf = arg("crf", "19");
// takes: "start:seconds,start:seconds" — or one take from --t / --dur
const cuts = String(arg("cuts", `${arg("t", "0")}:${arg("dur", "10")}`)).split(",").map((c) => {
  const [t, d] = c.split(":").map(Number);
  return { t, d };
});

let chromium;
try {
  ({ chromium } = require("playwright"));
} catch {
  console.error("Playwright is not installed. Run: npm i -D playwright && npx playwright install chromium");
  process.exit(2);
}

function run(cmd, args) {
  return new Promise((ok, fail) => {
    const p = spawn(cmd, args, { stdio: ["ignore", "ignore", "pipe"] });
    let err = "";
    p.stderr.on("data", (d) => { err = (err + d).slice(-4000); });
    p.on("error", fail);
    p.on("close", (code) => (code === 0 ? ok() : fail(new Error(`${cmd} exited ${code}\n${err}`))));
  });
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
const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });

mkdirSync(dirname(out), { recursive: true });
const mp4 = `${out}.mp4`;
// frames go straight down a pipe into the encoder: no thousands of temp files
const ff = spawn("ffmpeg", [
  "-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(fps), "-c:v", "mjpeg", "-i", "-",
  "-c:v", "libx264", "-preset", "slow", "-crf", crf, "-pix_fmt", "yuv420p", "-movflags", "+faststart", mp4,
], { stdio: ["pipe", "ignore", "pipe"] });
let ffErr = "";
ff.stderr.on("data", (d) => { ffErr = (ffErr + d).slice(-4000); });
const ffDone = new Promise((ok, fail) => {
  ff.on("error", fail);
  ff.on("close", (code) => (code === 0 ? ok() : fail(new Error(`ffmpeg exited ${code}\n${ffErr}`))));
});
const feed = (buf) => new Promise((ok) => { if (ff.stdin.write(buf)) ok(); else ff.stdin.once("drain", ok); });

let failed = false;
let frames = 0;
const started = Date.now();
try {
  for (const [n, cut] of cuts.entries()) {
    const page = await context.newPage();
    const problems = [];
    page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
    page.on("console", (m) => { if (m.type() === "error") problems.push(`console: ${m.text()}`); });
    await page.goto(`${base}?capture&fresh&mute&seed=${seed}&ff=${cut.t}${extra ? "&" + extra : ""}`, { waitUntil: "load" });
    await page.waitForFunction(() => window.__sf && window.__sf.ready, null, { timeout: 150000 });
    if (stage) await page.evaluate(stage);
    await page.evaluate(() => document.fonts.ready);
    const count = Math.round(cut.d * fps);
    for (let i = 0; i < count; i++) {
      await page.evaluate(([dt, who]) => {
        // CSS animations run on the wall clock; hold them and step them with the sim instead
        for (const a of document.getAnimations()) {
          try { if (a.playState === "running") a.pause(); a.currentTime = Number(a.currentTime ?? 0) + dt * 1000; } catch { /* finished */ }
        }
        if (who === "live") window.__sf.live(dt, 1 / dt);
        else window.__sf.frame(dt, who);
        return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))));
      }, [1 / fps, pilot]);
      await feed(await page.screenshot({ type: "jpeg", quality: 95 }));
      frames++;
      if (frames % fps === 0) {
        const per = (Date.now() - started) / frames;
        process.stdout.write(`\r  take ${n + 1}/${cuts.length}  ${(i / fps).toFixed(0)}/${cut.d}s  (${per.toFixed(0)} ms per frame)   `);
      }
    }
    for (const p of problems) { console.log(`\n  !! ${p}`); failed = true; }
    await page.close();
  }
} catch (e) {
  console.log(`\n!! ${e.message.split("\n")[0]}`);
  failed = true;
} finally {
  ff.stdin.end();
  await browser.close();
  await server.close();
}
try {
  await ffDone;
  console.log(`\n${mp4}  (${frames} frames, ${(frames / fps).toFixed(1)} s at ${fps} fps)`);
  if (flag("gif")) {
    // a small looping preview: half size, half rate, its own palette
    const gif = `${out}.gif`;
    const pal = `${out}.palette.png`;
    const vf = `fps=${Math.min(fps, 15)},scale=${Math.round(width / 2)}:-2:flags=lanczos`;
    await run("ffmpeg", ["-y", "-loglevel", "error", "-i", mp4, "-vf", `${vf},palettegen=stats_mode=diff`, pal]);
    await run("ffmpeg", ["-y", "-loglevel", "error", "-i", mp4, "-i", pal, "-lavfi", `${vf}[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=4`, gif]);
    rmSync(pal, { force: true });
    console.log(gif);
  }
} catch (e) {
  console.log(`!! ${e.message}`);
  failed = true;
}
process.exit(failed ? 1 : 0);
