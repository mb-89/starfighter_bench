// draftA.ts — ship draft A, as numbers.
//
// The owner's brief (2026-12-20): a big ship, freighter-sized like Serenity, not
// a fighter; worn and used like Star Wars hardware; Armored Core sized guns; the
// rugged, racing form language of an F-Zero machine (long low nose, cockpit set
// back, big engine pods out to the sides), but big. Not clean, not rounded.
// Our own ship: it borrows the form language, not any existing design.
//
// Every shape comes from the sliders below (metres, designed at 46 m long; the
// Length slider scales the whole ship). Moving parts are joints driven by the
// pose sliders: guns stowed ↔ deployed, the main thruster's petals, hunker
// (100 % shields: pods pull in, fins fold, the mast comes down).

import * as THREE from "three";
import * as params from "../../core/params.ts";
import { type Builder, type Ring, type Style, chamferRect, ngon, shrink, xf } from "../../forge/kernel.ts";
import type { PartDef, Pose } from "../../forge/model.ts";

const DEG = Math.PI / 180;
// Not shown in the game's panel: the ship is shaped in the CAD workbench (cad-workbench/).
const G = "ship";

params.group("a-hull", "Hull", [
  { id: "a.len", label: "Length (scales all)", min: 25, max: 90, step: 1, def: 46, unit: "m" },
  { id: "a.noseLen", label: "Nose length", min: 5, max: 22, step: 0.1, def: 12, unit: "m" },
  { id: "a.noseW", label: "Nose tip width", min: 0.4, max: 4, step: 0.05, def: 1.4, unit: "m" },
  { id: "a.noseDrop", label: "Nose tip height", min: -2.5, max: 1.5, step: 0.05, def: -0.9, unit: "m" },
  { id: "a.bodyW", label: "Body width", min: 5, max: 18, step: 0.1, def: 11.6, unit: "m" },
  { id: "a.bodyH", label: "Body height", min: 2, max: 8, step: 0.05, def: 3.95, unit: "m" },
  { id: "a.tailW", label: "Tail width", min: 3, max: 16, step: 0.1, def: 8.2, unit: "m" },
  { id: "a.topK", label: "Top narrower than bottom", min: 0.4, max: 1, step: 0.01, def: 0.72 },
  { id: "a.cham", label: "Chamfer (worn edges)", min: 0.08, max: 1.6, step: 0.01, def: 0.5, unit: "m" },
  { id: "a.thrR", label: "Main thruster size", min: 0.6, max: 3, step: 0.05, def: 1.7, unit: "m" },
], G);
params.group("a-cockpit", "Cockpit", [
  { id: "a.canZ", label: "Cockpit position (− forward)", min: -18, max: 6, step: 0.1, def: -8, unit: "m" },
  { id: "a.canLen", label: "Canopy length", min: 2, max: 12, step: 0.1, def: 6.5, unit: "m" },
  { id: "a.canW", label: "Canopy width", min: 1, max: 5, step: 0.05, def: 3.1, unit: "m" },
  { id: "a.canH", label: "Canopy height", min: 0.4, max: 3, step: 0.05, def: 0.95, unit: "m" },
], G);
params.group("a-pods", "Engine pods, wings, fins", [
  { id: "a.podX", label: "Pods out from centre", min: 4, max: 16, step: 0.1, def: 8.4, unit: "m" },
  { id: "a.podY", label: "Pods up / down", min: -3, max: 3, step: 0.05, def: -0.4, unit: "m" },
  { id: "a.podZ", label: "Pods fore / aft (− forward)", min: -12, max: 12, step: 0.1, def: 3, unit: "m" },
  { id: "a.podLen", label: "Pod length", min: 10, max: 40, step: 0.1, def: 25, unit: "m" },
  { id: "a.podW", label: "Pod width", min: 1.6, max: 7, step: 0.05, def: 3.6, unit: "m" },
  { id: "a.podH", label: "Pod height", min: 1.6, max: 7, step: 0.05, def: 3.1, unit: "m" },
  { id: "a.podToe", label: "Pod toe-in", min: -10, max: 10, step: 0.1, def: 1.5, unit: "°" },
  { id: "a.wingT", label: "Wing thickness", min: 0.2, max: 2.5, step: 0.05, def: 0.8, unit: "m" },
  { id: "a.finH", label: "Fin height", min: 0, max: 9, step: 0.05, def: 4.4, unit: "m" },
  { id: "a.finCant", label: "Fin lean outward", min: 0, max: 70, step: 1, def: 20, unit: "°" },
  { id: "a.finSweep", label: "Fin sweep", min: -2, max: 8, step: 0.05, def: 3.4, unit: "m" },
], G);
params.group("a-guns", "Guns", [
  { id: "a.gunLen", label: "Barrel length", min: 3, max: 24, step: 0.1, def: 13, unit: "m" },
  { id: "a.gunBore", label: "Barrel size", min: 0.15, max: 1.2, step: 0.01, def: 0.42, unit: "m" },
  { id: "a.gunBox", label: "Housing size", min: 0.6, max: 3.5, step: 0.05, def: 1.6, unit: "m" },
  { id: "a.gunZ", label: "Mount fore / aft (on the pod)", min: -10, max: 10, step: 0.1, def: -3, unit: "m" },
  { id: "a.gunX", label: "Mount sideways (on the pod)", min: -2.5, max: 2.5, step: 0.05, def: 0, unit: "m" },
  { id: "a.gunFins", label: "Heat-sink fins", min: 0, max: 14, step: 1, def: 6 },
  { id: "a.gunAmmo", label: "Ammo box size", min: 0, max: 3.5, step: 0.05, def: 1.6, unit: "m" },
], G);
params.group("a-paint", "Paint and wear", [
  { id: "a.tone", label: "Hull paint lightness", min: 0.1, max: 1, step: 0.01, def: 0.72 },
  { id: "a.hue", label: "Stripe colour (hue)", min: 0, max: 360, step: 1, def: 14, unit: "°" },
  { id: "a.wear", label: "Wear (chips, bare edges)", min: 0, max: 1, step: 0.01, def: 0.5 },
  { id: "a.dirt", label: "Grime", min: 0, max: 1, step: 0.01, def: 0.45 },
  { id: "a.panel", label: "Panel size", min: 0.6, max: 8, step: 0.05, def: 3.2, unit: "m" },
  { id: "a.seed", label: "Wear seed", min: 1, max: 99, step: 1, def: 7 },
], G);
params.group("a-pose", "Pose (moving parts)", [
  { id: "a.pGuns", label: "Guns: stowed ↔ deployed", min: 0, max: 1, step: 0.01, def: 1 },
  { id: "a.pBoost", label: "Main thruster open (100 % drives)", min: 0, max: 1, step: 0.01, def: 0 },
  { id: "a.pHunker", label: "Hunker (100 % shields)", min: 0, max: 1, step: 0.01, def: 0 },
], G);

/** Sliders that only move joints (no rebuild) or only change the paint (uniforms). */
export const POSE_IDS = ["a.pGuns", "a.pBoost", "a.pHunker"];
export const PAINT_IDS = ["a.wear", "a.dirt", "a.panel", "a.seed"];
export const DESIGN_LEN = 46;

export function poseFromParams(): Pose {
  return { guns: params.get("a.pGuns"), boost: params.get("a.pBoost"), hunker: params.get("a.pHunker") };
}

// ── styles ──

function styles() {
  const P = params.get;
  const lin = (c: THREE.Color): [number, number, number] => [c.r, c.g, c.b];
  const bone = new THREE.Color().setHSL(40 / 360, 0.13, 0.2 + 0.58 * P("a.tone"));
  const under = new THREE.Color().setHSL(30 / 360, 0.06, 0.1 + 0.2 * P("a.tone"));
  const stripe = new THREE.Color().setHSL(P("a.hue") / 360, 0.55, 0.36);
  const gunmetal = new THREE.Color().setHSL(210 / 360, 0.06, 0.2);
  const s = (c: THREE.Color, metal: number, rough: number, extra: Partial<Style> = {}): Style => ({ color: lin(c), metal, rough, ...extra });
  return {
    hull: s(bone, 0.15, 0.62),
    under: s(under, 0.2, 0.7),
    stripe: s(stripe, 0.15, 0.55),
    gun: s(gunmetal, 0.35, 0.5),
    metal: s(new THREE.Color(0.32, 0.31, 0.3), 0.75, 0.38),
    dark: s(new THREE.Color(0.018, 0.018, 0.02), 0.3, 0.85),
    hot: s(new THREE.Color(0.9, 0.35, 0.12), 0.2, 0.9, { glow: 0.25 }),
    glass: s(new THREE.Color(0.015, 0.022, 0.035), 0.92, 0.06),
    glow: s(new THREE.Color(0.55, 0.85, 1.0), 0, 1, { glow: 1 }),
  };
}
type Styles = ReturnType<typeof styles>;
const edge = (s: Style): Style => ({ ...s, edge: 1 });

/** Loft of chamfered rings: chamfer strips are worn edges; `side` picks the main faces' style. */
function chamLoft(b: Builder, rings: Ring[], side: (seg: number, side: number) => Style, caps: { start?: Style | null; end?: Style | null } = {}) {
  b.loft(rings, (seg, i) => (i % 2 === 0 ? edge(side(seg, i)) : side(seg, i)), caps);
}

/** A chamfered box, centred, `w` `h` `d` full sizes. */
function box(b: Builder, w: number, h: number, d: number, c: number, s: Style, x = 0, y = 0, z = 0, top = 1) {
  chamLoft(b, [chamferRect(z - d / 2, y, (w / 2) * top, w / 2, h / 2, c, x), chamferRect(z + d / 2, y, (w / 2) * top, w / 2, h / 2, c, x)], () => s, { start: s, end: s });
}

/** An opening at the end of a ring: a lip, a recess, and a floor (intakes, nozzles). dz < 0 goes forward. */
function opening(b: Builder, ring: Ring, k: number, depth: number, lip: Style, wall: Style, floor: Style) {
  const dir = Math.sign(depth);
  const inner = shrink(ring, k, dir * 0.02);
  const deep = shrink(ring, k * 0.96, depth);
  b.loft([ring, inner, deep], (seg) => (seg === 0 ? edge(lip) : wall), { end: floor });
}

// ── the design ──

export function design(): PartDef[] {
  const P = params.get;
  const S = styles();
  const L2 = DESIGN_LEN / 2; // nose tip at -L2
  const cham = P("a.cham");
  const topK = P("a.topK");

  // hull cross-sections along z: [z, centre y, half-width, half-height]
  const zN = -L2, zC = zN + P("a.noseLen");
  const bw = P("a.bodyW") / 2, bh = P("a.bodyH") / 2, tw = P("a.tailW") / 2, nw = P("a.noseW") / 2, nd = P("a.noseDrop");
  const zT = L2 - 2.5; // tail plate
  const secs: [number, number, number, number][] = [
    [zN, nd, nw, 0.32],
    [zN + (zC - zN) * 0.35, nd * 0.62 + 0.05, nw + (bw * 0.78 - nw) * 0.45, 0.32 + (bh * 0.7 - 0.32) * 0.38],
    [zN + (zC - zN) * 0.7, nd * 0.28 + 0.1, nw + (bw * 0.78 - nw) * 0.8, 0.32 + (bh * 0.7 - 0.32) * 0.78],
    [zC, 0.15, bw * 0.8, bh * 0.72],
    [zC + (zT - zC) * 0.3, 0.2, bw, bh],
    [zC + (zT - zC) * 0.72, 0.2, bw, bh],
    [zT, 0.2, tw, bh * 0.86],
  ];
  const ring = ([z, y, w, h]: [number, number, number, number]) => chamferRect(z, y, w * topK, w, h, Math.min(cham, h * 0.6));
  /** hull top height at z (for things that sit on it) */
  const hullTop = (z: number) => {
    for (let i = 0; i < secs.length - 1; i++) {
      const a = secs[i], c = secs[i + 1];
      if (z <= c[0] || i === secs.length - 2) {
        const t = Math.min(1, Math.max(0, (z - a[0]) / (c[0] - a[0] || 1)));
        return { y: a[1] + a[3] + (c[1] + c[3] - a[1] - a[3]) * t, w: (a[2] + (c[2] - a[2]) * t) * topK };
      }
    }
    return { y: bh, w: bw };
  };

  const hull: PartDef = {
    id: "hull", label: "Hull",
    params: ["a.noseLen", "a.noseW", "a.noseDrop", "a.bodyW", "a.bodyH", "a.tailW", "a.topK", "a.cham"],
    drag: { x: { id: "a.bodyW", k: 2, side: "x" }, y: { id: "a.bodyH", k: 2, side: "y" }, z: { id: "a.noseLen", k: -1 } },
    build(b) {
      chamLoft(b, secs.map(ring), (seg, side) => {
        if (side === 3) return S.under; // belly
        if ((side === 1 || side === 5) && (seg === 1 || seg === 4)) return S.stripe; // side stripes
        if (side === 7 && seg <= 1) return S.stripe; // nose top
        return S.hull;
      }, { start: edge(S.metal), end: S.metal });
      // front splitter under the nose
      const sy = secs[0][1] - secs[0][3] - 0.18;
      b.at(xf([0, sy, 0])).slab([[-nw * 1.5, zN - 0.8], [nw * 1.5, zN - 0.8], [bw * 0.9, zC + 1], [-bw * 0.9, zC + 1]], 0.28, 0.06, S.gun, edge(S.gun)).identity();
      // cheek armour plates on the flanks
      for (const sg of [-1, 1]) {
        const s4 = secs[4], s3 = secs[3];
        b.at(xf([sg * (s3[2] + (s4[2] - s3[2]) * 0.5 + 0.12), 0, 0], [0, 0, Math.PI / 2])).slab([
          [s4[1] - s4[3] * 0.55, zC - 1.2], [s4[1] + s4[3] * 0.5, zC + 1.5], [s4[1] + s4[3] * 0.5, zC + (zT - zC) * 0.5], [s4[1] - s4[3] * 0.65, zC + (zT - zC) * 0.55],
        ], 0.34, 0.1, S.hull, edge(S.hull)).identity();
        // vents along the flank, behind the plate
        for (let i = 0; i < 6; i++) {
          const z = zC + (zT - zC) * 0.6 + i * 0.7;
          b.at(xf([sg * (bw + 0.05), 0.4, z], [0, 0, Math.PI / 2])).slab([[-0.9, -0.12], [0.9, -0.12], [0.9, 0.12], [-0.9, 0.12]], 0.22, 0.04, S.dark, edge(S.metal)).identity();
        }
      }
      // spine from the canopy to the tail, with a stripe
      const z0 = P("a.canZ") + P("a.canLen") * 0.4, z1 = zT - 0.6;
      const spine: Ring[] = [];
      for (let i = 0; i <= 4; i++) {
        const z = z0 + (z1 - z0) * (i / 4), t = hullTop(z);
        spine.push(chamferRect(z, t.y + 0.22, 0.55, 0.8, 0.42, 0.18));
      }
      chamLoft(b, spine, (_s, side) => (side === 7 ? S.stripe : S.hull), { start: S.hull, end: S.hull });
      // tail plate: the main thruster's housing
      const R = P("a.thrR");
      const th = [ngon(8, R * 1.28, zT - 0.3, 0, 0.2), ngon(8, R * 1.28, zT + 1.6, 0, 0.2)];
      b.loft(th, (_s, i) => (i % 2 ? S.gun : edge(S.gun)), {});
      opening(b, th[1], 0.78, -1.4, S.metal, S.hot, S.glow);
      // RCS blocks at the nose corners
      for (const sg of [-1, 1]) box(b, 0.5, 0.35, 0.9, 0.08, S.gun, sg * (secs[2][2] * 0.92), secs[2][1] + secs[2][3] * 0.3, secs[2][0]);
    },
    children: [],
  };

  // canopy: glass between frame bars (the chamfers are the frame)
  const canopy: PartDef = {
    id: "canopy", label: "Canopy",
    params: ["a.canZ", "a.canLen", "a.canW", "a.canH"],
    drag: { z: { id: "a.canZ", k: 1 }, y: { id: "a.canH", k: 1 }, x: { id: "a.canW", k: 2, side: "x" } },
    build(b) {
      const cz = P("a.canZ"), cl = P("a.canLen"), cw = P("a.canW") / 2, ch = P("a.canH");
      const at = (t: number, wk: number, hk: number) => {
        const z = cz - cl / 2 + cl * t, top = hullTop(z);
        const hh = (ch * hk) / 2;
        return chamferRect(z, top.y - 0.15 + hh, cw * wk * 0.62, cw * wk, hh + 0.15, Math.min(0.3, hh));
      };
      const rings = [at(0, 0.35, 0.15), at(0.22, 0.85, 0.75), at(0.55, 1, 1), at(1, 0.72, 0.62)];
      b.loft(rings, (seg, i) => (i % 2 === 0 ? edge(S.gun) : i === 3 ? S.hull : seg === 3 ? S.hull : S.glass), { start: S.gun, end: S.hull });
      // frame bars across the glass
      for (const t of [0.22, 0.55]) {
        const r = rings[t === 0.22 ? 1 : 2];
        b.loft([shrink(r, 1.03, -0.12), shrink(r, 1.03, 0.12)], () => edge(S.gun), {});
      }
    },
  };

  const pods = [-1, 1].map((sg) => pod(sg, S, P, hullTop));
  // the main thruster's petals (open = 100 % drives)
  const R = P("a.thrR");
  const petals: PartDef[] = [0, 1, 2, 3].map((k) => ({
    id: `petal.${k}`, label: "Thruster cover petal", params: ["a.thrR"],
    build(b) {
      b.slab([[-R * 0.74, 0], [R * 0.74, 0], [0.12, R * 1.18], [-0.12, R * 1.18]], 0.16, 0.05, S.gun, edge(S.metal));
    },
    place: (p) => {
      const a = k * Math.PI / 2 + Math.PI / 4;
      const rim = R * 1.04;
      return new THREE.Matrix4()
        .makeTranslation(-Math.sin(a) * rim, 0.2 - Math.cos(a) * rim + 0, zT + 1.68)
        .multiply(new THREE.Matrix4().makeRotationZ(a))
        .multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2 + p.boost * 1.75));
    },
  }));
  // antenna mast on the spine (retracts when hunkered)
  const mastZ = P("a.canZ") + P("a.canLen") * 0.9;
  const mast: PartDef = {
    id: "mast", label: "Antenna mast",
    build(b) {
      b.loft([ngon(4, 0.09, 0), ngon(4, 0.05, 0)].map((r, i) => r.map(([x, y]) => [x, i * 2.6, y] as [number, number, number])), () => S.metal, { end: S.metal });
      box(b, 0.5, 0.06, 0.06, 0.01, S.metal, 0, 2.1, 0);
    },
    place: (p) => xf([0.9, hullTop(mastZ).y + 0.4, mastZ], [0, 0, 0], [1, Math.max(0.02, 1 - p.hunker), 1]),
  };

  return [{ id: "ship", label: "Ship", children: [hull, canopy, mast, ...petals, ...pods] }];
}

function pod(sg: number, S: Styles, P: (id: string) => number, hullTop: (z: number) => { y: number; w: number }): PartDef {
  const side = sg < 0 ? "L" : "R";
  const w = P("a.podW") / 2, h = P("a.podH") / 2, L = P("a.podLen"), c = Math.min(P("a.cham"), h * 0.5);
  const px = sg * P("a.podX"), py = P("a.podY"), pz = P("a.podZ");
  const bw = P("a.bodyW") / 2;
  const rings: Ring[] = [
    chamferRect(-L / 2, 0, w * 0.82, w * 0.86, h * 0.88, c),
    chamferRect(-L / 2 + L * 0.14, 0, w * 0.9, w, h, c),
    chamferRect(L * 0.2, 0, w * 0.9, w, h, c),
    chamferRect(L / 2 - 1.2, 0, w * 0.86, w * 0.94, h * 0.9, c),
    chamferRect(L / 2, 0, w * 0.8, w * 0.86, h * 0.82, c),
  ];
  const finH = P("a.finH"), cant = P("a.finCant") * DEG, sweep = P("a.finSweep");
  const fz0 = L / 2 - Math.min(9, L * 0.4), fz1 = L / 2 - 0.6;

  const fin: PartDef = {
    id: `fin.${side}`, label: `Fin (${side === "L" ? "left" : "right"})`,
    params: ["a.finH", "a.finCant", "a.finSweep"],
    drag: { y: { id: "a.finH", k: 1 }, z: { id: "a.finSweep", k: 1 } },
    build(b) {
      if (finH < 0.05) return;
      b.slab([[0, fz0], [0, fz1], [finH, fz1 + sweep * 0.55], [finH, fz0 + sweep + Math.max(0, (fz1 - fz0) * 0.45)]], 0.32, 0.09, S.hull, edge(S.hull));
      // a stripe band near the tip
      b.slab([[finH * 0.72, fz0 + sweep * 0.72 + (fz1 - fz0) * 0.32], [finH * 0.72, fz1 + sweep * 0.4], [finH * 0.84, fz1 + sweep * 0.46], [finH * 0.84, fz0 + sweep * 0.84 + (fz1 - fz0) * 0.38]], 0.36, 0.04, S.stripe, edge(S.stripe));
    },
    place: (p) => {
      const lean = cant + p.hunker * (Math.PI / 2 - 0.12 - cant);
      return xf([sg * w * 0.45, h * 0.9, 0], [0, 0, Math.PI / 2 - sg * lean]);
    },
  };

  const gun = heavyGun(sg, side, S, P, h);

  return {
    id: `pod.${side}`, label: `Engine pod (${side === "L" ? "left" : "right"})`,
    params: ["a.podX", "a.podY", "a.podZ", "a.podLen", "a.podW", "a.podH", "a.podToe"],
    drag: { x: { id: "a.podX", k: sg }, y: { id: "a.podY", k: 1 }, z: { id: "a.podZ", k: 1 } },
    build(b) {
      chamLoft(b, rings, (seg, s) => (s === 3 ? S.under : s === (sg > 0 ? 1 : 5) && seg === 1 ? S.stripe : S.hull));
      opening(b, rings[0], 0.72, 2.2, S.metal, S.dark, S.dark); // intake
      opening(b, rings[4], 0.74, -1.6, S.metal, S.hot, S.glow); // exhaust
      // intake splitter bars
      for (const t of [-0.33, 0.33]) box(b, 0.12, h * 1.3, 0.6, 0.03, S.gun, t * w, 0, -L / 2 + 0.7);
      // wing to the hull: root inside the hull, tip under the pod
      const rootX = -sg * (P("a.podX") - bw * 0.7);
      b.at(xf([0, -h * 0.35, 0])).slab(
        sg > 0
          ? [[rootX, -L * 0.18], [0, -L * 0.05], [0, L * 0.32], [rootX, L * 0.25]]
          : [[0, -L * 0.05], [rootX, -L * 0.18], [rootX, L * 0.25], [0, L * 0.32]],
        P("a.wingT"), Math.min(0.25, P("a.wingT") * 0.3), S.hull, edge(S.hull)).identity();
      // vents on the outer flank
      for (let i = 0; i < 7; i++) {
        b.at(xf([sg * (w + 0.04), h * 0.15, -L * 0.05 + i * 0.75], [0, 0, Math.PI / 2])).slab([[-h * 0.45, -0.14], [h * 0.45, -0.14], [h * 0.45, 0.14], [-h * 0.45, 0.14]], 0.2, 0.04, S.dark, edge(S.metal)).identity();
      }
      // RCS blocks at the corners
      for (const zz of [-L / 2 + 1.4, L / 2 - 2]) box(b, 0.45, 0.4, 0.8, 0.08, S.gun, sg * (w + 0.12), h * 0.7, zz);
      void hullTop;
    },
    place: (p) => {
      const inK = p.hunker;
      const x = px - sg * inK * Math.min(1.8, P("a.podX") - bw - w * 0.6);
      return xf([x, py - inK * 0.5, pz], [0, -sg * P("a.podToe") * DEG, 0]);
    },
    children: [fin, gun],
  };
}

function heavyGun(sg: number, side: string, S: Styles, P: (id: string) => number, podH: number): PartDef {
  const len = P("a.gunLen"), bore = P("a.gunBore"), hb = P("a.gunBox"), nFins = Math.round(P("a.gunFins")), ammo = P("a.gunAmmo");
  const gx = sg * P("a.gunX"), gz = P("a.gunZ");
  const cy = hb * 0.5 + 0.35; // barrel axis height above the hinge
  const rz0 = 1.6, rz1 = -hb * 3.2; // receiver from the hinge forward
  const barrel: PartDef = {
    id: `gun.barrel.${side}`, label: `Gun barrel (${side === "L" ? "left" : "right"})`,
    params: ["a.gunLen", "a.gunBore", "a.gunFins"],
    drag: { z: { id: "a.gunLen", k: -1 } },
    build(b) {
      const z0 = rz1, z1 = rz1 - len;
      b.loft([ngon(8, bore, z0, 0, cy), ngon(8, bore, z1, 0, cy)], (_s, i) => (i % 2 ? S.gun : edge(S.gun)), {});
      // shroud over the first part, with heat-sink fins
      const zs = z0 - len * 0.45;
      chamLoft(b, [chamferRect(z0, cy, bore * 1.55, bore * 1.55, bore * 1.45, bore * 0.4), chamferRect(zs, cy, bore * 1.45, bore * 1.45, bore * 1.35, bore * 0.4)], (_s, s) => (s === 7 ? S.stripe : S.gun), { end: S.gun });
      for (let i = 0; i < nFins; i++) {
        const z = z0 - 0.5 - (i + 0.5) * ((len * 0.45 - 0.6) / Math.max(1, nFins));
        box(b, bore * 4.4, bore * 4.0, 0.09, 0.03, S.metal, 0, cy, z);
      }
      // muzzle brake: two blocks with a gap (reads as ports)
      box(b, bore * 3.4, bore * 2.4, 0.7, bore * 0.3, S.gun, 0, cy, z1 - 0.35);
      box(b, bore * 3.4, bore * 2.4, 0.5, bore * 0.3, S.gun, 0, cy, z1 - 1.15);
      opening(b, ngon(8, bore * 0.98, z1 - 1.4, 0, cy), 0.7, 0.8, S.metal, S.dark, S.dark);
      // recoil cylinders under the barrel
      for (const s of [-1, 1]) {
        b.loft([ngon(6, bore * 0.3, z0, s * bore * 0.95, cy - bore * 1.55), ngon(6, bore * 0.3, z0 - len * 0.32, s * bore * 0.95, cy - bore * 1.55)], () => S.metal, { end: S.metal });
      }
    },
  };
  const body: PartDef = {
    id: `gun.${side}`, label: `Heavy gun (${side === "L" ? "left" : "right"})`,
    params: ["a.gunBox", "a.gunZ", "a.gunX", "a.gunAmmo"],
    drag: { z: { id: "a.gunZ", k: 1 }, x: { id: "a.gunX", k: sg } },
    build(b) {
      // receiver: a big chamfered block, narrower on top
      chamLoft(b, [
        chamferRect(rz0, cy, hb * 0.42, hb * 0.5, hb * 0.5, hb * 0.14),
        chamferRect(rz0 - 0.6, cy + 0.08, hb * 0.48, hb * 0.55, hb * 0.6, hb * 0.14),
        chamferRect(rz1 + 0.5, cy + 0.08, hb * 0.48, hb * 0.55, hb * 0.6, hb * 0.14),
        chamferRect(rz1, cy, hb * 0.38, hb * 0.46, hb * 0.5, hb * 0.14),
      ], (_s, s) => (s === 3 ? S.gun : S.gun), { start: S.gun, end: S.gun });
      // top rail
      box(b, hb * 0.3, hb * 0.18, (rz0 - rz1) * 0.7, 0.04, S.metal, 0, cy + hb * 0.68 + 0.05, (rz0 + rz1) / 2);
      // ammo box on the outer side, with a feed chute
      if (ammo > 0.05) {
        const ax = sg * (hb * 0.55 + ammo * 0.3);
        box(b, ammo * 0.6, ammo * 0.75, ammo * 1.3, ammo * 0.08, S.stripe, ax, cy - hb * 0.1, (rz0 + rz1) / 2 + 0.4);
        box(b, Math.abs(ax) - hb * 0.4, ammo * 0.22, ammo * 0.4, 0.03, S.metal, (ax + sg * hb * 0.4) / 2, cy + ammo * 0.1, (rz0 + rz1) / 2 + 0.4);
      }
    },
    place: (p) => {
      const fold = (1 - p.guns) * Math.PI * 0.985;
      return new THREE.Matrix4()
        .makeTranslation(gx, podH + 0.42, gz + rz0)
        .multiply(new THREE.Matrix4().makeRotationX(fold))
        .multiply(new THREE.Matrix4().makeTranslation(0, 0, -rz0));
    },
    children: [barrel],
  };
  // fixed base on the pod (does not fold)
  const base: PartDef = {
    id: `gun.base.${side}`, label: `Gun mount (${side === "L" ? "left" : "right"})`,
    params: ["a.gunZ", "a.gunX"],
    drag: { z: { id: "a.gunZ", k: 1 }, x: { id: "a.gunX", k: sg } },
    build(b) {
      b.loft([ngon(8, hb * 0.75, 0), ngon(8, hb * 0.62, 0)].map((r, i) => r.map(([x, y]) => [x, podH - 0.05 + i * 0.5, y] as [number, number, number])), (_s, i) => (i % 2 ? S.gun : edge(S.gun)), { end: S.gun });
      for (const s of [-1, 1]) box(b, 0.22, hb * 0.6, 1.1, 0.05, S.gun, s * hb * 0.62, podH + 0.45 + hb * 0.2, rz0 - 0.2);
    },
    place: () => xf([gx, 0, gz + rz0 - 0.8]),
    children: [],
  };
  return { id: `gunmount.${side}`, label: "Gun", children: [base, body] };
}
