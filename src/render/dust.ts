// dust.ts — the sense of speed: streaks rushing past (PLACEHOLDER: nothing yet).
import type { Layer, RenderCtx } from "./layer.ts";

export function createDust(_ctx: RenderCtx): Layer {
  return { name: "dust", frame() {} };
}
