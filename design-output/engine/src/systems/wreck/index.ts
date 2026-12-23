// index.ts — the wrecks of the level. The sim says what died, where, how fast, which way it lay and which way it breaks
// (`Mission.wr`); everything else follows from that and its age (motion.ts), so a replay shows the same pieces.
import * as THREE from "three";
import { loadFleet, type FleetModel } from "../fleet/models.ts";
import { Lines, Sprites } from "../fx/batch.ts";
import { inWorld, mapped, rail } from "../../render/bend.ts";
import { K, type Dead, type Mission } from "../../sim/mission/types.ts";
import { piece, plan, lasts, type Medium, type Notes, type Plan, type V3, type Way } from "./motion.ts";
import { createWrecks, sparks, type Wreck } from "./wrecks.ts";
import { game } from "../blast/game.ts";
import type { Piece } from "../blast/types.ts";
import { CRUISERS } from "../../sim/mission/fleet.ts";
import { lie } from "../level/lie.ts";
import { createRubble } from "./rubble.ts";
import { groundAt } from "../../sim/mission/terrain.ts";
import { TRAIN } from "../../sim/mission/ground.ts";
import { active } from "../../core/variants.ts";

/** torn: your own ship is in pieces, systems/ship does not draw it. has: the ship you fly has pieces to break into. */
export const own = { torn: false, has: false };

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
  const v0 = new THREE.Vector3(), back = new THREE.Quaternion(), pt = new THREE.Vector3();
  /** What it flew into: nothing in space; in air its pieces are slowed and fall, and on the training ground they come down on it.
   *  All in the wreck's own frame, about the place where it died. The ground is read where it stands, so the answer never changes. */
  function medium(w: Dead): Medium | null {
    const s = game.round(w.x, w.y, w.d, w.air ?? 0); if (s.air < 0.02) return null;
    const c = w.sc ?? 1; lie(e, w, w.t / 120); Q.setFromEuler(e); back.copy(Q).invert(); const g = v0.set(0, -s.g / c, 0).applyQuaternion(back), down: V3 = [g.x, g.y, g.z], turn = Q.clone();
    return { air: s.air, down, floor: game.m?.train ? (q) => { pt.set(q[0], q[1], q[2]).multiplyScalar(c).applyQuaternion(turn); return (w.y + pt.y - groundAt(w.x + pt.x, w.d - pt.z - TRAIN.d)) / c; } : undefined };
  }
  const of = (w: Dead, s: (typeof sets)[0]) => {
    let p = plans.get(w.id); if (p) return p;
    // in air the speed it had is part of how it flies (it is lost there); in space it is not: the whole wreck drifts on with it
    const air = medium(w); lie(e, w, w.t / 120); if (air) v0.set(w.vx, w.vy, -w.vd).divideScalar(w.sc ?? 1).applyQuaternion(back.setFromEuler(e).invert()); else v0.set(0, 0, 0);
    // the spin it had: a swarmer always rolls, the others hardly
    spin.set(0, 0, w.k === K.swarmer ? 5 : w.k === K.interceptor ? (w.id % 2 ? 0.9 : -0.9) : 0);
    const way = s.N.ways[Math.min(w.way, s.N.ways.length - 1)];
    p = plan(s.N, w.k === K.turret && w.free ? adrift(way) : w.k === K.battery ? heavy(way) : way, w.id, s.scale, v0.toArray() as V3, spin.toArray() as V3, air); if (w.k === K.battery) p.ends[s.N.pieces.findIndex((q) => q.id === "base")] = 0; if (plans.size > 80) plans.clear(); plans.set(w.id, p); return p;
  };
  let ids = 0; const berth = new THREE.Object3D();
  // every break is an explosion (systems/blast), and the larger pieces trail smoke from there on, each stretch of their way a straight one
  const at = new THREE.Vector3(), to = new THREE.Vector3(), turn = new THREE.Quaternion(), no = new THREE.Vector3(), sz = new THREE.Vector3();
  function burst(p: Plan, age: number, M: THREE.Matrix4, w: Dead, z: number) {
    M.decompose(no, turn, sz); const c = sz.x, V = p.air ? [0, 0, 0] : drift(w, z, age), D = w.d;
    // where it was at the moment of the break, in the picture as it is now: the wreck moves on, its smoke does not
    p.breaks.forEach((b, j) => {
      const t = age - b.t; if (t < 0 || t > 9) return; const parts: Piece[] = [];
      if (t < 4) p.chain.forEach((q, i) => {
        const B = q.filter((f) => f.t0 === b.t).pop(); if (!B || p.sizes[i] < 0.42 * b.size || parts.length > 5) return; const s = piece(p, i, b.t + 1e-4); at.set(...s.at).applyMatrix4(M); to.set(...s.v).applyQuaternion(turn).multiplyScalar(c);
        parts.push({ o: [at.x - V[0] * t, at.y - V[1] * t, at.z - V[2] * t], v: [to.x + V[0], to.y + V[1], to.z + V[2]], drag: B.k, size: (0.05 * s.size + 0.1) * c, heat: 1500, burn: Math.min(1.6, B.land - B.t0, B.t1 === Infinity ? 9 : B.t1 - B.t0), spin: [0, 0, 0], seed: w.id * 13 + i });
      });
      at.set(...b.at).applyMatrix4(M); to.set(...b.v).applyQuaternion(turn).multiplyScalar(c); at.x -= V[0] * t; at.y -= V[1] * t; at.z -= V[2] * t; // (in air V is nothing: M stands still there)
      game.torn(w.id * 16 + j, b.size * c, b.push * c, at.x, at.y, at.z, [to.x + V[0], to.y + V[1], to.z + V[2]], D, t, j === 0, parts, w.air ?? 0);
    });
  }
  /** How fast the wreck as a whole moves in the picture, against what stands still. */
  const drift = (w: Dead, z: number, age: number): V3 => { const q = [0, 0, 0], a = mapped(w.x + w.vx * age, w.y + w.vy * age, z), x = a[0], y = a[1], k = a[2], h = 0.02, e = mapped(w.x + w.vx * (age + h), w.y + w.vy * (age + h), z - w.vd * h); q[0] = (e[0] - x) / h; q[1] = (e[1] - y) / h; q[2] = (e[2] - k) / h; return q as V3; };
  return {
    /** d: where you are along the way; T: the mission's clock in ticks. */
    update(m: Mission, clock: number, d: number, cam: THREE.Vector3, pix: number) {
      if (m.ids < ids) plans.clear(); ids = m.ids; // another game: its numbers start again
      lines.begin(pix); sprites.begin();
      const you = ship(); own.torn = false; own.has = !!you; for (const q of mine.values()) if (q && q !== you) q.it.draw([], 0);
      for (const s of you ? [...sets, you] : sets) {
        const list: Wreck[] = [];
        for (let i = (m.wr?.length ?? 0) - 1; i >= 0 && list.length < s.max; i--) {
          const w = m.wr![i]; if (w.k !== s.k || (w.k === K.you && m.mode !== 1)) continue; const age = (clock - w.t) / 120; if (age < 0) continue;
          const p = of(w, s); if (age > lasts(p)) continue;
          if (w.k === K.cruiser) { // it kept station with the carrier, so its pieces drift in the carrier's frame
            if (m.mode > 1 && m.mode !== 6) continue; inWorld(berth, ...CRUISERS[w.ox], -Math.PI / 2); M.compose(berth.position, berth.quaternion, one.setScalar(1)); list.push({ plan: p, age, at: M.clone(), seed: w.id }); if (game.on) burst(p, age, M, w, d - w.d); continue;
          }
          const on = p.air ? 0 : age, z = d - (w.d + w.vd * on); if ((z > 60 && !m.arena && m.mode !== 5) || Math.abs(z) > 3200) continue; // behind you, or too far to see
          const at = mapped(w.x + w.vx * on, w.y + w.vy * on, z); lie(e, w, w.t / 120); Q.setFromEuler(e); if (w.k !== K.you && !rail.straight(d - z)) Q.premultiply(R.setFromAxisAngle(UP, rail.turn(d - z)));
          P.set(at[0], at[1], at[2]); if (w.k === K.battery) P.add(size.set(0, w.ey === 0 ? -17 : -6, 0).applyQuaternion(Q)); M.compose(P, Q, one.setScalar(w.sc ?? 1)); if (w.k === K.you) own.torn = true; list.push({ plan: p, age, at: M.clone(), seed: w.id }); if (game.on) burst(p, age, M, w, z);
        }
        s.it.draw(list, clock / 120); if (list.length && !game.on) sparks(list, s.it.big, cam, lines, sprites, list.length > 3);
      }
      for (const w of m.wr ?? []) if (w.k === K.rock) { const z = d - w.d; if (Math.abs(z) < 900) { rocks.pose(w.ox, w.ex, w.t / 120, Q, size); rubble.add(w, (clock - w.t) / 120, mapped(w.x, w.y, z), Q, size); } }
      rubble.done(); lines.end(); sprites.end();
    },
  };
}
