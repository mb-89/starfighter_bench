// dev.ts — the workbench panel: frame counter, transport, the last minute,
// jump to a scene, one folded row per system (its variants and sliders), frame
// cost, screenshot. Most of it also on keys.

import * as variants from "./variants.ts";
import * as params from "./params.ts";
import * as host from "./host.ts";
import type { SceneId } from "../sim/world.ts";
import type { PassTimer } from "./passes.ts";

export interface Ctl {
  scenes: readonly SceneId[];
  scene(): SceneId; frame(): number; phase(): string; tick(): number;
  paused(): boolean; scale(): number; live(): boolean;
  tape(): { oldest: number; head: number; cursor: number; seconds: number };
  togglePause(): void; step(n: number): void; seek(tick: number): void;
  speed(dir: number): void; realtime(): void;
  goto(scene: SceneId, frame: number): void;
  /** Places in the level to warp to and play on from. */
  places: readonly { label: string; note: string }[]; warp(i: number): void;
  shot(note: string): void;
  ref(): string;
  passes: PassTimer;
}

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const pad = (n: number) => String(n).padStart(3, "0");

export function createDev(ctl: Ctl, open: boolean) {
  const frame = $("frame"), panel = $("dev");
  const tape = $<HTMLInputElement>("dv-tape"), note = $<HTMLInputElement>("dv-note");
  const sceneSel = $<HTMLSelectElement>("dv-scene");
  const status = $("dv-status");
  sceneSel.innerHTML = ctl.scenes.map((s) => `<option value="${s}">${s}</option>`).join("");

  // ── one row per system: its variant switch and its sliders, folded until opened ──
  const fmt = (v: number, step: number) => (step >= 1 ? String(Math.round(v)) : v.toFixed(Math.min(3, Math.max(0, -Math.floor(Math.log10(step))))));
  const LS_OPEN = "sf-engine.open";
  let opened = new Set<string>();
  try { opened = new Set(JSON.parse(localStorage.getItem(LS_OPEN) || "[]")); } catch { /* no storage */ }
  const sysEl = $("dv-sys");
  type G = ReturnType<typeof params.all>[number];
  const radios = (s: ReturnType<typeof variants.all>[number], legend: boolean) => s.variants.length < 2 ? "" : `
    <fieldset>${legend ? `<legend>${s.label}</legend>` : ""}${s.variants.map((v) => `
      <label title="${v.note ?? ""}"><input type="radio" name="var-${s.id}" value="${v.id}" ${v.id === s.active ? "checked" : ""}> ${v.label}</label>`).join("")}
    </fieldset>`;
  const sliders = (g: G, many: boolean) => `
    <details class="pg" data-g="${g.id}" data-k="pg:${g.id}" ${!many || opened.has("pg:" + g.id) ? "open" : ""}>
      <summary class="pg-h"><b>${g.label}</b><button data-pa="reset" title="Back to the defaults">Reset</button><button data-pa="keep" title="Make these values the defaults (Claude bakes them into the code)">Keep</button><button data-pa="copy" title="Copy these values to paste in the chat">Copy</button></summary>
      ${g.params.map((p, i) => `
        <label class="p" title="${p.note ?? ""}"><span>${p.label}</span><output id="po-${p.id}">${fmt(g.values[i], p.step)}${p.unit ? " " + p.unit : ""}</output>
          <input type="range" data-p="${p.id}" min="${p.min}" max="${p.max}" step="${p.step}" value="${g.values[i]}"></label>`).join("")}
    </details>`;
  function drawSys() {
    const vs = variants.all(), gs = params.all("game");
    const home = (g: G) => g.under ?? (vs.some((s) => s.id === g.id) ? g.id : "");
    const rows = [
      ...vs.filter((s) => !s.under).map((s) => ({ id: s.id, label: s.label, top: s as typeof s | null })),
      ...gs.filter((g) => !home(g)).map((g) => ({ id: "pg-" + g.id, label: g.label, top: null })),
    ];
    sysEl.innerHTML = rows.map((r) => {
      const subs = vs.filter((s) => s.under === r.id);
      const groups = r.top ? gs.filter((g) => home(g) === r.id) : gs.filter((g) => "pg-" + g.id === r.id);
      const now = [r.top, ...subs].filter((s) => s && s.variants.length > 1).map((s) => s!.variants.find((v) => v.id === s!.active)?.label).join(" · ");
      const many = groups.length > 1;
      return `<details class="sys" data-k="sys:${r.id}" ${opened.has("sys:" + r.id) ? "open" : ""}>
        <summary><b>${r.label}</b><span>${now}</span></summary>
        <div class="sys-b">${r.top ? radios(r.top, subs.length > 0) : ""}${subs.map((s) => radios(s, true)).join("")}${groups.map((g) => sliders(g, many)).join("")}</div>
      </details>`;
    }).join("");
  }
  drawSys();
  variants.onChange(drawSys);
  sysEl.addEventListener("toggle", (e) => {
    const d = e.target as HTMLDetailsElement;
    if (!d.dataset.k) return;
    if (d.open) opened.add(d.dataset.k); else opened.delete(d.dataset.k);
    try { localStorage.setItem(LS_OPEN, JSON.stringify([...opened])); } catch { /* ignore */ }
  }, true);
  sysEl.addEventListener("change", (e) => {
    const t = e.target as HTMLInputElement;
    if (t.type === "radio" && t.name.startsWith("var-")) variants.set(t.name.slice(4), t.value);
    t.blur();
  });
  sysEl.addEventListener("input", (e) => {
    const t = e.target as HTMLInputElement;
    if (!t.dataset.p) return;
    params.set(t.dataset.p, +t.value);
    const p = params.all().flatMap((g) => g.params).find((x) => x.id === t.dataset.p)!;
    $("po-" + p.id).textContent = fmt(+t.value, p.step) + (p.unit ? " " + p.unit : "");
  });
  sysEl.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest("button[data-pa]") as HTMLButtonElement | null;
    if (!b) return;
    e.preventDefault(); // a button in a summary must not fold the group
    const gid = (b.closest(".pg") as HTMLElement).dataset.g!;
    if (b.dataset.pa === "reset") { params.reset(gid); drawSys(); }
    else if (b.dataset.pa === "keep") {
      const kept = params.keep(gid);
      host.put("params/defaults", { at: Date.now(), params: kept }).then(
        (ok) => say(ok ? "kept as defaults" : "kept as defaults (this browser)"),
        () => say("kept as defaults (this browser)"));
    } else {
      const g = params.all("game").find((x) => x.id === gid)!;
      const text = `${g.label}: ` + g.params.map((p, i) => `${p.label} ${fmt(g.values[i], p.step)}${p.unit ? " " + p.unit : ""}`).join(", ");
      navigator.clipboard?.writeText(text).then(() => say("values copied"), () => say("clipboard refused"));
    }
    b.blur();
  });

  const setOpen = (o: boolean) => {
    open = o;
    panel.hidden = !o;
    frame.hidden = !o;
    $("dev-open").hidden = o;
    try { localStorage.setItem("sf-engine.panel", o ? "1" : "0"); } catch { /* ignore */ }
  };
  setOpen(open);
  $("dev-open").addEventListener("click", (e) => { setOpen(true); (e.currentTarget as HTMLElement).blur(); });

  const actions: Record<string, () => void> = {
    back10: () => ctl.step(-10), back: () => ctl.step(-1), pause: () => ctl.togglePause(),
    fwd: () => ctl.step(1), fwd10: () => ctl.step(10),
    slower: () => ctl.speed(-1), faster: () => ctl.speed(1), real: () => ctl.realtime(),
    shot: () => ctl.shot(note.value.trim()),
    copy: () => {
      navigator.clipboard?.writeText(ctl.ref()).then(() => say("frame ref copied"), () => say("clipboard refused"));
    },
    hide: () => setOpen(false),
    measure: () => { ctl.passes.measure(60); say("timing 60 frames with a sync after each pass"); },
  };
  panel.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest("button[data-a]") as HTMLButtonElement | null;
    if (!b) return;
    actions[b.dataset.a!]?.();
    b.blur(); // so Space and Enter go to the game, not the button
  });
  tape.addEventListener("input", () => ctl.seek(+tape.value));
  tape.addEventListener("change", () => tape.blur());
  $("dv-warp").innerHTML = ctl.places.map((q, i) => `<button data-w="${i}" title="${q.note}">${q.label}</button>`).join("");
  $("dv-warp").addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest("button[data-w]") as HTMLButtonElement | null; if (b) { b.blur(); ctl.warp(+b.dataset.w!); } });
  sceneSel.addEventListener("change", () => { ctl.goto(sceneSel.value as SceneId, 0); sceneSel.blur(); });

  // ── keys ──
  let scrub = 0, scrubAt = 0, scrubBig = false;
  const typing = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement;
    return t.tagName === "INPUT" && (t as HTMLInputElement).type !== "range" || t.tagName === "TEXTAREA";
  };
  addEventListener("keydown", (e) => {
    if (typing(e)) return;
    const n = e.shiftKey ? 10 : 1;
    if (!open && e.code !== "Backquote") return; // the panel's keys work only while it is open: the game needs the rest
    switch (e.code) {
      case "Backquote": setOpen(!open); break;
      case "KeyP": ctl.togglePause(); break;
      case "Comma": case "Period":
        if (!e.repeat) {
          const dir = e.code === "Comma" ? -1 : 1;
          ctl.step(dir * n);
          scrub = dir; scrubAt = performance.now() + 280; scrubBig = e.shiftKey;
        }
        break;
      case "BracketLeft": ctl.speed(-1); break;
      case "BracketRight": ctl.speed(1); break;
      case "Digit1": ctl.realtime(); break;
      case "KeyC": if (!e.repeat) ctl.shot(note.value.trim()); break;
      case "KeyV": if (!e.repeat) variants.cycle("sky"); break;
      default: return;
    }
    e.preventDefault();
  });
  addEventListener("keyup", (e) => { if (e.code === "Comma" || e.code === "Period") scrub = 0; });
  addEventListener("blur", () => { scrub = 0; });

  function say(s: string) { status.textContent = s; }

  let lastLabel = "";

  // ── what each pass of the frame costs ──
  let costAt = 0;
  const costEl = $("dv-cost"), costNote = $("dv-costnote");
  function drawCost() {
    const rows = ctl.passes.costs();
    const gpu = rows.some((r) => r.gpu != null);
    // render passes show GPU time when there is a figure; the update row is CPU only
    const cpuRow = (r: { name: string }) => r.name.endsWith("(CPU)");
    const val = (r: { name: string; gpu: number | null; cpu: number }) => (cpuRow(r) || !gpu ? r.cpu : r.gpu ?? 0);
    const total = rows.filter((r) => !cpuRow(r)).reduce((a, r) => a + val(r), 0);
    const max = Math.max(...rows.map(val), 0.01);
    costEl.innerHTML = rows.map((r) => `<div class="cr"><span>${r.name}</span><i style="width:${(val(r) / max) * 100}%"></i><b>${val(r).toFixed(2)}</b></div>`).join("")
      + (rows.length ? `<div class="cr tot"><span>passes</span><i></i><b>${total.toFixed(2)}</b></div>` : "");
    costNote.textContent = ctl.passes.measuring() ? "measuring: sync after each pass…"
      : gpu ? `ms of GPU per frame (${ctl.passes.gpuTimer ? "timer queries" : "wall clock, from the last Measure"})`
      : ctl.passes.gpuTimer ? "waiting for the GPU timer…" : "ms of CPU per pass; this browser has no GPU timer: press Measure for GPU (wall clock) times";
  }
  return {
    get open() { return open; },
    say,
    redraw() {
      drawSys();
    },
    /** called every frame */
    update(now: number) {
      if (scrub && now >= scrubAt) ctl.step(scrub * (scrubBig ? 10 : 1));
      if (now - costAt > 500) { costAt = now; drawCost(); }
      const t = ctl.tape();
      const state = ctl.paused() ? "paused" : ctl.live() ? "live" : "replay";
      const label = `${ctl.scene()}|${ctl.frame()}|${ctl.phase()}|${ctl.tick()}|${state}|${ctl.scale()}|${t.seconds.toFixed(1)}`;
      if (label === lastLabel) return;
      lastLabel = label;
      frame.innerHTML = `<b>${ctl.scene()}</b> <span class="n">${pad(ctl.frame())}</span> <span class="ph">${ctl.phase()}</span>
        <small>tick ${ctl.tick()} · ${state}${ctl.scale() !== 1 ? ` · ${ctl.scale()}×` : ""}</small>`;
      frame.dataset.state = state;
      $("dv-speed").textContent = `${ctl.scale()}×`;
      $("dv-pause").textContent = ctl.paused() ? "Play" : "Pause";
      tape.min = String(t.oldest);
      tape.max = String(t.head);
      if (document.activeElement !== tape) tape.value = String(t.cursor);
      $("dv-tapeinfo").textContent = `${t.seconds.toFixed(1)} s kept · at ${((t.cursor - t.head) / 120).toFixed(2)} s`;
      if (document.activeElement !== sceneSel) sceneSel.value = ctl.scene();
    },
  };
}
