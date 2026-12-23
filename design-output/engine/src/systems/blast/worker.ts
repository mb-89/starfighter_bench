import { build } from "./fluid.ts";
import { billows, heatRamp } from "./stuff.ts";
const g = build(); let r = g.next(); while (!r.done) { postMessage({ at: r.value }); r = g.next(); }
const T = r.value, noise = billows(), ramp = heatRamp(); (postMessage as (m: unknown, t: Transferable[]) => void)({ done: { ...T, noise, ramp } }, [T.a.buffer, T.b.buffer, T.reach.buffer, noise.buffer, ramp.buffer]);
