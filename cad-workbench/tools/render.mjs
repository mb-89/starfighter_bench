// render.mjs — open the built workbench headless and save views as PNG.
//
//   node tools/render.mjs [model] [views…] [--p=podX:10,guns:0] [--size=1400x860] [--ui=1] [--sel=pod.R]
//   node tools/render.mjs drafta 3d side top front
//
// Run `npm run build` first. Serves dist/, routes the CDN (three, replicad,
// OpenCascade's loader) to node_modules, and writes out/<model>-<view>.png.
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { join, extname, resolve } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const args = process.argv.slice(2);
const opt = Object.fromEntries(args.filter((a) => a.startsWith("--")).map((a) => a.slice(2).split("=")));
const pos = args.filter((a) => !a.startsWith("--"));
const file = pos[0] ?? "drafta";
const views = pos.length > 1 ? pos.slice(1) : ["3d", "side", "top", "front"];
const [W, H] = (opt.size ?? "1400x860").split("x").map(Number);
const root = resolve("dist"), out = resolve(opt.out ?? "out");
await mkdir(out, { recursive: true });

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".wasm": "application/wasm" };
const server = createServer(async (req, res) => {
  let p = join(root, decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (p.endsWith("/")) p = join(p, "index.html");
  try {
    const body = await readFile(p);
    res.writeHead(200, { "content-type": TYPES[extname(p)] ?? "application/octet-stream" });
    res.end(body);
  } catch { res.writeHead(404); res.end(); }
}).listen(0);
const port = server.address().port;

const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const nm = (p) => resolve("node_modules", p);
await page.route("https://cdn.jsdelivr.net/npm/**", async (route) => {
  const u = new URL(route.request().url()).pathname.replace(/^\/npm\//, "");
  const m = /^(three|replicad|replicad-opencascadejs)@[^/]+\/(.*)$/.exec(u);
  if (!m) return route.abort();
  const local = m[1] === "three" && m[2] === "build/three.module.min.js" ? nm("three/build/three.module.min.js") : nm(`${m[1]}/${m[2]}`);
  try { route.fulfill({ contentType: extname(local) === ".wasm" ? "application/wasm" : "text/javascript", body: await readFile(local) }); }
  catch { route.abort(); }
});
const errors = [];
page.on("requestfailed", (r) => errors.push(`request failed: ${r.url()} ${r.failure()?.errorText}`));
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
const q = new URLSearchParams({ model: file, view: views[0].split("@")[0], ui: opt.ui ?? "1" });
if (opt.p) q.set("p", opt.p);
await page.goto(`http://localhost:${port}/?${q}`);
try {
  await page.waitForFunction(() => window.__wb?.ready, null, { timeout: +(opt.wait ?? 90000) });
} catch {
  console.log("the page did not get ready. Status:", await page.evaluate(() => document.querySelector("#status")?.textContent));
  console.log("page errors:\n  " + errors.join("\n  "));
  await page.screenshot({ path: resolve(out, "stuck.png") });
  process.exit(1);
}
if (opt.sel) await page.evaluate((s) => window.__wb.select(s), opt.sel);
const info = await page.evaluate(() => window.__wb.built);
console.log(`built in ${info.ms} ms; ${info.parts.length} parts; ${info.triangles} triangles; errors ${info.errors.length}`);
for (const e of info.errors) console.log("  ERROR", e.part, e.error);
for (const v0 of views) {
  // a view can carry a mode and a camera: 3d@warp, 3d@speed:rear
  const [v, extra] = v0.split("@");
  const [mode, cam] = (extra ?? "").split(":");
  await page.evaluate((v) => window.__wb.view(v), v);
  if (mode) await page.evaluate((m) => window.__wb.mode(m), mode);
  const CAMS = { rear: { pos: [26, 14, 52], target: [0, 0, 8] }, low: { pos: [-20, -6, 48], target: [0, 0, 10] }, front: { pos: [-38, 22, -44], target: [0, 0, 0] }, under: { pos: [-30, -16, -34], target: [0, -1, -3] }, wide: { pos: [-46, -14, -30], target: [0, -1, -9] }, q3: { pos: [-21, 11, -22], target: [0, -0.5, 0] }, chase: { pos: [9, 8, 32], target: [0, 0, 2] }, top: { pos: [0, 50, 3], target: [0, 0, 2] }, side: { pos: [-44, 2, 2], target: [0, 0, 2] }, back: { pos: [0, 3, 42], target: [0, 0, 0] } };
  if (cam) await page.evaluate((c) => window.__wb.camera(c), CAMS[cam]);
  await page.waitForTimeout(400);
  const path = resolve(out, `${file}-${v0.replace(/[@:]/g, "-")}${opt.tag ? "-" + opt.tag : ""}.png`);
  await page.screenshot({ path });
  console.log("wrote", path);
}
if (errors.length) console.log("page errors:\n  " + errors.join("\n  "));
await browser.close();
server.close();
