import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  server: { host: true, open: !process.env.CI && !process.env.NO_OPEN },
  build: { target: "es2020", chunkSizeWarningLimit: 2000 },
});
