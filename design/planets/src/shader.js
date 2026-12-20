// The planet renderer: one fragment shader that ray-traces a planet system
// (planet, up to four moons, a ring) from a few numbers per body.
//
// Why ray-traced: a sphere hit per pixel has an exact silhouette at any size, so
// every limb is one pixel wide (coverage from the distance to the edge), and
// the surface is a function of the point, evaluated per pixel, with noise
// octaves added until they are smaller than the pixel. No mesh, no texture.
//
// Body parameters: K vec4 per body in uB (layout in planet.js, packBody()).

export const K = 12;   // vec4 per body
export const NB = 5;   // planet + 4 moons

const NOISE = /* glsl */ `
uvec3 pcg3(uvec3 v){
  v = v*1664525u + 1013904223u;
  v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y;
  v ^= v >> 16u;
  v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y;
  return v;
}
// integer hash: no float precision trouble far from the origin, the seed is mixed in
vec3 h3(ivec3 c, uint s){
  return vec3(pcg3(uvec3(c + ivec3(1<<20)) + uvec3(s*747796405u, s*2891336453u + 1u, s*277803737u + 2u))) * (1./4294967296.);
}
// gradient noise with its analytic derivative (Quilez): value in ~[-.7,.7]
vec4 gnoised(vec3 x, uint s){
  ivec3 i = ivec3(floor(x)); vec3 f = fract(x);
  vec3 u = f*f*f*(f*(f*6.-15.)+10.);
  vec3 du = 30.*f*f*(f*(f-2.)+1.);
  vec3 ga = h3(i,s)*2.-1., gb = h3(i+ivec3(1,0,0),s)*2.-1., gc = h3(i+ivec3(0,1,0),s)*2.-1., gd = h3(i+ivec3(1,1,0),s)*2.-1.;
  vec3 ge = h3(i+ivec3(0,0,1),s)*2.-1., gf = h3(i+ivec3(1,0,1),s)*2.-1., gg = h3(i+ivec3(0,1,1),s)*2.-1., gh = h3(i+ivec3(1,1,1),s)*2.-1.;
  float va = dot(ga, f), vb = dot(gb, f-vec3(1,0,0)), vc = dot(gc, f-vec3(0,1,0)), vd = dot(gd, f-vec3(1,1,0));
  float ve = dot(ge, f-vec3(0,0,1)), vf = dot(gf, f-vec3(1,0,1)), vg = dot(gg, f-vec3(0,1,1)), vh = dot(gh, f-vec3(1,1,1));
  float v = va + u.x*(vb-va) + u.y*(vc-va) + u.z*(ve-va) + u.x*u.y*(va-vb-vc+vd) + u.y*u.z*(va-vc-ve+vg)
          + u.z*u.x*(va-vb-ve+vf) + u.x*u.y*u.z*(-va+vb+vc-vd+ve-vf-vg+vh);
  vec3 d = ga + u.x*(gb-ga) + u.y*(gc-ga) + u.z*(ge-ga) + u.x*u.y*(ga-gb-gc+gd) + u.y*u.z*(ga-gc-ge+gg)
         + u.z*u.x*(ga-gb-ge+gf) + u.x*u.y*u.z*(-ga+gb+gc-gd+ge-gf-gg+gh)
         + du*(vec3(vb-va, vc-va, ve-va) + u.yzx*vec3(va-vb-vc+vd, va-vc-ve+vg, va-vb-ve+vf)
             + u.zxy*vec3(va-vb-ve+vf, va-vb-vc+vd, va-vc-ve+vg) + u.yzx*u.zxy*(-va+vb+vc-vd+ve-vf-vg+vh));
  return vec4(v, d);
}
float gnoise(vec3 x, uint s){
  ivec3 i = ivec3(floor(x)); vec3 f = fract(x);
  vec3 u = f*f*f*(f*(f*6.-15.)+10.);
  float va = dot(h3(i,s)*2.-1., f), vb = dot(h3(i+ivec3(1,0,0),s)*2.-1., f-vec3(1,0,0));
  float vc = dot(h3(i+ivec3(0,1,0),s)*2.-1., f-vec3(0,1,0)), vd = dot(h3(i+ivec3(1,1,0),s)*2.-1., f-vec3(1,1,0));
  float ve = dot(h3(i+ivec3(0,0,1),s)*2.-1., f-vec3(0,0,1)), vf = dot(h3(i+ivec3(1,0,1),s)*2.-1., f-vec3(1,0,1));
  float vg = dot(h3(i+ivec3(0,1,1),s)*2.-1., f-vec3(0,1,1)), vh = dot(h3(i+ivec3(1,1,1),s)*2.-1., f-vec3(1,1,1));
  return mix(mix(mix(va,vb,u.x), mix(vc,vd,u.x), u.y), mix(mix(ve,vf,u.x), mix(vg,vh,u.x), u.y), u.z);
}
const mat3 M3 = mat3(0.00,0.80,0.60, -0.80,0.36,-0.48, -0.60,-0.48,0.64);
// fbm that adds octaves down to the pixel: fw = one pixel in p's units.
// Octaves finer than a pixel fade to their mean, so it is crisp and never shimmers.
float fbm(vec3 p, uint s, float fw, int oct){
  float a = .5, f = 1., r = 0.;
  for (int i = 0; i < 14 + uZero; i++){
    if (i >= oct) break;
    float fade = clamp(1.6 - f*fw*2.2, 0., 1.);
    if (fade <= 0.) break;
    r += a*fade*gnoise(p, s + uint(i)*131u);
    p = M3*p*2.03; f *= 2.03; a *= .5;
  }
  return r;
}
// the same with the gradient (d/dp), for relief shading
vec4 fbmd(vec3 p, uint s, float fw, int oct){
  float a = .5, f = 1.; vec4 r = vec4(0); mat3 R = mat3(1.);
  for (int i = 0; i < 14 + uZero; i++){
    if (i >= oct) break;
    float fade = clamp(1.6 - f*fw*2.2, 0., 1.);
    if (fade <= 0.) break;
    vec4 n = gnoised(p, s + uint(i)*131u);
    r.x += a*fade*n.x; r.yzw += a*fade*f*(transpose(R)*n.yzw);
    p = M3*p*2.03; R = M3*R; f *= 2.03; a *= .5;
  }
  return r;
}
// ridged multifractal (Musgrave), each octave weighted by the one before, with
// erosion damping (Quilez): fine detail is suppressed on steep slopes
vec4 ridged(vec3 p, uint s, float fw, int oct){
  float a = .5, f = 1., w = 1.; vec4 r = vec4(0); mat3 R = mat3(1.); vec3 acc = vec3(0);
  for (int i = 0; i < 12 + uZero; i++){
    if (i >= oct) break;
    float fade = clamp(1.6 - f*fw*2.2, 0., 1.);
    if (fade <= 0.) break;
    vec4 n = gnoised(p, s + uint(i)*131u);
    float v = 1. - abs(n.x)*1.5;
    float val = v*v*w;
    vec3 dv = -3.*v*sign(n.x)*n.yzw*w;
    vec3 gd = f*(transpose(R)*dv);
    acc += gd*a;
    float ero = 1./(1. + .35*dot(acc, acc));
    r.x += a*fade*val*ero; r.yzw += a*fade*gd*ero;
    w = clamp(val*1.4, 0., 1.);
    p = M3*p*2.03; R = M3*R; f *= 2.03; a *= .5;
  }
  return r;
}
// cellular noise: x = distance to the nearest cell border (exact for the two
// nearest cells, so lines have one width), y = own cell id, z = neighbour's id, w = F1
vec4 voroB(vec3 x, uint s){
  ivec3 ip = ivec3(floor(x)); vec3 f = fract(x);
  ivec3 mc = ivec3(0); vec3 mr = vec3(0); float md = 8., id1 = 0.;
  for (int k = 0; k < 27 + uZero; k++){
    ivec3 c = ivec3(k%3-1, (k/3)%3-1, k/9-1);
    vec3 o = h3(ip+c, s);
    vec3 r = vec3(c) + o - f; float d = dot(r, r);
    if (d < md){ md = d; mr = r; mc = c; id1 = h3(ip+c, s+9u).x; }
  }
  float bd = 8., id2 = 0.;
  for (int k = 0; k < 27 + uZero; k++){
    ivec3 c = mc + ivec3(k%3-1, (k/3)%3-1, k/9-1);
    vec3 o = h3(ip+c, s);
    vec3 r = vec3(c) + o - f;
    vec3 dr = r - mr;
    if (dot(dr, dr) > 1e-6){
      float d = dot(.5*(mr + r), normalize(dr));
      if (d < bd){ bd = d; id2 = h3(ip+c, s+9u).x; }
    }
  }
  return vec4(bd, id1, id2, sqrt(md));
}
`;

const BODY = /* glsl */ `
precision highp float; precision highp int;
out vec4 outColor;
#define K ${K}
#define NB ${NB}
#if F_GROUND
#define GRND(x) (x)
#else
#define GRND(x) 0.
#endif
uniform float uLod;                    // >1: coarser detail (fewer octaves), for cheap views
uniform vec4 uRect;                    // tile x, y, w, h in device pixels
uniform vec3 uCam, uCamF, uCamR, uCamU;
uniform float uTanHalf;                // tan of half the horizontal field of view
uniform vec3 uSun, uSunCol;            // direction to the star, its colour
uniform float uSunAng;                 // the star's angular radius (soft shadow edges)
uniform float uT;                      // hours
uniform float uExposure;
uniform mat3 uTilt;                    // world -> planet frame (y = spin axis, ring plane y = 0)
uniform vec4 uB[NB*K];
uniform vec4 uPos[NB];                 // centre xyz, radius
uniform float uSpin[NB];               // turn about the spin axis
uniform int uN;
uniform vec4 uRing, uRingCol;          // inner, outer, opacity, seed | rgb, spokes
uniform vec4 uGap[6]; uniform int uGapN;
uniform vec4 uStorm[8], uStormCol[8]; uniform int uStormN;
uniform float uStars;
uniform int uStarSys;                  // 1: body 0 is a star, the light comes from it
vec3 SUN;                              // direction to the light, for the body being shaded

const float PI = 3.14159265, TAU = 6.28318531;
vec4 P(int b, int k){ return uB[b*K + k]; }
// uZero is never set, so it is 0: a loop bound the compiler cannot know keeps
// loops as loops. D3D's compiler unrolls constant loops, and this shader
// unrolled (five bodies, each with nested noise loops) took minutes to compile.
uniform int uZero;
${NOISE}
float aa(float x, float at, float w){ return smoothstep(at - w, at + w, x); }
float smin(float a, float b, float k){ float h = clamp(.5 + .5*(b - a)/k, 0., 1.); return mix(b, a, h) - k*h*(1. - h); }
float smax(float a, float b, float k){ return -smin(-a, -b, k); }
mat3 rotY(float a){ float c = cos(a), s = sin(a); return mat3(c,0.,-s, 0.,1.,0., s,0.,c); }
vec3 rotAx(vec3 v, vec3 k, float a){ float c = cos(a), s = sin(a); return v*c + cross(k, v)*s + k*dot(k, v)*(1. - c); }
vec3 dirLL(float lat, float lon){ return vec3(cos(lat)*cos(lon), sin(lat), cos(lat)*sin(lon)); }
// colour of a black body at T kelvin (fit), normalised to its brightest channel
vec3 blackbody(float T){
  T = clamp(T, 800., 12000.) / 100.;
  float r = T <= 66. ? 1. : clamp(1.293*pow(T - 60., -.1332), 0., 1.);
  float g = T <= 66. ? clamp(.3901*log(T) - .6318, 0., 1.) : clamp(1.1299*pow(T - 60., -.0755), 0., 1.);
  float b = T >= 66. ? 1. : (T <= 19. ? 0. : clamp(.5432*log(T - 10.) - 1.1963, 0., 1.));
  return pow(vec3(r, g, b), vec3(2.2));
}
// air mass toward the star from height 0 (Kasten–Young), for reddening at the terminator
float airmass(float mu){
  float z = degrees(acos(clamp(mu, -1., 1.)));
  if (z >= 92.) return 60.;
  return min(1./(max(mu, 0.) + .50572*pow(max(96.07995 - z, 1e-3), -1.6364)), 60.);
}

// ---------------------------------------------------------------- shadows
// a sphere between a point and the star: 1 lit, 0 umbra; the penumbra is the
// star's angular size, so edges are as sharp as physics allows
float sphShadow(vec3 p, vec4 sph){
  vec3 oc = sph.xyz - p; float tc = dot(oc, SUN);
  if (tc <= 0.) return 1.;
  float d = length(oc - SUN*tc);
  float pen = max(tc*uSunAng, 2e-4);
  return smoothstep(-pen, pen, d - sph.w);
}
float ringDens(float r, float fwr);
float ringShadow(vec3 wp){
  if (uRing.x <= 0.) return 1.;
  vec3 x = uTilt*wp, sl = uTilt*SUN;
  if (abs(sl.y) < 1e-4) return 1.;
  float tt = -x.y/sl.y;
  if (tt <= 0.) return 1.;
  vec3 h = x + sl*tt;
  return 1. - .92*ringDens(length(h.xz), .003);
}
// light reaching a point of body b: other bodies, the ring; a body inside the
// planet's shadow keeps a red glow if the planet has air (the sunsets round its limb)
vec3 lightAt(int b, vec3 wp){
  float L = 1.; vec3 add = vec3(0);
  for (int j = 0; j < NB + uZero; j++){
    if (j >= uN) break;
    if (j == b) continue;
    if (uStarSys == 1 && j == 0) continue;
    float v = sphShadow(wp, uPos[j]);
    if (j == 0 && v < 1.) add += (1. - v)*P(0,4).y*vec3(.05,.012,.004);
    L = min(L, v);
  }
  if (b == 0) L *= ringShadow(wp);
  return uSunCol*L + add;
}

// ---------------------------------------------------------------- rocky bodies
struct Surf { float h; vec3 g; float base; float ridge; float edge; float crack; float crater; float ray; float maria; vec3 q; };

// the continental field alone (also measured by planet.js to place the sea level)
float rockCont(int b, vec3 p, float fw, out vec3 q, out float edge, out vec3 g){
  vec4 k0 = P(b,0), k1 = P(b,1);
  uint s = uint(k0.y);
  vec3 w = vec3(gnoise(p*1.4, s+1u), gnoise(p*1.4 + 7.1, s+2u), gnoise(p*1.4 + 3.3, s+3u));
  q = p + w*k1.y*.5;
  float c = 0.; edge = 1.;
  if (F_PLATES == 1 && k0.w > 0.){         // plates: continents sit on some of them
    vec3 w2 = vec3(gnoise(q*5., s+6u), gnoise(q*5. + 2.3, s+7u), gnoise(q*5. + 5.1, s+8u))*.09
            + vec3(gnoise(q*13., s+9u), gnoise(q*13. + 2.3, s+10u), gnoise(q*13. + 5.1, s+12u))*.035;
    vec4 v = voroB((q + w2)*k0.w, s+5u);
    edge = v.x;
    float land = P(b,8).w;
    float l1 = v.y < land ? 1. : -1., l2 = v.z < land ? 1. : -1.;
    c = mix(.5*(l1 + l2), l1, smoothstep(0., .5, v.x)) * .3;
  }
  vec4 fb = fbmd(q*1.7 + 1.3, s+11u, fw*1.7, 8);
  float amp = k0.w > 0. ? .75 : 1.;
  c += fb.x*amp; g = fb.yzw*1.7*amp;
  return c;
}

float cprof(float x){      // crater: bowl, raised rim, flat floor (Lague)
  float cav = x*x - 1.;
  float rx = min(x - 1.4, 0.);
  float rim = 2.2*rx*rx;
  return smin(smax(cav, -.45, .3), rim, .3);
}
void craters(vec3 p, uint s, float dens, float fw, float mar, inout float h, inout vec3 g, inout float ray, inout float rim){
  float F = 2.2;
  for (int k = 0; k < 6 + uZero; k++){
    float cell = 1./F;
    if (cell < fw*4.) break;
    vec3 x = p*F; ivec3 ip = ivec3(floor(x));
    float dk = dens*(k == 0 ? .35 : 1.)*(1. - .7*mar);   // the dark plains are young: fewer craters
    for (int n = 0; n < 27 + uZero; n++){
      ivec3 c = ip + ivec3(n%3-1, (n/3)%3-1, n/9-1);
      vec3 hh = h3(c, s + uint(k)*7u + 50u);
      if (hh.x > dk) continue;
      vec3 jj = h3(c, s + uint(k)*7u + 51u);
      vec3 cen = normalize((vec3(c) + .5 + (jj - .5)*.7)/F);
      float rr = cell*(.16 + .36*hh.y*hh.y);
      vec3 dv = p - cen; float d = length(dv);
      if (d > rr*3.) continue;
      float xr = d/rr;
      float depth = rr*.55;
      if (xr < 1.9){
        float e = .01;
        h += cprof(xr)*depth;
        g += (cprof(xr + e) - cprof(xr - e))/(2.*e)*depth/rr * dv/max(d, 1e-6);
        rim = max(rim, smoothstep(.75, 1., xr)*(1. - smoothstep(1., 1.5, xr)));
      }
      if (hh.z < .22 && k < 4){           // young: bright rays of ejecta
        vec3 a1 = normalize(cross(cen, vec3(.1, 1., .2))), a2 = cross(cen, a1);
        float an = atan(dot(dv, a2), dot(dv, a1));
        float rs = gnoise(vec3(cos(an)*3., sin(an)*3., hh.y*40.), s + 77u) + .5*gnoise(vec3(cos(an)*9., sin(an)*9., hh.y*40.), s + 78u);
        ray = max(ray, smoothstep(.05, .45, rs)*(1. - smoothstep(1., 3., xr))*step(.9, xr));
      }
    }
    F *= 2.3;
  }
}

// the large shapes only: what casts shadows across the land at a low sun
float rockLite(int b, vec3 p, float fw){
  vec4 k0 = P(b,0), k1 = P(b,1);
  vec3 q, g; float edge;
  float c = rockCont(b, p, fw, q, edge, g) - k0.z;
  if (k1.x > 0.){
    uint s = uint(k0.y);
    float land = smoothstep(0., .1, c);
    float near = k0.w > 0. ? exp(-edge*2.6) : .5;
    float chain = .45 + .55*smoothstep(-.25, .3, gnoise(q*2.6, s+20u));
#if F_RANGES
    c += k1.x*(.12 + .88*near*chain)*(.3 + .7*land)*ridged(q*4.5, s+21u, fw*4.5, 6).x*.55;
#endif
#if F_HILLS
    c += k1.x*land*.16*ridged(q*13., s+22u, fw*13., 4).x;
#endif
  }
  return c;
}

Surf rockSurf(int b, vec3 p, float fw){
  vec4 k0 = P(b,0), k1 = P(b,1), k2 = P(b,2), k4 = P(b,4);
  uint s = uint(k0.y);
  Surf o; o.ridge = 0.; o.crack = 0.; o.crater = 0.; o.ray = 0.; o.maria = 0.;
  vec3 q; float edge; vec3 g;
  float c = rockCont(b, p, fw, q, edge, g);
  o.q = q; o.edge = edge;
  o.base = c - k0.z;
  float h = o.base;
  float land = smoothstep(0., .1, o.base);
  if (k1.x > 0.){
    // ranges along the plate borders, broken into chains
    float near = k0.w > 0. ? exp(-edge*2.6) : .5;
    float chain = .45 + .55*smoothstep(-.25, .3, gnoise(q*2.6, s+20u));
    float m = k1.x*(.12 + .88*near*chain)*(.3 + .7*land);
#if F_RANGES
    vec4 r = ridged(q*4.5, s+21u, fw*4.5, 10);
    h += m*r.x*.55; g += m*r.yzw*4.5*.55; o.ridge = m*r.x;
#endif
    // hills everywhere on land: small eroded ridges and the valleys between them
#if F_HILLS
    vec4 hl = ridged(q*13., s+22u, fw*13., 9);
    float hm = k1.x*land*.16;
    h += hm*hl.x; g += hm*hl.yzw*13.; o.ridge += hm*hl.x*.8;
#endif
  }
  if (k4.z > 0. && k0.w > 0.){             // rifts: canyons cut along borders
    float rf = exp(-edge*edge*120.);
    h -= k4.z*.35*rf; o.ridge -= rf*k4.z;
  }
#if F_DETAIL
  vec4 d = fbmd(p*22., s+31u, fw*22., 10);
  h += d.x*.04; g += d.yzw*22.*.04;
#endif
  float mar = P(b,6).w;
  if (mar > 0.){                           // dark lava plains: low, smooth
    float mf = fbm(p*1.3 + 9., s+41u, fw*1.3, 4);
    o.maria = mar*aa(mf, .05, fw*3.);
    h -= o.maria*.08;
  }
  if (F_CRATERS == 1 && k1.z > 0.) craters(p, s, k1.z, fw, o.maria, h, g, o.ray, o.crater);
  if (F_CRACKS == 1 && k1.w > 0.){         // lineae: cracks in an ice shell, two scales, curved by the warp
    vec3 qc = p + vec3(gnoise(p*2., s+61u), gnoise(p*2. + 3., s+62u), gnoise(p*2. + 6., s+63u))*.18;
    float cr = 0.;
    for (int k = 0; k < 3 + uZero; k++){
      float F = k == 0 ? 2.6 : (k == 1 ? 6. : 14.);
      vec4 v = voroB(qc*F + float(k)*4.7, s + 64u + uint(k));
      float wd = k == 0 ? .05 : (k == 1 ? .045 : .04);
      float fade = clamp(1.6 - F*fw*12., 0., 1.);
      cr = max(cr, (1. - aa(v.x, wd, fw*F*1.2))*fade*(k == 0 ? 1. : .8));
    }
    o.crack = cr*k1.w;
    h += o.crack*.015;
  }
  float du = k2.z;
  if (F_DUNES == 1 && du > 0.){           // dunes: gentle windward slope, steep slip face
    float erg = aa(fbm(p*1.8 + 2., s+81u, fw*1.8, 5), -.05, fw*4.);
    vec3 D = normalize(vec3(.8, .25, .55));
    float F = 140.;
    float ph = dot(p, D)*F + gnoise(p*5., s+82u)*6.;
    float fr = fract(ph);
    float fade = clamp(1.5 - F*fw*1.5, 0., 1.)*erg*du;
    float prof = fr < .8 ? fr/.8 : (1. - fr)/.2;
    float dp = fr < .8 ? 1./.8 : -1./.2;
    h += prof*.006*fade; g += dp*F*.006*fade*D;
    o.maria = max(o.maria, -erg*du);        // negative maria = sand sea (coloured below)
  }
  o.h = h; o.g = g;
  return o;
}

// zonal winds of a rocky world: trades, westerlies, polar easterlies
float zonal(float lat){ return -cos(4.*lat); }

// large fronts (warped, stretched along the latitudes), broken up at the edges by small cells
// returns the field and its gradient (from the small cells: they give the tops their relief)
vec4 cloudShape(vec3 p, uint s, float fw, float kind){
  float sc = kind > .5 ? 2. : 2.8;
  vec3 w = vec3(gnoise(p*1.6, s), gnoise(p*1.6 + 4., s+1u), gnoise(p*1.6 + 8., s+2u));
  vec3 q = p*sc + w*1.7;
  float big = fbm(q*vec3(1., 2.2, 1.), s+3u, fw*sc*2.2, 5);
  float a = kind > .5 ? .25 : .5;
  vec4 small = fbmd(p*sc*7. + w*3., s+4u, fw*sc*7., 9);
  return vec4(big + small.x*a, small.yzw*sc*7.*a);
}
// one phase of the cloud field: storms swirl it (their spin runs on the phase's
// clock tau, so it never winds up), the zonal winds carry it
vec4 cloudPhase(int b, vec3 p, float fw, float lat, float tau, uint seed, float kind, float spd){
  vec3 pp = p;
  if (b == 0){
    for (int i = 0; i < 8 + uZero; i++){
      if (i >= uStormN) break;
      if (uStormCol[i].w != 0.) continue;
      vec4 st = uStorm[i];
      vec3 c = dirLL(st.x, st.y + zonal(st.x)*spd*uT*.01);
      float r = acos(clamp(dot(p, c), -1., 1.))/st.z;
      if (r < 1.){
        float fall = (1. - r)*(1. - r);
        pp = rotAx(pp, c, st.w*fall*9. - st.w*tau*.5*smoothstep(1., .4, r));
      }
    }
  }
  pp = rotY(zonal(lat)*spd*.02*tau)*pp;
  return cloudShape(pp, seed, fw, kind);
}
// cloud cover: > 0 is cloud. Two phases crossfaded (flow-map style), so the
// wind's shear never piles up; hurricanes add spiral arms and clear an eye.
vec4 clouds(int b, vec3 p, float fw, float lat){
  vec4 k3 = P(b,3);
  uint s = uint(P(b,0).y) + 500u;
  float spd = k3.z;
  float boost = 0., eye = 1.;
  if (b == 0){
    for (int i = 0; i < 8 + uZero; i++){
      if (i >= uStormN) break;
      if (uStormCol[i].w != 0.) continue;
      vec4 st = uStorm[i];
      vec3 c = dirLL(st.x, st.y + zonal(st.x)*spd*uT*.01);
      float r = acos(clamp(dot(p, c), -1., 1.))/st.z;
      if (r < 1.){
        vec3 a1 = normalize(cross(c, vec3(0., 1., 0.)) + 1e-4), a2 = cross(c, a1);
        vec3 dv = p - c;
        float th = atan(dot(dv, a2), dot(dv, a1)) - st.w*uT*.5;
        float arms = .5 + .5*cos(2.*th*sign(st.w) + 10.*log(max(r, .02)));
        boost = max(boost, (1. - r)*(1. - r)*(.55 + .6*arms));
        eye = min(eye, smoothstep(.045, .075, r));
      }
    }
  }
  float Tp = 36.;
  float fr = fract(uT/Tp);
  float cA = floor(uT/Tp), cB = floor(uT/Tp + .5);
  vec4 a = cloudPhase(b, p, fw, lat, fr*Tp, s + uint(cA)*13u, k3.y, spd);
  vec4 bb = cloudPhase(b, p, fw, lat, fract(fr + .5)*Tp, s + uint(cB)*13u + 7u, k3.y, spd);
  float wB = abs(2.*fr - 1.), wA = 1. - wB;
  vec4 c = (a*wA + bb*wB)/sqrt(wA*wA + wB*wB);     // the blend keeps the variance: coverage holds
  float thr = (.5 - k3.x)*.62;
  c.x = max(c.x, thr + (boost - .35)*.5);
  return vec4((c.x - thr)*eye, c.yzw);
}

vec3 shadeRock(int b, vec3 wp, vec3 N, vec3 rd, float t, float pix, out vec3 emit){
  emit = vec3(0);
  mat3 BR = rotY(uSpin[b])*uTilt;
  vec3 p = BR*N;
  float r = uPos[b].w;
  float mu = max(dot(N, -rd), .1);
  float fw = t*pix/r/mu;
  vec4 k2 = P(b,2), k3 = P(b,3), k4 = P(b,4), k5 = P(b,5);
  vec3 liq = k5.rgb, low = P(b,6).rgb, high = P(b,7).rgb, acc = P(b,8).rgb;
  vec3 sunL = BR*SUN;
  Surf f = rockSurf(b, p, fw);
  float lat = asin(clamp(p.y, -1., 1.));
  uint s = uint(P(b,0).y);
  // climate: temperature from the latitude (or from the star, if tidally locked), height
  float T = k2.x*1.6 - .365 - .505*lat*lat;
  if (k4.w > .5) T = k2.x*1.6 - 1.25 + 1.1*dot(p, sunL);
  T -= max(f.h, 0.)*.9;
  T += gnoise(p*3., s+91u)*.12;
  float M = k2.y + .45*GRND(fbm(p*2.4 + 5., s+92u, fw*2.4, 9)) - .45*exp(-pow((abs(lat) - .45)/.14, 2.)) - .3*smoothstep(.05, .5, f.base);
  M += .5*f.ridge*(GRND(fbm(p*18., s+96u, fw*18., 6)) + .1) - .25*smoothstep(.2, .7, f.h);   // plants follow the valleys
  float wH = max(length(f.g)*fw, fw)*.8;
  float isLand = aa(f.h, 0., wH);
  float lk = k5.w;
  if (lk > 1.5) isLand = 1.;               // no sea at all
  // sea floor and shelf
  float depth = -f.h;
  vec3 deep = liq*.55, shallow = mix(liq, vec3(.25,.75,.8), .35)*1.15;
  vec3 sea = mix(shallow, deep, aa(depth, .07, wH));
  sea *= 1. - .3*smoothstep(.07, .5, depth);
  float spec = 1.;
  if (F_LAVA == 1 && lk > .5 && lk < 1.5){ // lava: crust plates drifting on a glowing sea, seams bright
    vec3 pl = p + vec3(gnoise(p*3., s+100u), gnoise(p*3. + 4., s+99u), 0.)*.12 + vec3(uT*.001, 0., 0.);
    vec4 v1 = voroB(pl*5., s+101u);
    vec4 v2 = voroB(pl*16., s+102u);
    float age = v1.y;
    float seam1 = 1. - aa(v1.x, .015 + .05*(1. - age), fw*5.*1.5);
    float seam2 = (1. - aa(v2.x, .02, fw*16.*1.5))*step(.55, v2.y)*(1. - age);
    float shore = 1. - aa(depth, .015 + .02*gnoise(p*20., s+103u), fw*6.);
    sea = mix(vec3(.05,.04,.04), vec3(.11,.09,.08), age)*(.8 + .4*v2.y);
    float glow = max(max(seam1, seam2*.8), shore);
    emit += blackbody(1100. + 500.*glow + 150.*v2.z)*glow*(1.8 + .4*sin(uT*.7 + v1.y*20.))*(1. - isLand);
    emit += blackbody(1000.)*.05*(1. - age)*(1. - isLand);
    spec = .1;
  }
  float iceT = T + .2;
  if (lk < .5) sea = mix(sea, vec3(.82,.88,.92), aa(-iceT, 0., fw*3.));
  // land: dry ground, plants by moisture, rock up high, snow by temperature
  bool weather = k4.y > 0.;
  vec3 land = weather ? mix(acc, low, aa(M, .5, fw*2.)) : low;
  if (weather) land = mix(land, low*.62, aa(M, .78, fw*2.)*(1. - aa(-T, -.25, fw*2.)));
  land = mix(land, high, smoothstep(.1, .8, f.h)*.45);
  land = mix(land, high, aa(f.h + f.ridge*.6 + gnoise(p*30., s+93u)*.04, .62, wH*2.));
  land = mix(land, mix(high, acc, .5)*.75, aa(-f.ridge, .25, fw*4.));      // rift floors
  if (f.maria < 0.) land = mix(land, acc*1.12, -f.maria);                  // sand seas
  land *= .92 + .16*GRND(fbm(p*40., s+94u, fw*40., 6));
  float snowT = -T + .05*f.ridge;
  land = mix(land, vec3(.9,.92,.95), aa(snowT, 0., fw*3.));
  // airless bodies and ice shells: albedo from craters, maria, cracks
  land = mix(land, high*.5, f.maria > 0. ? f.maria : 0.);
  land = mix(land, mix(land, vec3(1.), .25), f.crater*.35);
  land = mix(land, vec3(.92,.92,.9), f.ray*.4);
  land = mix(land, acc, f.crack);
  float vol = k2.w;
  if (F_VOLCANO == 1 && vol > 0.){        // volcanoes: black vents, red deposit rings, glowing cores
    for (int k = 0; k < 2 + uZero; k++){
      float F = k == 0 ? 5. : 11.;
      vec3 x = p*F; ivec3 ip = ivec3(floor(x)); vec3 fx = fract(x);
      vec3 hh = h3(ip, s + 120u + uint(k));
      if (hh.x < vol*.45){
        vec3 cen = normalize((vec3(ip) + .5 + (h3(ip, s+122u) - .5)*.5)/F);
        float d = length(p - cen)*F;
        float rr = .08 + .1*hh.y;
        float ring = aa(d, rr*1.8, fw*F*1.5)*(1. - aa(d, rr*3.2 + .05*gnoise(p*40., s+123u), fw*F*1.5));
        land = mix(land, acc*.9, ring*.8);
        float core = 1. - aa(d, rr*.45*(1. + .5*gnoise(p*60., s+124u)), fw*F*1.2);
        land = mix(land, vec3(.03,.025,.02), core);
        emit += blackbody(1150. + 300.*hh.z)*core*(1.6 + .6*sin(uT*1.3 + hh.z*30.));
      }
    }
  }
  // relief: the height's gradient tilts the normal (land only, exaggerated)
  vec3 gw = transpose(BR)*f.g;
  vec3 gt = gw - N*dot(gw, N);
  float bump = .2;
  float slope = length(gt)*bump;
  land = mix(land, high*(.85 + .2*gnoise(p*60., s+95u)), smoothstep(.45, .9, slope)*(1. - aa(snowT, 0., fw*3.)*.5));
  vec3 alb = mix(sea, land, isLand);
  spec *= 1. - isLand;
  vec3 nR = normalize(N - gt*bump*isLand);
  vec3 Ls = lightAt(b, wp);
  float airD = k4.y;
  vec3 beta = P(b,10).rgb;
  if (airD > 0.){                          // the star through the air: red at the terminator
    float H = k4.x*.2;
    Ls *= exp(-beta*airD*H*airmass(dot(N, SUN))*30.);
  }
  float ndl = dot(nR, SUN);
  float wrap = airD > 0. ? .06 : .0;
  float dif = max((ndl + wrap)/(1. + wrap), 0.);
  // cast shadows: walk toward the star over the large shapes; the terrain
  // stands up as relief when the sun is low
  float mu0 = dot(N, SUN);
  if (F_SHADOWS == 1 && P(b,1).x > 0. && isLand > 0. && mu0 > -.05 && mu0 < .6){
    vec3 st = sunL - p*dot(sunL, p);
    float sl = length(st);
    vec3 sT = st/max(sl, 1e-4);
    float tanE = dot(sunL, p)/max(sl, 1e-3);
    float HS = .012;
    float h0 = rockLite(b, p, fw*2.);
    float sh = 1.;
    for (int i = 1; i <= 4 + uZero; i++){
      float d = .005*float(i*i);
      float hs = rockLite(b, normalize(p + sT*d), fw*2.*float(i));
      sh = min(sh, clamp(1. - (hs - h0 - d*tanE/HS)*10., 0., 1.));
    }
    dif *= .15 + .85*sh;
  }
  // clouds and their shadows
  float cov = k3.x;
  float ca = 0.; vec3 ccol = vec3(0);
  if (F_CLOUDS == 1 && cov > 0.){
    vec4 cc = clouds(b, p, fw, lat);
    float c = cc.x;
    float cw = fw*3.5;
    ca = aa(c, 0., cw)*.5 + aa(c, .06, cw)*.48;
    vec3 ps = normalize(p + sunL*.012);
#if F_CLOUDSHADOW
    float cs = clouds(b, ps, fw*2., asin(clamp(ps.y, -1., 1.))).x;
    float shadow = aa(cs, 0., cw*2.)*.6;
#else
    float shadow = 0.;
#endif
    dif *= 1. - shadow*(1. - ca);
    vec3 cbase = k3.y > .5 ? mix(acc, vec3(1.,.9,.85), .4) : vec3(.96,.97,1.);
    // the tops have relief: their gradient tilts the normal; thick cores are brighter
    vec3 cg = transpose(BR)*cc.yzw;
    vec3 cn = normalize(N - (cg - N*dot(cg, N))*.035);
    float cl = smoothstep(-.08, .25, dot(N, SUN))*(.35 + .65*max(dot(cn, SUN), 0.)/max(dot(N, SUN), .25));
    ccol = cbase*(.72 + .28*aa(c, .12, cw*2.))*clamp(cl, 0., 1.3)*Ls;
  }
  // skylight: what the shadows get (the air's own colour, faint), so they read as ground, not water
  vec3 sky = airD > 0. ? (beta*.5 + .5)*.05*smoothstep(-.15, .2, dot(N, SUN))*uSunCol : vec3(0);
  vec3 col = alb*(dif*Ls + sky);
  vec3 h = normalize(SUN - rd);
  col += Ls*vec3(1.,.95,.85)*pow(max(dot(N, h), 0.), 3000.)*spec*.8*step(0., dot(N, SUN));
  col = mix(col, ccol, ca);
  // the night side: cities light up at dusk, one by one
  float night = smoothstep(.04, -.12, dot(N, SUN));
  float cities = k3.w;
  if (F_CITIES == 1 && cities > 0. && isLand > .5){
    float hab = smoothstep(-.2, .1, T)*(1. - smoothstep(.55, .9, f.h))*smoothstep(.2, .6, M + .2);
    hab *= .4 + .6*exp(-max(f.h, 0.)*10.);
    // a town is a cell; it lights up a while after sunset; up close it is a
    // cluster of single lights, far away their sum
    float sunE = dot(N, SUN);
    float F = 90.;
    vec3 x = p*F; ivec3 ip = ivec3(floor(x));
    vec3 hh = h3(ip, s + 130u);
    float on = step(hh.x, cities*hab)*smoothstep(-.01 - .12*hh.y, -.03 - .12*hh.y, sunE);
    if (on > 0.){
      vec3 cen = normalize((vec3(ip) + .5 + (h3(ip, s+132u) - .5)*.5)/F);
      float d = length(p - cen)*F;
      float town = 1. - smoothstep(.05, .3 + .2*hh.z, d);
      float LF = F*14.;
      float lpx = 1./(LF*fw);
      vec3 lx = p*LF; ivec3 li = ivec3(floor(lx));
      vec3 lh = h3(li, s + 133u);
      float lit = step(lh.x, town*.6);
      float dl = length(fract(lx) - (.3 + .4*lh));
      float pt = lpx > 2. ? 1. - aa(dl, .08 + .07*lh.y, 1./lpx) : .6*.04;
      emit += vec3(1.,.7,.36)*on*lit*pt*(lpx > 2. ? 4. : 1.)*(.6 + .8*lh.z) + vec3(1.,.7,.36)*on*town*(lpx > 2. ? .02 : .25);
    }
    emit *= (1. - ca*.75);
  }
  // aurora: a ring round the magnetic pole, curtains that drift
  float aur = P(b,7).w;
  if (F_AURORA == 1 && aur > 0.){
    vec3 m = normalize(vec3(.12, 1., .05));
    float hemi = sign(p.y);
    float cl2 = acos(clamp(dot(p, m*hemi), -1., 1.));
    float along = atan(p.z, p.x);
    float wob = .035*gnoise(vec3(along*3., uT*.15, hemi), s+140u);
    float band = exp(-pow((cl2 - .32 - wob)/.022, 2.));
    float curt = .5 + .5*gnoise(vec3(along*28., uT*.6, hemi*3.), s+141u);
    emit += vec3(.25,1.,.55)*band*curt*aur*.6*night;
  }
  return col + emit;
}

// the inside of a body split open: layered rock, a glowing core
vec3 shadeInside(int b, vec3 wp, vec3 N, vec3 rd, out vec3 emit){
  vec3 x = (wp - uPos[b].xyz)/uPos[b].w;
  float rr = length(x);
  uint s = uint(P(b,0).y);
  float n = gnoise(x*9., s+150u)*.03;
  vec3 c = mix(P(b,8).rgb*.6, P(b,7).rgb*.5, step(.5, fract((rr + n)*9.)));
  float hot = 1. - aa(rr + n, .55, .01);
  emit = blackbody(1800. + 1800.*(1. - rr/.55))*(hot*2.5 + (1. - aa(rr + n, .7, .02))*.25);
  float dif = max(dot(N, SUN), 0.);
  return c*dif*lightAt(b, wp)*(1. - hot) + emit;
}

#if STAR
// ---------------------------------------------------------------- stars
// A star is all emission: boiling granulation (cells that live for minutes),
// the supergranulation network, spots in two activity belts carried round by
// differential rotation, limb darkening that also reddens (we see cooler layers
// at the limb), flares. Outside the disk: the corona and prominences.
vec3 shadeStar(int b, vec3 wp, vec3 N, vec3 rd, float t, float pix){
  vec4 k0 = P(b,0), k1 = P(b,1);
  uint s = uint(k0.y);
  float T = k0.z, spots = k0.w, gran = k1.x, act = k1.y;
  vec3 p = uTilt*N;
  float mu = max(dot(N, -rd), 0.);
  float fw = t*pix/uPos[b].w/max(mu, .08);
  float lat = asin(clamp(p.y, -1., 1.));
  vec3 q = rotY(uSpin[b]*(1. - .3*p.y*p.y))*p;     // the equator turns faster than the poles
  // granulation: two generations of cells crossfaded
  float Tp = .35, fr = fract(uT/Tp);
  float F = 70.*gran;
#if F_GRANULES
  vec4 ga = voroB(q*F + vec3(0., floor(uT/Tp)*7.3, 0.), s+400u);
  vec4 gb = voroB(q*F + vec3(0., floor(uT/Tp + .5)*7.3 + 3.1, 0.), s+401u);
  float wB = abs(2.*fr - 1.);
  float fadeG = clamp(1.6 - F*fw*2.5, 0., 1.);
  float cellA = aa(ga.x, .07, fw*F*1.2)*(.85 + .3*ga.y), cellB = aa(gb.x, .07, fw*F*1.2)*(.85 + .3*gb.y);
  float g = mix(.86, mix(cellA, cellB, wB), fadeG);
  // the supergranulation network: bright faculae, strongest toward the limb
  vec4 sg = voroB(q*F*.18, s+402u);
  float fac = (1. - aa(sg.x, .05, fw*F*.18*1.5))*(1. - mu)*.5;
#else
  float g = .86, fac = 0.;
#endif
  float I = .7 + .3*g + fac;
  // spots: umbra, penumbra with radial filaments, in belts either side of the equator
  float spot = 0., pen = 0.;
  if (F_SPOTS == 1 && spots > 0.){
    for (int k = 0; k < 2 + uZero; k++){
      float SF = k == 0 ? 5. : 9.;
      vec3 x = q*SF; ivec3 ip = ivec3(floor(x));
      for (int n = 0; n < 27 + uZero; n++){
        ivec3 c = ip + ivec3(n%3-1, (n/3)%3-1, n/9-1);
        vec3 hh = h3(c, s + 410u + uint(k));
        vec3 cen = normalize((vec3(c) + .5 + (h3(c, s+412u) - .5)*.6)/SF);
        float belt = exp(-pow((abs(cen.y) - .3)/.12, 2.));
        if (hh.x > spots*belt*.9) continue;
        // spots are born and die: each lives a while
        float life = fract(uT*.004 + hh.z);
        float alive = smoothstep(0., .15, life)*smoothstep(1., .6, life);
        float rr = (.05 + .09*hh.y)/SF*alive;
        if (rr <= 0.) continue;
        vec3 dv = q - cen; float d = length(dv);
        if (d > rr*2.6) continue;
        vec3 a1 = normalize(cross(cen, vec3(0., 1., 0.)) + 1e-4), a2 = cross(cen, a1);
        float an = atan(dot(dv, a2), dot(dv, a1));
        float fil = .5 + .5*gnoise(vec3(cos(an)*14., sin(an)*14., d/rr*2.), s + 420u);
        float um = 1. - aa(d, rr, fw*1.2);
        float pe = 1. - aa(d, rr*(2.1 + .4*gnoise(vec3(cos(an)*3., sin(an)*3., hh.y*9.), s+421u)), fw*1.2);
        spot = max(spot, um);
        pen = max(pen, pe*(.55 + .45*fil));
      }
    }
  }
  I *= 1. - .55*pen;
  I = mix(I, .12, spot);
  // limb darkening, and the limb is cooler, so redder
  float limb = 1. - k1.w*(1. - pow(mu, .55));
  vec3 col = blackbody(T*(.78 + .22*mu)*(1. - .25*spot - .1*pen))*I*limb;
  // flares: brief bright ribbons near the spots
  float fl = 0.;
#if F_FLARES
  {
    float FF = 7.; vec3 x = q*FF; ivec3 ip = ivec3(floor(x));
    vec3 hh = h3(ip, s + 430u);
    float rate = .5, slot = floor(uT*rate + hh.y*10.);
    float on = step(h3(ip + ivec3(int(slot)), s + 431u).x, act*.12*exp(-pow((abs(lat) - .3)/.15, 2.)));
    float age = fract(uT*rate + hh.y*10.);
    vec3 cen = normalize((vec3(ip) + .5 + (hh - .5)*.6)/FF);
    float d = length(q - cen)*FF;
    float rib = 1. - aa(abs(gnoise(q*40., s+432u)), .06, fw*40.);
    fl = on*exp(-age*6.)*(1. - smoothstep(.05, .25, d))*(.4 + rib);
  }
#endif
  return col*(.95 + fl*3.) + vec3(.9,.95,1.)*fl*1.5;
}
// the corona and prominences, seen round the limb (h = height above it in radii)
vec3 corona(int b, vec3 ro, vec3 rd, float pix){
  vec4 k0 = P(b,0), k1 = P(b,1);
  uint s = uint(k0.y);
  vec3 oc = uPos[b].xyz - ro; float tc = dot(oc, rd);
  vec3 cp = ro + rd*tc - uPos[b].xyz;
  float r = uPos[b].w;
  float h = length(cp)/r - 1.;
  if (h < 0.) return vec3(0);
  float an = atan(dot(cp, uCamU), dot(cp, uCamR));
  vec2 ca = vec2(cos(an), sin(an));
  // streamers: radial structure that changes slowly
  float str = .55 + .45*gnoise(vec3(ca*3., uT*.01), s+440u) + .25*gnoise(vec3(ca*14., h*.5 + uT*.02), s+441u);
  float fine = .7 + .3*gnoise(vec3(ca*60., h*2.), s+442u);
  vec3 col = blackbody(k0.z*1.15)*k1.z*exp(-h/(.1 + .2*max(str, 0.)))*max(str, .1)*(.85 + .15*fine)*.4;
  // prominences: arches anchored on the limb, glowing in hydrogen red
  float act = k1.y;
  for (int i = 0; i < 6 + uZero; i++){
    vec3 hh = h3(ivec3(i, 7, 3), s + 450u);
    if (hh.x > act) continue;
    float a0 = hh.y*TAU + uT*.002*(hh.z - .5);
    float w = .12 + .2*hh.z;
    float x = (mod(an - a0 + PI, TAU) - PI)/w;
    if (abs(x) > 1.) continue;
    float H = (.08 + .2*hh.x)*(1. + .25*sin(uT*.05 + hh.z*9.));
    float y = H*sqrt(1. - x*x);
    float wob = .012*gnoise(vec3(x*6., uT*.05, float(i)), s+451u);
    float px = pix*tc/r;
    float arc = 1. - aa(abs(h - y - wob), .006 + .004*abs(gnoise(vec3(x*20., h*30., float(i)), s+452u)), px*1.2);
    float fill = (1. - aa(h, y + wob, px*1.2))*.18*(.5 + .5*gnoise(vec3(x*10., h*25., uT*.03), s+453u));
    col += vec3(1., .22, .3)*(arc*1.4 + fill);
  }
  return col;
}
#endif

#if GAS
// ---------------------------------------------------------------- gas giants
// jets: an equatorial jet and alternating jets between the bands
float jets(float lat, float n, float wind){
  return wind*(.55*exp(-lat*lat/.03) + .35*cos(n*lat)*cos(lat));
}
float gasPattern(int b, vec3 q, float fw, float wake, uint s, out float tone, out float band){
  vec4 k9 = P(b,9);
  float n = k9.x, turb = k9.z;
  float bw = PI/n;                                  // one band's width (rad)
  float lat = asin(clamp(q.y, -1., 1.));
  float shear = abs(sin(n*lat));
#if F_STREAKS
  float st = fbm(q*vec3(3., 18., 3.), s+201u, fw*18., 8);
#else
  float st = 0.;
#endif
               // streaks along the bands
#if F_EDDIES
  vec3 w = vec3(gnoise(q*4., s+202u), gnoise(q*4. + 3., s+203u), gnoise(q*4. + 6., s+206u));
  float ed = fbm(q*vec3(9., 13., 9.) + w*1.8, s+204u, fw*13., 8);
#else
  float ed = 0.;
#endif
         // eddies where the jets shear
  float latw = lat + (turb*(.25 + .75*shear) + wake*2.)*bw*1.6*ed + bw*.25*st;
  float x = latw/bw + 1.1*gnoise(vec3(latw*1.4, 1.7, 0.), s+205u);       // bands of uneven width
  band = floor(x + .5);
  tone = st;
  return .5 + .5*cos(PI*x);                         // 1 in a zone, 0 in a belt
}
// pattern coordinates of a point after tau hours of wind: the jets carry each
// latitude round, and each storm turns its own oval (on the phase clock)
vec3 gasFlow(int b, vec3 p, float lat, float lon, float tau, float n, float wind){
  vec3 q = p;
  for (int i = 0; i < 8 + uZero; i++){
    if (i >= uStormN) break;
    if (uStormCol[i].w == 0.) continue;
    vec4 st = uStorm[i];
    float slon = st.y + uSpin[b] + jets(st.x, n, wind)*uT*.01;
    float dlon = mod(lon - slon + PI, TAU) - PI;
    vec2 e = vec2(dlon*cos(st.x)/(st.z*1.9), (lat - st.x)/st.z);
    float re = length(e);
    if (re < 1.15){
      float fall = 1. - smoothstep(0., 1.1, re);
      q = rotAx(q, dirLL(st.x, slon), st.w*fall*fall*(2.5 - tau*.25));
    }
  }
  q = rotY(uSpin[b] + jets(lat, n, wind)*.01*tau)*q;
  // small vortices all over (disjoint: centres jittered inside their cells,
  // radius under a quarter cell), each spinning its own way
#if F_VORTICES
  float F = 11.;
  vec3 x = q*F; ivec3 ip = ivec3(floor(x));
  for (int k = 0; k < 27 + uZero; k++){
    ivec3 c = ip + ivec3(k%3-1, (k/3)%3-1, k/9-1);
    vec3 hh = h3(c, uint(P(b,0).y) + 260u);
    if (hh.x > .55*P(b,9).z) continue;
    vec3 cen = normalize((vec3(c) + .25 + .5*h3(c, uint(P(b,0).y) + 261u))/F);
    float rr = (.1 + .14*hh.y)/F;
    float d = length(q - cen);
    if (d < rr){
      float fall = 1. - d/rr; fall *= fall;
      q = rotAx(q, cen, (hh.z < .5 ? -1. : 1.)*fall*(3. - tau*.5));
      break;
    }
  }
#endif
  return q;
}
vec3 shadeGas(int b, vec3 wp, vec3 N, vec3 rd, float t, float pix, out vec3 emit){
  emit = vec3(0);
  mat3 TR = uTilt;
  vec3 p = TR*N;
  float r = uPos[b].w;
  float mu = max(dot(N, -rd), .1);
  float fw = t*pix/r/mu;
  vec4 k9 = P(b,9), k10 = P(b,10);
  uint s = uint(P(b,0).y);
  float n = k9.x, con = k9.y, wind = k9.w;
  vec3 zoneC = P(b,5).rgb, beltC = P(b,6).rgb, poleC = P(b,7).rgb, stormC = P(b,8).rgb;
  float lat = asin(clamp(p.y, -1., 1.));
  float lon = atan(p.z, p.x);
  // the storms: an oval each, riding its own latitude's jet
  float stormMask = 0.; vec3 stormCol = vec3(0); float wake = 0.;
  for (int i = 0; i < 8 + uZero; i++){
    if (i >= uStormN) break;
    if (uStormCol[i].w == 0.) continue;
    vec4 st = uStorm[i];
    float slon = st.y + uSpin[b] + jets(st.x, n, wind)*uT*.01;
    float dlon = mod(lon - slon + PI, TAU) - PI;
    vec2 e = vec2(dlon*cos(st.x)/(st.z*1.9), (lat - st.x)/st.z);
    float re = length(e);
    float rg = re + .07*gnoise(vec3(e*5., uT*.03 + float(i)), s+210u);
    float rim = 1. - aa(rg, 1., fw/st.z*1.5);
    float collar = (1. - aa(rg, 1.25, fw/st.z*1.5)) - rim;
    stormCol = mix(stormCol, uStormCol[i].rgb, rim);
    stormCol = mix(stormCol, zoneC*1.1, collar*(1. - stormMask));
    stormMask = max(stormMask, max(rim, collar*.75));
    float dx = dlon*cos(st.x);
    wake = max(wake, exp(-pow((lat - st.x)/(st.z*1.1), 2.))*smoothstep(-st.z*16., -st.z*1.5, dx)*(1. - smoothstep(-st.z*1.5, -st.z*.5, dx)));
  }
  // differential rotation: each latitude turns at its jet's speed (two phases crossfaded)
  float Tp = 24.;
  float fr = fract(uT/Tp);
  float tA, tB, bA, bB;
  vec3 qa = gasFlow(b, p, lat, lon, fr*Tp, n, wind);
  vec3 qb = gasFlow(b, p, lat, lon, fract(fr + .5)*Tp, n, wind);
  float va = gasPattern(b, qa, fw, wake, s + uint(floor(uT/Tp))*17u, tA, bA);
  float vb = gasPattern(b, qb, fw, wake, s + uint(floor(uT/Tp + .5))*17u + 5u, tB, bB);
  float wB = abs(2.*fr - 1.), wA = 1. - wB;
  float v = va*wA + vb*wB;
  float tone = (tA*wA + tB*wB)/sqrt(wA*wA + wB*wB);
  float bandId = wA > wB ? bA : bB;
  // colour: zones light, belts dark, each belt its own shade
  float vt = v + tone*(.55 + 1.2*wake)*k9.z;
  vec3 hb = h3(ivec3(int(bandId), 3, 1), s+220u);
  vec3 bc = mix(beltC, stormC, .3*step(.65, hb.x))*(.85 + .25*hb.y);
  vec3 zc = zoneC*(.95 + .08*hb.z);
  // three tones per band (zone, edge, belt) with crisp steps: structure, not a gradient
  vec3 mid = mix(bc, zc, .55);
  vec3 col = mix(bc, mid, aa(vt, .36, .035));
  col = mix(col, zc, aa(vt, .62, .035));
  col = mix(col, mix(zoneC, beltC, .5), (1. - con)*.5);
  col *= 1. + tone*.55;
  // poles: a darker cap; a polygon jet if the spec has one
  float pol = smoothstep(1.0, 1.35, abs(lat) + tone*.08);
  float hexN = k10.w;
  if (hexN > 2.){
    float cl = PI*.5 - abs(lat);
    float a = lon - uSpin[b];
    float poly = cos(PI/hexN)/cos(mod(a, TAU/hexN) - PI/hexN);
    float edge = cl - .3*poly;
    pol = max(pol*.6, 1. - aa(edge, 0., fw*2.));
    col = mix(col, poleC*1.25, (1. - aa(abs(edge), .012, fw*2.))*.7);
  }
  col = mix(col, poleC*(1. + tone*.4), pol*.85);
  // inside a storm the swirled flow shows as filaments in the storm's own colours
  vec3 inner = stormCol*mix(.62, 1.35, smoothstep(.2, .8, vt))*(1. + tone*.5);
  col = mix(col, inner, stormMask);
  // light: no hard ground, a little limb darkening
  vec3 Ls = lightAt(b, wp);
  float ndl = dot(N, SUN);
  float dif = pow(max(ndl, 0.), .9);
  col *= dif*Ls*(.6 + .4*pow(mu, .4));
  // lightning in the turbulent belts on the night side
  float night = smoothstep(.02, -.15, ndl);
  if (F_LIGHTNING == 1 && night > 0.){
    float F = 42.;
    vec3 x = p*F; ivec3 ip = ivec3(floor(x));
    vec3 hh = h3(ip, s + 230u);
    float rate = .6;
    float slot = floor(uT*rate + hh.y*10.);
    float on = step(h3(ip + ivec3(int(slot)), s + 231u).x, .03*(.3 + 1.5*abs(tone)));
    float age = fract(uT*rate + hh.y*10.);
    vec3 cen = normalize((vec3(ip) + .5 + (hh - .5)*.6)/F);
    float d = length(p - cen)*F;
    float fl = on*exp(-age*9.);
    emit += vec3(.75,.85,1.)*fl*((1. - aa(d, .05, fw*F)) * 3. + exp(-d*d*20.)*.6);
  }
  float aur = P(b,7).w;
  if (F_AURORA == 1 && aur > 0.){
    float hemi = sign(p.y);
    float cl2 = acos(clamp(dot(p, normalize(vec3(.15, 1., 0.))*hemi), -1., 1.));
    float along = atan(p.z, p.x);
    float band = exp(-pow((cl2 - .24 - .03*gnoise(vec3(along*3., uT*.1, hemi), s+240u))/.025, 2.));
    emit += vec3(1.,.35,.75)*band*(.5 + .5*gnoise(vec3(along*30., uT*.5, hemi), s+241u))*aur;
  }
  return col + emit*(night + .02);
}
#endif

// ---------------------------------------------------------------- rings
float ringDens(float r, float fwr){
  float a = uRing.x, bR = uRing.y;
  if (r < a - fwr || r > bR + fwr) return 0.;
  float x = (r - a)/(bR - a);
  uint s = uint(uRing.w);
  float big = smoothstep(-.25, .3, gnoise(vec3(x*4.5, .5, .3), s + 300u) + .25*gnoise(vec3(x*11., .2, .9), s + 301u));
  float fine = fbm(vec3(r*45., .3, .7), s + 302u, fwr*45., 9);
  float d = mix(.12, 1., big)*clamp(.6 + 1.5*fine, 0., 1.6);
  d *= aa(r, a, fwr)*(1. - aa(r, bR, fwr));
  d *= mix(.25, 1., smoothstep(0., .3, x));
  for (int i = 0; i < 6 + uZero; i++){
    if (i >= uGapN) break;
    vec4 gp = uGap[i];
    d *= 1. - gp.z*(1. - aa(abs(r - gp.x), gp.y, fwr));
  }
  return clamp(d*uRing.z, 0., .97);
}
vec4 shadeRing(vec3 ro, vec3 rd, float pix, out float tHit){
  tHit = -1.;
  vec3 ro_l = uTilt*ro, rd_l = uTilt*rd;
  if (abs(rd_l.y) < 1e-5) return vec4(0);
  float t = -ro_l.y/rd_l.y;
  if (t <= 0.) return vec4(0);
  vec3 x = ro_l + rd_l*t;
  float r = length(x.xz);
  if (r < uRing.x*.98 || r > uRing.y*1.02) return vec4(0);
  float fwr = t*pix/max(abs(rd_l.y), .02)*.6 + t*pix*.4;
  float d = ringDens(r, fwr);
  if (d <= 0.) return vec4(0);
  tHit = t;
  // spokes turn with the planet's magnetic field, not with the ring
  float an = atan(x.z, x.x);
  float sp = uRingCol.w*smoothstep(.3, .8, gnoise(vec3(cos(an - uSpin[0])*6., sin(an - uSpin[0])*6., uT*.05), uint(uRing.w) + 310u));
  sp *= smoothstep(uRing.x, uRing.x + .3, r)*(1. - smoothstep(uRing.y - .6, uRing.y, r));
  float xr = (r - uRing.x)/(uRing.y - uRing.x);
  vec3 col = uRingCol.rgb*mix(vec3(.82,.84,.9), vec3(1.08,1.,.9), xr);
  col *= .8 + .4*gnoise(vec3(r*8., 1., 2.), uint(uRing.w) + 320u);
  vec3 sl = uTilt*SUN;
  vec3 wx = transpose(uTilt)*x;
  float sh = sphShadow(wx, uPos[0]);
  for (int j = 1; j < NB + uZero; j++){ if (j >= uN) break; sh = min(sh, sphShadow(wx, uPos[j])); }
  float g = .55, c = dot(rd, SUN);
  float hg = (1. - g*g)/pow(1. + g*g - 2.*g*c, 1.5)*.25;
  float lit;
  if (sign(sl.y) == sign(ro_l.y)) lit = .25 + .75*pow(abs(sl.y), .35);      // the side the star shines on
  else lit = 2.5*(1. - d)*abs(sl.y)*.6;                                        // light through the ring
  lit += hg*(1. - d)*.6;
  col *= lit*sh*uSunCol*(1. - sp*.45);
  return vec4(col*d, d);
}

// ---------------------------------------------------------------- the air
// single scattering along the ray through a thin shell; the star's light is
// reddened by the air mass on its way in. Physics sets the colours.
vec4 air(vec3 ro, vec3 rd, float tEnd, out vec3 trans){
  trans = vec3(1.);
  vec4 k4 = P(0,4);
  float top = k4.x, dens = k4.y;
  if (dens <= 0.) return vec4(0);
  vec3 beta = P(0,10).rgb;
  float Ra = 1. + top, H = top*.2;
  vec3 oc = ro - uPos[0].xyz;
  float b = dot(oc, rd), c = dot(oc, oc) - Ra*Ra, disc = b*b - c;
  if (disc <= 0.) return vec4(0);
  float sq = sqrt(disc);
  float t0 = max(-b - sq, 0.), t1 = -b + sq;
  if (tEnd > 0.) t1 = min(t1, tEnd);
  if (t1 <= t0) return vec4(0);
  float ds = (t1 - t0)/12.;
  vec3 sum = vec3(0); float od = 0.;
  for (int i = 0; i < 12 + uZero; i++){
    vec3 x = oc + rd*(t0 + (float(i) + .5)*ds);
    float rx = length(x);
    float hgt = max(rx - 1., 0.);
    float de = exp(-hgt/H)*dens;
    od += de*ds*.5;
    vec3 up = x/rx;
    float m = dot(up, SUN);
    float hor = -sqrt(max(1. - 1./(rx*rx), 0.));                    // the horizon dips with height
    float vis = smoothstep(hor - .015, hor + .01, m);
    float mm = (m - hor)/(1. - hor);
    float odl = de*H*airmass(mm);
    sum += de*exp(-beta*(od + odl)*30.)*vis*ds;
    od += de*ds*.5;
  }
  trans = exp(-beta*od*30.);
  float cth = dot(rd, SUN);
  float ray = .75*(1. + cth*cth);
  float g = .72;
  float mie = (1. - g*g)/pow(1. + g*g - 2.*g*cth, 1.5);
  vec3 L = sum*(beta*ray*30. + .4*mie)*uSunCol*.75;
  return vec4(L, 0.);
}

// ---------------------------------------------------------------- the sky behind
vec3 stars(vec3 d, float pix){
  vec3 col = vec3(0);
  for (int k = 0; k < 2 + uZero; k++){
    float F = k == 0 ? 120. : 260.;
    vec3 p = d*F; ivec3 c = ivec3(floor(p));
    vec3 h = h3(c, 900u + uint(k));
    if (h.x > (k == 0 ? .05 : .08)) continue;
    vec3 sp = vec3(c) + .25 + .5*h3(c, 902u + uint(k));
    float dd = length(p - sp)/(F*pix);
    float b = exp(-dd*dd*1.8)*(.15 + .85*h.y*h.y)*(k == 0 ? 1.2 : .5);
    col += mix(vec3(1.,.8,.6), vec3(.7,.8,1.), h.z)*b;
  }
  return col*uStars;
}

vec3 aces(vec3 x){ return clamp((x*(2.51*x + .03))/(x*(2.43*x + .59) + .14), 0., 1.); }

#if MEASURE
// planet.js measures the continental field on an equal-area grid to place the sea level
uniform int uMeasureBody;
void main(){
  vec2 uv = gl_FragCoord.xy/vec2(128., 64.);
  float lon = uv.x*TAU, z = uv.y*2. - 1.;
  float rr = sqrt(1. - z*z);
  vec3 p = vec3(rr*cos(lon), z, rr*sin(lon));
  vec3 q, g; float e;
  float c = rockCont(uMeasureBody, p, .002, q, e, g);
  float v = clamp(c*.2 + .5, 0., 1.)*65535.;
  outColor = vec4(floor(v/256.)/255., mod(v, 256.)/255., 0., 1.);
}
#else
struct Layer { float t; vec4 c; };
void main(){
  vec2 fc = gl_FragCoord.xy - uRect.xy;
  vec2 uv = (fc - .5*uRect.zw)/(.5*uRect.z);
  float pix = 2.*uTanHalf/uRect.z;
  vec3 ro = uCam;
  vec3 rd = normalize(uCamF + uTanHalf*(uv.x*uCamR + uv.y*uCamU));
  SUN = uSun;
#if F_STARFIELD
  vec3 bg = stars(rd, pix);
#else
  vec3 bg = vec3(0);
#endif
  float pixD = pix*max(uLod, 1.);       // the footprint the surface detail is cut at
  Layer L[7]; int nL = 0;
  float tPlanet = -1.;
  for (int b = 0; b < NB + uZero; b++){
    if (b >= uN) break;
    vec4 sp = uPos[b];
    vec3 oc = sp.xyz - ro;
    float tc = dot(oc, rd);
    if (tc <= 0.) continue;
    vec3 cp = ro + rd*tc - sp.xyz;
    float d = length(cp);
    float px = tc*pix;
    bool hasAir = b == 0 && P(0,4).y > 0.;
    float reach = hasAir ? sp.w*(1. + P(0,4).x) + px : sp.w + px;
    if (b == 0 && uStarSys == 1) reach = sp.w*2.5;
    if (d > reach) continue;
    float cov = clamp((sp.w - d)/px + .5, 0., 1.);
    vec3 col = vec3(0); float t = tc;
    float covOut = cov;
    if (cov > 0.){
      float th = d < sp.w ? sqrt(sp.w*sp.w - d*d) : 0.;
      t = tc - th;
      vec3 wp = ro + rd*t;
      vec3 N = normalize(wp - sp.xyz);
      if (d >= sp.w){ N = normalize(cp); wp = sp.xyz + N*sp.w; }
      vec3 em;
      float biteR = P(b,11).w;
      bool inside = false;
      if (biteR > 0.){                      // a body split open: subtract a sphere
        vec3 bc = sp.xyz + (transpose(rotY(uSpin[b])*uTilt)*P(b,11).xyz)*sp.w;
        float br = biteR*sp.w;
        vec3 ob = ro - bc; float bb = dot(ob, rd), cc = dot(ob, ob) - br*br, ds = bb*bb - cc;
        if (ds > 0.){
          float s0 = -bb - sqrt(ds), s1 = -bb + sqrt(ds);
          if (t > s0 && t < s1){
            float tIn = tc + th;
            if (s1 < tIn){ t = s1; wp = ro + rd*t; N = normalize(bc - wp); inside = true; }
            else cov = 0.;
          }
        }
      }
      SUN = (uStarSys == 1 && b > 0) ? normalize(uPos[0].xyz - wp) : uSun;
      if (cov > 0.){
        if (inside) col = shadeInside(b, wp, N, rd, em);
#if STAR
        else if (b == 0) col = shadeStar(b, wp, N, rd, t, pixD);
#endif
#if GAS
        else if (b == 0) col = shadeGas(b, wp, N, rd, t, pixD, em);
#endif
        else col = shadeRock(b, wp, N, rd, t, pixD, em);
      }
      covOut = cov;
    }
    vec4 lc = vec4(col*covOut, covOut);
#if STAR
    if (b == 0){
#if F_CORONA
      lc.rgb += corona(b, ro, rd, pix)*(1. - covOut);
#endif
      if (covOut < .5) t = tc;
    }
#endif
    if (b == 0 && uStarSys == 0){
      tPlanet = covOut > .5 ? t : -1.;
      vec3 tr;
#if F_AIR
      vec4 a = air(ro, rd, cov > .99 ? t : -1., tr);
#else
      vec4 a = vec4(0); tr = vec3(1);
#endif
      lc.rgb = lc.rgb*tr + a.rgb;
    }
    if (lc.a > 0. || dot(lc.rgb, vec3(1)) > 0.){ L[nL] = Layer(t, lc); nL++; }
  }
  if (uRing.x > 0.){
    float tr;
    vec4 rc = shadeRing(ro, rd, pix, tr);
    if (tr > 0. && rc.a > 0.){ L[nL] = Layer(tr, rc); nL++; }
  }
  // far to near
  for (int i = 1; i < 7 + uZero; i++){
    if (i >= nL) break;
    Layer x = L[i]; int j = i - 1;
    while (j >= 0 && L[j].t < x.t){ L[j+1] = L[j]; j--; }
    L[j+1] = x;
  }
  vec3 col = bg;
  for (int i = 0; i < 7 + uZero; i++){ if (i >= nL) break; col = L[i].c.rgb + (1. - L[i].c.a)*col; }
  col = aces(col*uExposure);
  outColor = vec4(pow(col, vec3(1./2.2)), 1.);
}
#endif
`;

// The parts of a body, each behind a switch: off, the shader is compiled without
// it (not skipped at run time), so what it costs is what switching it off saves.
// "run" parts are switched by uniforms and the CPU, with no recompile.
export const PARTS = [
  { id: "PLATES", label: "Plates", kind: "rock", note: "continent outlines; ranges follow their borders" },
  { id: "RANGES", label: "Mountain ranges", kind: "rock", note: "ridged noise, 10 octaves" },
  { id: "HILLS", label: "Hills", kind: "rock", note: "ridged noise, 9 octaves" },
  { id: "DETAIL", label: "Fine relief", kind: "rock", note: "gradient noise, 10 octaves" },
  { id: "CRATERS", label: "Craters", kind: "rock", note: "6 scales of cells" },
  { id: "CRACKS", label: "Ice cracks", kind: "rock", note: "3 scales of cells" },
  { id: "DUNES", label: "Dunes", kind: "rock" },
  { id: "GROUND", label: "Ground colour detail", kind: "rock", note: "moisture and texture noise" },
  { id: "LAVA", label: "Lava seas", kind: "rock" },
  { id: "VOLCANO", label: "Volcanoes", kind: "rock" },
  { id: "SHADOWS", label: "Cast shadows", kind: "rock", note: "4 height samples toward the sun" },
  { id: "CLOUDS", label: "Clouds", kind: "rock", note: "two phases of warped noise" },
  { id: "CLOUDSHADOW", label: "Cloud shadows", kind: "rock", note: "the clouds again, offset toward the sun" },
  { id: "CITIES", label: "City lights", kind: "rock" },
  { id: "AURORA", label: "Aurora", kind: "rock gas" },
  { id: "AIR", label: "Air", kind: "rock", note: "12-step scattering through the shell" },
  { id: "STREAKS", label: "Band streaks", kind: "gas" },
  { id: "EDDIES", label: "Eddies", kind: "gas" },
  { id: "VORTICES", label: "Small vortices", kind: "gas", note: "27 cells per phase" },
  { id: "LIGHTNING", label: "Lightning", kind: "gas" },
  { id: "GRANULES", label: "Granulation", kind: "star", note: "3 cell fields" },
  { id: "SPOTS", label: "Sunspots", kind: "star" },
  { id: "FLARES", label: "Flares", kind: "star" },
  { id: "CORONA", label: "Corona and prominences", kind: "star" },
  { id: "STARFIELD", label: "Background stars", kind: "rock gas star" },
  { id: "STORMS", label: "Storms", kind: "rock gas", run: true, note: "hurricanes and ovals" },
  { id: "MOONS", label: "Moons", kind: "rock gas star", run: true },
  { id: "RINGS", label: "Rings", kind: "rock gas star", run: true },
  { id: "BELTS", label: "Belts and debris", kind: "rock gas star", run: true },
];

export function fragSource({ gas = false, star = false, measure = false, off = [] } = {}) {
  const defs = PARTS.filter((p) => !p.run).map((p) => `#define F_${p.id} ${off.includes(p.id) ? 0 : 1}`).join("\n");
  return `#version 300 es\n#define GAS ${gas ? 1 : 0}\n#define STAR ${star ? 1 : 0}\n#define MEASURE ${measure ? 1 : 0}\n${defs}\n` + BODY;
}

export const VERT = `#version 300 es
in vec2 aPos;
void main(){ gl_Position = vec4(aPos, 0., 1.); }`;

// asteroid belts and debris: each rock a point sprite shaded as a lumpy ball,
// moving on its own Kepler orbit (inner rocks overtake outer ones)
export const BELT_VERT = `#version 300 es
precision highp float;
in vec4 aOrb;      // radius, angle at t=0, inclination, size
in vec4 aMisc;     // seed, node, vertical offset, -
uniform vec4 uRect; uniform vec3 uCam, uCamF, uCamR, uCamU; uniform float uTanHalf;
uniform float uT, uP0; uniform mat3 uTilt; uniform vec3 uSun;
uniform vec4 uPos0; uniform int uStarSys;
out float vSeed; out float vLit; out float vA; out vec3 vSun;
void main(){
  float w = 6.2831853/(uP0*pow(aOrb.x, 1.5));
  float th = aOrb.y + w*uT;
  float rel = th - aMisc.y;
  vec3 pl = aOrb.x*vec3(cos(th), sin(rel)*sin(aOrb.z), sin(th)) + vec3(0., aMisc.z, 0.);
  vec3 wp = transpose(uTilt)*pl;
  vec3 d = wp - uCam; float z = dot(d, uCamF);
  vSeed = aMisc.x; vLit = 1.; vA = 1.;
  if (z <= .01){ gl_Position = vec4(2.,2.,2.,1.); gl_PointSize = 0.; return; }
  float dist = length(d); vec3 rd = d/dist;
  vec3 oc = uPos0.xyz - uCam; float tc = dot(oc, rd); float dd = length(oc - rd*tc);
  if (dd < uPos0.w && tc - sqrt(uPos0.w*uPos0.w - dd*dd) < dist){ gl_Position = vec4(2.,2.,2.,1.); gl_PointSize = 0.; return; }
  vSun = uStarSys == 1 ? normalize(-wp) : uSun;
  vec3 os = uPos0.xyz - wp; float ts = dot(os, uSun); float ds = length(os - uSun*ts);
  if (ts > 0. && uStarSys == 0) vLit = smoothstep(-.01*ts, .01*ts, ds - uPos0.w);
  float x = dot(d, uCamR)/(z*uTanHalf), y = dot(d, uCamU)/(z*uTanHalf);
  gl_Position = vec4(x, y*uRect.z/uRect.w, 0., 1.);
  float pix = 2.*uTanHalf/uRect.z;
  float size = 2.*aOrb.w/(z*pix);
  vA = clamp(size/1.5, 0., 1.);
  gl_PointSize = max(size, 1.5);
}`;
export const BELT_FRAG = `#version 300 es
precision highp float;
in float vSeed; in float vLit; in float vA; in vec3 vSun;
uniform vec3 uSun, uSunCol, uCamF, uCamR, uCamU; uniform float uExposure;
out vec4 o;
vec3 aces(vec3 x){ return clamp((x*(2.51*x + .03))/(x*(2.43*x + .59) + .14), 0., 1.); }
void main(){
  vec2 c = gl_PointCoord*2. - 1.; c.y = -c.y;
  float an = atan(c.y, c.x);
  float rr = .78 + .12*sin(an*2. + vSeed*6.3) + .07*sin(an*3. + vSeed*17.) + .04*sin(an*5. + vSeed*29.);
  float r = length(c);
  float w = fwidth(r);
  float a = 1. - smoothstep(rr - w, rr + w, r);
  if (a <= 0.) discard;
  vec2 cc = c/rr;
  float z = sqrt(max(1. - dot(cc, cc), 0.));
  vec3 n = normalize(uCamR*cc.x + uCamU*cc.y - uCamF*z);
  n = normalize(n + .25*vec3(sin(cc.x*7. + vSeed*9.), sin(cc.y*6. + vSeed*5.), sin((cc.x + cc.y)*5. + vSeed*3.)));
  float alb = .18 + .14*fract(vSeed*7.31);
  vec3 tint = mix(vec3(1.,.92,.82), vec3(.85,.88,.95), fract(vSeed*3.7));
  vec3 col = tint*alb*max(dot(n, vSun), 0.)*vLit*uSunCol*1.3;
  col = aces(col*uExposure);
  a *= vA;
  o = vec4(pow(col, vec3(1./2.2))*a, a);
}`;
