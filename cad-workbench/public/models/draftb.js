// draftb.js — the Starfighter ship, Draft B (owner's direction, 2026-12-20).
//
// We see the ship's back most of the time, so the back carries the detail:
//   - a thick, wide rear block, straight from the tail to just behind the cockpit,
//     then the hull narrows to the nose;
//   - many small thrusters on the rear face, left and right (always lit in play);
//   - the main thruster in the middle is an iris: closed in battle, half open at
//     high speed, fully open in warp;
//   - two boosters on the rear deck, and between them a centre structure ending
//     in a short tail, on the top and (mirrored) on the bottom;
//   - no engine pods: on each side a wing made of two halves. In battle it is one
//     wing; at high speed and in warp the upper half flips up and the lower half
//     flips down, the same height each way.
// Guns sit on the hull's shoulders for now (next topic with the owner).
// Form language from an F-Zero machine's back, our own design. Metres; nose to −z.

import { helpers, turn } from "./lib.js";

const DEG = Math.PI / 180;
const LEN = 46;

export const model = {
  name: "Starfighter: Draft B",
  units: "m",
  note: "46 m long. Mode buttons: battle (wings out, iris closed), high speed (wings split, iris half open), warp (iris fully open).",
  params: [
    // hull
    { id: "noseLen", label: "Nose length", group: "Hull", min: 5, max: 22, step: 0.1, def: 12, unit: "m" },
    { id: "noseW", label: "Nose tip width", group: "Hull", min: 0.4, max: 4, step: 0.05, def: 1.4, unit: "m" },
    { id: "noseDrop", label: "Nose tip height", group: "Hull", min: -2.5, max: 1.5, step: 0.05, def: -0.9, unit: "m" },
    { id: "frontW", label: "Width at the cockpit", group: "Hull", min: 4, max: 16, step: 0.1, def: 9.4, unit: "m" },
    { id: "frontH", label: "Height at the cockpit", group: "Hull", min: 1.5, max: 7, step: 0.05, def: 3.2, unit: "m" },
    { id: "wideZ", label: "Wide part starts (− forward)", group: "Hull", min: -12, max: 12, step: 0.1, def: -2, unit: "m" },
    { id: "rearW", label: "Back width", group: "Hull", min: 6, max: 20, step: 0.1, def: 12.4, unit: "m" },
    { id: "rearH", label: "Back height", group: "Hull", min: 2.5, max: 9, step: 0.05, def: 4.8, unit: "m" },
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
    { id: "irisN", label: "Iris blades", group: "Back", min: 5, max: 16, step: 1, def: 9 },
    { id: "smallR", label: "Small thruster size", group: "Back", min: 0.15, max: 0.8, step: 0.01, def: 0.36, unit: "m" },
    { id: "smallCols", label: "Small thrusters across (each side)", group: "Back", min: 1, max: 6, step: 1, def: 3 },
    { id: "smallRows", label: "Small thrusters rows", group: "Back", min: 1, max: 4, step: 1, def: 2 },
    { id: "topX", label: "Deck boosters out from centre", group: "Back", min: 1.5, max: 8, step: 0.05, def: 3.5, unit: "m" },
    { id: "topLen", label: "Deck booster length", group: "Back", min: 3, max: 18, step: 0.1, def: 9, unit: "m" },
    { id: "topW", label: "Deck booster width", group: "Back", min: 0.8, max: 4, step: 0.05, def: 2.3, unit: "m" },
    { id: "topH", label: "Deck booster height", group: "Back", min: 0.6, max: 3, step: 0.05, def: 1.4, unit: "m" },
    { id: "tailH", label: "Centre tail height (top and bottom)", group: "Back", min: 0, max: 5, step: 0.05, def: 1.6, unit: "m" },
    { id: "tailLen", label: "Centre structure length", group: "Back", min: 2, max: 16, step: 0.1, def: 8, unit: "m" },
    // wings
    { id: "wingSpan", label: "Wing span (each side)", group: "Side wings", min: 2, max: 12, step: 0.05, def: 6.2, unit: "m" },
    { id: "wingChord", label: "Wing root length", group: "Side wings", min: 3, max: 20, step: 0.1, def: 10, unit: "m" },
    { id: "wingTip", label: "Wing tip length (of the root)", group: "Side wings", min: 0.2, max: 1, step: 0.01, def: 0.55 },
    { id: "wingSweep", label: "Wing sweep", group: "Side wings", min: -3, max: 10, step: 0.05, def: 3.2, unit: "m" },
    { id: "wingZ", label: "Wing position (− forward)", group: "Side wings", min: -6, max: 18, step: 0.1, def: 13, unit: "m" },
    { id: "wingY", label: "Wing height on the flank", group: "Side wings", min: -2, max: 2, step: 0.05, def: 0, unit: "m" },
    { id: "wingT", label: "Wing half thickness", group: "Side wings", min: 0.1, max: 1, step: 0.01, def: 0.3, unit: "m" },
    // guns
    { id: "gunLen", label: "Barrel length", group: "Guns (for now)", min: 3, max: 24, step: 0.1, def: 13, unit: "m" },
    { id: "gunBore", label: "Barrel size", group: "Guns (for now)", min: 0.15, max: 1.2, step: 0.01, def: 0.42, unit: "m" },
    { id: "gunBox", label: "Housing size", group: "Guns (for now)", min: 0.6, max: 3.5, step: 0.05, def: 1.6, unit: "m" },
    { id: "gunZ", label: "Mount fore / aft", group: "Guns (for now)", min: -10, max: 12, step: 0.1, def: 0, unit: "m" },
    { id: "gunX", label: "Mount out from centre", group: "Guns (for now)", min: 1, max: 9, step: 0.05, def: 4.4, unit: "m" },
    { id: "gunFins", label: "Heat-sink fins", group: "Guns (for now)", min: 0, max: 14, step: 1, def: 6 },
    { id: "gunAmmo", label: "Ammo box size", group: "Guns (for now)", min: 0, max: 3.5, step: 0.05, def: 1.6, unit: "m" },
    // look
    { id: "tone", label: "Hull paint lightness", group: "Paint", min: 0.1, max: 1, step: 0.01, def: 0.72 },
    { id: "hue", label: "Stripe colour (hue)", group: "Paint", min: 0, max: 360, step: 1, def: 14, unit: "°" },
  ],
  poses: [
    { id: "wings", label: "Side wings: wing ↔ split", def: 0 },
    { id: "iris", label: "Main thruster iris: closed ↔ open", def: 0 },
    { id: "guns", label: "Guns: stowed ↔ deployed", def: 1 },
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
    const R0 = Math.min(p.thrR, rh * 0.78); // iris radius: fits the back
    const sideAt = (y) => rw - (rw - rw * topK) * ((y - keelY) / (2 * rh)); // half-width of the back at height y

    const HULL = ["noseLen", "noseW", "noseDrop", "frontW", "frontH", "wideZ", "rearW", "rearH", "topK", "cham", "canZ", "canLen"];
    const parts = [], sketches = [];

    // the hull, with everything cut into it: flank vents, the iris chamber, the small thrusters' bores
    const smallSpots = () => {
      const r = p.smallR, out = [];
      const x0 = R0 * 1.45 + r * 1.3, rows = Math.round(p.smallRows), cols = Math.round(p.smallCols);
      for (let j = 0; j < rows; j++) {
        const y = keelY + rh * 0.42 + j * r * 2.7;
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
    const irisY = Y - rh * 0.08;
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
        .fuse(along(ngon(16, R0 * 1.85, 0, irisY), zT - 0.95, zT - 0.45))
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
    const N = Math.round(p.irisN), Rp = R0 * 1.12, open = 80 * DEG;
    for (let k = 0; k < N; k++) {
      const a0 = (k / N) * 2 * Math.PI, a1 = ((k + 1.25) / N) * 2 * Math.PI;
      const pin = [Math.cos(a1) * Rp, irisY + Math.sin(a1) * Rp];
      const zb = zT - 0.78 + k * 0.012; // shingled, so they do not fight
      parts.push({
        id: `iris.${k}`, label: "Iris blade", finish: "metal", uses: [...HULL, "thrR", "irisN"], params: ["thrR", "irisN"],
        make: () => [H.poly([[Math.cos(a0) * 0.12, irisY + Math.sin(a0) * 0.12], [Math.cos(a0) * Rp, irisY + Math.sin(a0) * Rp], [Math.cos((a0 + a1) / 2) * Rp * 1.04, irisY + Math.sin((a0 + a1) / 2) * Rp * 1.04], pin]).sketchOnPlane("XY", zb).extrude(0.08)],
        motions: [turn("iris", [0, 0, 1], [pin[0], pin[1], zb], 0, open)],
      });
    }

    // ── deck boosters and the centre structure (top, and mirrored below) ──
    const tz0 = zT - p.topLen, tw = p.topW / 2, th = p.topH / 2;
    for (const sg of [-1, 1]) {
      const S = sg < 0 ? "L" : "R";
      parts.push({
        id: `booster.${S}`, label: `Deck booster (${sg < 0 ? "left" : "right"})`, uses: [...HULL, "topX", "topLen", "topW", "topH"],
        params: ["topX", "topLen", "topW", "topH"],
        drag: { x: { id: "topX", k: sg }, z: { id: "topLen", k: -1 } },
        make: () => {
          const x = sg * p.topX, y = deckY + th - 0.15;
          const sec = (k) => section(tw * 0.8 * k, tw * k, th * k, Math.min(0.25, th * 0.4), y, x);
          let b = loft([{ z: tz0, pts: sec(0.55) }, { z: tz0 + p.topLen * 0.3, pts: sec(1) }, { z: zT + 0.5, pts: sec(1) }]);
          b = b.cut(along(sec(0.72), zT - 0.9, zT + 0.7));
          return [{ shape: b, finish: "paint" }, { shape: along(sec(0.72), zT - 0.9, zT - 0.8), finish: "glow" },
            { shape: chamfer(along(sec(1.06).map(([u, v]) => [u, v]), zT + 0.2, zT + 0.55).cut(along(sec(0.74), zT, zT + 0.8)), 0.04), finish: "metal" }];
        },
      });
    }
    for (const up of [1, -1]) {
      const yb = up > 0 ? deckY : keelY; // where it sits
      parts.push({
        id: up > 0 ? "centre.top" : "centre.bottom", label: up > 0 ? "Centre structure (top)" : "Centre structure (bottom)",
        uses: [...HULL, "tailH", "tailLen"], params: ["tailH", "tailLen"],
        drag: { y: { id: "tailH", k: up }, z: { id: "tailLen", k: -1 } },
        make: () => {
          const z0 = zT - p.tailLen, hh = 0.45;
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
      pts: [[zT - p.tailLen * 0.55, deckY + 0.72], [zT + 0.4, deckY + 0.72], [zT + 0.9, deckY + 0.72 + p.tailH], [zT - p.tailLen * 0.2, deckY + 0.72 + p.tailH]],
      handles: [{ i: 2, v: { id: "tailH", k: 1 } }, { i: 0, u: { id: "tailLen", k: -1 / 0.55 } }],
    });

    // ── side wings: two halves; split, the upper flips up and the lower down ──
    const wy = Y + p.wingY, wx = sideAt(wy) - 0.12; // root on the flank
    const span = p.wingSpan, c0 = p.wingZ - p.wingChord / 2, tipC = p.wingChord * p.wingTip;
    const WING = [...HULL, "wingSpan", "wingChord", "wingTip", "wingSweep", "wingZ", "wingY", "wingT"];
    for (const sg of [-1, 1]) {
      const S = sg < 0 ? "L" : "R", side = sg < 0 ? "left" : "right";
      const outline = [[sg * wx, c0], [sg * (wx + span), c0 + p.wingSweep], [sg * (wx + span), c0 + p.wingSweep + tipC], [sg * wx, c0 + p.wingChord]];
      const lerpP = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      const stripe = [lerpP(outline[0], outline[1], 0.74), lerpP(outline[0], outline[1], 0.86), lerpP(outline[3], outline[2], 0.86), lerpP(outline[3], outline[2], 0.74)];
      for (const up of [1, -1]) {
        const yc = wy + (up * p.wingT) / 2;
        parts.push({
          id: `wing.${S}.${up > 0 ? "upper" : "lower"}`, label: `Wing, ${up > 0 ? "upper" : "lower"} half (${side})`, uses: WING,
          params: ["wingSpan", "wingChord", "wingTip", "wingSweep", "wingZ", "wingY", "wingT"],
          drag: { x: { id: "wingSpan", k: sg }, z: { id: "wingZ", k: 1 }, y: { id: "wingY", k: 1 } },
          make: () => [
            { shape: chamfer(topPlate(outline, p.wingT, yc), Math.min(0.08, p.wingT * 0.25)), finish: "paint" },
            { shape: topPlate(stripe, p.wingT + 0.04, yc), finish: "stripe" },
          ],
          motions: [turn("wings", [0, 0, 1], [sg * wx, wy, 0], 0, (up * sg * Math.PI) / 2)],
        });
      }
      if (sg > 0) sketches.push({
        id: "wing", label: "Wing outline (right)", view: "top", at: deckY + 1, closed: true, pts: outline,
        handles: [{ i: 1, u: { id: "wingSpan", k: 1 }, v: { id: "wingSweep", k: 1 } }, { i: 3, v: { id: "wingChord", k: 1 } }],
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

    // ── heavy guns on the shoulders (for now) ──
    const len = p.gunLen, bore = p.gunBore, hb = p.gunBox, nF = Math.round(p.gunFins), ammo = p.gunAmmo;
    const cy = hb * 0.5 + 0.35, rz0 = 1.6, rz1 = -hb * 3.2, gz = p.gunZ;
    const GUN = [...HULL, "gunBox", "gunZ", "gunX"];
    for (const sg of [-1, 1]) {
      const S = sg < 0 ? "L" : "R", side = sg < 0 ? "left" : "right";
      const gx = sg * p.gunX, deck = hullTop(gz + rz0 - 0.8).y, hingeY = deck + 0.42;
      const g = (s) => s.translate(gx, hingeY, gz);
      parts.push({
        id: `gun.mount.${S}`, label: `Gun mount (${side})`, finish: "metal", uses: GUN, params: ["gunZ", "gunX"],
        drag: { z: { id: "gunZ", k: 1 }, x: { id: "gunX", k: sg } },
        make: () => [loft([{ z: 0, pts: ngon(8, hb * 0.75) }, { z: 0.5, pts: ngon(8, hb * 0.62) }]).rotate(-90, [0, 0, 0], [1, 0, 0]).translate(gx, deck - 0.05, gz + rz0 - 0.8),
          ...[-1, 1].map((s) => box(0.22, hb * 0.6, 1.1, gx + s * hb * 0.62, deck + 0.45 + hb * 0.2, gz + rz0 - 0.2))],
      });
      parts.push({
        id: `gun.${S}`, label: `Heavy gun (${side})`, uses: [...GUN, "gunAmmo"], params: ["gunBox", "gunZ", "gunX", "gunAmmo"],
        drag: { z: { id: "gunZ", k: 1 }, x: { id: "gunX", k: sg } },
        motions: [turn("guns", [1, 0, 0], [gx, hingeY, gz + rz0], Math.PI * 0.985, 0)],
        make: () => {
          const rec = loft([
            { z: rz1, pts: section(hb * 0.38, hb * 0.46, hb * 0.5, hb * 0.14, cy) },
            { z: rz1 + 0.5, pts: section(hb * 0.48, hb * 0.55, hb * 0.6, hb * 0.14, cy + 0.08) },
            { z: rz0 - 0.6, pts: section(hb * 0.48, hb * 0.55, hb * 0.6, hb * 0.14, cy + 0.08) },
            { z: rz0, pts: section(hb * 0.42, hb * 0.5, hb * 0.5, hb * 0.14, cy) },
          ]);
          const bp = [{ shape: g(rec), finish: "metal" }, { shape: g(box(hb * 0.3, hb * 0.18, (rz0 - rz1) * 0.7, 0, cy + hb * 0.68 + 0.05, (rz0 + rz1) / 2)), finish: "metal" }];
          if (ammo > 0.05) {
            const ax = sg * (hb * 0.55 + ammo * 0.3);
            bp.push({ shape: g(chamfer(box(ammo * 0.6, ammo * 0.75, ammo * 1.3, ax, cy - hb * 0.1, (rz0 + rz1) / 2 + 0.4), ammo * 0.06)), finish: "stripe" });
            bp.push({ shape: g(box(Math.max(0.05, Math.abs(ax) - hb * 0.4), ammo * 0.22, ammo * 0.4, (ax + sg * hb * 0.4) / 2, cy + ammo * 0.1, (rz0 + rz1) / 2 + 0.4)), finish: "metal" });
          }
          return bp;
        },
      });
      const z0 = rz1, z1 = rz1 - len, zsh = z0 - len * 0.45;
      parts.push({
        id: `gun.barrel.${S}`, label: `Gun barrel (${side})`, parent: `gun.${S}`,
        uses: [...GUN, "gunLen", "gunBore", "gunFins"], params: ["gunLen", "gunBore", "gunFins"],
        drag: { z: { id: "gunLen", k: -1 } },
        make: () => {
          const bar = [];
          bar.push({ shape: g(along(ngon(8, bore, 0, cy), z1, z0).cut(along(ngon(8, bore * 0.6, 0, cy), z1 - 0.1, z1 + 1.2))), finish: "metal" });
          bar.push({ shape: g(loft([{ z: zsh, pts: section(bore * 1.45, bore * 1.45, bore * 1.35, bore * 0.4, cy) }, { z: z0, pts: section(bore * 1.55, bore * 1.55, bore * 1.45, bore * 0.4, cy) }])), finish: "metal" });
          for (let i = 0; i < nF; i++) {
            const z = z0 - 0.5 - (i + 0.5) * ((len * 0.45 - 0.6) / Math.max(1, nF));
            bar.push({ shape: g(box(bore * 4.4, bore * 4.0, 0.09, 0, cy, z)), finish: "metal" });
          }
          const muzzle = (d, zc) => box(bore * 3.4, bore * 2.4, d, 0, cy, zc).cut(along(ngon(8, bore * 0.6, 0, cy), zc - d, zc + d));
          bar.push({ shape: g(muzzle(0.7, z1 - 0.35)), finish: "metal" });
          bar.push({ shape: g(muzzle(0.5, z1 - 1.15)), finish: "metal" });
          bar.push({ shape: g(along(ngon(8, bore * 0.6, 0, cy), z1 + 0.9, z1 + 1.0)), finish: "hot" });
          for (const s of [-1, 1]) bar.push({ shape: g(along(ngon(6, bore * 0.3, s * bore * 0.95, cy - bore * 1.55), z0 - len * 0.32, z0)), finish: "metal" });
          return bar;
        },
      });
    }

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
