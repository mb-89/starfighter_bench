// material.ts — worn hard-surface paint, computed in the shader. No textures.
//
// Inputs per vertex (from the kernel): base colour, and surf = (edge, metal,
// rough, glow). On top, from the part's own coordinates (so it sticks to the
// part when the part moves):
//   - panel lines: a staggered grid on each face's two in-plane axes, one pixel
//     wide at any distance (fwidth), dark seam with a light lip;
//   - paint chips: crisp-edged islands of bare metal, denser near edges;
//   - grime: streaks that run backwards (+z), as if blown by flight;
//   - worn edges: chamfer faces are bare, scratched metal.
// Uniforms are shared by all forge materials, so the Wear sliders act at once.

import * as THREE from "three";

export const wearU = {
  uWear: { value: 0.5 },
  uDirt: { value: 0.5 },
  uPanel: { value: 2.4 }, // metres per panel
  uSeed: { value: 3 },
  uGlow: { value: 1 },
  uEnv: { value: 1 },
};

const VERT_HEAD = /* glsl */ `
attribute vec4 surf;
varying vec4 vSurf;
varying vec3 vObj;
varying vec3 vObjN;
`;
const VERT_BODY = /* glsl */ `
vSurf = surf;
vObj = position;
vObjN = normal;
`;

const FRAG_HEAD = /* glsl */ `
uniform float uWear, uDirt, uPanel, uSeed, uGlow;
varying vec4 vSurf;
varying vec3 vObj;
varying vec3 vObjN;
float h31(vec3 p) { p = fract(p * 0.1031 + uSeed * 0.0137); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float h21(vec2 p) { return h31(vec3(p, 7.0)); }
float vnoise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p *= 2.07; a *= 0.5; } return s; }
// a crisp step: one pixel of smoothing, whatever the distance
float crisp(float x, float edge) { float w = max(fwidth(x), 1e-4); return smoothstep(edge - w, edge + w, x); }
// panel seams on the face's in-plane axes; staggered rows; returns (seam, lip, panelId)
vec3 panels(vec2 uv) {
  float row = floor(uv.y);
  float x = uv.x + h21(vec2(row, 3.0)) * 0.8;
  float wx = mix(0.7, 1.6, h21(vec2(row, 11.0)));
  vec2 g = vec2(x / wx, uv.y);
  vec2 f = fract(g), w = fwidth(g);
  vec2 d = min(f, 1.0 - f) / max(w, vec2(1e-4));
  float seam = 1.0 - clamp(min(d.x, d.y) - 0.5, 0.0, 1.0);
  vec2 dl = f / max(w, vec2(1e-4));
  float lip = (1.0 - clamp(min(dl.x, dl.y) - 1.5, 0.0, 1.0)) * (1.0 - seam);
  return vec3(seam, lip, h21(floor(g) + row * 17.0));
}
`;

const FRAG_COLOR = /* glsl */ `
vec3 an = abs(vObjN);
vec2 uv = an.x > an.y && an.x > an.z ? vObj.zy : an.y > an.z ? vObj.xz : vObj.xy;
uv /= uPanel;
float edge = vSurf.x;
float kind = vSurf.w; // glow amount
float painted = step(vSurf.y, 0.45) * (1.0 - edge);
vec3 pn = panels(uv);
// panel-to-panel paint variation
diffuseColor.rgb *= mix(1.0, 0.86 + 0.22 * pn.z, painted);
// chips: noise islands, more of them near worn edges and low down
float chipN = fbm(vObj * 1.7 + 4.0) * 0.75 + vnoise(vObj * 9.0) * 0.25;
float chipT = 1.0 - uWear * (0.42 + 0.25 * edge);
float chip = crisp(chipN, chipT) * painted;
vec3 bare = vec3(0.55, 0.54, 0.52) * (0.8 + 0.4 * vnoise(vObj * 30.0));
// scratches on bare edges
float scratch = vnoise(vec3(vObj.x * 40.0, vObj.y * 40.0, vObj.z * 2.0));
vec3 edgeMetal = mix(vec3(0.42, 0.41, 0.40), vec3(0.72, 0.71, 0.69), scratch);
diffuseColor.rgb = mix(diffuseColor.rgb, edgeMetal, edge * min(1.0, 0.35 + uWear));
diffuseColor.rgb = mix(diffuseColor.rgb, bare, chip);
// grime streaks, stretched backwards along +z
float streak = fbm(vec3(vObj.x * 3.1, vObj.y * 3.1, vObj.z * 0.22) + 9.0);
float grime = crisp(streak + uDirt * 0.55, 0.92) * 0.45 + smoothstep(0.35, 0.9, fbm(vObj * 0.6)) * uDirt * 0.35;
diffuseColor.rgb *= 1.0 - grime * (1.0 - vSurf.w);
// seams last: they cut through everything
diffuseColor.rgb *= 1.0 - pn.x * 0.45 * painted;
diffuseColor.rgb += pn.y * 0.05 * painted;
`;

/** One material for every forge part: the per-vertex attributes do the rest. */
export function forgeMaterial(own: Partial<typeof wearU> = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 1, flatShading: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, wearU, own); // `own`: e.g. a part's own uGlow (radiator heat, ready lights)
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\n" + VERT_HEAD)
      .replace("#include <begin_vertex>", "#include <begin_vertex>\n" + VERT_BODY);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\n" + FRAG_HEAD)
      .replace("#include <color_fragment>", "#include <color_fragment>\n" + FRAG_COLOR)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(vSurf.z, 0.38 + 0.3 * scratch, edge);\nroughnessFactor = mix(roughnessFactor, 0.45, chip);\nroughnessFactor = min(1.0, roughnessFactor + grime * 0.3);")
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = mix(vSurf.y, 0.85, max(edge, chip));")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vSurf.w * uGlow * 0.85;");
  };
  m.customProgramCacheKey = () => "forge-v1";
  return m;
}

/**
 * A small studio light box as an environment map, so metal has something to
 * reflect: dark floor, soft grey walls, two bright strips. Generated, no HDRI.
 */
export function studioEnv(gl: THREE.WebGLRenderer, warm = 1): THREE.Texture {
  const s = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: "varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
    fragmentShader: `varying vec3 d; uniform float warm; void main(){ float y = d.y;
      vec3 c = mix(vec3(0.02,0.022,0.025), vec3(0.16,0.17,0.19), smoothstep(-0.2, 0.6, y));
      c += vec3(1.0,0.95,0.86) * warm * 3.0 * smoothstep(0.985, 0.995, dot(d, normalize(vec3(0.5,0.6,-0.2))));
      c += vec3(0.7,0.8,1.0) * 0.9 * step(0.92, y) * step(abs(d.x), 0.25);
      gl_FragColor = vec4(c, 1.0); }`,
    uniforms: { warm: { value: warm } },
  }));
  s.add(room);
  const pm = new THREE.PMREMGenerator(gl);
  const rt = pm.fromScene(s, 0.02);
  pm.dispose();
  return rt.texture;
}
