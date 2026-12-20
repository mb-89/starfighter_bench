// Shared logic for the three reticle drafts. Inlined into each artboard's
// <script type="text/x-dc"> block by gen.mjs (each artboard stays self-contained).
const CAP = 0.8, OD = 0.7, EPS = 1e-6;
const f1 = (v) => Math.round(v * 10) / 10;
function P(C, p) { return [p[0]*C[0][0] + p[1]*C[1][0] + p[2]*C[2][0], p[0]*C[0][1] + p[1]*C[1][1] + p[2]*C[2][1]]; }
function poly(C, ps) { return ps.map((p) => P(C, p).map(f1).join(',')).join(' '); }
function e3(i, vi, j, vj) { const p = [0, 0, 0]; p[i] = vi; p[j] = vj; const k = 3 - i - j; p[k] = 1 - vi - vj; return p; }
function toBary(C, x, y) {
  const [x1, y1] = C[0], [x2, y2] = C[1], [x3, y3] = C[2];
  const det = (y2 - y3) * (x1 - x3) + (x3 - x2) * (y1 - y3);
  const a = ((y2 - y3) * (x - x3) + (x3 - x2) * (y - y3)) / det;
  const b = ((y3 - y1) * (x - x3) + (x1 - x3) * (y - y3)) / det;
  return [a, b, 1 - a - b];
}
function clampP(p, cap) {
  let q = p.map((v) => Math.max(0, v)); const s = q[0] + q[1] + q[2];
  if (s <= EPS) return [1/3, 1/3, 1/3];
  q = q.map((v) => v / s);
  const i = q.indexOf(Math.max(q[0], q[1], q[2]));
  if (q[i] > cap) {
    const ex = q[i] - cap; q[i] = cap;
    const o = [0, 1, 2].filter((j) => j !== i); const os = q[o[0]] + q[o[1]];
    if (os <= EPS) { q[o[0]] += ex / 2; q[o[1]] += ex / 2; }
    else { q[o[0]] += ex * q[o[0]] / os; q[o[1]] += ex * q[o[1]] / os; }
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
    // denser along the galaxy band (a tilted strip through the frame)
    const band = Math.abs((y + 40) - x * -0.36);
    if (band > 150 && r() < 0.55) continue;
    (r() < 0.13 ? big : small).push([x, y]);
  }
  return { small: dots(small), big: dots(big) };
}
const FLAK = circles([[-420,-210,14],[-360,-150,8],[-250,-245,11],[300,-220,13],[380,-140,9],[450,-250,7],[-300,120,10],[340,150,12],[230,250,8],[-150,-300,9],[120,-310,12]]);
const FLAK_CORE = dots([[-420,-210],[-360,-150],[-250,-245],[300,-220],[380,-140],[450,-250],[-300,120],[340,150],[230,250],[-150,-300],[120,-310]]);

const DEFAULTS = {
  p: [1/3, 1/3, 1/3], last: [0.6, 0.2, 0.2], back: null, show: false, dragging: false,
  special: false, flak: false, boost: 1, shield: 0.8, charge: 1, missiles: 6, mAcc: 0, hull: 1,
};
class Component extends DCLogic {
  constructor(props) { super(props); this.state = Object.assign({}, DEFAULTS, this.state || {}); }
  get S() { return Object.assign({}, DEFAULTS, this.state || {}); }
  componentDidMount() {
    this.reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.tick = setInterval(() => this.step(), 100);
  }
  componentWillUnmount() { clearInterval(this.tick); clearTimeout(this.hideT); }
  step() {
    const s = this.S, [d, sh, w] = s.p;
    const up = {};
    if (s.boost < 1) up.boost = Math.min(1, s.boost + 0.003 + 0.02 * d);
    if (s.shield < 1) up.shield = Math.min(1, s.shield + 0.002 + 0.012 * sh);
    if (s.charge < 1) up.charge = Math.min(1, s.charge + 0.004 + 0.025 * w);
    if (s.missiles < 6) { const a = s.mAcc + 0.004 + 0.03 * w; if (a >= 1) { up.missiles = s.missiles + 1; up.mAcc = 0; } else up.mAcc = a; }
    if (s.flak && Math.random() < 0.35) Object.assign(up, this.hitVals(Object.assign({}, s, up), 0.06));
    if (Object.keys(up).length) this.setState(up);
  }
  hitVals(s, dmg) {
    if (s.p[1] >= OD - EPS) return {}; // shields above ~70 %: small arms do nothing
    if (s.shield > 0.02) return { shield: Math.max(0, s.shield - dmg) };
    return { hull: Math.max(0, s.hull - dmg * 0.5) };
  }
  cap() { return this.S.special ? 1 : CAP; }
  hideSoon() { clearTimeout(this.hideT); this.hideT = setTimeout(() => { if (!this.S.dragging) this.setState({ show: false }); }, 650); }
  go(p, extra) { this.setState(Object.assign({ p, show: true }, extra || {})); this.hideSoon(); }
  full(i) {
    const c = this.cap(), t = [0, 1, 2].map((j) => (j === i ? c : (1 - c) / 2));
    const { p, back } = this.S;
    if (near(p, t)) this.go(back || [1/3, 1/3, 1/3], { back: null });
    else this.go(t, { back: p });
  }
  moveTo(e) {
    const svg = e.currentTarget, r = svg.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width * 1280 - 640, y = (e.clientY - r.top) / r.height * 720 - 360;
    // the drag maps the whole screen onto the triangle, magnified so small moves matter
    const p = clampP(toBary(C, x / GAIN, y / GAIN), this.cap());
    this.setState({ p });
  }
  baseVals() {
    const s = this.S, c = this.cap(), p = s.p;
    const mx = Math.max(p[0], p[1], p[2]), act = p.indexOf(mx);
    const od = [0, 1, 2].map((i) => p[i] >= OD - EPS);
    const pt = P(C, p);
    const hex = [];
    for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; hex.push(e3(i, CAP, j, 1 - CAP), e3(j, CAP, i, 1 - CAP)); }
    const band = (i) => { const j = (i + 1) % 3, k = (i + 2) % 3; return poly(C, [e3(i, OD, j, 1 - OD), e3(i, CAP, j, 1 - CAP), e3(i, CAP, k, 1 - CAP), e3(i, OD, k, 1 - OD)]); };
    const tip = (i) => { const j = (i + 1) % 3, k = (i + 2) % 3; return poly(C, [[i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0], e3(i, CAP, j, 1 - CAP), e3(i, CAP, k, 1 - CAP)]); };
    const self = this;
    return {
      p, c, act, od, pt, hexPts: poly(C, hex), triPts: poly(C, [[1,0,0],[0,1,0],[0,0,1]]),
      band0: band(0), band1: band(1), band2: band(2), tip0: tip(0), tip1: tip(1), tip2: tip(2),
      pointT: 'translate(' + f1(pt[0]) + 'px, ' + f1(pt[1]) + 'px)',
      pointOp: s.show || s.dragging ? 1 : 0,
      tipMode: mx >= 0.999,
      skySmall: (this.sky || (this.sky = sky(SEED))).small, skyBig: this.sky.big, flak: FLAK, flakCore: FLAK_CORE, flakOp: s.flak ? 1 : 0,
      hintOp: s.flak && p[1] < OD - EPS ? 1 : 0,
      onDown(e) { if (e.currentTarget.setPointerCapture) e.currentTarget.setPointerCapture(e.pointerId); clearTimeout(self.hideT); self.setState({ dragging: true, show: true }); self.moveTo(e); },
      onMove(e) { if (self.S.dragging) self.moveTo(e); },
      onUp() { if (self.S.dragging) { self.setState({ dragging: false }); self.hideSoon(); } },
      tapPower() { const q = self.S.p; if (near(q, [1/3, 1/3, 1/3])) self.go(self.S.last); else self.go([1/3, 1/3, 1/3], { last: q, back: null }); },
      fullW() { self.full(2); }, fullD() { self.full(0); }, fullS() { self.full(1); },
      fire() { self.setState({ charge: Math.max(0, self.S.charge - (od[2] ? 0.06 : 0.14)) }); },
      boostB() { self.setState({ boost: Math.max(0, self.S.boost - (od[0] ? 0.1 : 0.22)) }); },
      missile() { self.setState({ missiles: Math.max(0, self.S.missiles - 1) }); },
      hit() { self.setState(self.hitVals(self.S, 0.18)); },
      toggleFlak() { self.setState({ flak: !self.S.flak }); },
      toggleSpecial() { const sp = !self.S.special; self.setState({ special: sp, p: clampP(self.S.p, sp ? 1 : CAP) }); },
      repair() { self.setState({ hull: 1, shield: 1, boost: 1, charge: 1, missiles: 6 }); },
      flakPressed: s.flak ? 'true' : 'false', specialPressed: s.special ? 'true' : 'false',
      boost: s.boost, shield: s.shield, charge: s.charge, missiles: s.missiles, hull: s.hull,
    };
  }
  renderVals() { const b = this.baseVals(); return Object.assign(b, extras(b, this.S, this.props || {})); }
}
