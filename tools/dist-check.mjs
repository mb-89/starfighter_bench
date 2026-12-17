#!/usr/bin/env node
// dist-check.mjs — does the BUILT game survive being hosted the hard way?
//
//   npm run build && node tools/dist-check.mjs [--out shots/dist]
//
// It serves dist/ as plain static files from a sub-folder (so absolute asset paths
// would break), behind a Content-Security-Policy that forbids every other host (so
// a stray CDN font or script would break), inside an <iframe sandbox="allow-scripts">
// (an opaque origin: localStorage, sessionStorage and the Gamepad API throw there).
// That is how embedding hosts treat a page — and the game must boot, fly and draw
// with nothing in the console. One screenshot is saved for a look.
//
// Needs Playwright with a Chromium build (not a dependency of the game itself).
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
const i = process.argv.indexOf("--out");
const out = resolve(root, i >= 0 ? process.argv[i + 1] : "shots/dist");

if (!existsSync(join(dist, "index.html"))) {
  console.error("dist/index.html is missing — run: npm run build");
  process.exit(2);
}
let chromium;
try {
  ({ chromium } = require("playwright"));
} catch {
  console.error("Playwright is not installed. Run: npm i -D playwright && npx playwright install chromium");
  process.exit(2);
}

const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".woff2": "font/woff2", ".woff": "font/woff", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml",
  ".json": "application/json", ".ico": "image/x-icon", ".map": "application/json",
};
const CSP = "default-src 'self' 'unsafe-inline' 'unsafe-eval' data: blob:"; // nothing from anywhere else
const PREFIX = "/hosted/somewhere/deep/";
const requests = [];
const server = createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname === "/") {
    res.writeHead(200, { "content-type": TYPES[".html"] });
    res.end(`<!doctype html><html><body style="margin:0;background:#000">
<iframe id="game" sandbox="allow-scripts" src="${PREFIX}index.html?demo&seed=7&mute"
  style="border:0;width:100vw;height:100vh;display:block"></iframe></body></html>`);
    return;
  }
  requests.push(url.pathname);
  if (!url.pathname.startsWith(PREFIX)) { res.writeHead(404); res.end("outside the hosted folder"); return; }
  const rel = normalize(decodeURIComponent(url.pathname.slice(PREFIX.length)) || "index.html");
  const file = join(dist, rel);
  if (!file.startsWith(dist) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); res.end("not found"); return; }
  res.writeHead(200, {
    "content-type": TYPES[extname(file)] ?? "application/octet-stream",
    "content-security-policy": CSP,
    "access-control-allow-origin": "*", // a sandboxed frame has no origin of its own
  });
  res.end(readFileSync(file));
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const base = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch({ args: ["--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const problems = [];
page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
page.on("console", (m) => { if (m.type() === "error") problems.push(`console: ${m.text()}`); });
page.on("requestfailed", (r) => problems.push(`request failed: ${r.url()} (${r.failure()?.errorText ?? "?"})`));
page.on("response", (r) => { if (r.status() >= 400) problems.push(`HTTP ${r.status()}: ${r.url()}`); });

const results = [];
const check = (name, ok, detail = "") => {
  results.push(ok);
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${detail ? "  — " + detail : ""}`);
};

try {
  await page.goto(base, { waitUntil: "load" });
  const frame = page.frames().find((f) => f.url().includes(PREFIX));
  check("the page loads inside a sandboxed frame", !!frame);
  await frame.waitForFunction(() => window.__sf && window.__sf.ready, null, { timeout: 120000 });
  const walled = await frame.evaluate(() => {
    let storage = "open";
    try { window.localStorage.getItem("x"); } catch { storage = "blocked"; }
    return { storage, origin: window.origin };
  });
  check("the frame really is walled off", walled.storage === "blocked" && walled.origin === "null", `storage ${walled.storage}, origin ${walled.origin}`);
  const a = await frame.evaluate(() => ({ tick: window.__sf.world.tick, mode: window.__sf.world.mission.mode }));
  await page.waitForTimeout(4000);
  const b = await frame.evaluate(() => ({
    tick: window.__sf.world.tick,
    canvas: (() => { const c = document.querySelector("#app canvas"); return c ? `${c.width}x${c.height}` : "none"; })(),
    hud: document.getElementById("hud").innerText.replace(/\s+/g, " ").slice(0, 80),
    fonts: [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family.replace(/"/g, "")),
  }));
  check("the sim is running", b.tick > a.tick && a.mode !== "title", `tick ${a.tick} → ${b.tick}`);
  check("WebGL is drawing", b.canvas !== "none", `canvas ${b.canvas}`);
  check("the HUD is up", b.hud.length > 0, JSON.stringify(b.hud));
  check("its own fonts loaded (bundled, not fetched from elsewhere)", b.fonts.length > 0, [...new Set(b.fonts)].join(", "));
  const stray = requests.filter((r) => !r.startsWith(PREFIX));
  check("every request stayed inside the hosted folder", stray.length === 0, stray.slice(0, 3).join(", "));
  mkdirSync(dirname(out), { recursive: true });
  await page.screenshot({ path: `${out}.png` });
  console.log(`  ${out}.png`);
  for (const p of problems) console.log(`  !! ${p}`);
  check("nothing in the console, no failed request", problems.length === 0);
} catch (e) {
  console.log(` FAIL  ${e.message.split("\n")[0]}`);
  for (const p of problems) console.log(`  !! ${p}`);
  results.push(false);
} finally {
  await browser.close();
  server.close();
}
const bad = results.filter((r) => !r).length;
console.log(`\n${results.length - bad}/${results.length} checks passed`);
process.exit(bad ? 1 : 0);
