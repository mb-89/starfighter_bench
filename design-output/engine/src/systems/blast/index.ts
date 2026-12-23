// blast — explosions, simulated. Give it a list of explosions (types.ts: a few numbers each) and their ages; it draws them over
// a scene that is already there, whose colour and depth it reads:
//   shock     bends the picture behind it, whirls up dust                       (shock.ts)
//   volume    fire, smoke, dust, gas: walked through in a smaller picture        (volume.ts, fluid.ts)
//   bits      sparks and burning pieces that trail smoke                         (bits.ts)
// Nothing is kept from frame to frame: the same list and ages give the same picture. Whatever the player has to see through
// all this (shots, marks, warnings) is drawn after it.
import * as THREE from "three";
import { NR, NZ, NT, CASES, PIPE, GROUND, BOX, build, type Table } from "./fluid.ts";
import { NOISE, HOTS, billows, halves, heatRamp } from "./stuff.ts";
import { airy, caseOf, gasAt, gasSpeed, lasts, middle, momentAt, pace, pieces, shockAt, PHASE, type Blast, type Piece, type Surround, type V3 } from "./types.ts";
import { createVolume, MAX, VECS } from "./volume.ts";
import { createSparks, createTrails, ROWS, COLS } from "./bits.ts";
import { createShocks } from "./shock.ts";
import { clamp } from "../../core/math.ts";
export * from "./types.ts";

export interface Quality { /** size of the picture the fire is drawn in, 1 = the screen's */ res: number; /** steps along a line of sight, at most */ steps: number; /** share of the sparks and trails */ bits: number; /** how much may be walked through in one picture: steps for every pixel of the small picture, all explosions together. More of them get fewer steps each, so thirty do not cost thirty times one */ load: number }
export const FULL: Quality = { res: 0.5, steps: 40, bits: 1, load: 16 }, REDUCED: Quality = { res: 0.34, steps: 20, bits: 0.5, load: 8 };
/** An explosion and how old it is (s). parts: pieces of its model, if it had one to break up; else it throws its own. */
export interface Going { b: Blast; t: number; parts?: Piece[]; /** those pieces do not fall */ flat?: boolean }
/** A burning thing by itself, with its trail: a rocket. */
export interface Loose { p: Piece; t: number; in: Surround }
export interface Light { x: number; y: number; z: number; /** how far it reaches (m) */ r: number; g: number; c: V3 }
export interface Sky { sun: V3; sunC: V3; sky: V3; ground: V3 }

export type Baked = Omit<Table, "b"> & { b: Float32Array | Uint16Array; noise: Uint8Array; ramp: Uint16Array };
export async function compute(on?: (k: number) => void): Promise<Baked> {
  // no worker to be had: a case at a time here, with a breath between them
  const here = async () => { const g = build(); let r = g.next(); while (!r.done) { on?.(r.value); await new Promise((go) => setTimeout(go, 30)); r = g.next(); } return { ...r.value, noise: billows(), ramp: halves(heatRamp()) }; };
  return new Promise((ok, no) => { try { const w = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" }); w.onmessage = (e) => { if (e.data.done) { ok(e.data.done); w.terminate(); } else on?.(e.data.at); }; w.onerror = () => { w.terminate(); here().then(ok, no); }; } catch { here().then(ok, no); } });
}

/** What the explosions light up, strongest first. */
export function lightsOf(list: Going[]): Light[] {
  const out: Light[] = [];
  for (const { b, t } of list) { if (t < 0) continue; const m = middle(b, t), fl = Math.exp(-t / (0.035 + 0.008 * Math.sqrt(b.R))) * 7 * b.shock, burn = airy(b) ? b.fire * 2.4 * Math.exp(-t / (pace(b) * 0.55)) : b.fire * 2 * Math.exp(-t / (0.12 + 0.03 * Math.sqrt(b.R))); if (fl + burn < 0.03) continue; const w = fl / (fl + burn); out.push({ x: m[0], y: m[1] + (airy(b) ? b.R * 0.5 * Math.min(1.5, t / pace(b)) : 0), z: m[2], r: b.R * 9, g: fl + burn, c: [1, 0.55 + 0.35 * w, 0.22 + 0.6 * w] }); }
  return out.sort((p, q) => q.g * q.r - p.g * p.r);
}

export function createBlasts(gl: THREE.WebGLRenderer, T: Awaited<ReturnType<typeof compute>>) {
  const t3 = (d: ArrayBufferView, x: number, y: number, z: number, type: THREE.TextureDataType, wrap = false) => { const q = new THREE.Data3DTexture(d as never, x, y, z); q.type = type; q.format = THREE.RGBAFormat; q.minFilter = q.magFilter = THREE.LinearFilter; if (wrap) q.wrapS = q.wrapT = q.wrapR = THREE.RepeatWrapping; q.needsUpdate = true; return q; };
  const half = T.b instanceof Float32Array ? halves(T.b) : T.b;
  const tHot = new THREE.DataTexture(T.ramp as Uint16Array<ArrayBuffer>, HOTS, 1, THREE.RGBAFormat, THREE.HalfFloatType); tHot.minFilter = tHot.magFilter = THREE.LinearFilter; tHot.needsUpdate = true;
  const rows = new Float32Array(ROWS * COLS * 4), tRow = new THREE.DataTexture(rows, COLS, ROWS, THREE.RGBAFormat, THREE.FloatType); tRow.needsUpdate = true;
  const U = {
    tA: { value: t3(T.a, NR, NZ, NT * CASES, THREE.UnsignedByteType) }, tB: { value: t3(half, NR, NZ, NT * CASES, THREE.HalfFloatType) }, tN: { value: t3(T.noise, NOISE, NOISE, NOISE, THREE.UnsignedByteType, true) }, tHot: { value: tHot }, tRow: { value: tRow },
    tDepth: { value: null as THREE.Texture | null }, tScene: { value: null as THREE.Texture | null }, uSize: { value: new THREE.Vector2() }, uNF: { value: new THREE.Vector2() }, uFwd: { value: new THREE.Vector3() }, uVP: { value: new THREE.Matrix4() },
    uSun: { value: new THREE.Vector3() }, uSunC: { value: new THREE.Vector3() }, uSky: { value: new THREE.Vector3() }, uGround: { value: new THREE.Vector3() }, uDust: { value: new THREE.Vector3(0.5, 0.4, 0.3) }, uSteps: { value: 32 }, uPixH: { value: 500 }, uPix: { value: 0.001 }, 
  };
  const vol = createVolume(U), sparks = createSparks(U, 9000), trails = createTrails(U, 400), shocks = createShocks(U);
  const low = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const clouds = new THREE.Scene(), over = new THREE.Scene(); clouds.add(vol.mesh);
  // all that goes straight onto the picture is one pass (a target with smooth edges is put together again after every pass): the shock,
  // what flies behind the fire, the fire, what flies before it
  over.add(shocks.mesh, ...trails.meshes, ...sparks.meshes); shocks.mesh.renderOrder = 0; [trails, sparks].forEach((q, k) => { q.meshes[0].renderOrder = 1 + k; q.meshes[1].renderOrder = 4 + k; });
  // laid over the scene: of the small pixels round this one, those count that lie at the same depth, so a hull before the smoke keeps its edge
  const lay = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { tLow: { value: low.texture }, tDepth: U.tDepth, uLow: { value: new THREE.Vector2() }, uSoft: { value: 0 }, uNF: U.uNF }, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }",
    fragmentShader: /* glsl */ `varying vec2 vUv; uniform sampler2D tLow, tDepth; uniform vec2 uLow, uNF; uniform float uSoft;
      float dep(vec2 q){ float z = texture2D(tDepth, q).r*2. - 1.; return 2.*uNF.x*uNF.y/(uNF.y + uNF.x - z*(uNF.y - uNF.x)); }
      vec2 wide(vec2 d){ return mix(max(1. - d, 0.), mix(.5*(1.5 - d)*(1.5 - d), .75 - d*d, step(d, vec2(.5))), uSoft); } // sharp for half the size, rounder for less
      void main(){ vec4 c0 = texture2D(tLow, vUv); if (c0.a < .002 && c0.r < .002) discard; vec2 g = vUv*uLow - .5, m = floor(g + .5); float d = dep(vUv), W = 0.; vec4 s = vec4(0.);
        for (int k = 0; k < 9; k++) { vec2 i = m + vec2(float(k % 3) - 1., float(k / 3) - 1.), q = (i + .5)/uLow, z = wide(abs(i - g)); float w = z.x*z.y; if (w <= 0.) continue; w /= .12 + abs(dep(q) - d)/d; s += texture2D(tLow, q)*w; W += w; }
        s /= max(W, 1e-6); if (s.a < .002 && s.r < .002) discard; gl_FragColor = s; }` })); lay.frustumCulled = false; lay.renderOrder = 3; over.add(lay);
  const own = new Map<string, Piece[]>(), mid: V3 = [0, 0, 0], v = new THREE.Vector3(), order: { d: number; g: Going; s: number; n: number }[] = [];
  const count = { volumes: 0, sparks: 0, trails: 0, shocks: 0, /** steps for every pixel of the small picture, before the limit */ load: 0 };
  /** The explosion's own pieces, put where it is and turned as it is. Worked out once for each, about the origin. */
  const partsOf = (g: Going): Piece[] => {
    if (g.parts) return g.parts; const b = g.b, key = `${b.id} ${b.R.toFixed(3)} ${b.in.wall ? 1 : 0}${b.in.pipe ? 1 : 0}`; let p = own.get(key);
    if (!p) { if (own.size > 200) own.clear(); own.set(key, (p = pieces({ ...b, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }, b.trails + Math.round(6 * b.bits)))); }
    const c = Math.cos(b.turn ?? 0), n = Math.sin(b.turn ?? 0); return p.map((q) => ({ ...q, floor: q.floor === undefined ? undefined : q.floor + b.y, o: [b.x + q.o[0] * c + q.o[2] * n, b.y + q.o[1], b.z - q.o[0] * n + q.o[2] * c], v: [b.vx + q.v[0] * c + q.v[2] * n, b.vy + q.v[1], b.vz - q.v[0] * n + q.v[2] * c] }));
  };

  return {
    count, partsOf,
    /** The shaders are built on the side and the tables handed over a few at a time, so that the first explosion does not stop the picture. */
    async warm(cam: THREE.PerspectiveCamera) {
      const breath = () => new Promise((go) => setTimeout(go, 40)); for (const t of [U.tA, U.tB, U.tN, U.tHot]) { gl.initTexture(t.value); await breath(); }
      vol.mesh.visible = lay.visible = true; for (const q of over.children) q.visible = true; await gl.compileAsync(clouds, cam); await gl.compileAsync(over, cam);
    },
    lights: lightsOf,
    /** Draw them. target: the picture so far, with a depth texture; it is drawn into. */
    draw(list: Going[], cam: THREE.PerspectiveCamera, target: THREE.WebGLRenderTarget, S: Sky, q: Quality, show = { volume: true, bits: true, shock: true }, loose: Loose[] = []) {
      const W = target.width, H = target.height, w = Math.max(8, Math.round(W * q.res)), h = Math.max(8, Math.round(H * q.res)); if (low.width !== w || low.height !== h) low.setSize(w, h);
      U.tDepth.value = target.depthTexture; U.tScene.value = target.texture; U.uNF.value.set(cam.near, cam.far); cam.getWorldDirection(U.uFwd.value); U.uVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      U.uSun.value.set(...S.sun).normalize(); U.uSunC.value.set(...S.sunC); U.uSky.value.set(...S.sky); U.uGround.value.set(...S.ground); U.uSteps.value = q.steps; const tan = Math.tan((cam.fov * Math.PI) / 360); U.uPixH.value = h / 2 / tan; U.uPix.value = (2 * tan) / H;
      order.length = 0; for (const g of list) if (g.t >= 0 && g.t < lasts(g.b)) { middle(g.b, g.t, mid); const d = v.set(...mid).sub(cam.position).dot(U.uFwd.value); order.push({ d, g, s: d < -g.b.R * 3 ? 0 : g.b.R / Math.max(g.b.R, v.length()), n: 0 }); } order.sort((a, b) => b.d - a.d);
      sparks.begin(); trails.begin(); shocks.begin(); let n = 0, row = 0;
      if (order.length > ROWS) [...order].sort((a, b) => b.s - a.s).forEach((q, i) => (q.n = i)); // too many: those that look smallest go without, so a dying ship never makes room for a puff of flak
      for (const { d, g, n: rank } of order) {
        const { b, t } = g, air = airy(b), life = lasts(b), u = t / life, body = 1 - 0.88 * (b.clear ?? 0); middle(b, t, mid); const far = v.set(...mid).distanceTo(cam.position), seen = b.R / Math.max(far, b.R) * U.uPixH.value / q.res; // how large it is on the screen
        const wall = b.in.wall, up = wall && !air ? wall.n : b.in.pipe && caseOf(b) === PIPE ? b.in.pipe.dir : ([0, 1, 0] as V3);
        if (wall && b.in.dust) U.uDust.value.set(...b.in.dust);
        if (rank < MAX && n < MAX) {
          const o = n * VECS * 4, D = vol.data, seed = ((b.id * 0.618034) % 1 + 1) % 1, flash = Math.exp(-t / (0.02 + 0.006 * Math.sqrt(b.R))), many = clamp(1 + 0.3 * Math.log2(b.R / 6), 0.8, 2.6); // a large fire has more billows, not larger ones
          if (!air) {
            const R = gasAt(b, t), thin = (b.R / R) ** 2 * 1.0, keep = 1 - clamp((u - 0.55) / 0.45), K = b.heat * Math.pow(b.R * 0.5 / (R * 0.34 + b.R * 0.3), 0.5) * (1 + 0.9 * flash);
            const sig = body * (0.25 + 0.75 * b.soot + b.fire * 0.4) * 34 * thin * keep / (1 + thin * 1.2) * clamp((thin - 0.012) / 0.03), gas = b.tint ?? [0.55, 0.57, 0.62];
            if (sig > 0.02) { D.set([mid[0], mid[1], mid[2], R, up[0], up[1], up[2], 3, 0, t, 0.30 + 0.30 * clamp(u * 1.3), seed, (0.5 + 0.8 * b.fire) * (1 + 5 * flash), sig, K, 1, 1, -1, 1, b.turn ?? 0, 0, 0, 0, 0, gas[0], gas[1], gas[2], 0, wall ? wall.h / R : 99, clamp((R / b.R - 1.6) / 2.6), many, 0], o); n++; }
          } else {
            const c = caseOf(b), pipe = c === PIPE, k = momentAt(b, t), i = Math.min(NT - 2, Math.floor(k)), f = k - i, r0 = (c * NT + i) * 8, L = (e: number) => T.reach[r0 + e] * (1 - f) + T.reach[r0 + 8 + e] * f, ts = Math.min(t / pace(b), BOX[c].t);
            const R = pipe ? b.in.pipe!.r : b.R, stretch = pipe ? clamp((b.R / R) ** 3 * 0.35, 0.35, 4) : 1, y = c === GROUND ? mid[1] - wall!.h : mid[1], ph = (ts / PHASE) % 1, w2 = 1 - Math.abs(2 * (((ts + PHASE / 2) / PHASE) % 1) - 1), end = clamp((u - 0.35) / 0.65), black = 0.09 + 0.16 * (1 - b.soot), s = b.tint ?? [black, black * 0.95, black * 0.9];
            const K = b.heat * (1 + 1.1 * flash), fire = (0.25 + 0.75 * b.fire) * (1 + 4 * flash), cool = Math.exp(-(1 - b.fire) * ts * 5), r = Math.max(L(0), 0.2) * 1.28;
            D.set([mid[0], y, mid[2], R, up[0], up[1], up[2], c, (c * NT + 0.5 + k) / (NT * CASES), ts, end * end * 0.75, seed, fire * cool, body * (5 + 13 * b.soot) * (1 - 0.6 * end), K, stretch, pipe ? 1 : r, pipe ? -L(2) * stretch : L(1), pipe ? L(2) * stretch : L(2), b.turn ?? 0, L(4), 0, w2, Math.min(3, L(3) * 1.6) * cool * b.fire, s[0], s[1], s[2], 0.05 + 0.05 * seed, 99, 2.1 + 0.9 * clamp(Math.log2(seen / 60)), many, pipe ? 1.4 : 2.1], o); n++; void ph;
          }
        }
        if (air && show.shock) { const s = shockAt(b, t), P = b.in.pipe && caseOf(b) === PIPE ? b.in.pipe : null, du = b.in.dust ?? [0.5, 0.4, 0.3]; if (s.k > 0.01) shocks.add([mid[0], mid[1], mid[2], s.r, P ? P.dir[0] : 0, P ? P.dir[1] : 0, P ? P.dir[2] : 0, P ? P.r : 0, s.k * body, 0.035 + 0.05 * b.R / s.r, (b.in.damp ?? 0) * body * clamp(s.k * 1.5 - 0.15) * 0.55 * clamp(s.r / b.R - 1.2), 0, du[0], du[1], du[2], wall ? 1.1 : 0]); }
        if (show.bits && rank < ROWS && row < ROWS) {
          const near = Math.min(1, seen / 26), sp = 24 * Math.sqrt(b.R) * (0.6 + 0.4 * b.shock), life2 = air ? 0.35 + 0.28 * Math.sqrt(b.R) : 0.9 + 0.35 * Math.sqrt(b.R); rows.set([b.x, b.y, b.z, b.R, b.vx, b.vy, b.vz, t, b.in.air, life2, 2050, sp, b.id % 60000, b.in.g, wall ? wall.h : 0, 0.012 * b.R + 0.02, ...(wall ? wall.n : [0, 0, 0]), wall ? 1 : 0, ...(b.in.pipe ? b.in.pipe.dir : [0, 0, 0]), b.in.pipe ? 1 : 0, Math.cos(b.turn ?? 0), Math.sin(b.turn ?? 0), 0, 0], row * COLS * 4);
          sparks.add(row++, Math.round(Math.min(900, 130 * b.bits * Math.pow(b.R / 6, 0.35)) * q.bits * near * (0.4 + 0.6 * body)));
          if (seen > 7 && (body > 0.4 || g.parts)) { const col = b.tint ?? [0.11, 0.105, 0.1]; partsOf(g).slice(0, g.parts ? 40 : Math.ceil(b.trails * q.bits)).forEach((p) => trails.add(p, g.flat ? { ...b.in, g: 0 } : b.in, t - (p.from ?? 0), col, d, wall ? b.y - wall.h : -1e9, b.R)); }
        }
      }
      if (show.bits) for (const l of loose) trails.add(l.p, l.in, l.t, [0.13, 0.125, 0.12], v.set(l.p.o[0] + l.p.v[0] * l.t, l.p.o[1] + l.p.v[1] * l.t, l.p.o[2] + l.p.v[2] * l.t).sub(cam.position).dot(U.uFwd.value) + 1, -1e9, 0.01);
      // the limit
      { let sum = 0; const D = vol.data, px = U.uPixH.value; for (let i = 0; i < n; i++) { const o = i * VECS * 4, R = D[o + 3], c = D[o + 7], ra = Math.hypot(D[o + 16], c > 2.5 ? 0 : (D[o + 18] - D[o + 17]) / 2) * R, L = Math.max(ra, Math.hypot(D[o] - cam.position.x, D[o + 1] - cam.position.y, D[o + 2] - cam.position.z)), r = (ra / L) * px; sum += Math.min(w * h, 3.14 * r * r * 0.7) * clamp(7 + r * 0.3, 8, c > 2.5 ? q.steps * 0.6 : q.steps) * (c > 2.5 ? 1 : 0.2); } // (smoke ends the walk early, gas does not)
        const k = Math.min(1, (q.load * w * h) / Math.max(1, sum)); for (let i = 0; i < n; i++) D[i * VECS * 4 + 21] = k; count.load = sum / (w * h); }
      tRow.needsUpdate = true; vol.set(show.volume ? n : 0); count.volumes = n; count.sparks = sparks.end(); count.trails = trails.end(); count.shocks = shocks.end();
      if (!n && !count.sparks && !count.trails && !count.shocks) return;
      const was = gl.autoClear, col = gl.getClearColor(new THREE.Color()), al = gl.getClearAlpha(); gl.autoClear = false;
      if (vol.mesh.visible) { U.uSize.value.set(w, h); gl.setRenderTarget(low); gl.setClearColor(0, 0); gl.clear(); gl.render(clouds, cam); gl.setClearColor(col, al); }
      U.uSize.value.set(W, H); lay.visible = vol.mesh.visible; (lay.material as THREE.ShaderMaterial).uniforms.uLow.value.set(w, h); (lay.material as THREE.ShaderMaterial).uniforms.uSoft.value = q.res < 0.45 ? 1 : 0;
      gl.setRenderTarget(target); gl.render(over, cam);
      gl.autoClear = was;
    },
    /** The clouds alone, for measuring. */ low, gasSpeed,
  };
}
export type Blasts = ReturnType<typeof createBlasts>;
