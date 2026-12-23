// minemove.ts — what moves in the mine's shafts: crushers, skips on their cables, the cutters' heads and their fences of light, curtains
// of charge, the plugs of the cavern. Where each is at a moment: sim/mission/mine.ts.
import * as THREE from "three";
import type { Kit, Now } from "./ways.ts";
import { mapped, onRail, railMatrix } from "../../render/bend.ts";
import { clamp, lerp } from "../../core/math.ts";
import { Lines, SP, Sprites, type RGB } from "../fx/batch.ts";
import { frameAt } from "../../sim/mission/rail.ts";
import { MINE } from "../../sim/mission/spurs.ts";
import { CURTAINS, FENCES, JAW, PLACE, SKIPS, beamAt, tubeAt } from "../../sim/mission/mine.ts";
import { SOLIDS } from "../../sim/mission/level1.ts";
import { solidAt } from "../../sim/mission/player.ts";
import { headAt } from "../../sim/mission/mineplay.ts";
import { K } from "../../sim/mission/types.ts";
import { hullMaterial } from "../fleet/hull.ts";
import { bakeAt, lightAt, type Switch } from "./minelight.ts";
import { cutterBox, gateLeaf, jaw, nozzle, skipCar } from "./minegear.ts";
import { outline, skin } from "./minerock.ts";
import { world } from "./mineplace.ts";
import { mark } from "./mark.ts";
import { createDigger } from "./diggershape.ts";

type Hull = ReturnType<typeof hullMaterial>;
const A = MINE.at, UP = new THREE.Vector3(0, 1, 0);
/** Where something at s, x, y beside the way is, in the world. */
export const stands = (s: number, x: number, y: number, turn = 0) => { const f = frameAt(A + s), p = world(s, x, y); return new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromAxisAngle(UP, f.h).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), turn)), new THREE.Vector3(1, 1, 1)); };
export const CUT: RGB = [1, 0.36, 0.1], CHARGE: RGB[] = [[0.16, 0.55, 1], [0.62, 0.2, 1]];
/** Several of one thing, each lit by the lamps where it is. */
export class Movers {
  mesh: THREE.InstancedMesh; n = 0; private b: THREE.InstancedBufferAttribute; private o = [0, 0, 0];
  constructor(g: THREE.BufferGeometry, mat: THREE.Material, private max: number, parent: THREE.Object3D) { this.b = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3); g.setAttribute("bake", this.b); this.mesh = new THREE.InstancedMesh(g, mat, max); this.mesh.frustumCulled = false; this.mesh.visible = false; parent.add(this.mesh); }
  add(M: THREE.Matrix4, s: number, x: number, y: number, k = 1) { if (this.n >= this.max) return; lightAt(world(s, x, y), [0, 1, 0], this.o, 0.6); this.b.setXYZ(this.n, this.o[0] * k, this.o[1] * k, this.o[2] * k); this.mesh.setMatrixAt(this.n++, M); }
  done() { this.mesh.count = this.n; this.mesh.visible = this.n > 0; if (this.n) { this.mesh.instanceMatrix.needsUpdate = true; this.b.needsUpdate = true; } this.n = 0; }
}

export function createMoves(_k: Kit, root: THREE.Object3D, m0: { sm: Hull; cm: Hull; hm: Hull; shafts: Switch; cavern: Switch; hall: Switch }) {
  const hide = <T extends THREE.Object3D>(q: T) => { q.visible = false; root.add(q); return q; };
  // the crushers: each jaw with the light it stands in
  const jaws = SOLIDS.filter((q) => q.mine === "jaw").map((q) => { const s = q.d - A, up = q.rot === 2; return { q, s, mesh: hide(new THREE.Mesh(bakeAt(jaw(q.hw, q.hh), stands(s, q.x, q.y, up ? 0 : Math.PI)), m0.sm)), up }; });
  const skips = new Movers(skipCar(), m0.sm, 16, root), cars = SOLIDS.filter((q) => q.mine === "skip");
  // the cutters: a box on the wall, and a nozzle for each beam; those have a material of their own, for they are hit
  const heads = FENCES.map((F) => { const mat = hullMaterial({ panel: 4, edge: 0.14, grime: 0.7, seed: 12 }), g = new THREE.Group(), box = new THREE.Mesh(cutter, mat), noz = Array.from({ length: F.n }, () => new THREE.Mesh(pipe, mat)); g.add(box); mark(box); for (const n of noz) root.add(n); for (const n of noz) n.visible = false; hide(g); return { g, noz, mat, out: -1 }; });
  // curtains: a sheet of charge in the whole of the shaft
  const veil = CURTAINS.map((q) => { const [W, H, cy] = skin(q.s), o: number[] = [], n = 40; for (let i = 0; i < n; i++) { const [a, b] = outline((i / n) * Math.PI * 2, W - 5, H - 5), [c, d] = outline(((i + 1) / n) * Math.PI * 2, W - 5, H - 5); o.push(0, cy, 0, a, cy + b, 0, c, cy + d, 0); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(o, 3));
    const u = { uT: { value: 0 }, uC: { value: new THREE.Vector3(...CHARGE[q.pol]) }, uK: { value: 1 }, uPol: { value: q.pol } }; const mesh = hide(new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: "varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }",
      fragmentShader: /* glsl */ `varying vec2 vP; uniform float uT, uK, uPol; uniform vec3 uC;
        float h(vec2 p){ p = fract(p*vec2(.1031,.1030)); p += dot(p, p.yx+33.33); return fract((p.x+p.y)*p.x*7.); } float vn(vec2 p){ vec2 i = floor(p), f = p - i; f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){ // threads that hang and flow: blue straight, violet in waves
          vec2 p = vP; p.x += uPol*2.4*sin(p.y*.32 + uT*2.) + (vn(p*.16 + vec2(0., uT*.7)) - .5)*3.; float x = p.x*.62, i = floor(x), f = abs(fract(x) - .5), w = fwidth(x), k = .35 + .65*vn(vec2(i*7.1, p.y*.13 + uT*(2. + h(vec2(i, 3.))*2.5)));
          float line = 1. - smoothstep(.05, .05 + w*1.4, f), far = smoothstep(.35, .9, w); line = mix(line, .12, far);
          float run = pow(vn(vec2(p.x*.3, p.y*.42 - uT*5.)), 3.); vec3 c = uC*(line*k*1.5 + .16 + run*.5) + vec3(1.)*line*pow(k, 6.)*.9; gl_FragColor = vec4(c*uK, .30*uK); }` }))); return { q, mesh, u }; });
  // the plugs of the cavern: two leaves on each hole
  const [pw, ph] = skin(5300), leaf = gateLeaf(pw + 6, ph + 6), plugs = [5309, 6411].map((s) => [0, 1].map((k) => { const g = leaf.clone(); bakeAt(g, stands(s, 0, 0, k * Math.PI + (s > 6000 ? 0 : 0))); return { s, k, mesh: hide(new THREE.Mesh(g, m0.cm)) }; })).flat(); let shut = 0, plug = 1, far = false;
  const lines = new Lines(1500), glow = new Sprites(160); lines.bend = glow.bend = mapped; root.add(lines.mesh, glow.mesh);
  const digger = createDigger(root), M = new THREE.Matrix4(), near = { on: 0, x: 0, y: 0, z: 0, c: CUT };
  return {
    lines, glow, near,
    update(n: Now, s: number, more: (n: Now, s: number, l: Lines, g: Sprites) => void) {
      const { m, a, d, sec, pix } = n;
      const T = m.t - 1 + a, z = (S: number) => d - A - S; lines.begin(pix); glow.begin(); near.on = 0;
      for (const j of jaws) { j.mesh.visible = j.s > s - 40 && j.s < s + 900; if (!j.mesh.visible) continue; const p = solidAt(j.q, { t: T }); onRail(j.mesh, A + j.s, p.x, p.y); if (!j.up) j.mesh.rotateZ(Math.PI); }
      for (const q of cars) { const S = q.d - A; if (S < s - 30 || S > s + 1000) continue; const p = solidAt(q, { t: T }), sway = 0.05 * Math.cos((q.mv!.w * T) / 120 + q.mv!.ph); skips.add(railMatrix(M, q.d, p.x, p.y).multiply(new THREE.Matrix4().makeRotationZ(sway)), S, clamp(p.x, -skin(S)[0], skin(S)[0]), p.y); } skips.done();
      FENCES.forEach((F, i) => {
        const h = heads[i], on = F.s + F.n * F.step > s - 30 && F.s < s + 800; h.g.visible = on; for (const q of h.noz) q.visible = on; if (!on) { h.out = -1; return; }
        const e = m.e.find((q) => q.k === K.head && q.mi === i && q.hp > 0), [x, y] = headAt(i), turn = Math.atan2(-Math.cos(F.a), Math.sin(F.a)) + Math.PI; if (!e && h.out < 0) h.out = T; if (e) h.out = -1;
        onRail(h.g, A + F.s - 4, x, y); h.g.rotateZ(turn); h.g.scale.setScalar(0.85); const dead = !e && F.s < s + 740; h.mat.u.uTime.value = sec; h.mat.u.uFlash.value = e ? Math.max(0, 1 - (T - e.hit) / 9) * 0.9 : 0; h.mat.u.uBurn.value = dead ? 1 : e ? (1 - e.hp / e.max) * 0.7 : 0; h.mat.u.uGlow.value = dead ? 0.05 : 1.4;
        for (let j = 0; j < F.n; j++) {
          const S = F.s + j * F.step, [x0, y0, x1, y1] = beamAt(F, j, T), q = h.noz[j], L = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / L, uy = (y1 - y0) / L; onRail(q, A + S, x0 + ux * 1.2, y0 + uy * 1.2); q.rotateZ(Math.atan2(-ux, uy)); if (dead) continue;
          const Z = z(S), f = 0.88 + 0.12 * Math.sin(sec * 41 + j * 2.1); if (Z > 6) continue; lines.add(x0 + ux * 4, y0 + uy * 4, Z, x1, y1, Z, 0.95, 0.95, CUT, 1.15 * f, 1.15 * f, 0.95); lines.add(x0 + ux * 4, y0 + uy * 4, Z, x1, y1, Z, 2.7, 2.7, CUT, 0.16, 0.16, 0);
          glow.add(SP.glow, x1 - ux * 2, y1 - uy * 2, Z, 6.5, 0, 0, 0, CUT, 0.9 * f); glow.add(SP.flash, x1 - ux, y1 - uy, Z, 2.4 + Math.sin(sec * 60 + j) * 0.7, 0.2, j, sec * 5, [1, 0.72, 0.4], 0.8);
          for (let i = 0; i < 2; i++) { const t = (sec * (2.1 + i * 0.7) + j * 0.37 + i * 0.5) % 1, A2 = j * 1.9 + i * 2.6 + Math.floor(sec * (2.1 + i * 0.7) + j * 0.37 + i * 0.5) * 2.4, vx = -ux * 13 + Math.cos(A2) * 8, vy = -uy * 13 + Math.sin(A2) * 8; lines.add(x1 + vx * t, y1 + vy * t - 9 * t * t, Z, x1 + vx * (t + 0.09), y1 + vy * (t + 0.09) - 9 * (t + 0.09) ** 2, Z, 0.13, 0.08, [1, 0.6, 0.2], 1.5 * (1 - t), 1.5 * (1 - t), 0.5); }
          if (!near.on && S > s + 2) { near.on = 1500; near.x = (x0 + x1) / 2; near.y = (y0 + y1) / 2; near.z = Z; near.c = CUT; }
        }
      });
      for (const c of veil) { c.mesh.visible = c.q.s > s - 2 && c.q.s < s + 700; if (!c.mesh.visible) continue; onRail(c.mesh, A + c.q.s); c.u.uT.value = sec; c.u.uK.value = 1; if (!near.on || z(c.q.s) > near.z) { near.on = 1100; near.x = 0; near.y = 0; near.z = z(c.q.s) + 6; near.c = CHARGE[c.q.pol]; } }
      // the way in shuts behind you; the plug is blown in when the engine is gone
      const q = m.sp ?? {}, dig = q.who !== 2 && q.ph !== undefined, dt = 1 / 60; shut = clamp(shut + (dig && m.arena && s > 5330 ? dt : -dt) / 1.2); const goes = m.cp >= 15 ? 1 : dig && q.ph === 3 ? clamp((lerp(q.T - 1, q.T, a) - 210) / 80) : 0; plug = 1 - goes;
      for (const p of plugs) { const first = p.s < 6000, w = first ? shut * shut * (3 - 2 * shut) : 1; p.mesh.visible = s > 5000 && s < 6500 && (first ? w > 0.001 : plug > 0); if (!p.mesh.visible) continue; const up = p.k ? -1 : 1; onRail(p.mesh, A + p.s, 0, up * ((1 - w) * (ph + 6) + (first ? 0 : goes * goes * 9))); if (p.k) p.mesh.rotateZ(Math.PI); if (!first && goes) { p.mesh.position.z -= goes * goes * 190; p.mesh.rotateX(goes * 1.9 * up); p.mesh.rotateZ(goes * 0.7); } }
      lines.bend = glow.bend = null; digger.update(n, lines, glow, m0.cavern.uLamps.value); if (digger.light.k) { const l = digger.light; near.on = l.k; near.x = l.x; near.y = l.y; near.z = l.z; near.c = l.c; } far = !!digger.light.k; lines.bend = glow.bend = mapped; more(n, s, lines, glow);
      lines.end(); glow.end();
    },
    light(l: THREE.PointLight) { if (!near.on) return; const p = far ? [near.x, near.y, near.z] : mapped(near.x, near.y, near.z); l.position.set(p[0], p[1], p[2]); l.color.setRGB(...near.c); l.intensity = near.on; l.distance = far ? 420 : 130; },
  };
}
const cutter = cutterBox(), pipe = nozzle(); void JAW; void PLACE; void SKIPS; void tubeAt;
