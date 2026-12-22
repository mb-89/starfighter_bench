// bake.ts — what the clouds and the ground are made of, worked out once, a slice per frame while the title is up.
//
//   volume   a block of 6 × 2.4 × 6 km that repeats: cumulus as heaps of balls (that is what makes them look like
//            cauliflower, not smoke). Per cell: the distance to the nearest cloud (so a ray can leap over clear air), how
//            much sun gets there, how much sky. The light is worked out here, so a ray never has to look for the sun.
//   detail   64³ of small puffs that repeats: eats at the balls' edges, down to a few metres
//   land     16 × 16 km that repeats: heights and slopes. Your way runs over a sound: water under you, land on both sides,
//            whatever the moment.
//   wisp     fibres of cirrus, streaks, waves
import * as THREE from "three";
import { rng } from "../../core/math.ts";
import { BASE, TOP } from "./haze.ts";

export const TILE = 6000, REACH = 300; // the block's width (m); how far its distances reach (m)
export const LAND = 16384;
/** Nothing stands closer to your way than this (m), except what you are meant to fly through (index.ts). */
export const CLEAR = 150;

/** sun: towards it, in the air's frame. A generator: run it in slices. */
export function* volume(sun: THREE.Vector3, small: boolean): Generator<void, THREE.Data3DTexture> {
  const nx = small ? 112 : 160, ny = small ? 44 : 64, nz = nx, c = TILE / nx, cy = (TOP - BASE) / ny, R = rng(41), half = TILE / 2;
  const balls: number[][] = [], feet: number[][] = [];
  const wrap = (x: number) => x - TILE * Math.floor(x / TILE + 0.5);
  const add = (x: number, y: number, z: number, r: number) => { x = wrap(x); if (Math.abs(x) - r < CLEAR || y + r > TOP - BASE - 30) return; balls.push([x, y, z, r]); };
  for (let i = 0, tries = 0; i < 28 && tries < 1500; tries++) {
    // the first ones stand along your way, left and right in turn: towers to fly between; then broad heaps, then small ones
    const by = i < 8, w = by ? 290 + R() * 260 : i < 17 ? 380 + R() * 430 : 110 + R() * 170, x = by ? (i % 2 ? 1 : -1) * (CLEAR + w * 0.98 + R() * R() * 420) : (R() - 0.5) * TILE, z = by ? ((i + 0.2 + R() * 0.6) / 8) * TILE : R() * TILE;
    if (!by && (Math.abs(x) < CLEAR + w * 0.8 || feet.some((f) => Math.hypot(wrap(f[0] - x), wrap(f[1] - z)) < (f[2] + w) * 0.8 + 60))) continue;
    i++; feet.push([x, z, w]);
    const tall = Math.min(TOP - BASE - 100, w * (by ? 1.3 + R() * 2.8 : 0.7 + R() * R() * 1.7)), lean = (R() - 0.5) * 0.3, lean2 = (R() - 0.5) * 0.3, n = Math.round(10 + tall / 130 + w / 60);
    for (let j = 0; j < n; j++) {
      // many at the foot, few in the crown, which stands to one side
      const u = Math.pow((j + R() * 0.7) / n, 1.5), out = w * (1 - 0.66 * Math.pow(u, 0.9)) * 0.8 * Math.sqrt(R()), a = R() * 6.283, r = Math.min(w * (0.44 - 0.16 * u) * (0.7 + R() * 0.6), 330);
      const X = x + Math.cos(a) * out + lean * u * tall, Y = u * (tall - r) + r * 0.35, Z = z + Math.sin(a) * out + lean2 * u * tall; add(X, Y, Z, r);
      // smaller ones break out of it, mostly upward
      for (let q = 0; q < 12; q++) { const b = R() * 6.283, h = -0.1 + R() * 1.05, f = Math.sqrt(Math.max(0, 1 - Math.min(h, 1) ** 2)), s = r * (0.24 + R() * 0.26), k = r * 0.88; add(X + Math.cos(b) * f * k, Y + Math.min(h, 1) * k, Z + Math.sin(b) * f * k, s); }
    }
  }
  yield;
  const N = nx * ny * nz, D = new Float32Array(N).fill(REACH);
  for (let b = 0; b < balls.length; b++) {
    const [x, y, z, r] = balls[b], m = r + (r > 120 ? REACH : 170), i0 = Math.floor((x + half - m) / c), i1 = Math.ceil((x + half + m) / c), j0 = Math.max(0, Math.floor((y - m) / cy)), j1 = Math.min(ny - 1, Math.ceil((y + m) / cy)), k0 = Math.floor((z - m) / c), k1 = Math.ceil((z + m) / c);
    for (let k = k0; k <= k1; k++) { const dz = (k + 0.5) * c - z, K = (((k % nz) + nz) % nz) * nx * ny; for (let j = j0; j <= j1; j++) { const dy = (j + 0.5) * cy - y, e = dz * dz + dy * dy, J = K + j * nx; if (e > m * m) continue; for (let i = i0; i <= i1; i++) { const dx = (i + 0.5) * c - half - x, q = Math.sqrt(e + dx * dx) - r, at = J + (((i % nx) + nx) % nx); if (q < D[at]) D[at] = q; } } }
    if (b % 90 === 89) yield;
  }
  // flat feet: where the rising air begins to condense
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const at = (k * ny + j) * nx + i, f = 45 - (j + 0.5) * cy; if (f > D[at]) D[at] = f; }
  yield;
  // sunlight, sheet by sheet from the top: what is over a cell on the way to the sun, blurred a little as it sinks in
  const full = (d: number) => (d > 30 ? 0 : d < -50 ? 1 : (30 - d) / 80), L = new Float32Array(N), sx = ((sun.x / sun.y) * cy) / c, sz = ((sun.z / sun.y) * cy) / c, len = cy / sun.y;
  for (let j = ny - 1; j >= 0; j--) {
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      const at = (k * ny + j) * nx + i; if (j === ny - 1) { L[at] = 0; continue; }
      const u = i + sx, w = k + sz, a = Math.floor(u), b = Math.floor(w), fu = u - a, fw = w - b, A = ((a % nx) + nx) % nx, A1 = (A + 1) % nx, B = ((b % nz) + nz) % nz, B1 = (B + 1) % nz, q = (j + 1) * nx, s = ny * nx;
      const p0 = B * s + q, p1 = B1 * s + q, over = (L[p0 + A] * (1 - fu) + L[p0 + A1] * fu) * (1 - fw) + (L[p1 + A] * (1 - fu) + L[p1 + A1] * fu) * fw, th = (full(D[p0 + A]) * (1 - fu) + full(D[p0 + A1]) * fu) * (1 - fw) + (full(D[p1 + A]) * (1 - fu) + full(D[p1 + A1]) * fu) * fw;
      L[at] = over * 0.985 + th * len * 0.0085;
    }
    if (j % 4 === 0) yield;
  }
  // open sky: how much cloud is round a cell (a blur in three passes)
  let A = new Float32Array(N), B = new Float32Array(N); for (let i = 0; i < N; i++) A[i] = full(D[i]);
  const blur = function* (n: number, step: number, lines: number, from: (q: number) => number, round: boolean, r: number) {
    for (let q = 0; q < lines; q++) {
      const o = from(q); let s = 0; const g = (i: number) => A[o + (round ? ((i % n) + n) % n : i < 0 ? 0 : i >= n ? n - 1 : i) * step];
      for (let i = -r; i <= r; i++) s += g(i); for (let i = 0; i < n; i++) { B[o + i * step] = s / (2 * r + 1); s += g(i + r + 1) - g(i - r); }
      if (q % 1500 === 1499) yield;
    }
    const t = A; A = B; B = t;
  };
  const soft = function* (r: number) { yield* blur(nx, 1, nz * ny, (q) => q * nx, true, r); yield* blur(nz, nx * ny, nx * ny, (q) => q, true, r); yield* blur(ny, nx, nz * nx, (q) => Math.floor(q / nx) * nx * ny + (q % nx), false, r); };
  yield* soft(Math.round(150 / c));
  // the sunlight a little softer too: its steps from cell to cell would show as terraces on the clouds
  const open = A; A = L; B = new Float32Array(N); for (let i = 0; i < N; i++) A[i] = Math.exp(-A[i]); yield* soft(1);
  const out = new Uint8Array(N * 4), byte = (x: number) => (x < 0 ? 0 : x > 1 ? 255 : Math.round(x * 255));
  for (let i = 0; i < N; i++) { out[i * 4] = byte(0.5 - D[i] / (2 * REACH)); out[i * 4 + 1] = byte(A[i]); out[i * 4 + 2] = byte(1 - open[i]); out[i * 4 + 3] = 255; }
  return tex3(out, nx, ny, nz);
}
function tex3(d: Uint8Array, x: number, y: number, z: number) {
  const t = new THREE.Data3DTexture(d as unknown as BufferSource, x, y, z); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapR = THREE.RepeatWrapping; t.wrapT = y === x ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  // (one level at a time: half the price of blending two, and nobody sees the step in a cloud)
  t.minFilter = THREE.LinearMipmapNearestFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

/** Small puffs: r large ones in three sizes, g the same finer, b soft noise. */
export function* detail(): Generator<void, THREE.Data3DTexture> {
  const n = 64, out = new Uint8Array(n ** 3 * 4), acc = [new Float32Array(n ** 3), new Float32Array(n ** 3)];
  const cells = function* (m: number, seed: number, to: Float32Array, amp: number) {
    const R = rng(seed), P = new Float32Array(m ** 3 * 3); for (let i = 0; i < P.length; i++) P[i] = R();
    const s = n / m;
    for (let z = 0; z < n; z++) {
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const px = (x + 0.5) / s, py = (y + 0.5) / s, pz = (z + 0.5) / s, ix = Math.floor(px), iy = Math.floor(py), iz = Math.floor(pz); let d = 9;
        for (let c = -1; c <= 1; c++) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const X = ix + a, Y = iy + b, Z = iz + c, q = (((Z + m) % m) * m * m + ((Y + m) % m) * m + ((X + m) % m)) * 3, u = X + P[q] - px, v = Y + P[q + 1] - py, w = Z + P[q + 2] - pz, e = u * u + v * v + w * w; if (e < d) d = e; }
        to[(z * n + y) * n + x] += amp * Math.max(0, 1 - Math.sqrt(d) * 0.95);
      }
      if (z % 5 === 4) yield;
    }
  };
  yield* cells(4, 5, acc[0], 0.62); yield* cells(9, 6, acc[0], 0.27); yield* cells(18, 7, acc[0], 0.13);
  yield* cells(7, 8, acc[1], 0.6); yield* cells(16, 9, acc[1], 0.4);
  // stretched to the full range, so that the shaders can count on it
  acc.forEach((a, c) => { let lo = 9, hi = -9; for (const v of a) { if (v < lo) lo = v; if (v > hi) hi = v; } for (let i = 0; i < a.length; i++) out[i * 4 + c] = Math.round((255 * (a[i] - lo)) / (hi - lo)); });
  for (let i = 0; i < n ** 3; i++) out[i * 4 + 3] = 255;
  return tex3(out, n, n, n);
}

const PN = /* glsl */ `
precision highp float; varying vec2 vUv;
vec2 hg(ivec2 i, ivec2 per, uint s){ i = ((i % per) + per) % per; uint n = (uint(i.x)*1597334673u) ^ (uint(i.y)*3812015801u) ^ (s*2798796415u); n = (n ^ (n >> 15u))*2246822519u; n ^= n >> 13u; float a = float(n & 65535u)*(6.2831853/65536.); return vec2(cos(a), sin(a)); }
float pn(vec2 u, vec2 per, uint s){ vec2 p = u*per, i = floor(p), f = p - i, w = f*f*f*(f*(f*6. - 15.) + 10.); ivec2 I = ivec2(i), P = ivec2(per);
  return 1.5*mix(mix(dot(hg(I,P,s), f), dot(hg(I+ivec2(1,0),P,s), f-vec2(1,0)), w.x), mix(dot(hg(I+ivec2(0,1),P,s), f-vec2(0,1)), dot(hg(I+ivec2(1,1),P,s), f-vec2(1,1)), w.x), w.y); }
float pn(vec2 u, float per, uint s){ return pn(u, vec2(per), s); }
float fb(vec2 u, float per, uint s, int n, float g){ float a = 1., r = 0.; for (int i = 0; i < n; i++){ r += a*pn(u, per, s + uint(i)); per *= 2.; a *= g; } return r; }
float ridge(vec2 u, float per, uint s, int n){ float a = .5, r = 0., prev = 1.; for (int i = 0; i < n; i++){ float v = 1. - abs(pn(u, per, s + uint(i)))*1.7; v = max(v, 0.); v *= v; r += a*v*prev; prev = min(v*1.2, 1.); per *= 2.; a *= .52; } return r; }
`;
const LANDF = PN + /* glsl */ `
const float L = ${LAND.toFixed(1)};
float height(vec2 u){
  float X = (fract(u.x) - .5)*L, y = u.y*6.2831853, ax = abs(X);
  float mid = (120.*sin(y*3.) + 80.*sin(y*5. + 1.)) * (1. - smoothstep(2000., 6000., ax));
  float rough = fb(u, 14., 3u, 7, .52), big = fb(u, 5., 21u, 4, .5);
  float s = abs(X - mid) - 330. - 300.*pn(u, 6., 40u) + 330.*rough - 260.;           // metres inland from the shore
  s -= 2600.*smoothstep(.12, .5, big) * smoothstep(900., 2600., ax);                 // bays and lakes further off
  float isle = pn(u, 22., 77u)*620. + 120.*rough - 250. + 90.*smoothstep(1500., 600., ax); s = max(s, isle - 900.*(1. - smoothstep(60., 420., abs(X))));
  if (s < 0.) return max(s*.09, -60.);
  float hill = ridge(u + .013*vec2(rough, big), 14., 50u, 7), soft = .5 + .5*fb(u, 24., 60u, 4, .5);
  float h = 7.*(1. - exp(-s/45.)) + 26.*soft*smoothstep(60., 500., s);
  h += (hill*1.3)*330.*smoothstep(60., 800., s)*(.45 + .65*smoothstep(-.3, .4, pn(u, 7., 90u)));
  h += ridge(u, 6., 110u, 8)*1300.*smoothstep(1900., 4600., ax)*smoothstep(200., 1700., s);
  return h;
}
void main(){
  const float e = 1./2048.; float h = height(vUv);
  float x1 = height(vUv + vec2(e, 0)), x0 = height(vUv - vec2(e, 0)), z1 = height(vUv + vec2(0, e)), z0 = height(vUv - vec2(0, e));
  float wood = fb(vUv, 40., 130u, 5, .6);
  gl_FragColor = vec4(h, vec2(max(x1,0.) - max(x0,0.), max(z1,0.) - max(z0,0.))/(2.*e*L), wood);
}`;
const WISPF = PN + /* glsl */ `
void main(){
  vec2 w = vec2(fb(vUv, 3., 5u, 4, .5), fb(vUv, 3., 15u, 4, .5));
  // cirrus: fibres drawn out along x, bent, in patches
  vec2 q = vUv + w*vec2(.05, .16); float fib = 0., a = .5; vec2 per = vec2(2., 14.);
  for (int i = 0; i < 5; i++){ fib += a*abs(pn(q, per, 30u + uint(i))); per *= 2.; a *= .58; }
  float patchy = smoothstep(-.10, .50, fb(vUv + w*.07, 3., 44u, 5, .55));
  float ci = patchy * clamp(1. - fib*1.55, 0., 1.);
  // streaks along y
  float st = pn(vUv, vec2(128., 4.), 60u)*.6 + pn(vUv, vec2(64., 3.), 61u)*.4;
  // waves
  float wv = fb(vUv + w*.02, 12., 70u, 6, .62), rp = fb(vUv, 9., 90u, 5, .55);
  gl_FragColor = vec4(ci, .5 + .5*st, .5 + .35*wv, .5 + .4*rp);
}`;
/** The flat ones, on the graphics card. */
export function flat(gl: THREE.WebGLRenderer, small: boolean) {
  const mk = (n: number, type: THREE.TextureDataType) => new THREE.WebGLRenderTarget(n, n, { type, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false, anisotropy: 4 });
  const land = mk(small ? 1024 : 2048, THREE.HalfFloatType), wisp = mk(small ? 512 : 1024, THREE.UnsignedByteType);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), scene = new THREE.Scene(), cam = new THREE.Camera(); quad.frustumCulled = false; scene.add(quad);
  const was = gl.getRenderTarget();
  for (const [t, f] of [[land, LANDF], [wisp, WISPF]] as const) {
    quad.material = new THREE.ShaderMaterial({ vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }", fragmentShader: f, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
    gl.setRenderTarget(t); gl.render(scene, cam); quad.material.dispose();
  }
  gl.setRenderTarget(was); quad.geometry.dispose();
  return { land: land.texture, wisp: wisp.texture };
}
