// play.mjs — builds the game if needed, serves it on this machine only, opens the browser.
import { createServer } from "node:http"; import { readFile } from "node:fs/promises"; import { existsSync } from "node:fs"; import { execSync, spawn } from "node:child_process"; import { join, extname, dirname, normalize, sep } from "node:path"; import { fileURLToPath } from "node:url";
const engine = join(dirname(fileURLToPath(import.meta.url)), "engine"), dist = join(engine, "dist"), run = (c) => execSync(c, { cwd: engine, stdio: "inherit" });
if (!existsSync(join(dist, "index.html"))) { if (!existsSync(join(engine, "node_modules"))) run("npm ci --no-audit --no-fund"); run("npm run build"); }
const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".woff2": "font/woff2", ".woff": "font/woff" };
const s = createServer(async (q, r) => { const p = normalize(join(dist, decodeURIComponent(new URL(q.url, "http://x").pathname))); try { if (p !== dist && !p.startsWith(dist + sep)) throw 0; const f = p.endsWith(sep) ? join(p, "index.html") : p, b = await readFile(f); r.writeHead(200, { "content-type": T[extname(f)] ?? "application/octet-stream" }); r.end(b); } catch { r.writeHead(404); r.end(); } });
s.listen(+(process.env.PORT ?? 0), "127.0.0.1", () => {
  const url = `http://localhost:${s.address().port}/`; console.log(`\nStarfighter runs at ${url}\nClose this window to stop it.`);
  if (process.env.NO_OPEN) return;
  const [c, a] = process.platform === "win32" ? ["cmd", ["/c", "start", "", url]] : process.platform === "darwin" ? ["open", [url]] : ["xdg-open", [url]];
  spawn(c, a, { stdio: "ignore", detached: true }).on("error", () => {}).unref();
});
