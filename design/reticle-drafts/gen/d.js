// Draft D: ternary bars on the triangle's sides; C's centre, bigger.
const CAP = 0.8, OD = 0.7, EPS = 1e-6, GAIN = 1.5, SEED = 42;
const f1 = (v) => Math.round(v * 10) / 10;
const deg = (a) => a * Math.PI / 180;
const C = [[0, -165], [-142.9, 82.5], [142.9, 82.5]]; // 0 drives (top), 1 shields (bottom-left), 2 weapons (bottom-right)
const NEXT = [2, 0, 1]; // each bar lies on the side from its corner to the next corner clockwise and fills toward its own corner
// Owner: overload (above 70 %) is shown by saturation, not by another hue.
// Shields have two polarities, blue and violet; each is muted normally and saturated in overload.
const COL = ['#74b892', null, '#cf7a72'];          // drives green, weapons red (muted)
const OVL = ['#14f27c', null, '#ff2b1c'];          // the same, saturated
const SH_COL = ['#7f9bd4', '#a58fcf'], SH_OVL = ['#2d6bff', '#9a35ff']; // polarity blue / violet
const RAIL_CUT = 250;  // ms: a tap flips polarity, a longer hold charges the railgun
function P(p) { return [p[0]*C[0][0] + p[1]*C[1][0] + p[2]*C[2][0], p[0]*C[0][1] + p[1]*C[1][1] + p[2]*C[2][1]]; }
function poly(ps) { return ps.map((p) => P(p).map(f1).join(',')).join(' '); }
function e3(i, vi, j, vj) { const p = [0, 0, 0]; p[i] = vi; p[j] = vj; p[3 - i - j] = 1 - vi - vj; return p; }
function toBary(x, y) {
  const [x1, y1] = C[0], [x2, y2] = C[1], [x3, y3] = C[2];
  const det = (y2 - y3) * (x1 - x3) + (x3 - x2) * (y1 - y3);
  const a = ((y2 - y3) * (x - x3) + (x3 - x2) * (y - y3)) / det;
  const b = ((y3 - y1) * (x - x3) + (x1 - x3) * (y - y3)) / det;
  return [a, b, 1 - a - b];
}
function capsFor(sp) { return [0, 1, 2].map((i) => (sp === i ? 1 : CAP)); }
function clampP(p, caps) {
  let q = p.map((v) => Math.max(0, v)); const s = q[0] + q[1] + q[2];
  if (s <= EPS) return [1/3, 1/3, 1/3];
  q = q.map((v) => v / s);
  const i = q.indexOf(Math.max(q[0], q[1], q[2]));
  if (q[i] > caps[i]) {
    const ex = q[i] - caps[i]; q[i] = caps[i];
    const o = [0, 1, 2].filter((j) => j !== i), os = q[o[0]] + q[o[1]];
    if (os <= EPS) { q[o[0]] += ex / 2; q[o[1]] += ex / 2; } else { q[o[0]] += ex * q[o[0]] / os; q[o[1]] += ex * q[o[1]] / os; }
  }
  return q;
}
function near(a, b) { return Math.abs(a[0]-b[0]) + Math.abs(a[1]-b[1]) + Math.abs(a[2]-b[2]) < 0.04; }
function dots(pts) { return pts.map((q) => 'M' + f1(q[0]) + ' ' + f1(q[1]) + 'h0').join(''); }
function circles(pts) { return pts.map((q) => { const r = q[2]; return 'M' + f1(q[0]-r) + ' ' + f1(q[1]) + 'a' + r + ' ' + r + ' 0 1 0 ' + (2*r) + ' 0a' + r + ' ' + r + ' 0 1 0 ' + (-2*r) + ' 0'; }).join(''); }
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
function sky(seed) {
  const r = rng(seed), small = [], big = [];
  for (let k = 0; k < 230; k++) {
    const x = r() * 1280 - 640, y = r() * 720 - 360;
    if (Math.abs((y + 40) - x * -0.36) > 150 && r() < 0.55) continue;
    (r() < 0.13 ? big : small).push([x, y]);
  }
  return { small: dots(small), big: dots(big) };
}
function arc(r, a0, a1) {
  const p0 = [r * Math.cos(deg(a0)), r * Math.sin(deg(a0))], p1 = [r * Math.cos(deg(a1)), r * Math.sin(deg(a1))];
  return 'M' + f1(p0[0]) + ' ' + f1(p0[1]) + 'A' + r + ' ' + r + ' 0 ' + (a1 - a0 > 180 ? 1 : 0) + ' 1 ' + f1(p1[0]) + ' ' + f1(p1[1]);
}
function ringSegs(r, n, lit, gapDeg, start) {
  let on = '', off = ''; const span = 360 / n;
  for (let k = 0; k < n; k++) { const a = arc(r, start + k * span + gapDeg / 2, start + (k + 1) * span - gapDeg / 2); if (k < lit) on += a; else off += a; }
  return { on, off };
}
// position on bar i at fraction f (0 at the next corner, 1 at its own corner), pushed outward by off
function barAt(i, f, off) {
  const a = P(e3(i, f, NEXT[i], 1 - f));
  const A = C[i], B = C[NEXT[i]], dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy);
  let nx = -dy / L, ny = dx / L; if (nx * (A[0] + B[0]) + ny * (A[1] + B[1]) < 0) { nx = -nx; ny = -ny; }
  return [a[0] + nx * off, a[1] + ny * off, nx, ny];
}
function barSeg(i, f0, f1_, off) { const a = barAt(i, f0, off), b = barAt(i, Math.max(f0 + 0.002, f1_), off); return 'M' + f1(a[0]) + ' ' + f1(a[1]) + 'L' + f1(b[0]) + ' ' + f1(b[1]); }
const FLAK = circles([[-420,-210,14],[-360,-150,8],[-250,-245,11],[300,-220,13],[380,-140,9],[450,-250,7],[-300,120,10],[340,150,12],[230,250,8],[-150,-300,9],[120,-310,12]]);
const FLAK_CORE = dots([[-420,-210],[-360,-150],[-250,-245],[300,-220],[380,-140],[450,-250],[-300,120],[340,150],[230,250],[-150,-300],[120,-310]]);
const SP_LABEL = ['Special place: off', 'Special place: drives tip', 'Special place: shields tip', 'Special place: weapons tip'];
const BAR_OFF = 16;

const DEFAULTS = {
  p: [1/3, 1/3, 1/3], last: [0.6, 0.2, 0.2], back: null, show: false, dragging: false,
  special: null, flak: false, rB: 1, rS: 1, rH: 0, overheat: false, missiles: 6, mAcc: 0, hull: 1, score: 0,
  drones: [], wreckN: 0, pol: 0, shDown: 0, charging: false, rail: 0, beam: 0, beamW: 0,
};
// Energy rules (owner): each bar keeps its RELATIVE charge when the split changes (flicking keeps
// 100 % shield → 100 % weapons); recharge is a fixed ABSOLUTE rate, so a bar with a small share
// refills fast relative to its size. Flicking around therefore recharges faster: intended.
const RATE = 0.0012;      // absolute energy per tick (50 ms) per bar: slow on purpose
const DRONE_E = 0.12;     // absolute energy a salvage drone brings back, split by the launch split
const SHIP = [0, 300];
const share = (x) => Math.max(x, 0.05);
class Component extends DCLogic {
  constructor(props) { super(props); this.state = Object.assign({}, DEFAULTS, this.state || {}); }
  get S() { return Object.assign({}, DEFAULTS, this.state || {}); }
  componentDidMount() { this.tick = setInterval(() => this.step(), 50); }
  componentWillUnmount() { clearInterval(this.tick); clearTimeout(this.hideT); }
  droneXY(i) {
    // drones are drawn in the colour of the split they were launched with (its largest share)
    const key = (q) => (Math.max(...q) - Math.min(...q) < 0.05 ? -1 : q.indexOf(Math.max(...q)));
    return this.S.drones.filter((d) => key(d.pL) === i).map((d) => {
      const u = d.t < 1 ? d.t : 2 - d.t, e = u * u * (3 - 2 * u);
      return [SHIP[0] + (d.at[0] - SHIP[0]) * e, SHIP[1] + (d.at[1] - SHIP[1]) * e];
    });
  }
  railUp() {
    const t = this.S; if (!t.shDown) return;
    if (t.charging || Date.now() - t.shDown >= RAIL_CUT) {
      const spent = Math.min(t.rail, t.rS);   // that much shield goes into one hit-scan shot
      this.setState({ shDown: 0, charging: false, rail: 0, rS: t.rS - spent, beam: spent > 0.01 ? 1 : 0, beamW: 2 + 16 * spent * t.p[1] / 0.8 });
    } else this.setState({ shDown: 0, pol: 1 - t.pol }); // a tap flips polarity
  }
  tipOf(p) { const m = Math.max(p[0], p[1], p[2]); return m >= 0.999 ? p.indexOf(m) : -1; }
  step() {
    const s = this.S, p = s.p, tip = this.tipOf(p), on = (i) => tip < 0 || tip === i;
    const up = {};
    if (on(0) && s.rB < 1) up.rB = Math.min(1, s.rB + RATE / share(p[0]));
    if (on(1) && s.rS < 1) up.rS = Math.min(1, s.rS + RATE / share(p[1]));
    if (on(2) && s.rH > 0) { const h = Math.max(0, s.rH - RATE / share(p[2])); up.rH = h; if (s.overheat && h <= 0.25) up.overheat = false; }
    if (s.missiles < 6) { const a = s.mAcc + 0.002 + 0.015 * p[2]; if (a >= 1) { up.missiles = s.missiles + 1; up.mAcc = 0; } else up.mAcc = a; }
    if (s.drones.length) {
      // a drone flies out to the wreck (t 0→1) and back to the ship (t 1→2), then pays out
      const left = [];
      let rB = up.rB ?? s.rB, rS = up.rS ?? s.rS, rH = up.rH ?? s.rH;
      for (const d of s.drones) {
        const t = d.t + 0.035;
        if (t < 2) { left.push(Object.assign({}, d, { t })); continue; }
        rB = Math.min(1, rB + DRONE_E * d.pL[0] / share(p[0]));
        rS = Math.min(1, rS + DRONE_E * d.pL[1] / share(p[1]));
        rH = Math.max(0, rH - DRONE_E * d.pL[2] / share(p[2]));
      }
      Object.assign(up, { drones: left, rB, rS, rH });
    }
    if (s.shDown && !s.charging && Date.now() - s.shDown >= RAIL_CUT) up.charging = true;
    if (s.charging || up.charging) up.rail = Math.min(up.rS ?? s.rS, s.rail + 0.03);
    if (s.beam > 0) up.beam = Math.max(0, s.beam - 0.08);
    if (s.flak && Math.random() < 0.18) Object.assign(up, this.hitVals(Object.assign({}, s, up), 0.05));
    if (Object.keys(up).length) this.setState(up);
  }
  hitVals(s, dmg) {
    if (s.p[1] >= OD - EPS) return {}; // above 70 % shields small arms do nothing
    if (s.rS > 0.01) return { rS: Math.max(0, s.rS - dmg * 0.6 / share(s.p[1])) };
    return { hull: Math.max(0, s.hull - dmg * 0.6) };
  }
  setP(p, extra) { this.setState(Object.assign({ p }, extra || {})); } // relative charges stay as they are
  hideSoon() { clearTimeout(this.hideT); this.hideT = setTimeout(() => { if (!this.S.dragging) this.setState({ show: false }); }, 650); }
  go(p, extra) { this.setP(p, Object.assign({ show: true }, extra || {})); this.hideSoon(); }
  full(i) {
    const caps = capsFor(this.S.special), c = caps[i], t = [0, 1, 2].map((j) => (j === i ? c : (1 - c) / 2));
    const { p, back } = this.S;
    if (near(p, t)) this.go(back || [1/3, 1/3, 1/3], { back: null }); else this.go(t, { back: p });
  }
  moveTo(e) {
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width * 1280 - 640, y = (e.clientY - r.top) / r.height * 720 - 360;
    this.setP(clampP(toBary(x / GAIN, y / GAIN), capsFor(this.S.special)));
  }
  renderVals() {
    const s = this.S, p = s.p, caps = capsFor(s.special), self = this;
    if (!this.skyP) this.skyP = sky(SEED);
    const tip = this.tipOf(p);
    const od = [0, 1, 2].map((i) => p[i] >= OD - EPS);
    const colr = (i) => (i === 1 ? (od[1] ? SH_OVL : SH_COL)[s.pol] : od[i] ? OVL[i] : COL[i]);
    const pt = P(p);
    // playable area: the triangle with its corners cut at the caps (one corner kept whole in a special place)
    const area = [];
    for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; area.push(e3(i, caps[i], j, 1 - caps[i]), e3(j, caps[j], i, 1 - caps[j])); }
    const odLine = (i) => { const j = (i + 1) % 3, k = (i + 2) % 3, a = P(e3(i, OD, j, 1 - OD)), b = P(e3(i, OD, k, 1 - OD)); return 'M' + f1(a[0]) + ' ' + f1(a[1]) + 'L' + f1(b[0]) + ' ' + f1(b[1]); };
    const band = (i) => { const j = (i + 1) % 3, k = (i + 2) % 3; return poly([e3(i, OD, j, 1 - OD), e3(i, CAP, j, 1 - CAP), e3(i, CAP, k, 1 - CAP), e3(i, OD, k, 1 - OD)]); };
    const tipPoly = (i) => { const j = (i + 1) % 3, k = (i + 2) % 3; return poly([e3(i, 1, j, 0), e3(i, CAP, j, 1 - CAP), e3(i, CAP, k, 1 - CAP)]); };
    const val = [s.rB * p[0], s.rS * p[1], s.rH * p[2]];
    const offOp = (i) => (tip >= 0 && tip !== i ? 0.15 : 1);
    const v = {};
    for (let i = 0; i < 3; i++) {
      const k = 'DSW'[i], m = p[i];
      v['col' + k] = colr(i);
      v['od' + k] = odLine(i);
      v['track' + k] = barSeg(i, 0, 1, BAR_OFF);        // the whole side: what a bar could be
      v['room' + k] = barSeg(i, 0, m, BAR_OFF);         // what it may fill now
      v['fill' + k] = barSeg(i, 0, Math.min(m, val[i]), BAR_OFF);
      v['fillOp' + k] = val[i] > 0.004 ? 1 : 0;
      const a = barAt(i, m, BAR_OFF), tx = a[2] * 9, ty = a[3] * 9;
      v['max' + k] = 'M' + f1(a[0] - tx) + ' ' + f1(a[1] - ty) + 'L' + f1(a[0] + tx) + ' ' + f1(a[1] + ty);
      // ternary read-out: from the point along the line of equal share to its bar
      const b = barAt(i, m, BAR_OFF - 6);
      v['read' + k] = 'M' + f1(pt[0]) + ' ' + f1(pt[1]) + 'L' + f1(b[0]) + ' ' + f1(b[1]);
      v['op' + k] = offOp(i);
      const g = barAt(i, 0.5, BAR_OFF + 24); // the icon sits on its bar's side
      v['g' + k] = 'translate(' + f1(g[0]) + ' ' + f1(g[1]) + ')';
      if (i === 1) v.hintT = 'translate(' + f1(g[0] - 98) + ' ' + f1(g[1]) + ')';
      v['gBg' + k] = od[i] ? 0.28 : 0;
      v['tipOp' + k] = s.special === i ? (tip === i ? 0.5 : 0.14) : 0;
      v['tipLine' + k] = s.special === i ? 0.8 : 0;
      v['tip' + k] = tipPoly(i);
    }
    v.heatCol = s.overheat ? '#ff2b1c' : v.colW;
    // railgun charge: a second marker climbing the shield bar, up to what the shield holds
    v.railSeg = barSeg(1, 0, Math.max(0.002, s.rail * p[1]), BAR_OFF);
    v.railOp = s.charging ? 1 : 0;
    v.beamOp = s.beam; v.beamW = s.beamW; v.beamCol = v.colS;
    v.beamPath = 'M' + SHIP[0] + ' ' + (SHIP[1] - 16) + 'L0 0L0 -360';
    const mOn = [], mOff = [];
    for (let k = 0; k < 6; k++) { const a = barAt(2, 0.94 - k * 0.055, BAR_OFF + 15); (k < s.missiles ? mOn : mOff).push(a); }
    const hull = ringSegs(46, 12, Math.ceil(s.hull * 12 - 0.001), 8, -90);
    const hint = s.flak && p[1] < OD - EPS;
    return Object.assign(v, {
      skySmall: this.skyP.small, skyBig: this.skyP.big, flak: FLAK, flakCore: FLAK_CORE, flakOp: s.flak ? 1 : 0,
      areaPts: poly(area), triPts: poly([[1,0,0],[0,1,0],[0,0,1]]),
      misOn: dots(mOn), misOff: dots(mOff),
      hullOn: hull.on, hullOff: hull.off, hullCol: s.hull < 0.35 ? '#ff4b3e' : '#eef3ff',
      pointT: 'translate(' + f1(pt[0]) + 'px, ' + f1(pt[1]) + 'px)',
      pointOp: s.show || s.dragging ? 1 : 0,
      ptCol: tip >= 0 ? OVL[tip] : (od.indexOf(true) >= 0 ? OVL[od.indexOf(true)] : '#ffffff'),
      hintOp: hint ? 1 : 0, shieldPulse: hint ? 'pulse' : '',
      score: String(s.score),
      dronesN: dots(this.droneXY(-1)), dronesD: dots(this.droneXY(0)), dronesS: dots(this.droneXY(1)), dronesW: dots(this.droneXY(2)),
      wrecks: circles(s.drones.filter((d) => d.t < 1.3).map((d) => [d.at[0], d.at[1], 6 + 10 * Math.min(1, d.t)])),
      shipPath: 'M' + SHIP[0] + ' ' + (SHIP[1] - 14) + 'L' + (SHIP[0] + 22) + ' ' + (SHIP[1] + 10) + 'L' + SHIP[0] + ' ' + (SHIP[1] + 3) + 'L' + (SHIP[0] - 22) + ' ' + (SHIP[1] + 10) + 'Z',
      flakPressed: s.flak ? 'true' : 'false', specialPressed: s.special === null ? 'false' : 'true',
      specialLabel: SP_LABEL[s.special === null ? 0 : s.special + 1],
      onDown(e) { if (e.currentTarget.setPointerCapture) e.currentTarget.setPointerCapture(e.pointerId); clearTimeout(self.hideT); self.setState({ dragging: true, show: true }); self.moveTo(e); },
      onMove(e) { if (self.S.dragging) self.moveTo(e); },
      onUp() { if (self.S.dragging) { self.setState({ dragging: false }); self.hideSoon(); } },
      tapPower() { const q = self.S.p; if (near(q, [1/3, 1/3, 1/3])) self.go(self.S.last); else self.go([1/3, 1/3, 1/3], { last: q, back: null }); },
      fullW() { self.full(2); }, fullD() { self.full(0); }, fullS() { self.full(1); },
      fire() {
        const t = self.S, tp = self.tipOf(t.p);
        if (t.overheat || (tp >= 0 && tp !== 2)) return;
        const h = t.rH + (od[2] ? 0.012 : 0.022) / share(t.p[2]);
        if (h >= 1) self.setState({ rH: 1, overheat: true }); else self.setState({ rH: h });
      },
      boostB() { const t = self.S; self.setState({ rB: Math.max(0, t.rB - (od[0] ? 0.015 : 0.03) / share(t.p[0])) }); },
      missile() { const t = self.S; if (t.missiles > 0) self.setState({ missiles: t.missiles - 1 }); },
      destroy() { // destroying something is one point; nothing else scores
        const t = self.S, n = t.wreckN + 1, a = n * 2.39996;
        const at = [Math.cos(a) * (260 + 140 * ((n * 7) % 3) / 2), -150 + Math.sin(a) * 140];
        self.setState({ score: t.score + 1, wreckN: n, drones: t.drones.concat([{ at, t: 0, pL: t.p.slice() }]) });
      },
      hit() { self.setState(self.hitVals(self.S, 0.15)); },
      toggleFlak() { self.setState({ flak: !self.S.flak }); },
      cycleSpecial() { const c = self.S.special, n = c === null ? 0 : c === 2 ? null : c + 1; self.setState({ special: n }); self.setP(clampP(self.S.p, capsFor(n))); },
      shieldDown(e) { if (e && e.repeat) return; if (!self.S.shDown) self.setState({ shDown: Date.now(), charging: false, rail: 0 }); },
      shieldUp() { self.railUp(); },
      shieldKeyDown(e) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); self.S.shDown || self.setState({ shDown: Date.now(), charging: false, rail: 0 }); } },
      shieldKeyUp(e) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); self.railUp(); } },
      repair() { self.setState({ hull: 1, rS: 1, rB: 1, rH: 0, overheat: false, missiles: 6 }); },
    });
  }
}
