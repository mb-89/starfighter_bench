// bank-worker.ts — renders the whole sound bank off the main thread.
//
// The recipes are pure arithmetic, but there are about two minutes of audio to
// compute: half a second of work that must never land on a frame. This worker
// runs through the list once, in order, and posts each rendering back as it
// finishes (the sample arrays are transferred, not copied), then goes quiet.
// bank.ts falls back to rendering in small slices on the main thread if the
// worker cannot start.
import { Kit, channels } from "./dsp.ts";
import { RENDER_RATE, renderOrder, renderSound, type SoundName } from "./sounds.ts";

/** What the worker posts for every finished rendering. */
export interface Rendering {
  name: SoundName;
  variant: number;
  channels: Float32Array[];
}

const scope = self as unknown as { postMessage(message: Rendering, transfer: Transferable[]): void };
const kit = new Kit(RENDER_RATE);
for (const [name, variant] of renderOrder()) {
  const chans = channels(renderSound(kit, name, variant));
  scope.postMessage({ name, variant, channels: chans }, chans.map((c) => c.buffer));
}
