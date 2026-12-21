// sound.ts — measure every sound offline: npm run test:sound. Peak, loudness, how much of it is
// under 120 Hz (the weight), where its energy sits, clicks at loop ends, and the cost to compute.
import { JOBS } from "../src/systems/audio/render.ts";
import { KIT } from "../src/systems/audio/kit.ts";
import { filt, peak, SR } from "../src/systems/audio/dsp.ts";
let total = 0, bad = 0;
const only = process.argv.slice(2), HEAVY = ["boom", "bigBoom", "breach", "coreDeath", "giant", "flak", "hullHit", "crash", "rail", "dead", "shot", "shotBig", "overload", "m.level.ground", "m.boss.ground", "m.escape.run"];
for (const j of JOBS) {
  const id = j.key.replace(/\.\d$/, ""); if (only.length && !only.includes(id)) continue; if (/\.[1-9]$/.test(j.key)) continue;
  const t0 = performance.now(), ch = j.run(), ms = performance.now() - t0; total += ms;
  const b = ch[0], n = b.length, e = (x: Float32Array) => x.reduce((a, v) => a + v * v, 0), E = e(b) || 1;
  const low = e(filt(b.slice(), "lp", 120)) / E, hi = e(filt(b.slice(), "hp", 4000)) / E, head = Math.min(n, Math.round(0.25 * SR)), loud = 10 * Math.log10(e(b.subarray(0, head)) / head + 1e-12);
  const nan = b.some((v) => !Number.isFinite(v)), dc = b.reduce((a, v) => a + v, 0) / n, loop = KIT.find((r) => r.id === id)?.loop || j.key.startsWith("m."), seam = loop ? Math.abs(b[0] - b[n - 1]) : 0;
  const err = [nan && "NaN", peak(b) > 1.001 && "over", Math.abs(dc) > 0.02 && "dc", seam > 0.12 && "seam", HEAVY.includes(id) && low < 0.25 && "thin"].filter(Boolean); if (err.length) bad++;
  console.log(`${j.key.padEnd(16)} ${(n / SR).toFixed(2).padStart(5)}s ${ch.length}ch peak ${peak(b).toFixed(2)} loud ${loud.toFixed(1).padStart(6)} dB  <120Hz ${(low * 100).toFixed(0).padStart(3)}%  >4k ${(hi * 100).toFixed(0).padStart(3)}%  ${ms.toFixed(0).padStart(4)}ms ${err.join(" ")}`);
}
console.log(`${Math.round(total)} ms in all (one variant each)`);
console.log(`BENCH_RESULT ${JSON.stringify({ name: "sound", ok: bad === 0, detail: `${bad} sounds out of bounds` })}`);
process.exit(bad ? 1 : 0);
