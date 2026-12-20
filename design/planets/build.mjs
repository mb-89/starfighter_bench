// One-file build: the page, its scripts and PROPOSAL.md in a single HTML file
// that opens straight from disk (file://), no server needed.
//   node build.mjs   ->  dist/starfighter-planets.html
// Uses the esbuild that the engine already installs (run `npm ci` in engine/ once).
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const here = dirname(fileURLToPath(import.meta.url));
const esbuild = createRequire(join(here, "../../engine/package.json"))("esbuild");

const out = await esbuild.build({
  stdin: { contents: 'import "./src/app.js";\nimport "./src/doc.js";\n', resolveDir: here, loader: "js" },
  bundle: true,
  format: "iife",
  write: false,
  target: "es2020",
  legalComments: "none",
});
const js = out.outputFiles[0].text;
const md = await readFile(join(here, "PROPOSAL.md"), "utf8");
let html = await readFile(join(here, "index.html"), "utf8");
const safe = (s) => s.replace(/<\/script/gi, "<\\/script");
const scripts = /<script type="module" src="\.\/src\/app\.js"><\/script>\s*<script type="module" src="\.\/src\/doc\.js"><\/script>/;
if (!scripts.test(html)) throw new Error("index.html: the two module script tags were not found");
html = html.replace(scripts, () =>
  `<script type="text/markdown" id="proposal-md">${safe(md)}</script>\n<script>\n${safe(js)}</script>`);
await mkdir(join(here, "dist"), { recursive: true });
const file = join(here, "dist", "starfighter-planets.html");
await writeFile(file, html);
console.log(file, `${(html.length / 1024).toFixed(0)} KB`);
