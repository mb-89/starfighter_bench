#!/usr/bin/env node
// Counts tokens and list-price cost of a Claude Code session from its transcripts:
// the main transcript and every sub-agent transcript next to it.
//
//   node bench/count-cost.mjs                       newest session of the current folder
//   node bench/count-cost.mjs <session.jsonl>       a given transcript
//   node bench/count-cost.mjs --since 2026-12-17T20:00Z --until 2026-12-17T21:30Z
//
// Transcripts live in ~/.claude/projects/<working folder with / replaced by ->/<id>.jsonl, the
// sub-agents' in ~/.claude/projects/<...>/<id>/subagents/*.jsonl. Usage is summed once per
// API message id. Not counted: requests that left no transcript line (some compactions,
// a container that died mid-request). Prices: bench/prices.json. A model without a price there
// stops the count with exit code 2: a run must never look cheaper than it was.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const prices = JSON.parse(fs.readFileSync(path.join(here, "prices.json"), "utf8"));
const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : null; };
const since = opt("since") ? Date.parse(opt("since")) : -Infinity;
const until = opt("until") ? Date.parse(opt("until")) : Infinity;

let main = args.find((a) => a.endsWith(".jsonl"));
if (!main) {
  const proj = path.join(os.homedir(), ".claude/projects", process.cwd().replace(/[^A-Za-z0-9]/g, "-"));
  const files = fs.existsSync(proj) ? fs.readdirSync(proj).filter((f) => f.endsWith(".jsonl")).map((f) => path.join(proj, f)) : [];
  main = files.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0];
  if (!main) { console.error(`no transcript found in ${proj}; pass a .jsonl path`); process.exit(1); }
}
const subDir = path.join(main.replace(/\.jsonl$/, ""), "subagents");
const sources = [["main", main], ...(fs.existsSync(subDir) ? fs.readdirSync(subDir).filter((f) => f.endsWith(".jsonl")).map((f) => ["subagent", path.join(subDir, f)]) : [])];

const zero = () => ({ calls: 0, input: 0, cache_write_5m: 0, cache_write_1h: 0, cache_read: 0, output: 0, thinking: 0, usd: 0 });
const byPart = { main: zero(), subagent: zero() };
const byModel = {};
const unpriced = new Set();
let first = Infinity, last = -Infinity;

for (const [part, file] of sources) {
  const seen = new Map(); // message id -> last usage line (a message is logged once per content block)
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    if (!line.trim()) continue;
    let d; try { d = JSON.parse(line); } catch { continue; }
    const m = d.message;
    if (d.type !== "assistant" || !m?.usage || !m.id) continue;
    const t = Date.parse(d.timestamp);
    if (t < since || t > until) continue;
    seen.set(m.id, { model: m.model, u: m.usage, t });
  }
  for (const { model, u, t } of seen.values()) {
    if (model === "<synthetic>") continue;
    first = Math.min(first, t); last = Math.max(last, t);
    const cc = u.cache_creation ?? {};
    const w1h = cc.ephemeral_1h_input_tokens ?? 0;
    const w5m = cc.ephemeral_5m_input_tokens ?? Math.max(0, (u.cache_creation_input_tokens ?? 0) - w1h);
    const row = { calls: 1, input: u.input_tokens ?? 0, cache_write_5m: w5m, cache_write_1h: w1h, cache_read: u.cache_read_input_tokens ?? 0, output: u.output_tokens ?? 0, thinking: u.output_tokens_details?.thinking_tokens ?? 0 };
    const p = prices[model];
    if (!p) unpriced.add(model);
    row.usd = p ? (row.input * p.input + row.cache_write_5m * p.cache_write_5m + row.cache_write_1h * p.cache_write_1h + row.cache_read * p.cache_read + row.output * p.output) / 1e6 : 0;
    byModel[model] ??= zero();
    for (const tgt of [byPart[part], byModel[model]]) for (const k of Object.keys(row)) tgt[k] += row[k];
  }
}

if (unpriced.size) {
  console.error(`count-cost: no price for ${[...unpriced].join(", ")}. Look up the list price, add it to bench/prices.json, and run again.`);
  process.exit(2);
}

const total = zero();
for (const p of Object.values(byPart)) for (const k of Object.keys(total)) total[k] += p[k];
const usdOf = (r) => {
  const out = {};
  for (const [model, x] of Object.entries(byModel)) {
    const p = prices[model]; if (!p) continue;
    for (const k of ["input", "cache_write_5m", "cache_write_1h", "cache_read", "output"]) out[k] = (out[k] ?? 0) + (x[k] * p[k]) / 1e6;
  }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, +v.toFixed(2)]));
};
const round = (r) => ({ ...r, usd: +r.usd.toFixed(2) });
console.log(JSON.stringify({
  method: "transcript-count",
  transcript: main,
  subagent_transcripts: sources.length - 1,
  first: Number.isFinite(first) ? new Date(first).toISOString() : null,
  last: Number.isFinite(last) ? new Date(last).toISOString() : null,
  wall_minutes: Number.isFinite(first) ? Math.round((last - first) / 60000) : null,
  usd: +total.usd.toFixed(2),
  usd_by_kind: usdOf(),
  tokens: round(total),
  by_part: { main: round(byPart.main), subagent: round(byPart.subagent) },
  by_model: Object.fromEntries(Object.entries(byModel).map(([k, v]) => [k, round(v)])),
}, null, 2));
