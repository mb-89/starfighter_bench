// The gallery: every example drawn from its spec, moving in real time.
// One WebGL context renders each view and copies it into that view's canvas.
//
// Nothing here may hold the GPU or the page for long: shaders compile in the
// background, and views are drawn in strips, as many rows a frame as fit a
// time budget (measured as we go), so a slow GPU gets a slower picture, not a
// frozen page or a driver reset.

import { PlanetRenderer, orbitCamera } from "./renderer.js";
import { resolve, stateAt } from "./planet.js";
import { EXAMPLES } from "./examples.js";
import { PARTS } from "./shader.js";

const qs = new URLSearchParams(location.search);
const clock = { t: +(qs.get("t") ?? 30), speed: +(qs.get("speed") ?? 0.6), paused: qs.has("still") };
const statusEl = document.getElementById("status");
const errEl = document.getElementById("fail");
const fail = (msg) => { errEl.hidden = false; errEl.textContent = msg; };

const glc = document.createElement("canvas");
const gl = glc.getContext("webgl2", { antialias: false, alpha: false, preserveDrawingBuffer: false, powerPreference: "high-performance" });
if (!gl) fail("This browser gave the page no WebGL2 context, so nothing can be drawn.");
let lost = false;
glc.addEventListener("webglcontextlost", (e) => {
  e.preventDefault();
  lost = true;
  fail("The GPU reset this page's WebGL (a draw ran too long, or the driver gave up). Reload the page to try again; the status line above says how far it got.");
});
const R = gl && new PlanetRenderer(gl);
const BUDGET_MS = 10;          // GPU time a frame may spend on planets

// spec as text: strip what the renderer adds, keep the owner's input readable
const SHOW = (s) => {
  const { name, note, view, ...rest } = s;
  return JSON.stringify(rest, null, 1).replace(/\n\s*/g, " ").replace(/\[ /g, "[").replace(/ \]/g, "]").replace(/\{ /g, "{").replace(/ \}/g, "}");
};

function build(spec) {
  const sys = resolve(spec);
  return { spec, sys, g: R.prepare(sys) };
}

function cameraFor(item, w, h, t) {
  const v = { ...item.sys.view, ...(item.drag || {}) };
  let yaw = v.yaw;
  if (v.follow) {
    const st = stateAt(item.sys, t);
    const p = st.pos[v.follow];
    v.target = [p[0], p[1], p[2]];
    yaw += Math.atan2(p[0], p[2]) * 180 / Math.PI;
  }
  const cam = orbitCamera({ ...v, yaw }, w / h);
  // the star stays put in the world when you drag the camera
  cam.sun = orbitCamera({ ...item.sys.view, yaw: item.sys.view.yaw }, 1).sun;
  return cam;
}

function sizeCanvas(c, scale) {
  const r = c.getBoundingClientRect();
  const dpr = Math.min(devicePixelRatio || 1, 2) * scale;
  const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
}
function fitGL(w, h) {
  if (glc.width < w || glc.height < h) { glc.width = Math.max(glc.width, w); glc.height = Math.max(glc.height, h); }
}

// ---------------------------------------------------------------- drawing in strips
// A view: a canvas, an item, the options it is drawn with. One pass draws the
// whole view at one moment t, top to bottom, over as many frames as it needs.
const perf = { nsPx: null, gpu: !!R?.timer.ext, par: !!R?.par, samples: 0 };
function newView(canvas, item) { return { canvas, item, row: 0, t: 0, cam: null, opt: { off: [], lod: 1 }, scale: 1, passMs: null, passStart: 0, passes: 0 }; }

// the parts off that can be drawn now: the wanted set if its shader is ready, else the last one drawn
function usableOff(v) {
  const want = v.opt.off;
  const key = PlanetRenderer.key(v.item.g.kind, want.filter((id) => !PARTS.find((p) => p.id === id).run));
  const e = R.request(key);
  if (e.state === "ready") v.drawnOff = want;
  if (e.state === "error") { fail("A shader variant failed to compile:\n" + e.err); v.opt.off = v.drawnOff || []; }
  return v.drawnOff ?? (e.state === "ready" ? want : null);
}

// draw up to maxPx pixels of view v; returns the pixels drawn
function drawStrip(v, maxPx) {
  const c = v.canvas;
  if (v.row === 0) {
    sizeCanvas(c, v.scale);
    v.t = clock.t;
    v.cam = cameraFor(v.item, c.width, c.height, v.t);
    v.passStart = performance.now();
  }
  const w = c.width, h = c.height;
  fitGL(w, h);
  const off = usableOff(v);
  if (!off) return 0;
  const rows = Math.max(1, Math.min(h - v.row, Math.floor(maxPx / w)));
  const y = glc.height - v.row - rows;
  const ok = R.draw(v.item.g, [0, glc.height - h, w, h], v.t, v.cam, { ...v.opt, off, clip: [0, y, w, rows] });
  if (!ok) return 0;
  c.getContext("2d").drawImage(glc, 0, v.row, w, rows, 0, v.row, w, rows);
  v.row += rows;
  if (v.row >= h) { v.row = 0; v.passes++; v.passFrames = 0; }
  return w * rows;
}

// whole view at once (for checks and measuring): no strips
function drawWhole(v, t) {
  const c = v.canvas;
  sizeCanvas(c, v.scale);
  fitGL(c.width, c.height);
  const ok = R.draw(v.item.g, [0, glc.height - c.height, c.width, c.height], t, cameraFor(v.item, c.width, c.height, t), v.opt);
  if (ok) c.getContext("2d").drawImage(glc, 0, 0, c.width, c.height, 0, 0, c.width, c.height);
  return ok;
}

// ---------------------------------------------------------------- gallery
const grid = document.getElementById("grid");
const items = EXAMPLES.map((spec, i) => {
  const el = document.createElement("figure");
  el.className = "tile";
  el.innerHTML = `<canvas></canvas><figcaption><b></b> <span></span><code></code></figcaption>`;
  el.querySelector("b").textContent = spec.name;
  el.querySelector("span").textContent = spec.note;
  el.querySelector("code").textContent = SHOW(spec);
  grid.appendChild(el);
  const item = { el, canvas: el.querySelector("canvas"), i, spec, g: null };
  item.view = newView(item.canvas, item);
  item.canvas.addEventListener("click", () => item.g && openFocus(item));
  return item;
});

// ---------------------------------------------------------------- focus view
const focus = document.getElementById("focus");
const fc = focus.querySelector("canvas");
const ta = focus.querySelector("textarea");
const err = focus.querySelector(".err");
let cur = null;       // the focused item (a copy, edited live)
let fview = null;     // its view
function openFocus(item) {
  cur = { ...item, drag: null };
  fview = newView(fc, cur);
  fview.opt = { off: [...(focusOpt.off)], lod: focusOpt.lod };
  fview.scale = focusOpt.scale;
  focus.hidden = false;
  focus.querySelector("h2").textContent = item.spec.name;
  focus.querySelector("p").textContent = item.spec.note;
  ta.value = JSON.stringify(item.spec, null, 2);
  err.textContent = "";
  drawParts();
}
const closeFocus = () => { focus.hidden = true; cur = null; fview = null; };
focus.querySelector(".close").onclick = closeFocus;
addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeFocus();
  if (e.key === " " && e.target.tagName !== "TEXTAREA") { clock.paused = !clock.paused; e.preventDefault(); }
});
const readSpec = (t) => JSON.parse(t);
let editT = 0;
ta.addEventListener("input", () => {
  clearTimeout(editT);
  editT = setTimeout(() => {
    try {
      const it = build(readSpec(ta.value));
      Object.assign(cur, it);
      fview.row = 0;
      err.textContent = "";
    } catch (e) { err.textContent = String(e.message || e).split("\n")[0]; }
  }, 350);
});
focus.querySelector(".seed").onclick = (e) => {
  try {
    const spec = readSpec(ta.value);
    spec.seed = (spec.seed || 0) + (e.shiftKey ? -1 : 1);
    ta.value = JSON.stringify(spec, null, 2);
    ta.dispatchEvent(new Event("input"));
  } catch {}
};
const sp = focus.querySelector(".speed");
const spv = focus.querySelector(".speedv");
sp.value = Math.log10(clock.speed);
const showSpeed = () => (spv.textContent = clock.speed < 1 ? `${(clock.speed * 60).toFixed(0)} min/s` : `${clock.speed.toFixed(1)} h/s`);
showSpeed();
sp.oninput = () => { clock.speed = Math.pow(10, +sp.value); showSpeed(); };
focus.querySelector(".pause").onclick = () => (clock.paused = !clock.paused);
let drag = null;
fc.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY, v: { ...cur.sys.view, ...(cur.drag || {}) } }; fc.setPointerCapture(e.pointerId); });
fc.addEventListener("pointermove", (e) => {
  if (!drag || !cur) return;
  cur.drag = { ...(cur.drag || {}), yaw: drag.v.yaw - (e.clientX - drag.x) * 0.3, pitch: Math.max(-85, Math.min(85, drag.v.pitch + (e.clientY - drag.y) * 0.3)) };
});
fc.addEventListener("pointerup", () => (drag = null));
fc.addEventListener("wheel", (e) => {
  if (!cur) return;
  e.preventDefault();
  const v = { ...cur.sys.view, ...(cur.drag || {}) };
  const minD = v.follow ? cur.sys.moons[v.follow - 1].size * 1.02 : 1.02;
  cur.drag = { ...(cur.drag || {}), dist: Math.max(minD, minD + (v.dist - minD) * Math.exp(e.deltaY * 0.001)) };
}, { passive: false });

// ---------------------------------------------------------------- cost panel
// Every part can be switched off (its shader is compiled without it). "Measure"
// times the view with each part off in turn: the difference is what it costs.
const focusOpt = { off: [], lod: 1, scale: 1 };
const partsEl = focus.querySelector(".parts");
const costEl = focus.querySelector(".cost");
const kindsOf = (it) => new Set([it.g.kind, ...(it.sys.moons.length ? ["rock"] : [])]);
const partsFor = (it) => { const k = kindsOf(it); return PARTS.filter((p) => p.kind.split(" ").some((x) => k.has(x))); };
let lastMeasure = null;
function drawParts() {
  if (!cur) return;
  const res = lastMeasure && lastMeasure.name === cur.spec.name ? lastMeasure : null;
  const max = res ? Math.max(...Object.values(res.save), 0.001) : 1;
  partsEl.innerHTML = "";
  for (const p of partsFor(cur)) {
    const row = document.createElement("label");
    row.className = "part";
    const on = !fview.opt.off.includes(p.id);
    const ms = res?.save[p.id];
    row.innerHTML = `<input type="checkbox"><span class="pn"></span><span class="bar"><i></i></span><span class="pm"></span>`;
    row.querySelector("input").checked = on;
    row.querySelector(".pn").textContent = p.label;
    row.title = p.note || "";
    if (ms != null) {
      row.querySelector("i").style.width = `${Math.max(0, ms / max) * 100}%`;
      row.querySelector(".pm").textContent = `${ms.toFixed(ms < 1 ? 2 : 1)} ms`;
    }
    row.querySelector("input").onchange = (e) => {
      const off = new Set(fview.opt.off);
      if (e.target.checked) off.delete(p.id); else off.add(p.id);
      fview.opt.off = focusOpt.off = [...off];
      fview.row = 0;
    };
    partsEl.appendChild(row);
  }
  if (res) {
    const row = document.createElement("div");
    row.className = "part core";
    row.innerHTML = `<span></span><span class="pn">Everything off (the frame)</span><span class="bar"><i></i></span><span class="pm"></span>`;
    row.querySelector("i").style.width = `${Math.min(1, res.core / max) * 100}%`;
    row.querySelector(".pm").textContent = `${res.core.toFixed(1)} ms`;
    partsEl.appendChild(row);
  }
}
focus.querySelector(".res").onchange = (e) => { focusOpt.scale = fview.scale = +e.target.value; fview.row = 0; };
focus.querySelector(".lod").onchange = (e) => { focusOpt.lod = fview.opt.lod = +e.target.value; fview.row = 0; };
focus.querySelector(".all").onclick = () => { fview.opt.off = focusOpt.off = []; fview.row = 0; drawParts(); };
focus.querySelector(".measure").onclick = async (e) => {
  e.target.disabled = true;
  try {
    lastMeasure = await measure(cur, fview, (s) => (costEl.textContent = s));
    drawParts();
  } catch (x) { costEl.textContent = "Measuring failed: " + String(x.message || x).split("\n")[0]; }
  e.target.disabled = false;
};

const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

// Times the view with each part off. The draws are made smaller than the view
// if needed (cost goes with the pixels) and scaled back up to the view's size.
async function measure(item, v, say) {
  const parts = partsFor(item);
  const base = v.opt.off;
  const kind = item.g.kind;
  const variants = [{ id: "_base", off: base }, ...parts.filter((p) => !base.includes(p.id)).map((p) => ({ id: p.id, off: [...base, p.id] })), { id: "_core", off: parts.map((p) => p.id) }];
  const keyOf = (off) => PlanetRenderer.key(kind, off.filter((id) => !PARTS.find((p) => p.id === id).run));
  const keys = [...new Set(variants.map((x) => keyOf(x.off)))];
  keys.forEach((k) => R.request(k));
  for (;;) {
    R.poll();
    const left = keys.filter((k) => R.progs[k].state === "compiling").length;
    const bad = keys.find((k) => R.progs[k].state === "error");
    if (bad) throw new Error(R.progs[bad].err);
    if (!left) break;
    say(`Compiling ${left} of ${keys.length} shader variants…`);
    await new Promise((r) => setTimeout(r, 50));
  }
  // size: full view if one draw fits in ~25 ms, else smaller
  const W = v.canvas.width, H = v.canvas.height;
  const est = (perf.nsPx ?? 50) * W * H / 1e6;
  const k = Math.min(1, Math.sqrt(25 / Math.max(est, 1e-3)));
  const w = Math.max(64, Math.round(W * k)), h = Math.max(40, Math.round(H * k));
  fitGL(w, h);
  const t = clock.t, cam = cameraFor(item, w, h, t);
  const rect = [0, glc.height - h, w, h];
  const times = Object.fromEntries(variants.map((x) => [x.id, []]));
  const ROUNDS = 5;
  for (const x of variants) { R.draw(item.g, rect, t, cam, { ...v.opt, off: x.off }); sync(); }   // warm up
  for (let r = 0; r < ROUNDS; r++) {
    say(`Timing round ${r + 1} of ${ROUNDS} at ${w}×${h}…`);
    await nextFrame();
    for (const x of variants) {
      const t0 = performance.now();
      R.draw(item.g, rect, t, cam, { ...v.opt, off: x.off });
      sync();
      times[x.id].push(performance.now() - t0);
    }
  }
  const scale = (W * H) / (w * h);
  const m = Object.fromEntries(Object.entries(times).map(([id, a]) => [id, median(a) * scale]));
  const save = {};
  for (const x of variants.slice(1, -1)) save[x.id] = Math.max(0, m._base - m[x.id]);
  const res = { name: item.spec.name, w: W, h: H, measuredAt: [w, h], base: m._base, core: m._core, save, nsPx: (m._base * 1e6) / (W * H) };
  say(`This view, ${W}×${H} px: ${res.base.toFixed(1)} ms a frame on this GPU (${res.nsPx.toFixed(0)} ns a pixel). Bars: what switching each part off saves.`);
  return res;
}

// ---------------------------------------------------------------- loop
let rr = 0, lastFrame = performance.now(), pendingPx = [];
function frame(now) {
  if (lost) return;
  const dt = Math.min((now - lastFrame) / 1000, 0.1);
  lastFrame = now;
  if (!clock.paused) clock.t += dt * clock.speed;
  R.poll();
  for (const q of R.timer.poll()) {
    const px = pendingPx.shift();
    if (px && q.ms != null) learn(q.ms, px);
  }
  // the pixels this frame may draw: the budget over the measured cost, grown gently
  let budget = perf.nsPx ? (BUDGET_MS * 1e6) / perf.nsPx : 4096;
  budget = Math.min(budget, (perf.lastPx || 4096) * 2);
  let drawn = 0;
  const t0 = performance.now();
  R.timer.begin("frame");
  if (fview && !focus.hidden) {
    while (drawn < budget) {
      const n = drawStrip(fview, budget - drawn);
      if (!n) break;
      drawn += n;
      if (fview.row === 0) break;          // one pass a frame at most
    }
  } else {
    const vis = items.filter((it) => { if (!it.g) return false; const r = it.canvas.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; });
    for (let k = 0; vis.length && k < vis.length * 2 && drawn < budget; k++) {
      const it = vis[rr % vis.length];
      const n = drawStrip(it.view, budget - drawn);
      drawn += n;
      if (it.view.row === 0 || !n) rr++;   // finished a pass (or cannot draw yet): next tile
    }
  }
  R.timer.end();
  if (drawn) {
    perf.lastPx = drawn;
    if (R.timer.ext) pendingPx.push(drawn);
    else { sync(); learn(performance.now() - t0, drawn); }
  } else if (R.timer.ext) pendingPx.push(0);
  showStatus();
  requestAnimationFrame(frame);
}
function learn(ms, px) {
  const ns = (ms * 1e6) / px;
  perf.nsPx = perf.nsPx == null ? ns : perf.nsPx * 0.85 + ns * 0.15;
  perf.samples++;
}

// what the page is doing, in one line: compiles, cost, how it times
let statusT = 0;
function showStatus() {
  const now = performance.now();
  if (now - statusT < 250) return;
  statusT = now;
  const parts = [];
  const progs = Object.values(R.progs);
  const comp = progs.filter((e) => e.state === "compiling");
  if (comp.length) parts.push(`compiling ${comp.map((e) => e.key.split("/")[0]).join(", ")} (${((now - Math.min(...comp.map((e) => e.t0))) / 1000).toFixed(0)} s)`);
  const done = progs.filter((e) => e.state === "ready" && !e.key.includes("/"));
  if (done.length) parts.push("compiled " + done.map((e) => `${e.key} ${(e.ms / 1000).toFixed(1)} s`).join(", "));
  if (perf.nsPx) {
    const fhd = (perf.nsPx * 1920 * 1080) / 1e6;
    parts.push(`${perf.nsPx.toFixed(0)} ns a pixel (${perf.gpu ? "GPU timer" : "wall clock"}); a full 1920×1080 frame of this would take ${fhd.toFixed(0)} ms`);
  }
  if (fview && !focus.hidden) {
    const px = fview.canvas.width * fview.canvas.height;
    const ms = perf.nsPx ? (perf.nsPx * px) / 1e6 : 0;
    costEl.dataset.live = `${fview.canvas.width}×${fview.canvas.height} px, about ${ms.toFixed(1)} ms of GPU a frame${ms > BUDGET_MS ? `, so drawn in strips over ${Math.ceil(ms / BUDGET_MS)} frames` : ""}`;
    focus.querySelector(".live").textContent = costEl.dataset.live;
  }
  statusEl.textContent = parts.join(" · ") || "starting…";
}

// ---------------------------------------------------------------- start
async function start() {
  if (!R) return;
  statusEl.textContent = `starting: background compile ${perf.par ? "yes" : "no (the first compile may pause the page)"}, GPU timer ${perf.gpu ? "yes" : "no"}`;
  await nextFrame();                          // let the page paint first
  const kinds = [...new Set(items.map((it) => resolve(it.spec).planet.body))];
  for (const k of ["measure", ...kinds, "belt"]) R.request(k);
  try { await R.ready("measure"); } catch (e) { fail("The planet shader failed to compile:\n" + e.message); return; }
  for (const it of items) {
    try { Object.assign(it, build(it.spec)); } catch (e) { fail(`${it.spec.name}: ${e.message}`); }
    await nextFrame();
  }
  if (!qs.has("still")) requestAnimationFrame(frame);
  else showStatus();
  try {
    await Promise.all([...kinds, "belt"].map((k) => R.ready(k)));
  } catch (e) { fail("A shader failed to compile:\n" + e.message); return; }
  // for headless checks: render whole views at hour t, measure a view
  window.__planets = {
    items, clock, build, perf,
    renderAll(t) { for (const it of items) drawWhole(it.view, t ?? clock.t); gl.finish(); },
    renderOne(i, t) { drawWhole(items[i].view, t ?? clock.t); gl.finish(); },
    focus(i) { openFocus(items[i]); drawWhole(fview, clock.t); gl.finish(); },
    async measure(i, w, h) {
      openFocus(items[i]);
      fc.width = w; fc.height = h;
      return measure(cur, { ...fview, canvas: { width: w, height: h } }, () => {});
    },
  };
  showStatus();
}
start();
