import { readFileSync } from 'node:fs';
for (const f of ['Main', 'DraftB', 'DraftC']) {
  const html = readFileSync(`canvas/${f}.dc.html`, 'utf8');
  const js = html.split('data-dc-script')[1].split('>').slice(1).join('>').split('</script>')[0];
  const DCLogic = class { constructor(p) { this.props = p; } setState(u) { this.state = Object.assign({}, this.state, typeof u === 'function' ? u(this.state) : u); } };
  const Component = new Function('DCLogic', 'setInterval', 'setTimeout', 'clearTimeout', 'clearInterval', js + '\nreturn Component;')(DCLogic, () => 0, () => 0, () => 0, () => 0);
  const c = new Component({});
  let v = c.renderVals();
  const holes = [...html.matchAll(/\{\{\s*([\w.]+)\s*\}\}/g)].map((m) => m[1]);
  const missing = [...new Set(holes)].filter((h) => h.split('.').reduce((o, k) => (o == null ? undefined : o[k]), v) === undefined);
  v.fullW(); v = c.renderVals(); const w = c.S.p.map((x) => x.toFixed(2)).join('/');
  v.fullW(); const back = c.S.p.map((x) => x.toFixed(2)).join('/');
  v.toggleFlak(); v.hit(); c.step(); v = c.renderVals();
  console.log(f, 'missing holes:', missing.join(',') || 'none', '| full weapons', w, '| back', back, '| hint', v.hintOp, 'shield', c.S.shield.toFixed(2), '| hull', v.hullDash || v.hullOn.slice(0, 30));
}
