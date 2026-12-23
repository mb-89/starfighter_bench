// breakup.mjs — checks the break-up demo in a headless browser: node tools/breakup.mjs [--dist=.cache/breakup] [--pics=out/breakup] [--part=pics|same|cost]
//   same: the same moment drawn twice, once after jumping about in time, is the same picture to the pixel
//   cost: milliseconds a picture (software drawing here: only the ratios mean something)
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join } from "node:path";
const { chromium } = createRequire(import.meta.url)("playwright");
const opt = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, dist = opt("dist", ".cache/breakup"), pics = opt("pics", "out/breakup"), part = opt("part", "all"), only = opt("only", "");
await mkdir(pics, { recursive: true });
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json" };
const srv = createServer(async (q, r) => { try { const p = new URL(q.url, "http://x").pathname; const f = join(dist, p === "/" ? "index.html" : p); const b = await readFile(f); r.writeHead(200, { "content-type": types[extname(f)] ?? "application/octet-stream" }).end(b); } catch { r.writeHead(404).end(); } }); await new Promise((r) => srv.listen(0, r));
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] }), bad = [];
const [w, h] = opt("size", "960x760").split("x").map(Number), page = await b.newPage({ viewport: { width: w, height: h } });
page.on("pageerror", (e) => bad.push(String(e))); page.on("console", (m) => { if (m.type() === "error" && !/favicon|404/.test(m.text())) bad.push(m.text().slice(0, 900)); });
await page.goto(`http://localhost:${srv.address().port}/`); await page.waitForFunction(() => window.demo?.ready, null, { timeout: 60000 }); await page.evaluate(() => { demo.st.run = false; demo.hold(true); });
const shot = async (n, o) => { await page.evaluate((o) => demo.set(o), o); await page.screenshot({ path: `${pics}/${n}.png` }); console.log(`${pics}/${n}.png`); };
if (part === "all" || part === "pics") for (const [way, ts] of Object.entries({ wing: [0.8, 0.95, 1.6, 2.6, 4.2], middle: [1.1, 1.9, 3.4], burst: [1.0, 1.7, 3.6, 5.2] })) for (const t of ts) if (!only || only === way) await shot(`${way}-${t}`, { way, t, many: 1, cut: "seams", seed: 1, far: way === "burst" ? 1.2 : 1 });
if (!only && (part === "all" || part === "pics")) { await shot("many", { way: "mix", t: 2.3, many: 20, far: 1 }); await shot("cells", { way: "burst", t: 1.7, many: 1, cut: "pattern", far: 1.2 }); }
if (part === "ships") for (const id of (opt("ships", "swarmer,gunship,frigate,platform,turret,draftc,heron,bulwark2").split(","))) { await page.evaluate((id) => demo.choose(id), id); for (const [way, ts] of Object.entries({ wing: [0.8, 1.5, 3], middle: [1.4, 3.2], burst: [1.3] })) for (const t of ts) await shot(`${id}-${way}-${t}`, { way, t, many: 1, seed: 3 }); }
if (part === "all" || part === "same") {
  const same = await page.evaluate(async () => { const c = document.getElementById("view"), g = c.getContext("webgl2"), grab = () => { demo.draw(); const a = new Uint8Array(c.width * c.height * 4); g.readPixels(0, 0, c.width, c.height, g.RGBA, g.UNSIGNED_BYTE, a); return a; }; let off = 0; for (const way of ["wing", "middle", "burst"]) { demo.set({ way, t: 2.2, many: 1, cut: "seams", seed: 4 }); const a = grab(); for (const t of [5, 0.2, 3.3]) demo.set({ t }); demo.set({ t: 2.2 }); const q = grab(); for (let i = 0; i < a.length; i++) if (a[i] !== q[i]) off++; } return off; });
  const swap = await page.evaluate(() => { const c = document.getElementById("view"), g = c.getContext("webgl2"), out = {}; const grab = (keep) => { demo.set({ way: "wing", many: 1, cut: "seams", seed: 4, keep, t: 0.9 }); const a = new Uint8Array(c.width * c.height * 4); demo.draw(); g.readPixels(0, 0, c.width, c.height, g.RGBA, g.UNSIGNED_BYTE, a); return a; }; const a = grab(true), b = grab(false); let ship = 0, off = 0; for (let i = 0; i < a.length; i += 4) { if (a[i] + a[i + 1] + a[i + 2] > 60) ship++; if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 24) off++; } demo.set({ keep: false }); return { ship, off }; });
  console.log(`whole ship → pieces, at the moment it breaks (flash and heat included): ${swap.off} of ${swap.ship} pixels change visibly`);
  console.log(`the same moment twice: ${same} values differ`); if (same) bad.push("not the same picture");
}
if (part === "all" || part === "cost") console.table(await page.evaluate(() => demo.measure(10)));
for (const e of bad) console.log("ERR", e); console.log(bad.length ? "FAILED" : "ok"); await b.close(); srv.close(); process.exit(bad.length ? 1 : 0);
