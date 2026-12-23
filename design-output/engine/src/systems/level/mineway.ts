// mineway.ts — the mine in its asteroid, drawn: what there is on the second way out. The rock: minerock.ts; what was built into it:
// minegear.ts; its light: minelight.ts; what moves in it: minemove.ts; its engine: diggershape.ts. The deep shaft's own: deepway.ts.
// Sim: sim/mission/mine.ts, mineplay.ts, digger.ts, deep.ts, deepplay.ts, queen.ts.
import * as THREE from "three";
import type { Kit, Now, Way } from "./ways.ts";
import { inWorld, mapped, onRail } from "../../render/bend.ts";
import { clamp, lerp } from "../../core/math.ts";
import { MINE } from "../../sim/mission/spurs.ts";
import { PLACE } from "../../sim/mission/mine.ts";
import { NEST } from "../../sim/mission/deep.ts";
import { createRock, hallPiece, need, type Piece } from "./minerock.ts";
import { HALL_LAMPS, createGear, hallGear } from "./minegear.ts";
import { bake, lightAt, newSwitch, steel, wallMaterial } from "./minelight.ts";
import { grownAt, world } from "./mineplace.ts";
import { createMoves } from "./minemove.ts";
import { createOut } from "./mineout.ts";
import { createDeep } from "./deepway.ts";
import { createWarp } from "../../render/warpwindow.ts";

const A = MINE.at;
export function createMineWay(k: Kit): Way {
  const g = new THREE.Group(), own = new THREE.Group(); k.root.add(g, own); const shafts = newSwitch(), cavern = newSwitch(), hall = newSwitch(), look = { panel: 7, edge: 0.22, grime: 0.85, seed: 31 }, sm = steel(look, shafts), cm = steel(look, cavern), hm = steel(look, hall);
  const warp = createWarp(), wall = wallMaterial(shafts, warp), rock = createRock(wall, wallMaterial(cavern, warp)), gear = createGear(sm, cm), near = [...rock.shafts, ...gear.shafts], cave = [...rock.cavern, ...gear.cavern]; for (const p of rock.shafts) p.mesh.onBeforeRender = (gl) => { if (p.from > 6000) warp.draw(gl); }; for (const p of [...near, ...cave, rock.giant]) { p.mesh.visible = false; g.add(p.mesh); }
  // the hall at the bottom: one stretch of it, over and over
  const hr = hallPiece(wallMaterial(hall, warp), HALL_LAMPS); need(hr); const hg = bake(hallGear().done(), [0, 0, 0], HALL_LAMPS), halls = [0, 1, 2, 3].map(() => { const q = new THREE.Group(); q.add(new THREE.Mesh(hr.mesh.geometry, hr.mesh.material), new THREE.Mesh(hg, hm)); q.visible = false; own.add(q); return q; });
  const moves = createMoves(own, { sm, cm, hm, shafts, cavern, hall });
  // made one after the other while the title is up; what is needed before that is made at once
  const deep = createDeep(k, own, warp, wall, hm, { shafts, hall });
  const out = createOut(k, own);
  const later: Piece[] = [rock.giant, ...near, ...cave].sort((a, b) => a.from - b.from), next = () => { const p = later.shift(); if (!p) return; need(p); setTimeout(next, 12); }; setTimeout(next, 400);
  const show = (p: Piece, on: boolean) => { if (on) need(p); p.mesh.visible = on; }, L3 = [0, 0, 0];
  return {
    update(n: Now) {
      const { m, d, sec, a } = n, s = d - A, on = m.route === 1 && s > -200; g.visible = own.visible = on; if (!on) return; inWorld(g); for (const q of [sm, cm, hm]) q.u.uTime.value = sec; const q = m.sp ?? {};
      show(rock.giant, s < PLACE.mouth + 40); for (const p of near) show(p, p.to > s - 60 && p.from < s + 1150); for (const p of cave) show(p, s > PLACE.tight + 200 && s < PLACE.out + 160);
      halls.forEach((h, i) => { const D = NEST.at + 120 + (Math.floor((s - NEST.at - 120 - 90) / NEST.period) + i) * NEST.period; h.visible = D >= NEST.at + 119 && s > NEST.at - 1100 && s < PLACE.shaft - 100; if (h.visible) onRail(h, A + D); });
      // the switches: in the hall the lamps go out when she leaves her tear; in the way out only the red ones burn, and they flash
      const dk = q.who === 2 ? lerp(q.pdk ?? 0, q.dk ?? 0, a) : 0, beat = sec * 88; hall.uLamps.value.setScalar(1 - dk); hm.u.uGlow.value = 1 - dk * 0.97; hall.uBeat.value.set((sec * 60) % 170, 1 - dk * 0.75, 0); for (const w of [shafts, cavern]) w.uBeat.value.set(beat % 170, 1, 0);
      shafts.uLamps.value.setScalar(m.mode === 3 ? 0.35 + 0.95 * (Math.sin(sec * 7) > 0 ? 1 : 0) : 1); sm.u.uGlow.value = m.mode === 3 ? 0.5 + 0.7 * (Math.sin(sec * 7) > 0 ? 1 : 0) : 1;
      const dead = q.who !== 2 && q.ph === 3 ? clamp((q.T - 150) / 190) : 0; cavern.uLamps.value.setRGB(1, 1 - dead * 0.75, 1 - dead * 0.9).multiplyScalar(1 - dead * 0.35 + dead * 0.4 * Math.sin(sec * 23)); cm.u.uGlow.value = 1 - dead * 0.6;
      moves.update(n, s, (n, s, l, g) => { deep.update(n, s, l, g); out.update(n, l, g); });
    },
    light({ v, d, m }: Now, { lamps, head }) {
      const s = d - A; if (m.route !== 1 || s < PLACE.mouth - 200 || s > PLACE.exit) return;
      // the lamps' light on what flies: as much as there is where you are, and where you look
      const sx = v.level!.x, sy = v.level!.y, hallIn = s > NEST.at + 100 && s < PLACE.shaft, on = hallIn ? hall : s > PLACE.in && s < PLACE.out ? cavern : shafts; [0, 95].forEach((by, i) => {
        const l = lamps[i], at = m.arena ? [sx, sy] : [sx * (i ? 0.4 : 1), sy * (i ? 0.4 : 1)], S = hallIn ? (((s + by - NEST.at - 120) % NEST.period) + NEST.period) % NEST.period : s + by; if (hallIn) lightAt([at[0], at[1], -S], [0, 1, 0], L3, 0.5, HALL_LAMPS); else lightAt(world(S, at[0], at[1]), [0, 1, 0], L3, 0.5);
        { const gr = grownAt(s + by) * (hallIn ? 0.08 : 1); L3[0] += 0.36 * gr; L3[1] += 0.13 * gr; L3[2] += 0.36 * gr; } const c = on.uLamps.value, R = L3[0] * c.r, G = L3[1] * c.g, B = L3[2] * c.b, k = Math.max(R, G, B, 1e-4), p = mapped(at[0], at[1] + 13 + 6 * i, -by + 4); l.position.set(p[0], p[1], p[2]); l.color.setRGB(R / k, G / k, B / k); l.intensity = Math.min(2, k) * (i ? 500 : 150); l.distance = i ? 190 : 70;
      }); lamps[2].intensity = 0; head.intensity *= m.arena ? 0.8 : s > PLACE.out && s < NEST.at ? 4.5 : hallIn ? 0.25 : 0.42; moves.light(lamps[2]); const ql = deep.queen.light; if (ql.k > 0) { lamps[2].position.set(ql.x, ql.y, ql.z); lamps[2].color.setRGB(...ql.c); lamps[2].intensity = ql.k; lamps[2].distance = 420; }
    },
  };
}
