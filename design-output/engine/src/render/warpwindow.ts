// warpwindow.ts — what one sees through an opening into the warp: a picture that never stops turning into itself. Eyes, snouts, whole faces
// come up out of the fur between other eyes and snouts, grow, and are what the next ones come out of. Nothing of it is from a file: every
// creature is a few distances (skull, muzzle, ears, eyes, nose), bent by noise, with hair that follows its shape; four such layers lie in
// each other, each about twice as fine as the one before, and all of them grow without end.
//
// It is worked out once a frame into one square picture (dream), lit in a second step (for it has a height, too), and every opening looks into
// that one: a creature may have a hundred of them for the price of one. An opening is not painted. What it shows lies behind it, at a depth of
// its own, and always faces you: move, and other parts of it come into the opening. So it reads as a hole. For any creature of the warp:
//   const w = createWarp();  uniforms: ...w.u;  mesh.onBeforeRender = (gl) => w.draw(gl)  (on any mesh that shows it; it draws itself once a frame)
//   in the shader WARP, and there warpSee(at, mid, size)   at: this point, mid: the creature's middle, both before the camera; size: metres that
//   one of the creatures in there is large. warpAt(p) is the bare picture, one creature to a unit.
// Knobs: how, how strange it is (0: slow furs with an eye now and then, 1: all of it); fine, how many layers are worked out (2 … 4: far away
// nobody sees more); time, in seconds. Violet and rose; nothing in it blinks or flashes, all of it changes slowly.
import * as THREE from "three";

/** So many creatures' widths the picture is wide; past its edge it goes on mirrored. */ const SPAN = 6;
/** For the shader of an opening. */
export const WARP = /* glsl */ `
uniform sampler2D tWarp;
vec3 warpSoft(vec2 p, float lod){ return textureLod(tWarp, p/${SPAN.toFixed(1)} + .5, lod).rgb; } // the same out of focus, for what is far behind
vec3 warpAt(vec2 p){ return texture2D(tWarp, p/${SPAN.toFixed(1)} + .5).rgb; }
vec3 warpSee(vec3 at, vec3 mid, float size){ float D = -mid.z + size*1.2; return warpAt((at.xy/max(.01, -at.z)*D - mid.xy*(D/max(.01, -mid.z)))/size); } // on a plane behind the creature's middle, turned to you
`;
const DREAM = /* glsl */ `
uniform float uWarpT, uWarpHow, uWarpFine; varying vec2 vP;
vec3 whash(vec2 p){ vec3 q = fract(vec3(p.xyx)*vec3(.1031, .1030, .0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz)*q.zyx); }
float wnoise(vec2 p){ vec2 i = floor(p), f = p - i; f = f*f*(3. - 2.*f); return mix(mix(whash(i).x, whash(i + vec2(1,0)).x, f.x), mix(whash(i + vec2(0,1)).x, whash(i + vec2(1,1)).x, f.x), f.y); }
mat2 wrot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float wsmin(float a, float b, float k){ float h = clamp(.5 + .5*(b - a)/k, 0., 1.); return mix(b, a, h) - k*h*(1. - h); }
// colours: plum, violet, rose, flesh, and round again; now and then something colder, as on oil
vec3 wcol(float t){ t = fract(t)*5.; vec3 a = vec3(.13,.03,.20), b = vec3(.42,.12,.66), c = vec3(.86,.22,.60), d = vec3(.95,.55,.55), e = vec3(.30,.26,.62); return t < 1. ? mix(a, b, smoothstep(0., 1., t)) : t < 2. ? mix(b, c, smoothstep(1., 2., t)) : t < 3. ? mix(c, d, smoothstep(2., 3., t)) : t < 4. ? mix(d, e, smoothstep(3., 4., t)) : mix(e, a, smoothstep(4., 5., t)); }
struct WS { vec3 c; float h; }; // what has been painted so far: colour, and how high it lies (that is lit at the end)
// an eye at 0, r large; o: how far it is open; look: where it looks. Dark and wet, lids in folds round it
void weye(vec2 p, float r, float o, vec2 look, float hue, float on, inout WS s){
  p /= r; float R = length(p); if (R > 2.6) return; float lid = length(vec2(p.x*.80, abs(p.y) + (1. - o)*.62*max(0., 1. - p.x*p.x*.6) + .16)) - .90, in0 = (1. - smoothstep(-.07, .02, lid))*on, out0 = smoothstep(-.02, .05, lid)*exp(-max(0., lid)*2.3)*on; vec2 q = p - look*.20; float d = length(q), an = atan(q.y, q.x);
  s.h += out0*(.16 + .10*sin(lid*24. - 1.2)); s.c *= 1. - .55*out0*smoothstep(.2, 1., .5 - .5*sin(lid*24. - 1.2)); s.c = mix(s.c, vec3(.05,.01,.05), exp(-pow(lid*9., 2.))*on*.9);
  vec3 b = mix(vec3(.66,.44,.52), vec3(.34,.08,.20), smoothstep(.55, 1., R)), ir = mix(wcol(hue)*1.25 + vec3(.20,.09,.04), vec3(.95,.62,.34), .35)*(.35 + .85*smoothstep(.22, .55, d))*(.72 + .28*sin(an*17. + sin(an*5.)*2.)); b = mix(b, ir, 1. - smoothstep(.60, .67, d)); b *= 1. - .75*(smoothstep(.54, .62, d) - smoothstep(.62, .74, d)); b = mix(b, vec3(.02,.0,.025), 1. - smoothstep(.25, .32, d)); b *= 1. - .6*smoothstep(-.45, .0, lid);
  s.c = mix(s.c, b, in0); s.h = mix(s.h, .55 - .3*R*R, in0*.85); s.c += vec3(1.,.93,.97)*in0*((1. - smoothstep(.07, .15, length(p - vec2(-.20,.26)))) + .25*(1. - smoothstep(.05, .2, length(p - vec2(.24,-.22)))));
}
// one creature in its cell, p from -1 to 1; k: its own chances; t: its own time; on: how much of it has come up so far
void wbeast(vec2 p, vec3 k, float t, float on, float hue, float fur, inout WS s){
  float mor = .5 + .5*sin(t*.31 + k.y*20.), kind = fract(k.x*3.7 + t*.013); p = wrot((k.z - .5)*2.2 + .25*sin(t*.23 + k.x*9.))*p; p += .09*vec2(sin(p.y*4. + t*.5 + k.x*6.), cos(p.x*3.6 - t*.43 + k.y*6.)); vec2 look = vec2(sin(t*.37 + k.y*30.), cos(t*.29 + k.z*30.)); float ax = abs(p.x), o = .55 + .45*smoothstep(-.75, .1, sin(t*.41 + k.z*17.));
  if (kind < .34) { // an eye, and nothing else, or a smaller one in its corner
    weye(p, .46 + .1*mor, o, look, hue + .3, on, s); weye(p - vec2(.52, -.36 + .2*mor), .17, 1. - .5*mor, look.yx, hue + .55, on, s); return; }
  // a head: a skull that runs into a muzzle, and ears that hang
  float sk = length((p - vec2(0., .22))*vec2(1., 1.1)) - .46, L = -.30 - .12*mor, mu = length((p - vec2(.06*sin(t*.4), L))*vec2(1.25 - .3*mor, .9)) - .27, ear = length((vec2(ax, p.y) - vec2(.52, .30 - .25*mor))*wrot(-.35)*vec2(2., .85)) - .26, d = wsmin(wsmin(sk, mu, .30), ear, .22), in0 = (1. - smoothstep(-.12, .26, d))*on;
  float hi = sqrt(clamp(.16 - d*1.5, 0., 1.))*.75 + .22*exp(-dot(p - vec2(0., L), p - vec2(0., L))*9.); s.h = mix(s.h, hi, in0);
  float hair = .5 + .5*sin(d*46. + sin(atan(p.y + .1, p.x)*9.)*2.6 + wnoise(p*5. + k.xy*9.)*7.); hair = mix(.5, hair, fur); s.h += in0*hair*.05; s.c = mix(s.c, wcol(hue + d*.35 + .05*hair)*(.50 + .55*hair), in0*.62); s.c = mix(s.c, wcol(hue + .22 + .1*mor)*1.0, in0*(1. - smoothstep(-.25, .06, mu))*.5);
  weye(vec2(ax - .215, p.y - .22), .135 + .06*mor, o, vec2(look.x*sign(p.x), look.y), hue + .3, on, s); if (kind > .62) weye(p - vec2(0., .50), .09 + .16*(kind - .5), o*mor, look, hue + .6, on, s); if (kind > .82) weye(vec2(ax - .46, p.y + .06), .085, 1. - .5*mor, look, hue + .1, on, s);
  // the nose, wet, and a line that is a mouth, and opens now and then
  vec2 n = p - vec2(.06*sin(t*.4), L + .10); float no = length(n*vec2(1., 1.35 + .5*step(0., -n.y))) - .105, nin = (1. - smoothstep(-.03, .02, no))*on; s.c = mix(s.c, vec3(.05,.015,.06), nin*.94); s.h += nin*.2; s.c += vec3(.75,.58,.72)*nin*(1. - smoothstep(.015, .05, length(n - vec2(-.03,.04))))*.8;
  float cur = n.y + .19 + .05*mor - .10*pow(abs(n.x)*2.2, 1.6), gap = .008 + .06*smoothstep(.45, 1., mor)*(1. - smoothstep(.0, .24, abs(n.x))), m0 = (1. - smoothstep(gap, gap + .035, abs(cur)))*(1. - smoothstep(.20, .30, abs(n.x)))*on; s.c = mix(s.c, mix(vec3(.13,.01,.08), vec3(.62,.16,.30), smoothstep(gap*.2, gap, -cur)*step(.03, gap)), m0*.92); s.h -= m0*.18;
}
void main(){
  float t = uWarpT; vec2 q = vP; for (int i = 0; i < 2; i++) { float f = 1. + float(i)*1.1; q += (vec2(wnoise(q*f*.8 + vec2(t*.05, 3.)), wnoise(q*f*.8 + vec2(7., -t*.045))) - .5)*.55/f; }
  // what is between them: folds of fur that run round and round
  float w = wnoise(q*.55 + t*.02) + .4*wnoise(q*1.3 - t*.03), a = w*7. + wnoise(q*3.)*1.6, fold = .5 + .5*sin(a*3.1), hue0 = w*1.25 + t*.010 + .3*wnoise(q*.23 + 40.), z = t*.050; WS s; s.h = fold*.42 + .05*sin(a*23. + wnoise(q*11.)*6.); s.c = wcol(hue0 + fold*.13)*(.30 + .55*fold)*(.86 + .14*sin(a*23. + wnoise(q*11.)*6.));
  int N = int(uWarpFine + .5); for (int j0 = 0; j0 < 4; j0++) { int j = j0; if (j >= N) break;
    float g = z/4. + float(j)/4., u = fract(g), n = floor(g), sc = exp2((1. - u)*3.2 - 1.5), grow = smoothstep(.0, .34, u)*(1. - smoothstep(.74, 1., u)); // it grows from small to far too large, and is gone before one could see that
    vec2 b = q*sc + n*5.7 + float(j)*2.3; b += (vec2(wnoise(b*.9 + 5.), wnoise(b*.9 + 17.)) - .5)*.5; b.x += .5*mod(floor(b.y), 2.); vec2 i = floor(b), f = (b - i)*2. - 1.; vec3 k = whash(i + (n + float(j)*7.)*17.3 + 3.);
    float on = smoothstep(.0, .22, grow*1.3 - k.y*(.55 + .55*(1. - uWarpHow)) - .05); on *= 1. - smoothstep(.80, 1., max(abs(f.x), abs(f.y))); if (on > .003) wbeast(f*1.06 + (k.xz - .5)*.12, k, t + k.z*60., on, hue0 + (k.x - .5)*.35, 1. - smoothstep(1.1, 2.6, sc), s);
  }
  gl_FragColor = vec4(s.c, s.h);
}
`;
/** Light from above on all of it, for it has a shape. */
const LIT = /* glsl */ `
uniform sampler2D tRaw; uniform float uPx; varying vec2 vP;
void main(){ vec2 u = vP/${SPAN.toFixed(1)} + .5; vec4 s = texture2D(tRaw, u); float e = uPx*1.5, x0 = texture2D(tRaw, u - vec2(e, 0.)).a, x1 = texture2D(tRaw, u + vec2(e, 0.)).a, y0 = texture2D(tRaw, u - vec2(0., e)).a, y1 = texture2D(tRaw, u + vec2(0., e)).a; vec2 gr = vec2(x1 - x0, y1 - y0)/(2.*e*${SPAN.toFixed(1)});
  float sh = clamp(.66 + dot(gr, vec2(.10, -.17)), .14, 1.7), gl = pow(clamp(dot(normalize(vec3(-gr*.45, 1.)), normalize(vec3(-.35, .55, .75))), 0., 1.), 22.); gl_FragColor = vec4(s.rgb*sh*1.15 + vec3(.9, .72, .95)*gl*.16, 1.); }
`;
export interface Warp { u: { tWarp: { value: THREE.Texture } }; how: number; fine: number; time: number; draw(gl: THREE.WebGLRenderer): void }
export function createWarp(px = 1024): Warp {
  const o = { wrapS: THREE.MirroredRepeatWrapping, wrapT: THREE.MirroredRepeatWrapping, depthBuffer: false, type: THREE.HalfFloatType } as const, raw = new THREE.WebGLRenderTarget(px, px, o), lit = new THREE.WebGLRenderTarget(px, px, { ...o, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 });
  const u = { uWarpT: { value: 0 }, uWarpHow: { value: 1 }, uWarpFine: { value: 4 } }, vertexShader = `varying vec2 vP; void main(){ vP = position.xy*${(SPAN / 2).toFixed(1)}; gl_Position = vec4(position.xy, 0., 1.); }`, make = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string) => { const s = new THREE.Scene(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false })); q.frustumCulled = false; s.add(q); return s; };
  const a = make(u, DREAM), b = make({ tRaw: { value: raw.texture }, uPx: { value: 1 / px } }, LIT), cam = new THREE.Camera(); let done = NaN;
  return { u: { tWarp: { value: lit.texture } }, how: 1, fine: 4, time: 0,
    draw(gl) {
      if (done === this.time) return; done = this.time; u.uWarpT.value = this.time; u.uWarpHow.value = this.how; u.uWarpFine.value = this.fine;
      const was = gl.getRenderTarget(), auto = gl.shadowMap.autoUpdate, xr = gl.autoClear; gl.shadowMap.autoUpdate = false; gl.autoClear = false; gl.setRenderTarget(raw); gl.render(a, cam); gl.setRenderTarget(lit); gl.render(b, cam); gl.setRenderTarget(was); gl.shadowMap.autoUpdate = auto; gl.autoClear = xr;
    } };
}
