#!/bin/bash
# perf-all.sh <label>: perf probe on the largest states with the VSIX installed in the review profile
P=C:/dev/p13/p18e/probes/perf.mjs; L=$1
run() { sh /c/dev/p13/p18e/probe.sh perf-$L-$1 "$2" $3 $4 $5 $6 0 $P; }
run vite-file C:/dev/p11/projects/vite/packages/vite src/node/server/index.ts 2 canonical file
run vite-folder C:/dev/p11/projects/vite/packages/vite src/node/server/index.ts 2 canonical folder
run s650-folder C:/dev/p13/p18-data/fixture-650 src/main.ts 3 canonical folder
run typeorm-file C:/dev/p11/projects/typeorm/packages/typeorm src/entity-manager/EntityManager.ts 1 canonical file
echo "## PERF DONE"
