import type { World } from "../../sim/world.ts"; import type { View } from "../../render/view.ts";
export function createAudio(_o: { mute: boolean }) { return { update(_w: World, _v: View, _dt: number, _p: boolean) {} }; }
