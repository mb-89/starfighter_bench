// bend.ts — the rail as this frame sees it. The level, the effects, the dust and the marks on the glass all place things
// "x to the right, y up, z = how far behind the ship, as if the rail ran straight"; this puts them where it really runs.
import * as THREE from "three";
import { Bend, headingAt, START } from "../sim/mission/rail.ts";
import type { Mission } from "../sim/mission/types.ts";
import { outFor } from "../sim/mission/descent.ts";
import { LIFT } from "../sim/mission/saucer.ts";
import { clamp } from "../core/math.ts";

export const rail = new Bend();
/** How far the ship has turned from the way it came in: the sky, the planet and the sun stay where they are. */
export const turnAt = (d: number) => headingAt(d) - START;
/** Whether there is a rail to bend at all (in the void and in free flight there is none). */
export const bent = { on: false };

const o = [0, 0, 0], UP = new THREE.Vector3(0, 1, 0), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);
export function mapped(x: number, y: number, z: number): number[] { if (bent.on) return rail.map(x, y, z, o); o[0] = x; o[1] = y; o[2] = z; return o; }
/** Where something at D stands that is built round the rail, and which way it lies there. */
export const railMatrix = (m: THREE.Matrix4, D: number, x = 0, y = 0) => { const q = rail.map(x, y, rail.d - D, o); return m.compose(P.set(q[0], q[1], q[2]), Q.setFromAxisAngle(UP, rail.turn(D)), S); };
export const onRail = (g: THREE.Object3D, D: number, x = 0, y = 0) => { const q = rail.map(x, y, rail.d - D, o); g.position.set(q[0], q[1], q[2]); g.quaternion.setFromAxisAngle(UP, rail.turn(D)); };
/** The carrier falls with you on the way down: it stays in sight, behind you and higher and higher over you. How far it is
 *  then from where it would be (carrier's frame), and the seconds since you left it. */
export const wreck = { x: 0, y: 0, z: 0, sec: -1 };
export function fallen(m: Mission, a: number) {
  wreck.x = wreck.y = wreck.z = 0; wreck.sec = outFor(m, a); if (m.route === 2) { wreck.y = LIFT; return; } if (wreck.sec < 0) return;
  const x = -1500 - rail.f.x, z = -1000 - rail.f.z, D = Math.hypot(x, z) || 1, k = m.dv.pk + (m.dv.k - m.dv.pk) * a, to = D < 2600 ? D : 2600 + (D - 2600) * 0.3, q = to / D - 1;
  wreck.x = x * q; wreck.z = z * q; const u = clamp(k / 0.7); wreck.y = to * 0.62 * u * (2 - u) + 60 * u;
}
/** A place in the carrier's frame, wherever the carrier is now → the picture. */
export const atCarrier = (x: number, y: number, z: number, o: number[]) => rail.world(x + wreck.x, y + wreck.y, z + wreck.z, o);
/** Something that stands in the world, in the carrier's own frame. */
export const inWorld = (g: THREE.Object3D, x = 0, y = 0, z = 0, turn = 0) => { const q = rail.world(x, y, z, o); g.position.set(q[0], q[1], q[2]); g.quaternion.setFromAxisAngle(UP, turn - rail.f.h); };
