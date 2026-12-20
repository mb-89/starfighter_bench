// draftc.js — the Starfighter ship, Draft C: from the owner's pencil sketch (2026-12-20).
//
// The sketch (front view, rear view, wing detail, plan):
//   - a wide, flat body whose cross-section is a long octagon (angled corners,
//     short side edges); shorter than Draft B;
//   - a blunt centre nose ahead of the side blocks; the cockpit is part of the
//     shape: its window sits in the rising front of the centre body, a small fin on top;
//   - the centre body runs back as a ridge (wide at the cockpit, narrow at the tail):
//     a bump on top of the rear rim, and a keel tab below;
//   - round intakes in the front faces of the side blocks;
//   - the whole back is set in, with a rim around it. In it, calm and symmetrical:
//     one oval main drive, and three small thrusters in a triangle on each side;
//   - on each side point a box-like stub wing; flaps hinge on its tip. Battle: flaps
//     out flat, a longer wing. Speed and warp: the upper flap up, the lower flap down.
// The main drive closes with petals hinged on its edge: closed in battle, half folded
// in at high speed, folded right in (fully open) in warp.
// No guns yet. Metres; x right, y up, nose to −z.

import { helpers, turn } from "./lib.js";

export const model = {
  name: "Starfighter: Draft C (owner's sketch)",
  units: "m",
  note: "From your sketch: wide flat octagon body, blunt nose with the cockpit worked in, set-in back with a rim, one oval drive, 3 + 3 small thrusters. Mode buttons: battle, high speed, warp.",
  params: [
    // body
    { id: "len", label: "Length", group: "Body", min: 18, max: 50, step: 0.1, def: 30, unit: "m" },
    { id: "bodyW", label: "Width", group: "Body", min: 8, max: 24, step: 0.1, def: 15, unit: "m" },
    { id: "bodyH", label: "Height", group: "Body", min: 2, max: 7, step: 0.05, def: 3.8, unit: "m" },
    { id: "sideS", label: "Side edge height", group: "Body", min: 0.1, max: 5, step: 0.05, def: 1.2, unit: "m" },
    { id: "endC", label: "Corner slope (how far in the corners run)", group: "Body", min: 0.2, max: 6, step: 0.05, def: 1.8, unit: "m" },
    { id: "frontSlope", label: "Side block front slope", group: "Body", min: 0, max: 5, step: 0.05, def: 1.6, unit: "m" },
    // nose and cockpit
    { id: "noseOut", label: "Nose ahead of the side blocks", group: "Nose and cockpit", min: 0, max: 18, step: 0.1, def: 7, unit: "m" },
    { id: "noseW", label: "Nose tip width", group: "Nose and cockpit", min: 0.6, max: 7, step: 0.05, def: 2.8, unit: "m" },
    { id: "noseH", label: "Nose tip height", group: "Nose and cockpit", min: 0.3, max: 3, step: 0.05, def: 1.0, unit: "m" },
    { id: "noseY", label: "Nose tip up / down", group: "Nose and cockpit", min: -1.5, max: 1, step: 0.05, def: -0.4, unit: "m" },
    { id: "fusW", label: "Centre body width at the cockpit", group: "Nose and cockpit", min: 2.5, max: 12, step: 0.05, def: 7, unit: "m" },
    { id: "humpH", label: "Centre ridge above the body", group: "Nose and cockpit", min: 0, max: 1.6, step: 0.05, def: 0.45, unit: "m" },
    { id: "spineW", label: "Centre ridge width at the back", group: "Nose and cockpit", min: 0.6, max: 8, step: 0.05, def: 2.6, unit: "m" },
    { id: "keelH", label: "Keel below the body", group: "Nose and cockpit", min: 0, max: 1.2, step: 0.05, def: 0.35, unit: "m" },
    { id: "canZ", label: "Cockpit: top of the window (back from the nose tip)", group: "Nose and cockpit", min: 1, max: 18, step: 0.1, def: 5.5, unit: "m" },
    { id: "canLen", label: "Window length", group: "Nose and cockpit", min: 1, max: 8, step: 0.05, def: 4, unit: "m" },
    { id: "canW", label: "Window width", group: "Nose and cockpit", min: 0.8, max: 8, step: 0.05, def: 3.8, unit: "m" },
    { id: "intakeR", label: "Front intakes size", group: "Nose and cockpit", min: 0, max: 1.6, step: 0.01, def: 0.75, unit: "m" },
    { id: "intakeX", label: "Front intakes out from the centre", group: "Nose and cockpit", min: 3, max: 11, step: 0.05, def: 5.4, unit: "m" },
    // the back
    { id: "rim", label: "Rim width", group: "Back", min: 0.1, max: 1.5, step: 0.01, def: 0.4, unit: "m" },
    { id: "recess", label: "How deep the back is set in", group: "Back", min: 0.1, max: 2.5, step: 0.05, def: 0.7, unit: "m" },
    { id: "driveW", label: "Main drive width", group: "Back", min: 1, max: 9, step: 0.05, def: 4.6, unit: "m" },
    { id: "driveH", label: "Main drive height", group: "Back", min: 0.8, max: 5, step: 0.05, def: 2.4, unit: "m" },
    { id: "driveSq", label: "Main drive shape: oval ↔ squarer", group: "Back", min: 2, max: 6, step: 0.1, def: 3 },
    { id: "petals", label: "Main drive petals", group: "Back", min: 8, max: 24, step: 2, def: 16 },
    { id: "smallR", label: "Small thruster size", group: "Back", min: 0.15, max: 0.9, step: 0.01, def: 0.42, unit: "m" },
    { id: "smallX", label: "Small thrusters out from the centre", group: "Back", min: 2, max: 10, step: 0.05, def: 4.7, unit: "m" },
    { id: "smallGap", label: "Small thruster spacing", group: "Back", min: 0.4, max: 3, step: 0.01, def: 1.15, unit: "m" },
    // wings
    { id: "stubLen", label: "Stub wing length (always there)", group: "Side wings", min: 0.3, max: 5, step: 0.05, def: 1.4, unit: "m" },
    { id: "stubT", label: "Stub thickness", group: "Side wings", min: 0.3, max: 2, step: 0.01, def: 0.8, unit: "m" },
    { id: "wingSpan", label: "Flap length", group: "Side wings", min: 1, max: 10, step: 0.05, def: 5, unit: "m" },
    { id: "wingT", label: "Flap thickness", group: "Side wings", min: 0.08, max: 0.6, step: 0.01, def: 0.22, unit: "m" },
    { id: "wingChord", label: "Wing root length", group: "Side wings", min: 3, max: 20, step: 0.1, def: 9, unit: "m" },
    { id: "wingTip", label: "Wing tip length (of the root)", group: "Side wings", min: 0.2, max: 1, step: 0.01, def: 0.55 },
    { id: "wingSweep", label: "Wing sweep", group: "Side wings", min: -3, max: 10, step: 0.05, def: 3, unit: "m" },
    { id: "wingBack", label: "Wing: distance from the back", group: "Side wings", min: 0, max: 16, step: 0.1, def: 1, unit: "m" },
    // look
    { id: "tone", label: "Hull paint lightness", group: "Paint", min: 0.1, max: 1, step: 0.01, def: 0.72 },
    { id: "hue", label: "Stripe colour (hue)", group: "Paint", min: 0, max: 360, step: 1, def: 14, unit: "°" },
  ],
  poses: [
    { id: "wings", label: "Wing flaps: out (battle) ↔ up and down (speed)", def: 0 },
    { id: "drive", label: "Main drive: closed ↔ open", def: 0 },
  ],
  modes: [
    { id: "battle", label: "Battle", pose: { wings: 0, drive: 0 } },
    { id: "speed", label: "High speed", pose: { wings: 1, drive: 0.5 } },
    { id: "warp", label: "Warp", pose: { wings: 1, drive: 1 } },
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
    const { section, ngon, loft, along, topPlate, sidePlate, box, chamfer, cutAll, poly } = H;

    // the body's cross-section: a long octagon. Half width w, half height h, side edge half height s, corner run c.
    const oct = (w, h, s, c) => {
      s = Math.max(0.03, Math.min(s, h - 0.05)); c = Math.max(0.05, Math.min(c, w - 0.2));
      return [[w, -s], [w, s], [w - c, h], [-w + c, h], [-w, s], [-w, -s], [-w + c, -h], [w - c, -h]];
    };
    const L2 = p.len / 2, zN = -L2, zT = L2;
    const w = p.bodyW / 2, h = p.bodyH / 2, s = p.sideS / 2, c = p.endC;
    const fs = Math.min(p.frontSlope, p.len * 0.3);
    const zS = Math.min(zN + p.noseOut, zT - fs - 6); // front of the side blocks
    const zc0 = Math.min(Math.max(zN + p.canZ, zN + 1), zT - 6); // the nose has risen to the ridge here
    const fw = Math.min(p.fusW / 2, w - 0.5), top = h + p.humpH;
    const BODY = ["len", "bodyW", "bodyH", "sideS", "endC", "frontSlope", "noseOut", "noseW", "noseH", "noseY", "fusW", "humpH", "spineW", "keelH", "canZ"];
    const parts = [], sketches = [];

    // cross-sections
    const bodySecs = (g = 0) => [
      { z: zS, pts: oct(Math.max(1, w - 0.4 * fs) + g, h * 0.72 + g, s * 0.72, c * 0.8) },
      ...(fs > 0.05 ? [{ z: zS + fs, pts: oct(w + g, h + g, s, c) }] : []),
      { z: zT, pts: oct(w + g, h + g, s, c) },
    ];
    // centre body: [z, half width top, half width bottom, bottom y, top y]
    const zm = zN + (zc0 - zN) * 0.45;
    const fusRows = [
      [zN, p.noseW / 2 * 0.8, p.noseW / 2, p.noseY - p.noseH / 2, p.noseY + p.noseH / 2],
      [zm, fw * 0.72, fw * 0.85, -h * 0.85, p.noseY + p.noseH / 2 + (top - p.noseY - p.noseH / 2) * 0.62],
      [zc0, fw * 0.8, fw, -h * 0.85, top],
      [Math.max(zc0 + 1, zS + fs + 1), fw * 0.72, fw * 0.9, -h * 0.85, top],
      [zT, p.spineW / 2, p.spineW / 2 * 1.1, -h - p.keelH, top],
    ];
    const fusSec = ([z, wt, wb, lo, hi], g = 0) => ({ z, pts: section(wt + g, wb + g, (hi - lo) / 2 + g, Math.min(0.35, (hi - lo) * 0.2), (hi + lo) / 2) });
    const fusAt = (z) => { // interpolated row
      const i = Math.max(0, Math.min(fusRows.length - 2, fusRows.findIndex((r, k) => k < fusRows.length - 1 && z <= fusRows[k + 1][0])));
      const a = fusRows[i], b = fusRows[i + 1], t = Math.min(1, Math.max(0, (z - a[0]) / (b[0] - a[0] || 1)));
      return a.map((v, k) => v + (b[k] - v) * t);
    };

    // the back
    const zf = zT - p.recess; // floor of the set-in back
    const wi = w - p.rim * 1.3, hi = h - p.rim;
    const inner = oct(wi, hi, s - p.rim * 0.3, c);
    const N = Math.round(p.petals / 2) * 2;
    const b = Math.min(p.driveH / 2, hi - 0.2), a = Math.min(p.driveW / 2, wi - 1);
    const drive = (k = 1) => Array.from({ length: N }, (_, i) => {
      const t = (2 * Math.PI * (i + 0.5)) / N, cs = Math.cos(t), sn = Math.sin(t), e = 2 / p.driveSq;
      return [k * a * Math.sign(cs) * Math.abs(cs) ** e, k * b * Math.sign(sn) * Math.abs(sn) ** e];
    });
    const depth = a * 0.97 + 0.7; // the petals fold into this
    const smallSpots = () => {
      const g = p.smallGap, out = [];
      for (const sg of [-1, 1]) {
        const x = sg * Math.max(p.smallX, a + 0.4 + g / 2 + p.smallR * 1.3);
        out.push([x, g / Math.sqrt(3)], [x - g / 2, -g / (2 * Math.sqrt(3))], [x + g / 2, -g / (2 * Math.sqrt(3))]);
      }
      return out;
    };
    const intakes = () => (p.intakeR > 0.05 ? [-1, 1].map((sg) => [sg * Math.min(p.intakeX, w - p.intakeR * 1.5), 0]) : []);

    // ── the hull: body + centre body, with the back set in and everything cut into it ──
    const BACK = ["rim", "recess", "driveW", "driveH", "driveSq", "petals", "smallR", "smallX", "smallGap"];
    parts.push({
      id: "hull", label: "Hull", uses: [...BODY, ...BACK, "intakeR", "intakeX", "canLen", "canW"],
      params: ["len", "bodyW", "bodyH", "sideS", "endC", "frontSlope", "noseOut", "noseW", "noseH", "noseY", "fusW", "humpH", "spineW", "keelH"],
      drag: { x: { id: "bodyW", k: 2, side: true }, y: { id: "bodyH", k: 2, side: true }, z: { id: "noseOut", k: -1 } },
      make: () => {
        let hull = loft(bodySecs()).fuse(loft(fusRows.map((r) => fusSec(r))));
        hull = hull.cut(along(inner, zf, zT + 1)); // the set-in back
        const cuts = [along(drive(), zf - depth, zf + 0.2)];
        for (const [x, y] of smallSpots()) cuts.push(along(ngon(12, p.smallR, x, y), zf - 0.8, zf + 0.2));
        for (const [x, y] of intakes()) cuts.push(along(ngon(14, p.intakeR, x, y), zS - 2, zS + fs + 1.4));
        hull = cutAll(hull, cuts);
        const out = [{ shape: hull, finish: "paint" }];
        out.push({ shape: along(drive(0.99), zf - depth, zf - depth + 0.1), finish: "glow" });
        for (const [x, y] of smallSpots()) out.push({ shape: along(ngon(12, p.smallR, x, y), zf - 0.8, zf - 0.7), finish: "glow" });
        for (const [x, y] of intakes()) out.push({ shape: along(ngon(14, p.intakeR, x, y), zS + fs + 1.3, zS + fs + 1.4), finish: "dark" });
        // paint: a stripe along each side edge, twin stripes on the nose ahead of the window
        const skin = loft(bodySecs(0.04));
        out.push({ shape: skin.intersect(R.makeCompound([-1, 1].map((sg) => box(0.6, s * 1.1, p.len, sg * (w + 0.1), 0, 0)))), finish: "stripe" });
        const z1 = zc0 - p.canLen * 0.75 - 0.4;
        if (z1 - zN > 0.6) {
          const nose = loft(fusRows.map((r) => fusSec(r, 0.04)));
          out.push({ shape: nose.intersect(R.makeCompound([-1, 1].map((sx) => box(0.45, 6, z1 - zN + 1, sx * 0.5, top, (zN - 1 + z1) / 2)))), finish: "stripe" });
        }
        return out;
      },
    });

    // ── cockpit: the window set into the rising front of the centre body, a small fin on top ──
    parts.push({
      id: "canopy", label: "Cockpit window", finish: "glass", uses: [...BODY, "canLen", "canW"], params: ["canZ", "canLen", "canW"],
      drag: { z: { id: "canZ", k: 1 }, x: { id: "canW", k: 2, side: true } },
      make: () => {
        const za = zc0 - p.canLen * 0.75, zb = zc0 + p.canLen * 0.25;
        const skin = loft(fusRows.map((r) => fusSec(r, 0.05)));
        const yLo = p.noseY + p.noseH / 2 - 0.2, yHi = top + 1; // only the upper skin
        const win = skin.intersect(box(p.canW, yHi - yLo, zb - za, 0, (yLo + yHi) / 2, (za + zb) / 2));
        return [{ shape: chamfer(win, 0.03), finish: "glass" }];
      },
    });
    parts.push({
      id: "fin", label: "Cockpit fin", finish: "metal", uses: [...BODY, "canLen"], params: ["canZ"],
      make: () => {
        const z0 = zc0 + p.canLen * 0.25 + 0.4, hh = 0.55;
        return [chamfer(sidePlate([[z0, top - 0.05], [z0 + 2.2, top - 0.05], [z0 + 2.2, top + hh * 0.6], [z0 + 1.2, top + hh]], 0.16), 0.03)];
      },
    });

    // ── intakes: rings in the side blocks' fronts ──
    parts.push({
      id: "intakes", label: "Front intakes", finish: "metal", uses: [...BODY, "intakeR", "intakeX"], params: ["intakeR", "intakeX"],
      make: () => intakes().map(([x, y]) => chamfer(along(ngon(14, p.intakeR * 1.22, x, y), zS - 0.25, zS + fs + 0.4).cut(along(ngon(14, p.intakeR, x, y), zS - 1, zS + fs + 1)), 0.04)),
    });

    // ── the back: rings round the small thrusters, the drive's rim, the petals ──
    parts.push({
      id: "nozzles", label: "Small thrusters", finish: "metal", uses: [...BODY, ...BACK], params: ["smallR", "smallX", "smallGap"],
      make: () => smallSpots().map(([x, y]) => chamfer(along(ngon(12, p.smallR * 1.3, x, y), zf - 0.05, zf + 0.25).cut(along(ngon(12, p.smallR, x, y), zf - 0.3, zf + 0.4)), 0.04)),
    });
    parts.push({
      id: "drive.rim", label: "Main drive rim", finish: "metal", uses: [...BODY, ...BACK], params: ["driveW", "driveH", "driveSq", "petals"],
      make: () => [chamfer(along(drive(1.14), zf - 0.05, zf + 0.3).cut(along(drive(0.95), zf - 0.3, zf + 0.5)), 0.05)],
    });
    const zp = zf - 0.3; // petals sit just behind the rim
    for (let k = 0; k < N; k++) {
      const P = drive(0.95), p0 = P[k], p1 = P[(k + 1) % N];
      const ux = p1[0] - p0[0], uy = p1[1] - p0[1], ul = Math.hypot(ux, uy) || 1;
      const cross = (ux * -p0[1] - uy * -p0[0]) / ul; // (hinge × inward).z: which way folds the tip in
      parts.push({
        id: `petal.${k}`, label: "Main drive petal", finish: "metal", uses: [...BODY, ...BACK], params: ["driveW", "driveH", "petals"],
        make: () => [poly([[0, 0], p0, p1]).sketchOnPlane("XY", zp - 0.03).extrude(0.06)],
        motions: [turn("drive", [ux / ul, uy / ul, 0], [p0[0], p0[1], zp], 0, (cross > 0 ? -1 : 1) * Math.PI * 0.49)],
      });
    }

    // ── side wings: a box-like stub on each side point, flaps hinged on its tip ──
    const t = p.wingT, S = p.stubLen + p.wingSpan, wx = w - 0.3;
    const c0 = zT - p.wingBack - p.wingChord;
    const le = (d) => c0 + (p.wingSweep * d) / S;
    const chord = (d) => p.wingChord * (1 + (p.wingTip - 1) * (d / S));
    const xh = w + p.stubLen; // hinge line
    const WING = ["len", "bodyW", "stubLen", "stubT", "wingSpan", "wingT", "wingChord", "wingTip", "wingSweep", "wingBack"];
    const WP = WING.slice(2);
    for (const sg of [-1, 1]) {
      const W = sg < 0 ? "L" : "R", side = sg < 0 ? "left" : "right";
      const wp = (d, k) => [sg * (wx + d), le(d) + chord(d) * k];
      const dh = p.stubLen + 0.3;
      parts.push({
        id: `wing.${W}`, label: `Stub wing (${side})`, uses: WING, params: WP,
        drag: { x: { id: "stubLen", k: sg }, z: { id: "wingBack", k: -1 } },
        make: () => {
          const za = le(dh) + 0.25, zb = le(dh) + chord(dh) - 0.25;
          return [
            { shape: chamfer(topPlate([wp(0, 0), wp(dh, 0), wp(dh, 1), wp(0, 1)], Math.min(p.stubT, p.sideS + 0.4), 0), 0.08), finish: "paint" },
            { shape: along(ngon(10, t * 1.2, sg * xh, 0), za, zb), finish: "metal" },
          ];
        },
      });
      const d0 = dh + t * 1.2;
      const flap = [wp(d0, 0.04), wp(S + 0.3, 0), wp(S + 0.3, 1), wp(d0, 0.96)];
      const stripe = [wp(S + 0.3 - p.wingSpan * 0.32, 0), wp(S + 0.3 - p.wingSpan * 0.2, 0), wp(S + 0.3 - p.wingSpan * 0.2, 1), wp(S + 0.3 - p.wingSpan * 0.32, 1)];
      for (const up of [1, -1]) {
        parts.push({
          id: `flap.${W}.${up > 0 ? "upper" : "lower"}`, label: `Wing flap, ${up > 0 ? "upper" : "lower"} (${side})`, uses: WING, params: WP,
          drag: { x: { id: "wingSpan", k: sg }, z: { id: "wingBack", k: -1 } },
          make: () => [
            { shape: chamfer(topPlate(flap, t, (up * t) / 2), Math.min(0.05, t * 0.25)), finish: "paint" },
            { shape: topPlate(stripe, t + 0.04, (up * t) / 2), finish: "stripe" },
          ],
          motions: [turn("wings", [0, 0, 1], [sg * xh, 0, 0], 0, (up * sg * Math.PI) / 2)],
        });
      }
      if (sg > 0) sketches.push({
        id: "wing", label: "Wing outline (right): stub and flap", view: "top", at: top + 1, closed: true,
        pts: [wp(0, 0), wp(dh, 0), wp(S + 0.3, 0), wp(S + 0.3, 1), wp(dh, 1), wp(0, 1)],
        handles: [{ i: 1, u: { id: "stubLen", k: 1 } }, { i: 2, u: { id: "wingSpan", k: 1 }, v: { id: "wingSweep", k: 1 } }, { i: 5, v: { id: "wingChord", k: 1 } }],
      });
    }

    // ── sketches ──
    sketches.push({
      id: "plan", label: "Plan (right half)", view: "top", at: top + 1, closed: false,
      pts: [[p.noseW / 2, zN], [fw, zc0], [Math.max(1, w - 0.4 * fs), zS], [w, zS + fs], [w, zT]],
      handles: [{ i: 0, u: { id: "noseW", k: 2 } }, { i: 1, u: { id: "fusW", k: 2 }, v: { id: "canZ", k: 1 } }, { i: 2, v: { id: "noseOut", k: 1 } }, { i: 4, u: { id: "bodyW", k: 2 } }],
    });
    sketches.push({
      id: "section", label: "Body section", view: "back", at: zT + 1, closed: true, pts: oct(w, h, s, c),
      handles: [{ i: 0, u: { id: "bodyW", k: 2 } }, { i: 1, v: { id: "sideS", k: 2 } }, { i: 2, u: { id: "endC", k: -1 }, v: { id: "bodyH", k: 2 } }],
    });
    const D = drive(1), iR = 0, iT = N / 4 - 1;
    sketches.push({
      id: "drive", label: "Main drive", view: "back", at: zT + 1, closed: true, pts: D,
      handles: [{ i: iR, u: { id: "driveW", k: 2 } }, { i: Math.max(0, iT), v: { id: "driveH", k: 2 } }],
    });
    sketches.push({
      id: "profile", label: "Profile (top line)", view: "side", at: -w - 2, closed: false,
      pts: fusRows.map(([z, , , , hi]) => [z, hi]),
      handles: [{ i: 0, v: { id: "noseY", k: 1 } }, { i: 2, u: { id: "canZ", k: 1 }, v: { id: "humpH", k: 1 } }],
    });
    return { parts, sketches };
  },
};
