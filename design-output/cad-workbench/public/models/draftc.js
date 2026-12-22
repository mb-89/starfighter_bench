// draftc.js — the Starfighter ship, Draft C: from the owner's pencil sketch (2026-12-20).
//
// The sketch (front view, rear view, wing detail, plan):
//   - a wide, flat body whose cross-section is a long octagon (angled corners,
//     short side edges);
//   - a blunt centre nose ahead of the side blocks; the cockpit is part of the
//     shape: its window is the top face of the centre body, edges and all, a small fin behind;
//   - the centre body runs back as a ridge; on top at the back it ends in a spoiler,
//     and the keel below ends in one too;
//   - round intakes in the front faces of the side blocks;
//   - the whole back is set in, with a rim around it. In it, calm and symmetrical:
//     one round main drive closed by a real iris, three small thrusters on each side;
//   - on each side point a box-like stub wing; flaps hinge on its tip. Battle: flaps
//     out flat, a longer wing. Speed and warp: the upper flap up, the lower flap down.
// Revision 2 (owner's marks on screenshots): the centre body keeps its width behind the
// cockpit, the nose is one smooth curve, the window follows the body's edges, spoilers at
// the back, a round iris, a slimmer body, and the thrusters and intakes move with the body.
// Revision 3: four guns, one in each angled corner face. Battle, in order: the bay doors open,
// the receivers rise out on two-axis gimbals (a turntable and a fork, like a laser tracker),
// then the barrels are pushed out through the receivers and click in. The barrels are longer
// than the hull they sit on. Overheating: the hot barrel goes back in and a fresh one comes out.
// The gimbals follow the reticle a little (the two aim poses).
// Revision 10 (owner): one long bay in each corner face. The guns come out in its middle, slide to its front to shoot ahead and to
// its back, turned round, to shoot over the tail; they are heavier. No radiators any more: the barrels glow. The rocket cells
// sit on the ridge of the centre body.
// Revision 4: the bay doors slide in under the skin (out of the gimbals' way). Radiators behind
// each gun glow with the guns' heat (overdrive: all of them, all the time). Six rocket cells on
// top, three a side, in line with the gun bays: a light ring shows each one ready; a rocket pops
// up, its thrusters turn it to the target, then it goes. Six drones underneath, three a side,
// in the same places: they pop out to the left and right like flares and come back by themselves.
// Revision 7 (second design session): the baseline (sharper chine, panel seams, gimbal fix) is kept
// as draftc-base.js. Here: a grille at the nose tip, winglets on the flap tips, the fuller nose,
// and silhouette proposals (params under "Silhouette": nacelle pods, fin and tail blades off by default).
// Revision 8: the owner chose the interceptor (dart proportions, wings down) without the fin;
// the proposal buttons are gone, their numbers stay as sliders.
// Metres; x right, y up, nose to −z.

import { fronts } from "./fronts.js";
import { helpers, turn, slide, stretch } from "./lib.js";

const DEG = Math.PI / 180;

export const model = {
  name: "Starfighter: Draft C (owner's sketch)",
  units: "m",
  note: "Battle now also brings the shield lance out with the guns and raises the shield; the warp stows it. Revision 8: the interceptor (your choice from the silhouette proposals, without the fin): 30 m long, 11 m wide, the nose far ahead, bigger swept wings tilted 16° down. The other proposals stay as sliders under Silhouette (nacelle pods, arrowhead via Side block front, fin, tail blades). Revision 7: silhouette proposals as buttons (1 twin nacelles, 2 arrowhead, 3 shark fin, 4 wings down, 5 tail blades, 6 dart, and two picks that combine them; Current puts them back; their numbers are under Silhouette). Also: the nose tip set in as a grille, winglets with a forward spike on the flap tips (they fold with the flaps), the gun turntables down in the bay with long arms, the fuller nose you saved (curve 2.3, tip 3.2 m, window 5 m), panel seams and the sharper chine (the baseline, kept as its own model). Revision 6: the shield lance under the hull (Shield, Railgun, Lance in; it drops, slides forward and its mast telescopes far past the nose; the tip throws the shield, the coil bands glow as the railgun charges), and refinement proposals A–D as buttons (Current puts them back). Revision 5: the drives' flames (blue main drive, yellow thrusters; Drives: energy, afterburner), and the warp switchover in order: guns in, doors shut, flaps up, iris open. Boosting no longer changes the shape. Revision 4: sliding bay doors, radiators that glow with heat (Heat slider, Overdrive), six rockets on top with ready lights (Launch, Rockets ready), six drones underneath (Drones out). Revision 3: four guns in the corner bays (Battle: doors, then receivers on gimbals, then barrels; Barrel change). Revision 2: smooth nose that keeps its width, window following the body's edges, spoilers at the back, a real iris, slimmer body; thrusters and intakes move with the body. Mode buttons: battle, overdrive, warp, barrel change.",
  params: [
    // body (owner's values, then a bit slimmer)
    { id: "len", label: "Length", group: "Body", min: 16, max: 50, step: 0.1, def: 30, unit: "m" },
    { id: "bodyW", label: "Width (the whole body)", group: "Body", min: 8, max: 24, step: 0.1, def: 11, unit: "m" },
    { id: "bodyH", label: "Height", group: "Body", min: 2, max: 7, step: 0.05, def: 3.8, unit: "m" },
    { id: "sideS", label: "Side edge height", group: "Body", min: 0.1, max: 5, step: 0.05, def: 0.95, unit: "m" },
    { id: "endC", label: "Corner slope (how far in the corners run)", group: "Body", min: 0.2, max: 6, step: 0.05, def: 2.3, unit: "m" },
    { id: "frontSlope", label: "Side block front slope", group: "Body", min: 0, max: 10, step: 0.05, def: 1.6, unit: "m" },
    { id: "frontNarrow", label: "Side block front: narrower by (of the slope)", group: "Body", min: 0, max: 1, step: 0.01, def: 0.4 },
    // nose and cockpit
    { id: "noseOut", label: "Nose ahead of the side blocks", group: "Nose and cockpit", min: 0, max: 18, step: 0.1, def: 12, unit: "m" },
    { id: "noseW", label: "Nose tip width", group: "Nose and cockpit", min: 0.6, max: 7, step: 0.05, def: 1.9, unit: "m" },
    { id: "noseH", label: "Nose tip height", group: "Nose and cockpit", min: 0.3, max: 3, step: 0.05, def: 1.0, unit: "m" },
    { id: "noseY", label: "Nose tip up / down", group: "Nose and cockpit", min: -1.5, max: 1, step: 0.05, def: -0.4, unit: "m" },
    { id: "noseCurve", label: "Nose curve: straight ↔ full", group: "Nose and cockpit", min: 1, max: 3, step: 0.05, def: 2.3 },
    { id: "fusW", label: "Centre body width", group: "Nose and cockpit", min: 2.5, max: 12, step: 0.05, def: 6.7, unit: "m" },
    { id: "humpH", label: "Centre ridge above the body", group: "Nose and cockpit", min: 0, max: 1.6, step: 0.05, def: 0.55, unit: "m" },
    { id: "spineW", label: "Centre ridge width at the back", group: "Nose and cockpit", min: 0.6, max: 12, step: 0.05, def: 2.6, unit: "m" },
    { id: "keelH", label: "Keel below the body", group: "Nose and cockpit", min: 0, max: 1.2, step: 0.05, def: 0.45, unit: "m" },
    { id: "canZ", label: "Cockpit: where the nose reaches full height (back from the tip)", group: "Nose and cockpit", min: 1, max: 18, step: 0.1, def: 7.5, unit: "m" },
    { id: "canLen", label: "Window length", group: "Nose and cockpit", min: 1, max: 9, step: 0.05, def: 5, unit: "m" },
    { id: "canIn", label: "Window: frame width at the edges", group: "Nose and cockpit", min: 0, max: 1, step: 0.01, def: 0.12, unit: "m" },
    { id: "grille", label: "Nose tip set in (a grille, like the back): depth", group: "Nose and cockpit", min: 0, max: 1.2, step: 0.01, def: 0.45, unit: "m" },
    { id: "grilleRim", label: "Nose grille: rim width", group: "Nose and cockpit", min: 0.05, max: 0.6, step: 0.01, def: 0.14, unit: "m" },
    { id: "grilleBars", label: "Nose grille: bars", group: "Nose and cockpit", min: 0, max: 8, step: 1, def: 3 },
    { id: "intakeR", label: "Front intakes size", group: "Nose and cockpit", min: 0, max: 1.6, step: 0.01, def: 0.75, unit: "m" },
    { id: "intakePos", label: "Front intakes: centre ↔ side", group: "Nose and cockpit", min: 0, max: 1, step: 0.01, def: 0.5 },
    // the back
    { id: "rim", label: "Rim width", group: "Back", min: 0.1, max: 1.5, step: 0.01, def: 0.4, unit: "m" },
    { id: "recess", label: "How deep the back is set in", group: "Back", min: 0.1, max: 2.5, step: 0.05, def: 0.7, unit: "m" },
    { id: "driveR", label: "Main drive (iris) size", group: "Back", min: 0.5, max: 3, step: 0.01, def: 1.3, unit: "m" },
    { id: "irisN", label: "Iris blades", group: "Back", min: 8, max: 18, step: 1, def: 14 },
    { id: "smallR", label: "Small thruster size", group: "Back", min: 0.15, max: 0.9, step: 0.01, def: 0.4, unit: "m" },
    { id: "smallPos", label: "Small thrusters: centre ↔ side", group: "Back", min: 0, max: 1, step: 0.01, def: 0.35 },
    { id: "smallGap", label: "Small thruster spacing", group: "Back", min: 0.4, max: 3, step: 0.01, def: 1.05, unit: "m" },
    { id: "spoilRun", label: "Spoilers: start ahead of the back", group: "Back", min: 0.5, max: 10, step: 0.05, def: 3.5, unit: "m" },
    { id: "spoilOut", label: "Spoilers: reach behind the back", group: "Back", min: 0, max: 4, step: 0.05, def: 1.2, unit: "m" },
    { id: "spoilUp", label: "Spoilers: rise (top up, bottom down)", group: "Back", min: 0, max: 2, step: 0.01, def: 0.5, unit: "m" },
    // guns
    { id: "gunPos", label: "Gun bays: back from the side blocks' front", group: "Guns", min: 0, max: 12, step: 0.05, def: 0.9, unit: "m" },
    { id: "gunRun", label: "Guns slide by, to the front and to the back", group: "Guns", min: 0, max: 5, step: 0.05, def: 3.3, unit: "m" },
    { id: "gunLen", label: "Receiver length", group: "Guns", min: 1.5, max: 6, step: 0.05, def: 4.0, unit: "m" },
    { id: "gunW", label: "Receiver width", group: "Guns", min: 0.3, max: 1.4, step: 0.01, def: 1.14, unit: "m" },
    { id: "gunH", label: "Receiver height", group: "Guns", min: 0.3, max: 1.2, step: 0.01, def: 1.0, unit: "m" },
    { id: "barrelLen", label: "Barrel length (out of the receiver)", group: "Guns", min: 1, max: 16, step: 0.05, def: 6.4, unit: "m" },
    { id: "barrelR", label: "Barrel size", group: "Guns", min: 0.05, max: 0.4, step: 0.005, def: 0.275, unit: "m" },
    { id: "aimMax", label: "Follows the reticle by up to", group: "Guns", min: 0, max: 20, step: 0.5, def: 10, unit: "°" },
    // rockets on the ridge of the centre body, drones under it, three a side
    { id: "rkR", label: "Rocket cell size", group: "Rockets and drones", min: 0.2, max: 0.7, step: 0.01, def: 0.36, unit: "m" },
    { id: "rkLen", label: "Rocket length", group: "Rockets and drones", min: 0.8, max: 3, step: 0.05, def: 1.6, unit: "m" },
    { id: "rkPos", label: "Cells: centre ↔ side", group: "Rockets and drones", min: 0, max: 1, step: 0.01, def: 0.5 },
    { id: "rkGap", label: "Cell spacing", group: "Rockets and drones", min: 0.6, max: 3, step: 0.01, def: 1.25, unit: "m" },
    { id: "rkZ", label: "Cells fore / aft", group: "Rockets and drones", min: -6, max: 6, step: 0.05, def: 0, unit: "m" },
    { id: "drSize", label: "Drone size", group: "Rockets and drones", min: 0.5, max: 2.5, step: 0.01, def: 1.6, unit: "m" },
    // the shield lance: under the hull, like a big underslung cannon; antenna and railgun in one
    { id: "lnLen", label: "Lance length (stowed)", group: "Shield lance", min: 6, max: 16, step: 0.1, def: 11, unit: "m" },
    { id: "lnW", label: "Lance width", group: "Shield lance", min: 0.5, max: 2, step: 0.01, def: 1.0, unit: "m" },
    { id: "lnH", label: "Lance height", group: "Shield lance", min: 0.4, max: 1.5, step: 0.01, def: 0.75, unit: "m" },
    { id: "lnOut", label: "Lance: how far below the hull when stowed", group: "Shield lance", min: 0, max: 0.6, step: 0.01, def: 0.25, unit: "m" },
    { id: "lnDrop", label: "Lance: drops down by", group: "Shield lance", min: 0.3, max: 2.5, step: 0.05, def: 1.0, unit: "m" },
    { id: "lnRun", label: "Lance: slides forward by", group: "Shield lance", min: 2, max: 12, step: 0.1, def: 7, unit: "m" },
    { id: "lnExt", label: "Lance: mast extends by (two telescoping stages)", group: "Shield lance", min: 2, max: 18, step: 0.1, def: 11, unit: "m" },
    { id: "lnHead", label: "Lance tip size", group: "Shield lance", min: 0.4, max: 2, step: 0.01, def: 1.0, unit: "m" },
    // wings
    { id: "stubLen", label: "Stub wing length (always there)", group: "Side wings", min: 0.3, max: 5, step: 0.05, def: 1.4, unit: "m" },
    { id: "stubT", label: "Stub thickness", group: "Side wings", min: 0.3, max: 2, step: 0.01, def: 0.8, unit: "m" },
    { id: "wingSpan", label: "Flap length", group: "Side wings", min: 1, max: 10, step: 0.05, def: 6, unit: "m" },
    { id: "wingT", label: "Flap thickness", group: "Side wings", min: 0.08, max: 0.6, step: 0.01, def: 0.22, unit: "m" },
    { id: "wingChord", label: "Wing root length", group: "Side wings", min: 3, max: 20, step: 0.1, def: 10.5, unit: "m" },
    { id: "wingTip", label: "Wing tip length (of the root)", group: "Side wings", min: 0.2, max: 1, step: 0.01, def: 0.55 },
    { id: "wingSweep", label: "Wing sweep", group: "Side wings", min: -3, max: 10, step: 0.05, def: 5, unit: "m" },
    { id: "wingBack", label: "Wing: distance from the back", group: "Side wings", min: 0, max: 16, step: 0.1, def: 1.8, unit: "m" },
    { id: "wlH", label: "Winglets: height (0 = none)", group: "Side wings", min: 0, max: 4, step: 0.05, def: 1.3, unit: "m" },
    { id: "wlSpike", label: "Winglets: spike ahead of the wing", group: "Side wings", min: 0, max: 4, step: 0.05, def: 1.2, unit: "m" },
    { id: "wlRake", label: "Winglets: rake back", group: "Side wings", min: -1, max: 3, step: 0.05, def: 0.9, unit: "m" },
    // look
    { id: "tone", label: "Hull paint lightness", group: "Paint", min: 0.1, max: 1, step: 0.01, def: 0.72 },
    { id: "hue", label: "Stripe colour (hue)", group: "Paint", min: 0, max: 360, step: 1, def: 14, unit: "°" },
    // refinements (the proposals switch these on; off, the design is as it was)
    { id: "flare", label: "Back rim flares out by", group: "Refinements", min: 0, max: 0.8, step: 0.01, def: 0, unit: "m" },
    { id: "flareRun", label: "Rim flare: starts ahead of the back", group: "Refinements", min: 0.4, max: 4, step: 0.05, def: 1.4, unit: "m" },
    { id: "seams", label: "Panel seams (0 off · 1 on)", group: "Refinements", min: 0, max: 1, step: 1, def: 1 },
    { id: "front", label: "Front: 0 as drawn · 1 chisel · 2 ram · 3 fork", group: "Refinements", min: 0, max: 3, step: 1, def: 0 },
    { id: "smooth", label: "Softened lines: how far corners are rounded (0 = as drawn)", group: "Refinements", min: 0, max: 0.9, step: 0.05, def: 0, unit: "m" },
    { id: "detail", label: "Fittings: canopy frame, hatch, intake vanes, vents, lights … (0 off · 1 on)", group: "Refinements", min: 0, max: 1, step: 1, def: 0 },
    // silhouette: from the proposals of rev 7 (the wings-down tilt is in use; the rest are off at 0)
    { id: "nacGap", label: "Nacelles: open gap between fuselage and pods (0 = one body)", group: "Silhouette", min: 0, max: 2.5, step: 0.05, def: 0, unit: "m" },
    { id: "nacWeb", label: "Nacelles: pylon thickness", group: "Silhouette", min: 0.2, max: 2, step: 0.05, def: 0.5, unit: "m" },
    { id: "dorsal", label: "Dorsal fin height (0 = none)", group: "Silhouette", min: 0, max: 4, step: 0.05, def: 0, unit: "m" },
    { id: "dorsalRun", label: "Dorsal fin: starts behind the window", group: "Silhouette", min: 0, max: 10, step: 0.1, def: 1.5, unit: "m" },
    { id: "wingDih", label: "Wings tilt: tips down ↔ up", group: "Silhouette", min: -35, max: 35, step: 1, def: -16, unit: "°" },
    { id: "tailOut", label: "Tail blades: reach behind the back (0 = none)", group: "Silhouette", min: 0, max: 7, step: 0.05, def: 0, unit: "m" },
    { id: "tailW", label: "Tail blades: width at the root", group: "Silhouette", min: 0.6, max: 3, step: 0.05, def: 1.6, unit: "m" },
  ],
  poses: [
    { id: "wings", label: "Wing flaps: out (battle) ↔ up and down (speed)", def: 0 },
    { id: "iris", label: "Main drive iris: closed ↔ open", def: 0 },
    { id: "doors", label: "Gun bay doors: closed ↔ open", def: 0 },
    { id: "guns", label: "Receivers: stowed ↔ out", def: 0 },
    { id: "barrel", label: "Barrels: in ↔ out", def: 0 },
    { id: "run", label: "Guns in their bays: at the front ↔ at the back", def: 0.5 },
    { id: "back", label: "Guns: pointing ahead ↔ over the tail", def: 0 },
    { id: "aimX", label: "Aim: left ↔ right (follows the reticle)", def: 0.5 },
    { id: "aimY", label: "Aim: down ↔ up (follows the reticle)", def: 0.5 },
    { id: "backX", label: "Aim over the tail: left ↔ right", def: 0.5 },
    { id: "backY", label: "Aim over the tail: down ↔ up", def: 0.5 },
    { id: "heat", label: "Gun heat (the barrels glow)", def: 0 },
    { id: "ready", label: "Rockets ready (0 … 6)", def: 1 },
    { id: "launch", label: "Rockets: pop up, turn, go", def: 0 },
    { id: "drones", label: "Drones: docked ↔ out", def: 0 },
    { id: "lance", label: "Shield lance: stowed ↔ out (drops, slides forward, extends)", def: 0 },
    { id: "shield", label: "Shield lance: shield up (the tip glows)", def: 0 },
    { id: "rail", label: "Shield lance: railgun charge", def: 0 },
    { id: "energy", label: "Drives: energy (below 1/3 the small thrusters go out; the game opens the iris with it)", def: 0.6 },
    { id: "boost", label: "Drives: afterburner (boost)", def: 0 },
  ],
  /** The game's modes. `steps` play one after another. The shield lance comes out with the guns
   * (owner: for now the shield is always on in battle; later, switching the shield off keeps it in). */
  modes: [
    { id: "battle", label: "Battle", steps: [{ wings: 0, iris: 0, doors: 1 }, { guns: 1, lance: 1 }, { barrel: 1, run: 0, shield: 1 }] },
    { id: "overdrive", label: "Overdrive", steps: [{ wings: 0, iris: 0, doors: 1 }, { guns: 1, lance: 1 }, { barrel: 1, run: 0, shield: 1 }, { heat: 1 }] },
    // the drives' configuration changes only for the warp: guns in, doors shut, flaps up, iris open, one
    // after another (the game plays them backward after the drop). Boosting only lights the afterburners.
    { id: "warp", label: "Warp", steps: [{ barrel: 0, run: 0.5, back: 0, aimX: 0.5, aimY: 0.5, heat: 0, shield: 0, rail: 0 }, { guns: 0, lance: 0 }, { doors: 0 }, { wings: 1 }, { iris: 1 }] },
    { id: "rear", label: "Turret (over the tail)", steps: [{ wings: 0, doors: 1 }, { guns: 1 }, { barrel: 1, run: 1, back: 1 }, { heat: 1 }] },
    { id: "shield", label: "Shield", steps: [{ lance: 1 }, { shield: 1 }] },
    { id: "railgun", label: "Railgun", steps: [{ lance: 1 }, { shield: 1 }, { rail: 1 }] },
    { id: "stowLance", label: "Lance in", steps: [{ rail: 0, shield: 0 }, { lance: 0 }] },
    { id: "swap", label: "Barrel change", steps: [{ barrel: 0 }, { barrel: 1 }] },
  ],

  palette(p) {
    const hsl = (h, s, l) => ({ h: h / 360, s, l });
    return {
      paint: hsl(40, 0.13, 0.2 + 0.58 * p.tone),
      plate: hsl(38, 0.1, 0.14 + 0.52 * p.tone),
      stripe: hsl(p.hue, 0.55, 0.36),
      metal: hsl(210, 0.06, 0.22),
      dark: hsl(0, 0, 0.03),
      glass: hsl(215, 0.3, 0.05),
      glow: hsl(200, 1, 0.75),
      hot: hsl(20, 0.8, 0.45),
      barrel: hsl(210, 0.06, 0.2),
      ready: hsl(140, 0.95, 0.45),
      port: hsl(0, 1, 0.42),
      charge: hsl(205, 1, 0.62),
      shield: hsl(180, 0.9, 0.55),
    };
  },

  build(R, p) {
    const H = helpers(R);
    const { section, ngon, loft, along, topPlate, sidePlate, box, chamfer, cutAll, poly } = H;
    const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
    const smooth = (t) => t * t * (3 - 2 * t);

    // the body's cross-section: a long octagon. Half width w, half height h, side edge half height s, corner run c.
    const oct = (w, h, s, c) => {
      s = clamp(s, 0.03, h - 0.05); c = clamp(c, 0.05, w - 0.2);
      return [[w, -s], [w, s], [w - c, h], [-w + c, h], [-w, s], [-w, -s], [-w + c, -h], [w - c, -h]];
    };
    /** Half height of that octagon at x. */
    const octH = (w, h, s, c, x) => { s = clamp(s, 0.03, h - 0.05); c = clamp(c, 0.05, w - 0.2); const ax = Math.abs(x); return ax <= w - c ? h : ax >= w ? s : s + ((h - s) * (w - ax)) / c; };

    /** A section with its corners rounded (each becomes three points, so lofts still match up). */
    const soft = (pts, r = p.smooth) => {
      if (r < 0.01) return pts;
      return pts.flatMap((V, i) => {
        const A = pts[(i + pts.length - 1) % pts.length], B = pts[(i + 1) % pts.length];
        const q = (T) => { const d = Math.hypot(T[0] - V[0], T[1] - V[1]) || 1, k = Math.min(r / d, 0.42); return [V[0] + (T[0] - V[0]) * k, V[1] + (T[1] - V[1]) * k]; };
        const a = q(A), b = q(B);
        return [a, [(a[0] + 2 * V[0] + b[0]) / 4, (a[1] + 2 * V[1] + b[1]) / 4], b];
      });
    };
    const L2 = p.len / 2, zN = -L2, zT = L2;
    const w = p.bodyW / 2, h = p.bodyH / 2, s = p.sideS / 2, c = p.endC;
    const fs = Math.min(p.frontSlope, p.len * 0.3);
    const zS = Math.min(zN + p.noseOut, zT - fs - 6); // front of the side blocks
    const zc0 = clamp(zN + p.canZ, zN + 1, zT - 6); // the nose has reached full width and height here
    const fw = Math.min(p.fusW / 2, w - 1), top = h + p.humpH;
    // nacelles (a proposal): the side blocks come off the body and become pods of their own, each a
    // closed octagon tube with its own front, intake and set-in back; open air between pod and
    // fuselage, joined only by a swept pylon at mid height. Their outer faces stay where the side
    // blocks' were, so the gun bays, rockets, drones and wings sit as before. xIn: where a pod starts.
    const nac = p.nacGap > 0.05, xIn = nac ? fw + p.nacGap : fw;
    const wf = Math.max(xIn + (nac ? 0.7 : 0.5), w - p.frontNarrow * fs); // side blocks' half width at their front
    const xp = (xIn + w) / 2, pw = (w - xIn) / 2; // a pod's centre and half width
    const kxF = clamp((wf - xp) / pw, 0.3, 1); // how much narrower a pod is at its front
    /** A pod's cross-section (side sg), grown by g, or set in by `inset` (for its back). */
    const podPts = (sg, g = 0, inset = 0) => {
      const xa = xIn - g + inset, xb = w + g - inset * 1.3, hh = h + g - inset, ss = Math.max(0.03, s + g * 0.4 - inset * 0.3);
      let co = c, ci = clamp(Math.min(c, 2 * pw - c - 0.2), 0.15, c);
      const room = xb - xa - 0.1; if (co + ci > room) { const k = room / (co + ci); co *= k; ci *= k; }
      const pts = [[xb, -ss], [xb, ss], [xb - co, hh], [xa + ci, hh], [xa, ss], [xa, -ss], [xa + ci, -hh], [xb - co, -hh]];
      return sg > 0 ? pts : pts.map(([x, y]) => [-x, y]).reverse();
    };
    const podSecs = (sg, g = 0) => {
      const full = podPts(sg, g), cx = sg * xp;
      const front = full.map(([x, y]) => [cx + (x - cx) * kxF, y * 0.72]);
      return [{ z: zS, pts: front }, ...(fs > 0.05 ? [{ z: zS + fs, pts: full }] : []), { z: zT, pts: full }];
    };
    const BODY = ["len", "bodyW", "bodyH", "sideS", "endC", "frontSlope", "frontNarrow", "noseOut", "noseW", "noseH", "noseY", "noseCurve", "fusW", "humpH", "spineW", "keelH", "canZ", "nacGap", "nacWeb", "front", "smooth"];
    const parts = [], sketches = [];

    // ── cross-sections ──
    const fl = p.flare, flRun = Math.min(p.flareRun, p.len * 0.3); // the back rim flares out over its last metre or so
    // softened: the side blocks swell out of their front in a curve instead of one slope
    const swell = p.smooth > 0.01 && fs > 0.05 ? [0, 0.12, 0.3, 0.55, 1] : fs > 0.05 ? [0, 1] : [0];
    const bodySecs = (g = 0) => [
      ...swell.map((t) => { const e = swell.length > 2 ? 1 - (1 - t) ** 2.2 : t; return { z: zS + fs * t, pts: soft(oct(lerp(wf, w, e) + g, h * lerp(0.72, 1, e) + g, s * lerp(0.72, 1, e), c * lerp(0.8, 1, e))) }; }),
      ...(fl > 0.005 ? [{ z: zT - flRun, pts: soft(oct(w + g, h + g, s, c)) }, { z: zT, pts: soft(oct(w + fl + g, h + fl * 0.8 + g, s + fl * 0.3, c + fl * 0.2)) }] : [{ z: zT, pts: soft(oct(w + g, h + g, s, c)) }]),
    ];
    // the centre body, as a function of z: half width (bottom), bottom y, top y. One smooth nose curve,
    // full width from the cockpit back past the side blocks' front, then narrowing to the ridge at the back.
    const nTop = p.noseY + p.noseH / 2, nBot = p.noseY - p.noseH / 2;
    const zB = Math.min(Math.max(zc0 + 0.5, zS + fs + 1.5), zT - 2);
    const FR = p.front > 0.5 ? fronts(R, { loft, along, section, box, chamfer, topPlate, sidePlate, ngon, soft, lerp }, p, { zc0, fw, top, lo: -h * 0.85 }) : null;
    const fus = (z) => {
      if (FR && z < FR.zE) return FR.fus(z);
      if (z <= zc0) {
        const t = (z - zN) / (zc0 - zN), e = 1 - (1 - t) ** p.noseCurve;
        return { wb: lerp(p.noseW / 2, fw, e), lo: lerp(nBot, -h * 0.85, Math.sqrt(t)), hi: lerp(nTop, top, 1 - (1 - t) ** (p.noseCurve * 0.9)) };
      }
      if (z <= zB) return { wb: fw, lo: -h * 0.85, hi: top };
      const t = smooth((z - zB) / (zT - zB));
      return { wb: lerp(fw, p.spineW / 2 * 1.1, t), lo: lerp(-h * 0.85, -h - p.keelH, t), hi: top };
    };
    const fusZ = FR ? [...FR.zs, zB, ...[0.33, 0.66, 1].map((t) => lerp(zB, zT, t))].filter((z, i, a) => !i || z > a[i - 1] + 0.05) : [...(p.smooth > 0.01 ? [0, 0.03, 0.07, 0.12, 0.18, 0.25, 0.33, 0.42, 0.52, 0.63, 0.75, 0.87, 1] : [0, 0.06, 0.15, 0.27, 0.4, 0.55, 0.7, 0.85, 1]).map((t) => lerp(zN, zc0, t)), zB, ...[0.33, 0.66, 1].map((t) => lerp(zB, zT, t))];
    const fusC = (f) => Math.min(0.4, (f.hi - f.lo) * 0.22); // its chamfer
    const fusSec = (z, g = 0) => { if (FR && z < FR.zE - 0.01) return FR.sec(z, g); const f = fus(z); return { z, pts: soft(section(f.wb * 0.86 + g, f.wb + g, (f.hi - f.lo) / 2 + g, fusC(f), (f.hi + f.lo) / 2), p.smooth * Math.min(1, f.wb / 2)) }; };
    const fusBody = (g = 0) => loft(fusZ.map((z) => fusSec(z, g)));
    /** The nose tip's set-in grille: the tip's own section, inset by the rim, pushed in (null when off). */
    const grilleTool = () => {
      if (p.grille < 0.02 || FR) return null;
      const f0 = fus(zN), hw = f0.wb - p.grilleRim, hh = (f0.hi - f0.lo) / 2 - p.grilleRim;
      if (hw < 0.2 || hh < 0.15) return null;
      return along(section(hw * 0.86, hw, hh, Math.min(0.15, fusC(f0) * 0.7), (f0.hi + f0.lo) / 2), zN - 1, zN + p.grille);
    };

    // ── the back ──
    const zf = zT - p.recess; // floor of the set-in back
    const wi = w - p.rim * 1.3, hi = h - p.rim, si = s - p.rim * 0.3;
    const inner = soft(oct(wi, hi, si, c));
    // iris: blades pinned on the rim turn 78° to open (worked out so the closed blades cover the hole
    // and the open ones clear 96 % of it); the chamber they turn into must stay inside the body
    const N = Math.round(p.irisN), OPEN = 78 * DEG, span = 1.2;
    const bladeUnit = (k) => {
      const st = (2 * Math.PI) / N, a0 = k * st, a1 = a0 + span * st, rot = ([x, y]) => [x * Math.cos(a0) - y * Math.sin(a0), x * Math.sin(a0) + y * Math.cos(a0)];
      const T = [-0.14, -0.03], P0 = [1.03, 0], C = [0.55 * Math.cos(0.4 * st), 0.55 * Math.sin(0.4 * st)], pts = [];
      for (let i = 0; i <= 6; i++) { const t = i / 6, u = 1 - t; pts.push(rot([u * u * T[0] + 2 * u * t * C[0] + t * t * P0[0], u * u * T[1] + 2 * u * t * C[1] + t * t * P0[1]])); }
      for (let i = 1; i <= 4; i++) { const a = (span * st * i) / 4; pts.push(rot([1.03 * Math.cos(a), 1.03 * Math.sin(a)])); }
      return { pts, pin: [Math.cos(a1), Math.sin(a1)] };
    };
    let reach = 0; // how far out the blades swing (in iris radii)
    { const { pts, pin } = bladeUnit(0);
      for (let i = 0; i <= 12; i++) { const th = (OPEN * i) / 12, cs = Math.cos(th), sn = Math.sin(th);
        for (const [x, y] of pts) { const dx = x - pin[0], dy = y - pin[1]; reach = Math.max(reach, Math.hypot(pin[0] + cs * dx - sn * dy, pin[1] + sn * dx + cs * dy)); } } }
    const R0 = clamp(Math.min(p.driveR, (h - 0.12) / (reach + 0.04), (hi - 0.08) / 1.22), 0.3, 5);
    const rimR = R0 * 1.22;
    // small thrusters: a triangle on each side pointing outward (two stacked by the drive, one further out),
    // placed between the drive's rim and the side, so they move with the body
    const smallSpots = () => {
      const r = p.smallR, ring = r * 1.3;
      let g = p.smallGap;
      const xMin = rimR + 0.25 + ring, xMax = Math.max(xMin, wi - 0.15 - ring - g * 0.866);
      if (nac) { // a column of three in each pod's back: it reads as an engine
        g = Math.min(g, h - p.rim - ring - 0.1);
        const out = [];
        for (const sg of [-1, 1]) out.push([sg * xp, g], [sg * xp, -g], [sg * xp, 0]);
        return out;
      }
      const x0 = lerp(xMin, xMax, p.smallPos);
      g = Math.min(g, 2 * (octH(wi, hi, si, c, x0) - ring - 0.08)); // fit the height there
      const x1 = x0 + g * 0.866, out = [];
      for (const sg of [-1, 1]) out.push([sg * x0, g / 2], [sg * x0, -g / 2], [sg * x1, 0]);
      return out;
    };
    const intakes = () => {
      const r = Math.min(p.intakeR, (wf - xIn) / 2 / 1.22 - 0.12, h * 0.72 * 0.75);
      if (nac) { const rn = Math.min(p.intakeR * 1.3, kxF * pw * 0.6, h * 0.72 * 0.6); return rn < 0.1 ? [] : [-1, 1].map((sg) => [sg * xp, 0, rn]); }
      if (r < 0.1) return [];
      const x = lerp(xIn + r * 1.22 + 0.1, wf - r * 1.22 - 0.15, p.intakePos);
      return [-1, 1].map((sg) => [sg * x, 0, r]);
    };

    // ── gun bays: one in each angled corner face. Each is worked out in its own frame (x along the
    // face, y out of it, z along the ship) and placed on the face; motions are given in the ship's frame.
    const GUN = ["gunPos", "gunRun", "gunLen", "gunW", "gunH"];
    const L = Math.hypot(c, h - s);
    const bays = [];
    for (const [sg, up] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const n = [(sg * (h - s)) / L, (up * c) / L], u = [-n[1], n[0]];
      const M = [sg * (w - c / 2), up * (h + s) / 2];
      const ang = Math.atan2(n[1], n[0]) - Math.PI / 2;
      const gw = p.gunW, gh = p.gunH, gl = p.gunLen;
      const bw = Math.min(gw + 0.62, L - 0.3), bl = gl + 0.5 + 2 * p.gunRun, pd = gh + 0.5;
      const zc = zS + fs + 0.3 + p.gunPos + bl / 2;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const pt = ([x, y, z]) => [M[0] + ca * x - sa * y, M[1] + sa * x + ca * y, z]; // frame → ship
      const dir = ([x, y, z]) => [ca * x - sa * y, sa * x + ca * y, z];
      const place = (shape) => shape.rotate((ang * 180) / Math.PI, [0, 0, 0], [0, 0, 1]).translate(M[0], M[1], 0);
      bays.push({ sg, up, n, u, M, bw, bl, pd, zc, gw, gh, gl, pt, dir, place, name: `${up > 0 ? "top" : "bottom"} ${sg > 0 ? "right" : "left"}`, id: `${up > 0 ? "T" : "B"}${sg > 0 ? "R" : "L"}` });
    }

    // rocket cells (up = 1): two rows of three on the ridge of the centre body, on both sides of its slats;
    // drone docks (up = −1): two rows of three beside the shield lance
    const CELL = ["rkR", "rkPos", "rkGap", "rkZ", "drSize", "rkLen"];
    const cells = (up) => {
      const zc = zB + 2.0 + p.rkZ, gap = p.rkGap * (up > 0 ? 1 : Math.max(1, p.drSize * 1.15)), out = [], ring = p.rkR * 1.5;
      const f = fus(zc + gap + ring), x = up > 0 ? lerp(0.5 + ring, Math.max(0.5 + ring, f.wb * 0.86 - fusC(f) - ring - 0.05), p.rkPos) : p.lnW / 2 + 0.75 + p.drSize * 0.36;
      for (const sg of [-1, 1]) for (let k = 0; k < 3; k++) out.push([sg * x, zc + (k - 1) * gap]);
      return out;
    };
    /** A drone's outline seen from above (x, z): an arrowhead pointing forward. */
    const droneShape = (x, z, g = 0) => {
      const k = p.drSize * 0.5;
      return [[0, -1.0 * k - g], [0.62 * k + g, 0.35 * k], [0.35 * k + g, 0.7 * k + g], [-0.35 * k - g, 0.7 * k + g], [-0.62 * k - g, 0.35 * k]].map(([a, b]) => [x + a, z + b]);
    };

    // ── the shield lance: stowed in a slot along the bottom centre, its underside showing (like an
    // underslung cannon). Out: the carriage drops it, it slides forward through the carriage, and its
    // inner section extends until the emitter is well past the nose; the emitter's petals open into a
    // dish (the shield), and the rails along the inner section charge for the railgun.
    const LANCE = ["lnLen", "lnW", "lnH", "lnOut", "lnDrop", "lnRun", "lnExt", "lnHead"];
    const ln = (() => {
      const zF = zS + 0.4, L = Math.max(4, Math.min(p.lnLen, zf - 3.2 - zF)); // stays clear of the iris
      const yb = -h - p.lnOut, W = p.lnW / 2, H2 = p.lnH;
      const yc = yb + H2 / 2, zc = zF + L / 2;
      const mz0 = zF + 0.4, mz1 = zF + 0.4 + Math.min(3.2, L * 0.3); // the carriage, near the slot's front
      return { zF, L, yb, W, H2, yc, zc, mz0, mz1, top: yb + H2 };
    })();

    // ── the hull: body + centre body, the back set in, everything cut into it ──
    const BACK = ["rim", "recess", "driveR", "irisN", "smallR", "smallPos", "smallGap"];
    parts.push({
      id: "hull", label: "Hull", uses: [...BODY, ...BACK, ...GUN, ...CELL, ...LANCE, "intakeR", "intakePos", "canLen", "flare", "flareRun", "seams", "grille", "grilleRim", "grilleBars"],
      params: ["len", "bodyW", "bodyH", "sideS", "endC", "frontSlope", "noseOut", "noseW", "noseH", "noseY", "noseCurve", "fusW", "humpH", "spineW", "keelH"],
      drag: { x: { id: "bodyW", k: 2, side: true }, y: { id: "bodyH", k: 2, side: true }, z: { id: "noseOut", k: -1 } },
      make: () => {
        let hull;
        if (!nac) {
          hull = loft(bodySecs()).fuse(fusBody());
          hull = hull.cut(along(inner, zf, zT + 1)); // the set-in back
        } else {
          // the fuselage: the centre body carried full depth to the back; two pods; a swept pylon to each
          const zF2 = zS + fs, cs = (k) => section(fw * 0.86, fw * k, h * (k > 0.97 ? 1 : 0.85), 0.45, 0);
          hull = loft([{ z: zc0, pts: cs(0.95) }, ...(zF2 - zc0 > 0.5 ? [{ z: zF2, pts: cs(1) }] : []), { z: zT, pts: cs(1) }]).fuse(fusBody());
          for (const sg of [-1, 1]) {
            hull = hull.fuse(loft(podSecs(sg)));
            const za = zF2 + 1.2, zb = zT - 1.0, x0 = sg * (fw - 0.4), x1 = sg * (xIn + 0.4);
            hull = hull.fuse(chamfer(topPlate([[x0, za], [x1, za + Math.min(3, (zb - za) * 0.4)], [x1, zb], [x0, zb]], p.nacWeb, 0), Math.min(0.08, p.nacWeb * 0.2)));
          }
          // set-in backs: the fuselage's round the iris, each pod's round its thrusters
          hull = cutAll(hull, [along(section(fw * 0.86 - p.rim, fw - p.rim, h - p.rim, 0.3, 0), zf, zT + 1), ...[-1, 1].map((sg) => along(podPts(sg, 0, p.rim), zf, zT + 1))]);
        }
        // iris: lip, the chamber the blades turn into, the bore (one solid: overlapping tools do not cut reliably)
        const ch = (reach + 0.04) * R0;
        hull = hull.cut(along(ngon(40, R0, 0, 0), zf - 0.55, zf + 0.2).fuse(along(ngon(40, ch, 0, 0), zf - 0.95, zf - 0.5)).fuse(along(ngon(40, R0 * 0.98, 0, 0), zf - 2.6, zf - 0.9)));
        const cuts = [];
        for (const [x, y] of smallSpots()) cuts.push(along(ngon(14, p.smallR, x, y), zf - 0.45, zf + 0.2));
        for (const [x, y, r] of intakes()) cuts.push(along(ngon(18, r, x, y), zS - 2, zS + fs + 0.9));
        hull = cutAll(hull, cuts);
        hull = cutAll(hull, bays.map((b) => b.place(box(b.bw, b.pd + 0.3, b.bl, 0, -b.pd / 2 + 0.15, b.zc)))); // the gun bays
        hull = cutAll(hull, [...cells(1).map(([x, z]) => R.makeCylinder(p.rkR, p.rkLen + 0.5, [x, top - p.rkLen - 0.4, z], [0, 1, 0])),
          ...cells(-1).map(([x, z]) => topPlate(droneShape(x, z, 0.07), 0.6, -h))]); // rocket cells, drone docks
        // the lance's slot, and above it the slit the carriage's web sits in
        const sb = -h - 1.5, st = ln.top + 0.12;
        const zs0 = ln.zF - 0.5 - p.lnHead * 2.6 - 0.2, zs1 = ln.zF + ln.L + 0.12; // the tip to the boom's end
        hull = cutAll(hull, [box(2 * ln.W + 0.3, st - sb, zs1 - zs0, 0, (st + sb) / 2, (zs0 + zs1) / 2),
          box(0.5, ln.top + 1.15 - sb, ln.mz1 - ln.mz0 + 0.2, 0, (ln.top + 1.15 + sb) / 2, (ln.mz0 + ln.mz1) / 2)]);
        // panel seams: big calm plates, divided where a builder would join them (along the centre body,
        // across the side blocks behind the rocket cells and ahead of the rim, along the side faces)
        if (p.seams > 0.5) {
          const g = 0.1, d = 0.08, xa = xIn + 0.35, xb = w - c - 0.05, zA = zS + fs + 0.15, zB2 = zT - (fl > 0.005 ? flRun : 0) - 0.15;
          const zCells = Math.max(...cells(1).map(([, z]) => z)) + p.rkR + 0.5, zBack = zB2 - 1.6;
          const seam = [];
          for (const sg of [-1, 1]) {
            if (!nac) for (const up of [1, -1]) seam.push(box(g, 2 * d, zB2 - zA, sg * xa, up * h, (zA + zB2) / 2)); // along the centre body, top and bottom
            if (xb - xa > 0.3) for (const zq of [zCells, zBack]) for (const up of [1, -1]) seam.push(box(xb - xa, 2 * d, g, sg * (xa + xb) / 2, up * h, zq)); // across
            for (const up of [1, -1]) seam.push(box(2 * d, g, zB2 - zA, sg * w, up * s * 0.55, (zA + zB2) / 2)); // along the side face
            seam.push(box(2 * d, 2 * s * 0.55, g, sg * w, 0, zBack)); // down the side face
          }
          hull = cutAll(hull, seam);
        }
        // the nose tip set in like the back: a rim round a grille
        const gr = grilleTool();
        if (gr) hull = hull.cut(gr);
        if (FR) for (const q of FR.cuts) hull = hull.cut(q.clone()); // one by one: they overlap
        const out = [{ shape: hull, finish: "paint" }, ...(FR ? FR.hullParts() : [])];
        for (const b of bays) out.push({ shape: b.place(box(b.bw - 0.02, 0.05, b.bl - 0.02, 0, -b.pd + 0.03, b.zc)), finish: "dark" },
          // what the guns slide on: two rails along the bay's floor, sleepers under them, a dark strip of lamps along each wall
          ...[-1, 1].map((sx) => ({ shape: b.place(box(0.1, 0.1, b.bl - 0.1, sx * b.bw * 0.3, -b.pd + 0.1, b.zc)), finish: "metal" })),
          ...Array.from({ length: Math.floor(b.bl / 0.9) }, (_, k) => ({ shape: b.place(box(b.bw - 0.06, 0.05, 0.22, 0, -b.pd + 0.07, b.zc - b.bl / 2 + 0.5 + k * 0.9)), finish: "metal" })),
          ...[-1, 1].map((sx) => ({ shape: b.place(box(0.06, 0.12, b.bl - 0.2, sx * (b.bw / 2 - 0.03), -b.pd * 0.55, b.zc)), finish: "stripe" })));
        out.push({ shape: along(ngon(40, R0 * 0.98, 0, 0), zf - 2.6, zf - 2.5), finish: "glow" });
        for (const [x, y] of smallSpots()) out.push({ shape: along(ngon(14, p.smallR, x, y), zf - 0.45, zf - 0.35), finish: "glow" });
        for (const [x, y, r] of intakes()) out.push({ shape: along(ngon(18, r, x, y), zS + fs + 0.8, zS + fs + 0.9), finish: "dark" });
        out.push({ shape: box(2 * ln.W + 0.28, 0.04, ln.L + 0.2, 0, ln.top + 0.1, ln.zc), finish: "dark" }); // the slot's roof
        // paint: a stripe along each side edge, twin stripes on the nose ahead of the window
        out.push({ shape: (nac ? R.makeCompound([-1, 1].map((sg) => loft(podSecs(sg, 0.04)))) : loft(bodySecs(0.04))).intersect(R.makeCompound([-1, 1].map((sg) => box(0.6, s * 1.1, p.len, sg * (w + 0.1), 0, 0)))), finish: "stripe" });
        const z1 = zc0 - p.canLen * 0.8 - 0.4;
        if (z1 - zN > 0.6 && !FR) {
          let st = fusBody(0.04).intersect(R.makeCompound([-1, 1].map((sx) => box(0.4, 6, z1 - zN + 1, sx * 0.45, top, (zN - 1 + z1) / 2))));
          if (gr) st = st.cut(gr);
          out.push({ shape: st, finish: "stripe" });
        }
        // the grille: a dark back wall and bars across
        if (gr) {
          const f0 = fus(zN), hw = f0.wb - p.grilleRim, cy = (f0.hi + f0.lo) / 2, hh = (f0.hi - f0.lo) / 2 - p.grilleRim, zb = zN + p.grille;
          out.push({ shape: along(section(hw * 0.86 + 0.05, hw + 0.05, hh + 0.05, 0.1, cy), zb - 0.04, zb), finish: "dark" });
          const nb = Math.round(p.grilleBars);
          for (let k = 0; k < nb; k++) {
            const y = cy - hh + ((k + 1) * 2 * hh) / (nb + 1);
            out.push({ shape: chamfer(box(2 * hw + 0.1, 0.08, p.grille * 0.7, 0, y, zb - p.grille * 0.35 - 0.04), 0.02), finish: "metal" });
          }
        }
        return out;
      },
    });

    // ── cockpit window: the centre body's top face (its edges are the window's edges), rounded ends ──
    parts.push({
      id: "canopy", label: "Cockpit window", finish: "glass", uses: [...BODY, "canLen", "canIn"], params: ["canZ", "canLen", "canIn"],
      drag: { z: { id: "canZ", k: 1 } },
      make: () => {
        if (FR) return FR.cockpit();
        const za = Math.max(zN + 0.3, zc0 - p.canLen * 0.8), zb = za + p.canLen;
        const yLo = nTop - 0.3, yHi = top + 2;
        const half = (z) => { const f = fus(z); return f.wb * 0.86 - fusC(f) - p.canIn; };
        const ends = [[0, 0.55], [0.12, 0.84], [0.3, 0.96], [0.5, 1]];
        const zs = [...ends.map(([d, k]) => [za + d, k]), ...[0.35, 0.65].map((t) => [lerp(za + 0.6, zb - 0.6, t), 1]), ...ends.reverse().map(([d, k]) => [zb - d, k])];
        const cutter = loft(zs.map(([z, k]) => { const x = Math.max(0.2, half(z) * k); return { z, pts: [[x, yLo], [x, yHi], [-x, yHi], [-x, yLo]] }; }));
        return [{ shape: fusBody(0.05).intersect(cutter), finish: "glass" }];
      },
    });
    parts.push({
      id: "fin", label: "Cockpit fin", finish: "metal", uses: [...BODY, "canLen", "dorsal", "dorsalRun", "spoilRun", "spoilOut", "spoilUp"], params: ["canZ", "dorsal", "dorsalRun"],
      drag: { y: { id: "dorsal", k: 1 } },
      make: () => {
        const z0 = FR ? FR.zE + 2 : Math.max(zN + 0.3, zc0 - p.canLen * 0.8) + p.canLen + 0.5, hh = 0.55;
        if (p.dorsal < 0.05) return [chamfer(sidePlate([[z0, top - 0.05], [z0 + 2.2, top - 0.05], [z0 + 2.2, top + hh * 0.6], [z0 + 1.2, top + hh]], 0.16), 0.03)];
        // a dorsal fin (a proposal): low at the front, swept, its trailing edge raked back over the spoiler
        const za = Math.min(z0 - 0.5 + p.dorsalRun, zT - 3), d = p.dorsal, zb = zT + p.spoilOut * 0.6, wt = 0.3;
        const prof = [[za, top - 0.1], [zb - 1.2, top - 0.1], [zb, top + p.spoilUp * 0.4], [zb + d * 0.45, top + d], [zb - Math.max(1.2, (zb - za) * 0.22), top + d], [za + (zb - za) * 0.25, top + 0.35]];
        const cap = [[zb - Math.max(1.2, (zb - za) * 0.22), top + d], [zb + d * 0.45, top + d], [zb + d * 0.45 * 0.86, top + d * 0.86], [zb - Math.max(1.2, (zb - za) * 0.22) - 0.15, top + d * 0.86]];
        return [{ shape: chamfer(sidePlate(prof, wt), 0.06), finish: "paint" }, { shape: sidePlate(cap, wt + 0.04), finish: "stripe" }];
      },
    });

    // ── fittings (revision 9): the small things a ship like this has, all following the hull's own skin ──
    if (p.detail > 0.5) parts.push({
      id: "fittings", label: "Fittings", uses: [...BODY, ...BACK, ...GUN, ...CELL, "intakeR", "intakePos", "canLen", "canIn", "smooth", "detail"], params: ["detail"],
      make: () => {
        const out = [], add = (finish, ...sh) => sh.forEach((shape) => out.push({ shape, finish }));
        /** Panels lying on the skin: the hull a little larger, kept only inside these boxes. */
        const skin = (body, g, boxes, finish) => boxes.length && add(finish, body(g).intersect(R.makeCompound(boxes)));
        const za = Math.max(zN + 0.3, zc0 - p.canLen * 0.8), zb = za + p.canLen, rib = 0.11;
        // the canopy's frame: two hoops and a centre bar
        if (!FR) skin(fusBody, 0.085, [...[0.36, 0.7].map((q) => box(2 * fw, 3, rib, 0, top + 0.6, lerp(za, zb, q))), box(rib, 3, p.canLen * 0.36, 0, top + 0.6, lerp(za, zb, 0.18))], "metal");
        // crew hatch on each side behind the cockpit, with a rail and a step
        const zh = Math.min(zc0 + (FR ? 3 : 1.3), zS - 1), ym = (fus(zh).hi + fus(zh).lo) / 2;
        skin(fusBody, 0.045, [-1, 1].map((sg) => box(1.4, 1.75, 1.2, sg * fw, ym + 0.1, zh)), "plate");
        skin(fusBody, 0.07, [-1, 1].map((sg) => box(1.4, 0.32, 0.4, sg * fw, ym + 0.45, zh)), "glass");
        for (const sg of [-1, 1]) add("metal", R.makeCylinder(0.035, 1.5, [sg * (fw + 0.1), ym - 0.75, zh + 0.85], [0, 1, 0]), box(0.3, 0.07, 0.8, sg * (fw + 0.05), ym - 1.0, zh));
        // inspection covers on the nose and along the back
        if (!FR) skin(fusBody, 0.03, [...[-1, 1].flatMap((sg) => [box(0.9, 0.9, 1.3, sg * fus(zN + 2.6).wb, p.noseY + 0.1, zN + 2.6), box(0.9, 0.6, 0.8, sg * fus(zN + 4.5).wb, p.noseY - 0.1, zN + 4.6)])], "plate");
        const zq = Math.max(...cells(1).map(([, z]) => z)) + p.rkR + 0.9, zr = zT - 2.1;
        skin((g) => loft(bodySecs(g)), 0.035, [-1, 1].flatMap((sg) => [1, -1].flatMap((up) => [box(0.95, 0.5, 1.5, sg * (w - c - 0.75), up * h, lerp(zq, zr, 0.25)), box(0.7, 0.5, 2.0, sg * (w - c - 0.85), up * h, lerp(zq, zr, 0.72))])), "plate");
        // thrusters for turning: two at the nose, two at the back, each a plate with two small nozzles
        for (const sg of [-1, 1]) for (const [z, x, y] of [FR ? (([x, y, z]) => [z, x, y])(FR.thrusters()[0]) : [zN + 3.55, fus(zN + 3.55).wb * 0.95, p.noseY + 0.42], [zT - 1.0, w - c * 0.02, 0]]) {
          add("metal", box(0.16, 0.5, 0.62, sg * x, y, z)); add("dark", ...[-0.15, 0.15].map((q) => R.makeCylinder(0.09, 0.14, [sg * (x + 0.02), y, z + q], [sg, 0, 0])));
        }
        // intake fans
        for (const [x, y, r] of intakes()) {
          add("metal", loft([{ z: zS - 0.15, pts: ngon(12, r * 0.05, x, y) }, { z: zS + 0.35, pts: ngon(12, r * 0.3, x, y) }]));
          for (let k = 0; k < 9; k++) add("metal", box(0.05, r * 0.72, 0.3, 0, r * 0.62, zS + 0.5).rotate(k * 40, [0, 0, 0], [0, 0, 1]).translate(x, y, 0));
        }
        // cooling slats along the spine, a pipe down each shoulder of the centre body
        const sz0 = Math.max(zB + 0.4, zb + 3), sn = 9;
        add("dark", box(0.9, 0.06, sn * 0.34 + 0.16, 0, top + 0.005, sz0 + (sn * 0.34) / 2));
        for (let k = 0; k < sn; k++) add("metal", box(0.84, 0.05, 0.2, 0, 0, 0).rotate(24, [0, 0, 0], [1, 0, 0]).translate(0, top + 0.06, sz0 + 0.17 + k * 0.34));
        for (const sg of [-1, 1]) {
          const zp0 = zq, zp1 = zT - 1.6, x = sg * (w - c - 0.3);
          add("metal", R.makeCylinder(0.075, zp1 - zp0, [x, h + 0.03, zp0], [0, 0, 1]), R.makeCylinder(0.05, zp1 - zp0 - 1.2, [x + sg * 0.15, h + 0.02, zp0 + 0.6], [0, 0, 1]));
          for (let z = zp0 + 0.8; z < zp1; z += 1.7) add("metal", box(0.42, 0.16, 0.14, x + sg * 0.05, h + 0.03, z));
        }
        // the set-in back: ribs and lines between the drive and the thrusters
        for (const sg of [-1, 1]) add("metal", ...[-1, 1].map((q) => box(0.16, 0.9, 0.36, sg * (wi - 0.75), q * 0.0 + q * 0.62, zf + 0.12)), box(0.1, 2 * hi - 0.3, 0.22, sg * (rimR + 0.12), 0, zf + 0.08));
        // eyes and ears: chin sensor, pitot tubes, a blade aerial
        const zs = (FR ? FR.tip + 2.6 : zN + 1.9), fy = fus(zs).lo;
        add("metal", loft([{ z: zs - 0.5, pts: ngon(12, 0.16, 0, fy - 0.02) }, { z: zs - 0.1, pts: ngon(12, 0.32, 0, fy - 0.04) }, { z: zs + 0.7, pts: ngon(12, 0.12, 0, fy + 0.06) }])); add("glass", loft([{ z: zs - 0.62, pts: ngon(12, 0.05, 0, fy - 0.02) }, { z: zs - 0.45, pts: ngon(12, 0.17, 0, fy - 0.02) }]));
        if (!FR) for (const sg of [-1, 1]) add("metal", R.makeCylinder(0.03, 1.5, [sg * (p.noseW / 2 + 0.12), p.noseY - 0.1, zN + 0.9], [0, 0, -1]), box(0.22, 0.08, 0.3, sg * (p.noseW / 2 + 0.04), p.noseY - 0.1, zN + 0.8));
        add("metal", sidePlate([[3.4, -0.05], [4.1, -0.05], [4.3, 0.75], [4.1, 0.75]].map(([z, y]) => [(FR ? FR.zE + 1.5 : zb) + z, top + y]), 0.06));
        return out;
      },
    });

    // ── intakes: rings in the side blocks' fronts ──
    parts.push({
      id: "intakes", label: "Front intakes", finish: "metal", uses: [...BODY, "intakeR", "intakePos"], params: ["intakeR", "intakePos"],
      make: () => intakes().map(([x, y, r]) => chamfer(along(ngon(18, r * 1.22, x, y), zS - 0.25, zS + fs + 0.4).cut(along(ngon(18, r, x, y), zS - 1, zS + fs + 1)), 0.04)),
    });

    // ── spoilers: the ridge on top and the keel below run out past the back and curl away ──
    const SPOIL = ["spoilRun", "spoilOut", "spoilUp"];
    for (const up of [1, -1]) {
      parts.push({
        id: up > 0 ? "spoiler.top" : "spoiler.bottom", label: up > 0 ? "Spoiler (top)" : "Spoiler (bottom)", finish: "paint",
        uses: [...BODY, ...SPOIL], params: SPOIL,
        drag: { z: { id: "spoilOut", k: 1 }, y: { id: "spoilUp", k: up } },
        make: () => {
          const base = up > 0 ? top : -h - p.keelH, z0 = zT - p.spoilRun, z1 = zT + p.spoilOut, th = 0.32, n = 8;
          const f = (t) => base + up * p.spoilUp * t * t; // the curve: flush with the body at the front, rising at the back
          const outer = [], under = [];
          for (let i = 0; i <= n; i++) { const t = i / n; outer.push([lerp(z0, z1, t), f(t)]); }
          for (let i = n; i >= 0; i--) { const t = i / n, z = lerp(z0, z1, t); under.push([z, f(t) - up * th * (0.4 + 0.6 * t) - (z < zT - 0.3 ? up * 0.4 : 0)]); }
          const prof = [...outer, ...under];
          const wdt = up > 0 ? p.spineW * 0.86 : p.spineW * 1.1;
          return [{ shape: chamfer(sidePlate(prof, wdt), 0.06), finish: "paint" },
            { shape: sidePlate([[z1 - 0.5, f(1) - up * 0.02], [z1 + 0.01, f(1) - up * 0.02], [z1 + 0.01, f(1) - up * th * 0.9], [z1 - 0.5, f(0.92) - up * th * 0.9]], wdt + 0.04), finish: "stripe" }];
        },
      });
    }

    // ── the back: rings round the small thrusters, the iris housing, the iris blades ──
    parts.push({
      id: "nozzles", label: "Small thrusters", finish: "metal", uses: [...BODY, ...BACK], params: ["smallR", "smallPos", "smallGap"],
      make: () => smallSpots().map(([x, y]) => chamfer(along(ngon(14, p.smallR * 1.3, x, y), zf - 0.05, zf + 0.25).cut(along(ngon(14, p.smallR, x, y), zf - 0.3, zf + 0.4)), 0.04)),
    });
    parts.push({
      id: "iris.rim", label: "Iris housing", finish: "metal", uses: [...BODY, ...BACK], params: ["driveR", "irisN"],
      make: () => [chamfer(along(ngon(40, rimR, 0, 0), zf - 0.05, zf + 0.32).cut(along(ngon(40, R0, 0, 0), zf - 0.3, zf + 0.5)), 0.05),
        ...Array.from({ length: 8 }, (_, k) => along(ngon(6, 0.07, Math.cos((k + 0.5) * Math.PI / 4) * R0 * 1.11, Math.sin((k + 0.5) * Math.PI / 4) * R0 * 1.11), zf + 0.32, zf + 0.38))],
    });
    for (let k = 0; k < N; k++) {
      const { pts, pin } = bladeUnit(k), zb = zf - 0.6 - k * 0.018; // shingled, so they do not fight
      const P = pts.map(([x, y]) => [x * R0, y * R0]), pv = [pin[0] * R0, pin[1] * R0, zb];
      parts.push({
        id: `iris.${k}`, label: "Iris blade", finish: "metal", uses: [...BODY, ...BACK], params: ["driveR", "irisN"],
        make: () => [poly(P).sketchOnPlane("XY", zb - 0.015).extrude(0.03)],
        motions: [turn("iris", [0, 0, 1], pv, 0, OPEN)],
      });
    }

    // ── guns: doors, gimbal (turntable + fork), receiver, barrel ──
    const A = p.aimMax * DEG, bR = p.barrelR, GP = ["gunPos", "gunRun", "gunLen", "gunW", "gunH"];
    for (const b of bays) {
      const { bw, bl, pd, zc, gw, gh, gl, pt, dir, place, n, u } = b;
      // doors: two halves flush with the face, hinged on the bay's long edges, swinging out
      for (const side of [1, -1]) {
        parts.push({
          id: `door.${b.id}.${side > 0 ? "a" : "b"}`, label: `Gun bay door (${b.name})`, uses: [...BODY, ...GUN], params: GP,
          make: () => [{ shape: chamfer(place(box(bw / 2 - 0.02, 0.07, bl - 0.04, (side * bw) / 4, -0.04, zc)), 0.02), finish: "paint" },
            ...[-1, 1].map((e) => ({ shape: place(box(bw / 2 - 0.3, 0.075, 0.18, (side * bw) / 4, -0.04, zc + e * (bl / 2 - 0.4))), finish: "stripe" }))],
          // drop under the skin, then slide sideways under it: out of the gimbal's way
          motions: [{ ...slide("doors", dir([0, -0.4, 0])), range: [0, 0.3] }, { ...slide("doors", dir([(side * bw) / 2 + 0.02, 0, 0])), range: [0.3, 1] }],
        });
      }
      // gimbal (owner: the turntable stays down in the bay, the arms are long): the turntable turns on
      // the bay floor; long fork arms rise through it and lift the receiver well clear of the hull, so it
      // can tilt freely. Stowed, the receiver lies in the bay and the arms reach down into the hull.
      // They come out in the middle of the bay; the turntable runs on rails to its front to shoot ahead, and to its back,
      // while the gun swings over (outside, away from the hull), to shoot over the tail: the muzzles are behind it then.
      const yp = -pd / 2 + 0.05; // the receiver's pivot (stowed), in the frame
      const rise = pd / 2 + gh / 2 + 0.6;
      const z0 = zc + gl * 0.1, floor = -pd + 0.06;
      const pivot = pt([0, yp, z0]);
      const ARM = 0.11, fx = gw / 2 + 0.03 + ARM / 2;
      const aimAz = (pose, k, far = A) => turn(pose, n.concat(0), pivot, -far * k, far * k); // about the face's normal
      parts.push({
        id: `gun.${b.id}.mount`, label: `Gun turntable (${b.name})`, finish: "metal", uses: [...BODY, ...GUN], params: GP,
        make: () => {
          const rd = Math.min(bw / 2 - 0.05, gw / 2 + 0.22);
          const disk = along(ngon(18, rd), -0.07, 0.07).rotate(-90, [0, 0, 0], [1, 0, 0]).translate(0, floor + 0.07, z0);
          const sleeves = [-1, 1].map((sx) => box(ARM + 0.08, 0.22, 0.42, sx * fx, floor + 0.2, z0)); // the arms slide in these
          return [place(chamfer(disk, 0.02)), ...sleeves.map((f) => place(chamfer(f, 0.02)))];
        },
        motions: [aimAz("aimX", u[0]), aimAz("aimY", u[1]), aimAz("backX", u[0], 1), aimAz("backY", u[1], 1),
          { ...slide("run", [0, 0, -p.gunRun]), range: [0.5, 0] }, { ...slide("run", [0, 0, p.gunRun]), range: [0.5, 1] }],
      });
      parts.push({
        id: `gun.${b.id}.fork`, label: `Gun gimbal arms (${b.name})`, parent: `gun.${b.id}.mount`, finish: "metal", uses: [...BODY, ...GUN], params: GP,
        make: () => {
          const bot = floor - rise + 0.1; // stowed, the arms reach this far down (inside the hull)
          const fork = [-1, 1].map((sx) => box(ARM, yp - bot + 0.12, 0.36, sx * fx, (yp + bot) / 2 + 0.06, z0));
          const bear = [-1, 1].map((sx) => along(ngon(12, 0.17), -0.08, 0.08).rotate(90, [0, 0, 0], [0, 1, 0]).translate(sx * (fx + ARM / 2 + 0.03), yp, z0));
          return [...fork.map((f) => place(chamfer(f, 0.02))), ...bear.map(place)];
        },
        motions: [slide("guns", n.concat(0).map((v) => v * rise))],
      });
      // receiver and chamber: the long part that points (it tilts in the fork: about the face's long axis)
      const pivR = pt([0, yp, zc + gl * 0.1]);
      const tilt = (pose, k, far = A) => turn(pose, u.concat(0), pivR, far * k, -far * k); // (over the tail: one radian each way)
      const over = u[0] * pivR[1] - u[1] * pivR[0] > 0 ? Math.PI : -Math.PI; // the way round that leads away from the hull
      parts.push({
        id: `gun.${b.id}.receiver`, label: `Gun receiver (${b.name})`, parent: `gun.${b.id}.fork`, uses: [...BODY, ...GUN, "barrelR", "detail"], params: GP,
        make: () => {
          const zf = zc - gl / 2, zr = zc + gl / 2;
          const body = loft([
            { z: zf, pts: section(gw * 0.36, gw * 0.4, gh * 0.4, 0.06, yp) },
            { z: zf + 0.4, pts: section(gw * 0.48, gw * 0.5, gh * 0.5, 0.08, yp) },
            { z: zr - 0.3, pts: section(gw * 0.48, gw * 0.5, gh * 0.5, 0.08, yp) },
            { z: zr, pts: section(gw * 0.4, gw * 0.44, gh * 0.42, 0.08, yp) },
          ]).cut(along(ngon(12, bR * 1.15, 0, yp), zf - 0.1, zf + 0.6));
          const chamber = chamfer(box(gw * 0.7, gh * 0.3, gl * 0.36, 0, yp + gh * 0.55, zc + gl * 0.12), 0.04);
          const sensor = along(ngon(14, gh * 0.22, gw * 0.5 + 0.02, yp + gh * 0.1), zf + 0.25, zf + 0.5);
          return [{ shape: place(body), finish: "metal" }, { shape: place(chamber), finish: "paint" },
            { shape: place(box(gw * 0.72, 0.06, 0.12, 0, yp + gh * 0.55, zc + gl * 0.12 - gl * 0.1)), finish: "stripe" },
            { shape: place(sensor), finish: "glass" },
            // heavy guns: a shroud round the barrel's root, cooling plates, a dark ammunition slot
            ...(p.gunW > 0.8 ? [...[0, 1, 2, 3, 4].map((k) => ({ shape: place(box(gw * 1.12, gh * 1.16, 0.08, 0, yp, zc - gl * 0.24 + k * 0.2)), finish: "metal" })),
              { shape: place(box(gw * 1.03, gh * 0.2, gl * 0.5, 0, yp - gh * 0.12, zc + gl * 0.05)), finish: "dark" },
              { shape: place(along(ngon(14, bR * 2.1, 0, yp), zf - 0.42, zf + 0.3).cut(along(ngon(12, bR * 1.15, 0, yp), zf - 0.6, zf + 0.6))), finish: "metal" }] : [])];
        },
        motions: [turn("back", u.concat(0), pivR, 0, over), tilt("aimX", n[0]), tilt("aimY", n[1]), tilt("backX", n[0], 1), tilt("backY", n[1], 1)],
      });
      // barrel: pushed out from inside through the receiver; the muzzle leads, the tube follows and clicks in
      const zf = zc - gl / 2, bl2 = p.barrelLen, front = pt([0, yp, zf]);
      parts.push({
        id: `gun.${b.id}.barrel`, label: `Gun barrel (${b.name})`, parent: `gun.${b.id}.receiver`, finish: "barrel", glow: { pose: "heat", finish: "barrel" },
        uses: [...BODY, ...GUN, "barrelLen", "barrelR", "detail"], params: ["barrelLen", "barrelR"],
        make: () => [place(along(ngon(12, bR, 0, yp), zf - bl2, zf + 0.5)),
          ...[0.25, 0.4, 0.55].map((t) => place(along(ngon(12, bR * 1.35, 0, yp), zf - bl2 * t - (p.detail > 0.5 ? 0.1 : 0.06), zf - bl2 * t + (p.detail > 0.5 ? 0.1 : 0.06)))),
          ...(p.gunW > 0.8 ? [0, 90].map((a) => ({ shape: place(box(bR * 2.9, bR * 0.5, bl2 * 0.15, 0, 0, 0).rotate(a, [0, 0, 0], [0, 0, 1]).translate(0, yp, zf - bl2 * 0.82)), finish: "dark" })) : [])],
        motions: [stretch("barrel", front, [1, 1, 0.02], [1, 1, 1])],
      });
      parts.push({
        id: `gun.${b.id}.muzzle`, label: `Gun muzzle (${b.name})`, parent: `gun.${b.id}.receiver`, finish: "metal",
        uses: [...BODY, ...GUN, "barrelLen", "barrelR"], params: ["barrelLen", "barrelR"],
        make: () => [place(chamfer(box(bR * 3, bR * 2.3, 0.5, 0, yp, zf - 0.27), 0.03).cut(along(ngon(12, bR * 0.7, 0, yp), zf - 0.6, zf + 0.1))),
          { shape: place(along(ngon(12, bR * 0.7, 0, yp), zf - 0.12, zf - 0.08)), finish: "hot" }],
        motions: [slide("barrel", [0, 0, -bl2])],
      });
    }

    // ── rockets on top: a cell with a sliding hatch and a ready light; the rocket pops up, turns to the front, goes ──
    cells(1).forEach(([x, z], k) => {
      const sg = Math.sign(x), r = p.rkR, rl = p.rkLen, idx = k % 3 * 2 + (sg > 0 ? 1 : 0); // ready lights fill left, right, left …
      parts.push({
        id: `rocket.${k}.cell`, label: "Rocket cell", uses: [...BODY, ...CELL], params: ["rkR", "rkPos", "rkGap", "rkZ"],
        glow: { pose: "ready", finish: "ready", range: [idx / 6, (idx + 1) / 6] },
        make: () => [{ shape: R.makeCylinder(r * 1.5, 0.06, [x, top - 0.02, z], [0, 1, 0]).cut(R.makeCylinder(r * 1.05, 0.2, [x, top - 0.1, z], [0, 1, 0])), finish: "metal" },
          { shape: R.makeCylinder(r * 1.34, 0.08, [x, top - 0.02, z], [0, 1, 0]).cut(R.makeCylinder(r * 1.12, 0.2, [x, top - 0.1, z], [0, 1, 0])), finish: "ready" }],
      });
      parts.push({
        id: `rocket.${k}.hatch`, label: "Rocket hatch", finish: "paint", uses: [...BODY, ...CELL], params: ["rkR"],
        make: () => [R.makeCylinder(r * 1.02, 0.06, [x, top - 0.075, z], [0, 1, 0])],
        motions: [{ ...slide("launch", [0, -0.1, 0]), range: [0, 0.1] }, { ...slide("launch", [sg * r * 2.3, 0, 0]), range: [0.1, 0.3] }],
      });
      const y0 = top - rl - 0.15, rise = rl + 0.8;
      parts.push({
        id: `rocket.${k}`, label: "Rocket", finish: "metal", uses: [...BODY, ...CELL], params: ["rkLen", "rkR"],
        make: () => {
          const rr = r * 0.62, up = (s) => s.rotate(-90, [0, 0, 0], [1, 0, 0]).translate(x, y0, z);
          const body = loft([{ z: 0, pts: ngon(10, rr * 0.85) }, { z: 0.15, pts: ngon(10, rr) }, { z: rl * 0.72, pts: ngon(10, rr) }, { z: rl, pts: ngon(10, rr * 0.18) }]);
          const fins = [0, 1, 2, 3].map((i) => box(0.04, rr * 1.4, rl * 0.25, 0, 0, rl * 0.16).translate(0, rr * 0.9, 0).rotate(45 + i * 90, [0, 0, 0], [0, 0, 1]));
          return [{ shape: up(body), finish: "metal" }, { shape: up(R.makeCompound(fins)), finish: "paint" },
            { shape: up(along(ngon(10, rr * 1.01), rl * 0.6, rl * 0.68)), finish: "stripe" },
            { shape: up(along(ngon(8, rr * 0.5), -0.05, 0.01)), finish: "hot" }];
        },
        motions: [{ ...slide("launch", [0, rise, 0]), range: [0.3, 0.6] },
          { ...turn("launch", [1, 0, 0], [x, y0 + rise + rl / 2, z], 0, -Math.PI / 2), range: [0.6, 0.85] },
          { ...slide("launch", [0, 0, -14]), range: [0.85, 1] }],
      });
    });

    // ── drones underneath: they sit in docks and pop out to the left and right like flares ──
    cells(-1).forEach(([x, z], k) => {
      const sg = Math.sign(x), j = k % 3, th = 0.24;
      parts.push({
        id: `drone.${k}`, label: "Drone", uses: [...BODY, ...CELL], params: ["drSize", "rkPos", "rkGap", "rkZ"],
        make: () => {
          const yb = -h + 0.06 + th / 2; // its underside flush with the hull
          return [{ shape: chamfer(topPlate(droneShape(x, z), th, yb), 0.05), finish: "metal" },
            { shape: topPlate(droneShape(x, z, -0.12 * p.drSize), th + 0.03, yb), finish: "paint" },
            { shape: along(ngon(8, 0.07 * p.drSize, x, yb), z + 0.33 * p.drSize, z + 0.36 * p.drSize), finish: "glow" }];
        },
        motions: [{ ...slide("drones", [0, -0.5, 0]), range: [0, 0.2] },
          { ...turn("drones", [0, 0, 1], [x, -h - 0.5, z], 0, -sg * (35 + j * 12) * DEG), range: [0.2, 1] },
          { ...slide("drones", [sg * (6 + j * 2.5), -1.5 - j * 0.8, -2 + j * 2]), range: [0.2, 1] }],
      });
    });

    // ── side wings: a box-like stub on each side point, flaps hinged on its tip ──
    const t = p.wingT, S = p.stubLen + p.wingSpan, wx = w - 0.3;
    const c0 = zT - p.wingBack - p.wingChord;
    const le = (d) => c0 + (p.wingSweep * d) / S;
    const chord = (d) => p.wingChord * (1 + (p.wingTip - 1) * (d / S));
    const xh = w + p.stubLen; // hinge line
    const WING = ["len", "bodyW", "stubLen", "stubT", "wingSpan", "wingT", "wingChord", "wingTip", "wingSweep", "wingBack", "wlH", "wlSpike", "wlRake", "wingDih"];
    const WP = WING.slice(2), tips = [];
    for (const sg of [-1, 1]) {
      const W = sg < 0 ? "L" : "R", side = sg < 0 ? "left" : "right";
      // the whole wing tilts about its root (a proposal: tips down, or up); the flaps still fold to upright
      const th = sg * p.wingDih * DEG;
      const tilt = (parts) => parts.map((q) => (Math.abs(th) < 1e-4 ? q : q.shape ? { ...q, shape: q.shape.rotate(th / DEG, [sg * wx, 0, 0], [0, 0, 1]) } : q.rotate(th / DEG, [sg * wx, 0, 0], [0, 0, 1])));
      const hinge = [sg * wx + (xh - wx) * sg * Math.cos(th), (xh - wx) * sg * Math.sin(th), 0];
      const wp = (d, k) => [sg * (wx + d), le(d) + chord(d) * k];
      const dh = p.stubLen + 0.3;
      parts.push({
        id: `wing.${W}`, label: `Stub wing (${side})`, uses: WING, params: WP,
        drag: { x: { id: "stubLen", k: sg }, z: { id: "wingBack", k: -1 } },
        make: () => {
          const za = le(dh) + 0.25, zb = le(dh) + chord(dh) - 0.25;
          if (p.smooth > 0.01) { // a rounded stub that grows out of the hull
            const T2 = Math.min(p.stubT, p.sideS + 0.4) / 2, at = (d, k, m) => ({ d, pts: [[0, 0.1], [0.03, 0.55], [0.1, 0.9], [0.25, 1], [0.75, 0.95], [1, 0.35]].flatMap(([q, y]) => [[q, y]]).reduce((o, [q, y]) => { const z = le(d) - m + (chord(d) + 2 * m) * q; o.a.push([y * T2 * k, z]); o.b.unshift([-y * T2 * k, z]); return o; }, { a: [], b: [] }) });
            const sec = [at(0, 1.75, 0.5), at(0.45, 1.3, 0.25), at(0.9, 1.06, 0.06), at(dh, 1, 0)].map(({ d, pts }) => poly([...pts.a, ...pts.b]).sketchOnPlane("YZ", sg * (wx + d)));
            return tilt([{ shape: sec[0].loftWith(sec.slice(1), { ruled: true }), finish: "paint" }, { shape: along(ngon(16, t * 1.2, sg * xh, 0), za, zb), finish: "metal" }]);
          }
          return tilt([
            { shape: chamfer(topPlate([wp(0, 0), wp(dh, 0), wp(dh, 1), wp(0, 1)], Math.min(p.stubT, p.sideS + 0.4), 0), 0.08), finish: "paint" },
            { shape: along(ngon(10, t * 1.2, sg * xh, 0), za, zb), finish: "metal" },
          ]);
        },
      });
      const d0 = dh + t * 1.2;
      const flap = [wp(d0, 0.04), wp(S + 0.3, 0), wp(S + 0.3, 1), wp(d0, 0.96)];
      const stripe = [wp(S + 0.3 - p.wingSpan * 0.32, 0), wp(S + 0.3 - p.wingSpan * 0.2, 0), wp(S + 0.3 - p.wingSpan * 0.2, 1), wp(S + 0.3 - p.wingSpan * 0.32, 1)];
      for (const up of [1, -1]) {
        // a thin white trail off the winglet's top back corner (owner: no sense in space, but cool);
        // it rides on the flap, so it follows it when the flaps fold
        if (p.wlH > 0.05) {
          const dT = S + 0.3, zTe = le(dT) + chord(dT), x0 = sg * (wx + dT - 0.07), y0 = up * (t + p.wlH), dx = x0 - sg * wx;
          tips.push({ id: `tip.${W}.${up > 0 ? "upper" : "lower"}`, kind: "tip", at: [sg * wx + dx * Math.cos(th) - y0 * Math.sin(th), dx * Math.sin(th) + y0 * Math.cos(th), zTe + 0.05 + p.wlRake], dir: [0, 0, 1], r: 0.12, part: `flap.${W}.${up > 0 ? "upper" : "lower"}` });
        }
        parts.push({
          id: `flap.${W}.${up > 0 ? "upper" : "lower"}`, label: `Wing flap, ${up > 0 ? "upper" : "lower"} (${side})`, uses: WING, params: WP,
          drag: { x: { id: "wingSpan", k: sg }, z: { id: "wingBack", k: -1 } },
          make: () => {
            // softened: a wing section, thick near the front, thin at the back; flat where the two flaps meet
            const foil = (d0, d1, g = 0) => { const sk = [d0, d1].map((d) => poly([[0, 0.0], [0, 0.18], [0.05, 0.6], [0.16, 0.92], [0.34, 1], [0.68, 0.72], [1, 0.16], [1, 0]].map(([q, y]) => [up * (y * t * 1.25 + (y > 0 ? g : 0)), le(d) + chord(d) * (0.02 + 0.96 * q) + (q === 0 ? -g : q === 1 ? g : 0)])).sketchOnPlane("YZ", sg * (wx + d))); return sk[0].loftWith(sk.slice(1), { ruled: true }); };
            const out = p.smooth > 0.01 ? [
              { shape: foil(d0, S + 0.3), finish: "paint" }, { shape: foil(S + 0.3 - p.wingSpan * 0.3, S + 0.3 - p.wingSpan * 0.2, 0.02), finish: "stripe" },
              ...(p.detail > 0.5 ? [{ shape: topPlate([wp(d0 + 0.5, 0.8), wp(S - 0.6, 0.8), wp(S - 0.6, 0.812), wp(d0 + 0.5, 0.812)], t * 1.4, up * t * 0.4), finish: "dark" },
                { shape: box(0.1, 0.1, 0.36, sg * (wx + S + 0.27), up * t * 0.5, le(S + 0.3) + 0.5), finish: sg > 0 ? "ready" : "port" }] : []),
            ] : [
              { shape: chamfer(topPlate(flap, t, (up * t) / 2), Math.min(0.05, t * 0.25)), finish: "paint" },
              { shape: topPlate(stripe, t + 0.04, (up * t) / 2), finish: "stripe" },
            ];
            // winglet on the tip, standing up off the upper flap and down off the lower one; a spike
            // reaches forward ahead of the wing. It moves with its flap: out flat for battle, folded
            // inward over the body for speed.
            if (p.wlH > 0.05) {
              const dT = S + 0.3, zLe = le(dT), ch = chord(dT), zTe = zLe + ch, hw = p.wlH, rk = p.wlRake, sp = p.wlSpike, wt = 0.14;
              const prof = [[zLe - sp, t * 0.5], [zLe + 0.3 * ch, 0], [zTe + 0.05, 0], [zTe + 0.05 + rk, t + hw], [zTe + rk - 0.4 * ch, t + hw], [zLe + 0.2 * ch, t + 0.3]]
                .map(([z, y]) => [z, up * y]);
              const cx = sg * (wx + dT - wt / 2);
              out.push({ shape: chamfer(sidePlate(prof, wt, cx), 0.03), finish: "paint" });
              out.push({ shape: sidePlate([[zTe + rk - 0.4 * ch, up * (t + hw)], [zTe + 0.05 + rk, up * (t + hw)], [zTe + 0.05 + rk * 0.88, up * (t + hw * 0.88)], [zTe + rk * 0.88 - 0.4 * ch, up * (t + hw * 0.88)]], wt + 0.03, cx), finish: "stripe" });
            }
            return tilt(out);
          },
          motions: [turn("wings", [0, 0, 1], hinge, 0, (up * sg * Math.PI) / 2 - th)],
        });
      }
      if (sg > 0) sketches.push({
        id: "wing", label: "Wing outline (right): stub and flap", view: "top", at: top + 1, closed: true,
        pts: [wp(0, 0), wp(dh, 0), wp(S + 0.3, 0), wp(S + 0.3, 1), wp(dh, 1), wp(0, 1)],
        handles: [{ i: 1, u: { id: "stubLen", k: 1 } }, { i: 2, u: { id: "wingSpan", k: 1 }, v: { id: "wingSweep", k: 1 } }, { i: 5, v: { id: "wingChord", k: 1 } }],
      });
    }

    // ── the shield lance (see `ln` above) ──
    {
      const { zF, L, yb, W, H2, yc, zc, mz0, mz1 } = ln;
      const LP = ["lnLen", "lnW", "lnH", "lnDrop", "lnRun", "lnExt", "lnHead"];
      // carriage: a collar round the lance and a web up into the slit; it drops the lance
      parts.push({
        id: "lance.mount", label: "Shield lance carriage", finish: "metal", uses: [...BODY, ...BACK, ...LANCE], params: ["lnDrop"],
        make: () => {
          const zl = mz1 - mz0, zm = (mz0 + mz1) / 2;
          return [chamfer(box(0.36, 1.25, zl, 0, ln.top + 0.6, zm), 0.04),
            ...[-1, 1].map((sg) => chamfer(box(0.12, H2 + 0.16, zl, sg * (W + 0.07), yc, zm), 0.03)),
            chamfer(box(2 * W + 0.26, 0.1, zl, 0, ln.top + 0.04, zm), 0.03)];
        },
        motions: [{ ...slide("lance", [0, -p.lnDrop, 0]), range: [0, 0.3] }],
      });
      // the boom: long, chamfered, rails along its sides, a row of antenna blades underneath
      parts.push({
        id: "lance.body", label: "Shield lance", parent: "lance.mount", uses: [...BODY, ...BACK, ...LANCE], params: LP,
        drag: { z: { id: "lnLen", k: 1 } },
        make: () => {
          const out = [{ shape: chamfer(along(section(W * 0.82, W, H2 / 2, Math.min(0.18, H2 * 0.3), yc), zF, zF + L), 0.03), finish: "paint" }];
          for (const sg of [-1, 1]) out.push({ shape: chamfer(box(0.1, 0.14, L - 0.6, sg * (W + 0.02), yc + H2 * 0.12, zc + 0.2), 0.02), finish: "metal" });
          out.push({ shape: along(ngon(12, Math.min(0.2, H2 * 0.28) + 0.06, 0, yc), zF - 0.02, zF + 0.01), finish: "dark" }); // the bore the mast runs in
          const nb = Math.max(3, Math.round(L / 1.6));
          for (let k = 0; k < nb; k++) {
            const z = zF + 1.2 + (k * (L - 2.2)) / Math.max(1, nb - 1);
            out.push({ shape: chamfer(sidePlate([[z - 0.35, yb + 0.02], [z + 0.35, yb + 0.02], [z + 0.2, yb - 0.22], [z - 0.15, yb - 0.22]], 0.08), 0.015), finish: "metal" });
          }
          out.push({ shape: box(2 * W * 0.84, 0.03, 0.4, 0, ln.top + 0.005, zF + L - 0.6), finish: "stripe" });
          return out;
        },
        motions: [{ ...slide("lance", [0, 0, -p.lnRun]), range: [0.3, 0.75] }],
      });
      // the mast: a plain, slender lance in two telescoping stages, so it reaches far past the nose.
      // Not a two-rail railgun: the shot runs along the mast through coil bands (they glow as it
      // charges), and the tip throws the shield. Stowed, all but the tip sits inside the boom.
      const rm = Math.min(0.2, H2 * 0.28); // mast radius (the first stage, at its back)
      const e = Math.min(p.lnExt / 2, L - 1.2); // each stage extends by this
      const tipL = p.lnHead * 2.6;
      const z0 = zF - 0.1, z1 = zF + e + 0.8; // both stages, stowed: from the boom's front backward
      const stages = [{ r0: rm * 0.86, r1: rm, ra: rm * 0.86, range: [0.75, 0.88] }, { r0: rm * 0.6, r1: rm * 0.72, ra: rm * 0.6, range: [0.86, 1] }];
      stages.forEach((st, i) => {
        const id = i ? "lance.mast2" : "lance.mast";
        parts.push({
          id, label: i ? "Shield lance: mast, second stage" : "Shield lance: mast", parent: i ? "lance.mast" : "lance.body", uses: [...BODY, ...BACK, ...LANCE], params: LP,
          glow: { pose: "rail", finish: "charge" },
          make: () => {
            const out = [{ shape: loft([{ z: z0, pts: ngon(12, st.r0, 0, yc) }, { z: z1, pts: ngon(12, st.r1, 0, yc) }]), finish: "metal" }];
            // a collar at the front, and coil bands along what shows when it is out
            out.push({ shape: chamfer(along(ngon(12, st.r0 + 0.04, 0, yc), z0, z0 + 0.25), 0.02), finish: "metal" });
            const nb = Math.max(2, Math.round(e / 1.4));
            for (let k = 0; k < nb; k++) {
              const z = z0 + 0.6 + (k * (e - 0.9)) / Math.max(1, nb - 1);
              out.push({ shape: along(ngon(12, lerp(st.r0, st.r1, (z - z0) / (z1 - z0)) + 0.02, 0, yc), z - 0.08, z + 0.08), finish: "charge" });
            }
            return out;
          },
          motions: [{ ...slide("lance", [0, 0, -e]), range: st.range }],
        });
      });
      // the tip: a long needle with a glowing point (the shield comes from here, the railgun shot too)
      const rt = rm * 0.6;
      parts.push({
        id: "lance.tip", label: "Shield lance: tip", parent: "lance.mast2", uses: [...BODY, ...BACK, ...LANCE], params: ["lnHead"],
        glow: { pose: "shield", finish: "shield" },
        make: () => [
          { shape: chamfer(along(ngon(12, rt + 0.06, 0, yc), z0 - 0.3, z0 + 0.02), 0.025), finish: "metal" },
          { shape: loft([{ z: z0 - 0.3, pts: ngon(12, rt, 0, yc) }, { z: z0 - 0.3 - tipL * 0.85, pts: ngon(12, 0.035, 0, yc) }]), finish: "paint" },
          { shape: loft([{ z: z0 - 0.3 - tipL * 0.85, pts: ngon(12, 0.035, 0, yc) }, { z: z0 - 0.3 - tipL, pts: ngon(12, 0.005, 0, yc) }]), finish: "shield" },
          { shape: along(ngon(12, rt + 0.07, 0, yc), z0 - 0.18, z0 - 0.13), finish: "shield" },
        ],
      });
    }

    // ── tail blades (a proposal): the side edges run on past the back as two flat blades, the flames between them ──
    if (p.tailOut > 0.05) for (const sg of [-1, 1]) {
      parts.push({
        id: `tail.${sg < 0 ? "L" : "R"}`, label: `Tail blade (${sg < 0 ? "left" : "right"})`, finish: "paint", uses: [...BODY, "tailOut", "tailW", "rim"], params: ["tailOut", "tailW"],
        drag: { z: { id: "tailOut", k: 1 } },
        make: () => {
          const tw = Math.min(p.tailW, w - 1), z0 = zT - 2.2, z1 = zT + p.tailOut, th = Math.max(0.3, s * 2 * 0.85);
          const sp = p.tailOut * 0.12; // they splay out a little
          const plan = [[sg * w, z0], [sg * w, zT], [sg * (w + sp), z1 - 0.2], [sg * (w + sp - 0.25), z1], [sg * (w + sp - tw * 0.35), z1 - 0.4], [sg * (w - tw), zT - 0.1], [sg * (w - tw), z0]];
          const k = 1.2 / Math.max(1.2, z1 - zT), xo = w + sp * (1 - k); // the stripe: the last 1.2 m
          const cap = [[sg * (xo + 0.01), z1 - 1.2], [sg * (w + sp + 0.01), z1 - 0.2], [sg * (w + sp - 0.25), z1 + 0.01], [sg * (w + sp - tw * 0.35), z1 - 0.4], [sg * (xo - tw * 0.4), z1 - 1.2]];
          return [{ shape: chamfer(topPlate(plan, th, 0), 0.06), finish: "paint" }, { shape: topPlate(cap, th + 0.04, 0), finish: "stripe" }];
        },
      });
    }

    // ── sketches ──
    const planPts = fusZ.filter((z) => z <= zc0).map((z) => [fus(z).wb, z]);
    sketches.push({
      id: "plan", label: "Plan (right half)", view: "top", at: top + 1, closed: false,
      pts: [...planPts, [fw, zS], [wf, zS], [w, zS + fs], [w, zT]],
      handles: [{ i: 0, u: { id: "noseW", k: 2 } }, { i: planPts.length - 1, u: { id: "fusW", k: 2 }, v: { id: "canZ", k: 1 } }, { i: planPts.length + 1, v: { id: "noseOut", k: 1 } }, { i: planPts.length + 3, u: { id: "bodyW", k: 2 } }],
    });
    sketches.push({
      id: "section", label: "Body section", view: "back", at: zT + 2, closed: true, pts: oct(w, h, s, c),
      handles: [{ i: 0, u: { id: "bodyW", k: 2 } }, { i: 1, v: { id: "sideS", k: 2 } }, { i: 2, u: { id: "endC", k: -1 }, v: { id: "bodyH", k: 2 } }],
    });
    const profPts = fusZ.map((z) => [z, fus(z).hi]);
    sketches.push({
      id: "profile", label: "Profile (top line)", view: "side", at: -w - 2, closed: false, pts: profPts,
      handles: [{ i: 0, v: { id: "noseY", k: 1 } }, { i: fusZ.indexOf(zc0), u: { id: "canZ", k: 1 }, v: { id: "humpH", k: 1 } }],
    });
    // ── the drives' flames (drawn by the game and the workbench, not modelled): where each nozzle is,
    // which way it blows, how wide. The main drive's width follows the iris; small thrusters go out
    // by rank when the drives are short of energy (rank 2 first).
    const exhausts = [{ id: "main", kind: "main", at: [0, 0, zf - 0.55], dir: [0, 0, 1], r: R0 * 0.96, open: "iris" }];
    smallSpots().forEach(([x, y], i) => exhausts.push({ id: `small.${i}`, kind: "small", at: [x, y, zf - 0.4], dir: [0, 0, 1], r: p.smallR, rank: i % 3 === 2 ? 2 : y > 0 ? 0 : 1 }));
    exhausts.push(...tips);
    return { parts, sketches, exhausts };
  },
};
