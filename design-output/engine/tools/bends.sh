#!/bin/sh
# The catalogue of bends, in four parts side by side.
set -e; mkdir -p .cache/bends; npx esbuild tools/bends.ts --bundle --platform=node --format=esm --outfile=.cache/bends/b.mjs --log-level=warning
for p in 0 1 2 3; do P=$p node .cache/bends/b.mjs > .cache/bends/$p.json & done; wait
node -e '
const fs = require("fs"), Q = [0, 1, 2, 3].map((p) => JSON.parse(fs.readFileSync(`.cache/bends/${p}.json`, "utf8"))), all = Q.flatMap((q) => q.out);
fs.writeFileSync("src/sim/mission/bends.ts", `// Made by tools/bends.ts (npm run bends): do not change by hand.\nimport type { Made } from "./maker.ts";\nexport const FOR = ${JSON.stringify(Q[0].for)};\nexport const BENDS: Record<string, Made | null> = {\n${all.map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`).join("\n")}\n};\n`); console.log(all.length, "bends");'
