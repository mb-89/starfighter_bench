// frame-strip.ts — frame pacing: one bar per RENDERED frame, as tall as the
// frame took and coloured by how many 120 Hz sim steps ran inside it.
//
// This is the fixed-timestep loop made visible. The sim never stretches a step
// to fit a frame: a 60 Hz display takes two steps every frame, a 144 Hz one
// takes five steps in six frames (so every sixth bar is a "no step" bar), and a
// hitch shows up as one tall bar that had to run several steps to catch up.
// Preallocated rings; pushing and drawing allocate nothing.

const CAPACITY = 512; // frames kept (a power of two)
const MASK = CAPACITY - 1;

/** Step counts with a colour of their own: 0, 1, 2, 3 and "4 or more". */
export const STEP_CLASSES = 5;

export interface FrameStrip {
  clear(): void;
  push(ms: number, steps: number): void;
  /** Over the newest `bars` frames: out[0] = mean ms, out[1] = worst ms, out[2] = mean steps per frame. */
  stats(bars: number, out: Float32Array): void;
  /**
   * Add to the current path the bars of every frame in step class `cls` (0..4):
   * newest on the right edge, `pitch` pixels apart, `msFull` = the frame time that fills the box.
   * `cap` > 0 adds only the top `cap` pixels of each bar (its bright end).
   */
  bars(pen: CanvasRenderingContext2D, cls: number, msFull: number, pitch: number, cap: number, x: number, y: number, w: number, h: number): void;
  /** Add a cap over every bar that ran off the top of the scale. */
  clipped(pen: CanvasRenderingContext2D, msFull: number, pitch: number, x: number, y: number, w: number): void;
}

export function createFrameStrip(): FrameStrip {
  const ms = new Float32Array(CAPACITY);
  const steps = new Uint8Array(CAPACITY);
  let head = -1;
  let filled = 0;

  return {
    clear() {
      head = -1;
      filled = 0;
    },

    push(frameMs, simSteps) {
      head = (head + 1) & MASK;
      ms[head] = frameMs;
      steps[head] = simSteps > 255 ? 255 : simSteps;
      if (filled < CAPACITY) filled++;
    },

    stats(bars, out) {
      const n = Math.min(filled, bars);
      let sum = 0, worst = 0, stepped = 0;
      for (let i = 0; i < n; i++) {
        const k = (head - i) & MASK;
        sum += ms[k];
        if (ms[k] > worst) worst = ms[k];
        stepped += steps[k];
      }
      out[0] = n ? sum / n : 0;
      out[1] = worst;
      out[2] = n ? stepped / n : 0;
    },

    bars(pen, cls, msFull, pitch, cap, x, y, w, h) {
      const n = Math.min(filled, Math.floor(w / pitch));
      const wide = pitch > 2 ? pitch - 1 : pitch;
      for (let i = 0; i < n; i++) {
        const k = (head - i) & MASK;
        const s = steps[k];
        if ((s < STEP_CLASSES - 1 ? s : STEP_CLASSES - 1) !== cls) continue;
        // a frame that took no time at all still leaves a mark you can see
        const tall = Math.max(2, Math.round(Math.min(1, ms[k] / msFull) * h));
        pen.rect(x + w - (i + 1) * pitch, y + h - tall, wide, cap > 0 ? cap : tall);
      }
    },

    clipped(pen, msFull, pitch, x, y, w) {
      const n = Math.min(filled, Math.floor(w / pitch));
      const wide = pitch > 2 ? pitch - 1 : pitch;
      for (let i = 0; i < n; i++) {
        if (ms[(head - i) & MASK] > msFull) pen.rect(x + w - (i + 1) * pitch, y - 2, wide, 2);
      }
    },
  };
}
