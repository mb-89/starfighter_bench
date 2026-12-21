// look.mjs — pictures of the level, headless. Run `npx vite build` first.
//   node tools/look.mjs 900+60 6100+200 11440+300:2 --out=dir --size=1280x720 [--p=glow.amount:1] [--q=ship=b]
// Each item is distance+ticks[:boss phase]: stand there and let the pilot fly that many ticks.
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { join, extname, resolve } from "node:path";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const args = process.argv.slice(2), opt = Object.fromEntries(args.filter((a) => a.startsWith("--")).map((a) => { const i = a.indexOf("="); return i < 0 ? [a.slice(2), ""] : [a.slice(2, i), a.slice(i + 1)]; })), items = args.filter((a) => !a.startsWith("--"));
const root = resolve("dist"), out = resolve(opt.out ?? "out"), [W, H] = (opt.size ?? "1280x720").split("x").map(Number);
await mkdir(out, { recursive: true });
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".woff2": "font/woff2" };
const server = createServer(async (req, res) => { const p = join(root, decodeURIComponent(new URL(req.url, "http://x").pathname)); try { const b = await readFile(p.endsWith("/") ? join(p, "index.html") : p); res.writeHead(200, { "content-type": TYPES[extname(p)] ?? "application/octet-stream" }); res.end(b); } catch { res.writeHead(404); res.end(); } }).listen(0);
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const errors = new Set(); page.on("pageerror", (e) => errors.add(String(e))); page.on("console", (m) => { if (m.type() === "error" || /THREE|shader/i.test(m.text())) errors.add(m.text().slice(0, 1500)); });
await page.goto(`http://localhost:${server.address().port}/index.html?lowbake=1&ui=0&w=${W}&h=${H}&p=res.auto:0${opt.p ? "," + opt.p : ""}${opt.q ? "&" + opt.q : ""}`);
await page.waitForFunction(() => window.__engine?.ready, null, { timeout: 60000 }).catch(() => console.log("not ready"));
for (const it of items) {
  const [, d, t, ph] = /^(-?\d+)(?:\+(\d+))?(?::(\d))?$/.exec(it);
  await page.evaluate(([d, t, ph]) => window.__engine.jump(d, t, ph), [+d, +(t ?? 0), +(ph ?? 1)]);
  if (opt.eval) await page.evaluate(opt.eval);
  const n = await page.evaluate(() => window.__engine.draws);
  await page.waitForFunction((n) => window.__engine.draws > n + 1, n, { timeout: 60000 });
  const s = await page.evaluate(() => { const m = window.__engine.world.m; return `d=${m.d.toFixed(0)} mode=${m.mode}/${m.boss.phase} e=${m.e.length} ${JSON.stringify(window.__engine.info)}`; });
  await page.screenshot({ path: join(out, `L${it.replace(/[^\w]/g, "_")}.png`) }); console.log(it, s);
}
if (errors.size) console.log("page errors:\n" + [...errors].join("\n"));
await browser.close(); server.close();
