// index.ts — the wrecks of the level. The sim says what died, where, how fast, which way it lay and which way it breaks
// (`Mission.wr`); everything else follows from that and its age (motion.ts), so a replay shows the same pieces.
import * as THREE from "three";
import { loadFleet, type FleetModel } from "../fleet/models.ts";
import { Lines, Sprites } from "../fx/batch.ts";
import { mapped, rail } from "../../render/bend.ts";
import { K, type Dead, type Mission } from "../../sim/mission/types.ts";
import { plan, lasts, type Notes, type Plan, type V3 } from "./motion.ts";
import { createWrecks, sparks, type Wreck } from "./wrecks.ts";
import { lie } from "../level/lie.ts";

/** Which kinds leave pieces, and how many of each at once. */
const KINDS: [number, string, number][] = [[K.interceptor, "interceptor", 16], [K.swarmer, "swarmer", 20], [K.gunship, "gunship", 4], [K.frigate, "frigate", 2]];
export async function loadWrecks(): Promise<Record<string, FleetModel>> { return Object.assign({}, ...(await Promise.all(KINDS.map(([, n]) => loadFleet(`./fleet/wrecks/${n}.json`))))); }

export function createLevelWrecks(models: Record<string, FleetModel>, root: THREE.Object3D) {
  const sets = KINDS.map(([k, name, max]) => ({ k, max, scale: models[name].scale, N: models[name].notes as unknown as Notes, it: createWrecks(models[name], max, root) }));
  const lines = new Lines(1200), sprites = new Sprites(80); root.add(lines.mesh, sprites.mesh);
  const plans = new Map<number, Plan>(), M = new THREE.Matrix4(), e = new THREE.Euler(0, 0, 0, "YXZ"), Q = new THREE.Quaternion(), R = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), spin = new THREE.Vector3();
  const of = (w: Dead, s: (typeof sets)[0]) => {
    let p = plans.get(w.id); if (p) return p;
    // the spin it had: a swarmer always rolls, the others hardly
    lie(e, w, w.t / 120); Q.setFromEuler(e); spin.set(0, 0, w.k === K.swarmer ? 5 : w.k === K.interceptor ? (w.id % 2 ? 0.9 : -0.9) : 0);
    p = plan(s.N, s.N.ways[Math.min(w.way, s.N.ways.length - 1)], w.id, s.scale, [0, 0, 0], spin.toArray() as V3); if (plans.size > 80) plans.clear(); plans.set(w.id, p); return p;
  };
  let ids = 0;
  return {
    /** d: where you are along the way; T: the mission's clock in ticks. */
    update(m: Mission, clock: number, d: number, cam: THREE.Vector3, pix: number) {
      if (m.ids < ids) plans.clear(); ids = m.ids; // another game: its numbers start again
      lines.begin(pix); sprites.begin();
      for (const s of sets) {
        const list: Wreck[] = [];
        for (let i = (m.wr?.length ?? 0) - 1; i >= 0 && list.length < s.max; i--) {
          const w = m.wr![i]; if (w.k !== s.k) continue; const age = (clock - w.t) / 120; if (age < 0) continue;
          const p = of(w, s); if (age > lasts(p)) continue;
          const z = d - (w.d + w.vd * age); if ((z > 60 && !m.arena && m.mode !== 5) || Math.abs(z) > 3200) continue; // behind you, or too far to see
          const at = mapped(w.x + w.vx * age, w.y + w.vy * age, z); lie(e, w, w.t / 120); Q.setFromEuler(e); if (!rail.straight(d - z)) Q.premultiply(R.setFromAxisAngle(UP, rail.turn(d - z)));
          M.compose(P.set(at[0], at[1], at[2]), Q, one.setScalar(w.sc ?? 1)); list.push({ plan: p, age, at: M.clone(), seed: w.id });
        }
        s.it.draw(list, clock / 120); if (list.length) sparks(list, s.it.big, cam, lines, sprites, list.length > 3);
      }
      lines.end(); sprites.end();
    },
  };
}
