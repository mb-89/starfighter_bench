// pad.mjs — the built page played with a simulated Switch Pro Controller. node tools/pad.mjs [--dist=dir] [--out=dir]
// It stands in for navigator.getGamepads with what Chrome reports for that controller, so it checks our side:
// detection, the title, steering, every button, the pause menu, changing buttons and keys, and losing the controller.
// --part=title, --part=play or --part=menu runs one of them; they can run at the same time.
// It cannot check a real controller, its cable or its Bluetooth.
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { join, extname, resolve } from "node:path";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const opt = Object.fromEntries(process.argv.slice(2).map((a) => a.slice(2).split("=")));
const root = resolve(opt.dist ?? "dist"), out = resolve(opt.out ?? "out"); await mkdir(out, { recursive: true });
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".woff2": "font/woff2" };
const server = createServer(async (q, r) => { const p = join(root, decodeURIComponent(new URL(q.url, "http://x").pathname)); try { const b = await readFile(p.endsWith("/") ? join(p, "index.html") : p); r.writeHead(200, { "content-type": TYPES[extname(p)] ?? "application/octet-stream" }); r.end(b); } catch { r.writeHead(404); r.end(); } }).listen(0);
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: opt.part === "play" ? { width: 480, height: 270 } : { width: 1280, height: 720 } }), errors = new Set();
page.on("pageerror", (e) => errors.add(String(e))); page.on("console", (m) => { if (!/KHR_parallel/.test(m.text()) && (m.type() === "error" || /THREE|shader/i.test(m.text()))) errors.add(m.text().slice(0, 600)); });
await page.addInitScript(() => {
  const p = (window.__pad = { on: false, down: new Set(), axes: [0.02, -0.03, 0, 0] });
  // a second device that is no controller sits in the first place, as headsets and keyboards sometimes do
  const other = { id: "Some keyboard", index: 0, connected: true, mapping: "", axes: [], buttons: [{ pressed: false, value: 0 }] };
  navigator.getGamepads = () => (window.__refuse ? (() => { throw new DOMException("no", "SecurityError"); })() : [other, p.on ? { id: "Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)", index: 1, connected: true, mapping: "standard", axes: [...p.axes], buttons: Array.from({ length: 18 }, (_, i) => ({ pressed: p.down.has(i), value: +p.down.has(i) })) } : null, null, null]);
});
const url = `http://localhost:${server.address().port}/index.html?mute&lowbake=1${opt.part === "menu" || opt.part === "title" ? "&w=320&h=180" : ""}`; // the menu half: full page, small picture, so it is quick
const load = async () => { await page.goto(url); await page.waitForFunction(() => window.__engine?.ready, null, { timeout: 60000 }); };
const B = 0, A = 1, Y = 2, X = 3, L = 4, R = 5, ZL = 6, ZR = 7, PLUS = 9, CLICK = 11;
const frames = (n = 2) => page.evaluate((n) => new Promise((r) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); }), n);
const down = async (...b) => { await page.evaluate((b) => { __pad.on = true; b.forEach((i) => __pad.down.add(i)); }, b); await frames(); };
const up = async (...b) => { await page.evaluate((b) => b.forEach((i) => __pad.down.delete(i)), b); await frames(); };
const tap = async (...b) => { await down(...b); await up(...b); };
/** Down for exactly one frame (frames are slow here, and a long press means something else); then what the next one shows. */
const flick = (b) => page.evaluate((b) => new Promise((r) => { __pad.down.add(b); requestAnimationFrame(() => { __pad.down.delete(b); requestAnimationFrame(() => { const w = window.__engine.world; r({ pol: w.m.pol, roll: w.ship.rolling }); }); }); }), b);
const stick = async (x, y, w = 0) => { await page.evaluate(([x, y, w]) => { __pad.axes[w] = x; __pad.axes[w + 1] = y; }, [x, y, w]); await frames(); };
const S = () => page.evaluate(() => { const w = window.__engine.world, m = w.m; return { scene: w.scene, tick: w.tick, x: w.ship.x, y: w.ship.y, roll: w.ship.rolling, lie: w.ship.roll, vx: w.ship.vx, vy: w.ship.vy, br: m?.br ?? 0, choice: window.__engine.choice(), pw: m?.pw, pb: m?.pb ?? 0, ping: m?.ping, pol: m?.pol, ax: m?.aim.x, ay: m?.aim.y, menu: !document.getElementById("menu").hidden, word: document.querySelector("#title .on .key").textContent, round: getComputedStyle(document.querySelector("#title .on .key")).borderRadius === "14px", row: document.querySelector("#title .on b").textContent, cursor: !!document.querySelector("#title .on canvas"), focus: document.activeElement?.dataset?.b ?? document.activeElement?.dataset?.a ?? document.activeElement?.dataset?.v }; });
let s, bad = 0; const ok = (c, what) => { console.log(c ? "ok  " : "FAIL", what); if (!c) bad++; };
const until = async (f, what, ms = 30000) => { const t = Date.now(); for (;;) { const s = await S(); if (f(s)) return ok(true, what), s; if (Date.now() - t > ms) { ok(false, what + " " + JSON.stringify(s)); return s; } await page.waitForTimeout(50); } };
// Beyond the asteroid field: a computer without a graphics card draws that at five frames a second, too few for a stick. Nothing can hurt you.
const level = () => page.evaluate(() => { window.__engine.jump(3100, 60); window.__engine.world.m.inv = 1e5; window.__engine.run(); });
const shot = (n) => page.screenshot({ path: join(out, n + ".png") });
const text = (q) => page.locator(q).first().textContent();
const FIRE = 16, SHIELD = 32, MISSILE = 64, BOOST = 1024;

if (!opt.part || opt.part === "title") {
const chosen = (row, what) => until((s) => s.row === row && s.cursor && s.scene === "title", what, 8000), leaves = (what) => until((s) => s.scene === "warpout", what), press = async (k) => { await page.keyboard.press(k); await frames(); };
const back = async () => { await page.evaluate(() => { window.__engine.goto("title", 200); window.__engine.run(); }); await until((s) => s.scene === "title", "back on the title"); await page.waitForSelector("#title.up"); };
await load(); s = await S(); ok(s.word === "Enter" && !s.round && s.row === "Sortie", "no controller: Sortie is chosen, with Enter in a box"); await shot("title-keys");
await press("ArrowDown"); await chosen("Training", "arrow down: Training"); await press("ArrowDown"); await chosen("Training", "again: it stays on the last one"); await press("KeyW"); await chosen("Sortie", "W: Sortie"); await press("KeyS"); await chosen("Training", "S: Training"); await press("ArrowUp"); await chosen("Sortie", "arrow up: Sortie");
await press("KeyS"); await page.waitForFunction(() => window.__engine.trainable, null, { timeout: 90000 }); await press("Enter"); await leaves("Enter starts Training"); await back(); await chosen("Training", "it is still chosen"); await press("KeyW"); await press("Space"); await leaves("Space starts the sortie"); await back();
await page.mouse.move(640, 100); await page.mouse.move(640, 90); const at = async (row) => { const b = await page.locator("#title .row", { hasText: row }).boundingBox(); return [b.x + b.width - 40, b.y + b.height / 2]; };
await page.mouse.move(...(await at("Training"))); await chosen("Training", "the mouse over Training chooses it"); await press("ArrowUp"); await chosen("Sortie", "a mouse at rest leaves it to the keys");
await page.mouse.click(640, 100); await frames(4); ok((await S()).scene === "title", "a click elsewhere does nothing"); await page.mouse.click(...(await at("Training"))); await leaves("a click on Training starts it"); await frames(3); ok(await page.evaluate(() => { const r = document.querySelector("#title .row").getBoundingClientRect(); return !document.elementFromPoint(r.right - 40, r.top + 20).closest("#title"); }) || (await page.locator("#title.up").count()) === 0, "then its rows take no more clicks"); await back(); await press("KeyW");
await tap(L); await until((s) => s.word === "A" && s.round, "the first press of a controller finds it: A in a circle");
await stick(0, 0.9); await chosen("Training", "stick down: Training"); await stick(0, 0); await stick(0, -0.9); await chosen("Sortie", "stick up: Sortie"); await stick(0, 0); await tap(13); await chosen("Training", "cross down: Training"); await shot("title-pad");
await tap(A); await leaves("A starts Training"); await stick(0, -0.9); await back(); await frames(4); await chosen("Training", "a stick still held from before does not choose"); await stick(0, 0); await tap(12); await chosen("Sortie", "cross up: Sortie"); await tap(PLUS); await leaves("+ starts the sortie");
}
if (!opt.part || opt.part === "play") {
await load(); ok((await S()).word === "Enter", "no controller: the title asks for Enter");
await tap(L); await until((s) => s.word === "A", "the first press finds it, the title asks for A"); await shot("pad-title");
await tap(A); await until((s) => s.scene === "warpout", "A starts");
await level(); await frames(4);
s = await S(); ok(s.pb === 0, "at rest nothing is pressed");
await stick(0.65, -0.65); await until((q) => q.ax > 0.34 && q.ay > 0.25, "the stick at 45 degrees aims into the corner, as the keys do"); await stick(0.05, 0.04);
await down(B); await until((q) => q.pb === FIRE, "B fires, a resting stick does nothing"); await down(ZR); await until((q) => q.pb === (FIRE | BOOST), "with ZR: boost"); await up(ZR, B);
{ const s = await S(), q = await flick(Y); await until((n) => q.pol !== s.pol || n.pol !== s.pol, "Y turns the shield's colour"); }
await down(X); await until((q) => q.pb === MISSILE, "X: missiles"); await up(X);
const Q = Math.PI / 2, near1 = (a, b) => Math.abs(a - b) < 0.06;
await down(A); await frames(10); ok(Math.abs((await S()).lie) < 0.1, "A alone: nothing yet"); await stick(0.9, 0); await until((q) => near1(q.lie, -Q) && !q.roll, "A held, stick to the right: on its right side"); await shot("pad-bank");
await stick(-0.9, 0); await until((q) => near1(q.lie, Q), "stick to the left: on its left side"); await stick(0.05, 0); await frames(12); ok(near1((await S()).lie, Q), "the stick at rest: it stays there"); await up(A); await until((q) => Math.abs(q.lie) < 0.1, "let go: level again");
await down(ZL); await until((q) => q.br > 0.9, "ZL held: the brake"); await shot("pad-brake"); await up(ZL); await until((q) => q.br < 0.1, "let go: on again");
await page.evaluate(() => { window.__engine.param("pad.double", 0.6); }); // frames are slow here
await page.waitForTimeout(700); await stick(0.9, 0); await flick(A); ok(!(await S()).roll, "A once: no push"); await page.waitForTimeout(700); await flick(A); ok((await flick(A)).roll, "twice in quick succession, stick to the side: thrown that way, with a barrel roll");
await page.waitForTimeout(700); await until((q) => !q.roll, "it ends"); await stick(0, 0.9); await page.waitForTimeout(900); await stick(0, -0.9); await flick(A); await flick(A); await until((q) => q.vy > 20, "stick up: thrown up"); ok(!(await S()).roll, "without a roll"); await stick(0.05, 0.04);
await page.waitForTimeout(700); await page.keyboard.down("KeyD"); await page.keyboard.press("KeyE"); await page.keyboard.press("KeyE"); await until((q) => q.roll, "E twice on the keyboard as well"); await page.keyboard.up("KeyD");
/** Moved by a thumb, not by the spring. */
const glide = (x, y, w, from, to) => page.evaluate(([x, y, w, from, to]) => new Promise((r) => { const t0 = performance.now(), f = () => { const k = Math.min(1, (performance.now() - t0) / 700), q = from + (to - from) * k; __pad.axes[w] = x * q; __pad.axes[w + 1] = y * q; k < 1 ? requestAnimationFrame(f) : setTimeout(r, 350); }; f(); }), [x, y, w, from, to]);
const slow = (x, y, w) => glide(x, y, w, 1, 0), out = (x, y, w) => glide(x, y, w, 0, 1);
const near = (p, q) => p.every((v, i) => Math.abs(v - q[i]) < 0.02), T = 1 / 3, even = [T, T, T];
s = await S(); await out(0, -0.8, 2); await frames(4); let q = await S(); ok(q.choice && near(q.pw, s.pw), "pushing the right stick opens the triangle and changes nothing yet");
await slow(0, -0.8, 2); await frames(6); ok(near((await S()).pw, s.pw), "brought back slowly: nothing has changed");
for (const [x, y, to, n] of [[-0.87, 0.5, [0.1, 0.8, 0.1], "flick lower left: shields, at once"], [0.7, 0.7, [0.1, 0.1, 0.8], "flick lower right, not exactly: weapons"], [0, -1, [0.8, 0.1, 0.1], "flick up: drives"]]) {
  await stick(x, y, 2); await until((s) => near(s.pw, to), n); await stick(0, 0, 2); await frames(14); ok(near((await S()).pw, to), "it stays there"); }
await out(0, -0.5, 2); await stick(0, 0, 2); await until((s) => near(s.pw, [0.66, 0.17, 0.17]), "pushed half way up and let go: a point between even and drives");
await frames(12); await tap(CLICK); await until((s) => near(s.pw, even), "a click: even"); await tap(CLICK); await frames(12); ok(near((await S()).pw, even), "and again: still even");
await page.keyboard.down("KeyL"); await page.keyboard.down("KeyJ"); await until((s) => near(s.pw, [0.1, 0.8, 0.1]), "keys keep their shortcut: L + J"); await page.keyboard.up("KeyJ"); await page.keyboard.up("KeyL");
const die = () => page.evaluate(() => { window.__engine.world.m.inv = 0; window.__engine.world.m.hull = 0; }), dead = () => page.evaluate(() => window.__engine.world.m?.deaths ?? -1);
for (let n = 1; n <= 2; n++) { await die(); await until((q) => !q.menu, `ship ${n} is lost`); await page.waitForFunction((n) => { const m = window.__engine.world.m; return m && m.deaths === n && m.mode !== 1; }, n, { timeout: 20000 }); }
ok((await dead()) === 2, "two lost: the third flies on"); await die(); await until((q) => q.scene === "title", "the third one lost: back to the title"); await level(); await frames(4);
s = await S(); await page.evaluate(() => { window.__refuse = true; }); await until((q) => q.menu, "reading is refused in the middle: paused, not frozen"); await frames(3); ok(/not allowed/.test(await text("#menu .seen")), "and says why");
await page.keyboard.press("Escape"); await until((q) => q.tick > s.tick + 30, "the game runs on without it"); await page.evaluate(() => { window.__refuse = false; });
}
if (!opt.part || opt.part === "menu") {
await load(); ok((await page.evaluate(() => { window.__engine.jump(1200, 60); window.__engine.run(); })) === undefined, "in the level"); await page.keyboard.press("Escape"); await until((q) => q.menu, "Esc pauses");
ok((await page.locator('[data-b^="pad:"]').count()) === 0 && /press any button/.test(await text("#menu .seen")), "another device that is no controller is not taken for one"); await page.keyboard.press("Escape"); await tap(L);
await tap(PLUS); await until((q) => q.menu && q.focus === "resume", "+ pauses, Resume is chosen"); await shot("pad-menu");
ok((await text("#menu .seen span")) === "Pro Controller", "the menu names it");
await tap(12); await tap(12); ok((await S()).focus !== "resume", "the cross moves through the menu");
s = await S(); await down(B); await until((q) => !q.menu && q.tick > s.tick + 20, "B goes back to the game"); ok(!((await S()).pb & FIRE), "and does not fire while it is still down"); await up(B);
await tap(PLUS); await until((q) => q.menu, "paused again");
await page.locator('[data-b="pad:fire"]').focus(); await tap(A); ok((await text('[data-b="pad:fire"]')) === "press", "A on Fire: waits for a button"); await shot("pad-wait");
await tap(L); ok((await text('[data-b="pad:fire"]')) === "L", "Fire is on L");
await page.locator('[data-b="pad:boost"]').focus(); await tap(A); await tap(L); ok((await text('[data-b="pad:boost"]')) === "L" && (await text('[data-b="pad:fire"]')) === "ZR", "Boost takes L, Fire gets Boost's old button");
await page.locator('[data-b="stick:"]').focus(); await tap(A); await stick(0, 0.9, 2); await stick(0, 0, 2); ok((await text('[data-b="stick:"]')) === "right stick", "the right stick steers");
ok(/left stick/.test(await page.locator("#menu tr", { hasText: "push to a point" }).textContent()), "and the triangle moves to the left one"); ok((await text('[data-b="pad:choose"]')) === "L click", "and its click with it"); await shot("pad-menu2");
await page.locator('[data-v="display:corner"]').click(); await frames(3); ok((await page.locator('[data-v="display:corner"]').getAttribute("aria-pressed")) === "true", "the other display can be chosen");
await page.locator('[data-b="key:fire:0"]').click(); await page.keyboard.press("KeyF"); ok((await text('[data-b="key:fire:0"]')) === "F", "the keyboard's Fire is on F");
await page.locator('[data-b="key:fire:1"]').click(); await page.keyboard.press("KeyJ"); ok((await text('[data-b="key:fire:1"]')) === "J" && (await text('[data-b="key:shield:0"]')) === "–", "a key taken from Shield leaves it");
await page.locator('[data-b="key:power:0"]').click(); await page.keyboard.press("Escape"); ok((await S()).menu && (await text('[data-b="key:power:0"]')) === "L", "Esc gives up, the menu stays");
await load(); await tap(L); await level(); await frames(4);
await down(ZR); await until((q) => q.pb === FIRE, "after a reload ZR still fires"); await up(ZR);
s = await S(); await stick(0.9, 0, 2); await until((q) => q.x > s.x + 2, "and the right stick still steers"); await stick(0, 0, 2);
await page.keyboard.down("KeyF"); await until((q) => q.pb === FIRE, "F fires"); await page.keyboard.up("KeyF");
await tap(PLUS); await page.locator('[data-a="reset"]').click(); ok((await text('[data-b="pad:fire"]')) === "B" && (await page.locator('[data-a="reset"]').count()) === 0, "reset"); await page.evaluate(() => { const b = JSON.parse(localStorage.getItem("sf-engine.binds.2")); delete b.pad.choose; b.pad.fire = 11; b.stick = "left"; localStorage.setItem("sf-engine.binds.2", JSON.stringify(b)); });
await load(); await tap(L); await level(); await frames(4); await tap(PLUS); await until((q) => q.menu, "a layout from before the triangle stick"); ok((await text('[data-b="pad:fire"]')) === "R click" && (await text('[data-b="pad:choose"]')) === "L click", "is kept, the new action finds a free button");
await page.keyboard.press("Escape"); await until((q) => !q.menu, "Esc resumes");
await page.evaluate(() => { __pad.on = false; }); await until((q) => q.menu, "the controller goes away: paused"); ok((await page.locator('[data-b^="pad:"]').count()) === 0, "only the keys are shown"); await shot("pad-gone");
await page.keyboard.press("Escape"); await page.keyboard.down("Space"); await until((q) => q.pb === FIRE, "the keyboard plays on"); await page.keyboard.up("Space");
}
if (errors.size) { bad++; console.log("page errors:\n" + [...errors].join("\n")); }
console.log(bad ? `${bad} failed` : "all passed"); await browser.close(); server.close(); process.exit(bad ? 1 : 0);
