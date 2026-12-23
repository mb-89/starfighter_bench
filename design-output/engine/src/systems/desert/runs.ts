// runs.ts — the canyon run's gates and the test stand in one: put up, kept in time with the simulation, and the best times written
// on them, in figures of light, whenever one changes (core/best.ts).
import * as THREE from "three";
import { best, clock, version } from "../../core/best.ts";
import { GO, STOP } from "../../sim/mission/canyon.ts";
import { DUCTS } from "../../sim/mission/ducts.ts";
import type { Mission } from "../../sim/mission/types.ts";
import { board, runGates } from "./rungates.ts";
import { buildStand, slate } from "./stand.ts";
import { AMBER, Kit, lamp, works } from "./trackkit.ts";
import { figures } from "./waykit.ts";

export interface Runs { group: THREE.Group; /** you are so deep in a duct that nothing outside can be seen */ shut(m: Mission): boolean; update(m: Mission, sec: number, eye: THREE.Vector3): void }
export function* buildRuns(): Generator<void, Runs> {
  const group = new THREE.Group(), wm = works(), gates = (yield* runGates()).map((k) => { const m = new THREE.Mesh(k.done(), wm); m.castShadow = true; m.receiveShadow = true; group.add(m); return m; }), stand = yield* buildStand(); group.add(stand.group);
  const times = new THREE.Mesh(new THREE.BufferGeometry(), wm); group.add(times); let shown = -1;
  const write = () => { const k = new Kit(2000); [board(GO), board(STOP), ...DUCTS.map((_, i) => slate(i))].forEach((q, i) => { const t = best(Math.max(0, i - 1)); figures(k, q.m, q.x, q.y, q.out, t ? clock(t) : "-:--.--", q.h, lamp(AMBER, t ? 3 : 1.2)); }); times.geometry.dispose(); times.geometry = k.done(); shown = version; };
  return { group, shut: (m) => { const co = m.co; return !!co && co.duct >= 0 && co.s > 70 && co.s < DUCTS[co.duct].line.long - 200; },
    update(m, sec, eye) { if (shown !== version) write(); const inside = this.shut(m); times.visible = !inside; for (const g of gates) g.visible = !inside; stand.group.children[0].visible = stand.group.children[1].visible = !inside; stand.update(sec, sec * 120, eye, m.co); } };
}
