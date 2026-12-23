// audio — plays the mission: every effect the simulation reports sounds once, where it is; what
// runs all the time (drives, beam, fire) follows the state; the score's layers follow the fight.
// Everything is computed on this machine while the title shows (render.ts, in a worker).
//
// Path:  voice → distance filter → pan ─┬→ effects bus → press ─┐
//                                       └→ room (steel or open) ┤→ limiter → out
//        score layers → music bus (dips under big blasts) ──────┘
import type { World } from "../../sim/world.ts";
import type { View } from "../../render/view.ts";
import { F, S, K, type Fx } from "../../sim/mission/types.ts";
import { KIT } from "./kit.ts";
import { SCORE, LENGTH } from "./music.ts";
import { MOUTH } from "../../sim/mission/level1.ts";
import { E, cadence, tipped } from "../../sim/mission/energy.ts";
import { rayNear } from "../../sim/mission/boss.ts";
import { JOBS } from "./render.ts";
import * as params from "../../core/params.ts";
import { clamp } from "../../core/math.ts";

params.group("sound", "Sound", [
  { id: "vol.all", label: "Volume", min: 0, max: 1, step: 0.01, def: 0.85 },
  { id: "vol.fx", label: "Effects", min: 0, max: 1.5, step: 0.01, def: 1 },
  { id: "vol.music", label: "Music", min: 0, max: 1.5, step: 0.01, def: 0.8 },
]);

export interface Audio { update(w: World, v: View, dt: number, paused: boolean): void; readonly ready: number; readonly ctx: AudioContext | null; readonly tap: AudioNode | null }

export function createAudio(o: { mute: boolean }): Audio {
  const raw = new Map<string, Float32Array[]>(), bufs = new Map<string, AudioBuffer>(), gainOf = new Map(KIT.map((r) => [r.id, r.gain])), variants = new Map(KIT.map((r) => [r.id, r.variants ?? 1]));
  let ctx: AudioContext | null = null, got = 0;
  const store = (key: string, ch: Float32Array[]) => { raw.set(key, ch); got++; if (ctx) load(key); };
  const load = (key: string) => { const ch = raw.get(key); if (!ch || !ctx) return; const b = ctx.createBuffer(ch.length, ch[0].length, 44100); ch.forEach((c, i) => b.copyToChannel(c as Float32Array<ArrayBuffer>, i)); bufs.set(key, b); raw.delete(key); if (key.startsWith("room.")) rooms(); };
  // render: in a worker, or (where workers are not allowed) here, one sound at a time between frames
  const here = () => { let i = 0; const next = () => { while (i < JOBS.length && (bufs.has(JOBS[i].key) || raw.has(JOBS[i].key))) i++; if (i >= JOBS.length) return; store(JOBS[i].key, JOBS[i].run()); i++; setTimeout(next, 60); }; setTimeout(next, 400); };
  if (!o.mute) import("./worker.ts?worker&inline").then(({ default: W }) => { const w = new W(); w.onmessage = (e: MessageEvent) => { store(e.data.key, e.data.ch); if (got === JOBS.length) w.terminate(); }; w.onerror = () => { w.terminate(); if (!got) here(); }; }).catch(here);

  let master: GainNode, fxBus: GainNode, musBus: GainNode, duck: GainNode, send: GainNode, metal: ConvolverNode, open: ConvolverNode, gMetal: GainNode, gOpen: GainNode, stop: GainNode;
  function rooms() { if (bufs.has("room.metal") && !metal.buffer) metal.buffer = bufs.get("room.metal")!; if (bufs.has("room.open") && !open.buffer) open.buffer = bufs.get("room.open")!; }
  function start() {
    if (o.mute) return;
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return; }
    try { ctx = new AudioContext({ latencyHint: "interactive" }); } catch { return; }
    const G = (v: number) => { const g = ctx!.createGain(); g.gain.value = v; return g; };
    const press = (thr: number, ratio: number, a: number, r: number, knee: number) => { const c = ctx!.createDynamicsCompressor(); c.threshold.value = thr; c.ratio.value = ratio; c.attack.value = a; c.release.value = r; c.knee.value = knee; return c; };
    const limiter = press(-3, 20, 0.002, 0.12, 2), glue = press(-16, 3, 0.012, 0.16, 10);
    master = G(0.85); stop = G(1); fxBus = G(1); musBus = G(1); duck = G(1); send = G(1);
    metal = ctx.createConvolver(); open = ctx.createConvolver(); gMetal = G(0); gOpen = G(0);
    fxBus.connect(glue).connect(stop); send.connect(metal).connect(gMetal).connect(stop); send.connect(open).connect(gOpen).connect(stop); musBus.connect(duck).connect(stop);
    stop.connect(master).connect(limiter).connect(ctx.destination);
    for (const k of [...raw.keys()]) load(k);
  }
  for (const ev of ["keydown", "pointerdown", "pointerup", "touchend", "click"]) addEventListener(ev, start, { capture: true });

  // ── voices ──
  let live = 0; const last = new Map<string, number>();
  /** Play a sound: gain, side (−1…1), how far (m), pitch. Close repeats of one sound are skipped. */
  function play(id: string, g = 1, pan = 0, far = 0, rate = 1, wet = 0.25, v = -1, late = 0) {
    if (!ctx || ctx.state !== "running") return; const now = ctx.currentTime;
    if (now - (last.get(id) ?? -1) < 0.028 || (live > 42 && g < 0.8)) return; last.set(id, now);
    const n = variants.get(id) ?? 1, b = bufs.get(`${id}.${v >= 0 ? v % n : Math.floor(Math.random() * n)}`); if (!b) return;
    const s = ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = rate * (0.97 + Math.random() * 0.06);
    const amp = ctx.createGain(); amp.gain.value = g * (gainOf.get(id) ?? 0.5) / (1 + far / 190);
    let end: AudioNode = s; if (far > 60) { const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = Math.max(700, 16000 / (1 + far / 90)); end = s.connect(lp); }
    const p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -0.85, 0.85);
    end.connect(amp).connect(p).connect(fxBus); if (wet > 0) { const w = ctx.createGain(); w.gain.value = wet; p.connect(w).connect(send); }
    live++; s.onended = () => { live--; p.disconnect(); amp.disconnect(); }; s.start(now + late);
  }
  /** The score steps back for the moment of a big blast. */
  function dip(depth: number, s: number) { if (!ctx) return; const t = ctx.currentTime, q = duck.gain; q.cancelScheduledValues(t); q.setTargetAtTime(1 - depth, t, 0.015); q.setTargetAtTime(1, t + s * 0.35, s * 0.4); }

  // ── loops: always running once started, only their level and pitch move ──
  const loops = new Map<string, { g: GainNode; s: AudioBufferSourceNode }>();
  function run(id: string, level: number, rate = 1, tc = 0.06, to?: AudioNode, at?: number) {
    let l = loops.get(id);
    if (!l) { if (level < 0.002) return; const b = bufs.get(id.startsWith("m.") ? id : id + ".0"); if (!b || !ctx) return; const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.loop = true; g.gain.value = 0; s.connect(g).connect(to ?? fxBus); if (!to) { const w = ctx.createGain(); w.gain.value = 0.18; g.connect(w).connect(send); } if (at !== undefined && ctx.currentTime > at) s.start(0, (ctx.currentTime - at) % b.duration); else s.start(at ?? 0); l = { g, s }; loops.set(id, l); }
    const t = ctx!.currentTime; l.g.gain.setTargetAtTime(level * (id.startsWith("m.") ? 1 : gainOf.get(id) ?? 0.5), t, tc); if (!id.startsWith("m.")) l.s.playbackRate.setTargetAtTime(rate, t, 0.08);
  }
  const cut = (id: string) => { const l = loops.get(id); if (l && ctx) { l.g.gain.setTargetAtTime(0, ctx.currentTime, 0.1); l.s.stop(ctx.currentTime + 0.8); loops.delete(id); } };

  // ── the simulation's effects → sounds ──
  const heard = new Set<number>(); let shooting = false, was: World["m"] = null, heat = 0, t0 = 0, piece = "";
  const low = { hull: false, shield: false }, warned = new Set<string>(); let beeped = -9, lastRail = -999;
  function effect(f: Fx, m: NonNullable<World["m"]>, sx: number) {
    const far = Math.hypot(Math.max(0, m.mode === 5 ? m.d - f.d : f.d - m.d), Math.max(0, Math.abs(f.x - sx) - 60)), pan = ((f.x - sx) / (26 + far * 0.5)) * 0.9, P = (id: string, g = 1, wet = 0.25, v = -1, rate = 1) => play(id, g, pan, far, rate, wet, v);
    switch (f.k) {
      case F.boom: P("boom", f.a === K.rock ? 0.55 : 0.6 + 0.4 * f.s, 0.35, -1, f.a === K.rock ? 0.8 : 1); break;
      case F.bigBoom: P("bigBoom", 1.1, 0.5); dip(0.45, 1); break;
      case F.breach: play("breach", 1.1, 0, Math.min(far, 60), 1, 0.6); dip(0.7, 2); break;
      case F.coreDeath: play("coreDeath", 1.2, 0, 0, 1, 0.6); dip(1, 5); break;
      case F.giant: play("giant", 1.3, 0, 0, 1, 0.4, -1); dip(1, 8); break;
      case F.flak: P("flak", 0.5 + f.s * 0.25, 0.3); break;
      case F.spark: P("spark", f.s * 0.6, 0.2); break;
      case F.armour: P("armour", 0.45, 0.35); break;
      case F.deflect: P("deflect", 0.55); break;
      case F.shieldHit: P("shieldHit", 0.4 + 0.25 * f.s, 0.2, -1, f.a ? 0.86 : 1); break;
      case F.hullHit: play("hullHit", 1.1, pan * 0.4, 0, 1, 0.3); dip(0.4, 0.5); break;
      case F.crash: play("crash", 1.1, pan * 0.4, 0, 1, 0.5); dip(0.5, 0.8); break;
      case F.rail: play("rail", 0.8 + 0.4 * Math.min(1, f.s), 0, 0, 1, 0.6); dip(0.7, 1.4); break;
      case F.absorb: P("absorb", 1, 0.2, f.a); break;
      case F.launch: play("launch", 0.9, f.a % 2 ? 0.35 : -0.35, 0, 1, 0.25); break;
      case F.flick: play(m.hold > 0 || m.pw[0] === m.pw[1] ? "flickMid" : `flick${m.pw.indexOf(Math.max(...m.pw))}`, 1, 0, 0, 1, 0.1); break;
      case F.overload: play("overload", 0.55, 0, 0, 1, 0.35, f.a); break;
      case F.overheat: play("overheat", 1, 0, 0, 1, 0.2); break;
      case F.cooled: play("cooled", 1, 0, 0, 1, 0.1); break;
      case F.lock: play("lock", 1, pan * 0.5, 0, 0.9 + f.a * 0.07, 0.1); break;
      case F.ping: play("ping", 1, 0, 0, 1, 0.6); break;
      case F.polarity: play("polarity", 1, 0, 0, 1, 0.1, f.a); break;
      case F.noShield: if (!low.shield) play("noShield", 0.8, 0, 0, 1, 0.2); break; // the moment it goes, not every hit after
      case F.salvage: play("salvage", 1, 0, 0, 1 + f.a * 0.12, 0.15); break;
      case F.relay: play("tipOpen", 0.9, 0, 0, 0.75, 0.4); play("cooled", 0.9, 0, 0, 0.6, 0.3); break;
      case F.attach: play("lock", 1, 0, 0, 0.6, 0.2); break;
      case F.tipOpen: play("tipOpen", 0.8, 0, 0, 1, 0.4); break;
      case F.dead: play("dead", 1.2, 0, 0, 1, 0.5); dip(1, 3); break;
      case F.respawn: play("respawn", 1, 0, 0, 1, 0.3); break;
      case F.roll: play("roll", 1, 0, 0, 1, 0.2); break;
      case F.telegraph: P("telegraph", f.s > 1 ? 0.8 : 0.28, 0.3, -1, f.a === 1 ? 0.8 : 1); break;
      case F.enemyShot: P(f.a === S.small ? "eshot" : f.a === S.heavy ? "eheavy" : "echarge", 0.55, 0.2, f.a === S.violet ? 1 : 0); break;
      case F.empty: play("empty", 1, 0, 0, 1, 0.05); break;
      case F.win: play("win", 0.9, 0, 0, 1, 0.5, -1, 1.2); break;
    }
  }

  return {
    get ready() { return got / JOBS.length; }, get ctx() { return ctx; }, get tap() { return ctx ? master : null; },
    update(w, v, dt, paused) {
      if (!ctx) return;
      const t = ctx.currentTime;
      master.gain.setTargetAtTime(params.get("vol.all") ** 1.5 * 1.1, t, 0.05); fxBus.gain.setTargetAtTime(params.get("vol.fx"), t, 0.05); musBus.gain.setTargetAtTime(params.get("vol.music") * 0.62, t, 0.05);
      stop.gain.setTargetAtTime(paused || document.hidden ? 0 : 1, t, 0.04);
      const m = w.scene === "level" ? w.m : null;
      if (m !== was) { if (m && (!was || m.t < was.t || m.ids < was.ids)) { heard.clear(); if (m.t > 2) for (const f of m.fx) heard.add(f.id); } was = m; }
      if (!m) { for (const id of ["guns", "shells", "beam", "fire", "reactor", "hum", "railCharge"]) run(id, 0, 1, 0.1); run("engine", 0, 1, 0.2); run("boost", 0, 1, 0.2); if (piece) { for (const l of SCORE) cut("m." + l.id); piece = ""; } heat = 0; gMetal.gain.setTargetAtTime(0, t, 0.2); gOpen.gain.setTargetAtTime(0, t, 0.2); return; }
      if (paused) return;
      const sx = v.ship.pos[0];
      for (const f of m.fx) if (f.t <= m.t && !heard.has(f.id)) { heard.add(f.id); if (m.t - f.t < 30) effect(f, m, sx); }
      if (heard.size > 400) { const now = new Set(m.fx.map((f) => f.id)); for (const id of heard) if (!now.has(id)) heard.delete(id); }
      // the guns: one tearing sound at the pace they really fire; a crack as they open up, and the last round rings out
      const firing = m.mode !== 1 && m.shots > 0 && m.t - m.fired < 5, full = tipped(m) === 2, pace = cadence(m) / E.rounds;
      if (firing !== shooting) { play(full ? "shotBig" : "shot", firing ? 0.5 : 0.8, 0, 0, firing ? 1.15 : 0.95, firing ? 0.15 : 0.5); shooting = firing; }
      run("guns", firing && !full ? 0.75 + 0.3 * m.pw[2] : 0, pace, firing ? 0.006 : 0.022); run("shells", firing && full ? 1 : 0, pace, firing ? 0.006 : 0.022);

      // what runs
      const alive = m.mode !== 1, out = m.mode === 4 ? clamp(1 - m.mt / 500) : 1, b = v.burn, ins = v.inside;
      run("engine", alive ? (0.45 + 0.7 * m.pw[0]) * out : 0, 0.82 + 0.35 * m.pw[0] + 0.5 * b); run("boost", alive ? Math.max(b * (0.6 + 0.4 * m.pw[0]) * out, m.mode === 5 ? 0.5 * (v.air?.k ?? 0) : 0) : 0, m.mode === 5 ? 0.7 : 0.8 + 0.4 * b);
      run("hum", alive && m.pw[1] > 0.99 ? 0.9 : 0, 1); run("railCharge", m.dwell > 0 ? 0.35 + 0.65 * Math.min(1, m.dwell) : 0, 0.8 + 1.1 * Math.min(1, m.dwell));
      run("reactor", m.mode === 2 ? 0.75 : m.mode === 0 && ins > 0.5 ? 0.12 : 0, m.boss.phase >= 3 ? 1.25 : 1, 0.4); run("beam", m.mode === 2 && rayNear(w) ? 0.5 : 0, 1, 0.12);
      run("fire", m.mode === 3 ? clamp(1.15 - m.fire / 170, 0.15, 1.1) : 0, 0.8 + 0.3 * clamp(1 - m.fire / 200), 0.2);
      // warnings: two short beeps, once, when it happens, and then silence. The next time only after it was good again
      if (m.t < 3) { low.hull = low.shield = false; warned.clear(); }
      let beep = false;
      if (m.hull > 0.5) low.hull = false; else if (m.hull < 0.31 && !low.hull) { low.hull = true; beep = alive; }
      if (m.shield > 0.5) low.shield = false; else if (m.shield < 0.12 && !low.shield) { low.shield = true; beep ||= alive && m.rail === 0 && m.t - lastRail > 60; }
      if (m.rail > 0) lastRail = m.t;
      if (m.risk && !m.safeT && m.riskT > 6) { const k = `${m.risk}/${m.rid}`; if (!warned.has(k)) { warned.add(k); beep = true; } }
      if (beep && m.mode !== 4 && t - beeped > 1.5) { beeped = t; play("warn", 0.8, 0, 0, 1, 0.05); }
      gMetal.gain.setTargetAtTime(0.75 * ins, t, 0.2); gOpen.gain.setTargetAtTime(0.4 * (1 - ins), t, 0.2);

      // the score: which piece, and how much of it. `heat` is the fight: it rises fast and falls slowly
      const mine = m.route === 1 && (m.mode === 0 || (m.mode === 1 && piece === "boss")) ? m.sp?.ph : undefined, want = m.mode === 2 || (mine !== undefined && m.mode === 0) ? "boss" : m.mode === 3 || m.mode === 5 ? "escape" : m.mode === 0 || (m.mode === 1 && piece) ? (m.mode === 1 ? piece : "level") : "";
      if (want !== piece) { for (const l of SCORE) if (l.piece === piece) cut("m." + l.id); piece = want; t0 = t + 0.08; heat = piece === "level" ? 0 : 1; }
      const near = m.e.reduce((a, e) => a + (e.d - m.d < 420 ? (e.k >= K.platform ? 0.34 : 0.1) : 0), 0) + m.b.length * 0.02 + m.flak * 0.5, goal = clamp(near) * 0.85 + (m.d > MOUTH - 1500 ? 0.25 : 0);
      heat += (goal - heat) * (1 - Math.exp(-dt / (goal > heat ? 1.6 : 7)));
      const step = (lo: number, hi: number) => { const x = clamp((heat - lo) / (hi - lo)); return x * x * (3 - 2 * x); }, dead = m.mode === 1 ? 0.12 : 1, ph = mine ?? m.boss.phase; // (the mine's two count theirs in m.sp)
      const lv: Record<string, number> = {
        "level.ground": 0.8, "level.run": step(0.05, 0.3), "level.drive": step(0.32, 0.6), "level.war": step(0.62, 0.95),
        "boss.ground": 1, "boss.call": ph === 1 || ph === 3 ? 0.95 : 0.35, "boss.run": ph === 0 ? 0 : ph === 1 ? 0.4 : 1, "escape.run": 1, "escape.war": m.mode === 5 ? (m.dv.phase === 2 ? 1 : m.dv.phase === 1 ? 0.7 : 0.3) : clamp(m.mt / 900) * 0.6 + 0.4,
      };
      for (const l of SCORE) if (l.piece === piece) run("m." + l.id, l.gain * (lv[l.id] ?? 0) * dead, 1, 0.5, musBus, t0);
      void LENGTH;
    },
  };
}
