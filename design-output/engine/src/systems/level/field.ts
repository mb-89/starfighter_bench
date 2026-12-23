// field.ts — what fills the asteroid field's picture, out of your reach: big rocks to all sides, and a thick wall of them
// between you and the carrier, so that you do not know it is there until you come through. They stand still in the world
// (the rail's, sim/mission/rail.ts), so all of it is laid once. The rocks you can hit are the level's own (level1.ts).
import * as THREE from "three";
import { rng } from "../../core/math.ts";
import { mobile } from "../../core/touch.ts";
import { Bend, frameAt } from "../../sim/mission/rail.ts";
import * as mine from "../../sim/mission/mine.ts";
import { BEGIN, MINE, routeOf } from "../../sim/mission/spurs.ts";
import { CLEAR, SOLIDS } from "../../sim/mission/level1.ts";
import { CRUISERS } from "../../sim/mission/fleet.ts";
import { rockGeometry } from "./rocks.ts";

const PART = 500; // drawn in stretches, so that what lies behind you costs nothing

export function createField(mat: THREE.Material) {
  const group = new THREE.Group(), r = rng(77), view = new Bend(), o = [0, 0, 0], f = { x: 0, z: 0, h: 0 };
  const way: number[][] = []; for (let d = BEGIN - 900; d < CLEAR + 1400; d += 25) { frameAt(d, f); way.push([f.x, f.z, d]); }
  // and the way that leaves it, to the mine: its stretch in the open stays free as well
  const main = way.length; for (let d = MINE.at; d < MINE.at + mine.open[1]; d += 25) { frameAt(d, f); way.push([f.x, f.z, d]); }
  const taken: number[][] = SOLIDS.filter((s) => s.t === "rock" && s.d < CLEAR + 100).map((s) => { view.set(s.d).f; const c = Math.cos(view.f.h), q = Math.sin(view.f.h); return [view.f.x + s.x * c, s.y, view.f.z - s.x * q, s.r!]; });
  const parts: Record<string, THREE.Matrix4[]> = {}, small: Record<string, THREE.Matrix4[]> = {}, M = new THREE.Matrix4(), E = new THREE.Euler(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3();
  const lay = (d: number, x: number, y: number, R: number) => {
    frameAt(d, f); const c = Math.cos(f.h), s = Math.sin(f.h), wx = f.x + x * c, wz = f.z - x * s;
    for (const [px, pz] of way) if (Math.hypot(wx - px, y, wz - pz) < R * 1.25 + 84) return false; // your way stays free
    view.set(CLEAR).world(wx, y, wz, o); if (-o[2] > 60 + R && Math.abs(o[0]) < 1500) return false; // nothing stands before the carrier once you are out
    if (CRUISERS.some((c) => Math.abs(wx - c[0]) < 260 + R && Math.abs(y - c[1]) < 120 + R && Math.abs(wz - c[2]) < 60 + R)) return false; // nor where the first ships are
    if (taken.some((q) => Math.hypot(wx - q[0], y - q[1], wz - q[2]) < (R + q[3]) * 0.95)) return false;
    taken.push([wx, y, wz, R]);
    let near = 0, nd = 1e9; for (const [px, pz, pd] of way) { const D = Math.hypot(wx - px, wz - pz); if (D < nd) { nd = D; near = pd; } }
    const k = Math.floor(near / PART); // (by the stretch of way it is nearest to)
    E.set(r() * 6, r() * 6, r() * 6); M.compose(P.set(wx, y, wz), Q.setFromEuler(E), S.set(R * (0.85 + r() * 0.3), R * (0.75 + r() * 0.3), R * (0.9 + r() * 0.3)));
    ((R < 8 ? small : parts)[k] ??= []).push(M.clone()); return true;
  };
  const n = mobile ? 0.6 : 1;
  // the wall, to the left: dense, two hundred deep and more, as high as what it hides
  const L = CLEAR - BEGIN;
  for (let i = 0; i < 1080 * n; i++) { const u = r() * r(); lay(BEGIN - 700 + r() * (L + 550), -(150 + r() * 620), (r() + r() - 1) * 260, 24 + u * 92); }
  // the rest of the field, thinner: to the right, above and below, and the lone giants
  for (let i = 0; i < 450 * n; i++) { const a = r() * Math.PI * 2, q = 130 + r() * 700; lay(BEGIN - 800 + r() * (L + 700), Math.cos(a) * q, Math.sin(a) * q * 0.75, 10 + r() * r() * 70); }
  // gravel, far too small to matter, that says how fast you are
  for (let i = 0; i < 1100 * n; i++) { const a = r() * Math.PI * 2, q = 92 + r() * 170; lay(BEGIN - 600 + r() * (L + 600), Math.cos(a) * q, Math.sin(a) * q * 0.75, 1 + r() * r() * 5); }
  // round the mine's way: thick on both sides, over and under it
  for (let i = 0; i < 620 * n; i++) { const a = r() * Math.PI * 2, q = 120 + r() * 520, u = r() * r(); lay(MINE.at + r() * mine.open[1], Math.cos(a) * q, Math.sin(a) * q * 0.7, 14 + u * 80); }
  for (let i = 0; i < 420 * n; i++) { const a = r() * Math.PI * 2, q = 92 + r() * 150; lay(MINE.at + r() * mine.open[1], Math.cos(a) * q, Math.sin(a) * q * 0.75, 1 + r() * r() * 5); }
  // Two shapes per stretch: full while it is near, a quarter of the triangles while it is far ahead, where nobody can tell
  const meshes: { at: number; m: THREE.InstancedMesh; far: boolean; x: number; z: number }[] = [], FAR = 1100, SEE = mobile ? 4200 : 5600;
  const make = (all: Record<string, THREE.Matrix4[]>, near: THREE.BufferGeometry[], far: THREE.BufferGeometry[]) => {
    for (const [k, list] of Object.entries(all)) near.forEach((g, j) => {
      const mine = list.filter((_, i) => i % near.length === j); if (!mine.length) return;
      for (const away of [false, true]) {
        const m = new THREE.InstancedMesh(away ? far[j] : g, mat, mine.length); mine.forEach((q, i) => m.setMatrixAt(i, q)); m.castShadow = !away; m.receiveShadow = true; m.computeBoundingSphere();
        frameAt((+k + 0.5) * PART, f); group.add(m); meshes.push({ at: +k * PART, m, far: away, x: f.x, z: f.z });
      }
    });
  };
  const big = [0, 1, 2], pebble = [3, 4], shape = (ids: number[], detail: number) => ids.map((i) => rockGeometry(i, detail));
  make(parts, shape(big, 6), shape(big, 4)); make(small, shape(pebble, 2), shape(pebble, 1));
  void main; return { group, update(d: number) {
    frameAt(d, f); const on = d < CLEAR + 1200 && (routeOf(d) !== 1 || d < MINE.at + mine.open[1] + 900), hx = -Math.sin(f.h), hz = -Math.cos(f.h);
    for (const q of meshes) {
      // how far off its stretch is, and how far ahead of you
      const D = Math.hypot(q.x - f.x, q.z - f.z), a = (q.x - f.x) * hx + (q.z - f.z) * hz; q.m.visible = on && D < SEE && a > -950 && q.far === (D > FAR + PART / 2); q.m.castShadow = !q.far && D < 550;
    }
  } };
}
