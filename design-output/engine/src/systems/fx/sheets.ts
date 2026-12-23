// sheets.ts — the reactor's two sheets of plasma: each spans from the rim of its ring to the chamber's wall, and turns
// with it. One flat disc each; what is outside the room is cut away, and where a sheet meets the wall it burns brighter.
import * as THREE from "three";
import { B, sheets, grown } from "../../sim/mission/boss.ts";
import { CORE } from "../../sim/mission/level1.ts";
import { MAIN } from "../../sim/mission/room.ts";
import type { Mission } from "../../sim/mission/types.ts";
import { rail, mapped } from "../../render/bend.ts";
import { lerp } from "../../core/math.ts";

export function createSheets() {
  const group = new THREE.Group(), all = B.rim.map((rim, i) => {
    const u = { uRim: { value: rim }, uGrow: { value: 0 }, uT: { value: 0 }, uC: { value: new THREE.Color(...(i ? [1, 0.55, 0.2] : [1, 0.36, 0.12]) as [number, number, number]) }, uMid: { value: new THREE.Vector3() }, uDir: { value: i ? -1 : 1 } };
    const m = new THREE.Mesh(new THREE.RingGeometry(rim, 740, 128, 1), new THREE.ShaderMaterial({
      uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: "varying vec2 vP; varying vec3 vW, vN; void main(){ vP = position.xy; vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; vN = mat3(modelMatrix)*vec3(0.,0.,1.); gl_Position = projectionMatrix*viewMatrix*w; }",
      fragmentShader: /* glsl */ `varying vec2 vP; varying vec3 vW, vN; uniform vec3 uC, uMid; uniform float uRim, uGrow, uT, uDir;
        float h(vec2 p){ p = fract(p*vec2(.1031,.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y)*p.x); }
        float vn(vec2 p, float per){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f); vec2 a = vec2(mod(i.x, per), i.y), b = vec2(mod(i.x + 1., per), i.y); return mix(mix(h(a), h(b), f.x), mix(h(a + vec2(0,1)), h(b + vec2(0,1)), f.x), f.y); }
        void main(){
          vec3 q = vW - uMid; float R = length(q.xz), r = length(vP), roof = ${MAIN.tall.toFixed(1)} - 2. + clamp((${MAIN.r.toFixed(1)} - R)*${MAIN.slope}, 0., ${MAIN.rise.toFixed(1)});
          float d = min(${(MAIN.r - 1).toFixed(1)} - R, roof - abs(q.y)); if (d < 0.) discard;                       // the room ends here
          float front = uRim + uGrow*uGrow*700., on = smoothstep(0., 14., front - r); if (on <= 0.) discard;
          float a = atan(vP.y, vP.x)/6.2831853 + .5, s = r*.021 - uT*1.5;
          // it streams outwards in threads, and swirls a little as it goes
          float w = a + uDir*r*.00055, n = vn(vec2(w*96., s), 96.)*.6 + vn(vec2(w*224., s*2.3 + 7.), 224.)*.4, thread = smoothstep(.5, .82, n), veil = vn(vec2(w*24., s*.5), 24.);
          float edge = exp(-d*.10), rim = exp(-(r - uRim)*.09), tip = uGrow < .995 ? exp(-(front - r)*.06) : 0.;
          float thin = abs(dot(normalize(vN), normalize(cameraPosition - vW))), side = 1./(.32 + thin); // seen along its plane there is more of it
          float near = smoothstep(0., 9., length(cameraPosition - vW));
          float g = (.10 + .16*veil + .62*thread*thread)*side*.62 + edge*(.7 + .7*thread) + rim*1.5 + tip*1.6;
          vec3 c = uC*g + vec3(1., .85, .6)*(thread*thread*thread*.35 + edge*.35 + rim*.6 + tip*.6);
          gl_FragColor = vec4(c*on*near*1.05, min(.35, g*.22)*on*near); }`,
    }));
    m.renderOrder = 18; m.frustumCulled = false; m.visible = false; group.add(m); return { m, u };
  });
  const Z = new THREE.Vector3(0, 0, 1), n = new THREE.Vector3(), v = [0, 0, 0];
  return {
    group,
    /** The way each one faces, in the picture (the rings turn with them). */
    face(m: Mission, a: number, i: number, o: THREE.Vector3) { const q = sheets(lerp(m.boss.pray, m.boss.ray, a))[i]; rail.toPic(q[0], q[1], q[2], CORE, v); return o.set(v[0], v[1], v[2]); },
    update(m: Mission, a: number, sec: number, d: number, on: boolean) {
      const g = on ? grown(m, a) : [0, 0], p = mapped(0, 0, d - CORE);
      all.forEach((q, i) => { q.m.visible = g[i] > 0; if (!g[i]) return; q.m.position.set(p[0], p[1], p[2]); q.m.quaternion.setFromUnitVectors(Z, this.face(m, a, i, n)); q.u.uMid.value.set(p[0], p[1], p[2]); q.u.uGrow.value = g[i]; q.u.uT.value = sec; });
    },
  };
}
