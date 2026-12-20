# Series 1: "feel spike" (December 2026)

What the three series 1 runs were given. The exact prompts are not in this repository; the
entries' REPORT.md files are the source for them.

- **The seed** (branch `seed`, committed unchanged from the owner's `starfighter.zip`): "starfighter — feel spike", a small three.js rail-shooter prototype:
  controller-first flight and shooting loop, gatling with heat, artillery, lock-on rockets,
  barrel roll, 120 Hz fixed-step simulation, hot reload that keeps game state, one grey ship
  and octahedron enemies, no terrain, no boss. Its README asks whether "one mission feels right
  for about 90 seconds" and keeps the war/consequence layer out.
- **Design input:** the seed itself (its code and its README). Nothing beyond it.
- **Differences between the runs.** All three started from the same prototype; what differed was the prompt, the person's involvement, the model, effort and harness:

| | `entry-12usd` | `entry-31usd` | `entry-530usd` |
|---|---|---|---|
| Prompt | "spend about an hour making it cool", then keyboard and launcher requests | rework into a complete game | build from the README |
| Started from | the feel-spike prototype (owner: the same starting point for all three) | same | same (its branch history starts empty) |
| Person during the run | short prompts | none | spending cap, review afterwards |
| Model, effort | Opus 5.5, high | Fable 5.2, high | Fable 5.2, max |
| Agents | one | one | multi-agent workflows (ultracode), SE plugin present but inactive |
| Cost measured how | Claude Code tally, self-reported | transcript count + allowance, self-reported | transcript count incl. sub-agents |

Owner's verdict after playing (2026-12-20): `entry-31usd` is the best: enough content and well
playable. `entry-530usd` is very hard to beat on a keyboard; its frigate timeout (48 s) was tuned
against an autopilot with perfect aim that needs 26 s.
