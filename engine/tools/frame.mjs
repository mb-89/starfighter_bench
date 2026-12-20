// frame.mjs — render frames of the engine headless, to PNG.
//
//   node tools/frame.mjs warpout 0 60 120 240 [--sky=seed] [--warp=cut] [--out=dir] [--size=1280x720]
//   node tools/frame.mjs title 0 training 300 warpin 100     (scene names switch the scene)
//   node tools/frame.mjs garage 34 front side top back [--p=a.pGuns:0]   (the garage's views)
//
// Builds nothing: run `npm run build` first. Serves dist/ on a local port,
// opens it in the pre-installed Chromium (software WebGL), jumps to each
// frame with window.__engine.goto and saves out/<scene>-<frame>.png.

import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { join, extname, resolve } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const args = process.argv.slice(2);
const opt = Object.fromEntries(args.filter((a) => a.startsWith("--")).map((a) => a.slice(2).split("=")));
const items = args.filter((a) => !a.startsWith("--"));
const SCENES = ["title", "warpout", "training", "warpin", "garage"];
const jobs = [];
let scene = "warpout";
for (const a of items) {
  if (SCENES.includes(a)) scene = a;
  else jobs.push([scene, scene === "garage" ? a : parseInt(a, 10)]);
}
if (!jobs.length) jobs.push([scene, 0]);

const root = resolve("dist");
const out = resolve(opt.out ?? "out");
const [W, H] = (opt.size ?? "1280x720").split("x").map(Number);
await mkdir(out, { recursive: true });

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png" };
const server = createServer(async (req, res) => {
  const p = join(root, decodeURIComponent(new URL(req.url, "http://x").pathname));
  try {
    const body = await readFile(p.endsWith("/") ? join(p, "index.html") : p);
    res.writeHead(200, { "content-type": TYPES[extname(p)] ?? "application/octet-stream" });
    res.end(body);
  } catch { res.writeHead(404); res.end(); }
}).listen(0);
const port = server.address().port;

const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
// the page loads three.js from jsdelivr; serve the same version from node_modules
await page.route("https://cdn.jsdelivr.net/npm/three@*/**", async (route) => {
  route.fulfill({ contentType: "text/javascript", body: await readFile(resolve("node_modules/three/build/three.module.min.js")) });
});
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
const q = new URLSearchParams({ ui: opt.ui ?? "0", w: String(W), h: String(H) });
if (jobs[0][0] === "garage") { q.set("tool", "garage"); q.set("view", String(jobs[0][1])); }
else { q.set("scene", jobs[0][0]); q.set("frame", String(jobs[0][1])); }
if (opt.sky) q.set("sky", opt.sky);
if (opt.warp) q.set("warp", opt.warp);
if (opt.p) q.set("p", opt.p);
if (opt.border) q.set("border", opt.border);
await page.goto(`http://localhost:${port}/index.html?${q}`);
await page.waitForFunction(() => window.__engine && (window.__engine.draws > 2 || window.__engine.garageDraws > 2), null, { timeout: 60000 }).catch(async (e) => { console.log(errors.join("\n")); throw e; });

for (const [s, f] of jobs) {
  if (s === "garage") {
    await page.evaluate((v) => window.__engine.garage(v), f);
    const d = await page.evaluate(() => window.__engine.garageDraws);
    await page.waitForFunction((d) => window.__engine.garageDraws > d + 2, d, { timeout: 60000 });
    const file = join(out, `garage-${f}${opt.tag ? "-" + opt.tag : ""}.png`);
    await page.screenshot({ path: file });
    console.log(file);
    continue;
  }
  await page.evaluate(([s, f]) => window.__engine.goto(s, f), [s, f]);
  const d = await page.evaluate(() => window.__engine.draws);
  await page.waitForFunction((d) => window.__engine.draws > d + 1, d, { timeout: 60000 });
  const v = await page.evaluate(() => ({ scene: window.__engine.view.scene, frame: window.__engine.view.frame, phase: window.__engine.view.phase }));
  const file = join(out, `${s}-${String(f).padStart(3, "0")}${opt.sky ? "-" + opt.sky : ""}${opt.warp ? "-" + opt.warp : ""}.png`);
  await page.screenshot({ path: file });
  console.log(`${file}  ${v.scene} ${v.frame} ${v.phase}`);
}
if (errors.length) console.log("page errors:\n" + errors.join("\n"));
await browser.close();
server.close();
