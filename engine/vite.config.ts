import { defineConfig } from "vite";

// Stable, readable output: one file per system, no hashes, no minifying.
// three.js is not bundled: index.html maps "three" to jsdelivr (pinned), so a
// publish only carries this project's own files.
export default defineConfig({
  base: "./",
  server: { host: true },
  build: {
    target: "es2020",
    outDir: "dist",
    minify: false,
    modulePreload: { polyfill: false },
    rollupOptions: {
      external: ["three"],
      output: {
        entryFileNames: "js/[name].js",
        chunkFileNames: "js/[name].js",
        assetFileNames: "js/[name][extname]",
        minifyInternalExports: false,
        manualChunks(id) {
          const sys = /src\/systems\/([^/]+)\//.exec(id);
          if (sys) return `sys-${sys[1]}`;
          if (id.includes("/src/forge/")) return "forge";
          if (id.includes("/src/cad/")) return "cad";
          if (id.includes("/src/sim/")) return "sim";
          if (id.includes("/src/render/")) return "render";
          if (id.includes("/src/core/")) return "core";
          return undefined;
        },
      },
    },
  },
});
