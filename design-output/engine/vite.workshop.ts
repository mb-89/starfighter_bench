import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import base from "./vite.config.ts";
// The track workshop (docs/TRACKS.md): a page of its own. npm run workshop builds it into .cache/workshop.
const js = { entryFileNames: "js/[name].js", chunkFileNames: "js/[name].js", assetFileNames: "js/[name][extname]" };
export default defineConfig({ ...base, publicDir: false, worker: { format: "es", rollupOptions: { output: js } }, build: { ...base.build, outDir: ".cache/workshop", emptyOutDir: true, rollupOptions: { input: { index: fileURLToPath(new URL("./workshop.html", import.meta.url)) }, output: { ...js, manualChunks: (id: string) => (id.includes("node_modules/three") ? "three" : undefined) } } } });
