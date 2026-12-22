// desert — the training ground's picture: the ground (sim/mission/terrain.ts: the very heights you fly against), stone
// arches, loose stones and scrub, the base, the warp gate, the sky, and more desert than you can fly over, to the horizon.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { View } from "../../render/view.ts";
import { mobile } from "../../core/touch.ts";
import { clamp, rng, type V3 } from "../../core/math.ts";
import { ahead, given, GORGES, landAt, WATER, ARCH_Y, ARCHES, CELL, FAR, FLOOR, GATE, groundAt, flatness, HALF, heights, N, foot, noise, rise } from "../../sim/mission/terrain.ts";
import { BALLOONS, TRAIN } from "../../sim/mission/ground.ts";
import { balloonAt } from "../../sim/mission/training.ts";
import { rockGeometry } from "../level/rocks.ts";
import { createBase, palms, tick, waterMaterial } from "./base.ts";
import { kinds, light, LS, SUN } from "./light.ts";
import { createGate } from "./gate.ts";

const PART = 80, PARTS = N / PART, UP = new THREE.Vector3(0, 1, 0);
// what the air is like (as on the screen, not linear)
const HAZE: V3 = [0.84, 0.79, 0.73];

const NOISE = /* glsl */ `
  float dh(vec3 p){ p = fract(p*.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y)*p.z); }
  float dn(vec3 x){ vec3 i = floor(x), f = x - i; f = f*f*(3. - 2.*f);
    return mix(mix(mix(dh(i), dh(i + vec3(1,0,0)), f.x), mix(dh(i + vec3(0,1,0)), dh(i + vec3(1,1,0)), f.x), f.y), mix(mix(dh(i + vec3(0,0,1)), dh(i + vec3(1,0,1)), f.x), mix(dh(i + vec3(0,1,1)), dh(i + vec3(1,1,1)), f.x), f.y), f.z); }`;

/** Stone and sand: bands of red, orange and yellow by height where it is steep, sand where it is flat, ripples in the sand. */
function groundMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aLit; varying vec4 vLit; varying vec3 vO, vN;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvO = position; vN = normal; vLit = aLit;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec4 vLit; varying vec3 vO, vN;${NOISE}\nconst mat3 dROT = mat3(.36,.48,-.8, -.8,.6,0., .48,.64,.6); vec3 dBump; float dRock;`)
      .replace("#include <color_fragment>", /* glsl */ `#include <color_fragment>
        float up = vO.y - ${FLOOR.toFixed(1)};
        vec3 n0 = normalize(vN); float away = length(vViewPosition), a1 = dn(vO*.021), a2 = dn(vO*.11 + 7.), near = smoothstep(460., 90., away), a3 = near > 0. ? dn(vO*vec3(.62,.9,.62))*.55 + dn(dROT*vO*1.31)*.45 : .5, fine = smoothstep(130., 25., away), a4 = fine > 0. ? dn(vO*2.7) : .5;
        a3 = mix(.5, a3, near); a4 = mix(.5, a4, fine);
        dRock = smoothstep(.93, .78, n0.y + (a2 - .5)*.10 + (a3 - .5)*.07);
        // the layers: they lie nearly level, and swell a little
        float L = up*.105 + (a1 - .5)*2.6 + (a2 - .5)*.35, b1 = dn(vec3(L*1.0, 3.3, 1.7)), b2 = dn(vec3(L*3.7, 9.1, 4.2)), b3 = mix(.5, dn(vec3(L*13., 5.5, 8.8)), near);
        vec3 red = vec3(.47,.075,.030), rust = vec3(.66,.170,.050), gold = vec3(.78,.37,.095), pale = vec3(.84,.60,.31);
        float t = clamp(b1*1.15 + (b2 - .5)*.55 + (b3 - .5)*.30 - .16 + up*.0006, 0., 1.);
        vec3 rock = t < .4 ? mix(red, rust, t/.4) : t < .7 ? mix(rust, gold, (t - .4)/.3) : mix(gold, pale, (t - .7)/.3);
        rock *= .80 + .16*a3 + .04 + .10*(a4 - .5) - .22*smoothstep(.62, .75, b3)*near;
        // the mountains' rock: pale grey, some of it rose and ochre, darker streaks where water runs down, columns
        float co = dn(vO*vec3(.15, .020, .15) + 3.), c2 = dn(vO*vec3(.047, .006, .047) + 11.), al = smoothstep(.25, .75, vLit.z + (a1 - .5)*.5);
        vec3 grey = mix(vec3(.34,.32,.30), vec3(.66,.62,.55), clamp(b1*.55 + a1*.35 + (co - .5)*.55 + .08, 0., 1.)); grey = mix(grey, vec3(.66,.37,.21), smoothstep(.5, .85, c2*.6 + b2*.25 + a1*.25)*.75); grey *= .72 + .42*co + .16*(a3 - .5)*2.;
        grey *= 1. - .35*smoothstep(.62, .8, c2)*smoothstep(.4, .7, co); rock = mix(rock*(.86 + .26*co), grey, al);
        // sand, redder under the cliffs and on top of them
        vec3 sand = mix(vec3(.69,.38,.150), vec3(.62,.26,.095), clamp(smoothstep(20., 80., up)*.75 + (a1 - .5)*.7, 0., 1.));
        sand *= .90 + .2*a2; sand = mix(sand, rock*1.05, .25*smoothstep(.6, .8, a2));
        sand = mix(sand, vec3(.46,.40,.31)*(.8 + .35*a3), al*.85);
        // green, where it is flat and there is water or height
        float gr = smoothstep(.42, .62, vLit.w + (a2 - .5)*.55 + (a3 - .5)*.25)*smoothstep(.70, .86, n0.y + (a3 - .5)*.10); vec3 leaf = mix(vec3(.075,.150,.028), vec3(.250,.330,.070), clamp(a2*.6 + a3*.5 + (a4 - .5)*.5, 0., 1.));
        sand = mix(sand, leaf, gr); dRock *= 1. - gr*.8;
        // wet at the water's edge, and the bed
        float wt = smoothstep(4., .3, vO.y - ${WATER.toFixed(1)}); sand *= 1. - .45*wt*(1. - gr*.5); rock *= 1. - .5*wt;
        diffuseColor.rgb = mix(sand, rock, dRock);
        // the grain, as a tilt of the surface
        float w = sin(dot(vO.xz, vec2(.83,.55))*1.35 + a2*7. + a1*9.)*fine*(1. - dRock);
        vec3 e = vec3(.35, 0., 0.); vec3 q = vO*vec3(.62,.9,.62), q3 = dROT*vO*1.31;
        dBump = near > 0. ? (vec3(dn(q + e.xyy), dn(q + e.yxy), dn(q + e.yyx)) - dn(q) + (vec3(dn(q3 + dROT*e.xyy), dn(q3 + dROT*e.yxy), dn(q3 + dROT*e.yyx)) - dn(q3))*.6)*near*mix(.35, .5, dRock) : vec3(0.);
        dBump.xz += vec2(.83,.55)*w*.09*(1. - gr)*(1. - al);
        { vec3 e2 = vec3(2.2, 0., 0.); vec3 q2 = vO*vec3(.15, .020, .15) + 3.; float far = smoothstep(2600., 500., away)*dRock; dBump.xz += vec2(dn(q2 + e2.xyy*.15) - co, dn(q2 + e2.yyx*.15) - co)*far*(.55 + .9*al); }`)
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n{ vec3 g = mat3(viewMatrix)*(DMAT*dBump); normal = normalize(normal - (g - normal*dot(g, normal))); }".replace("DMAT*", "dTurn*"))
      .replace("vec3 dBump;", "uniform mat3 dTurn; vec3 dBump;")
      .replace("#include <lights_fragment_begin>", "#include <lights_fragment_begin>\nreflectedLight.directDiffuse *= vLit.x; reflectedLight.directSpecular *= vLit.x;")
      .replace("#include <aomap_fragment>", "#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= .25 + .95*vLit.y; reflectedLight.indirectSpecular *= vLit.y;");
    sh.uniforms.dTurn = turnU;
  };
  m.customProgramCacheKey = () => "desert-v2";
  return m;
}
const turnU = { value: new THREE.Matrix3() };

/** The ground in squares: each at five finenesses, over the same points, with a skirt so that no gap shows between two. */
const lamps = (lit: Uint8Array) => (i: number, j: number, o: number) => { const a = (i >> 1) + (j >> 1) * LS, u = i & 1, v = (j & 1) * LS; return (lit[a * 4 + o] + lit[(a + u) * 4 + o] + lit[(a + v) * 4 + o] + lit[(a + u + v) * 4 + o]) / 4; };
function* squares(g: Float32Array, lit: Uint8Array) {
  const lamp = lamps(lit);
  const S = N + 1, V = PART + 1, index: THREE.BufferAttribute[] = [], rim: number[] = [];
  for (let i = 0; i < V; i++) rim.push(i); for (let i = 1; i < V; i++) rim.push(i * V + PART); for (let i = PART - 1; i >= 0; i--) rim.push(PART * V + i); for (let i = PART - 1; i > 0; i--) rim.push(i * V);
  for (const s of [1, 2, 4, 8, 16]) {
    const o: number[] = []; for (let j = 0; j < PART; j += s) for (let i = 0; i < PART; i += s) { const a = j * V + i, b = a + s, c = a + s * V, d = c + s; ((i + j) / s) % 2 ? o.push(a, b, c, b, d, c) : o.push(a, d, c, a, b, d); }
    for (let i = 0; i < rim.length; i += s) { const j = (i + s) % rim.length, a = rim[i], b = rim[j], A = V * V + i, B = V * V + j; o.push(a, A, b, b, A, B); }
    index.push(new THREE.BufferAttribute(new Uint16Array(o), 1));
  }
  const list: { mid: THREE.Vector3; geo: THREE.BufferGeometry[] }[] = [];
  for (let J = 0; J < PARTS; J++) for (let I = 0; I < PARTS; I++) {
    const n = V * V + rim.length, p = new Float32Array(n * 3), nor = new Int8Array(n * 4), l = new Uint8Array(n * 4); let lo = 1e9, hi = -1e9, near = 1e9;
    for (let q = 0; q < n; q++) {
      const at = q < V * V ? q : rim[q - V * V], i = I * PART + (at % V), j = J * PART + ((at / V) | 0), k = j * S + i, y = g[k], x = i * CELL - HALF, z = j * CELL - HALF;
      const a = (g[k + (i < N ? 1 : 0)] - g[k - (i ? 1 : 0)]) / (2 * CELL), b = (g[k + (j < N ? S : 0)] - g[k - (j ? S : 0)]) / (2 * CELL), L = 127 / Math.sqrt(1 + a * a + b * b);
      p[q * 3] = x; p[q * 3 + 1] = q < V * V ? y : y - 40; p[q * 3 + 2] = -z; nor[q * 4] = -a * L; nor[q * 4 + 1] = L; nor[q * 4 + 2] = b * L; for (let o = 0; o < 4; o++) l[q * 4 + o] = lamp(i, j, o); lo = Math.min(lo, y); hi = Math.max(hi, y); near = Math.min(near, Math.hypot(x, z));
    }
    if (near > FAR) continue;
    const P = new THREE.BufferAttribute(p, 3), Q = new THREE.BufferAttribute(nor, 4, true), R = new THREE.BufferAttribute(l, 4, true), mid = new THREE.Vector3((I + 0.5) * PART * CELL - HALF, (lo + hi) / 2, -((J + 0.5) * PART * CELL - HALF)), ball = new THREE.Sphere(mid, Math.hypot(PART * CELL * 0.71, (hi - lo) / 2 + 14));
    list.push({ mid, geo: index.map((ix) => { const e = new THREE.BufferGeometry(); e.setAttribute("position", P); e.setAttribute("normal", Q); e.setAttribute("aLit", R); e.setIndex(ix); e.boundingSphere = ball; return e; }) }); yield;
  }
  return list;
}

/** Beyond the fine ground: rings that grow coarser, out to the horizon. */
function* beyond() {
  const A = 420, B = 60, p: number[] = [], o: number[] = [], l = new Uint8Array(A * (B + 1) * 4).fill(255);
  for (let j = 0; j <= B; j++) { const R = (FAR - 60) * (15000 / FAR) ** ((j / B) ** 1.2); for (let i = 0; i < A; i++) { const a = (i / A) * 6.28318530718, x = Math.sin(a) * R, z = Math.cos(a) * R, y = R < FAR ? landAt(x, z) - 6 : FLOOR + rise(x, z) - (j < 2 ? 4 : 0), k = kinds(x, z, y), q = (j * A + i) * 4; p.push(x, y, -z); l[q + 2] = k[0] * 255; l[q + 3] = k[1] * 255; } yield; }
  for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) { const a = j * A + i, b = j * A + ((i + 1) % A), c = a + A, d = b + A; o.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setIndex(o); g.computeVertexNormals(); g.setAttribute("aLit", new THREE.BufferAttribute(l, 4, true)); return g;
}

/** The water: wherever the ground goes below its level, with how deep it is; and far out, everywhere. */
function water(g: Float32Array, lamp: (i: number, j: number, o: number) => number): THREE.BufferGeometry {
  const S = N + 1, V = N / 2 + 1, id = new Int32Array(V * V).fill(-1), p: number[] = [], D: number[] = [], sh: number[] = [], o: number[] = [], h = (i: number, j: number) => g[j * 2 * S + i * 2];
  const at = (i: number, j: number) => { const k = j * V + i; if (id[k] < 0) { id[k] = D.length; p.push(i * 2 * CELL - HALF, WATER, HALF - j * 2 * CELL); D.push(clamp((WATER - h(i, j)) / 9)); sh.push(lamp(i * 2, j * 2, 0) / 255, lamp(i * 2, j * 2, 1) / 255); } return id[k]; };
  for (let j = 0; j + 1 < V; j++) for (let i = 0; i + 1 < V; i++) { if (Math.min(h(i, j), h(i + 1, j), h(i, j + 1), h(i + 1, j + 1)) > WATER) continue; const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1); o.push(a, b, c, b, d, c); }
  const n = D.length, A = 48; for (const R of [HALF * 0.99, 15000]) for (let i = 0; i < A; i++) { const a = (i / A) * 6.28318530718; p.push(Math.sin(a) * R * (R < 3e3 ? 1.415 : 1), WATER - (R < 3e3 ? 0.5 : 0), -Math.cos(a) * R * (R < 3e3 ? 1.415 : 1)); D.push(1); sh.push(1, 1); }
  for (let i = 0; i < A; i++) { const a = n + i, b = n + ((i + 1) % A); o.push(a, b, a + A, b, b + A, a + A); }
  const q = new THREE.BufferGeometry(); q.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); q.setAttribute("aD", new THREE.Float32BufferAttribute(D, 1)); q.setAttribute("aS", new THREE.Float32BufferAttribute(sh, 2)); q.setAttribute("normal", new THREE.Float32BufferAttribute(D.flatMap(() => [0, 1, 0]), 3)); q.setIndex(o); return q;
}

/** The base's water, but in the shade where the mountains throw it. */
function lake(feet: { x: number; z: number; r: number }[]): THREE.Material {
  const m = waterMaterial({ feet }), f = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey();
  m.onBeforeCompile = (sh, gl) => { f(sh, gl); sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 aS; varying vec2 vS;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvS = aS;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vS;").replace("#include <lights_fragment_begin>", "#include <lights_fragment_begin>\nreflectedLight.directDiffuse *= vS.x*.75; reflectedLight.directSpecular *= vS.x; reflectedLight.indirectDiffuse *= .35 + .5*vS.y;").replace("#include <opaque_fragment>", "outgoingLight *= .45 + .55*max(vS.x, vS.y*vS.y);\n#include <opaque_fragment>"); };
  m.customProgramCacheKey = () => key + "-shade"; return m;
}
/** Falling water, seen from hundreds of metres: long threads, thinner at the sides, torn further down. uv: across, metres of the way. */
function threads(time: { value: number }): THREE.Material {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => { sh.uniforms.uT = time; sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vF;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvF = uv;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec2 vF; uniform float uT;${NOISE}`).replace("#include <color_fragment>", `
      float go = vF.y*.045 - uT*1.15, a = dn(vec3(vF.x*7., go, 1.)), b = dn(vec3(vF.x*19. + a, go*1.6, 5.)), c = dn(vec3(vF.x*4., go*.45, 9.)), e = smoothstep(0., .28, vF.x)*smoothstep(1., .72, vF.x), k = a*.45 + b*.30 + c*.25;
      diffuseColor.rgb = mix(vec3(.42,.60,.66), vec3(.95,.98,1.), smoothstep(.25, .62, k)); diffuseColor.a = smoothstep(.16, .62, e*(.55 + .9*k))*(.94 - .25*smoothstep(60., 400., vF.y));`).replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += diffuseColor.rgb*.10;"); };
  m.customProgramCacheKey = () => "desert-fall-v1"; return m;
}

/** Waterfalls: into which gorge, where along it (0 … 1), from which side (1: from the left of the way), how wide. */
const FALLS: [number, number, number, number][] = [[1, 0.43, 1, 26], [1, 0.5, 1, 14], [1, 0.36, -1, 12], [1, 0.72, -1, 16], [1, 0.27, 1, 10], [0, 0.31, 1, 12], [0, 0.55, -1, 11], [0, 0.8, 1, 10], [2, 0.36, 1, 16], [2, 0.41, -1, 12]];
/** One of them: down along the wall from its rim, never inside it. Also where it comes down. */
function fall([k, t, side, wide]: (typeof FALLS)[number]): { geo: THREE.BufferGeometry; foot: { x: number; z: number; r: number } } | null {
  const G = GORGES[k], i = Math.round(t * (G.length - 1)), a = G[Math.max(0, i - 2)], b = G[Math.min(G.length - 1, i + 2)], c = G[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (-(b[1] - a[1]) / L) * side, nz = ((b[0] - a[0]) / L) * side, y = (s: number) => landAt(c[0] + nx * s, c[1] + nz * s);
  let rim = 0; for (let s = 20; s < 420; s += 3) if (y(s) > FLOOR + 90 && y(s + 9) - y(s) < 6) { rim = s; break; } if (!rim) return null;
  const top = y(rim) + 0.8, way: [number, number][] = [[rim + 16, Math.max(top, y(rim + 16) + 0.6)], [rim + 6, Math.max(top, y(rim + 6) + 0.6)]]; let s = rim;
  for (let h = top; h > WATER; h -= Math.max(3, (top - WATER) / 70)) { s = Math.min(s, rim + 2 - 0.85 * Math.sqrt(top - h)); while (s > 0 && Math.max(y(s), landAt(c[0] + nx * s + nz * wide * 0.4, c[1] + nz * s - nx * wide * 0.4), landAt(c[0] + nx * s - nz * wide * 0.4, c[1] + nz * s + nx * wide * 0.4)) > h - 1) s -= 1; way.push([s - 1, h]); }
  way.push([s - 1.5, WATER - 0.5]);
  for (let n = 0; n < 14; n++) for (let j = 3; j + 1 < way.length; j++) way[j][0] = Math.min(way[j][0], (way[j - 1][0] + way[j + 1][0]) / 2); // it does not follow every dent
  const p: number[] = [], uv: number[] = [], o: number[] = [], M = 6; let run = 0;
  way.forEach(([S, h], j) => { if (j) run += Math.hypot(S - way[j - 1][0], h - way[j - 1][1]); const w = wide * (0.72 + 0.28 * Math.min(1, j / 9)); for (let q = 0; q <= M; q++) { const u = q / M - 0.5, off = S - 0.9 * Math.cos(u * 3.1); p.push(c[0] + nx * off + nz * u * w, h, -(c[1] + nz * off - nx * u * w)); uv.push(q / M, run); } });
  for (let j = 0; j + 1 < way.length; j++) for (let q = 0; q < M; q++) { const A = j * (M + 1) + q, B = A + M + 1; o.push(A, B, A + 1, A + 1, B, B + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(o); g.computeVertexNormals(); return { geo: g, foot: { x: c[0] + nx * s, z: -(c[1] + nz * s), r: wide * 0.6 } };
}

/** A larch, 1 high. */
function conifer(): THREE.BufferGeometry {
  const parts = [[0.30, 0.16, 0.46], [0.24, 0.36, 0.40], [0.16, 0.60, 0.40]].map(([R, y, h], i) => { const g = new THREE.ConeGeometry(R, h, 7, 1, true); g.rotateY(i * 1.3); g.translate(0, y + h / 2, 0); return g; }); parts.push(new THREE.CylinderGeometry(0.02, 0.03, 0.2, 5, 1, true).translate(0, 0.1, 0) as never);
  const g = mergeGeometries(parts)!; g.deleteAttribute("uv"); const p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const out = Math.hypot(p.getX(i), p.getZ(i)) * 2.6, trunk = i >= p.count - 12; c.set(trunk ? [0.20, 0.12, 0.07] : [0.05 + 0.12 * out, 0.10 + 0.17 * out, 0.03 + 0.03 * out], i * 3); } g.setAttribute("color", new THREE.BufferAttribute(c, 3)); return g;
}

/** A stone arch: half a ring, eaten by wind. */
function arch(a: (typeof ARCHES)[number], y: number, seed: number): THREE.BufferGeometry {
  const g = new THREE.TorusGeometry(a.R, a.r, 18, 90), p = g.attributes.position as THREE.BufferAttribute, r = rng(seed), w = Array.from({ length: 12 }, (_, i) => [(r() - 0.5) * (i < 5 ? 0.16 : 0.5), (r() - 0.5) * (i < 5 ? 0.16 : 0.5), (r() - 0.5) * (i < 5 ? 0.16 : 0.5), r() * 6.28, i < 5 ? 0.13 : 0.05]), v = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const t = Math.atan2(v.y, v.x); c.set(Math.cos(t) * a.R, Math.sin(t) * a.R, 0); let k = foot(Math.sin(t)); for (const q of w) k += q[4] * Math.sin(v.x * q[0] * 2 + v.y * q[1] * 2 + v.z * q[2] * 2 + q[3]); v.sub(c).multiplyScalar(k).add(c); p.setXYZ(i, v.x, v.y, v.z); }
  g.deleteAttribute("uv"); g.rotateY(a.yaw); g.translate(a.x, y, -a.z); g.computeVertexNormals(); g.setAttribute("aLit", new THREE.BufferAttribute(Uint8Array.from({ length: p.count * 4 }, (_, i) => (i % 4 < 2 ? 255 : 0)), 4, true)); return g;
}

/** The mist where water falls into water. */
function spray(feet: { x: number; z: number; r: number }[], time: { value: number }): THREE.Points {
  const p: number[] = [], a: number[] = [], r = rng(5); for (const f of feet) for (let i = 0; i < 16; i++) { p.push(f.x + (r() - 0.5) * f.r * 2.4, WATER + 1, f.z + (r() - 0.5) * f.r * 2.4); a.push(r(), f.r); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("aA", new THREE.Float32BufferAttribute(a, 2)); g.computeBoundingSphere();
  return new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { uT: time }, transparent: true, depthWrite: false, vertexShader: "attribute vec2 aA; uniform float uT; varying float vA; void main(){ float k = fract(aA.x + uT*.13); vec4 p = modelViewMatrix*vec4(position + vec3(sin(aA.x*40.)*k*aA.y, k*aA.y*2.6, cos(aA.x*31.)*k*aA.y), 1.); gl_Position = projectionMatrix*p; gl_PointSize = min(520., aA.y*(1.2 + 2.2*k)*900./max(-p.z, 1.)); vA = sin(k*3.14159)*.30*smoothstep(8., 40., -p.z); }", fragmentShader: "varying float vA; void main(){ float r = length(gl_PointCoord - .5)*2., k = max(0., 1. - r); gl_FragColor = vec4(vec3(.93,.95,.96), k*k*(3. - 2.*k)*vA); }" }));
}

export interface Desert {
  /** Draws the sky (and all that is far): instead of space. */ covers(v: View): boolean;
  /** All of it is worked out and on the graphics card. */ readonly ready: boolean;
  update(v: View, cam: THREE.PerspectiveCamera): void; paint(cam: THREE.PerspectiveCamera): void; show(on: boolean): void;
}

export function createDesert(gl: THREE.WebGLRenderer, ships: THREE.Scene, sun: THREE.DirectionalLight): Desert {
  const root = new THREE.Group(); root.visible = false; ships.add(root);
  // ── the sky ──
  const su = { uR: { value: new THREE.Matrix3() }, uTan: { value: new THREE.Vector2() }, uSize: { value: new THREE.Vector2() }, uT: { value: 0 } }, back = new THREE.Scene(), cam0 = new THREE.PerspectiveCamera();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: su, vertexShader: "void main(){ gl_Position = vec4(position.xy, 0., 1.); }", fragmentShader: /* glsl */ `
    uniform mat3 uR; uniform vec2 uTan, uSize; uniform float uT;${NOISE}
    void main(){
      vec3 rd = normalize(uR*vec3((gl_FragCoord.xy/uSize*2. - 1.)*uTan, -1.)), S = vec3(${SUN.map((q) => q.toFixed(4)).join(",")});
      float e = rd.y, s = max(dot(rd, S), 0.), h = clamp(e, 0., 1.);
      vec3 c = mix(vec3(${HAZE.join(",")}), vec3(.55,.70,.80), smoothstep(.0, .22, h)); c = mix(c, vec3(.23,.45,.72), smoothstep(.12, .85, h));
      c += vec3(.30,.20,.09)*pow(s, 6.)*(1. - h*.6) + vec3(.6,.5,.35)*pow(s, 180.); c += vec3(6.,5.4,4.2)*smoothstep(.99965, .99988, s);
      // a few thin clouds
      if (e > .03) { vec2 q = rd.xz/(e + .12); float n = dn(vec3(q*1.3 + uT*.004, 1.))*.55 + dn(vec3(q*vec2(3.1,5.2) + 4., 2.))*.3 + dn(vec3(q*vec2(8.,13.), 3.))*.15; c = mix(c, vec3(.97,.94,.90), smoothstep(.52, .82, n)*.55*smoothstep(.03, .2, e)); }
      gl_FragColor = vec4(c, 1.);
    }` }));
  quad.frustumCulled = false; back.add(quad);

  // ── what it is made of: in slices while the title is up, or at once if you are quicker ──
  let parts: { mid: THREE.Vector3; geo: THREE.BufferGeometry[]; mesh: THREE.Mesh }[] = [], loose: { at: THREE.Vector3; m: THREE.InstancedMesh; far: number }[] = [], base: ReturnType<typeof createBase> | null = null, built = false, warm = false, gold: THREE.InstancedMesh[] = [], gate: ReturnType<typeof createGate> | null = null;
  // (heights and light come from a worker; where there is none, or you are quicker, they are worked out here)
  const sent: { g?: Float32Array; l?: Uint8Array; off?: boolean } = {}; let hurry = false;
  import("./worker.ts?worker&inline").then(({ default: W }) => { const w = new W(); w.onmessage = (e: MessageEvent) => { Object.assign(sent, e.data); if (sent.l) w.terminate(); }; w.onerror = () => { sent.off = true; w.terminate(); }; }).catch(() => { sent.off = true; });
  function* make(): Generator<void, void> {
    while (!sent.g && !sent.off && !hurry) yield;
    if (sent.g) given(sent.g); else while (!ahead(5)) yield;
    const g = heights(); while (!sent.l && !sent.off && !hurry) yield;
    let lit = sent.l; if (!lit) { lit = new Uint8Array(LS * LS * 4); yield* light(g, lit); } yield;
    const mat = groundMaterial(); parts = (yield* squares(g, lit)).map((q) => { const mesh = new THREE.Mesh(q.geo[0], mat); mesh.receiveShadow = true; root.add(mesh); return { ...q, mesh }; }); yield;
    { const m = new THREE.Mesh(yield* beyond(), mat); root.add(m); } yield;
    ARCHES.forEach((a, i) => { const m = new THREE.Mesh(arch(a, ARCH_Y[i], 40 + i), mat); m.castShadow = m.receiveShadow = true; root.add(m); }); yield;
    { // water, and what falls into it
      const falls = FALLS.map(fall).filter((f) => !!f), m = new THREE.Mesh(water(g, lamps(lit)), lake(falls.map((f) => f.foot))); m.receiveShadow = true; m.renderOrder = -1; root.add(m); yield;
      const all = mergeGeometries(falls.map((f) => f.geo)); if (all) { const q = new THREE.Mesh(all, threads(su.uT)); q.renderOrder = 1; root.add(q); } root.add(spray(falls.map((f) => f.foot), su.uT)); yield;
    }
    // stones, scrub and trees, in fields
    const larch = conifer(), lm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), stone = [0, 1].map((i) => rockGeometry(i + 7, 1)), sm = new THREE.MeshStandardMaterial({ color: 0xa8562f, roughness: 1 }), bush = new THREE.IcosahedronGeometry(1, 1), bm = new THREE.MeshStandardMaterial({ color: 0x6d7a3a, roughness: 1, flatShading: true });
    { const p = bush.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.75 + 0.45 * Math.abs(Math.sin(x * 9 + y * 5) * Math.cos(z * 8 + y * 3)); p.setXYZ(i, x * k, Math.max(-0.2, y * k * 0.7), z * k); } bush.computeVertexNormals(); }
    const r = rng(91), F = 400, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), s = new THREE.Vector3(), P = new THREE.Vector3(), tint = new THREE.Color(), amount = mobile ? 0.45 : 1;
    for (let J = -6; J < 6; J++) for (let I = -6; I < 6; I++) {
      for (const [geo, mt, n, kind] of [[stone[0], sm, 200, 0], [stone[1], sm, 140, 0], [bush, bm, 300, 1], [larch, lm, 1100, 2]] as const) {
        const list: THREE.Matrix4[] = [], cols: number[] = [];
        for (let i = 0; i < n * amount; i++) {
          const x = (I + r()) * F, z = (J + r()) * F, R = Math.hypot(x, z), k = r(), t = r(), c = r(), y = landAt(x, z); if (R > FAR - 8 || y < WATER + 1.5 || Math.hypot(x - clamp(x, -10, 200), z) < 245) continue;
          const flat = flatness(x, z), [al, wet] = kind ? kinds(x, z, y) : [0, 0]; if (flat < (kind === 2 ? 0.8 : kind ? 0.93 : 0.8)) continue;
          if (kind === 2 ? wet * al < 0.42 || noise(x / 60, z / 60) < 0.5 - c : noise(x / 70 + kind * 9, z / 70) < 0.75 - 1.5 * c - (kind ? wet : 0)) continue; // in clumps
          const size = kind === 2 ? 8 + k * 11 : kind ? 0.7 + k * 1.3 : 0.35 + k * k * k * 3.4; M.compose(P.set(x, y + (kind === 2 ? -0.4 : kind ? 0.1 : size * 0.2), -z), Q.setFromEuler(E.set(kind ? 0 : t * 6, k * 60, 0)), s.set(size, size * (kind ? 0.8 + t * 0.5 : 0.75), size)); list.push(M.clone()); cols.push(0.72 + t * 0.5);
        }
        if (!list.length) continue; const m = new THREE.InstancedMesh(geo, mt, list.length); list.forEach((q, i) => { m.setMatrixAt(i, q); m.setColorAt(i, tint.setScalar(cols[i])); }); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); root.add(m); loose.push({ at: m.boundingSphere!.center.clone(), m, far: kind === 2 ? 2600 : kind ? 600 : 800 });
      }
      yield;
    }
    { // palms along the water, where it is warm
      const at: { x: number; y: number; z: number; s: number; yaw: number }[][] = []; for (let i = 0; i < 26000 * amount; i++) { const x = (r() - 0.5) * 2 * FAR, z = (r() - 0.5) * 2 * FAR, y = landAt(x, z), t = r(); if (y < WATER + 0.7 || y > WATER + 26 || kinds(x, z, y)[0] > 0.3 || flatness(x, z) < 0.84 || noise(x / 45, z / 45) < -0.1) continue; const k = Math.floor(x / 500 + 5) * 10 + Math.floor(z / 500 + 5); (at[k] ??= []).push({ x, y: y - 0.3, z: -z, s: 0.8 + t * 0.7, yaw: t * 60 }); }
      for (const l of at) if (l) for (const m of palms(l)) { m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); root.add(m); loose.push({ at: m.boundingSphere!.center.clone(), m, far: 1500 }); }
    }
    yield;
    { // golden balloons
      const b = new THREE.SphereGeometry(1, 28, 20), p = b.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = y < 0 ? 1 - 0.32 * y * y : 1; p.setXYZ(i, p.getX(i) * k, y * 1.18, p.getZ(i) * k); } b.computeVertexNormals();
      const knot = new THREE.ConeGeometry(0.2, 0.28, 12); knot.translate(0, -1.26, 0); const line = new THREE.CylinderGeometry(0.018, 0.018, 2.4, 5); line.translate(0, -2.55, 0);
      const mt = new THREE.MeshStandardMaterial({ color: 0xffb81c, roughness: 0.22, metalness: 0.35, emissive: 0x6b3a00 });
      gold = [b, knot, line].map((g) => { const m = new THREE.InstancedMesh(g, mt, BALLOONS.length); m.castShadow = true; m.frustumCulled = false; root.add(m); return m; });
    }
    base = createBase(); base.group.position.y = FLOOR; root.add(base.group); yield;
    gate = createGate(); gate.group.position.set(0, 0, -GATE.z); root.add(gate.group);
  }
  let work: Generator<void, void> | null = make();
  const push = (ms: number) => { const t = performance.now(); while (work && performance.now() - t < ms) { const waiting = !hurry && !sent.off && (!sent.g || !sent.l); if (work.next().done) { work = null; built = true; } else if (waiting) break; } };
  const amb = ships.children.find((o) => (o as THREE.AmbientLight).isAmbientLight) as THREE.AmbientLight, bounce = ships.children.find((o) => (o as THREE.DirectionalLight).isDirectionalLight && o !== sun) as THREE.DirectionalLight, was = { sun: sun.color.clone(), amb: amb.color.clone(), bounce: bounce.color.clone() };
  const eye = new THREE.Vector3(), dir = new THREE.Vector3(), q = new THREE.Quaternion(); let mine = false;
  const M4 = new THREE.Matrix4(), V3 = new THREE.Vector3(), S3 = new THREE.Vector3(), ZED = new THREE.Vector3(0, 0, 1);
  const on = (v: View) => !!v.level?.m.train;
  /** The shaders, built beside the page (KHR_parallel_shader_compile) for the kind of target they will draw into. */
  let shaders = 0; // 1: on their way, 2: there
  function prepare(cam: THREE.Camera) {
    if (!gl.getContext().getSupportedExtensions()?.includes("KHR_parallel_shader_compile")) { shaders = 2; return; }
    shaders = 1; const tiny = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }), old = gl.getRenderTarget(); gl.setRenderTarget(tiny); root.visible = true;
    const all = [gl.compileAsync(root, cam, ships), gl.compileAsync(back, cam0)]; root.visible = false; gl.setRenderTarget(old); Promise.all(all).then(() => { shaders = 2; tiny.dispose(); }, () => { shaders = 2; });
  }
  /** Drawn once, tiny, while the title is up: shaders built, all of it on the graphics card. */
  function first(cam: THREE.Camera) {
    const tiny = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }), old = gl.getRenderTarget(), all: THREE.Object3D[] = []; root.visible = true; root.traverse((o) => { if (o.frustumCulled) { o.frustumCulled = false; all.push(o); } });
    gl.setRenderTarget(tiny); gl.render(back, cam0); gl.render(ships, cam); gl.setRenderTarget(old); tiny.dispose(); for (const o of all) o.frustumCulled = true; root.visible = false;
  }
  return {
    covers: on, get ready() { return warm; },
    show(yes) { if (!yes) root.visible = false; else root.visible = mine; },
    update(v, cam) {
      if (!on(v)) {
        if (mine) { mine = false; sun.color.copy(was.sun); amb.color.copy(was.amb); bounce.color.copy(was.bounce); } root.visible = false;
        if (v.scene === "title" || v.scene === "warpout") { if (work) push(v.scene === "title" ? 6 : 14); else if (!warm && built) { if (!shaders) prepare(cam); else if (shaders === 2) { warm = true; first(cam); } } } return;
      }
      if (work) { hurry = true; push(1e9); } warm = true; mine = root.visible = true;
      const L = v.level!, look = L.look, c = Math.cos(look), s = Math.sin(look), z = L.d - TRAIN.d;
      // the ship is where the picture's middle is; the ground lies round it (three's z looks back)
      root.rotation.y = -look; root.position.set(-(L.x * c - -z * s) + L.pic, 0, -(L.x * s + -z * c)); root.updateMatrixWorld(); turnU.value.setFromMatrix4(root.matrixWorld);
      eye.copy(cam.position); root.worldToLocal(eye); su.uT.value = v.t; tick(v.t);
      for (const p of parts) { const D = p.mid.distanceTo(eye) - 200, k = (mobile ? 0.6 : 1); p.mesh.geometry = p.geo[D < 300 * k ? 0 : D < 900 * k ? 1 : D < 2100 * k ? 2 : 3]; }
      for (const l of loose) l.m.visible = l.at.distanceTo(eye) < l.far * (mobile ? 0.6 : 1); base!.update((L.m.t - 1 + L.a) / 120); gate!.update((L.m.t - 1 + L.a) / 120, v.scene === "level" ? clamp((L.m.t - 420) / 160) : v.scene === "warpin" ? 1 : 0);
      BALLOONS.forEach((_, i) => { const p = balloonAt(i), t = v.t * 1.1 + i * 1.7, k = (L.m.gold >> i) & 1 ? 0 : 5.4; M4.compose(V3.set(p[0], p[1] + Math.sin(t) * 1.6, -p[2]), q.setFromAxisAngle(ZED, Math.sin(t * 0.7) * 0.09), S3.setScalar(k)); for (const m of gold) m.setMatrixAt(i, M4); }); for (const m of gold) m.instanceMatrix.needsUpdate = true;
      // its own light
      const k = 1 - v.voidLight; dir.set(...SUN).applyAxisAngle(UP, -look); sun.intensity = 3.5 * k; sun.color.setRGB(1, 0.9, 0.74); sun.position.copy(sun.target.position.set(Math.round(v.ship.pos[0]), v.ship.pos[1] - 20, -60)).addScaledVector(dir, 420);
      amb.color.setRGB(0.62, 0.72, 0.95); amb.intensity = 1.15 * k; bounce.color.setRGB(0.95, 0.55, 0.3); bounce.intensity = 0.9 * k; bounce.position.set(0.1, -1, 0.1).multiplyScalar(50);
      const f = ships.fog as THREE.Fog; f.near = 150; f.far = 8500; f.color.setRGB(...HAZE); // (the colour as it is on the screen)
    },
    paint(cam) {
      q.setFromAxisAngle(UP, root.rotation.y).invert().multiply(cam.quaternion); su.uR.value.setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(q)); const t = Math.tan((cam.fov * Math.PI) / 360); su.uTan.value.set(t * cam.aspect, t); su.uSize.value.set(gl.domElement.width, gl.domElement.height);
      gl.render(back, cam0); gl.clearDepth();
    },
  };
}
