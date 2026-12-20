// Renders results/index.html: one self-contained page (screenshots inlined), grouped by series.
// Called by report.mjs with the same rows the Markdown summary uses.
import fs from "node:fs";
import path from "node:path";

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const money = (v) => (v == null ? "–" : v >= 100 ? `$${Math.round(v)}` : `$${(+v).toFixed(v < 20 ? 2 : 0)}`);
const shotUri = (dir, rel) => {
  const f = path.join(dir, rel);
  return fs.existsSync(f) ? `data:image/jpeg;base64,${fs.readFileSync(f).toString("base64")}` : null;
};

// Bars as HTML rows. log: widths on a log scale (for values that span orders of magnitude).
function bars(items, { log = false, fmt = (v) => v } = {}) {
  const vals = items.map((i) => i.v).filter((v) => typeof v === "number" && v > 0);
  if (!vals.length) return `<p class="muted">not measured</p>`;
  const max = Math.max(...vals), min = Math.min(...vals);
  const lo = log ? Math.log10(min) - 0.35 : 0, hi = log ? Math.log10(max) : max;
  const w = (v) => (typeof v !== "number" || v <= 0 ? 0 : Math.max(2, (((log ? Math.log10(v) : v) - lo) / (hi - lo || 1)) * 82));
  return `<div class="bars">${items.map((i) => `
    <div class="bar" title="${esc(i.name)}: ${esc(fmt(i.v))}">
      <span class="bn">${esc(i.label)}</span>
      <span class="bt"><span class="bf" style="width:${w(i.v).toFixed(1)}%"></span><span class="bv">${esc(i.v == null ? "–" : fmt(i.v))}</span></span>
    </div>`).join("")}</div>`;
}

export function renderHtml({ results, table, rowNames, resultsDir, findings }) {
  const rows = results.map((res, i) => ({ res, row: table[i], meta: res.collectors.meta?.data?.bench ?? {} }));
  const seriesIds = [...new Set(rows.map((r) => String(r.meta.series ?? "?")))].sort();
  const generated = new Date().toISOString().slice(0, 16).replace("T", " ");

  const series = seriesIds.map((sid) => {
    const rs = rows.filter((r) => String(r.meta.series ?? "?") === sid);
    const f = findings?.[sid] ?? {};
    const short = (r) => r.res.entry.replace(/^entry-/, "");
    const cards = rs.map((r) => {
      const shots = r.res.collectors.browser?.data?.shots ?? [];
      const pic = shotUri(path.join(resultsDir, r.res.entry), shots.find((s) => s.includes("demo")) ?? shots.find((s) => s.includes("steer")) ?? shots[0] ?? "");
      const h = r.meta.harness ?? {};
      return `<article class="card${r.meta.baseline ? " base" : ""}">
        ${pic ? `<img src="${pic}" alt="Screenshot of ${esc(r.meta.title ?? r.res.entry)} in play">` : `<div class="noimg">no screenshot</div>`}
        <div class="cb">
          <p class="cost">${r.meta.baseline ? "Seed" : money(r.meta.cost?.usd)}<small>${esc(r.meta.baseline ? "starting point, not a run" : r.meta.cost?.method ?? "")}</small></p>
          <h3>${esc(r.meta.title ?? r.res.entry)}</h3>
          ${r.meta.baseline ? "" : `<p class="who">${esc(h.model ?? "?")} · effort ${esc(h.effort ?? "?")} · ${h.multi_agent ? "multi-agent" : "one agent"} · ${esc(r.meta.wall_minutes ?? "?")} min</p>`}
          <p>${esc(r.meta.summary ?? "")}</p>
          <p class="branch"><code>${esc(r.res.entry)}</code> at <code>${esc(r.res.sha.slice(0, 7))}</code></p>
        </div></article>`;
    }).join("");

    const metric = (key, label, opts) => `<section class="chart"><h4>${esc(label)}</h4>${bars(rs.map((r) => ({ name: r.res.entry, label: short(r), v: r.row[key] })), opts)}</section>`;
    const charts = [
      metric("cost $", "Cost, list price (log scale)", { log: true, fmt: money }),
      metric("wall min", "Wall time, minutes (log scale)", { log: true }),
      metric("src kLOC", "Game code, thousand lines"),
      metric("test kLOC", "Test code, thousand lines"),
      metric("js gz kB", "Shipped JavaScript, kB gzipped"),
      metric("rating (1-7)", "Play-test rating, 1 to 7"),
    ].join("");

    const tbl = `<div class="scroll"><table><thead><tr><th>Measure</th>${rs.map((r) => `<th>${esc(short(r))}</th>`).join("")}</tr></thead><tbody>
      ${rowNames.map((k) => `<tr><td>${esc(k)}</td>${rs.map((r) => {
        const v = r.row[k];
        const bad = typeof v === "string" && /FAIL|ERROR|absent|missing/.test(v);
        return `<td class="${bad ? "bad" : ""}">${esc(v == null || v === "" ? "–" : v)}</td>`;
      }).join("")}</tr>`).join("")}
    </tbody></table></div>`;

    const details = rs.map((r) => {
      const shots = r.res.collectors.browser?.data?.shots ?? [];
      const imgs = shots.map((s) => { const u = shotUri(path.join(resultsDir, r.res.entry), s); return u ? `<figure><img src="${u}" alt="${esc(s)}" loading="lazy"><figcaption>${esc(s.replace(/^shots\/\d-|\.jpg$/g, "").replace(/-/g, " "))}</figcaption></figure>` : ""; }).join("");
      const notes = (r.res.collectors.ratings?.data?.notes ?? []).filter((n) => n.notes).map((n) => `<li><b>Play test, ${esc(n.rater ?? "?")} ${esc(n.date ?? "")}:</b> ${esc(n.notes)}</li>`);
      const checks = Object.entries(r.res.collectors.selfcheck?.data?.results ?? {}).map(([name, c]) => `<li>Own check <code>${esc(name)}</code>: exit ${esc(c.code)} in ${esc(c.seconds)} s<pre>${esc(c.tail.split("\n").slice(-6).join("\n"))}</pre></li>`);
      const fails = Object.entries(r.res.collectors).filter(([, c]) => c.status === "fail" || c.status === "error").map(([id, c]) => `<li class="bad"><b>${esc(id)}: ${esc(c.status)}</b> ${esc((c.data?.errors ?? []).slice(0, 3).join("; ") || c.data?.tail || c.data?.error || "")}</li>`);
      return `<details><summary><b>${esc(r.meta.title ?? r.res.entry)}</b> <span class="muted">${esc(r.res.entry)}: screenshots, own checks, notes</span></summary>
        <div class="gallery">${imgs || `<p class="muted">no screenshots</p>`}</div>
        <ul>${[...fails, ...notes, ...checks].join("") || "<li>nothing to note</li>"}</ul>
        <p class="muted">Started from: ${esc(r.meta.started_from ?? "?")}. Person during the run: ${esc(r.meta.human_input ?? "?")}.</p>
      </details>`;
    }).join("");

    return `<section class="series" id="series-${esc(sid)}">
      <div class="wrap">
        <h2>Series ${esc(sid)}${rs[0]?.meta.brief ? ` · brief <code>${esc(rs[0].meta.brief)}</code>` : ""}</h2>
        ${f.headline ? `<p class="lede">${esc(f.headline)}</p>` : ""}
        ${f.points?.length ? `<ul class="points">${f.points.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>` : ""}
        <div class="cards">${cards}</div>
        <h3 class="sub">What the money bought</h3>
        <div class="charts">${charts}</div>
        <h3 class="sub">Every measure</h3>
        ${tbl}
        <h3 class="sub">Per entry</h3>
        ${details}
      </div>
    </section>`;
  }).join("");

  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Starfighter benchmark</title>
<meta name="claude:search" content="A benchmark report comparing coding agents that each built the same browser space-shooter game. It shows each entry's cost, time, code size, checks and screenshots, grouped by series, with bar charts and a full table of measures. Similar to a model leaderboard or an engineering scorecard.">
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@400;500;700&display=swap" rel="stylesheet">
<style>
:root{color-scheme:light dark;--bg:light-dark(#fff,#1a1a19);--ink:light-dark(#111,#eeeeea);--mute:light-dark(#5d5d58,#a9a9a2);--plane:light-dark(#d8d8d4,#2a2a28);--line:light-dark(#c4c4bf,#3a3a37);--bar:light-dark(#257de0,#338ced);--acc:#ffe600;--bad:light-dark(#b3261e,#ff8a80)}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
*{box-sizing:border-box;min-width:0}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 "Hanken Grotesk",system-ui,sans-serif;overflow-x:clip}
pre,.scroll{overflow-x:auto}code{overflow-wrap:anywhere;font-size:.92em}
.wrap{max-width:1240px;margin:0 auto;padding:0 20px}
header{background:var(--plane);padding:40px 0 32px}
h1{font-size:clamp(32px,5vw,52px);line-height:1.05;font-weight:500;margin:0 0 12px}
header p{max-width:68ch;margin:0 0 8px}
.muted{color:var(--mute)}
.series{padding:36px 0 48px;border-bottom:1px solid var(--line)}
h2{font-size:30px;line-height:1.1;font-weight:500;margin:0 0 10px}
.lede{font-size:20px;line-height:1.4;max-width:70ch;margin:0 0 10px}
.points{max-width:80ch;padding-left:1.2em;margin:0 0 24px}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,250px),1fr));gap:16px;margin:8px 0 8px}
.card{border:1px solid var(--line);background:var(--bg)}.card.base{background:var(--plane)}
.card img,.noimg{display:block;width:100%;aspect-ratio:16/9;object-fit:cover;background:#000}
.noimg{display:grid;place-items:center;color:#aaa}
.cb{padding:14px 16px 16px}.cb p{margin:0 0 8px}
.cost{font-size:40px;line-height:1;font-weight:700;margin:0 0 6px}
.cost small{font-size:13px;font-weight:400;color:var(--mute);margin-left:8px}
.card h3{font-size:19px;margin:0 0 4px;line-height:1.2}
.who{color:var(--mute);font-size:14px}.branch{font-size:13px;color:var(--mute)}
.sub{font-size:20px;font-weight:500;margin:36px 0 12px}
.charts{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:20px 32px}
.chart h4{font-size:15px;font-weight:500;margin:0 0 8px}
.bar{display:grid;grid-template-columns:5.5em minmax(0,1fr);align-items:center;gap:8px;margin:0 0 6px;font-size:14px}
.bn{color:var(--mute);text-align:right}
.bt{display:flex;align-items:center;gap:6px;height:22px}
.bf{display:block;height:14px;background:var(--bar);border-radius:0 4px 4px 0;flex:none}
.bar:hover .bf{filter:brightness(1.15)}
.bv{font-variant-numeric:tabular-nums;white-space:nowrap}
table{border-collapse:collapse;width:100%;font-size:14px;font-variant-numeric:tabular-nums}
th,td{border-bottom:1px solid var(--line);padding:6px 10px;text-align:left;vertical-align:top}
thead th{border-bottom:2px solid var(--ink)}
td:first-child{color:var(--mute);white-space:nowrap}
.bad{color:var(--bad)}
details{border-top:1px solid var(--line);padding:12px 0}
summary{cursor:pointer;min-height:28px}
.gallery{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,260px),1fr));gap:10px;margin:12px 0}
figure{margin:0}figure img{width:100%;display:block}figcaption{font-size:13px;color:var(--mute)}
pre{background:var(--plane);padding:8px;font-size:12px;margin:6px 0}
.mark{background:var(--acc);color:#111;padding:0 4px}
footer{padding:28px 0 40px;color:var(--mute);font-size:14px}
</style></head><body>
<header><div class="wrap">
<h1>Starfighter benchmark</h1>
<p>Coding agents each build the same browser space shooter from the same brief. Each entry is one run, on its own branch. <span class="mark">Entries are compared only within their series</span>: a series changes when the brief, the starting point or the rules change.</p>
<p class="muted">${rows.length} entries in ${seriesIds.length} series · generated ${esc(generated)} UTC by <code>node bench/report.mjs</code></p>
</div></header>
${series}
<footer><div class="wrap">
<p>Costs are list-price equivalents, as each entry records them (<code>cost method</code>: transcript-count is measured, self-estimate is the agent's own figure). Screenshots come from headless Chromium rendering in software at a few frames per second, so they show the look, not the frame rate, and game time in them runs slow. Fun, feel, sound and real-GPU performance come only from play tests (<code>ratings/</code>).</p>
</div></footer>
</body></html>
`;
}
