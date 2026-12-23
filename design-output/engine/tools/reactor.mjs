// reactor.mjs — pictures of the reactor (after npx vite build): node tools/reactor.mjs place … [--out=file.png] [--size=844x390] [--cols=2] [--dist=dist] [--ui]
//   c:x,y,z,look[:phase[:ticks]]   in the chamber, x to the right, z along your way in from the core, look in degrees to the left; held for so many ticks after (phase 4: the core has just gone)
//   a:arm,s,off,up[,dir][:ticks]   in a side chamber, s along its way (dir −1: against it)      f:ticks[:phase]   as the test pilot flies      w:d+ticks   anywhere on the way
// --cells=5: which shield reactors still run (bits). Prints draw calls and triangles of each.
import { createServer } from "node:http";
import { readFileSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright"), A = process.argv.slice(2), opt = (k, d) => (A.find((a) => a.startsWith(`--${k}=`)) ?? `=${d}`).split("=").slice(1).join("="), out = opt("out", ".cache/reactor.png"), [W, H] = opt("size", "844x390").split("x").map(Number), dir = opt("dist", "dist");
execFileSync("npx", ["esbuild", "--bundle", "--format=esm", "--outfile=.cache/room.mjs", "--log-level=warning"], { input: 'export * from "./src/sim/mission/room.ts"; export { CORE, TUNNEL_END } from "./src/sim/mission/rail.ts";' }); const R = await import(new URL("../.cache/room.mjs", import.meta.url));
const type = { html: "text/html", js: "text/javascript", css: "text/css", json: "application/json", woff2: "font/woff2" }, srv = createServer((q, r) => { try { const f = q.url.split("?")[0]; r.setHeader("content-type", type[f.split(".").pop()] ?? "application/octet-stream"); r.end(readFileSync(dir + (f === "/" ? "/index.html" : f))); } catch { r.statusCode = 404; r.end(); } }).listen(0);
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] }), p = await b.newPage({ viewport: { width: W, height: H } }), errs = new Set(); p.on("pageerror", (e) => errs.add(String(e.stack ?? e))); p.on("console", (m) => { if (m.type() === "error" || /THREE|shader|INVALID/i.test(m.text())) errs.add(m.text().slice(0, 900)); });
await p.goto(`http://localhost:${srv.address().port}/index.html?lowbake=1&mute${A.includes("--ui") ? "" : "&ui=0"}&w=${W}&h=${H}&p=res.auto:0`); await p.waitForFunction(() => window.__engine?.ready, null, { timeout: 90000 }).catch(() => console.log("not ready"));
mkdirSync(".cache/f", { recursive: true }); const files = [], core = R.CORE, gate = R.TUNNEL_END, cells = +opt("cells", "15");
for (const it of A.filter((a) => !a.startsWith("--"))) {
  const [k, v, ph, tk] = it.split(":"), n = (v ?? "").split(/[,+]/).map(Number), in_ = k === "a" ? { at: R.place(n[0], n[1], n[2] ?? 0, n[3] ?? 0), h: R.at(n[0], n[1]).h, len: R.ARMS[n[0]].len, hall: R.ARMS[n[0]].hall[0] } : null;
  const r = await p.evaluate(async ([k, n, ph, tk, core, gate, cells, in_]) => {
    const e = window.__engine, w = () => e.world, R = Math.PI / 180;
    if (k === "w") e.jump(n[0], n[1] ?? 0, 1); else if (k === "f") e.jump(gate - 40, n[0], +(ph ?? 1)); else {
      e.jump(gate - 40, 420, k === "c" ? Math.min(3, +(ph ?? 1)) : 1); const m = w().m, s = w().ship;
      const put = () => { let x = n[0], y = n[1], z = n[2], look = n[3] * R; if (k === "a") { const dir = n[4] ?? 1; [x, y, z] = in_.at; look = in_.h + (dir < 0 ? Math.PI : 0); m.arm = n[0]; m.was = [n[0], n[1], n[2] ?? 0, dir]; m.boss.doors[n[0]] = n[1] > in_.hall ? 1 : 0; } else m.arm = -1; s.x = s.px = x; s.y = s.py = y; m.d = m.pd = core + z; m.look = m.plook = look; m.gv = [-Math.sin(look) * 40, Math.cos(look) * 40]; w().speed = 40; m.nose.yaw = m.nose.pitch = 0; m.wall = 0; m.inv = 0; m.hull = 1; if (m.boss.phase === 1) { m.boss.cells = cells; m.e = m.e.filter((q) => q.k !== 16 || (cells >> (q.path - 10)) & 1); } };
      const T = +((k === "a" ? ph : tk) ?? 0); put(); for (let i = 0; i < 40; i++) { e.hold(1, 0); put(); } if (ph === "4") m.e.forEach((q) => { if (q.k === 6) q.hp = 0; }); if (T) e.hold(T, 0); if (ph !== "4") m.fx = []; m.inv = 0; m.red = 0; }
    const d0 = e.draws; await new Promise((r) => { const f = () => (e.draws > d0 + 2 ? r() : requestAnimationFrame(f)); f(); });
    const m = w().m; return `x=${w().ship.x.toFixed(0)} y=${w().ship.y.toFixed(0)} z=${(m.d - core).toFixed(0)} arm=${m.arm} ph=${m.boss.phase} cells=${m.boss.cells} ${JSON.stringify(e.info)}`;
  }, [k, n, ph, tk, core, gate, cells, in_]).catch((e) => String(e));
  const f = `.cache/f/r${process.pid}-${files.length}.png`; await p.screenshot({ path: f }); files.push(f); console.log(it, r);
}
execFileSync("montage", [...files, "-tile", `${Math.min(+opt("cols", 2), files.length)}x`, "-geometry", "+3+3", "-background", "#444", out]); console.log(out, [...errs].join("\n")); await b.close(); srv.close();
