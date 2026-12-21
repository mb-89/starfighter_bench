// Black-box smoke test in a headless browser: does the built game load, render, start and
// answer the keyboard without errors? Screenshots land in judging/results/<entry>/shots/.
//
// Headless Chromium renders WebGL in software (a few frames per second), so this shows
// whether it works and how it looks, never how it performs or feels. Frame rate is only
// meaningful when "gpu" in the result is not a software renderer.
import fs from "node:fs";
import path from "node:path";
import { serveDir, loadPlaywright } from "../lib/util.mjs";

async function frameRate(page, ms = 2000) {
  return page.evaluate((ms) => new Promise((r) => {
    let n = 0; const t0 = performance.now();
    const f = () => { n++; if (performance.now() - t0 < ms) requestAnimationFrame(f); else r(+(n / (ms / 1000)).toFixed(1)); };
    requestAnimationFrame(f);
  }), ms);
}

/** Mean absolute pixel difference of two screenshots, in percent (0 = identical). */
async function diffPercent(page, a, b) {
  return page.evaluate(async ([a, b]) => {
    const load = (src) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = src; });
    const [ia, ib] = await Promise.all([load(a), load(b)]);
    const w = 160, h = 90, c = new OffscreenCanvas(w, h), g = c.getContext("2d");
    g.drawImage(ia, 0, 0, w, h); const da = g.getImageData(0, 0, w, h).data;
    g.drawImage(ib, 0, 0, w, h); const db = g.getImageData(0, 0, w, h).data;
    let s = 0; for (let i = 0; i < da.length; i += 4) s += Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]);
    return +((s / (w * h * 3 * 255)) * 100).toFixed(2);
  }, [a, b]);
}

export default {
  id: "browser",
  version: 1,
  describe: "headless load of the build: console errors, WebGL renderer, screenshots, start and steer response",
  async run(ctx) {
    const pw = loadPlaywright();
    if (!pw) return { status: "skip", data: { reason: "Playwright is not installed (npm i -g playwright)" } };
    const built = await ctx.ensureBuilt();
    const dist = path.join(ctx.dir, ctx.cmd("dist") ?? "dist");
    if (built.code !== 0 || !fs.existsSync(path.join(dist, "index.html"))) return { status: "skip", data: { reason: "no build output" } };

    const cfg = ctx.config.browser;
    const probe = ctx.meta.probe ?? {};
    const shots = path.join(ctx.outDir, "shots");
    fs.rmSync(shots, { recursive: true, force: true });
    fs.mkdirSync(shots, { recursive: true });
    const server = await serveDir(dist);
    const browser = await pw.chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
    const data = { url: probe.path ?? "", errors: [], shots: [] };
    const snap = async (page, name) => {
      const file = path.join(shots, `${name}.jpg`);
      await page.screenshot({ path: file, type: "jpeg", quality: 70 });
      data.shots.push(path.relative(ctx.outDir, file));
      return `data:image/jpeg;base64,${fs.readFileSync(file).toString("base64")}`;
    };
    try {
      const page = await browser.newPage({ viewport: cfg.viewport });
      page.on("pageerror", (e) => data.errors.push(`pageerror: ${String(e).slice(0, 300)}`));
      page.on("console", (m) => { if (m.type() === "error") data.errors.push(`console: ${m.text().slice(0, 300)}`); });
      await page.goto(server.url + (probe.path ?? ""), { waitUntil: "load" });
      await page.waitForTimeout(cfg.titleWaitMs);
      data.gpu = await page.evaluate(() => {
        const gl = document.createElement("canvas").getContext("webgl2") ?? document.createElement("canvas").getContext("webgl");
        if (!gl) return "no webgl";
        const ext = gl.getExtension("WEBGL_debug_renderer_info");
        return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
      });
      data.canvas = await page.evaluate(() => document.querySelectorAll("canvas").length);
      const title = await snap(page, "1-title");

      // start: click into the page, then the start keys
      await page.mouse.click(cfg.viewport.width / 2, cfg.viewport.height / 2);
      for (const k of probe.startKeys ?? cfg.startKeys) { await page.keyboard.press(k); await page.waitForTimeout(300); }
      await page.waitForTimeout(cfg.playWaitMs);
      const idle = await snap(page, "2-started");
      data.startChangedPct = await diffPercent(page, title, idle);

      // steer and fire for a few seconds, compare with what doing nothing gave
      const hold = probe.holdKeys ?? ["KeyA", "Space"];
      for (const k of hold) await page.keyboard.down(k);
      await page.waitForTimeout(4000);
      const steer = await snap(page, "3-steer-fire");
      for (const k of hold) await page.keyboard.up(k);
      data.steerChangedPct = await diffPercent(page, idle, steer);
      data.fps = await frameRate(page);

      // optional self-playing mode (bot / attract / demo) for a mid-game picture
      if (probe.demoPath) {
        const demo = await browser.newPage({ viewport: cfg.viewport });
        demo.on("pageerror", (e) => data.errors.push(`demo pageerror: ${String(e).slice(0, 300)}`));
        await demo.goto(server.url + probe.demoPath, { waitUntil: "load" });
        await demo.waitForTimeout(cfg.titleWaitMs);
        for (const k of probe.demoStartKeys ?? []) { await demo.keyboard.press(k); await demo.waitForTimeout(300); }
        await demo.waitForTimeout(probe.demoWaitMs ?? 40000);
        await snap(demo, "4-demo");
      }
    } finally {
      await browser.close();
      await server.close();
    }
    data.software = /swiftshader|llvmpipe|software/i.test(data.gpu ?? "");
    return { status: data.errors.length ? "fail" : "ok", data };
  },
  summary: (d) => d.reason ? { "page errors": "skip" } : {
    "page errors": d.errors.length,
    "starts (Δ%)": d.startChangedPct,
    "steer (Δ%)": d.steerChangedPct,
  },
};
