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
const q = new URLSearchParams({ model: file, view: views[0], ui: opt.ui ?? "1" });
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
await page.evaluate(() => window.__wb.view("top"));
await page.waitForTimeout(500);
// find the right pod on screen: sample points until a hover names it
const box = await page.locator("#view canvas").boundingBox();
let at = null;
for (let x = box.x + box.width * 0.55; x < box.x + box.width * 0.75 && !at; x += 6) {
  await page.mouse.move(x, box.y + box.height * 0.55);
  const t = await page.evaluate(() => !document.querySelector("#tip").hidden && document.querySelector("#tip").textContent);
  if (t && t.includes("Engine pod (right)")) at = [x, box.y + box.height * 0.55];
}
console.log("pod at", at);
const before = (await page.evaluate(() => window.__wb.values)).podX;
await page.mouse.down();
for (let k = 1; k <= 10; k++) await page.mouse.move(at[0] + k * 6, at[1]);
await page.mouse.up();
await page.waitForFunction(() => !document.querySelector("#busy") || document.querySelector("#busy").hidden);
await page.waitForTimeout(3000);
const after = (await page.evaluate(() => window.__wb.values)).podX;
console.log("podX", before, "->", after, "| status:", await page.evaluate(() => document.querySelector("#status").textContent));
await page.screenshot({ path: resolve(out, "drag-top.png") });
// a sketch handle: the hull plan's tail point (bodyW at index 4)
const handles = await page.locator("circle.sk-h").all();
console.log("handles in top view:", handles.length);
const h = page.locator('circle.sk-h[data-sk="hull.plan"][data-h="2"]');
const hb = await h.boundingBox();
const bw0 = (await page.evaluate(() => window.__wb.values)).bodyW;
await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
await page.mouse.down();
for (let k = 1; k <= 8; k++) await page.mouse.move(hb.x + hb.width / 2 + k * 5, hb.y + hb.height / 2);
await page.mouse.up();
await page.waitForTimeout(3000);
console.log("bodyW", bw0, "->", (await page.evaluate(() => window.__wb.values)).bodyW);
console.log("log:", await page.evaluate(() => document.querySelector("#log").textContent));
if (errors.length) console.log("page errors:\n  " + errors.join("\n  "));
await browser.close();
server.close();
