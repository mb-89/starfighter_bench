// ping.ts — the ping's wave, drawn: where it is just going over things, the picture shows what the ship measures there — a grid of
// light that lies on whatever is there, fixed to the place, in all three directions, finer near you, coarser far off. Its front
// is one bright line. Laid over the finished picture from its depths, so everything has it: rocks, hulls, ground.
// Which waves there are and how they run: sim/mission/ping.ts.
import * as THREE from "three";
import type { View } from "./view.ts";
import { rail } from "./bend.ts";
import { frameAt } from "../sim/mission/rail.ts";
import { PING } from "../sim/mission/ping.ts";

const MOST = 6, CELL = 64; // the grid repeats after CELL metres: only what is left of the camera's place counts, so far out it stays exact
export function createPing() {
  const U = {
    tDepth: { value: null as THREE.Texture | null }, uInv: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, uGrid: { value: new THREE.Vector3() }, uTurn: { value: new THREE.Vector2(1, 0) }, uShip: { value: new THREE.Vector3() },
    uN: { value: 0 }, uW: { value: Array.from({ length: MOST }, () => new THREE.Vector4()) }, uFar: { value: PING.far }, uPix: { value: 0.001 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }",
    fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform sampler2D tDepth; uniform mat4 uInv; uniform vec3 uCam, uGrid, uShip; uniform vec2 uTurn; uniform int uN; uniform vec4 uW[${MOST}]; uniform float uFar, uPix;
      // as wide on the glass wherever it lies: how fast the place changes from pixel to pixel says how wide that is there
      float line(float x, float px, float cell, float wide){ float q = abs(fract(x/cell - .5) - .5)*cell; return (1. - smoothstep(px*wide*.5, px*(wide*.5 + 1.), q)) * clamp(1.5 - px*5./cell, 0., 1.); }
      float net(vec3 g, vec3 px, vec3 k, float cell, float wide){ return max(max(line(g.x, px.x, cell, wide)*k.x, line(g.y, px.y, cell, wide)*k.y), line(g.z, px.z, cell, wide)*k.z); }
      void main(){
        float z = texture2D(tDepth, vUv).r; if (z > .9999999) discard;
        vec4 h = uInv * vec4(vUv*2. - 1., z*2. - 1., 1.); vec3 P = h.xyz/h.w, V = P - uCam; float D = length(V);
        vec3 n = normalize(cross(dFdx(P), dFdy(P))); n = vec3(n.x*uTurn.x + n.z*uTurn.y, n.y, -n.x*uTurn.y + n.z*uTurn.x);
        // the same place in the world, near enough to nothing to be exact
        vec3 g = uGrid + vec3(V.x*uTurn.x + V.z*uTurn.y, V.y, -V.x*uTurn.y + V.z*uTurn.x);
        float band = 0., front = 0.;
        for (int i = 0; i < ${MOST}; i++) { if (i >= uN) break; float r = length(P - uW[i].xyz), q = uW[i].w - r, fade = 1. - r/uFar; if (q < 0. || fade <= 0.) continue;
          float k = exp(-q/240.); band = max(band, k*sqrt(fade)); front = max(front, exp(-q/(3. + r*.012))*fade); }
        band *= smoothstep(6., 22., length(P - uShip)); front *= smoothstep(10., 40., length(P - uShip)); // (not on your own ship)
        if (band < .004) discard;
        vec3 k = 1. - smoothstep(.8, .985, abs(n)), px = clamp(fwidth(g), D*uPix*.5, D*uPix*6.); // (a face that looks along a direction has none of its lines)
        float l = log2(max(D, 45.)/45.), b = floor(l), t = smoothstep(.5, 1., l - b), cell = 2.*exp2(b);
        float w = mix(net(g, px, k, cell, .6), net(g, px, k, cell*2., .6), t)*.6; w = max(w, mix(net(g, px, k, cell*4., 1.6), net(g, px, k, cell*8., 1.6), t));
        vec3 c = mix(vec3(.05,.42,.62), vec3(.35,1.05,1.25), band)*w*band*1.15 + vec3(.55,1.15,1.3)*front*(.35 + w) + vec3(.012,.07,.1)*band;
        gl_FragColor = vec4(c, band*.42); // (what lies under it steps back a little)
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false; const scene = new THREE.Scene(); scene.add(quad);
  const f = { x: 0, z: 0, h: 0 }, o = [0, 0, 0], M = new THREE.Matrix4(), mod = (x: number) => x - Math.floor(x / CELL) * CELL;
  return {
    /** Whether there is a wave to be seen. */
    on: (v: View) => !!v.level && v.level.m.pg.length > 0 && v.level.m.mode !== 4,
    draw(gl: THREE.WebGLRenderer, v: View, cam: THREE.PerspectiveCamera, target: THREE.WebGLRenderTarget, height: number) {
      const L = v.level!, m = L.m, pg = m.pg, n = Math.min(MOST, pg.length / 4), c = Math.cos(rail.f.h), s = Math.sin(rail.f.h), C = cam.position; U.uN.value = n;
      for (let i = 0; i < n; i++) { const j = pg.length - (n - i) * 4, t = Math.max(0, (m.t - 1 + L.a - pg[j]) / 120); frameAt(pg[j + 3], f); rail.world(f.x + pg[j + 1] * Math.cos(f.h), pg[j + 2], f.z - pg[j + 1] * Math.sin(f.h), o); U.uW.value[i].set(o[0], o[1], o[2], t * PING.v); }
      U.tDepth.value = target.depthTexture; U.uInv.value.multiplyMatrices(cam.matrixWorld, M.copy(cam.projectionMatrix).invert()); U.uCam.value.copy(C); U.uShip.value.set(...v.ship.pos); U.uTurn.value.set(c, s);
      U.uGrid.value.set(mod(rail.f.x + C.x * c + C.z * s), mod(C.y), mod(rail.f.z - C.x * s + C.z * c)); U.uPix.value = (2 * Math.tan((cam.fov * Math.PI) / 360)) / Math.max(1, height);
      gl.setRenderTarget(target); gl.render(scene, cam);
    },
    warm(gl: THREE.WebGLRenderer) { gl.compile(scene, new THREE.Camera()); },
  };
}
