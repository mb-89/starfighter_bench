// The cruiser: its reactor hangs in the window between bow and stern, held by two spars. When it goes, the ship is open in
// the middle: the spars snap, bow and stern turn away from each other, and break again later.
export default {
  model: "cruiser", unit: 8, rag: 5, step: 15, skin: 1.9, seed: 31, life: 9,
  cuts: { n: [0, 0.06, 1], at: -47, name: "root of the bow",
    lo: { n: [0, 1, 0], at: 49, rag: 1.5, name: "foot of the bridge", hi: "bridge", lo: { n: [0, 1, 0.03], at: 0, rag: 1, name: "between the jaws", lo: "jawLo", hi: "jawUp" } },
    hi: { n: [0, -0.06, 1], at: 72, name: "root of the stern",
      lo: { n: [0, 1, 0], at: 21, rag: 1.5, name: "upper pylons", hi: "sparUp", lo: { n: [0, 1, 0], at: -20, rag: 1.5, name: "lower pylons", lo: "sparLo", hi: "reactor" } },
      hi: { n: [0, 1, 0], at: -47, rag: 1.2, name: "keel", lo: "keel", hi: { n: [0, 0.1, 1], at: 146, name: "engine room", lo: "stern", hi: "drives" } } } },
  ways: [
    { id: "wing", label: "Upper spar first", all: { then: { t: 0, from: [0, 0, 8], push: 7, spin: 0.03, into: [
      { set: ["sparUp"], push: 2.2, spin: 6 }, { set: ["reactor"], push: 1.4, spin: 8 },
      { set: ["*"], roll: [0.02, 0.01, 0.01], then: { t: 1.4, from: [0, -30, 10], push: 11, spin: 0.03, into: [
        { set: ["bridge", "jawUp", "jawLo"], roll: [-0.08, 0.02, 0.03], then: { t: 3, from: [0, 30, -70], push: 7, spin: 0.09, into: [{ set: ["bridge"] }, { set: ["jawLo"] }, { set: ["*"] }] } }, { set: ["sparLo"], push: 1.5, spin: 5 },
        { set: ["*"], roll: [0.07, -0.02, -0.03], then: { t: 4, from: [0, 0, 150], push: 10, spin: 0.08, into: "each" } }] } }] } } },
    { id: "middle", label: "Broken in the middle", all: { then: { t: 0, from: [0, 0, 8], push: 10, spin: 0.03, into: [
      { set: ["bridge", "jawUp", "jawLo", "sparUp"], roll: [-0.09, 0.03, 0.04], then: { t: 2.6, from: [0, 30, -60], push: 7, spin: 0.09, into: [{ set: ["bridge"] }, { set: ["sparUp"], push: 1.4, spin: 3 }, { set: ["jawLo"] }, { set: ["*"] }] } },
      { set: ["reactor"], push: 1.4, spin: 8 },
      { set: ["*"], roll: [0.08, -0.02, -0.05], then: { t: 3.4, from: [0, 0, 150], push: 10, spin: 0.08, into: [{ set: ["sparLo"], spin: 3 }, { set: ["keel"] }, { set: ["drives"] }, { set: ["*"] }] } }] } } },
    { id: "burst", label: "Blown apart", all: { then: { t: 0, from: [0, 0, 10], push: 22, spin: 0.12, into: "each" } } },
  ],
};
