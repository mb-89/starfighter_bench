// gallery.mjs — render fleet models headless: node tools/gallery.mjs interceptor turret:close … [--out=dir]
import { createRequire } from "node:module";
import { createServer } from "vite";
import { mkdirSync } from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright");
const args = process.argv.slice(2), out = (args.find((a) => a.startsWith("--out=")) ?? "--out=out").slice(6);
const VIEWS = { q: [-0.8, 0.45, -1], front: [0, 0.05, -1], side: [-1, 0.1, 0], back: [0.6, 0.4, 1], top: [0.1, 1, -0.15], close: [-0.8, 0.5, -1, 0.42], under: [-0.6, -0.5, -1] };
mkdirSync(out, { recursive: true });
const vite = await createServer({ configFile: false, root: process.cwd(), server: { port: 0 }, logLevel: "error", optimizeDeps: { include: ["three"] } });
await vite.listen();
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const p = await b.newPage({ viewport: { width: 960, height: 600 } });
p.on("pageerror", (e) => console.log("ERR", String(e))); p.on("console", (m) => { if (m.type() === "error" || (m.type() === "warning" && !/GPU stall/.test(m.text()))) console.log(m.text().slice(0, 600)); });
await p.goto(`http://localhost:${vite.httpServer.address().port}/gallery.html`);
await p.waitForFunction(() => window.ready, null, { timeout: 40000 });
for (const a of args.filter((x) => !x.startsWith("--"))) {
  const [nm, view = "q", burn = "0", hide = ""] = a.split(":"), [name, only = ""] = nm.split("@");
  const v = VIEWS[view] ?? view.split(",").map(Number);
  await p.evaluate(([n, v, k, h, o]) => window.show(n, v, k, h, o), [name, v, +burn, hide.split(","), only.split(",").filter(Boolean)]);
  const f = `${out}/${name}${only && "-" + only}-${VIEWS[view] ? view : "v" + view.replace(/[^0-9]/g, "").slice(0, 8)}.png`; await p.screenshot({ path: f }); console.log(f);
}
await b.close(); await vite.close();
