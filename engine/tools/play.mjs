// play.mjs — the built page played in a headless browser. node tools/play.mjs [--q=demo&seed=2] [--for=40] [--every=8] [--out=dir] [--size=960x540] [--probe]
// --probe: no pilot; the benchmark's own keys (Enter, then hold A and Space).
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { join, extname, resolve } from "node:path";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const opt = Object.fromEntries(process.argv.slice(2).map((a) => { const i = a.indexOf("="); return i < 0 ? [a.slice(2), "1"] : [a.slice(2, i), a.slice(i + 1)]; }));
const root = resolve("dist"), out = resolve(opt.out ?? "out"), [W, H] = (opt.size ?? "960x540").split("x").map(Number); await mkdir(out, { recursive: true });
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".woff2": "font/woff2" };
const server = createServer(async (q, r) => { const p = join(root, decodeURIComponent(new URL(q.url, "http://x").pathname)); try { const b = await readFile(p.endsWith("/") ? join(p, "index.html") : p); r.writeHead(200, { "content-type": TYPES[extname(p)] ?? "application/octet-stream" }); r.end(b); } catch { r.writeHead(404); r.end(); } }).listen(0);
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
const page = await browser.newPage({ viewport: { width: W, height: H } }), errors = new Set(), away = new Set(); let bad404 = 0;
page.on("pageerror", (e) => errors.add(String(e))); page.on("console", (m) => { if (m.type() === "error" || /THREE|shader/i.test(m.text())) errors.add(m.text().slice(0, 600)); });
page.on("request", (r) => { const u = new URL(r.url()); if (!["localhost", ""].includes(u.hostname)) away.add(u.origin); }); page.on("response", (r) => { if (r.status() >= 400) { bad404++; errors.add(r.url() + " " + r.status()); } });
const t0 = Date.now(); await page.goto(`http://localhost:${server.address().port}/index.html?${opt.q ?? (opt.probe ? "" : "demo&lowbake=1")}`);
await page.waitForFunction(() => window.__engine?.ready, null, { timeout: 60000 }).catch(() => console.log("not ready")); console.log(`ready after ${((Date.now() - t0) / 1000).toFixed(1)} s`);
await page.screenshot({ path: join(out, "title.png") });
if (opt.wait) await page.waitForTimeout(+opt.wait * 1000);
await page.keyboard.press("Enter"); if (opt.probe) { await page.keyboard.down("KeyA"); await page.keyboard.down("Space"); }
await page.evaluate(() => { const a = window.__engine.audio; const go = () => { if (!a.tap) return setTimeout(go, 100); const n = a.ctx.createAnalyser(); n.fftSize = 32768; a.tap.connect(n); const b = new Float32Array(n.fftSize); window.__lv = []; setInterval(() => { n.getFloatTimeDomainData(b); let p = 0, s = 0; for (const v of b) { p = Math.max(p, Math.abs(v)); s += v * v; } window.__lv.push([p, Math.sqrt(s / b.length)]); }, 740); }; go(); });
const secs = +(opt.for ?? 40), every = +(opt.every ?? 8);
for (let t = every; t <= secs; t += every) { await page.waitForTimeout(every * 1000); const s = await page.evaluate(() => ({ ...window.__bench.state(), i: window.__engine.info, r: window.__engine.audio.ready, n: window.__engine.draws })); await page.screenshot({ path: join(out, `t${String(t).padStart(3, "0")}.png`) }); console.log(t + "s", JSON.stringify(s)); }
const lv = await page.evaluate(() => window.__lv ?? []); if (lv.length) console.log(`sound: before the limiter peak ${Math.max(...lv.map((l) => l[0])).toFixed(2)}, loudness ${lv.map((l) => (20 * Math.log10(l[1] + 1e-6)).toFixed(0)).join(" ")} dB`);
console.log(`other hosts: ${[...away].join(" ") || "none"}`); if (errors.size) console.log("page errors:\n" + [...errors].join("\n"));
await browser.close(); server.close();
