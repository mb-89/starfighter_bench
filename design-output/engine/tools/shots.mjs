// shots.mjs — pictures of any moment (after npx vite build): node tools/shots.mjs "step step …" … [--out=file.png] [--size=844x390] [--cols=2] [--dist=dist] [--noui]
// Steps, in order; every item gives one picture at its end (and one at every "s" on the way):
//   j<d>[,ticks[,phase]]   jump there, the test pilot flies on for so many ticks       h<n>[,buttons[,x,y[,boost,brake]]]   hold these for n ticks
//   e<code>                run code (no spaces) with m = the mission, w = the world     i<n>[,buttons…]   as h, and nothing can hurt you
import { createServer } from "node:http";
import { readFileSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright"), A = process.argv.slice(2), opt = (k, d) => (A.find((a) => a.startsWith(`--${k}=`)) ?? `=${d}`).split("=").slice(1).join("="), out = opt("out", ".cache/shots.png"), [W, H] = opt("size", "844x390").split("x").map(Number), dist = opt("dist", "dist");
const type = { html: "text/html", js: "text/javascript", css: "text/css", json: "application/json", woff2: "font/woff2" }, srv = createServer((q, r) => { try { const f = q.url.split("?")[0]; r.setHeader("content-type", type[f.split(".").pop()] ?? "application/octet-stream"); r.end(readFileSync(dist + f)); } catch { r.statusCode = 404; r.end(); } }).listen(0); await new Promise((r) => srv.once("listening", r));
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] }), p = await b.newPage({ viewport: { width: W, height: H } }), errs = new Set(); p.on("pageerror", (e) => errs.add(String(e))); p.on("console", (m) => { if (m.type() === "error" || /THREE|shader/i.test(m.text())) errs.add(m.text().slice(0, 900)); });
await p.goto(`http://localhost:${srv.address().port}/index.html?lowbake=1&mute${A.includes("--noui") ? "&ui=0" : ""}&w=${W}&h=${H}&p=res.auto:0`); await p.waitForFunction(() => window.__engine?.ready, null, { timeout: 90000 }).catch(() => console.log("not ready"));
mkdirSync(".cache/f", { recursive: true }); const files = [];
const shoot = async (name) => { const r = await p.evaluate(async () => { const e = window.__engine, d0 = e.draws; await new Promise((r) => { const f = () => (e.draws > d0 + 2 ? r() : requestAnimationFrame(f)); f(); }); const m = e.world.m; return m ? `d=${m.d.toFixed(0)} mode=${m.mode} way=${m.route} hull=${m.hull} kills=${m.kills} ${JSON.stringify(e.info)}` : e.world.scene; }); const f = `.cache/f/s${process.pid}-${files.length}.png`; await p.screenshot({ path: f }); files.push(f); console.log(name, "→", r); };
for (const it of A.filter((a) => !a.startsWith("--"))) {
  for (const s of it.split(/\s+/)) {
    if (s === "s") { await shoot(it); continue; } const n = s.slice(1).split(",").map(Number);
    const r = await p.evaluate(([k, n, code]) => { const e = window.__engine; if (k === "j") e.jump(n[0], n[1] ?? 0, n[2] ?? 1); else if (k === "e") { const w = e.world, m = w.m; void m; return String(eval(code)); } else { for (let i = 0; i < n[0]; i++) { if (k === "i") { const m = e.world.m; if (m) { m.inv = 5; m.hull = 1; } } e.hold(1, (n[1] ?? 0) & (i ? ~3 : -1), n[2] ?? 0, n[3] ?? 0, n[4] ?? 0, n[5] ?? 0); } } }, [s[0], n, s.slice(1)]).catch((e) => String(e)); if (r) console.log(s, r);
  } await shoot(it);
}
execFileSync("montage", [...files, "-tile", `${Math.min(+opt("cols", 2), files.length)}x`, "-geometry", "+3+3", "-background", "#444", out]); console.log(out, [...errs].join("\n")); await b.close(); srv.close();
