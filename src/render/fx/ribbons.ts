// ribbons.ts — trails that hang in the world behind a moving point.
//
// The engines' exhaust and the vapour off the wingtips are not attached to the
// ship: they are laid down where the ship WAS and left there, so a slide bends
// them and a barrel roll winds them into a corkscrew. That is what makes them
// read as motion instead of as a decal.
//
// Each ribbon keeps a short history of where its emitter has been (and how hard
// it was burning at the time). Every frame the history is swept astern by the
// world scroll and rebuilt into a camera-facing strip. A handful of ribbons, a
// hundred-odd vertices: built on the CPU, drawn in one call, pure additive light.
import * as THREE from "three";
import type { RenderCtx } from "../layer.ts";
import { FOG_PARS, fogUniforms } from "./glsl.ts";

export interface RibbonSpec {
  /** Width at the emitter and at the far end (world units). */
  width: number;
  widthEnd: number;
  /** Extra speed the trail is thrown astern with, on top of the world scroll (u/s). */
  push: number;
  /** Colour at the emitter and at the far end: sRGB hex × HDR glow. */
  color: number;
  glow: number;
  colorEnd: number;
  glowEnd: number;
}

export interface Ribbons {
  /** Once per frame, first: the sim clock, the sim-seconds since the last frame (0 = paused) and the forward speed. */
  advance(simTime: number, dt: number, speed: number): void;
  /** Where ribbon `i` is being laid right now (rail space), how strongly (0..1), and how many seconds of it to show. */
  feed(i: number, x: number, y: number, z: number, strength: number, span: number): void;
  /** Rebuild the strips against the camera as it stands. */
  build(): void;
  flush(): void;
}

const POINTS = 16; // vertices pairs along one ribbon
const SAMPLES = 48; // history kept per ribbon
const MIN_GAP = 1 / 125; // seconds between history samples: frame-rate independent trails
const TELEPORT = 30; // an emitter that jumps this far in one frame starts a fresh trail
const S = 6; // floats per sample: x, y, z, scroll, time, strength

const VERTEX = /* glsl */ `
attribute vec2 aUv; // along 0 (emitter) … 1 (far end), across −1 … 1
attribute float aStrength;
attribute vec3 aTint;
attribute vec3 aTintEnd;

varying vec2 vUv;
varying vec3 vColor;

${FOG_PARS}

void main() {
  vec4 mv = viewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  float depth = max(-mv.z, 0.001);
  float along = aUv.x;
  float fade = (1.0 - along) * (1.0 - along);
  vUv = aUv;
  vColor = mix(aTintEnd, aTint, fade) * (aStrength * fade * (1.0 - fogAmount(depth)) * smoothstep(0.8, 3.0, depth));
}
`;

const FRAGMENT = /* glsl */ `
varying vec2 vUv;
varying vec3 vColor;

void main() {
  float across = max(0.0, 1.0 - vUv.y * vUv.y);
  // a hot thread down the middle of a soft band, and a soft start at the emitter
  float m = across * across * (0.45 + 0.55 * across * across) * smoothstep(0.0, 0.04, vUv.x);
  gl_FragColor = vec4(vColor * m, 0.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function createRibbons(ctx: RenderCtx, specs: RibbonSpec[], renderOrder: number): Ribbons {
  const count = specs.length;
  const verts = count * POINTS * 2;

  const positions = new Float32Array(verts * 3);
  const strengths = new Float32Array(verts);
  const uvs = new Float32Array(verts * 2);
  const tints = new Float32Array(verts * 3);
  const tintEnds = new Float32Array(verts * 3);
  const index: number[] = [];
  const c = new THREE.Color();
  for (let r = 0; r < count; r++) {
    for (let k = 0; k < POINTS; k++) {
      for (let side = 0; side < 2; side++) {
        const v = (r * POINTS + k) * 2 + side;
        uvs[v * 2] = k / (POINTS - 1);
        uvs[v * 2 + 1] = side === 0 ? -1 : 1;
        c.setHex(specs[r].color).multiplyScalar(specs[r].glow).toArray(tints, v * 3);
        c.setHex(specs[r].colorEnd).multiplyScalar(specs[r].glowEnd).toArray(tintEnds, v * 3);
      }
      if (k < POINTS - 1) {
        const a = (r * POINTS + k) * 2;
        index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
      }
    }
  }

  const geo = ctx.own(new THREE.BufferGeometry());
  const positionAttr = new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage);
  const strengthAttr = new THREE.BufferAttribute(strengths, 1).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("position", positionAttr);
  geo.setAttribute("aStrength", strengthAttr);
  geo.setAttribute("aUv", new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute("aTint", new THREE.BufferAttribute(tints, 3));
  geo.setAttribute("aTintEnd", new THREE.BufferAttribute(tintEnds, 3));
  geo.setIndex(index);

  const mat = ctx.own(new THREE.ShaderMaterial({
    uniforms: fogUniforms(),
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    premultipliedAlpha: true,
    fog: true,
  }));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = renderOrder;
  ctx.scene.add(mesh);

  // per ribbon: a ring of history samples, newest at `head`
  const history = new Float32Array(count * SAMPLES * S);
  const head = new Int32Array(count);
  const kept = new Int32Array(count);
  // …and the live end: where the emitter is this very frame
  const live = new Float32Array(count * 5); // x, y, z, strength, span
  // the centre line of the ribbon being built
  const line = new Float32Array(POINTS * 4); // x, y, z (three space), strength

  let now = 0, scroll = 0, pace = 0;

  return {
    advance(simTime, dt, speed) {
      now = simTime;
      scroll += speed * dt;
      pace = speed;
    },

    feed(i, x, y, z, strength, span) {
      const l = i * 5;
      if (kept[i] > 0 && Math.hypot(x - live[l], y - live[l + 1]) > TELEPORT) kept[i] = 0;
      live[l] = x; live[l + 1] = y; live[l + 2] = z; live[l + 3] = strength; live[l + 4] = span;

      const base = i * SAMPLES * S;
      const newest = base + head[i] * S;
      if (kept[i] > 0 && now - history[newest + 4] < MIN_GAP) return;
      head[i] = (head[i] + 1) % SAMPLES;
      if (kept[i] < SAMPLES) kept[i]++;
      const at = base + head[i] * S;
      history[at] = x; history[at + 1] = y; history[at + 2] = z;
      history[at + 3] = scroll; history[at + 4] = now; history[at + 5] = strength;
    },

    build() {
      const cam = ctx.camera.position;
      let any = false;

      for (let i = 0; i < count; i++) {
        const spec = specs[i];
        const l = i * 5;
        const span = live[l + 4];
        const base = i * SAMPLES * S;

        // ── the centre line: walk back through the history, one target age at a time ──
        // (newer end of the segment being interpolated; starts as the live emitter)
        let nx = live[l], ny = live[l + 1], nz = live[l + 2], nt = now, ns = live[l + 3], nScroll = scroll;
        let j = 0; // how many samples back from the newest
        let bright = 0;
        for (let k = 0; k < POINTS; k++) {
          const u = k / (POINTS - 1);
          const age = span * u * Math.sqrt(u); // points crowd toward the emitter, where the curve is tightest
          const when = now - age;
          let x = nx, y = ny, z = nz, s = ns, laidAt = nScroll;
          for (;;) {
            if (j >= kept[i]) {
              // older than anything remembered: the trail runs straight on from the oldest point
              laidAt = nScroll - pace * (nt - when);
              break;
            }
            const at = base + ((head[i] - j + SAMPLES) % SAMPLES) * S;
            const ot = history[at + 4];
            if (ot <= when) {
              const f = nt - ot > 1e-6 ? (nt - when) / (nt - ot) : 0;
              x = nx + (history[at] - nx) * f;
              y = ny + (history[at + 1] - ny) * f;
              z = nz + (history[at + 2] - nz) * f;
              s = ns + (history[at + 5] - ns) * f;
              laidAt = nScroll + (history[at + 3] - nScroll) * f;
              break;
            }
            nx = history[at]; ny = history[at + 1]; nz = history[at + 2];
            nt = ot; ns = history[at + 5]; nScroll = history[at + 3];
            x = nx; y = ny; z = nz; s = ns; laidAt = nScroll;
            j++;
          }
          const o = k * 4;
          line[o] = x;
          line[o + 1] = y;
          line[o + 2] = -(z - (scroll - laidAt) - spec.push * age);
          line[o + 3] = s;
          if (s > bright) bright = s;
        }
        if (bright > 0.003) any = true;

        // ── the strip: each point pushed out sideways, square to the line of sight ──
        for (let k = 0; k < POINTS; k++) {
          const o = k * 4;
          const a = Math.max(0, k - 1) * 4, b = Math.min(POINTS - 1, k + 1) * 4;
          const tx = line[b] - line[a], ty = line[b + 1] - line[a + 1], tz = line[b + 2] - line[a + 2];
          const ex = line[o] - cam.x, ey = line[o + 1] - cam.y, ez = line[o + 2] - cam.z;
          let sx = ty * ez - tz * ey, sy = tz * ex - tx * ez, sz = tx * ey - ty * ex;
          const len = Math.hypot(sx, sy, sz);
          const u = k / (POINTS - 1);
          const half = len > 1e-6 ? (spec.width + (spec.widthEnd - spec.width) * u) * 0.5 / len : 0;
          sx *= half; sy *= half; sz *= half;
          const v = (i * POINTS + k) * 2;
          positions[v * 3] = line[o] - sx;
          positions[v * 3 + 1] = line[o + 1] - sy;
          positions[v * 3 + 2] = line[o + 2] - sz;
          positions[v * 3 + 3] = line[o] + sx;
          positions[v * 3 + 4] = line[o + 1] + sy;
          positions[v * 3 + 5] = line[o + 2] + sz;
          strengths[v] = strengths[v + 1] = line[o + 3];
        }
      }

      mesh.visible = any;
      if (any) {
        positionAttr.needsUpdate = true;
        strengthAttr.needsUpdate = true;
      }
    },

    flush() {
      kept.fill(0);
      head.fill(0);
      live.fill(0);
      scroll = 0;
      mesh.visible = false;
    },
  };
}
