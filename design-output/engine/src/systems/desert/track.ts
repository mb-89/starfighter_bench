// track.ts — the picture of the racing track's roads (sim/mission/track.ts has them as numbers): outside the paved ground between
// the two gates (trackyard.ts); the gates and the tunnels behind them (trackgate.ts); down in the great cave the main road and the
// three to practise on, that hang there on slim masts (trackroad.ts), and the screens that say what each asks (trackscreen.ts).
// In parts along the ways, so that what is far off is left out. The kit, the lamps, the materials: trackkit.ts.
import * as THREE from "three";
import { CAVES, GATE_B, LAP, MAIN, RIBBON, ribbonOf, SPLITS } from "../../sim/mission/track.ts";
import { AMBER, CYAN, GLSL, Kit, Lamps, places, U, works } from "./trackkit.ts";
import { carry, type Foot, ends, rail, ribbon, road, signs, walls } from "./trackroad.ts";
import { gate, lining, mouth, shell } from "./trackgate.ts";
import { besides, yard, yardMaterial } from "./trackyard.ts";
import { createAim } from "./trackaim.ts";
import type { Mission } from "../../sim/mission/types.ts";
import { type Labels, screens } from "./trackscreen.ts";

export type { Labels };
export interface TrackState { /** how far gates A and B are open, 0 … 1 */ door: number; doorB: number; /** 0 nobody on the ground, 1 on the ground, 2 on the track */ mode: number; /** where the ship is: s, with its ribbon */ s: number; /** 1: over the line just now, fades */ lapGlow: number; light: number; /** the ship, for the bend it draws ahead of it on the practice roads: x, z (north) */ ship?: { m: Mission; x: number; z: number } }
export interface Track { group: THREE.Group; update(sec: number, st: TrackState): void; /** what stands on the buttons, when other hands take over */ labels(l: Labels): void }

/** Sheets of light: sails, beams, seen from both sides. */
const airMaterial = () => new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: "attribute vec4 aC; attribute vec3 aK; varying vec4 vC; varying vec3 vK; varying vec2 vU; varying float vD; void main(){ vC = aC; vK = aK; vU = uv; vec4 q = modelViewMatrix*vec4(position, 1.); vD = -q.z; gl_Position = projectionMatrix*q; }", fragmentShader: `${GLSL} varying vec4 vC; varying vec3 vK; varying vec2 vU; varying float vD;
  void main(){ vec3 c = uMode < .5 ? vC.rgb : mix(vC.rgb, vec3(.45, .85, 1.), .8); float a;
    if (vK.x < .5) { float y = vU.y, f = fwidth(y) + .002, q = y*16. + uT*2.2, l = bar(q, 1., .10, f*16.), run = pow(max(0., 1. - fract(y*1.5 + uT*.55)), 3.); a = vK.y*(.26 + .30*run + l*(.80 + .9*run))*(.35 + .65*vU.x*vU.x + .5*smoothstep(.12, 0., y)) + .6*smoothstep(.022, .0, abs(y - .012)); a *= uMode > 1.5 ? .35 : 1.; c *= 1. + .5*l; }
    else { float x = abs(vU.x*2. - 1.); a = vK.y*(1. - x*x)*pow(max(0., 1. - vU.y), 1.6)*smoothstep(0., .02, vU.y); }
    gl_FragColor = vec4(c*1.15, clamp(a, 0., .85)*smoothstep(4., 30., vD)); }` });

/** Builds it, a little at a time. The ground (sim/mission/terrain.ts) must be there. L: the lamps of the cave; the road's own come to them. foot: where the rock is under a place. */
export function* buildTrack(L: Lamps = new Lamps(), foot: Foot = () => null): Generator<void, Track, void> {
  const group = new THREE.Group(), [A, B] = CAVES, doors = new Kit(4000), air = new Kit(300), out = new Kit(6000);
  // the parts: from, to on each ribbon
  const cut = (id: number, at: number[]) => at.slice(1).map((b, i) => ({ id, a: at[i], b, k: new Kit(9000), top: new Kit(700), net: new Kit(300) })), even = (a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => Math.round((a + ((b - a) * i) / n) / 8) * 8);
  const parts = [...cut(0, [...even(0, A.to, 2), ...even(A.to, B.from, 6), ...even(B.from, GATE_B, 3), GATE_B]), ...SPLITS.flatMap((q) => cut(q.ribbon.id, [...even(0, q.ribbon.length, 4), q.ribbon.length]))], of = (s: number) => { const r = ribbonOf(s), t = s - r.id * RIBBON; let k = parts[0].k; for (const p of parts) if (p.id === r.id && (t >= p.a || p.a === 0)) k = p.k; return k; }; yield;
  for (const q of parts) { const P = places(q.id ? SPLITS[q.id - 1].ribbon : MAIN, q.a, q.b); yield; yield* ribbon(P, q.top, q.net, q.k); yield; yield* carry(P, q.k, L, foot); yield* signs(P, q.k); yield; }
  for (const q of SPLITS) { yield* walls(q, of, L); yield* ends(q, of, L); } yield;
  // the gates, the tunnels, their mouths in the cave
  const first = parts[0].k, last = of(GATE_B - 1), gA = yield* gate(first, doors, L, 0); yield; const gB = yield* gate(last, doors, L, 1); yield; U.uAx.value[0].set(...gA.r); U.uAx.value[1].set(...gB.r);
  yield* shell(first, 0, 300, 1, 7); yield* shell(last, GATE_B, GATE_B - 300, -1, 7); mouth(of(A.to - 1), L, A.to, 1, CYAN); mouth(of(B.from + 1), L, B.from, -1, AMBER); yield;
  for (const q of parts) if (!q.id && (q.b <= A.to || q.a >= B.from)) { const a = q.a === 0 ? 6.5 : q.a === B.from ? q.a + 1.4 : q.a, b = q.b === GATE_B ? q.b - 6.5 : q.b === A.to ? q.b - 1.4 : q.b; yield* lining(q.k, L, a, b, 30, q.a === 0 || q.b === GATE_B ? 0xffeccc : 0xcfeaff, 1.9, [q.a === 0 || q.a === B.from ? 7.4 : 0, q.b === GATE_B || q.b === A.to ? 7.4 : 0]); yield; }
  // outside
  const sheet = yield* yard(); yield; yield* besides(out, air); yield; for (const [a, b] of [[GATE_B, GATE_B + 24], [LAP - 40, LAP - 0.01]]) { const P = places(MAIN, a, b); for (const e of [-1, 1]) rail(out, P, e); } yield;
  const sc = yield* screens(of, L); yield;
  const add = (g: THREE.BufferGeometry, m: THREE.Material, shade: boolean, order = 0) => { const q = new THREE.Mesh(g, m); q.castShadow = q.receiveShadow = shade; q.renderOrder = order; group.add(q); return q; }, wm = works(), rm = road(), gm = road(true);
  for (const q of parts) { const sun = !q.id && (q.a === 0 || q.b === GATE_B); yield* q.top.bake(L); if (q.top.i) add(q.top.done(), rm, sun).castShadow = false; yield; yield* q.net.bake(L); if (q.net.i) add(q.net.done(), gm, false, 1.5); yield; yield* q.k.bake(L); add(q.k.done(), wm, sun); yield; }
  yield* out.bake(L); add(out.done(), wm, true); yield; add(sheet, yardMaterial(), true).castShadow = false; yield* doors.bake(L); { const m = add(doors.done(), works(true), true); m.castShadow = false; m.frustumCulled = false; } add(air.done(), airMaterial(), false, 4); for (const m of sc.meshes) group.add(m);
  const aim = createAim(); group.add(aim.mesh); let was = -1, at = 0, v = 0;
  return { group, labels: sc.labels, update(sec, st) {
    // how fast and which way it goes: from where it was the last time
    const dt = sec - at; if (was >= 0 && dt > 0 && dt < 0.25) { let d = st.s - was; if (st.s < RIBBON && was < RIBBON) { if (d > LAP / 2) d -= LAP; else if (d < -LAP / 2) d += LAP; } const q = d / dt; if (Math.abs(q) < 700) { v += (Math.abs(q) - v) * 0.2; if (st.mode && Math.abs(q) > 12) U.uDir.value = Math.sign(q); } } else if (dt) v = 0; if (dt) { was = st.s; at = sec; }
    U.uT.value = sec; U.uS.value = st.s; U.uV.value = st.mode ? Math.min(v, 320) / 120 : 0; U.uDoor.value.set(st.door, st.doorB); U.uMode.value = st.mode; U.uFlash.value = st.lapGlow; if (st.ship) aim.update(st.ship.m, st.ship.x, st.ship.z, sec);
  } };
}
