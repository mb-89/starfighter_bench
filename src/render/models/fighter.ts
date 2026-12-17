// ─────────────────────────────────────────────────────────────────────────────
// fighter.ts — the prototype strike fighter, as geometry.
//
// A gun with wings: the artillery piece lies along the spine and overhangs the
// nose, the rotary cannon hangs under the chin, and everything else — twin
// engines, sawtooth wings, canted fins — is arranged around those two barrels.
// It is built on HARDPOINTS, so every round leaves the muzzle it appears to leave.
//
// Seen from behind and above for the whole game, so that is where the detail is
// spent: nozzle bells, the breech and its lamps, the wing plating, the surfaces
// that move. ship.ts owns the motion; this file only says what the pieces are,
// which PART moves each one and which LIGHT drives it.
// ─────────────────────────────────────────────────────────────────────────────

import type * as THREE from "three";
import { HARDPOINTS as HP } from "../../hardpoints.ts";
import { PAL } from "../../palette.ts";
import { Sculpt, slab, ring, type P2, type P3 } from "./sculpt.ts";

/** The rigid parts ship.ts animates (rig.ts): index = sculpt part. */
export const PART = {
  body: 0,
  gatling: 1, // the rotary cluster: spins about the bore
  barrel: 2, // the artillery barrel: slides back along the spine
  elevonR: 3, elevonL: 4, // outer trailing edges: pitch + roll
  flapR: 5, flapL: 6, // inner trailing edges: pitch
  rudderR: 7, rudderL: 8,
  rocketR: 9, rocketL: 10, // the round on each wing rail: scaled away when fired
  flameR: 11, flameL: 12, // engine plumes: stretched from the nozzle
  retroR: 13, retroL: 14, // brake plumes
} as const;

/** The light channels ship.ts drives (live.ts): index = sculpt channel. */
export const LIGHT = {
  steady: 0,
  engine: 1, // nozzle throat
  flame: 2, // plume sheath
  flameCore: 3, // plume core
  retro: 4,
  heat: 5, // gatling barrels
  breech: 6, // artillery vents, hot after a shot
  reload: 7, // …and the four after it: five lamps that fill as the shell is rammed home
  podR: 12, podL: 13, // rocket status lamps on the wing tops
  beacon: 14,
} as const;
export const LIGHT_COUNT = 15;
export const RELOAD_LAMPS = 5;

/** How far the artillery barrel can slide back into its sleeve. */
export const BARREL_TRAVEL = 0.62;

export interface FighterModel {
  hull: THREE.BufferGeometry;
  glow: THREE.BufferGeometry;
  /** Additive plumes (engines + retros). */
  flame: THREE.BufferGeometry;
  /** The glazing: its own glossy material. */
  canopy: THREE.BufferGeometry;
  /** One pivot per PART, in authoring space. */
  pivots: P3[];
  /** Hinge lines of the control surfaces as unit vectors in SCENE space (x, y, −z), right side; mirror x for the left. */
  hinge: { elevon: P3; flap: P3; rudder: P3 };
}

// ── the wing: a main plane that rises gently to a knuckle, then a tip that
// droops hard down to the wingtip hardpoint — the bracket at each end of the
// silhouette you see from the chase camera ────────────────────────────────────
const WING_Y = 0.1;
const RISE = 0.062; // dihedral of the main plane, radians
const KNUCKLE = 3.45; // span station where the tip folds down
const TIP_DROOP = -0.56; // fold angle of the tip, radians from the horizontal
const WING_THICK = 0.13;
const WING_BEVEL = 0.1;

/** A point of the right wing's main plane (x along the span, z fore-aft, y off the plane) in ship space. */
function onWing(x: number, z: number, y = 0): P3 {
  return [x * Math.cos(RISE) - y * Math.sin(RISE), WING_Y + x * Math.sin(RISE) + y * Math.cos(RISE), z];
}

const KNUCKLE_AT = onWing(KNUCKLE, 0);
/** Length of the drooped tip, so that it ends exactly on the wingtip hardpoint's span. */
const TIP_LENGTH = (HP.wingtip.x - KNUCKLE_AT[0]) / Math.cos(TIP_DROOP);
const TIP_Z = HP.wingtip.z;

// leading edge and the two hinge lines that make the trailing edge, as (x, z) polylines
const LEADING: P2[] = [[0.55, 1.05], [1.95, 0.72], [KNUCKLE, -0.29]];
const TRAILING: P2[] = [[0.55, -1.75], [1.31, -1.82], [2.56, -0.79], [2.83, -0.76], [KNUCKLE, -0.96]];
const ELEVON: P2[] = [[2.86, -0.78], [KNUCKLE - 0.03, -0.96], [KNUCKLE - 0.03, -1.23], [2.79, -1.04]];
const FLAP: P2[] = [[2.54, -0.81], [2.72, -1.05], [1.5, -2.05], [1.33, -1.81]];
/** The drooped tip, in its own plane: (distance out from the knuckle, z). */
const TIP: P2[] = [[0, -0.29], [TIP_LENGTH, TIP_Z + 0.5], [TIP_LENGTH, TIP_Z - 0.14], [0, -1.24]];

function along(line: readonly P2[], x: number): number {
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i], b = line[i + 1];
    if (x <= b[0] || i === line.length - 2) return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
  }
  return line[0][1];
}

/** A plating panel between two span stations and two chord fractions of the wing's flat (0 = front, 1 = back). */
function wingPanel(x0: number, x1: number, c0: number, c1: number): P2[] {
  const at = (x: number, c: number): P2 => {
    const front = along(LEADING, x) - WING_BEVEL * 1.5, back = along(TRAILING, x) + WING_BEVEL * 1.3;
    return [x, front + (back - front) * c];
  };
  return [at(x0, c0), at(x1, c0), at(x1, c1), at(x0, c1)];
}

// ── the fin: a canted plate standing on the nacelle ───────────────────────────
const FIN_AT: P3 = [0.98, 0.36, 0];
const FIN_CANT = -0.5;
const FIN_HEIGHT = 1.15;
const FIN: P2[] = [[-1.15, 0], [-2.2, 0], [-2.85, FIN_HEIGHT], [-2.55, FIN_HEIGHT]]; // (z, height)
const RUDDER: P2[] = [[-2.23, 0.04], [-2.58, 0.04], [-3.2, FIN_HEIGHT - 0.05], [-2.88, FIN_HEIGHT - 0.05]];

function onFin(z: number, height: number): P3 {
  return [FIN_AT[0] - height * Math.sin(FIN_CANT), FIN_AT[1] + height * Math.cos(FIN_CANT), z];
}

function unit(a: P3, b: P3): P3 {
  const x = b[0] - a[0], y = b[1] - a[1], z = -(b[2] - a[2]); // authoring → scene space
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

function mid(a: P3, b: P3): P3 {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
}

export function buildFighter(): FighterModel {
  const hull = new Sculpt();
  const glow = new Sculpt();
  const flame = new Sculpt();
  const canopy = new Sculpt();

  fuselage(hull, canopy);
  artillery(hull, glow);
  gatling(hull);
  hull.mirror((side) => {
    engine(hull);
    wing(hull, side);
    fin(hull, side);
    rail(hull, side);
  });
  glow.mirror((side) => lamps(glow, side));
  flame.mirror((side) => plumes(flame, side));

  const elevonA = onWing(ELEVON[0][0], ELEVON[0][1]), elevonB = onWing(ELEVON[1][0], ELEVON[1][1]);
  const flapA = onWing(FLAP[3][0], FLAP[3][1]), flapB = onWing(FLAP[0][0], FLAP[0][1]);
  const rudderA = onFin(RUDDER[0][0], RUDDER[0][1]), rudderB = onFin(RUDDER[3][0], RUDDER[3][1]);
  const flip = (p: P3): P3 => [-p[0], p[1], p[2]];
  const pivots: P3[] = [];
  pivots[PART.body] = [0, 0, 0];
  pivots[PART.gatling] = [HP.gatling.x, HP.gatling.y, 2.0];
  pivots[PART.barrel] = [HP.artillery.x, HP.artillery.y, 1.0];
  pivots[PART.elevonR] = mid(elevonA, elevonB);
  pivots[PART.elevonL] = flip(pivots[PART.elevonR]);
  pivots[PART.flapR] = mid(flapA, flapB);
  pivots[PART.flapL] = flip(pivots[PART.flapR]);
  pivots[PART.rudderR] = mid(rudderA, rudderB);
  pivots[PART.rudderL] = flip(pivots[PART.rudderR]);
  pivots[PART.rocketR] = [HP.rocketPod.x, HP.rocketPod.y, HP.rocketPod.z - 0.8];
  pivots[PART.rocketL] = flip(pivots[PART.rocketR]);
  pivots[PART.flameR] = [HP.engine.x, HP.engine.y, HP.engine.z + 0.08];
  pivots[PART.flameL] = flip(pivots[PART.flameR]);
  pivots[PART.retroR] = [HP.retro.x, HP.retro.y, HP.retro.z];
  pivots[PART.retroL] = flip(pivots[PART.retroR]);

  return {
    hull: hull.build(true),
    glow: glow.build(true),
    flame: flame.build(true),
    canopy: canopy.build(),
    pivots,
    hinge: { elevon: unit(elevonA, elevonB), flap: unit(flapA, flapB), rudder: unit(rudderA, rudderB) },
  };
}

// ── fuselage + canopy ───────────────────────────────────────────────────────

// station rows: z, top half-width, top y, beam half-width, shoulder y, chine y, keel half-width, keel y
const STATIONS: readonly number[][] = [
  [3.25, 0.03, 0.05, 0.09, 0.03, -0.01, 0.03, -0.03],
  [2.8, 0.09, 0.21, 0.3, 0.1, -0.03, 0.14, -0.13],
  [2.2, 0.15, 0.34, 0.47, 0.17, -0.07, 0.24, -0.25],
  [1.5, 0.22, 0.42, 0.61, 0.21, -0.11, 0.34, -0.34],
  [0.8, 0.3, 0.45, 0.71, 0.22, -0.13, 0.42, -0.38],
  [-0.1, 0.36, 0.45, 0.76, 0.22, -0.14, 0.46, -0.4],
  [-1.1, 0.38, 0.42, 0.78, 0.2, -0.14, 0.48, -0.38],
  [-2.0, 0.34, 0.36, 0.62, 0.18, -0.1, 0.4, -0.3],
  [-2.45, 0.2, 0.26, 0.3, 0.14, -0.04, 0.2, -0.16],
];

/** The fuselage section at any z (stations blended linearly). */
function station(z: number): P3[] {
  let i = 0;
  while (i < STATIONS.length - 2 && STATIONS[i + 1][0] > z) i++;
  const a = STATIONS[i], b = STATIONS[i + 1];
  const t = (z - a[0]) / (b[0] - a[0]);
  const v = (k: number) => a[k] + (b[k] - a[k]) * t;
  const tw = v(1), ty = v(2), w = v(3), y1 = v(4), y0 = v(5), bw = v(6), by = v(7);
  return [[-tw, ty, z], [tw, ty, z], [w, y1, z], [w, y0, z], [bw, by, z], [-bw, by, z], [-w, y0, z], [-w, y1, z]];
}

function fuselage(hull: Sculpt, canopy: Sculpt) {
  // cuts along the nose-to-tail loft: [z, what the skin is from here to the next cut]
  const cuts: [number, "hull" | "band" | "seam"][] = [
    [3.25, "hull"], [2.8, "hull"], [2.62, "band"], [2.44, "hull"], [2.2, "hull"], [1.5, "hull"],
    [0.86, "seam"], [0.82, "hull"], [-0.1, "hull"], [-0.62, "seam"], [-0.66, "hull"], [-1.1, "hull"],
    [-2.0, "hull"], [-2.45, "hull"],
  ];
  hull.part(PART.body).channel(LIGHT.steady).paint(PAL.hull, 0.035);
  hull.loft(cuts.map(([z]) => station(z)), {
    tint: (i, seg) => {
      const kind = cuts[Math.max(0, i)]?.[1];
      if (kind === "seam") return PAL.panel;
      const belly = seg >= 3 && seg <= 5;
      if (kind === "band" && !belly) return PAL.accent;
      return belly ? PAL.hullShade : undefined;
    },
  });

  // the glazing: a low, dark visor either side of the barrel that runs over it
  const pane = (z: number, w: number, base: number, top: number): P3[] => [
    [-w, base, z], [-w * 0.5, top, z], [w * 0.5, top, z], [w, base, z], [w * 0.8, base - 0.12, z], [-w * 0.8, base - 0.12, z],
  ];
  canopy.paint(PAL.canopy, 0.25);
  canopy.loft([
    pane(2.5, 0.1, 0.24, 0.28), pane(2.14, 0.27, 0.28, 0.415), pane(1.55, 0.37, 0.34, 0.465),
    pane(1.08, 0.34, 0.37, 0.47), pane(0.84, 0.2, 0.4, 0.455),
  ]);
}

// ── the dorsal artillery piece ──────────────────────────────────────────────

function artillery(hull: Sculpt, glow: Sculpt) {
  const y = HP.artillery.y;
  // breech block, between the fins
  hull.part(PART.body).channel(LIGHT.steady).paint(PAL.panel, 0.12);
  hull.loft([
    ring(-1.38, slab(0.16, 0.13, 0.06), 1, 1, 0, y - 0.05),
    ring(-1.12, slab(0.26, 0.23, 0.09), 1, 1, 0, y + 0.01),
    ring(-0.3, slab(0.26, 0.23, 0.09), 1, 1, 0, y + 0.01),
    ring(-0.2, slab(0.2, 0.18, 0.07), 1, 1, 0, y),
  ]);
  // recoil sleeve
  hull.paint(PAL.hullShade, 0.06);
  hull.loft([
    ring(-0.2, slab(0.155, 0.15, 0.05), 1, 1, 0, y),
    ring(1.16, slab(0.155, 0.15, 0.05), 1, 1, 0, y),
    ring(1.2, slab(0.18, 0.17, 0.06), 1, 1, 0, y),
    ring(1.32, slab(0.18, 0.17, 0.06), 1, 1, 0, y),
    ring(1.36, slab(0.13, 0.13, 0.05), 1, 1, 0, y),
  ], { tint: (i) => (i === 2 ? PAL.accent : undefined) });
  // the ejection port the casing leaves by
  hull.paint(PAL.panel);
  hull.box([HP.casing.x, HP.casing.y + 0.012, HP.casing.z], [0.2, 0.035, 0.34], 0.012);

  // the barrel: thick where it rides in the sleeve, a brake at the muzzle
  hull.part(PART.barrel).paint(PAL.panel, 0.1);
  hull.lathe([0, y, 0.3], [0, y, HP.artillery.z], [
    [0, 0.098], [0.36, 0.098], [0.375, 0.072], [0.855, 0.072], [0.87, 0.118], [1, 0.118], [1, 0.062], [0.95, 0.062],
  ], 8, { tint: (i) => (i === 6 || i === 7 ? 0x0a0c10 : undefined) });
  hull.paint(PAL.accent);
  hull.lathe([0, y, 2.36], [0, y, 2.5], [[0, 0.085], [1, 0.085]], 8);

  // vents on the breech's rear face (hot after a shot) and the reload lamps along its top
  glow.part(PART.body).paint(0xffffff);
  glow.channel(LIGHT.breech);
  glow.mirror(() => glow.box([0.115, y - 0.02, -1.33], [0.07, 0.2, 0.16], 0.02));
  for (let i = 0; i < RELOAD_LAMPS; i++) {
    glow.channel(LIGHT.reload + i);
    glow.box([0, y + 0.245, -1.0 + i * 0.155], [0.22, 0.03, 0.09], 0.01);
  }
  glow.channel(LIGHT.beacon);
  glow.box([0, -0.41, -0.6], [0.12, 0.04, 0.2], 0.015);
}

// ── the chin rotary cannon ──────────────────────────────────────────────────

function gatling(hull: Sculpt) {
  const y = HP.gatling.y, muzzle = HP.gatling.z;
  hull.part(PART.body).channel(LIGHT.steady).paint(PAL.hullShade, 0.06);
  hull.loft([
    ring(0.55, slab(0.1, 0.04, 0.02), 1, 1, 0, y + 0.08),
    ring(1.1, slab(0.2, 0.16, 0.07), 1, 1, 0, y - 0.01),
    ring(1.93, slab(0.19, 0.16, 0.07), 1, 1, 0, y - 0.01),
    ring(2.04, slab(0.15, 0.13, 0.05), 1, 1, 0, y),
  ], { tint: (i) => (i === 2 ? PAL.panel : undefined) });

  // six barrels, a spindle and two clamps: all one part, all on the heat channel
  hull.part(PART.gatling).channel(LIGHT.heat).paint(0x39424d, 0.1);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const bx = Math.sin(a) * 0.092, by = y + Math.cos(a) * 0.092;
    hull.lathe([bx, by, 1.9], [bx, by, muzzle], [[0, 0.036], [1, 0.036], [1, 0.02], [0.96, 0.02]], 6);
  }
  hull.lathe([0, y, 1.9], [0, y, muzzle - 0.1], [[0, 0.05], [1, 0.05]], 6);
  hull.paint(PAL.panel, 0.1);
  hull.lathe([0, y, 2.26], [0, y, 2.33], [[0, 0.14], [1, 0.14]], 12);
  hull.lathe([0, y, muzzle - 0.1], [0, y, muzzle - 0.04], [[0, 0.14], [1, 0.14]], 12);
}

// ── engines ─────────────────────────────────────────────────────────────────

const NACELLE_FRONT = -0.15;

function engine(hull: Sculpt) {
  const x = HP.engine.x, y = HP.engine.y, exit = HP.engine.z;
  // nacelle → collar → nozzle bell, folded back in at the lip so the throat is a real cavity
  hull.part(PART.body).channel(LIGHT.steady).paint(PAL.hull, 0.04);
  hull.lathe([x, y, NACELLE_FRONT], [x, y, exit], [
    [0, 0.16], [0.16, 0.42], [0.7, 0.46], [0.76, 0.5], [0.82, 0.5], [0.85, 0.455], [1, 0.38], [1, 0.325], [0.875, 0.24],
  ], 12, {
    tint: (i, seg) => {
      if (i === 3) return PAL.accent;
      if (i === 4) return PAL.panel;
      if (i === 5) return seg % 2 ? 0x232a33 : 0x323b46; // nozzle petals
      if (i >= 6) return 0x0c0f14;
      return undefined;
    },
    light: (i) => (i >= 7 ? LIGHT.engine : undefined),
  });

  // the shoulder that blends fuselage into nacelle
  hull.paint(PAL.hull, 0.04);
  hull.loft([
    ring(1.22, slab(0.05, 0.04, 0.02), 1, 1, 1.0, 0.09),
    ring(0.72, slab(0.25, 0.2, 0.08), 1, 1, 1.0, 0.06),
    ring(-0.2, slab(0.33, 0.3, 0.12), 1, 1, 1.0, 0.05),
    ring(-0.75, slab(0.3, 0.3, 0.12), 1, 1, 0.98, 0.05),
  ]);
}

function plumes(flame: Sculpt, side: number) {
  const x = HP.engine.x, y = HP.engine.y, z = HP.engine.z + 0.08;
  flame.paint(0xffffff);
  flame.part(side > 0 ? PART.flameR : PART.flameL);
  flame.channel(LIGHT.flame);
  flame.lathe([x, y, z], [x, y, z - 1], [[0, 0.3], [0.1, 0.335], [0.4, 0.25], [1, 0.03]], 10, { caps: "none", fade: [0.85, 1, 0.5, 0] });
  flame.channel(LIGHT.flameCore);
  flame.lathe([x, y, z], [x, y, z - 0.55], [[0, 0.17], [0.3, 0.15], [1, 0]], 8, { caps: "none", fade: [1, 0.9, 0] });

  // retro thrusters fire forward from the wing-root blocks
  flame.part(side > 0 ? PART.retroR : PART.retroL).channel(LIGHT.retro);
  flame.lathe([HP.retro.x, HP.retro.y, HP.retro.z], [HP.retro.x, HP.retro.y, HP.retro.z + 1], [[0, 0.085], [0.15, 0.11], [1, 0]], 8, {
    caps: "none", fade: [1, 0.8, 0],
  });
}

// ── wings ───────────────────────────────────────────────────────────────────

function wing(hull: Sculpt, side: number) {
  const top = WING_THICK / 2;
  hull.frame({ at: [0, WING_Y, 0], rot: [0, 0, RISE] }, () => {
    // the structure: a double-wedge plate, sharp at both edges
    hull.part(PART.body).channel(LIGHT.steady).paint(PAL.hullShade, 0.03);
    hull.plate([...LEADING, ...TRAILING.slice().reverse()], WING_THICK, { edge: "knife", bevel: WING_BEVEL });

    // plating, top and bottom, in panels that follow the sweep
    const spans: [number, number, number, number][] = [
      // x0, x1, colour of the forward panel, colour of the aft panel
      [0.84, 1.27, PAL.panel, PAL.hull], [1.35, 1.9, PAL.hull, PAL.hull], [2.0, 2.5, PAL.hull, PAL.hull],
      [2.92, KNUCKLE - 0.1, PAL.hull, PAL.hull],
    ];
    for (const face of [1, -1]) {
      hull.frame({ at: [0, face * top, 0], scale: [1, face, 1] }, () => {
        for (const [x0, x1, fore, aft] of spans) {
          hull.paint(face > 0 ? fore : PAL.hullShade, 0.05);
          hull.plate(wingPanel(x0, x1, 0, 0.47), 0.016, { bevel: 0.012 });
          hull.paint(face > 0 ? aft : PAL.hullShade, 0.05);
          hull.plate(wingPanel(x0, x1, 0.53, 1), 0.016, { bevel: 0.012 });
        }
      });
    }

    // the moving surfaces
    hull.part(side > 0 ? PART.elevonR : PART.elevonL).paint(PAL.hull, 0.03);
    hull.plate(ELEVON, WING_THICK * 0.7, { edge: "knife", bevel: 0.09, tint: (i) => (i === 1 ? PAL.accent : undefined) });
    hull.part(side > 0 ? PART.flapR : PART.flapL).paint(PAL.hull, 0.03);
    hull.plate(FLAP, WING_THICK * 0.7, { edge: "knife", bevel: 0.09 });
  });

  // the drooped tip: signal orange on both faces
  hull.frame({ at: KNUCKLE_AT, rot: [0, 0, TIP_DROOP] }, () => {
    hull.part(PART.body).paint(PAL.hullShade, 0.03);
    hull.plate(TIP, WING_THICK, { edge: "knife", bevel: WING_BEVEL });
    const inner: P2[] = [[0.1, -0.52], [TIP_LENGTH - 0.12, TIP_Z + 0.3], [TIP_LENGTH - 0.12, TIP_Z + 0.02], [0.1, -1.04]];
    for (const face of [1, -1]) {
      hull.frame({ at: [0, (face * WING_THICK) / 2, 0], scale: [1, face, 1] }, () => {
        hull.paint(PAL.accent, 0.04);
        hull.plate(inner, 0.016, { bevel: 0.012 });
      });
    }
  });

  // the retro thruster block on the leading edge of the wing root
  hull.part(PART.body).paint(PAL.hullShade, 0.05);
  hull.box([HP.retro.x, HP.retro.y, HP.retro.z - 0.42], [0.42, 0.27, 0.84], 0.06);
  hull.paint(0x0c0f14);
  hull.lathe([HP.retro.x, HP.retro.y, HP.retro.z - 0.04], [HP.retro.x, HP.retro.y, HP.retro.z + 0.015], [[0, 0.12], [1, 0.12]], 8);
}

// ── fins ────────────────────────────────────────────────────────────────────

function fin(hull: Sculpt, side: number) {
  hull.frame({ at: FIN_AT, rot: [0, 0, FIN_CANT] }, () => {
    hull.part(PART.body).channel(LIGHT.steady).paint(PAL.hull, 0.03);
    hull.plate(FIN, 0.1, { axis: "x", edge: "knife", bevel: 0.13 });
    // the signal-orange cap, both faces
    const cap = (h0: number, h1: number, c0: number, c1: number): P2[] => {
      const at = (h: number, c: number): P2 => {
        const le = FIN[0][0] + ((FIN[3][0] - FIN[0][0]) * h) / FIN_HEIGHT;
        const te = FIN[1][0] + ((FIN[2][0] - FIN[1][0]) * h) / FIN_HEIGHT;
        return [le + (te - le) * c, h];
      };
      return [at(h0, c0), at(h0, c1), at(h1, c1), at(h1, c0)];
    };
    for (const face of [1, -1]) {
      hull.frame({ at: [face * 0.05, 0, 0], scale: [face, 1, 1] }, () => {
        hull.paint(PAL.accent, 0.04);
        hull.plate(cap(0.74, 1.04, 0.24, 0.8), 0.014, { axis: "x", bevel: 0.01 });
        hull.paint(PAL.hull, 0.05);
        hull.plate(cap(0.16, 0.68, 0.16, 0.86), 0.014, { axis: "x", bevel: 0.01 });
      });
    }
    hull.part(side > 0 ? PART.rudderR : PART.rudderL).paint(PAL.hull, 0.03);
    hull.plate(RUDDER, 0.07, { axis: "x", edge: "knife", bevel: 0.08 });
  });
}

// ── rocket rails ────────────────────────────────────────────────────────────

function rail(hull: Sculpt, side: number) {
  const x = HP.rocketPod.x, y = HP.rocketPod.y, nose = HP.rocketPod.z;
  const under = onWing(x, 0)[1] - WING_THICK / 2;
  // pylon and rail hang from the wing; the round hangs from the rail
  hull.part(PART.body).channel(LIGHT.steady).paint(PAL.panel, 0.08);
  hull.box([x, (under + y + 0.13) / 2, 0.2], [0.09, under - (y + 0.13) + 0.04, 1.0], 0.02);
  hull.box([x, y + 0.14, 0.25], [0.13, 0.05, 1.5], 0.015);

  hull.part(side > 0 ? PART.rocketR : PART.rocketL).paint(PAL.hull, 0.03);
  hull.lathe([x, y, nose - 1.62], [x, y, nose + 0.05], [
    [0, 0.06], [0.03, 0.105], [0.7, 0.105], [0.72, 0.105], [0.8, 0.105], [1, 0],
  ], 8, { tint: (i) => (i === 4 ? PAL.accent : i === 2 ? PAL.panel : undefined) });
  // four tail fins
  hull.paint(PAL.hullShade);
  for (let i = 0; i < 4; i++) {
    hull.frame({ at: [x, y, nose - 1.4], rot: [0, 0, Math.PI / 4 + (i * Math.PI) / 2] }, () => {
      hull.plate([[0.08, -0.16], [0.24, -0.2], [0.24, 0.0], [0.08, 0.14]], 0.02, { axis: "y" });
    });
  }
}

// ── self-lit accents ────────────────────────────────────────────────────────

function lamps(glow: Sculpt, side: number) {
  const x = HP.engine.x, y = HP.engine.y;
  const throat = NACELLE_FRONT + (HP.engine.z - NACELLE_FRONT) * 0.875;
  // nozzle throat: a disc with a hotter heart
  glow.part(PART.body).channel(LIGHT.engine).paint(0xffffff);
  glow.lathe([x, y, throat + 0.03], [x, y, throat - 0.02], [[0, 0.238], [1, 0.238]], 12);
  glow.paint(0xffffff, 0, 1.9);
  glow.lathe([x, y, throat + 0.03], [x, y, throat - 0.05], [[0, 0.13], [1, 0.13]], 12);

  // retro nozzle
  glow.channel(LIGHT.retro).paint(0xffffff);
  glow.lathe([HP.retro.x, HP.retro.y, HP.retro.z - 0.03], [HP.retro.x, HP.retro.y, HP.retro.z + 0.02], [[0, 0.085], [1, 0.085]], 8);

  // rocket status lamp on the wing top, above the rail
  glow.channel(side > 0 ? LIGHT.podR : LIGHT.podL).paint(0xffffff);
  const lamp = onWing(2.7, -0.2, WING_THICK / 2 + 0.012);
  glow.frame({ at: lamp, rot: [0, 0, RISE] }, () => glow.box([0, 0, 0], [0.13, 0.03, 0.46], 0.01));

  // wingtip running light, along the very edge of the drooped tip
  glow.channel(LIGHT.steady).paint(PAL.engine, 0, 2.6);
  glow.frame({ at: KNUCKLE_AT, rot: [0, 0, TIP_DROOP] }, () => glow.box([TIP_LENGTH - 0.01, 0, TIP_Z + 0.2], [0.05, 0.06, 0.5], 0.012));
}
