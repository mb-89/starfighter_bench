#!/usr/bin/env node
// Builds judging/results/summary.md and judging/results/summary.csv from judging/results/<entry>/result.json.
// Each collector's summary(data) gives its rows; DERIVED below adds rows computed across collectors.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { readJson } from "./lib/util.mjs";
import { renderHtml } from "./html.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const config = readJson(path.join(ROOT, "bench/config.json"));
const resultsDir = path.join(ROOT, config.resultsDir);

const collectorDir = path.join(ROOT, "bench/collectors");
const collectors = [];
for (const f of fs.readdirSync(collectorDir).filter((f) => f.endsWith(".mjs")).sort()) {
  const c = (await import(pathToFileURL(path.join(collectorDir, f)))).default;
  if (c?.id) collectors.push(c);
}

// Rows computed from other rows. Add new ones here.
const DERIVED = [
  ["$ per src kLOC", (r) => (r["cost $"] && r["src kLOC"] ? +(r["cost $"] / r["src kLOC"]).toFixed(2) : null)],
  ["rating per $10", (r) => (r["rating (1-7)"] && r["cost $"] ? +((r["rating (1-7)"] / r["cost $"]) * 10).toFixed(2) : null)],
];

const results = fs.existsSync(resultsDir)
  ? fs.readdirSync(resultsDir).map((d) => readJson(path.join(resultsDir, d, "result.json"))).filter(Boolean)
  : [];
results.sort((a, b) => (a.collectors.meta?.data?.bench?.cost?.usd ?? 1e9) - (b.collectors.meta?.data?.bench?.cost?.usd ?? 1e9));

const rowNames = [];
const table = results.map((res) => {
  const row = {};
  for (const c of collectors) {
    const r = res.collectors[c.id];
    if (!r || !c.summary) continue;
    let s = {};
    try { s = r.status === "error" ? { [c.id]: "ERROR" } : c.summary(r.data, r); } catch (e) { s = { [c.id]: `summary error: ${e.message}` }; }
    for (const [k, v] of Object.entries(s)) { row[k] = v; if (!rowNames.includes(k)) rowNames.push(k); }
  }
  for (const [k, f] of DERIVED) { row[k] = f(row); if (!rowNames.includes(k)) rowNames.push(k); }
  return row;
});

const fmt = (v) => (v == null || v === "" ? "–" : String(v));
const names = results.map((r) => r.entry);
let md = `# Benchmark summary\n\nGenerated ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC by \`node bench/report.mjs\`. `;
md += `Entries are sorted by cost. A dash means not measured. What each row means: \`bench/README.md\`.\n\n`;
md += `| | ${names.map((n) => `\`${n}\``).join(" | ")} |\n|---|${names.map(() => "---").join("|")}|\n`;
md += `| commit | ${results.map((r) => `\`${r.sha.slice(0, 7)}\``).join(" | ")} |\n`;
for (const k of rowNames) md += `| ${k} | ${table.map((r) => fmt(r[k])).join(" | ")} |\n`;

for (const res of results) {
  md += `\n## ${res.entry}\n\n`;
  const meta = res.collectors.meta?.data?.bench ?? {};
  if (meta.title) md += `**${meta.title}**. `;
  if (meta.summary) md += meta.summary;
  md += "\n\n";
  const failing = Object.entries(res.collectors).filter(([, r]) => r.status === "fail" || r.status === "error");
  for (const [id, r] of failing) {
    md += `- **${id}: ${r.status}**`;
    if (r.data?.tail) md += `\n\n  \`\`\`\n  ${r.data.tail.split("\n").join("\n  ")}\n  \`\`\``;
    if (r.data?.errors?.length) md += ` ${r.data.errors.slice(0, 5).map((e) => `\`${e}\``).join("; ")}`;
    if (r.data?.error) md += ` \`${r.data.error.split("\n")[0]}\``;
    if (r.data?.missing?.length) md += ` missing: ${r.data.missing.join(", ")}`;
    md += "\n";
  }
  const sc = res.collectors.selfcheck?.data?.results;
  if (sc) for (const [name, r] of Object.entries(sc)) md += `- own check \`${name}\` (\`${r.command}\`): exit ${r.code}, ${r.seconds} s\n`;
  const notes = res.collectors.ratings?.data?.notes ?? [];
  for (const n of notes) if (n.notes) md += `- play-test, ${n.rater ?? "?"} ${n.date ?? ""}: ${n.notes}\n`;
  const shots = res.collectors.browser?.data?.shots ?? [];
  if (shots.length) md += `\n${shots.map((s) => `<img src="${res.entry}/${s}" width="320" alt="${s}">`).join(" ")}\n`;
}

fs.mkdirSync(resultsDir, { recursive: true });
fs.writeFileSync(path.join(resultsDir, "summary.md"), md);
const csvCell = (v) => (/[",\n]/.test(String(v ?? "")) ? `"${String(v).replace(/"/g, '""')}"` : String(v ?? ""));
const csv = [["metric", ...names], ["commit", ...results.map((r) => r.sha)], ...rowNames.map((k) => [k, ...table.map((r) => r[k])])]
  .map((row) => row.map(csvCell).join(",")).join("\n") + "\n";
fs.writeFileSync(path.join(resultsDir, "summary.csv"), csv);
const findings = readJson(path.join(resultsDir, "findings.json"), {});
fs.writeFileSync(path.join(resultsDir, "index.html"), renderHtml({ results, table, rowNames, resultsDir, findings }));
console.log(`\n[bench] wrote judging/results/index.html, summary.md and summary.csv (${results.length} entries)`);
