// layoutrun — how well do the plates in frigate-layout.ts follow the bow the model shows?
//   npx vite-node tools/frigate-fit/layoutrun.ts            the three scores
//   npx vite-node tools/frigate-fit/layoutrun.ts -- maps    … and a character map of each state
// Three states: the eye sealed, the eye bared, and every turret shot away.
import { FRIGATE } from "../../src/frigate-layout.ts";
import { field, describe, picture, slid, type Plate } from "./fit.ts";

declare const process: { argv: string[] }; // (no node typings in this project)

const fixed = FRIGATE.plates as Plate[], lids = FRIGATE.shutterPlates as Plate[];
const states: [string, ReturnType<typeof field>, number][] = [
  ["sealed", field(0.5, 0), 0],
  ["bared", field(0.5, 1), 1],
  ["no turrets", field(0.5, 0, false), 0],
];
for (const [name, f, shutter] of states) console.log(describe(name.padEnd(10), f, fixed.concat(slid(lids, shutter))));
if (process.argv.includes("maps")) {
  for (const [name, f, shutter] of states) {
    console.log(`── ${name} ──`);
    console.log(picture(f, fixed.concat(slid(lids, shutter))));
  }
}
