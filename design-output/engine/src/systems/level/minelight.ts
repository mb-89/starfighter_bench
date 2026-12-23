// minelight.ts — the light of the mine. Its lamps hang where they hang, and there are far too many for the graphics card; so what each
// of them throws on the rock and the steel round it is worked out once, when these are built (a number of light for every corner), and
// the materials only scale it: whole, out, or red. What moves there is lit by the level's three wandering lamps (mineway.ts, light).
import * as THREE from "three";
import { hullMaterial } from "../fleet/hull.ts";
import { PLACE, FENCES, CAVE, tubeAt } from "../../sim/mission/mine.ts";
import { MINE } from "../../sim/mission/spurs.ts";
import { world, type V } from "./mineplace.ts";

/** s along the way, x, y; colour; how strong; how far off it is half as bright; which way its box faces (in the way's frame: right, up, on),
 *  and its size. set: which switch it hangs on (0 the shafts', 1 the cavern's); p: where it is in the world */
export interface Lamp { s: number; x: number; y: number; c: V; i: number; r: number; n: V; w: number; set: 0 | 1; p: V }
export const SODIUM: V = [1, 0.5, 0.16], COLD: V = [0.62, 0.86, 1], RED: V = [1, 0.09, 0.03];
/** Where a frame of steel stands round the way: every so many metres, closer where it is narrow. */
export const RIBS: number[] = []; {
  const skip = (s: number) => FENCES.some((F) => s > F.s - 5 && s < F.s + F.n * F.step + 2) || [3650, 3745, 3840].some((q) => Math.abs(s - q) < 13) || (s > PLACE.neck - 6 && s < PLACE.shaft + 4) || (s > 2600 && s < 2905) || (s > 3935 && s < 4525);
  for (let s = PLACE.mouth + 22; s < PLACE.exit - 20;) { if (!skip(s)) RIBS.push(s); s += s > PLACE.tight && s < PLACE.neck ? 27 : s > PLACE.shaft ? 46 : 38; }
}
export const LAMPS: Lamp[] = []; {
  const put = (s: number, x: number, y: number, c: V, i: number, r: number, n: V, w: number, set: 0 | 1 = 0) => LAMPS.push({ s, x, y, c, i, r, n, w, set, p: world(s, x, y) });
  // on the frames: now both upper corners, now the middle; every fifth is a cold one. On the way out: the red ones that burn when all else is off
  RIBS.forEach((s, k) => {
    const [w, lo, hi] = tubeAt(s), c = k % 5 === 3 ? COLD : SODIUM, side = k % 2 ? 1 : -1; if (s > PLACE.shaft) { put(s + 1, side * (w + 2), hi * 0.72, RED, 6, 19, [-side, 0, 0], 1.5); return; }
    if (k % 2) for (const q of [-1, 1]) put(s - 1.6, q * (w * 0.72), hi + 5.4, c, 3.6, 15, [0, -1, 0], 2); else put(s - 1.6, 0, hi + 6.4, c, 5, 17, [0, -1, 0], 2.6);
    if (k % 4 === 2) { const q = k % 8 === 2 ? 1 : -1; put(s - 1.6, q * (w + 5.5), lo + 6, c, 2.6, 11, [-q, 0, 0], 1.4); }
  });
  // the mouth: floods round its collar, that shine on the rock outside, and in; and some that stand on the rock
  for (let k = 0; k < 10; k++) { const q = ((k + 0.5) / 10) * Math.PI * 2; put(PLACE.mouth - 17, Math.cos(q) * 52, Math.sin(q) * 45, k % 5 === 2 ? COLD : SODIUM, 9, 34, [-Math.cos(q) * 0.5, -Math.sin(q) * 0.5, 1], 2.6); }
  for (const [x, y] of [[-95, 40], [105, 52], [70, -80], [-120, -64], [16, 112]]) put(PLACE.mouth - 26, x, y, COLD, 8, 36, [0, 0, 1], 3);
  // the gallery and the hall: rows under the roof, cold; warm ones low at the machines
  for (const s of [2625, 2690, 2755, 2820, 2890]) for (const q of [-1, 1]) put(s, q * 26, 40, COLD, 6, 27, [0, -1, 0], 3.4);
  for (const s of [2650, 2790]) for (const q of [-1, 1]) put(s - 16, q * 51, 10, SODIUM, 5, 20, [-q, 0, 0], 2);
  for (const s of [3965, 4060, 4155, 4250, 4345, 4440, 4520]) for (const q of [-1, 1]) put(s, q * 30, 51, COLD, 8.5, 36, [0, -1, 0], 4.4);
  for (const s of [4010, 4100, 4200, 4300, 4400, 4490]) for (const q of [-1, 1]) put(s, q * 65, -20, SODIUM, 5.5, 22, [-q, 0.3, 0], 2.4);
  // the crushers: a warm one before each, that says there is something
  for (const s of [3650, 3745, 3840]) for (const q of [-1, 1]) put(s - 15, q * 31, 0, SODIUM, 6, 18, [-q, 0, 0.6], 2.2);
  // the cavern: floods on the station, on the ledges round the wall, and high on it
  const C = CAVE.d - MINE.at, cav = (a: number, r: number, y: number, c: V, i: number, R: number, w: number, dn = 0.5) => { const k = r > 200 ? -1 : 1; put(C + Math.cos(a) * r, Math.sin(a) * r, y, c, i, R, [Math.sin(a) * k, -dn, Math.cos(a) * k], w, 1); };
  for (let k = 0; k < 14; k++) { const a = ((k + 0.5) / 14) * Math.PI * 2; cav(a, 528, -84 + 14 * (k % 3), k % 3 === 1 ? COLD : SODIUM, 17, 74, 5); }
  for (let k = 0; k < 9; k++) { const a = ((k + 0.25) / 9) * Math.PI * 2; cav(a, 546, 78 + 9 * (k % 2), k % 3 ? SODIUM : COLD, 14, 66, 4.6); }
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; cav(a, 60, 158, COLD, 26, 100, 6.5, 0.3); cav(a + 0.5, 74, -128, SODIUM, 20, 84, 5.5, -0.2); }
}
const cell = 140, grid = new Map<string, Lamp[]>(); for (const l of LAMPS) { const R = l.r * 5.5, [x0, x1, z0, z1] = [l.p[0] - R, l.p[0] + R, l.p[2] - R, l.p[2] + R].map((q) => Math.floor(q / cell)); for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const k = `${x},${z}`, q = grid.get(k); if (q) q.push(l); else grid.set(k, [l]); } }
/** What the lamps throw on a place that faces n (both in the world). both: how much comes round to what looks away (thrown back by the rock) */
export function lightAt(p: V, n: V, o: number[], both = 0.16): number[] {
  o[0] = o[1] = o[2] = 0; const L = grid.get(`${Math.floor(p[0] / cell)},${Math.floor(p[2] / cell)}`); if (!L) return o;
  for (const l of L) { const x = l.p[0] - p[0], y = l.p[1] - p[1], z = l.p[2] - p[2], D = Math.hypot(x, y, z) + 0.5; if (D > l.r * 5.5) continue; const c = (x * n[0] + y * n[1] + z * n[2]) / D, k = ((l.i * (Math.max(0, c) * (1 - both) + both)) / (1 + (D / l.r) ** 2)) * (1 - D / (l.r * 5.5)); o[0] += l.c[0] * k; o[1] += l.c[1] * k; o[2] += l.c[2] * k; }
  return o;
}
/** Gives a shape its light. at: where its frame's zero is in the world; its axes are the world's. */
export function bake(g: THREE.BufferGeometry, at: V): THREE.BufferGeometry {
  const P = g.attributes.position, N = g.attributes.normal, a = new Float32Array(P.count * 3), o = [0, 0, 0];
  for (let i = 0; i < P.count; i++) { lightAt([P.getX(i) + at[0], P.getY(i) + at[1], P.getZ(i) + at[2]], [N.getX(i), N.getY(i), N.getZ(i)], o); a[i * 3] = o[0]; a[i * 3 + 1] = o[1]; a[i * 3 + 2] = o[2]; }
  g.setAttribute("bake", new THREE.BufferAttribute(a, 3)); return g;
}
/** A switch: how bright the light of its lamps is on what they shine on. */
export interface Switch { uLamps: { value: THREE.Color } }
export const newSwitch = (): Switch => ({ uLamps: { value: new THREE.Color(1, 1, 1) } });
/** The hulls' material with that light in it. */
export function steel(o: Parameters<typeof hullMaterial>[0], sw: Switch) {
  const m = hullMaterial(o), was = m.onBeforeCompile;
  m.onBeforeCompile = (sh, gl) => {
    was.call(m, sh, gl); sh.uniforms.uLamps = sw.uLamps; sh.vertexShader = "attribute vec3 bake; varying vec3 vBake;\n" + sh.vertexShader.replace("#include <begin_vertex>", "vBake = bake;\n#include <begin_vertex>");
    sh.fragmentShader = "varying vec3 vBake; uniform vec3 uLamps;\n" + sh.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += (diffuseColor.rgb*.75 + .015) * vBake * uLamps;");
  };
  m.customProgramCacheKey = () => "hull-mine"; return m;
}
/** The rock in here: laid in beds, cut by drills, with ore in it. Drawn larger than the asteroids', for a wall is close all the time. */
export function wallMaterial(sw: Switch): THREE.Material {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.04, roughness: 0.93 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uLamps = sw.uLamps;
    sh.vertexShader = "attribute vec3 bake; varying vec3 vBake, vP;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvBake = bake; vP = position;");
    sh.fragmentShader = "varying vec3 vBake, vP; uniform vec3 uLamps;\n" + sh.fragmentShader.replace("#include <common>", /* glsl */ `#include <common>
      vec3 mh(vec3 p){ p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p, p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx)*2.-1.; }
      vec4 mn(vec3 x){ vec3 i = floor(x), f = x - i, u = f*f*f*(f*(f*6.-15.)+10.), du = 30.*f*f*(f*(f-2.)+1.);
        vec3 ga=mh(i),gb=mh(i+vec3(1,0,0)),gc=mh(i+vec3(0,1,0)),gd=mh(i+vec3(1,1,0)),ge=mh(i+vec3(0,0,1)),gf=mh(i+vec3(1,0,1)),gg=mh(i+vec3(0,1,1)),gh=mh(i+vec3(1,1,1));
        float a=dot(ga,f),b=dot(gb,f-vec3(1,0,0)),c=dot(gc,f-vec3(0,1,0)),d=dot(gd,f-vec3(1,1,0)),e=dot(ge,f-vec3(0,0,1)),g=dot(gf,f-vec3(1,0,1)),h=dot(gg,f-vec3(0,1,1)),k=dot(gh,f-vec3(1,1,1));
        float k1=b-a,k2=c-a,k3=e-a,k4=a-b-c+d,k5=a-c-e+h,k6=a-b-e+g,k7=-a+b+c-d+e-g-h+k;
        return vec4(a+u.x*k1+u.y*k2+u.z*k3+u.x*u.y*k4+u.y*u.z*k5+u.z*u.x*k6+u.x*u.y*u.z*k7, ga+u.x*(gb-ga)+u.y*(gc-ga)+u.z*(ge-ga)+du*(vec3(k1,k2,k3)+u.yzx*vec3(k4,k5,k6)+u.zxy*vec3(k6,k4,k5)+u.yzx*u.zxy*k7)); }
      vec3 wGrad; float wRough;`)
      .replace("#include <color_fragment>", /* glsl */ `#include <color_fragment>
        vec3 q = vP*.085; float fw = length(fwidth(q)); vec4 s = vec4(0.); { float f = 1., a = 1., g = 1.; for (int i = 0; i < 5; i++){ float vis = clamp(1.7 - f*fw*4.5, 0., 1.); if (vis <= 0.) break; vec4 n = mn(q*f + 3.1); s += vec4(n.x*a, n.yzw*g)*vis; f *= 2.13; a *= .5; g *= .74; } } wGrad = s.yzw;
        float bed = vP.y*.055 + vP.x*.012 + s.x*.22, e = fract(bed), layer = mh(vec3(floor(bed), 3., 7.)).x, seam = 1. - smoothstep(.0, .035 + fwidth(bed)*1.5, min(e, 1. - e));
        diffuseColor.rgb = mix(vec3(.085,.075,.072), vec3(.27,.235,.205), clamp(.42 + s.x*.75 + layer*.16, 0., 1.)); diffuseColor.rgb *= 1. - seam*.45;
        float ore = mn(vP*.021 + 40.).x + s.x*.12, wv = fwidth(ore), vein = 1. - smoothstep(.012, .02 + wv, abs(ore - .16)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42,.2,.075), vein*.8); // (copper in it: what they dug for)
        wRough = mix(.93, .42, vein);`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = wRough;")
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n{ vec3 gw = mat3(viewMatrix) * wGrad; normal = normalize(normal - (gw - normal*dot(gw, normal))*.42); }")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vBake * uLamps * (1. + clamp(dot(wGrad, vec3(.35,-.75,.25)), -.55, .8)*.8);");
  };
  m.customProgramCacheKey = () => "mine-wall"; return m;
}
