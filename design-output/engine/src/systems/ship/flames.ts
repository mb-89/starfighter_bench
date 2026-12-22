// flames.ts — the drives' exhaust: a blue flame from the main drive (as wide as
// the iris is open), yellow ones from the small thrusters. Only three.js, so the
// CAD workbench uses the same file (cad-workbench/src/flames.ts is a copy: change both).
//
// Each nozzle comes from the ship file's `exhausts` (model units): where it is,
// which way it blows, how wide. What the drives do:
//   throttle  0…1   how hard they push (flame length, brightness)
//   burn      0…1   afterburner (boost): longer, white-hot core, shock diamonds
//   energy    0…1   energy in the drives. Below 1/3 the small thrusters go out
//                   one pair after another (rank 2 first; a dying one sputters).
//                   Above 1/3 it is the game's business: it opens the iris.
//   open(id)  0…1   a pose of the ship (the main drive reads the iris)
//   t         s     time, for flicker; flames are a function of it (no state)

import * as THREE from "three";

export interface Exhaust {
  id: string; kind: string; at: number[]; dir: number[]; r: number; open?: string; rank?: number;
  /** It moves with this part (the wing-tip trails ride on the flaps): see `follow`. */
  part?: string;
}
export interface DriveState {
  t: number; throttle: number; burn: number; energy: number; open: (pose: string) => number;
  /** Where the gas goes, in the world: straight back is (0, 0, 1); flying sideways slants it (default: the ship's own axis). */
  wake?: [number, number, number];
}
export interface Flames {
  root: THREE.Group; update(s: DriveState): void; dispose(): void;
  /** Hang the exhausts that name a part on that part's group (`at` is in the ship's frame, as the part's own geometry is). */
  follow(find: (part: string) => THREE.Object3D | undefined): void;
}

const COLORS: Record<string, { outer: number[]; core: number[]; hot: number[] }> = {
  main: { outer: [0.06, 0.16, 1.0], core: [0.22, 0.55, 1.0], hot: [0.75, 0.9, 1.0] },
  small: { outer: [1.0, 0.38, 0.03], core: [1.0, 0.72, 0.18], hot: [1.0, 0.93, 0.7] },
  // wing-tip trails: thin white streaks off the winglets (no sense in space, but they look fast)
  tip: { outer: [0.55, 0.6, 0.7], core: [1.0, 1.0, 1.0], hot: [1.0, 1.0, 1.0] },
};

/** A soft round glow, for the light round a nozzle (there is no bloom). */
function haloTexture() {
  const n = 64, c = document.createElement("canvas");
  c.width = c.height = n;
  const x = c.getContext("2d")!;
  const g = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.25, "rgba(255,255,255,0.45)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, n, n);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// The trail: a long soft ribbon behind each flame, turned to face the camera. It leaves the
// nozzle along the ship's axis and bends into the path the ship flew (the wake), so moving
// sideways slants and curves it; boosting makes it much longer. It runs off the screen.
const TRAIL_VERT = /* glsl */ `
uniform float uW0, uW1, uPix;
uniform vec3 uA, uB;
varying vec2 vUv;
varying float vEnd;
void main() {
  vUv = uv;
  float t = uv.y, u = 1.0 - t;
  // turned to the camera at every point, not once for all of it: where it passes close by you would see it edge-on, and
  // it would seem to stop in the middle of the screen. Close by it also gets no wider on the screen.
  vec3 p = (modelViewMatrix * vec4(2.0 * u * t * uA + t * t * uB, 1.0)).xyz, along = (modelViewMatrix * vec4(u * uA + t * (uB - uA), 0.0)).xyz;
  // one that comes straight at the camera goes round it, so that it leaves over the edge of the screen like all others
  float r = length(p.xy); p.xy += (r > 0.02 ? p.xy / r : vec2(0.0, -1.0)) * max(0.0, 1.5 - r) * (1.0 - smoothstep(0.7, 5.0, -p.z));
  vec3 side = cross(normalize(along), normalize(p)); float k = length(side), scale = length(modelViewMatrix[0].xyz);
  // seen end-on, all of its light would pile up in one dot, just where it stops: there it thins out to nothing instead
  vEnd = smoothstep(0.03, 0.26, k);
  side = k > 1e-4 ? side / k : vec3(1.0, 0.0, 0.0);
  // never thinner than a pixel and a half: it gets dimmer instead (or it would break up into dots)
  float wide = min(mix(uW0, uW1, t) * scale, 0.09 * max(length(p), 0.2)), fat = max(wide, max(-p.z, 0.2) * uPix); vEnd *= wide / fat;
  p += side * (uv.x - 0.5) * fat;
  gl_Position = projectionMatrix * vec4(p, 1.0);
}`;
const TRAIL_FRAG = /* glsl */ `
uniform vec3 uOuter, uCore;
uniform float uPower, uT, uFade;
varying vec2 vUv;
varying float vEnd;
void main() {
  float x = min(abs(vUv.x - 0.5) * 2.0, 1.0), t = clamp(vUv.y, 0.0, 1.0); // (never outside its edges: a power of less than 0 is no number)
  float across = pow(1.0 - x * x, 2.0);
  float along = smoothstep(0.0, 0.06, t) * pow(1.0 - t, uFade) * vEnd;
  float flow = 0.82 + 0.18 * sin(t * 70.0 - uT * 38.0) * sin(t * 23.0 - uT * 17.0); // gas streaming away
  vec3 c = mix(uOuter, uCore, pow(1.0 - x, 3.0) * (1.0 - t) * 0.8);
  gl_FragColor = vec4(c * uPower * across * along * flow, 1.0);
}`;

function trailGeometry() {
  const n = 90, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pos.push(-0.5, 0, t, 0.5, 0, t);
    uv.push(0, t, 1, t);
    if (i < n) idx.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** The same number for the same nozzle and moment: a dying thruster sputters. */
const hash = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

// A flame is a row of soft glows along its axis, each smaller and redder than the one before:
// it reads from the side as a tapering plume and end-on (looking into the nozzle) as a bright core.
const N = 26; // glows per flame

// The glows are flat, camera-facing light. In front of the hull (a camera above and behind) they
// would wash over it. So each is drawn pushed away from the camera by a share of its radius (and
// made bigger, so it looks the same): the hull in front of it then hides it, and it only shows
// round the ship's outline and in the plume. `place` sets where it is; the push is done per camera.
const camL = new THREE.Vector3(), pc = new THREE.Vector3(), sv = new THREE.Vector3(), pm = new THREE.Matrix4(), q0 = new THREE.Quaternion();
function place(sp: THREE.Sprite, z: number, size: number) {
  sp.position.set(0, 0, z);
  sp.scale.setScalar(size);
  sp.userData.at = z;
  sp.userData.size = size;
}
function pushBack(sp: THREE.Sprite, k: number) {
  sp.onBeforeRender = (_r, _s, camera) => {
    const par = sp.parent, size = sp.userData.size as number | undefined;
    if (!par || !size) return;
    camL.setFromMatrixPosition(camera.matrixWorld);
    par.worldToLocal(camL);
    pc.set(0, 0, sp.userData.at as number);
    const dist = camL.distanceTo(pc);
    if (dist < 1e-3) return;
    const d = k * size * 0.5;
    pc.addScaledVector(pc.clone().sub(camL).divideScalar(dist), d);
    sv.setScalar(size * (dist + d) / dist);
    sp.matrixWorld.multiplyMatrices(par.matrixWorld, pm.compose(pc, q0, sv));
  };
}

export function createFlames(list: Exhaust[]): Flames {
  const root = new THREE.Group();
  root.name = "flames";
  const halo = haloTexture();
  const tgeo = trailGeometry();
  const mats: THREE.Material[] = [];
  const cam = new THREE.Vector3(), wake = new THREE.Vector3(0, 0, 1), inv = new THREE.Matrix4();
  let wakeWorld = false;
  const Z = new THREE.Vector3(0, 0, 1);
  const items = list.map((e, i) => {
    const col = COLORS[e.kind] ?? COLORS.small;
    const g = new THREE.Group();
    g.position.set(e.at[0], e.at[1], e.at[2]);
    g.quaternion.setFromUnitVectors(Z, new THREE.Vector3(...e.dir).normalize());
    const puffs = Array.from({ length: N + 2 }, () => {
      const m = new THREE.SpriteMaterial({ map: halo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
      mats.push(m);
      const sp = new THREE.Sprite(m);
      sp.renderOrder = 10;
      g.add(sp);
      return sp; // puffs N and N + 1 are the light round the nozzle
    });
    puffs.forEach((sp, k) => pushBack(sp, k < N ? 0.6 : 1));
    const tm = new THREE.ShaderMaterial({
      vertexShader: TRAIL_VERT, fragmentShader: TRAIL_FRAG,
      uniforms: {
        uW0: { value: 1 }, uW1: { value: 1 }, uPower: { value: 0 }, uT: { value: 0 }, uOuter: { value: new THREE.Vector3(...col.outer) }, uCore: { value: new THREE.Vector3(...col.core) },
        uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3() }, uLen: { value: 1 }, uPix: { value: 0.003 }, uFade: { value: 1.4 },
      },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    mats.push(tm);
    const trail = new THREE.Mesh(tgeo, tm);
    trail.frustumCulled = false;
    trail.renderOrder = 9;
    // bend the ribbon into the wake (matrices are current here)
    const dir = new THREE.Vector3();
    trail.onBeforeRender = (r, _s, camera) => {
      tm.uniforms.uPix.value = 5 / (camera.projectionMatrix.elements[5] * Math.max(1, r.domElement.height)); // 2.5 pixels, soft at both sides, 1 m away
      cam.setFromMatrixPosition(camera.matrixWorld); trail.worldToLocal(cam);
      dir.copy(wake);
      if (wakeWorld) dir.transformDirection(inv.copy(trail.matrixWorld).invert());
      dir.normalize();
      // it always leaves the screen: well past the camera. Seen from in front it runs away from you instead, and all of
      // it is in the picture: then it is shorter and thins out to nothing long before its end
      const u = tm.uniforms, D = cam.length(), away = 1 - clamp01((dir.dot(cam) / (D || 1) + 0.1) / 0.5), own = u.uLen.value as number, L = Math.max(own, D * 3.2) * (1 - away) + Math.min(own, 80) * away;
      u.uFade.value = 1.4 + 2.6 * away;
      (u.uA.value as THREE.Vector3).set(0, 0, L * 0.3); // leaves along the nozzle
      (u.uB.value as THREE.Vector3).set(0, 0, L * 0.3).addScaledVector(dir, L * 0.7); // ends in the wake
    };
    g.add(trail);
    root.add(g);
    return { e, i, g, puffs, col, trail, tm };
  });
  const c = new THREE.Color(), tmp = [0, 0, 0];

  return {
    root,
    update(s) {
      const thr = clamp01(s.throttle), burn = clamp01(s.burn);
      wakeWorld = !!s.wake;
      if (s.wake) wake.set(...s.wake); else wake.set(0, 0, 1);
      for (const it of items) {
        const { e } = it;
        if (e.kind === "tip") { // a trail only: thin and white, longer with speed and much longer boosting
          for (const sp of it.puffs) sp.visible = false;
          const tu = it.tm.uniforms;
          it.trail.position.set(0, 0, 0);
          tu.uLen.value = 22 + 30 * thr + 110 * burn;
          tu.uW0.value = e.r * 0.8;
          tu.uW1.value = e.r * (4 + 2 * burn);
          tu.uPower.value = (0.6 + 0.25 * thr + 0.35 * burn) * (0.85 + 0.15 * Math.sin(s.t * 9 + it.i * 2.1));
          tu.uT.value = s.t + it.i * 0.37;
          continue;
        }
        let power: number, width = e.r, len: number;
        if (e.kind === "main") {
          const open = e.open ? clamp01(s.open(e.open)) : 1;
          width = e.r * Math.pow(open, 0.85); // as wide as the iris lets it
          power = open < 0.02 ? 0 : Math.min(1, open * 4) * (0.55 + 0.45 * clamp01(s.energy * 1.5));
          len = e.r * (9 + 9 * thr + 30 * burn) * (0.6 + 0.4 * open);
        } else {
          // short of energy: the pairs go out one after another; one going out sputters
          const level = clamp01(clamp01(s.energy) * 9 - (e.rank ?? 0));
          power = level >= 1 ? 1 : level <= 0 ? 0 : hash(it.i, Math.floor(s.t * 18)) < level ? 0.5 + 0.5 * level : 0.04;
          len = e.r * (9 + 11 * thr + 34 * burn);
        }
        power *= 0.5 + 0.5 * thr;
        it.g.visible = power > 0.01;
        if (!it.g.visible) continue;
        const mouth = e.kind === "main" ? 0.55 : 0.35; // the nozzle sits a little inside the hull
        const flick = 0.9 + 0.1 * Math.sin(s.t * 53 + it.i * 1.7) * Math.sin(s.t * 31 + it.i);
        for (let k = 0; k < N; k++) {
          const u = k / (N - 1), z = mouth + len * Math.pow(u, 1.25) * flick;
          // swells a little past the nozzle, then closes; shock diamonds when the afterburner is lit
          const prof = (1 + 0.25 * Math.sin(Math.PI * u * 0.7)) * Math.pow(1 - u * 0.92, 0.6);
          const diamond = burn * Math.pow(0.5 + 0.5 * Math.cos(u * Math.PI * 2 * (3 + 1.5 * burn)), 6) * (1 - u);
          const wob = 1 + 0.08 * u * Math.sin(s.t * 47 + k * 2.3 + it.i);
          const sp = it.puffs[k];
          place(sp, z, width * (3.4 + 1.2 * burn) * prof * wob * (1 - 0.35 * diamond));
          // white-hot at the nozzle → the drive's colour → its outer colour at the end
          const hot = lerp3(it.col.hot, [1, 1, 1], burn * 0.6), a = clamp01(u * (6 - 3 * burn)), b = clamp01(u * 1.8 - 0.5);
          for (let j = 0; j < 3; j++) tmp[j] = hot[j] + (it.col.core[j] - hot[j]) * a + (it.col.outer[j] - it.col.core[j]) * b;
          c.setRGB(tmp[0], tmp[1], tmp[2]);
          (sp.material as THREE.SpriteMaterial).color.copy(c);
          sp.material.opacity = clamp01(power * (0.55 + 0.15 * burn) * Math.pow(1 - u, 0.8) * (1 + 1.5 * diamond));
        }
        // the trail, from inside the flame to far behind (metres; it does not scale with the nozzle)
        const tl = (e.kind === "main" ? 1 : 0.7) * (45 + 30 * thr + 160 * burn) * (e.kind === "main" ? 0.4 + 0.6 * Math.min(1, width / e.r * 1.5) : 1);
        const tz = mouth + len * 0.25;
        it.trail.position.set(0, 0, tz);
        const tu = it.tm.uniforms;
        tu.uLen.value = tl;
        tu.uW0.value = width * (1.6 + 0.6 * burn);
        tu.uW1.value = width * (3.2 + 2 * burn);
        tu.uPower.value = power * (0.45 + 0.25 * burn);
        tu.uT.value = s.t + it.i * 0.21;
        const glow = it.puffs[N];
        place(glow, mouth + width * 0.2, width * (6 + 8 * burn) * (0.85 + 0.15 * flick));
        glow.material.color.setRGB(...(lerp3(it.col.core, it.col.hot, 0.5) as [number, number, number]));
        glow.material.opacity = clamp01(power * (0.8 + 0.2 * burn));
        const wide = it.puffs[N + 1]; // the wide coloured light round it
        place(wide, mouth + width * 0.2, width * (11 + 15 * burn) * (0.9 + 0.1 * flick));
        wide.material.color.setRGB(...(it.col.outer as [number, number, number]));
        wide.material.opacity = clamp01(power * (0.22 + 0.18 * burn));
      }
    },
    follow(find) {
      for (const it of items) { const p = it.e.part && find(it.e.part); if (p) p.add(it.g); }
    },
    dispose() {
      halo.dispose();
      tgeo.dispose();
      for (const m of mats) m.dispose();
    },
  };
}

const lerp3 = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);
