// index.ts — the wrecks of the level. The sim says what died, where, how fast, which way it lay and which way it breaks
// (`Mission.wr`); everything else follows from that and its age (motion.ts), so a replay shows the same pieces.
import * as THREE from "three";
import { loadFleet, type FleetModel } from "../fleet/models.ts";
import { Lines, Sprites } from "../fx/batch.ts";
import { inWorld, mapped, rail } from "../../render/bend.ts";
import { K, type Dead, type Mission } from "../../sim/mission/types.ts";
import { plan, lasts, type Notes, type Plan, type V3, type Way } from "./motion.ts";
import { createWrecks, sparks, type Wreck } from "./wrecks.ts";
import { CRUISERS } from "../../sim/mission/fleet.ts";
import { lie } from "../level/lie.ts";
import { createRubble } from "./rubble.ts";
import { active } from "../../core/variants.ts";

/** Your own ship is in pieces: systems/ship does not draw it. */
export const own = { torn: false };

/** A turret on something that turns and rolls: its base cannot stay where it was. */
const adrift = (w: Way): Way => JSON.parse(JSON.stringify(w), (k, v) => (k === "hold" ? undefined : v));
/** What is many times larger comes apart more slowly for its size. */
const heavy = (w: Way): Way => JSON.parse(JSON.stringify(w), (k, v) => (v && typeof v === "object" && "into" in v ? { ...v, push: v.push * 0.4, spin: v.spin * 0.45 } : v));
/** Which kinds leave pieces, and how many of each at once. */
const KINDS: [number, string, number][] = [[K.interceptor, "interceptor", 16], [K.swarmer, "swarmer", 20], [K.gunship, "gunship", 4], [K.frigate, "frigate", 2], [K.turret, "turret", 14], [K.platform, "platform", 2], [K.battery, "turret", 5], [K.cruiser, "cruiser", 2]];
export async function loadWrecks(): Promise<Record<string, FleetModel>> { return Object.assign({}, ...(await Promise.all(KINDS.map(([, n]) => loadFleet(`./fleet/wrecks/${n}.json`))))); }

type Rocks = { shapes: THREE.BufferGeometry[]; mat: THREE.Material; pose(seed: number, r: number, sec: number, q: THREE.Quaternion, s: THREE.Vector3): void };
export function createLevelWrecks(models: Record<string, FleetModel>, root: THREE.Object3D, rocks: Rocks) {
  const rubble = createRubble(rocks.shapes, rocks.mat, root), size = new THREE.Vector3();
  // the ship you fly: its pieces are fetched when it is chosen
  const mine = new Map<string, (typeof sets)[0] | null>();
  const ship = () => { const id = active("ship"); if (!mine.has(id)) { mine.set(id, null); if (id !== "seed" && id !== "draftA") loadFleet(`./fleet/wrecks/${id}.json`).then((f) => { const q = Object.values(f)[0]; mine.set(id, { k: K.you, max: 1, scale: q.scale, N: q.notes as unknown as Notes, it: createWrecks(q, 1, root, true) }); }).catch((e) => console.error("wreck:", e)); } return mine.get(id) ?? null; };
  const sets = KINDS.map(([k, name, max]) => ({ k, max, scale: models[name].scale, N: models[name].notes as unknown as Notes, it: createWrecks(models[name], max, root) }));
  const lines = new Lines(1200), sprites = new Sprites(80); root.add(lines.mesh, sprites.mesh);
  const plans = new Map<number, Plan>(), M = new THREE.Matrix4(), e = new THREE.Euler(0, 0, 0, "YXZ"), Q = new THREE.Quaternion(), R = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), spin = new THREE.Vector3();
  const of = (w: Dead, s: (typeof sets)[0]) => {
    let p = plans.get(w.id); if (p) return p;
    // the spin it had: a swarmer always rolls, the others hardly
    spin.set(0, 0, w.k === K.swarmer ? 5 : w.k === K.interceptor ? (w.id % 2 ? 0.9 : -0.9) : 0);
    const way = s.N.ways[Math.min(w.way, s.N.ways.length - 1)];
    p = plan(s.N, w.k === K.turret && w.free ? adrift(way) : w.k === K.battery ? heavy(way) : way, w.id, s.scale, [0, 0, 0], spin.toArray() as V3); if (w.k === K.battery) p.ends[s.N.pieces.findIndex((q) => q.id === "base")] = 0; if (plans.size > 80) plans.clear(); plans.set(w.id, p); return p;
  };
  let ids = 0; const berth = new THREE.Object3D();
  return {
    /** d: where you are along the way; T: the mission's clock in ticks. */
    update(m: Mission, clock: number, d: number, cam: THREE.Vector3, pix: number) {
      if (m.ids < ids) plans.clear(); ids = m.ids; // another game: its numbers start again
      lines.begin(pix); sprites.begin();
      const you = ship(); own.torn = false; for (const q of mine.values()) if (q && q !== you) q.it.draw([], 0);
      for (const s of you ? [...sets, you] : sets) {
        const list: Wreck[] = [];
        for (let i = (m.wr?.length ?? 0) - 1; i >= 0 && list.length < s.max; i--) {
          const w = m.wr![i]; if (w.k !== s.k || (w.k === K.you && m.mode !== 1)) continue; const age = (clock - w.t) / 120; if (age < 0) continue;
          const p = of(w, s); if (age > lasts(p)) continue;
          if (w.k === K.cruiser) { // it kept station with the carrier, so its pieces drift in the carrier's frame
            if (m.mode > 1 && m.mode !== 6) continue; inWorld(berth, ...CRUISERS[w.ox], -Math.PI / 2); M.compose(berth.position, berth.quaternion, one.setScalar(1)); list.push({ plan: p, age, at: M.clone(), seed: w.id }); continue;
          }
          const z = d - (w.d + w.vd * age); if ((z > 60 && !m.arena && m.mode !== 5) || Math.abs(z) > 3200) continue; // behind you, or too far to see
          const at = mapped(w.x + w.vx * age, w.y + w.vy * age, z); lie(e, w, w.t / 120); Q.setFromEuler(e); if (w.k !== K.you && !rail.straight(d - z)) Q.premultiply(R.setFromAxisAngle(UP, rail.turn(d - z)));
          P.set(at[0], at[1], at[2]); if (w.k === K.battery) P.add(size.set(0, w.ey === 0 ? -17 : -6, 0).applyQuaternion(Q)); M.compose(P, Q, one.setScalar(w.sc ?? 1)); if (w.k === K.you) own.torn = true; list.push({ plan: p, age, at: M.clone(), seed: w.id });
        }
        s.it.draw(list, clock / 120); if (list.length) sparks(list, s.it.big, cam, lines, sprites, list.length > 3);
      }
      for (const w of m.wr ?? []) if (w.k === K.rock) { const z = d - w.d; if (Math.abs(z) < 900) { rocks.pose(w.ox, w.ex, w.t / 120, Q, size); rubble.add(w, (clock - w.t) / 120, mapped(w.x, w.y, z), Q, size); } }
      rubble.done(); lines.end(); sprites.end();
    },
  };
}
