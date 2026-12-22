// shaders.ts — the sky, the ground and the clouds of the descent. All of them work in the air's own frame: metres, y up,
// the flight goes to −z, the sun stands still. uO = where the camera is, uR = which way it looks.
import { BASE, TOP, CIRRUS, RADIUS } from "./haze.ts";
import { TILE, REACH, LAND } from "./bake.ts";

const f = (x: number) => x.toFixed(1);
const COMMON = /* glsl */ `
precision highp float; precision highp sampler3D;
uniform mat3 uR; uniform vec2 uTan; uniform vec3 uO, uSun, uZen, uHor, uSunC, uSkyC, uBall; uniform vec4 uPl, uSky; // uPl: the planet's direction, its half angle; uSky: band, overhead, rim, see
uniform float uPix, uT;
vec3 enc(vec3 c){ return pow(max(c, 0.), vec3(1./2.2)); }
// the sky as colour (linear) and how much of the stars it hides
vec4 sky(vec3 rd){
  float e = acos(clamp(dot(rd, uPl.xyz), -1., 1.)) - uPl.w, g = exp(-max(e, 0.)/uSky.x), g2 = exp(-max(e, 0.)/(uSky.x*.32));
  float s = max(dot(rd, uSun), 0.), full = max(uSky.y, 0.);
  vec3 c = mix(uZen, uHor, g*.82 + g2*.18);
  c += vec3(1., .80, .56) * (pow(s, 5.)*.055 + pow(s, 40.)*.12 + pow(s, 400.)*.3) * full * (.5 + .5*g);
  float a = mix(uSky.y, uSky.z, max(g, g2)); // below the rim: the air over the ground, thin when you look down
  if (e < 0.) a = uSky.z*(.10 + .90*exp(e*(1. + e*e*4.)/(uSky.x*.9)));
  return vec4(c, a);
}
// what lies between you and something m metres away: the colour of the horizon there, warmer towards the sun
vec3 mist(vec3 rd){ vec3 h = normalize(vec3(rd.x, max(rd.y, .015), rd.z)); float s = max(dot(h, uSun), 0.); return mix(uZen, uHor, .93) + vec3(1., .80, .56)*pow(s, 5.)*.06; }
`;
/** The land: the map that repeats, and slow swells over it that drown half of it further off, so that it never looks laid out in squares. */
const LANDS = /* glsl */ `
uniform sampler2D tLand;
float sunk(vec2 p){ float m = sin(p.x/9100. + 1.3*sin(p.y/13000.) + .6) + sin(p.y/7300. + 1.4*sin(p.x/15000.) + 2.) + .5*sin((p.x + p.y)/4100.); return 1500.*smoothstep(-.5, 1.3, m)*smoothstep(2200., 6500., abs(p.x)); }
`;
export const FULL_VERT = "void main(){ gl_Position = vec4(position.xy, 1., 1.); }";
/** The sky, over the stars and over the planet's rim. */
export const SKY = COMMON + /* glsl */ `
uniform vec2 uSize;
void main(){
  vec3 rd = normalize(uR * vec3((gl_FragCoord.xy/uSize*2. - 1.)*uTan, -1.));
  vec4 c = sky(rd); float s = dot(rd, uSun);
  vec3 col = enc(c.rgb); // the sun's disc, where the air would hide it
  col += vec3(1., .95, .86) * smoothstep(.99985, .99994, s) * 7.;
  gl_FragColor = vec4(col*c.a, c.a);
}`;

// ── the ground: a fan of rings round you, heights from the map, coarser with distance exactly as the map's own levels ──
export const GROUND_VERT = COMMON + LANDS + /* glsl */ `
uniform mat4 uVP; uniform float uHead, uFlat;
varying vec3 vP; varying float vD;
void main(){
  float r = position.y, a = position.x + uHead; vec2 rel = vec2(sin(a), -cos(a))*r, xz = uO.xz + rel;
  float h = max(textureLod(tLand, xz/${f(LAND)} + .5, log2(max(r*.047/(${f(LAND)}/2048.), 1.))).r - sunk(xz), 0.);
  vP = vec3(xz.x, h, xz.y); float drop = r*r/${f(2 * RADIUS)};
  vec3 q = vec3(rel.x, h - drop - uO.y, rel.y); vD = length(q);
  gl_Position = uVP * vec4(q, 1.);
#ifdef FLAT_AT
  gl_Position.z = uFlat * gl_Position.w; // (the same picture again among the ships, as one flat depth: clouds stand behind hills)
#endif
}`;
export const GROUND = COMMON + LANDS + /* glsl */ `
uniform sampler2D tWisp; uniform sampler3D tVol; uniform float uIn, uShade; uniform vec3 uCam;
varying vec3 vP; varying float vD;
void main(){
  vec2 uv = vP.xz/${f(LAND)} + .5; vec3 rd = normalize(vP - vec3(uO.x, uO.y, uO.z)); rd.y = min(rd.y, vP.y > 2. ? 1. : -.0015);
  vec4 m = texture2D(tLand, uv);
  float near = exp(-vD/1800.), px = vD*uPix, h = m.r - sunk(vP.xz), w = max(fwidth(h), .02);
  // Land and water are each worked out only where they are, so the maps have to be told how large a pixel is. One number,
  // between its length and its width on the ground: far cheaper than the full answer, and leaning to the length, so that it rather blurs than flickers.
  vec2 gx = dFdx(vP.xz), gy = dFdy(vP.xz); float g1 = max(length(gx), length(gy)), g2 = max(abs(gx.x*gy.y - gx.y*gy.x)/max(g1, 1e-6), 1e-6), lm = .72*log2(max(g1, 1e-6)) + .28*log2(g2); vec3 land = vec3(0.), water = vec3(0.);
#define MAP(t, at, size) textureLod(t, (at)/(size), lm + log2(float(textureSize(t, 0).x)/(size)))
#define PAM(t, at, size) textureLod(t, ((at)/(size)).yx, lm + log2(float(textureSize(t, 0).x)/(size)))
  // the clouds' shadows: the light that reaches their feet above this spot, towards the sun
  vec3 q = vP + uSun*((${f(BASE)} + 40. - vP.y)/uSun.y); float shade = mix(1., textureLod(tVol, vec3(q.x/${f(TILE)} + .5, .03, q.z/${f(TILE)}), 1.).g, uShade); shade = .22 + .78*shade;
  vec3 sunL = uSunC*2.6*shade;
  if (h > -w) {
    vec4 fine = PAM(tLand, vP.xz, 1171.), wisp = MAP(tWisp, vP.xz, 760.), wide = PAM(tWisp, vP.xz, 5200.);
    float rough = clamp(length(m.gb)*1.6, 0., 1.);
    vec2 g = m.gb + (fine.gb*(.35 + .5*rough) + (vec2(wisp.b, wisp.a) - .5)*.25)*near*smoothstep(1., 12., h);
    vec3 n = normalize(vec3(-g.x, 1., -g.y)); float steep = 1. - n.y, t = wide.b*1.4 - .7 + (wisp.a - .5)*.8;
    float wood = smoothstep(.02, .16, m.a*.55 + (wisp.b - .5)*.35 + (wide.a - .5)*.9 - .02) * smoothstep(5., 16., h) * (1. - smoothstep(330., 520., h + wisp.a*90.)) * (1. - smoothstep(.22, .34, steep));
    vec3 grass = mix(vec3(.085,.150,.030), vec3(.200,.215,.060), clamp(.5 + t, 0., 1.)), forest = mix(vec3(.018,.050,.016), vec3(.040,.085,.022), wisp.a);
    vec3 rock = mix(vec3(.14,.115,.09), vec3(.29,.25,.205), clamp(fine.a*.7 + .5, 0., 1.)), sand = vec3(.52,.42,.27);
    vec3 c = mix(grass, forest, wood);
    c = mix(c, rock, clamp(smoothstep(.13, .26, steep + (wisp.b - .5)*.12) + smoothstep(420., 800., h + fine.a*120.), 0., 1.));
    c = mix(sand, c, smoothstep(2.5, 6., h + (wisp.a - .5)*3.));
    c = mix(c, vec3(.80,.85,.92), smoothstep(760., 960., h + fine.a*110. - steep*500.));
    // near you: tufts, single trees, stones
    if (px < 4.) { vec4 z1 = MAP(tWisp, vP.xz, 97.), z2 = PAM(tWisp, vP.xz, 23.); float q = exp(-px/.9), q2 = exp(-px/.22), tree = smoothstep(.56, .66, z1.a*.6 + z2.b*.4)*wood;
      c *= 1. + ((z1.b - .5)*1.3*q + (z2.a - .5)*1.1*q2)*smoothstep(.5, 5., h); c *= mix(1., .55, tree*q); }
    float sun = max(dot(n, uSun), 0.);
    land = c*(sunL*sun + uSkyC*(.62 + .38*n.y) + vec3(.10,.12,.05)*sun*shade);
  }
  if (h < w) {
    float depth = max(-h, 0.);
    vec4 w1 = MAP(tWisp, vP.xz + uT*2.5, 210.), w2 = PAM(tWisp, vP.xz - uT*1.3, 67.), w3 = MAP(tWisp, vP.xz, 1330.);
    vec2 wv = (vec2(w1.b, w1.a) - .5)*.34*exp(-px/9.) + (vec2(w2.a, w2.b) - .5)*.42*exp(-px/2.5) + (vec2(w3.b, w3.a) - .5)*.10;
    vec3 wn = normalize(vec3(wv.x, 1., wv.y)); float cosi = clamp(dot(wn, -rd), .02, 1.), F = .02 + .98*pow(1. - cosi, 5.)*.72;
    vec3 body = mix(vec3(.004,.042,.080), vec3(.012,.115,.140), exp(-depth/14.)); body = mix(body, vec3(.10,.36,.33), exp(-depth/2.6)*.8);
    vec3 r = reflect(rd, wn); r.y = abs(r.y); vec3 hv = normalize(uSun - rd);
    float slick = mix(420., 130., clamp(px/5., 0., 1.)), glit = pow(max(dot(wn, hv), 0.), slick);
    water = body*(sunL*uSun.y*.9 + uSkyC) + mix(uHor, uZen*1.4, sqrt(clamp(r.y, 0., 1.)))*F*(.55 + .45*shade) + uSunC*glit*2.2*shade;
    // surf: a white line that comes and goes along the shore, and a few crests
    float surf = smoothstep(.62, .78, sin(depth*5.5 - uT*1.1 + w1.b*7.)*.5 + .5 - depth*.42 + w2.a*.28) + smoothstep(.9 + w, .1, depth)*.75;
    surf = max(surf*exp(-px/14.), smoothstep(.66, .80, w1.b*.42 + w2.b*.36 + w2.a*.24)*.30*exp(-vD/900.));
    water = mix(water, vec3(.85,.90,.92)*(sunL*uSun.y*.4 + uSkyC*.9), clamp(surf, 0., 1.));
  }
  vec3 col = mix(water, land, clamp(h/w + .5, 0., 1.));
  // the air between: thicker near the ground than over you
  float along = vD*mix(1., 2300.*(1. - exp(-uO.y/2300.))/max(uO.y, 1.), .8);
  col = mix(col, mist(rd), 1. - exp(-along/uSky.w*1.15));
  gl_FragColor = vec4(enc(col)*uIn, uIn);
}`;

// ── the clouds: one ray per pixel of a smaller picture. The block tells how far the nearest cloud is, so clear air is
// crossed in a few leaps; inside, the light is read, not searched for. Two pictures come out: everything, and what is
// so near (NEAR) that it lies over the ships too. ──
export const NEAR = 200;
export const CLOUDS = COMMON + /* glsl */ `
uniform sampler3D tVol, tDet; uniform sampler2D tWisp; uniform vec2 uSize; uniform vec4 uPuff[PUFFS]; uniform vec3 uFlow; uniform float uGrow, uOn, uCell, uCir;
layout(location = 0) out vec4 oAll; layout(location = 1) out vec4 oNear;
const vec3 S = vec3(1./${f(TILE)}, 1./${f(TOP - BASE)}, 1./${f(TILE)});
// how far along the ray a height is reached (the planet is round): x first, y second; none: x > y
vec2 reach(float up, float h){ float a = (1. - up*up)/${f(2 * RADIUS)}, c = uO.y - h, D = up*up - 4.*a*c; if (D < 0.) return vec2(1., 0.); D = sqrt(D); float q = -.5*(up + (up < 0. ? -D : D)), r1 = q/max(a, 1e-12), r2 = c/(abs(q) < 1e-9 ? 1e-9 : q); return vec2(min(r1, r2), max(r1, r2)); }
void main(){
  vec3 rd = normalize(uR * vec3((gl_FragCoord.xy/uSize*2. - 1.)*uTan, -1.));
  float mu = dot(rd, uSun), T = 1., W = 0., nT = 1.; vec3 C = vec3(0.), nC = vec3(0.); bool near = true;
  vec3 sunC = uSunC, air = mist(rd);
  // the sheet of cirrus: fibres in two directions
  vec4 ci = vec4(0.);
  { vec2 cr = reach(rd.y, ${f(CIRRUS)}); float t = cr.x > 0. ? cr.x : cr.y; if (cr.x > cr.y) t = -1.; if (t > 0. && t < 1.6e5 && uCir > 0.) {
      vec2 q = (uO + rd*t).xz; vec4 a = texture(tWisp, vec2(q.x*.8 + q.y*.45, q.y*.9 - q.x*.35)/21000.), b = texture(tWisp, q.yx/5300. + .3), c = texture(tWisp, q/47000.);
      float d = clamp(a.r*(.45 + .9*b.r) + a.r*a.r*.5, 0., 1.)*smoothstep(.36, .60, c.a) ; d = 1. - exp(-d*1.6/clamp(abs(rd.y)*1.6, .35, 1.));
      vec3 cc = sunC*(.72 + .9*pow(max(mu, 0.), 12.)) + uSkyC*.18; float hz = 1. - exp(-t/(uSky.w*3.2));
      ci = vec4(mix(cc, air, hz), 1.)*d*uCir*exp(-t/1.1e5)*.8; } }
  if (uO.y > ${f(CIRRUS)}) { C += ci.rgb; T *= 1. - ci.a; }
  float t0 = 0., t1 = 6.5e4;
  { vec2 top = reach(rd.y, ${f(TOP)}), foot = reach(rd.y, ${f(BASE)}); bool hit = foot.x < foot.y;
    if (uO.y > ${f(TOP)}) { if (top.x > top.y) t1 = -1.; else { t0 = top.x; t1 = min(t1, hit && foot.x > 0. ? foot.x : top.y); } if (t0 < 0.) t1 = -1.; }
    else if (uO.y > ${f(BASE)}) t1 = min(t1, hit && foot.x > 0. ? foot.x : top.y);
    else { t0 = foot.y; t1 = min(t1, top.y); }
    t0 = max(t0, 0.); }
  if (uOn > 0. && t1 > t0) {
    float t = t0, own = 0., dw = 1e4, tw = t0; int back = 0; float jit = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
    for (int i = 0; i < 58; i++) {
      if (t > t1 || T < .015) break;
      if (near && t > ${f(NEAR)}) { near = false; nT = T; nC = C; }
      vec3 p = uO + rd*t; p.y += t*t*(1. - rd.y*rd.y)/${f(2 * RADIUS)}; float lod = clamp(log2(max(t*uPix*1.3/uCell, .001)), 0., 4.);
      vec4 v = textureLod(tVol, vec3(p.x*S.x + .5, (p.y - ${f(BASE)})*S.y, p.z*S.z), lod);
      float d = (.5 - v.r)*${f(2 * REACH)}, ax = abs(p.x);
      // The lane that is kept free for you is a tunnel, not a trench: well over and under your way clouds stand in it too.
      float off = abs(p.y - uO.y - uFlow.y/uFlow.z*(p.z - uO.z));
      d -= 170.*smoothstep(430., 640., off)*(1. - smoothstep(350., 900., ax))*smoothstep(-.6, 1.2, sin(p.z*.0037 + p.x*.004) + sin(p.z*.0083 - p.x*.0061 + 1.));
      if (ax < 420. && off > 390.) { vec4 v2 = textureLod(tVol, vec3(p.x*S.x*.8 + p.z*S.z*.2, (p.y - ${f(BASE)})*S.y, p.z*S.z*.8 - p.x*S.x*.3 + .27), lod); float d2 = max(max((.5 - v2.r)*${f(2 * REACH)} - 30., ax - 400.), 480. - off); if (d2 < d) { d = d2; v = v2; } }
      // more here, less there, over tens of kilometres: the block must not show that it repeats
      d += (170.*sin(p.x*.00043 + 1.7*sin(p.z*.00021))*sin(p.z*.00037 + p.x*.00011 + 1.) - uGrow)*smoothstep(150., 900., ax);
      // what you fly through, and scraps that rush past: only in your lane
      float dp = 1e4, up = 0., pr = 0.;
      if (uPuff[2].w + uPuff[3].w + uPuff[4].w <= 0.) ; else if (ax < 240.) for (int j = 0; j < PUFFS; j++) { float r = uPuff[j].w; if (r <= 0.) continue; vec3 q = (p - uPuff[j].xyz)*vec3(.9, 1.35, .85); float l = length(q) - r; if (l < dp) { dp = l; up = dot(q, uSun)/r; pr = r; } }
      else d = min(d, ax - 164.);
      bool puff = dp < d; d = min(d, dp);
      if (d > 75.) { dw = d; tw = t; back = 0; t += max(d - 48., t*.03); continue; }
      float per = puff ? clamp(pr*2.2, 45., 120.) : 330.; vec3 dq = p/per; float lf = log2(max(t*uPix*32./per, 1.));
      float n = textureLod(tDet, dq, lf).r, amp = puff ? min(60., pr*1.15) : 34. + 112.*textureLod(tDet, p.yzx/1130., 0.).r;
      d += (.52 - n)*amp;
      if (t < 5000. && d < 30.) { float n2 = textureLod(tDet, p.zxy/97. + .31, lf + 1.77).g; d += (.5 - n2)*(puff ? min(28., pr*.6) : 25.)*(1. - t/5000.); }
      float st = clamp(t*.03, 3.5, max(10., t*.016));
      if (d > 0.) { dw = d; tw = t; back = 0; t += max(d*.9, st*(.8 + .4*jit)); continue; }
      // just gone in: back to where the surface was, or the steps would show as terraces
      if (back < 3 && dw < 1e3 && t > tw && (back == 0 || -d > st)) { back++; t = mix(tw, t, clamp(dw/(dw - d), .02, 1.)) + st*(.1 + .3*jit); continue; }
      float deep = -d, dens = clamp(deep/26., 0., 1.)*(puff ? .034 : .070)*uOn, a = 1. - exp(-dens*st);
      // light: what the block says, then the small relief: is there more or less cloud a few steps towards the sun?
      float n3 = textureLod(tDet, (p + uSun*26.)/per, lf).r, rel = clamp(.86 + (n - n3)*2.6, .35, 1.35);
      float L = puff ? clamp(.62 + .42*up, .2, 1.) : v.g, sky = puff ? .8 : smoothstep(.05, .95, v.b), hy = clamp((p.y - ${f(BASE)})*S.y, 0., 1.);
      float crev = mix(.66, 1.06, smoothstep(.12, .62, n));
      float edge = exp(-deep/45.), silver = pow(max(mu, 0.), 9.)*(.25 + 1.5*edge)*L;
      vec3 c = sunC*(L*(.98*rel)*crev + silver) + uSkyC*(.12 + .46*sky*(.7 + .3*rel)*crev)*(.72 + .4*hy) + uBall*(1. - hy)*.10;
      C += c*a*T; W += t*a*T; own += a*T; T *= 1. - a; t += st*(.9 + .2*jit);
    }
    // the air in front of them
    if (own > .001) { float far = W/own, hz = 1. - exp(-far/uSky.w); vec3 base = uO.y > ${f(CIRRUS)} ? ci.rgb : vec3(0.); float o = own; C = base + mix(C - base, air*o, hz); }
    // where the block ends in the distance the haze takes over
  }
  if (near) { nT = T; nC = C; }
  if (uO.y <= ${f(CIRRUS)}) { C += ci.rgb*T; T *= 1. - ci.a; }
  float A = 1. - T, nA = 1. - nT;
  oAll = vec4(enc(C/max(A, 1e-3))*A, A); oNear = vec4(enc(nC/max(nA, 1e-3))*nA, nA);
}`;
/** Laid over everything further than a set distance (the depth of the quad), before what glows. */
export const OVER_VERT = "uniform float uAt; varying vec2 vUv; void main(){ vUv = uv; vec4 p = projectionMatrix * vec4(0., 0., -uAt, 1.); gl_Position = vec4(position.xy, p.z/p.w, 1.); }";
export const OVER = /* glsl */ `
varying vec2 vUv; uniform sampler2D tAll, tNear; uniform vec2 uTexel;
void main(){
  vec4 a = (texture2D(tAll, vUv + vec2(.375, .125)*uTexel) + texture2D(tAll, vUv + vec2(-.125, .375)*uTexel) + texture2D(tAll, vUv + vec2(-.375, -.125)*uTexel) + texture2D(tAll, vUv + vec2(.125, -.375)*uTexel))*.25;
  if (a.a < .002) discard; gl_FragColor = a;
}`;
/** Over the ships too: the cloud you are in, thinned so that you can still aim; streaks; the heat of the way in. */
export const VEIL = COMMON + /* glsl */ `
varying vec2 vUv; uniform sampler2D tNear, tWisp; uniform vec3 uFlow; uniform float uWhite, uHeat, uWet, uRun;
void main(){
  vec4 a = texture2D(tNear, vUv)*.42;
  vec3 rd = normalize(uR * vec3((vUv*2. - 1.)*uTan, -1.));
  if (uHeat > 0. || uWet > 0.) {
    // two tubes round the way you flew: their fibres run away from you to where you came from
    vec3 X = normalize(cross(vec3(0., 1., 0.), uFlow)), Y = cross(uFlow, X); float z = dot(rd, uFlow), x = dot(rd, X), y = dot(rd, Y), s = max(length(vec2(x, y)), 1e-3), an = atan(y, x)/6.2831853, c = z/s;
    float s1 = textureLod(tWisp, vec2(an*2., (c*9. - uRun)/900.), 0.).g, s2 = textureLod(tWisp, vec2(an*3. + .37, (c*24. - uRun)/1500.), 0.).g, ring = smoothstep(.12, .75, s);
    float st = smoothstep(.56, .80, s1)*.6 + smoothstep(.54, .78, s2)*.5;
    a.rgb += (vec3(1.0,.36,.12)*(st*1.0 + .16) + vec3(1.,.55,.75)*pow(s, 5.)*.16)*ring*uHeat*.20;
    float w = st*ring*uWet*.09; a = a*(1. - w) + vec4(vec3(.93,.96,1.)*w, w);
  }
  float k = uWhite; vec3 wc = enc(uSunC*.62 + uSkyC*.45); a = a*(1. - k) + vec4(wc*k, k);
  if (max(a.a, max(a.r, a.g)) < .003) discard; gl_FragColor = a;
}`;
