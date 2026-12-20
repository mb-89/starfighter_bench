import { readFileSync } from 'node:fs';
const html = readFileSync('canvas/DraftD.dc.html', 'utf8');
const js = html.split('data-dc-script')[1].split('>').slice(1).join('>').split('</script>')[0];
const DCLogic = class { constructor(p) { this.props = p; } setState(u) { this.state = Object.assign({}, this.state, u); } };
const Component = new Function('DCLogic', 'setInterval', 'setTimeout', 'clearTimeout', 'clearInterval', js + '\nreturn Component;')(DCLogic, () => 0, () => 0, () => 0, () => 0);
const c = new Component({});
let v = c.renderVals();
const holes = [...new Set([...html.matchAll(/\{\{\s*([\w.]+)\s*\}\}/g)].map((m) => m[1]))];
console.log('missing:', holes.filter((h) => v[h] === undefined).join(',') || 'none');
const st = (l) => console.log(l.padEnd(34), 'p', c.S.p.map((x) => x.toFixed(2)).join('/'), 'rel B/S/H', [c.S.rB, c.S.rS, c.S.rH].map((x) => x.toFixed(2)).join('/'), 'score', c.S.score);
// keeping relative charge across a flick
v.fullS(); v = c.renderVals(); st('full shields'); v.fullW(); v = c.renderVals(); st('flick to full weapons');
// shield empty: wait vs flick away and back
const ticks = (n) => { for (let k = 0; k < n; k++) c.step(); };
c.setState({ p: [1/3, 1/3, 1/3], rS: 0, rB: 1, rH: 0 }); ticks(40); const wait = c.S.rS * c.S.p[1];
c.setState({ p: [0.1, 0.1, 0.8], rS: 0 }); ticks(40); c.setState({ p: [1/3, 1/3, 1/3] }); const flick = c.S.rS * c.S.p[1];
console.log('2 s shield refill (absolute units): waiting at centre', wait.toFixed(3), '| parked at 10 % then back', flick.toFixed(3));
// drone launched at full weapons, returns while at full shields
c.setState({ p: [0.1, 0.1, 0.8], rH: 0.9, rS: 0.2, drones: [] }); v = c.renderVals(); v.destroy(); c.setState({ p: [0.1, 0.8, 0.1] });
ticks(60); st('drone back (launched at weapons)');
v = c.renderVals(); console.log('drones left', c.S.drones.length, 'dronesW path', v.dronesW.slice(0, 20) || '(none)');
