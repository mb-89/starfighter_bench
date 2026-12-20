// @ts-nocheck — plain JS on purpose: it runs as a worker built from its own
// source (generator.toString()), so it must not import or reference anything.
//
// gen.ts — makes a planet's surface and clouds from its spec, once, on the CPU:
// improved Perlin noise with a seeded permutation; warped continents with the
// sea level placed so `sea` is the share of the surface; ridged ranges inland;
// hills, drainage valleys and lakes on all land; climate from latitude, height,
// the coast and the rain shadow behind ranges; bedrock in patches (sand, ochre,
// grey, dark flows, salt flats) so no region is one flat colour. Out: colour (alpha: frozen sea), normals
// (alpha: height, so the coast is drawn exactly in the shader), clouds (two fields).
// The same code is in design/planets/lite.html (the workbench).

export function generator(self) {
  function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function makeNoise(seed) {
    const r = mulberry32(seed * 9973 + 17);
    const perm = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; [perm[i], perm[j]] = [perm[j], perm[i]]; }
    const P = new Uint8Array(512);
    for (let i = 0; i < 512; i++) P[i] = perm[i & 255];
    const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
    const grad = (h, x, y, z) => { h &= 15; const u = h < 8 ? x : y, v = h < 4 ? y : h === 12 || h === 14 ? x : z; return ((h & 1) ? -u : u) + ((h & 2) ? -v : v); };
    return function noise(x, y, z) {
      const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
      x -= X; y -= Y; z -= Z;
      const xi = X & 255, yi = Y & 255, zi = Z & 255;
      const u = fade(x), v = fade(y), w = fade(z);
      const A = P[xi] + yi, AA = P[A] + zi, AB = P[A + 1] + zi, B = P[xi + 1] + yi, BA = P[B] + zi, BB = P[B + 1] + zi;
      const l = (a, b, t) => a + t * (b - a);
      return l(l(l(grad(P[AA], x, y, z), grad(P[BA], x - 1, y, z), u), l(grad(P[AB], x, y - 1, z), grad(P[BB], x - 1, y - 1, z), u), v),
               l(l(grad(P[AA + 1], x, y, z - 1), grad(P[BA + 1], x - 1, y, z - 1), u), l(grad(P[AB + 1], x, y - 1, z - 1), grad(P[BB + 1], x - 1, y - 1, z - 1), u), v), w);
    };
  }
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const mix = (a, b, t) => a + (b - a) * t;
  const yieldNow = () => new Promise((r) => setTimeout(r, 0));

  async function surface({ spec, W, H, id }) {
    const t0 = performance.now();
    const N = makeNoise(spec.seed);
    const fbm = (x, y, z, oct) => { let a = 0.5, f = 1, s = 0; for (let i = 0; i < oct; i++) { s += a * N(x * f + i * 17.3, y * f, z * f); f *= 2.03; a *= 0.5; } return s; };
    const ridged = (x, y, z, oct) => { let a = 0.5, f = 1, s = 0, wgt = 1; for (let i = 0; i < oct; i++) { let v = 1 - Math.abs(N(x * f + 41.7 + i * 9.1, y * f, z * f)) * 1.4; v *= v * wgt; wgt = Math.min(1, v * 1.6); s += a * v; f *= 2.07; a *= 0.5; } return s; };
    const oct = Math.max(4, Math.round(Math.log2(W / 4)));      // octaves down to about a texel
    const n = W * H;
    const cont = new Float32Array(n), qx = new Float32Array(n), qy = new Float32Array(n), qz = new Float32Array(n);
    // pass 1: the continental field (warped fbm)
    for (let j = 0; j < H; j++) {
      const lat = ((j + 0.5) / H - 0.5) * Math.PI, cl = Math.cos(lat), sl = Math.sin(lat);
      for (let i = 0; i < W; i++) {
        const lon = ((i + 0.5) / W - 0.5) * 2 * Math.PI;
        const x = cl * Math.cos(lon), y = sl, z = cl * Math.sin(lon);
        const k = j * W + i;
        const X = x + 0.5 * N(x * 1.4 + 11, y * 1.4, z * 1.4), Y = y + 0.5 * N(x * 1.4, y * 1.4 + 23, z * 1.4), Z = z + 0.5 * N(x * 1.4, y * 1.4, z * 1.4 + 37);
        qx[k] = X; qy[k] = Y; qz[k] = Z;
        cont[k] = fbm(X * 1.1, Y * 1.1, Z * 1.1, oct - 1);
      }
      if ((j & 15) === 15) { self.postMessage({ type: "progress", id, f: 0.4 * j / H }); await yieldNow(); }
    }
    // the sea level: the spec's share of the surface (area-weighted)
    const bins = new Float64Array(2048); let tot = 0;
    for (let j = 0; j < H; j++) { const wgt = Math.cos(((j + 0.5) / H - 0.5) * Math.PI); for (let i = 0; i < W; i++) { const b = Math.min(2047, Math.max(0, ((cont[j * W + i] + 1) * 1024) | 0)); bins[b] += wgt; tot += wgt; } }
    let acc = 0, seaT = 0;
    for (let b = 0; b < 2048; b++) { acc += bins[b]; if (acc >= spec.sea * tot) { seaT = b / 1024 - 1; break; } }
    // pass 2: height = continents + ranges (ridged noise, strongest inland)
    const h = new Float32Array(n), vly = new Float32Array(n), riv = new Float32Array(n);
    for (let k = 0; k < n; k++) {
      const c = cont[k] - seaT;
      let v = c;
      const X = qx[k], Y = qy[k], Z = qz[k];
      if (c > -0.02 && spec.mountains > 0) {
        const inland = smooth(-0.02, 0.18, c);
        const belt = smooth(0.0, 0.5, N(X * 2.2 + 5, Y * 2.2, Z * 2.2) + 0.25);
        v += spec.mountains * inland * (0.15 + 0.85 * belt) * 0.32 * ridged(X * 3.3, Y * 3.3, Z * 3.3, oct - 1);
      }
      if (c > 0) {
        const inl = smooth(0, 0.06, c);
        // hills: rough country in some regions, plains in others
        const rough = smooth(-0.15, 0.35, N(X * 1.7 + 3, Y * 1.7, Z * 1.7));
        v += inl * (0.008 + 0.05 * rough) * ridged(X * 11 + 7, Y * 11, Z * 11, Math.max(3, oct - 4));
        // drainage: valleys along the zero lines of a warped field, a river in each
        const r = Math.abs(fbm(X * 4.5 + 9, Y * 4.5, Z * 4.5, 5));
        const val = smooth(0.06, 0.0, r) * inl;
        v -= val * 0.035;
        vly[k] = val;
        // a zero line closes on itself; real rivers do not, so keep only stretches of it
        riv[k] = smooth(0.012, 0.004, r) * inl * smooth(0.05, 0.25, N(X * 3.3 + 50, Y * 3.3, Z * 3.3));
        // lakes in low basins
        if (v > 0 && v < 0.07 && N(X * 7 + 21, Y * 7, Z * 7) > 0.36) v = -0.002;
      }
      h[k] = v;
      if ((k % (W * 16)) === 0) { self.postMessage({ type: "progress", id, f: 0.4 + 0.4 * k / n }); await yieldNow(); }
    }
    // pass 3: normals from the height field, and the colours (climate from latitude and height)
    const alb = new Uint8Array(n * 4), nor = new Uint8Array(n * 4);
    const dLon = 2 * Math.PI / W, dLat = Math.PI / H, BUMP = 0.022;
    const col = [0, 0, 0];
    const set = (r, g, b) => { col[0] = r; col[1] = g; col[2] = b; };
    const blend = (r, g, b, t) => { col[0] = mix(col[0], r, t); col[1] = mix(col[1], g, t); col[2] = mix(col[2], b, t); };
    for (let j = 0; j < H; j++) {
      const lat = ((j + 0.5) / H - 0.5) * Math.PI, cl = Math.cos(lat), sl = Math.sin(lat);
      const jn = Math.min(H - 1, j + 1), js = Math.max(0, j - 1);
      for (let i = 0; i < W; i++) {
        const k = j * W + i;
        const lon = ((i + 0.5) / W - 0.5) * 2 * Math.PI, co = Math.cos(lon), so = Math.sin(lon);
        const x = cl * co, y = sl, z = cl * so;
        const hv = h[k], land = hv > 0, hl = Math.max(hv, 0);
        // gradient on the sphere (per radian), land only: the sea is flat
        let nx = x, ny = y, nz = z, slope = 0;
        if (land) {
          const he = Math.max(h[j * W + ((i + 1) % W)], 0), hw = Math.max(h[j * W + ((i - 1 + W) % W)], 0);
          const hn = Math.max(h[jn * W + i], 0), hs = Math.max(h[js * W + i], 0);
          const gE = (he - hw) / (2 * dLon * Math.max(cl, 0.05)), gN = (hn - hs) / ((jn - js) * dLat);
          // east = (-sin lon, 0, cos lon), north = (-sin lat cos lon, cos lat, -sin lat sin lon)
          const gx = -so * gE - sl * co * gN, gy = cl * gN, gz = co * gE - sl * so * gN;
          nx = x - BUMP * gx; ny = y - BUMP * gy; nz = z - BUMP * gz;
          const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
          slope = BUMP * Math.hypot(gx, gy, gz);
        }
        nor[k * 4] = (nx * 0.5 + 0.5) * 255; nor[k * 4 + 1] = (ny * 0.5 + 0.5) * 255; nor[k * 4 + 2] = (nz * 0.5 + 0.5) * 255;
        nor[k * 4 + 3] = Math.max(0, Math.min(255, (0.5 + hv * 1.5) * 255));      // height: the coast is where this crosses 1/2
        // climate
        const T = 1 - 1.1 * Math.pow(Math.abs(sl), 1.25) - 1.7 * hl + 0.12 * N(x * 3 + 7, y * 3, z * 3);
        let M = 0.5 + 0.9 * fbm(x * 2.2 + 5, y * 2.2, z * 2.2, 6) - 0.35 * Math.exp(-Math.pow((Math.abs(lat) - 0.45) / 0.16, 2));
        let ice = 0;
        if (!land && T < -0.02) { set(0.86, 0.90, 0.94); ice = 255; }      // frozen sea
        else {      // land colour on the sea too, so the filtered colour at the coast is the land's
          // wetter by the coast and in valleys; dry behind a range (upwind: east in the trades, west in the westerlies)
          M += 0.25 * smooth(0.1, 0.0, cont[k] - seaT) + 0.15 * vly[k];
          const up = Math.abs(lat) < 0.52 ? 1 : -1;
          let ridge = 0;
          for (const deg of [1.2, 2.6, 4.5]) {
            const di = Math.round(deg / 360 * W / Math.max(cl, 0.2));
            ridge = Math.max(ridge, h[j * W + (((i + up * di) % W) + W) % W]);
          }
          M -= 2.2 * Math.max(0, ridge - hl - 0.03);
          const Mv = M + 0.1 * N(x * 40 + 3, y * 40, z * 40);            // ragged edges between covers
          const X = qx[k], Y = qy[k], Z = qz[k];
          // bedrock and soil: a few kinds, in patches with crisp edges
          const G1 = fbm(X * 3.1 + 60, Y * 3.1, Z * 3.1, 4), G2 = N(X * 9 + 80, Y * 9, Z * 9);
          set(0.80, 0.68, 0.46);                                   // pale sand
          blend(0.66, 0.42, 0.27, smooth(0.02, 0.08, G1));         // red ochre
          blend(0.53, 0.48, 0.41, smooth(-0.05, -0.11, G1));       // grey-brown
          blend(0.30, 0.28, 0.27, smooth(0.30, 0.36, G2) * 0.85);  // dark flows
          blend(0.93, 0.91, 0.85, smooth(0.30, 0.36, -G2) * smooth(0.32, 0.12, Mv) * smooth(0.06, 0.0, hl) * 0.9);   // salt flats
          blend(0.37, 0.49, 0.22, smooth(0.38, 0.46, Mv));         // grass
          blend(0.13, 0.28, 0.12, smooth(0.6, 0.67, Mv));          // forest
          blend(0.16, 0.30, 0.13, riv[k] * smooth(-0.3, 0.2, M) * smooth(-0.1, 0.2, T));   // green along the rivers, even in deserts
          blend(0.47, 0.46, 0.38, smooth(0.32, 0.12, T));          // tundra
          blend(0.84, 0.76, 0.58, smooth(0.012, 0.0, hl) * smooth(0.2, 0.4, T) * 0.8);   // beaches
          // rock: high or steep, in layers
          const strata = 0.86 + 0.24 * (0.5 + 0.5 * Math.sin(hv * 700 + 5 * N(X * 20, Y * 20, Z * 20)));
          const rk = Math.max(smooth(0.2, 0.34, hl), smooth(0.3, 0.6, slope));
          blend(0.43 * strata, 0.38 * strata, 0.33 * strata, rk);
          blend(0.93, 0.95, 0.97, smooth(0.04, -0.06, T));         // snow
          const tex = 1 + 0.16 * N(x * 35, y * 35, z * 35) + 0.1 * N(x * 110, y * 110, z * 110);
          col[0] *= tex; col[1] *= tex; col[2] *= tex;
        }
        alb[k * 4] = Math.min(255, col[0] * 255); alb[k * 4 + 1] = Math.min(255, col[1] * 255); alb[k * 4 + 2] = Math.min(255, col[2] * 255); alb[k * 4 + 3] = ice;
      }
      if ((j & 15) === 15) { self.postMessage({ type: "progress", id, f: 0.8 + 0.2 * j / H }); await yieldNow(); }
    }
    self.postMessage({ type: "surface", id, W, H, alb, nor, ms: performance.now() - t0 }, [alb.buffer, nor.buffer]);
  }

  // clouds: two independent fields (the shader crossfades them as the wind carries each)
  async function clouds({ spec, W, H, id }) {
    const t0 = performance.now();
    const N = makeNoise(spec.seed + 500);
    const fbm = (x, y, z, oct) => { let a = 0.5, f = 1, s = 0; for (let i = 0; i < oct; i++) { s += a * N(x * f + i * 17.3, y * f, z * f); f *= 2.03; a *= 0.5; } return s; };
    const out = new Uint8Array(W * H * 4);
    const oct = Math.max(4, Math.round(Math.log2(W / 6)));
    for (let j = 0; j < H; j++) {
      const lat = ((j + 0.5) / H - 0.5) * Math.PI, cl = Math.cos(lat), sl = Math.sin(lat);
      for (let i = 0; i < W; i++) {
        const lon = ((i + 0.5) / W - 0.5) * 2 * Math.PI;
        const x = cl * Math.cos(lon), y = sl, z = cl * Math.sin(lon);
        for (let f = 0; f < 2; f++) {
          const o = f * 31.7;
          const wx = N(x * 1.8 + o, y * 1.8, z * 1.8), wy = N(x * 1.8, y * 1.8 + o + 5, z * 1.8), wz = N(x * 1.8, y * 1.8, z * 1.8 + o + 9);
          // stretched along the latitudes: the winds blow east-west
          const X = (x + wx * 0.35) * 3.4, Y = (y + wy * 0.35) * 6.8, Z = (z + wz * 0.35) * 3.4;
          const v = fbm(X + o, Y, Z, oct);
          out[(j * W + i) * 4 + f] = Math.max(0, Math.min(255, (v * 0.9 + 0.5) * 255));
        }
        out[(j * W + i) * 4 + 3] = 255;
      }
      if ((j & 15) === 15) { self.postMessage({ type: "progress", id, f: j / H }); await yieldNow(); }
    }
    self.postMessage({ type: "clouds", id, W, H, data: out, ms: performance.now() - t0 }, [out.buffer]);
  }

  self.onmessage = (e) => (e.data.kind === "clouds" ? clouds(e.data) : surface(e.data));
}
