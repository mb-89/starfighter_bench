import { defineConfig } from "vite";

export default defineConfig({
  base: "./", // relative asset paths, so the build runs from any folder or host
  server: { host: true, open: false },
  build: { target: "es2020", chunkSizeWarningLimit: 1200 },
});
