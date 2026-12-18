// ─────────────────────────────────────────────────────────────────────────────
// print.ts — the checker's eyes: a take as a picture, and as a file.
//
// A picture is a waveform over a spectrogram. The frequency axis is logarithmic
// (25 Hz … 20 kHz), because that is how pitch is heard: an octave is the same
// height everywhere, so a sub drop, a 2.3 kHz ping and a hiss can all be judged
// in one frame. The bass is analysed with a long window (to tell 40 Hz from
// 60 Hz) and everything above with a short one (to tell one gatling round from
// the next) — one picture has to show both the weight and the rhythm.
//
// The WAV is for the day somebody with ears wants to listen to what the
// checker saw. Not part of the game: only tools/audio-check.mjs loads this.
// ─────────────────────────────────────────────────────────────────────────────
import { decibels, midOf, spectrum, type Reading, type Take } from "./scope.ts";

const BACK = "#0b0e13";
const INK = "#dfe6ee";
const DIM = "#8fa0b3";
const RULE = "rgba(255,255,255,0.13)";
const WAVE = "#7fd0ff";
const FLAG = "#ffd166";

const LOWEST = 25; // Hz at the bottom of the picture…
const HIGHEST = 20000; // …and at the top
const FLOOR_DB = -92; // black
const CEILING_DB = -10; // white-hot
const BASS_BELOW = 500; // Hz: under this the long window is used
const BASS_WINDOW = 4096;
const TOP_WINDOW = 1024;
const PITCH_TICKS = [50, 100, 200, 500, 1000, 2000, 5000, 10000];
const TIME_STEPS = [0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 30];

/** Level → colour: black, deep blue, violet, red, orange, pale yellow. */
const HEAT = (() => {
  const stops = [
    [0, 8, 10, 16], [0.18, 22, 30, 84], [0.4, 92, 32, 132], [0.6, 190, 52, 92], [0.8, 245, 132, 42], [0.93, 252, 222, 112], [1, 255, 255, 242],
  ];
  const table = new Uint8ClampedArray(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let s = 1;
    while (s < stops.length - 1 && stops[s][0] < t) s++;
    const a = stops[s - 1], b = stops[s];
    const u = (t - a[0]) / (b[0] - a[0]);
    for (let c = 0; c < 3; c++) table[i * 3 + c] = a[c + 1] + (b[c + 1] - a[c + 1]) * u;
  }
  return table;
})();

interface Row {
  window: number; // which analysis the row reads
  from: number; // first bin of the row's span…
  to: number; // …and last (inclusive); when the span holds no bin, both are the bin below and `blend` interpolates
  blend: number;
}

function rowsFor(height: number, rate: number): Row[] {
  const rows: Row[] = [];
  const octaves = Math.log(HIGHEST / LOWEST);
  for (let y = 0; y < height; y++) {
    const top = LOWEST * Math.exp(octaves * (1 - y / height)), bottom = LOWEST * Math.exp(octaves * (1 - (y + 1) / height));
    const window = Math.sqrt(top * bottom) < BASS_BELOW ? BASS_WINDOW : TOP_WINDOW;
    const b0 = (bottom * window) / rate, b1 = (top * window) / rate;
    const last = window / 2 - 1;
    if (Math.floor(b1) >= Math.ceil(b0)) rows.push({ window, from: Math.min(last, Math.ceil(b0)), to: Math.min(last, Math.floor(b1)), blend: -1 });
    else rows.push({ window, from: Math.min(last - 1, Math.floor(b0)), to: Math.min(last - 1, Math.floor(b0)), blend: (b0 + b1) / 2 - Math.floor(b0) });
  }
  return rows;
}

function label(seconds: number): string {
  return seconds >= 10 ? seconds.toFixed(0) : seconds >= 1 ? seconds.toFixed(seconds % 1 ? 1 : 0) : seconds >= 0.1 ? seconds.toFixed(1) : seconds.toFixed(seconds >= 0.01 ? 2 : 3);
}

/** One line of numbers for a take: what the table prints, and what its picture is captioned with. */
export function caption(r: Reading): string {
  const hz = r.centroid >= 1000 ? `${(r.centroid / 1000).toFixed(1)} kHz` : `${r.centroid.toFixed(0)} Hz`;
  return `${r.seconds.toFixed(2)} s · peak ${decibels(r.peak).toFixed(1)} dB · rms ${decibels(r.rms).toFixed(1)} dB · to the ear ${decibels(r.loud).toFixed(1)} dB · centre ${hz} · ${(r.low * 100).toFixed(0)} % under 250 Hz · clipped ${r.clipped}`;
}

/**
 * Draw a take: its name and numbers, the waveform (full height = full scale), the
 * spectrogram, and a flag for every mark. `compact` drops the small print for
 * contact sheets.
 */
export function picture(take: Take, reading: Reading, width = 1180, height = 560, compact = false): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext("2d")!;
  const font = (px: number, bold = false) => `${bold ? "bold " : ""}${px}px ui-monospace, "DejaVu Sans Mono", Menlo, Consolas, monospace`;
  g.fillStyle = BACK;
  g.fillRect(0, 0, width, height);

  // ── the heading ──
  const small = compact ? 10 : 12;
  g.textBaseline = "top";
  g.fillStyle = take.verdicts.some((v) => !v.ok) ? "#ff6b6b" : INK;
  g.font = font(compact ? 13 : 16, true);
  g.fillText(take.name, 8, 6);
  const nameWidth = g.measureText(take.name).width;
  g.fillStyle = DIM;
  g.font = font(small);
  g.fillText(take.about, 20 + nameWidth, compact ? 8 : 9, width - nameWidth - 28);
  g.fillText(caption(reading), 8, compact ? 23 : 28, width - 16);

  const left = compact ? 34 : 44, right = 8;
  const waveTop = compact ? 40 : 48, waveHeight = compact ? 34 : 58;
  const top = waveTop + waveHeight + 6, bottom = compact ? 14 : 20;
  const w = width - left - right, h = height - top - bottom;
  const mid = midOf(take);
  const n = mid.length;
  const seconds = n / take.rate;
  const perColumn = n / w;

  // ── the waveform: the loudest and quietest sample under every pixel ──
  g.fillStyle = "#11161d";
  g.fillRect(left, waveTop, w, waveHeight);
  g.fillStyle = WAVE;
  const half = waveHeight / 2;
  for (let x = 0; x < w; x++) {
    let lo = 0, hi = 0;
    const end = Math.min(n, Math.ceil((x + 1) * perColumn));
    for (let i = Math.floor(x * perColumn); i < end; i++) {
      if (mid[i] < lo) lo = mid[i];
      if (mid[i] > hi) hi = mid[i];
    }
    const y0 = waveTop + half - Math.min(1, hi) * half, y1 = waveTop + half - Math.max(-1, lo) * half;
    g.fillRect(left + x, y0, 1, Math.max(1, y1 - y0));
  }

  // ── the spectrogram ──
  const rows = rowsFor(h, take.rate);
  const image = g.createImageData(w, h);
  const bass = new Float32Array(BASS_WINDOW / 2), treble = new Float32Array(TOP_WINDOW / 2), glance = new Float32Array(TOP_WINDOW / 2);
  // a column wider than the short window would step over transients: look several times and keep the loudest
  const looks = Math.max(1, Math.min(6, Math.ceil(perColumn / (TOP_WINDOW / 2))));
  for (let x = 0; x < w; x++) {
    const centre = (x + 0.5) * perColumn;
    spectrum(mid, centre, BASS_WINDOW, bass);
    treble.fill(0);
    for (let k = 0; k < looks; k++) {
      spectrum(mid, (x + (k + 0.5) / looks) * perColumn, TOP_WINDOW, glance);
      for (let b = 0; b < treble.length; b++) if (glance[b] > treble[b]) treble[b] = glance[b];
    }
    for (let y = 0; y < h; y++) {
      const row = rows[y];
      const bins = row.window === BASS_WINDOW ? bass : treble;
      let level = 0;
      if (row.blend >= 0) level = bins[row.from] + (bins[row.from + 1] - bins[row.from]) * row.blend;
      else for (let b = row.from; b <= row.to; b++) if (bins[b] > level) level = bins[b];
      const heat = Math.max(0, Math.min(255, Math.round(((decibels(level) - FLOOR_DB) / (CEILING_DB - FLOOR_DB)) * 255)));
      const at = (y * w + x) * 4;
      image.data[at] = HEAT[heat * 3];
      image.data[at + 1] = HEAT[heat * 3 + 1];
      image.data[at + 2] = HEAT[heat * 3 + 2];
      image.data[at + 3] = 255;
    }
  }
  g.putImageData(image, left, top);

  // ── the axes ──
  g.font = font(compact ? 9 : 11);
  g.textBaseline = "middle";
  g.textAlign = "right";
  const octaves = Math.log(HIGHEST / LOWEST);
  for (const hz of PITCH_TICKS) {
    const y = top + h * (1 - Math.log(hz / LOWEST) / octaves);
    g.fillStyle = RULE;
    g.fillRect(left, Math.round(y), w, 1);
    g.fillStyle = DIM;
    g.fillText(hz >= 1000 ? `${hz / 1000}k` : String(hz), left - 5, y);
  }
  g.textBaseline = "top";
  g.textAlign = "center";
  const step = TIME_STEPS.find((s) => seconds / s <= (compact ? 7 : 14)) ?? 60;
  for (let t = 0; t <= seconds + 1e-9; t += step) {
    const x = left + (t / seconds) * w;
    g.fillStyle = RULE;
    g.fillRect(Math.round(x), top, 1, h);
    g.fillStyle = DIM;
    if (x < width - 14) g.fillText(label(Math.round(t / step) * step), x, top + h + 3);
  }

  // ── the marks: a flag where something was asked to happen, so the sound can be held against it ──
  g.textAlign = "left";
  g.font = font(compact ? 9 : 11);
  const lanes = [0, 0, 0, 0]; // right edge of the last label in each lane
  for (const mark of take.marks) {
    const x = left + (mark.at / seconds) * w;
    if (x < left || x > left + w) continue;
    g.fillStyle = "rgba(255,209,102,0.55)";
    for (let y = waveTop; y < top + h; y += 6) g.fillRect(Math.round(x), y, 1, 3);
    const textWidth = g.measureText(mark.label).width;
    let lane = lanes.findIndex((edge) => edge < x - 3);
    if (lane < 0) lane = 0;
    lanes[lane] = x + textWidth + 6;
    const tx = Math.min(x + 3, left + w - textWidth - 2), ty = top + 3 + lane * (compact ? 10 : 13);
    g.fillStyle = "rgba(11,14,19,0.7)";
    g.fillRect(tx - 2, ty - 1, textWidth + 4, compact ? 10 : 13);
    g.fillStyle = FLAG;
    g.fillText(mark.label, tx, ty);
  }
  return canvas;
}

/** Several pictures on one page, `columns` across: the contact sheet. */
export function sheet(cells: HTMLCanvasElement[], columns: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  const cw = cells[0].width, ch = cells[0].height, gap = 6;
  const rowCount = Math.ceil(cells.length / columns);
  canvas.width = columns * cw + (columns + 1) * gap;
  canvas.height = rowCount * ch + (rowCount + 1) * gap;
  const g = canvas.getContext("2d")!;
  g.fillStyle = "#1b222c";
  g.fillRect(0, 0, canvas.width, canvas.height);
  cells.forEach((cell, i) => g.drawImage(cell, gap + (i % columns) * (cw + gap), gap + Math.floor(i / columns) * (ch + gap)));
  return canvas;
}

function base64(bytes: Uint8Array): string {
  let text = "";
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}

/** A canvas as the bytes of a PNG file, base64. */
export function png(canvas: HTMLCanvasElement): string {
  return canvas.toDataURL("image/png").split(",")[1];
}

/** A take as the bytes of a 16-bit stereo WAV file, base64. */
export function wav(take: Take): string {
  const n = take.left.length;
  const bytes = new Uint8Array(44 + n * 4);
  const view = new DataView(bytes.buffer);
  const text = (at: number, s: string) => { for (let i = 0; i < s.length; i++) bytes[at + i] = s.charCodeAt(i); };
  text(0, "RIFF");
  view.setUint32(4, 36 + n * 4, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 2, true); // stereo
  view.setUint32(24, take.rate, true);
  view.setUint32(28, take.rate * 4, true);
  view.setUint16(32, 4, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, n * 4, true);
  const sample = (v: number) => Math.round(Math.max(-1, Math.min(1, Number.isFinite(v) ? v : 0)) * 32767);
  for (let i = 0; i < n; i++) {
    view.setInt16(44 + i * 4, sample(take.left[i]), true);
    view.setInt16(46 + i * 4, sample(take.right[i]), true);
  }
  return base64(bytes);
}
