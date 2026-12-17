// resolution.ts — the frame-rate governor: when frames run long, render fewer
// pixels; when there is headroom again, give them back.
//
// It only ever sees frame times, so it has to work out for itself what "long"
// means on this display:
//   • the display's refresh period is taken to be the fastest frame time that
//     keeps recurring (a low percentile of recent frames) — an overloaded GPU
//     still lands the odd frame on time, and that is the beat to aim for;
//   • the load is the recent typical frame time over that period. A median of
//     three throws away the lone hitch (a shader compile, a tab switch): fewer
//     pixels would not have saved that frame;
//   • stepping down is quick; stepping back up waits for calm, and waits twice
//     as long each time the higher resolution turns out not to hold.
// Pure numbers in and out — post.ts owns the render targets it resizes.

/** Internal resolution steps, as a fraction of native. Never below the last one. */
const STEPS = [1, 0.9, 0.8, 0.7, 0.6];
const BOOT_GRACE = 4; // seconds of frames ignored after start-up (shader compiles, first uploads)
const OVER = 1.18; // load above this = frames are running long
const UNDER = 1.06; // load below this = on the beat
const DOWN_AFTER = 0.6; // seconds over before stepping down
const UP_AFTER = 5; // seconds on the beat before trying a step up (doubles after a failed try)
const UP_AFTER_MAX = 80;
const WINDOW = 90; // frames remembered for the refresh estimate

export interface ResolutionGovernor {
  /** Feed one presented frame (real seconds). Returns true when the scale changed. */
  sample(frameDt: number): boolean;
  /** Current fraction of native resolution. */
  scale(): number;
  /** Back to native (the governor was switched off). Returns true when the scale changed. */
  release(): boolean;
}

export function createResolutionGovernor(): ResolutionGovernor {
  const recent = new Float32Array(WINDOW);
  const sorted = new Float32Array(WINDOW);
  let count = 0;
  let level = 0;
  let age = 0; // seconds of frames seen
  let period = 1 / 30; // refresh estimate: starts pessimistic, tightens as on-time frames arrive
  let typical = 0; // smoothed frame time
  let a = 0, b = 0; // the two frame times before this one (for the median)
  let over = 0, under = 0; // seconds spent on each side
  let upAfter = UP_AFTER;
  let sinceUp = 99; // seconds since the last step up

  const settle = () => { over = 0; under = 0; };

  return {
    sample(frameDt) {
      if (!(frameDt > 0)) return false;
      const dt = Math.min(frameDt, 0.1);
      age += dt;
      if (age < BOOT_GRACE) return false;

      // a hitch-free reading of this frame
      const median = Math.max(Math.min(a, b), Math.min(Math.max(a, b), dt));
      a = b; b = dt;
      if (median <= 0) return false;

      // what the display can do: the fastest frame time that keeps showing up
      recent[count % WINDOW] = dt;
      count++;
      if (count >= WINDOW && count % 30 === 0) {
        sorted.set(recent);
        sorted.sort();
        const fast = Math.min(1 / 50, Math.max(1 / 240, sorted[Math.floor(WINDOW * 0.1)]));
        // tighten at once, loosen slowly (the window moved to a slower display)
        period = fast < period ? fast : period + (fast - period) * 0.05;
      }
      if (count < WINDOW) return false;

      typical = typical === 0 ? median : typical + (median - typical) * (1 - Math.exp(-dt / 0.3));
      const load = typical / period;
      sinceUp += dt;

      if (load > OVER) { over += dt; under = 0; }
      else if (load < UNDER) { under += dt; over = 0; }
      else settle();

      if (over > DOWN_AFTER && level < STEPS.length - 1) {
        // the step up we just tried did not hold: be more patient next time
        upAfter = sinceUp < 6 ? Math.min(UP_AFTER_MAX, upAfter * 2) : UP_AFTER;
        level++;
        settle();
        return true;
      }
      if (under > upAfter && level > 0) {
        level--;
        sinceUp = 0;
        settle();
        return true;
      }
      return false;
    },
    scale: () => STEPS[level],
    release() {
      if (level === 0) return false;
      level = 0;
      upAfter = UP_AFTER;
      settle();
      return true;
    },
  };
}
