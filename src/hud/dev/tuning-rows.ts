// tuning-rows.ts — the tuning panel's controls, as DOM: one section per section
// of tuning.ts, one two-line row per value (its name and the file's own comment
// above, the control below).
//
// Building and painting only. A row never decides anything: tuning-panel.ts
// tells it what the live value and the file value are, and it shows that — once,
// since every row remembers what it last put on screen.
import type { TuningDocEntry } from "../../loop.ts";
import { along, optionsFor, print, type Range, type TuningValue } from "./tuning-values.ts";

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = ""): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = cls;
  if (text) node.textContent = text;
  return node;
}

/**
 * A push button named by `data-act` (the panel listens once, at its root).
 * Never a tab stop: Space and Enter are game keys, and a focused button would
 * fire on them.
 */
export function button(cls: string, act: string, text = "", title = ""): HTMLButtonElement {
  const b = el("button", cls, text);
  b.type = "button";
  b.tabIndex = -1;
  b.dataset.act = act;
  if (title) b.title = title;
  return b;
}

export interface Row {
  key: string;
  el: HTMLElement;
  /** What the filter box searches: key, comment and section, lower case. */
  search: string;
  /** Shows the file's value; a click goes back to it. */
  reset: HTMLButtonElement;
  // a number: slider + exact field
  track: HTMLElement | null;
  fill: HTMLElement | null;
  home: HTMLElement | null;
  thumb: HTMLElement | null;
  field: HTMLInputElement | null;
  // true / false
  toggle: HTMLElement | null;
  state: HTMLElement | null;
  // a named choice
  choices: HTMLElement | null;
  // what is on screen right now
  shown: TuningValue | undefined;
  file: TuningValue | undefined;
  range: Range | null;
  over: boolean;
  hidden: boolean;
}

export function makeRow(entry: TuningDocEntry, file: TuningValue, section: string): Row {
  const row = el("div", "tune-row");
  row.dataset.key = entry.key;

  const line = el("div", "tune-line");
  const name = el("span", "tune-name", entry.key);
  const note = el("span", "tune-note", entry.comment);
  if (entry.comment) note.title = entry.comment;
  const reset = button("tune-reset", "reset", "", "back to the value in tuning.ts");
  line.append(name, note, reset);

  const ctl = el("div", "tune-ctl");
  const out: Row = {
    key: entry.key, el: row, reset,
    search: `${entry.key} ${entry.comment} ${section}`.toLowerCase(),
    track: null, fill: null, home: null, thumb: null, field: null,
    toggle: null, state: null, choices: null,
    shown: undefined, file: undefined, range: null, over: false, hidden: false,
  };

  if (typeof file === "number") {
    const track = (out.track = el("div", "tune-track"));
    out.fill = el("i", "tune-fill");
    out.home = el("i", "tune-home");
    out.thumb = el("i", "tune-thumb");
    track.append(out.fill, out.home, out.thumb);
    const field = (out.field = el("input", "tune-num"));
    field.type = "text";
    field.tabIndex = -1; // a click enters it; Tab is walked by the panel (a stray Tab must not leave the game)
    field.inputMode = "decimal";
    field.spellcheck = false;
    field.autocomplete = "off";
    field.setAttribute("aria-label", entry.key);
    ctl.append(track, field);
  } else if (typeof file === "boolean") {
    const toggle = (out.toggle = button("tune-switch", "flip"));
    toggle.setAttribute("aria-label", entry.key);
    toggle.append(el("i", ""));
    out.state = el("span", "tune-state");
    ctl.append(toggle, out.state);
  } else {
    const box = (out.choices = el("div", "tune-opts"));
    for (const option of optionsFor(file, entry.comment)) box.append(choice(option));
    ctl.append(box);
  }

  row.append(line, ctl);
  return out;
}

function choice(option: string): HTMLButtonElement {
  const b = button("tune-opt", "pick", option);
  b.dataset.value = option;
  return b;
}

function percent(f: number): string {
  return `${Math.round(f * 10000) / 100}%`;
}

/** Show `value` on a row (a no-op when it already does). `range` is the slider's travel; null for switches and choices. */
export function paintRow(row: Row, value: TuningValue, file: TuningValue, range: Range | null): void {
  if (row.file !== file) {
    row.file = file;
    row.reset.textContent = typeof file === "number" ? print(file) : String(file);
  }
  const over = value !== file;
  if (row.over !== over) {
    row.over = over;
    row.el.toggleAttribute("data-over", over);
  }
  if (row.shown === value && row.range === range) return;
  row.shown = value;
  row.range = range;

  if (typeof value === "number" && range && row.field && row.thumb && row.fill && row.home && row.track) {
    const at = along(range, value);
    const zero = along(range, 0);
    row.thumb.style.left = percent(at);
    row.fill.style.left = percent(Math.min(at, zero));
    row.fill.style.width = percent(Math.abs(at - zero));
    row.home.style.left = percent(along(range, file as number));
    row.track.title = `${print(range.min)} … ${print(range.max)}  ·  step ${print(range.step)}`;
    // never rewrite a field while someone is typing in it
    if (document.activeElement !== row.field) row.field.value = print(value);
  } else if (typeof value === "boolean" && row.toggle && row.state) {
    row.toggle.toggleAttribute("data-on", value);
    row.state.textContent = String(value);
  } else if (typeof value === "string" && row.choices) {
    let found = false;
    for (const b of row.choices.children) {
      const on = (b as HTMLElement).dataset.value === value;
      b.toggleAttribute("data-on", on);
      found ||= on;
    }
    if (!found) {
      // a live value the file's comment never mentioned (set from the console, say): show it anyway
      const b = choice(value);
      b.toggleAttribute("data-on", true);
      row.choices.append(b);
    }
  }
}

export interface Section {
  title: string;
  /** The starter set: pinned above the file's own sections. */
  pinned: boolean;
  el: HTMLElement;
  list: HTMLElement;
  rows: Row[];
  count: HTMLElement;
  badge: HTMLElement;
  changed: number;
}

export function makeSection(title: string, pinned: boolean, open: boolean): Section {
  const sec = el("section", "tune-sec");
  sec.toggleAttribute("data-pinned", pinned);
  sec.toggleAttribute("data-open", open);
  const head = button("tune-sec-head", "fold");
  head.dataset.section = title;
  const badge = el("span", "tune-sec-changed");
  badge.hidden = true;
  badge.title = "changed from tuning.ts";
  const count = el("span", "tune-sec-count");
  const list = el("div", "tune-rows");
  head.append(el("i", "tune-chev"), el("span", "tune-sec-title", title), badge, count);
  sec.append(head, list);
  return { title, pinned, el: sec, list, rows: [], count, badge, changed: -1 };
}

export function addRow(section: Section, row: Row): void {
  section.rows.push(row);
  section.list.append(row.el);
  section.count.textContent = String(section.rows.length);
}

/** How many of a section's values differ from the file (the amber badge on its header). */
export function setChanged(section: Section, n: number): void {
  if (section.changed === n) return;
  section.changed = n;
  section.badge.hidden = n === 0;
  section.badge.textContent = String(n);
}
