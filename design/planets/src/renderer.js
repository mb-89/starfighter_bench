// WebGL2 renderer for planet systems: one full-tile triangle per view (the
// shader ray-traces everything), plus point sprites for belts.

import { fragSource, VERT, BELT_VERT, BELT_FRAG, K, NB, PARTS } from "./shader.js";
const RUN = new Set(PARTS.filter((p) => p.run).map((p) => p.id));
import { packBody, stateAt, starColor, rng, mulT, tiltMatrix } from "./planet.js";

// Shaders compile in the background where the browser can (KHR_parallel_shader_compile):
// a big fragment shader can take seconds on some drivers (D3D's compiler above all),
// and asking for its status at once would freeze the page for that long.
function startCompile(gl, vs, fs) {
  const mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const p = gl.createProgram();
  const v = mk(gl.VERTEX_SHADER, vs), f = mk(gl.FRAGMENT_SHADER, fs);
  gl.attachShader(p, v);
  gl.attachShader(p, f);
  gl.bindAttribLocation(p, 0, "aPos");
  gl.bindAttribLocation(p, 0, "aOrb");
  gl.bindAttribLocation(p, 1, "aMisc");
  gl.linkProgram(p);
  return { p, v, f, fs, t0: performance.now(), state: "compiling" };
}
function finishCompile(gl, e) {
  if (!gl.getProgramParameter(e.p, gl.LINK_STATUS)) {
    const log = gl.getShaderInfoLog(e.f) || gl.getProgramInfoLog(e.p) || "link failed";
    const lines = e.fs.split("\n");
    const m = /ERROR: \d+:(\d+)/.exec(log);
    const at = m ? lines.slice(Math.max(0, +m[1] - 3), +m[1] + 2).join("\n") : "";
    e.state = "error";
    e.err = log + (at ? "\n" + at : "");
    return;
  }
  const loc = {};
  const n = gl.getProgramParameter(e.p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const u = gl.getActiveUniform(e.p, i);
    loc[u.name.replace(/\[0\]$/, "")] = gl.getUniformLocation(e.p, u.name);
  }
  e.loc = loc;
  e.state = "ready";
  e.ms = performance.now() - e.t0;
}

// GPU time of a stretch of draws (EXT_disjoint_timer_query_webgl2); results come
// back a frame or two later. Where the browser does not offer it, null.
class GpuTimer {
  constructor(gl) {
    this.gl = gl;
    this.ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
    this.open = [];
  }
  begin(tag) {
    if (!this.ext || this.cur) return;
    const q = this.gl.createQuery();
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, q);
    this.cur = { q, tag };
  }
  end() {
    if (!this.cur) return;
    this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
    this.open.push(this.cur);
    this.cur = null;
  }
  // finished queries: [{tag, ms}]
  poll() {
    const gl = this.gl, out = [];
    if (!this.ext) return out;
    const lost = gl.getParameter(this.ext.GPU_DISJOINT_EXT);
    while (this.open.length) {
      const { q, tag } = this.open[0];
      if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;
      const ns = gl.getQueryParameter(q, gl.QUERY_RESULT);
      gl.deleteQuery(q);
      this.open.shift();
      out.push({ tag, ms: lost ? null : ns / 1e6 });
    }
    return out;
  }
}

export class PlanetRenderer {
  constructor(gl) {
    this.gl = gl;
    this.progs = {};
    this.par = gl.getExtension("KHR_parallel_shader_compile");
    this.timer = new GpuTimer(gl);
    this.tri = gl.createVertexArray();
    gl.bindVertexArray(this.tri);
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
  }
  // a program: kind (rock, gas, star, measure, belt) and the parts switched off
  static key(kind, off = []) { return off.length ? `${kind}/${[...off].sort().join(",")}` : kind; }
  request(key) {
    if (this.progs[key]) return this.progs[key];
    const gl = this.gl;
    const [kind, offs] = key.split("/");
    const off = offs ? offs.split(",") : [];
    const e = kind === "belt" ? startCompile(gl, BELT_VERT, BELT_FRAG)
      : startCompile(gl, VERT, fragSource({ gas: kind === "gas", star: kind === "star", measure: kind === "measure", off }));
    e.key = key;
    this.progs[key] = e;
    if (!this.par) finishCompile(gl, e); // no background compile here: this blocks once
    return e;
  }
  // call once a frame: finishes the programs the driver is done with
  poll() {
    const gl = this.gl;
    for (const e of Object.values(this.progs)) {
      if (e.state !== "compiling") continue;
      if (this.par && !gl.getProgramParameter(e.p, this.par.COMPLETION_STATUS_KHR)) continue;
      finishCompile(gl, e);
    }
  }
  pending() { return Object.values(this.progs).filter((e) => e.state === "compiling").map((e) => e.key); }
  // resolves when the program is ready (or rejects with the compile log)
  ready(key) {
    const e = this.request(key);
    return new Promise((res, rej) => {
      const tick = () => {
        this.poll();
        if (e.state === "ready") res(e);
        else if (e.state === "error") rej(new Error(e.err));
        else setTimeout(tick, 30);
      };
      tick();
    });
  }
  prog(key) {
    const e = this.request(key);
    if (e.state === "compiling") this.poll();
    if (e.state === "error") throw new Error(e.err);
    return e.state === "ready" ? e : null;
  }

  // turn a resolved system into GPU state: body parameters (with the sea level
  // measured so that `sea: 0.66` really covers 66 % of the surface) and belts
  prepare(sys) {
    const gl = this.gl;
    const bodies = [sys.planet, ...sys.moons];
    const uB = new Float32Array(NB * K * 4);
    bodies.forEach((b, i) => packBody(b, uB, i * K * 4, 0));
    const rockIdx = bodies.map((b, i) => (b.body === "rock" ? i : -1)).filter((i) => i >= 0);
    // (the measuring shader is the rock one; the planet's own kind does not matter for it)
    if (rockIdx.length) {
      const m = this.prog("measure");
      if (!m) throw new Error("prepare() before the measuring shader is ready");
      if (!this.fbo) {
        this.fbo = gl.createFramebuffer();
        this.fboTex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, this.fboTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 128, 64, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.fboTex, 0);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      gl.viewport(0, 0, 128, 64);
      gl.disable(gl.SCISSOR_TEST);
      gl.disable(gl.BLEND);
      gl.useProgram(m.p);
      gl.uniform4fv(m.loc.uB, uB);
      const px = new Uint8Array(128 * 64 * 4);
      for (const i of rockIdx) {
        gl.uniform1i(m.loc.uMeasureBody, i);
        gl.bindVertexArray(this.tri);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.readPixels(0, 0, 128, 64, gl.RGBA, gl.UNSIGNED_BYTE, px);
        const vals = new Float32Array(128 * 64);
        for (let k = 0; k < vals.length; k++) vals[k] = ((px[k * 4] * 256 + px[k * 4 + 1]) / 65535 - 0.5) / 0.2;
        vals.sort();
        const b = bodies[i];
        // no liquid: the level still splits low ground from high (30 % low)
        const q = b.sea > 0 ? b.sea : 0.3;
        const seaT = vals[Math.min(vals.length - 1, Math.floor(q * vals.length))];
        packBody(b, uB, i * K * 4, seaT);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    const belts = sys.belts.map((bt) => this.makeBelt(sys, bt));
    return { sys, uB, belts, n: bodies.length, kind: sys.planet.body, sun: starColor(sys.star.temp) };
  }

  makeBelt(sys, bt) {
    const gl = this.gl;
    const r = rng(bt.seed * 7 + 1);
    const n = bt.count;
    const orb = new Float32Array(n * 4), misc = new Float32Array(n * 4);
    const gauss = () => (r() + r() + r() + r() - 2) / 2;
    for (let i = 0; i < n; i++) {
      let rad, ang, inc, y = 0;
      // sizes: a power law, many small and few big
      const size = bt.size * Math.min(Math.pow(1 - r() * 0.98, -1 / 1.8), 5);
      if (bt.arc) {
        // the debris of a broken moon: spread along its orbit, ahead and behind
        const m = bt.arc;
        rad = m.dist * (1 + gauss() * 0.035);
        const side = r() < 0.5 ? -1 : 1;
        ang = m.phase + side * (0.08 + Math.pow(r(), 2.2) * 1.6) + gauss() * 0.05;
        inc = m.incl + gauss() * 0.02;
        y = gauss() * m.size * 0.5;
      } else {
        rad = bt.inner + (bt.outer - bt.inner) * (0.5 + gauss() * 0.45);
        ang = r() * Math.PI * 2;
        inc = gauss() * bt.thick;
      }
      orb.set([rad, ang, inc, size], i * 4);
      misc.set([r(), r() * Math.PI * 2, y, 0], i * 4);
    }
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    for (const [loc, data] of [[0, orb], [1, misc]]) {
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 0, 0);
    }
    gl.bindVertexArray(null);
    return { vao, n };
  }

  // rect: [x, y, w, h] in device pixels, y from the bottom; cam: {pos, fwd, right, up, tanHalf}
  // opt: off (parts switched off), lod (>1 coarser), clip ([x, y, w, h]: draw only
  // these pixels of rect, for drawing a view in strips), exposure, stars.
  // Returns false while the program is still compiling.
  draw(g, rect, t, cam, opt = {}) {
    const gl = this.gl;
    const { sys } = g;
    const off = opt.off || [];
    const run = (id) => !off.includes(id);
    const pr = this.prog(PlanetRenderer.key(g.kind, off.filter((id) => !RUN.has(id))));
    if (!pr) return false;
    const st = stateAt(sys, t);
    const L = pr.loc;
    gl.viewport(...rect);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(...(opt.clip || rect));
    gl.disable(gl.BLEND);
    gl.useProgram(pr.p);
    gl.uniform4f(L.uRect, ...rect);
    gl.uniform3f(L.uCam, ...cam.pos);
    gl.uniform3f(L.uCamF, ...cam.fwd);
    gl.uniform3f(L.uCamR, ...cam.right);
    gl.uniform3f(L.uCamU, ...cam.up);
    gl.uniform1f(L.uTanHalf, cam.tanHalf);
    gl.uniform3f(L.uSun, ...cam.sun);
    gl.uniform3f(L.uSunCol, ...g.sun);
    gl.uniform1f(L.uSunAng, sys.star.size);
    gl.uniform1f(L.uT, t);
    gl.uniform1f(L.uLod, opt.lod ?? 1);
    gl.uniform1f(L.uExposure, opt.exposure ?? sys.view.exposure);
    gl.uniform1f(L.uStars, opt.stars ?? sys.view.stars ?? 1);
    gl.uniform1i(L.uStarSys, sys.star.system ? 1 : 0);
    gl.uniformMatrix3fv(L.uTilt, false, st.M);
    gl.uniform4fv(L.uB, g.uB);
    const pos = new Float32Array(NB * 4);
    st.pos.forEach((p, i) => pos.set(p, i * 4));
    gl.uniform4fv(L.uPos, pos);
    const spin = new Float32Array(NB);
    st.spin.forEach((s, i) => (spin[i] = s));
    gl.uniform1fv(L.uSpin, spin);
    gl.uniform1i(L.uN, run("MOONS") ? g.n : 1);
    const R = run("RINGS") ? sys.ring : null;
    gl.uniform4f(L.uRing, R ? R.inner : 0, R ? R.outer : 0, R ? R.opacity : 0, R ? R.seed : 0);
    gl.uniform4f(L.uRingCol, ...(R ? R.rgb : [0, 0, 0]), R ? R.spokes : 0);
    const gaps = new Float32Array(24);
    (R?.gaps || []).forEach((gp, i) => gaps.set(gp, i * 4));
    gl.uniform4fv(L.uGap, gaps);
    gl.uniform1i(L.uGapN, R ? R.gaps.length : 0);
    const s1 = new Float32Array(32), s2 = new Float32Array(32);
    sys.storms.forEach((s, i) => { s1.set([s.lat, s.lon, s.size, s.spin], i * 4); s2.set([...s.rgb, s.kind], i * 4); });
    gl.uniform4fv(L.uStorm, s1);
    gl.uniform4fv(L.uStormCol, s2);
    gl.uniform1i(L.uStormN, run("STORMS") ? sys.storms.length : 0);
    gl.bindVertexArray(this.tri);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const bp = g.belts.length && run("BELTS") ? this.prog("belt") : null;
    if (bp) {
      const B = bp.loc;
      gl.useProgram(bp.p);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform4f(B.uRect, ...rect);
      gl.uniform3f(B.uCam, ...cam.pos);
      gl.uniform3f(B.uCamF, ...cam.fwd);
      gl.uniform3f(B.uCamR, ...cam.right);
      gl.uniform3f(B.uCamU, ...cam.up);
      gl.uniform1f(B.uTanHalf, cam.tanHalf);
      gl.uniform1f(B.uT, t);
      gl.uniform1f(B.uP0, sys.P0);
      gl.uniformMatrix3fv(B.uTilt, false, st.M);
      gl.uniform3f(B.uSun, ...cam.sun);
      gl.uniform3f(B.uSunCol, ...g.sun);
      gl.uniform1f(B.uExposure, opt.exposure ?? sys.view.exposure);
      gl.uniform4f(B.uPos0, 0, 0, 0, 1);
      gl.uniform1i(B.uStarSys, sys.star.system ? 1 : 0);
      for (const bt of g.belts) {
        gl.bindVertexArray(bt.vao);
        gl.drawArrays(gl.POINTS, 0, bt.n);
      }
      gl.disable(gl.BLEND);
    }
    gl.bindVertexArray(null);
    return true;
  }
}

// a camera orbiting a target: yaw/pitch in degrees, distance in planet radii
export function orbitCamera(view, aspect) {
  const d = Math.PI / 180;
  const y = view.yaw * d, p = view.pitch * d;
  const tgt = view.target || [0, 0, 0];
  const pos = [tgt[0] + view.dist * Math.cos(p) * Math.sin(y), tgt[1] + view.dist * Math.sin(p), tgt[2] + view.dist * Math.cos(p) * Math.cos(y)];
  const norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  let fwd = norm([tgt[0] - pos[0], tgt[1] - pos[1], tgt[2] - pos[2]]);
  let right = norm(cross(fwd, [0, 1, 0]));
  let up = cross(right, fwd);
  if (view.aim) {
    // look away from the target: [right, up] in degrees (e.g. toward the horizon from low orbit)
    const ax = view.aim[0] * d, ay = view.aim[1] * d;
    fwd = norm(fwd.map((f, i) => f * Math.cos(ax) * Math.cos(ay) + right[i] * Math.sin(ax) * Math.cos(ay) + up[i] * Math.sin(ay)));
    right = norm(cross(fwd, up));
    up = cross(right, fwd);
  }
  // roll (a Dutch angle) if asked
  const r = (view.roll || 0) * d;
  const R2 = right.map((x, i) => x * Math.cos(r) + up[i] * Math.sin(r));
  const U2 = up.map((x, i) => x * Math.cos(r) - right[i] * Math.sin(r));
  const sy = view.sun[0] * d, sp = view.sun[1] * d;
  // the sun's direction is given relative to the camera's yaw, so a view keeps its lighting
  const sun = norm([Math.cos(sp) * Math.sin(y + sy), Math.sin(sp), Math.cos(sp) * Math.cos(y + sy)]);
  return { pos, fwd, right: R2, up: U2, tanHalf: Math.tan((view.fov * d) / 2), sun, aspect };
}
export { tiltMatrix, mulT };
