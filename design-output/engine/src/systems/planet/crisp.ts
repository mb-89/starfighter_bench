// crisp — a planet that is sharp to the pixel at any distance, and cheap.
//
// Why the first one looked soft: it added up to 18 octaves of value noise, but each octave
// was half as strong as the last, so everything small was too faint to see, and only the
// coast line had a hard edge. What the eye reads as detail from orbit is SLOPE (light on
// relief), and slope does not fade with scale. So here:
//   - the large forms (continents, ranges, weather with its cyclones) are smooth fields,
//     computed once from the seed into two cube maps: heights and slopes, never colours;
//   - per pixel, a few more octaves of gradient noise carry on where the map stops, down to
//     one pixel, and their exact slopes are lit by the sun;
//   - every border (coast, snow, cloud edge, river) is decided after that, in the pixel, so it
//     is one pixel wide however close you are. Nothing is ever a magnified picture.
//   - it is one pass over the pixels of the planet: no overdraw, the sphere is solved exactly
//     (no polygon at the horizon), and octaves finer than a pixel are never computed.
import { mobile } from "../../core/touch.ts";
import * as THREE from "three";
import type { View } from "../../render/view.ts";
import { SUN_DIR } from "../sky/index.ts";
import * as P from "../../core/params.ts";
import type { PlanetImpl } from "./index.ts";

P.group("ground", "Planet surface", [
  { id: "ground.seed", label: "Seed", min: 0, max: 99, step: 1, def: 23 },
  { id: "ground.turn", label: "Which side you fly over", min: 0, max: 6.28, step: 0.02, def: 0.8 },
  { id: "ground.sea", label: "Sea level", min: -0.4, max: 0.4, step: 0.01, def: 0.02 },
  { id: "ground.relief", label: "Relief", min: 0, max: 3, step: 0.05, def: 1 },
  { id: "ground.clouds", label: "Clouds", min: 0, max: 1, step: 0.01, def: 0.5 },
  { id: "ground.detail", label: "Finest detail (1 = one pixel)", min: 0.5, max: 4, step: 0.1, def: 1 },
]);

const NOISE = /* glsl */ `
vec3 hg(vec3 p){ // a random gradient for a lattice point (integer hash: no patterns far from the origin)
  uvec3 q = uvec3(ivec3(p)) * uvec3(1597334673u, 3812015801u, 2798796415u);
  uint n = (q.x ^ q.y ^ q.z); uvec3 r = n * uvec3(1597334673u, 3812015801u, 2798796415u);
  return vec3(r >> 8u) * (2. / 16777215.) - 1.;
}
// gradient noise with its exact slope: x = value (about −.6 … .6), yzw = d/dp
vec4 gn(vec3 p){
  vec3 i = floor(p), f = p - i, u = f*f*f*(f*(f*6.-15.)+10.), du = 30.*f*f*(f*(f-2.)+1.);
  vec3 ga = hg(i), gb = hg(i+vec3(1,0,0)), gc = hg(i+vec3(0,1,0)), gd = hg(i+vec3(1,1,0)), ge = hg(i+vec3(0,0,1)), gf = hg(i+vec3(1,0,1)), gg = hg(i+vec3(0,1,1)), gh = hg(i+vec3(1,1,1));
  float a = dot(ga,f), b = dot(gb,f-vec3(1,0,0)), c = dot(gc,f-vec3(0,1,0)), d = dot(gd,f-vec3(1,1,0)), e = dot(ge,f-vec3(0,0,1)), g = dot(gf,f-vec3(1,0,1)), h = dot(gg,f-vec3(0,1,1)), k = dot(gh,f-vec3(1,1,1));
  float k1 = b-a, k2 = c-a, k3 = e-a, k4 = a-b-c+d, k5 = a-c-e+h, k6 = a-b-e+g, k7 = -a+b+c-d+e-g-h+k;
  return vec4(a + u.x*k1 + u.y*k2 + u.z*k3 + u.x*u.y*k4 + u.y*u.z*k5 + u.z*u.x*k6 + u.x*u.y*u.z*k7,
    ga + u.x*(gb-ga) + u.y*(gc-ga) + u.z*(ge-ga) + u.x*u.y*(ga-gb-gc+gd) + u.y*u.z*(ga-gc-ge+gg) + u.z*u.x*(ga-gb-ge+gf) + u.x*u.y*u.z*(-ga+gb+gc-gd+ge-gf-gg+gh)
    + du * (vec3(k1,k2,k3) + u.yzx*vec3(k4,k5,k6) + u.zxy*vec3(k6,k4,k5) + u.yzx*u.zxy*k7));
}
float fb(vec3 p, int n){ float a = .5, s = 0.; for (int i = 0; i < n; i++){ s += a*gn(p).x; p = p*2.03 + 17.3; a *= .52; } return s; }
`;

const BAKE_VERT = `varying vec2 vUv2; void main(){ vUv2 = position.xy; gl_Position = vec4(position.xy, 0., 1.); }`;
const FACE = /* glsl */ `
varying vec2 vUv2; uniform int uFace; uniform vec3 uSeed;
vec3 faceDir(){ vec2 t = vUv2; 
  return normalize(uFace==0 ? vec3(1.,-t.y,-t.x) : uFace==1 ? vec3(-1.,-t.y,t.x) : uFace==2 ? vec3(t.x,1.,t.y) : uFace==3 ? vec3(t.x,-1.,-t.y) : uFace==4 ? vec3(t.x,-t.y,1.) : vec3(-t.x,-t.y,-1.)); }
${NOISE}`;

// heights: continents, then ranges that rise where a ridge line runs and wear down on slopes
const LAND = FACE + /* glsl */ `
float height(vec3 p){
  vec3 q = p + uSeed;
  vec3 w = vec3(gn(q*1.7+3.).x, gn(q*1.7+11.).x, gn(q*1.7+23.).x);
  float c = fb(q*1.25 + w*.55, 6) * 1.5;
  // ranges: ridged noise, only in belts
  float belt = smoothstep(-.02, .3, gn(q*1.9 + w*.8 + 40.).x + .06);
  float r = 0., a = .5, prev = 1.; vec3 s = q*5.5 + w*1.2;
  for (int i = 0; i < 6; i++){ float n = 1. - abs(gn(s).x)*2.1; n = max(n, 0.); n *= n; r += a*n*prev; prev = clamp(n*1.3, 0., 1.); s = s*2.07 + 9.1; a *= .5; }
  return c + belt * (r - .15) * .42 * smoothstep(-.16, .16, c);
}
void main(){
  vec3 p = faceDir(), t = normalize(abs(p.y) < .9 ? cross(p, vec3(0,1,0)) : cross(p, vec3(1,0,0))), b = cross(p, t);
  const float e = .0022;
  float h = height(p), hx = height(normalize(p + t*e)), hy = height(normalize(p + b*e));
  gl_FragColor = vec4(h, ((hx-h)*t + (hy-h)*b) / e);
}`;
// weather: cover, swirled by cyclones; how puffy it is; how wet the land below is; a second, higher layer
const AIR = FACE + /* glsl */ `
vec3 swirl(vec3 p){
  for (int i = 0; i < 11; i++){
    vec3 r = normalize(hg(vec3(float(i)*7. + 3., 5., 9.) + floor(uSeed)));
    r.y = clamp(r.y, -.72, .72) ; r.y += sign(r.y)*.12; r = normalize(r);
    float R = .1 + .17*fract(float(i)*.618), d = acos(clamp(dot(p, r), -1., 1.)) / R;
    if (d > 3.) continue;
    float a = sign(r.y) * 5.2 * exp(-d*d*.9) / (1. + d*2.);
    p = p*cos(a) + cross(r, p)*sin(a) + r*dot(r, p)*(1. - cos(a));
  }
  return p;
}
void main(){
  vec3 p = faceDir(), s = swirl(p), q = s + uSeed*1.3;
  vec3 w = vec3(gn(q*2.3+5.).x, gn(q*2.3+15.).x*.4, gn(q*2.3+25.).x);
  vec3 z = vec3(q.x, q.y*1.9, q.z);                    // weather is drawn out along the latitudes
  float c = fb(z*2.1 + w*.9, 7) * 1.25;
  float lat = abs(p.y);
  c += .10*exp(-pow((lat-.08)/.1, 2.)) - .16*exp(-pow((lat-.42)/.13, 2.)) + .12*smoothstep(.55, .8, lat);
  float puff = smoothstep(-.15, .3, gn(q*3.1 + 60.).x + .1);
  float wet = .5 + 1.1*fb(p*2.2 + uSeed + 80., 4) - .35*exp(-pow((lat-.4)/.16, 2.)) + .2*exp(-pow(lat/.2, 2.));
  float high = fb(vec3(s.x*3., s.y*9., s.z*3.) + w*1.6 + 31., 6);
  gl_FragColor = vec4(c, puff, wet, high);
}`;

const VERT = /* glsl */ `varying vec2 vNdc; void main(){ vNdc = position.xy; gl_Position = vec4(position.xy, 0., 1.); }`;
export const AIR_TOP = 0.006;
const FRAG = /* glsl */ `
precision highp float;
varying vec2 vNdc;
uniform mat4 uProjInv, uCam; uniform vec3 uC, uSun, uSeed; uniform mat3 uGround, uCloud;
uniform float uPix, uSea, uRelief, uCover, uTexel, uDetail;
uniform samplerCube tLand, tAir;
${NOISE}
const float TOP = ${AIR_TOP.toFixed(4)}, H = .0025, CH = .0022;
float edge(float x, float at, float w){ return clamp((x - at)/max(w, 1e-6) + .5, 0., 1.); }
// carry on where the map stops: octaves from the map's texel down to one pixel
// returns value (amplitude 1 at the first octave) and slope; fw = one pixel on the unit sphere
vec4 fine(vec3 p, float f, float fw, float gain, int most){
  vec4 s = vec4(0.); float a = 1.;
  for (int i = 0; i < most; i++){
    float vis = clamp(1.75 - f*fw*3.7*uDetail, 0., 1.); if (vis <= 0.) break;
    vec4 n = gn(p*f); s += vec4(n.x*a, n.yzw*a*f) * vis; f *= 2.13; a *= gain; p += .137;
  }
  return s;
}
void main(){
  vec4 v = uProjInv * vec4(vNdc, 1., 1.);
  vec3 ray = normalize(mat3(uCam) * (v.xyz / v.w));
  float along = dot(uC, ray);
  vec3 near = uC - ray*along; float h = length(near), top = 1. + TOP;
  if (along <= 0. || h >= top + uPix*along) discard;
  vec3 col = vec3(0.);
  float pw = uPix * along;                                   // a pixel's width at the limb, in radii
  float cov = clamp((1. - h)/pw + .5, 0., 1.);                // the limb, one pixel wide
  vec3 at = -near;
  if (cov > 0.) {
    float hh = min(h, .99999), tHit = along - sqrt(1. - hh*hh);
    vec3 N = normalize(ray*tHit - uC); at = N;
    float cosi = max(dot(N, -ray), .015), fw = uPix * tHit / sqrt(cosi);
    float lod = log2(max(fw / uTexel, 1.));
    float day = dot(N, uSun);
    // ── ground ──
    vec3 p = uGround * N;
    vec4 L = textureLod(tLand, p, lod);
    float rough = clamp(length(L.yzw)*.55, 0., 1.), rise = L.x - uSea;
    float f0 = .42 / uTexel;
    float amp = (.0035 + .017*rough) ;
    vec4 F = fine(p + uSeed*.1, f0, fw, .47, 6);
    float ht = rise + F.x*amp;
    vec3 g = L.yzw + F.yzw*amp;
    float hw = max(length(g)*fw, 1e-5);                       // how much height one pixel covers
    float land = edge(ht, 0., hw);
    vec4 W = textureLod(tAir, p, lod);
    float lat = abs(p.y), wet = W.z + F.x*.10, steep = length(g);
    vec3 sand = mix(vec3(.36,.235,.125), vec3(.50,.37,.235), clamp(.5 + F.x*.9 + rise, 0., 1.));
    vec3 green = mix(vec3(.040,.062,.022), vec3(.095,.115,.038), clamp(.5 + F.x*1.1, 0., 1.));
    vec3 rock = mix(vec3(.115,.088,.068), vec3(.25,.205,.165), clamp(.5 + F.x*1.2, 0., 1.));
    vec3 grd = mix(sand, green, smoothstep(.44, .60, wet));
    grd = mix(grd, rock, smoothstep(.10, .30, ht + steep*.03 + F.x*.05));
    // rivers and lakes: the zero line of a slow field, in low wet land
    float rv = gn(p*14. + uSeed + W.x*.6).x + F.x*.035, rw = max(fw*16., 1e-5);
    float river = (1. - edge(abs(rv), .0045, rw)) * min(1., .0075/rw) * smoothstep(.36, .5, wet) * (1. - smoothstep(.06, .16, ht));
    grd = mix(grd, vec3(.012,.04,.06), river);
    // snow: on height and toward the poles, cut by the relief
    float snowAt = .40 - .62*smoothstep(.62, .97, lat), sn = ht + F.x*.07;
    float snow = edge(sn, snowAt, hw*1.3 + .004); grd = mix(grd, vec3(.74,.79,.86), snow);
    // the sea: the shelf shows through, deep water is nearly black
    float depth = max(-ht, 0.);
    vec3 sea = mix(vec3(.0035,.0125,.036), vec3(.006,.040,.072), exp(-depth*11.));
    sea = mix(sea, vec3(.030,.150,.155), exp(-depth*62.));
    sea *= 1. + F.x*.22 + W.x*.35;
    sea = mix(sea, vec3(.30,.36,.34), (1. - edge(depth, .0011, hw)) * .5);   // surf
    float ice = edge(lat + F.x*.035 + L.x*.05, .865, fw*2.); sea = mix(sea, vec3(.62,.70,.78), ice);
    // light: the sun on the relief's own slope
    vec3 gt = transpose(uGround) * g; gt -= N*dot(gt, N);
    vec3 n = normalize(N - gt * uRelief * (.075 + .07*rough) * land);
    float dl = max(dot(n, uSun), 0.) * smoothstep(-.05, .1, day);
    vec3 hv = normalize(uSun - ray); float nh = max(dot(N, hv), 0.);
    vec3 surf = mix(sea, grd, land);
    vec3 sunC = vec3(3.1,2.95,2.7), skyC = vec3(.17,.22,.31) * smoothstep(-.12, .3, day);
    // ── clouds: their own shell, their own turn ──
    float hc = min(h, 1. + CH - 1e-5), tc = along - sqrt((1.+CH)*(1.+CH) - hc*hc);
    vec3 Nc = normalize(ray*tc - uC), pc = uCloud * Nc;
    float cut = mix(.34, -.10, uCover);
    // shadow on the ground, thrown away from the sun
    vec3 ps = uCloud * normalize(N + uSun*CH*1.6/max(day, .25));
    vec4 S = textureLod(tAir, ps, lod); float f1 = .36 / uTexel;
    float sc = S.x + gn(ps*f1).x*.09 + gn(ps*f1*2.13 + .137).x*.05;
    float shadow = smoothstep(cut - .01, cut + .06, sc) * .62;
    vec3 lit = surf * (sunC*dl*(1. - shadow) + skyC);
    lit += vec3(1.,.86,.66) * (pow(nh, 60.)*.10 + pow(nh, 420.)*.9) * (1. - land) * (1. - ice) * (1. - shadow) * step(0., day);
    vec4 A = textureLod(tAir, pc, lod);
    vec4 C = fine(pc + 3.3, f1, fw, .5, 6);
    float puff = A.y;
    float k = A.x + C.x*(.06 + .08*puff), kw = max(length(C.yzw)*(.06 + .08*puff)*fw, fw*2.);
    float a = edge(k, cut, kw);
    float thick = smoothstep(cut - .02, cut + .17, k);
    // fair-weather puffs: small cells where the cover is thin
    float cell = C.x*.55 + A.x - cut, pa = edge(cell, .13, max(length(C.yzw)*.55*fw, fw*2.)) * smoothstep(-.32, -.06, A.x - cut) * puff;
    a = max(a, pa*.85);
    float veil = smoothstep(.10, .34, A.w + C.x*.09) * .26;   // thin high streaks
    vec3 cg = transpose(uCloud) * C.yzw; cg -= Nc*dot(cg, Nc);
    // big forms are lit too: compare the cover with a step toward the sun
    vec3 sp = uCloud * uSun; float bump = A.x - textureLod(tAir, normalize(pc + sp*uTexel*2.5), lod).x;
    float cl = clamp(.84 + bump*4.5 + dot(cg, uSun)*-.0022*(.5 + puff), .40, 1.22), cday = smoothstep(-.09, .22, day);
    vec3 cc = vec3(.90,.92,.96) * mix(.70, 1., thick) * cl * cday * 1.12 + vec3(.004,.006,.010);
    float ca = max(a * mix(.42, .985, thick), veil * (1. - a));
    lit = mix(lit, cc, ca);
    // the air between: thin, blue, toward the horizon
    float chord = min(TOP/cosi, 2.*sqrt(top*top - 1.)), haze = 1. - exp(-chord*1.9);
    lit = mix(lit, vec3(.19,.36,.68)*cday, haze);
    col = pow(max(lit, 0.), vec3(1./2.2)) * cov;
  }
  // the thin bright line of air on the limb
  float lim = h >= 1. ? 2.*sqrt(max(top*top - h*h, 0.)) * exp(-(h - 1.)/H) * smoothstep(0., .07, along) : 0.; // (from inside the air, on the way down, no edge level with you)
  float litA = smoothstep(-.2, .3, dot(normalize(at), uSun));
  col += vec3(.30,.58,1.) * (1. - exp(-lim*18.)) * litA * .86 * (1. - cov);
  gl_FragColor = vec4(col, cov);
}`;

// which way it is turned: your orbit crosses the warm and temperate belts, not the ice
const tilt = new THREE.Matrix4().makeRotationZ(1.12), turn = new THREE.Matrix4();

export function createCrisp(gl: THREE.WebGLRenderer): PlanetImpl {
  const scene = new THREE.Scene();
  const N = new URLSearchParams(typeof location === "undefined" ? "" : location.search).has("lowbake") || mobile ? 512 : 1024;
  const cube = () => new THREE.WebGLCubeRenderTarget(N, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
  const land = cube(), airT = cube();
  const bakeU = { uFace: { value: 0 }, uSeed: { value: new THREE.Vector3() } };
  const quadG = new THREE.PlaneGeometry(2, 2), bakeCam = new THREE.Camera(), bakeScene = new THREE.Scene();
  const bakeMat = (f: string) => new THREE.ShaderMaterial({ vertexShader: BAKE_VERT, fragmentShader: f, uniforms: bakeU, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
  const mats = [bakeMat(LAND), bakeMat(AIR)], bq = new THREE.Mesh(quadG, mats[0]);
  bq.frustumCulled = false; bakeScene.add(bq);
  let baked = NaN;
  const seedVec = (s: number) => new THREE.Vector3((s * 0.731) % 9, (s * 1.317) % 7, (s * 2.113) % 8);
  function bake() {
    const s = P.get("ground.seed");
    if (s === baked) return;
    baked = s;
    bakeU.uSeed.value.copy(seedVec(s));
    const was = gl.getRenderTarget(), auto = gl.autoClear;
    gl.autoClear = false;
    [land, airT].forEach((t, i) => { bq.material = mats[i]; for (let f = 0; f < 6; f++) { bakeU.uFace.value = f; gl.setRenderTarget(t, f); gl.render(bakeScene, bakeCam); } });
    gl.setRenderTarget(was); gl.autoClear = auto;
  }
  const u = {
    uProjInv: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Matrix4() }, uC: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector3(...SUN_DIR) }, uSeed: bakeU.uSeed,
    uGround: { value: new THREE.Matrix3() }, uCloud: { value: new THREE.Matrix3() }, uPix: { value: 0.001 }, uSea: { value: 0 }, uRelief: { value: 1 }, uCover: { value: 0.5 }, uTexel: { value: 2 / N }, uDetail: { value: 1 },
    tLand: { value: land.texture }, tAir: { value: airT.texture },
  };
  const quad = new THREE.Mesh(quadG, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
  quad.frustumCulled = false;
  scene.add(quad);
  quad.onBeforeRender = (_r, _s, cam) => { u.uProjInv.value.copy((cam as THREE.PerspectiveCamera).projectionMatrixInverse); u.uCam.value.copy(cam.matrixWorld); };
  const M = new THREE.Matrix4(), D = new THREE.Matrix4(), axis = new THREE.Vector3(), drift = new THREE.Vector3(0.2, 1, 0.1).normalize();
  return {
    scene,
    update(v, pix) {
      bake();
      const th = Math.min(v.planet.theta, 1.5);
      quad.visible = th > 0.0005;
      const k = 1 / Math.sin(Math.max(th, 1e-4));
      u.uC.value.set(v.planet.dir[0] * k, v.planet.dir[1] * k, v.planet.dir[2] * k);
      u.uPix.value = pix; u.uSea.value = P.get("ground.sea"); u.uRelief.value = P.get("ground.relief"); u.uCover.value = P.get("ground.clouds"); u.uDetail.value = P.get("ground.detail");
      // turning under you as you fly round the orbit, about the axis across your path
      M.makeRotationAxis(axis.set(...v.planet.axis), v.planet.spin).multiply(tilt).multiply(turn.makeRotationY(P.get("ground.turn")));
      u.uGround.value.setFromMatrix4(M).transpose();
      D.makeRotationAxis(drift, v.planet.spin * 0.12 + v.t * 0.0006); M.multiply(D);
      u.uCloud.value.setFromMatrix4(M).transpose();
    },
  };
}
