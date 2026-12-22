// hull.ts — the material of everything big and hostile: worn paint computed in the shader, no
// textures, like the ship's (forge/material.ts), plus what large hulls need:
//   - worn edges per pixel: the exporter marks which sides of a triangle are real edges of the
//     solid; each corner carries its distance to them, so chips and bright metal sit exactly on
//     the edges, a few centimetres to a few metres wide, at any distance;
//   - plating in three sizes (bay → panel → plate), each with its own tone, some raised or sunk
//     (the normal tips at their borders), seams one pixel wide;
//   - lit windows in rows on the largest hulls;
//   - a hit flash, burn marks with damage, and dissolving when destroyed, per object.
import * as THREE from "three";

export interface HullOpts {
  /** metres per panel, metres per window (0 = none), wear width in metres, grime 0…1 */
  panel?: number; windows?: number; edge?: number; grime?: number; seed?: number; relief?: number;
  /** Use the mesh's own normals, so curved plates look curved (else every triangle is flat). */
  smooth?: boolean;
  /** Seen from inside too. */
  open?: boolean;
}
export interface HullU {
  uPanel: { value: number }; uWin: { value: number }; uEdge: { value: number }; uGrime: { value: number }; uSeed: { value: number }; uRelief: { value: number };
  uFlash: { value: number }; uBurn: { value: number }; uGlow: { value: number }; uTime: { value: number }; uLight: { value: number }; uTint: { value: THREE.Color };
  /** Torn in two: where along x, and which side is left (1 or −1; 0: whole). */
  uCut: { value: THREE.Vector2 };
}

const VERT_HEAD = /* glsl */ `
attribute vec4 surf; attribute vec3 edge3;
varying vec4 vSurf; varying vec3 vObj; varying vec3 vObjN; varying vec3 vEdge;
#ifdef USE_INSTANCING
varying float vInst;
#endif
`;
const VERT_BODY = /* glsl */ `
vSurf = surf; vObj = position; vObjN = normal; vEdge = edge3;
#ifdef USE_INSTANCING
vInst = fract(dot(instanceMatrix[3].xyz, vec3(.137, .071, .0933)));
#endif
`;
const FRAG_HEAD = /* glsl */ `
uniform float uPanel, uWin, uEdge, uGrime, uSeed, uRelief, uFlash, uBurn, uGlow, uTime, uLight;
uniform vec3 uTint; uniform vec2 uCut;
varying vec4 vSurf; varying vec3 vObj; varying vec3 vObjN; varying vec3 vEdge;
#ifdef USE_INSTANCING
varying float vInst;
#endif
float h31(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973) + uSeed * .0137); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float h21(vec2 p) { return h31(vec3(p, 7.)); }
float vnoise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p *= 2.07; a *= .5; } return s; }
float crisp(float x, float at) { float w = max(fwidth(x), 1e-4); return smoothstep(at - w, at + w, x); }
// one size of plating: staggered rows of uneven plates. xy = distance to the border in pixels and in
// plate units, z = the plate's own random number, w = which way its border faces (for the relief)
vec4 plates(vec2 uv, float salt, out vec2 slope) {
  float row = floor(uv.y), wx = mix(.65, 1.7, h21(vec2(row, 11. + salt)));
  float x = uv.x + h21(vec2(row, 3. + salt)) * .8;
  vec2 g = vec2(x / wx, uv.y), f = fract(g), w = max(fwidth(g), vec2(1e-5));
  vec2 dd = min(f, 1. - f), px = dd / w;
  float id = h21(vec2(floor(g.x) + row * 17., row + salt * 3.));
  bool sx = px.x < px.y;
  slope = sx ? vec2(f.x < .5 ? -1. : 1., 0.) : vec2(0., f.y < .5 ? -1. : 1.);
  return vec4(min(px.x, px.y), min(dd.x * wx, dd.y), id, max(w.x, w.y));
}
vec3 gFin; vec3 gHullEmit; float gChip, gScr, gSeam, gRough; vec2 gTilt; 
`;
const FRAG_COLOR = /* glsl */ `
float torn = 1e4;
if (uCut.y != 0.) { torn = (vObj.x - uCut.x) * uCut.y + (vnoise(vObj * .011) - .5) * 420. + (vnoise(vObj * .05) - .5) * 120.; if (torn < 0.) discard; }
vec3 an = abs(normalize(cross(dFdx(vObj), dFdy(vObj)))); // the flat face, also where the light is smooth
bool ax = an.x > an.y && an.x > an.z, ay = !ax && an.y > an.z;
vec2 uvm = ax ? vObj.zy : ay ? vObj.zx : vObj.xy;            // metres on the face, long side along the hull
float kind = vSurf.w, painted = step(vSurf.y, .45) * (1. - step(.01, kind));
gHullEmit = vec3(0.); gTilt = vec2(0.); gSeam = 0.; gRough = 0.;
vec2 s1, s2, s3;
vec4 A = plates(uvm / (uPanel * 4.2), 1., s1), B = plates(uvm / uPanel, 2., s2), C = plates(uvm / (uPanel * .27), 5., s3);
// plates too small to see fade to their mean, so nothing shimmers far away
float fA = 1. - smoothstep(.25, .6, A.w), fB = 1. - smoothstep(.22, .5, B.w), fC = (1. - smoothstep(.15, .4, C.w)) * step(.55, B.z);
float tone = 1. + ((A.z - .5) * .34 * fA + (B.z - .5) * .3 * fB + (C.z - .5) * .16 * fC) * painted;
diffuseColor.rgb *= tone * mix(vec3(1.), uTint, painted);
float seam = max(max((1. - clamp(A.x - .9, 0., 1.)) * fA, (1. - clamp(B.x - .5, 0., 1.)) * fB * .8), (1. - clamp(C.x - .5, 0., 1.)) * fC * .5);
// the border of a raised or sunk plate catches the light: tip the normal there
float rim = uRelief * painted;
gTilt += s1 * smoothstep(.02, .0, A.y) * (A.z > .5 ? 1. : -1.) * fA * rim + s2 * smoothstep(.05, .0, B.y) * (B.z > .45 ? .9 : -.9) * fB * rim;
gSeam = seam * painted;
// recessed vents: some small plates are slatted
float vent = step(.86, B.z) * fB * painted, sl = fract(uvm.y / (uPanel * .07)), sw = fwidth(uvm.y / (uPanel * .07));
diffuseColor.rgb *= mix(1., mix(.45, mix(1.1, .22, smoothstep(.45 - sw, .55 + sw, sl)), 1. - smoothstep(.2, .6, sw)), vent * step(.12, B.y));
// worn edges: vEdge is the distance (m) to each real edge of this triangle
float ed = min(vEdge.x, min(vEdge.y, vEdge.z)), en = vnoise(vObj * (1.1 / uEdge)) * .8 + vnoise(vObj * (4.3 / uEdge)) * .5;
float eN = max(fwidth(ed), 1e-4), wear = 1. - smoothstep(uEdge * (en - .15) - eN * .6, uEdge * (en - .15) + eN * .6, ed);
wear *= step(kind, .01) * step(.1, vSurf.z); // glass does not chip
float cavity = (1. - smoothstep(0., uEdge * 7., ed)) * .22 * painted;       // dirt gathers along edges
float chipN = fbm(vObj * (.55 / uEdge)) * .8 + vnoise(vObj * (2.7 / uEdge)) * .25;
gChip = max(crisp(chipN, .74) * painted * (1. - smoothstep(.2, 1.2, fwidth(vObj.x + vObj.y + vObj.z) / uEdge)), wear);
gScr = vnoise(vec3(uvm.x * .4, uvm.y * 6., 3.) / uEdge * .3);
diffuseColor.rgb *= 1. - cavity;
diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.3,.3,.29), vec3(.62,.6,.56), gScr), gChip * .85);
// grime runs back along the hull; streaks have hard edges
float streak = fbm(vec3(uvm.y * .9, uvm.x * .06, 9.) / (uPanel * .35));
float grime = uGrime * (crisp(streak, .56) * .3 + smoothstep(.35, .8, fbm(vObj / (uPanel * 3.))) * .42) * step(kind, .01);
diffuseColor.rgb *= 1. - grime;
gRough = grime;
diffuseColor.rgb *= 1. - gSeam * .62;
diffuseColor.rgb *= mix(1., .07, step(1.2, kind)); // lamps that are off are dark
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.075, .08, .088), step(1.35, kind)); // radiator fins are bare metal until they glow
// radiator fins: dull red that creeps along them, orange only where they are hottest
{ float n = vnoise(vec3(uvm.x * 1.7, uvm.y * 14., uTime * .5)) * .65 + vnoise(vec3(uvm.x * 5., uvm.y * 31., uTime * .8)) * .45; gFin = mix(vec3(.07, .006, .003), vec3(.95, .15, .02), smoothstep(.42, .95, n * (.55 + .5 * uGlow))); }
// a gun's barrel: dull red first, then orange, near white at its root (vColor.r: how hot this place gets)
if (kind > 1.45) { float q = uGlow * vColor.r; diffuseColor.rgb = vec3(.26, .27, .285); gFin = (vec3(1.3, .1, .012) * smoothstep(.1, .6, q) + vec3(1.5, .75, .1) * smoothstep(.45, 1., q) + vec3(.5, .8, .6) * smoothstep(.85, 1.2, q)) / max(uGlow, .05); }
// windows: short rows of lit squares on some panels of the big hulls
if (uWin > 0.) {
  vec2 wv = uvm / uWin, wi = floor(wv), wf = fract(wv), ww = fwidth(wv);
  float rowOn = step(.80, h21(vec2(floor(wi.x / 14.), wi.y))) * step(.42, h21(wi + 5.));
  float m = step(.22, wf.x) * step(wf.x, .78) * step(.34, wf.y) * step(wf.y, .66);
  float far = smoothstep(.25, .7, max(ww.x, ww.y));
  float lit = mix(m * rowOn, .013, far) * painted * (1. - step(.5, gChip));
  vec3 wc = mix(vec3(1., .56, .20), vec3(.62, .84, 1.), step(.86, h21(wi + 9.)));
  gHullEmit += wc * lit * (1.1 + .9 * h21(wi + 2.)) * uLight;
}
// the torn edge glows
if (uCut.y != 0.) { gHullEmit += vec3(2.6, .8, .16) * exp(-torn / 60.) * (.6 + .8 * vnoise(vObj * .06 + uTime * .6)); if (!gl_FrontFacing) { diffuseColor.rgb *= .25; gHullEmit += vec3(1.1, .3, .05) * exp(-torn / 260.); } }
// damage: soot spreads, its cracks glow
if (uBurn > 0.) {
  float bn = fbm(vObj * (2.6 / uPanel) + 3.) ;
  float b = smoothstep(1. - uBurn * .75, 1. - uBurn * .75 + .12, bn + .25);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.012), b * .85 * step(kind, .01));
  // embers: small patches deep in the soot, not lines
  float em = vnoise(vObj * (5. / uPanel) + 11.) * .7 + vnoise(vObj * (17. / uPanel)) * .3;
  gHullEmit += vec3(1.5, .36, .06) * b * smoothstep(.68, .84, em) * uBurn * (.65 + .35 * sin(uTime * 7. + vObj.x * 3. + vObj.z));
}
`;

let kit: THREE.IUniform | null = null; void kit;
/** A hull material. Clone per object with `hullMaterial(opts)`; all share one program. */
export function hullMaterial(o: HullOpts = {}): THREE.MeshStandardMaterial & { u: HullU } {
  const u: HullU = {
    uPanel: { value: o.panel ?? 3 }, uWin: { value: o.windows ?? 0 }, uEdge: { value: o.edge ?? 0.12 }, uGrime: { value: o.grime ?? 0.6 }, uSeed: { value: o.seed ?? 1 }, uRelief: { value: o.relief ?? 0.5 },
    uFlash: { value: 0 }, uBurn: { value: 0 }, uGlow: { value: 1 }, uTime: { value: 0 }, uLight: { value: 1 }, uTint: { value: new THREE.Color(1, 1, 1) }, uCut: { value: new THREE.Vector2(0, 0) },
  };
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 1, flatShading: !o.smooth, side: o.open ? THREE.DoubleSide : THREE.FrontSide }) as THREE.MeshStandardMaterial & { u: HullU };
  m.u = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\n" + VERT_HEAD).replace("#include <begin_vertex>", "#include <begin_vertex>\n" + VERT_BODY);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\n" + FRAG_HEAD)
      .replace("#include <color_fragment>", "#include <color_fragment>\n" + FRAG_COLOR)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(min(1., vSurf.z + (B.z - .5) * .22 * painted + gRough * .3), .34 + .3 * gScr, gChip);")
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = mix(vSurf.y, .8, gChip);")
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        { vec3 du = ax ? vec3(0,0,1) : ay ? vec3(0,0,1) : vec3(1,0,0), dv = ax ? vec3(0,1,0) : ay ? vec3(1,0,0) : vec3(0,1,0);
          normal = normalize(normal + (viewMatrix * vec4(gHullM * (du * gTilt.x + dv * gTilt.y), 0.)).xyz); }`)
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += mix(mix(vec3(1.9, .74, .17), vColor.rgb * 2.4, step(1.2, vSurf.w)), gFin, step(1.35, vSurf.w)) * step(.01, vSurf.w) * uGlow + gHullEmit;\n{ float rf = pow(max(1. - abs(dot(normalize(vViewPosition), normal)), 0.), 1.6); totalEmissiveRadiance += vec3(1., .58, .26) * uFlash * (.10 + 1.1*rf); }");
    // the object's own axes in the world, for the relief
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying mat3 gHullM;").replace("#include <begin_vertex>", `#include <begin_vertex>
      #ifdef USE_INSTANCING
      gHullM = mat3(modelMatrix) * mat3(instanceMatrix);
      #else
      gHullM = mat3(modelMatrix);
      #endif
      gHullM[0] = normalize(gHullM[0]); gHullM[1] = normalize(gHullM[1]); gHullM[2] = normalize(gHullM[2]);`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying mat3 gHullM;");
  };
  m.customProgramCacheKey = () => (o.smooth ? "hull-v10s" : "hull-v10");
  return m;
}
