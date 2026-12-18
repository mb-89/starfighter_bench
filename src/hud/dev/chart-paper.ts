// chart-paper.ts — the paper in a strip-chart recorder: what telemetry.ts writes
// its samples on and draws its lines from. (Not the flight tape — that is
// src/tape.ts, the recorder behind rewind and replay. This paper only follows it.)
//
// One value per pixel column of SIM time, per channel. Recording against sim
// time (not against frames) is what keeps the strips honest: they stand still
// while the game is paused, crawl in slow motion, and a response curve comes out
// the same width on a 60 Hz display as on a 240 Hz one. Frames that land in the
// same column overwrite each other (the newest wins); a frame that skips columns
// rules a straight line across the gap; and a step BACK in time (the rewind key,
// a lap of the replay loop) winds the paper back to that moment instead of
// tearing it off, so a response curve can be scrubbed to and fro.
//
// Everything is allocated once, up front: writing a sample and tracing a channel
// create no garbage, so the recorder can stay on while you chase a hitch.

/** Columns kept per channel (a power of two). A strip is never wider than this many pixels. */
const CAPACITY = 1024;
const MASK = CAPACITY - 1;

// The pen is only ever handed whole numbers. A fraction passed to a canvas call
// is boxed on the way in — a heap number per coordinate, tens of kilobytes a
// frame for strips this wide — and a whole number is not. So curves are traced
// on a grid of sixteenths of a pixel, with the pen scaled to match for the
// length of the call: finer than anyone can see, and free. For the same reason
// a sample is clipped to its box in the pen's numbers, after scaling, not
// against the lo..hi it was handed: choosing between a sample and an argument
// boxes the sample too.
const FINE = 16;
const TO_FINE = 1 / FINE;

type Pen = CanvasRenderingContext2D;

export interface ChartPaper {
  /** The sample being taken: fill it in, then write(). */
  readonly now: Float32Array;
  /** Start afresh: `columns` pixel columns spanning `seconds` of sim time. */
  setup(columns: number, seconds: number): void;
  clear(): void;
  /**
   * Record `now` at the clock's sim time. (The clock is handed over, not its reading: a
   * fraction passed across a call is a heap number too.) An earlier time than the last one
   * winds the paper back to it; a time off either end of what is recorded starts a fresh sheet.
   * False if the paper did not change (the same instant, the same values).
   */
  write(clock: { readonly simTime: number }): boolean;
  /** Add channel `ch` to the current path as a line across a box: `lo`..`hi` runs bottom to top, the newest sample sits on the right edge. */
  line(pen: Pen, ch: number, lo: number, hi: number, x: number, y: number, w: number, h: number): void;
  /** The same line, closed down to the value `base`: a shape to fill. */
  area(pen: Pen, ch: number, lo: number, hi: number, base: number, x: number, y: number, w: number, h: number): void;
  /** Add a small square at the newest sample of channel `ch`: the pen that is drawing the line. */
  tip(pen: Pen, ch: number, lo: number, hi: number, x: number, y: number, w: number, h: number): void;
  /** Add a block `h` tall over every run of columns in which flag channel `ch` is set. */
  flags(pen: Pen, ch: number, x: number, y: number, w: number, h: number): void;
  /** Add a vertical rule at every whole second of sim time. */
  seconds(pen: Pen, x: number, y: number, w: number, h: number): void;
}

export function createChartPaper(channels: number): ChartPaper {
  const data: Float32Array[] = [];
  for (let c = 0; c < channels; c++) data.push(new Float32Array(CAPACITY));
  const now = new Float32Array(channels);
  const last = new Float32Array(channels); // the sample before `now`: the other end of a ruled gap
  let columns = 1;
  let perSecond = 1;
  let head = -1; // absolute index of the newest column; -1 = blank paper
  let filled = 0;

  function clear() {
    head = -1;
    filled = 0;
  }

  return {
    now,
    clear,

    setup(cols, seconds) {
      columns = Math.max(1, Math.min(CAPACITY, Math.floor(cols)));
      perSecond = columns / Math.max(0.1, seconds);
      clear();
    },

    write(clock) {
      const col = Math.floor(clock.simTime * perSecond);
      let changed = false;
      if (head < 0 || col - head >= columns || col <= head - filled) {
        // the first sample, or the clock jumped clean off the paper: a fresh sheet
        head = col;
        filled = 1;
        for (let c = 0; c < channels; c++) data[c][col & MASK] = now[c];
        changed = true;
      } else if (col < head) {
        // a step back along the same flight: everything up to that moment is still on the paper
        filled -= head - col;
        head = col;
        for (let c = 0; c < channels; c++) data[c][col & MASK] = now[c];
        changed = true;
      } else if (col === head) {
        const i = col & MASK;
        for (let c = 0; c < channels; c++) {
          if (data[c][i] !== now[c]) { data[c][i] = now[c]; changed = true; }
        }
      } else {
        const span = col - head;
        for (let k = 1; k <= span; k++) {
          const f = k / span;
          const i = (head + k) & MASK;
          for (let c = 0; c < channels; c++) data[c][i] = last[c] + (now[c] - last[c]) * f;
        }
        filled = Math.min(columns, filled + span);
        head = col;
        changed = true;
      }
      last.set(now);
      return changed;
    },

    line(pen, ch, lo, hi, x, y, w, h) {
      const d = data[ch];
      const n = Math.min(filled, w);
      const k = (h * FINE) / (hi - lo);
      const top = y * FINE, bottom = (y + h) * FINE;
      const newest = (x + w) * FINE - FINE / 2; // a sample sits in the middle of its column
      pen.scale(TO_FINE, TO_FINE);
      for (let i = n - 1; i >= 0; i--) {
        const q = bottom - (d[(head - i) & MASK] - lo) * k;
        const py = Math.round(q < top ? top : q > bottom ? bottom : q);
        if (i === n - 1) pen.moveTo(newest - i * FINE, py);
        else pen.lineTo(newest - i * FINE, py);
      }
      pen.scale(FINE, FINE);
    },

    area(pen, ch, lo, hi, base, x, y, w, h) {
      const d = data[ch];
      const n = Math.min(filled, w);
      if (n < 1) return;
      const k = (h * FINE) / (hi - lo);
      const top = y * FINE, bottom = (y + h) * FINE;
      const newest = (x + w) * FINE - FINE / 2;
      const floor = Math.round(bottom - (base - lo) * k);
      pen.scale(TO_FINE, TO_FINE);
      pen.moveTo((x + w - n) * FINE, floor);
      for (let i = n - 1; i >= 0; i--) {
        const q = bottom - (d[(head - i) & MASK] - lo) * k;
        pen.lineTo(newest - i * FINE, Math.round(q < top ? top : q > bottom ? bottom : q));
      }
      pen.lineTo((x + w) * FINE, floor);
      pen.closePath();
      pen.scale(FINE, FINE);
    },

    tip(pen, ch, lo, hi, x, y, w, h) {
      if (head < 0) return;
      const top = y * FINE, bottom = (y + h) * FINE;
      const q = bottom - ((data[ch][head & MASK] - lo) * (h * FINE)) / (hi - lo);
      const py = Math.round((q < top ? top : q > bottom ? bottom : q) * TO_FINE);
      pen.scale(TO_FINE, TO_FINE);
      pen.rect((x + w - 2) * FINE, py * FINE - FINE * 1.5, 3 * FINE, 3 * FINE);
      pen.scale(FINE, FINE);
    },

    flags(pen, ch, x, y, w, h) {
      const d = data[ch];
      const n = Math.min(filled, w);
      let run = 0; // columns in the run being gathered (it ends at column i + 1)
      for (let i = n - 1; i >= -1; i--) {
        const set = i >= 0 && d[(head - i) & MASK] >= 0.5;
        if (set) run++;
        else if (run > 0) {
          pen.rect(x + w - 1 - (i + run), y, run, h);
          run = 0;
        }
      }
    },

    seconds(pen, x, y, w, h) {
      if (head < 0) return;
      const right = (head + 1) / perSecond; // sim time at the right edge of the paper
      const left = right - w / perSecond;
      pen.scale(TO_FINE, TO_FINE);
      for (let s = Math.ceil(left); s <= right; s++) {
        const px = Math.round(x + w - (right - s) * perSecond); // the rule runs down the pixel column that ends here
        if (px <= x) continue;
        pen.moveTo(px * FINE - FINE / 2, y * FINE);
        pen.lineTo(px * FINE - FINE / 2, (y + h) * FINE);
      }
      pen.scale(FINE, FINE);
    },
  };
}
