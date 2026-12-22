// air.mjs — pictures of the way down (systems/air), headless. Run `npx vite build` first.
//   node tools/air.mjs 0.1 0.35 0.6 0.6/2.2 0.95/0 --out=dir --size=1280x720 [--p=air.cover:0.3] [--tilt=0.2] [--level=17800] [--sheet=file.jpg:4]
// Each item is k[/which way you look: 3.14 back, 0 ahead][^tilt]. --level: with the level round it (the wreck behind you).
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { join, extname, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const args = process.argv.slice(2), opt = Object.fromEntries(args.filter((a) => a.startsWith("--")).map((a) => { const i = a.indexOf("="); return i < 0 ? [a.slice(2), ""] : [a.slice(2, i), a.slice(i + 1)]; })), items = args.filter((a) => !a.startsWith("--"));
const root = resolve("dist"), out = resolve(opt.out ?? "out"), [W, H] = (opt.size ?? "640x360").split("x").map(Number);
await mkdir(out, { recursive: true });
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".woff2": "font/woff2" };
const server = createServer(async (req, res) => { const p = join(root, decodeURIComponent(new URL(req.url, "http://x").pathname)); try { const b = await readFile(p.endsWith("/") ? join(p, "index.html") : p); res.writeHead(200, { "content-type": TYPES[extname(p)] ?? "application/octet-stream" }); res.end(b); } catch { res.writeHead(404); res.end(); } }).listen(0);
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const errors = new Set(); page.on("pageerror", (e) => errors.add(String(e))); page.on("console", (m) => { if (m.type() === "error" || /THREE|shader/i.test(m.text())) errors.add(m.text().slice(0, 1800)); });
// (one frame per picture: without a graphics card a frame takes seconds, and the page would go on drawing)
await page.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => raf(function t(n) { if (window.__hold) raf(t); else f(n); }); });
await page.goto(`http://localhost:${server.address().port}/index.html?${opt.full === undefined ? "lowbake=1&" : ""}mute&ui=0&scene=training&frame=300&w=${W}&h=${H}&p=res.auto:0,air.at:0.5${opt.p ? "," + opt.p : ""}`);
await page.waitForFunction(() => window.__engine?.ready && window.__engine.draws > 2, null, { timeout: 60000 }).catch(() => console.log("not ready"));
if (opt.level) await page.evaluate((d) => window.__engine.jump(d, +"${opt.ticks ?? 60}" || 60, 1), +opt.level);
const files = []; await page.evaluate(() => { window.__hold = true; });
for (const it of items) {
  const [, k, look, tilt] = /^([\d.]+)(?:\/([\d.]+))?(?:\^(-?[\d.]+))?$/.exec(it);
  await page.evaluate(([k, l, t]) => { const e = window.__engine; e.param("air.at", k); e.param("air.look", l); e.param("air.tilt", t); window.__hold = false; }, [+k, +(look ?? 3.14), +(tilt ?? opt.tilt ?? 0)]);
  const n = await page.evaluate(() => window.__engine.draws), t = Date.now();
  await page.waitForFunction((n) => { const ok = window.__engine.draws > n; if (ok) window.__hold = true; return ok; }, n, { timeout: 90000 });
  const f = join(out, `A${it.replace(/[^\w.]/g, "_")}.png`); await page.screenshot({ path: f }); files.push(f); console.log(it, Date.now() - t, "ms");
}
if (errors.size) console.log("page errors:\n" + [...errors].join("\n"));
await browser.close(); server.close();
if (opt.sheet) { const [f, n] = opt.sheet.split(":"); execFileSync("montage", [...files, "-tile", `${n ?? 4}x`, "-geometry", "+4+4", "-background", "#111", f]); console.log(f); }
