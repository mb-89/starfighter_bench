// data.mjs — what the demo page loads: each ship whole (out of the fleet's file), in pieces, and the random cells.
import { readFileSync, writeFileSync, mkdirSync, cpSync } from "node:fs";
const out = ".cache/breakup/data", fleet = JSON.parse(readFileSync("public/fleet/fleet.json", "utf8")); mkdirSync(out, { recursive: true });
for (const id of ["interceptor", "swarmer", "gunship", "frigate", "cruiser", "platform", "turret"]) writeFileSync(`${out}/${id}.json`, JSON.stringify({ ...fleet, models: { [id]: fleet.models[id] } }));
cpSync("public/fleet/wrecks", `${out}/wrecks`, { recursive: true }); cpSync("tools/breakup/data/cells.json", `${out}/cells.json`);
