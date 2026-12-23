// How the interceptor comes apart. Metres in the model's own frame (x right, y up, nose to −z).
//
// cuts: a tree. Each cut is a ragged plane through one region: `n` its normal, `at` where along it; `lo`/`hi` are what lies
// below and above: a piece's name, or the next cut. They sit where the ship is really joined: the blades' feet, the arms'
// roots, the engines, the middle of the core.
// ways: a tree of bodies in time. Every body is a list of pieces flying as one; `then` says when it breaks again, where the
// push comes from (`from`), how hard (`push`, m/s at the scale of the game) and how much it spins. The game chooses by number:
// 0 something is shot off, 1 it breaks in the middle, 2 it is blown apart. `unit`: how coarse its skin, struts and rags are.
export default {
  model: "interceptor", unit: 1, rag: 0.5, step: 2.2, skin: 0.24, seed: 5,
  cuts: { n: [0, 1, 0], at: 3.15, name: "foot of the upper blade",
    hi: { n: [0, 0, 1], at: -8, name: "upper horn", lo: "upHorn", hi: { n: [0, 0.35, 1], at: 6.2, name: "upper blade", lo: "upMid", hi: "upTail" } },
    lo: { n: [0, 1, 0], at: -3.15, name: "foot of the lower blade",
      lo: { n: [0, 0, 1], at: -5, name: "lower horn", lo: "loHorn", hi: "loTail" },
      hi: { n: [1, 0, 0.12], at: 3.6, name: "root of the right arm",
        hi: { n: [1, 0, 0], at: 5.9, name: "right engine", lo: "armR", hi: "engR" },
        lo: { n: [1, 0, -0.12], at: -3.6, name: "root of the left arm",
          lo: { n: [1, 0, 0], at: -5.9, name: "left engine", lo: "engL", hi: "armL" },
          hi: { n: [0, 0.2, 1], at: 1.2, name: "middle of the core", lo: "coreF", hi: "coreR" } } } } },
  ways: [
    { id: "wing", label: "Wing shot off", all: { then: { t: 0, from: [2.6, 0.6, 4], push: 3.2, spin: 0.9, into: [
      { set: ["armR", "engR"], push: 2.2, spin: 2.4 },
      { set: ["*"], roll: [0.5, 0.35, -3.1], then: { t: 1.15, from: [0, 3, 2], push: 3.6, spin: 1.1, into: [
        { set: ["upHorn", "upMid", "upTail"], then: { t: 1.0, from: [0, 7, -8], push: 2.5, spin: 1.4, into: [{ set: ["upHorn"] }, { set: ["*"] }] } },
        { set: ["*"], then: { t: 0.9, from: [-3, 0, 3], push: 5, spin: 1.5, into: [{ set: ["engL", "armL"] }, { set: ["loHorn", "loTail"] }, { set: ["coreF"] }, { set: ["*"] }] } }] } }] } } },
    { id: "middle", label: "Broken in the middle", all: { then: { t: 0, from: [0, 1, 1.2], push: 3, spin: 0.6, into: [
      { set: ["upHorn", "loHorn", "coreF", "upMid"], roll: [-1.0, 0.15, 0.2], then: { t: 1.3, from: [0, 3, -4], push: 2.8, spin: 1.2, into: [{ set: ["upHorn", "upMid"] }, { set: ["loHorn"] }, { set: ["*"] }] } },
      { set: ["*"], roll: [1.25, -0.2, 0.5], then: { t: 1.9, from: [0, 0, 6], push: 4.5, spin: 1.4, into: [{ set: ["armL", "engL"] }, { set: ["armR", "engR"] }, { set: ["upTail"] }, { set: ["loTail"] }, { set: ["*"] }] } }] } } },
    { id: "burst", label: "Blown apart", all: { then: { t: 0, from: [0, 0, 3], push: 8, spin: 2.2, into: "each" } } },
  ],
};
