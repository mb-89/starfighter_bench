# Design output: the implementation

What has been built from `../design-input/`, in owner-directed design sessions (not benchmark
entries). The source files, runnable.

| Folder | What |
|---|---|
| `engine/` | the game engine and workbench: title, warp, sky, planet, recorder, variants, sliders; flies the ship below (own README) |
| `cad-workbench/` | the ship's CAD models (replicad) and the tool that exports them to `engine/public/ships/` (own README) |
| `planets/` | the planet workbench: planets, moons, rings from a JSON spec, and `PROPOSAL.md` (own build: `node build.mjs`) |
| `proposals/` | pages agents made for the owner to choose from: `reticle-drafts/`, `ship-refinement/`, `ship-silhouette/` |

`engine/` and `cad-workbench/` sit side by side on purpose: the export writes `../engine/public/ships/`.
