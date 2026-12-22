// worker.ts — the desert's heights and light, worked out beside the page while the title shows.
import { heights } from "../../sim/mission/terrain.ts";
import { light, LS } from "./light.ts";

const post = (m: object) => (self as unknown as { postMessage(m: object): void }).postMessage(m);
const g = heights(); post({ g });
const l = new Uint8Array(LS * LS * 2); for (const _ of light(g, l)); post({ l });
