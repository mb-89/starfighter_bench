import { fileURLToPath } from "node:url";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { defineConfig } from "vite";
import base from "./vite.config.ts";
// The explosion workshop (docs/EXPLOSIONS.md): a page of its own. npm run explosions builds it into .cache/explosions, with the
// few hulls it shows in a file of their own.
const js = { entryFileNames: "js/[name].js", chunkFileNames: "js/[name].js", assetFileNames: "js/[name][extname]" }, dir = ".cache/explosions";
const hulls = { name: "hulls", closeBundle() { const f = JSON.parse(readFileSync("public/fleet/fleet.json", "utf8")), keep = ["swarmer", "interceptor", "gunship", "frigate", "carrier"]; f.models = Object.fromEntries(keep.map((k) => [k, f.models[k]])); mkdirSync(dir, { recursive: true }); writeFileSync(`${dir}/hulls.json`, JSON.stringify(f)); } };
export default defineConfig({ ...base, publicDir: false, plugins: [hulls], worker: { format: "es", rollupOptions: { output: js } }, build: { ...base.build, outDir: dir, emptyOutDir: true, rollupOptions: { input: { index: fileURLToPath(new URL("./explosions.html", import.meta.url)) }, output: { ...js, manualChunks: (id: string) => (id.includes("node_modules/three") ? "three" : undefined) } } } });
