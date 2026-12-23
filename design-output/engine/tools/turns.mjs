// turns.mjs — pictures of the same turns in open air with every way to handle, side by side. Run `npx vite build` first: node tools/turns.mjs --out=dir
// Rows: handling. Columns: stick over for 0.3 s, 1.2 s; let go 0.4 s later; right and up 1 s; the stick back or up (fly.flip).
import { createServer } from "node:http"; import { readFileSync, mkdirSync } from "node:fs"; import { join, resolve } from "node:path"; import { createRequire } from "node:module"; const { chromium } = createRequire(import.meta.url)("playwright");
const out = resolve((process.argv[2] ?? "--out=out").slice(6)), root = resolve("dist"); mkdirSync(out, { recursive: true });
const T = { html: "text/html", js: "text/javascript", css: "text/css", json: "application/json", woff2: "font/woff2" }, srv = createServer((q, r) => { try { const f = q.url.split("?")[0], b = readFileSync(join(root, f)); r.setHeader("content-type", T[f.split(".").pop()] ?? "application/octet-stream"); r.end(b); } catch { r.statusCode = 404; r.end(); } }).listen(0);
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] }), p = await b.newPage({ viewport: { width: 640, height: 360 } }); p.on("pageerror", (e) => console.log("ERR", String(e)));
await p.goto(`http://localhost:${srv.address().port}/index.html?mute&lowbake=1&p=res.auto:0`); await p.waitForFunction(() => window.__engine?.ready, null, { timeout: 60000 });
const ACTS = [[[36, 1, 0]], [[144, 1, 0]], [[144, 1, 0], [48, 0, 0]], [[120, 0.8, -0.6]]]; let n = 0;
for (const h of ["sharp", "jet", "before"]) for (const [i, a] of ACTS.entries()) {
  const s = await p.evaluate(([h, a]) => { const e = window.__engine; e.set("handling", h); e.jump(-20000, 0); const w = e.world; w.ship.y = 120; w.m.gv = [0, 80]; e.hold(400, 0); Object.assign(w.ship, { y: 120, vy: 0 }); w.m.tilt = w.m.ptilt = 0; for (const [n, x, y] of a) e.hold(n, 0, Math.round(x * 127), Math.round(y * 127)); window.__n = e.draws; const m = e.world.m; return `roll ${(e.world.ship.roll * 57.3).toFixed(0)} nose ${(m.nose.yaw * 57.3).toFixed(0)} path ${(Math.atan2(m.gv[0], m.gv[1]) * 57.3).toFixed(0)} look ${(-m.look * 57.3).toFixed(0)} climb ${((Math.asin(e.world.ship.vy / e.world.speed)) * 57.3).toFixed(0)}`; }, [h, a]);
  await p.waitForFunction(() => window.__engine.draws > window.__n + 1, null, { timeout: 60000 }); await p.screenshot({ path: join(out, `${String(n++).padStart(2, "0")}-${h}-${i}.png`) }); console.log(h, i, s);
}
await b.close(); srv.close();
