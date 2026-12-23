// carrier.js — the enemy carrier, 6.6 km. You see it from the side, fly in through a bay on its
// near flank, through its hangar, a corridor, the cargo hall and the reactor, along the machinery
// that feeds the drives, and out through a bay on the far flank.
//
// Why it looks the way it does, bow to stern:
//   bow       the fleet's fork: two jaws that carry the jump keel between them
//   hangars   the widest part: three bays a side in an armoured belt; over them the tower that
//             controls them, under them the cargo keel with its loading hatches
//   reactor   five armoured collars, a stepped dome over it and one under it, and four drums round it, one over the hall of each side chamber; right behind it the radiators that get rid of its heat
//   waist     the reaction mass for the drives, in four round tanks, hung in frames
//   drives    turbine housings, three main drives, four small ones; a bay for tenders each side
//
// Frame (one unit = one metre in the game): origin in the middle of the entry bay's mouth, +x bow,
// +y up, −z into the ship. Near flank z = 0, keel line z = −1000, far flank z = −2000. The rooms and
// the way through them are in ROUTE; hull.cut() keeps the hull out of them and
// tools/check-carrier.mjs proves that the way is clear.
import { FLEET, kit } from "./fleetlib.js";

export const KEEL = -1000;
export const TUNNEL = { w: 58, h: 38, mod: 60 };                    // the straight corridor's ribs (as in dread.js)
export const CARGO = { w: 142, deck: -50, top: 98, mod: 120 };       // half width, deck, ceiling, module length
export const ENGINE = { w: 118, h: 88, mod: 60 };                    // machinery corridor: outer half sizes
export const BAY = { w: 236, deck: -58, top: 132, skin: 44 };        // half width, deck, ceiling, thickness of the hull at the mouth
export const MOUTH = { w: 300, h: 130, y: 5 };
export const ROUTE = {
  entry: [0, 0, 0], gate: [0, 0, -660], gateRear: [0, 0, -700],
  bend1: { from: [0, 0, -700], about: [-300, 0, -700], r: 300, turn: "left", to: [-300, 0, -1000] },
  hall: { from: [-300, 0, -1000], to: [-1260, 0, -1000] },
  reactor: { at: [-1920, 0, -1000], r: 660 },
  engines: { from: [-2580, 0, -1000], to: [-3700, 0, -1000] },
  bend2: { from: [-3700, 0, -1000], about: [-3700, 0, -1300], r: 300, turn: "right", to: [-4000, 0, -1300] },
  exit: [-4000, 0, -2000],
};
/** The rooms the hull is hollow for: [x0, x1, y0, y1, z0, z1]. */
export const ROOMS = [
  [-154, 154, -64, 74, -BAY.skin - 1, 30],                            // entry mouth
  [-250, 250, -72, 146, -703, -BAY.skin],                            // hangar
  [-330, 90, -60, 60, -1090, -700],                                  // first bend
  [-1510, -300, -66, 112, KEEL - 156, KEEL + 156],                   // corridor and cargo hall
  [-3712, -2330, -98, 98, KEEL - 128, KEEL + 128],                   // machinery corridor
  [-4090, -3695, -60, 60, -1304, -910],                              // second bend
  [-4250, -3750, -72, 146, -2000 + BAY.skin, -1299],                 // exit bay
  [-4154, -3846, -64, 74, -2030, -2000 + BAY.skin + 1],              // exit mouth
];
/** The great chamber: a drum of radius r up to ±h, and over and under it a cone up to ±top, there r1 wide. The halls of its four side chambers
 *  (engine/src/sim/mission/room.ts): where, and how wide the drum over each is. */
export const CHAMBER = { at: [-1920, 0, -1000], r: 690, h: 210, top: 349, r1: 460, halls: [[-2573, -435, 160], [-1273, -436, 112], [-2364, -1700, 128], [-1310, -1539, 112]] };

export const model = {
  name: "Fleet: carrier (hull and rooms)", units: "m",
  game: { scale: 1, tolerance: 0.4, angular: 22, wear: { panel: 9, windows: 1.5, edge: 0.28, grime: 0.55, relief: 0.6 } },
  params: [{ id: "tower", label: "Tower height", group: "Hull", min: 200, max: 460, step: 10, def: 380, unit: "m" }],
  palette: () => FLEET,
  build(R, p) {
    const K = kit(R), { P, block, cyl, tube, sidePlate, chamfer, my, greeble, ngon, along, poly, rng, turned, moved } = K;
    const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], nX = [-1, 0, 0], nY = [0, -1, 0];
    const T = TUNNEL, C = { half: 66 };
    const seq = (n, f) => Array.from({ length: n }, (_, i) => f(i));
    /** A solid through sections of 3D points, all of its faces flat (a loft would give curved patches, which mesh into thousands of triangles). */
    const solid = (secs) => {
      const m = secs[0].length, f = [], sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], X3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      const face = (...q) => { q = q.filter((v, i) => Math.hypot(...sub(v, q[(i + 1) % q.length])) > 1e-4); if (q.length > 2) f.push(R.makePolygon(q)); };
      face(...secs[0]); face(...secs[secs.length - 1]);
      for (let k = 1; k < secs.length; k++) for (let i = 0; i < m; i++) {
        const j = (i + 1) % m, a = secs[k - 1][i], b = secs[k - 1][j], c = secs[k][j], d = secs[k][i], n = X3(sub(b, a), sub(c, a));
        if (Math.abs(dot(n, sub(d, a))) < 1e-3 * Math.hypot(...n)) face(a, b, c, d); else { face(a, b, c); face(a, c, d); }
      }
      return R.makeSolid(f);
    };
    /** Along x: [{ x, pts: [[z, y], …] }]; up y: [{ y, pts: [[x, z], …] }]; along z: [{ z, pts: [[x, y], …] }]. */
    const loftX = (secs) => solid(secs.map((q) => q.pts.map(([z, y]) => [q.x, y, z])));
    const loftY = (secs) => solid(secs.map((q) => q.pts.map(([x, z]) => [x, q.y, z])));
    const loftZ = (secs) => solid(secs.map((q) => q.pts.map(([x, y]) => [x, y, q.z])));
    const ball = (r, x, y, z, n = 16, k = 6) => loftY(seq(k + 1, (i) => { const a = -Math.PI / 2 + (Math.PI * (i || 0.18) * (i === k ? (k - 0.18) / k : 1)) / k; return { y: y + r * Math.sin(a), pts: ngon(n, r * Math.cos(a), x, z) }; }));
    /** A box from its limits. */
    const span = (x0, x1, y0, y1, z0, z1, c = 0) => block(x1 - x0, y1 - y0, z1 - z0, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, c);
    /** One flat face, for paint, lamps and the inner skin of a room: nobody sees their other five sides.
     *  Named by the way it looks: up / down (x, z size), right / left (z, y size), front / back (x, y size). */
    const FACE = { up: [[-1, 0, -1], [-1, 0, 1], [1, 0, 1], [1, 0, -1]], down: [[-1, 0, -1], [1, 0, -1], [1, 0, 1], [-1, 0, 1]], right: [[0, -1, -1], [0, 1, -1], [0, 1, 1], [0, -1, 1]], left: [[0, -1, -1], [0, -1, 1], [0, 1, 1], [0, 1, -1]] };
    const flat = (way, a, b, x, y, z) => R.makePolygon(FACE[way].map(([i, j, k]) => (way === "up" || way === "down" ? [x + (i * a) / 2, y, z + (k * b) / 2] : [x, y + (j * b) / 2, z + (k * a) / 2])));
    /** Mirror to the other side of a room (a lone face has to be turned over as well). */
    const mx = (ps) => ps.map((q) => { const s = q.shape.clone().mirror("YZ"); return { ...q, shape: q.shape instanceof R.Face ? R.cast(s.wrapped.Reversed()) : s }; });
    /** To the far flank. */
    const mz = (ps) => ps.map((q) => ({ ...q, shape: q.shape.clone().mirror("XY", [0, 0, KEEL]) }));
    const both = (ps) => [...ps, ...mz(ps)];
    /** A rectangle with cut corners, for loftY. */
    const deck8 = (x0, x1, hz, c, zc = KEEL) => [[x1 - c, zc + hz], [x1, zc + hz - c], [x1, zc - hz + c], [x1 - c, zc - hz], [x0 + c, zc - hz], [x0, zc - hz + c], [x0, zc + hz - c], [x0 + c, zc + hz]];
    const oct = (w, h, c) => [[w, -h + c], [w, h - c], [w - c, h], [-w + c, h], [-w, h - c], [-w, -h + c], [-w + c, -h], [w - c, -h]];
    /** A round bar from a to b, n-sided. */
    const bar = (a, b, r, n = 8) => { const d = b.map((v, i) => v - a[i]), l = Math.hypot(...d), w = d.map((v) => v / l), h = Math.abs(w[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], cr = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], u0 = cr(w, h), k = Math.hypot(...u0), u = u0.map((v) => v / k), v = cr(w, u); return solid([a, b].map((c) => seq(n, (i) => { const t = ((i + 0.5) / n) * 2 * Math.PI; return c.map((q, j) => q + r * (Math.cos(t) * u[j] + Math.sin(t) * v[j])); }))); };

    // ═══ the outside ═══════════════════════════════════════════════════════════════════════════
    // One cross-section all along: a vertical belt (bays), armour sloping in above it, a belly
    // below. The slopes keep one angle everywhere, so every face is flat.
    const UP = 1.5, DOWN = 1.9;                                          // metres inward per metre up / down
    const sec = (w, yt, y1, y2, yb) => { const a = w - (yt - y1) * UP, b = w - (y2 - yb) * DOWN; return [[KEEL + b, yb], [KEEL + w, y2], [KEEL + w, y1], [KEEL + a, yt], [KEEL - a, yt], [KEEL - w, y1], [KEEL - w, y2], [KEEL - b, yb]]; };
    const S0 = [1000, 330, 170, -115, -300];
    /** Armour on the near side's upper slope: from t0 to t1 of the way up, d thick. */
    const slope = (x0, x1, t0, t1, d, A = S0, B = A) => { const q = ([w, yt, y1]) => { const h = yt - y1, n = [1, UP].map((v) => (v / Math.hypot(1, UP)) * d), at = (t) => [KEEL + w - h * UP * t, y1 + h * t]; const a = at(t0), b = at(t1); return [[a[0] - n[0], a[1] - n[1]], [a[0] + n[0], a[1] + n[1]], [b[0] + n[0], b[1] + n[1]], [b[0] - n[0], b[1] - n[1]]]; }; return loftX([{ x: x0, pts: q(A) }, { x: x1, pts: q(B) }]); };

    // a bay in the near flank: frame, and either closed doors or an open mouth
    const bay = (xc, n, open) => {
      const o = [], y = MOUTH.y;
      o.push(...P("paint", chamfer(block(380, 204, 34, xc, y, -11), 5).cut(block(308, 138, 80, xc, y, 0))));
      o.push(...P("plate", chamfer(block(340, 20, 12, xc, y + 84, 6), 3), chamfer(block(340, 20, 12, xc, y - 84, 6), 3), ...[-1, 1].map((s) => block(20, 120, 12, xc + s * 170, y, 6))));
      o.push(...P("stripe", ...seq(n, (i) => block(12, 40, 3, xc - 174 + i * 22, 141, 1)), ...[-1, 1].flatMap((s) => [-1, 1].map((q) => block(23, 14, 18, xc + s * 170, y + q * 46, 6)))));
      if (open) {
        // door halves drawn back into the hull: their striped lips stand out of the slots
        for (const s of [-1, 1]) o.push(...P("plate", block(306, 4, 12, xc, y + s * 67, -30)), ...P("stripe", ...seq(6, (i) => block(25, 3, 12.6, xc - 137.5 + i * 55, y + s * 66.8, -30))), ...P("dark", block(306, 3, 18, xc, y + s * 68.4, -30)));
        // guide lights: a line of light round the mouth, bars that lead in, and the approach row below
        o.push(...P("glow", ...[-1, 1].flatMap((s) => [block(312, 3.4, 2.4, xc, y + s * 71, 6.5), block(3.4, 138, 2.4, xc + s * 156, y, 6.5), ...[0, 1, 2].map((i) => block(1.2, 100, 2, xc + s * 153.5, y, 0 - i * 9))])));
        for (const s of [-1, 1]) for (let i = 0; i < 4; i++) o.push(...P("glow", block(30 - i * 6, 3, 2, xc + s * (30 + i * 38), y - 108, 1)));
      } else for (const s of [-1, 1]) {
        o.push(...P("plate", block(308, 68, 10, xc, y + s * 35, -20)), ...P("paint", ...seq(5, (i) => block(11, 56, 8, xc - 120 + i * 60, y + s * 39, -13))), ...P("stripe", block(306, 7, 13, xc, y + s * 5, -18)));
      }
      return o;
    };
    // a flak battery: a barbette in the armour, a low armoured house, four barrels
    const FLAK = [300, -240, -720, -1240, -3620, -4260];
    const battery = (x, y, z, up) => {
      const s = up ? 1 : -1, o = [];
      o.push(...P("metal", loftY([y - 6, y + 9].map((q) => ({ y: q, pts: ngon(8, 30, x, z) })))), ...P("paint", chamfer(block(46, 18, 40, x, y + 17 * s, z - 2), 5)), ...P("plate", block(38, 14, 20, x, y + 18 * s, z + 14)));
      o.push(...P("metal", ...[-10, 10].map((q) => block(8, 4, 48, x + q, y + 20 * s, z + 38).rotate(-32 * s, [x, y + 20 * s, z + 14], X))));
      return o;
    };

    // rooms are cut one after the other: they overlap, and one boolean with overlapping tools is not valid
    const roomy = loftY([[-CHAMBER.top, CHAMBER.r1], [-CHAMBER.h, CHAMBER.r], [CHAMBER.h, CHAMBER.r], [CHAMBER.top, CHAMBER.r1]].map(([y, r]) => ({ y, pts: ngon(36, r / Math.cos(Math.PI / 36), CHAMBER.at[0], CHAMBER.at[2]) })));
    const hollow = (shape) => [...ROOMS.map((r) => span(...r)), roomy].reduce((q, t) => q.cut(t), shape);
    // what lies on a hull face stands at least 2 m proud of it: the player's near plane cannot tell less apart from 4 km
    const BLOCK = [980, 358, 170, -105, -358];                        // the reactor: higher and deeper than the hull before it
    const hull = () => {
      const o = [], near = [];
      const S = (x, s) => ({ x, pts: sec(...s) });
      // ── the body: hangar block, reactor, waist core, drive block ──
      o.push(...P("paint",
        hollow(loftX([S(-1500, S0), S(420, S0)])),
        hollow(loftX([S(-2680, BLOCK), S(-1370, BLOCK)])),
        hollow(loftX([S(-3480, [520, 236, 120, -100, -210]), S(-2390, [520, 236, 120, -100, -210])])),
        hollow(loftX([S(-4420, [1000, 350, 170, -115, -320]), S(-3700, [1000, 350, 170, -115, -320]), S(-3440, [1000, 236, 170, -115, -210])]))));

      // ── the bow: two jaws, the jump keel between them ──
      const UA = [1000, 330, 170], UC = [170, 118, 82];
      const jaw = ([w, yt, y1], yb) => { const a = w - (yt - y1) * UP; return [[KEEL + w - 26, yb], [KEEL + w, yb + 20], [KEEL + w, y1], [KEEL + a, yt], [KEEL - a, yt], [KEEL - w, y1], [KEEL - w, yb + 20], [KEEL - w + 26, yb]]; };
      const low = (w, y2, yb, yt) => { const b = w - (y2 - yb) * DOWN; return [[KEEL + b, yb], [KEEL + w, y2], [KEEL + w, yt - 16], [KEEL + w - 26, yt], [KEEL - w + 26, yt], [KEEL - w, yt - 16], [KEEL - w, y2], [KEEL - b, yb]]; };
      o.push(...P("paint", loftX([{ x: 420, pts: jaw(UA, 56) }, { x: 1700, pts: jaw(UC, 58) }]), loftX([{ x: 420, pts: low(1000, -115, -300, -56) }, { x: 1300, pts: low(420, -84, -146, -56) }])));
      o.push(...P("paint", loftX([{ x: 418, pts: [[KEEL - 930, -58], [KEEL + 930, -58], [KEEL + 930, 58], [KEEL - 930, 58]] }, { x: 640, pts: [[KEEL - 700, -58], [KEEL + 700, -58], [KEEL + 700, 58], [KEEL - 700, 58]] }])));
      o.push(...P("metal", tube(30, 17, 900, [600, 0, KEEL], X)), ...P("paint", ...seq(5, (i) => along(ngon(8, 46), -14, 14).rotate(90, [0, 0, 0], Y).translate(740 + i * 160, 0, KEEL)), ...seq(5, (i) => block(16, 122, 22, 740 + i * 160, 0, KEEL))));
      o.push(...P("glow", ...seq(4, (i) => turnX([[800 + i * 160, 36], [840 + i * 160, 36]], 10, 0, KEEL))));
      // bone armour on the upper jaw
      const J = (x) => UA.map((v, i) => v + ((UC[i] - v) * (x - 420)) / 1280);
      near.push(...P("plate", slope(450, 890, 0.1, 0.9, 10, J(450), J(890)), slope(920, 1290, 0.1, 0.9, 9, J(920), J(1290)), slope(1320, 1640, 0.12, 0.88, 7, J(1320), J(1640))));
      // the deck: a spine from the tower to the bow, lift hatches over the hangars
      const spine = (x, w, d = 16) => { const y = J(Math.max(420, x))[1]; return { x, pts: [[KEEL - w, y - 8], [KEEL + w, y - 8], [KEEL + w * 0.8, y + d], [KEEL - w * 0.8, y + d]] }; };
      o.push(...P("plate", loftX([spine(-500, 120), spine(420, 100), spine(1480, 40, 10)])));
      for (const x of [0, -480]) near.push(...P("metal", block(250, 6, 250, x + 60, 331, -520)), ...P("paint", block(112, 10, 230, x, 332, -520), block(112, 10, 230, x + 120, 332, -520)), ...P("stripe", block(250, 7, 12, x + 60, 332, -388)));

      // ── the flank: armour, pilasters, bays, guns ──
      const top = [[60, 400], [-420, 40], [-900, -440], [-1470, -920]];
      top.forEach(([a, b], i) => near.push(...P("plate", chamfer(slope(a, b, 0.08, 0.92, 11), 3)), ...P("stripe", i === 0 ? slope(a + 30, a + 64, 0.1, 0.9, 15) : slope(b - 40, b - 20, 0.1, 0.9, 15))));
      for (const x of [300, -240, -720, -1240]) near.push(...P("paint", block(44, 268, 26, x, 27, -4)), ...P("metal", block(14, 268, 30, x, 27, -4)));
      near.push(...P("metal", span(-1500, 420, 158, 166, -6, 6), span(-1500, 420, -112, -106, -6, 6)));
      for (const x of [300, -240, -720, -1240]) near.push(...battery(x, 204, -58, true));
      // belly: long keel plates
      near.push(...P("plate", ...[[-60, 400], [-560, -100], [-1060, -600]].map(([a, b]) => plateDown(a, b, 0.35, 0.85, 7))));

      // ── the reactor's five collars ──
      for (let i = 0; i < 5; i++) {
        const x1 = -1504 - i * 224, x0 = x1 - 200, b = [1030, 408, 174, -118, -398];
        const ring = loftX([S(x0, b), S(x1, b)]), inner = sec(962, 351, 168, -103, -351);
        o.push(...P("plate", chamfer(ring, 9).cut(loftX([{ x: x0 - 20, pts: inner }, { x: x1 + 20, pts: inner }]))));
        near.push(...P("stripe", block(16, 150, 3, x1 - 34, 27, 31)));
        if (i < 4) near.push(...P("glow", block(6, 240, 4, x0 - 12, 27, -18)));
      }
      // ── over and under the great chamber a stepped dome with a ring of light; over the hall of each side chamber a drum of its own that
      //    breaks through the deck and the belly; on the flank, the round heads of the pair on that side ──
      const round = (x, z, secs, n) => loftY(secs.map(([y, r]) => ({ y, pts: ngon(n, r, x, z) }))), dome = (q) => (y, r) => [q > 0 ? y : -y, r], up = (q, l) => (q > 0 ? l : [...l].reverse());
      for (const q of [1, -1]) { const d = dome(q), y0 = 350, c = (...l) => round(CHAMBER.at[0], KEEL, up(q, l.map(([y, r]) => d(y + y0, r))), 24);
        o.push(...P("paint", c([0, 484], [92, 462], [118, 410], [150, 396], [182, 300])), ...P("plate", c([76, 478], [98, 474], [104, 458]), ...(q > 0 ? [c([134, 414], [160, 404], [164, 392]), c([180, 250], [196, 226])] : [])), ...P("glow", c([110, 440], [122, 436]), c([172, 356], [178, 350])), ...P("hot", c([195, 60], [201, 54])));
        if (q > 0) for (let i = 0; i < 8; i++) o.push(...P("plate", block(40, 26, 128, 0, d(y0 + 128, 0)[0], 420).rotate(i * 45 + 22.5, [0, 0, 0], Y).translate(CHAMBER.at[0], 0, KEEL))); }
      for (const [x, z, r] of CHAMBER.halls) {
        const k = r / 160, dr = (secs, n = 14) => round(x, z, secs.map(([y, q]) => [y, q * k]), n), t = r > 130 ? 456 : 440;
        o.push(...P("paint", dr([[-t + 20, 136], [-t + 40, 160], [t - 26, 160], [t, 138]])), ...P("plate", dr([[t - 100, 170], [t - 60, 170], [t - 52, 163]]), dr([[-t + 60, 163], [-t + 68, 170], [-t + 104, 170]])), ...P("glow", dr([[t - 44, 164], [t - 36, 164]])));
        o.push(...P("metal", dr([[t - 2, 94], [t + 14, 82]], 12)), ...P("plate", dr([[t + 12, 62], [t + 30, 46]], 12)), ...P("hot", dr([[t + 29, 20], [t + 36, 17]], 12)), ...seq(6, (i) => P("plate", block(22 * k, 16, 72 * k, 0, t, 104 * k)).map((q) => ({ ...q, shape: q.shape.rotate(i * 60 + 15, [0, 0, 0], Y).translate(x, 0, z) }))).flat());
      }
      for (const [x, k] of [[-1450, 0.7], [-2480, 1]]) {
        const hd = (secs, n = 14) => loftZ(secs.map(([zz, r]) => ({ z: zz, pts: ngon(n, r * k, x, 27) })));
        near.push(...P("paint", hd([[-30, 124], [30, 124], [44, 108]])), ...P("metal", hd([[43, 84], [54, 74]])), ...P("plate", hd([[53, 52], [62, 40]])), ...P("glow", hd([[43.5, 98], [46.5, 98]]).cut(hd([[40, 90], [50, 90]]))), ...P("hot", hd([[61, 17], [65, 14]], 12)), ...seq(6, (i) => P("plate", block(20 * k, 34 * k, 10, 0, 108 * k, 36)).map((q) => ({ ...q, shape: q.shape.rotate(i * 60, [0, 0, 0], Z).translate(x, 27, 0) }))).flat());
      }

      // ── the waist: tanks in frames, the belt that ties bow and stern together ──
      for (let i = 2; i < 4; i++) {
        const x = -2250 - i * 330;
        near.push(...P("plate", ball(176, x, 6, -240)), ...P("metal", loftY([-184, 196].map((y) => ({ y, pts: ngon(8, 44, x, -240) })))));
        near.push(...P("metal", block(30, 30, 160, x, 134, -430)));
      }
      const rib = [[-1000 + 480, -196], [-150, -196], [-20, -120], [-20, 130], [-150, 206], [-1000 + 480, 226]];
      for (let i = 2; i < 5; i++) { const x = -2085 - i * 330; near.push(...P("paint", sidePlate(rib, 34, x))); }
      near.push(...P("paint", chamfer(span(-3500, -2610, -44, 52, -40, -4), 6)), ...seq(2, (i) => P("plate", block(284, 60, 12, -2910 - i * 330, 4, -4))).flat(), ...P("stripe", ...seq(3, (i) => block(16, 64, 18, -2700 - i * 330, 4, -4))));

      // ── radiators: two sails above, two below; the coolant glows in the header at their foot ──
      const sail = (k, z, t) => {
        const [y0, y1, a, b, c, d] = k, n = 9, out = [];
        out.push(...P("paint", along([[a, y0], [d, y0], [c, y1], [b, y1]], z - t / 2, z + t / 2)));
        const at = (u, v) => { const xa = a + (b - a) * v, xd = d + (c - d) * v; return [xa + (xd - xa) * u, y0 + (y1 - y0) * v]; };
        out.push(...P("dark", along([at(0.06, 0.08), at(0.97, 0.08), at(0.97, 0.94), at(0.06, 0.94)], z - t / 2 - 4, z + t / 2 + 4)));
        for (let i = 0; i < n; i++) { const u0 = 0.08 + (i / n) * 0.9, u1 = u0 + 0.05; out.push(...P("metal", along([at(u0, 0.08), at(u1, 0.08), at(u1, 0.94), at(u0, 0.94)], z - t / 2 - 9, z + t / 2 + 9))); }
        out.push(...P("glow", along([at(0.06, 0.035), at(0.97, 0.035), at(0.97, 0.06), at(0.06, 0.06)], z - t / 2 - 4, z + t / 2 + 4)));
        const e = Math.sign(y1 - y0) * 9;
        out.push(...P("plate", along([[b - 14, y1 - e], [c + 14, y1 - e], [c + 14, y1 + e], [b - 14, y1 + e]], z - t, z + t), along([[a - 4, y0], [a + 26, y0], [b + 26, y1], [b - 4, y1]], z - t * 0.8, z + t * 0.8)));
        return out;
      };
      near.push(...sail([226, 640, -2760, -2960, -3440, -3340], -690, 20), ...sail([-200, -430, -2760, -2900, -3240, -3190], -690, 18));

      // ── dorsal trunk: coolant from the reactor to the drives ──
      o.push(...P("paint", chamfer(span(-3560, -2610, 230, 286, KEEL - 110, KEEL + 110), 14)), ...P("metal", ...[-150, -128, 128, 150].map((z) => bar([-3480, 246, KEEL + z], [-2610, 246, KEEL + z], 13))), ...P("plate", ...seq(3, (i) => block(60, 40, 350, -2760 - i * 270, 244, KEEL))));

      // ── the drive block: turbine housings over the drives, a bay for the tenders ──
      const hump = (z, yb, s) => { const q = (x, hw, h) => ({ x, pts: [[z - hw, yb], [z + hw, yb], [z + hw * 0.72, yb + h * s], [z - hw * 0.72, yb + h * s]] }); return loftX([q(-4600, 210, 74), q(-3860, 210, 74), q(-3680, 150, 4)]); };
      o.push(...P("paint", hump(KEEL, 346, 1), hump(KEEL, -316, -1)), ...P("plate", chamfer(block(560, 14, 250, -4240, 420, KEEL), 4)));
      near.push(...P("paint", hump(KEEL + 560, 346, 1), hump(KEEL + 440, -316, -1)), ...P("plate", chamfer(block(560, 14, 250, -4240, 420, KEEL + 560), 4)));
      near.push(...P("dark", ...seq(5, (i) => block(40, 30, 303, -4040 - i * 90, 402, KEEL + 560))));
      near.push(...P("plate", chamfer(slope(-3730, -3480, 0.2, 0.92, 10, [1000, 350, 170], [1000, 262, 170]), 2), chamfer(slope(-4060, -3750, 0.08, 0.92, 11, [1000, 350, 170]), 3), chamfer(slope(-4400, -4080, 0.08, 0.92, 11, [1000, 350, 170]), 3)), ...P("stripe", slope(-4380, -4346, 0.1, 0.9, 15, [1000, 350, 170])));
      for (const x of [-3620, -4260]) near.push(...P("paint", block(44, 268, 26, x, 27, -4)), ...P("metal", block(14, 268, 30, x, 27, -4)), ...battery(x, 204, -58, true));
      near.push(...P("metal", span(-4420, -3440, 158, 166, -6, 6), span(-4420, -3440, -112, -106, -6, 6)));

      // ── the tower, over the bays it controls ──
      const h = p.tower, y0 = 330, yd = 424, yb = yd + h * 0.62, yt = yb + 84;
      o.push(...P("paint", loftY([{ y: y0 - 4, pts: deck8(-1418, -330, 430, 60) }, { y: yd, pts: deck8(-1384, -520, 330, 50) }]), loftY([{ y: yd - 2, pts: deck8(-1330, -900, 150, 34) }, { y: yb, pts: deck8(-1290, -1040, 100, 30) }])));
      o.push(...P("paint", loftY([{ y: yb - 2, pts: deck8(-1300, -1030, 130, 24) }, { y: yb + 30, pts: deck8(-1330, -940, 290, 40) }, { y: yt, pts: deck8(-1330, -960, 280, 40) }])));
      o.push(...P("plate", chamfer(loftY([{ y: yt - 2, pts: deck8(-1345, -930, 296, 40) }, { y: yt + 16, pts: deck8(-1345, -950, 286, 40) }]), 4), loftY([{ y: yd + 40, pts: deck8(-1345, -905, 160, 34) }, { y: yd + 90, pts: deck8(-1335, -940, 150, 34) }])));
      o.push(...P("dark", loftY([{ y: yb + 44, pts: deck8(-1300, -944, 291, 40) }, { y: yb + 64, pts: deck8(-1300, -950, 288, 40) }])), ...P("glow", ...seq(9, (i) => block(6, 13, 40, -944, yb + 54, KEEL - 216 + i * 54))));
      near.push(...P("glow", ...seq(5, (i) => block(40, 13, 6, -1010 - i * 58, yb + 54, KEEL + 288))));
      // its masts: a fork again, the traffic beacon in it, two search arrays
      for (const s of [-1, 1]) o.push(...P("paint", along([[-1260, yt + 14], [-1170, yt + 14], [-1215, yt + 175], [-1245, yt + 175]], KEEL + s * 46 - 7, KEEL + s * 46 + 7)));
      o.push(...P("hot", cyl(9, 92, [-1228, yt + 120, KEEL - 46], Z)), ...P("metal", cyl(4, 150, [-1050, yt + 10, KEEL + 190], Y), cyl(4, 110, [-1080, yt + 10, KEEL - 190], Y)), ...P("plate", chamfer(block(14, 46, 150, -1040, yt + 46, KEEL), 4)));
      near.push(...P("metal", ...seq(4, (i) => block(120, 26, 90, -700 - i * 170, yd + 11, KEEL + 220 - (i % 2) * 40))));
      // deckhouse edge light and the flight controllers' gallery facing the bays
      near.push(...P("dark", block(620, 16, 10, -960, 384, KEEL + 376)), ...P("glow", ...seq(10, (i) => block(38, 8, 11, -690 - i * 60, 384, KEEL + 377))));

      // ── the cargo keel: hatches to load the hall above it ──
      o.push(...P("paint", loftX([{ x: -1370, pts: keel(250, -432) }, { x: -260, pts: keel(250, -432) }, { x: -80, pts: keel(250, -306) }])), ...P("plate", chamfer(block(1100, 12, 300, -840, -434, KEEL), 4)));
      near.push(...seq(4, (i) => [...P("plate", block(210, 84, 12, -430 - i * 270, -362, KEEL + 236).rotate(-14, [0, -362, KEEL + 236], X)), ...P("stripe", block(210, 7, 13, -430 - i * 270, -326, KEEL + 247))]).flat());
      const only = (list) => list.flatMap(([x, n, open]) => bay(x, n, open));
      return [...o, ...both(near), ...only([[0, 1, true], [-480, 2, false], [-960, 3, false], [-4000, 4, false]]), ...mz(only([[0, 1, false], [-480, 2, false], [-960, 3, false], [-4000, 4, true]]))];
    };
    const keel = (hw, y) => [[KEEL + hw, -296], [KEEL + hw - 40, y], [KEEL - hw + 40, y], [KEEL - hw, -296]];
    const plateDown = (x0, x1, t0, t1, d) => { const at = (t) => [KEEL + 1000 - 185 * DOWN * t, -115 - 185 * t], n = [1, -DOWN].map((v) => (v / Math.hypot(1, DOWN)) * d), a = at(t0), b = at(t1); return loftX([x0, x1].map((x) => ({ x, pts: [[a[0] - n[0], a[1] - n[1]], [a[0] + n[0], a[1] + n[1]], [b[0] + n[0], b[1] + n[1]], [b[0] - n[0], b[1] - n[1]]] }))); };
    // ═══ the drives ════════════════════════════════════════════════════════════════════════════
    // rings along x: [[x, r], …]
    const turnX = (ps, n, y, z, a0) => loftX(ps.map(([x, r]) => ({ x, pts: ngon(n, r, z, y, a0) })));
    const DRIVE = { x: -4900, y: 5, z: [KEEL + 560, KEEL, KEEL - 560], r: 256 };
    const SMALL = [[190, 280], [190, -280], [-180, 280], [-180, -280]];
    const drives = () => {
      const o = [], n = 26;
      for (const z of DRIVE.z) {
        const y = DRIVE.y;
        // the bell: a thick neck, a flare, a rolled lip; inside it the throat and the injector's face
        const outer = turnX([[-4900, 268], [-4884, 278], [-4862, 262], [-4740, 232], [-4620, 184], [-4545, 150], [-4470, 150]], n, y, z), bore = turnX([[-4901, 256], [-4740, 216], [-4620, 158], [-4550, 96], [-4500, 122], [-4488, 122]], n, y, z);
        o.push(...P("metal", outer.cut(bore)), ...P("paint", turnX([[-4545, 196], [-4520, 226], [-4400, 236]], 20, y, z).cut(turnX([[-4560, 150], [-4470, 150]], n, y, z))));
        o.push(...P("hot", turnX([[-4499, 118], [-4494, 118]], 20, y, z)), ...P("dark", ...seq(7, (i) => { const a = (i / 7) * 2 * Math.PI; return turnX([[-4512, 17], [-4494, 25]], 8, y + Math.sin(a) * 74, z + Math.cos(a) * 74); })), ...P("metal", turnX([[-4660, 5], [-4600, 26], [-4494, 40]], 14, y, z)));
        // stringers down the flare, and the rams that swing the bell
        for (let i = 0; i < 10; i++) { const a = ((i + 0.5) / 10) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), q = (r, h, w) => [[-w, r - 6], [w, r - 6], [w, r + h], [-w, r + h]].map(([t, k]) => [z + c * k - s * t, y + s * k + c * t]); o.push(...P("paint", loftX([{ x: -4860, pts: q(262, 5, 5) }, { x: -4740, pts: q(232, 14, 7) }, { x: -4620, pts: q(184, 16, 7) }, { x: -4530, pts: q(150, 12, 7) }]))); }
        for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) o.push(...P("metal", bar([-4410, y + a * 215, z + b * 172], [-4640, y + a * 150, z + b * 130], 11)), ...P("plate", bar([-4410, y + a * 215, z + b * 172], [-4500, y + a * 189.6, z + b * 155.6], 19)));
      }
      for (const [y, dz] of SMALL) { const z = KEEL + dz; o.push(...P("metal", turnX([[-4540, 62], [-4470, 44], [-4415, 50]], 16, y, z).cut(turnX([[-4541, 54], [-4470, 30], [-4452, 30]], 16, y, z))), ...P("hot", turnX([[-4462, 30], [-4456, 30]], 12, y, z)), ...P("paint", turnX([[-4440, 66], [-4412, 72]], 16, y, z).cut(turnX([[-4445, 46], [-4405, 46]], 16, y, z)))); }
      return o;
    };

    // ═══ the rooms ═════════════════════════════════════════════════════════════════════════════
    // A fighter on its cradle: the interceptor's shape in few faces. Nose to −z at the origin, then turned and moved.
    const fighter = (x, y, z, deg, k = 0.7) => {
      const blade = (s) => [[13, 2], [16, 12], [-4, 10], [-23, 6], [-7, 2]].map(([a, b]) => [a * k, b * s * k]);
      const q = [...P("plate", sidePlate(blade(1), 1.9 * k), sidePlate(blade(-0.72), 1.9 * k)), ...P("paint", block(4.8 * k, 5 * k, 24 * k, 0, 0, 3 * k), block(15 * k, 1.4 * k, 8 * k, 0, 0, 7 * k)), ...P("glow", R.makePolygon([[-1.5, -0.5], [-1.5, 0.5], [1.5, 0.5], [1.5, -0.5]].map(([a, b]) => [a * k, b * k, -9.2 * k])))];
      return moved(turned(q, deg, [0, 0, 0], Y), x, y, z);
    };
    const B = BAY, LEVEL = 14; // the upper gallery's floor starts here
    /** Everything between two frames on the right (+x), its middle at z = 0. */
    const cradles = (y, n, seed) => { const o = [], r = rng(seed), d = 104 / n;
      // each hangs by its tail from an arm on a post; an empty arm shows its clamp
      for (let i = 0; i < n; i++) { const z = -52 + d * (i + 0.5); if (r() < 0.1) o.push(...P("stripe", block(5, 7, 9, 196, y, z))); else o.push(...fighter(183, y, z, 90)); o.push(...P("metal", block(40, 4, 4, 215, y, z), block(6, y > 0 ? 64 : 71, 7, 216, y > 0 ? 52 : -22, z))); }
      return [...o, ...P("glow", flat("left", 96, 1.2, 235.6, y + 13, 0))]; };
    const LAUNCH = { y: -22, x: 146, dir: [-Math.cos(0.62), 0, Math.sin(0.62)], at: [26, -30] };
    const launch = () => { const o = [], d = LAUNCH.dir;
      o.push(...P("paint", block(44, 70, 108, 216, -22, 0)), ...P("metal", block(6, 60, 100, 193, -22, 0)));
      const deg = 90 - (0.62 * 180) / Math.PI;                      // −z turned to point out of the wall
      for (const z of LAUNCH.at) {
        const put = (ps) => moved(turned(ps, 180 - deg, [0, 0, 0], Y), LAUNCH.x, LAUNCH.y, z); // built facing −z, mouth at the origin
        o.push(...put([
          ...P("paint", loftZ([{ z: 0, pts: ngon(8, 24) }, { z: 78, pts: ngon(8, 25) }]).cut(loftZ([{ z: -1, pts: ngon(8, 17) }, { z: 62, pts: ngon(8, 17) }]))),
          ...P("plate", loftZ([{ z: 10, pts: ngon(8, 27.5) }, { z: 24, pts: ngon(8, 27.5) }]).cut(loftZ([{ z: 9, pts: ngon(8, 24) }, { z: 25, pts: ngon(8, 24) }]))),
          ...P("dark", R.makePolygon(ngon(8, 17.2).map(([a, b]) => [a, b, 60]).reverse())), ...P("stripe", block(26, 3, 1, 0, 0, 59.4), block(3, 26, 1, 0, 0, 59.4)),
          ...P("metal", block(8, 2.4, 60, 0, -14.6, 31)), ...P("glow", ...[-1, 1].map((s) => block(0.8, 1.2, 52, s * 15.3, 4, 30))),
        ]));
      }
      return o; };
    /** Munitions and spares in racks. */
    const stores = (seed, y0, h, n = 4) => { const o = [], r = rng(seed), tiers = Math.floor(h / 20), w = 104 / n;
      for (let i = 0; i <= n; i++) o.push(...P("paint", block(3, h, 3, 172, y0 + h / 2, -52 + i * w)));
      for (let k = 0; k < tiers; k++) { o.push(...P("metal", block(60, 1.6, 106, 200, y0 + k * 20 + 0.8, 0))); for (let i = 0; i < n; i++) { if (r() < 0.2) continue; const f = r(), z = -52 + w * (i + 0.5); o.push(...P(f < 0.4 ? "plate" : f < 0.75 ? "paint" : f < 0.88 ? "stripe" : "metal", block(34, 14 - (f > 0.6 ? 4 : 0), w - 7, 192, y0 + k * 20 + 8.6 - (f > 0.6 ? 2 : 0), z))); } }
      return o; };
    const tanks = () => { const o = [...P("metal", block(50, 6, 108, 206, B.deck + 3, 0))];
      for (const z of [-36, 0, 36]) o.push(...P("plate", loftY([{ y: -54, pts: ngon(8, 13, 202, z) }, { y: -48, pts: ngon(8, 16, 202, z) }, { y: -6, pts: ngon(8, 16, 202, z) }, { y: 2, pts: ngon(8, 9, 202, z) }])), ...P("stripe", loftY([-22, -16].map((y) => ({ y, pts: ngon(8, 16.5, 202, z) })))), ...P("metal", block(3, 16, 3, 202, 8, z), block(10, 5, 5, 183, -46, z)));
      return [...o, ...P("metal", block(4, 4, 104, 202, 9, 0), block(4, 4, 104, 182, -46, 0))]; };
    /** A cabin with people in it: a box cut open behind its windows, a lit back wall, desks. Looks to −x. */
    const cabin = (y0, h, z0, z1, x0 = 164) => { const o = [], zc = (z0 + z1) / 2, L = z1 - z0, n = Math.round(L / 11);
      o.push(...P("paint", span(x0, 236, y0, y0 + h, z0, z1).cut(span(x0 - 1, x0 + 34, y0 + h * 0.34, y0 + h * 0.8, z0 + 4, z1 - 4))), ...P("plate", chamfer(block(12, 4, L + 6, x0 + 3, y0 + h + 1, zc), 1), block(5, h * 0.2, L - 10, x0 - 0.5, y0 + h * 0.13, zc)));
      o.push(...P("glow", block(1, h * 0.12, L - 20, x0 + 33, y0 + h * 0.68, zc)), ...P("metal", ...seq(n + 1, (i) => block(1.6, h * 0.5, 1.4, x0 + 1.2, y0 + h * 0.57, z0 + 5 + (i * (L - 10)) / n)), block(7, h * 0.18, L - 14, x0 + 9, y0 + h * 0.42, zc)), ...P("dark", block(1, h * 0.46, L - 9, x0 + 33.6, y0 + h * 0.57, zc)));
      return o; };
    const gallery = () => [...P("paint", block(84, 6, 120, 196, LEVEL + 3, 0)), ...P("stripe", flat("left", 116, 3.4, 153.8, LEVEL + 4, 0)), ...P("glow", flat("down", 2, 100, 160, LEVEL - 0.1, 0)), ...P("metal", block(0.7, 0.7, 116, 155, LEVEL + 13, 0), block(0.7, 0.7, 116, 155, LEVEL + 9, 0))];
    const pipes = () => [...P("metal", block(6, 6, 120, 230, 118, 0))];
    /** The frame that carries the room, middle at z = 0. */
    const portal = () => [...P("paint", along(oct(B.w + 3, 98, 6).map(([x, y]) => [x, y + 37]), -6, 6).cut(along([[208, -70], [214, -10], [208, 60], [160, 108], [-160, 108], [-208, 60], [-214, -10], [-208, -70]], -9, 9))),
      ...P("plate", ...[-1, 1].map((s) => block(6, 50, 15, s * 211, -30, 0)), block(200, 5, 15, 0, 109, 0)), ...P("glow", ...[-1, 1].map((s) => flat(s > 0 ? "left" : "right", 3, 34, s * 207.6, -30, 0)))];
    const shell = (z0, z1) => { const w = B.w, o = [];
      { const m = (z0 + z1) / 2, l = z1 - z0, hh = B.top - B.deck, my0 = (B.top + B.deck) / 2; o.push(...P("paint", flat("up", 2 * w, l, 0, B.deck, m), flat("down", 2 * w, l, 0, B.top, m), flat("left", l, hh, w, my0, m), flat("right", l, hh, -w, my0, m))); }
      const zc = (z0 + z1) / 2, L = z1 - z0;
      // lamps in the ceiling, the crane's runway, ducts
      for (const s of [-1, 1]) o.push(...P("metal", block(9, 12, L, s * 116, 100, zc), block(18, 14, L, s * 24, 126, zc)), ...P("stripe", block(9.4, 2, L, s * 116, 95, zc)));
      return o; };
    const lampRow = (z) => [-1, 1].flatMap((s) => [...P("metal", block(20, 5, 84, s * 72, 129, z)), ...P("glow", flat("down", 11, 78, s * 72, 126.3, z))]);
    /** The flight deck: two launch slots, lane edges, a centre line that leads in, the lift. */
    const lane = (z0, z1, lifts) => { const o = [], L = z1 - z0, zc = (z0 + z1) / 2, y = B.deck, n = Math.floor(L / 60);
      for (const s of [-1, 1]) o.push(...P("dark", flat("up", 9, L - 60, s * 58, y + 0.2, zc)), ...P("metal", block(1.6, 1, L - 60, s * 53.4, y + 0.4, zc), block(1.6, 1, L - 60, s * 62.6, y + 0.4, zc)), ...P("stripe", flat("up", 3, L - 8, s * 127, y + 0.2, zc)), ...P("glow", ...seq(n, (i) => flat("up", 1.6, 22, s * 118, y + 0.3, z1 - 30 - i * 60))));
      o.push(...P("plate", ...seq(n, (i) => flat("up", 2.4, 26, 0, y + 0.2, z1 - 30 - i * 60))));
      for (const z of lifts) o.push(...P("metal", block(84, 1, 84, 0, y + 0.3, z)), ...P("paint", block(76, 1.4, 76, 0, y + 0.3, z)), ...P("stripe", ...[-1, 1].flatMap((s) => [flat("up", 70, 2.4, 0, y + 1.2, z + s * 34), flat("up", 2.4, 65.6, s * 33.8, y + 1.2, z)])));
      return o; };
    /** The overhead crane, with what hangs from it (all of it above +64). */
    const crane = (z, load) => [...P("paint", block(224, 9, 20, 0, 110, z)), ...P("plate", block(26, 9, 30, -36, 113, z)), ...P("stripe", block(26.4, 2, 30.4, -36, 111, z)), ...P("metal", block(1.2, 20, 1.2, -36, 100, z - 6), block(1.2, 20, 1.2, -36, 100, z + 6), block(9, 3, 20, -36, 90, z)), ...(load ? fighter(-36, 84, z, 40) : [])];
    const place = (list, z0, pitch) => { const o = []; list.forEach(([lo, up], i) => { const z = z0 - pitch * (i + 0.5); o.push(...moved([...lo, ...up, ...gallery(), ...pipes()], 0, 0, z)); }); return o; };

    const HZ = -52, HP = 119;       // first frame of the hangar, frame pitch
    const hangarLaunch = [];
    const hangar = () => {
      const o = shell(-675, -B.skin - 0.5);
      for (let i = 0; i < 6; i++) o.push(...moved(portal(), 0, 0, HZ - i * HP));
      for (let i = 0; i < 5; i++) o.push(...lampRow(HZ - (i + 0.5) * HP));
      const right = [[tanks(), cabin(20, 40, -50, 50)], [launch(), cradles(52, 3, 1)], [cradles(-28, 3, 2), cradles(52, 3, 3)], [launch(), cradles(52, 3, 4)], [stores(11, B.deck, 62), stores(12, 20, 44)]];
      const left = [[stores(13, B.deck, 62), stores(14, 20, 44)], [launch(), cradles(52, 3, 5)], [tanks(), cabin(20, 40, -50, 50)], [launch(), cradles(52, 3, 6)], [cradles(-28, 3, 7), cradles(52, 3, 8)]];
      o.push(...place(right, HZ, HP), ...mx(place(left, HZ, HP)), ...lane(-660, -B.skin - 0.5, [-260, -500]), ...crane(-200, true), ...crane(-455, false));
      return o;
    };
    for (const i of [1, 3]) for (const s of [1, -1]) for (const z of LAUNCH.at) hangarLaunch.push([s * LAUNCH.x, LAUNCH.y, +(HZ - (i + 0.5) * HP + z).toFixed(1)]);

    // the armoured wall at its end: an opening of radius 30, the controllers' room above it
    const HOLE = ngon(8, 30.2 / Math.cos(Math.PI / 8));
    const wallRoom = (z, dir) => turned(moved(cabin(70, 44, -92, 92, 0).map((q) => ({ ...q, shape: q.shape.clone().intersect(span(-10, 40, 0, 200, -120, 120)) })), 0, 0, 0), dir > 0 ? 90 : -90, [0, 0, 0], Y).map((q) => ({ ...q, shape: q.shape.translate(0, 0, z) }));
    // (low in it, at the end of the right launch slot, a door the size of a loader: the service way, sim/mission/duct.ts)
    const gate = () => { const o = [], cutHole = (s) => s.cut(along(HOLE, -800, 0)).cut(span(58 - 9.4, 58 + 9.4, B.deck - 0.2, B.deck + 9.4, -720, -650));
      o.push(...P("paint", cutHole(span(-B.w - 6, B.w + 6, B.deck - 8, B.top + 7, -699.5, -674)), cutHole(loftZ([{ z: -675, pts: ngon(8, 70) }, { z: -666, pts: ngon(8, 60) }, { z: -661.4, pts: ngon(8, 56) }]))));
      for (let i = 0; i < 8; i++) { const a = i * 45; o.push(...turned([...P(i % 2 ? "plate" : "stripe", chamfer(poly([[-13.5, 35], [13.5, 35], [18.5, 49], [-18.5, 49]]).sketchOnPlane("XY", -664).extrude(3.8), 0)), ...(i === 5 ? [] : P("metal", block(9, 34, 12, 0, 74, -669)))], a, [0, 0, 0], Z)); }
      // bolts drawn back, armour courses, light along their edges
      for (const s of [-1, 1]) o.push(...P("plate", chamfer(block(92, 58, 10, s * 150, -24, -669), 2), chamfer(block(92, 50, 10, s * 150, 36, -669), 2)), ...P("metal", block(44, 13, 12, s * 82, 5, -667)), ...P("stripe", block(10, 13.6, 12.6, s * 96, 5, -667)), ...P("glow", block(92, 1.6, 2, s * 150, 7.5, -673)));
      o.push(...P("dark", span(58 - 11, 58 + 11, B.deck, B.deck + 11.4, -675, -672.6).cut(span(58 - 9.4, 58 + 9.4, B.deck - 1, B.deck + 9.4, -720, -650))));
      o.push(...P("glow", ...[-1, 1].map((s) => block(1.6, 116, 2, s * 100, 5, -673))), ...P("metal", ...seq(3, (i) => along(ngon(8, 33.2), -690 + i * 10, -688 + i * 10).cut(along(HOLE, -800, 0)))));
      return [...o, ...wallRoom(-636, 1)]; };
    const plug = () => { const o = [...P("dark", along(ngon(8, 32), -676, -666))];
      for (let i = 0; i < 8; i++) o.push(...turned([...P(i % 2 ? "plate" : "paint", chamfer(poly([[-1.6, 4.4], [1.6, 4.4], [11.6, 28.6], [-11.6, 28.6]]).sketchOnPlane("XY", -668).extrude(7), 0.8)), ...P("stripe", poly([[-7, 18.4], [7, 18.4], [8.4, 22], [-8.4, 22]]).sketchOnPlane("XY", -661.2).extrude(0.7)), ...P("glow", block(0.7, 23, 1, 0, 17, -665).rotate(22.5, [0, 0, 0], Z))], i * 45, [0, 0, 0], Z));
      return [...o, ...P("metal", chamfer(along(ngon(8, 6.4), -668, -660), 1))]; };

    // ── a quarter turn of corridor, to the left ──
    const bend = () => { const o = [], n = 6, D = Math.PI / 2 / n, c = 17;
      // the section's points at angle a, pushed `f` metres along the way
      const at = (pts, a, f = 0) => pts.map(([u, y]) => [-300 + (300 + u) * Math.cos(a) - f * Math.sin(a), y, -(300 + u) * Math.sin(a) - f * Math.cos(a)]);
      const run = (pts, e = 0) => solid([...(e ? [at(pts, 0, -e)] : []), ...seq(n + 1, (i) => at(pts, i * D)), ...(e ? [at(pts, Math.PI / 2, e)] : [])]);
      // a straight piece between two joints cuts the corner by up to 3 m on the outside of the turn: the outer wall stands back by that much
      const wide = (pts) => pts.map(([u, y]) => [u > 0 ? u + 3 : u, y]);
      const rect = (u, y, w, h) => [[u - w / 2, y - h / 2], [u + w / 2, y - h / 2], [u + w / 2, y + h / 2], [u - w / 2, y + h / 2]];
      o.push(...P("paint", run(wide(oct(72, 47, 20))).cut(run(wide(oct(65, 41, 18)), 3))));
      for (let i = 0; i <= n; i++) { const a = i * D, f0 = i === 0 ? 0 : -3.2, f1 = i === n ? 0 : 3.2, ring = (w, h, k, e = 0) => solid([at(oct(w, h, k), a, f0 - e), at(oct(w, h, k), a, f1 + e)]);
        o.push(...P(i === 0 || i === n ? "plate" : "paint", ring(70, 44, 19).cut(ring(61.4, 37.4, c, 2)))); }
      for (const s of [-1, 1]) for (const y of [-7, 7]) o.push(...P("glow", run(rect(s > 0 ? 67.6 : -64.6, y, 1, 1.4))));
      o.push(...P("metal", run(rect(66.2, 15, 3, 3)), run(rect(-63.2, 15, 3, 3))));
      for (let i = 0; i < n; i++) { const a0 = (i + 0.16) * D, a1 = (i + 0.84) * D, slab = (u0, u1, y0, y1) => solid([at(rect((u0 + u1) / 2, (y0 + y1) / 2, u1 - u0, y1 - y0), a0), at(rect((u0 + u1) / 2, (y0 + y1) / 2, u1 - u0, y1 - y0), a1)]);
        o.push(...P("plate", slab(-34, -6, -42, -39.4), slab(6, 34, -42, -39.4)), ...P(i % 2 ? "metal" : "plate", slab(-40, 40, 39.6, 42)), ...P("glow", slab(-1, 1, -42, -40)));
        // armour on the walls, an arrow on it that says which way
        for (const s of [-1, 1]) o.push(...P("plate", slab(s > 0 ? 65 : -65.4, s > 0 ? 68.4 : -63, -4.6, 4.6)), ...P("stripe", R.makePolygon([at([[s > 0 ? 63.3 : -62.8, s * -4]], a0 + D * 0.24)[0], at([[s > 0 ? 63.3 : -62.8, s * 4]], a0 + D * 0.24)[0], at([[s > 0 ? 63.3 : -62.8, 0]], a0 + D * 0.44)[0]]))); }
      return o; };

    // ── cargo hall: racks for the same container that hangs from the crane ──
    const box34 = (x, y, z, f) => P(f, block(26, 14, 34, x, y, z));
    const hall = () => { const w = CARGO.w, L = CARGO.mod, o = [];
      { const hh = CARGO.top - CARGO.deck, m = (CARGO.top + CARGO.deck) / 2; o.push(...P("paint", flat("up", 2 * w, L, 0, CARGO.deck, -L / 2), flat("down", 2 * w, L, 0, CARGO.top, -L / 2), flat("left", L, hh, w, m, -L / 2), flat("right", L, hh, -w, m, -L / 2))); }
      // the frame at the module's start, crane rails with the light under the ceiling, the lane
      o.push(...P("paint", block(2 * w, 9, 6, 0, CARGO.top - 4, -4), ...[-1, 1].map((s) => block(5, CARGO.top - CARGO.deck, 6, s * (w - 2), 24, -4))));
      for (const s of [-1, 1]) o.push(...P("metal", block(7, 6, L, s * 96, 81, -L / 2)), ...P("stripe", block(7.4, 1.4, L, s * 96, 78, -L / 2)), ...P("glow", flat("down", 8, 80, s * 44, 94.4, -L / 2)), ...P("metal", block(14, 4, 86, s * 44, 96.6, -L / 2)), ...P("stripe", flat("up", 2, L, s * 97, CARGO.deck + 0.2, -L / 2)), ...P("glow", flat("up", 1.6, 22, s * 90, CARGO.deck + 0.3, -30), flat("up", 1.6, 22, s * 90, CARGO.deck + 0.3, -90)));
      o.push(...P("dark", flat("up", 40, L, 0, CARGO.deck + 0.2, -L / 2)), ...P("metal", block(2, 1, L, -20, CARGO.deck + 0.4, -L / 2), block(2, 1, L, 20, CARGO.deck + 0.4, -L / 2)));
      return o; };
    const rack = (seed, tiers = 6, y0 = CARGO.deck) => { const o = [], r = rng(seed);
      for (const z of [-3, -41, -79, -117]) o.push(...P("paint", block(3, tiers * 20 + 2, 3, 106.5, y0 + tiers * 10 + 1, z)));
      for (let k = 0; k < tiers; k++) { const y = y0 + k * 20; o.push(...P(k === 3 ? "stripe" : "metal", block(2, 2.4, 118, 106, y + 1.2, -60)));
        for (let i = 0; i < 3; i++) { const f = r(), z = -22 - i * 38; if (f < 0.13) continue; o.push(...box34(122, y + 9.4, z, f < 0.42 ? "plate" : f < 0.72 ? "paint" : f < 0.86 ? "metal" : "stripe")); if (f < 0.72) o.push(...P(f < 0.42 ? "paint" : "plate", block(1, 11, 14, 108.8, y + 9.4, z))); } }
      return o; };
    const cargo = (kind) => { const o = hall();
      if (!kind) o.push(...rack(21), ...mx(rack(22)));
      else { // one side: tall tanks of gas under a walkway; the other: racks under the hall master's cabin
        o.push(...rack(23, 4), ...moved(cabin(34, 34, -110, -10, 106).map((q) => q), 0, 0, 0).map((q) => ({ ...q, shape: q.shape.intersect(span(100, CARGO.w + 2, 0, 90, -120, 0)) })));
        const t = []; for (const z of [-24, -60, -96]) t.push(...P("plate", loftY([{ y: -46, pts: ngon(10, 11, 123, z) }, { y: -40, pts: ngon(10, 15, 123, z) }, { y: 34, pts: ngon(10, 15, 123, z) }, { y: 41, pts: ngon(10, 9, 123, z) }])), ...P("metal", loftY([-4, 4].map((y) => ({ y, pts: ngon(10, 15.6, 123, z) }))), block(4, 22, 4, 123, 50, z)), ...P("stripe", loftY([18, 23].map((y) => ({ y, pts: ngon(10, 15.5, 123, z) })))));
        t.push(...P("metal", block(34, 1.6, 120, 124, 58, -60), block(0.8, 0.8, 120, 108, 67, -60), ...seq(5, (i) => block(0.8, 8, 0.8, 108, 63, -12 - i * 24))), ...P("metal", block(5, 5, 120, 134, -30, -60)));
        o.push(...mx(t)); }
      return o; };
    const door8 = oct(62.5, 38.5, 17);
    // cut: what is missing of it on the right (the service way's door), or on the left (a niche behind a plate): x, y, half sizes
    const endWall = (x, y, w, h) => () => { const o = [...P("paint", span(-CARGO.w - 5, CARGO.w + 5, CARGO.deck - 7, CARGO.top + 6, -8.6, -1.4).cut(along(door8, -20, 10)))];
      for (const z of [-1, -9]) o.push(...P("plate", along(oct(72, 48, 20), z - 1, z + 1).cut(along(oct(65, 41, 18), -20, 10))), ...P("metal", block(200, 3, 1.6, 0, 60, z)), ...P("plate", ...[-1, 1].flatMap((s) => [block(46, 40, 1.8, s * 108, -18, z), block(46, 28, 1.8, s * 108, 26, z)])), ...P("glow", block(120, 2, 1.9, 0, 53, z)), ...P("stripe", ...[-1, 1].flatMap((s) => [-22, 0, 22].map((y) => block(5, 9, 1.9, s * 68.4, y, z)))));
      const hole = span(x - w, x + w, y - h, y + h, -30, 10);
      return [...o, ...P("metal", along(oct(66, 42, 18), -10, 0).cut(along(door8, -20, 10)))].map((q) => ({ ...q, shape: q.shape.cut(hole) })); };
    // the crane's bridge across the hall, and the container that travels along it
    const bridge = () => [...P("paint", block(200, 7, 5, 0, 87, -8), block(200, 7, 5, 0, 87, 8)), ...P("metal", block(200, 1.6, 2, 0, 83, -8), block(200, 1.6, 2, 0, 83, 8), ...seq(5, (i) => block(3, 4, 12, -80 + i * 40, 88, 0))), ...P("stripe", ...[-1, 1].flatMap((s) => [block(16, 9, 26, s * 92, 87, 0)])), ...P("glow", block(150, 1, 1, 0, 87, -10.7), block(150, 1, 1, 0, 87, 10.7))];
    const container = () => { const o = [...P("plate", block(24.6, 12.8, 32.6))], q = (sx, sy, sz) => [sx * 12, sy * 6, sz * 16];
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) o.push(...P("paint", block(2, 14, 2, sx * 12, 0, sz * 16)), ...P("metal", bar([sx * 11, 8, sz * 14.5], [sx * 5, 52, sz * 5], 0.55)));
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) o.push(...P("paint", block(2, 2, 34, ...q(sx, sy, 0))));
      for (const sz of [-1, 1]) for (const sy of [-1, 1]) o.push(...P("paint", block(26, 2, 2, ...q(0, sy, sz))));
      for (const sx of [-1, 1]) o.push(...P("metal", ...seq(5, (i) => block(0.8, 10, 2, sx * 12.5, 0, -10.4 + i * 5.2))));
      for (const sz of [-1, 1]) o.push(...P("stripe", block(22, 3, 0.7, 0, 2.6, sz * 16.4)), ...P("metal", block(0.8, 10, 1, -3, 0, sz * 16.5), block(0.8, 10, 1, 3, 0, sz * 16.5)));
      o.push(...P("stripe", block(26, 2, 4, 0, 8, -13.5), block(26, 2, 4, 0, 8, 13.5), block(4, 2, 30, 0, 8, 0)));
      return [...o, ...P("paint", chamfer(block(18, 6, 20, 0, 55, 0), 1.2)), ...P("stripe", block(18.4, 1.6, 20.4, 0, 53.6, 0)), ...P("metal", ...[-1, 1].flatMap((s) => [-1, 1].map((k) => block(5, 3, 3, s * 5, 58.5, k * 8)))), ...P("glow", block(1.6, 1, 1, 0, 51.6, 0))]; };

    // ── the machinery on the way out: what the reactor makes goes aft to the drives in here ──
    const engineRoom = () => { const w = ENGINE.w, h = ENGINE.h, M = ENGINE.mod, o = [];
      o.push(...P("paint", flat("up", 2 * w, M, 0, -h, 0), flat("down", 2 * w, M, 0, h, 0), flat("left", M, 2 * h, w, 0, 0), flat("right", M, 2 * h, -w, 0, 0)));
      for (const s of [-1, 1]) o.push(...P("paint", span(-w - 2, w + 2, -h - 2, h + 2, Math.min(s * 27, s * 30), Math.max(s * 27, s * 30)).cut(along(door8, -40, 40))));
      o.push(...P("plate", along(oct(71, 47, 20), -28, -26).cut(along(door8, -40, 40)), along(oct(71, 47, 20), 26, 28).cut(along(door8, -40, 40))));
      // the mains, the same in every module so that they run through: two power conduits, four coolant pipes
      const run = (x, y, r, n = 8) => loftZ([-27, 27].map((z) => ({ z, pts: ngon(n, r, x, y) })));
      for (const s of [-1, 1]) o.push(...P("plate", run(s * 20, 52, 8.6)), ...P("metal", run(s * 45, 47.6, 5), run(s * 40, -47.6, 5)), ...P("stripe", loftZ([-3, 3].map((z) => ({ z, pts: ngon(8, 9.6, s * 20, 52) })))));
      o.push(...P("dark", block(56, 1, 54, 0, -44, 0)), ...P("metal", ...seq(7, (i) => block(56, 2.4, 1.6, 0, -42.6, -24 + i * 8))), ...P("glow", block(1.2, 1, 50, 25, -41.4, 0), block(1.2, 1, 50, -25, -41.4, 0)));
      return o; };
    const engineMod = (kind) => { const o = engineRoom(), s = [];
      if (!kind) { // a turbine on its bed: casing, flanges, the slit where one sees it glow
        s.push(...P("plate", loftZ([{ z: -26, pts: ngon(12, 17, 92, 0) }, { z: -17, pts: ngon(12, 27, 92, 0) }, { z: 17, pts: ngon(12, 27, 92, 0) }, { z: 26, pts: ngon(12, 17, 92, 0) }])));
        for (const z of [-17, 0, 17]) s.push(...P("metal", loftZ([z - 1.5, z + 1.5].map((q) => ({ z: q, pts: ngon(12, 29.6, 92, 0) })))));
        s.push(...P("glow", block(2, 3, 11, 65.8, 0, -8.6), block(2, 3, 11, 65.8, 0, 8.6)), ...P("paint", block(44, 40, 34, 94, -50, 0), block(36, 22, 26, 96, 42, 0)), ...P("metal", block(6, 40, 6, 80, 60, -10), block(6, 40, 6, 80, 60, 10), block(8, 6, 54, 70, -40, 0)), ...P("stripe", block(1, 8, 26, 71.6, -46, 0)));
      } else { // a heat exchanger: a bank of tubes between two headers
        for (let i = 0; i < 6; i++) s.push(...P("metal", loftY([-46, 46].map((y) => ({ y, pts: ngon(6, 3, 71, -20 + i * 8) }))), loftY([-46, 46].map((y) => ({ y, pts: ngon(6, 3, 80, -16 + i * 8) })))));
        s.push(...P("plate", chamfer(block(26, 16, 54, 78, 52, 0), 3), chamfer(block(26, 16, 54, 78, -52, 0), 3)), ...P("glow", block(1, 60, 44, 96, 0, 0)), ...P("dark", ...seq(5, (i) => block(2, 62, 5, 94, 0, -18 + i * 9))), ...P("paint", block(10, 4, 52, 69, 14, 0), block(10, 4, 52, 69, -14, 0)), ...P("stripe", block(1, 5, 20, 64.6, 52, 0)));
      }
      return [...o, ...s, ...mx(s)]; };

    // ── the far bay: tenders are loaded here, and it is the way out ──
    const EZ = -1318, EP = 125;
    /** A tender: a hull with a cab ahead, a container clamped on each flank, two drives. Lies along the lane, nose to −z. */
    const tender = () => { const x = 190, y = -26, q = [], body = (z, w, y0, y1, c = 5) => ({ z, pts: [[x + w, y0 + c], [x + w, y1 - c], [x + w - c, y1], [x - w + c, y1], [x - w, y1 - c], [x - w, y0 + c], [x - w + c, y0], [x + w - c, y0]] });
      q.push(...P("paint", loftZ([body(44, 16, y - 12, y + 12), body(-26, 16, y - 12, y + 12), body(-50, 9, y - 9, y + 2, 3)])), ...P("plate", loftZ([body(40, 13, y + 10, y + 17, 3), body(-8, 13, y + 10, y + 17, 3)]), loftZ([body(-14, 10, y + 10, y + 22, 3), body(-34, 8, y + 4, y + 12, 3)])));
      q.push(...P("dark", block(15, 5, 1.4, x, y + 17, -14)), ...P("glow", block(13, 2, 1.8, x, y + 17, -14)), ...P("stripe", block(33, 25, 5, x, y, 34)));
      for (const s of [-1, 1]) {
        q.push(...P(s > 0 ? "plate" : "stripe", block(14, 15, 40, x + s * 25, y - 3, 2)), ...P("metal", block(18, 3, 4, x + s * 22, y + 6.4, -10), block(18, 3, 4, x + s * 22, y + 6.4, 14), block(5, 24, 6, x + s * 10, B.deck + 11, 0)));
        const g = (z, r) => ({ z, pts: ngon(10, r, x + s * 7.6, y) });
        q.push(...P("metal", loftZ([g(42, 5), g(56, 7.2)]).cut(loftZ([g(47, 3.6), g(57, 6.4)]))), ...P("hot", R.makePolygon(ngon(10, 3.7, x + s * 7.6, y).map(([a, b]) => [a, b, 47.4]))));
      }
      return q; };
    const exitbay = () => {
      const o = shell(-2000 + B.skin + 0.5, -1300);
      for (let i = 0; i < 6; i++) o.push(...moved(portal(), 0, 0, EZ - i * EP));
      for (let i = 0; i < 5; i++) o.push(...lampRow(EZ - (i + 0.5) * EP));
      const right = [[stores(31, B.deck, 62), stores(32, 20, 64)], [tender(), stores(33, 20, 44)], [tanks(), cabin(20, 40, -50, 50)], [tender(), stores(34, 20, 64)], [cradles(-28, 3, 35), stores(36, 20, 44)]];
      const left = [[tanks(), cabin(20, 40, -50, 50)], [stores(37, B.deck, 62), stores(38, 20, 64)], [tender(), stores(39, 20, 44)], [stores(40, B.deck, 62), stores(41, 20, 64)], [tender(), stores(42, 20, 44)]];
      o.push(...place(right, EZ, EP), ...mx(place(left, EZ, EP)), ...lane(-2000 + B.skin + 0.5, -1312, [-1500, -1750]), ...crane(-1620, false));
      // the wall it starts from, with the corridor's mouth in it
      o.push(...P("paint", span(-B.w - 6, B.w + 6, B.deck - 8, B.top + 7, -1308, -1300).cut(along(door8, -1400, -1200))), ...P("plate", along(oct(76, 52, 21), -1309.6, -1306).cut(along(oct(66, 42, 18), -1400, -1200)), ...[-1, 1].flatMap((s) => [block(110, 50, 2, s * 148, -24, -1308.8), block(110, 36, 2, s * 148, 26, -1308.8)])), ...P("stripe", ...[-1, 1].map((s) => block(7, 60, 2.6, s * 86, 0, -1308.6))), ...P("glow", block(150, 2, 2, 0, 58, -1309)));
      return moved(o, -4000, 0, 0);
    };

    // ═══ copied unchanged from dread.js: girder, ribs, blast door, beam ═══
    // a girder: a box truss with armour in the middle (origin on its axis)
    const girder = () => {
      const w = C.half * 2 + 6, o = [], r = 4.6;
      for (const [y, z] of [[r, r], [r, -r], [-r, r], [-r, -r]]) o.push(...P("paint", block(w, 1.7, 1.7, 0, y, z)));
      for (let i = 0; i < 12; i++) { const x = -w / 2 + (i + 0.5) * (w / 12), a = i % 2 ? 1 : -1; for (const z of [r, -r]) o.push(...P("metal", cyl(0.55, 13.6, [x - 4.9 * a, -r, z], [9.6 * a, 9.2, 0]))); for (const y of [r, -r]) o.push(...P("metal", cyl(0.5, 13.6, [x - 4.9 * a, y, -r], [9.6 * a, 0, 9.2]))); }
      for (const x of [-34, 0, 34]) o.push(...P("plate", chamfer(block(15, 12.5, 12.5, x, 0, 0), 1.6)), ...P("glow", block(9, 0.8, 13, x, 0, 0)), ...P("stripe", block(1.6, 12.9, 12.9, x + 5.5, 0, 0)));
      for (const x of [-w / 2 + 3, w / 2 - 3]) o.push(...P("paint", chamfer(block(9, 18, 18, x, 0, 0), 2)));
      o.push(...P("metal", cyl(1, w, [-w / 2, 0, 0], X)));
      return o;
    };
    // ── the tunnel: eight-sided, a rib every module ──
    const rib = (seed, kind) => {
      const o = [], M = T.mod, w = T.w, h = T.h, c = 17;
      o.push(...P("paint", along(oct(w + 7, h + 7, c + 3), -M / 2, M / 2).cut(along(oct(w + 1.5, h + 1.5, c), -M, M))));
      o.push(...P("paint", along(oct(w + 5, h + 5, c + 2), -3.4, 3.4).cut(along(oct(w - 5, h - 5, c - 1), -9, 9))), ...P("plate", along(oct(w + 4, h + 4, c + 1), -1.4, 1.4).cut(along(oct(w - 6.6, h - 6.6, c - 1.6), -9, 9))));
      const s = [
        ...P("glow", block(0.8, 1.2, M * 0.78, w - 0.2, 7, 0), block(0.8, 1.2, M * 0.78, w - 0.2, -7, 0)),
        ...P("metal", cyl(1.6, M, [w - 2.4, 13, -M / 2], Z), cyl(1.0, M, [w - 1.6, -12.6, -M / 2], Z), cyl(0.7, M, [w - 1.4, 16.6, -M / 2], Z)),
        ...greeble(seed, M * 0.8, 11, { at: [w + 1.5, 0, 0], u: Z, v: Y, n: nX, size: 5, height: 3.6, density: 0.85, lights: 0.2 }),
        ...greeble(seed + 3, 30, M * 0.8, { at: [20, -h - 1, 0], u: X, v: Z, n: Y, size: 6, height: kind ? 5 : 3.4, density: 0.8, lights: 0.25 }),
        ...greeble(seed + 4, 30, M * 0.8, { at: [20, h + 1, 0], u: X, v: Z, n: nY, size: 6, height: kind ? 6 : 4, density: 0.8, lights: 0.12 }),
      ];
      o.push(...s, ...mx(s));
      if (kind) { const f = [...P("plate", ...[-18, 0, 18].map((z) => chamfer(block(5, 15, 13, w + 1, 0, z), 1)))]; o.push(...f, ...mx(f)); }
      return o;
    };
    // half a blast door: covers from its edge (y = 0) down; the level turns and places it
    const door = () => {
      const o = [], W = T.w * 2 + 6, h = 74;
      o.push(...P("paint", chamfer(block(W, h, 7, 0, -h / 2, 0), 1.4)), ...P("plate", ...[-42, -14, 14, 42].map((x) => chamfer(block(24, 22, 9.5, x, -15.5, 0), 1.6)), ...[-42, -14, 14, 42].map((x) => chamfer(block(24, 26, 9.5, x, -43, 0), 1.6))));
      o.push(...P("stripe", ...Array.from({ length: 11 }, (_, i) => block(5.2, 2.2, 10, -52 + i * 10.4, -1.3, 0))), ...P("metal", block(W, 1, 11, 0, -2.9, 0), ...[-28, 0, 28].map((x) => block(3, 60, 10.4, x, -32, 0))), ...P("glow", block(W * 0.9, 0.7, 10.6, 0, -28.8, 0)));
      return o;
    };
    // one heavy beam across the tunnel (origin at its middle, along x)
    const beam = () => [...P("paint", chamfer(block(T.w * 2 + 8, 9, 9, 0, 0, 0), 1.6)), ...P("plate", ...[-36, -12, 12, 36].map((x) => chamfer(block(18, 10.6, 10.6, x, 0, 0), 1.2))), ...P("stripe", ...[-24, 0, 24].map((x) => block(3, 9.6, 9.6, x, 0, 0))), ...P("metal", cyl(1.1, T.w * 2, [-T.w, 6, 0], X), cyl(1.1, T.w * 2, [-T.w, -6, 2], X)), ...P("glow", block(T.w * 1.8, 0.7, 9.4, 0, 0, 0))];

    // ═══ what the level needs to know ══════════════════════════════════════════════════════════
    return {
      notes: {
        route: ROUTE, tunnel: TUNNEL, cargo: CARGO, engine: { ...ENGINE, origin: "middle" }, bay: BAY, mouth: MOUTH,
        launch: hangarLaunch, launchDir: LAUNCH.dir.map((v) => +v.toFixed(3)), // for the tubes at +x; mirror x for the others
        flak: FLAK.flatMap((x) => [[x, 249, -5], [x, 249, 2 * KEEL + 5]]),
        drives: [...DRIVE.z.map((z) => ({ at: [-4620, DRIVE.y, z], exit: DRIVE.x, r: DRIVE.r })), ...SMALL.map(([y, dz]) => ({ at: [-4470, y, KEEL + dz], exit: -4540, r: 54 }))],
        lamps: { hangar: seq(5, (i) => [0, 95, HZ - (i + 0.5) * HP]), exitbay: seq(5, (i) => [-4000, 95, EZ - (i + 0.5) * EP]) },
        wear: { hull: { panel: 140, windows: 5, edge: 1.4, relief: 0.45 }, drives: { panel: 40, windows: 0, edge: 0.9 }, bays: { panel: 24, windows: 0, relief: 0.4 }, hall: { panel: 16, windows: 0, relief: 0.4 }, corridor: { panel: 12, windows: 0 } },
      },
      parts: [
        { id: "hull", label: "Outer hull", make: hull }, { id: "drives", label: "Main drives", make: drives },
        { id: "hangar", label: "Entry bay", make: hangar }, { id: "gate", label: "Hangar's inner wall", make: gate }, { id: "plug", label: "Blast door in it", make: plug },
        { id: "bend", label: "Corridor, quarter turn left", make: bend },
        { id: "cargoA", label: "Cargo hall: racks", make: () => cargo(0) }, { id: "cargoB", label: "Cargo hall: tanks and cabin", make: () => cargo(1) }, { id: "cargoEnd", label: "Cargo hall: wall you come through", make: endWall(85, CARGO.deck + 4.6, 9.4, 4.8) }, { id: "cargoOut", label: "Cargo hall: wall you leave by", make: endWall(-78.6, -18, 6.2, 6.2) },
        { id: "bridge", label: "Crane bridge", make: bridge }, { id: "container", label: "Container on its trolley", make: container },
        { id: "engineA", label: "Machinery: turbines", make: () => engineMod(0) }, { id: "engineB", label: "Machinery: heat exchangers", make: () => engineMod(1) },
        { id: "exitbay", label: "Exit bay", make: exitbay },
        { id: "ribA", label: "Tunnel A", make: () => rib(121, 0) }, { id: "ribB", label: "Tunnel B", make: () => rib(131, 1) },
        { id: "door", label: "Blast door half", make: door }, { id: "beam", label: "Beam", make: beam }, { id: "girder", label: "Girder", make: girder },
      ] };
  },
};
