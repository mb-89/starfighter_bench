import { readFileSync, writeFileSync } from 'node:fs';
const here = new URL('.', import.meta.url).pathname;
const logic = readFileSync(here + 'd.js', 'utf8');
const title = 'Draft D — Ternary bars, C centre';

const bar = (k, extra = '') => `<g opacity="{{ op${k} }}">
<path d="{{ track${k} }}" stroke="{{ col${k} }}" stroke-opacity="0.12" stroke-width="6"></path>
<path d="{{ room${k} }}" stroke="{{ col${k} }}" stroke-opacity="0.28" stroke-width="6"></path>
<path d="{{ fill${k} }}" stroke="{{ ${k === 'W' ? 'heatCol' : 'col' + k} }}" stroke-opacity="{{ fillOp${k} }}" stroke-width="6"></path>
<path d="{{ max${k} }}" stroke="{{ col${k} }}" stroke-width="2"></path>
${extra}</g>`;

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600&display=swap">
<style>
body{margin:0}
a{color:#9db4ff}a:hover{color:#c8d5ff}
.k{height:44px;padding:0 14px;border-radius:8px;border:1px solid #3a3e47;background:#1b1d22;color:#e8eaee;font:inherit;cursor:pointer;white-space:nowrap}
.k:hover{border-color:#6b7080}
.k:focus-visible{outline:2px solid #9db4ff;outline-offset:2px}
.k[aria-pressed="true"]{background:#e8eaee;color:#111215;border-color:#e8eaee}
.pp{transition:transform .12s ease-out,opacity .25s ease}
.rd{transition:opacity .25s ease}
.pulse{animation:pulse .45s ease-in-out infinite alternate}
@keyframes pulse{from{opacity:.3}to{opacity:1}}
@media (prefers-reduced-motion: reduce){.pp,.rd{transition:none}.pulse{animation:none}}
</style>
</helmet>
<div style="width: 1280px; height: 856px; display: flex; flex-direction: column; background: #111215">
<svg viewBox="-640 -360 1280 720" width="1280" height="720" style="display: block; touch-action: none; cursor: crosshair; user-select: none" role="img" aria-label="${title}: power triangle reticle over a star field" onPointerDown="{{ onDown }}" onPointerMove="{{ onMove }}" onPointerUp="{{ onUp }}" onPointerCancel="{{ onUp }}">
<defs>
<filter id="d-blur-band" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="28"></feGaussianBlur></filter>
<filter id="d-blur-neb" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="55"></feGaussianBlur></filter>
</defs>
<rect x="-640" y="-360" width="1280" height="720" fill="#070912"></rect>
<g aria-hidden="true">
<ellipse cx="-380" cy="160" rx="260" ry="140" fill="#2f7dd6" opacity="0.14" filter="url(#d-blur-neb)"></ellipse>
<ellipse cx="420" cy="-170" rx="220" ry="120" fill="#c23e7a" opacity="0.14" filter="url(#d-blur-neb)"></ellipse>
<g transform="rotate(-20)"><ellipse cx="0" cy="-30" rx="840" ry="84" fill="#dfe6ff" opacity="0.08" filter="url(#d-blur-band)"></ellipse><ellipse cx="-60" cy="-22" rx="640" ry="12" fill="#070912" opacity="0.55" filter="url(#d-blur-neb)"></ellipse></g>
<path d="{{ skySmall }}" stroke="#ffffff" stroke-opacity="0.5" stroke-width="1.3" stroke-linecap="round" fill="none"></path>
<path d="{{ skyBig }}" stroke="#ffffff" stroke-opacity="0.85" stroke-width="2.4" stroke-linecap="round" fill="none"></path>
<g opacity="{{ flakOp }}"><path d="{{ flak }}" fill="#ff9a3d" fill-opacity="0.12" stroke="#ffb066" stroke-opacity="0.6" stroke-width="1.5"></path><path d="{{ flakCore }}" stroke="#ffe2b8" stroke-width="5" stroke-linecap="round"></path></g>
<path d="{{ wrecks }}" fill="#ffd9a8" fill-opacity="0.15" stroke="#ffd9a8" stroke-opacity="0.6" stroke-width="1.5"></path>
<path d="{{ shipPath }}" fill="#eef3ff" fill-opacity="0.18" stroke="#eef3ff" stroke-opacity="0.5" stroke-width="1"></path>
<g stroke-width="7" stroke-linecap="round" fill="none"><path d="{{ dronesN }}" stroke="#eef3ff"></path><path d="{{ dronesD }}" stroke="#3fdc8a"></path><path d="{{ dronesS }}" stroke="#4f8dff"></path><path d="{{ dronesW }}" stroke="#ff9a3c"></path></g>
<text x="600" y="-318" text-anchor="end" fill="#eef3ff" fill-opacity="0.85" font-family="Space Grotesk, system-ui, sans-serif" font-size="22" font-weight="500" style="font-variant-numeric: tabular-nums">{{ score }}</text>
</g>
<g aria-hidden="true" fill="none" stroke-linecap="butt" stroke-linejoin="round">
<polygon points="{{ tipD }}" fill="{{ colD }}" fill-opacity="{{ tipOpD }}" stroke="{{ colD }}" stroke-opacity="{{ tipLineD }}" stroke-dasharray="4 4"></polygon>
<polygon points="{{ tipS }}" fill="{{ colS }}" fill-opacity="{{ tipOpS }}" stroke="{{ colS }}" stroke-opacity="{{ tipLineS }}" stroke-dasharray="4 4"></polygon>
<polygon points="{{ tipW }}" fill="{{ colW }}" fill-opacity="{{ tipOpW }}" stroke="{{ colW }}" stroke-opacity="{{ tipLineW }}" stroke-dasharray="4 4"></polygon>
<polygon points="{{ areaPts }}" stroke="#eef3ff" stroke-opacity="0.45" stroke-width="1"></polygon>
<path d="{{ odD }}" stroke="{{ colD }}" stroke-opacity="0.55" stroke-width="1" stroke-dasharray="2 3"></path>
<path d="{{ odS }}" stroke="{{ colS }}" stroke-opacity="0.55" stroke-width="1" stroke-dasharray="2 3"></path>
<path d="{{ odW }}" stroke="{{ colW }}" stroke-opacity="0.55" stroke-width="1" stroke-dasharray="2 3"></path>
${bar('D')}
${bar('S')}
${bar('W', `<path d="{{ misOff }}" stroke="{{ colW }}" stroke-opacity="0.22" stroke-width="6" stroke-linecap="round"></path>
<path d="{{ misOn }}" stroke="{{ colW }}" stroke-width="6" stroke-linecap="round"></path>
`)}
<path d="{{ beamPath }}" stroke="{{ beamCol }}" stroke-opacity="{{ beamOp }}" stroke-width="{{ beamW }}" stroke-linecap="round"></path>
<path d="{{ railSeg }}" stroke="#ffffff" stroke-opacity="{{ railOp }}" stroke-width="10"></path>
<g transform="{{ gD }}"><circle r="15" fill="{{ colD }}" fill-opacity="{{ gBgD }}" stroke="none"></circle><path d="M-7 2L0 -5L7 2M-7 8L0 1L7 8" stroke="{{ colD }}" stroke-width="1.8" stroke-linecap="round" transform="translate(0 -2)"></path></g>
<g transform="{{ gS }}"><g class="{{ shieldPulse }}"><circle r="15" fill="{{ colS }}" fill-opacity="{{ gBgS }}" stroke="none"></circle><path d="M0 -9L8 -5.5L7 2.5Q4.5 7.5 0 10Q-4.5 7.5 -7 2.5L-8 -5.5Z" stroke="{{ colS }}" stroke-width="1.8"></path></g></g>
<g transform="{{ gW }}"><circle r="15" fill="{{ colW }}" fill-opacity="{{ gBgW }}" stroke="none"></circle><path d="M0 -10V-4M0 4V10M-10 0H-4M4 0H10" stroke="{{ colW }}" stroke-width="1.8" stroke-linecap="round"></path></g>
<circle r="34" stroke="#eef3ff" stroke-opacity="0.8" stroke-width="1.25"></circle>
<circle r="2.5" fill="#eef3ff" stroke="none"></circle>
<path d="{{ hullOff }}" stroke="#eef3ff" stroke-opacity="0.14" stroke-width="4.5"></path>
<path d="{{ hullOn }}" stroke="{{ hullCol }}" stroke-opacity="0.9" stroke-width="4.5"></path>
<g class="rd" opacity="{{ pointOp }}" stroke-dasharray="3 4" stroke-width="1.25">
<path d="{{ readD }}" stroke="{{ colD }}"></path>
<path d="{{ readS }}" stroke="{{ colS }}"></path>
<path d="{{ readW }}" stroke="{{ colW }}"></path>
</g>
<g class="pp" style="transform: {{ pointT }}; opacity: {{ pointOp }}"><circle r="8" fill="{{ ptCol }}" fill-opacity="0.25" stroke="{{ ptCol }}" stroke-width="2"></circle><circle r="3" fill="{{ ptCol }}" stroke="none"></circle></g>
</g>
<g aria-hidden="true" opacity="{{ hintOp }}" transform="{{ hintT }}">
<rect x="-70" y="-17" width="140" height="34" rx="17" fill="#4f8dff" stroke="none"></rect>
<text x="0" y="5" text-anchor="middle" fill="#05102a" font-family="Space Grotesk, system-ui, sans-serif" font-size="14" font-weight="600">Power + Shield</text>
</g>
</svg>
<div style="height: 136px; box-sizing: border-box; padding: 16px 24px; display: flex; flex-direction: column; gap: 10px; background: #111215; color: #e8eaee; font: 14px/1.3 'Space Grotesk', system-ui, sans-serif">
<div style="display: flex; gap: 8px; align-items: center">
<span style="width: 64px; color: #a3a8b4">Power</span>
<button class="k" onClick="{{ tapPower }}">Tap power</button>
<button class="k" onClick="{{ fullW }}">Power + Fire</button>
<button class="k" onClick="{{ fullD }}">Power + Boost</button>
<button class="k" onClick="{{ fullS }}">Power + Shield</button>
<span style="width: 24px"></span>
<span style="width: 40px; color: #a3a8b4">Use</span>
<button class="k" onClick="{{ fire }}">Fire</button>
<button class="k" onClick="{{ destroy }}">Destroy</button>
<button class="k" onClick="{{ boostB }}">Boost</button>
<button class="k" onPointerDown="{{ shieldDown }}" onPointerUp="{{ shieldUp }}" onPointerLeave="{{ shieldUp }}" onKeyDown="{{ shieldKeyDown }}" onKeyUp="{{ shieldKeyUp }}">Shield: tap / hold</button>
<button class="k" onClick="{{ missile }}">Missile</button>
</div>
<div style="display: flex; gap: 8px; align-items: center">
<span style="width: 64px; color: #a3a8b4">World</span>
<button class="k" aria-pressed="{{ flakPressed }}" onClick="{{ toggleFlak }}">Flak field</button>
<button class="k" aria-pressed="{{ specialPressed }}" onClick="{{ cycleSpecial }}">{{ specialLabel }}</button>
<button class="k" onClick="{{ repair }}">Refill</button>
<button class="k" onClick="{{ hit }}">Take a hit</button>
<span style="width: 24px"></span>
<span style="color: #a3a8b4">Drag = hold power and steer. Shield: tap flips polarity, hold charges the railgun.</span>
</div>
</div>
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":1280,"height":856}}'>
${logic}
</script>
</body>
</html>
`;
writeFileSync(process.argv[2] + '/DraftD.dc.html', html);
console.log('DraftD.dc.html', html.length);
