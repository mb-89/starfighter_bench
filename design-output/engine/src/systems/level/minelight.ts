// minelight.ts — the light of the mine. Its lamps hang where they hang, and there are far too many for the graphics card; so what each
// of them throws on the rock and the steel round it is worked out once, when these are built (a number of light for every corner), and
// the materials only scale it: whole, out, or red. What moves there is lit by the level's three wandering lamps (mineway.ts, light).
import * as THREE from "three";
import { hullMaterial } from "../fleet/hull.ts";
import { PLACE, FENCES, CAVE, tubeAt } from "../../sim/mission/mine.ts";
import { MINE } from "../../sim/mission/spurs.ts";
import { world, type V } from "./mineplace.ts";
import { WARP, type Warp } from "../../render/warpwindow.ts";
import { DEEP } from "../../sim/mission/deep.ts";

/** s along the way, x, y; colour; how strong; how far off it is half as bright; which way its box faces (in the way's frame: right, up, on),
 *  and its size. set: which switch it hangs on (0 the shafts', 1 the cavern's); p: where it is in the world */
export interface Lamp { s: number; x: number; y: number; c: V; i: number; r: number; n: V; w: number; set: 0 | 1; p: V }
export const SODIUM: V = [1, 0.5, 0.16], COLD: V = [0.62, 0.86, 1], RED: V = [1, 0.09, 0.03];
/** Where a frame of steel stands round the way: every so many metres, closer where it is narrow. */
export const RIBS: number[] = []; {
  const skip = (s: number) => FENCES.some((F) => s > F.s - 5 && s < F.s + F.n * F.step + 2) || [3650, 3745, 3840].some((q) => Math.abs(s - q) < 13) || (s > PLACE.neck - 6 && s < PLACE.shaft + 4) || (s > 2600 && s < 2905) || (s > 3935 && s < 4525);
  for (let s = PLACE.mouth + 22; s < PLACE.exit - 20;) { if (s > DEEP.slabs - 60 && s < PLACE.shaft) { s = PLACE.shaft + 22; continue; } if (!skip(s)) RIBS.push(s); s += s > PLACE.tight && s < PLACE.neck ? 27 : s > PLACE.shaft ? 46 : 38; }
}
/** Of the frames in the deep shaft: those whose lamp still burns. */ const STILL = RIBS.map((s, k) => [s, k]).filter(([s]) => [6500, 6640, 6800, 6960, 7180, 7420, 7700].some((q) => s >= q && s < q + 38)).map(([, k]) => k);
export const LAMPS: Lamp[] = []; {
  const put = (s: number, x: number, y: number, c: V, i: number, r: number, n: V, w: number, set: 0 | 1 = 0) => LAMPS.push({ s, x, y, c, i, r, n, w, set, p: world(s, x, y) });
  // on the frames: now both upper corners, now the middle; every fifth is a cold one. On the way out: the red ones that burn when all else is off
  RIBS.forEach((s, k) => {
    if (s < PLACE.shaft && k % 3 === 1) return; // (not on every one: light and dark go by)
    const [w, lo, hi] = tubeAt(s), c = k % 5 === 3 ? COLD : SODIUM, side = k % 2 ? 1 : -1; if (s > DEEP.at && s < DEEP.slabs) { if (STILL.includes(k)) put(s - 1.6, 0, hi + 6.4, c, 3.4, 16, [0, -1, 0], 2.6); return; } if (s > PLACE.shaft) { put(s + 1, side * (w + 2), hi * 0.72, RED, 6, 19, [-side, 0, 0], 1.5); return; }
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
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; cav(a, 60, 158, COLD, 13, 100, 6.5, 0.3); cav(a + 0.5, 74, -128, SODIUM, 10, 84, 5.5, -0.2); }
}
/** In the shaders: what the lamps give there, held back where it is very much, as an eye would. */ const HOLD = "vec3 held(vec3 c){ return c/(1. + .42*max(c.r, max(c.g, c.b))); }\n";
const cell = 140, grid = new Map<string, Lamp[]>(); for (const l of LAMPS) { const R = l.r * 5.5, [x0, x1, z0, z1] = [l.p[0] - R, l.p[0] + R, l.p[2] - R, l.p[2] + R].map((q) => Math.floor(q / cell)); for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const k = `${x},${z}`, q = grid.get(k); if (q) q.push(l); else grid.set(k, [l]); } }
/** So strong that the pools under the lamps are bright, and what is between them is not. */ const GAIN = 0.5;
/** What the lamps throw on a place that faces n (both in the world). both: how much comes round to what looks away (thrown back by the rock) */
export function lightAt(p: V, n: V, o: number[], both = 0.09, own?: Lamp[]): number[] {
  o[0] = o[1] = o[2] = 0; const L = own ?? grid.get(`${Math.floor(p[0] / cell)},${Math.floor(p[2] / cell)}`); if (!L) return o;
  for (const l of L) { const x = l.p[0] - p[0], y = l.p[1] - p[1], z = l.p[2] - p[2], D = Math.hypot(x, y, z) + 0.5; if (D > l.r * 5.5) continue; const c = (x * n[0] + y * n[1] + z * n[2]) / D, k = ((GAIN * l.i * (Math.max(0, c) * (1 - both) + both)) / (1 + (D / l.r) ** 2.6)) * (1 - D / (l.r * 5.5)); o[0] += l.c[0] * k; o[1] += l.c[1] * k; o[2] += l.c[2] * k; }
  return o;
}
/** Gives a shape its light. at: where its frame's zero is in the world; its axes are the world's. own: these lamps, and no others */
export function bake(g: THREE.BufferGeometry, at: V, own?: Lamp[]): THREE.BufferGeometry {
  const P = g.attributes.position, N = g.attributes.normal, a = new Float32Array(P.count * 3), o = [0, 0, 0];
  for (let i = 0; i < P.count; i++) { lightAt([P.getX(i) + at[0], P.getY(i) + at[1], P.getZ(i) + at[2]], [N.getX(i), N.getY(i), N.getZ(i)], o, 0.09, own); a[i * 3] = o[0]; a[i * 3 + 1] = o[1]; a[i * 3 + 2] = o[2]; }
  g.setAttribute("bake", new THREE.BufferAttribute(a, 3)); return g;
}
/** The same for something that stands (or hardly moves) somewhere: its own frame, and where that is in the world. */
export function bakeAt(g: THREE.BufferGeometry, M: THREE.Matrix4, own?: Lamp[], both = 0.13): THREE.BufferGeometry {
  const P = g.attributes.position, N = g.attributes.normal, a = new Float32Array(P.count * 3), o = [0, 0, 0], p = new THREE.Vector3(), n = new THREE.Vector3(), R = new THREE.Matrix3().setFromMatrix4(M);
  for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i).applyMatrix4(M); n.fromBufferAttribute(N, i).applyMatrix3(R); lightAt([p.x, p.y, p.z], [n.x, n.y, n.z], o, both, own); a.set(o, i * 3); } g.setAttribute("bake", new THREE.BufferAttribute(a, 3)); return g;
}
/** A switch: how bright the light of its lamps is on what they shine on. */
export interface Switch { uLamps: { value: THREE.Color }; /** her beat: where along the way it is now, how strong the light in her veins */ uBeat: { value: THREE.Vector3 } }
export const newSwitch = (): Switch => ({ uLamps: { value: new THREE.Color(1, 1, 1) }, uBeat: { value: new THREE.Vector3(0, 1, 0) } });
/** The hulls' material with that light in it. */
export function steel(o: Parameters<typeof hullMaterial>[0], sw: Switch) {
  const m = hullMaterial(o), was = m.onBeforeCompile;
  m.onBeforeCompile = (sh, gl) => {
    was.call(m, sh, gl); sh.uniforms.uLamps = sw.uLamps; sh.vertexShader = "attribute vec3 bake; varying vec3 vBake;\n" + sh.vertexShader.replace("#include <begin_vertex>", "vBake = bake;\n#include <begin_vertex>");
    sh.fragmentShader = HOLD + "varying vec3 vBake; uniform vec3 uLamps;\n" + sh.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += (diffuseColor.rgb*.75 + .015) * held(vBake) * uLamps;");
  };
  m.customProgramCacheKey = () => "hull-mine"; return m;
}
/** Light from the six sides, for what moves about down there, or is too large for one lamp to stand for all: in the picture's axes. */
export const CUBE = "uniform vec3 uCube[6]; vec3 fromAll(vec3 n){ vec3 q = n*n; return (n.x > 0. ? uCube[0] : uCube[1])*q.x + (n.y > 0. ? uCube[2] : uCube[3])*q.y + (n.z > 0. ? uCube[4] : uCube[5])*q.z; }";
export const newCube = () => ({ value: Array.from({ length: 6 }, () => new THREE.Vector3()) });
const SIX: V[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], out3 = [0, 0, 0];
/** What the lamps throw on something at p (in the world) from each side; turn: how far the picture is turned from the world (rail.f.h); k: their switch */
export function setCube(u: { value: THREE.Vector3[] }, p: V, turn: number, k: THREE.Color, own?: Lamp[]) { const c = Math.cos(turn), s = Math.sin(turn); SIX.forEach((n, i) => { lightAt(p, [n[0] * c + n[2] * s, n[1], n[2] * c - n[0] * s], out3, 0.1, own); u.value[i].set(out3[0] * k.r, out3[1] * k.g, out3[2] * k.b); }); }
/** The hulls' material, for what moves in that light. */
export function movingSteel(o: Parameters<typeof hullMaterial>[0]) {
  const m = hullMaterial(o), was = m.onBeforeCompile, uCube = newCube();
  m.onBeforeCompile = (sh, gl) => { was.call(m, sh, gl); sh.uniforms.uCube = uCube; sh.fragmentShader = HOLD + CUBE + "\n" + sh.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += (diffuseColor.rgb*.75 + .015) * held(fromAll(inverseTransformDirection(normal, viewMatrix)));"); };
  m.customProgramCacheKey = () => "hull-moving"; return Object.assign(m, { cube: uCube });
}
/** The rock in here: laid in beds, cut by drills, with ore in it. Drawn larger than the asteroids', for a wall is close all the time. */
export function wallMaterial(sw: Switch, warp: Warp): THREE.Material {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.04, roughness: 0.93 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uLamps = sw.uLamps; sh.uniforms.uBeat = sw.uBeat; sh.uniforms.tWarp = warp.u.tWarp;
    sh.vertexShader = "attribute vec3 bake; attribute vec2 grown; varying vec3 vBake, vP, vV; varying vec2 vGrown;\n" + sh.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\nvV = mvPosition.xyz;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvBake = bake; vP = position; vGrown = grown;");
    sh.fragmentShader = HOLD + `varying vec3 vBake, vP, vV; varying vec2 vGrown; uniform vec3 uLamps, uBeat; ${WARP}\n` + sh.fragmentShader.replace("#include <common>", /* glsl */ `#include <common>
      vec3 mh(vec3 p){ p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p, p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx)*2.-1.; }
      vec4 mn(vec3 x){ vec3 i = floor(x), f = x - i, u = f*f*f*(f*(f*6.-15.)+10.), du = 30.*f*f*(f*(f-2.)+1.);
        vec3 ga=mh(i),gb=mh(i+vec3(1,0,0)),gc=mh(i+vec3(0,1,0)),gd=mh(i+vec3(1,1,0)),ge=mh(i+vec3(0,0,1)),gf=mh(i+vec3(1,0,1)),gg=mh(i+vec3(0,1,1)),gh=mh(i+vec3(1,1,1));
        float a=dot(ga,f),b=dot(gb,f-vec3(1,0,0)),c=dot(gc,f-vec3(0,1,0)),d=dot(gd,f-vec3(1,1,0)),e=dot(ge,f-vec3(0,0,1)),g=dot(gf,f-vec3(1,0,1)),h=dot(gg,f-vec3(0,1,1)),k=dot(gh,f-vec3(1,1,1));
        float k1=b-a,k2=c-a,k3=e-a,k4=a-b-c+d,k5=a-c-e+h,k6=a-b-e+g,k7=-a+b+c-d+e-g-h+k;
        return vec4(a+u.x*k1+u.y*k2+u.z*k3+u.x*u.y*k4+u.y*u.z*k5+u.z*u.x*k6+u.x*u.y*u.z*k7, ga+u.x*(gb-ga)+u.y*(gc-ga)+u.z*(ge-ga)+u.x*u.y*(ga-gb-gc+gd)+u.y*u.z*(ga-gc-ge+gg)+u.z*u.x*(ga-gb-ge+gf)+u.x*u.y*u.z*(-ga+gb+gc-gd+ge-gf-gg+gh)+du*(vec3(k1,k2,k3)+u.yzx*vec3(k4,k5,k6)+u.zxy*vec3(k6,k4,k5)+u.yzx*u.zxy*k7)); }
      uniform mat4 modelViewMatrix; vec3 wGrad, wVein, wCell; float wRough, wSkin, wHigh;
      // the net of her veins: the borders of cells, two sizes
      vec2 mcell(vec3 p){ vec3 i = floor(p), f = p - i; float a = 9., b = 9.; for (int x=-1;x<=1;x++) for (int y=-1;y<=1;y++) for (int z=-1;z<=1;z++){ vec3 g = vec3(x,y,z), o = g + .5 + .45*mh(i + g) - f; float d = dot(o,o); if (d < a){ b = a; a = d; } else if (d < b) b = d; } return sqrt(vec2(a, b)); }
      vec3 mcid(vec3 p){ vec3 i = floor(p), f = p - i; float a = 9., b = 9., id = 0.; for (int x=-1;x<=1;x++) for (int y=-1;y<=1;y++) for (int z=-1;z<=1;z++){ vec3 g = vec3(x,y,z), o = g + .5 + .45*mh(i + g) - f; float d = dot(o,o); if (d < a){ b = a; a = d; id = mh(i + g + 31.).x; wCell = i + g + .5 + .45*mh(i + g); } else if (d < b) b = d; } return vec3(sqrt(a), sqrt(b), id); }`)
      .replace("#include <color_fragment>", /* glsl */ `#include <color_fragment>
        vec3 q = vP*.085; float fw = length(fwidth(q)); vec4 s = vec4(0.); float rug = .22 + .95*smoothstep(-.22, .30, mn(vP*vec3(.019,.027,.019) + 21.).x); { float f = 1., a = 1., g = .8; // (broken here, worn smooth there)
          for (int i = 0; i < 5; i++){ float vis = clamp(1.7 - f*fw*4.5, 0., 1.); if (vis <= 0.) break; vec4 n = mn(q*f + 3.1); s += vec4(n.x*a, n.yzw*g*(i == 0 ? .7 : rug))*vis; f *= 2.13; a *= .5; g *= .74; } } wGrad = s.yzw;
        float bed = vP.y*.055 + vP.x*.012 + s.x*.22, e = fract(bed), layer = mh(vec3(floor(bed), 3., 7.)).x, seam = 1. - smoothstep(.0, .035 + fwidth(bed)*1.5, min(e, 1. - e));
        diffuseColor.rgb = mix(vec3(.085,.075,.072), vec3(.27,.235,.205), clamp(.42 + s.x*.75 + layer*.16, 0., 1.)); diffuseColor.rgb *= 1. - seam*(.12 + .3*smoothstep(.1, .6, layer*.5 + .5 + s.x));
        float ore = mn(vP*.021 + 40.).x + s.x*.12, wv = fwidth(ore), vein = (1. - smoothstep(.012, .02 + wv, abs(ore - .16)))*smoothstep(.02, .16, mn(vP*.0095 + 70.).x + s.x*.05); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.30,.14,.055), vein*.7); // (copper in it: what they dug for)
        wRough = mix(.93, .42, vein); wVein = vec3(0.); wSkin = wHigh = 0.;
        if (vGrown.x > .02) { // what has grown over it: a dark skin in folds, first in patches, then everywhere; a light runs through its veins now and then
          float n = mn(vP*.030 + 9.).x*.9 + s.x*.22, over = smoothstep(.50 - vGrown.x*1.05, .58 - vGrown.x*1.05, n); vec3 c = mcid(vP*.062 + 3. + s.yzw*.03), cell0 = wCell; vec2 c2 = mcell(vP*vec3(.24,.24,.30) + 5.); float e1 = c.y - c.x, e2 = c2.y - c2.x, w1 = fwidth(e1), near = 1. - smoothstep(.15, .7, fwidth(e2));
          wSkin = over; wHigh = (smoothstep(.0, .5, e1)*2.6 + smoothstep(.0, .45, e2)*1.1*near + s.x*1.2)*over*(1. - smoothstep(.03, .13, w1)); vec3 skin = mix(vec3(.040,.014,.036), mix(vec3(.17,.060,.125), vec3(.24,.10,.13), .5 + .5*c.z), smoothstep(.0, .5, e1)*(.55 + .45*smoothstep(0., .4, e2)*near + .25*(1. - near))); diffuseColor.rgb = mix(diffuseColor.rgb, skin, over*.96); wRough = mix(wRough, .46, over); wGrad *= 1. - over*.8;
          float run = fract((vGrown.y - uBeat.x)/170.), beat = pow(run, 9.)*smoothstep(1., .78, run)*.75 + .035, v1 = 1. - smoothstep(.012, .022 + w1, e1), v2 = (1. - smoothstep(.02, .05 + fwidth(e2), e2))*near; wVein = (vec3(.95,.26,.72)*(v1*.9 + v2*.12)*beat + vec3(.30,.05,.17)*smoothstep(.1, .6, e1)*(.045 + .22*pow(run, 9.)*smoothstep(1., .78, run)))*over*uBeat.y;
          // and where it is thickest some of the cells are not closed: one looks through the wall
          float gap = step(1.50 - .78*vGrown.x, .5 + .5*c.z); if (gap > 0. && vGrown.x > .4) { float e3 = e1 - .13, w3 = fwidth(e3) + .004, in3 = smoothstep(-w3, w3, e3)*over*(1. - smoothstep(420., 700., -vV.z)), lip = exp(-pow((e3 + .03)/.05, 2.))*over; vec3 pic = in3 > 0. ? warpSee(vV, (modelViewMatrix*vec4((cell0 - 3.)/.062, 1.)).xyz, 5.5) : vec3(0.); wVein = mix(wVein, pic*(.2 + .8*smoothstep(0., .25, e3))*.55*(.5 + .5*uBeat.y), in3); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.46,.15,.27), lip); diffuseColor.rgb *= 1. - in3; wHigh += lip*.8; wSkin *= 1. - in3; } }`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = wRough;")
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n{ vec3 gw = mat3(viewMatrix) * wGrad; normal = normalize(normal - (gw - normal*dot(gw, normal))*.42);\nif (wSkin > .01) { vec3 dx = dFdx(vV), dy = dFdy(vV); float hx = dFdx(wHigh), hy = dFdy(wHigh); vec3 r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1); normal = normalize(abs(det)*normal - sign(det)*(hx*r1 + hy*r2)*wSkin*.42); } }")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * held(vBake) * uLamps * (1. + clamp(dot(wGrad, vec3(.35,-.75,.25)), -.55, .8)*.8) + wVein;");
  };
  m.customProgramCacheKey = () => "mine-wall"; return m;
}
