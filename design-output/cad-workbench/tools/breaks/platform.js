// The gun platform: a spindle, two spikes and three arms; the ring round it breaks with the arms.
const arm = (a) => [Math.sin((a * Math.PI) / 180), 0, Math.cos((a * Math.PI) / 180)];
export default {
  model: "platform", unit: 1.7, rag: 0.9, step: 3.6, skin: 0.5, seed: 9, life: 3.4,
  cuts: { n: [0, 1, 0.06], at: 7.6, name: "upper spindle",
    hi: { n: [0.1, 1, 0], at: 32, name: "upper spike", lo: "headUp", hi: "spikeUp" },
    lo: { n: [0, 1, 0.06], at: -7.6, name: "lower spindle",
      lo: { n: [-0.1, 1, 0], at: -32, name: "lower spike", lo: "spikeLo", hi: "headLo" },
      hi: { n: arm(0), at: 14, name: "first arm", hi: "armA", lo: { n: arm(120), at: 14, name: "second arm", hi: "armB", lo: { n: arm(240), at: 14, name: "third arm", hi: "armC", lo: "hub" } } } } },
  ways: [
    { id: "wing", label: "An arm shot off", all: { then: { t: 0, from: [0, 0, 10], push: 4, spin: 0.7, into: [
      { set: ["armA"], push: 1.8, spin: 1.8 }, { set: ["*"], roll: [0.5, 0.2, 0.3], then: { t: 1.0, from: [0, 0, 0], push: 8, spin: 1.2, into: [{ set: ["spikeUp", "headUp"] }, { set: ["spikeLo", "headLo"] }, { set: ["armB"] }, { set: ["armC"] }, { set: ["hub"] }] } }] } } },
    { id: "middle", label: "Broken in the middle", all: { then: { t: 0, from: [0, 0, 0], push: 6, spin: 0.6, into: [
      { set: ["spikeUp", "headUp"], roll: [0.5, 0, 0.3] }, { set: ["spikeLo", "headLo"], roll: [-0.4, 0, 0.4] }, { set: ["*"], then: { t: 0.8, from: [0, 0, 0], push: 8, spin: 1.3, into: "each" } }] } } },
    { id: "burst", label: "Blown apart", all: { then: { t: 0, from: [0, 0, 0], push: 13, spin: 1.8, into: "each" } } },
  ],
};
