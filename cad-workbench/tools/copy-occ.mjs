// copy-occ.mjs — put OpenCascade's WebAssembly (23 MB) where the page finds it:
// public/occ/, so `vite` serves it and the build copies it into dist/occ/.
// On claude.ai the page cannot fetch it from the CDN, so it ships as the
// artifact's own file.
import { copyFile, mkdir, stat } from "node:fs/promises";
const src = new URL("../node_modules/replicad-opencascadejs/dist/replicad_single.wasm", import.meta.url);
const dst = new URL("../public/occ/replicad_single.wasm", import.meta.url);
await mkdir(new URL("../public/occ/", import.meta.url), { recursive: true });
const same = await stat(dst).then((d) => stat(src).then((s) => s.size === d.size), () => false);
if (!same) await copyFile(src, dst);
console.log(`occ: public/occ/replicad_single.wasm ${same ? "already there" : "copied"}`);
