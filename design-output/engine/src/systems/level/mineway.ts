// mineway.ts — the mine in its asteroid, drawn: what there is on the second way out. The rock: minerock.ts; what was built into it:
// minegear.ts; its light: minelight.ts; its boss: minequeen.ts. Sim: sim/mission/mine.ts, mineplay.ts, queen.ts.
import * as THREE from "three";
import type { Kit, Now, Way } from "./ways.ts";
import { inWorld } from "../../render/bend.ts";
import { MINE } from "../../sim/mission/spurs.ts";
import { PLACE } from "../../sim/mission/mine.ts";
import { createRock } from "./minerock.ts";
import { createGear } from "./minegear.ts";
import { newSwitch, steel, wallMaterial } from "./minelight.ts";

const A = MINE.at;
export function createMineWay(k: Kit): Way {
  const g = new THREE.Group(); k.root.add(g); const shafts = newSwitch(), cavern = newSwitch(), look = { panel: 7, edge: 0.22, grime: 0.85, seed: 31 }, sm = steel(look, shafts), cm = steel(look, cavern);
  const rock = createRock(wallMaterial(shafts), wallMaterial(cavern)), gear = createGear(sm, cm), near = [...rock.shafts, ...gear.shafts], hall = [...rock.cavern, ...gear.cavern]; for (const p of [...near, ...hall, rock.giant]) { p.mesh.visible = false; g.add(p.mesh); }
  return {
    update({ m, d, sec }: Now) {
      const s = d - A, on = m.route === 1 && s > -200; g.visible = on; if (!on) return; inWorld(g); for (const q of [sm, cm]) q.u.uTime.value = sec;
      rock.giant.mesh.visible = s < PLACE.mouth + 40; for (const p of near) p.mesh.visible = p.to > s - 60 && p.from < s + 1100; for (const p of hall) p.mesh.visible = s > PLACE.tight + 200 && s < PLACE.shaft + 300;
    },
  };
}
