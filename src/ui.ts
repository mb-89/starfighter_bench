// ─────────────────────────────────────────────────────────────────────────────
// ui.ts — game flow: title → play → pause / dead / win, checkpoints, ranking,
// the dev time controls. Polled once per frame from loop.ts, so it hot-swaps
// with everything else; the only state it owns lives in store.ts.
// ─────────────────────────────────────────────────────────────────────────────

import { store, newRun, type Screen } from "./store.ts";
import { createWorld, type GameEvent, type World } from "./world.ts";
import { sectorStart, SECTORS } from "./mission.ts";
import type { MenuInput } from "./input.ts";
import type { Engine } from "./render/engine.ts";
import * as audio from "./audio/audio.ts";

const BEST_KEY = "starfighter.best";
const MUTE_KEY = "starfighter.mute";
const SCALES = [0.1, 0.25, 0.5, 1, 2, 4];
const $ = (id: string) => document.getElementById(id)!;

function load(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
function save(key: string, v: string) {
  try { localStorage.setItem(key, v); } catch { /* storage may be unavailable */ }
}

export function initUi() {
  store.best = Number(load(BEST_KEY)) || 0;
  audio.setMuted(load(MUTE_KEY) === "1");
  paintMute();
  paintBest();
  show(store.screen);
  audio.setMusic(musicFor(store.screen, store.world));
}

function paintMute() {
  $("mute").textContent = audio.isMuted() ? "Sound off" : "Sound on";
}
function paintBest() {
  $("best").textContent = store.best > 0 ? `Best ${store.best.toLocaleString("en-US")}` : "";
}

function musicFor(s: Screen, w: World) {
  if (s === "title") return "title" as const;
  if (s === "dead") return "dead" as const;
  if (s === "win") return "win" as const;
  if (w.boss.phase > 0) return "boss" as const;
  return w.director.sector === 0 ? "s1" as const : "s2" as const;
}

function show(s: Screen) {
  store.screen = s;
  for (const id of ["title", "pause", "dead", "win"]) $(id).classList.toggle("on", id === s);
  document.body.classList.toggle("menu", s !== "play");
  $("touch").classList.toggle("on", s === "play");
}

function bank(w: World) {
  const r = store.run, st = w.stats;
  r.kills += st.kills; r.shots += st.shots; r.hits += st.hits;
  r.maxCombo = Math.max(r.maxCombo, st.maxCombo);
  r.time += w.time;
}

function launch(sector: number, score: number, engine: Engine) {
  const w = createWorld({ mode: "playing", sector, score, seed: (Math.random() * 0xffffffff) >>> 0 });
  w.director.step = sectorStart(sector);
  store.world = w;
  store.time.paused = false; store.time.pendingSteps = 0;
  engine.hud.reset();
  show("play");
  audio.setSuspended(false);
  audio.setMusic(musicFor("play", w));
}

function toTitle(engine: Engine) {
  store.world = createWorld({ mode: "attract", seed: (Math.random() * 0xffffffff) >>> 0 });
  store.botMem = null;
  engine.hud.reset();
  show("title");
  paintBest();
  audio.setSuspended(false);
  audio.setMusic("title");
}

function cycleScale(dir: number) {
  const t = store.time;
  t.paused = false;
  let idx = 0, bestD = Infinity;
  for (let i = 0; i < SCALES.length; i++) {
    const d = Math.abs(SCALES[i] - t.scale);
    if (d < bestD) { bestD = d; idx = i; }
  }
  t.scale = SCALES[Math.max(0, Math.min(SCALES.length - 1, idx + dir))];
}

/** Once per frame, before the sim: act on menu keys, clicks and mode changes. */
export function updateUi(m: MenuInput, engine: Engine) {
  const req = store.request;
  store.request = "";
  const w = store.world;

  if (m.mute || req === "mute") {
    audio.setMuted(!audio.isMuted());
    save(MUTE_KEY, audio.isMuted() ? "1" : "0");
    paintMute();
  }

  switch (store.screen) {
    case "title":
      if (m.confirm || req === "start") {
        store.run = newRun();
        const first = Math.max(0, Math.min(SECTORS.length - 1, Number(new URLSearchParams(location.search).get("sector")) || 0));
        store.run.sector = first;
        launch(first, 0, engine);
      }
      break;

    case "play":
      // dev time controls (see README): freeze + step, slow-mo, fast-forward
      if (m.step) { store.time.paused = true; store.time.pendingSteps += 1; }
      if (m.slower) cycleScale(-1);
      if (m.faster) cycleScale(+1);
      if (m.realtime) { store.time.scale = 1; store.time.paused = false; }

      if (w.mode === "dead") {
        bank(w);
        store.run.deaths++;
        const sec = SECTORS[store.run.sector];
        $("deadWhere").textContent = sec ? sec.sub : "";
        $("deadTxt").textContent = w.boss.phase > 0 && w.boss.phase < 4
          ? "The Archon is still out there. You re-enter at the gate with your sector score intact."
          : "You re-enter at the last slipgate with the score you carried through it.";
        show("dead");
        audio.setMusic("dead");
      } else if (w.mode === "victory") {
        bank(w);
        finish(w);
        show("win");
        audio.setMusic("win");
      } else if ((m.pause || req === "pause") && w.mode === "playing") {
        show("pause");
        audio.setSuspended(true);
      }
      break;

    case "pause":
      if (m.pause || m.confirm || req === "resume") {
        show("play");
        audio.setSuspended(false);
      } else if (m.restart) {
        bank(w);
        launch(store.run.sector, store.run.score, engine);
      } else if (m.quit || req === "title") {
        toTitle(engine);
      }
      break;

    case "dead":
      if (m.confirm || req === "retry") launch(store.run.sector, store.run.score, engine);
      else if (m.quit) toTitle(engine);
      break;

    case "win":
      if (m.confirm || req === "title") toTitle(engine);
      break;
  }
}

/** Events the flow cares about (called for every drained GameEvent). */
export function uiEvent(ev: GameEvent, w: World) {
  if (w.mode === "attract") return;
  if (ev.kind === "sector") {
    // passing a gate is the checkpoint
    store.run.sector = ev.a ?? 0;
    store.run.score = w.stats.score;
    audio.setMusic(musicFor("play", w));
  } else if (ev.kind === "bossSpawn") {
    audio.setMusic("boss");
  } else if (ev.kind === "bossDie") {
    audio.setMusic("none");
  }
}

function finish(w: World) {
  const r = store.run;
  const score = w.stats.score;
  const acc = r.shots > 0 ? Math.min(1, r.hits / r.shots) : 0;
  // rank: score carries it, deaths cost a grade each
  const tiers: [number, string][] = [[150000, "S"], [105000, "A"], [70000, "B"], [40000, "C"]];
  const order = ["S", "A", "B", "C", "D"];
  let gi = order.indexOf(tiers.find(([min]) => score >= min)?.[1] ?? "D");
  gi = Math.min(order.length - 1, gi + r.deaths);
  $("rank").textContent = order[gi];
  $("rank").dataset.rank = order[gi];
  const mm = Math.floor(r.time / 60), ss = Math.floor(r.time % 60);
  const rows: [string, string][] = [
    ["Score", score.toLocaleString("en-US")],
    ["Flight time", `${mm}:${String(ss).padStart(2, "0")}`],
    ["Kills", String(r.kills)],
    ["Accuracy", `${Math.round(acc * 100)}%`],
    ["Best chain", String(r.maxCombo)],
    ["Ships lost", String(r.deaths)],
  ];
  const el = $("stats");
  el.textContent = "";
  for (const [k, v] of rows) {
    const d = document.createElement("div");
    d.className = "stat";
    const a = document.createElement("span"); a.textContent = k;
    const b = document.createElement("b"); b.textContent = v;
    d.append(a, b);
    el.append(d);
  }
  if (score > store.best) {
    store.best = score;
    save(BEST_KEY, String(score));
    const d = document.createElement("div");
    d.className = "stat new";
    d.textContent = "New best score";
    el.append(d);
  }
}
