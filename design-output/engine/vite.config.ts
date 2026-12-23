import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

// Stable, readable output: one file per system, no hashes, no minifying.
// three.js is bundled as its own file, already minified by its authors: nothing is loaded
// from another server, so the build runs offline.
export default defineConfig({
  base: "./",
  resolve: { alias: [{ find: /^three$/, replacement: fileURLToPath(new URL("./node_modules/three/build/three.module.min.js", import.meta.url)) }] },
  server: { host: true },
  build: {
    target: "es2020",
    outDir: "dist",
    chunkSizeWarningLimit: 4000,
    minify: false,
    modulePreload: { polyfill: false },
    rollupOptions: {
      output: {
        entryFileNames: "js/[name].js",
        chunkFileNames: "js/[name].js",
        assetFileNames: "js/[name][extname]",
        minifyInternalExports: false,
        manualChunks(id) {
          const sys = /src\/systems\/([^/]+)\//.exec(id);
          if (id.includes("node_modules/three")) return "three";
          if (/src\/(render\/(bend|guns|skin|warpwindow)|systems\/level\/(fall|lie|warpburst)|systems\/fx\/batch)\.ts/.test(id)) return "frame"; // what both the picture and its systems stand on
          if (sys) return `sys-${sys[1]}`;
          if (id.includes("/src/forge/")) return "forge";
          if (id.includes("/src/sim/")) return "sim";
          if (id.includes("/src/render/")) return "render";
          if (id.includes("/src/core/")) return "core";
          return undefined;
        },
      },
    },
  },
});
