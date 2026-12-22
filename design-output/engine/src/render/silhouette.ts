// silhouette.ts — the outline of a ship as it rolls about its long axis: the title's cursor draws from it.
// Seen from the side with its nose to the right, in one flat colour. Half a turn is enough: the other
// half is the same pictures upside down.
//
// Made once for each ship, one row of pictures a frame (one draw call each, read back without waiting),
// so nobody notices it being made.
import * as THREE from "three";

const COLOUR = "#dfe5da"; // the title's light words
/** One picture, in pixels: three times what the title shows, so it stays sharp on a phone. */
const CELL = { w: 174, h: 138 };
const COLS = 8, ROWS = 12;

export interface Sheet {
  /** Draw it as it is after this much of a whole turn (0…1: flat, seen from above, at 0). */
  draw(c: CanvasRenderingContext2D, turn: number, w: number, h: number): void;
}

const VERT = `
in vec3 position; uniform float row; uniform vec4 fit; // scale x, scale y, middle x, axis y
void main() {
  float i = float(gl_InstanceID % ${COLS}), up = float(gl_InstanceID / ${COLS}) - 1., a = 3.14159265 * (0.5 - (row * ${COLS}. + i) / ${COLS * ROWS}.);
  vec2 p = vec2(-position.z - fit.z, position.x * sin(a) + (position.y - fit.w) * cos(a)) * fit.xy + vec2(0., up * 0.7 / ${CELL.h}.);
  // (each three times, a little higher and lower: that closes the slits at the wings' hinges)
  gl_Position = vec4((i + 0.5 + p.x) / ${COLS}. * 2. - 1., -p.y * 2., 0., 1.); // the first line read is the top one
}`;
const FRAG = "precision mediump float; out vec4 o; void main() { o = vec4(1.); }";

/** points: three corners per triangle, nose to -z, y up. Each next() draws a row; it ends when the sheet is there. */
export function* makeSheet(gl: THREE.WebGLRenderer, points: Float32Array): Generator<void, Sheet> {
  const { w, h } = CELL, W = w * COLS, sheet = document.createElement("canvas"), c = sheet.getContext("2d")!;
  sheet.width = W; sheet.height = h * ROWS;
  let z0 = Infinity, z1 = -Infinity, y0 = Infinity, y1 = -Infinity, r = 0;
  for (let i = 0; i < points.length; i += 3) { z0 = Math.min(z0, points[i + 2]); z1 = Math.max(z1, points[i + 2]); y0 = Math.min(y0, points[i + 1]); y1 = Math.max(y1, points[i + 1]); }
  const axis = (y0 + y1) / 2;
  for (let i = 0; i < points.length; i += 3) r = Math.max(r, Math.hypot(points[i], points[i + 1] - axis));
  const k = Math.min((w - 6) / (z1 - z0), (h - 8) / (2 * r));

  const geo = new THREE.InstancedBufferGeometry(); geo.instanceCount = COLS * 3;
  geo.setAttribute("position", new THREE.BufferAttribute(points, 3));
  const mat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, depthTest: false, depthWrite: false, uniforms: { row: { value: 0 }, fit: { value: new THREE.Vector4(k / w, k / h, -(z0 + z1) / 2, axis) } } });
  const mesh = new THREE.Mesh(geo, mat), scene = new THREE.Scene(), cam = new THREE.Camera(); mesh.frustumCulled = false; scene.add(mesh);
  const to = new THREE.WebGLRenderTarget(W, h, { samples: 4, depthBuffer: false, generateMipmaps: false }), raw = gl.getContext() as WebGL2RenderingContext, was = new THREE.Color();
  const ink = new THREE.Color(COLOUR).getHex(), bgr = ((ink & 255) << 16) | (ink & 0xff00) | (ink >> 16);
  let done = 0, failed = false;
  try {
    for (let row = 0; row < ROWS; row++) {
      mat.uniforms.row.value = row;
      const old = gl.getRenderTarget(), alpha = gl.getClearAlpha(); gl.getClearColor(was);
      gl.setRenderTarget(to); gl.setClearColor(0, 0); gl.clear(); gl.render(scene, cam);
      gl.setRenderTarget(old); gl.setClearColor(was, alpha);
      const px = new Uint8Array(W * h * 4);
      gl.readRenderTargetPixelsAsync(to, 0, 0, W, h, px).then(() => {
        const q = new Uint32Array(px.buffer); for (let i = 0; i < q.length; i++) q[i] = (q[i] & 0xff000000) | bgr;
        c.putImageData(new ImageData(new Uint8ClampedArray(px.buffer), W, h), 0, row * h); done++;
      }, () => { failed = true; });
      raw.bindBuffer(raw.PIXEL_PACK_BUFFER, null); // whoever reads next has its own place for it
      yield;
    }
    while (done < ROWS) { if (failed) throw new Error("silhouette: could not read it back"); yield; }
  } finally { geo.dispose(); mat.dispose(); to.dispose(); }
  const N = COLS * ROWS;
  return {
    draw(c, turn, W, H) {
      const i = Math.floor((turn - Math.floor(turn)) * 2 * N) % (2 * N), j = i % N;
      c.save(); if (i >= N) { c.translate(0, H); c.scale(1, -1); }
      c.imageSmoothingQuality = "high";
      c.drawImage(sheet, (j % COLS) * w, Math.floor(j / COLS) * h, w, h, 0, 0, W, H); c.restore();
    },
  };
}
