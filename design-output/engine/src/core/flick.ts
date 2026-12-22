// flick.ts — what a thumb means on the power triangle's stick, read from how the stick moves. No click needed:
//   - pushed somewhere and let go: that point is taken. The spring brings the stick back far quicker than a thumb
//     moves it, so letting go can be told from moving. Moved back slowly: nothing is taken;
//   - flicked to the rim: the corner in that direction, at once, without waiting for the way back. Moved on along the
//     rim after that, it is a point like any other, taken when let go.
// Pure: positions and times in, choices out (tools/flick.ts tests it at several frame rates).

export interface FlickSet {
  /** From the middle to the rim within this (ms): a flick. */ out: number;
  /** From where it was held to the middle within this (ms): let go. */ back: number;
}
export type Taken = { x: number; y: number; corner: boolean } | null;
interface At { t: number; x: number; y: number; r: number }

const REST = 0.2, START = 0.32, RIM = 0.88;
/** Several fast frames can show one position of the stick, and a passing swing crosses the middle: it has to stay (ms). */
const STAY = 26, LOOK = 260;
const turnOf = (x: number, y: number) => (Math.atan2(x, -y) * 180) / Math.PI; // clockwise from up
const apart = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
/** The nearest corner (0 drives, up; 120 weapons; 240 shields), or null in the middle of a side: there nobody means one. */
export function cornerOf(x: number, y: number): number | null { const a = turnOf(x, y); for (const c of [0, 120, 240]) if (apart(a, c) <= 42) return c; return null; }

export class Flick {
  private past: At[] = [];
  private out = false; // the stick is away from the middle, and it counts
  private off = false; private offTill = 0; // does not count until it has been at rest
  private left = 0; private since = 0; // when it left the middle
  private land: { t: number; turn: number; corner: number } | null = null; // the corner it was flicked to
  private home = 0; // since when it has been back in the middle
  private quietTill = 0;

  /** The click, or anything else that ends it: what the stick does until it has rested means nothing. */
  cancel(now: number) { this.off = true; this.offTill = now + 140; this.out = false; this.land = null; this.home = 0; }

  /** One look at the stick: x right, y down, 1 = fully pushed. Returns the point just taken, if there is one. */
  step(t: number, x: number, y: number, set: FlickSet): Taken {
    const r = Math.hypot(x, y); if (r > 1) { x /= r; y /= r; }
    const at: At = { t, x, y, r: Math.min(1, r) }, p = this.past; p.push(at);
    while (p.length > 2 && p[0].t < t - LOOK) p.shift();
    if (this.off) { if (at.r < REST && t >= this.offTill) this.off = false; return null; }
    if (!this.out) {
      if (at.r < REST) this.left = t; // the last moment in the middle
      // the spring swings past the middle: right after letting go only a real push counts
      if (at.r < (t < this.quietTill ? 0.6 : START)) return null;
      this.out = true; this.home = 0; this.land = null; this.since = this.left;
    }
    // flicked: at the rim in no time
    // (in the middle at one look and at the rim at the next is a flick too, however long that one frame took)
    if (!this.land && at.r >= RIM && (t - this.left <= set.out || (p.length > 1 && p[p.length - 2].t === this.left))) {
      const c = cornerOf(x, y);
      if (c !== null) { this.land = { t, turn: turnOf(x, y), corner: c }; this.left = -1e9; return corner(c); }
    }
    if (at.r >= RIM && !this.land) this.left = -1e9; // arrived: from now on it is held, not flicked
    if (this.land && at.r > 0.6) {
      if (t - this.land.t < 70) this.land.turn = turnOf(x, y); // still arriving
      else if (apart(turnOf(x, y), this.land.turn) > 22) this.land = null; // moved on: now it is a point
    }
    if (at.r >= REST) { this.home = 0; return null; }
    if (!this.home) this.home = t;
    if (t - this.home < STAY) return null;
    // back in the middle, and it stays there
    const was = this.land, whole = this.home - this.since; this.out = false; this.land = null; this.left = t; this.quietTill = t + 110;
    if (was) return null; // the flick has already said it
    const q = this.letGo(set), c = q && whole <= set.out + 50 && Math.hypot(q.x, q.y) > 0.6 ? cornerOf(q.x, q.y) : null;
    return c === null ? q : corner(c); // out and back in no time: a flick whose furthest point fell between two frames
  }

  /** Where it was held before the spring took it; null if the thumb brought it back. */
  private letGo(set: FlickSet): Taken {
    const p = this.past, end = p.findIndex((q) => q.t === this.home), top = Math.max(...p.slice(0, end).map((q) => q.r));
    if (end < 1 || top < START) return null;
    let i = end - 1; while (i > 0 && p[i].r < top * 0.85) i--;
    if (p[end].t - p[i].t > set.back && end - i > 1) return null;
    let best = p[i]; for (let j = i; j >= 0 && p[j].t > p[i].t - 45; j--) if (p[j].r > best.r) best = p[j]; // not the first bit of the way back
    return { x: best.x, y: best.y, corner: false };
  }

  /** What the triangle shows meanwhile: the stick's place, or the corner it was flicked to. */
  get shown(): Taken {
    if (!this.out) return null;
    if (this.land) return corner(this.land.corner);
    const q = this.past[this.past.length - 1]; return { x: q.x, y: q.y, corner: false };
  }
}
const corner = (c: number): Taken => ({ x: Math.sin((c * Math.PI) / 180), y: -Math.cos((c * Math.PI) / 180), corner: true });
