// pack.ts — whole numbers packed tight: each is guessed from its neighbours, and only how far the guess was off is written, bit
// by bit, with chances that learn as they go (a binary range coder, as in LZMA). tools/terrain/pack.ts writes, terrain.ts reads.
const TOP = 0x1000000;
/** Reads and writes with the same code: `bit(slot, b)` gives b back when it writes, and the bit when it reads. */
export class Coder {
  private p = new Uint16Array(1 << 14).fill(1024); private low = 0; private range = 0xffffffff; private code = 0; private at = 0; private cache = 0; private more = 1; readonly out: number[] = [];
  constructor(private from: Uint8Array | null) { if (from) for (let i = 0; i < 4; i++) this.code = ((this.code << 8) | from[this.at++]) >>> 0; }
  private shift() { if (this.low < 0xff000000 || this.low > 0xffffffff) { const c = this.low > 0xffffffff ? 1 : 0; let v = this.cache; do { this.out.push((v + c) & 255); v = 255; } while (--this.more); this.cache = Math.floor(this.low / TOP) & 255; } this.more++; this.low = (this.low % TOP) * 256; }
  bit(slot: number, b = 0): number {
    const P = this.p[slot], mid = Math.floor(this.range / 2048) * P;
    if (this.from ? this.code < mid : !b) { b = 0; this.range = mid; this.p[slot] = P + ((2048 - P) >> 5); } else { b = 1; if (this.from) this.code -= mid; else this.low += mid; this.range -= mid; this.p[slot] = P - (P >> 5); }
    while (this.range < TOP) { this.range *= 256; if (this.from) this.code = this.code * 256 + (this.from[this.at++] ?? 0); else this.shift(); } return b;
  }
  /** A whole number, small ones short; ctx: which of 64 kinds of place it is from. */
  num(ctx: number, v = 0): number {
    const s = ctx * 64; if (!this.bit(s, v ? 1 : 0)) return 0; const neg = this.bit(s + 1, v < 0 ? 1 : 0), m = Math.abs(v); let e = 0; while (e < 24 && this.bit(s + 2 + e, m >> (e + 1) ? 1 : 0)) e++;
    let r = 1; for (let i = e - 1; i >= 0; i--) r = (r << 1) | this.bit(i >= e - 2 ? s + 28 + Math.min(e, 11) * 3 + (i === e - 1 ? 0 : 1 + (r & 1)) : 16000 + i, (m >> i) & 1); return neg ? -r : r;
  }
  done(): Uint8Array { for (let i = 0; i < 5; i++) this.shift(); return Uint8Array.from(this.out.slice(1)); }
}
/** Heights in 1/16 m, W in a row; finer where it is gentle, coarser on the walls. Changes `h` to what can be read back. Goes on row by row. */
export function* surface(c: Coder, h: Int32Array, W: number): Generator<void, void> {
  const off = new Int32Array(h.length);
  for (let k = 0; k < h.length; k++) {
    const i = k % W, w = i ? h[k - 1] : k >= W ? h[k - W] : 0, n = k >= W ? h[k - W] : w, nw = i && k >= W ? h[k - W - 1] : n, ne = k >= W && i < W - 1 ? h[k - W + 1] : n, ww = i > 1 ? h[k - 2] : w, nn = k >= 2 * W ? h[k - 2 * W] : n;
    const steep = Math.max(Math.abs(w - nw), Math.abs(n - nw), Math.abs(n - ne)), step = steep < 14 ? 1 : steep < 40 ? 2 : steep < 110 ? 4 : 8, guess = Math.round((w + n - nw + (w + w - ww + n + n - nn + ne + w + w + n + n - nw - ww) / 5 - 0) / 2);
    const act = (i ? off[k - 1] : 0) + (k >= W ? off[k - W] + (i < W - 1 ? off[k - W + 1] : 0) : 0), ctx = Math.min(15, act < 4 ? act : 2 + Math.floor(Math.log2(act) * 1.5)) + 16 * Math.floor(Math.log2(step)), q = c.num(ctx, Math.round((h[k] - guess) / step)); h[k] = guess + q * step; off[k] = Math.abs(q); if (i === W - 1) yield;
  }
}
/** Small numbers (0 … 255) that change seldom, W in a row. */
export function patches(c: Coder, v: Uint8Array, W: number): void { for (let k = 0; k < v.length; k++) { const w = k % W ? v[k - 1] : 0, n = k >= W ? v[k - W] : 0, d = Math.abs(w - n); v[k] = Math.max(0, (w + n) >> 1) + c.num(Math.min(7, d) + 8 * Math.min(3, w), v[k] - ((w + n) >> 1)); } }
export const bytes = (s: string): Uint8Array => { const b = atob(s), o = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i); return o; };
