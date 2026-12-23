// bake.mjs — node tools/handling/bake.mjs "fly.in=0.03,glide.out=0.09": makes numbers the ones in the code; what they were goes into "before" (handling.ts), if it is not there yet.
import { readFileSync, writeFileSync } from "node:fs";
const D = "src/sim/mission/", H = D + "handling.ts"; let h = readFileSync(H, "utf8"); const at = h.indexOf('id: "before"'), had = h.slice(at);
for (const q of process.argv[2].split(",")) {
  const [k, v] = q.split("="), f = D + (k.startsWith("glide.") ? "glide.ts" : "flight.ts"), s = readFileSync(f, "utf8"), r = new RegExp(`(id: "${k.replace(".", "\\.")}".*? def: )([\\d.]+)`), m = r.exec(s); if (!m) throw new Error(`no number ${k}`);
  if (+m[2] === +v) continue; if (!had.includes(`"${k}"`)) h = h.replace(/(id: "before"[\s\S]*?set: \{)/, `$1\n    "${k}": ${+m[2]},`); writeFileSync(f, s.replace(r, `$1${+v}`)); console.log(`${k}: ${m[2]} → ${+v}`);
}
writeFileSync(H, h);
