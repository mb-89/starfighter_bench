// mouths.ts — where the racing track (sim/mission/track.ts) goes into the hills: the ground, one skin of heights, would close
// the tunnels, so its picture is left out inside them; and whether a place is so near the open track that nothing may stand there.
import * as THREE from "three";
import { landAt } from "../../sim/mission/terrain.ts";
import { APPROACH, bit, cave, GATE_B, HOOK, LAP, MAIN, paved, STEP, TRACK } from "../../sim/mission/track.ts";

/** Each mouth as three straight pieces, 45 m out and 90 m in: from, to (three's z), and how wide (half) and how high. */
export const MOUTHS = [[0, 1], [GATE_B, -1]].flatMap(([s, inn]) => (inn > 0 ? [-45, 0, 45] : [-90, -45, 0]).map((d) => { const a = bit((s + d + LAP) % LAP), b = bit((s + d + 45 + LAP) % LAP), k = cave(s)!; return { a: new THREE.Vector3(a.x, a.y, -a.z), b: new THREE.Vector3(b.x, b.y, -b.z), w: k.w, h: k.h }; }));
export const mouthUniforms = { uMa: { value: MOUTHS.map((m) => new THREE.Vector4(m.a.x, m.a.y, m.a.z, m.w)) }, uMb: { value: MOUTHS.map((m) => new THREE.Vector4(m.b.x, m.b.y, m.b.z, m.h)) } };
/** GLSL: leaves out what lies in a tunnel's mouth (p: a place in the desert's own frame). */
export const MOUTH_GLSL = /* glsl */ `
  uniform vec4 uMa[${MOUTHS.length}], uMb[${MOUTHS.length}];
  void mouths(vec3 p){ for (int i = 0; i < ${MOUTHS.length}; i++) { vec3 d = uMb[i].xyz - uMa[i].xyz, r = p - uMa[i].xyz; float t = dot(r.xz, d.xz)/dot(d.xz, d.xz); if (t < -.02 || t > 1.02) continue; r -= d*t; vec2 q = vec2(length(r.xz)/uMa[i].w, r.y/uMb[i].w); if (q.y > -.45 && q.x*q.x*q.x + max(q.y, 0.)*q.y*q.y < 1.16) discard; } }`;
/** Whether one of them is within `far` of a place. */
export const byMouth = (x: number, z: number, far: number) => MOUTHS.some((m) => Math.hypot(m.a.x - x, m.a.z - z) < far || Math.hypot(m.b.x - x, m.b.z - z) < far);

const HOLLOW = TRACK.map((b, i) => ({ b, k: cave(i * STEP) })).filter((q, i) => q.k && q.b.y > -130 && i % 3 === 0);
/** Over a tunnel: no skirts hang down into it from the ground's squares. (three's z) */
export const hollow = (x: number, z: number) => HOLLOW.some((q) => (q.b.x - x) ** 2 + (q.b.z + z) ** 2 < (q.k!.w + 12) ** 2);

const BOUND = [...APPROACH.bits, ...HOOK.bits, ...MAIN.bits.slice(GATE_B / STEP)].reduce((b, q) => [Math.min(b[0], q.x), Math.max(b[1], q.x), Math.min(b[2], q.z), Math.max(b[3], q.z)], [1e9, -1e9, 1e9, -1e9]);
/** On the open road or beside it (z ahead, as in the sim): nothing grows or lies there. */
export function onTrack(x: number, z: number, beside = 10): boolean {
  if (x < BOUND[0] - 60 || x > BOUND[1] + 60 || z < BOUND[2] - 60 || z > BOUND[3] + 60) return false;
  for (let i = 0; i < 8; i++) if (paved(x + Math.cos(i * 0.785) * beside, z + Math.sin(i * 0.785) * beside)) return true; return !!paved(x, z);
}
/** How far an eye (in the desert's own frame) has gone from daylight into the light of the cave: 0 outside, over the first
 *  bend of each tunnel up to 1. At 1 nothing of the desert can be seen any more. */
export const deep = (p: THREE.Vector3) => { const k = Math.min(1, Math.max(0, (-28 - p.y) / 34)); return k > 0 && landAt(p.x, -p.z) > p.y + 12 ? k * k * (3 - 2 * k) : 0; };
