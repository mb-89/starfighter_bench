// Turns the Vite build into ONE self-contained file (play.html) that runs from
// a double-click with no server and no installs: every script is inlined.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const dist = new URL("../dist/", import.meta.url).pathname;
let html = readFileSync(join(dist, "index.html"), "utf8");
html = html.replace(/<script type="module" crossorigin src="([^"]+)"><\/script>/g, (_, src) => {
  const js = readFileSync(join(dist, src.replace(/^\.?\//, "")), "utf8").replace(/<\/script/gi, "<\\/script");
  return `<script type="module">${js}</script>`;
});
html = html.replace(/<link rel="stylesheet" crossorigin href="([^"]+)">/g, (_, href) => `<style>${readFileSync(join(dist, href.replace(/^\.?\//, "")), "utf8")}</style>`);
if (/src="\.?\/?assets\//.test(html)) throw new Error("an asset was not inlined");
const out = new URL("../play.html", import.meta.url).pathname;
writeFileSync(out, html);
console.log(`play.html written (${(html.length / 1024).toFixed(0)} KB), assets inlined: ${readdirSync(join(dist, "assets")).length}`);
