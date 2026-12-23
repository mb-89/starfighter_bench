// wrecks.mjs — pictures of wrecks in the level itself, headless. Run `npx vite build` first.
//   node tools/wrecks.mjs [--at=300,7000,2500] [--out=out/wrecks] [--each=1] [--after=20,70,150]
// The pilot flies on from each place until something of each kind has been killed in view; then pictures some ticks after.
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { join, extname, resolve } from "node:path";
import { execSync } from "node:child_process";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const opt = Object.fromEntries(process.argv.slice(2).map((a) => { const i = a.indexOf("="); return i < 0 ? [a.slice(2), "1"] : [a.slice(2, i), a.slice(i + 1)]; })), root = resolve("dist"), out = resolve(opt.out ?? "out/wrecks"); await mkdir(out, { recursive: true });
const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".woff2": "font/woff2" };
const srv = createServer(async (q, r) => { try { const p = join(root, new URL(q.url, "http://x").pathname), b = await readFile(p.endsWith("/") ? join(p, "index.html") : p); r.writeHead(200, { "content-type": T[extname(p)] ?? "text/html" }).end(b); } catch { r.writeHead(404).end(); } }); await new Promise((r) => srv.listen(0, r));
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] }), page = await b.newPage({ viewport: { width: 960, height: 540 } }), errors = new Set();
page.on("pageerror", (e) => errors.add(String(e))); page.on("console", (m) => { if (m.type() === "error" || /THREE|shader/i.test(m.text())) errors.add(m.text().slice(0, 900)); });
await page.goto(`http://localhost:${srv.address().port}/index.html?lowbake=1&mute&ui=0&w=960&h=540&p=res.auto:0`); await page.waitForFunction(() => window.__engine?.ready, null, { timeout: 60000 });
const drawn = () => page.evaluate(() => new Promise((r) => { const e = window.__engine, a = e.draws, f = () => (e.draws > a + 1 ? r() : requestAnimationFrame(f)); f(); }));
const names = { 0: "interceptor", 1: "swarmer", 8: "gunship", 4: "frigate" };
execSync("npx esbuild tools/wrecks-find.ts --bundle --platform=node --format=esm --outfile=.cache/wrecks-find.mjs --log-level=warning"); const found = JSON.parse(execSync(`node .cache/wrecks-find.mjs ${opt.at ?? "300,7000,2500"} ${opt.each ?? 1}`).toString()).filter((q) => !opt.only || names[q.k] === opt.only);
for (const [i, q] of found.entries()) { for (const more of (opt.after ?? "20,70,150").split(",")) { await page.evaluate(([d, t]) => { if (t >= 0) window.__engine.jump(d, t, 1); }, [q.at, q.force ? (more === (opt.after ?? "20,70,150").split(",")[0] ? q.t : -1) : q.t + +more]); if (q.force) { if (+more !== +(opt.after ?? "20,70,150").split(",")[0]) { await page.waitForTimeout(2500); await page.screenshot({ path: join(out, `${i}-${names[q.k]}-${more}.png`) }); console.log("  ", await page.evaluate(() => { const m = window.__engine.world.m, w = m.wr[m.wr.length - 1]; return w ? `frigate, ${((m.t - w.t) / 120).toFixed(1)} s after` : "gone"; })); continue; } await page.evaluate(([id, age, way]) => { const m = window.__engine.world.m, e = m.e.find((x) => x.id === id); m.e = m.e.filter((x) => x !== e && x.par !== id); m.wr.push({ id, k: e.k, x: e.x, y: e.y, d: e.d, vx: 0, vy: 0, vd: (e.d - e.pd) * 120, t: m.t - age, way, ex: e.vx, ey: e.vy, yaw: e.yaw, ox: e.ox, free: 0 }); window.__engine.run(); }, [q.force, 0, q.way]); } await drawn(); await page.screenshot({ path: join(out, `${i}-${names[q.k]}-${more}.png`) }); } console.log(`${i} ${names[q.k]}: from ${q.at}, tick ${q.t}, way ${q.way}, ${q.z} m ahead${q.force ? ", broken by this tool" : ""}`); }
for (const e of errors) console.log("ERR", e); await b.close(); srv.close(); process.exit(errors.size ? 1 : 0);
