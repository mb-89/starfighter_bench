// Example systems. Each spec is the whole input: everything else is generated.
// `view` only places the camera and the light for this picture.

const HALCYON = {
  type: "terran", seed: 11, sea: 0.62, plates: 10, mountains: 0.9, temp: 0.55, wet: 0.55,
  clouds: { cover: 0.4, storms: 1 }, cities: 0.7, tilt: 18,
  moons: [{ type: "barren", seed: 3, size: 0.27, dist: 3.3, phase: 250, incl: 4 }],
};

export const EXAMPLES = [
  {
    name: "Halcyon",
    note: "Terran. Plates make the continents and the ranges along their borders; hills everywhere on land; three wind belts carry the clouds; a hurricane; cities light up at dusk.",
    ...HALCYON,
    view: { dist: 4.4, yaw: -40, pitch: 14, sun: [-95, 12], target: [0.2, 0, 0] },
  },
  {
    name: "Halcyon, low orbit",
    note: "The same spec, from where the game flies: the relief casts shadows at a low sun, clouds cast theirs, the air is a thin bright line on the horizon.",
    ...HALCYON,
    view: { dist: 1.09, yaw: 210, pitch: 10, aim: [0, 62], fov: 60, sun: [85, 30], stars: 0.35 },
  },
  {
    name: "Tamber",
    note: "Gas giant. Jets carry each band round at its own speed; eddies curl where they shear; small vortices spin everywhere; a red storm turns, its wake churns; white ovals; a moon's shadow crosses the bands.",
    type: "gas", seed: 5, bands: 15, turbulence: 0.8, day: 10, tilt: 3,
    storms: [{ lat: -22, lon: 40, size: 8, color: "#c8643c" }], ovals: 6,
    moons: [
      { type: "volcanic", seed: 1, size: 0.06, dist: 1.9, phase: 200, incl: 1 },
      { type: "ice", seed: 4, size: 0.055, dist: 3.4, phase: 330 },
    ],
    view: { dist: 3.4, yaw: 0, pitch: 4, sun: [-50, 4], target: [0.15, 0, 0] },
  },
  {
    name: "Seren",
    note: "Ringed giant. Pale bands, a hexagon round the pole. The ring's gaps are where its moons put them: an embedded moonlet clears a lane, the outer moon's 2:1 resonance cuts the wide gap.",
    type: "gas", seed: 2, bands: 22, contrast: 0.45, turbulence: 0.5, pole: 6, ovals: 0, tilt: 27,
    palette: { zone: "#eadcb8", belt: "#c39f6c", pole: "#8a8f9a", storm: "#d9c49a" },
    rings: { inner: 1.25, outer: 2.35, opacity: 0.95, color: "#ddc9a3" },
    moons: [
      { type: "ice", seed: 9, size: 0.07, dist: 3.15, phase: 140 },
      { type: "barren", seed: 12, size: 0.012, dist: 2.12, phase: 20 },
    ],
    view: { dist: 5.4, yaw: -18, pitch: 20, sun: [-55, 22] },
  },
  {
    name: "Vael",
    note: "Ice giant, tipped on its side. Few, soft bands; a dark storm; a thin dark ring.",
    type: "icegiant", seed: 8, tilt: 62, storms: [{ lat: -24, lon: 10, size: 7, color: "#1c3566" }],
    rings: { inner: 1.7, outer: 1.95, opacity: 0.5, color: "#6d6e72", spokes: 0 },
    view: { dist: 4.3, yaw: 40, pitch: 8, sun: [-60, 12] },
  },
  {
    name: "Khem",
    note: "Desert. No sea; a rift valley along a plate border, ranges, dark lava plains, sand seas of dunes, a dust storm, a butterscotch sky (the haze's colour, not a tint).",
    type: "desert", seed: 21, plates: 8, rifts: 0.8, dunes: 0.9, maria: 0.35, craters: 0.03, tilt: 25,
    clouds: { cover: 0.2 },
    moons: [{ type: "barren", seed: 6, size: 0.05, dist: 2.2, phase: 60 }, { type: "barren", seed: 7, size: 0.035, dist: 3.6, phase: 300 }],
    view: { dist: 3.3, yaw: -30, pitch: 10, sun: [-85, 8] },
  },
  {
    name: "Rime",
    note: "Ice moon of a giant, seen close: a shell cracked into lineae at three scales, few craters (the surface is young). The camera follows the moon; its giant hangs behind.",
    type: "gas", seed: 3, bands: 12, turbulence: 0.6, ovals: 3, tilt: 4,
    storms: [{ lat: 18, lon: 200, size: 5, color: "#b8703f" }],
    moons: [{ type: "ice", seed: 4, size: 0.2, dist: 3.6, phase: 0, cracks: 0.9, craters: 0.1 }],
    view: { follow: 1, dist: 0.8, yaw: 30, pitch: 4, fov: 55, aim: [12, 0], sun: [-75, 6] },
  },
  {
    name: "Cinder",
    note: "Lava world. Crust drifts on lava seas, seams and shores glow at their own temperature (a black body), volcanoes with deposit rings. Seen half in night.",
    type: "lava", seed: 13, sea: 0.35, volcanism: 0.5,
    view: { dist: 3.0, yaw: 0, pitch: 8, sun: [-100, 10] },
  },
  {
    name: "Ossa",
    note: "Barren world. Maria, craters at five scales, young craters with rays. Its moon was split open: a glowing core, and the debris spreads along the orbit by Kepler's law.",
    type: "barren", seed: 6, craters: 0.85, maria: 0.55, day: 60,
    moons: [{ type: "barren", seed: 3, size: 0.28, dist: 3.0, phase: 300, incl: 2, bite: { radius: 0.62, dir: [-0.6, 0.3, -1], debris: 1400 } }],
    view: { dist: 6.6, yaw: 40, pitch: 16, sun: [-80, 14] },
  },
  {
    name: "Thule",
    note: "Eyeball world: tidally locked, so the heat comes from the star, not the latitude. Open sea where the star stands overhead, ice everywhere else.",
    type: "ocean", seed: 31, sea: 0.8, temp: 0.4, locked: true, day: 0, clouds: { cover: 0.32, storms: 0 },
    view: { dist: 3.0, yaw: 0, pitch: 6, sun: [-70, 8] },
  },
  {
    name: "Aster",
    note: "A yellow star with its planets. Granulation boils (cells live minutes), spots are born and die in two belts and ride the faster equator, prominences arch over the limb, the corona streams out. The planets are lit by it as a point.",
    type: "star", seed: 4, temp: 5300, spots: 0.6, activity: 0.7,
    moons: [{ type: "desert", seed: 2, size: 0.09, dist: 2.6, phase: 40, day: 20 }, { type: "barren", seed: 8, size: 0.06, dist: 4.4, phase: 160, day: 30 }],
    belt: { inner: 5.4, outer: 6.6, count: 2200, size: 0.008, thick: 0.03, seed: 2 },
    view: { dist: 5.2, yaw: 20, pitch: 14, fov: 40, sun: [0, 0] },
  },
  {
    name: "Kesh",
    note: "A red dwarf: cool, spotted, flaring often. An eyeball world in its close, locked orbit.",
    type: "star", seed: 9, temp: 3100, spots: 0.9, activity: 1, granulation: 1.4,
    moons: [{ type: "ocean", seed: 31, size: 0.22, dist: 2.3, phase: 300, sea: 0.85, temp: 0.4, locked: true, clouds: { cover: 0.3 }, air: { density: 0 } }],
    view: { dist: 4.0, yaw: -10, pitch: 6, fov: 40, sun: [0, 0] },
  },
];
