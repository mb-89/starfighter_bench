// Builds the three reticle-draft artboards from common.js + per-draft parts.
import { readFileSync, writeFileSync } from 'node:fs';
const here = new URL('.', import.meta.url).pathname;
const OUT = process.argv[2];
const common = readFileSync(here + 'common.js', 'utf8');

const SHARED_EXTRA = `
const deg = (a) => a * Math.PI / 180;
function seg(A, B, off, fa, fb) {
  const dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy);
  let nx = -dy / L, ny = dx / L; const mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2;
  if (nx * mx + ny * my < 0) { nx = -nx; ny = -ny; }
  const at = (f) => [A[0] + dx * f + nx * off, A[1] + dy * f + ny * off];
  return { at, d: (f0, f1_) => { const a = at(f0), c = at(f1_); return 'M' + f1(a[0]) + ' ' + f1(a[1]) + 'L' + f1(c[0]) + ' ' + f1(c[1]); } };
}
function arc(r, a0, a1) {
  if (a1 - a0 < 0.05) a1 = a0 + 0.05;
  const p0 = [r * Math.cos(deg(a0)), r * Math.sin(deg(a0))], p1 = [r * Math.cos(deg(a1)), r * Math.sin(deg(a1))];
  return 'M' + f1(p0[0]) + ' ' + f1(p0[1]) + 'A' + r + ' ' + r + ' 0 ' + (a1 - a0 > 180 ? 1 : 0) + ' 1 ' + f1(p1[0]) + ' ' + f1(p1[1]);
}
function ringSegs(r, n, lit, gapDeg, start) {
  let on = '', off = ''; const span = 360 / n;
  for (let k = 0; k < n; k++) { const a0 = start + k * span + gapDeg / 2, a1 = start + (k + 1) * span - gapDeg / 2; if (k < lit) on += arc(r, a0, a1); else off += arc(r, a0, a1); }
  return { on, off };
}
const GLYPH = {
  d: 'M-7 2L0 -5L7 2M-7 8L0 1L7 8',
  s: 'M0 -9L8 -5.5L7 2.5Q4.5 7.5 0 10Q-4.5 7.5 -7 2.5L-8 -5.5Z',
  w: 'M0 -10V-4M0 4V10M-10 0H-4M4 0H10',
};
function glyphAt(C, i, push) { const [x, y] = C[i], L = Math.hypot(x, y); return 'translate(' + f1(x + x / L * push) + ' ' + f1(y + y / L * push) + ')'; }
`;

const head = (title, fontLink = true) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
${fontLink ? '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600&display=swap">' : ''}
<style>
body{margin:0}
a{color:#9db4ff}a:hover{color:#c8d5ff}
.k{height:44px;padding:0 14px;border-radius:8px;border:1px solid #3a3e47;background:#1b1d22;color:#e8eaee;font:inherit;cursor:pointer;white-space:nowrap}
.k:hover{border-color:#6b7080}
.k:focus-visible{outline:2px solid #9db4ff;outline-offset:2px}
.k[aria-pressed="true"]{background:#e8eaee;color:#111215;border-color:#e8eaee}
.pp{transition:transform .12s ease-out,opacity .25s ease}
.pulse{animation:pulse .45s ease-in-out infinite alternate}
@keyframes pulse{from{opacity:.3}to{opacity:1}}
@media (prefers-reduced-motion: reduce){.pp{transition:none}.pulse{animation:none}}
</style>
</helmet>`;

const strip = `
<div style="height: 136px; box-sizing: border-box; padding: 16px 24px; display: flex; flex-direction: column; gap: 10px; background: #111215; color: #e8eaee; font: 14px/1.3 'Space Grotesk', system-ui, sans-serif">
<div style="display: flex; gap: 8px; align-items: center">
<span style="width: 64px; color: #a3a8b4">Power</span>
<button class="k" onClick="{{ tapPower }}">Tap power</button>
<button class="k" onClick="{{ fullW }}">Power + Fire</button>
<button class="k" onClick="{{ fullD }}">Power + Boost</button>
<button class="k" onClick="{{ fullS }}">Shield button</button>
<span style="width: 24px"></span>
<span style="width: 40px; color: #a3a8b4">Use</span>
<button class="k" onClick="{{ fire }}">Fire</button>
<button class="k" onClick="{{ boostB }}">Boost</button>
<button class="k" onClick="{{ missile }}">Missile</button>
<button class="k" onClick="{{ hit }}">Take a hit</button>
</div>
<div style="display: flex; gap: 8px; align-items: center">
<span style="width: 64px; color: #a3a8b4">World</span>
<button class="k" aria-pressed="{{ flakPressed }}" onClick="{{ toggleFlak }}">Flak field</button>
<button class="k" aria-pressed="{{ specialPressed }}" onClick="{{ toggleSpecial }}">Special place (100 % tips)</button>
<button class="k" onClick="{{ repair }}">Refill</button>
<span style="width: 24px"></span>
<span style="color: #a3a8b4">Press and drag anywhere on the game screen: that is holding power and moving the point.</span>
</div>
</div>`;

const tail = (props, extras) => `
</x-dc>
<script type="text/x-dc" data-dc-script data-props='${JSON.stringify(props)}'>
${extras}
${common}
</script>
</body>
</html>
`;

const svgOpen = (label) => `<svg viewBox="-640 -360 1280 720" width="1280" height="720" style="display: block; touch-action: none; cursor: crosshair; user-select: none" role="img" aria-label="${label}" onPointerDown="{{ onDown }}" onPointerMove="{{ onMove }}" onPointerUp="{{ onUp }}" onPointerCancel="{{ onUp }}">`;

// ------------------------------------------------------------------ Draft A
const A = {
  file: 'Main.dc.html',
  title: 'Draft A — Hairline',
  props: { accent: { editor: 'color', default: '#f5b544', options: ['#f5b544', '#7fd4ff', '#ff7a6b'] }, $preview: { width: 1280, height: 856 } },
  extras: `
const SEED = 7, GAIN = 1.8;
const C = [[0, -120], [-103.9, 60], [103.9, 60]]; // drives top, shields bottom-left, weapons bottom-right
${SHARED_EXTRA}
function extras(b, s, props) {
  const acc = props.accent || '#f5b544', base = '#e9edf8';
  // each bar runs along the edge that leaves its corner clockwise, outside the triangle
  const eD = seg(C[0], C[2], 13), eW = seg(C[2], C[1], 13), eS = seg(C[1], C[0], 13);
  const L0 = 0.1, LN = 0.62;
  const mis = seg(C[2], C[1], 27), mOn = [], mOff = [];
  for (let k = 0; k < 6; k++) (k < s.missiles ? mOn : mOff).push(mis.at(0.1 + k * 0.07));
  const dim = (i) => (b.tipMode && b.act !== i ? 0.18 : 1);
  const col = (i) => (b.od[i] ? acc : base);
  const circ = 2 * Math.PI * 33;
  return {
    acc, base, colD: col(0), colS: col(1), colW: col(2),
    bandOpD: b.od[0] ? 0.32 : 0.06, bandOpS: b.od[1] ? 0.32 : 0.06, bandOpW: b.od[2] ? 0.32 : 0.06,
    tipOp: s.special ? 0.5 : 0.12, tipDash: s.special ? 'none' : '3 5',
    boostTrack: eD.d(L0, L0 + LN), boostFill: eD.d(L0, L0 + LN * s.boost),
    chargeTrack: eW.d(L0, L0 + LN), chargeFill: eW.d(L0, L0 + LN * s.charge),
    shieldTrack: eS.d(L0, L0 + LN), shieldFill: eS.d(L0, L0 + LN * s.shield),
    opD: dim(0), opS: dim(1), opW: dim(2),
    misOn: dots(mOn), misOff: dots(mOff),
    hullDash: f1(circ * s.hull) + ' ' + f1(circ),
    hullCol: s.hull < 0.35 ? '#ff6b5e' : base,
    gD: glyphAt(C, 0, 30), gS: glyphAt(C, 1, 30), gW: glyphAt(C, 2, 30),
    odOpD: b.od[0] ? 1 : 0, odOpS: b.od[1] ? 1 : 0, odOpW: b.od[2] ? 1 : 0,
    shieldPulse: b.hintOp ? 'pulse' : '',
    ptCol: b.od[b.act] ? acc : '#ffffff',
  };
}`,
  svg: `
<defs>
<filter id="a-blur-band" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="34"></feGaussianBlur></filter>
<filter id="a-blur-neb" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="60"></feGaussianBlur></filter>
</defs>
<rect x="-640" y="-360" width="1280" height="720" fill="#05060b"></rect>
<g aria-hidden="true">
<ellipse cx="-330" cy="-180" rx="210" ry="120" fill="#6b3cff" opacity="0.16" filter="url(#a-blur-neb)"></ellipse>
<ellipse cx="400" cy="210" rx="190" ry="110" fill="#1fa6a0" opacity="0.13" filter="url(#a-blur-neb)"></ellipse>
<g transform="rotate(-20)"><ellipse cx="0" cy="-30" rx="820" ry="78" fill="#cfd8ff" opacity="0.08" filter="url(#a-blur-band)"></ellipse><ellipse cx="40" cy="-26" rx="700" ry="10" fill="#05060b" opacity="0.5" filter="url(#a-blur-neb)"></ellipse></g>
<path d="{{ skySmall }}" stroke="#ffffff" stroke-opacity="0.5" stroke-width="1.3" stroke-linecap="round" fill="none"></path>
<path d="{{ skyBig }}" stroke="#ffffff" stroke-opacity="0.85" stroke-width="2.4" stroke-linecap="round" fill="none"></path>
<g opacity="{{ flakOp }}"><path d="{{ flak }}" fill="#ff9a3d" fill-opacity="0.12" stroke="#ffb066" stroke-opacity="0.6" stroke-width="1.5"></path><path d="{{ flakCore }}" stroke="#ffe2b8" stroke-width="5" stroke-linecap="round"></path></g>
</g>
<g aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">
<polygon points="{{ triPts }}" stroke="{{ base }}" stroke-opacity="{{ tipOp }}" stroke-dasharray="{{ tipDash }}" stroke-width="1"></polygon>
<polygon points="{{ band0 }}" fill="{{ colD }}" fill-opacity="{{ bandOpD }}" stroke="none"></polygon>
<polygon points="{{ band1 }}" fill="{{ colS }}" fill-opacity="{{ bandOpS }}" stroke="none"></polygon>
<polygon points="{{ band2 }}" fill="{{ colW }}" fill-opacity="{{ bandOpW }}" stroke="none"></polygon>
<polygon points="{{ hexPts }}" stroke="{{ base }}" stroke-opacity="0.7" stroke-width="1.25"></polygon>
<g opacity="{{ opD }}"><path d="{{ boostTrack }}" stroke="{{ base }}" stroke-opacity="0.16" stroke-width="3"></path><path d="{{ boostFill }}" stroke="{{ colD }}" stroke-width="3"></path></g>
<g opacity="{{ opW }}"><path d="{{ chargeTrack }}" stroke="{{ base }}" stroke-opacity="0.16" stroke-width="3"></path><path d="{{ chargeFill }}" stroke="{{ colW }}" stroke-width="3"></path>
<path d="{{ misOff }}" stroke="{{ base }}" stroke-opacity="0.2" stroke-width="5"></path><path d="{{ misOn }}" stroke="{{ colW }}" stroke-width="5"></path></g>
<g opacity="{{ opS }}"><path d="{{ shieldTrack }}" stroke="{{ base }}" stroke-opacity="0.16" stroke-width="3"></path><path d="{{ shieldFill }}" stroke="{{ colS }}" stroke-width="3"></path></g>
<g transform="{{ gD }}"><path d="M-7 2L0 -5L7 2M-7 8L0 1L7 8" stroke="{{ colD }}" stroke-width="1.6" transform="translate(0 -2)"></path></g>
<g transform="{{ gS }}"><g class="{{ shieldPulse }}"><path d="M0 -9L8 -5.5L7 2.5Q4.5 7.5 0 10Q-4.5 7.5 -7 2.5L-8 -5.5Z" stroke="{{ colS }}" stroke-width="1.6"></path></g></g>
<g transform="{{ gW }}"><path d="M0 -10V-4M0 4V10M-10 0H-4M4 0H10" stroke="{{ colW }}" stroke-width="1.6"></path></g>
<circle r="22" stroke="{{ base }}" stroke-opacity="0.85" stroke-width="1.25"></circle>
<path d="M0 -22V-15M0 15V22M-22 0H-15M15 0H22" stroke="{{ base }}" stroke-opacity="0.85" stroke-width="1.25"></path>
<circle r="31" stroke="{{ base }}" stroke-opacity="0.12" stroke-width="2"></circle>
<circle r="31" stroke="{{ hullCol }}" stroke-opacity="0.75" stroke-width="2" stroke-dasharray="{{ hullDash }}" transform="rotate(-90)"></circle>
<g opacity="{{ odOpW }}"><path d="M0 -12V-7M0 7V12M-12 0H-7M7 0H12" stroke="{{ acc }}" stroke-width="2"></path></g>
<g opacity="{{ odOpD }}"><path d="M-9 -48L0 -55L9 -48M-9 -41L0 -48L9 -41" stroke="{{ acc }}" stroke-width="1.6"></path></g>
<g opacity="{{ odOpS }}"><polygon points="0,-40 34.6,-20 34.6,20 0,40 -34.6,20 -34.6,-20" stroke="{{ acc }}" stroke-width="1.25"></polygon></g>
<g class="pp" style="transform: {{ pointT }}; opacity: {{ pointOp }}"><circle r="9" stroke="{{ ptCol }}" stroke-width="1.25"></circle><circle r="3.5" fill="{{ ptCol }}" stroke="none"></circle></g>
</g>
<g aria-hidden="true" opacity="{{ hintOp }}" transform="translate(-250 118)">
<path d="M58 -14L96 -40" stroke="#e9edf8" stroke-opacity="0.5" stroke-width="1" stroke-dasharray="2 4" fill="none"></path>
<rect x="-46" y="-14" width="104" height="30" rx="6" fill="#05060b" fill-opacity="0.7" stroke="#e9edf8" stroke-opacity="0.8"></rect>
<text x="6" y="6" text-anchor="middle" fill="#e9edf8" font-family="Space Grotesk, system-ui, sans-serif" font-size="14" font-weight="500">Shield</text>
</g>
</svg>`,
};

// ------------------------------------------------------------------ Draft B
const B = {
  file: 'DraftB.dc.html',
  title: 'Draft B — Phosphor gauges',
  props: { phosphor: { editor: 'color', default: '#ffb84d', options: ['#ffb84d', '#7dff9b', '#9fd8ff'] }, $preview: { width: 1280, height: 856 } },
  extras: `
const SEED = 21, GAIN = 1.7;
const C = [[-112.6, -65], [0, 130], [112.6, -65]]; // point-down: drives top-left, shields bottom, weapons top-right
${SHARED_EXTRA}
function stub(i, r0, len, f) { const [x, y] = C[i], L = Math.hypot(x, y), ux = x / L, uy = y / L; return 'M' + f1(ux * r0) + ' ' + f1(uy * r0) + 'L' + f1(ux * (r0 + len * f)) + ' ' + f1(uy * (r0 + len * f)); }
function extras(b, s, props) {
  const ph = props.phosphor || '#ffb84d';
  const R0 = 160, LEN = 62;
  const dim = (i) => (b.tipMode && b.act !== i ? 0.15 : 1);
  // missiles: short bars stacked beside the weapons gauge
  const [wx, wy] = C[2], WL = Math.hypot(wx, wy), ux = wx / WL, uy = wy / WL, px = -uy, py = ux;
  let mOn = '', mOff = '';
  for (let k = 0; k < 6; k++) { const r = R0 + 4 + k * 10.5, cx = ux * r + px * 14, cy = uy * r + py * 14; const seg_ = 'M' + f1(cx - px * 4) + ' ' + f1(cy - py * 4) + 'L' + f1(cx + px * 4) + ' ' + f1(cy + py * 4); if (k < s.missiles) mOn += seg_; else mOff += seg_; }
  const hull = ringSegs(146, 24, Math.ceil(s.hull * 24 - 0.001), 4, -90);
  return {
    ph, phDim: ph,
    bandOpD: b.od[0] ? 0.5 : 0.07, bandOpS: b.od[1] ? 0.5 : 0.07, bandOpW: b.od[2] ? 0.5 : 0.07,
    tipOp: s.special ? 0.55 : 0.1,
    boostTrack: stub(0, R0, LEN, 1), boostFill: stub(0, R0, LEN, s.boost),
    shieldTrack: stub(1, R0, LEN, 1), shieldFill: stub(1, R0, LEN, s.shield),
    chargeTrack: stub(2, R0, LEN, 1), chargeFill: stub(2, R0, LEN, s.charge),
    wD: b.od[0] ? 11 : 6, wS: b.od[1] ? 11 : 6, wW: b.od[2] ? 11 : 6,
    opD: dim(0), opS: dim(1), opW: dim(2),
    misOn: mOn, misOff: mOff,
    hullOn: hull.on, hullOff: hull.off,
    gD: glyphAt(C, 0, 112), gS: glyphAt(C, 1, 112), gW: glyphAt(C, 2, 112),
    odOpD: b.od[0] ? 1 : 0, odOpS: b.od[1] ? 1 : 0, odOpW: b.od[2] ? 1 : 0,
    shieldPulse: b.hintOp ? 'pulse' : '',
    hullOp: s.hull < 0.35 ? 1 : 0.55,
  };
}`,
  svg: `
<defs>
<filter id="b-blur-band" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="30"></feGaussianBlur></filter>
<filter id="b-blur-neb" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="70"></feGaussianBlur></filter>
<filter id="b-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.2" result="g"></feGaussianBlur><feMerge><feMergeNode in="g"></feMergeNode><feMergeNode in="SourceGraphic"></feMergeNode></feMerge></filter>
</defs>
<rect x="-640" y="-360" width="1280" height="720" fill="#0b0806"></rect>
<g aria-hidden="true">
<ellipse cx="380" cy="-200" rx="240" ry="130" fill="#b4542a" opacity="0.14" filter="url(#b-blur-neb)"></ellipse>
<ellipse cx="-420" cy="230" rx="200" ry="100" fill="#3a4fb0" opacity="0.12" filter="url(#b-blur-neb)"></ellipse>
<g transform="rotate(-20)"><ellipse cx="0" cy="-30" rx="820" ry="72" fill="#ffe8cf" opacity="0.07" filter="url(#b-blur-band)"></ellipse></g>
<path d="{{ skySmall }}" stroke="#fff3e2" stroke-opacity="0.45" stroke-width="1.3" stroke-linecap="round" fill="none"></path>
<path d="{{ skyBig }}" stroke="#fff3e2" stroke-opacity="0.8" stroke-width="2.4" stroke-linecap="round" fill="none"></path>
<g opacity="{{ flakOp }}"><path d="{{ flak }}" fill="#ff9a3d" fill-opacity="0.12" stroke="#ffb066" stroke-opacity="0.6" stroke-width="1.5"></path><path d="{{ flakCore }}" stroke="#ffe2b8" stroke-width="5" stroke-linecap="round"></path></g>
</g>
<g aria-hidden="true" fill="none" stroke-linecap="butt" stroke-linejoin="round" filter="url(#b-glow)">
<polygon points="{{ triPts }}" stroke="{{ ph }}" stroke-opacity="{{ tipOp }}" stroke-width="1"></polygon>
<polygon points="{{ tip0 }}" fill="{{ ph }}" fill-opacity="{{ tipOp }}" stroke="none" opacity="0.4"></polygon>
<polygon points="{{ tip1 }}" fill="{{ ph }}" fill-opacity="{{ tipOp }}" stroke="none" opacity="0.4"></polygon>
<polygon points="{{ tip2 }}" fill="{{ ph }}" fill-opacity="{{ tipOp }}" stroke="none" opacity="0.4"></polygon>
<polygon points="{{ band0 }}" fill="{{ ph }}" fill-opacity="{{ bandOpD }}" stroke="none"></polygon>
<polygon points="{{ band1 }}" fill="{{ ph }}" fill-opacity="{{ bandOpS }}" stroke="none"></polygon>
<polygon points="{{ band2 }}" fill="{{ ph }}" fill-opacity="{{ bandOpW }}" stroke="none"></polygon>
<polygon points="{{ hexPts }}" stroke="{{ ph }}" stroke-opacity="0.85" stroke-width="1.5"></polygon>
<path d="{{ hullOff }}" stroke="{{ ph }}" stroke-opacity="0.13" stroke-width="3"></path>
<path d="{{ hullOn }}" stroke="{{ ph }}" stroke-opacity="{{ hullOp }}" stroke-width="3"></path>
<g opacity="{{ opD }}"><path d="{{ boostTrack }}" stroke="{{ ph }}" stroke-opacity="0.15" stroke-width="{{ wD }}"></path><path d="{{ boostFill }}" stroke="{{ ph }}" stroke-width="{{ wD }}"></path></g>
<g opacity="{{ opS }}"><path d="{{ shieldTrack }}" stroke="{{ ph }}" stroke-opacity="0.15" stroke-width="{{ wS }}"></path><path d="{{ shieldFill }}" stroke="{{ ph }}" stroke-width="{{ wS }}"></path></g>
<g opacity="{{ opW }}"><path d="{{ chargeTrack }}" stroke="{{ ph }}" stroke-opacity="0.15" stroke-width="{{ wW }}"></path><path d="{{ chargeFill }}" stroke="{{ ph }}" stroke-width="{{ wW }}"></path>
<path d="{{ misOff }}" stroke="{{ ph }}" stroke-opacity="0.18" stroke-width="3"></path><path d="{{ misOn }}" stroke="{{ ph }}" stroke-width="3"></path></g>
<g transform="{{ gD }}"><path d="M-7 2L0 -5L7 2M-7 8L0 1L7 8" stroke="{{ ph }}" stroke-width="1.6" transform="translate(0 -2)"></path></g>
<g transform="{{ gS }}"><g class="{{ shieldPulse }}"><path d="M0 -9L8 -5.5L7 2.5Q4.5 7.5 0 10Q-4.5 7.5 -7 2.5L-8 -5.5Z" stroke="{{ ph }}" stroke-width="1.6"></path></g></g>
<g transform="{{ gW }}"><path d="M0 -10V-4M0 4V10M-10 0H-4M4 0H10" stroke="{{ ph }}" stroke-width="1.6"></path></g>
<path d="M-26 0H-12M12 0H26M0 -26V-12M0 12V26" stroke="{{ ph }}" stroke-width="1.5"></path>
<rect x="-2" y="-2" width="4" height="4" fill="{{ ph }}" stroke="none"></rect>
<g opacity="{{ odOpW }}"><path d="M-18 -18L-11 -11M18 -18L11 -11M-18 18L-11 11M18 18L11 11" stroke="{{ ph }}" stroke-width="2"></path></g>
<g opacity="{{ odOpD }}"><path d="M-34 -8L-42 0L-34 8M34 -8L42 0L34 8" stroke="{{ ph }}" stroke-width="1.6"></path></g>
<g opacity="{{ odOpS }}"><circle r="38" stroke="{{ ph }}" stroke-width="1.25" stroke-dasharray="6 4"></circle></g>
<g class="pp" style="transform: {{ pointT }}; opacity: {{ pointOp }}"><rect x="-6" y="-6" width="12" height="12" transform="rotate(45)" fill="{{ ph }}" stroke="#0b0806" stroke-width="2"></rect></g>
</g>
<g aria-hidden="true" opacity="{{ hintOp }}" transform="translate(0 312)">
<rect x="-58" y="-16" width="116" height="32" rx="4" fill="#0b0806" fill-opacity="0.75" stroke="{{ ph }}" stroke-opacity="0.9"></rect>
<text x="0" y="5" text-anchor="middle" fill="{{ ph }}" font-family="Space Grotesk, system-ui, sans-serif" font-size="14" font-weight="500">Shield</text>
</g>
</svg>`,
};

// ------------------------------------------------------------------ Draft C
const C_ = {
  file: 'DraftC.dc.html',
  title: 'Draft C — Glass and arcs',
  props: { $preview: { width: 1280, height: 856 } },
  extras: `
const SEED = 42, GAIN = 1.75;
const C = [[0, -115], [-99.6, 57.5], [99.6, 57.5]]; // drives top, shields bottom-left, weapons bottom-right
${SHARED_EXTRA}
const COL = ['#6aa8ff', '#5fdcc8', '#ff9f4a'];
const ANG = [-90, 150, 30];
function extras(b, s, props) {
  const R = 150, SPAN = 96;
  const bar = (i, f) => arc(R, ANG[i] - SPAN / 2, ANG[i] - SPAN / 2 + SPAN * Math.max(0, Math.min(1, f)));
  const dim = (i) => (b.tipMode && b.act !== i ? 0.16 : 1);
  let mOn = [], mOff = [];
  for (let k = 0; k < 6; k++) { const a = deg(ANG[2] + SPAN / 2 - 4 - k * 7.5); (k < s.missiles ? mOn : mOff).push([166 * Math.cos(a), 166 * Math.sin(a)]); }
  const hull = ringSegs(34, 10, Math.ceil(s.hull * 10 - 0.001), 9, -90);
  return {
    colD: COL[0], colS: COL[1], colW: COL[2],
    bandOpD: b.od[0] ? 0.55 : 0.14, bandOpS: b.od[1] ? 0.55 : 0.14, bandOpW: b.od[2] ? 0.55 : 0.14,
    tipOp: s.special ? 0.4 : 0.05,
    boostTrack: bar(0, 1), boostFill: bar(0, s.boost),
    shieldTrack: bar(1, 1), shieldFill: bar(1, s.shield),
    chargeTrack: bar(2, 1), chargeFill: bar(2, s.charge),
    opD: dim(0), opS: dim(1), opW: dim(2),
    wD: b.od[0] ? 9 : 5, wS: b.od[1] ? 9 : 5, wW: b.od[2] ? 9 : 5,
    misOn: dots(mOn), misOff: dots(mOff),
    hullOn: hull.on, hullOff: hull.off, hullCol: s.hull < 0.35 ? '#ff6b5e' : '#eef3ff',
    gD: glyphAt(C, 0, 62), gS: glyphAt(C, 1, 62), gW: glyphAt(C, 2, 62),
    odOpD: b.od[0] ? 1 : 0, odOpS: b.od[1] ? 1 : 0, odOpW: b.od[2] ? 1 : 0,
    shieldPulse: b.hintOp ? 'pulse' : '',
    ptCol: b.od[b.act] ? COL[b.act] : '#ffffff',
  };
}`,
  svg: `
<defs>
<filter id="c-blur-band" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="28"></feGaussianBlur></filter>
<filter id="c-blur-neb" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="55"></feGaussianBlur></filter>
</defs>
<rect x="-640" y="-360" width="1280" height="720" fill="#070912"></rect>
<g aria-hidden="true">
<ellipse cx="-380" cy="160" rx="260" ry="140" fill="#2f7dd6" opacity="0.14" filter="url(#c-blur-neb)"></ellipse>
<ellipse cx="420" cy="-170" rx="220" ry="120" fill="#c23e7a" opacity="0.14" filter="url(#c-blur-neb)"></ellipse>
<ellipse cx="460" cy="-120" rx="90" ry="60" fill="#ff9f4a" opacity="0.08" filter="url(#c-blur-neb)"></ellipse>
<g transform="rotate(-20)"><ellipse cx="0" cy="-30" rx="840" ry="84" fill="#dfe6ff" opacity="0.08" filter="url(#c-blur-band)"></ellipse><ellipse cx="-60" cy="-22" rx="640" ry="12" fill="#070912" opacity="0.55" filter="url(#c-blur-neb)"></ellipse></g>
<path d="{{ skySmall }}" stroke="#ffffff" stroke-opacity="0.5" stroke-width="1.3" stroke-linecap="round" fill="none"></path>
<path d="{{ skyBig }}" stroke="#ffffff" stroke-opacity="0.85" stroke-width="2.4" stroke-linecap="round" fill="none"></path>
<g opacity="{{ flakOp }}"><path d="{{ flak }}" fill="#ff9a3d" fill-opacity="0.12" stroke="#ffb066" stroke-opacity="0.6" stroke-width="1.5"></path><path d="{{ flakCore }}" stroke="#ffe2b8" stroke-width="5" stroke-linecap="round"></path></g>
</g>
<g aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">
<polygon points="{{ tip0 }}" fill="{{ colD }}" fill-opacity="{{ tipOp }}" stroke="none"></polygon>
<polygon points="{{ tip1 }}" fill="{{ colS }}" fill-opacity="{{ tipOp }}" stroke="none"></polygon>
<polygon points="{{ tip2 }}" fill="{{ colW }}" fill-opacity="{{ tipOp }}" stroke="none"></polygon>
<polygon points="{{ hexPts }}" fill="#dfe6ff" fill-opacity="0.06" stroke="#eef3ff" stroke-opacity="0.35" stroke-width="1"></polygon>
<polygon points="{{ band0 }}" fill="{{ colD }}" fill-opacity="{{ bandOpD }}" stroke="none"></polygon>
<polygon points="{{ band1 }}" fill="{{ colS }}" fill-opacity="{{ bandOpS }}" stroke="none"></polygon>
<polygon points="{{ band2 }}" fill="{{ colW }}" fill-opacity="{{ bandOpW }}" stroke="none"></polygon>
<g opacity="{{ opD }}"><path d="{{ boostTrack }}" stroke="{{ colD }}" stroke-opacity="0.18" stroke-width="{{ wD }}"></path><path d="{{ boostFill }}" stroke="{{ colD }}" stroke-width="{{ wD }}"></path></g>
<g opacity="{{ opS }}"><path d="{{ shieldTrack }}" stroke="{{ colS }}" stroke-opacity="0.18" stroke-width="{{ wS }}"></path><path d="{{ shieldFill }}" stroke="{{ colS }}" stroke-width="{{ wS }}"></path></g>
<g opacity="{{ opW }}"><path d="{{ chargeTrack }}" stroke="{{ colW }}" stroke-opacity="0.18" stroke-width="{{ wW }}"></path><path d="{{ chargeFill }}" stroke="{{ colW }}" stroke-width="{{ wW }}"></path>
<path d="{{ misOff }}" stroke="{{ colW }}" stroke-opacity="0.22" stroke-width="6"></path><path d="{{ misOn }}" stroke="{{ colW }}" stroke-width="6"></path></g>
<g transform="{{ gD }}"><path d="M-7 2L0 -5L7 2M-7 8L0 1L7 8" stroke="{{ colD }}" stroke-width="1.8" transform="translate(0 -2)"></path></g>
<g transform="{{ gS }}"><g class="{{ shieldPulse }}"><path d="M0 -9L8 -5.5L7 2.5Q4.5 7.5 0 10Q-4.5 7.5 -7 2.5L-8 -5.5Z" stroke="{{ colS }}" stroke-width="1.8"></path></g></g>
<g transform="{{ gW }}"><path d="M0 -10V-4M0 4V10M-10 0H-4M4 0H10" stroke="{{ colW }}" stroke-width="1.8"></path></g>
<circle r="24" fill="#070912" fill-opacity="0.55" stroke="#eef3ff" stroke-opacity="0.8" stroke-width="1.25"></circle>
<circle r="2" fill="#eef3ff" stroke="none"></circle>
<path d="{{ hullOff }}" stroke="#eef3ff" stroke-opacity="0.14" stroke-width="3.5" stroke-linecap="butt"></path>
<path d="{{ hullOn }}" stroke="{{ hullCol }}" stroke-opacity="0.9" stroke-width="3.5" stroke-linecap="butt"></path>
<g opacity="{{ odOpW }}"><circle r="13" stroke="{{ colW }}" stroke-width="2"></circle></g>
<g opacity="{{ odOpD }}"><path d="M-10 -50L0 -58L10 -50M-10 -43L0 -51L10 -43" stroke="{{ colD }}" stroke-width="2"></path></g>
<g opacity="{{ odOpS }}"><circle r="44" fill="{{ colS }}" fill-opacity="0.12" stroke="{{ colS }}" stroke-width="1.5"></circle></g>
<g class="pp" style="transform: {{ pointT }}; opacity: {{ pointOp }}"><circle r="8" fill="{{ ptCol }}" fill-opacity="0.25" stroke="{{ ptCol }}" stroke-width="2"></circle><circle r="3" fill="{{ ptCol }}" stroke="none"></circle></g>
</g>
<g aria-hidden="true" opacity="{{ hintOp }}" transform="translate(-232 168)">
<rect x="-56" y="-17" width="112" height="34" rx="17" fill="#5fdcc8" stroke="none"></rect>
<text x="0" y="5" text-anchor="middle" fill="#061412" font-family="Space Grotesk, system-ui, sans-serif" font-size="14" font-weight="600">Shield</text>
</g>
</svg>`,
};

for (const d of [A, B, C_]) {
  const html = head(d.title) + `
<div style="width: 1280px; height: 856px; display: flex; flex-direction: column; background: #111215">
${svgOpen(d.title + ': power triangle reticle over a star field')}${d.svg}
${strip}
</div>` + tail(d.props, d.extras);
  writeFileSync(OUT + '/' + d.file, html);
  console.log(d.file, html.length);
}
