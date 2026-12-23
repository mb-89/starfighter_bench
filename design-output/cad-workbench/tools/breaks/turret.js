// The turret: head and guns fly off, what is left of the base stays where it is bolted down (`hold`).
export default {
  model: "turret", unit: 0.8, rag: 0.4, step: 2.2, skin: 0.3, seed: 4, life: 3,
  cuts: { n: [0, 1, 0], at: 3.7, name: "ring the head turns on", lo: "base",
    hi: { n: [0, 0.15, 1], at: -5.6, name: "barrels", lo: "guns", hi: { n: [1, 0, 0], at: 0.2, name: "between the cheeks", lo: "cheekL", hi: "cheekR" } } },
  ways: [
    { id: "wing", label: "Head blown off", all: { then: { t: 0, from: [0.8, 0, 1], push: 6, spin: 2.4, into: [{ set: ["base"], hold: true }, { set: ["*"], then: { t: 0.6, from: [0, 7, -3], push: 4, spin: 2.5, into: [{ set: ["guns"] }, { set: ["*"] }] } }] } } },
    { id: "middle", label: "Barrels off", all: { then: { t: 0, from: [0, 5, -4], push: 5, spin: 2.6, into: [{ set: ["base"], hold: true }, { set: ["guns"], push: 1.3 }, { set: ["*"] }] } } },
    { id: "burst", label: "Blown apart", all: { then: { t: 0, from: [0, 2, 1], push: 9, spin: 3.4, into: [{ set: ["base"], hold: true }, { set: ["guns"] }, { set: ["cheekL"] }, { set: ["cheekR"] }] } } },
  ],
};
