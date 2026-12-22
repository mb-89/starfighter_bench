// trackyard.ts — the paved ground outside, all there is to see of the racing track from the valley: the straight way in to gate A,
// the curve from gate B round to it, the hook back into B, and what lies between them: one level sheet with one outer edge. Its
// corners know where they are on each of the three roads, so that all marks are painted in one go.
import * as THREE from "three";
import { APPROACH, bit, type Bit, GATE_B, HOOK, JOIN, LAP, MAIN, paved, RIBBON, STEP, TOP } from "../../sim/mission/track.ts";
import { AMBER, clamp, CONCRETE, GRAPHITE, K, Kit, land, look, material, mix, off, type P3, place, smooth, STEEL, sunAt, WORN } from "./trackkit.ts";

const L = APPROACH.length;
/** uv: u and s on the way in; k: u and s on the main road, u on the hook; aH: how far inside the ground between them, s on the hook, half the widths of the first two. */
export const yardMaterial = () => material("yard", /* glsl */ `
  float uA = vU.x, sA = vU.y, uM = vK.x, sM = vK.y, uH = vK.z, sH = vH.y, fu = fwidth(uA) + .012, fs = fwidth(sA) + .015, fm = fwidth(uM) + .012, fn = fwidth(sM) + .015, fh = fwidth(uH) + .012;
  if ((sM < GATEB || sM > LAP) && abs(uM) < 60.) discard; // (behind the gates)
  float eA = min(vH.z - abs(uA), sA), eM = min(vH.w - abs(uM), min(sM - GATEB, LAP - sM) + 3.), eH = min(27. - abs(uH), min(sH, ${HOOK.length.toFixed(1)} - sH)), e = max(max(eA, eM), max(eH, vH.x)), near = clamp(1.4 - max(fs, fu)*.10, 0., 1.);
  if (e < -7.) discard;
  // graphite plates, laid out along the way in; rubbed lighter where everybody drives
  vec3 c = vec3(.043, .047, .054)*(1. + (th(vec3(floor(sA/16.), floor(uA/12.), 1.)) - .5)*.42*near); c *= .74 + .52*tn(vec3(uA*.14, sA*.03, 2.)); c = mix(c, vec3(.080, .082, .087), clamp(.45*exp(-uA*uA/90.)*step(0., eA) + .35*exp(-uM*uM/90.)*step(0., eM), 0., .6));
  c *= 1. - .5*max(bar(sA, 16., .16, fs), bar(uA + 6., 12., .14, fu)); rough = .80 + .14*tn(vec3(uA*.2, sA*.06, 8.)); metal = 0.;
  float wear = .72 + .4*tn(vec3(uA*.6, sA*.4, 3.)), onA = step(0., eA), onM = step(0., eM), fe = max(fwidth(e), .012); vec3 pale = vec3(.56, .54, .49), amb = vec3(.78, .33, .035);
  // the way in: edge lines, and great arrows that lead into gate A
  float lane = max(onA, step(${(JOIN - 2).toFixed(1)}, sM)*onM), room = max(vH.z, 26.), q = sA + abs(uA)*.95, in1 = clamp((room - abs(uA) - 4.5)/fu, 0., 1.), big = lane*in1*bar(q, 64., 13., fs + .95*fu)*step(30., sA), rim = big - lane*clamp((room - abs(uA) - 5.4)/fu, 0., 1.)*bar(q - .9, 64., 11.2, fs + .95*fu)*step(30., sA), line1 = lane*line(room - abs(uA) - 3., .26, fu);
  c = mix(c, pale*wear, line1*.9); c = mix(c, amb*wear, big*.9); float run = pow(max(0., 1. - fract(q/192. - uT*1.0)), 5.); glow += AMB*(big*(.07 + 1.0*run*(uMode < .5 ? 1. : .5)) + max(rim, 0.)*.6);
  // from gate B round to A: thinner; and the hook: a few thin dashes, for a keen eye
  float m1 = onM*(1. - lane), dash = m1*bar(sM, 24., 12., fn)*line(uM, .22, fm), edge = m1*line(eM - 2.6, .20, fm), qm = sM + abs(uM)*.95, small = m1*clamp((9. - abs(uM))/fm, 0., 1.)*bar(qm, 72., 4., fn + fm);
  c = mix(c, pale*wear, max(edge*.7, dash*.7)); c = mix(c, amb*wear, small*.55);
  float m2 = step(0., eH)*(1. - onA)*(1. - onM), thin = m2*bar(sH, 12., 5., fwidth(sH) + .02)*line(abs(uH) - 14., .13, fh); c = mix(c, vec3(.16, .42, .52)*wear, thin*.75);
  // the finishing line before each gate
  float D = min(LAP - sM, sM - GATEB), ck = onM*clamp((D - 13.)/fn + .5, 0., 1.)*clamp((25. - D)/fn + .5, 0., 1.)*clamp((eM - 2.6)/fm, 0., 1.); if (ck > 0.) { float a = bar(uM, 4., 2., fm), b = bar(D - 1., 4., 2., fn); c = mix(c, mix(vec3(.012), pale*1.15, a*b + (1. - a)*(1. - b)), ck); glow *= 1. - ck; glow += vec3(.5, .8, 1.)*uFlash*ck; }
  // its edge: a kerb in amber and black, then a skirt of concrete that goes down into the sand
  float along1 = eA > eM ? sA : sM, kerb = clamp((1.3 - e)/fe + .5, 0., 1.); c = mix(c, mix(vec3(.022), amb*.8, bar(along1, 12., 6., min(fs, 30.) + min(fn, 30.)))*wear, kerb); float out2 = clamp(-e/fe + .5, 0., 1.); c = mix(c, vec3(.30, .27, .23)*(.8 + .4*tn(vO*.5)), out2); glow *= 1. - kerb; rough = mix(rough, .9, out2);
  diffuseColor.rgb = c;`, { attr: "attribute vec4 aH; varying vec4 vH;", pars: "varying vec4 vH;", vert: "vH = aH;" });

/** Where x, z lies on a piece of road, which goes straight on beyond its ends. */
function track(T: Bit[], i0: number, i1: number, skip: number) {
  return (x: number, z: number, o: { s: number; u: number }) => {
    let k = i0, D = 1e18; const look = (i: number) => { const q = T[i], d = (q.x - x) ** 2 + (q.z - z) ** 2; if (d < D) { D = d; k = i; } }; for (let i = i0; i <= i1; i += skip) look(i); look(i1); for (let i = Math.max(i0, k - skip), e = Math.min(i1, k + skip); i <= e; i++) look(i);
    const q = T[k], X = x - q.x, Z = z - q.z, t = X * q.fx + Z * q.fz, h = k === i0 || k === i1 ? 0 : t * q.bend * 0.5; o.s = k * STEP + t; o.u = X * (q.fz + q.fx * h) - Z * (q.fx - q.fz * h);
  };
}
/** The sheet, in squares of 5 m along the way in. */
export function* yard(): Generator<void, THREE.BufferGeometry> {
  const G = 5, k = new Kit(9000), H: number[] = [], a = place(4 * RIBBON), n = MAIN.bits.length, M = track([...MAIN.bits, MAIN.bits[0]], GATE_B / STEP, n, 5), Q = track(HOOK.bits, 0, HOOK.bits.length - 1, 5), m = { s: 0, u: 0 }, h = { s: 0, u: 0 };
  // the ground between the three: inside the line of their middles
  const Y: [number, number][] = []; for (let i = 0; i < HOOK.bits.length; i += 3) Y.push([HOOK.bits[i].x, HOOK.bits[i].z]); { const e = Y[Y.length - 1], c = { s: 0, u: 0 }; M(e[0], e[1], c); for (let s = c.s; s < JOIN; s += 12) { const b = bit(s); Y.push([b.x, b.z]); } }
  const X1 = L + (LAP - JOIN) + 12, id = new Map<number, number>(), key = (i: number, j: number) => (i + 10) * 1000 + j + 500;
  const at = (i: number, j: number) => {
    const K1 = key(i, j), old = id.get(K1); if (old !== undefined) return old; const s = i * G, u = j * G, p = off(a, u, 0, s), x = p[0], z = -p[2]; M(x, z, m); Q(x, z, h);
    const wA = s < L ? bit(4 * RIBBON + clamp(s, 0, L)).w : 26, wM = bit(clamp(m.s, GATE_B, LAP - 0.1)).w, eA = Math.min(wA - Math.abs(u), s, L + 4 - s), eM = wM - Math.abs(m.u), eH = Math.min(27 - Math.abs(h.u), h.s, HOOK.length - h.s); let inn = false, d2 = 1e18;
    if (s > 380 && u > -10) for (let c = 0, b = Y.length - 1; c < Y.length; b = c++) { const A = Y[c], B = Y[b]; if (A[1] > z !== B[1] > z && x < ((B[0] - A[0]) * (z - A[1])) / (B[1] - A[1]) + A[0]) inn = !inn; const ex = B[0] - A[0], ez = B[1] - A[1], t = clamp(((x - A[0]) * ex + (z - A[1]) * ez) / (ex * ex + ez * ez || 1)); d2 = Math.min(d2, (x - A[0] - ex * t) ** 2 + (z - A[1] - ez * t) ** 2); }
    const d = d2 > 1e17 ? -999 : Math.sqrt(d2) * (inn ? 1 : -1), e = Math.max(eA, eM, eH, d), g = Math.min(LAP - m.s, m.s - GATE_B), near = eM > -12 ? 1 - smooth(60, 110, g) : 0, y = near ? mix(TOP, bit(clamp(m.s, GATE_B, LAP - 0.01)).y, near) : TOP;
    let v = -1; if (e > -9) { p[1] = y - clamp(-e, 0, 9) * 0.3; k.sun = sunAt(p[0], p[1] + 1.5, p[2]); k.sky = 0.95; k.ph = h.u; v = k.vert(p, 0, 1, 0, u, s, { c: [0.2, 0.2, 0.2], k: m.u, e: m.s }); H.push(d, h.s, wA, wM); } id.set(K1, v); return v;
  };
  for (let i = -2; i * G < X1; i++) { const wide = i * G > 380 ? 84 : 11; for (let j = -11; j < wide; j++) { const A = at(i, j), B = at(i + 1, j), C = at(i + 1, j + 1), D = at(i, j + 1); if (A < 0 || B < 0 || C < 0 || D < 0) continue; k.tri(A, C, B); k.tri(A, D, C); } if (i % 5 === 4) yield; }
  const g = k.done(); g.setAttribute("aH", new THREE.Float32BufferAttribute(H, 4)); return g;
}

/** What stands beside it, none of it on the paved ground: a few pairs of pylons with light between them that lead to gate A, lamps along the way in, a beam into the sky over the gate. */
export function* besides(k: Kit, air: Kit): Generator<void, void> {
  const R = 4 * RIBBON, up: P3 = [0, 1, 0], free = (p: ReturnType<typeof place>, u: number) => { for (const [a, b] of [[0, 0], [9, 0], [-9, 0], [0, 9], [0, -9]]) { const q = off(p, u + a, 0, b); if (paved(q[0], -q[2])) return false; } return true; };
  for (let i = 0; i < 5; i++) {
    const t = i / 4, p = place(R + mix(50, 690, t)), w = p.b.w, X = w + mix(30, 16, t), H = mix(56, 36, t), l = look(AMBER, K.run, 2.6); k.sky = 1;
    for (const e of [-1, 1]) {
      if (!free(p, e * X)) continue; const g = land(p, e * X) - p.o[1]; k.sun = sunAt(...off(p, e * X, H * 0.5)); const c = (u: number, y: number, z: number) => off(p, e * u, y, z);
      k.box(p, e * (X - 5), e * (X + 5), g - 3, g + 1.6, -7, 7, CONCRETE, WORN, false); k.wedge([c(X - 1.6, g, -4.6), c(X + 3.4, g, -4.6), c(X + 3.4, g, 4.6), c(X - 1.6, g, 4.6)], [c(X - 3.6, H, -1.3), c(X - 2.2, H, -1.3), c(X - 2.2, H, 1.3), c(X - 3.6, H, 1.3)], GRAPHITE);
      k.wedge([c(X + 3, g, -0.8), c(X + 9, g, -0.8), c(X + 9, g, 0.8), c(X + 3, g, 0.8)], [c(X - 2.1, H * 0.72, -0.5), c(X - 1.5, H * 0.72, -0.5), c(X - 1.5, H * 0.72, 0.5), c(X - 2.1, H * 0.72, 0.5)], STEEL);
      for (let j = 0; j < 7; j++) { const a = (j + 0.25) / 7, b = (j + 0.8) / 7, x = (q: number) => X - 1.75 - 2 * q, y = (q: number) => mix(g, H, q); k.ph = p.s - 40 + j * 7; for (const z of [-1, 1]) { const za = z * (mix(4.6, 1.3, a) + 0.12), zb = z * (mix(4.6, 1.3, b) + 0.12); k.quad(c(x(a) + 0.3, y(a), za), c(x(a) + 1.5, y(a), za), c(x(b) + 1.2, y(b), zb), c(x(b) + 0.3, y(b), zb), l, z < 0 ? [-p.f[0], 0, -p.f[2]] : p.f); } }
      k.ph = i; k.box(p, e * (X - 3.4), e * (X - 2.4), H, H + 1, -0.5, 0.5, look(0xff4030, K.pulse, 3), undefined, false); k.ph = 0;
      air.quad(c(w + 3, 0.8, 0), c(X - 2, g + 2, 0), c(X - 3.4, H, 0), c(X - 5.4, H, 0), look(AMBER, 0, 0.5), up, [0, 0, 1, 0, 1, 1, 0.86, 1]);
    }
    yield;
  }
  for (const e of [-1, 1]) for (let s = 20; s < 740; s += 40) { const p = place(R + s), u = e * (p.b.w + 9); if (!free(p, u)) continue; const g = land(p, u) - p.o[1], h = Math.max(g, 0) + 1.6; k.sun = sunAt(...off(p, u, h)); k.beam(off(p, u, g - 1), off(p, u, h), 0.22, STEEL, 3); k.ph = p.s; const l = look(AMBER, K.run, 3); k.box(p, u - 0.8, u + 0.8, h, h + 0.7, -0.8, 0.8, l, l, false); k.ph = 0; }
  const p = place(LAP - 4); for (const e of [-1, 1]) for (const r of [p.r, p.f]) { const a = off(p, e * 60, 38), v = (u: number, y: number): P3 => [a[0] + r[0] * u, a[1] + y, a[2] + r[2] * u]; air.quad(v(-2.6, 0), v(2.6, 0), v(13, 420), v(-13, 420), look(AMBER, 1, 0.85), up, [0, 0, 1, 0, 1, 1, 0, 1]); }
}
