// tuning-values.ts — how one tuning value is ranged, stepped, printed and read
// back. Pure arithmetic and text, no DOM.
//
// The panel builds its controls from these and "copy changes" prints through
// them, so what you drag, what you read and what you paste into tuning.ts can
// never disagree. Nothing here knows a single key of the file: a slider's reach
// comes from the number written in tuning.ts, a toggle's choices from the
// comment beside it.
import type { TuningDocEntry, TuningDocSection } from "../../loop.ts";

export type TuningValue = number | boolean | string;
export type TuningTable = Record<string, TuningValue>;

/** A slider's travel. `whole` = the value counts things (hit points, rounds): it moves in whole numbers. */
export interface Range { min: number; max: number; step: number; whole: boolean; }

/** Shave off binary-fraction noise: 0.1 + 0.2 is 0.3 here. */
export function tidy(n: number): number {
  return Number(n.toPrecision(12));
}

// Round numbers a person would put at the end of a scale.
const ROUND_ENDS = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];

/** The next round number at or above `x` (x > 0). */
export function roundUp(x: number): number {
  const mag = Math.pow(10, Math.floor(Math.log10(x)));
  const lead = x / mag;
  for (const end of ROUND_ENDS) if (lead <= end * (1 + 1e-9)) return tidy(end * mag);
  return tidy(10 * mag);
}

/** The coarsest 1-2-5 step that still gives the slider at least a hundred stops: about one per pixel of track. */
function stepFor(span: number, whole: boolean): number {
  const raw = span / 100;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const lead = raw / mag;
  const step = tidy((lead >= 5 ? 5 : lead >= 2 ? 2 : 1) * mag);
  return whole ? Math.max(1, step) : step;
}

// A whole number under one of these names is a count, not a quantity.
const COUNT_NAME = /(Hp|Max|Burst|Step|Mult|Count|Fan|Cap)$/;

/**
 * The slider a number gets, from the value written in the file: zero to a round
 * 2.5× of it, so the file value sits a third of the way along with room to
 * halve and to double. A negative number gets the same reach on both sides.
 */
export function rangeFor(key: string, file: number): Range {
  const reach = file === 0 ? 1 : roundUp(Math.abs(file) * 2.5);
  const min = file < 0 ? -reach : 0;
  const whole = Number.isInteger(file) && COUNT_NAME.test(key);
  return { min, max: reach, step: stepFor(reach - min, whole), whole };
}

/** The same range, stretched so it holds `value`: a typed number is never trapped off the end of its slider. */
export function reaching(r: Range, value: number): Range {
  if (value >= r.min && value <= r.max) return r;
  const min = value < r.min ? -roundUp(-value) : r.min;
  const max = value > r.max ? roundUp(value) : r.max;
  return { min, max, step: stepFor(max - min, r.whole), whole: r.whole };
}

/** The stop nearest to `raw`. Stops are multiples of the step, so they read as round numbers. */
export function snap(r: Range, raw: number): number {
  const v = Math.round(raw / r.step) * r.step;
  return tidy(Math.min(r.max, Math.max(r.min, v)));
}

/** Where a value sits along its range, 0..1 (clamped: the needle rests on the end stop). */
export function along(r: Range, value: number): number {
  const f = (value - r.min) / (r.max - r.min);
  return f < 0 ? 0 : f > 1 ? 1 : f;
}

/** A number as tuning.ts would spell it. */
export function print(n: number): string {
  return String(tidy(n));
}

/** What someone typed into a numeric field ("2.5", ".5", "2,5", "1e3"), or null if it is not a number. */
export function read(text: string): number | null {
  let t = text.trim();
  if (t.includes(",") && !t.includes(".")) t = t.replace(",", ".");
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) ? tidy(n) : null;
}

/**
 * The choices of a string setting. tuning.ts names the alternatives in the
 * comment beside the value ("endless" = …), so: the file's own value first, then
 * every quoted word of the comment, then whatever is live right now.
 */
export function optionsFor(file: string, comment: string, live: string = file): string[] {
  const out = [file];
  for (const m of comment.matchAll(/"([^"]+)"/g)) if (!out.includes(m[1])) out.push(m[1]);
  if (!out.includes(live)) out.push(live);
  return out;
}

/** One line of tuning.ts carrying `value`: paste it over the line of the same key. */
export function lineFor(entry: TuningDocEntry, value: TuningValue, file: TuningValue): string {
  let literal: string;
  if (typeof value === "string") {
    const union = optionsFor(String(file), entry.comment, value).map((o) => JSON.stringify(o)).join(" | ");
    literal = `${JSON.stringify(value)} as ${union}`;
  } else {
    literal = typeof value === "number" ? print(value) : String(value);
  }
  return `  ${entry.key}: ${literal},${entry.comment ? ` // ${entry.comment}` : ""}`;
}

/** Every line whose live value differs from the file, in the file's order. */
export function changedLines(doc: TuningDocSection[], file: TuningTable, live: TuningTable): string[] {
  const lines: string[] = [];
  for (const section of doc) {
    for (const entry of section.entries) {
      const k = entry.key;
      if (k in file && live[k] !== file[k]) lines.push(lineFor(entry, live[k], file[k]));
    }
  }
  return lines;
}
