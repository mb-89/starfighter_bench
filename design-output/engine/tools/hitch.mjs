// hitch.mjs — finds frames that freeze. node tools/hitch.mjs [seconds] (build first)
// Plays the level from near its start and lists the slowest frames with what they did: MB sent to the graphics
// card, shader programs linked, time spent waiting for them. The build machine draws in software, so compare
// with the median; uploads and new programs in the middle of play are the thing to get rid of.
import { createServer } from "node:http"; import { readFile } from "node:fs/promises"; import { join, extname, resolve } from "node:path"; import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright"); const root = resolve("dist");
const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".woff2": "font/woff2" };
const srv = createServer(async (q, r) => { try { const p = new URL(q.url, "http://x").pathname, b = await readFile(join(root, p === "/" ? "index.html" : p)); r.writeHead(200, { "content-type": T[extname(p)] ?? "text/html" }); r.end(b); } catch { r.writeHead(404); r.end(); } }).listen(0);
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] }), pg = await b.newPage({ viewport: { width: 320, height: 180 } }), c = await pg.context().newCDPSession(pg);
await pg.goto(`http://localhost:${srv.address().port}/?mute&lowbake=1`); await pg.waitForFunction(() => window.__engine?.ready); await pg.waitForTimeout(1500);
await pg.evaluate(() => {
  const P = WebGL2RenderingContext.prototype, g = (window.__g = { up: 0, upMs: 0, link: 0, info: 0, infoMs: 0, tex: 0 });
  const wrap = (n, f) => { const o = P[n]; P[n] = function (...x) { const t = performance.now(), r = o.apply(this, x); f(x, performance.now() - t); return r; }; };
  wrap("bufferData", (x, ms) => { g.up += x[1]?.byteLength ?? 0; g.upMs += ms; }); wrap("linkProgram", () => g.link++); wrap("getProgramInfoLog", (x, ms) => { g.info++; g.infoMs += ms; }); wrap("texImage2D", () => g.tex++);
  const e = window.__engine; e.jump(900, 1); e.run(); window.__log = []; let l = performance.now(), last = { ...g };
  const f = () => { const n = performance.now(), m = e.world.m; window.__log.push([Math.round(n - l), Math.round(m?.d ?? -1), +((g.up - last.up) / 1e6).toFixed(1), g.link - last.link, Math.round(g.infoMs - last.infoMs), e.info.calls]); last = { ...g }; l = n; requestAnimationFrame(f); }; f();
});
await pg.waitForTimeout(+(process.argv[2] ?? 45) * 1000);
const log = await pg.evaluate(() => window.__log), med = log.map((x) => x[0]).sort((a, b) => a - b)[log.length >> 1];
console.log("frames", log.length, "median ms", med, "distance", log.at(-1)[1]); console.log("slowest [ms, distance, MB uploaded, programs linked, ms waiting for shaders, draw calls]"); for (const x of [...log].sort((a, b) => b[0] - a[0]).slice(0, 10)) console.log("  " + x.join("\t"));
console.log("frames with uploads > 0.5 MB or new programs:"); for (const x of log.filter((x) => x[2] > 0.5 || x[3]).slice(0, 14)) console.log("  " + x.join("\t"));
await b.close(); srv.close();
