// fitrun — score the plates in the layout, then anneal a set from a hand-made start.
//   npx vite-node tools/frigate-fit/fitrun.ts -- [iterations] [seed] [drop: index of a START plate to leave out, repeatable as 100+index]
import { FRIGATE } from "../../src/frigate-layout.ts";
import { field, fields, describe, picture, anneal, mirror, slid, round1, type Plate } from "./fit.ts";

declare const process: { argv: string[] }; // (no node typings in this project)

const args = process.argv.filter((a) => /^\d+$/.test(a)).map(Number);
const iterations = args[0] ?? 20000, seed = args[1] ?? 1;
const drop = new Set(args.slice(2).map((v) => v - 100));

const coarse = fields(1), fine = fields(0.5);
const wrecked = field(0.5, 0, false); // sealed, every turret shot away: the stumps are hull now

// the plates that ride the lids are placed by hand (three a lid): the annealer only moves the fixed ones
export const SHUTTERS = FRIGATE.shutterPlates as Plate[];

const both = (name: string, fixed: Plate[], shutters: Plate[]) => {
  console.log(describe(`${name} · sealed`, fine.shut, fixed.concat(slid(shutters, 0))));
  console.log(describe(`${name} · bared `, fine.open, fixed.concat(slid(shutters, 1))));
  console.log(describe(`${name} · no turrets`, wrecked, fixed.concat(slid(shutters, 0))));
};
both("in the layout now", FRIGATE.plates as Plate[], SHUTTERS);

// half-set (x ≥ 0), mirrored on the way out
const START: Plate[] = [
  { x: 0, y: 11.5, z: 1.9, r: 4.5 }, { x: 7.5, y: 11.5, z: 1.9, r: 4.5 },
  { x: 0, y: -11.5, z: 1.9, r: 4.5 }, { x: 7.5, y: -11.5, z: 1.9, r: 4.5 },
  { x: 11.4, y: 0, z: 1.8, r: 4.4 },
  { x: 19, y: 0.2, z: 11.2, r: 9.6 }, { x: 31, y: 0.8, z: 12.3, r: 7.2 }, { x: 39.5, y: 1.5, z: 20.2, r: 4.6 }, { x: 44.5, y: 2.1, z: 27.7, r: 2.6 },
  { x: 25, y: 4, z: 4, r: 4 }, { x: 18, y: -5, z: 3, r: 4 },
].filter((_, i) => !drop.has(i));
both("start", mirror(START), SHUTTERS);
const t0 = Date.now();
const best = round1(anneal(coarse, START, SHUTTERS, iterations, seed));
console.log(`annealed ${iterations} steps in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
both("annealed", mirror(best), SHUTTERS);
console.log("sealed:");
console.log(picture(fine.shut, mirror(best).concat(slid(SHUTTERS, 0))));
console.log("no turrets:");
console.log(picture(wrecked, mirror(best).concat(slid(SHUTTERS, 0))));
console.log("bared:");
console.log(picture(fine.open, mirror(best).concat(slid(SHUTTERS, 1))));
console.log(JSON.stringify(best));
