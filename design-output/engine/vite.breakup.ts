import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import base from "./vite.config.ts";
// The break-up demo (docs/DESTRUCTION-AND-CAD.md): a page of its own. npm run breakup builds it into .cache/breakup.
const js = { entryFileNames: "js/[name].js", chunkFileNames: "js/[name].js", assetFileNames: "js/[name][extname]" };
export default defineConfig({ ...base, publicDir: false, build: { ...base.build, target: "es2022", outDir: ".cache/breakup", emptyOutDir: true, rollupOptions: { input: { index: fileURLToPath(new URL("./breakup.html", import.meta.url)) }, output: { ...js, manualChunks: (id: string) => (id.includes("node_modules/three") ? "three" : undefined) } } } });
