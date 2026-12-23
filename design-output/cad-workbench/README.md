# CAD workbench

Parametric CAD in the browser that a person and an agent work on together. Real CAD
(B-rep: replicad on OpenCascade, WebAssembly), not meshes. It is separate from
Starfighter and may move to its own repository: Starfighter only gets the exported
mesh files.

Artifact: "CAD workbench" (claude.ai, slug `daf67497-daa7-4f22-b119-8d5e6bf94427`).

## How the work goes

1. The model is a plain JS file in `public/models/` (`drafta.js` is the Starfighter
   ship; `bracket.js` is a small engineering sample). Its shape comes only from its
   numbers.
2. The person opens the artifact and plays: sliders, dragging parts in the flat
   views, dragging the round handles on the sketches, the pose sliders for moving parts.
   **Keep** says "these are the values"; **Mark** saves a note and a screenshot; **Export**
   makes the mesh file for the game.
3. The agent reads what they did from the artifact's db, changes the model file, and
   updates the artifact:

| db doc            | what is in it |
|-------------------|---------------|
| `state/current`   | model, every value, what differs from the file, view, selected part, build time, errors |
| `log/<model>`     | the last 200 changes: number, from, to, and how (slider, drag, sketch handle, typed, reset) |
| `params/<model>`  | values the person kept; write them into the model file, then clear the doc |
| `marks/<time>`    | note, screenshot URL, view, the changed values |
| `exports/<model>` | URL of the exported mesh file (in the artifact's assets) |

## A model file

```js
import { helpers, turn, slide, stretch } from "./lib.js";
export const model = {
  name, units: "m", note,
  params: [{ id, label, group, min, max, step, def, unit }],
  poses: [{ id, label, def }],            // 0…1 sliders that move parts, no rebuild
  palette(p) { return { paint: { h, s, l }, … }; },
  build(R, p) {                           // R = replicad, p = all values
    return {
      parts: [{
        id, label, parent,                // a child moves with its parent
        uses: ["…"], make: () => [{ shape, finish }],   // rebuilt only when a number in `uses` changed
        params: ["…"],                    // shown when the part is selected
        drag: { x: { id, k, side } },     // dragging the part along x moves slider id by k per metre
        motions: [turn("guns", axis, pivot, from, to)], // joints, in metres and radians
      }],
      sketches: [{ id, label, view: "side" | "top" | "front", at, pts, closed,
                   handles: [{ i, u: { id, k }, v: { id, k } }] }],
    };
  },
};
```

`lib.js` has the helpers: `section` (chamfered cross-section), `loft`, `along`,
`sidePlate` / `topPlate` (a 2D outline extruded: the sketch-to-solid step), `box`,
`chamfer`, `cutAll` (many cuts as one boolean: much faster), `mirrorX`.
Coordinates: x right, y up, nose toward −z. Side-view sketches are (z, y), top (x, z),
front (x, y).

## Tools

```bash
npm install
npm run dev                                   # local, http://localhost:5173
npm run build                                 # dist/ (with the 23 MB WebAssembly in dist/occ/)
node tools/export.mjs drafta --p=podX:10      # build in Node: times, parts, sizes; out/drafta.mesh.json
node tools/render.mjs drafta 3d side top      # headless screenshots of the built page, out/*.png
node tools/drag-check.mjs drafta              # headless: drag a pod and a sketch handle, print the numbers
node tools/export-fleet.mjs carrier           # rebuild one fleet model into ../engine/public/fleet/fleet.json
node tools/break.mjs interceptor              # cut a model into closed pieces that can fly apart (tools/breaks/)
node tools/check-carrier.mjs --list           # is the way through the carrier clear? parts, triangles, budgets
```

The page loads three.js and replicad from jsdelivr (pinned) and the WebAssembly from
its own file `occ/replicad_single.wasm` (claude.ai pages may not fetch it from the CDN).
Licences: replicad MIT, OpenCascade LGPL 2.1 (used unmodified as a separate file),
three.js MIT.

## The mesh file (what the game loads)

`format: "cad-workbench/mesh"`: per part `position`, `normal`, `index`, `edges` (base64
Float32 / Uint32), `groups` (index ranges per finish), `parent`, `motions` (the same
joints, so the game can move them) plus the values it was built from.
