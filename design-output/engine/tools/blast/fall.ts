// fall.ts — how the pieces of a broken ship fly: straight on in space; in air slowed, falling, and lying still on the ground.
// Checks it without a picture. npm run test:fall
import { readFileSync } from "node:fs";
import { piece, plan, type Medium, type Notes, type V3 } from "../../src/systems/wreck/motion.ts";
import { pieceAt, type Piece } from "../../src/systems/blast/types.ts";
let bad = 0; const say = (ok: boolean, t: string) => { if (!ok) bad++; console.log(ok ? "ok  " : "BAD ", t); }, H = 60, G: V3 = [0, -9.81, 0], len = (a: V3) => Math.hypot(...a);
const air: Medium = { air: 1, down: G, floor: (p) => p[1] + H }, open: Medium = { air: 1, down: G };
for (const name of ["interceptor", "swarmer", "gunship", "frigate"]) {
  const f = JSON.parse(readFileSync(`public/fleet/wrecks/${name}.json`, "utf8")).models[name], N = f.notes as Notes, S = f.scale as number, v: V3 = [12, 6, -80], n = N.pieces.length;
  let straight = 0, jump = 0, below = 0, moving = 0, landed = 0, total = 0, smoke = 0, slower = true, same = true, small = 0, large = 0; const n0 = N.pieces.map((p) => p.mass), I = n0.indexOf(Math.min(...n0)), J = n0.indexOf(Math.max(...n0));
  for (const how of N.ways) for (let seed = 1; seed <= 30; seed++) {
    const s = plan(N, how, seed, S, v, [0.3, 0.1, 1.2]), a = plan(N, how, seed, S, v, [0.3, 0.1, 1.2], air), o = plan(N, how, seed, S, v, [0.3, 0.1, 1.2], open), a2 = plan(N, how, seed, S, v, [0.3, 0.1, 1.2], air), last = Math.max(0, ...s.breaks.map((b) => b.t)) + 0.01;
    for (let i = 0; i < n; i++) {
      // space: after the last break the speed of a body's middle never changes, so a piece's mean speed over whole turns does not either
      const c = s.chain[i][s.chain[i].length - 1]; straight = Math.max(straight, c.k, len(c.down));
      for (const p of [a, o]) for (const b of p.breaks) if (b.t > 0) { const q = piece(p, i, b.t - 1e-6).at, r = piece(p, i, b.t + 1e-6).at; jump = Math.max(jump, len([q[0] - r[0], q[1] - r[1], q[2] - r[2]])); }
      for (const t of [0.7, 2, 5, 11, 20]) { const q = piece(a, i, t); below = Math.max(below, -(q.at[1] + H)); if (JSON.stringify(q) !== JSON.stringify(piece(a2, i, t))) same = false; }
      const e = piece(a, i, 21), body = a.chain[i][a.chain[i].length - 1], low = Math.min(...N.pieces.map((_, j) => (a.chain[j].includes(body) ? piece(a, j, 21).at[1] + H - 0.22 * a.sizes[j] : Infinity))); total++; if (Math.abs(low) < 0.1 * Math.max(...a.sizes) + 0.4) landed++; moving = Math.max(moving, len(e.v));
      { const flat = (q: V3) => Math.hypot(q[0], q[2]), B = (p: typeof s) => p.chain[i][p.chain[i].length - 1], b = B(o); if (flat(b.v) * Math.exp(-b.k * 3) > 0.9 * flat(b.v)) slower = false; }
      // the smoke's formula and the piece's: the same way until it comes down
      const B = a.chain[i][a.chain[i].length - 1], way: Piece = { o: B.x, v: B.v, drag: B.k, size: 1, heat: 0, burn: 1, spin: [0, 0, 0], seed: 0 }, T = Math.min(1.5, B.land - B.t0) * 0.98, x = pieceAt(way, { air: 1, g: 9.81 }, T), b2 = piece({ ...a, mids: a.mids.map(() => B.c) }, i, B.t0 + T).at; smoke = Math.max(smoke, len([x[0] - b2[0], x[1] - b2[1], x[2] - b2[2]]));
    }
    small += o.chain[I][o.chain[I].length - 1].k; large += o.chain[J][o.chain[J].length - 1].k;
  }
  console.log(name); say(straight === 0, "space: nothing slows or pulls a piece"); say(jump < 0.02, `air: no piece jumps when a body breaks (${jump.toExponential(1)} m)`); say(slower, "air: every body has lost over a tenth of its way forward in three seconds"); say(small > large, `air: the smallest piece is slowed more than the largest (${(small / 90).toFixed(2)} and ${(large / 90).toFixed(2)} a second)`);
  say(landed === total && moving < 0.05, `ground, 60 m below: ${landed} of ${total} pieces lie there after 21 s, the fastest at ${moving.toFixed(3)} m/s`); say(below < 0.12 * Math.cbrt(n0.reduce((q, k) => q + k)) * S + 0.6, `ground: a piece's middle is never deeper than ${below.toFixed(1)} m`); say(smoke < 1e-6, `smoke stays on its piece (${smoke.toExponential(1)} m)`); say(same, "the same wreck flies the same way again");
}
process.exit(bad ? 1 : 0);
