// Small helpers shared by the runner and the collectors. Node standard library only.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { createRequire } from "node:module";

/** Run a shell command; never throws. Returns { code, ms, out } (out = stdout+stderr, last 20 kB). */
export function sh(cmd, { cwd, timeoutMs = 10 * 60_000, env } = {}) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const child = spawn(cmd, { cwd, shell: true, env: { ...process.env, CI: "1", ...env } });
    let out = "";
    const keep = (b) => { out += b.toString(); if (out.length > 40_000) out = out.slice(-20_000); };
    child.stdout.on("data", keep);
    child.stderr.on("data", keep);
    const timer = setTimeout(() => { out += `\n[bench] timeout after ${timeoutMs} ms`; child.kill("SIGKILL"); }, timeoutMs);
    child.on("close", (code) => { clearTimeout(timer); resolve({ code: code ?? -1, ms: Date.now() - t0, out: out.replace(/\x1b\[[0-9;]*[A-Za-z]/g, "").slice(-20_000) }); });
  });
}

export const tail = (s, n = 15) => String(s ?? "").trimEnd().split("\n").slice(-n).join("\n");

export function readJson(file, fallback = null) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return fallback; }
}

export function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
}

/** Recursively list files under dir (relative paths), skipping heavy folders. */
export function walk(dir, skip = ["node_modules", ".git", "dist", ".bench-work"]) {
  const out = [];
  const rec = (d) => {
    let entries = [];
    try { entries = fs.readdirSync(path.join(dir, d), { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (skip.includes(e.name)) continue;
      const rel = d ? `${d}/${e.name}` : e.name;
      if (e.isDirectory()) rec(rel); else out.push(rel);
    }
  };
  rec("");
  return out;
}

export function dirBytes(dir) {
  let total = 0;
  for (const f of walk(dir, [])) total += fs.statSync(path.join(dir, f)).size;
  return total;
}

const MIME = {
  ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg",
  ".webp": "image/webp", ".woff": "font/woff", ".woff2": "font/woff2", ".wasm": "application/wasm",
  ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".wav": "audio/wav", ".glb": "model/gltf-binary", ".txt": "text/plain",
};

/** Serve a folder statically on a free port. Returns { url, close }. */
export function serveDir(root) {
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (p.endsWith("/")) p += "index.html";
    const file = path.join(root, path.normalize(p));
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "content-type": MIME[path.extname(file)] ?? "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => {
    resolve({ url: `http://127.0.0.1:${server.address().port}/`, close: () => new Promise((r) => server.close(r)) });
  }));
}

/** Load Playwright if it is installed anywhere Node can find it; null otherwise. */
export function loadPlaywright() {
  const require = createRequire(import.meta.url);
  for (const name of ["playwright", "@playwright/test"]) {
    try { return require(name); } catch { /* try next */ }
  }
  try { return createRequire(path.join(process.cwd(), "noop.js"))("playwright"); } catch { return null; }
}
