# Briefs and series

A **series** is a set of runs that got the same input: the same brief, the same starting code,
the same rules. Entries are compared within a series. When the input changes (new design input,
new starting code, new rules), that is a new series, and its entries are not ranked against the
old ones.

The series differ in what a run is given (input = the specification, output = the built
source; see `design-input/` and `design-output/` at the repository root):

| Series | What the run gets | Brief | Starting point | Entries |
|---|---|---|---|---|
| 1 (closed) | the seed only | [`v1-feelspike`](v1-feelspike/README.md) | branch `seed` | `entry-12usd`, `entry-31usd`, `entry-530usd` |
| 2 | the seed only, current rules | [`v2-seed`](v2-seed/README.md) | branch `seed` | none yet |
| 3 (closed) | design input and design output | [`v3-level`](v3-level/README.md) | `main` @ 444f4b7 (engine, ship, input) | `entry-10usd` (3.1), `entry-18usd` (3.2) |
| 4 (next) | design input and design output | [`v4`](v4/README.md) (draft) | `main`, commit to be set | none yet |

**The rule (owner, 2026-12-21): series 1 and 2 take only the seed; series 3 and later take the design
input.** Series 3 ends with run 3.2, because a lot of design input is about to be added; with it starts
series 4. How a run works is the same for all: [`RULES.md`](RULES.md). To start one: a new session with the
model and effort to test, and the message `/bench-build <series>`.

`v2-design` was a draft for a series with design input but no built systems. No run used it; it is kept
for reference.

A brief names the commit of the design folders it gives, so a series stays fixed while the
design keeps growing.

## Where this is going: system by system

The owner does not want every run to rebuild everything. The plan: an engine where systems
(sky, reticle, energy rules, levels, warp, music) are drop-in parts with variants that can be
toggled while playing, so the owner can play, compare and keep the better one. A system the
owner marks as right is reused by later runs. The design input asks for that structure (`design-input/DESIGN.md`,
"Build it as a workbench").

For the benchmark this means later series are likely **system tasks**: the same frozen engine
and kept systems as the start, one system to build or change, the same brief for each setup.
That measures something series 1 could not: how much direction an agent needs to get one
system right, and what it costs. Whole-game runs from the seed stay comparable only with each
other.

**Owner's rule for briefs (2026-12-20):** the brief is the baseline plus "make a cool game, go from there".
It does not list design that the engine does not have yet. `v3-level` predates this rule.
