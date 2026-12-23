// standing.ts — what can be shot although it is no enemy of its own: the carrier's batteries, the cruisers' flak guns, the
// patrols between the ships, and what is parked in the hangar. All of it keeps station with the carrier, so where it is
// follows from the clock alone (carrier's frame). The state holds only what has been hit: `Mission.st`, three numbers for
// each: which, how much it has lost, the tick of the last hit. What is near you is handed to the guns, the rail and the
// missiles as if it were an enemy (`standing`), with an id from ST up.
import { type Enemy, type Mission, K } from "./types.ts";
import { BATTERIES, CRUISERS, CRUISER_FLAK, onCruiser, PARKED, PARKED_GUNSHIP, patrolAt } from "./fleet.ts";
import { frameAt, rail3 } from "./rail.ts";
import { CLEAR, MOUTH, THROAT } from "./level1.ts";

export const ST = 1e7;
const GUNS = CRUISER_FLAK.length, G0 = BATTERIES.length, P0 = G0 + CRUISERS.length * GUNS, H0 = P0 + 24, S0 = H0 + PARKED.length;
/** Numbers: batteries, then the cruisers' guns, the patrols, the fighters in the hangar, the gunship on the lift. */
export const Nr = { battery: (i: number) => i, gun: (c: number, g: number) => G0 + c * GUNS + g, patrol: (i: number) => P0 + i, parked: (i: number) => H0 + i, gunship: S0, all: S0 + 1 };
/** What it takes: a second or two on a battery, half a second on a cruiser's gun, a round or two on a fighter. */
export const ST_HP = { battery: 9, gun: 3, patrol: 0.04, parked: 0.06, gunship: 30 };
export const kindOf = (n: number) => (n < G0 ? "battery" : n < P0 ? "gun" : n < H0 ? "patrol" : n < S0 ? "parked" : "gunship") as keyof typeof ST_HP;
const KIND = { battery: K.battery, gun: K.flakgun, patrol: K.swarmer, parked: K.interceptor, gunship: K.gunship } as const;

const row = (m: Mission, n: number) => { const s = m.st; if (s) for (let i = 0; i < s.length; i += 3) if (s[i] === n) return i; return -1; };
export const lost = (m: Mission, n: number) => { const i = row(m, n); return i < 0 ? 0 : m.st![i + 1]; };
export const dead = (m: Mission, n: number) => m.st !== undefined && m.st.length > 0 && lost(m, n) >= ST_HP[kindOf(n)];
export const hitAt = (m: Mission, n: number) => { const i = row(m, n); return i < 0 ? -999 : m.st![i + 2]; };
/** Everything that is gone, for whoever asks often. */
export function allDead(m: Mission): Set<number> { const o = new Set<number>(), s = m.st ?? []; for (let i = 0; i < s.length; i += 3) if (s[i + 1] >= ST_HP[kindOf(s[i])]) o.add(s[i]); return o; }
/** A hit. True when it was the last one it needed. */
export function wear(m: Mission, n: number, amt: number): boolean {
  const s = (m.st ??= []), hp = ST_HP[kindOf(n)]; let i = row(m, n); if (i < 0) { i = s.length; s.push(n, 0, 0); } if (s[i + 1] >= hp) return false;
  s[i + 1] = Math.min(hp, Math.round((s[i + 1] + amt) * 1000) / 1000); s[i + 2] = m.t; return s[i + 1] >= hp;
}

/** The middle of what one aims at, and which way its deck faces, in the carrier's frame. */
function spot(n: number, t: number): { p: number[]; up: number[]; yaw: number } {
  if (n < G0) { const q = BATTERIES[n]; return { p: [q[0], q[1], q[2] + 17], up: [0, 0, 1], yaw: 0 }; }
  if (n < P0) { const c = Math.floor((n - G0) / GUNS), f = CRUISER_FLAK[(n - G0) % GUNS], u = f[1] > 0 ? 1 : -1, s = Math.sign(f[0]), p = onCruiser(c, [f[0] - s * 11, f[1] - u * 6.4, f[2]]); return { p, up: [0, u * 0.7, s * 0.7], yaw: 0 }; }
  if (n < H0) { const q = patrolAt(n - P0, t / 120); return { p: q.p, up: [0, 0, 0], yaw: q.yaw }; }
  const q = n < S0 ? PARKED[n - H0] : PARKED_GUNSHIP; return { p: [q[0], q[1], q[2]], up: [0, 0, 0], yaw: q[3] };
}
/** How far off each kind is still a target: beyond, the guns do not go to it by themselves and nothing hits it. */
const REACH = { battery: 620, gun: 520, patrol: 420, parked: 420, gunship: 480 };

// The fixed ones' places along your way, worked out once.
const fixed = new Map<number, [number, number]>();
const along = (n: number, p: number[]) => { let q = fixed.get(n); if (!q) fixed.set(n, (q = n < G0 ? rail3(p[0], p[2], 8200) : n < P0 ? rail3(p[0], p[2], 3000 + (3300 - CRUISERS[Math.floor((n - G0) / GUNS)][2]) * 1.6) : rail3(p[0], p[2], MOUTH - p[2]))); return q; };

let last: { m: Mission; t: number; d: number; n: number; out: Enemy[] } | null = null;
const F = { x: 0, z: 0, h: 0 };
/** What stands near you and can be hit from where you are, as enemies. Worked out once a tick; follows from the state alone. */
export function standing(m: Mission): Enemy[] {
  if (m.mode !== 0 || m.train || m.d < CLEAR || m.d > THROAT) return [];
  const marks = (m.st ?? []).reduce((a, b) => a + b, 0); if (last && last.m === m && last.t === m.t && last.d === m.d && last.n === marks) return last.out;
  const out: Enemy[] = [], gone = allDead(m); frameAt(m.d, F);
  for (let n = 0; n < Nr.all; n++) {
    if (gone.has(n)) continue; const kind = kindOf(n), far = REACH[kind];
    if ((n >= H0 && m.d < MOUTH - 380) || (kind === "battery" && (m.d < 7000 || m.d > MOUTH + 40))) continue;
    const { p, up, yaw } = spot(n, m.t), a = F.x - p[0], b = F.z - p[2]; if (a * a + b * b + p[1] * p[1] > far * far) continue;
    if (kind === "gun" && -p[1] * up[1] + b * up[2] < 0) continue; // on the far side of its hull
    let x: number, d: number, vx = 0, vd = 0, vy = 0, y = p[1];
    if (kind === "patrol") { [x, d] = rail3(p[0], p[2], m.d); const o = patrolAt(n - P0, (m.t - 1) / 120).p, q = rail3(o[0], o[2], m.d); vx = (x - q[0]) * 120; vy = (y - o[1]) * 120; vd = (d - q[1]) * 120; if (Math.hypot(vx, vy, vd) > 400) continue; } else [x, d] = along(n, p);
    const hp = ST_HP[kind];
    out.push({ id: ST + n, k: KIND[kind], x, y, d, vx, vy, vd, px: x - vx / 120, py: y - vy / 120, pd: d - vd / 120, hp: hp - lost(m, n), max: hp, t: 1, s: 0, par: -1, mi: 0, yaw: yaw - frameAt(d, F0).h, pol: -1, cd: 0, n: 0, hit: hitAt(m, n), path: -1, ox: 0, oy: 0, tr: [] });
  }
  last = { m, t: m.t, d: m.d, n: marks, out }; return out;
}
const F0 = { x: 0, z: 0, h: 0 };
/** The height of the middle of the cruiser this gun stands on. */
export const standsOn = (n: number) => CRUISERS[Math.floor((n - G0) / GUNS)][1];
/** An enemy by its number, whichever sort it is. */
export const target = (m: Mission, id: number): Enemy | undefined => (id >= ST ? standing(m) : m.e).find((e) => e.id === id);
