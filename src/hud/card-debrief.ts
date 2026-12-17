// card-debrief.ts — the debrief, once mission.mode is "results".
//
// The rank is the headline (stamped large), the numbers behind it follow one
// line at a time, and the way back into the cockpit is the last thing to
// appear — on the same beat the loop starts accepting it (mission.t > 1 s).
// Everything is timed off mission.t, which lives in the world: pause freezes
// the reveal, and a rebuilt HUD lands on the same frame of it.
import "./cards.css";
import type { MissionStats } from "../world.ts";
import type { FrameView } from "../loop.ts";
import { touchTap } from "../input.ts";
import type { HudEnv, Instrument } from "./layout.ts";
import { h, attrWriter, classWriter, numberWriter, opacityWriter, placeWriter, shownWriter, textWriter } from "./dom.ts";
import { clamp01, easeBack, easeOut } from "./motion.ts";
import { createGlyph } from "./glyphs.ts";

const RANK_AT = 0.35; // seconds into the debrief the rank lands
const ROWS_AT = 0.75; // …the first line of numbers follows
const ROW_GAP = 0.11;
const AGAIN_AT = 1.0; // loop.ts ignores "confirm" before this

function clockText(tenths: number): string {
  const sec = Math.floor(tenths / 10) % 60;
  return `${Math.floor(tenths / 600)}:${sec < 10 ? "0" : ""}${sec}.${tenths % 10}`;
}

function grouped(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

interface Row { fade: (v: number) => void; set: (v: number) => void; read: (s: MissionStats, score: number) => number; }

export function createDebriefCard(slot: HTMLElement, env: HudEnv): Instrument {
  const root = slot.appendChild(h("div", "fi-debrief"));
  const setShown = shownWriter(root, false);
  const fade = opacityWriter(root);
  const card = root.appendChild(h("div", "fi-plate fi-debrief-card"));

  const head = card.appendChild(h("div", "fi-debrief-head"));
  head.appendChild(h("span", "fi-label", "SORTIE DEBRIEF"));
  const verdict = head.appendChild(h("span", "fi-debrief-verdict"));
  const setVerdict = textWriter(verdict);
  const setVerdictTone = attrWriter(verdict, "data-tone");

  const main = card.appendChild(h("div", "fi-debrief-main"));
  const rankBox = main.appendChild(h("div", "fi-rank"));
  rankBox.appendChild(h("div", "fi-label", "RANK"));
  const letter = rankBox.appendChild(h("div", "fi-rank-letter"));
  const setRank = textWriter(letter);
  const setRankTone = attrWriter(letter, "data-tone");
  const stamp = placeWriter(letter);
  const fadeRank = opacityWriter(letter);

  const table = main.appendChild(h("div", "fi-debrief-stats"));
  const rows: Row[] = [];
  const row = (label: string, format: (n: number) => string, read: Row["read"], big = false) => {
    const el = table.appendChild(h("div", big ? "fi-debrief-row is-big" : "fi-debrief-row"));
    el.appendChild(h("span", "fi-label", label));
    rows.push({ fade: opacityWriter(el), set: numberWriter(el.appendChild(h("span", "fi-read")), format), read });
  };
  row("SCORE", grouped, (_s, score) => score, true);
  row("ACCURACY", (n) => (n < 0 ? "—" : n + "%"), (s) => (s.shots > 0 ? Math.round((s.shotsHit / s.shots) * 100) : -1));
  row("KILLS", String, (s) => s.kills);
  row("BEST CHAIN", String, (s) => s.bestCombo);
  row("DAMAGE TAKEN", String, (s) => Math.round(s.damageTaken));
  row("DEATHS", String, (s) => s.deaths);
  row("TIME", clockText, (s) => Math.round(s.time * 10));

  const again = card.appendChild(h("div", "fi-debrief-again"));
  again.dataset.ui = "";
  const fadeAgain = opacityWriter(again);
  const armAgain = classWriter(again, "is-armed");
  const confirm = createGlyph("confirm");
  again.append(confirm.el, h("span", "", "FLY AGAIN"));
  // a finger has no confirm key: the prompt itself is the button
  const onTap = (e: PointerEvent) => { if (e.pointerType !== "mouse") touchTap("confirm"); };
  again.addEventListener("pointerdown", onTap);

  return {
    name: "debrief card",
    frame(view: FrameView) {
      const m = view.w.mission;
      const on = m.mode === "results";
      setShown(on);
      if (!on) return;
      const t = m.t;
      const still = env.calm;
      fade(easeOut(clamp01(t / 0.3)));

      const st = m.stats;
      setVerdict(st.bossKilled ? "FRIGATE DESTROYED" : "FRIGATE ESCAPED");
      setVerdictTone(st.bossKilled ? "ready" : "caution");

      const rank = m.rank || "–";
      setRank(rank);
      setRankTone(rank === "S" ? "ready" : rank === "A" ? "ink" : rank === "B" ? "nominal" : rank === "C" ? "caution" : "off");
      const land = clamp01((t - RANK_AT) / 0.26);
      fadeRank(still ? 1 : clamp01(land * 3));
      stamp(0, 0, still ? 1 : 2.6 - 1.6 * easeBack(land));

      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        r.set(r.read(st, view.w.score));
        r.fade(still ? 1 : clamp01((t - ROWS_AT - i * ROW_GAP) / 0.2));
      }

      fadeAgain(clamp01((t - AGAIN_AT) / 0.3));
      armAgain(t > AGAIN_AT);
      confirm.update(view.meta);
    },
    dispose() {
      again.removeEventListener("pointerdown", onTap);
      root.remove();
    },
  };
}
