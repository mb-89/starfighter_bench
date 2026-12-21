// perf.mjs — what the parts of a frame cost, headless: node tools/perf.mjs [distance+ticks]
// Software rendering is some hundred times slower than a graphics card, so only the RATIOS say
// anything: the planet against the frame, one planet against the other. Also times the simulation.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname, resolve } from "node:path";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const root = resolve("dist"), T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".woff2": "font/woff2" }, at = process.argv[2] ?? "3500+200";
const s = createServer(async (q, r) => { try { const p = join(root, new URL(q.url, "http://x").pathname), b = await readFile(p); r.writeHead(200, { "content-type": T[extname(p)] ?? "application/octet-stream" }); r.end(b); } catch { r.writeHead(404); r.end(); } }).listen(0);
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] }), p = await b.newPage({ viewport: { width: 960, height: 540 } });
await p.goto(`http://localhost:${s.address().port}/index.html?lowbake=1&mute&ui=0&w=960&h=540&p=res.auto:0`); await p.waitForFunction(() => window.__engine?.ready, null, { timeout: 60000 });
const [d, t] = at.split("+").map(Number);
for (const v of ["first", "crisp", "first", "crisp"]) {
  const ms = await p.evaluate(async ([v, d, t]) => { const e = window.__engine; e.set("planet", v); e.jump(d, t, 1); const wait = (n) => new Promise((r) => { const a = e.draws, f = () => (e.draws >= a + n ? r() : requestAnimationFrame(f)); f(); }); await wait(4); const t0 = performance.now(); await wait(12); return (performance.now() - t0) / 12; }, [v, d, t]);
  console.log(`planet ${v}: ${ms.toFixed(0)} ms per whole frame`);
}
await b.close(); s.close();
