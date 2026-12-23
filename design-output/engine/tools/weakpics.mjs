// weakpics.mjs — pictures of the weak points in the level: closed, open, dying. Run `npx vite build` first. node tools/weakpics.mjs [--out=out/weak]
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { join, extname, resolve } from "node:path";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const out = resolve((process.argv.find((a) => a.startsWith("--out=")) ?? "--out=out/weak").slice(6)), root = resolve("dist"); await mkdir(out, { recursive: true });
const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".woff2": "font/woff2" };
const srv = createServer(async (q, r) => { try { const p = join(root, new URL(q.url, "http://x").pathname), b = await readFile(p.endsWith("/") ? join(p, "index.html") : p); r.writeHead(200, { "content-type": T[extname(p)] ?? "text/html" }).end(b); } catch { r.writeHead(404).end(); } }); await new Promise((r) => srv.listen(0, r));
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] }), page = await b.newPage({ viewport: { width: 960, height: 540 } }), errors = new Set();
page.on("pageerror", (e) => errors.add(String(e))); page.on("console", (m) => { if (m.type() === "error" || /THREE|shader/i.test(m.text())) errors.add(m.text().slice(0, 900)); });
await page.goto(`http://localhost:${srv.address().port}/index.html?lowbake=1&mute&ui=0&w=960&h=540&p=res.auto:0`); await page.waitForFunction(() => window.__engine?.ready, null, { timeout: 60000 });
const drawn = (n) => page.evaluate((n) => new Promise((r) => { const e = window.__engine, a = e.draws, f = () => (e.draws > a + n ? r() : requestAnimationFrame(f)); f(); }), n);
// name, kind, from, how far ahead it should be, where the ship is put beside it (so that it stands in view)
const only = process.argv.find((a) => a.startsWith("--only="))?.slice(7);
for (const [name, k, from, lo, hi, dx, dy] of [["platform", 3, -2300, 60, 110, -4, 14], ["frigate", 4, 4450, 90, 170, 40, 4], ["gunship", 8, 3300, 40, 135, 4, 2], ["dive", 8, 25000, -260, -120, 0, 0]]) {
  if (only && only !== name) continue;
  const at = await page.evaluate(([k, from, lo, hi]) => { for (let t = 60; t < 5200; t += 60) { window.__engine.jump(from, t, 1); const m = window.__engine.world.m, e = m.e.find((q) => q.k === k && q.t > 300 && q.d - m.d > lo && q.d - m.d < hi); if (e) return t; } return -1; }, [k, from, lo, hi]);
  if (at < 0) { console.log(name, "not met"); continue; }
  for (const what of ["closed", "open", "off", "dying"]) {
    await page.evaluate(([k, t, from, what, dx, dy]) => {
      const E = window.__engine; E.jump(from, t, 1); const w = E.world, m = w.m, e = m.e.find((q) => q.k === k), s = w.ship; m.b = []; m.e = m.e.filter((q) => q === e || q.par === e.id); if (dx) { s.x = s.px = e.x + dx; s.y = s.py = e.y + dy; m.inv = 900; }
      if (what === "dying") { m.e = m.e.filter((q) => q.par !== e.id && q !== e); m.wr.push({ id: e.id, k, x: e.x, y: e.y, d: e.d, vx: 0, vy: 0, vd: e.vd, t: m.t - 45, way: k === 4 ? 1 : 2, ex: e.vx, ey: e.vy, yaw: e.yaw, ox: e.ox, free: 0 }); } else if (what !== "closed") for (const h of m.e.filter((q) => q.k === 20)) { h.hp = 0; h.n = 1; h.shot = m.t - (what === "off" ? 0 : 500); h.vx = e.vx + (h.x - e.x) * 1.5; h.vy = e.vy + 8; h.vd = e.vd - 10; const v = m.e.find((q) => q.k === 21 && q.mi === h.mi); v.s = 0; }
      E.run();
    }, [k, at, from, what, dx, dy]);
    await drawn(what === "off" ? 4 : 2); await page.screenshot({ path: `${out}/${name}-${what}.png` });
  }
  console.log(name, "at tick", at);
}
for (const e of errors) console.log("ERR", e); await b.close(); srv.close(); process.exit(errors.size ? 1 : 0);
