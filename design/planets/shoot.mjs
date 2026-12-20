// Headless check: serve this folder, render every example at hour t, save PNGs.
//   node shoot.mjs [t] [--size=480] [--only=Name,Name] [--focus=Name] [--sheet]
// PNGs go to out/ (git-ignored).
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = Object.fromEntries(args.filter((a) => a.startsWith("--")).map((a) => { const [k, v] = a.slice(2).split("="); return [k, v ?? true]; }));
const t = +(args.find((a) => !a.startsWith("--")) ?? 30);
const size = +(opt.size ?? 480);
const types = { ".html": "text/html", ".js": "text/javascript", ".md": "text/markdown", ".mjs": "text/javascript" };
const srv = createServer(async (req, res) => {
  try {
    const p = join(here, decodeURIComponent(new URL(req.url, "http://x").pathname));
    const body = await readFile(p);
    res.writeHead(200, { "content-type": types[extname(p)] || "application/octet-stream" });
    res.end(body);
  } catch { res.writeHead(404); res.end(); }
}).listen(0);
const port = srv.address().port;
await mkdir(join(here, "out"), { recursive: true });
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 3 * (size + 18) + 64, height: 1400 }, deviceScaleFactor: 1 });
const logs = [];
page.on("console", (m) => logs.push(m.text()));
page.on("pageerror", (e) => logs.push("pageerror: " + e.message));
await page.addStyleTag?.({ content: "" }).catch(() => {});
await page.goto(`http://localhost:${port}/index.html?still&t=${t}`);
await page.waitForFunction(() => window.__planets, null, { timeout: 300000 }).catch(() => {});
console.log("status:", await page.evaluate(() => document.getElementById("status").textContent + " " + (document.getElementById("fail").hidden ? "" : document.getElementById("fail").textContent)));
if (logs.length) console.log(logs.join("\n"));
const only = opt.only ? String(opt.only).split(",") : null;
if (opt.measure) {
  // node shoot.mjs --measure="Name|Name" --w=800 --h=500: what each part costs in that view
  for (const name of String(opt.measure).split("|")) {
    const i = await page.evaluate((n) => window.__planets.items.findIndex((x) => x.spec.name === n), name);
    const res = await page.evaluate(([i, t, w, h]) => { window.__planets.clock.t = t; return window.__planets.measure(i, w, h); }, [i, t, +(opt.w ?? 800), +(opt.h ?? 500)]);
    console.log(JSON.stringify(res));
  }
} else if (opt.focus) {
  await page.setViewportSize({ width: +(opt.w ?? 1280) + 380, height: +(opt.h ?? 800) });
  const i = await page.evaluate((n) => window.__planets.items.findIndex((x) => x.spec.name === n), opt.focus);
  const t0 = Date.now();
  if (opt.set) await page.evaluate(([i, set]) => { const P = window.__planets; P.items[i] = { ...P.items[i], ...P.build(Object.assign({}, P.items[i].spec, set)) }; }, [i, JSON.parse(opt.set)]);
  await page.evaluate(([i, t]) => { window.__planets.clock.t = t; window.__planets.focus(i); }, [i, t]);
  const f = join(here, "out", `focus-${opt.focus}-${opt.tag ?? t}.png`);
  await page.locator("#focus canvas").screenshot({ path: f });
  console.log(f, `${Date.now() - t0} ms`);
} else {
  await page.addStyleTag({ content: `#grid{grid-template-columns:repeat(3, ${size}px)!important}` });
  const n = await page.evaluate(() => window.__planets.items.length);
  for (let i = 0; i < n; i++) {
    const name = await page.evaluate((i) => window.__planets.items[i].spec.name, i);
    if (only && !only.includes(name)) continue;
    const t0 = Date.now();
    await page.evaluate(([i, t]) => {
      const P = window.__planets, it = P.items[i];
      it.canvas.width = it.canvas.getBoundingClientRect().width | 0;
      it.canvas.height = it.canvas.width;
      P.renderOne(i, t);
    }, [i, t]);
    if (!opt.sheet) {
      const f = join(here, "out", `${name}-${t}.png`);
      await page.locator(".tile canvas").nth(i).screenshot({ path: f });
      console.log(f, `${Date.now() - t0} ms`);
    } else console.log(name, `${Date.now() - t0} ms`);
  }
  if (opt.sheet) {
    const f = join(here, "out", `sheet-${t}.png`);
    await page.locator("#grid").screenshot({ path: f });
    console.log(f);
  }
}
if (logs.length) console.log(logs.join("\n"));
await browser.close();
srv.close();
