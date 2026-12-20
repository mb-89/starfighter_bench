# Briefs and series

A **series** is a set of runs that got the same input: the same brief, the same starting code,
the same rules. Entries are compared within a series. When the input changes (new design input,
new starting code, new rules), that is a new series, and its entries are not ranked against the
old ones.

The series differ in what a run is given (input = the specification, output = the built
source; see `design-input/` and `design-output/` at the repository root):

| Series | What the run gets | Brief | Starting point | Entries |
|---|---|---|---|---|
| 1 | no design input: the seed only | [`v1-feelspike`](v1-feelspike/README.md) | branch `seed` | `entry-12usd`, `entry-31usd`, `entry-530usd` |
| 2 | design input, no built systems | [`v2-design`](v2-design/README.md) (draft) | branch `seed` + `design-input/` at a fixed commit | none yet |
| 3 | design input and design output | [`v3-level`](v3-level/README.md) | `main` @ 444f4b7 (engine, ship, input) | run 3.1 started 2026-12-20 |

A brief names the commit of the design folders it gives, so a series stays fixed while the
design keeps growing.

## Where this is going: system by system

The owner does not want every run to rebuild everything. The plan: an engine where systems
(sky, reticle, energy rules, levels, warp, music) are drop-in parts with variants that can be
toggled while playing, so the owner can play, compare and keep the better one. A system the
owner marks as right is reused by later runs. Series 2 asks for that structure (`design-input/DESIGN.md`,
"Build it as a workbench").

For the benchmark this means later series are likely **system tasks**: the same frozen engine
and kept systems as the start, one system to build or change, the same brief for each setup.
That measures something series 1 could not: how much direction an agent needs to get one
system right, and what it costs. Whole-game runs from the seed stay comparable only with each
other.

**Owner's rule for the next briefs (2026-12-20):** the brief is the baseline plus "make a cool
game, go from there". It does not list design that the engine does not have yet. Series 3's
brief (`v3-level`) predates this rule and asks for unbuilt systems (power triangle, energy
rules, boss); its first run (3.1) goes on unchanged, and the next brief follows the rule.

To start a run of a series: [`v2-design/PROMPT.md`](v2-design/PROMPT.md) is the message to send
to a new session, filled in for model, effort and budget.
