// measure.mjs — how long the page's own measurement says a picture takes, in this machine's software renderer (no graphics card):
// good for comparing one with the other, not for what a device needs. node tools/blast/measure.mjs [place kind WxH]
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright"), [place = "ground", kind = "fighter", size = "960x540"] = process.argv.slice(2), [W, H] = size.split("x").map(Number), dir = ".cache/explosions";
const type = { html: "text/html", js: "text/javascript", css: "text/css", json: "application/json" }, srv = createServer((q, r) => { try { const f = q.url === "/" ? "/index.html" : q.url; r.setHeader("content-type", type[f.split(".").pop()] ?? ""); r.end(readFileSync(dir + f)); } catch { r.statusCode = 404; r.end(); } }).listen(0);
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] }), p = await b.newPage({ viewport: { width: W, height: H } }); p.on("pageerror", (e) => console.log("ERR", String(e)));
await p.goto(`http://localhost:${srv.address().port}/`); await p.addStyleTag({ content: "#panel,header{display:none!important}" }); await p.waitForFunction(() => window.lab?.ready, null, { timeout: 60000 });
const r = await p.evaluate(async ([place, kind, W, H]) => { lab.hold(true); lab.resize(W, H, 1); lab.shot({ place, kind, t: 0.1 }); return lab.measure([0, 1, 10, 30], 14); }, [place, kind, W, H]);
console.log(`${r.device}\n${r.size}, ${r.scene}`); const base = r.out[0].mean; console.log(`nothing: ${base.toFixed(0)} ms`); for (const o of r.out.slice(1)) console.log(`${String(o.n).padStart(2)} ${o.look} ${o.quality.padEnd(7)} ${(o.mean - base).toFixed(0).padStart(5)} ms on top, slowest ${(o.worst - base).toFixed(0)}, of it script ${o.cpu.toFixed(1)}`);
await b.close(); srv.close();
