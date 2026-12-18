#!/usr/bin/env node
// audio-check.mjs — the audio lane's ears. Nobody can listen to a headless run,
// so this renders the game's sound offline and holds it against what it is
// supposed to be.
//
//   node tools/audio-check.mjs                        # everything: the bench, then the live flight
//   node tools/audio-check.mjs --only ping,artyLaunch # just these jobs (names as in the table)
//   node tools/audio-check.mjs --group weapon,rule    # by group: bank shot weapon loop score rule reel sortie
//   node tools/audio-check.mjs --list                 # what there is to run
//   node tools/audio-check.mjs --no-wav --no-live --out shots/audio/check --seed 7
//   node tools/audio-check.mjs --live                 # the live flight alone
//
// THE BENCH (src/audio/bench/) runs in headless Chromium, like tools/shot.mjs:
// it builds the game's own audio session on an OfflineAudioContext and plays it
// staged worlds — every one-shot alone, each weapon, each loop, the score in
// every mood, the rules the rig promises to keep, and one whole sortie. For
// every take it prints duration, peak, RMS, loudness to the ear (A-weighted),
// spectral centre and clipped samples, and writes a WAV and a picture (waveform
// over spectrogram) into shots/audio/.
// LOOK AT THE PICTURES: the thud is weight at the bottom, the ping one bright
// line that goes on and on, the gatling a row of evenly spaced cracks.
//
// THE LIVE FLIGHT is the real game in a real AudioContext: a key press unlocks
// the sound, the autopilot flies for twenty seconds, then the rig is muted,
// paused and hot-reloaded twice with the sound running.
//
// It FAILS (exit 1) on: a take that is silent, or one that must be silent and is
// not; a clipped or non-finite sample; a rule that does not hold; any error.
//
// Needs Playwright with a Chromium build (not a dependency of the game itself).
import { createRequire } from "node:module";
import { cpSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const require = createRequire(import.meta.url);
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const flag = (name) => process.argv.includes(`--${name}`);
function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}
const only = arg("only", "").split(",").filter(Boolean);
const groups = arg("group", "").split(",").filter(Boolean);
const out = resolve(root, arg("out", "shots/audio/check"));
const seed = Number(arg("seed", "7"));
const selected = only.length > 0 || groups.length > 0;
const runBench = !flag("live") || selected;
const runLive = flag("live") || (!selected && !flag("no-live") && !flag("list"));

const SILENT_BELOW = 0.001; // a take that should sound and peaks under −60 dB is silent
const SILENT_ABOVE = 0.0001; // a take that should be silent and peaks over −80 dB is not
const FLIGHT_SECONDS = 20;

let chromium;
try {
  ({ chromium } = require("playwright"));
} catch {
  console.error("Playwright is not installed. Run: npm i -D playwright && npx playwright install chromium");
  process.exit(2);
}

const lines = [];
const say = (text = "") => {
  console.log(text);
  lines.push(text);
};
const failures = [];
const fail = (where, what) => failures.push(`${where}: ${what}`);
const dB = (x) => (x > 1e-9 ? (20 * Math.log10(x)).toFixed(1) : "-inf");
const pad = (text, width) => String(text).padStart(width);

const browser = await chromium.launch({ args: ["--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"] });

/** Collect what goes wrong on a page. */
function watch(page, where) {
  page.on("pageerror", (e) => fail(where, `page error: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error") fail(where, `console: ${m.text()}`); });
}

// ── the bench ───────────────────────────────────────────────────────────────
async function bench() {
  const server = await createServer({
    root,
    logLevel: "error",
    server: { port: 5300 + Math.floor(Math.random() * 400), strictPort: false, open: false, host: "127.0.0.1", hmr: false },
    // no dependency pre-bundling: nothing to wait for, and parallel runs never fight over a cache
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  await server.listen();
  const base = server.resolvedUrls.local[0];
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  watch(page, "bench");
  try {
    // an empty page on the dev server's origin: the bench needs the game's modules, not the game
    await page.route(`${base}__bench`, (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html><meta charset=utf-8><title>audio bench</title>" }));
    await page.goto(`${base}__bench`);
    const jobs = await page.evaluate(async (sortieSeed) => {
      const [loop, made, scope, print] = await Promise.all([
        import("/src/loop.ts"), import("/src/audio/bench/bench.ts"), import("/src/audio/bench/scope.ts"), import("/src/audio/bench/print.ts"),
      ]);
      const { jobs } = await made.createBench({ tuning: loop.TUNING, hz: loop.SIM_HZ, ...loop.dev }, sortieSeed);
      window.__bench = { jobs, scope, print, cells: {} };
      return jobs.map((job) => ({ name: job.name, group: job.group }));
    }, seed);

    if (flag("list")) {
      for (const group of [...new Set(jobs.map((j) => j.group))]) say(`${group}: ${jobs.filter((j) => j.group === group).map((j) => j.name).join(" ")}`);
      return;
    }
    const chosen = jobs.filter((j) => !selected || only.includes(j.name) || groups.includes(j.group));
    for (const name of only) if (!jobs.some((j) => j.name === name)) fail("bench", `no job called "${name}" (try --list)`);
    mkdirSync(out, { recursive: true });

    say(`  ${"take".padEnd(26)}${pad("seconds", 8)}${pad("peak dB", 9)}${pad("rms dB", 8)}${pad("ear dB", 8)}${pad("centre Hz", 11)}${pad("<250 Hz", 9)}${pad("clipped", 9)}`);
    const notes = [];
    const report = [];
    let group = "";
    for (const job of chosen) {
      if (job.group !== group) say(`  ── ${(group = job.group)} ──`);
      const result = await page.evaluate(async ({ name, wantWav }) => {
        const B = window.__bench;
        const began = performance.now();
        let done;
        try {
          done = await B.jobs.find((j) => j.name === name).run();
        } catch (err) {
          return { error: String((err && err.stack) || err) };
        }
        const takes = done.takes.map((take) => {
          const reading = B.scope.measure(take);
          (B.cells[take.group] ??= []).push(B.print.picture(take, reading, 600, 300, true));
          return {
            name: take.name, about: take.about, silent: take.silent, reading, verdicts: take.verdicts, heard: take.heard, marks: take.marks,
            png: B.print.png(B.print.picture(take, reading)), wav: wantWav ? B.print.wav(take) : null,
          };
        });
        return { takes, notes: done.notes, verdicts: done.verdicts, ms: performance.now() - began };
      }, { name: job.name, wantWav: !flag("no-wav") });

      if (result.error) {
        say(`  ${job.name.padEnd(26)} FAILED TO RUN`);
        fail(job.name, result.error.split("\n").slice(0, 3).join(" | "));
        continue;
      }
      const judge = (where, verdicts) => {
        for (const v of verdicts) {
          say(`      ${v.ok ? " ok " : "FAIL"}  ${v.rule} — ${v.detail}`);
          if (!v.ok) fail(where, `${v.rule} — ${v.detail}`);
        }
      };
      if (result.takes.length === 0) say(`  ${job.name}`);
      for (const take of result.takes) {
        const r = take.reading;
        writeFileSync(join(out, `${take.name}.png`), Buffer.from(take.png, "base64"));
        if (take.wav) writeFileSync(join(out, `${take.name}.wav`), Buffer.from(take.wav, "base64"));
        say(`  ${take.name.padEnd(26)}${pad(r.seconds.toFixed(2), 8)}${pad(dB(r.peak), 9)}${pad(dB(r.rms), 8)}${pad(dB(r.loud), 8)}${pad(r.centroid.toFixed(0), 11)}${pad((r.low * 100).toFixed(0) + " %", 9)}${pad(r.clipped, 9)}${take.silent ? "   (silence, on purpose)" : ""}`);
        if (r.broken > 0) fail(take.name, `${r.broken} samples are not numbers`);
        if (r.clipped > 0) fail(take.name, `${r.clipped} clipped samples (peak ${dB(r.peak)} dB)`);
        if (!take.silent && r.peak < SILENT_BELOW) fail(take.name, `silent (peak ${dB(r.peak)} dB)`);
        if (take.silent && r.peak > SILENT_ABOVE) fail(take.name, `should be silent, peaks at ${dB(r.peak)} dB`);
        judge(take.name, take.verdicts);
        report.push({ name: take.name, group: job.group, about: take.about, ...r, verdicts: take.verdicts, heard: take.heard, marks: take.marks });
      }
      judge(job.name, result.verdicts);
      notes.push(...result.notes);
    }

    const sheets = await page.evaluate(() => {
      const B = window.__bench;
      const made = [];
      for (const [name, cells] of Object.entries(B.cells)) {
        for (let i = 0; i < cells.length; i += 12) made.push({ name: `sheet-${name}-${1 + i / 12}`, png: B.print.png(B.print.sheet(cells.slice(i, i + 12), 3)) });
      }
      return made;
    });
    for (const sheet of sheets) writeFileSync(join(out, `${sheet.name}.png`), Buffer.from(sheet.png, "base64"));
    say();
    for (const note of notes) say(note);
    say(`\n${report.length} takes → ${out}  (a .png${flag("no-wav") ? "" : " and a .wav"} each; contact sheets: ${sheets.map((s) => s.name).join(", ")})`);
    writeFileSync(join(out, "report.json"), JSON.stringify(report, null, 1));
  } finally {
    await page.close();
    await server.close();
  }
}

// ── the live flight ─────────────────────────────────────────────────────────
async function flight() {
  // a scratch copy to hot-reload (the working tree is never touched)
  const work = join(root, "shots", "audio", `.live-${process.pid}`);
  rmSync(work, { recursive: true, force: true });
  mkdirSync(work, { recursive: true });
  for (const f of ["src", "index.html", "vite.config.ts", "tsconfig.json", "package.json"]) cpSync(join(root, f), join(work, f), { recursive: true });
  symlinkSync(join(root, "node_modules"), join(work, "node_modules"), "dir");
  const server = await createServer({
    root: work,
    configFile: join(work, "vite.config.ts"),
    logLevel: "error",
    server: {
      port: 5950 + Math.floor(Math.random() * 40), strictPort: false, open: false, host: "127.0.0.1",
      watch: { usePolling: true, interval: 60 },
      fs: { allow: [work, root] },
    },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  await server.listen();
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  watch(page, "live");
  const check = (name, ok, detail = "") => {
    say(`      ${ok ? " ok " : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
    if (!ok) fail("live", `${name}${detail ? " — " + detail : ""}`);
  };
  const audio = () => page.evaluate(() => ({
    ...(globalThis.__sfAudio ? globalThis.__sfAudio() : { state: "no rig" }),
    contexts: window.__contexts.map((c) => c.state),
    tick: window.__sf.world.tick, mode: window.__sf.world.mission.mode, phase: window.__sf.world.mission.phase,
    reloads: window.__sf.store.reloads, token: window.__pageToken ?? null, marker: window.__sf.world.__marker ?? null,
  }));
  const touch = (rel) => writeFileSync(join(work, rel), readFileSync(join(work, rel), "utf8") + `\n// touched by audio-check ${Date.now()}\n`);
  try {
    say("\n  ── live ── the real game, a real AudioContext");
    // every AudioContext the page ever makes, so a rebuilt rig can be seen closing the old one
    await page.addInitScript(() => {
      window.__contexts = [];
      const Real = window.AudioContext;
      window.AudioContext = class extends Real {
        constructor(options) {
          super(options);
          window.__contexts.push(this);
        }
      };
    });
    await page.goto(`${server.resolvedUrls.local[0]}?fresh&seed=${seed}`, { waitUntil: "load" });
    await page.waitForFunction(() => window.__sf && window.__sf.ready, null, { timeout: 120000 });
    await page.waitForFunction(() => globalThis.__sfAudio && globalThis.__sfAudio().rendered === globalThis.__sfAudio().sounds, null, { timeout: 30000 }).catch(() => {});
    let a = await audio();
    check("before any key: no AudioContext, and the bank already full", a.state === "locked" && a.contexts.length === 0 && a.rendered === a.sounds, `${a.rendered}/${a.sounds} sounds rendered in the ${a.renderer}`);

    await page.bringToFront();
    await page.keyboard.press("Space"); // the gesture that unlocks the sound, and starts the sortie
    await page.evaluate(() => {
      window.__sf.store.settings.autopilot = true;
      window.__pageToken = "same-page";
      window.__sf.world.__marker = 42;
    });
    const moods = new Set();
    let loudest = 0, heard = 0;
    for (let s = 0; s < FLIGHT_SECONDS; s++) {
      await page.waitForTimeout(1000);
      a = await audio();
      if (a.mood) moods.add(a.mood);
      if (a.peak > 0.003) heard++;
      loudest = Math.max(loudest, a.peak ?? 0);
    }
    check("a key press unlocks it: one context, running", a.state === "running" && a.contexts.join() === "running", `state ${a.state}, ${a.sampleRate} Hz`);
    check(`the autopilot flies ${FLIGHT_SECONDS} s of sortie with sound`, a.mode === "sortie" && a.time > FLIGHT_SECONDS - 3 && a.started > 60 && heard >= FLIGHT_SECONDS / 2, `audio clock ${a.time?.toFixed(1)} s, ${a.started} sounds started (${a.skipped} skipped), output seen on ${heard} of ${FLIGHT_SECONDS} looks, loudest ${dB(loudest)} dB`);
    check("the score is playing the mission", moods.has("contact") || moods.has("debris"), `moods: ${[...moods].join(", ")} (phase ${a.phase})`);
    check("nothing clips", loudest < 0.99, `loudest look ${dB(loudest)} dB`);

    await page.keyboard.press("KeyM");
    await page.waitForTimeout(1400);
    const asleep = await audio();
    await page.keyboard.press("KeyM");
    await page.waitForTimeout(900);
    const awake = await audio();
    check("mute puts the context to sleep; unmute wakes it", asleep.state === "suspended" && awake.state === "running" && awake.tick > asleep.tick, `${asleep.state} → ${awake.state}`);

    await page.keyboard.press("KeyP");
    await page.waitForTimeout(900);
    const held = await audio();
    await page.waitForTimeout(400);
    const still = await audio();
    await page.keyboard.press("KeyP");
    await page.waitForTimeout(700);
    const going = await audio();
    check("pause holds the sim (the context keeps running for the hush); resume carries on", still.tick === held.tick && still.state === "running" && going.tick > still.tick, `tick ${held.tick} held, then ${going.tick}`);

    // hot reload, sound running: a file inside the rig, then the rig itself
    for (const [n, file] of [[1, "src/audio/cues.ts"], [2, "src/audio.ts"]]) {
      const before = await audio();
      touch(file);
      await page.waitForFunction((want) => window.__sf.store.reloads >= want, before.reloads + 1, { timeout: 20000 });
      await page.waitForFunction(() => globalThis.__sfAudio && globalThis.__sfAudio().state === "running" && globalThis.__sfAudio().rendered === globalThis.__sfAudio().sounds, null, { timeout: 30000 }).catch(() => {});
      await page.waitForTimeout(2500);
      const after = await audio();
      const closed = after.contexts.slice(0, -1).every((state) => state === "closed");
      check(
        `hot reload of ${file}: the old rig is gone, the new one picks up mid-flight`,
        after.token === "same-page" && after.marker === 42 && after.tick > before.tick && after.contexts.length === n + 1 && closed && after.state === "running" && after.rendered === after.sounds && after.started > 0 && after.mood !== "hush",
        `contexts ${after.contexts.join(", ")}; bank ${after.rendered}/${after.sounds}; ${after.started} sounds since; score on "${after.mood}" (phase ${after.phase})`,
      );
    }
  } catch (err) {
    fail("live", String(err.message).split("\n")[0]);
  } finally {
    await page.close();
    await server.close();
    rmSync(work, { recursive: true, force: true });
  }
}

try {
  if (runBench) await bench();
  if (runLive) await flight();
} finally {
  await browser.close();
}

say();
if (failures.length) {
  say(`FAILED — ${failures.length} finding${failures.length === 1 ? "" : "s"}:`);
  for (const f of failures) say(`  - ${f}`);
} else if (!flag("list")) {
  say("PASSED — nothing silent, nothing clipped, every rule holds.");
}
if (!flag("list")) {
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "report.txt"), lines.join("\n") + "\n");
}
process.exit(failures.length ? 1 : 0);
