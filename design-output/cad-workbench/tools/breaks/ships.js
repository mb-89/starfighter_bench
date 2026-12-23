// The ships you fly, all of them (about 26 m wide, 33 m long, nose to −z): two wings, a nose, the middle, the drives.
export default {
  scale: 5.2 / 46, unit: 0.8, rag: 0.45, step: 1.6, skin: 0.2, seed: 21, life: 4, least: 0.5,
  cuts: { n: [1, 0, 0.1], at: 5.2, name: "root of the right wing",
    hi: { n: [1, 0, 0.35], at: 8.8, name: "right wing", lo: "wingR", hi: "tipR" },
    lo: { n: [1, 0, -0.1], at: -5.2, name: "root of the left wing",
      lo: { n: [1, 0, -0.35], at: -8.8, name: "left wing", lo: "tipL", hi: "wingL" },
      hi: { n: [0, 0.2, 1], at: -6, name: "neck", lo: "nose", hi: { n: [0, -0.15, 1], at: 5.5, name: "drives", lo: "middle", hi: "drives" } } } },
  ways: [
    { id: "wing", label: "A wing torn off", all: { then: { t: 0, from: [2, 0, 1], push: 1.2, spin: 0.7, into: [
      { set: ["wingR", "tipR"], push: 2, spin: 2.2 },
      { set: ["*"], roll: [0.3, 0.5, -2.6], then: { t: 0.75, from: [-1, 0, 4], push: 1.9, spin: 1.2, into: [{ set: ["wingL", "tipL"] }, { set: ["nose"] }, { set: ["*"] }] } }] } } },
    { id: "middle", label: "Broken in the middle", all: { then: { t: 0, from: [0, 0, -4], push: 1.3, spin: 0.6, into: [
      { set: ["nose"], roll: [-1.6, 0.3, 0.4] }, { set: ["*"], roll: [1.0, -0.2, 0.9], then: { t: 0.7, from: [0, 0, 5], push: 2.1, spin: 1.3, into: "each" } }] } } },
    { id: "burst", label: "Blown apart", all: { then: { t: 0, from: [0, 0, 3], push: 2.8, spin: 1.8, into: "each" } } },
  ],
};
