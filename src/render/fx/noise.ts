// noise.ts — one small tiling noise texture, built in code.
//
// A perfectly round, perfectly smooth sprite reads as a sprite. Fire, smoke, the
// lance's sheath and a rocket's exhaust all break their shapes up with this
// texture instead of computing noise per pixel: one lookup is the cheapest way to
// make a puff look like it is made of something.
//
// Three independent channels, all wrapping seamlessly:
//   R  soft billows      (fire and smoke bodies)
//   G  finer billows     (second octave, drifts the other way)
//   B  stringy ridges    (plasma streaks along the lance, flame licks)
// Built from an integer hash, not from the renderer's random stream: the texture
// is identical on every boot and never shifts anyone else's dice.
import * as THREE from "three";

const SIZE = 64;

function hash(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 0x165667b1) ^ Math.imul(y, 0x27d4eb2f) ^ Math.imul(seed, 0x4c957f2d);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** Value noise on a lattice of `cells` × `cells` that wraps at the texture edge. */
function lattice(u: number, v: number, cells: number, seed: number): number {
  const x = u * cells, y = v * cells;
  const xi = Math.floor(x), yi = Math.floor(y);
  const fx = x - xi, fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const x0 = xi % cells, x1 = (xi + 1) % cells, y0 = yi % cells, y1 = (yi + 1) % cells;
  const a = hash(x0, y0, seed), b = hash(x1, y0, seed), c = hash(x0, y1, seed), d = hash(x1, y1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function billow(u: number, v: number, cells: number, seed: number): number {
  return lattice(u, v, cells, seed) * 0.55 + lattice(u, v, cells * 2, seed + 1) * 0.3 + lattice(u, v, cells * 4, seed + 2) * 0.15;
}

export function noiseTexture(): THREE.DataTexture {
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let j = 0; j < SIZE; j++) {
    for (let i = 0; i < SIZE; i++) {
      const u = i / SIZE, v = j / SIZE;
      const o = (j * SIZE + i) * 4;
      const ridge = 1 - Math.abs(lattice(u, v, 8, 31) * 0.6 + lattice(u, v, 16, 32) * 0.4 - 0.5) * 2;
      data[o] = Math.round(billow(u, v, 4, 11) * 255);
      data[o + 1] = Math.round(billow(u, v, 6, 21) * 255);
      data[o + 2] = Math.round(ridge * ridge * 255);
      data[o + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}
