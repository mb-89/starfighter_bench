// ─────────────────────────────────────────────────────────────────────────────
// bank.ts — the rendered sounds, and how they get rendered without anybody
// noticing.
//
// Rendering is pure arithmetic (dsp.ts), so it needs no AudioContext: the bank
// starts filling the moment the game draws its first frame, long before the
// first key press lets the browser play anything. The work happens in a worker
// (bank-worker.ts), so not one millisecond of it lands on a frame. Where a
// worker cannot start (a locked-down host, a test runner) the bank renders on
// the main thread instead, a small slice per frame.
//
// A sound asked for before it is ready is simply skipped — and, in the
// main-thread case, moved to the front of the queue.
// ─────────────────────────────────────────────────────────────────────────────
import { Kit, channels, type Sound } from "./dsp.ts";
import { RENDER_RATE, renderOrder, renderSound, type SoundName } from "./sounds.ts";
import type { Rendering } from "./bank-worker.ts";

const WORKER_PATIENCE_MS = 5000; // no word from the worker for this long: render here instead

export interface Bank {
  /** A rendered variant, ready for a buffer source — or null while it is still on its way. */
  buffer(name: SoundName, variant: number): AudioBuffer | null;
  /** The raw samples of one variant, rendered on the spot if need be (the offline checker). */
  samples(name: SoundName, variant: number): Sound;
  /** Somebody asked for this sound and it was not ready: render it next. */
  want(name: SoundName): void;
  /** Keep the rendering going; on the main thread, for at most `budgetMs`. Returns true once the bank is full. */
  work(budgetMs: number): boolean;
  /** Renderings finished so far, and how many there are in all. */
  readonly ready: number;
  readonly total: number;
  /** Where the rendering is happening. */
  readonly mode: "idle" | "worker" | "main";
  dispose(): void;
}

export function createBank(): Bank {
  const rendered = new Map<string, Sound>(); // waiting to be wrapped in an AudioBuffer
  const buffers = new Map<string, AudioBuffer>();
  const done = new Set<string>();
  const queue = renderOrder();
  const total = queue.length;
  let next = 0;
  let kit: Kit | null = null;
  let worker: Worker | null = null;
  let mode: Bank["mode"] = "idle";
  let workerHeard = 0;

  const keyOf = (name: SoundName, variant: number) => name + "/" + variant;

  function keep(key: string, s: Sound) {
    if (done.has(key)) return;
    done.add(key);
    rendered.set(key, s);
  }

  function renderHere(name: SoundName, variant: number): Sound {
    kit ??= new Kit(RENDER_RATE);
    return renderSound(kit, name, variant);
  }

  function leaveWorker() {
    worker?.terminate();
    worker = null;
    mode = "main";
  }

  function start() {
    try {
      worker = new Worker(new URL("./bank-worker.ts", import.meta.url), { type: "module" });
    } catch {
      mode = "main";
      return;
    }
    mode = "worker";
    workerHeard = performance.now();
    worker.onmessage = (e: MessageEvent<Rendering>) => {
      workerHeard = performance.now();
      const { name, variant, channels: chans } = e.data;
      keep(keyOf(name, variant), chans.length === 1 ? chans[0] : [chans[0], chans[1]]);
      if (done.size >= total) { worker?.terminate(); worker = null; }
    };
    worker.onerror = leaveWorker;
  }

  return {
    buffer(name, variant) {
      const key = keyOf(name, variant);
      let b = buffers.get(key);
      if (b) return b;
      const s = rendered.get(key);
      if (!s) return null;
      const chans = channels(s);
      b = new AudioBuffer({ length: chans[0].length, numberOfChannels: chans.length, sampleRate: RENDER_RATE });
      for (let c = 0; c < chans.length; c++) b.getChannelData(c).set(chans[c]);
      buffers.set(key, b);
      rendered.delete(key); // the AudioBuffer holds the samples now
      return b;
    },
    samples(name, variant) {
      return rendered.get(keyOf(name, variant)) ?? renderHere(name, variant);
    },
    want(name) {
      for (let i = next + 1; i < queue.length; i++) {
        if (queue[i][0] !== name) continue;
        const job = queue[i];
        queue.splice(i, 1);
        queue.splice(next, 0, job);
        return;
      }
    },
    work(budgetMs) {
      if (done.size >= total) return true;
      if (mode === "idle") start();
      if (mode === "worker") {
        if (performance.now() - workerHeard > WORKER_PATIENCE_MS) leaveWorker();
        return false;
      }
      const began = performance.now();
      while (next < total && performance.now() - began < budgetMs) {
        const [name, variant] = queue[next++];
        const key = keyOf(name, variant);
        if (!done.has(key)) keep(key, renderHere(name, variant));
      }
      return done.size >= total;
    },
    get ready() { return done.size; },
    total,
    get mode() { return mode; },
    dispose() {
      worker?.terminate();
      worker = null;
      rendered.clear();
      buffers.clear();
    },
  };
}
