// level.mjs — a whole picture of the level with the old and with the simulated explosions, headless (no graphics card: only the comparison counts).
// npx vite build first; node tools/blast/level.mjs 6500+200 … ; the same frame drawn again and again, old and new in turns. --mobile: as on a phone
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright"), A = process.argv.slice(2), type = { html: "text/html", js: "text/javascript", css: "text/css", json: "application/json", woff2: "font/woff2" };
const srv = createServer((q, r) => { try { const f = q.url.split("?")[0]; r.setHeader("content-type", type[f.split(".").pop()] ?? ""); r.end(readFileSync("dist" + (f === "/" ? "/index.html" : f))); } catch { r.statusCode = 404; r.end(); } }).listen(0);
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] }), p = await b.newPage({ viewport: { width: 640, height: 360 } });
await p.goto(`http://localhost:${srv.address().port}/index.html?lowbake=1&mute&ui=0&w=640&h=360&p=res.auto:0${A.includes("--mobile") ? "&touch" : ""}`); await p.waitForFunction(() => window.__engine?.ready && window.__engine.blasts, null, { timeout: 90000 });
for (const a of A.filter((x) => !x.startsWith("--"))) { const [, d, t, ph] = /^(-?\d+)\+(\d+)(?::(\d))?$/.exec(a);
  const r = await p.evaluate(async ([d, t, ph]) => { const e = window.__engine; e.jump(d, t, ph); const wait = (n) => new Promise((r) => { const a = e.draws, f = () => (e.draws >= a + n ? r() : requestAnimationFrame(f)); f(); }), sum = { old: 0, new: 0 }; for (let k = 0; k < 2; k++) for (const v of ["old", "new"]) { e.set("blast", v); await wait(2); const t0 = performance.now(), a = e.draws; await wait(4); sum[v] += (performance.now() - t0) / (e.draws - a) / 2; } return { ...sum, n: e.blasts.going }; }, [+d, +t, +(ph ?? 1)]);
  console.log(`${a}: ${r.n} explosions, whole picture: old ${r.old.toFixed(0)} ms, simulated ${r.new.toFixed(0)} ms`); }
await b.close(); srv.close();
