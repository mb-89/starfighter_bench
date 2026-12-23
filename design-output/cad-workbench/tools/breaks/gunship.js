// The gunship: two pincers with an engine each, held to a hull between them by two blocks.
export default {
  model: "gunship", unit: 1.5, rag: 0.8, step: 3.2, skin: 0.36, seed: 3, life: 3,
  cuts: { n: [1, 0, 0], at: 4.7, name: "right pincer's joint",
    hi: { n: [0, 0, 1], at: -13, name: "right fangs", lo: "fangR", hi: { n: [0.12, 0, 1], at: 12.5, name: "right engine", lo: "armR", hi: "engR" } },
    lo: { n: [1, 0, 0], at: -4.7, name: "left pincer's joint",
      lo: { n: [0, 0, 1], at: -13, name: "left fangs", lo: "fangL", hi: { n: [-0.12, 0, 1], at: 12.5, name: "left engine", lo: "armL", hi: "engL" } },
      hi: { n: [0, 0.15, 1], at: -5.5, name: "bow", lo: "bow", hi: { n: [0, -0.2, 1], at: 9, name: "stern", lo: "mid", hi: "stern" } } } },
  ways: [
    { id: "wing", label: "A pincer shot off", all: { then: { t: 0, from: [3, 0, 4], push: 5, spin: 0.35, into: [
      { set: ["fangR", "armR", "engR"], push: 1.7, spin: 1.5, then: { t: 1.1, from: [9, 0, 12], push: 7, spin: 0.8, into: [{ set: ["engR"] }, { set: ["*"] }] } },
      { set: ["*"], roll: [0.15, 0.25, -0.9], then: { t: 1.3, from: [-3, 0, 5], push: 8, spin: 0.7, into: [{ set: ["fangL", "armL"] }, { set: ["engL"] }, { set: ["bow"] }, { set: ["*"] }] } }] } } },
    { id: "middle", label: "Broken in the middle", all: { then: { t: 0, from: [0, 0, 3], push: 6, spin: 0.3, into: [
      { set: ["bow", "fangR", "fangL"], roll: [-0.45, 0.1, 0.1], then: { t: 1.0, from: [0, 0, -14], push: 6, spin: 0.7, into: "each" } },
      { set: ["*"], roll: [0.4, -0.1, 0.25], then: { t: 1.4, from: [0, 0, 12], push: 9, spin: 0.7, into: "each" } }] } } },
    { id: "burst", label: "Blown apart", all: { then: { t: 0, from: [0, 0, 6], push: 15, spin: 1.1, into: "each" } } },
  ],
};
