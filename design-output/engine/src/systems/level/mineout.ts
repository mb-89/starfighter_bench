// mineout.ts — the end of the mine's way: out of the rock, and what is there. The asteroid goes behind you, and its pieces overtake you.
// Nobody was in the carrier this time: it is whole, its drives are lit, and it is well ahead of you on its way down to the planet. You go
// after it; it is quicker, and gets smaller. (Where the next level meets it again.)
import * as THREE from "three";
import type { Kit, Now } from "./ways.ts";
import { mapped, rail } from "../../render/bend.ts";
import { clamp, rng } from "../../core/math.ts";
import { MINE } from "../../sim/mission/spurs.ts";
import { PLACE } from "../../sim/mission/mine.ts";
import { PLANET, frameAt } from "../../sim/mission/rail.ts";
import { SP, type Lines, type RGB, type Sprites } from "../fx/batch.ts";
import { rockGeometry } from "./rocks.ts";

const A = MINE.at, FIRE: RGB = [1, 0.5, 0.16], DRIVE: RGB = [0.55, 0.75, 1], WHITE: RGB = [0.9, 0.95, 1];
/** The carrier: how far off it seems, and how much smaller than it is it therefore stands there (the camera does not see farther). */
const FAR = 10500, NEAR = 5000, AWAY = 420; // (AWAY: m/s it gains on you)
export function createOut(kit: Kit, root: THREE.Object3D) {
  const end = frameAt(A + PLACE.end), dir = new THREE.Vector3(PLANET.x - end.x, PLANET.y, PLANET.z - end.z).normalize(), side = new THREE.Vector3(-dir.z, 0, dir.x).normalize(), from = new THREE.Vector3(end.x, 0, end.z), first = new THREE.Vector3().addScaledVector(dir, FAR).addScaledVector(side, -2500).add(new THREE.Vector3(0, 900, 0)), at = new THREE.Vector3(), real = new THREE.Vector3();
  // (its shape lies somewhere in the level's world: its own middle, and which end has the drives, are asked for)
  const hull = kit.geo(kit.fleet.carrier, "hull"), drives = kit.geo(kit.fleet.carrier, "drives"); hull.computeBoundingBox(); drives.computeBoundingBox(); const b = hull.boundingBox!, mid = b.getCenter(new THREE.Vector3()), len = b.getSize(new THREE.Vector3()), dm = drives.boundingBox!.getCenter(new THREE.Vector3()).sub(mid), alongX = len.x > len.z, L = alongX ? len.x : len.z, fore = alongX ? new THREE.Vector3(-Math.sign(dm.x), 0, 0) : new THREE.Vector3(0, 0, -Math.sign(dm.z));
  const ship = new THREE.Group(); for (const [g, m] of [[hull, kit.mats.hull], [drives, kit.mats.drives]] as const) { const o = new THREE.Mesh(g, m); o.position.copy(mid).multiplyScalar(-1); o.frustumCulled = false; ship.add(o); } ship.visible = false; root.add(ship);
  // it goes down across your way a little, its nose lower than you are: you see its back and its side
  const go = dir.clone().addScaledVector(side, 0.55).add(new THREE.Vector3(0, -0.16, 0)).normalize(), turn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(go, new THREE.Vector3(0, 1, 0).addScaledVector(go, -go.y).normalize(), new THREE.Vector3().crossVectors(go, new THREE.Vector3(0, 1, 0).addScaledVector(go, -go.y).normalize()))).multiply(new THREE.Quaternion().setFromUnitVectors(fore, new THREE.Vector3(1, 0, 0))), yaw = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), W = new THREE.Vector3(), o = [0, 0, 0];
  const N = 70, rocks = new THREE.InstancedMesh(rockGeometry(3, 2), kit.rock, N), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), X = new THREE.Vector3(); rocks.frustumCulled = false; rocks.visible = false; root.add(rocks); const r = rng(88), bits = Array.from({ length: N }, () => ({ a: r() * 6.283, r: 14 + r() * 120, v: 190 + r() * 330, R: 1.2 + r() * r() * 11, w: (r() - 0.5) * 5, t: r() * 1.3 }));
  return {
    update({ m, a, d, sec }: Now, lines: Lines, sprites: Sprites) {
      const s = d - A, on = s > PLACE.exit - 1000; ship.visible = on; rocks.visible = false; if (!on) return; const T = m.t - 1 + a;
      const gone = m.sp?.out ? (T - m.sp.out) / 120 : 0; real.copy(first).addScaledVector(go, AWAY * gone); const k = NEAR / real.length(); at.copy(from).addScaledVector(real, k); ship.scale.setScalar(k);
      const p = rail.world(at.x, at.y, at.z, o); ship.position.set(p[0], p[1], p[2]); yaw.setFromAxisAngle(UP, -rail.f.h); ship.quaternion.copy(yaw).multiply(turn); lines.bend = sprites.bend = null;
      if (s > PLACE.exit - 60) { // its drives, burning steadily: a glow, and a short straight tail behind it
        const st = (l: number) => { W.copy(at).addScaledVector(go, -L * k * l); const q = rail.world(W.x, W.y, W.z, o); return [q[0], q[1], q[2]] as [number, number, number]; }, f = 0.96 + 0.04 * Math.sin(sec * 19), e = st(0.56), u = st(1.04), z = k / 0.45; sprites.add(SP.glow, ...e, 120 * z * f, 0, 0, 0, DRIVE, 0.8); sprites.add(SP.glow, ...e, 46 * z, 0, 0, 0, WHITE, 1.1);
        lines.add(...e, ...u, 26 * z, 5 * z, DRIVE, 0.55 * f, 0, 0.3); lines.add(...e, ...st(0.8), 9 * z, 3 * z, WHITE, 0.8 * f, 0, 0.6);
      }
      lines.bend = sprites.bend = mapped;
      const out = m.sp?.out; if (out && T - out < 620) { rocks.visible = true; const t = (T - out) / 120; let n = 0; for (const q of bits) { const u = t - q.t * 0.5; if (u < 0) continue; const z = 90 - (q.v - 110) * u; if (z < -2600) continue; const R = q.r * (1 + u * 0.35), c = mapped(Math.cos(q.a) * R, Math.sin(q.a) * R, z); X.set(Math.cos(q.a * 3), Math.sin(q.a * 5), 0.4).normalize(); M.compose(P.set(c[0], c[1], c[2]), Q.setFromAxisAngle(X, q.w * u + q.a), S.setScalar(q.R)); rocks.setMatrixAt(n++, M); if (q.R > 4 && z < 10) lines.add(Math.cos(q.a) * R, Math.sin(q.a) * R, z, Math.cos(q.a) * R * 0.99, Math.sin(q.a) * R * 0.99, z + 26, q.R * 0.5, 0.1, FIRE, 0.45 * clamp(1.6 - u * 0.5), 0, 0.2); } rocks.count = n; rocks.instanceMatrix.needsUpdate = true; }
    },
  };
}
