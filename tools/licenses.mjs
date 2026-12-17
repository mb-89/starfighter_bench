#!/usr/bin/env node
// licenses.mjs — the built game carries other people's work (three.js and three
// typefaces). Their licences ask that the notice travels with the files, so the
// build writes them, verbatim from node_modules, into public/ — Vite copies that
// folder into dist/ next to the game.
//
//   node tools/licenses.mjs        (npm run build does this first)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const packages = ["three", "@fontsource/b612", "@fontsource/b612-mono", "@fontsource/big-shoulders-stencil-display"];

const rule = "=".repeat(78);
let out = "THIRD-PARTY NOTICES\n\nThis build of Starfighter includes the following works, each under its own licence.\n";
for (const name of packages) {
  const dir = join(root, "node_modules", name);
  const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  const text = readFileSync(join(dir, "LICENSE"), "utf8").trim();
  out += `\n${rule}\n${name} ${pkg.version} — ${pkg.license}\n${rule}\n\n${text}\n`;
}
const file = join(root, "public", "third-party-licenses.txt");
mkdirSync(dirname(file), { recursive: true });
writeFileSync(file, out);
console.log(`${file}  (${packages.length} notices)`);
