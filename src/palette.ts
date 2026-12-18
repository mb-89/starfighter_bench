// palette.ts — the colour script, in one place, shared by the renderer and the HUD.
//
// The picture is three temperatures that never mix:
//   YOU     white-steel hull, signal-orange markings, cyan plasma, amber/gold ordnance
//   THEM    graphite hulls, magenta + violet light
//   SPACE   blue-black void, teal → violet nebula, one hard warm sun, a ringed giant
// so at any speed you can read whose shot is whose from colour alone.
//
// Numbers are sRGB hex. The renderer works in linear HDR: a colour with a `glow`
// multiplier of 1 is just that colour; 3 and up is bright enough to bloom.

export const PAL = {
  // ── space ──
  void: 0x04060b,
  nebulaTeal: 0x0c3d4c,
  nebulaViolet: 0x2b1747,
  nebulaEmber: 0xff7a3c,
  star: 0xcfe4ff,
  sun: 0xfff1d6,
  planetDay: 0xd9a36a,
  planetBand: 0x8a5a44,
  planetNight: 0x140c1c,
  ring: 0xbfa98a,
  dust: 0x9fc4d8,
  haze: 0x0a1622, // distance fog

  // ── player ──
  hull: 0xdfe6ee,
  hullShade: 0x8794a3,
  panel: 0x2c3540,
  accent: 0xff6a1f, // signal orange
  canopy: 0x0b1a26,
  engine: 0x58f0ff, // plasma
  engineHot: 0xd8fbff, // boost
  retro: 0xff8a3a, // brake thrusters
  tracer: 0xffe6a0, // gatling, cold barrels
  tracerHot: 0xff6a2a, // gatling, barrels near overheat
  shell: 0xffb347, // artillery
  slug: 0x4a3a2a, // the shell's own dark metal, under the glow
  brass: 0xd9a441, // the casing
  rocketFlame: 0xffa04a,
  rocketSmoke: 0xa7b0bb,
  gunSmoke: 0xa8998a, // propellant smoke off the artillery, still warm from the flash
  steam: 0xe6edf2, // vapour off hot metal: an overheated gatling, a breech, a rocket rail
  shield: 0x7fe8ff,
  hurt: 0xff3a2c, // the red that burns at the frame edge when you are hit

  // ── enemy ──
  enemyHull: 0x262932,
  enemyPlate: 0x3b3f4d,
  enemyGlow: 0xff2e7e, // magenta
  enemyGlow2: 0x9b5cff, // violet
  bolt: 0xff2e7e,
  orb: 0xb06bff,
  deflected: 0x7fe8ff, // a bolt you batted back is yours now
  beam: 0xff3b6b,
  core: 0xff4fa0,
  ventGas: 0xffb7cf, // what the lance leaves in the frigate's aperture: its own colour, cooling
  mineHeart: 0xf2e6ff, // the white-violet middle of a mine going off

  // ── fire ──
  fireCore: 0xfff4d0,
  fire: 0xffb347,
  fireDeep: 0xff5a1f,
  ember: 0xd42a0a,
  smoke: 0x2a2630,

  // ── rocks ──
  rock: 0x6c6f7a,
  rockDark: 0x3a3c45,
  rockHot: 0xff7a3c, // fracture glow
} as const;

/** The HUD's inks (CSS). Phosphor cyan is the voice; red is reserved for danger and a hard lock. */
export const HUD = {
  ink: "#e9fbff",
  primary: "#8ff3ff",
  dim: "#4f8794",
  good: "#7dffb8",
  warn: "#ffc145",
  danger: "#ff4a4a",
  lock: "#ff3030",
  enemy: "#ff2e7e",
  plate: "rgba(6, 12, 20, 0.58)",
  line: "rgba(143, 243, 255, 0.28)",
} as const;

/** "#rrggbb" for a palette number (CSS). */
export function css(hex: number): string {
  return "#" + hex.toString(16).padStart(6, "0");
}
