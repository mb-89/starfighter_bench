// The swarmer: three claws round an eye. It dies in tens, so it has few pieces.
export default {
  model: "swarmer", unit: 0.75, rag: 0.35, step: 1.6, skin: 0.2, seed: 11, life: 1.6,
  cuts: { n: [0, 1, 0], at: 2.35, name: "upper claw", hi: "clawUp",
    lo: { n: [-0.866, -0.5, 0], at: 2.35, name: "left claw", hi: "clawL",
      lo: { n: [0.866, -0.5, 0], at: 2.35, name: "right claw", hi: "clawR",
        lo: { n: [0, 0.2, 1], at: 0.9, name: "body", lo: "eye", hi: "tail" } } } },
  ways: [
    { id: "wing", label: "A claw shot off", all: { then: { t: 0, from: [0, 0, 1], push: 4, spin: 2, into: [{ set: ["clawR"], push: 1.6, spin: 2 }, { set: ["*"], roll: [2.5, -1.5, 0], then: { t: 0.8, from: [0, 0, 1], push: 6, spin: 2.5, into: "each" } }] } } },
    { id: "middle", label: "Broken in the middle", all: { then: { t: 0, from: [0, 0, 1], push: 5, spin: 2.2, into: [{ set: ["eye", "clawUp"] }, { set: ["tail", "clawL", "clawR"], then: { t: 0.7, from: [0, 0, 2], push: 5, spin: 2.5, into: "each" } }] } } },
    { id: "burst", label: "Blown apart", all: { then: { t: 0, from: [0, 0, 1.5], push: 9, spin: 3.5, into: "each" } } },
  ],
};
