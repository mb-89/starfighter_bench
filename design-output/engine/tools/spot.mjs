// spot.mjs — pictures of the training ground from anywhere, headless; and what each costs to draw. Run `npx vite build` first.
//   node tools/spot.mjs name:x,y,z,look° [name:x,y,z,look°,ticks,stick x,stick y,buttons,boost,brake] --out=dir --size=1280x720 [--eval=js]
// x east, y as in the level (the plain lies at −34), z north; look: degrees to the left of north. The ship stands there, then flies on for so many ticks.
import { createServer } from "node:http"; import { readFile, mkdir } from "node:fs/promises"; import { join, extname, resolve } from "node:path"; import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const args = process.argv.slice(2), opt = Object.fromEntries(args.filter((a) => a.startsWith("--")).map((a) => { const i = a.indexOf("="); return i < 0 ? [a.slice(2), ""] : [a.slice(2, i), a.slice(i + 1)]; })), items = args.filter((a) => !a.startsWith("--"));
const root = resolve(opt.dist ?? "dist"), out = resolve(opt.out ?? "out"), [W, H] = (opt.size ?? "1280x720").split("x").map(Number); await mkdir(out, { recursive: true });
const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".woff2": "font/woff2" };
const srv = createServer(async (q, r) => { try { const p = new URL(q.url, "http://x").pathname, f = p === "/" ? "/index.html" : p, b = await readFile(join(root, f)); r.writeHead(200, { "content-type": T[extname(f)] ?? "application/octet-stream" }); r.end(b); } catch { r.writeHead(404); r.end(); } }); await new Promise((r) => srv.listen(0, r));
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] }), g = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 }), errors = new Set();
g.on("pageerror", (e) => errors.add(String(e))); g.on("console", (m) => { if ((m.type() === "error" && !/404/.test(m.text())) || /THREE|shader/i.test(m.text())) errors.add(m.text().slice(0, 1200)); });
await g.goto(`http://localhost:${srv.address().port}/index.html?mute&ui=0&lowbake=1&w=${W}&h=${H}&p=res.auto:0${opt.q ? "&" + opt.q : ""}`); await g.waitForFunction(() => window.__engine?.ready, null, { timeout: 60000 }).catch(() => { console.log("not ready\n" + [...errors].join("\n")); process.exit(1); });
await g.evaluate(() => window.__engine.jump(-20000, 30));
const drawn = async () => { const n = await g.evaluate(() => window.__engine.draws); await g.waitForFunction((n) => window.__engine.draws > n + 1, n, { timeout: 60000 }); }; await drawn();
for (const it of items) {
  const [name, rest] = it.split(":"), [x, y, z, look, ticks = 1, sx = 0, sy = 0, btn = 0, boost = 0, brake = 0] = rest.split(",").map(Number);
  await g.evaluate(([x, y, z, look, ticks, sx, sy, btn, boost, brake]) => {
    const w = __engine.world, m = w.m, s = w.ship, q = (look * Math.PI) / 180, V = 78; m.inv = 9e3; m.hull = 1; m.mode = 6; m.mt = 3000; m.t = Math.max(m.t, 900); m.gl = 0; m.auth = 1; m.wall = 0; m.wy = 0; m.stun = 0; delete m.co; s.x = s.px = x; s.y = s.py = y; m.d = m.pd = -20000 + z; m.look = m.plook = q; m.tilt = m.ptilt = 0; m.gv = [-Math.sin(q) * V, Math.cos(q) * V]; s.vy = 0; w.speed = V;
    Object.assign(m.aim, { x: 0, y: 0, sx: 0, sy: 0, cx: 0, cy: 0, pcx: 0, pcy: 0 }); Object.assign(m.nose, { yaw: 0, pitch: 0, pyaw: 0, ppitch: 0, wy: 0, wp: 0, wr: 0 }); s.roll = s.proll = 0; m.sway = m.psway = m.surge = m.psurge = 0; __engine.hold(ticks, btn, sx, sy, boost, brake); m.shake = 0;
  }, [x, y, z, look, ticks, sx, sy, btn, boost, brake]);
  if (opt.eval) await g.evaluate(opt.eval); await drawn(); const s = await g.evaluate(() => { const w = __engine.world; return `${w.ship.x.toFixed(0)},${w.ship.y.toFixed(0)},${(w.m.d + 20000).toFixed(0)} ${JSON.stringify(__engine.info)}`; });
  await g.screenshot({ path: join(out, name + ".png") }); console.log(name, s);
}
if (errors.size) console.log("page errors:\n" + [...errors].join("\n")); await b.close(); srv.close();
