// drafta.js — the Starfighter ship, Draft A, in real CAD (replicad on OpenCascade).
//
// The owner's brief: a big ship, freighter-sized like Serenity; worn like Star
// Wars hardware; Armored Core sized guns; the long, low racing form of an
// F-Zero machine (nose far forward, cockpit set back, engine pods out to the
// sides), but big. Rugged, no rounded corners. Our own design.
//
// Metres. x right, y up, nose toward -z, 46 m long (the game scales it).
// Every solid comes from the numbers below. Sketches (2D outlines) are what
// the fins, plates and wings are extruded from; the workbench shows them in
// the flat views, and their handles move the numbers.

import { helpers, turn, slide, stretch } from "./lib.js";

const DEG = Math.PI / 180;
const LEN = 46;

export const model = {
  name: "Starfighter: Draft A",
  units: "m",
  note: "46 m long. Guns, thruster petals, fins, pods and mast move with the pose sliders.",
  params: [
    // hull
    { id: "noseLen", label: "Nose length", group: "Hull", min: 5, max: 22, step: 0.1, def: 12, unit: "m" },
    { id: "noseW", label: "Nose tip width", group: "Hull", min: 0.4, max: 4, step: 0.05, def: 1.4, unit: "m" },
    { id: "noseDrop", label: "Nose tip height", group: "Hull", min: -2.5, max: 1.5, step: 0.05, def: -0.9, unit: "m" },
    { id: "bodyW", label: "Body width", group: "Hull", min: 5, max: 18, step: 0.1, def: 11.6, unit: "m" },
    { id: "bodyH", label: "Body height", group: "Hull", min: 2, max: 8, step: 0.05, def: 3.95, unit: "m" },
    { id: "tailW", label: "Tail width", group: "Hull", min: 3, max: 16, step: 0.1, def: 8.2, unit: "m" },
    { id: "topK", label: "Top narrower than bottom", group: "Hull", min: 0.4, max: 1, step: 0.01, def: 0.72 },
    { id: "cham", label: "Chamfer", group: "Hull", min: 0.08, max: 1.6, step: 0.01, def: 0.5, unit: "m" },
    { id: "vents", label: "Flank vents", group: "Hull", min: 0, max: 10, step: 1, def: 6 },
    { id: "thrR", label: "Main thruster size", group: "Hull", min: 0.6, max: 3, step: 0.05, def: 1.7, unit: "m" },
    // cockpit
    { id: "canZ", label: "Cockpit position (− forward)", group: "Cockpit", min: -18, max: 6, step: 0.1, def: -8, unit: "m" },
    { id: "canLen", label: "Canopy length", group: "Cockpit", min: 2, max: 12, step: 0.1, def: 6.5, unit: "m" },
    { id: "canW", label: "Canopy width", group: "Cockpit", min: 1, max: 5, step: 0.05, def: 3.1, unit: "m" },
    { id: "canH", label: "Canopy height", group: "Cockpit", min: 0.4, max: 3, step: 0.05, def: 0.95, unit: "m" },
    // pods
    { id: "podX", label: "Pods out from centre", group: "Engine pods", min: 4, max: 16, step: 0.1, def: 8.4, unit: "m" },
    { id: "podY", label: "Pods up / down", group: "Engine pods", min: -3, max: 3, step: 0.05, def: -0.4, unit: "m" },
    { id: "podZ", label: "Pods fore / aft (− forward)", group: "Engine pods", min: -12, max: 12, step: 0.1, def: 3, unit: "m" },
    { id: "podLen", label: "Pod length", group: "Engine pods", min: 10, max: 40, step: 0.1, def: 25, unit: "m" },
    { id: "podW", label: "Pod width", group: "Engine pods", min: 1.6, max: 7, step: 0.05, def: 3.6, unit: "m" },
    { id: "podH", label: "Pod height", group: "Engine pods", min: 1.6, max: 7, step: 0.05, def: 3.1, unit: "m" },
    { id: "podToe", label: "Pod toe-in", group: "Engine pods", min: -10, max: 10, step: 0.1, def: 1.5, unit: "°" },
    { id: "wingT", label: "Wing thickness", group: "Engine pods", min: 0.2, max: 2.5, step: 0.05, def: 0.8, unit: "m" },
    // fins
    { id: "finH", label: "Fin height", group: "Fins", min: 0.5, max: 9, step: 0.05, def: 4.4, unit: "m" },
    { id: "finCant", label: "Fin lean outward", group: "Fins", min: 0, max: 70, step: 1, def: 20, unit: "°" },
    { id: "finSweep", label: "Fin sweep", group: "Fins", min: -2, max: 8, step: 0.05, def: 3.4, unit: "m" },
    // guns
    { id: "gunLen", label: "Barrel length", group: "Guns", min: 3, max: 24, step: 0.1, def: 13, unit: "m" },
    { id: "gunBore", label: "Barrel size", group: "Guns", min: 0.15, max: 1.2, step: 0.01, def: 0.42, unit: "m" },
    { id: "gunBox", label: "Housing size", group: "Guns", min: 0.6, max: 3.5, step: 0.05, def: 1.6, unit: "m" },
    { id: "gunZ", label: "Mount fore / aft (on the pod)", group: "Guns", min: -10, max: 10, step: 0.1, def: -3, unit: "m" },
    { id: "gunX", label: "Mount sideways (on the pod)", group: "Guns", min: -2.5, max: 2.5, step: 0.05, def: 0, unit: "m" },
    { id: "gunFins", label: "Heat-sink fins", group: "Guns", min: 0, max: 14, step: 1, def: 6 },
    { id: "gunAmmo", label: "Ammo box size", group: "Guns", min: 0, max: 3.5, step: 0.05, def: 1.6, unit: "m" },
    // look
    { id: "tone", label: "Hull paint lightness", group: "Paint", min: 0.1, max: 1, step: 0.01, def: 0.72 },
    { id: "hue", label: "Stripe colour (hue)", group: "Paint", min: 0, max: 360, step: 1, def: 14, unit: "°" },
  ],
  poses: [
    { id: "guns", label: "Guns: stowed ↔ deployed", def: 1 },
    { id: "boost", label: "Thruster petals: closed ↔ open", def: 0.6 },
    { id: "hunker", label: "Hunker (pods in, fins down, mast in)", def: 0 },
  ],

  /** Colours of the finishes (the game paints wear on top). */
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
    const L2 = LEN / 2;
    const topK = p.topK, cham = p.cham;

    // ── hull: cross-sections along z: [z, centre y, half-width, half-height] ──
    const zN = -L2, zC = zN + p.noseLen, zT = L2 - 2.5;
    const bw = p.bodyW / 2, bh = p.bodyH / 2, tw = p.tailW / 2, nw = p.noseW / 2, nd = p.noseDrop;
    const secs = [
      [zN, nd, nw, 0.32],
      [zN + (zC - zN) * 0.35, nd * 0.62 + 0.05, nw + (bw * 0.78 - nw) * 0.45, 0.32 + (bh * 0.7 - 0.32) * 0.38],
      [zN + (zC - zN) * 0.7, nd * 0.28 + 0.1, nw + (bw * 0.78 - nw) * 0.8, 0.32 + (bh * 0.7 - 0.32) * 0.78],
      [zC, 0.15, bw * 0.8, bh * 0.72],
      [zC + (zT - zC) * 0.3, 0.2, bw, bh],
      [zC + (zT - zC) * 0.72, 0.2, bw, bh],
      [zT, 0.2, tw, bh * 0.86],
    ];
    const ring = ([z, y, w, h], grow = 0) => ({ z, pts: section(w * topK + grow, w + grow, h + grow, Math.min(cham, h * 0.6), y) });
    const hullTop = (z) => {
      for (let i = 0; i < secs.length - 1; i++) {
        const a = secs[i], c = secs[i + 1];
        if (z <= c[0] || i === secs.length - 2) {
          const t = Math.min(1, Math.max(0, (z - a[0]) / (c[0] - a[0] || 1)));
          return { y: a[1] + a[3] + (c[1] + c[3] - a[1] - a[3]) * t, w: (a[2] + (c[2] - a[2]) * t) * topK };
        }
      }
      return { y: bh, w: bw };
    };

    // Each part's solids are made in its `make`, and only when a number in its
    // `uses` changed: the workbench keeps the rest from the last build.
    const HULL = ["noseLen", "noseW", "noseDrop", "bodyW", "bodyH", "tailW", "topK", "cham"];
    const POD = ["podX", "podY", "podZ", "podLen", "podW", "podH", "podToe", "cham"];
    const TR = p.thrR;
    const hullPieces = () => {
    let body = loft(secs.map((s) => ring(s)));
    const pieces = [];
    /** Paint: a 5 cm skin over the hull between z0 and z1, kept where it is inside `cutter`. */
    const at = (z) => {
      const i = Math.max(0, Math.min(secs.length - 2, secs.findIndex((s, k) => k < secs.length - 1 && z <= secs[k + 1][0])));
      const a = secs[i], c = secs[i + 1], t = (z - a[0]) / (c[0] - a[0] || 1);
      return a.map((v, k) => v + (c[k] - v) * t);
    };
    const paintBand = (z0, z1, cutter) => {
      const mid = secs.filter((s) => s[0] > z0 + 0.01 && s[0] < z1 - 0.01);
      return loft([at(z0), ...mid, at(z1)].map((s) => ring(s, 0.05))).intersect(cutter);
    };

    // flank plates, tilted to the flank, with vents cut through the hull behind them
    const s4 = secs[4], slots = [];
    const flankTilt = Math.atan2(bw - bw * topK, 2 * bh) / DEG;
    for (const sg of [-1, 1]) {
      const plate = sidePlate([
        [zC - 1.2, s4[1] - s4[3] * 0.55], [zC + 1.5, s4[1] + s4[3] * 0.5],
        [zC + (zT - zC) * 0.5, s4[1] + s4[3] * 0.5], [zC + (zT - zC) * 0.55, s4[1] - s4[3] * 0.65],
      ], 0.34, 0)
        .rotate(sg * flankTilt, [0, s4[1], 0], [0, 0, 1])
        .translate(sg * ((bw + bw * topK) / 2 + 0.17), 0, 0);
      pieces.push({ shape: chamfer(plate, 0.1), finish: "paint" });
      for (let i = 0; i < p.vents; i++) {
        const z = zC + (zT - zC) * 0.6 + i * 0.7;
        if (z > zT - 0.6) break;
        const slot = box(0.8, 1.8, 0.24, 0, 0.4, z).rotate(sg * flankTilt, [0, 0.4, z], [0, 0, 1]).translate(sg * (bw + bw * topK) / 2, 0, 0);
        slots.push(slot);
        const floor = box(0.2, 1.8, 0.24, 0, 0.4, z).rotate(sg * flankTilt, [0, 0.4, z], [0, 0, 1]).translate(sg * ((bw + bw * topK) / 2 - 0.4), 0, 0);
        pieces.push({ shape: floor, finish: "dark" });
      }
    }
    body = cutAll(body, slots);
    // paint: a racing band down each flank, and twin stripes over the nose
    const fb0 = zC + (zT - zC) * 0.15, fb1 = zC + (zT - zC) * 0.57;
    pieces.push({ shape: paintBand(fb0, fb1, box(LEN, bh * 0.32, fb1 - fb0 + 1, 0, 0.2 + bh * 0.05, (fb0 + fb1) / 2)), finish: "stripe" });
    pieces.push({ shape: paintBand(zN, zC, R.makeCompound([-1, 1].map((sx) => box(0.55, 8, p.noseLen + 2, sx * 0.55, 4.15, zN + p.noseLen / 2)))), finish: "stripe" });
    pieces.unshift({ shape: body, finish: "paint" });

    // splitter under the nose
    const sy = secs[0][1] - secs[0][3] - 0.18;
    pieces.push({ shape: chamfer(topPlate([[-nw * 1.5, zN - 0.8], [nw * 1.5, zN - 0.8], [bw * 0.9, zC + 1], [-bw * 0.9, zC + 1]], 0.28, sy), 0.06), finish: "metal" });

    // spine from the canopy back to the tail
    const zs0 = p.canZ + p.canLen * 0.4, zs1 = zT - 0.6;
    const spine = [];
    for (let i = 0; i <= 4; i++) {
      const z = zs0 + (zs1 - zs0) * (i / 4), t = hullTop(z);
      spine.push({ z, pts: section(0.55, 0.8, 0.42, 0.18, t.y + 0.22) });
    }
    if (zs1 - zs0 > 1) pieces.push({ shape: loft(spine), finish: "paint" });

    // main thruster housing: an octagon with the nozzle cut into it
    const housing = along(ngon(8, TR * 1.28, 0, 0.2, 22.5 * DEG), zT - 0.3, zT + 1.6).cut(along(ngon(8, TR, 0, 0.2, 22.5 * DEG), zT + 0.3, zT + 1.7));
    pieces.push({ shape: chamfer(housing, 0.08), finish: "metal" });
    pieces.push({ shape: along(ngon(8, TR * 0.98, 0, 0.2, 22.5 * DEG), zT + 0.25, zT + 0.35), finish: "glow" });
    // RCS blocks at the nose corners
    for (const sg of [-1, 1]) pieces.push({ shape: box(0.5, 0.35, 0.9, sg * secs[2][2] * 0.92, secs[2][1] + secs[2][3] * 0.3, secs[2][0]), finish: "metal" });

    return pieces;
    };

    const parts = [];
    parts.push({
      id: "hull", label: "Hull", make: hullPieces, uses: [...HULL, "vents", "thrR", "canZ", "canLen"],
      params: ["noseLen", "noseW", "noseDrop", "bodyW", "bodyH", "tailW", "topK", "cham", "vents", "thrR"],
      drag: { x: { id: "bodyW", k: 2, side: true }, y: { id: "bodyH", k: 2, side: true }, z: { id: "noseLen", k: -1 } },
    });

    // ── canopy: glass between frame bars ──
    const cz = p.canZ, cl = p.canLen, cw = p.canW / 2, ch = p.canH;
    const canAt = (t, wk, hk, grow = 0) => {
      const z = cz - cl / 2 + cl * t, top = hullTop(z), hh = (ch * hk) / 2;
      return { z, pts: section(cw * wk * 0.62 + grow, cw * wk + grow, hh + 0.15 + grow, Math.min(0.3, hh), top.y - 0.15 + hh) };
    };
    const canRings = [canAt(0, 0.35, 0.15), canAt(0.22, 0.85, 0.75), canAt(0.55, 1, 1), canAt(1, 0.72, 0.62)];
    const bars = () => [1, 2].map((i) => {
      const r = canAt([0, 0.22, 0.55, 1][i], [0.35, 0.85, 1, 0.72][i], [0.15, 0.75, 1, 0.62][i], 0.06);
      return { shape: along(r.pts, r.z - 0.12, r.z + 0.12), finish: "metal" };
    });
    parts.push({
      id: "canopy", label: "Canopy", uses: [...HULL, "canZ", "canLen", "canW", "canH"],
      make: () => [{ shape: loft(canRings), finish: "glass" }, ...bars()],
      params: ["canZ", "canLen", "canW", "canH"],
      drag: { z: { id: "canZ", k: 1 }, y: { id: "canH", k: 1 }, x: { id: "canW", k: 2, side: true } },
    });

    // ── antenna mast on the spine (pulls in when hunkered) ──
    const mz = p.canZ + p.canLen * 0.9, my = hullTop(mz).y + 0.4;
    parts.push({
      id: "mast", label: "Antenna mast", finish: "metal",
      uses: [...HULL, "canZ", "canLen"],
      make: () => [box(0.16, 2.6, 0.16, 0.9, my + 1.3, mz), box(0.6, 0.07, 0.07, 0.9, my + 2.1, mz)],
      motions: [stretch("hunker", [0.9, my, mz], [1, 1, 1], [1, 0.03, 1])],
    });

    // ── main thruster petals: closed iris ↔ flared open ──
    const rim = TR * 1.04, zP = zT + 1.62;
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2 + Math.PI / 4, u = [Math.cos(a), Math.sin(a)], v = [-Math.sin(a), Math.cos(a)];
      const c = [u[0] * rim, 0.2 + u[1] * rim], L = TR * 0.96, w0 = TR * 0.74, w1 = 0.14;
      const pt = (s, t) => [c[0] + v[0] * s - u[0] * t, c[1] + v[1] * s - u[1] * t];
      const plate = () => H.poly([pt(-w0, 0), pt(w0, 0), pt(w1, L), pt(-w1, L)]).sketchOnPlane("XY", zP).extrude(0.16);
      parts.push({
        id: `petal.${k}`, label: "Thruster petal", finish: "metal", make: () => [plate()], uses: ["thrR"], params: ["thrR"],
        motions: [turn("boost", [v[0], v[1], 0], [c[0], c[1], zP], 0, 1.75)],
      });
    }

    // ── engine pods, with wings, fins and guns ──
    const sketches = []; // the 2D outlines things are made from, with handles
    for (const sg of [-1, 1]) pod(sg);

    sketches.push({
      id: "hull.plan", label: "Hull plan (half)", view: "top", at: bh + 1,
      pts: secs.map(([z, , w]) => [w, z]), closed: false,
      handles: [
        { i: 0, u: { id: "noseW", k: 2 } },
        { i: 3, u: { id: "bodyW", k: 2.5 }, v: { id: "noseLen", k: 1 } },
        { i: 4, u: { id: "bodyW", k: 2 } },
        { i: 6, u: { id: "tailW", k: 2 } },
      ],
    });
    sketches.push({
      id: "hull.profile", label: "Hull profile (top line)", view: "side", at: 0,
      pts: secs.map(([z, y, , h]) => [z, y + h]), closed: false,
      handles: [{ i: 0, v: { id: "noseDrop", k: 1 } }, { i: 4, v: { id: "bodyH", k: 2 } }],
    });
    return { parts, sketches };

    function pod(sg) {
      const S = sg < 0 ? "L" : "R", side = sg < 0 ? "left" : "right";
      const w = p.podW / 2, h = p.podH / 2, L = p.podLen, c = Math.min(cham, h * 0.5);
      const px = sg * p.podX, py = p.podY, pz = p.podZ, toe = -sg * p.podToe;
      // pod-local → ship: toe about y, then out to the pod's place
      const place = (s) => s.rotate(toe, [0, 0, 0], [0, 1, 0]).translate(px, py, pz);
      const rotY = ([x, y, z]) => { const a = toe * DEG, cs = Math.cos(a), sn = Math.sin(a); return [x * cs + z * sn, y, -x * sn + z * cs]; };
      const at = (q) => { const r = rotY(q); return [r[0] + px, r[1] + py, r[2] + pz]; };

      const podRing = (z, k, grow = 0) => ({ z, pts: section(w * 0.9 * k + grow, w * k + grow, h * k + grow, c, 0) });
      const rings = [podRing(-L / 2, 0.88), podRing(-L / 2 + L * 0.14, 1), podRing(L * 0.2, 1), podRing(L / 2 - 1.2, 0.92), podRing(L / 2, 0.84)];
      const podPieces = () => {
      let shell = loft(rings);
      const intake = along(section(w * 0.9 * 0.88 * 0.72, w * 0.88 * 0.72, h * 0.88 * 0.72, c * 0.6, 0), -L / 2 - 0.1, -L / 2 + 2.2);
      const exhaust = along(section(w * 0.9 * 0.84 * 0.74, w * 0.84 * 0.74, h * 0.84 * 0.74, c * 0.6, 0), L / 2 - 1.6, L / 2 + 0.1);
      const cuts = [intake, exhaust], pp = [];
      for (let i = 0; i < 7; i++) {
        const z = -L * 0.05 + i * 0.75;
        cuts.push(box(0.6, h * 0.9, 0.28, sg * w, h * 0.12, z));
        pp.push({ shape: box(0.2, h * 0.9, 0.28, sg * (w - 0.35), h * 0.12, z), finish: "dark" });
      }
      shell = cutAll(shell, cuts);
      pp.unshift({ shape: shell, finish: "paint" });
      const pb0 = -L / 2 + L * 0.14, pb1 = -L / 2 + L * 0.4;
      const skinP = loft([pb0, L * 0.2 < pb1 ? L * 0.2 : null, pb1].filter((z) => z !== null).map((z) => podRing(z, 1, 0.05)));
      pp.push({ shape: skinP.intersect(box(w * 2, h * 0.5, L, sg * w, h * 0.35, 0)), finish: "stripe" });
      pp.push({ shape: along(section(w * 0.9 * 0.88 * 0.72, w * 0.88 * 0.72, h * 0.88 * 0.72, c * 0.6, 0), -L / 2 + 2.0, -L / 2 + 2.15), finish: "dark" });
      pp.push({ shape: along(section(w * 0.9 * 0.84 * 0.74, w * 0.84 * 0.74, h * 0.84 * 0.74, c * 0.6, 0), L / 2 - 1.65, L / 2 - 1.55), finish: "glow" });
      for (const t of [-0.33, 0.33]) pp.push({ shape: box(0.14, h * 1.3, 0.6, t * w, 0, -L / 2 + 0.7), finish: "metal" });
      for (const zz of [-L / 2 + 1.4, L / 2 - 2]) pp.push({ shape: box(0.45, 0.4, 0.8, sg * (w + 0.12), h * 0.7, zz), finish: "metal" });
      // wing: a top-view outline from inside the hull to under the pod
      const rootX = -sg * (p.podX - bw * 0.7);
      const wingPts = [[rootX, -L * 0.18], [0, -L * 0.05], [0, L * 0.32], [rootX, L * 0.25]];
      pp.push({ shape: chamfer(topPlate(wingPts, p.wingT, -h * 0.35), Math.min(0.25, p.wingT * 0.3)), finish: "paint" });
      return pp;
      };

      const hunkerIn = Math.min(1.8, p.podX - bw - w * 0.6);
      parts.push({
        id: `pod.${S}`, label: `Engine pod (${side})`, uses: [...POD, "wingT", "bodyW"],
        make: () => podPieces().map((q) => ({ ...q, shape: place(q.shape) })),
        params: ["podX", "podY", "podZ", "podLen", "podW", "podH", "podToe", "wingT"],
        drag: { x: { id: "podX", k: sg }, y: { id: "podY", k: 1 }, z: { id: "podZ", k: 1 } },
        motions: [slide("hunker", [-sg * Math.max(0, hunkerIn), -0.5, 0])],
      });

      // fin: a side-view outline, extruded, leaning outward
      const fz0 = L / 2 - Math.min(9, L * 0.4), fz1 = L / 2 - 0.6, fH = p.finH, sw = p.finSweep;
      const finPts = [[fz0, 0], [fz1, 0], [fz1 + sw * 0.55, fH], [fz0 + sw + Math.max(0, (fz1 - fz0) * 0.45), fH]];
      const root = [sg * w * 0.45, h * 0.9, 0], cant = p.finCant;
      const lean = (s) => s.rotate(-sg * cant, [0, 0, 0], [0, 0, 1]).translate(...root);
      const tipBand = [[finPts[3][0] + (finPts[0][0] - finPts[3][0]) * 0.28, fH * 0.72], [finPts[2][0] + (finPts[1][0] - finPts[2][0]) * 0.28, fH * 0.72], [finPts[2][0] + (finPts[1][0] - finPts[2][0]) * 0.16, fH * 0.84], [finPts[3][0] + (finPts[0][0] - finPts[3][0]) * 0.16, fH * 0.84]];
      parts.push({
        id: `fin.${S}`, label: `Fin (${side})`, parent: `pod.${S}`,
        uses: [...POD, "finH", "finCant", "finSweep"],
        make: () => [
          { shape: place(lean(chamfer(sidePlate(finPts, 0.32), 0.09))), finish: "paint" },
          { shape: place(lean(sidePlate(tipBand, 0.38))), finish: "stripe" },
        ],
        params: ["finH", "finCant", "finSweep"],
        drag: { y: { id: "finH", k: 1 }, z: { id: "finSweep", k: 1 } },
        motions: [turn("hunker", rotY([0, 0, 1]), at(root), 0, -sg * (Math.PI / 2 - 0.12 - cant * DEG))],
      });
      const cl = Math.cos(cant * DEG);
      if (sg < 0) sketches.push({ // the side view looks at the left side
        id: `fin.${S}`, label: `Fin outline (${side})`, view: "side", at: px + sg * (w + 1),
        pts: finPts.map(([z, y]) => [pz + z, py + h * 0.9 + y * cl]), closed: true,
        handles: [{ i: 3, u: { id: "finSweep", k: 1 }, v: { id: "finH", k: 1 / cl } }],
      });

      // heavy gun: a fixed mount, a body that folds back about its hinge, the barrel on it
      const len = p.gunLen, bore = p.gunBore, hb = p.gunBox, nF = Math.round(p.gunFins), ammo = p.gunAmmo;
      const gx = sg * p.gunX, gz = p.gunZ, cy = hb * 0.5 + 0.35, rz0 = 1.6, rz1 = -hb * 3.2;
      const hingeY = h + 0.42;
      const g = (s) => place(s.translate(gx, hingeY, gz)); // gun-local → ship
      const GUN = [...POD, "gunBox", "gunZ", "gunX"];
      const mount = () => loft([{ z: 0, pts: ngon(8, hb * 0.75) }, { z: 0.5, pts: ngon(8, hb * 0.62) }])
        .rotate(-90, [0, 0, 0], [1, 0, 0]).translate(gx, h - 0.05, gz + rz0 - 0.8);
      const cheeks = () => [-1, 1].map((s) => box(0.22, hb * 0.6, 1.1, gx + s * hb * 0.62, h + 0.45 + hb * 0.2, gz + rz0 - 0.2));
      parts.push({
        id: `gun.mount.${S}`, label: `Gun mount (${side})`, parent: `pod.${S}`, finish: "metal",
        uses: GUN, make: () => [mount(), ...cheeks()].map(place), params: ["gunZ", "gunX"],
        drag: { z: { id: "gunZ", k: 1 }, x: { id: "gunX", k: sg } },
      });
      const gunPieces = () => {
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
      };
      const hinge = at([gx, hingeY, gz + rz0]), hingeAxis = rotY([1, 0, 0]);
      parts.push({
        id: `gun.${S}`, label: `Heavy gun (${side})`, parent: `pod.${S}`, uses: [...GUN, "gunAmmo"], make: gunPieces,
        params: ["gunBox", "gunZ", "gunX", "gunAmmo"],
        drag: { z: { id: "gunZ", k: 1 }, x: { id: "gunX", k: sg } },
        motions: [turn("guns", hingeAxis, hinge, Math.PI * 0.985, 0)],
      });
      const z0 = rz1, z1 = rz1 - len, zsh = z0 - len * 0.45;
      const barrelPieces = () => {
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
      };
      parts.push({
        id: `gun.barrel.${S}`, label: `Gun barrel (${side})`, parent: `gun.${S}`,
        uses: [...GUN, "gunLen", "gunBore", "gunFins"], make: barrelPieces,
        params: ["gunLen", "gunBore", "gunFins"],
        drag: { z: { id: "gunLen", k: -1 } },
      });
      if (sg < 0) sketches.push({
        id: `gun.${S}`, label: `Gun side (${side})`, view: "side", at: px + sg * (w + 2),
        pts: [[rz0, -0.2], [rz1, -0.2], [z1 - 1.4, cy - bore], [z1 - 1.4, cy + bore], [rz1, cy + hb * 0.68], [rz0, cy + hb * 0.5]].map(([z, y]) => [pz + gz + z, py + hingeY + y]),
        closed: true,
        handles: [{ i: 3, u: { id: "gunLen", k: -1 }, v: { id: "gunBore", k: 1 } }],
      });
    }
  },
};
