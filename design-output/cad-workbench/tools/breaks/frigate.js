// The frigate: two prongs with the emitter between them, a hull with a bridge tower and a keel, five engines.
export default {
  model: "frigate", unit: 7, rag: 4.5, step: 14, skin: 1.7, seed: 8, life: 5,
  cuts: { n: [0, 0, 1], at: -56, name: "root of the fork",
    lo: { n: [0, 1, 0], at: 6.4, rag: 0.3, name: "upper prong", hi: { n: [0, 0, 1], at: -140, name: "tip", lo: "tip", hi: "prongUp" }, lo: { n: [0, 1, 0], at: -6.4, rag: 0.3, name: "lower prong", hi: "emitter", lo: "prongLo" } },
    hi: { n: [0, 1, 0], at: 37, name: "foot of the tower", hi: "tower",
      lo: { n: [0, 0.1, 1], at: 42, name: "middle of the hull", lo: "bodyF", hi: { n: [0, -0.12, 1], at: 142, name: "machinery", lo: "bodyM", hi: "bodyA" } } } },
  ways: [
    { id: "wing", label: "The fork shot off", all: { then: { t: 0, from: [0, 6, -50], push: 6, spin: 0.08, into: [
      { set: ["tip", "prongUp"], push: 1.5, spin: 1.5, roll: [-0.18, 0.05, 0.1] },
      { set: ["*"], roll: [0.05, 0.03, 0.06], then: { t: 1.7, from: [0, 10, 120], push: 9, spin: 0.12, into: [{ set: ["tower"], push: 1.4 }, { set: ["emitter", "prongLo"] }, { set: ["bodyA"] }, { set: ["*"] }] } }] } } },
    { id: "middle", label: "Broken in the middle", all: { then: { t: 0, from: [0, -4, 44], push: 9, spin: 0.05, into: [
      { set: ["tip", "prongUp", "emitter", "prongLo", "bodyF"], roll: [-0.17, 0.02, 0.05], then: { t: 2.0, from: [0, 0, -50], push: 8, spin: 0.14, into: [{ set: ["tip", "prongUp"] }, { set: ["emitter", "prongLo"] }, { set: ["*"] }] } },
      { set: ["*"], roll: [0.15, -0.02, -0.06], then: { t: 2.4, from: [0, 0, 150], push: 11, spin: 0.14, into: "each" } }] } } },
    { id: "burst", label: "Blown apart", all: { then: { t: 0, from: [0, 0, 90], push: 24, spin: 0.24, into: "each" } } },
  ],
};
