// falls.ts — falling water, simulated. For each fall parcels are followed from the edge down (sim/mission/falling.ts): a solid
// stream, clumps, spray and mist, each braked by the air as its size wants, blown by the wind, striking the rock and splashing.
// Their ways never change, so they are worked out once; the graphics card only looks up where a parcel is so many seconds
// after it left the edge. Three draws for all falls: the veils near the edge, the parcels, the mist.
import * as THREE from "three";
import { clamp, rng } from "../../core/math.ts";
import { landAt } from "../../sim/mission/terrain.ts";
import { allWaters, lakeAt } from "../../sim/mission/water.ts";
import { drop, FALL, type Fall, holds } from "../../sim/mission/falling.ts";
import { sunAt } from "./light.ts";
import { HAZE_GLSL, type Shared } from "./water.ts";

export const FALL_LOOK = {
  /** how unevenly the water leaves the edge (part of its speed) */ uneven: 0.16, /** how fast a veil widens (m/s at its rim) */ widen: 0.7,
  /** parcels: for each m² of falling water in the picture, and how many at the most for one fall */ dense: 0.16, most: 520,
  /** mist: how much, how large it grows (m) */ mist: 1, cloud: 15,
};
export const FALL_NOISE = /* glsl */ `
  float fh(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y)*q.z); }
  float fn(vec2 x){ vec2 i = floor(x), f = x - i; f = f*f*(3. - 2.*f); return mix(mix(fh(i), fh(i + vec2(1,0)), f.x), mix(fh(i + vec2(0,1)), fh(i + vec2(1,1)), f.x), f.y); }`;
/** Where one comes down: x, z (ahead), how high, how wide it stirs the water. */
export interface Foot { x: number; z: number; y: number; r: number }
const ground = (x: number, z: number) => Math.max(landAt(x, z), lakeAt(x, z)), STEPS = 40;

export function* createFalls(u: Shared): Generator<void, { meshes: THREE.Object3D[]; feet: Foot[] }> {
  const all = allWaters().falls, feet: Foot[] = [], r = rng(77), p: number[] = [], a: number[] = [], b: number[] = [], o: number[] = []; // the veils
  const ways: Float32Array[] = [], A: number[] = [], B: number[] = [], mist: { A: number[]; B: number[] } = { A: [], B: [] }; // the parcels: which way, how long it takes, when it starts, by chance; how large at first, later, how dense, how bright
  /** Follows one, keeps its way as STEPS places evenly in time; gives back its number, how long it took and where it ended. */
  const way = (at: [number, number, number], v: [number, number, number], limit: number, secs: number, end: number) => {
    const s: number[] = []; const T = drop(at, v, limit, 0.03, secs, ground, end, (_, x, y, z, ___, vy, ____, struck) => s.push(x, y, z, struck, vy), (_, y) => y > end + 2.2), n = s.length / 5, w = new Float32Array(STEPS * 4); let last = [0, 0, 0];
    for (let i = 0; i < STEPS; i++) { const q = Math.min(n - 1, Math.round((i / (STEPS - 1)) * (n - 1))) * 5; w.set([s[q], s[q + 1], -s[q + 2], s[q + 3]], i * 4); last = [s[q], s[q + 1], s[q + 2]]; } ways.push(w); return { id: ways.length - 1, T: Math.max(0.3, T), end: last, w };
  };
  for (const F of all) {
    const H = F.y - F.ey, q = F.q / F.wide, whole = holds(q), sx = -F.dz, sz = F.dx, secs = 3 + Math.sqrt(H) * 0.9, end = F.ey - 0.6, power = Math.sqrt(F.q * H); // (what comes down each second, as a measure for all that it throws up)
    const mid: number[][] = []; drop([F.x, F.y + 0.25, F.z], [F.dx * F.v, 0, F.dz * F.v], FALL.limit[0], 0.05, secs, ground, end, (_, x, y, z) => mid.push([x, y, z])); // (lit where it falls: just before its middle)
    const lamp = Array.from({ length: 6 }, (_, i) => { const m = mid.find((m) => m[1] <= F.y - (i / 5) * H * 0.97) ?? mid[mid.length - 1]; let s = 0; for (const c of [-0.45, 0, 0.45]) s += sunAt(m[0] + F.dx * 3 + sx * c * F.wide, m[1] + 2, m[2] + F.dz * 3 + sz * c * F.wide) / 3; return s; }), shine = (y: number) => { const t = clamp((F.y - y) / H) * 5, i = Math.min(4, t | 0); return lamp[i] + (lamp[i + 1] - lamp[i]) * (t - i); };
    // the veils: stream, clumps, spray; the smaller the parcels, the wider and the further back they fall
    [FALL.limit[0], FALL.limit[1], FALL.limit[2]].forEach((limit, kind) => {
      const M = clamp(Math.round(F.wide / 1.7), 4, 10), R = clamp(Math.round(H / 7), 8, 34), wide = F.wide * [1, 1.12, 1.35][kind], cols = Array.from({ length: M + 1 }, (_, i) => { const c = i / M - 0.5, edge = 1 - 0.45 * (2 * Math.abs(c)) ** 3, k = (1 + (r() - 0.5) * 2 * FALL_LOOK.uneven) * edge * [1, 0.88, 0.72][kind]; return way([F.x + sx * c * wide * 0.94, F.y + 0.25, F.z + sz * c * wide * 0.94], [F.dx * F.v * k + sx * c * 2 * FALL_LOOK.widen * (1 + kind), 0.2, F.dz * F.v * k + sz * c * 2 * FALL_LOOK.widen * (1 + kind)], limit, secs * [1, 1.15, 1.7][kind], end); });
      const T = Math.max(...cols.map((c) => c.T)), from = p.length / 3;
      for (let j = 0; j <= R; j++) { const t = (j / R) ** 0.8 * T, row = cols.map((c) => { const f = Math.min(1, t / c.T) * (STEPS - 1), i = Math.min(STEPS - 2, f | 0), g = f - i; return [0, 1, 2, 3].map((n) => c.w[i * 4 + n] * (1 - g) + c.w[i * 4 + 4 + n] * g); });
        row.forEach((q, i) => { const c = i / M - 0.5, n = row[i ? i - 1 : 1], gap = Math.hypot(q[0] - n[0], q[1] - n[1], q[2] - n[2]) / (wide / M), torn = clamp((F.y - q[1]) / (whole * 5)); p.push(q[0], q[1], q[2]); a.push(c, t, torn, kind + clamp(1.6 - gap * 0.35) * 0.9); b.push(shine(q[1]), clamp((q[1] - F.ey) / 6), F.wide, 1 - 0.45 * clamp(q[3] / 10)); }); }
      for (let j = 0; j < R; j++) for (let i = 0; i < M; i++) { const c = from + j * (M + 1) + i, d = c + M + 1; o.push(c, d, c + 1, c + 1, d, d + 1); }
      if (kind === 0) { const m = cols[M >> 1].end; feet.push({ x: m[0], z: m[2], y: F.ey, r: F.wide * 0.5 + 0.06 * power + 1.5 }); }
    });
    // parcels: clumps that have come loose, and spray
    const many = clamp(Math.round(F.wide * H * FALL_LOOK.dense), 40, FALL_LOOK.most), W = 14, own = Array.from({ length: W }, (_, i) => { const c = ((i + 0.5) / W - 0.5) * 0.96, kind = i % 3 === 2 ? 2 : 1, k = 0.75 + r() * 0.5; return { ...way([F.x + sx * c * F.wide, F.y + 0.2, F.z + sz * c * F.wide], [F.dx * F.v * k + sx * (c * 1.6 + r() - 0.5), 0.3 + r() * 0.6, F.dz * F.v * k + sz * (c * 1.6 + r() - 0.5)], FALL.limit[kind] * (0.85 + r() * 0.3), secs * 1.6, end), kind }; });
    for (let i = 0; i < many; i++) { const w = own[i % W], big = w.kind === 1 ? 0.5 + r() * 0.9 : 0.8 + r() * 1.3; A.push(w.id, w.T, r(), r()); B.push(big * 0.6, big * (1.3 + H * 0.006), w.kind === 1 ? 0.5 : 0.26, shine((F.y + F.ey) / 2)); }
    // the splash at the foot: thrown up and out again
    const f = feet[feet.length - 1], hit = Math.min(FALL.limit[0], Math.sqrt(2 * FALL.g * H)); const S = Array.from({ length: 10 }, () => { const g = r() * 6.283, up = 0.16 + r() * 0.26, go = 0.05 + r() * 0.2; return way([f.x + Math.cos(g) * F.wide * 0.3 * r(), F.ey + 0.3, f.z + Math.sin(g) * F.wide * 0.3 * r()], [(Math.cos(g) * go + F.dx * 0.08) * hit, up * hit, (Math.sin(g) * go + F.dz * 0.08) * hit], 11, 6, F.ey - 0.2); });
    for (let i = 0; i < clamp(power * 2.4, 14, 110); i++) { const w = S[i % 10]; A.push(w.id, w.T, r(), r()); B.push(0.5 + r() * 0.5, 1.6 + r() * 2.2 + power * 0.012, 0.42, shine(F.ey)); }
    // mist: the falling water drives the air before it; at the foot it runs out and takes the finest drops along
    const D = Array.from({ length: 8 }, (_, i) => { const g = i * 0.785 + r() * 0.6, s = (3 + 0.3 * hit) * (0.4 + r() * 0.9); return way([f.x, F.ey + 2, f.z], [Math.cos(g) * s + F.dx * s * 0.9, 1.5 + r() * 0.2 * hit, Math.sin(g) * s + F.dz * s * 0.6], FALL.limit[3] * 0.3, 8 + r() * 5, F.ey - 30); });
    for (let i = 0; i < clamp(power * 1.8 * FALL_LOOK.mist, 16, 90); i++) { const w = D[i % 8]; mist.A.push(w.id, w.T, r(), r()); mist.B.push(f.r * 0.5, Math.min(FALL_LOOK.cloud * 2, 7 + power * 0.5 + r() * 9), 0.25, shine(F.ey + 8)); }
    // … and what the wind takes out of it on the way
    for (let i = 0; i < clamp(H * 0.16 * FALL_LOOK.mist, 4, 40); i++) { const w = own[(i * 3 + 2) % W]; mist.A.push(w.id, w.T, r(), r()); mist.B.push(1.2, 4 + F.wide * 0.35 + H * 0.02, 0.24, shine((F.y + F.ey) / 2)); }
    yield;
  }
  const veil = new THREE.BufferGeometry(); veil.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); veil.setAttribute("aA", new THREE.Float32BufferAttribute(a, 4)); veil.setAttribute("aB", new THREE.Float32BufferAttribute(b, 4)); veil.setIndex(o);
  const white = /* glsl */ `vec3 white(float sun){ return mix(vec3(.55,.62,.70), vec3(1.,.985,.95), sun); }`;
  const m1 = new THREE.Mesh(veil, new THREE.ShaderMaterial({ uniforms: u as never, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: "attribute vec4 aA, aB; varying vec4 vA, vB; varying vec3 vP; void main(){ vA = aA; vB = aB; vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }",
    // vA: across, seconds since the edge, how far it is torn (0 a sheet … 1 clumps), kind + how well it holds together
    fragmentShader: /* glsl */ `uniform float uT; uniform vec3 uEye, uHaze; varying vec4 vA, vB; varying vec3 vP;${FALL_NOISE}${HAZE_GLSL}${white}
      float comet(float x, float t, float s){ float c = floor(x), f = x - c - .5, r = fh(vec2(c, s*7.)), k = t + r*9., i = floor(k), q = k - i, h = fh(vec2(c + s*13., i)); f += (h - .5)*.4; float w = mix(.46, .20, q); return smoothstep(w, w*.15, abs(f))*q*q*smoothstep(1., .90, q)*(.35 + .9*h); }
      void main(){
        float kind = floor(vA.w), hold = fract(vA.w)/.9, t = vA.y - uT, x = vA.x*vB.z, torn = vA.z, px = fwidth(x)*1.5;
        // torn water falls in comets: a thick head, and what the air strips off it hangs behind. Each is born at the edge and falls with its own drop, drawn out as it gets faster
        float w1 = fn(vec2(x*.55 + kind*17., t*.9)), g1 = fn(vec2(x*2.6 + w1*2. + kind*31., t*2.3)), g2 = mix(fn(vec2(x*6.5 + g1*1.5, t*4.6 + 11.)), .5, clamp(px*1.6 - .3, 0., 1.)), heads = comet(x*.42 + w1*.9 + kind*7.3, t*.75, 1.)*.9 + comet(x*.95 - w1*.8 + kind*3.7, t*1.35, 2.)*.7;
        float rim = 1. - smoothstep(.26, .5, abs(vA.x) + (w1 - .5)*.26), whole = smoothstep(.18, .5, g1*.6 + g2*.4)*1.6 + 1.1, veil = (.22 + .9*g1*g2*2.) + heads*1.5;
        float a = 1. - exp(-mix(whole, veil, smoothstep(0., .5, torn))*rim*mix(.35, 1., hold)*(kind < .5 ? 1.5 : kind < 1.5 ? .85 : .42)), n = clamp(.35 + .30*g1 + .35*heads, 0., 1.);
        a *= smoothstep(0., .5, vB.y)*vB.w; if (a < .004) discard;
        // near the edge it is still clear water, bent over; then white
        vec3 c = white(vB.x)*(.80 + .24*smoothstep(.3, .7, n)); c = mix(vec3(.20,.52,.55)*(.45 + .6*vB.x), c, clamp(torn*4. + smoothstep(.40, .7, n)*.8, 0., 1.));
        gl_FragColor = vec4(mix(c, uHaze, hazy(length(vP - uEye))), a);
      }` })); m1.renderOrder = 1;
  const tex = new Float32Array(ways.length * STEPS * 4); ways.forEach((w, i) => tex.set(w, i * STEPS * 4)); const paths = new THREE.DataTexture(tex, STEPS, ways.length, THREE.RGBAFormat, THREE.FloatType); paths.needsUpdate = true;
  const cloud = (q: { A: number[]; B: number[] }, foggy: boolean) => {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute("aA", new THREE.InstancedBufferAttribute(new Float32Array(q.A), 4)); g.setAttribute("aB", new THREE.InstancedBufferAttribute(new Float32Array(q.B), 4)); g.instanceCount = q.A.length / 4;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...u, uWays: { value: paths } } as never, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      // aA: which way, how long it takes, when it starts, by chance; aB: size at first and at last, how dense, how much sun
      vertexShader: /* glsl */ `attribute vec4 aA, aB; uniform float uT; uniform highp sampler2D uWays; varying vec2 vQ; varying vec4 vC;
        vec4 at(float k){ float f = clamp(k, 0., 1.)*${(STEPS - 1).toFixed(1)}, i = min(floor(f), ${(STEPS - 2).toFixed(1)}); int y = int(aA.x); return mix(texelFetch(uWays, ivec2(int(i), y), 0), texelFetch(uWays, ivec2(int(i) + 1, y), 0), f - i); }
        void main(){
          float n = uT/aA.y + aA.z, k = fract(n), seed = fract(aA.w*91.7 + floor(n)*.618); vec4 q = at(k), b = at(k + .012); vec3 s = vec3(fract(seed*13.1), fract(seed*29.7), fract(seed*57.3)) - .5;
          float sec = k*aA.y, size = mix(aB.x, aB.y, ${foggy ? "sqrt(k)" : "min(1., sec*.35)"}); q.xyz += s*${foggy ? "(size*1.3 + 2.)" : "(.3 + sec*.55)*1.6"}; // (it swirls apart)
          vec3 v = (modelViewMatrix*vec4((b.xyz - q.xyz + s*${foggy ? "(size*1.3 + 2.)" : "(.3 + sec*.55)*1.6"})/(.012*aA.y), 0.)).xyz; vec4 p = modelViewMatrix*vec4(q.xyz, 1.); float d = -p.z;
          // far off there are fewer of them, and larger ones
          float keep = clamp(${foggy ? "900." : "420."}/max(d, 1.), .22, 1.); if (aA.w > keep || k + .012 >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; } size *= inversesqrt(keep);
          ${foggy ? "p.xy += position.xy*size;" : "vec2 dir = length(v.xy) > .1 ? normalize(v.xy) : vec2(0., 1.); float lon = size*(1. + min(2.6, length(v.xy)*.075)); p.xy += dir*position.y*lon + vec2(-dir.y, dir.x)*position.x*size*.62;"}
          gl_Position = projectionMatrix*p; vQ = position.xy; vC = vec4(aB.w, aB.z*${foggy ? "smoothstep(0., .12, k)*(1. - k)*smoothstep(4., 30., d)*1.5" : "smoothstep(0., .06, k)*(1. - smoothstep(.75, 1., k)*.7)*smoothstep(2., 10., d)"}, seed*40., length(p.xyz));
        }`,
      fragmentShader: /* glsl */ `uniform float uT; uniform vec3 uHaze; varying vec2 vQ; varying vec4 vC;${FALL_NOISE}${HAZE_GLSL}${white}
        void main(){ float r = length(vQ); if (r > 1.) discard; ${foggy ? "float n = fn(vQ*1.6 + vC.z)*.6 + fn(vQ*3.7 - vC.z)*.4, a = (1. - r)*(1. - r)*(.25 + 1.6*smoothstep(.28, .78, n))*vC.y;" : "float n = fn(vQ*vec2(2.6, 1.7) + vC.z)*.6 + fn(vQ*vec2(6.5, 4.) - vC.z)*.4, a = smoothstep(.25, 1.05, n*1.05 + .62 - r*1.0 - max(0., vQ.y)*.2)*vC.y;"}
          gl_FragColor = vec4(mix(white(vC.x), uHaze, hazy(vC.w)), a); }` })); m.renderOrder = foggy ? 3 : 2; return m;
  };
  return { meshes: [m1, cloud({ A, B }, false), cloud(mist, true)], feet };
}
