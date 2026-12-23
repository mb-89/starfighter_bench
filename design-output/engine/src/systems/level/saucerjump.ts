// saucerjump.ts — a jump into hyperspace seen from outside, and the ring's great attack: what of the saucer is light and no hull.
//
// The jump. A ship does not get faster until it is gone: it cuts space open and is let in. Its ring charges the keel; the keel points
// at a place ahead, and there space comes apart along a line, as long as the ship is wide (cut). The line gives way in the middle and is
// a window, a lens on its side (open); through it one sees the warp itself, the same black as when you are in it. Round it space is bent:
// the stars there are drawn out along its edge. What reaches the plane belongs to the other side at once and is hauled in there, so the
// ship grows long, thin at first at the bow, and its stern comes after like the end of a rope. Without a ship to hold it the window
// falls shut, first to the line, then to a point; what space gives back runs off as one thin ring, and that is all.
import * as THREE from "three";
import { VOID_THROUGH } from "../warp/void.ts";
import { DISC, JUMP, SHEET } from "../../sim/mission/saucerplay.ts";
import { clamp } from "../../core/math.ts";

const ease = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };
/** The jump at u seconds after the cut begins. cut: how long the line is; open: how far the lens; ring: seconds since it fell shut (−1: not yet).
 *  hold: somebody comes after it, so it stays (you). */
export function tearAt(u: number, hold: boolean) {
  const shut = JUMP.go + 0.3; if (u < 0) return { cut: 0, open: 0, ring: -1 };
  if (hold || u < shut) return { cut: ease(u / 0.42), open: ease((u - 0.42) / (JUMP.open - 0.3)) * (hold && u > JUMP.go ? 1 + 0.03 * Math.sin(u * 9) : 1), ring: hold && u > JUMP.go ? u - JUMP.go : -1 };
  const s = u - shut; return { cut: 1 - ease((s - 0.12) / 0.26), open: Math.max(0, 1 - s / 0.14) ** 1.5, ring: s - 0.1 };
}
/** How the ship goes in: its stern and its bow, metres before (−) and behind the plane of the tear, and how much thinner it is. from: its middle, before the plane. */
export function hauled(u: number, from: number): { stern: number; bow: number; thin: number } | null {
  const k = (u - JUMP.open) / (JUMP.go - JUMP.open); if (k > 1) return null; const q = clamp(k); return { stern: from - DISC.r + (60 - from + DISC.r) * q ** 5, bow: from + DISC.r + (1500 - from - DISC.r) * q ** 2.2, thin: 1 - 0.62 * ease(q * 1.3) };
}

export function createTear() {
  const group = new THREE.Group(), R = JUMP.R;
  const u = { uCut: { value: 0 }, uOpen: { value: 0 }, uTick: { value: 0 }, uSize: { value: new THREE.Vector2(1, 1) }, uProjInv: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() }, uFront: { value: 1 }, uBehind: { value: 0.3 }, uPix: { value: 0.001 }, uT: { value: 0 }, uSp: { value: 0 } };
  const hole = new THREE.Mesh(new THREE.PlaneGeometry(R * 5, R * 4), new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    // (as in the desert's gate: what is just behind its plane stays in sight, the nose going through)
    vertexShader: `varying vec2 vP; const float DEEP = 26.; uniform float uSp; void main(){ vP = position.xy/${R.toFixed(1)}; vec4 p = modelViewMatrix*vec4(position, 1.); gl_Position = projectionMatrix*p;
      float d = max(abs(dot((modelViewMatrix*vec4(0., 0., 0., 1.)).xyz, normalize((modelViewMatrix*vec4(0., 0., 1., 0.)).xyz))), .01); if (d < 60.) gl_Position.z = projectionMatrix[2][2]*p.z + projectionMatrix[3][2]/(1. + DEEP/d); }`,
    fragmentShader: VOID_THROUGH + /* glsl */ `
    uniform float uCut, uOpen; varying vec2 vP;
    float hh(vec2 p){ p = fract(p*vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y)*p.x); }
    void main(){
      // the opening: a line first, torn and ragged; it gives way and is drawn round. d > 0: inside it; else how far outside
      float L = max(uCut, 1e-3), w = uTick*.05, a = atan(vP.y, vP.x), rag = mix(.16, .012, uOpen);
      vec2 ab = vec2(L, .004 + .82*uOpen*L)*(1. + rag*sin(a*5. + w*.7) + rag*.7*sin(a*11. - w*1.3)), e = vP/ab; float k0 = length(e), k1 = max(length(e/ab), 1e-4), d = k0 < .02 ? min(ab.x, ab.y) : k0*(1. - k0)/k1;
      float px = max(length(vec2(dFdx(vP.x), dFdy(vP.y))), 1e-5), in_ = smoothstep(-px, px, d)*step(.002, uOpen), out_ = max(-d, 0.);
      vec3 c = vec3(0.); float al = 0.;
      // round it: the light of the stars behind goes round the edge, and is drawn out along it. The nearer the longer; between them it is dark
      float near = exp(-out_*3.4)*uOpen*smoothstep(1.3, .3, out_), s = log(out_*6. + 1.)*7.; al = near*.92;
      for (int i = 0; i < 2; i++) { float q = float(i), row = floor(s + q*.5), N = 7. + floor(hh(vec2(row, 7. + q))*6.), t = (a/6.2831853 + hh(vec2(row, 3. + q)))*N, id = floor(t), on = step(.45, hh(vec2(row*3. + q, mod(id, N) + 17.)));
        float len = .08 + .40*exp(-out_*3.), f = abs(fract(t) - .5), v = abs(fract(s + q*.5) - .5)/7.*(out_*6. + 1.)/6.; c += vec3(.80, .87, 1.)*on*(1. - in_)*(.2 + hh(vec2(mod(id, N), row + 5.))*.8)*smoothstep(len, len*.2, f)*smoothstep(px*1.1 + .003, 0., v)*near; }
      // the edge: one line, thin, brighter where it is still being cut
      float line = exp(-d*d/(1.5e-5 + px*px*.7))*(uCut > .001 ? 1. : 0.), tip = exp(-abs(abs(vP.x) - L)*22.)*exp(-abs(vP.y)*60.);
      c += vec3(.86, .90, .96)*(line*(.95 + 2.2*(1. - uOpen)) + tip*2.2*(1. - uOpen)); al = max(al, line);
      c = mix(c, voidCol(viewRay()) + vec3(.86, .90, .96)*line*.95, in_); al = max(al, in_);
      if (al < .003) discard; gl_FragColor = vec4(c, al); }` }));
  hole.onBeforeRender = (gl, _s, cam) => { const t = gl.getRenderTarget(); if (t) u.uSize.value.set(t.width, t.height); else gl.getDrawingBufferSize(u.uSize.value); u.uProjInv.value.copy(cam.projectionMatrixInverse); u.uCamWorld.value.copy(cam.matrixWorld); };
  hole.renderOrder = 16; hole.frustumCulled = false; group.add(hole);
  // what runs off when it falls shut, or when the ship is through
  const ru = { uK: { value: 0 }, uA: { value: 0 } }, ring = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: ru, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: "varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }",
    fragmentShader: "varying vec2 vP; uniform float uK, uA; void main(){ float r = length(vP), px = max(fwidth(r), 1e-4), e = .975 - r, g = exp(-e*e/(3e-6 + px*px*.8)) + .10*exp(-max(e, 0.)*9.)*step(0., e); if (r > 1.) discard; gl_FragColor = vec4(vec3(.72, .82, 1.)*g*uA, 1.); }" }));
  ring.renderOrder = 17; ring.frustumCulled = false; group.add(ring); group.visible = false;
  return { group,
    /** u: seconds since the cut; hold: it stays open for you. */
    update(t: number, hold: boolean, sec: number, pix: number) {
      const q = tearAt(t, hold); group.visible = t >= 0 && (q.cut > 0.002 || (q.ring >= 0 && q.ring < 2.2)); hole.visible = q.cut > 0.002; u.uCut.value = q.cut; u.uOpen.value = q.open; u.uTick.value = Math.floor(sec * 120) % 997; u.uT.value = sec; u.uPix.value = pix;
      ring.visible = q.ring >= 0 && q.ring < 2.2; if (ring.visible) { const k = q.ring / 2.2, r = R * (0.5 + 13 * (1 - (1 - k) ** 2.2)); ring.scale.set(r, r, 1); ru.uK.value = k; ru.uA.value = 0.85 * (1 - k) ** 2.4; }
    } };
}

/** The sheet of plasma that leaves the ring's slot all round: flat in the plane of the disc, so it hangs on the saucer's body. */
export function createSheet() {
  const u = { uT: { value: 0 }, uGrow: { value: 0 }, uAim: { value: 0 }, uOn: { value: 0 } };
  const m = new THREE.Mesh(new THREE.RingGeometry(DISC.r - 2, SHEET.reach, 120, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: "varying vec2 vP; varying vec3 vW, vN; void main(){ vP = position.xz; vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; vN = mat3(modelMatrix)*vec3(0.,1.,0.); gl_Position = projectionMatrix*viewMatrix*w; }",
    fragmentShader: /* glsl */ `varying vec2 vP; varying vec3 vW, vN; uniform float uT, uGrow, uAim, uOn;
      float h(vec2 p){ p = fract(p*vec2(.1031,.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y)*p.x); }
      float vn(vec2 p, float per){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f); vec2 a = vec2(mod(i.x, per), i.y), b = vec2(mod(i.x + 1., per), i.y); return mix(mix(h(a), h(b), f.x), mix(h(a + vec2(0,1)), h(b + vec2(0,1)), f.x), f.y); }
      void main(){
        float r = length(vP), a = atan(vP.y, vP.x)/6.2831853 + .5, thin = abs(dot(normalize(vN), normalize(cameraPosition - vW))), side = 1./(.22 + thin), near = smoothstep(4., 26., length(cameraPosition - vW));
        // before it: the gas that leaks out of the slot shows where the plane lies, in fine threads that reach further and further
        float reach = ${DISC.r.toFixed(1)} + uAim*${(SHEET.reach - DISC.r).toFixed(1)}, n0 = vn(vec2(a*240., r*.05 - uT*5.), 240.), pre = smoothstep(reach, reach - 60., r)*smoothstep(.62, .9, n0)*(.10 + .30*uAim);
        // and the sheet: it streams outward, whirling a little
        float front = ${DISC.r.toFixed(1)} + uGrow*${(SHEET.reach - DISC.r).toFixed(1)}, on = smoothstep(0., 20., front - r)*uOn, s = r*.02 - uT*3.4, w = a + r*.0009, n = vn(vec2(w*96., s), 96.)*.6 + vn(vec2(w*224., s*2.3 + 7.), 224.)*.4, th = smoothstep(.42, .8, n), rim = exp(-(r - ${DISC.r.toFixed(1)})*.05), out_ = smoothstep(${SHEET.reach.toFixed(1)}, ${(SHEET.reach * 0.6).toFixed(1)}, r);
        float g = pre*(1. - uOn) + on*((.20 + .75*th*th)*side*.62 + rim*1.3)*out_; vec3 c = vec3(1., .40, .12)*g + vec3(1., .82, .55)*on*(th*th*th*.5 + rim*.5)*out_;
        gl_FragColor = vec4(c*near, min(.4, g*.3)*near); }` }));
  m.renderOrder = 18; m.frustumCulled = false; m.visible = false;
  return { mesh: m, /** T: seconds into the attack; −1: none. */ update(T: number, sec: number) { m.visible = T > 0.7 && T < SHEET.fire + 0.25; if (!m.visible) return; u.uT.value = sec; u.uAim.value = ease((T - 0.7) / (SHEET.aim - 0.7)); u.uGrow.value = ease((T - SHEET.hold) / 0.2); u.uOn.value = T < SHEET.hold ? 0 : clamp((SHEET.fire + 0.25 - T) / 0.25); } };
}
