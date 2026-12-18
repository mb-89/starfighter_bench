// motion.ts — the little motion vocabulary the stage is animated with: springs
// that are exact at any frame rate (so the camera behaves the same at 30 Hz, at
// 240 Hz and in slow motion), and noise that is smooth (so a shake rumbles
// instead of crackling).

/** A value with a velocity: the thing a spring moves. */
export interface Sprung { x: number; v: number; }

export function sprung(x = 0): Sprung {
  return { x, v: 0 };
}

/**
 * Critically damped spring: `s` chases `target` as fast as it can without ever
 * overshooting. Behind a steadily moving target it trails by 2 / omega seconds.
 * Closed-form, so any dt is exact — and dt = 0 changes nothing.
 */
export function chase(s: Sprung, target: number, omega: number, dt: number): void {
  const d = s.x - target;
  const decay = Math.exp(-omega * dt);
  const drift = (s.v + omega * d) * dt;
  s.x = target + (d + drift) * decay;
  s.v = (s.v - omega * drift) * decay;
}

/**
 * How far a chase() spring has got, 0 → 1, `t` seconds after its target stepped
 * from 0 to 1: for picking a move up where it would have been by now, instead of
 * at its beginning.
 */
export function arrived(t: number, omega: number): number {
  const x = Math.max(0, omega * t);
  return 1 - (1 + x) * Math.exp(-x);
}

/**
 * Under-damped spring toward zero: what a recoil does after the kick — out, back
 * through home, a small bounce, rest. `zeta` < 1 is the damping (0.5 ≈ one
 * visible rebound). Closed-form like chase().
 */
export function rebound(s: Sprung, omega: number, zeta: number, dt: number): void {
  const wd = omega * Math.sqrt(1 - zeta * zeta);
  const decay = Math.exp(-zeta * omega * dt);
  const cos = Math.cos(wd * dt), sin = Math.sin(wd * dt);
  const a = s.x;
  const b = (s.v + zeta * omega * s.x) / wd;
  s.x = decay * (a * cos + b * sin);
  s.v = decay * ((b * wd - zeta * omega * a) * cos - (a * wd + zeta * omega * b) * sin);
}

/**
 * The velocity that makes a rebound() spring at rest peak at exactly `amount`:
 * callers say how far the hit should throw the camera, not how fast.
 */
export function impulse(amount: number, omega: number, zeta: number): number {
  const root = Math.sqrt(1 - zeta * zeta);
  return (amount * omega) / Math.exp((-zeta / root) * Math.atan2(root, zeta));
}

function lattice(i: number, channel: number): number {
  let h = Math.imul(i ^ Math.imul(channel + 1, 0x9e3779b1), 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 2147483648 - 1;
}

/**
 * Smooth noise, −1..1, continuous in value and slope. `channel` picks an
 * independent track (one per shaking axis). Two octaves: a rumble with grit.
 */
export function smoothNoise(t: number, channel: number): number {
  let sum = 0;
  let scale = 0.7;
  for (let octave = 0; octave < 2; octave++) {
    const i = Math.floor(t);
    const f = t - i;
    const u = f * f * f * (f * (f * 6 - 15) + 10);
    const a = lattice(i, channel + octave * 31);
    sum += (a + (lattice(i + 1, channel + octave * 31) - a) * u) * scale;
    t = t * 2.17 + 11.3;
    scale = 0.3;
  }
  return sum;
}

/** 0 → 1 over 0..1 with zero slope and zero curvature at both ends: a move that starts and lands gently. */
export function ease(t: number): number {
  const k = t <= 0 ? 0 : t >= 1 ? 1 : t;
  return k * k * k * (k * (k * 6 - 15) + 10);
}
