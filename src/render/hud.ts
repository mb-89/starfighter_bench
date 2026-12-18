// hud.ts — the instrument layer: plain DOM over the canvas. It reads the world
// each frame and reacts to events; it never changes the game.
import type { World, GameEvent } from "../world.ts";
import { findEnemy } from "../world.ts";
import type { Tuning } from "../tuning.ts";
import { SECTORS } from "../mission.ts";
import type { FrameInfo } from "./engine.ts";

type Pt = { x: number; y: number };
type P3 = { x: number; y: number; z: number };

export interface HudCtx {
  project: (x: number, y: number, z: number, out: Pt) => boolean;
  W: number; H: number;
  info: FrameInfo;
  dt: number;
  aimNear: P3; aimFar: P3;
  a: number;
  boostF: number;
  fps: number;
  quality: number;
}

const $ = (id: string): HTMLElement => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`missing #${id}`);
  return el;
};

/** Only touch the DOM when a value actually changed. */
class Cache {
  private m = new Map<string, string>();
  set(key: string, v: string, apply: (v: string) => void) {
    if (this.m.get(key) === v) return;
    this.m.set(key, v);
    apply(v);
  }
}

const KEYS: Record<string, [string, string]> = {
  fire: ["SPACE", "A"], arty: ["C", "X"], rocket: ["X", "B"], rolll: ["Q", "LB"], rollr: ["E", "RB"],
  boost: ["SHIFT", "RT"], brake: ["F", "LT"], pause: ["ESC", "START"], confirm: ["ENTER", "A"],
};

export class Hud {
  private root = $("hud");
  private retN = $("reticleNear");
  private retF = $("reticleFar");
  private tgt = $("tgt");
  private tgtHp = this.tgt.querySelector("i") as HTMLElement;
  private locks: HTMLElement[] = [];
  private pops: HTMLElement[] = [];
  private popI = 0;
  private popQ: { x: number; y: number; z: number; text: string; big: boolean }[] = [];
  private c = new Cache();
  private p: Pt = { x: 0, y: 0 };
  private pips: HTMLElement[] = [];
  // comms
  private say: { who: string; text: string }[] = [];
  private sayT = 0;
  private sayText = "";
  private sayShown = 0;
  private scoreShown = 0;
  private bump = 0;
  private padMode = false;
  private noteT = 0;

  constructor() {
    const lockRoot = $("locks");
    for (let i = 0; i < 6; i++) {
      const el = document.createElement("div");
      el.className = "lock";
      el.innerHTML = "<i></i><b></b>";
      lockRoot.appendChild(el);
      this.locks.push(el);
    }
    const popRoot = $("pops");
    for (let i = 0; i < 12; i++) {
      const el = document.createElement("div");
      el.className = "pop";
      popRoot.appendChild(el);
      this.pops.push(el);
    }
    const pipRoot = $("pips");
    pipRoot.innerHTML = "";
    for (let i = 0; i < 4; i++) {
      const s = document.createElement("span");
      s.innerHTML = "<i></i>";
      pipRoot.appendChild(s);
      this.pips.push(s);
    }
  }

  reset() {
    this.say.length = 0; this.sayT = 0; this.sayText = "";
    $("comms").classList.remove("on");
    $("boss").classList.remove("on");
    $("card").classList.remove("go");
    $("warn").classList.remove("on");
    this.scoreShown = 0;
    for (const l of this.locks) l.style.display = "none";
  }

  event(ev: GameEvent, w: World) {
    if (w.mode === "attract") return;
    switch (ev.kind) {
      case "say":
        this.say.push({ who: ev.s ?? "", text: ev.s2 ?? "" });
        break;
      case "sector": {
        const s = SECTORS[ev.a ?? 0];
        if (!s) break;
        $("cardSub").textContent = s.sub;
        $("cardName").textContent = s.name;
        restart($("card"), "go");
        break;
      }
      case "score":
        if ((ev.a ?? 0) >= 100) this.popQ.push({ x: ev.x ?? 0, y: ev.y ?? 0, z: ev.z ?? 0, text: `+${ev.a}`, big: (ev.a ?? 0) >= 1500 });
        break;
      case "comboUp":
        this.bump = 0.25;
        break;
      case "ringPass":
        this.note(`RING ${ev.a} / ${w.director.ringTotal}  +${ev.b}`);
        break;
      case "ringPerfect":
        this.note("PERFECT RUN  +2500  SHIELD RESTORED");
        break;
      case "ringMiss":
        this.note("RING MISSED");
        break;
      case "deflect":
        this.note("DEFLECTED");
        break;
      case "pickup":
        this.note(ev.a ? "ROCKETS +2" : "HULL REPAIRED");
        break;
      case "bossSpawn":
        $("boss").classList.add("on");
        break;
      case "bossPhase":
        this.note(ev.a === 2 ? "CORE EXPOSED" : "ARCHON ENRAGED");
        break;
      case "bossDie":
        $("boss").classList.remove("on");
        break;
    }
  }

  private note(text: string) {
    const el = $("note");
    el.textContent = text;
    restart(el, "go");
    this.noteT = 1.5;
  }

  setPad(pad: boolean) {
    if (pad === this.padMode) return;
    this.padMode = pad;
    document.querySelectorAll<HTMLElement>(".key[data-k]").forEach((el) => {
      const k = KEYS[el.dataset.k ?? ""];
      if (!k) return;
      el.textContent = k[pad ? 1 : 0];
      el.classList.toggle("pad", pad && k[1].length === 1);
    });
  }

  frame(w: World, T: Tuning, cx: HudCtx) {
    const c = this.c;
    const playing = w.mode !== "attract";
    c.set("off", playing && cx.info.screen !== "title" ? "0" : "1", (v) => this.root.classList.toggle("off", v === "1"));
    this.setPad(cx.info.gamepad);
    if (!playing) return;
    const pl = w.player, wp = w.weapons, st = w.stats;
    const alive = pl.alive && w.director.warpT < 0;

    // ── reticles ──
    const showRet = alive && w.mode === "playing";
    c.set("retShow", showRet ? "1" : "0", (v) => { this.retN.style.display = this.retF.style.display = v === "1" ? "block" : "none"; });
    if (showRet) {
      cx.project(cx.aimNear.x, cx.aimNear.y, cx.aimNear.z, this.p);
      this.retN.style.transform = `translate(${(this.p.x - 13).toFixed(1)}px, ${(this.p.y - 13).toFixed(1)}px)`;
      cx.project(cx.aimFar.x, cx.aimFar.y, cx.aimFar.z, this.p);
      this.retF.style.transform = `translate(${(this.p.x - 23).toFixed(1)}px, ${(this.p.y - 23).toFixed(1)}px)`;
      c.set("retHot", w.lock.aimId ? "1" : "0", (v) => this.retF.classList.toggle("hot", v === "1"));
    }

    // ── target bracket on whatever the nose is on ──
    const te = showRet ? findEnemy(w, w.lock.aimId) : undefined;
    if (te && te.kind !== "asteroid" && te.kind !== "mine") {
      const x = te.prev.x + (te.pos.x - te.prev.x) * cx.a, y = te.prev.y + (te.pos.y - te.prev.y) * cx.a, z = te.prev.z + (te.pos.z - te.prev.z) * cx.a;
      cx.project(x, y, -z, this.p);
      const cxp = this.p.x, cyp = this.p.y;
      cx.project(x + te.radius * 1.25, y, -z, this.p);
      const half = Math.max(14, Math.abs(this.p.x - cxp));
      this.tgt.style.display = "block";
      this.tgt.style.width = this.tgt.style.height = `${(half * 2).toFixed(0)}px`;
      this.tgt.style.transform = `translate(${(cxp - half).toFixed(1)}px, ${(cyp - half).toFixed(1)}px)`;
      const showHp = te.maxHp > 4;
      this.tgtHp.parentElement!.style.display = showHp ? "block" : "none";
      if (showHp) this.tgtHp.style.width = `${Math.max(0, (te.hp / te.maxHp) * 100).toFixed(0)}%`;
    } else this.tgt.style.display = "none";

    // ── rocket locks ──
    let nLocked = 0;
    for (let i = 0; i < this.locks.length; i++) {
      const el = this.locks[i];
      const l = w.lock.locks[i];
      const e = l && showRet ? findEnemy(w, l.id) : undefined;
      if (!l || !e) { if (el.style.display !== "none") el.style.display = "none"; continue; }
      const x = e.prev.x + (e.pos.x - e.prev.x) * cx.a, y = e.prev.y + (e.pos.y - e.prev.y) * cx.a, z = e.prev.z + (e.pos.z - e.prev.z) * cx.a;
      cx.project(x, y, -z, this.p);
      const s = l.locked ? 1 : 2.2 - l.p * 1.2;
      el.style.display = "block";
      el.style.transform = `translate(${this.p.x.toFixed(1)}px, ${this.p.y.toFixed(1)}px) scale(${s.toFixed(2)}) rotate(${l.locked ? 0 : (l.p * 180).toFixed(0)}deg)`;
      el.style.opacity = l.locked ? "1" : (0.35 + l.p * 0.6).toFixed(2);
      if (l.locked) nLocked++;
      const cls = l.locked ? "lock locked" : "lock";
      if (el.className !== cls) { el.className = cls; (el.lastChild as HTMLElement).textContent = l.locked ? "LOCK" : ""; }
    }
    c.set("lockN", nLocked ? `${nLocked} LOCKED` : wp.rockets === 0 ? "EMPTY" : "", (v) => { $("lockN").textContent = v; $("lockN").style.color = v === "EMPTY" ? "var(--dim)" : "var(--red)"; });

    // ── score popups (placed once, where the kill happened) ──
    while (this.popQ.length) {
      const q = this.popQ.shift()!;
      if (!cx.project(q.x, q.y, -q.z, this.p)) continue;
      const el = this.pops[this.popI = (this.popI + 1) % this.pops.length];
      el.textContent = q.text;
      el.style.transform = `translate(${this.p.x.toFixed(0)}px, ${this.p.y.toFixed(0)}px) translate(-50%, -50%)`;
      el.className = q.big ? "pop big" : "pop";
      restart(el, "go");
    }

    // ── airframe ──
    c.set("shield", (pl.shield / T.shieldMax * 100).toFixed(0), (v) => { $("shieldFill").style.width = v + "%"; });
    c.set("shieldN", pl.shieldDown ? "DOWN" : Math.ceil(pl.shield).toString(), (v) => { $("shieldN").textContent = v; $("mShield").classList.toggle("down", v === "DOWN"); });
    c.set("hull", (pl.hull / T.hullMax * 100).toFixed(0), (v) => { $("hullFill").style.width = v + "%"; });
    c.set("hullN", Math.ceil(pl.hull).toString(), (v) => { $("hullN").textContent = v; });
    c.set("hullLow", pl.hull < T.hullMax * 0.3 ? "1" : "0", (v) => $("hullFill").classList.toggle("low", v === "1"));
    c.set("energy", (pl.energy * 100).toFixed(0), (v) => { $("energyFill").style.width = v + "%"; });

    // ── weapons ──
    c.set("heat", (wp.heat * 100).toFixed(0), (v) => { $("heatFill").style.width = v + "%"; });
    c.set("heatCls", wp.overheated ? "hot" : wp.heat > 0.7 ? "warm" : "", (v) => { $("heatFill").className = v; });
    c.set("heatN", wp.overheated ? "LOCKED" : wp.heat > 0.7 ? "HOT" : "COOL", (v) => { $("heatN").textContent = v; $("mHeat").classList.toggle("locked", v === "LOCKED"); });
    const arty = Math.max(0, Math.min(1, 1 - wp.artilleryReload / T.artilleryReloadTime));
    c.set("arty", (arty * 100).toFixed(0), (v) => { $("artyFill").style.width = v + "%"; });
    c.set("artyN", arty >= 1 ? "READY" : "LOADING", (v) => { $("artyN").textContent = v; $("artyFill").classList.toggle("ready", v === "READY"); $("artyN").style.color = v === "READY" ? "var(--amber)" : "var(--dim)"; });
    for (let i = 0; i < this.pips.length; i++) {
      const full = i < wp.rockets;
      const regen = i === wp.rockets ? wp.rocketRegen / T.rocketRegenTime : 0;
      c.set("pip" + i, full ? "f" : (regen * 100).toFixed(0), (v) => {
        this.pips[i].classList.toggle("full", v === "f");
        (this.pips[i].firstChild as HTMLElement).style.width = v === "f" ? "" : v + "%";
        (this.pips[i].firstChild as HTMLElement).style.opacity = v === "f" ? "1" : "0.35";
      });
    }

    // ── score + chain ──
    if (this.scoreShown !== st.score) {
      const d = st.score - this.scoreShown;
      this.scoreShown += Math.abs(d) < 12 ? d : Math.ceil(d * Math.min(1, cx.dt * 9));
    }
    c.set("score", this.scoreShown.toLocaleString("en-US"), (v) => { $("scoreV").textContent = v; });
    c.set("mult", `×${st.mult}`, (v) => { $("mult").textContent = v; $("mult").classList.toggle("one", v === "×1"); });
    if (this.bump > 0) this.bump -= cx.dt;
    c.set("bump", this.bump > 0 ? "1" : "0", (v) => $("mult").classList.toggle("bump", v === "1"));
    c.set("combo", (Math.max(0, st.comboT / T.comboWindow) * 100).toFixed(0), (v) => { $("comboFill").style.width = v + "%"; });
    c.set("chain", st.combo >= 3 ? `CHAIN ${st.combo}` : "", (v) => { $("chain").textContent = v; });

    // ── boss ──
    const B = w.boss;
    if (B.id && B.phase < 5) {
      let frac = 1, sub = "";
      if (B.phase === 1) {
        let pods = 0, hp = 0, max = 0;
        for (const e of w.enemies) if (e.kind === "bossPod" && e.alive) { pods++; hp += e.hp; max = e.maxHp * 4; }
        frac = max ? hp / max : 0;
        sub = `RING PODS ${pods} / 4`;
      } else {
        const core = findEnemy(w, B.id);
        frac = core ? Math.max(0, core.hp / core.maxHp) : 0;
        sub = B.phase === 2 ? "CORE EXPOSED" : B.phase === 3 ? "ENRAGED" : "CRITICAL";
      }
      c.set("bossFill", (frac * 100).toFixed(1), (v) => { $("bossFill").style.width = v + "%"; });
      c.set("bossSub", sub, (v) => { $("bossSub").textContent = v; });
    }

    // ── one warning line, highest priority wins ──
    let warn = "", amber = false;
    if (w.mode === "playing" && pl.alive) {
      let missiles = 0;
      for (const e of w.enemies) if (e.kind === "missile" && e.alive) missiles++;
      if (B.beam === 1) warn = "BEAM CHARGING — MOVE";
      else if (pl.hull < T.hullMax * 0.3) warn = "HULL CRITICAL";
      else if (missiles) warn = "MISSILE INBOUND";
      else if (pl.shieldDown) warn = "SHIELD DOWN";
      else if (wp.overheated) { warn = "GATLING OVERHEATED"; amber = true; }
      else if (w.director.gateZ > 0 && w.director.gateZ < 520) { warn = "SLIPGATE AHEAD"; amber = true; }
    }
    c.set("warn", warn, (v) => { const el = $("warn"); el.textContent = v; el.classList.toggle("on", v !== ""); });
    c.set("warnA", amber ? "1" : "0", (v) => $("warn").classList.toggle("amber", v === "1"));

    // ── comms: typewriter, one line at a time ──
    if (this.sayT <= 0 && this.say.length) {
      const s = this.say.shift()!;
      $("commsWho").textContent = s.who;
      this.sayText = s.text;
      this.sayShown = 0;
      this.sayT = 2.4 + s.text.length * 0.055;
      $("comms").classList.add("on");
    }
    if (this.sayT > 0) {
      this.sayT -= cx.dt;
      const n = Math.min(this.sayText.length, Math.floor((2.4 + this.sayText.length * 0.055 - this.sayT) * 48));
      if (n !== this.sayShown) { this.sayShown = n; $("commsTxt").textContent = this.sayText.slice(0, n); }
      if (this.sayT <= 0) $("comms").classList.remove("on");
    }

    // ── dev strip: time control + frame rate ──
    const tc = cx.info;
    let dev = "";
    if (tc.paused && tc.screen === "play") dev = "❚❚ FROZEN · [.] STEPS ONE TICK";
    else if (tc.timeScale !== 1) dev = `▶ ${tc.timeScale}× · [1] REALTIME`;
    c.set("dev", dev, (v) => { $("dev").textContent = v; });
  }
}

function restart(el: HTMLElement, cls: string) {
  el.classList.remove(cls);
  void el.offsetWidth; // reflow so the animation replays
  el.classList.add(cls);
}
