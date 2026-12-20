import { defineConfig } from "vite";

// Readable output, no hashes. three.js and replicad are not bundled: the page
// maps them to jsdelivr (pinned versions), so an update only carries our files.
// Model files (public/models) are plain JS the page imports at run time.
export default defineConfig({
  base: "./",
  server: { host: true },
  build: {
    target: "es2020",
    outDir: "dist",
    minify: false,
    modulePreload: { polyfill: false },
    rollupOptions: {
      external: ["three", /^three\/addons\//, "replicad"],
      output: { entryFileNames: "js/[name].js", chunkFileNames: "js/[name].js", assetFileNames: "js/[name][extname]" },
    },
  },
});
