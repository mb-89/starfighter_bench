// ends.ts — which of the level's three ends you have found, kept on this device: 0 the planet, 1 the mine, 2 the saucer.
// (The simulation does not know: replays must not depend on it.)
import type { Mission } from "../sim/mission/types.ts";
const LS = "sf-engine.ends"; let bits = 0;
try { bits = +(localStorage.getItem(LS) || 0) & 7; } catch { /* no storage */ }
export const found = (i: number) => (bits & (1 << i)) !== 0;
/** Once a frame. */
export function note(m: Mission): void {
  if (m.mode !== 4 || m.train || found(m.route)) return; bits |= 1 << m.route;
  try { localStorage.setItem(LS, String(bits)); } catch { /* ignore */ }
}
