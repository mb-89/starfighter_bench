// phone.mjs — the built page on an emulated phone, played with fingers. node tools/phone.mjs [--size=844x390] [--dist=dir] [--out=dir]
// Checks: a tap on a row of the title starts it and one elsewhere does not, the stick steers, buttons press (also two at once), the triangle takes taps and drags,
// roll, pause and resume, and the same upright (the page lies on its side). Pictures go to --out.
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { join, extname, resolve } from "node:path";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const opt = Object.fromEntries(process.argv.slice(2).map((a) => a.slice(2).split("=")));
const root = resolve(opt.dist ?? "dist"), out = resolve(opt.out ?? "out"), [W, H] = (opt.size ?? "844x390").split("x").map(Number); await mkdir(out, { recursive: true });
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".woff2": "font/woff2" };
const server = createServer(async (q, r) => { const p = join(root, decodeURIComponent(new URL(q.url, "http://x").pathname)); try { const b = await readFile(p.endsWith("/") ? join(p, "index.html") : p); r.writeHead(200, { "content-type": TYPES[extname(p)] ?? "application/octet-stream" }); r.end(b); } catch { r.writeHead(404); r.end(); } }).listen(0);
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }), page = await ctx.newPage(), errors = new Set();
page.on("pageerror", (e) => errors.add(String(e))); page.on("console", (m) => { if (!/KHR_parallel/.test(m.text()) && (m.type() === "error" || /THREE|shader/i.test(m.text()))) errors.add(m.text().slice(0, 600)); });
await page.goto(`http://localhost:${server.address().port}/index.html?mute&lowbake=1`);
await page.waitForFunction(() => window.__engine?.ready, null, { timeout: 60000 });
const up = H > W, gw = up ? H : W, gh = up ? W : H;
// pointer events as a touch screen sends them, each finger on its own (x, y in the game's own coordinates; turned here when upright)
const finger = (type, id, x, y) => page.evaluate(([type, id, x, y]) => { const t = document.elementFromPoint(x, y) ?? document.body; t.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: "touch", clientX: x, clientY: y, bubbles: true, cancelable: true })); }, [type, id, ...(up ? [W - y, x] : [x, y])]);
const last = new Map(), down = (id, x, y) => { last.set(id, [x, y]); return finger("pointerdown", id, x, y); }, move = (id, x, y) => { last.set(id, [x, y]); return finger("pointermove", id, x, y); }, lift = (id) => finger("pointerup", id, ...last.get(id));
const S = () => page.evaluate(() => { const w = window.__engine.world, m = w.m; return { scene: w.scene, tick: w.tick, x: w.ship.x, y: w.ship.y, roll: w.ship.rolling, lean: Math.abs(w.ship.roll), pw: m?.pw, pb: m?.pb, shots: m?.shots, menu: !document.getElementById("menu").hidden, boost: m?.boost, pol: m?.pol }; });
const pad = (id) => page.evaluate((id) => { const s = getComputedStyle(document.querySelector(`#touch .${id}`)), g = document.getElementById("touch"); return [g.clientWidth - parseFloat(s.right) - parseFloat(s.width) / 2, g.clientHeight - parseFloat(s.bottom) - parseFloat(s.height) / 2]; }, id);
const until = async (f, what, ms = 30000) => { const t = Date.now(); for (;;) { const s = await S(); if (f(s)) return ok(true, what), s; if (Date.now() - t > ms) { ok(false, what + " " + JSON.stringify(s)); return s; } await page.waitForTimeout(60); } };
let bad = 0; const ok = (c, what) => { console.log(c ? "ok  " : "FAIL", what); if (!c) bad++; };
const shot = (n) => page.screenshot({ path: join(out, n + ".png") });

const title = () => page.evaluate(() => ({ row: document.querySelector("#title .on b").textContent, key: document.querySelector("#title .on .key").textContent, up: document.getElementById("title").classList.contains("up"), size: [...document.querySelectorAll("#title .row")].map((r) => Math.min(r.offsetHeight, r.offsetWidth)) }));
await page.waitForSelector("#title.up"); await shot("title"); let t = await title(); ok(t.row === "Sortie" && !t.key && t.size.every((v) => v >= 44), "the title: Sortie is chosen, no button beside it, rows high enough for a thumb");
await page.touchscreen.tap(W * 0.6, H * 0.2); await page.waitForTimeout(1500); ok((await S()).scene === "title", "a tap elsewhere does nothing");
await page.locator("#title b", { hasText: "Training" }).tap({ force: true }); await until((s) => s.scene === "warpout", "one tap on Training starts it", 60000); ok((await title()).row === "Training", "as Training");
await page.evaluate(() => { window.__engine.goto("title", 200); window.__engine.run(); }); await page.waitForSelector("#title.up"); await page.locator("#title b", { hasText: "Sortie" }).tap({ force: true }); await until((s) => s.scene === "warpout", "one tap on Sortie starts it"); ok((await title()).row === "Sortie", "as the sortie");
await page.evaluate(() => { window.__engine.jump(1200, 60); window.__engine.run(); }); // straight into the level
await page.waitForFunction(() => !document.getElementById("touch").hidden, null, { timeout: 20000 });
let s = await S(); await down(1, gw * 0.2, gh * 0.7); await move(1, gw * 0.2 + 50, gh * 0.7 - 30);
await until((q) => q.x > s.x + 4 && q.y > s.y + 1, "the stick steers right and up");
const f = await pad("fire"), b = await pad("boost"), sh = await pad("shield");
await down(2, ...f); await until((q) => q.pb & 16, "fire");
await shot("fire");
await move(2, (f[0] + b[0]) / 2, (f[1] + b[1]) / 2 + 2); await until((q) => (q.pb & 16) && (q.pb & 1024), "between fire and boost: both"); await lift(2);
s = await S(); await down(2, ...sh); await page.waitForTimeout(90); await lift(2); await until((q) => q.pol !== s.pol, "shield tap turns its colour");
const r = await pad("roll"); await down(3, ...r); await until((q) => q.lean > 1.1, "bank: the ship on its side"); await lift(3); await lift(1);
const T = await page.evaluate(() => { const t = window.__engine.tri(); return [t.x, t.y, t.s]; });
await down(4, T[0], T[1] - T[2] * 0.8); await lift(4); await until((q) => q.pw[0] > 0.79, "tap the top corner: all to the drives");
await down(4, T[0] + T[2] * 0.7, T[1] + T[2] * 0.42); await lift(4); await until((q) => q.pw[2] > 0.79, "tap the right corner: all to the weapons");
await down(4, T[0], T[1]); await lift(4); await until((q) => Math.abs(q.pw[0] - 1 / 3) < 0.02, "tap the middle: even");
await down(4, T[0], T[1]); await move(4, T[0] - T[2] * 0.4, T[1] + T[2] * 0.25); await until((q) => q.pw[1] > 0.5 && q.pw[1] < 0.75, "drag: the point follows"); await shot("drag"); await lift(4);
const pz = up ? [W - 33, 35] : [35, 33]; await page.touchscreen.tap(...pz); await until((q) => q.menu, "pause"); await shot("pause");
s = await S(); await page.waitForTimeout(500); ok((await S()).tick === s.tick, "time stands still");
await page.locator("#menu .main").tap(); await until((q) => !q.menu && q.tick > s.tick, "resume");
if (errors.size) { bad++; console.log("page errors:\n" + [...errors].join("\n")); }
console.log(bad ? `${bad} failed` : "all passed"); await browser.close(); server.close(); process.exit(bad ? 1 : 0);
