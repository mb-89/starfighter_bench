// gunship.js — the fleet's hunter, 65 m: the tuning fork laid flat. Two armoured pincers, open
// towards you, hold a heavy gun between them; over it the bridge looks out of two slanted slits.
// Behind, the pincers become the housings of two big engines. It comes at the player nose on, so
// the front is the face: the lit insides of the pincers, the eyes, the muzzle.
// One unit is one metre in the game (scale 1); origin in the middle of the hull, nose to −z.
import { FLEET, kit } from "./fleetlib.js";

export const model = {
  name: "Fleet: gunship", units: "m", game: { scale: 1, tolerance: 0.05, wear: { panel: 2.7, windows: 0, edge: 0.13, grime: 0.6 } },
  params: [
    { id: "reach", label: "Pincers: reach ahead", group: "Pincers", min: 24, max: 40, step: 0.5, def: 33, unit: "m" },
    { id: "bell", label: "Engine size", group: "Engines", min: 2.6, max: 4.4, step: 0.1, def: 3.7, unit: "m" },
  ],
  palette: () => FLEET,
  build(R, p) {
    const K = kit(R), { P, block, cyl, tube, along, ngon, loft, chamfer, engine, mx, greeble, solid, hull, faceOf, slab } = K;
    const Y = [0, 1, 0], nY = [0, -1, 0], F = [0, 0, -1], Z = [0, 0, 1], X = [1, 0, 0];
    const EX = 8.9, EZ = 32;                       // the big engines: how far out, where they end
    const loftY = (secs) => solid(secs.map(([y, r, x, z]) => ngon(12, r).map(([a, b]) => [x + a, y, z + b])));
    // ── a pincer (the right one) ──
    // Round its section: the inside wall, up over the top, down the outside (shoulder, belt, lower slope).
    //                  inside  top edges  outside   top  inside  belt  bottom
    const arm = ([z, xi, xa, xm, xo, yt, yi, ys, yb]) => ({ z, pts: [[xi, -yi], [xi, yi], [xa, yt], [xm, yt], [xo, ys], [xo, -ys], [xm, yb], [xa, yb]] });
    const ARM = [
      [-15, 5.95, 6.6, 9.8, 11.9, 5.5, 3.0, 1.5, -5.0],
      [-8, 5.4, 6.2, 10.1, 12.7, 6.0, 3.2, 1.5, -5.5],
      [6, 5.3, 6.1, 10.4, 12.9, 6.0, 3.2, 1.5, -5.5],
      [17, 5.3, 6.1, 10.2, 12.7, 5.2, 3.0, 1.5, -5.0],
      [23, 6.0, 6.8, 9.8, 11.8, 3.9, 2.4, 1.2, -3.9],
    ].map(arm);
    // its front half is split again, into an upper and a shorter lower fang, with a light in the notch.
    //                       inside  top edges  outside  top  inside belt notch
    const fang = (s) => ([z, xi, xa, xm, xo, yt, yi, ys, y0]) => ({ z, pts: [[xi, y0 * s], [xi, yi * s], [xa, yt * s], [xm, yt * s], [xo, ys * s], [xo, y0 * s]] });
    const UP = [[-p.reach, 8.3, 8.35, 8.6, 8.8, 3.0, 2.75, 2.6, 2.45], [-24, 6.9, 7.3, 9.3, 10.8, 4.6, 2.9, 2.2, 1.5], [-14.9, 5.95, 6.6, 9.8, 11.9, 5.5, 3.0, 1.5, 0.8]].map(fang(1));
    const LOW = [[-p.reach + 5.5, 8.0, 8.1, 8.4, 8.6, 3.5, 3.2, 3.1, 2.9], [-22, 6.7, 7.1, 9.3, 10.9, 4.4, 2.9, 2.0, 1.5], [-14.9, 5.95, 6.6, 9.8, 11.9, 5.0, 3.0, 1.5, 0.8]].map(fang(-1));
    const pincer = () => {
      const o = [...P("paint", hull(ARM), hull(UP), hull(LOW))], lay = (S) => (k, i, uv, h, bev = 0) => slab(faceOf(S, k, i), uv, h, { from: [9.2, S === UP ? 2.6 : S === LOW ? -2.6 : 0, (S[k].z + S[k + 1].z) / 2], bev }), on = lay(ARM);
      // bone armour on the shoulder and the lower slope: faces 3 and 5; u runs down, v aft
      for (const i of [3, 5]) {
        o.push(...P("plate", on(0, i, [0.08, 0.92, 0.0, 0.42], 0.36, 0.14), on(1, i, [0.08, 0.92, 0.02, 0.36], 0.38, 0.14), on(1, i, [0.08, 0.92, 0.39, 0.97], 0.38, 0.14), on(2, i, [0.08, 0.92, 0.02, 0.44], 0.38, 0.14), on(2, i, [0.08, 0.92, 0.48, 0.97], 0.38, 0.14), on(3, i, [0.08, 0.92, 0.03, 0.8], 0.36, 0.14)));
        o.push(...P("stripe", on(0, i, [0.04, 0.96, 0.5, 0.92], 0.46, 0.12)));
      }
      for (const S of [UP, LOW]) {
        const at = lay(S);
        o.push(...P("plate", at(0, 3, [0.06, 0.94, 0.1, 0.97], 0.26, 0.1), at(1, 3, [0.08, 0.92, 0.03, 0.96], 0.34, 0.14), at(0, 2, [0.04, 0.96, 0.05, 0.75], 0.22, 0.08)));
        // the light on the inside of each fang
        o.push(...P("dark", at(0, 0, [0.1, 0.9, 0.3, 1], 0.06), at(1, 0, [0.1, 0.9, 0, 0.98], 0.06)), ...P("glow", at(0, 0, [0.32, 0.68, 0.36, 0.98], 0.16), at(1, 0, [0.35, 0.65, 0.02, 0.96], 0.16)));
      }
      o.push(...P("dark", block(5, 1.55, 0.5, 8.9, 0, -15.1)), ...P("glow", block(4.2, 0.8, 0.3, 8.9, 0, -15.4)));
      // the slot down the flank: dark, with a line of light and conduits in it
      o.push(...P("dark", on(0, 4, [0.12, 0.88, 0.0, 1], 0.08), on(1, 4, [0.12, 0.88, 0, 1], 0.08), on(2, 4, [0.12, 0.88, 0, 1], 0.08), on(3, 4, [0.12, 0.88, 0, 0.6], 0.08)));
      o.push(...P("glow", on(0, 4, [0.4, 0.6, 0.0, 0.94], 0.2), on(1, 4, [0.42, 0.58, 0.55, 0.96], 0.2), on(2, 4, [0.42, 0.58, 0.1, 0.9], 0.2)));
      o.push(...P("metal", ...[0, 1, 2, 3, 4].map((i) => block(0.7, 2.6, 0.5, 12.75, 0, -6.8 + i * 1.4)), cyl(0.26, 9, [12.95, 0.85, 7], Z), cyl(0.26, 9, [12.95, -0.85, 7], Z)));
      // the inside of the pincer: ribs with light between them, seen from the front
      o.push(...P("dark", on(0, 0, [0.06, 0.94, 0.02, 0.98], 0.1)), ...P("glow", ...[0, 1, 2].map((i) => on(0, 0, [0.16, 0.84, 0.08 + i * 0.32, 0.22 + i * 0.32], 0.24))), ...P("metal", ...[0, 1, 2].map((i) => on(0, 0, [0.04, 0.96, 0.28 + i * 0.32, 0.36 + i * 0.32], 0.5, 0.1))));
      // decks: a barbette for each turret, machinery behind it
      for (const s of [1, -1]) {
        const y = s > 0 ? 5.6 : -5.1, z = s > 0 ? BT.z : BB.z, x = s > 0 ? BT.x : BB.x;
        o.push(...P("paint", loftY([[y - 1.6 * s, 4.7], [y + 0.35 * s, 4.1], [y + 0.7 * s, 3.7]].map(([h, r]) => [h, r, x, z]))), ...P("metal", cyl(3.45, 1.0, [x, y, z], s > 0 ? Y : nY)));
        o.push(...greeble(s > 0 ? 71 : 72, 3.4, 6.2, { at: [8.3, s > 0 ? 6.0 : -5.5, s > 0 ? -5.2 : -4.4], u: X, v: Z, n: s > 0 ? Y : nY, size: 1.5, height: 0.8, density: 0.85, lights: 0.2 }));
      }
      // tail fins, canted outwards: a tall one above, a short one below
      const fin = (s, x0, y0, x1, y1, z) => { const wing = (g, t) => solid([[x0, y0, z[0] + g, z[1] - g], [x1, y1, z[2] + g * 0.7, z[3] - g * 0.7]].map(([x, y, a, b]) => [[x - t, y, a + 1.2], [x, y, a], [x + t, y, a + 1.2], [x + t, y, b], [x - t, y, b]])); return wing(0, 0.34); };
      o.push(...P("paint", fin(1, 9.6, 3.6, 12.6, 10.2, [10, 23.5, 19.5, 27])), ...P("paint", fin(-1, 9.8, -3.6, 12.2, -7.8, [12.5, 23, 19.5, 25.6])));
      const finPlate = (q, uv, h) => [1, -1].map((d) => slab(q.map(([x, y, z]) => [x + d * 0.34, y, z]), uv, h, { from: [q[0][0], q[0][1], q[0][2]].map((v, i) => (i === 0 ? v - d * 5 : v)), bev: 0.06, sink: 0.2 }));
      const up = [[9.6, 3.6, 11.2], [9.6, 3.6, 23.5], [12.6, 10.2, 27], [12.6, 10.2, 20.7]], dn = [[9.8, -3.6, 13.7], [9.8, -3.6, 23], [12.2, -7.8, 25.6], [12.2, -7.8, 20.7]];
      o.push(...P("plate", ...finPlate(up, [0.1, 0.62, 0.34, 0.92], 0.12), ...finPlate(dn, [0.12, 0.9, 0.36, 0.9], 0.12)), ...P("stripe", ...finPlate(up, [0.68, 0.92, 0.34, 0.92], 0.14)));
      // the engine: a cowl round the pincer's end, then the bell
      o.push(...P("paint", loft([{ z: 14.5, pts: ngon(12, 3.6, EX, 0) }, { z: 19, pts: ngon(12, 4.5, EX, 0) }, { z: 26, pts: ngon(12, 4.3, EX, 0) }])), ...P("plate", along(ngon(12, 4.8, EX, 0), 19.8, 22.2)), ...P("dark", along(ngon(12, 3.9, EX, 0), 25.9, 26.9)), ...P("metal", along(ngon(12, 4.2, EX, 0), 27.0, 27.7)));
      o.push(...engine(EX, 0, EZ, p.bell, 7.5, 14));
      // what holds the pincer to the hull
      o.push(...P("metal", block(3.4, 4.2, 5, 4.9, 0, 2, 0.4), block(3.4, 4.2, 5, 4.9, 0, 14, 0.4)), ...P("paint", block(3, 5.4, 2.4, 4.9, 0, 2, 0.3), block(3, 5.4, 2.4, 4.9, 0, 14, 0.3)));
      return o;
    };
    const BT = { x: 8.6, y: 6.62, z: 2.2 }, BB = { x: 8.6, y: -6.12, z: 3.4 };
    // ── the hull between them ──
    const mid = (z, w, wt, yt, yb, ys = 1.6) => ({ z, pts: [[w, ys], [wt, yt], [-wt, yt], [-w, ys], [-w, -ys], [-wt, yb], [wt, yb], [w, -ys]] });
    const CORE = [mid(-15, 2.2, 1.7, 2.6, -2.6, 1.2), mid(-9, 3.9, 2.8, 4.5, -4.4), mid(16, 4.1, 3.0, 4.9, -4.6), mid(27, 3.1, 2.3, 3.7, -3.6, 1.4)];
    const core = () => {
      const o = [...P("paint", hull(CORE))], on = (k, i, uv, h, bev = 0) => slab(faceOf(CORE, k, i), uv, h, { from: [0, 0, (CORE[k].z + CORE[k + 1].z) / 2], bev });
      o.push(...P("plate", ...[0, 2].flatMap((i) => [on(1, i, [0.1, 0.9, 0.02, 0.3], 0.25, 0.1), on(1, i, [0.1, 0.9, 0.34, 0.62], 0.25, 0.1)]), ...[4, 6].flatMap((i) => [on(1, i, [0.1, 0.9, 0.02, 0.4], 0.25, 0.1), on(1, i, [0.1, 0.9, 0.44, 0.9], 0.25, 0.1)]), on(0, 0, [0.12, 0.9, 0.1, 0.92], 0.22, 0.1), on(0, 2, [0.1, 0.88, 0.1, 0.92], 0.22, 0.1), on(0, 4, [0.12, 0.9, 0.1, 0.92], 0.22, 0.1), on(0, 6, [0.1, 0.88, 0.1, 0.92], 0.22, 0.1)));
      // the heavy gun: a breech in the bow, a barrel in three steps with cooling rings, a hot muzzle
      o.push(...P("dark", along(ngon(8, 2.35), -16.2, -14.9)), ...P("metal", tube(1.55, 0.95, 13, [0, 0, -15], F), ...[0, 1, 2].map((i) => along(ngon(8, 1.95), -18.6 - i * 1.7, -17.8 - i * 1.7))), ...P("paint", along(ngon(8, 2.3), -24.4, -22.6)), ...P("plate", along(ngon(8, 2.1), -28.6, -26.9).cut(cyl(1.1, 4, [0, 0, -26.5], F))), ...P("hot", cyl(0.94, 0.3, [0, 0, -26.4], F), ...[0, 1, 2].map((i) => cyl(1.72, 0.7, [0, 0, -18.65 - i * 1.7], F))));
      // two rails that carry it, up and down: the small fork inside the big one
      for (const s of [1, -1]) o.push(...P("paint", solid([[-22, 0.35, 2.15, 2.75], [-8, 0.8, 2.2, 4.0]].map(([z, w, a, b]) => [[w, a * s, z], [w, b * s, z], [-w, b * s, z], [-w, a * s, z]]))), ...P("metal", block(1.1, 0.8, 1.2, 0, 2.0 * s, -20.6)));
      // the bridge: a brow that slopes to both sides, and the eyes in it
      const top = (z, w, y, wt = w * 0.72) => ({ z, pts: [[w, 4], [w, y - 0.7], [wt, y], [-wt, y], [-w, y - 0.7], [-w, 4]] }), BR = [top(-10.6, 0.7, 5.5, 0.4), top(-7.2, 3.3, 7.3, 2.5), top(2.5, 3.3, 7.3, 2.5), top(9, 2.3, 5.4, 1.7)];
      const face = (s) => [[s * 0.7, 4, -10.6], [s * 3.3, 4, -7.2], [s * 3.3, 6.6, -7.2], [s * 0.7, 4.8, -10.6]];
      const eye = (s, uv, h) => slab(face(s), uv, h, { from: [0, 5, 0], sink: 0.2 });
      o.push(...P("paint", hull(BR)), ...P("dark", ...[1, -1].map((s) => eye(s, [[0.0, 0.3], [1, 0.42], [1, 0.9], [0.0, 0.62]], 0.08))), ...P("glow", ...[1, -1].map((s) => eye(s, [[0.06, 0.36], [0.96, 0.5], [0.96, 0.84], [0.06, 0.55]], 0.22))));
      o.push(...P("plate", slab(faceOf(BR, 0, 2), [0.06, 0.94, 0.12, 0.96], 0.24, { from: [0, 4, -8], bev: 0.1 }), slab(faceOf(BR, 1, 2), [0.04, 0.96, 0.03, 0.5], 0.24, { from: [0, 4, -2], bev: 0.1 })), ...P("stripe", slab(faceOf(BR, 1, 2), [0.04, 0.96, 0.54, 0.68], 0.28, { from: [0, 4, -2], bev: 0.1 })));
      o.push(...P("metal", cyl(0.09, 4.4, [1.3, 7.1, 1], Y), cyl(0.07, 3.0, [-1.4, 7.1, 1.6], Y), block(1.8, 0.7, 2.4, 0, 7.5, 0.9, 0.15)));
      // chin: a flat pod with two quick guns
      o.push(...P("paint", hull([[-11, 1.4, -4.2, -5.0], [-7.5, 2.5, -4.0, -6.3], [3, 2.5, -4.0, -6.3], [7.5, 1.6, -4.0, -4.9]].map(([z, w, a, b]) => ({ z, pts: [[w, a], [-w, a], [-w, b + 0.5], [-w * 0.75, b], [w * 0.75, b], [w, b + 0.5]] })))));
      for (const s of [1, -1]) o.push(...P("metal", tube(0.34, 0.2, 7.5, [s * 1.45, -5.1, -8.6], F), cyl(0.5, 2.6, [s * 1.45, -5.1, -8.6], F), cyl(0.46, 0.9, [s * 1.45, -5.1, -15], F)), ...P("hot", cyl(0.2, 0.1, [s * 1.45, -5.1, -13.2], F)));
      o.push(...P("glow", block(1.3, 0.24, 0.3, 0, -5.0, -11)));
      // coolers on its back: fins that glow between the engines
      o.push(...P("heat", block(4.0, 0.7, 7.0, 0, 4.9, 14.2)), ...P("metal", ...Array.from({ length: 7 }, (_, i) => block(4.6, 1.3, 0.34, 0, 5.0, 10.7 + i * 1.18)), block(0.4, 1.4, 8.4, 2.3, 4.9, 14.2), block(0.4, 1.4, 8.4, -2.3, 4.9, 14.2)));
      o.push(...greeble(81, 4.2, 9, { at: [0, -4.6, 13.2], u: X, v: Z, n: nY, size: 1.5, height: 0.8, density: 0.85, lights: 0.2 }));
      // two small engines, one over the other
      o.push(...P("dark", along(ngon(8, 2.9), 26.9, 27.6)), ...engine(0, 1.75, 30.6, 1.5, 4, 10), ...engine(0, -1.75, 30.6, 1.5, 4, 10));
      return o;
    };
    return {
      mounts: [[BT.x, BT.y, BT.z, 1], [-BT.x, BT.y, BT.z, 1], [BB.x, BB.y, BB.z, -1], [-BB.x, BB.y, BB.z, -1]].map(([x, y, z, s]) => ({ at: [x, y, z], up: [0, s, 0] })),
      notes: {
        half: [12.9, 6, 32.5],
        drives: [{ at: [EX, 0, EZ], r: p.bell * 0.9 }, { at: [-EX, 0, EZ], r: p.bell * 0.9 }, { at: [0, 1.75, 30.6], r: 1.35 }, { at: [0, -1.75, 30.6], r: 1.35 }],
        muzzles: [[0, 0, -28.6], [1.45, -5.1, -16.1], [-1.45, -5.1, -16.1]], // the heavy gun, the two quick ones
      },
      parts: [{ id: "body", label: "Hull", make: () => { const a = pincer(); return [...core(), ...a, ...mx(a)]; } }],
    };
  },
};
