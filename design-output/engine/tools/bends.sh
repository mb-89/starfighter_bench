#!/bin/sh
# The catalogue of bends for every control model, in four parts each, four at a time.
set -e; mkdir -p .cache/bends; rm -f .cache/bends/*.json; npx esbuild tools/bends.ts --bundle --platform=node --format=esm --outfile=.cache/bends/b.mjs --log-level=warning
for m in $(grep -o '{ id: "[a-z]*", name' src/sim/mission/models.ts | cut -d'"' -f2); do for p in 0 1 2 3; do echo "$m $p"; done; done | xargs -P4 -n2 sh -c 'MODEL=$0 P=$1 node .cache/bends/b.mjs > .cache/bends/$0-$1.json'
node -e '
const fs = require("fs"), Q = fs.readdirSync(".cache/bends").filter((f) => f.endsWith(".json")).sort().map((f) => JSON.parse(fs.readFileSync(".cache/bends/" + f, "utf8"))), by = {}; for (const q of Q) (by[q.for] ??= []).push(...q.out);
fs.writeFileSync("src/sim/mission/bends.ts", `// Made by tools/bends.ts (npm run bends): do not change by hand. By handling (maker.ts), that is by control model (models.ts).\nimport type { Made } from "./maker.ts";\nexport const BENDS: Record<string, Record<string, Made | null>> = {\n${Object.entries(by).map(([h, all]) => `  ${JSON.stringify(h)}: {\n${all.map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)},`).join("\n")}\n  },`).join("\n")}\n};\n`); console.log(Object.entries(by).map(([h, a]) => a.length + " bends for " + h).join("\n"));'
