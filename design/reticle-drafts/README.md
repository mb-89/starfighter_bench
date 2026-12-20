# Power-triangle reticle drafts

Interactive drafts of the reticle described in `briefs/v2-design/NOTES.md` section 6. They live
on the owner's claude.ai design canvas **"Power triangle reticle — 3 drafts"**
(https://claude.ai/artifact/L9avVZVG9eiSCDCimLVhYz, private to the owner); this folder is the
source, so nothing depends on that session.

Not part of the series 2 input: a run gets `briefs/v2-design/` only, and `DESIGN.md` describes
the reticle in full.

| Artboard | File | Status |
|---|---|---|
| Draft A — Hairline | `canvas/Main.dc.html` | explored, not chosen |
| Draft B — Phosphor gauges | `canvas/DraftB.dc.html` | explored, not chosen |
| Draft C — Glass and arcs | `canvas/DraftC.dc.html` | its centre (hull ring) went into D |
| **Draft D — Ternary bars, C centre** | `canvas/DraftD.dc.html` | **current direction** |

Draft D shows: the ternary bars with read-out lines (the split limits each bar), overload by
saturation, shield polarity (tap) and the railgun (hold), relative charge kept on flicks with
absolute recharge, salvage drones paying back in their launch split, one tip at a time,
score = kills. Not drawn yet: the missile ping with trails and locks.

## Files

- `canvas/*.dc.html`, `canvas/canvas.json`: the artboards and the canvas index exactly as on the
  canvas (Design canvas format; they need the canvas runtime, they do not open on their own).
- `gen/gen.mjs` + `gen/common.js`: generate drafts A–C. `gen/gen-d.mjs` + `gen/d.js`: draft D.
- `gen/smoke*.mjs`: headless checks of the logic (every template value resolves; flicks, energy,
  drones, railgun behave as described).

From this folder:

```bash
node gen/gen.mjs canvas && node gen/gen-d.mjs canvas
```

```bash
node gen/smoke.mjs && node gen/smoke-d2.mjs && node gen/smoke-d3.mjs
```

To update the canvas, regenerate and upload the changed `canvas/*.dc.html` to the artifact as
`project/<name>.dc.html` (the artifact's own files; `canvas.json` is `project/canvas.json`).
