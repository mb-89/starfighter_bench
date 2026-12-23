import { build } from "./fluid.ts";
import { billows, halves, heatRamp } from "./stuff.ts";
const g = build(); let r = g.next(); while (!r.done) { postMessage({ at: r.value }); r = g.next(); }
const T = r.value, noise = billows(), ramp = halves(heatRamp()), b = halves(T.b); (postMessage as (m: unknown, t: Transferable[]) => void)({ done: { ...T, b, noise, ramp } }, [T.a.buffer, b.buffer, T.reach.buffer, noise.buffer, ramp.buffer]);
