// draftb.js — the Starfighter ship, Draft B (owner's direction, 2026-12-20), revision 2.
//
// We see the ship's back most of the time, so the back carries the detail:
//   - a wide, flat rear block, straight from the tail to just behind the cockpit,
//     then the hull narrows to the nose (revision 2: lower, less bulky);
//   - ONE main drive in the middle, an iris: closed in battle, half open at high
//     speed, fully open in warp (revision 2: the two deck boosters are gone);
//   - many small thrusters on the rear face, left and right of it (always lit in play);
//   - a centre structure ending in a short tail, on the top and (mirrored) on the bottom;
//   - on each side a stub wing that is always there; flaps hang on its tip. In battle
//     the flaps fold out flat: a longer wing. Out of battle the upper flap folds up and
//     the lower flap folds down: the speed configuration.
// No guns yet: they will sit inside the hull and come out (after the shape is right).
// Form language from an F-Zero machine's back, our own design. Metres; nose to −z.

import { helpers, turn } from "./lib.js";

const DEG = Math.PI / 180;
const LEN = 46;

export const model = {
  name: "Starfighter: Draft B",
  units: "m",
  note: "Revision 2: one main drive, lower back, stub wings with flaps, no guns. 46 m long. Mode buttons: battle (flaps out: long wing, iris closed), high speed (flaps up and down, iris half open), warp (iris fully open).",
  params: [
    // hull
    { id: "noseLen", label: "Nose length", group: "Hull", min: 5, max: 22, step: 0.1, def: 12, unit: "m" },
    { id: "noseW", label: "Nose tip width", group: "Hull", min: 0.4, max: 4, step: 0.05, def: 1.4, unit: "m" },
    { id: "noseDrop", label: "Nose tip height", group: "Hull", min: -2.5, max: 1.5, step: 0.05, def: -0.9, unit: "m" },
    { id: "frontW", label: "Width at the cockpit", group: "Hull", min: 4, max: 16, step: 0.1, def: 9.4, unit: "m" },
    { id: "frontH", label: "Height at the cockpit", group: "Hull", min: 1.5, max: 7, step: 0.05, def: 2.6, unit: "m" },
    { id: "wideZ", label: "Wide part starts (− forward)", group: "Hull", min: -12, max: 12, step: 0.1, def: -2, unit: "m" },
    { id: "rearW", label: "Back width", group: "Hull", min: 6, max: 20, step: 0.1, def: 12.4, unit: "m" },
    { id: "rearH", label: "Back height", group: "Hull", min: 2, max: 9, step: 0.05, def: 3.6, unit: "m" },
    { id: "topK", label: "Top narrower than bottom", group: "Hull", min: 0.5, max: 1, step: 0.01, def: 0.86 },
    { id: "cham", label: "Chamfer", group: "Hull", min: 0.08, max: 1.2, step: 0.01, def: 0.45, unit: "m" },
    { id: "vents", label: "Flank vents", group: "Hull", min: 0, max: 10, step: 1, def: 5 },
    // cockpit
    { id: "canZ", label: "Cockpit position (− forward)", group: "Cockpit", min: -18, max: 6, step: 0.1, def: -8, unit: "m" },
    { id: "canLen", label: "Canopy length", group: "Cockpit", min: 2, max: 12, step: 0.1, def: 6.5, unit: "m" },
    { id: "canW", label: "Canopy width", group: "Cockpit", min: 1, max: 5, step: 0.05, def: 3.1, unit: "m" },
    { id: "canH", label: "Canopy height", group: "Cockpit", min: 0.4, max: 3, step: 0.05, def: 0.95, unit: "m" },
    // the back
    { id: "thrR", label: "Iris size (main thruster)", group: "Back", min: 0.6, max: 3, step: 0.05, def: 1.7, unit: "m" },
    { id: "irisN", label: "Iris blades", group: "Back", min: 10, max: 18, step: 1, def: 12 },
    { id: "smallR", label: "Small thruster size", group: "Back", min: 0.15, max: 0.8, step: 0.01, def: 0.26, unit: "m" },
    { id: "smallCols", label: "Small thrusters across (each side)", group: "Back", min: 1, max: 8, step: 1, def: 5 },
    { id: "smallRows", label: "Small thrusters rows", group: "Back", min: 1, max: 4, step: 1, def: 3 },
    { id: "tailH", label: "Centre tail height (top and bottom)", group: "Back", min: 0, max: 4, step: 0.05, def: 1.0, unit: "m" },
    { id: "tailLen", label: "Centre structure length", group: "Back", min: 2, max: 16, step: 0.1, def: 8, unit: "m" },
    // wings
    { id: "wingStub", label: "Stub wing length (always there)", group: "Side wings", min: 0.6, max: 6, step: 0.05, def: 2.2, unit: "m" },
    { id: "wingSpan", label: "Flap length", group: "Side wings", min: 1, max: 9, step: 0.05, def: 3.6, unit: "m" },
    { id: "wingChord", label: "Wing root length", group: "Side wings", min: 3, max: 20, step: 0.1, def: 10, unit: "m" },
    { id: "wingTip", label: "Wing tip length (of the root)", group: "Side wings", min: 0.2, max: 1, step: 0.01, def: 0.55 },
    { id: "wingSweep", label: "Wing sweep", group: "Side wings", min: -3, max: 10, step: 0.05, def: 3.2, unit: "m" },
    { id: "wingZ", label: "Wing position (− forward)", group: "Side wings", min: -6, max: 18, step: 0.1, def: 13, unit: "m" },
    { id: "wingY", label: "Wing height on the flank", group: "Side wings", min: -2, max: 2, step: 0.05, def: 0, unit: "m" },
    { id: "wingT", label: "Flap thickness (the stub is two flaps thick)", group: "Side wings", min: 0.1, max: 1, step: 0.01, def: 0.26, unit: "m" },
    // look
    { id: "tone", label: "Hull paint lightness", group: "Paint", min: 0.1, max: 1, step: 0.01, def: 0.72 },
    { id: "hue", label: "Stripe colour (hue)", group: "Paint", min: 0, max: 360, step: 1, def: 14, unit: "°" },
  ],
  poses: [
    { id: "wings", label: "Wing flaps: out (battle) ↔ up and down (speed)", def: 0 },
    { id: "iris", label: "Main drive iris: closed ↔ open", def: 0 },
  ],
  /** The game's modes, as poses. */
  modes: [
    { id: "battle", label: "Battle", pose: { wings: 0, iris: 0 } },
    { id: "speed", label: "High speed", pose: { wings: 1, iris: 0.5 } },
    { id: "warp", label: "Warp", pose: { wings: 1, iris: 1 } },
  ],

  palette(p) {
    const hsl = (h, s, l) => ({ h: h / 360, s, l });
    return {
      paint: hsl(40, 0.13, 0.2 + 0.58 * p.tone),
      stripe: hsl(p.hue, 0.55, 0.36),
      metal: hsl(210, 0.06, 0.22),
      dark: hsl(0, 0, 0.03),
      glass: hsl(215, 0.3, 0.05),
      glow: hsl(200, 1, 0.75),
      hot: hsl(20, 0.8, 0.45),
    };
  },

  build(R, p) {
    const H = helpers(R);
    const { section, ngon, loft, along, sidePlate, topPlate, box, chamfer, cutAll } = H;
    const L2 = LEN / 2, topK = p.topK, cham = p.cham;

    // ── hull sections along z: [z, centre y, half-width (bottom), half-height] ──
    const zN = -L2, zT = L2 - 1.5;
    const zW = Math.min(Math.max(p.wideZ, p.canZ + p.canLen / 2 + 0.5), zT - 6); // the wide part starts behind the canopy
    const zC = Math.min(zN + p.noseLen, zW - 1);
    const fw = p.frontW / 2, fh = p.frontH / 2, rw = p.rearW / 2, rh = p.rearH / 2, nw = p.noseW / 2, nd = p.noseDrop;
    const Y = 0.2; // centre height of the back
    const secs = [
      [zN, nd, nw, 0.32],
      [zN + (zC - zN) * 0.4, nd * 0.6 + 0.05, nw + (fw * 0.85 - nw) * 0.5, 0.32 + (fh * 0.8 - 0.32) * 0.45],
      [zC, 0.1, fw * 0.85, fh * 0.8],
      [zW - (zW - zC) * 0.35, 0.15, fw, fh],
      [zW, Y, rw, rh],
      [zT, Y, rw, rh],
    ];
    const ring = ([z, y, w, h], grow = 0) => ({ z, pts: section(w * topK + grow, w + grow, h + grow, Math.min(cham, h * 0.6), y) });
    const at = (z) => {
      const i = Math.max(0, Math.min(secs.length - 2, secs.findIndex((s, k) => k < secs.length - 1 && z <= secs[k + 1][0])));
      const a = secs[i], c = secs[i + 1], t = Math.min(1, Math.max(0, (z - a[0]) / (c[0] - a[0] || 1)));
      return a.map((v, k) => v + (c[k] - v) * t);
    };
    const hullTop = (z) => { const s = at(z); return { y: s[1] + s[3], w: s[2] * topK }; };
    const deckY = Y + rh, keelY = Y - rh;
    const R0 = Math.min(p.thrR, (rh - 0.15) / 1.45); // iris radius: the open blades (out to 1.45·R0) stay inside the back
    const sideAt = (y) => rw - (rw - rw * topK) * ((y - keelY) / (2 * rh)); // half-width of the back at height y

    const HULL = ["noseLen", "noseW", "noseDrop", "frontW", "frontH", "wideZ", "rearW", "rearH", "topK", "cham", "canZ", "canLen"];
    const parts = [], sketches = [];

    // the hull, with everything cut into it: flank vents, the iris chamber, the small thrusters' bores
    const smallSpots = () => {
      const r = p.smallR, out = [];
      const x0 = R0 * 1.4 + r * 1.6, rows = Math.round(p.smallRows), cols = Math.round(p.smallCols);
      for (let j = 0; j < rows; j++) {
        const y = irisY + (j - (rows - 1) / 2) * r * 2.6;
        if (y - r < keelY + cham || y + r > deckY - cham) continue;
        const x1 = sideAt(y) - cham - r * 1.5;
        if (x1 < x0) continue;
        for (let i = 0; i < cols; i++) {
          const x = cols === 1 ? (x0 + x1) / 2 : x0 + ((x1 - x0) * i) / (cols - 1);
          if (cols > 1 && (x1 - x0) / (cols - 1) < r * 2.5) continue; // no room: fewer fit
          for (const sg of [-1, 1]) out.push([sg * x, y]);
        }
      }
      return out;
    };
    const irisY = Y;
    const hullPieces = () => {
      let body = loft(secs.map((s) => ring(s)));
      const cuts = [], pieces = [];
      // flank vents, ahead of the wings
      for (const sg of [-1, 1]) for (let i = 0; i < p.vents; i++) {
        const z = zW + 0.8 + i * 0.7;
        if (z > p.wingZ - p.wingChord / 2 - 0.5) break;
        const x = sideAt(Y + 0.4);
        cuts.push(box(0.8, rh * 0.75, 0.24, sg * x, Y + 0.4, z));
        pieces.push({ shape: box(0.2, rh * 0.75, 0.24, sg * (x - 0.4), Y + 0.4, z), finish: "dark" });
      }
      // iris: a lip hole in the back, a wider chamber behind it (the blades hide there), a deep glowing bore
      // (one solid: overlapping tools in one compound cut do not cut reliably)
      const irisCut = along(ngon(16, R0, 0, irisY), zT - 0.5, zT + 0.2)
        .fuse(along(ngon(16, Math.min(R0 * 1.5, rh - 0.1), 0, irisY), zT - 0.95, zT - 0.45))
        .fuse(along(ngon(16, R0 * 0.98, 0, irisY), zT - 2.4, zT - 0.9));
      pieces.push({ shape: along(ngon(16, R0, 0, irisY), zT - 2.4, zT - 2.3), finish: "glow" });
      // small thrusters: bores in the back
      for (const [x, y] of smallSpots()) {
        cuts.push(along(ngon(8, p.smallR, x, y), zT - 0.7, zT + 0.2));
        pieces.push({ shape: along(ngon(8, p.smallR, x, y), zT - 0.7, zT - 0.6), finish: "glow" });
      }
      body = cutAll(body.cut(irisCut), cuts);
      pieces.unshift({ shape: body, finish: "paint" });
      // paint: a band down each flank, twin stripes over the nose
      const band = (z0, z1, cutter) => {
        const mid = secs.filter((s) => s[0] > z0 + 0.01 && s[0] < z1 - 0.01);
        return loft([at(z0), ...mid, at(z1)].map((s) => ring(s, 0.05))).intersect(cutter);
      };
      const b0 = zC + 0.5, b1 = Math.max(b0 + 1, p.wingZ - p.wingChord / 2 - 0.3);
      pieces.push({ shape: band(b0, b1, box(LEN, rh * 0.3, b1 - b0 + 1, 0, Y + rh * 0.3, (b0 + b1) / 2)), finish: "stripe" });
      pieces.push({ shape: band(zN, zC, R.makeCompound([-1, 1].map((sx) => box(0.55, 10, p.noseLen + 2, sx * 0.55, 5, zN + p.noseLen / 2)))), finish: "stripe" });
      // splitter under the nose
      const sy = secs[0][1] - secs[0][3] - 0.18;
      pieces.push({ shape: chamfer(topPlate([[-nw * 1.5, zN - 0.8], [nw * 1.5, zN - 0.8], [fw * 0.9, zC + 1], [-fw * 0.9, zC + 1]], 0.28, sy), 0.06), finish: "metal" });
      // spine from the canopy back to the centre structure
      const zs0 = p.canZ + p.canLen * 0.4, zs1 = zT - p.tailLen + 0.5;
      if (zs1 - zs0 > 1) {
        const sp = [];
        for (let i = 0; i <= 4; i++) { const z = zs0 + (zs1 - zs0) * (i / 4); sp.push({ z, pts: section(0.55, 0.8, 0.42, 0.18, hullTop(z).y + 0.22) }); }
        pieces.push({ shape: loft(sp), finish: "paint" });
      }
      // RCS blocks at the nose corners
      for (const sg of [-1, 1]) pieces.push({ shape: box(0.5, 0.35, 0.9, sg * secs[1][2] * 0.92, secs[1][1] + secs[1][3] * 0.3, secs[1][0]), finish: "metal" });
      return pieces;
    };
    parts.push({
      id: "hull", label: "Hull", make: hullPieces,
      uses: [...HULL, "vents", "thrR", "smallR", "smallCols", "smallRows", "wingZ", "wingChord", "tailLen"],
      params: ["noseLen", "noseW", "noseDrop", "frontW", "frontH", "wideZ", "rearW", "rearH", "topK", "cham", "vents"],
      drag: { x: { id: "rearW", k: 2, side: true }, y: { id: "rearH", k: 2, side: true }, z: { id: "noseLen", k: -1 } },
    });

    // ── the back: rims round the small thrusters, the iris housing ──
    parts.push({
      id: "nozzles", label: "Small thrusters", finish: "metal",
      uses: [...HULL, "thrR", "smallR", "smallCols", "smallRows"], params: ["smallR", "smallCols", "smallRows"],
      make: () => smallSpots().map(([x, y]) => chamfer(along(ngon(8, p.smallR * 1.32, x, y), zT - 0.05, zT + 0.4).cut(along(ngon(8, p.smallR, x, y), zT - 0.2, zT + 0.5)), 0.04)),
    });
    parts.push({
      id: "iris.rim", label: "Iris housing", finish: "metal", uses: [...HULL, "thrR"], params: ["thrR", "irisN"],
      make: () => [chamfer(along(ngon(16, R0 * 1.28, 0, irisY), zT - 0.05, zT + 0.55).cut(along(ngon(16, R0, 0, irisY), zT - 0.2, zT + 0.7)), 0.05),
        ...[0, 1, 2, 3].map((k) => box(0.3, 0.3, 0.7, Math.cos(k * Math.PI / 2 + Math.PI / 4) * R0 * 1.33, irisY + Math.sin(k * Math.PI / 2 + Math.PI / 4) * R0 * 1.33, zT + 0.25))],
    });
    // iris blades: closed they cover the hole; each turns about a pin near the rim and tucks into the chamber
    const N = Math.round(p.irisN), Rp = R0, open = 75 * DEG;
    for (let k = 0; k < N; k++) {
      const a0 = (k / N) * 2 * Math.PI, a1 = ((k + 1.05) / N) * 2 * Math.PI;
      const pin = [Math.cos(a1) * Rp, irisY + Math.sin(a1) * Rp];
      const zb = zT - 0.8 + k * 0.01; // shingled, so they do not fight
      parts.push({
        id: `iris.${k}`, label: "Iris blade", finish: "metal", uses: [...HULL, "thrR", "irisN"], params: ["thrR", "irisN"],
        make: () => [H.poly([[Math.cos(a0) * 0.12, irisY + Math.sin(a0) * 0.12], [Math.cos(a0) * Rp, irisY + Math.sin(a0) * Rp], [Math.cos((a0 + a1) / 2) * Rp * 1.04, irisY + Math.sin((a0 + a1) / 2) * Rp * 1.04], pin]).sketchOnPlane("XY", zb).extrude(0.08)],
        motions: [turn("iris", [0, 0, 1], [pin[0], pin[1], zb], 0, open)],
      });
    }

    // ── the centre structure, on the top and (mirrored) on the bottom ──
    for (const up of [1, -1]) {
      const yb = up > 0 ? deckY : keelY; // where it sits
      parts.push({
        id: up > 0 ? "centre.top" : "centre.bottom", label: up > 0 ? "Centre structure (top)" : "Centre structure (bottom)",
        uses: [...HULL, "tailH", "tailLen"], params: ["tailH", "tailLen"],
        drag: { y: { id: "tailH", k: up }, z: { id: "tailLen", k: -1 } },
        make: () => {
          const z0 = zT - p.tailLen, hh = 0.32;
          const block = loft([
            { z: z0, pts: section(0.45, 0.6, hh * 0.6, 0.12, yb + up * hh * 0.5) },
            { z: z0 + p.tailLen * 0.35, pts: section(0.8, 1.05, hh, 0.15, yb + up * hh * 0.85) },
            { z: zT + 0.3, pts: section(0.8, 1.05, hh, 0.15, yb + up * hh * 0.85) },
          ]);
          const out = [{ shape: block, finish: "metal" }];
          if (p.tailH > 0.05) {
            const b = yb + up * hh * 1.6, t = p.tailH;
            const fin = sidePlate([[zT - p.tailLen * 0.55, b], [zT + 0.4, b], [zT + 0.9, b + up * t], [zT - p.tailLen * 0.2, b + up * t]], 0.35);
            out.push({ shape: chamfer(fin, 0.06), finish: "paint" });
            out.push({ shape: sidePlate([[zT - p.tailLen * 0.27, b + up * t * 0.78], [zT + 0.75, b + up * t * 0.78], [zT + 0.85, b + up * t * 0.92], [zT - p.tailLen * 0.22, b + up * t * 0.92]], 0.4), finish: "stripe" });
          }
          return out;
        },
      });
    }
    sketches.push({
      id: "tail", label: "Centre tail", view: "side", at: -rw - 2, closed: true,
      pts: [[zT - p.tailLen * 0.55, deckY + 0.512], [zT + 0.4, deckY + 0.512], [zT + 0.9, deckY + 0.512 + p.tailH], [zT - p.tailLen * 0.2, deckY + 0.512 + p.tailH]],
      handles: [{ i: 2, v: { id: "tailH", k: 1 } }, { i: 0, u: { id: "tailLen", k: -1 / 0.55 } }],
    });

    // ── side wings: a stub that is always there, and two flaps hinged on its tip ──
    // battle: the flaps lie flat, stacked, and make the wing longer;
    // speed: the upper flap folds up, the lower flap folds down, the same height each way.
    const wy = Y + p.wingY, wx = sideAt(wy) - 0.12; // root on the flank
    const t = p.wingT, S = p.wingStub + p.wingSpan, c0 = p.wingZ - p.wingChord / 2;
    const le = (d) => c0 + (p.wingSweep * d) / S; // leading edge, d out from the root
    const chord = (d) => p.wingChord * (1 + (p.wingTip - 1) * (d / S)); // chord
    const xh = wx + p.wingStub; // the hinge line
    const WING = [...HULL, "wingStub", "wingSpan", "wingChord", "wingTip", "wingSweep", "wingZ", "wingY", "wingT"];
    const WP = ["wingStub", "wingSpan", "wingChord", "wingTip", "wingSweep", "wingZ", "wingY", "wingT"];
    for (const sg of [-1, 1]) {
      const W = sg < 0 ? "L" : "R", side = sg < 0 ? "left" : "right";
      const wp = (d, k) => [sg * (wx + d), le(d) + chord(d) * k]; // a point d out, k of the chord back
      const stub = [wp(0, 0), wp(p.wingStub, 0), wp(p.wingStub, 1), wp(0, 1)];
      parts.push({
        id: `wing.${W}`, label: `Stub wing (${side})`, uses: WING, params: WP,
        drag: { x: { id: "wingStub", k: sg }, z: { id: "wingZ", k: 1 }, y: { id: "wingY", k: 1 } },
        make: () => {
          const z0 = le(p.wingStub) + 0.25, z1 = le(p.wingStub) + chord(p.wingStub) - 0.25;
          return [
            { shape: chamfer(topPlate(stub, 2 * t, wy), Math.min(0.08, t * 0.3)), finish: "paint" },
            // the hinge: a knuckle along the stub's tip
            { shape: along(ngon(10, t * 1.15, sg * xh, wy), z0, z1), finish: "metal" },
            { shape: topPlate([wp(p.wingStub * 0.25, 0.62), wp(p.wingStub * 0.85, 0.62), wp(p.wingStub * 0.85, 0.74), wp(p.wingStub * 0.25, 0.74)], 2 * t + 0.04, wy), finish: "dark" },
          ];
        },
      });
      const d0 = p.wingStub + t * 1.15; // the flaps start just past the knuckle
      const flap = [wp(d0, 0.04), wp(S, 0), wp(S, 1), wp(d0, 0.96)];
      const stripe = [wp(S - p.wingSpan * 0.32, 0), wp(S - p.wingSpan * 0.2, 0), wp(S - p.wingSpan * 0.2, 1), wp(S - p.wingSpan * 0.32, 1)];
      for (const up of [1, -1]) {
        const yc = wy + (up * t) / 2;
        parts.push({
          id: `flap.${W}.${up > 0 ? "upper" : "lower"}`, label: `Wing flap, ${up > 0 ? "upper" : "lower"} (${side})`, uses: WING, params: WP,
          drag: { x: { id: "wingSpan", k: sg }, z: { id: "wingZ", k: 1 } },
          make: () => [
            { shape: chamfer(topPlate(flap, t, yc), Math.min(0.06, t * 0.25)), finish: "paint" },
            { shape: topPlate(stripe, t + 0.04, yc), finish: "stripe" },
          ],
          motions: [turn("wings", [0, 0, 1], [sg * xh, wy, 0], 0, (up * sg * Math.PI) / 2)],
        });
      }
      if (sg > 0) sketches.push({
        id: "wing", label: "Wing outline (right): stub and flap", view: "top", at: deckY + 1, closed: true,
        pts: [wp(0, 0), wp(p.wingStub, 0), wp(S, 0), wp(S, 1), wp(p.wingStub, 1), wp(0, 1)],
        handles: [{ i: 1, u: { id: "wingStub", k: 1 } }, { i: 2, u: { id: "wingSpan", k: 1 }, v: { id: "wingSweep", k: 1 } }, { i: 5, v: { id: "wingChord", k: 1 } }],
      });
    }

    // ── canopy ──
    const cz = p.canZ, cl = p.canLen, cw = p.canW / 2, ch = p.canH;
    const canAt = (t, wk, hk, grow = 0) => {
      const z = cz - cl / 2 + cl * t, top = hullTop(z), hh = (ch * hk) / 2;
      return { z, pts: section(cw * wk * 0.62 + grow, cw * wk + grow, hh + 0.15 + grow, Math.min(0.3, hh), top.y - 0.15 + hh) };
    };
    const K = [[0, 0.35, 0.15], [0.22, 0.85, 0.75], [0.55, 1, 1], [1, 0.72, 0.62]];
    parts.push({
      id: "canopy", label: "Canopy", uses: [...HULL, "canW", "canH"], params: ["canZ", "canLen", "canW", "canH"],
      drag: { z: { id: "canZ", k: 1 }, y: { id: "canH", k: 1 }, x: { id: "canW", k: 2, side: true } },
      make: () => [{ shape: loft(K.map(([t, w, h]) => canAt(t, w, h))), finish: "glass" },
        ...[1, 2].map((i) => { const r = canAt(...K[i], 0.06); return { shape: along(r.pts, r.z - 0.12, r.z + 0.12), finish: "metal" }; })],
    });

    // ── sketches of the hull ──
    sketches.push({
      id: "hull.plan", label: "Hull plan (half)", view: "top", at: deckY + 1, closed: false,
      pts: secs.map(([z, , w]) => [w, z]),
      handles: [{ i: 0, u: { id: "noseW", k: 2 } }, { i: 3, u: { id: "frontW", k: 2 } }, { i: 4, u: { id: "rearW", k: 2 }, v: { id: "wideZ", k: 1 } }],
    });
    sketches.push({
      id: "hull.profile", label: "Hull profile (top line)", view: "side", at: -rw - 1, closed: false,
      pts: secs.map(([z, y, , h]) => [z, y + h]),
      handles: [{ i: 0, v: { id: "noseDrop", k: 1 } }, { i: 3, v: { id: "frontH", k: 2 } }, { i: 5, v: { id: "rearH", k: 2 } }],
    });
    return { parts, sketches };
  },
};
