import { defineConfig } from "vite";

// base "./" keeps every asset path relative, so the built game runs from any
// folder or static host (double-clicked dist, a sub-path, an embedded frame).
export default defineConfig({
  base: "./",
  server: { host: true, open: true },
  build: { target: "es2020", chunkSizeWarningLimit: 1500 },
  // three ships as plain ES modules: serving them as-is keeps the dev server from
  // re-bundling (and reloading the page) the first time an addon is imported
  optimizeDeps: { exclude: ["three"] },
  test: { include: ["tests/**/*.test.ts"], environment: "node" },
});
