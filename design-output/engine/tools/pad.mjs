// pad.mjs — the built page played with a simulated Switch Pro Controller. node tools/pad.mjs [--out=dir]
// It stands in for navigator.getGamepads with what Chrome reports for that controller, so it checks our side:
// detection, the title, steering, every button, the pause menu, changing buttons and keys, and losing the controller.
// --part=play or --part=menu runs one half; the two can run at the same time.
// It cannot check a real controller, its cable or its Bluetooth.
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { join, extname, resolve } from "node:path";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const opt = Object.fromEntries(process.argv.slice(2).map((a) => a.slice(2).split("=")));
const root = resolve("dist"), out = resolve(opt.out ?? "out"); await mkdir(out, { recursive: true });
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".woff2": "font/woff2" };
const server = createServer(async (q, r) => { const p = join(root, decodeURIComponent(new URL(q.url, "http://x").pathname)); try { const b = await readFile(p.endsWith("/") ? join(p, "index.html") : p); r.writeHead(200, { "content-type": TYPES[extname(p)] ?? "application/octet-stream" }); r.end(b); } catch { r.writeHead(404); r.end(); } }).listen(0);
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: opt.part === "play" ? { width: 480, height: 270 } : { width: 1280, height: 720 } }), errors = new Set();
page.on("pageerror", (e) => errors.add(String(e))); page.on("console", (m) => { if (m.type() === "error" || /THREE|shader/i.test(m.text())) errors.add(m.text().slice(0, 600)); });
await page.addInitScript(() => {
  const p = (window.__pad = { on: false, down: new Set(), axes: [0.02, -0.03, 0, 0] });
  // a second device that is no controller sits in the first place, as headsets and keyboards sometimes do
  const other = { id: "Some keyboard", index: 0, connected: true, mapping: "", axes: [], buttons: [{ pressed: false, value: 0 }] };
  navigator.getGamepads = () => (window.__refuse ? (() => { throw new DOMException("no", "SecurityError"); })() : [other, p.on ? { id: "Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)", index: 1, connected: true, mapping: "standard", axes: [...p.axes], buttons: Array.from({ length: 18 }, (_, i) => ({ pressed: p.down.has(i), value: +p.down.has(i) })) } : null, null, null]);
});
const url = `http://localhost:${server.address().port}/index.html?mute${opt.part === "menu" ? "&w=320&h=180" : ""}`; // the menu half: full page, small picture, so it is quick
const load = async () => { await page.goto(url); await page.waitForFunction(() => window.__engine?.ready, null, { timeout: 60000 }); };
const B = 0, A = 1, Y = 2, X = 3, L = 4, R = 5, ZL = 6, ZR = 7, PLUS = 9, DOWN = 13;
const frames = (n = 2) => page.evaluate((n) => new Promise((r) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); }), n);
const down = async (...b) => { await page.evaluate((b) => { __pad.on = true; b.forEach((i) => __pad.down.add(i)); }, b); await frames(); };
const up = async (...b) => { await page.evaluate((b) => b.forEach((i) => __pad.down.delete(i)), b); await frames(); };
const tap = async (...b) => { await down(...b); await up(...b); };
/** Down for exactly one frame (frames are slow here, and a long press means something else); then what the next one shows. */
const flick = (b) => page.evaluate((b) => new Promise((r) => { __pad.down.add(b); requestAnimationFrame(() => { __pad.down.delete(b); requestAnimationFrame(() => { const w = window.__engine.world; r({ pol: w.m.pol, roll: w.ship.rolling }); }); }); }), b);
const stick = async (x, y, w = 0) => { await page.evaluate(([x, y, w]) => { __pad.axes[w] = x; __pad.axes[w + 1] = y; }, [x, y, w]); await frames(); };
const S = () => page.evaluate(() => { const w = window.__engine.world, m = w.m; return { scene: w.scene, tick: w.tick, x: w.ship.x, y: w.ship.y, roll: w.ship.rolling, pw: m?.pw, pb: m?.pb ?? 0, ping: m?.ping, pol: m?.pol, ax: m?.aim.x, ay: m?.aim.y, menu: !document.getElementById("menu").hidden, word: document.querySelector("#title p").textContent, focus: document.activeElement?.dataset?.b ?? document.activeElement?.dataset?.a ?? document.activeElement?.dataset?.v }; });
let s, bad = 0; const ok = (c, what) => { console.log(c ? "ok  " : "FAIL", what); if (!c) bad++; };
const until = async (f, what, ms = 30000) => { const t = Date.now(); for (;;) { const s = await S(); if (f(s)) return ok(true, what), s; if (Date.now() - t > ms) { ok(false, what + " " + JSON.stringify(s)); return s; } await page.waitForTimeout(50); } };
const level = () => page.evaluate(() => { window.__engine.jump(1200, 60); window.__engine.run(); });
const shot = (n) => page.screenshot({ path: join(out, n + ".png") });
const text = (q) => page.locator(q).first().textContent();
const FIRE = 16, SHIELD = 32, MISSILE = 64, BOOST = 1024;

if (opt.part !== "menu") {
await load(); ok((await S()).word === "ENTER", "no controller: the title asks for Enter");
await tap(L); await until((s) => s.word === "A", "the first press finds it, the title asks for A"); await shot("pad-title");
await tap(A); await until((s) => s.scene === "warpout", "A starts");
await level(); await frames(4);
s = await S(); ok(s.pb === 0, "at rest nothing is pressed");
await stick(0.65, -0.65); await until((q) => q.ax > 0.34 && q.ay > 0.25, "the stick at 45 degrees aims into the corner, as the keys do"); await stick(0.05, 0.04);
await down(ZR); await until((q) => q.pb === FIRE, "ZR fires, a resting stick does nothing"); await down(B); await until((q) => q.pb === (FIRE | BOOST), "with B: boost"); await up(ZR, B);
s = await S(); { const q = await flick(Y); await until((n) => q.pol !== s.pol || n.pol !== s.pol, "Y turns the shield's colour"); }
await down(A); await until((q) => q.pb === MISSILE, "A: missiles"); await up(A);
{ const q = await flick(R); ok(q.roll, "R rolls"); }
for (const [b, i, n] of [[B, 0, "drives"], [Y, 1, "shields"], [ZR, 2, "weapons"]]) { await down(ZL); await down(b); await until((q) => q.pw[i] > 0.79, `ZL + the button: ${n}`); await up(b); await up(ZL); }
const near = (p, q) => p.every((v, i) => Math.abs(v - q[i]) < 0.03), T = 1 / 3;
for (const [x, y, q, n] of [[0, -1, [0.8, 0.1, 0.1], "up: drives"], [-0.87, 0.5, [0.1, 0.8, 0.1], "lower left: shields"], [0.7, 0.7, [0.1, 0.1, 0.8], "lower right, not exactly: weapons"], [0.87, -0.5, [0.49, 0.02, 0.49], "right, upwards: drives and weapons share"]]) {
  await stick(x, y, 2); await stick(0, 0, 2); await until((s) => near(s.pw, q), "right stick, " + n); }
await frames(12); ok(near((await S()).pw, [0.49, 0.02, 0.49]), "let go: the split stays");
await stick(0, 0.4, 2); await frames(6); ok(near((await S()).pw, [0.49, 0.02, 0.49]), "a stick only leaned on does nothing"); await stick(0, 0, 2);
await down(ZR); await tap(11); await until((s) => near(s.pw, [T, T, T]) && (s.pb & FIRE), "a click on it: even, and the guns fire on"); await up(ZR);
s = await S(); await page.evaluate(() => { window.__refuse = true; }); await until((q) => q.menu, "reading is refused in the middle: paused, not frozen"); await frames(3); ok(/not allowed/.test(await text("#menu .seen")), "and says why");
await page.keyboard.press("Escape"); await until((q) => q.tick > s.tick + 30, "the game runs on without it"); await page.evaluate(() => { window.__refuse = false; });
}
if (opt.part !== "play") {
await load(); ok((await page.evaluate(() => { window.__engine.jump(1200, 60); window.__engine.run(); })) === undefined, "in the level"); await page.keyboard.press("Escape"); await until((q) => q.menu, "Esc pauses");
ok((await page.locator('[data-b^="pad:"]').count()) === 0 && /press any button/.test(await text("#menu .seen")), "another device that is no controller is not taken for one"); await page.keyboard.press("Escape"); await tap(L);
await tap(PLUS); await until((q) => q.menu && q.focus === "resume", "+ pauses, Resume is chosen"); await shot("pad-menu");
ok((await text("#menu .seen span")) === "Pro Controller", "the menu names it");
await tap(12); await tap(12); ok((await S()).focus !== "resume", "the cross moves through the menu");
s = await S(); await down(B); await until((q) => !q.menu && q.tick > s.tick + 20, "B goes back to the game"); ok(!((await S()).pb & BOOST), "and does not boost while it is still down"); await up(B);
await tap(PLUS); await until((q) => q.menu, "paused again");
await page.locator('[data-b="pad:fire"]').focus(); await tap(A); ok((await text('[data-b="pad:fire"]')) === "press", "A on Fire: waits for a button"); await shot("pad-wait");
await tap(X); ok((await text('[data-b="pad:fire"]')) === "X", "Fire is on X");
await page.locator('[data-b="pad:boost"]').focus(); await tap(A); await tap(X); ok((await text('[data-b="pad:boost"]')) === "X" && (await text('[data-b="pad:fire"]')) === "B", "Boost takes X, Fire gets Boost's old button");
await page.locator('[data-b="stick:"]').focus(); await tap(A); await stick(0, 0.9, 2); await stick(0, 0, 2); ok((await text('[data-b="stick:"]')) === "right stick", "the right stick steers");
ok(/left stick/.test(await page.locator("#menu tr", { hasText: "push toward a corner" }).textContent()), "and the triangle moves to the left one"); ok((await text('[data-b="pad:even"]')) === "L click", "and its click with it"); await shot("pad-menu2");
await page.locator('[data-b="key:fire:0"]').click(); await page.keyboard.press("KeyF"); ok((await text('[data-b="key:fire:0"]')) === "F", "the keyboard's Fire is on F");
await page.locator('[data-b="key:fire:1"]').click(); await page.keyboard.press("KeyJ"); ok((await text('[data-b="key:fire:1"]')) === "J" && (await text('[data-b="key:shield:0"]')) === "–", "a key taken from Shield leaves it");
await page.locator('[data-b="key:power:0"]').click(); await page.keyboard.press("Escape"); ok((await S()).menu && (await text('[data-b="key:power:0"]')) === "L", "Esc gives up, the menu stays");
await load(); await tap(L); await level(); await frames(4);
await down(B); await until((q) => q.pb === FIRE, "after a reload B still fires"); await up(B);
s = await S(); await stick(0.9, 0, 2); await until((q) => q.x > s.x + 2, "and the right stick still steers"); await stick(0, 0, 2);
await page.keyboard.down("KeyF"); await until((q) => q.pb === FIRE, "F fires"); await page.keyboard.up("KeyF");
await tap(PLUS); await page.locator('[data-a="reset"]').click(); ok((await text('[data-b="pad:fire"]')) === "ZR" && (await page.locator('[data-a="reset"]').count()) === 0, "reset"); await page.evaluate(() => { const b = JSON.parse(localStorage.getItem("sf-engine.binds")); delete b.pad.even; b.pad.fire = 11; b.stick = "left"; localStorage.setItem("sf-engine.binds", JSON.stringify(b)); });
await load(); await tap(L); await level(); await frames(4); await tap(PLUS); await until((q) => q.menu, "a layout from before the triangle stick"); ok((await text('[data-b="pad:fire"]')) === "R click" && (await text('[data-b="pad:even"]')) === "L click", "is kept, the new action finds a free button");
await page.keyboard.press("Escape"); await until((q) => !q.menu, "Esc resumes");
await page.evaluate(() => { __pad.on = false; }); await until((q) => q.menu, "the controller goes away: paused"); ok((await page.locator('[data-b^="pad:"]').count()) === 0, "only the keys are shown"); await shot("pad-gone");
await page.keyboard.press("Escape"); await page.keyboard.down("Space"); await until((q) => q.pb === FIRE, "the keyboard plays on"); await page.keyboard.up("Space");
}
if (errors.size) { bad++; console.log("page errors:\n" + [...errors].join("\n")); }
console.log(bad ? `${bad} failed` : "all passed"); await browser.close(); server.close(); process.exit(bad ? 1 : 0);
