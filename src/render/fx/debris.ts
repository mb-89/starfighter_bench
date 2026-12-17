// debris.ts — tumbling, sun-lit solids: the hard part of anything that breaks.
//
// Sparks and fire say "energy"; shards say "that was a machine" (or a rock). They
// are real lit geometry, so they catch the sun and the flash of the blast that
// threw them, and they are always world-anchored: wreckage falls astern.
//
// The same pool, given another shape, throws the artillery's spent casing.
//
// A few hundred at most, so they are simulated on the CPU in one typed array and
// drawn as one instanced mesh. When the pool is full, the piece nearest the end
// of its life makes room.
import * as THREE from "three";
import type { RenderCtx } from "../layer.ts";

export interface Debris {
  /**
   * Rail space; the velocity is in the world's frame (the scroll is added on top).
   * `sx, sy, sz` are the piece's half-extents along its own axes.
   */
  spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, sx: number, sy: number, sz: number, color: THREE.Color, life: number): void;
  frame(dt: number, speed: number): void;
  flush(): void;
  dispose(): void;
}

export interface DebrisOptions {
  capacity: number;
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  /** How quickly a piece gives up its own motion and joins the scenery (1/s; 0 = it coasts forever). */
  drag: number;
}

// per piece: position 3, velocity 3, spin axis 3, angle, spin rate, age, life, scale 3
const STRIDE = 16;

export function createDebris(ctx: RenderCtx, o: DebrisOptions): Debris {
  const capacity = o.capacity;
  const geo = ctx.own(o.geometry);
  const mat = ctx.own(o.material);
  const mesh = new THREE.InstancedMesh(geo, mat, capacity);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
  mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.visible = false;
  ctx.scene.add(mesh);

  const data = new Float32Array(capacity * STRIDE);
  const colors = mesh.instanceColor.array as Float32Array;
  let live = 0;

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();

  const move = (from: number, to: number) => {
    data.copyWithin(to * STRIDE, from * STRIDE, from * STRIDE + STRIDE);
    colors.copyWithin(to * 3, from * 3, from * 3 + 3);
  };

  return {
    spawn(x, y, z, vx, vy, vz, sx, sy, sz, color, life) {
      let i = live;
      if (live >= capacity) {
        // full: the shard closest to its end gives up its place
        let best = -1;
        i = 0;
        for (let j = 0; j < live; j++) {
          const k = data[j * STRIDE + 11] / data[j * STRIDE + 12];
          if (k > best) { best = k; i = j; }
        }
      } else {
        live++;
      }
      const at = i * STRIDE;
      const rnd = ctx.random;
      data[at] = x; data[at + 1] = y; data[at + 2] = z;
      data[at + 3] = vx; data[at + 4] = vy; data[at + 5] = vz;
      // a random spin axis
      const c = rnd() * 2 - 1, phi = rnd() * Math.PI * 2, sn = Math.sqrt(1 - c * c);
      data[at + 6] = Math.cos(phi) * sn; data[at + 7] = Math.sin(phi) * sn; data[at + 8] = c;
      data[at + 9] = rnd() * Math.PI * 2;
      data[at + 10] = (3 + rnd() * 11) * (rnd() < 0.5 ? -1 : 1);
      data[at + 11] = 0;
      data[at + 12] = life;
      data[at + 13] = sx; data[at + 14] = sy; data[at + 15] = sz;
      colors[i * 3] = color.r; colors[i * 3 + 1] = color.g; colors[i * 3 + 2] = color.b;
      mesh.instanceColor!.needsUpdate = true;
    },

    frame(dt, speed) {
      const out = mesh.instanceMatrix.array as Float32Array;
      const keep = Math.exp(-o.drag * dt);
      let i = 0;
      while (i < live) {
        const at = i * STRIDE;
        const age = (data[at + 11] += dt);
        const life = data[at + 12];
        if (age >= life) {
          live--;
          if (i < live) move(live, i);
          mesh.instanceColor!.needsUpdate = true;
          continue;
        }
        data[at] += data[at + 3] * dt;
        data[at + 1] += data[at + 4] * dt;
        data[at + 2] += (data[at + 5] - speed) * dt;
        data[at + 3] *= keep; data[at + 4] *= keep; data[at + 5] *= keep;
        const angle = (data[at + 9] += data[at + 10] * dt);
        const k = age / life;
        const shrink = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1; // dwindles away instead of popping out
        const half = angle * 0.5, sh = Math.sin(half);
        q.set(data[at + 6] * sh, data[at + 7] * sh, data[at + 8] * sh, Math.cos(half));
        p.set(data[at], data[at + 1], -data[at + 2]);
        s.set(data[at + 13] * shrink, data[at + 14] * shrink, data[at + 15] * shrink);
        m.compose(p, q, s).toArray(out, i * 16);
        i++;
      }
      mesh.count = live;
      mesh.visible = live > 0;
      if (live > 0) mesh.instanceMatrix.needsUpdate = true;
    },

    flush() {
      live = 0;
      mesh.count = 0;
      mesh.visible = false;
    },

    dispose() {
      mesh.dispose();
    },
  };
}
