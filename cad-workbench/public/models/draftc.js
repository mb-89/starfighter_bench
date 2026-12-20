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
// No guns yet. Metres; x right, y up, nose to −z.

import { helpers, turn } from "./lib.js";

const DEG = Math.PI / 180;

export const model = {
  name: "Starfighter: Draft C (owner's sketch)",
  units: "m",
  note: "Revision 2: smooth nose that keeps its width, window following the body's edges, spoilers at the back, a real iris, slimmer body; thrusters and intakes move with the body. Mode buttons: battle, high speed, warp.",
  params: [
    // body (owner's values, then a bit slimmer)
    { id: "len", label: "Length", group: "Body", min: 16, max: 50, step: 0.1, def: 24.2, unit: "m" },
    { id: "bodyW", label: "Width (the whole body)", group: "Body", min: 8, max: 24, step: 0.1, def: 13.6, unit: "m" },
    { id: "bodyH", label: "Height", group: "Body", min: 2, max: 7, step: 0.05, def: 3.8, unit: "m" },
    { id: "sideS", label: "Side edge height", group: "Body", min: 0.1, max: 5, step: 0.05, def: 1.7, unit: "m" },
    { id: "endC", label: "Corner slope (how far in the corners run)", group: "Body", min: 0.2, max: 6, step: 0.05, def: 1.8, unit: "m" },
    { id: "frontSlope", label: "Side block front slope", group: "Body", min: 0, max: 5, step: 0.05, def: 1.6, unit: "m" },
    // nose and cockpit
    { id: "noseOut", label: "Nose ahead of the side blocks", group: "Nose and cockpit", min: 0, max: 18, step: 0.1, def: 8.7, unit: "m" },
    { id: "noseW", label: "Nose tip width", group: "Nose and cockpit", min: 0.6, max: 7, step: 0.05, def: 2.55, unit: "m" },
    { id: "noseH", label: "Nose tip height", group: "Nose and cockpit", min: 0.3, max: 3, step: 0.05, def: 1.0, unit: "m" },
    { id: "noseY", label: "Nose tip up / down", group: "Nose and cockpit", min: -1.5, max: 1, step: 0.05, def: -0.4, unit: "m" },
    { id: "noseCurve", label: "Nose curve: straight ↔ full", group: "Nose and cockpit", min: 1, max: 3, step: 0.05, def: 1.7 },
    { id: "fusW", label: "Centre body width", group: "Nose and cockpit", min: 2.5, max: 12, step: 0.05, def: 6.7, unit: "m" },
    { id: "humpH", label: "Centre ridge above the body", group: "Nose and cockpit", min: 0, max: 1.6, step: 0.05, def: 0.55, unit: "m" },
    { id: "spineW", label: "Centre ridge width at the back", group: "Nose and cockpit", min: 0.6, max: 12, step: 0.05, def: 2.6, unit: "m" },
    { id: "keelH", label: "Keel below the body", group: "Nose and cockpit", min: 0, max: 1.2, step: 0.05, def: 0.45, unit: "m" },
    { id: "canZ", label: "Cockpit: where the nose reaches full height (back from the tip)", group: "Nose and cockpit", min: 1, max: 18, step: 0.1, def: 5.5, unit: "m" },
    { id: "canLen", label: "Window length", group: "Nose and cockpit", min: 1, max: 9, step: 0.05, def: 4.2, unit: "m" },
    { id: "canIn", label: "Window: frame width at the edges", group: "Nose and cockpit", min: 0, max: 1, step: 0.01, def: 0.12, unit: "m" },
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
    // wings
    { id: "stubLen", label: "Stub wing length (always there)", group: "Side wings", min: 0.3, max: 5, step: 0.05, def: 1.4, unit: "m" },
    { id: "stubT", label: "Stub thickness", group: "Side wings", min: 0.3, max: 2, step: 0.01, def: 0.8, unit: "m" },
    { id: "wingSpan", label: "Flap length", group: "Side wings", min: 1, max: 10, step: 0.05, def: 5, unit: "m" },
    { id: "wingT", label: "Flap thickness", group: "Side wings", min: 0.08, max: 0.6, step: 0.01, def: 0.22, unit: "m" },
    { id: "wingChord", label: "Wing root length", group: "Side wings", min: 3, max: 20, step: 0.1, def: 9, unit: "m" },
    { id: "wingTip", label: "Wing tip length (of the root)", group: "Side wings", min: 0.2, max: 1, step: 0.01, def: 0.55 },
    { id: "wingSweep", label: "Wing sweep", group: "Side wings", min: -3, max: 10, step: 0.05, def: 3, unit: "m" },
    { id: "wingBack", label: "Wing: distance from the back", group: "Side wings", min: 0, max: 16, step: 0.1, def: 1.8, unit: "m" },
    // look
    { id: "tone", label: "Hull paint lightness", group: "Paint", min: 0.1, max: 1, step: 0.01, def: 0.72 },
    { id: "hue", label: "Stripe colour (hue)", group: "Paint", min: 0, max: 360, step: 1, def: 14, unit: "°" },
  ],
  poses: [
    { id: "wings", label: "Wing flaps: out (battle) ↔ up and down (speed)", def: 0 },
    { id: "iris", label: "Main drive iris: closed ↔ open", def: 0 },
  ],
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

    const L2 = p.len / 2, zN = -L2, zT = L2;
    const w = p.bodyW / 2, h = p.bodyH / 2, s = p.sideS / 2, c = p.endC;
    const fs = Math.min(p.frontSlope, p.len * 0.3);
    const zS = Math.min(zN + p.noseOut, zT - fs - 6); // front of the side blocks
    const zc0 = clamp(zN + p.canZ, zN + 1, zT - 6); // the nose has reached full width and height here
    const fw = Math.min(p.fusW / 2, w - 1), top = h + p.humpH;
    const wf = Math.max(fw + 0.5, w - 0.4 * fs); // side blocks' half width at their front
    const BODY = ["len", "bodyW", "bodyH", "sideS", "endC", "frontSlope", "noseOut", "noseW", "noseH", "noseY", "noseCurve", "fusW", "humpH", "spineW", "keelH", "canZ"];
    const parts = [], sketches = [];

    // ── cross-sections ──
    const bodySecs = (g = 0) => [
      { z: zS, pts: oct(wf + g, h * 0.72 + g, s * 0.72, c * 0.8) },
      ...(fs > 0.05 ? [{ z: zS + fs, pts: oct(w + g, h + g, s, c) }] : []),
      { z: zT, pts: oct(w + g, h + g, s, c) },
    ];
    // the centre body, as a function of z: half width (bottom), bottom y, top y. One smooth nose curve,
    // full width from the cockpit back past the side blocks' front, then narrowing to the ridge at the back.
    const nTop = p.noseY + p.noseH / 2, nBot = p.noseY - p.noseH / 2;
    const zB = Math.min(Math.max(zc0 + 0.5, zS + fs + 1.5), zT - 2);
    const fus = (z) => {
      if (z <= zc0) {
        const t = (z - zN) / (zc0 - zN), e = 1 - (1 - t) ** p.noseCurve;
        return { wb: lerp(p.noseW / 2, fw, e), lo: lerp(nBot, -h * 0.85, Math.sqrt(t)), hi: lerp(nTop, top, 1 - (1 - t) ** (p.noseCurve * 0.9)) };
      }
      if (z <= zB) return { wb: fw, lo: -h * 0.85, hi: top };
      const t = smooth((z - zB) / (zT - zB));
      return { wb: lerp(fw, p.spineW / 2 * 1.1, t), lo: lerp(-h * 0.85, -h - p.keelH, t), hi: top };
    };
    const fusZ = [...[0, 0.06, 0.15, 0.27, 0.4, 0.55, 0.7, 0.85, 1].map((t) => lerp(zN, zc0, t)), zB, ...[0.33, 0.66, 1].map((t) => lerp(zB, zT, t))];
    const fusC = (f) => Math.min(0.4, (f.hi - f.lo) * 0.22); // its chamfer
    const fusSec = (z, g = 0) => { const f = fus(z); return { z, pts: section(f.wb * 0.86 + g, f.wb + g, (f.hi - f.lo) / 2 + g, fusC(f), (f.hi + f.lo) / 2) }; };
    const fusBody = (g = 0) => loft(fusZ.map((z) => fusSec(z, g)));

    // ── the back ──
    const zf = zT - p.recess; // floor of the set-in back
    const wi = w - p.rim * 1.3, hi = h - p.rim, si = s - p.rim * 0.3;
    const inner = oct(wi, hi, si, c);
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
      const x0 = lerp(xMin, xMax, p.smallPos);
      g = Math.min(g, 2 * (octH(wi, hi, si, c, x0) - ring - 0.08)); // fit the height there
      const x1 = x0 + g * 0.866, out = [];
      for (const sg of [-1, 1]) out.push([sg * x0, g / 2], [sg * x0, -g / 2], [sg * x1, 0]);
      return out;
    };
    const intakes = () => {
      const r = Math.min(p.intakeR, (wf - fw) / 2 / 1.22 - 0.12, h * 0.72 * 0.75);
      if (r < 0.1) return [];
      const x = lerp(fw + r * 1.22 + 0.1, wf - r * 1.22 - 0.15, p.intakePos);
      return [-1, 1].map((sg) => [sg * x, 0, r]);
    };

    // ── the hull: body + centre body, the back set in, everything cut into it ──
    const BACK = ["rim", "recess", "driveR", "irisN", "smallR", "smallPos", "smallGap"];
    parts.push({
      id: "hull", label: "Hull", uses: [...BODY, ...BACK, "intakeR", "intakePos", "canLen"],
      params: ["len", "bodyW", "bodyH", "sideS", "endC", "frontSlope", "noseOut", "noseW", "noseH", "noseY", "noseCurve", "fusW", "humpH", "spineW", "keelH"],
      drag: { x: { id: "bodyW", k: 2, side: true }, y: { id: "bodyH", k: 2, side: true }, z: { id: "noseOut", k: -1 } },
      make: () => {
        let hull = loft(bodySecs()).fuse(fusBody());
        hull = hull.cut(along(inner, zf, zT + 1)); // the set-in back
        // iris: lip, the chamber the blades turn into, the bore (one solid: overlapping tools do not cut reliably)
        const ch = (reach + 0.04) * R0;
        hull = hull.cut(along(ngon(40, R0, 0, 0), zf - 0.55, zf + 0.2).fuse(along(ngon(40, ch, 0, 0), zf - 0.95, zf - 0.5)).fuse(along(ngon(40, R0 * 0.98, 0, 0), zf - 2.6, zf - 0.9)));
        const cuts = [];
        for (const [x, y] of smallSpots()) cuts.push(along(ngon(14, p.smallR, x, y), zf - 0.45, zf + 0.2));
        for (const [x, y, r] of intakes()) cuts.push(along(ngon(18, r, x, y), zS - 2, zS + fs + 1.4));
        hull = cutAll(hull, cuts);
        const out = [{ shape: hull, finish: "paint" }];
        out.push({ shape: along(ngon(40, R0 * 0.98, 0, 0), zf - 2.6, zf - 2.5), finish: "glow" });
        for (const [x, y] of smallSpots()) out.push({ shape: along(ngon(14, p.smallR, x, y), zf - 0.45, zf - 0.35), finish: "glow" });
        for (const [x, y, r] of intakes()) out.push({ shape: along(ngon(18, r, x, y), zS + fs + 1.3, zS + fs + 1.4), finish: "dark" });
        // paint: a stripe along each side edge, twin stripes on the nose ahead of the window
        out.push({ shape: loft(bodySecs(0.04)).intersect(R.makeCompound([-1, 1].map((sg) => box(0.6, s * 1.1, p.len, sg * (w + 0.1), 0, 0)))), finish: "stripe" });
        const z1 = zc0 - p.canLen * 0.8 - 0.4;
        if (z1 - zN > 0.6) out.push({ shape: fusBody(0.04).intersect(R.makeCompound([-1, 1].map((sx) => box(0.4, 6, z1 - zN + 1, sx * 0.45, top, (zN - 1 + z1) / 2)))), finish: "stripe" });
        return out;
      },
    });

    // ── cockpit window: the centre body's top face (its edges are the window's edges), rounded ends ──
    parts.push({
      id: "canopy", label: "Cockpit window", finish: "glass", uses: [...BODY, "canLen", "canIn"], params: ["canZ", "canLen", "canIn"],
      drag: { z: { id: "canZ", k: 1 } },
      make: () => {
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
      id: "fin", label: "Cockpit fin", finish: "metal", uses: [...BODY, "canLen"], params: ["canZ"],
      make: () => {
        const z0 = Math.max(zN + 0.3, zc0 - p.canLen * 0.8) + p.canLen + 0.5, hh = 0.55;
        return [chamfer(sidePlate([[z0, top - 0.05], [z0 + 2.2, top - 0.05], [z0 + 2.2, top + hh * 0.6], [z0 + 1.2, top + hh]], 0.16), 0.03)];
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
    return { parts, sketches };
  },
};
