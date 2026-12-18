// ─────────────────────────────────────────────────────────────────────────────
// tuning-panel.ts — live sliders over tuning.ts (T).
//
// The README's promise is "change a number, feel it at once". With a dev server
// that is a save in your editor; this panel is the same loop everywhere else —
// the static page, a second monitor, a hand that would rather stay on the stick.
// It is generated from the file itself: sections, order and the comment beside
// every number come from view.tuningDoc, so it cannot drift from what you would
// have typed.
//
// A control writes store.overrides[key] and bumps store.overrideRev; the loop
// lays that over the file before its next step. The panel keeps no values of its
// own — it paints view.T (file + overrides) — so a hot reload, a restored
// session and __sf.set() from the console all show up here the same way.
//
// It never takes the keyboard from the game: sliders, switches and buttons
// cannot hold focus at all, a text field only takes it on a click and gives it
// back on Enter or Escape, and Tab (it sits right beside the barrel roll) walks
// the panel's fields only once you are already typing in one.
// ─────────────────────────────────────────────────────────────────────────────
import "./dev.css";
import { store, type TuningOverrides } from "../../store.ts";
import { keyLabel } from "../../input.ts";
import type { FrameView, TuningDocEntry, TuningDocSection } from "../../loop.ts";
import type { HudPart } from "../part.ts";
import {
  along, changedLines, print, rangeFor, reaching, read, snap, tidy,
  type Range, type TuningTable, type TuningValue,
} from "./tuning-values.ts";
import { addRow, button, el, makeRow, makeSection, paintRow, setChanged, type Row, type Section } from "./tuning-rows.ts";
import { createCopyDrawer, type CopyDrawer } from "./copy-drawer.ts";

// The README's "first things worth tuning", pinned above the file's own sections.
const STARTER = [
  "bankMaxRoll", "bankResponse", "fovBoostKick", "boostSpeed", "camLerp",
  "camDistance", "camLateralLead", "lateralAccel", "lateralDamping", "rollDuration",
];
const STARTER_TITLE = "First things to tune";

/** Pixels either side of the file's notch inside which a dragged slider lands exactly on the file's value. */
const DETENT_PX = 3;

// Where you had scrolled to and what you had open is not game state, so it has
// no business in the store — but it should survive the HUD being rebuilt under
// you all the same. Same trick as store.ts: park it on globalThis.
interface PanelMemory { open: Record<string, boolean>; filter: string; onlyChanged: boolean; scroll: number; }
const ANCHOR = "__starfighter_tuning_panel__";
const anchored = globalThis as unknown as Record<string, PanelMemory | undefined>;
const memory: PanelMemory = anchored[ANCHOR] ?? (anchored[ANCHOR] = { open: {}, filter: "", onlyChanged: false, scroll: 0 });

interface Ui {
  panel: HTMLElement;
  key: HTMLElement;
  filter: HTMLInputElement;
  clear: HTMLElement;
  fold: HTMLElement;
  changes: HTMLElement;
  idle: HTMLElement;
  only: HTMLElement;
  body: HTMLElement;
  none: HTMLElement;
  drawer: CopyDrawer;
  listeners: AbortController;
}

/** A slider being dragged. Its range is frozen for the length of the drag. */
interface Drag { key: string; track: HTMLElement; row: HTMLElement; pointer: number; left: number; width: number; range: Range; }

/** A number's slider travel: `base` from the file's value, `now` stretched to hold whatever was typed. */
interface Travel { file: number; base: Range; now: Range; }

export function createTuningPanel(root: HTMLElement): HudPart {
  let ui: Ui | null = null; // built the first time the panel is shown
  let visible = false;

  // what the rows were built and painted from
  let doc: TuningDocSection[] | null = null;
  let shape = "";
  let file: TuningTable = {};
  let live: TuningTable | null = null;
  let seenRev = -1;
  let stale = true;

  let sections: Section[] = [];
  const rowsOf = new Map<string, Row[]>();
  const travel = new Map<string, Travel>();
  let drag: Drag | null = null;
  let total = -1;
  let undo: TuningOverrides | null = null;
  let undone = 0;

  // ── the one way a control reaches the sim ──
  function write(key: string, value: TuningValue) {
    const was = file[key];
    if (was === undefined || typeof value !== typeof was) return;
    const o = store.overrides;
    if (value === was) {
      if (!(key in o)) return;
      delete o[key]; // back on the file's value: no override left to carry
    } else {
      if (o[key] === value) return;
      o[key] = value;
    }
    store.overrideRev += 1;
    undo = null;
    // show it on this key's rows now; the next frame squares everything else with view.T
    const rows = rowsOf.get(key);
    if (rows) for (const row of rows) paintRow(row, value, was, travelOf(key, value, was));
  }

  /** What a key is set to right now, as its rows show it. */
  function current(key: string): TuningValue {
    const shown = rowsOf.get(key)?.[0].shown;
    return shown === undefined ? file[key] : shown;
  }

  /** file + overrides by the loop's own rule (a key the file has, a value of the file's type). */
  function mergedNow(): TuningTable {
    const out: TuningTable = { ...file };
    const o = store.overrides;
    for (const k in o) if (k in file && typeof o[k] === typeof file[k]) out[k] = o[k];
    return out;
  }

  function travelOf(key: string, value: TuningValue, was: TuningValue): Range | null {
    if (typeof value !== "number" || typeof was !== "number") return null;
    let t = travel.get(key);
    if (!t || t.file !== was) {
      const base = rangeFor(key, was);
      travel.set(key, (t = { file: was, base, now: base }));
    }
    // back on the file's value the slider returns to its home scale; otherwise it
    // only ever grows, so the needle does not jump about while you work
    if (!drag || drag.key !== key) t.now = value === was ? t.base : reaching(t.now, value);
    return t.now;
  }

  // ── the file changed under us (hot reload), or this is the first look at it ──
  function adopt(u: Ui, nextDoc: TuningDocSection[], nextFile: TuningTable) {
    // an override that says what the file now says is not an override any more
    const o = store.overrides;
    let dropped = false;
    for (const k in o) {
      if (k in nextFile && o[k] === nextFile[k]) { delete o[k]; dropped = true; }
    }
    if (dropped) store.overrideRev += 1;

    doc = nextDoc;
    file = nextFile;
    let nextShape = "";
    for (const s of nextDoc) {
      nextShape += `\n# ${s.title}`;
      for (const e of s.entries) nextShape += `\n${e.key}\t${typeof nextFile[e.key]}\t${e.comment}`;
    }
    if (nextShape !== shape) {
      shape = nextShape;
      rebuild(u, nextDoc);
    }
    stale = true;
  }

  function rebuild(u: Ui, d: TuningDocSection[]) {
    endDrag();
    sections = [];
    rowsOf.clear();
    travel.clear();
    const place = (section: Section, entry: TuningDocEntry, from: string) => {
      const row = makeRow(entry, file[entry.key], from);
      addRow(section, row);
      const rows = rowsOf.get(entry.key);
      if (rows) rows.push(row);
      else rowsOf.set(entry.key, [row]);
    };

    const found = new Map<string, { entry: TuningDocEntry; from: string }>();
    for (const s of d) for (const entry of s.entries) found.set(entry.key, { entry, from: s.title });
    const starter = makeSection(STARTER_TITLE, true, memory.open[STARTER_TITLE] ?? true);
    for (const key of STARTER) {
      const hit = found.get(key);
      if (hit && key in file) place(starter, hit.entry, hit.from);
    }
    if (starter.rows.length) sections.push(starter);
    for (const s of d) {
      const section = makeSection(s.title, false, memory.open[s.title] ?? false);
      for (const entry of s.entries) if (entry.key in file) place(section, entry, s.title);
      if (section.rows.length) sections.push(section);
    }

    u.body.textContent = "";
    for (const s of sections) u.body.append(s.el);
    u.body.append(u.none);
    applyFilter(u);
    u.body.scrollTop = memory.scroll; // (last: only the filtered list is as tall as the one that was scrolled)
  }

  // ── paint view.T ──
  function repaint(u: Ui, T: TuningTable) {
    let all = 0;
    for (const section of sections) {
      let n = 0;
      for (const row of section.rows) {
        const value = T[row.key], was = file[row.key];
        paintRow(row, value, was, travelOf(row.key, value, was));
        if (value !== was) n++;
      }
      setChanged(section, n);
      if (!section.pinned) all += n;
    }

    if (all !== total) {
      total = all;
      u.only.textContent = `${all} changed`;
    }
    if (all > 0) undo = null;
    else if (memory.onlyChanged) memory.onlyChanged = false; // nothing left to list
    const state = all > 0 ? "some" : undo ? "undo" : "none";
    if (u.changes.dataset.state !== state) {
      u.changes.dataset.state = state;
      u.idle.textContent = state === "undo" ? `${undone} put back to tuning.ts` : "as written in tuning.ts";
    }
    if (!drag) applyFilter(u); // (mid-drag a row must not vanish from under the pointer)
    if (u.drawer.open && doc) u.drawer.show(changedLines(doc, file, T).join("\n"));
  }

  // ── which rows are on show: the filter box, "changed only", folded sections ──
  function applyFilter(u: Ui) {
    const words = memory.filter.toLowerCase().split(/\s+/).filter(Boolean);
    const only = memory.onlyChanged;
    const filtering = words.length > 0 || only;
    u.panel.toggleAttribute("data-filtering", filtering);
    u.only.toggleAttribute("data-on", only);
    u.clear.hidden = memory.filter === "";

    let any = false;
    let allOpen = true;
    for (const section of sections) {
      let hits = 0;
      // while filtering, the starter set steps aside: every hit is listed once, where the file has it
      const skip = filtering && section.pinned;
      for (const row of section.rows) {
        let hit = !skip && (!only || row.over);
        for (let i = 0; hit && i < words.length; i++) hit = row.search.includes(words[i]);
        if (row.hidden !== !hit) {
          row.hidden = !hit;
          row.el.hidden = !hit;
        }
        if (hit) hits++;
      }
      section.el.hidden = filtering && hits === 0;
      if (hits > 0) any = true;
      if (!section.el.hasAttribute("data-open")) allOpen = false;
    }
    u.none.hidden = any || !filtering;
    if (!u.none.hidden) u.none.textContent = words.length ? `no number matches “${memory.filter.trim()}”` : "nothing differs from tuning.ts";
    u.fold.textContent = allOpen ? "fold all" : "open all";
    u.fold.hidden = filtering;
  }

  // ── slider drags: pointer capture, never focus ──
  function dragTo(x: number) {
    const d = drag;
    if (!d) return;
    const home = file[d.key] as number;
    const r = d.range;
    const px = x - d.left;
    const f = Math.min(1, Math.max(0, px / d.width));
    const onHome = Math.abs(px - along(r, home) * d.width) <= DETENT_PX;
    write(d.key, onHome ? home : snap(r, r.min + f * (r.max - r.min)));
  }

  function endDrag() {
    const d = drag;
    if (!d) return;
    drag = null;
    d.row.removeAttribute("data-drag");
    try { d.track.releasePointerCapture(d.pointer); } catch { /* already released */ }
    stale = true; // let the range and the lists settle
  }

  /** Whatever in the panel holds the keyboard gives it back to the game. */
  function letGo(u: Ui) {
    const a = document.activeElement;
    if (a instanceof HTMLElement && u.panel.contains(a)) a.blur();
  }

  function keyOf(node: Element): string {
    return node.closest<HTMLElement>(".tune-row")?.dataset.key ?? "";
  }

  /** The numeric field loses focus: take what was typed, then show what is really set. */
  function commit(field: HTMLInputElement) {
    const key = keyOf(field);
    if (!key || typeof file[key] !== "number") return;
    const typed = read(field.value);
    if (typed !== null && print(typed) !== print(current(key) as number)) write(key, typed);
    field.value = print(current(key) as number);
  }

  function nudge(field: HTMLInputElement, steps: number) {
    const key = keyOf(field);
    const t = travel.get(key);
    if (!t) return;
    const from = read(field.value) ?? (current(key) as number);
    const next = tidy(Math.round(from / t.now.step + steps) * t.now.step);
    write(key, next);
    field.value = print(next);
    field.select();
  }

  function act(u: Ui, t: HTMLElement) {
    const key = keyOf(t);
    switch (t.dataset.act) {
      case "reset": write(key, file[key]); break;
      case "flip": write(key, !current(key)); break;
      case "pick": write(key, t.dataset.value ?? ""); break;
      case "fold": {
        // (a filter holds every section open: there is nothing to fold until it is cleared)
        const section = sections.find((s) => s.title === t.dataset.section);
        if (!section || u.panel.hasAttribute("data-filtering")) break;
        const open = !section.el.hasAttribute("data-open");
        section.el.toggleAttribute("data-open", open);
        memory.open[section.title] = open;
        applyFilter(u);
        break;
      }
      case "fold-all": {
        const open = sections.some((s) => !s.el.hasAttribute("data-open"));
        for (const s of sections) {
          s.el.toggleAttribute("data-open", open);
          memory.open[s.title] = open;
        }
        applyFilter(u);
        break;
      }
      case "clear":
        u.filter.value = memory.filter = "";
        applyFilter(u);
        break;
      case "only":
        memory.onlyChanged = !memory.onlyChanged;
        applyFilter(u);
        break;
      case "copy":
        if (doc) u.drawer.copy(changedLines(doc, file, mergedNow()).join("\n"));
        break;
      case "shut": u.drawer.close(); break;
      case "reset-all": {
        const o = store.overrides;
        const kept: TuningOverrides = {};
        let n = 0;
        for (const k in o) { kept[k] = o[k]; delete o[k]; n++; }
        if (n === 0) break;
        store.overrideRev += 1;
        undo = kept;
        undone = Math.max(total, 0);
        break;
      }
      case "undo":
        if (!undo) break;
        Object.assign(store.overrides, undo);
        store.overrideRev += 1;
        undo = null;
        break;
      case "close": store.settings.panel = false; break;
    }
  }

  function build(): Ui {
    const panel = el("aside", "tune");
    // data-ui: theme.css lets the pointer in, and input.ts stops counting clicks here as "press any button"
    panel.dataset.ui = "";
    panel.setAttribute("aria-label", "tuning");

    const title = el("div", "tune-title");
    const key = button("tune-key", "close");
    title.append(el("b", "", "TUNING"), el("span", "", "tuning.ts · live"), key);

    const filter = el("input", "tune-filter");
    filter.type = "text";
    filter.tabIndex = -1;
    filter.placeholder = "filter";
    filter.spellcheck = false;
    filter.autocomplete = "off";
    filter.value = memory.filter;
    filter.setAttribute("aria-label", "filter the numbers");
    const clear = button("tune-clear", "clear", "×", "clear the filter");
    const filterBox = el("div", "tune-filter-box");
    filterBox.append(filter, clear);
    const fold = button("tune-btn", "fold-all", "", "open or fold every section");
    const find = el("div", "tune-find");
    find.append(filterBox, fold);

    const changes = el("div", "tune-changes");
    const idle = el("span", "tune-idle");
    const only = button("tune-btn tune-only", "only", "", "list only what differs from tuning.ts");
    changes.append(
      idle, only,
      button("tune-btn", "copy", "copy", "copy the changed lines, ready to paste into tuning.ts"),
      button("tune-btn", "reset-all", "reset all", "every number back to tuning.ts"),
      button("tune-btn tune-undo", "undo", "undo", "bring those overrides back"),
    );

    const head = el("header", "tune-head");
    head.append(title, el("div", "tune-rule"), find, changes);
    const body = el("div", "tune-body");
    body.tabIndex = -1; // (a scrolling list is a tab stop of its own unless told otherwise)
    const none = el("p", "tune-none");
    const drawer = createCopyDrawer();
    panel.append(head, body, drawer.el);

    const listeners = new AbortController();
    const on = <K extends keyof HTMLElementEventMap>(type: K, fn: (e: HTMLElementEventMap[K]) => void) =>
      panel.addEventListener(type, fn, { signal: listeners.signal });
    const u: Ui = { panel, key, filter, clear, fold, changes, idle, only, body, none, drawer, listeners };
    const fieldOf = (t: EventTarget | null) => (t instanceof HTMLInputElement && t.classList.contains("tune-num") ? t : null);

    // A control never takes the keyboard: stop the click from focusing it, and
    // make whichever field was being edited commit and let go.
    on("mousedown", (e) => {
      if ((e.target as Element).closest("button, .tune-track")) {
        e.preventDefault();
        letGo(u);
      }
    });

    on("pointerdown", (e) => {
      if (e.button !== 0 || drag) return;
      const track = (e.target as Element).closest<HTMLElement>(".tune-track");
      const row = track?.closest<HTMLElement>(".tune-row");
      const t = travel.get(row?.dataset.key ?? "");
      if (!track || !row || !t) return;
      const box = track.getBoundingClientRect();
      drag = { key: row.dataset.key ?? "", track, row, pointer: e.pointerId, left: box.left, width: Math.max(1, box.width), range: t.now };
      try { track.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone: the drag ends on the next event */ }
      row.toggleAttribute("data-drag", true);
      dragTo(e.clientX);
    });
    on("pointermove", (e) => { if (drag && e.pointerId === drag.pointer) dragTo(e.clientX); });
    const release = (e: PointerEvent) => { if (drag && e.pointerId === drag.pointer) endDrag(); };
    on("pointerup", release);
    on("pointercancel", release);
    on("lostpointercapture", release);

    on("click", (e) => {
      const t = (e.target as Element).closest<HTMLElement>("[data-act]");
      if (t) act(u, t);
    });

    // text fields: select on entry, commit on exit, Enter / Escape hand the keys back
    let entered: HTMLInputElement | null = null;
    on("focusin", (e) => {
      const t = e.target;
      const field = fieldOf(t);
      if (field) {
        field.select();
        entered = field;
      } else if (t !== filter && t !== drawer.lines && t instanceof HTMLElement) {
        t.blur(); // only a text field holds the keyboard in here (a click on the list would give it to the list)
      }
    });
    on("mouseup", (e) => {
      // the click that focused a field would otherwise drop a caret into the selection just made
      if (entered && e.target === entered) e.preventDefault();
      entered = null;
    });
    on("focusout", (e) => {
      const field = fieldOf(e.target);
      if (field) commit(field);
    });
    // Tab walks the fields on show — the filter, then every number listed — and
    // off either end it hands the keyboard back to the game, never on to the page.
    const walk = (from: HTMLElement, by: number) => {
      const stops: HTMLElement[] = [filter];
      for (const field of body.querySelectorAll<HTMLElement>("input.tune-num")) if (field.offsetParent) stops.push(field);
      const at = stops.indexOf(from);
      const next = at < 0 ? undefined : stops[at + by];
      if (next) next.focus();
      else from.blur();
      entered = null; // (no mouse button is down: there is no mouseup for the guard above to wait for)
    };
    on("keydown", (e) => {
      const t = e.target;
      if (e.key === "Tab") {
        e.preventDefault();
        if (t instanceof HTMLElement) walk(t, e.shiftKey ? -1 : 1);
        return;
      }
      const leave = e.key === "Enter" || e.key === "Escape";
      if (t === filter) {
        if (e.key === "Escape") act(u, clear);
        if (leave) filter.blur();
        return;
      }
      if (t === drawer.lines) {
        if (leave) drawer.lines.blur();
        return;
      }
      const field = fieldOf(t);
      if (!field) return;
      if (e.key === "Escape") field.value = print(current(keyOf(field)) as number); // forget what was typed
      if (leave) field.blur();
      else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        e.preventDefault();
        nudge(field, (e.key === "ArrowUp" ? 1 : -1) * (e.shiftKey ? 10 : 1));
      }
    });
    on("input", (e) => {
      if (e.target !== filter) return;
      memory.filter = filter.value;
      applyFilter(u);
    });
    on("copy", (e) => { if (e.target === drawer.lines) drawer.copiedByHand(); });
    body.addEventListener("scroll", () => { if (visible) memory.scroll = body.scrollTop; }, { signal: listeners.signal, passive: true });

    root.append(panel);
    return u;
  }

  function hide(u: Ui) {
    visible = false;
    endDrag();
    letGo(u);
    u.panel.hidden = true;
  }

  return {
    frame(view: FrameView) {
      if (!(view.settings.panel && view.settings.hud)) {
        if (visible && ui) hide(ui);
        return;
      }
      const u = ui ?? (ui = build());
      if (!visible) {
        visible = true;
        u.panel.hidden = false;
        u.body.scrollTop = memory.scroll;
        stale = true;
        // the key that opened it, as THIS keyboard prints it (the layout arrives a moment after boot)
        const label = keyLabel("KeyT");
        if (u.key.textContent !== label) {
          u.key.textContent = label;
          u.key.title = `close the panel (${label})`;
        }
      }

      const nextFile = view.fileTuning as unknown as TuningTable;
      if (view.tuningDoc !== doc || nextFile !== file) adopt(u, view.tuningDoc, nextFile);

      const T = view.T as unknown as TuningTable;
      if (stale || T !== live || store.overrideRev !== seenRev) {
        stale = false;
        live = T;
        seenRev = store.overrideRev;
        repaint(u, T);
      }
      u.drawer.settle();
    },

    dispose() {
      endDrag();
      if (ui) {
        ui.listeners.abort();
        ui.panel.remove();
        ui = null;
      }
      visible = false;
    },
  };
}
