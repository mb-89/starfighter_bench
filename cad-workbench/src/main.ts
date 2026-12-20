// main.ts — the CAD workbench: a parametric model (a JS file in models/) built
// with real CAD, shown in 3D and flat views, changed by sliders and by
// dragging parts and sketch handles.
//
// Made for a person and an agent working together. The person plays with it;
// everything they do lands in the artifact's db, so the agent can read it:
//   state/current      model, every value, what differs from the defaults,
//                      view, selected part, pose, build time and errors
//   log/<model>        the last 200 changes (which number, from, to, how)
//   params/<model>     values the person chose to Keep (the agent bakes them into the model file)
//   marks/<time>       "look at this": a note, a screenshot and the values
//   exports/<model>    the mesh file for the game (in assets), see pipeline.js

import { boot, keepState, put, get, upload, onClaude } from "./host.ts";
import { loadCAD, type Replicad } from "./occ.ts";
import { createViewer, VIEWS, type ViewName, type Viewer } from "./viewer.ts";
import { build, defaults, fit, exportJSON } from "./pipeline.js";

/* eslint-disable @typescript-eslint/no-explicit-any */
const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T;
const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const q = new URLSearchParams(location.search);

interface Entry { at: number; id: string; from: number; to: number; via: string }

let R: Replicad | null = null;
let viewer: Viewer;
let file = q.get("model") ?? "drafta";
let model: any = null;
let values: Record<string, number> = {};
let code: Record<string, number> = {}; // the model file's own defaults
let kept: Record<string, number> = {}; // what the person kept (until the file catches up)
let built: any = null;
let selected: string | null = null;
let log: Entry[] = [];
const cache = new Map();
let building = false, again = false, buildTimer = 0;
let seenRevs: Record<string, number> = {};

boot(async (hot: any) => {
  // reopen the model from last time, unless a model is new or got a new revision since: then show that (once)
  const list: { file: string; rev?: number }[] = await fetch("./models/index.json").then((r) => r.json()).catch(() => []);
  const had: Record<string, number> = hot?.revs ?? {};
  const fresh = list.find((m) => (m.rev ?? 1) > (had[m.file] ?? 0));
  if (!q.get("model")) file = fresh?.file ?? hot?.model ?? list[0]?.file ?? file;
  seenRevs = Object.fromEntries(list.map((m) => [m.file, m.rev ?? 1]));
  layout();
  viewer = createViewer($("#view"), {
    hover(id, x, y) {
      const tip = $("#tip");
      const p = id && built?.parts.find((p: any) => p.id === id);
      if (!p) { tip.hidden = true; return; }
      tip.hidden = false;
      tip.innerHTML = `<b>${esc(p.label ?? p.id)}</b>${p.drag && viewer.view !== "3d" ? "<br><span>drag to move it</span>" : "<br><span>click for its numbers</span>"}`;
      const r = $("#view").getBoundingClientRect();
      tip.style.left = `${x - r.left + 14}px`;
      tip.style.top = `${y - r.top + 14}px`;
    },
    select(id) { selected = id; viewer.select(id); panelSelected(); saveSoon(); },
    dragPart,
    dragHandle,
    viewChanged(v) { for (const b of document.querySelectorAll<HTMLButtonElement>("[data-view]")) b.classList.toggle("on", b.dataset.view === v); saveSoon(); },
  });
  try {
    R = await loadCAD(status);
  } catch (e) {
    status(`Could not start the CAD: ${(e as Error).message}`, true);
    return;
  }
  await openModel(file, hot?.model === file && fresh?.file !== file ? hot : null); // a new revision starts from its file
  const want = q.get("view") ?? hot?.view;
  const v: ViewName = VIEWS.some((x) => x.id === want) ? (want as ViewName) : "3d";
  viewer.setView(v);
  if (hot?.camera) viewer.setCamera(hot.camera);
  if (hot?.selected) { selected = hot.selected; viewer.select(selected); panelSelected(); }
  if (q.get("ui") === "0") document.body.classList.add("bare");
  keepState(() => ({ model: file, values, view: viewer.view, camera: viewer.camera(), selected, revs: seenRevs }));
  (window as any).__wb = api;
  api.ready = true;
});

// ── model ──

async function openModel(f: string, hot: any) {
  status(`Loading model ${f}…`);
  const mod = await import(/* @vite-ignore */ new URL(`models/${f}.js?t=${Date.now()}`, document.baseURI).href);
  model = mod.model;
  file = f;
  code = defaults(model);
  kept = (await get(`params/${f}`))?.values ?? {};
  // what the person had changed on this model last time (kept across model switches and reloads),
  // unless the model file got a new revision since (then Claude has worked those values in)
  const work = await get(`work/${f}`);
  const mine = work && work.rev === (seenRevs[f] ?? 1) ? work.values ?? {} : {};
  values = { ...code, ...kept, ...mine, ...(hot?.values ?? {}) };
  for (const kv of (q.get("p") ?? "").split(",").filter(Boolean)) { const [k, v] = kv.split(":"); values[k] = fit(model, k, +v); }
  for (const kv of (q.get("pose") ?? "").split(",").filter(Boolean)) { const [k, v] = kv.split(":"); values[k] = fit(model, k, +v); }
  log = (await get(`log/${f}`))?.entries ?? [];
  cache.clear();
  panel();
  await rebuild();
}

/** Build now (parts whose numbers did not change come from the cache). */
async function rebuild() {
  if (!R || !model) return;
  if (building) { again = true; return; }
  building = true;
  $("#busy").hidden = false;
  await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); // let "Building…" show
  const b = build(R, model, values, { cache });
  building = false;
  $("#busy").hidden = true;
  if (b.parts.length || !built) built = b;
  viewer.setModel(built);
  viewer.setPalette(model.palette ? model.palette(values) : {});
  viewer.applyPose(poseValues());
  const err = b.errors.map((e: any) => `${e.part}: ${e.error}`).join("\n");
  status(`${b.parts.length} parts · ${b.triangles.toLocaleString()} triangles · built in ${b.ms} ms${b.reused ? ` (${b.reused} kept)` : ""}${err ? `\nProblems:\n${err}` : ""}`, !!err);
  saveSoon();
  if (again) { again = false; rebuild(); }
}
const rebuildSoon = (ms = 350) => { clearTimeout(buildTimer); buildTimer = window.setTimeout(rebuild, ms); };
const poseValues = () => Object.fromEntries((model.poses ?? []).map((p: any) => [p.id, values[p.id]]));
const isPose = (id: string) => (model.poses ?? []).some((p: any) => p.id === id);

/** Change a number. `via` says how (slider, drag, handle, reset, …) for the log. */
function set(id: string, v: number, via: string, opt: { build?: "now" | "soon" | "no" } = {}) {
  const from = values[id];
  const to = fit(model, id, v);
  if (to === from) return;
  values[id] = to;
  const last = log.slice(-4).reverse().find((e) => e.id === id);
  if (last && last.via === via && Date.now() - last.at < 4000) { last.to = to; last.at = Date.now(); }
  else log.push({ at: Date.now(), id, from, to, via });
  if (log.length > 200) log = log.slice(-200);
  syncRow(id);
  if (isPose(id)) { viewer.applyPose(poseValues()); saveSoon(); return; }
  if (opt.build === "now") rebuild();
  else if (opt.build !== "no") rebuildSoon();
  saveSoon();
}

/** Set a proposal's numbers (see the model's `proposals`). */
function applyProposal(id: string) {
  const q = (model.proposals ?? []).find((x: any) => x.id === id);
  if (!q) return;
  for (const [k, v] of Object.entries(q.values)) if (k in values) set(k, v as number, `proposal ${q.label}`, { build: "no" });
  rebuild();
}

/** Move the poses to a mode's values so the change can be watched: one tween (0.9 s), or a mode's
 *  `steps` one after another (0.7 s each), e.g. doors open, then the guns come out, then the barrels. */
let modeAnim = 0;
function playMode(id: string) {
  const m = (model.modes ?? []).find((x: any) => x.id === id);
  if (!m) return;
  const steps: Record<string, number>[] = m.steps ?? [m.pose];
  const dur = m.steps ? 700 : 900, run = ++modeAnim;
  const step = (i: number) => {
    if (run !== modeAnim || i >= steps.length) return;
    const to = steps[i], from: Record<string, number> = {};
    for (const k of Object.keys(to)) from[k] = values[k];
    const t0 = performance.now();
    const tick = () => {
      if (run !== modeAnim) return;
      const t = Math.min(1, (performance.now() - t0) / dur), e = t * t * (3 - 2 * t);
      for (const k of Object.keys(to)) set(k, from[k] + (to[k] - from[k]) * e, `mode ${m.label}`);
      if (t < 1) requestAnimationFrame(tick);
      else step(i + 1);
    };
    tick();
  };
  step(0);
  for (const b of document.querySelectorAll<HTMLButtonElement>("[data-mode]")) b.classList.toggle("on", b.dataset.mode === id);
}

// ── dragging ──

function dragPart(id: string, d: any, grab: any, done: boolean) {
  const p = built?.parts.find((p: any) => p.id === id);
  if (!p?.drag) return;
  const changes: [string, number][] = [];
  const shown = { x: 0, y: 0, z: 0 } as Record<string, number>;
  for (const ax of ["x", "y", "z"]) {
    const h = p.drag[ax];
    if (!h || Math.abs(d[ax]) < 1e-6) continue;
    const sign = h.side ? Math.sign(grab[ax]) || 1 : 1;
    changes.push([h.id, (dragStart[h.id] ??= values[h.id]) + d[ax] * h.k * sign]);
    shown[ax] = d[ax];
  }
  if (!done) {
    viewer.preview(id, { x: shown.x, y: shown.y, z: shown.z });
    $("#tip").hidden = false;
    $("#tip").innerHTML = changes.map(([k, v]) => `${esc(label(k))}: <b>${fmt(k, fit(model, k, v))}</b>`).join("<br>") || "this part does not move that way";
    for (const [k, v] of changes) set(k, v, "drag", { build: "no" });
    return;
  }
  viewer.preview(id, null);
  $("#tip").hidden = true;
  for (const [k, v] of changes) set(k, v, "drag", { build: "no" });
  for (const k of Object.keys(dragStart)) delete dragStart[k];
  rebuild();
}
const dragStart: Record<string, number> = {};

function dragHandle(skId: string, k: number, du: number, dv: number, done: boolean) {
  const sk = built?.sketches.find((s: any) => s.id === skId);
  const h = sk?.handles?.[k];
  if (!h) return;
  const changes: [string, number][] = [];
  if (h.u) changes.push([h.u.id, (dragStart[h.u.id] ??= values[h.u.id]) + du * h.u.k]);
  if (h.v) changes.push([h.v.id, (dragStart[h.v.id] ??= values[h.v.id]) + dv * h.v.k]);
  for (const [id, v] of changes) set(id, v, `sketch ${sk.label}`, { build: "no" });
  $("#tip").hidden = done;
  $("#tip").innerHTML = changes.map(([id, v]) => `${esc(label(id))}: <b>${fmt(id, fit(model, id, v))}</b>`).join("<br>");
  if (done) { for (const key of Object.keys(dragStart)) delete dragStart[key]; rebuild(); }
}

// ── page ──

function layout() {
  document.body.innerHTML = `
  <div id="wb">
    <div id="view">
      <div id="bar">
        ${VIEWS.map((v) => `<button data-view="${v.id}" title="View: ${v.label} (key ${v.key})">${v.label}</button>`).join("")}
        <span class="sep"></span>
        <button id="b-sk" class="on" title="Show the sketches (2D outlines) in the flat views (key S)">Sketches</button>
        <button id="b-ed" class="on" title="Show the edges (key E)">Edges</button>
      </div>
      <div id="tip" hidden></div>
      <div id="busy" hidden>Building…</div>
      <div id="scale"><i></i><span></span></div>
      <div id="hint">3D: drag to turn, right-drag to pan, wheel to zoom. Flat views: drag a part or a round handle to change its numbers; drag empty space to pan.</div>
    </div>
    <aside id="panel">
      <header>
        <h1>CAD workbench</h1>
        <div class="row"><select id="model" title="Which model"></select></div>
        <p id="note"></p>
        <pre id="status">Starting…</pre>
      </header>
      <section id="sel"></section>
      <section id="proposals"></section>
      <section id="pose"></section>
      <section id="params"></section>
      <section id="acts">
        <div class="row">
          <button id="a-keep" title="Make these values the model's defaults (Claude writes them into the model file)">Keep</button>
          <button id="a-reset" title="Back to the model file's defaults">Reset all</button>
          <button id="a-copy" title="Copy what you changed, to paste in the chat">Copy changes</button>
          <button id="a-export" title="Make the mesh file the game loads">Export mesh</button>
        </div>
        <div class="row"><input id="a-note" placeholder="Note for Claude (optional)"><button id="a-mark" title="Save a screenshot, your note and all values for Claude">Mark</button></div>
        <p id="acts-msg"></p>
      </section>
      <section id="log"></section>
    </aside>
  </div>`;
  for (const b of document.querySelectorAll<HTMLButtonElement>("[data-view]")) b.onclick = () => viewer.setView(b.dataset.view as ViewName);
  $("#b-sk").onclick = () => { viewer.setSketches(!viewer.sketchesOn); $("#b-sk").classList.toggle("on", viewer.sketchesOn); };
  $("#b-ed").onclick = () => { viewer.setEdges(!viewer.edges); $("#b-ed").classList.toggle("on", viewer.edges); };
  addEventListener("keydown", (e) => {
    if ((e.target as HTMLElement).closest("input, select, textarea")) return;
    const v = VIEWS.find((v) => v.key === e.key);
    if (v) viewer.setView(v.id);
    if (e.key === "s") $("#b-sk").click();
    if (e.key === "e") $("#b-ed").click();
    if (e.key === "Escape") { selected = null; viewer.select(null); panelSelected(); }
  });
  $("#a-keep").onclick = keep;
  $("#a-reset").onclick = () => { for (const [k, v] of Object.entries(code)) set(k, v, "reset all", { build: "no" }); rebuild(); };
  $("#a-copy").onclick = () => navigator.clipboard?.writeText(changesText()).then(() => msg("Copied."), () => msg(changesText()));
  $("#a-export").onclick = exportMesh;
  $("#a-mark").onclick = mark;
  fetch("./models/index.json").then((r) => r.json()).then((list: { file: string; name: string }[]) => {
    const s = $<HTMLSelectElement>("#model");
    s.innerHTML = list.map((m) => `<option value="${esc(m.file)}">${esc(m.name)}</option>`).join("");
    s.value = file;
    s.onchange = () => { save(); openModel(s.value, null); };
  }).catch(() => {});
  setInterval(scaleBar, 250);
}

function status(s: string, bad = false) {
  const el = $("#status");
  if (!el) return;
  el.textContent = s;
  el.classList.toggle("bad", bad);
}
const msg = (s: string) => { $("#acts-msg").textContent = s; };

const def = (id: string) => model.params.find((p: any) => p.id === id) ?? (model.poses ?? []).find((p: any) => p.id === id);
const label = (id: string) => def(id)?.label ?? id;
const fmt = (id: string, v: number) => {
  const d = def(id), step = d?.step ?? 0.01;
  const dec = Math.max(0, Math.min(3, Math.ceil(-Math.log10(step) - 1e-9)));
  return `${(+v).toFixed(dec)}${d?.unit ? ` ${d.unit}` : ""}`;
};

function row(id: string) {
  const d = def(id);
  const min = d.min ?? 0, max = d.max ?? 1, step = d.step ?? 0.01;
  return `<div class="pr" data-id="${esc(id)}" title="${esc(id)}${d.note ? " — " + esc(d.note) : ""}">
    <label>${esc(d.label)}</label>
    <input type="range" min="${min}" max="${max}" step="${step}" value="${values[id]}">
    <input type="number" min="${min}" max="${max}" step="${step}" value="${values[id]}">
    <span class="u">${esc(d.unit ?? "")}</span></div>`;
}

function panel() {
  $("#note").textContent = model.note ?? "";
  const s = $<HTMLSelectElement>("#model");
  if (s) s.value = file;
  const modes = (model.modes ?? []).map((m: any) => `<button data-mode="${esc(m.id)}" title="${esc(Object.entries(Object.assign({}, ...(m.steps ?? [m.pose]))).map(([k, v]) => `${label(k)}: ${v}`).join(", "))}">${esc(m.label)}</button>`).join("");
  $("#pose").innerHTML = (model.poses ?? []).length ? `<h2>Moving parts</h2>${modes ? `<div class="row modes">${modes}</div>` : ""}${model.poses.map((p: any) => row(p.id)).join("")}` : "";
  for (const b of document.querySelectorAll<HTMLButtonElement>("[data-mode]")) b.onclick = () => playMode(b.dataset.mode!);
  // proposals: a few numbers each, set in one go (logged like any change, so they show what was tried)
  const props = model.proposals ?? [];
  $("#proposals").innerHTML = props.length ? `<h2>Proposals</h2><div class="row modes">${props.map((q: any) => `<button data-prop="${esc(q.id)}" title="${esc(q.note ?? "")} (${esc(Object.entries(q.values).map(([k, v]) => `${label(k)}: ${v}`).join(", "))})">${esc(q.label)}</button>`).join("")}</div>` : "";
  for (const b of document.querySelectorAll<HTMLButtonElement>("[data-prop]")) b.onclick = () => applyProposal(b.dataset.prop!);
  const groups = new Map<string, string[]>();
  for (const p of model.params) { if (!groups.has(p.group ?? "Numbers")) groups.set(p.group ?? "Numbers", []); groups.get(p.group ?? "Numbers")!.push(p.id); }
  $("#params").innerHTML = [...groups].map(([g, ids]) => `<details open><summary>${esc(g)}</summary>${ids.map(row).join("")}</details>`).join("");
  wireRows(document);
  panelSelected();
  panelLog();
}

function wireRows(root: ParentNode) {
  for (const r of root.querySelectorAll<HTMLElement>(".pr")) {
    if (r.dataset.wired) continue;
    r.dataset.wired = "1";
    const id = r.dataset.id!;
    const [range, num] = r.querySelectorAll("input");
    range.oninput = () => set(id, +range.value, "slider", { build: "soon" });
    range.onchange = () => { set(id, +range.value, "slider", { build: "no" }); rebuildSoon(0); };
    num.onchange = () => set(id, +num.value, "typed", { build: "now" });
    r.querySelector("label")!.ondblclick = () => set(id, code[id], "reset", { build: "now" });
    syncRow(id);
  }
}

function syncRow(id: string) {
  for (const r of document.querySelectorAll<HTMLElement>(`.pr[data-id="${CSS.escape(id)}"]`)) {
    const [range, num] = r.querySelectorAll("input");
    if (document.activeElement !== range) range.value = String(values[id]);
    if (document.activeElement !== num) num.value = String(values[id]);
    r.classList.toggle("changed", values[id] !== code[id]);
    r.querySelector("label")!.title = values[id] !== code[id] ? `Model file: ${fmt(id, code[id])} (double-click to go back)` : "";
  }
  panelLogSoon();
}

function panelSelected() {
  const el = $("#sel");
  if (!el || !model) return;
  const p = selected && built?.parts.find((p: any) => p.id === selected);
  if (!p) { el.innerHTML = `<p class="dim">Click a part to see its numbers here. Esc lets go.</p>`; return; }
  const ids: string[] = (p.params ?? []).filter((id: string) => def(id));
  el.innerHTML = `<h2>${esc(p.label ?? p.id)}</h2>${ids.length ? ids.map(row).join("") : `<p class="dim">No numbers of its own (it follows the others).</p>`}`;
  wireRows(el);
}

let logTimer = 0;
const panelLogSoon = () => { clearTimeout(logTimer); logTimer = window.setTimeout(panelLog, 200); };
function panelLog() {
  const changed = Object.keys(values).filter((k) => values[k] !== code[k]);
  $("#log").innerHTML = `<h2>Changed from the model file (${changed.length})</h2>` +
    (changed.length ? `<ul>${changed.map((k) => `<li>${esc(label(k))}: ${fmt(k, code[k])} → <b>${fmt(k, values[k])}</b></li>`).join("")}</ul>` : `<p class="dim">Nothing yet.</p>`);
}

function changesText() {
  const changed = Object.keys(values).filter((k) => values[k] !== code[k]);
  return `${model.name}: ${changed.length ? changed.map((k) => `${k} ${code[k]} → ${values[k]}`).join(", ") : "no changes"}`;
}

function scaleBar() {
  const mpp = viewer?.scale() ?? 0;
  const el = $("#scale");
  if (!el) return;
  el.hidden = !mpp;
  if (!mpp) return;
  const want = 140 * mpp;
  const nice = [0.5, 1, 2, 5, 10, 20, 50, 100].find((n) => n >= want * 0.6) ?? 100;
  (el.querySelector("i") as HTMLElement).style.width = `${nice / mpp}px`;
  el.querySelector("span")!.textContent = `${nice} m`;
}

// ── saving what the person did ──

let saveTimer = 0;
function saveSoon() { clearTimeout(saveTimer); saveTimer = window.setTimeout(save, 600); }
function save() {
  if (!model) return;
  const changed = Object.fromEntries(Object.keys(values).filter((k) => values[k] !== code[k]).map((k) => [k, { file: code[k], now: values[k] }]));
  put("state/current", {
    at: Date.now(), model: file, name: model.name, view: viewer.view, camera: viewer.camera(), selected,
    changed, values, build: built ? { ms: built.ms, parts: built.parts.length, triangles: built.triangles, errors: built.errors } : null,
  }).catch(() => {});
  put(`log/${file}`, { at: Date.now(), entries: log }).catch(() => {});
  put(`work/${file}`, { at: Date.now(), rev: seenRevs[file] ?? 1, values: Object.fromEntries(Object.keys(changed).map((k) => [k, values[k]])) }).catch(() => {});
}

async function keep() {
  kept = Object.fromEntries(Object.keys(values).filter((k) => values[k] !== code[k]).map((k) => [k, values[k]]));
  const ok = await put(`params/${file}`, { at: Date.now(), values: kept }).catch(() => false);
  msg(ok ? `Kept ${Object.keys(kept).length} value(s). Claude writes them into the model file.` : "Kept for this page only (no db here).");
}

async function exportMesh() {
  if (!built) return;
  msg("Exporting…");
  const text = JSON.stringify(exportJSON(model, file, built, values));
  const blob = new Blob([text], { type: "application/json" });
  const up = await upload(blob).catch(() => null);
  if (up) {
    await put(`exports/${file}`, { at: Date.now(), url: up.url, id: up.id, bytes: text.length, name: model.name, values });
    msg(`Exported (${(text.length / 1024).toFixed(0)} KB). Tell Claude to load it into the game.`);
  } else {
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `${file}.mesh.json` });
    a.click();
    msg(onClaude ? "Could not upload; downloaded it instead." : "Downloaded the mesh file.");
  }
}

async function mark() {
  const note = $<HTMLInputElement>("#a-note").value.trim();
  msg("Saving…");
  const shot = await viewer.shot();
  const up = shot ? await upload(shot).catch(() => null) : null;
  const at = Date.now();
  const ok = await put(`marks/${at}`, { at, model: file, note, view: viewer.view, camera: viewer.camera(), selected, shot: up?.url ?? null, changed: Object.fromEntries(Object.keys(values).filter((k) => values[k] !== code[k]).map((k) => [k, values[k]])) }).catch(() => false);
  msg(ok ? "Marked. Claude can see it." : "No db here: nothing saved.");
  if (ok) $<HTMLInputElement>("#a-note").value = "";
}

// ── for the agent's tools (render.mjs) ──
const api = {
  ready: false,
  get values() { return { ...values }; },
  get built() { return built && { ms: built.ms, parts: built.parts.map((p: any) => p.id), triangles: built.triangles, errors: built.errors }; },
  set(id: string, v: number) { set(id, v, "tool", { build: "no" }); },
  glows: () => viewer.glows(),
  rebuild: () => rebuild(),
  view: (v: ViewName) => viewer.setView(v),
  select: (id: string | null) => { selected = id; viewer.select(id); panelSelected(); },
  camera: (c: any) => viewer.setCamera(c),
  /** Jump to a mode's poses (no animation). */
  proposal: (id: string) => applyProposal(id),
  mode: (id: string) => { const m = (model.modes ?? []).find((x: any) => x.id === id); if (m) for (const [k, v] of Object.entries(Object.assign({}, ...(m.steps ?? [m.pose])))) set(k, v as number, "tool"); },
};
