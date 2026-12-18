// hud.ts — the DOM overlay: reticles, lock box, meters, score/combo, comms,
// sector banners, boss bar, warnings, score popups, and the title / results /
// pause screens. Reads world state; never writes it.
import * as THREE from "three";
import type { World, GameEvent } from "../world.ts";
import type { Tuning } from "../tuning.ts";
import { store } from "../store.ts";
import { comboMult } from "../systems/combat.ts";
import { grade } from "../systems/mission.ts";
import { firePoint, sightPoint, CONVERGE_Z } from "../systems/aim.ts";
import { BINDINGS, held, keyLabel, onLayoutKnown, type Action } from "../input.ts";

const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
/** The label for an action on the current device. */
export function actionLabel(a: Action, pad: boolean) {
  const b = BINDINGS[a];
  return pad ? b.pad : keyLabel(b.keys[0]);
}
function capHtml(a: Action, pad: boolean) {
  const l = actionLabel(a, pad);
  const cls = pad ? `kc pad${l.length > 1 ? " wide" : ""} p${l}` : "kc";
  return `<span class="${cls}">${esc(l)}</span>`;
}
const LIST: Array<[string, Action[], Action[]]> = [
  ["Steer", ["up", "left", "down", "right"], ["up"]],
  ["Gatling · hold", ["gatling"], ["gatling"]],
  ["Artillery", ["artillery"], ["artillery"]],
  ["Rocket · on lock", ["rocket"], ["rocket"]],
  ["Barrel roll · deflects fire", ["rollLeft", "rollRight"], ["rollLeft", "rollRight"]],
  ["Boost · hold", ["boost"], ["boost"]],
  ["Brake · hold", ["brake"], ["brake"]],
  ["Pause", ["pause"], ["pause"]],
];

const $ = (id: string) => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`missing #${id}`);
  return el;
};

interface Popup { el: HTMLElement; t: number; x: number; y: number; z: number; }

export class Hud {
  private el = {
    root: $("hud"), reticleFar: $("reticleFar"), reticleNear: $("reticleNear"), lockbox: $("lockbox"),
    score: $("score"), mult: $("mult"), combofill: $("combofill"), combo: $("combo"),
    shieldfill: $("shieldfill"), shieldval: $("shieldval"), shieldpanel: $("shieldpanel"),
    speedfill: $("speedfill"), heatfill: $("heatfill"), heatlbl: $("heatlbl"), artyfill: $("artyfill"), rockets: $("rockets"),
    banner: $("banner"), bannerTitle: $("bannerTitle"), bannerSub: $("bannerSub"),
    bossbar: $("bossbar"), bossfill: $("bossfill"), bossname: $("bossname"),
    warning: $("warning"), comms: $("comms"), commsWho: $("commsWho"), commsText: $("commsText"),
    popups: $("popups"), title: $("title"), results: $("results"), resultsBody: $("resultsBody"),
    resultsHead: $("resultsHead"), rank: $("rank"), pause: $("pause"), dev: $("dev"), stats: $("stats"),
    timestate: $("timestate"), pad: $("pad"), prompt: $("prompt"), hitmark: $("hitmark"), progress: $("progressfill"),
    retry: $("retry"), controls: $("controls"), pausecontrols: $("pausecontrols"), steerkeys: $("steerkeys"),
    resumehint: $("resumehint"),
  };
  private caps = Array.from(document.querySelectorAll<HTMLElement>(".kc[data-act]"));
  private capsFor: boolean | null = null; // which device the icons are drawn for
  private comms: Array<{ who: string; text: string }> = [];
  private commsT = 0;
  private commsShown = 0;
  private commsFull = "";
  private bannerT = 0;
  private warnT = 0;
  private hitT = 0;
  private popups: Popup[] = [];
  private lastMode = "";
  private v = new THREE.Vector3();
  private lastScore = -1;

  constructor() {
    onLayoutKnown(() => { this.capsFor = null; });
  }

  /** Draw every key icon + control list for keyboard or gamepad. */
  private drawCaps(pad: boolean) {
    this.capsFor = pad;
    for (const el of this.caps) {
      const a = el.dataset.act as Action;
      const l = actionLabel(a, pad);
      el.textContent = l;
      el.className = pad ? `kc pad${l.length > 1 ? " wide" : ""} p${l}` : "kc";
    }
    // with a pad, the 4-key steering cluster collapses to one stick icon
    this.el.steerkeys.classList.toggle("pad", pad);
    this.caps.forEach((el) => { if (pad && el.parentElement === this.el.steerkeys && el.dataset.act !== "up") el.style.display = "none"; else el.style.display = ""; });
    const rows = LIST.map(([name, kb, gp]) =>
      `<span>${name}</span><div>${kb.map((a) => capHtml(a, false)).join("")}</div><div>${(gp[0] === "up" ? ["up" as Action] : gp).map((a) => capHtml(a, true)).join("")}</div>`).join("");
    const html = `<span class="head"></span><span class="head">keyboard</span><span class="head">gamepad</span>${rows}`;
    this.el.controls.innerHTML = html;
    this.el.pausecontrols.innerHTML = html;
    this.el.resumehint.textContent = `${actionLabel("pause", pad)} to resume`;
  }
  private shownScore = 0;

  onEvent(ev: GameEvent, w: World) {
    switch (ev.kind) {
      case "comms":
        this.comms.push({ who: ev.who ?? "", text: ev.text ?? "" });
        break;
      case "sector":
        this.el.bannerSub.textContent = ev.n === 3 ? "FINAL APPROACH" : `SECTOR ${ev.n}`;
        this.el.bannerTitle.textContent = ev.text ?? "";
        this.bannerT = 4.2;
        break;
      case "warning":
        this.el.warning.textContent = ev.text ?? "WARNING";
        this.warnT = 2.6;
        break;
      case "hit": case "kill":
        this.hitT = 0.12;
        if (ev.kind === "kill" && (ev.n ?? 0) > 0) this.popup(`+${ev.n}`, ev, ev.tag === "bossCore" ? "big" : (ev.n ?? 0) >= 500 ? "mid" : "");
        break;
      case "multikill":
        this.popup(`MULTI ×${ev.n}  +${ev.s}`, ev, "multi");
        break;
      case "pickup":
        this.popup(ev.tag === "repair" ? "+SHIELD" : "+ROCKET", { x: w.ship.pos.x, y: w.ship.pos.y + 3, z: 4 }, "pick");
        break;
      case "deflect":
        if (w.stats.deflects % 3 === 1) this.popup("DEFLECT", ev, "pick");
        break;
      case "missionStart":
        this.comms.length = 0;
        this.commsT = 0;
        this.el.comms.classList.remove("show");
        for (const p of this.popups) p.el.remove();
        this.popups.length = 0;
        break;
    }
  }

  private popup(text: string, at: { x?: number; y?: number; z?: number }, cls: string) {
    const el = document.createElement("div");
    el.className = `popup ${cls}`;
    el.textContent = text;
    this.el.popups.appendChild(el);
    this.popups.push({ el, t: 0, x: at.x ?? 0, y: at.y ?? 0, z: at.z ?? 0 });
  }

  update(w: World, T: Tuning, cam: THREE.PerspectiveCamera, dt: number, gamepad: boolean, sx: number, sy: number) {
    const W = window.innerWidth, H = window.innerHeight;
    const mode = w.mode;
    const flying = mode === "playing";

    // ── mode screens ──
    if (mode !== this.lastMode) {
      this.el.root.dataset.mode = mode;
      this.el.title.classList.toggle("show", mode === "title");
      this.el.results.classList.remove("show");
      if (mode === "title") this.el.prompt.textContent = gamepad ? "PRESS Ⓐ TO LAUNCH" : "PRESS SPACE TO LAUNCH";
      this.lastMode = mode;
    }
    if (mode === "results" && !this.el.results.classList.contains("show")) this.showResults(w, T);
    if (mode === "results") this.el.retry.style.opacity = w.modeT > 1.2 ? "1" : "0";
    this.el.pause.classList.toggle("show", store.userPaused);

    // ── reticles sit on the actual line of fire ──
    const ws = { ...w, ship: { ...w.ship, pos: { x: sx, y: sy } } } as World;
    const far = sightPoint(ws, T, CONVERGE_Z);
    const near = firePoint(ws, T, 34);
    const show = flying && w.ship.alive;
    this.place(this.el.reticleFar, cam, far.x, far.y, far.z, W, H, show);
    this.place(this.el.reticleNear, cam, near.x, near.y, near.z, W, H, show);
    if (this.hitT > 0) this.hitT -= dt;
    this.el.hitmark.style.opacity = this.hitT > 0 ? "1" : "0";
    this.el.hitmark.style.left = this.el.reticleFar.style.left;
    this.el.hitmark.style.top = this.el.reticleFar.style.top;

    // ── lock box ──
    const lb = this.el.lockbox;
    const t = flying && w.lock.targetId !== null ? w.enemies.find((e) => e.id === w.lock.targetId && e.alive) : undefined;
    if (t) {
      this.place(lb, cam, t.pos.x, t.pos.y, t.pos.z, W, H, true);
      lb.style.opacity = String(0.35 + w.lock.progress * 0.65);
      lb.className = w.lock.locked ? "locked" : "acquiring";
      const s = 70 - w.lock.progress * 26 + (w.lock.locked ? Math.sin(performance.now() / 60) * 3 : 0);
      lb.style.width = lb.style.height = `${s}px`;
      lb.style.margin = `${-s / 2}px 0 0 ${-s / 2}px`;
    } else lb.style.opacity = "0";

    // ── score + combo ──
    this.shownScore += (w.score - this.shownScore) * Math.min(1, dt * 12);
    if (Math.abs(w.score - this.shownScore) < 1) this.shownScore = w.score;
    const sc = Math.round(this.shownScore);
    if (sc !== this.lastScore) { this.el.score.textContent = sc.toString().padStart(7, "0"); this.lastScore = sc; }
    const m = comboMult(w, T);
    this.el.mult.textContent = `×${m}`;
    this.el.combo.classList.toggle("on", w.combo > 1);
    this.el.combo.dataset.m = String(m);
    this.el.combofill.style.width = `${Math.max(0, w.comboT / T.comboWindow) * 100}%`;
    this.el.progress.style.width = `${Math.min(1, w.missionDist / 10500) * 100}%`;

    // ── shield ──
    const sh = Math.max(0, w.ship.shield) / T.shieldMax;
    this.el.shieldfill.style.width = `${sh * 100}%`;
    this.el.shieldval.textContent = String(Math.ceil(w.ship.shield));
    this.el.shieldpanel.classList.toggle("low", w.ship.shield < T.lowShield);

    // ── weapons ──
    const wep = w.weapons;
    const throttleF = clamp((w.speed - T.brakeSpeed) / Math.max(1, T.boostSpeed - T.brakeSpeed), 0, 1);
    this.el.speedfill.style.width = `${throttleF * 100}%`;
    this.el.heatfill.style.width = `${wep.heat * 100}%`;
    this.el.heatfill.className = wep.overheated ? "hot" : wep.heat > 0.75 ? "warm" : "";
    this.el.heatlbl.textContent = wep.overheated ? "OVERHEAT" : "GATLING";
    const artyReady = clamp(1 - wep.artilleryReload / T.artilleryReloadTime, 0, 1);
    this.el.artyfill.style.width = `${artyReady * 100}%`;
    this.el.artyfill.className = artyReady >= 1 ? "ready" : "";
    let pips = "";
    const maxShown = Math.max(T.rocketMax, wep.rockets);
    for (let i = 0; i < maxShown; i++) pips += `<i class="${i < wep.rockets ? "on" : ""}"></i>`;
    if (this.el.rockets.dataset.p !== pips) { this.el.rockets.innerHTML = pips; this.el.rockets.dataset.p = pips; }
    this.el.rockets.classList.toggle("armed", w.lock.locked && wep.rockets > 0);

    // ── key icons: redraw on device change, light up while held, glow when ready ──
    if (this.capsFor !== gamepad) this.drawCaps(gamepad);
    for (const el of this.caps) {
      const a = el.dataset.act as Action;
      el.classList.toggle("down", held[a]);
      if (a === "artillery") el.classList.toggle("ready", artyReady >= 1 && flying);
      if (a === "rocket") { el.classList.toggle("armed", w.lock.locked && wep.rockets > 0); el.classList.toggle("off", wep.rockets === 0); }
      if (a === "gatling") el.classList.toggle("off", wep.overheated);
    }

    // ── boss bar ──
    if (w.boss && w.boss.phase >= 1 && w.boss.phase < 5) {
      this.el.bossbar.classList.add("show");
      const core = w.enemies.find((e) => e.id === w.boss!.coreId);
      const nodes = w.boss.nodeIds.map((id) => w.enemies.find((e) => e.id === id && e.alive));
      const nodeHp = nodes.reduce((a, n) => a + (n ? n.hp : 0), 0);
      const total = T.bossNodeHp * 4 + T.bossCoreHp;
      const hp = nodeHp + (core && core.alive ? core.hp : 0);
      this.el.bossfill.style.width = `${(hp / total) * 100}%`;
      this.el.bossname.textContent = w.boss.phase === 1 ? "THE WARDEN — LATTICE" : w.boss.phase >= 4 ? "THE WARDEN — COLLAPSING" : "THE WARDEN — CORE EXPOSED";
    } else this.el.bossbar.classList.remove("show");

    // ── banner + warning ──
    this.bannerT -= dt;
    this.el.banner.classList.toggle("show", this.bannerT > 0 && flying);
    this.warnT -= dt;
    this.el.warning.classList.toggle("show", this.warnT > 0 && flying);

    // ── comms: typewriter, one line at a time ──
    if (this.commsT <= 0 && this.comms.length) {
      const c = this.comms.shift()!;
      this.el.commsWho.textContent = c.who;
      this.el.comms.dataset.who = c.who;
      // "{artillery}" in a line becomes the key/button for it on your device
      this.commsFull = c.text.replace(/\{(\w+)\}/g, (_, a: string) => (a in BINDINGS ? `[${actionLabel(a as Action, this.capsFor ?? false)}]` : a));
      this.commsShown = 0;
      this.commsT = 2.2 + c.text.length * 0.035;
      this.el.comms.classList.add("show");
    }
    if (this.commsT > 0) {
      this.commsT -= dt;
      this.commsShown = Math.min(this.commsFull.length, this.commsShown + dt * 55);
      this.el.commsText.textContent = this.commsFull.slice(0, Math.floor(this.commsShown));
      if (this.commsT <= 0) this.el.comms.classList.remove("show");
    }

    // ── score popups drift up and fade ──
    for (const p of this.popups) {
      p.t += dt;
      this.v.set(p.x, p.y, -p.z).project(cam);
      p.el.style.left = `${(this.v.x * 0.5 + 0.5) * W}px`;
      p.el.style.top = `${(-this.v.y * 0.5 + 0.5) * H - p.t * 50}px`;
      p.el.style.opacity = String(Math.max(0, 1 - Math.max(0, p.t - 0.5) / 0.6));
    }
    this.popups = this.popups.filter((p) => {
      if (p.t > 1.1) { p.el.remove(); return false; }
      return true;
    });

    // ── dev overlay (` key): the original prototype's readouts ──
    this.el.dev.classList.toggle("show", store.dev);
    if (store.dev) {
      this.el.stats.textContent = `SPD ${w.speed.toFixed(0)}  DIST ${w.missionDist.toFixed(0)}  ENEMIES ${w.enemies.length}  BULLETS ${w.bullets.length}  FX ${w.projectiles.length}`;
      const tc = store.time;
      this.el.timestate.textContent = tc.paused ? "❚❚ FROZEN · (.) steps 1 tick" : tc.scale === 1 ? "▶ 1× realtime" : `▶ ${tc.scale}×`;
    }
    this.el.pad.textContent = gamepad ? "gamepad connected" : "keyboard — connect a gamepad & press a button";
    this.el.root.classList.toggle("flying", flying || mode === "victory" || mode === "dead");
  }

  private showResults(w: World, T: Tuning) {
    const g = grade(w, T);
    this.el.results.classList.add("show");
    this.el.results.classList.toggle("fail", !w.success);
    this.el.resultsHead.textContent = w.success ? "SORTIE COMPLETE" : "HALCYON DOWN";
    this.el.rank.textContent = g.rank;
    this.el.rank.dataset.rank = g.rank;
    const mm = Math.floor(w.stats.time / 60), ss = Math.floor(w.stats.time % 60).toString().padStart(2, "0");
    const rows: Array<[string, string]> = [
      ["Flight time", `${mm}:${ss}`],
      ["Shard kills", `${w.stats.kills} / ${w.stats.spawned}`],
      ["Gatling accuracy", `${Math.round(g.acc * 100)}%`],
      ["Best combo", `${w.stats.bestCombo}`],
      ["Shots deflected", `${w.stats.deflects}`],
      ["Damage taken", `${Math.round(w.stats.damageTaken)}`],
      ["Combat score", `${w.score}`],
      ["Accuracy bonus", `+${g.accBonus}`],
      ["Shield bonus", `+${g.shieldBonus}`],
      ["Clear bonus", `+${g.clearBonus}`],
    ];
    this.el.resultsBody.innerHTML =
      rows.map(([k, v], i) => `<div class="row" style="animation-delay:${0.15 + i * 0.07}s"><span>${k}</span><b>${v}</b></div>`).join("") +
      `<div class="row total" style="animation-delay:${0.15 + rows.length * 0.07}s"><span>TOTAL</span><b>${g.total}</b></div>`;
    const best = Number(localStorage.getItem("glasswake.best") ?? 0);
    if (g.total > best) {
      localStorage.setItem("glasswake.best", String(g.total));
      this.el.resultsBody.innerHTML += `<div class="row best" style="animation-delay:${0.3 + rows.length * 0.07}s"><span>NEW BEST</span><b>★</b></div>`;
    } else {
      this.el.resultsBody.innerHTML += `<div class="row" style="animation-delay:${0.3 + rows.length * 0.07}s"><span>Best</span><b>${best}</b></div>`;
    }
  }

  private place(el: HTMLElement, cam: THREE.PerspectiveCamera, x: number, y: number, z: number, W: number, H: number, visible: boolean) {
    this.v.set(x, y, -z).project(cam);
    el.style.left = `${(this.v.x * 0.5 + 0.5) * W}px`;
    el.style.top = `${(-this.v.y * 0.5 + 0.5) * H}px`;
    el.style.display = visible && this.v.z < 1 ? "block" : "none";
  }
}

function clamp(v: number, a: number, b: number) { return Math.max(a, Math.min(b, v)); }
