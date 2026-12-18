// ─────────────────────────────────────────────────────────────────────────────
// frigate.ts — the picket frigate, as geometry.
//
// A lance with a shield in front of it. Seen bow-on for the whole fight, so the
// bow is the design: a tall armoured KEEP around the lance aperture — an eye,
// with two toothed lids — and a swept SHOULDER either side carrying the turrets
// on horns above and below. Behind the shield the hull runs back down a long
// neck to the engine block, in sections that can come apart when it dies.
//
// Built on frigate-layout.ts, in the layout's own frame (x right, y up, z from
// the bow toward the stern): the core, the turrets and the shutter travel are the
// very numbers the sim collides with. render/frigate.ts owns the motion; this
// file says what the pieces are, which PART moves each and which LIGHT drives it.
// ─────────────────────────────────────────────────────────────────────────────

import type * as THREE from "three";
import { FRIGATE as F } from "../../frigate-layout.ts";
import { PAL } from "../../palette.ts";
import { Sculpt, slab, ring, ngon, type P2, type P3 } from "./sculpt.ts";

const TURRETS = F.turrets.length;

/** The rigid parts render/frigate.ts moves (rig.ts): index = sculpt part. */
export const PART = {
  // the five sections the hull breaks into
  bow: 0, neck: 1, stern: 2, wingR: 3, wingL: 4,
  // the lids of the eye: they ride the bow and slide apart
  lidUp: 5, lidDown: 6,
  turret: 7, // …one head per FRIGATE.turrets entry: rides the bow, tracks the player
} as const;
export const SECTIONS = 5;

/** The light channels render/frigate.ts drives (live.ts): index = sculpt channel. */
export const LIGHT = {
  steady: 0,
  windows: 1, // …five banks, one per section, in PART order
  engine: 6, // nozzle throats
  halo: 7, // the glare the engines throw around the stern: what the bow is silhouetted against
  plume: 8,
  core: 9, // the reactor, and its light on the socket walls
  corona: 10, // the haze around the bared reactor
  rim: 11, // studs around the aperture and along the lids' teeth
  orb: 12, // the two orb ports beside the aperture
  vent: 13, // grilles above and below the eye: hot after the lance
  strobe: 14, // running lights
  tear: 15, // the faces where two sections part
  gun: 16, // …one per turret: muzzles and sight
  ember: 16 + TURRETS, // …one per turret: the stump it leaves
} as const;
export const LIGHT_COUNT = 16 + TURRETS * 2;

export interface FrigateModel {
  hull: THREE.BufferGeometry;
  glow: THREE.BufferGeometry;
  /** Additive: the engine glare, the plumes, the reactor's corona. */
  flare: THREE.BufferGeometry;
  /** One pivot per part, in layout space. */
  pivots: P3[];
  /** The part each part rides on (−1 = the hull's own frame). */
  parents: number[];
}

const HULL = PAL.enemyHull;
const PLATE = PAL.enemyPlate;
const EDGE = 0x5d6376; // the lightest plating: bevels, belts, lips
const DARK = 0x121318; // grooves and recesses
const PIT = 0x060608; // the inside of things
const WINDOW = 0xd8c6ff;

// ── the shoulder: span stations of the right-hand one ─────────────────────────
// x, leading-edge z, trailing-edge z, half thickness, centre y
const SPAN: readonly (readonly number[])[] = [
  [12.5, 1.2, 52, 11, 0],
  [22, 2.4, 50.5, 9.6, 0.3],
  [31, 5.5, 48, 7.4, 0.8],
  [39, 15, 45.5, 4.8, 1.5],
  [44.5, 25.5, 43, 2.6, 2.1],
  [47.5, 33, 41, 0.8, 2.5],
];
/** Where the shoulder parts: inboard of this it is bow, outboard a wing of its own. */
const SPLIT = 31;
const INNER = [12.5, 15.7, 18.9, 22, 25, 28, SPLIT];
const OUTER = [SPLIT, 35, 39, 41.75, 44.5, 47.5];
/** The share of a section's thickness that is sheer bow face (the rest is chamfer above and below). */
const FACE = 0.42;

function spanAt(x: number): number[] {
  let i = 0;
  while (i < SPAN.length - 2 && SPAN[i + 1][0] < x) i++;
  const a = SPAN[i], b = SPAN[i + 1];
  const t = (x - a[0]) / (b[0] - a[0]);
  return a.map((v, k) => v + (b[k] - v) * t);
}

/** The shoulder's section at span station x: eight points, from the top of the bow face round to its foot. */
function rib(x: number, sink = 0): P3[] {
  const [, lead0, trail0, th0, yc] = spanAt(x);
  const lead = lead0 + sink, trail = trail0 - sink, th = Math.max(0.1, th0 - sink);
  const c = trail - lead;
  return [
    [x, yc + th * FACE, lead], [x, yc + th, lead + c * 0.14], [x, yc + th * 0.86, trail - c * 0.3], [x, yc + th * 0.22, trail],
    [x, yc - th * 0.22, trail], [x, yc - th * 0.86, trail - c * 0.3], [x, yc - th, lead + c * 0.14], [x, yc - th * FACE, lead],
  ];
}

// ── plating: full-size panels between stations, a sunken groove at each one ───
const GROOVE = 0.24;
const SINK = 0.32;

function plated(stations: readonly number[], at: (s: number, sink: number) => P3[]): P3[][] {
  const rings: P3[][] = [at(stations[0], 0)];
  for (let i = 1; i < stations.length - 1; i++) {
    const s = stations[i];
    rings.push(at(s - GROOVE, 0), at(s - GROOVE, SINK), at(s + GROOVE, SINK), at(s + GROOVE, 0));
  }
  rings.push(at(stations[stations.length - 1], 0));
  return rings;
}

/** Skin a plated() run: grooves dark, caps (the faces a break would bare) on the tear light. */
function skin(s: Sculpt, rings: P3[][], panel: (strip: number, seg: number) => number | undefined) {
  const last = rings.length - 1;
  s.loft(rings, {
    tint: (i, seg) => (i < 0 || i === last ? PIT : i % 4 !== 0 ? DARK : panel(i / 4, seg)),
    light: (i) => (i < 0 || i === last ? LIGHT.tear : undefined),
  });
}

/**
 * Build on the bow face of the right shoulder between two span stations: local x
 * runs along the face, y is height above its centre line, −z points out at the player.
 */
function onFace(s: Sculpt, xa: number, xb: number, build: (length: number, halfHeight: number) => void) {
  const a = spanAt(xa), b = spanAt(xb);
  const dx = xb - xa, dz = b[1] - a[1];
  s.frame({ at: [xa, (a[4] + b[4]) / 2, a[1]], rot: [0, -Math.atan2(dz, dx), 0] }, () => {
    build(Math.hypot(dx, dz), Math.min(a[3], b[3]) * FACE);
  });
}

/** A bank of window lights on a wall facing −z: columns along x, rows up y, a few of them dark. */
function windows(glow: Sculpt, x0: number, x1: number, y0: number, y1: number, key: number) {
  for (let row = 0, y = y0; y <= y1 + 1e-6; y += 1.25, row++) {
    for (let col = 0, x = x0; x <= x1 + 1e-6; x += 1.1, col++) {
      if ((col * 7 + row * 13 + col * row + key * 5) % 11 < 4) continue;
      glow.box([x, y, -0.07], [0.62, 0.34, 0.14]);
    }
  }
}

export function buildFrigate(): FrigateModel {
  const hull = new Sculpt();
  const glow = new Sculpt();
  const flare = new Sculpt();

  keep(hull, glow);
  lids(hull, glow);
  reactor(hull, glow, flare);
  hull.mirror((side) => shoulder(hull, side));
  glow.mirror((side) => shoulderLights(glow, side));
  F.turrets.forEach((at, k) => turret(hull, glow, at, k));
  neck(hull, glow);
  stern(hull, glow, flare);

  const pivots: P3[] = [];
  const parents: number[] = [];
  const place = (part: number, pivot: P3, parent = -1) => {
    pivots[part] = pivot;
    parents[part] = parent;
  };
  place(PART.bow, [0, 0, 22]);
  place(PART.neck, [0, 0, 88]);
  place(PART.stern, [0, 0, 148]);
  place(PART.wingR, [39, 1.5, 32]);
  place(PART.wingL, [-39, 1.5, 32]);
  place(PART.lidUp, [0, 0, 0], PART.bow);
  place(PART.lidDown, [0, 0, 0], PART.bow);
  F.turrets.forEach((t, k) => place(PART.turret + k, [t.x, t.y, t.z], PART.bow));

  return { hull: hull.build(true), glow: glow.build(true), flare: flare.build(true), pivots, parents };
}

// ── the keep ────────────────────────────────────────────────────────────────

/** Half-size of the aperture the lids close. */
const EYE = { w: 7.7, h: 7.4 };
const FACE_Z = -2.2;

function keep(hull: Sculpt, glow: Sculpt) {
  const at = (z: number, w: number, h: number, cut: number): P3[] => ring(z, slab(w, h, cut));
  // one closed skin: forward along the outside to the bow face, in through the
  // aperture and down the reactor socket to its floor
  hull.part(PART.bow).channel(LIGHT.steady).paint(HULL, 0.12);
  hull.loft([
    at(52, 12.5, 12, 4), at(30, 13.5, 16.5, 5), at(8, 13.8, 17, 5), at(1, 13.2, 15.8, 4.6), at(FACE_Z, 11.6, 13.9, 4),
    at(FACE_Z, 8.5, 8.3, 2.6), at(FACE_Z + 1, EYE.w, EYE.h, 2.1), at(11, 7, 6.8, 2),
  ], {
    tint: (i) => (i < 0 ? PIT : i === 3 || i === 4 ? PLATE : i === 5 ? EDGE : i >= 6 ? PIT : undefined),
    light: (i) => (i >= 6 ? LIGHT.core : i < 0 ? LIGHT.tear : undefined),
  });

  // armour bars over and under the eye, and the grilles between them that vent the lance's heat
  for (const up of [1, -1]) {
    hull.paint(EDGE, 0.08);
    hull.box([0, up * 13.1, FACE_Z - 0.3], [13.5, 0.9, 1], 0.2);
    hull.box([0, up * 9.0, FACE_Z - 0.2], [11, 0.5, 0.7], 0.12);
    glow.part(PART.bow).channel(LIGHT.vent).paint(0xffffff);
    for (const x of [-4.2, 0, 4.2]) {
      glow.box([x, up * 10.3, FACE_Z - 0.06], [3.1, 0.42, 0.14]);
      glow.box([x, up * 11.6, FACE_Z - 0.06], [3.1, 0.42, 0.14]);
    }
  }

  // studs around the aperture
  glow.channel(LIGHT.rim).paint(0xffffff);
  for (const [x, y] of ngon(16, 10.3, 10.6, 0.5)) {
    if (Math.abs(y) > 9.2) continue; // the bars are in the way
    glow.box([x, y, FACE_Z - 0.06], [0.5, 0.5, 0.14]);
  }

  // orb ports either side of the eye
  for (const side of [1, -1]) {
    const x = side * (F.coreRadius + F.shutterTravel);
    hull.paint(PLATE, 0.08);
    hull.lathe([x, 0, 2], [x, 0, -3.4], [[0, 1.9], [0.7, 1.9], [0.74, 2.2], [1, 2.2], [1, 1.5], [0.86, 1.3]], 8, {
      tint: (i) => (i >= 4 ? PIT : i >= 2 ? EDGE : undefined),
    });
    glow.channel(LIGHT.orb).paint(0xffffff);
    glow.lathe([x, 0, -2.6], [x, 0, -2.75], [[0, 1.3], [1, 1.3]], 8);
  }

  // clutter along the crown: masts, a dish, sensor blades under the chin
  hull.paint(EDGE, 0.1);
  const masts: [number, number, number, number][] = [[-7.5, 14, 6.5, 0.32], [-3, 9, 11, 0.4], [4.5, 22, 8.5, 0.34], [8.5, 12, 5, 0.3], [-10, 30, 4, 0.28], [1.5, 34, 13, 0.45]];
  for (const [x, z, height, w] of masts) {
    hull.box([x, 15 + (height + 1.4) / 2, z], [w, height + 1.4, w]);
    hull.box([x, 16.4 + height * 0.72, z], [w * 5, w * 0.7, w * 0.7]);
  }
  hull.paint(PLATE, 0.1);
  hull.lathe([4.5, 17, 34], [6.2, 20.2, 31.5], [[0, 0.5], [0.6, 0.6], [1, 2.6], [1, 2.3], [0.72, 0.5]], 8);
  hull.plate([[4, -15], [24, -15.4], [19, -22.5], [9, -21.5]], 0.5, { axis: "x", edge: "knife", bevel: 0.5 });
  for (const x of [-6, 6]) {
    hull.frame({ at: [x, 0, 0] }, () => hull.plate([[10, -15], [22, -15.2], [18, -18.6], [13, -18.2]], 0.4, { axis: "x", edge: "knife", bevel: 0.4 }));
  }

  // running lights on the crown and under the keel
  glow.channel(LIGHT.strobe).paint(0xffffff);
  glow.box([1.5, 29.8, 34], [0.8, 0.8, 0.8], 0.2);
  glow.box([0, -22.8, 14], [0.7, 0.7, 0.7], 0.2);
}

// ── the lids of the eye ─────────────────────────────────────────────────────

const TEETH = 5;
const TOOTH = 1.1; // how far a tooth stands above the seam's mean line
const SEAM = 0.2; // half the gap the reactor's light leaks through

/** The seam the two lids meet along: a zigzag across the aperture. */
function seam(x: number): number {
  const u = ((x / (EYE.w + 0.6) + 1) / 2) * TEETH;
  return (Math.abs((u % 1) - 0.5) * 4 - 1) * TOOTH;
}

function lids(hull: Sculpt, glow: Sculpt) {
  const half = EYE.w + 0.6, top = EYE.h + 0.2;
  const edge: P2[] = [];
  for (let i = 0; i <= TEETH * 2; i++) {
    const x = -half + (i / (TEETH * 2)) * half * 2;
    edge.push([x, seam(x)]);
  }
  for (const up of [1, -1]) {
    const part = up > 0 ? PART.lidUp : PART.lidDown;
    // the slab: toothed along the seam, clipped at its outer corners
    const outline: P2[] = [
      ...edge.map(([x, y]) => [x, up * (up * y + SEAM)] as P2),
      [half, up * (top - 1.6)], [half - 1.6, up * top], [-half + 1.6, up * top], [-half, up * (top - 1.6)],
    ];
    hull.part(part).channel(LIGHT.steady).paint(HULL, 0.06);
    hull.frame({ at: [0, 0, FACE_Z + 1.7] }, () => hull.plate(outline, 1.2, { axis: "z", edge: "block", bevel: 0.28, tint: (i) => (i === 0 ? EDGE : undefined) }));
    // armour ribs across it
    hull.paint(PLATE, 0.08);
    for (const y of [3.1, 5.3]) hull.box([0, up * y, FACE_Z + 1.5], [half * 1.7, 0.7, 0.5], 0.14);
    // a light on every tooth: the seam reads as a row of fangs even when it is shut
    glow.part(part).channel(LIGHT.rim).paint(0xffffff);
    for (let i = 0; i < TEETH; i++) {
      // the upper lid's teeth hang in the seam's valleys, the lower lid's stand on its peaks
      const x = -half + ((i + (up > 0 ? 0.5 : 1)) / TEETH) * half * 2;
      if (x > half - 1) continue;
      glow.box([x, up * (up * seam(x) + SEAM + 0.75), FACE_Z + 1.62], [0.5, 0.34, 0.14]);
    }
  }
}

// ── the reactor ─────────────────────────────────────────────────────────────

function reactor(hull: Sculpt, glow: Sculpt, flare: Sculpt) {
  const c: P3 = [F.core.x, F.core.y, F.core.z];
  glow.part(PART.bow).channel(LIGHT.core).paint(0xffffff);
  glow.ball(c, 4.1, 1);
  // four claws hold it in the socket
  hull.part(PART.bow).channel(LIGHT.core).paint(DARK, 0.1);
  for (const [x, y] of ngon(4, 1, 1, 0.5)) {
    hull.lathe([x * 8.6, y * 8.4, c[2] + 4.6], [x * 2.6, y * 2.6, c[2] - 1.2], [[0, 1.1], [0.6, 0.8], [1, 0.12]], 4);
  }
  flare.part(PART.bow).channel(LIGHT.corona).paint(0xffffff);
  flare.ball([c[0], c[1], c[2] + 0.2], 5.2, 1);
}

// ── the shoulders ───────────────────────────────────────────────────────────

function shoulder(hull: Sculpt, side: number) {
  const wing = side > 0 ? PART.wingR : PART.wingL;
  // decks vary plate to plate; the sheer bow face is the lighter armour belt
  const panel = (_strip: number, seg: number) => (seg === 7 ? PLATE : undefined);
  hull.part(PART.bow).channel(LIGHT.steady).paint(HULL, 0.13);
  skin(hull, plated(INNER, rib), panel);
  hull.part(wing).paint(HULL, 0.13);
  skin(hull, plated(OUTER, rib), panel);

  // a raised belt along the middle of the bow face, panel by panel
  const belt = (stations: readonly number[], part: number) => {
    for (let i = 0; i < stations.length - 1; i++) {
      onFace(hull, stations[i] + 0.5, stations[i + 1] - 0.5, (length, h) => {
        if (h < 0.8) return;
        hull.part(part).paint(EDGE, 0.1);
        hull.frame({ scale: [1, 1, -1] }, () => {
          hull.plate([[0, -h * 0.24], [length, -h * 0.24], [length, h * 0.24], [0, h * 0.24]], 0.34, { axis: "z", bevel: 0.16 });
        });
      });
    }
  };
  belt(INNER, PART.bow);
  belt(OUTER, wing);
}

function shoulderLights(glow: Sculpt, side: number) {
  const wing = side > 0 ? PART.wingR : PART.wingL;
  const bank = (stations: readonly number[], part: number) => {
    glow.part(part).channel(LIGHT.windows + part).paint(WINDOW, 0, 2.4);
    for (let i = 0; i < stations.length - 1; i++) {
      onFace(glow, stations[i] + 0.75, stations[i + 1] - 0.75, (length, h) => {
        windows(glow, 0, length, h * 0.3 + 0.55, h - 0.4, i + part);
        windows(glow, 0, length, -h + 0.4, -h * 0.3 - 0.55, i + part + 5);
      });
    }
  };
  bank(INNER, PART.bow);
  bank(OUTER, wing);
  // running light on the tip
  const tip = SPAN[SPAN.length - 1];
  glow.part(wing).channel(LIGHT.strobe).paint(0xffffff);
  glow.box([tip[0] + 0.2, tip[4], (tip[1] + tip[2]) / 2], [0.7, 0.7, 2.4], 0.2);
}

// ── turrets ─────────────────────────────────────────────────────────────────

function turret(hull: Sculpt, glow: Sculpt, at: { x: number; y: number; z: number }, k: number) {
  const up = at.y >= 0 ? 1 : -1;
  // the horn it stands on: a sponson reaching up (or down) off the shoulder
  const deck = (y: number, half: number, z0: number, z1: number): P3[] => [
    [at.x - half, y, z0], [at.x + half, y, z0], [at.x + half, y, z1], [at.x - half, y, z1],
  ];
  hull.part(PART.bow).channel(LIGHT.steady).paint(PLATE, 0.1);
  hull.loft([
    deck(at.y - up * 9.5, 6, at.z - 1, at.z + 15), deck(at.y - up * 5.2, 4.8, at.z - 2.6, at.z + 9),
    deck(at.y - up * 3.6, 4.1, at.z - 3.4, at.z + 4.6),
  ], { tint: (i) => (i === 1 ? EDGE : undefined) });
  hull.paint(HULL, 0.08);
  hull.lathe([at.x, at.y - up * 3.6, at.z], [at.x, at.y - up * 1.2, at.z], [[0, 3.5], [0.7, 3.5], [1, 3.0]], 10, { tint: (i) => (i === 1 ? EDGE : undefined) });

  // what is left when the head is gone: a burnt stump (it sits inside the head until then)
  hull.channel(LIGHT.ember + k).paint(PIT);
  hull.lathe([at.x, at.y - up * 1.2, at.z], [at.x, at.y + up * 0.7, at.z], [[0, 2.3], [0.5, 1.9], [1, 1.0]], 7);
  for (const [dx, dz, lean] of [[0.9, 0.3, 0.5], [-0.7, 0.8, -0.4], [0.1, -0.9, 0.2]]) {
    hull.lathe([at.x + dx, at.y - up * 0.6, at.z + dz], [at.x + dx + lean, at.y + up * 1.9, at.z + dz * 1.5], [[0, 0.5], [1, 0.05]], 4);
  }
  glow.part(PART.bow).channel(LIGHT.ember + k).paint(0xffffff);
  glow.box([at.x + 0.3, at.y + up * 0.72, at.z - 0.2], [0.9, 0.12, 0.7]);
  glow.box([at.x - 0.6, at.y + up * 0.2, at.z - 1.3], [0.7, 0.3, 0.12]);

  // the head: a faceted dome, twin barrels, a sight between them
  const part = PART.turret + k;
  hull.part(part).channel(LIGHT.gun + k).paint(PLATE, 0.12);
  hull.ball([at.x, at.y, at.z], 3.0, 1, [1, 0.84, 1]);
  hull.paint(HULL, 0.08);
  hull.box([at.x, at.y, at.z - 2.3], [3.6, 1.5, 1.6], 0.3);
  for (const side of [1, -1]) {
    const x = at.x + side * 1.15;
    hull.paint(EDGE, 0.08);
    hull.lathe([x, at.y, at.z - 2], [x, at.y, at.z - 6.2], [[0, 0.62], [0.72, 0.5], [0.76, 0.72], [1, 0.72], [1, 0.42], [0.9, 0.4]], 8, {
      tint: (i) => (i >= 4 ? PIT : i >= 2 ? PLATE : undefined),
    });
    glow.part(part).channel(LIGHT.gun + k).paint(0xffffff);
    glow.lathe([x, at.y, at.z - 5.7], [x, at.y, at.z - 5.85], [[0, 0.41], [1, 0.41]], 8);
  }
  glow.box([at.x, at.y + up * 0.42, at.z - 3.13], [0.9, 0.24, 0.12]);
}

// ── the neck ────────────────────────────────────────────────────────────────

function neck(hull: Sculpt, glow: Sculpt) {
  const girth = (z: number): [number, number] => {
    const t = z < 60 ? (60 - z) / 8 : z > 116 ? (z - 116) / 9 : 0;
    return [9.5 + 3 * t, 10 + 2 * t];
  };
  hull.part(PART.neck).channel(LIGHT.steady).paint(HULL, 0.13);
  skin(hull, plated([52, 60, 68, 76, 84, 92, 100, 108, 116, 125], (z, sink) => {
    const [w, h] = girth(z);
    return ring(z, slab(w - sink, h - sink, 3.2));
  }), (_strip, seg) => (seg === 2 || seg === 6 ? PLATE : undefined));

  // the bridge: three storeys stepping up and back, lit ports facing forward
  hull.paint(PLATE, 0.1);
  hull.box([0, 13, 82], [11, 7, 24], 1.2);
  hull.box([0, 19, 84], [7.5, 6, 14], 1);
  hull.paint(EDGE, 0.08);
  hull.box([0, 24.5, 86], [4.4, 5, 7], 0.8);
  hull.box([0, 31, 87], [0.4, 9, 0.4]);
  hull.box([0, 30, 87], [3, 0.3, 0.3]);
  glow.part(PART.neck).channel(LIGHT.windows + PART.neck).paint(WINDOW, 0, 2.4);
  glow.frame({ at: [0, 19, 77] }, () => windows(glow, -2.75, 2.75, -1.2, 1.4, 3));
  glow.frame({ at: [0, 24.6, 82.5] }, () => glow.box([0, 0.3, -0.07], [3.2, 0.5, 0.14]));
  glow.frame({ at: [0, 13, 70] }, () => windows(glow, -4.4, 4.4, -1.6, 1, 4));
  // ports along both flanks
  for (const side of [1, -1]) {
    glow.frame({ at: [side * 9.56, 0, side > 0 ? 62 : 114], rot: [0, (-side * Math.PI) / 2, 0] }, () => windows(glow, 0, 52, -1.6, 1.6, 6 + side));
  }
  glow.channel(LIGHT.strobe).paint(0xffffff);
  glow.box([0, 35.8, 87], [0.8, 0.8, 0.8], 0.2);

  // the keel blade
  hull.paint(HULL, 0.1);
  hull.plate([[56, -9.5], [112, -9.5], [101, -22], [72, -20]], 1.4, { axis: "x", edge: "knife", bevel: 1.3 });
}

// ── the stern ───────────────────────────────────────────────────────────────

/** x, y, radius of each engine bell. */
const ENGINES: readonly P3[] = [[0, 0, 9.5], [-17, 0, 6.6], [17, 0, 6.6]];
/** The engines' glare, seen from the bow as a glow around the hull: how far out it reaches and how fast it dies. */
const GLARE = { radius: 125, rings: 10, falloff: 3 };

function stern(hull: Sculpt, glow: Sculpt, flare: Sculpt) {
  const at = (z: number, w: number, h: number): P3[] => ring(z, slab(w, h, Math.min(w, h) * 0.38));
  hull.part(PART.stern).channel(LIGHT.steady).paint(HULL, 0.13);
  hull.loft([at(125, 12.5, 12), at(138, 24, 15), at(158, 26.5, 16), at(F.length - 5, 23, 13)], {
    tint: (i, seg) => (i < 0 ? PIT : i === 3 ? DARK : seg === 2 || seg === 6 ? PLATE : undefined),
    light: (i) => (i < 0 ? LIGHT.tear : undefined),
  });
  // four vanes in an X: the fletching of the arrow
  for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    hull.frame({ rot: [0, 0, sx * sy * 0.62] }, () => {
      hull.paint(PLATE, 0.1);
      hull.frame({ scale: [sx, 1, 1] }, () => hull.plate([[20, 128], [46, 150], [46, 164], [22, 160]], 1.6, { edge: "knife", bevel: 1.5 }));
    });
  }

  glow.part(PART.stern).channel(LIGHT.windows + PART.stern).paint(WINDOW, 0, 2.4);
  for (const side of [1, -1]) {
    // along the flank, which runs out from 24 to 26.5 wide between stations 138 and 158
    const from: P3 = side > 0 ? [24.1, 0, 138.5] : [-26.45, 0, 157.5];
    glow.frame({ at: from, rot: [0, -side * (Math.PI / 2 - Math.atan2(2.5, 20)), 0] }, () => windows(glow, 0, 18, -2.5, 2.5, 9 + side));
  }

  for (const [x, y, r] of ENGINES) {
    // a bell folded back in at its lip, so the throat is a real cavity
    hull.channel(LIGHT.steady).paint(PLATE, 0.1);
    hull.lathe([x, y, F.length - 9], [x, y, F.length + 2], [[0, r * 0.74], [0.35, r], [1, r * 1.06], [1, r * 0.9], [0.4, r * 0.6]], 12, {
      tint: (i, seg) => (i >= 2 ? PIT : seg % 2 ? HULL : undefined),
      light: (i) => (i >= 3 ? LIGHT.engine : undefined),
    });
    glow.channel(LIGHT.engine).paint(0xffffff);
    glow.lathe([x, y, F.length - 4.4], [x, y, F.length - 4.7], [[0, r * 0.59], [1, r * 0.59]], 12);
    flare.part(PART.stern).channel(LIGHT.plume).paint(0xffffff);
    flare.lathe([x, y, F.length + 1], [x, y, F.length + 1 + r * 5.5], [[0, r * 0.8], [0.14, r * 0.92], [1, r * 0.08]], 10, { caps: "none", fade: [0.8, 1, 0] });
  }
  // the glare: a shallow cone of light with its point toward the bow, dying away
  // toward its rim along a curve steep enough that the eye finds no edge to it
  flare.channel(LIGHT.halo);
  const glare: P2[] = [], dying: number[] = [];
  for (let i = 0; i <= GLARE.rings; i++) {
    const u = i / GLARE.rings;
    glare.push([u, Math.max(0.05, u * GLARE.radius)]);
    dying.push(Math.pow(1 - u, GLARE.falloff));
  }
  flare.lathe([0, 0, F.length - 12], [0, 0, F.length - 2], glare, 24, { caps: "none", fade: dying });
}
