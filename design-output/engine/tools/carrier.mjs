// carrier.mjs — pictures of the carrier from outside and along the way through it, headless.
//   node tools/carrier.mjs side q bow … [--out=dir] [--size=1280x720]     (no names: all of them)
import { createRequire } from "node:module";
import { createServer } from "vite";
import { mkdirSync, readFileSync } from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright");
const args = process.argv.slice(2), opt = (k, d) => (args.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3), out = opt("out", "out"), [W, H] = opt("size", "1280x720").split("x").map(Number);
const WARM = 0xf2efe6, PI = Math.PI, c = (p, at = [0, 0, 0], yaw = 0, mat, mirror) => ({ m: "carrier", p, at, yaw, mat, mirror });
const SUN = [0.35, 0.65, 0.94]; // on the near flank's side, a little from the bow, 33° up
// the whole ship, put together the way the level does it
// the looks the model asks for (notes.wear)
const { wear: LOOK } = JSON.parse(readFileSync("public/fleet/fleet.json", "utf8")).models.carrier.notes, OUT = LOOK.hull, IN = LOOK.corridor, HANG = LOOK.bays, HALL = LOOK.hall;
const outside = [c("hull", undefined, 0, OUT), c("drives", undefined, 0, LOOK.drives), c("hangar", undefined, 0, HANG), c("gate", undefined, 0, HANG), c("plug", undefined, 0, IN), c("exitbay", undefined, 0, HANG)];
const inside = [...outside, c("bend", [0, 0, -700], 0, IN)];
const LEFT = PI / 2; // heading −x
inside.push(c("cargoEnd", [-420, 0, -1000], LEFT, IN), c("cargoEnd", [-1150, 0, -1000], LEFT, IN));
for (let i = 0; i < 2; i++) inside.push(c(i % 2 ? "ribB" : "ribA", [-330 - i * 60, 0, -1000], LEFT, IN));
for (let i = 0; i < 6; i++) inside.push(c(i % 2 ? "cargoB" : "cargoA", [-430 - i * 120, 0, -1000], LEFT, HALL));
for (let i = 0; i < 6; i++) inside.push(c(i % 2 ? "ribB" : "ribA", [-1190 - i * 60, 0, -1000], LEFT, IN));
inside.push(c("container", [-700, 18, -1055], LEFT, IN), c("bridge", [-700, 0, -1000], LEFT, IN), c("container", [-960, 18, -930], LEFT, IN), c("bridge", [-960, 0, -1000], LEFT, IN));
for (let i = 0; i < 28; i++) inside.push(c(i % 2 ? "engineB" : "engineA", [-2030 - i * 60, 0, -1000], LEFT, IN));
inside.push(c("bend", [-3700, 0, -1000], LEFT, IN, true));
for (let i = 0; i < 20; i++) { const a = (i / 20) * PI * 2; inside.push({ m: "reactor", p: i % 10 === 5 ? "gate" : "seg", at: [-1750 - Math.sin(a) * 250, 0, -1000 - Math.cos(a) * 250], yaw: a, mat: { windows: 0, seed: 3 } }); }
const ins = (eye, to, lamps, fov = 60, o = {}) => ({ items: inside, v: { eye, to, fov, lamps, head: 420, ...o } });
const HL = (x, z) => [[x, 70, z(0), 4200, WARM], [x, 70, z(1), 4200, WARM], [x, 70, z(2), 4200, WARM], [x + 150, -20, z(1), 1400, 0xffb066], [x - 150, -20, z(1), 1400, 0xffb066], [x, 70, z(3), 4200, WARM]];
const VIEWS = {
  side: { items: outside, v: { eye: [-1600, 200, 4600], to: [-1600, 60, 0], fov: 53, sun: SUN } }, // picture width 7.0 km·16/9: the ship fills ~70 %
  q: { items: outside, v: { eye: [2700, 900, 2300], to: [-900, 0, -700], fov: 50, sun: SUN } },
  stern: { items: outside, v: { eye: [-7600, 900, 1900], to: [-3300, 0, -900], fov: 45, sun: SUN } },
  low: { items: outside, v: { eye: [1900, -900, 1900], to: [-900, 0, -600], fov: 55, sun: SUN } },
  top: { items: outside, v: { eye: [-1600, 7200, -999], to: [-1600, 0, -1000], fov: 45, sun: SUN } },
  along: { items: outside, v: { eye: [900, 60, 420], to: [-900, 10, 0], fov: 60, sun: SUN } },
  tower: { items: outside, v: { eye: [500, 700, 700], to: [-1000, 420, -900], fov: 50, sun: SUN, r: 1800 } },
  mouth: { items: inside, v: { eye: [60, 25, 300], to: [0, 5, 0], fov: 60, sun: SUN, r: 500, lamps: [[0, 95, -120, 4500, WARM], [0, 95, -300, 4500, WARM], [0, 95, -480, 4500, WARM], [-150, 60, -230, 2200, 0xffb066], [150, 60, -230, 2200, 0xffb066]] } },
  mouthfar: { items: inside, v: { eye: [420, 120, 800], to: [-100, 10, 0], fov: 60, sun: SUN, r: 900, lamps: [[0, 95, -120, 4500, WARM], [0, 95, -300, 4500, WARM], [0, 95, -480, 4500, WARM]] } },
  hangar: ins([0, 6, -20], [0, 8, -660], HL(0, (i) => -120 - i * 160)),
  hangar2: ins([0, 6, -330], [0, 14, -660], HL(0, (i) => -400 - i * 80)),
  hangarside: ins([-60, 10, -180], [220, 0, -330], HL(0, (i) => -180 - i * 120)),
  gate: ins([0, 4, -560], [0, 4, -660], HL(0, (i) => -480 - i * 60)),
  bend: ins([0, 4, -712], [-70, 2, -900], [[0, 26, -740, 900], [-60, -24, -880, 900], [-180, 26, -970, 900]]),
  bend2: ins([-3712, 4, -1000], [-3900, 2, -1070], [[-3740, 26, -1000, 900], [-3880, -24, -1060, 900], [-3970, 26, -1180, 900]]),
  cargo: ins([-440, 10, -1000], [-900, 10, -1000], [[-520, 60, -1000, 2600, WARM], [-680, 60, -1000, 2600, WARM], [-840, 60, -1000, 2600, WARM], [-1000, 60, -1000, 2600, WARM]]),
  cargo2: ins([-600, 40, -960], [-760, 0, -1100], [[-620, 60, -1000, 2600, WARM], [-740, 60, -1000, 2600, WARM], [-900, 60, -1000, 2600, WARM]]),
  engine: ins([-2010, 4, -1000], [-2300, 2, -1000], [[-2060, 20, -1000, 900], [-2150, -20, -1000, 900], [-2240, 20, -1000, 900]]),
  engine2: ins([-2400, 8, -985], [-2470, 0, -1060], [[-2430, 20, -1000, 900], [-2500, -20, -1000, 900]], 70),
  exitin: ins([-4000, 6, -1312], [-4000, 4, -2000], HL(-4000, (i) => -1420 - i * 150)),
  exitside: ins([-3940, 10, -1480], [-4220, 0, -1640], HL(-4000, (i) => -1450 - i * 120)),
  exitout: { items: inside, v: { eye: [-4500, 160, -2900], to: [-4000, 0, -1980], fov: 55, sun: [0.3, 0.6, -0.9], r: 1200, lamps: [[-4000, 95, -1880, 4500, WARM], [-4000, 95, -1700, 4500, WARM]] } },
};
// the escort: gunships close to the player, a cruiser and frigates in formation beside the carrier, pods leaving
{
  const { models: FL } = JSON.parse(readFileSync("public/fleet/fleet.json", "utf8")), E = -PI / 2; // noses to +x, as the carrier's bow
  const ship = (m, at, yaw = E, guns = false) => [...FL[m].parts.map((q) => ({ m, p: q.id, at, yaw })), ...(guns ? FL[m].mounts.filter((g) => g.up[1] > 0).flatMap((g) => FL.turret.parts.map((q) => { const [x, y, z] = g.at.map((v) => v * FL[m].scale), k = Math.cos(yaw), s = Math.sin(yaw); return { m: "turret", p: q.id, at: [at[0] + x * k + z * s, at[1] + y, at[2] - x * s + z * k], yaw }; })) : [])];
  const guns = [ship("gunship", [74, -34, 80], E, true), ship("gunship", [-96, -30, 40], E, true), ship("gunship", [190, 40, -120], E, true)].flat();
  VIEWS.formation = { items: [...outside, ...ship("cruiser", [300, 60, 900]), ...ship("cruiser", [-1500, -120, 1300]), ...ship("frigate", [900, -60, 700]), ...ship("frigate", [-500, 160, 1500])], v: { eye: [700, 260, 2500], to: [-300, 0, 500], fov: 62, sun: SUN } };
  VIEWS.beside = { items: [...ship("cruiser", [0, 0, -400]), ...ship("frigate", [360, -20, -420]), ...guns], v: { eye: [40, 8, 200], to: [60, 4, 0], fov: 68, sun: SUN, r: 600 } };
  VIEWS.chase = { items: [...ship("gunship", [0, 0, 0], PI, true), ...ship("gunship", [-46, 14, -70], PI, true), ...ship("gunship", [60, -10, -110], PI, true), ...ship("interceptor", [24, 16, 20], PI)], v: { eye: [-14, 10, 95], to: [4, 2, 0], fov: 50, sun: [-0.4, 0.6, 0.9], r: 200 } };
  VIEWS.pods = { items: Array.from({ length: 16 }, (_, i) => ship("pod", [((i * 37) % 60) - 30, ((i * 23) % 34) - 17, -((i * 53) % 90)], E + ((i * 7) % 5) * 0.12)).flat(), v: { eye: [-6, 3, 24], to: [0, 0, -30], fov: 68, sun: SUN, r: 100 } };
}
const names = args.filter((a) => !a.startsWith("--")); mkdirSync(out, { recursive: true });
const vite = await createServer({ configFile: false, root: process.cwd(), server: { port: 0 }, logLevel: "error", optimizeDeps: { include: ["three"] }, cacheDir: opt("cache", ".cache/vite") });
await vite.listen();
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const p = await b.newPage({ viewport: { width: W, height: H } });
const seen = new Set(), say = (t) => { if (!seen.has(t)) { seen.add(t); console.log(t); } };
p.on("pageerror", (e) => say("ERR " + String(e))); p.on("console", (m) => { if (m.type() === "error") say(m.text().slice(0, 400)); });
await p.goto(`http://localhost:${vite.httpServer.address().port}/gallery.html`);
await p.waitForFunction(() => window.ready, null, { timeout: 50000 });
for (const n of names.length ? names : Object.keys(VIEWS)) { const q = VIEWS[n]; if (!q) { console.log("no view", n); continue; } await p.evaluate(([i, v]) => window.place(i, v), [q.items, q.v]); await p.screenshot({ path: `${out}/${n}.png` }); console.log(`${out}/${n}.png`); }
await b.close(); await vite.close();
