// track.ts — the picture of the racing track (sim/mission/track.ts has it as numbers): the road from gate A through the cavern,
// over the plain, the short tunnel and the slit canyon to gate B, and the open ground between the two gates. Pieces: trackkit.ts
// (places, faces, lamps, materials), trackroad.ts (the road and what stands at it), trackgate.ts (gates, portals, linings),
// trackcave.ts (the hall in the rock). In parts along the way, so that what is far off is left out.
import * as THREE from "three";
import { CAVES, GATE_B, LAP } from "../../sim/mission/track.ts";
import { BUNKER, CYAN, GLSL, Kit, Lamps, places, U, works } from "./trackkit.ts";
import { approach, carry, hairpin, ribbon, road, signs } from "./trackroad.ts";
import { gate, lining, portal, shell } from "./trackgate.ts";
import { fallMaterial, falls, lake, lakeMaterial, mist, rock, ROCK, stoneMaterial, things } from "./trackcave.ts";

export interface TrackState { /** how far gates A and B are open, 0 … 1 */ door: number; doorB: number; /** 0 nobody on the ground, 1 on the ground, 2 on the track */ mode: number; /** where the ship is along it */ s: number; /** 1: over the line just now, fades */ lapGlow: number; light: number }
export interface Track { group: THREE.Group; update(sec: number, st: TrackState): void }

/** Where the parts meet along the way (at places every 8 m). */
const TO_B = Math.floor((GATE_B - 88) / 8) * 8, CUTS = [0, 456, 904, 1448, 2000, 2600, 3200, ...[1 / 3, 2 / 3].map((t) => Math.round((3200 + (TO_B - 3200) * t) / 8) * 8), TO_B, Math.round((GATE_B + 400) / 8) * 8, LAP];
/** Sheets of light: sails, beams, seen from both sides. */
const airMaterial = () => new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: "attribute vec4 aC; attribute vec3 aK; varying vec4 vC; varying vec3 vK; varying vec2 vU; varying float vD; void main(){ vC = aC; vK = aK; vU = uv; vec4 q = modelViewMatrix*vec4(position, 1.); vD = -q.z; gl_Position = projectionMatrix*q; }", fragmentShader: `${GLSL} varying vec4 vC; varying vec3 vK; varying vec2 vU; varying float vD;
  void main(){ vec3 c = uMode < .5 ? vC.rgb : mix(vC.rgb, vec3(.45, .85, 1.), .8); float a;
    if (vK.x < .5) { float y = vU.y, f = fwidth(y) + .002, q = y*16. + uT*2.2, l = bar(q, 1., .10, f*16.), run = pow(1. - fract(y*1.5 + uT*.55), 3.); a = vK.y*(.26 + .30*run + l*(.80 + .9*run))*(.35 + .65*vU.x*vU.x + .5*smoothstep(.12, 0., y)) + .6*smoothstep(.022, .0, abs(y - .012)); a *= uMode > 1.5 ? .35 : 1.; c *= 1. + .5*l; }
    else { float x = abs(vU.x*2. - 1.); a = vK.y*(1. - x*x)*pow(1. - vU.y, 1.6)*smoothstep(0., .02, vU.y); }
    gl_FragColor = vec4(c*1.15, clamp(a, 0., .85)*smoothstep(4., 30., vD)); }` });

/** Builds it, a little at a time. The ground (sim/mission/terrain.ts) must be there. */
export function* buildTrack(): Generator<void, Track, void> {
  const group = new THREE.Group(), P = places(), n = CUTS.length - 1, tops = CUTS.slice(1).map(() => new Kit(900)), kits = CUTS.slice(1).map(() => new Kit(14000)), doors = new Kit(4000), air = new Kit(300), L = new Lamps(); yield;
  const part = CUTS.slice(1).map((b, i) => P.filter((p) => p.s >= CUTS[i] && p.s <= b)), of = (s: number) => { let i = 0; while (i < n - 1 && s >= CUTS[i + 1]) i++; return kits[i]; };
  for (let i = 0; i < n; i++) { yield* ribbon(part[i], tops[i], kits[i]); yield; yield* carry(part[i], kits[i]); yield* signs(part[i], kits[i], [[1000, "11"], [1200, "12"], [1560, "21"], [1840, "22"], [2136, "31"], [2432, "32"], [2744, "33"], [3032, "34"], [3400, "41"], [3856, "42"], [4376, "43"]]); yield; }
  yield* approach(kits[n - 1], air); yield; yield* hairpin(P, of); yield;
  // the gates and the other mouths
  const A = yield* gate(kits[n - 1], doors, L, 0); yield; const B = yield* gate(of(GATE_B - 200), doors, L, 1); yield; U.uAx.value[0].set(...A.r); U.uAx.value[1].set(...B.r);
  portal(kits[1], L, CAVES[0].to, 1, 0xffb04a); portal(kits[2], L, CAVES[1].from, -1, CYAN); yield; portal(kits[2], L, CAVES[1].to, 1, CYAN); portal(of(BUNKER), L, BUNKER, -1, 0xffb04a); yield;
  yield* shell(kits[n - 1], 0, 400, 1, 7); yield* shell(kits[1], CAVES[0].to, 500, -1, 3); yield* shell(kits[2], CAVES[1].from, CAVES[1].to, 1, 3); yield* shell(of(BUNKER), BUNKER, GATE_B - 7, 1, 3); yield;
  yield* lining(kits[0], L, 6.5, ROCK[0] + 2, 24, 0xffeccc, 1.9); yield* lining(kits[1], L, ROCK[1] - 2, CAVES[0].to, 20, 0xffeccc, 1.8); yield; yield* lining(kits[2], L, CAVES[1].from, CAVES[1].to, 12.4, 0xbfeaff, 1.4); yield* lining(of(BUNKER), L, BUNKER, GATE_B - 6.5, 16, 0xffeccc, 1.8); yield;
  // the hall
  const stones = [new Kit(14000), new Kit(14000)], cut = [CUTS[1]]; yield* rock(stones, cut); yield; yield* things(stones, [kits[0], kits[1]], cut, L); const water = yield* falls(L); yield;
  const add = (g: THREE.BufferGeometry, m: THREE.Material, shade: boolean, order = 0) => { const q = new THREE.Mesh(g, m); q.castShadow = q.receiveShadow = shade; q.renderOrder = order; group.add(q); return q; };
  const wm = works(), rm = road(), sm = stoneMaterial();
  for (const k of stones) { k.even(); yield; yield* k.bake(L, true); add(k.done(), sm, false); yield; }
  for (const k of tops) { yield* k.bake(L); const m = add(k.done(), rm, true); m.castShadow = false; } yield;
  for (const k of kits) { yield* k.bake(L); add(k.done(), wm, true); yield; }
  yield* doors.bake(L); { const m = add(doors.done(), works(true), true); m.castShadow = false; m.frustumCulled = false; }
  add(lake(), lakeMaterial(water.feet), false); add(water.geo, fallMaterial(), false, 2); const fog = mist(water.feet); fog.renderOrder = 3; group.add(fog); add(air.done(), airMaterial(), false, 4);
  let was = -1, at = 0, v = 0;
  return { group, update(sec, st) {
    // how fast and which way round it goes: from where it was the last time
    const dt = sec - at; if (was >= 0 && dt > 0 && dt < 0.25) { let d = st.s - was; if (d > LAP / 2) d -= LAP; else if (d < -LAP / 2) d += LAP; const q = d / dt; if (Math.abs(q) < 700) { v += (Math.abs(q) - v) * 0.2; if (st.mode === 2 && Math.abs(q) > 12) U.uDir.value = Math.sign(q); } } else if (dt) v = 0; if (dt) { was = st.s; at = sec; }
    U.uT.value = sec; U.uS.value = st.s; U.uV.value = st.mode === 2 ? Math.min(v, 320) / 120 : 0; U.uDoor.value.set(st.door, st.doorB); U.uMode.value = st.mode; U.uFlash.value = st.lapGlow;
  } };
}
