// cavernlook.ts — what the great cave is made of: its shaders. All of them end in air(): the haze, which takes its glow from the
// map of light (cavern.ts, chart()) at six places along the way from the eye, wider and blurrier the farther out. Colours come
// out as they are on the screen, like the desert's own water and sky; brighter than 1 glows (render/post.ts).
import * as THREE from "three";
import { mobile } from "../../core/touch.ts";
import { BOX } from "./cavernspace.ts";

export const U = { uT: { value: 0 }, uEye: { value: new THREE.Vector3() }, uGrain: { value: null as THREE.Texture | null }, uMap: { value: null as THREE.Texture | null }, uRect: { value: new THREE.Vector4(BOX.x0 - 20, -BOX.z1 - 20, BOX.x1 - BOX.x0 + 40, BOX.z1 - BOX.z0 + 40) } };
export const AIR = /* glsl */ `
  uniform float uT; uniform vec3 uEye; uniform sampler2D uMap; uniform vec4 uRect;
  vec4 lightAt(vec3 p, float lod){ vec4 m = textureLod(uMap, (p.xz - uRect.xy)/uRect.zw, lod); return m*m*vec4(4., 4., 4., 1.); }
  vec3 air(vec3 col, vec3 p){
    vec3 d = p - uEye; float L = length(d), t0 = 0.; d /= L; vec3 g = vec3(0.);
    for (int i = 0; i < ${mobile ? 4 : 6}; i++) { float t1 = ${mobile ? "i == 0 ? 50. : i == 1 ? 160. : i == 2 ? 420. : 1000." : "i == 0 ? 24. : i == 1 ? 70. : i == 2 ? 150. : i == 3 ? 300. : i == 4 ? 560. : 1000."}; if (L <= t0) break; float s = min(L, t1) - t0, m = t0 + s*.5; vec3 q = uEye + d*m; vec4 e = lightAt(q, log2(1. + s*.05)); float low = exp(-max(0., q.y + 325.)*.0135); g += (min(e.rgb, vec3(1.6))*low*.62 + e.a*vec3(.80, .93, 1.)*.34)*s*exp(-m*.0017); t0 = t1; }
    float f = 1. - exp(-L*.00105); vec3 deep = mix(vec3(.040, .105, .135), vec3(.060, .180, .205), smoothstep(-170., -360., mix(uEye.y, p.y, .7)));
    return col*(1. - f) + deep*f + (1. - exp(-g*.0034))*vec3(.92, 1., 1.)*.62;
  }`;
const V = "varying vec3 vO, vN; varying vec4 vL;", mat = (vert: string, frag: string, o: THREE.ShaderMaterialParameters = {}) => new THREE.ShaderMaterial({ uniforms: U, vertexShader: vert, fragmentShader: AIR + frag, ...o });

/** The rock: cold slate in beds, some ochre in it, wet low down, moss that glows a little. Grain laid on from three sides, lit from where most of the light at that corner comes. */
export const ROCK = () => mat(`attribute vec4 aL, aD; varying vec3 vD; ${V} void main(){ vO = position; vN = normal; vL = vec4(aL.rgb*aL.rgb*4., aL.a); vD = aD.xyz; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }`, /* glsl */ `
  varying vec3 vD; ${V} uniform sampler2D uGrain;
  vec4 lay(vec3 p, vec3 w, out vec3 g){ vec4 a = texture2D(uGrain, p.zy), b = texture2D(uGrain, p.xz + .37), c = texture2D(uGrain, p.xy + .71); vec2 x = a.rg - .5, y = b.rg - .5, z = c.rg - .5; g = vec3(0., x.y, x.x)*w.x + vec3(y.x, 0., y.y)*w.y + vec3(z.x, z.y, 0.)*w.z; return a*w.x + b*w.y + c*w.z; }
  void main(){
    vec3 n = normalize(vN), w = pow(abs(n), vec3(5.)); w /= w.x + w.y + w.z; float away = length(vO - uEye); vec3 e = (uEye - vO)/away, g1, g2, g3 = vec3(0.);
    vec4 a = lay(vO*vec3(1., 2.1, 1.)/117., w, g1), b = lay(vO*vec3(1., 1.7, 1.)/37., w, g2), c = vec4(.5); float near = smoothstep(230., 40., away); if (near > 0.) c = mix(c, lay(vO/9.1, w, g3), near);
    vec3 q = normalize(n - (g1*1.7 + g2*1.0 + g3*near*.6)), D = normalize(vD + 1e-4);
    // beds of stone: nearly level, some darker, some with rust in them
    float bed = texture2D(uGrain, vec2(vO.y/47. + a.a*.35, .13 + vO.x*.00021)).a, fine = texture2D(uGrain, vec2(vO.y/9.1 + b.a*.3, .6)).b, h = a.b*.45 + b.b*.4 + c.b*.15;
    vec3 col = mix(vec3(.070, .098, .118), vec3(.205, .245, .255), smoothstep(.25, .75, h)); col = mix(col, vec3(.235, .160, .095), smoothstep(.50, .72, bed)*.55); col *= .70 + .6*fine*b.b + .30*c.b; col *= mix(.66, 1.12, smoothstep(.15, .5, h));
    float wet = smoothstep(-322., -345., vO.y + a.a*14.); col *= 1. - .42*wet;
    float l0 = max(dot(n, D), 0.)*.75 + .25, l1 = max(dot(q, D), 0.)*.75 + .25; vec3 lit = vL.rgb*clamp(l1/l0, .18, 2.1);
    vec3 amb = mix(vec3(.10, .19, .21), vec3(.17, .33, .37), q.y*.5 + .5)*(.35 + .65*vL.a)*.50; float open = vL.a*(.45 + .75*h);
    vec3 o = col*(lit*3.0*(.35 + .65*vL.a) + amb)*open*1.5;
    float sp = pow(max(dot(q, normalize(D + e)), 0.), 26.); o += vL.rgb*sp*(.05 + .30*wet)*open; float rim = pow(1. - max(dot(q, e), 0.), 3.); o += vec3(.020, .060, .070)*rim*open;
    // moss with its own light, on what looks up
    float moss = smoothstep(.30, .85, n.y)*smoothstep(.52, .74, a.a + (b.b - .5)*.5)*smoothstep(-240., -300., vO.y); o += vec3(.012, .115, .095)*moss*(.35 + 1.5*b.b*b.b) + vec3(.10, .75, .62)*moss*smoothstep(.70, .82, c.b)*near*.5;
    gl_FragColor = vec4(air(pow(o, vec3(1./2.2)), vO), 1.);
  }`);

/** Fungi, crystals, old steel: a colour, and how much it glows. What glows breathes, very slowly. */
export const THING = () => mat(`attribute vec4 aL, aC; varying vec4 vC; ${V} void main(){ vO = position; vN = normal; vL = vec4(aL.rgb*aL.rgb*4., aL.a); vC = vec4(pow(aC.rgb, vec3(2.2)), aC.a*3.); gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }`, /* glsl */ `
  varying vec4 vC; ${V} uniform sampler2D uGrain;
  void main(){
    vec3 n = normalize(vN), e = normalize(uEye - vO); vec4 t = texture2D(uGrain, vec2(vO.x + vO.z, vO.y)/11.); float fr = 1. - abs(dot(n, e)), pulse = .88 + .12*sin(uT*.8 + vO.x*.03 + vO.z*.021);
    vec3 o = vC.rgb*(.65 + .7*t.b)*(vL.rgb*2. + mix(vec3(.10, .17, .19), vec3(.20, .36, .40), n.y*.5 + .5))*(.35 + .65*vL.a); o += vC.rgb*vC.a*(.62 + .5*fr*fr + .35*t.b)*pulse; o += vL.rgb*pow(fr, 3.)*.10; o = o/(1. + .28*o); o += max(0., max(o.r, max(o.g, o.b)) - .55)*.35;
    gl_FragColor = vec4(air(pow(o, vec3(1./2.2)), vO), 1.);
  }`);

/** The lakes: nearly black, but they carry the light round them: the way the eye's ray is thrown back is followed up to three heights, and the map says what shines there. */
export const SHEET = () => mat("varying vec3 vO; void main(){ vO = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }", /* glsl */ `
  varying vec3 vO; uniform sampler2D uGrain;
  void main(){
    vec3 e = vO - uEye; float L = length(e); e /= L; float calm = smoothstep(900., 60., L);
    // ripples: a few long waves, bent by slow blotches so that no two places look alike
    float w0 = texture2D(uGrain, vO.xz/190. + uT*.0015).a, w1 = texture2D(uGrain, vO.zx/83. - uT*.002).a; vec2 p = vO.xz + vec2(w0, w1)*15., a = vec2(0.);
    for (int i = 0; i < 5; i++) { float k = .16*pow(1.75, float(i)), t = float(i)*2.4 + 1.; vec2 v = vec2(cos(t), sin(t)); a += v*cos(dot(p, v)*k + uT*sqrt(9.8*k)*.7)*(i > 2 ? calm : 1.)*(.6 + .8*w1); }
    vec2 b = a; vec3 n = normalize(vec3(a*.034*(.35 + .65*calm), 1.).xzy), r = reflect(e, n); r.y = max(abs(r.y), .035); r = normalize(r);
    vec3 g = vec3(0.); for (int i = 0; i < 3; i++) { float h = i == 0 ? 16. : i == 1 ? 42. : 95., s = min(h/r.y, 520.); vec3 q = vO + r*s; vec4 m = lightAt(q, 1. + log2(1. + s*.02)); g += (m.rgb*(i == 0 ? .50 : i == 1 ? .40 : .16) + m.a*vec3(.85, .95, 1.)*.42)*exp(-s*.0016); }
    float fr = .05 + .95*pow(1. - max(dot(-e, n), 0.), 4.); vec4 here = lightAt(vO, 1.); float web = pow(1. - abs(texture2D(uGrain, vO.xz/61. + a*.012 + uT*.004).a*1.9 - 1.), 6.);
    vec3 o = vec3(.002, .013, .019) + here.rgb*vec3(.012, .030, .034) + vec3(.012, .13, .15)*web*(.08 + here.rgb*.40)*calm; o = mix(o, g*g*.34 + g*.10 + vec3(.004, .015, .020), fr);
    float glint = smoothstep(1.7, 3.0, length(b)); o += (g*1.1 + .03)*glint*(.06 + .5*fr)*(.3 + .7*calm);
    gl_FragColor = vec4(air(pow(o, vec3(1./2.2)), vO), 1.);
  }`);

/** Falling water: its pattern belongs to the drops (when each left the edge), so it stretches as they gain speed. */
export const FALL = () => mat("attribute vec2 aLay; varying vec2 vU, vY; varying vec3 vO; void main(){ vO = position; vU = uv; vY = aLay; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }", /* glsl */ `
  varying vec2 vU, vY; varying vec3 vO; uniform sampler2D uGrain;
  void main(){ float born = uT - vU.y; float a = texture2D(uGrain, vec2(vU.x/21., born*.21)).b, b = texture2D(uGrain, vec2(vU.x/8.3 + .3, born*.47)).b, k = a*.55 + b*.45, o = smoothstep(.30, .62, k + smoothstep(0., .5, vY.x)*.22 - vY.y*.08)*smoothstep(0., .30, vY.x)*mix(.92, .55, vY.y);
    vec3 l = lightAt(vO, 1.).rgb, c = mix(vec3(.20, .42, .48), vec3(.78, .95, 1.), smoothstep(.3, .75, k))*(.62 + .5*min(vec3(1.), l)); gl_FragColor = vec4(air(c, vO), o); }`, { transparent: true, depthWrite: false, side: THREE.DoubleSide });

/** Light in the air: shafts (0), halos (1), mist (2). They fade before the eye goes through them. */
export const GLOW = () => mat(`attribute vec4 aQ, aC; attribute float aKind; varying vec4 vC; varying vec3 vP; varying float vK; uniform float uT; uniform vec3 uEye;
  void main(){ vec3 p = position, d = uEye - p; vK = aKind; vP = vec3(aQ.xy, position.x*.13 + position.z*.07); float L;
    if (aKind < .5) { vec3 s = normalize(vec3(d.z, 0., -d.x)); p += s*aQ.x*aQ.z*(1.35 - .5*aQ.y) + vec3(-14., 0., 9.)*(1. - aQ.y); p.y += aQ.y*aQ.w; L = length(d.xz); }
    else { if (aKind > 1.5) p += vec3(sin(uT*.11 + p.z), .35*sin(uT*.17 + p.x), cos(uT*.09 + p.x))*7.; d = normalize(uEye - p); L = length(uEye - p); vec3 s = normalize(vec3(d.z, 0., -d.x)), u = cross(d, s); p += (s*aQ.x + u*(aQ.y*2. - 1.)*(aKind > 1.5 ? .45 : 1.))*aQ.z; }
    vC = aC; vC.a *= smoothstep(aQ.z*.5, aQ.z*2.2 + 14., L)*exp(-L*.0011); gl_Position = projectionMatrix*modelViewMatrix*vec4(p, 1.); }`, /* glsl */ `
  varying vec4 vC; varying vec3 vP; varying float vK; uniform sampler2D uGrain;
  void main(){ float a; if (vK < .5) { float x = 1. - vP.x*vP.x, g = texture2D(uGrain, vec2(vP.x*.21 + vP.z, uT*.004 + vP.z)).a; a = x*x*(.35 + 1.1*g)*(.30 + .70*vP.y)*smoothstep(0., .08, vP.y); } else { vec2 q = vec2(vP.x, vP.y*2. - 1.); float r = max(0., 1. - dot(q, q)); a = vK > 1.5 ? r*(.25 + 1.2*texture2D(uGrain, q*.16 + vP.z + uT*.004).a) : r*r*r; }
    gl_FragColor = vec4(vC.rgb*vC.a*a, 1.); }`, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });

const sized = "gl_PointSize = clamp(uPx*S/max(1., -q.z), 1.2, 22.);";
/** How many pixels a metre is at a metre's distance: from the projection, for a picture about 1000 high. */
const px = "float uPx = projectionMatrix[1][1]*520.;";
/** Glow-worms on the vault: each a small steady light with its own slow breath. */
export const WORMS = () => mat(`attribute vec2 aQ; varying vec3 vC; uniform float uT; uniform vec3 uEye; void main(){ ${px} vec4 q = modelViewMatrix*vec4(position, 1.); float S = 1.0 + 1.3*aQ.y, L = length(position - uEye); gl_Position = projectionMatrix*q; ${sized} vC = mix(vec3(.25, .95, 1.), vec3(.55, 1., .80), aQ.x)*(.35 + .9*aQ.y)*(.75 + .25*sin(uT*.6 + aQ.x*40.))*exp(-L*.0013)*min(1., uPx*S/max(1., -q.z)*.7 + .35); }`, "varying vec3 vC; void main(){ float d = max(0., 1. - length(gl_PointCoord - .5)*2.); gl_FragColor = vec4(vC*(d*d + .4*d)*1.3, 1.); }", { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
/** Spores: they hang in a box that goes with the eye, and shine as the place they are in does. */
export const MOTES = () => mat(`varying vec3 vC; uniform float uT; uniform vec3 uEye; uniform sampler2D uMap; uniform vec4 uRect; void main(){ ${px} const float B = 190.; vec3 w = position*B + vec3(sin(uT*.21 + position.y*30.)*4. + uT*.9, uT*.7 + sin(uT*.4 + position.x*50.)*2., cos(uT*.17 + position.z*30.)*4.), p = uEye + (fract((w - uEye)/B) - .5)*B; vec4 q = modelViewMatrix*vec4(p, 1.); float L = length(p - uEye), S = .16 + .22*fract(position.x*91.7); gl_Position = projectionMatrix*q; gl_PointSize = clamp(uPx*S/max(1., -q.z), 1.4, 9.); vec4 m = textureLod(uMap, (p.xz - uRect.xy)/uRect.zw, 1.); vC = (m.rgb*m.rgb*1.6 + m.a*m.a*.9 + vec3(.05, .14, .13))*smoothstep(95., 50., L)*smoothstep(2., 12., L)*min(1., uPx*S/max(1., -q.z)*.7); }`, "varying vec3 vC; void main(){ float d = max(0., 1. - length(gl_PointCoord - .5)*2.); gl_FragColor = vec4(vC*d, 1.); }", { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
