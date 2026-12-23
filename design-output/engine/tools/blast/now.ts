// now.ts — explosions as the game draws them today: `boom` and the breaking plates of src/systems/fx/index.ts, taken over as
// they are, to compare with.
import * as THREE from "three";
import { Lines, Sprites, SP, type RGB } from "../../src/systems/fx/batch.ts";
import { clamp, rng } from "../../src/core/math.ts";
const AMBER: RGB = [1, 0.62, 0.18], FIRE: RGB = [1, 0.5, 0.16], WHITE: RGB = [1, 0.95, 0.85];
export function createNow() {
  const group = new THREE.Group(), lines = new Lines(9000), sprites = new Sprites(4000); group.add(lines.mesh, sprites.mesh);
  const shard = new THREE.BufferGeometry(); { const v = [[-1, 0, -0.5], [0.9, 0.1, -0.7], [0.6, 0.05, 0.8], [-0.7, -0.1, 0.5], [0, 0.28, 0]], f = [[0, 4, 1], [1, 4, 2], [2, 4, 3], [3, 4, 0], [0, 1, 2], [0, 2, 3]]; shard.setAttribute("position", new THREE.Float32BufferAttribute(f.flatMap((t) => t.flatMap((i) => v[i])), 3)); shard.computeVertexNormals(); }
  const debris = new THREE.InstancedMesh(shard, new THREE.MeshStandardMaterial({ color: 0x6b625a, metalness: 0.55, roughness: 0.55, flatShading: true, side: THREE.DoubleSide }), 420); debris.frustumCulled = false; group.add(debris);
  const dm = new THREE.Matrix4(), dq = new THREE.Quaternion(), dv = new THREE.Vector3(), ds = new THREE.Vector3(), ax = new THREE.Vector3(); let nd = 0;
  function boom(id: number, x: number, y: number, z: number, size: number, big: number, t: number) {
    const r = rng(id * 7 + 3), s = size * (big ? 2.3 : 1), life = big ? 2.6 : 1.15; if (t < 0) return;
    if (t < 0.16) sprites.add(SP.flash, x, y, z, 15 * s, t / 0.16, r(), 0, [2.4, 1.9, 1.3]);
    if (t < 0.12) sprites.add(SP.glow, x, y, z, 11 * s, 0, 0, 0, [3, 2.2, 1.4], 1 - t / 0.12);
    if (t < 0.55) { const k = t / 0.55; sprites.add(SP.ring, x, y, z, (3 + 21 * (1 - (1 - k) ** 2.6)) * s, k, r(), r() * 6, [1.6, 0.85, 0.42], 1.5); }
    const n = big ? 17 : 8;
    for (let i = 0; i < n; i++) { const a = r() * 6.283, b = Math.acos(r() * 2 - 1), v = (3.4 + r() * 7) * s, t0 = i < 3 ? 0 : r() * (big ? 0.55 : 0.1), u = (t - t0) / (life * (0.55 + r() * 0.45)), S0 = (1.7 + r() * 2.1) * s, sd = r(), q = r() * 6.28; if (u <= 0 || u >= 1) continue; const drag = (1 - Math.exp(-(t - t0) * 3.2)) / 1.7, dx = Math.sin(b) * Math.cos(a), dy = Math.sin(b) * Math.sin(a), dz = Math.cos(b); sprites.add(SP.fire, x + dx * v * drag, y + dy * v * drag, z + dz * v * drag, S0 * (0.55 + 0.95 * Math.sqrt(u)), u, sd, q + u * 0.7, WHITE, 1, 1); }
    const ns = big ? 34 : 15;
    for (let i = 0; i < ns; i++) { const a = r() * 6.283, b = Math.acos(r() * 2 - 1), v = (22 + r() * 60) * s, L = 0.35 + r() * (big ? 1 : 0.55); if (t > L) continue; const D = (q: number) => (1 - Math.exp(-q * 2.2)) / 2.2 * v, d1 = D(t), d0 = D(Math.max(0, t - 0.045)), dx = Math.sin(b) * Math.cos(a), dy = Math.sin(b) * Math.sin(a), dz = Math.cos(b), g = 2.6 * (1 - t / L); lines.add(x + dx * d0, y + dy * d0, z + dz * d0, x + dx * d1, y + dy * d1, z + dz * d1, 0.03 * s, 0.11 * s, AMBER, g * 0.2, g, 0.6); }
    const np = big ? 26 : 8, lp = big ? 3.8 : 2;
    for (let i = 0; i < np && nd < 420; i++) { const a = r() * 6.283, b = Math.acos(r() * 2 - 1), v = (7 + r() * 26) * s, sz = (0.18 + r() * r() * 1.1) * s, w1 = r() * 9 - 4.5, k = clamp((lp - t) / 0.5); if (k <= 0) continue; const D = (1 - Math.exp(-t * 0.7)) / 0.7 * v; ax.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize(); dv.set(x + Math.sin(b) * Math.cos(a) * D, y + Math.sin(b) * Math.sin(a) * D, z + Math.cos(b) * D); dm.compose(dv, dq.setFromAxisAngle(ax, r() * 6 + w1 * t), ds.setScalar(sz * k)); debris.setMatrixAt(nd++, dm); if (t < 0.9 && i % 3 === 0) sprites.add(SP.glow, dv.x, dv.y, dv.z, sz * 2.4, 0, 0, 0, FIRE, 1.1 * (1 - t / 0.9)); }
  }
  return { group,
    /** R: the size of the new one beside it. The game's fighter (1) and frigate (2.6, large) map to 6 and 42 m. */
    draw(list: { id: number; x: number; y: number; z: number; R: number; t: number }[], cam: THREE.PerspectiveCamera, pix: number) {
      nd = 0; lines.begin(pix); sprites.begin(true); const f = cam.getWorldDirection(new THREE.Vector3());
      const far = [...list].sort((a, b) => (b.x - a.x) * f.x + (b.y - a.y) * f.y + (b.z - a.z) * f.z); for (const q of far) { const big = q.R > 14 ? 1 : 0; boom(q.id, q.x, q.y, q.z, big ? q.R / 16 : q.R / 6, big, q.t); }
      lines.end(); sprites.end(); debris.count = nd; debris.instanceMatrix.needsUpdate = true; debris.visible = nd > 0; group.visible = true;
    } };
}
