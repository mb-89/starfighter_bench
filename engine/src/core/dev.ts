// dev.ts — the workbench panel: frame counter, transport, the last minute,
// jump to a frame, variant switches, screenshot. All of it also on keys.

import * as variants from "./variants.ts";
import * as params from "./params.ts";
import * as host from "./host.ts";
import type { SceneId } from "../sim/world.ts";

export interface Ctl {
  scenes: readonly SceneId[];
  scene(): SceneId; frame(): number; phase(): string; tick(): number;
  paused(): boolean; scale(): number; live(): boolean;
  tape(): { oldest: number; head: number; cursor: number; seconds: number };
  togglePause(): void; step(n: number): void; seek(tick: number): void;
  speed(dir: number): void; realtime(): void;
  goto(scene: SceneId, frame: number): void;
  shot(note: string): void;
  ref(): string;
  garage(open: boolean): void;
  inGarage(): boolean;
}

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const pad = (n: number) => String(n).padStart(3, "0");

export function createDev(ctl: Ctl, open: boolean) {
  const frame = $("frame"), panel = $("dev");
  const tape = $<HTMLInputElement>("dv-tape"), note = $<HTMLInputElement>("dv-note");
  const sceneSel = $<HTMLSelectElement>("dv-scene"), frameIn = $<HTMLInputElement>("dv-frame");
  const status = $("dv-status");
  sceneSel.innerHTML = ctl.scenes.map((s) => `<option value="${s}">${s}</option>`).join("");

  function drawVariants() {
    $("dv-variants").innerHTML = variants.all().map((s) => `
      <fieldset><legend>${s.label}</legend>${s.variants.map((v) => `
        <label title="${v.note ?? ""}"><input type="radio" name="var-${s.id}" value="${v.id}" ${v.id === s.active ? "checked" : ""}> ${v.label}</label>`).join("")}
      </fieldset>`).join("");
  }
  drawVariants();
  variants.onChange(drawVariants);
  $("dv-variants").addEventListener("change", (e) => {
    const t = e.target as HTMLInputElement;
    variants.set(t.name.slice(4), t.value);
    t.blur();
  });

  // ── sliders for what we are tuning now ──
  const fmt = (v: number, step: number) => (step >= 1 ? String(Math.round(v)) : v.toFixed(Math.min(3, Math.max(0, -Math.floor(Math.log10(step))))));
  function drawParams() {
    $("dv-params").innerHTML = params.all(ctl.inGarage() ? "garage" : "game").map((g) => `
      <details class="pg" data-g="${g.id}" open>
        <summary class="pg-h"><b>${g.label}</b><button data-pa="reset" title="Back to the defaults">Reset</button><button data-pa="keep" title="Make these values the defaults (Claude bakes them into the code)">Keep</button><button data-pa="copy" title="Copy these values to paste in the chat">Copy</button></summary>
        ${g.params.map((p, i) => `
          <label class="p" title="${p.note ?? ""}"><span>${p.label}</span><output id="po-${p.id}">${fmt(g.values[i], p.step)}${p.unit ? " " + p.unit : ""}</output>
            <input type="range" data-p="${p.id}" min="${p.min}" max="${p.max}" step="${p.step}" value="${g.values[i]}"></label>`).join("")}
      </details>`).join("");
  }
  drawParams();
  $("dv-params").addEventListener("input", (e) => {
    const t = e.target as HTMLInputElement;
    if (!t.dataset.p) return;
    params.set(t.dataset.p, +t.value);
    const p = params.all().flatMap((g) => g.params).find((x) => x.id === t.dataset.p)!;
    $("po-" + p.id).textContent = fmt(+t.value, p.step) + (p.unit ? " " + p.unit : "");
  });
  $("dv-params").addEventListener("change", (e) => (e.target as HTMLElement).blur());
  $("dv-params").addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest("button[data-pa]") as HTMLButtonElement | null;
    if (!b) return;
    e.preventDefault(); // a button in a summary must not fold the group
    const gid = (b.closest(".pg") as HTMLElement).dataset.g!;
    if (b.dataset.pa === "reset") { params.reset(gid); drawParams(); }
    else if (b.dataset.pa === "keep") {
      const kept = params.keep(gid);
      host.put("params/defaults", { at: Date.now(), params: kept }).then(
        (ok) => say(ok ? "kept as defaults" : "kept as defaults (this browser)"),
        () => say("kept as defaults (this browser)"));
    } else {
      const g = params.all(ctl.inGarage() ? "garage" : "game").find((x) => x.id === gid)!;
      const text = `${g.label}: ` + g.params.map((p, i) => `${p.label} ${fmt(g.values[i], p.step)}${p.unit ? " " + p.unit : ""}`).join(", ");
      navigator.clipboard?.writeText(text).then(() => say("values copied"), () => say("clipboard refused"));
    }
    b.blur();
  });

  const setOpen = (o: boolean) => {
    open = o;
    panel.hidden = !o;
    $("dev-open").hidden = o;
    try { localStorage.setItem("sf-engine.panel", o ? "1" : "0"); } catch { /* ignore */ }
  };
  setOpen(open);
  $("dev-open").addEventListener("click", (e) => { setOpen(true); (e.currentTarget as HTMLElement).blur(); });

  const actions: Record<string, () => void> = {
    back10: () => ctl.step(-10), back: () => ctl.step(-1), pause: () => ctl.togglePause(),
    fwd: () => ctl.step(1), fwd10: () => ctl.step(10),
    slower: () => ctl.speed(-1), faster: () => ctl.speed(1), real: () => ctl.realtime(),
    go: () => ctl.goto(sceneSel.value as SceneId, Math.max(0, parseInt(frameIn.value || "0", 10))),
    shot: () => ctl.shot(note.value.trim()),
    copy: () => {
      navigator.clipboard?.writeText(ctl.ref()).then(() => say("frame ref copied"), () => say("clipboard refused"));
    },
    hide: () => setOpen(false),
    garage: () => ctl.garage(!ctl.inGarage()),
  };
  panel.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest("button[data-a]") as HTMLButtonElement | null;
    if (!b) return;
    actions[b.dataset.a!]?.();
    b.blur(); // so Space and Enter go to the game, not the button
  });
  tape.addEventListener("input", () => ctl.seek(+tape.value));
  tape.addEventListener("change", () => tape.blur());
  frameIn.addEventListener("keydown", (e) => { if (e.key === "Enter") { actions.go(); frameIn.blur(); } });

  // ── keys ──
  let scrub = 0, scrubAt = 0, scrubBig = false;
  const typing = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement;
    return t.tagName === "INPUT" && (t as HTMLInputElement).type !== "range" || t.tagName === "TEXTAREA";
  };
  addEventListener("keydown", (e) => {
    if (typing(e)) return;
    const n = e.shiftKey ? 10 : 1;
    if (ctl.inGarage()) {
      // in the garage only the panel, the shot and leaving work
      if (e.code === "Backquote") setOpen(!open);
      else if (e.code === "KeyC" && !e.repeat) ctl.shot(note.value.trim());
      else if (e.code === "Escape" || e.code === "KeyG") ctl.garage(false);
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    switch (e.code) {
      case "KeyG": ctl.garage(true); break;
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
  return {
    get open() { return open; },
    say,
    redraw() {
      drawParams();
      $("dv-garage").textContent = ctl.inGarage() ? "Back to flight" : "Garage: the ship";
    },
    /** called every frame */
    update(now: number) {
      if (scrub && now >= scrubAt) ctl.step(scrub * (scrubBig ? 10 : 1));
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
      if (document.activeElement !== sceneSel && document.activeElement !== frameIn) {
        sceneSel.value = ctl.scene();
        frameIn.value = String(ctl.frame());
      }
    },
  };
}
